import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

// Ensure local SQLite data directory exists
const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new DatabaseSync(path.join(dataDir, 'emotion_clone.db'));
db.exec('PRAGMA foreign_keys = ON;');
db.exec(`
  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT 'New Conversation',
    last_emotion TEXT DEFAULT NULL,
    last_emoji TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    emotion TEXT DEFAULT NULL,
    emoji TEXT DEFAULT NULL,
    explanation TEXT DEFAULT NULL,
    suggestion TEXT DEFAULT NULL,
    input_mode TEXT NOT NULL DEFAULT 'text' CHECK (input_mode IN ('text', 'voice')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (session_id) REFERENCES conversations(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, id);
`);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const isTransient = status === 503 || status === 429 || status === 500;
      if (!isTransient || attempt === retries) {
        throw err;
      }
      const delayMs = 650 * (attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function parseAiJson<T>(rawText: string): T {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

function isValidSessionId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{8,64}$/.test(id);
}

function buildTitleFromMessage(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 36) return cleaned;
  return `${cleaned.slice(0, 33).trimEnd()}...`;
}

// Clean up any leftover empty 0-message sessions from interrupted runs
try {
  db.exec(`
    DELETE FROM conversations
    WHERE id NOT IN (SELECT DISTINCT session_id FROM messages)
      AND title != 'New Conversation';
  `);
} catch {
  // Ignore cleanup errors
}

const app = express();
app.use(express.json({ limit: '3mb' }));

// Health endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  res.json({ ok: true, aiConfigured: hasKey });
});

// List all conversation sessions
app.get('/api/sessions', (_req: Request, res: Response) => {
  try {
    const rows = db
      .prepare(
        `SELECT
          c.id,
          c.title,
          c.last_emotion,
          c.last_emoji,
          c.created_at,
          c.updated_at,
          COUNT(m.id) AS message_count
        FROM conversations c
        LEFT JOIN messages m ON m.session_id = c.id
        GROUP BY c.id
        ORDER BY c.updated_at DESC, c.rowid DESC`
      )
      .all();
    res.json({ sessions: rows });
  } catch (error) {
    console.error('Failed to list sessions:', error);
    res.status(500).json({ error: 'Unable to load chat history right now.' });
  }
});

// Create a new session
app.post('/api/sessions', (_req: Request, res: Response) => {
  try {
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO conversations (id, title) VALUES (?, ?)').run(id, 'New Conversation');
    const created = db
      .prepare(
        `SELECT id, title, last_emotion, last_emoji, created_at, updated_at, 0 AS message_count
         FROM conversations WHERE id = ?`
      )
      .get(id);
    res.status(201).json({ session: created });
  } catch (error) {
    console.error('Failed to create session:', error);
    res.status(500).json({ error: 'Could not start a new conversation.' });
  }
});

// Load messages for a session
app.get('/api/sessions/:id/messages', (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!isValidSessionId(id)) {
    res.status(400).json({ error: 'Invalid conversation ID.' });
    return;
  }

  try {
    const session = db.prepare('SELECT id, title, last_emotion, last_emoji FROM conversations WHERE id = ?').get(id);
    if (!session) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const messages = db
      .prepare(
        `SELECT id, session_id, role, content, emotion, emoji, explanation, suggestion, input_mode, created_at
         FROM messages WHERE session_id = ? ORDER BY id ASC`
      )
      .all(id);
    res.json({ session, messages });
  } catch (error) {
    console.error('Failed to load messages:', error);
    res.status(500).json({ error: 'Could not load conversation messages.' });
  }
});

// Clear messages inside a session (keeps session open)
app.post('/api/sessions/:id/clear', (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!isValidSessionId(id)) {
    res.status(400).json({ error: 'Invalid conversation ID.' });
    return;
  }

  try {
    db.prepare('DELETE FROM messages WHERE session_id = ?').run(id);
    db.prepare(
      `UPDATE conversations
       SET title = 'New Conversation', last_emotion = NULL, last_emoji = NULL, updated_at = datetime('now')
       WHERE id = ?`
    ).run(id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to clear chat:', error);
    res.status(500).json({ error: 'Could not clear the conversation.' });
  }
});

// Delete a session permanently
app.delete('/api/sessions/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!isValidSessionId(id)) {
    res.status(400).json({ error: 'Invalid conversation ID.' });
    return;
  }

  try {
    const result = db.prepare('DELETE FROM conversations WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete session:', error);
    res.status(500).json({ error: 'Could not delete conversation.' });
  }
});

// Analyze message emotion + generate empathetic AI response
app.post('/api/chat', async (req: Request, res: Response) => {
  const rawSessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const inputMode = req.body?.inputMode === 'voice' ? 'voice' : 'text';
  const faceEmotion =
    typeof req.body?.faceEmotion === 'string' && req.body.faceEmotion.trim().length > 0
      ? req.body.faceEmotion.trim().slice(0, 64)
      : null;

  if (!rawMessage) {
    res.status(400).json({ error: 'Please share a few words about how you are feeling.' });
    return;
  }
  if (rawMessage.length > 4000) {
    res.status(400).json({ error: 'Message is too long. Please keep it under 4,000 characters.' });
    return;
  }

  let sessionId = rawSessionId;
  if (!sessionId || !isValidSessionId(sessionId)) {
    sessionId = crypto.randomUUID();
  }

  try {
    const existingSession = db
      .prepare('SELECT id, title FROM conversations WHERE id = ?')
      .get(sessionId) as { id: string; title: string } | undefined;

    // Load recent turns for natural continuity
    const recentRows = existingSession
      ? (db
          .prepare(
            `SELECT role, content, emotion FROM messages
             WHERE session_id = ?
             ORDER BY id DESC LIMIT 10`
          )
          .all(sessionId) as Array<{ role: string; content: string; emotion: string | null }>)
      : [];

    const historyContext = recentRows
      .reverse()
      .map((r) => `${r.role === 'user' ? 'User' : 'Emotion Clone'}${r.emotion ? ` [${r.emotion}]` : ''}: ${r.content}`)
      .join('\n');

    const ai = getGeminiClient();

    const promptParts: string[] = [];
    if (historyContext) {
      promptParts.push(`Recent conversation context:\n${historyContext}`);
    }
    if (faceEmotion) {
      promptParts.push(`Optional webcam facial expression cue noticed just now: ${faceEmotion}`);
    }
    promptParts.push(`Input method: ${inputMode}`);
    promptParts.push(`Latest user message:\n"${rawMessage}"`);

    const callModel = (model: string, useThinking: boolean) =>
      ai.models.generateContent({
        model,
        contents: promptParts.join('\n\n'),
        config: {
          ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          systemInstruction: `You are Emotion Clone, a warm, caring, attentive emotional support companion.
Analyze the user's emotional state from their message (and optional facial expression cue if provided) and respond naturally and empathetically.

Guidelines:
- Choose the single closest emotion label from: Happiness, Sadness, Anger, Fear, Stress, Excitement, Loneliness, Confusion, Calm, Gratitude.
- Pick one expressive emoji that clearly matches that emotion.
- Write "explanation": 1 brief, gentle sentence explaining what words or tone signaled this emotion (do not sound clinical or robotic).
- Write "suggestion": 1 practical, bite-sized supportive step tailored to the emotion:
  - Sadness/Loneliness -> kindness, comfort, small nurturing step
  - Happiness/Excitement/Gratitude -> celebrate warmly with them
  - Stress/Fear -> simple 1-minute breathing or grounding exercise
  - Anger -> calm, validating acknowledgement without lecturing
  - Confusion -> gentle clarity and next tiny step
- Write "reply": 2 to 4 warm, human, conversational sentences that validate their feelings, avoid repetitive templates or overly long essays, and invite them to keep talking naturally if they want.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              emotion: {
                type: Type.STRING,
                description:
                  'One of: Happiness, Sadness, Anger, Fear, Stress, Excitement, Loneliness, Confusion, Calm, Gratitude',
              },
              emoji: {
                type: Type.STRING,
                description: 'Single emoji matching the detected emotion.',
              },
              explanation: {
                type: Type.STRING,
                description: 'Short 1-sentence explanation of why this emotion was detected.',
              },
              suggestion: {
                type: Type.STRING,
                description: 'Short, supportive, practical suggestion tailored to the detected emotion.',
              },
              reply: {
                type: Type.STRING,
                description: 'Natural, empathetic, caring conversational reply (2-4 sentences).',
              },
            },
            required: ['emotion', 'emoji', 'explanation', 'suggestion', 'reply'],
          },
        },
      });

    let response;
    try {
      response = await withRetry(() => callModel(MODEL_NAME, true));
    } catch (primaryErr: unknown) {
      const status = (primaryErr as { status?: number })?.status;
      if (status === 503 || status === 429) {
        response = await withRetry(() => callModel('gemini-3.1-flash-lite', false), 1);
      } else {
        throw primaryErr;
      }
    }

    const rawJson = (response.text ?? '').trim();
    if (!rawJson) {
      throw new Error('The AI service returned an empty response.');
    }

    const parsed = parseAiJson<{
      emotion: string;
      emoji: string;
      explanation: string;
      suggestion: string;
      reply: string;
    }>(rawJson);

    // Save conversation + both messages atomically
    db.exec('BEGIN');
    try {
      const generatedTitle = buildTitleFromMessage(rawMessage);
      if (!existingSession) {
        db.prepare('INSERT INTO conversations (id, title) VALUES (?, ?)').run(
          sessionId,
          generatedTitle
        );
      }

      const insertUser = db
        .prepare(
          `INSERT INTO messages (session_id, role, content, emotion, emoji, input_mode)
           VALUES (?, 'user', ?, ?, ?, ?)`
        )
        .run(sessionId, rawMessage, parsed.emotion, parsed.emoji, inputMode);

      const insertAi = db
        .prepare(
          `INSERT INTO messages (session_id, role, content, emotion, emoji, explanation, suggestion, input_mode)
           VALUES (?, 'assistant', ?, ?, ?, ?, ?, 'text')`
        )
        .run(
          sessionId,
          parsed.reply,
          parsed.emotion,
          parsed.emoji,
          parsed.explanation,
          parsed.suggestion
        );

      const newTitle =
        existingSession && existingSession.title !== 'New Conversation'
          ? existingSession.title
          : generatedTitle;

      db.prepare(
        `UPDATE conversations
         SET title = ?, last_emotion = ?, last_emoji = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(newTitle, parsed.emotion, parsed.emoji, sessionId);

      db.exec('COMMIT');

      const userMsg = db
        .prepare('SELECT * FROM messages WHERE id = ?')
        .get(Number(insertUser.lastInsertRowid));
      const aiMsg = db
        .prepare('SELECT * FROM messages WHERE id = ?')
        .get(Number(insertAi.lastInsertRowid));

      res.json({
        sessionId,
        userMessage: userMsg,
        assistantMessage: aiMsg,
      });
    } catch (txError) {
      db.exec('ROLLBACK');
      throw txError;
    }
  } catch (error: unknown) {
    console.error('Chat processing error:', error);
    const errObj = error as { status?: number; message?: string };
    const rawMsg = errObj?.message || '';

    if (rawMsg.includes('GEMINI_API_KEY')) {
      res.status(500).json({
        error: 'AI service is not configured yet. Please check Settings > Secrets for GEMINI_API_KEY.',
      });
      return;
    }
    if (errObj?.status === 403 || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('API_KEY_INVALID')) {
      res.status(403).json({
        error: 'The Gemini API key could not be verified. Please check your key in Settings > Secrets.',
      });
      return;
    }
    if (errObj?.status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        error: 'The AI service is temporarily busy. Please wait a moment and try again.',
      });
      return;
    }
    res.status(502).json({
      error: `Unable to reach the emotion AI right now (${errObj?.status || 'network error'}). Please try again in a moment.`,
    });
  }
});

// Analyze facial expression from captured webcam frame
app.post('/api/analyze-face', async (req: Request, res: Response) => {
  const imageDataUrl = typeof req.body?.image === 'string' ? req.body.image : '';
  const match = imageDataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);

  if (!match) {
    res.status(400).json({ error: 'Invalid webcam image format. Expected JPEG or PNG frame.' });
    return;
  }

  const mimeType = match[1];
  const base64Data = match[2];
  if (base64Data.length > 2_500_000) {
    res.status(400).json({ error: 'Captured image is too large.' });
    return;
  }

  try {
    const ai = getGeminiClient();
    const callFaceModel = (model: string, useThinking: boolean) =>
      ai.models.generateContent({
        model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            {
              text: `Inspect this webcam photo honestly.
If there is no clear human face visible (for example: dark image, covered lens, empty room, or face too blurry), set faceDetected=false and explain honestly why it couldn't be read.
If a clear human face IS visible, set faceDetected=true, classify the primary facial expression into one of: Happiness, Sadness, Anger, Fear, Stress, Excitement, Loneliness, Confusion, Calm, Neutral, and provide a matching emoji and a short friendly 1-sentence explanation of the visible facial cues.`,
            },
          ],
        },
        config: {
          ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              faceDetected: { type: Type.BOOLEAN },
              emotion: { type: Type.STRING },
              emoji: { type: Type.STRING },
              explanation: { type: Type.STRING },
            },
            required: ['faceDetected', 'emotion', 'emoji', 'explanation'],
          },
        },
      });

    let response;
    try {
      response = await withRetry(() => callFaceModel(MODEL_NAME, true));
    } catch (primaryErr: unknown) {
      const status = (primaryErr as { status?: number })?.status;
      if (status === 503 || status === 429) {
        response = await withRetry(() => callFaceModel('gemini-3.1-flash-lite', false), 1);
      } else {
        throw primaryErr;
      }
    }

    const rawJson = (response.text ?? '').trim();
    if (!rawJson) {
      throw new Error('Empty response from facial expression analyzer.');
    }

    const parsed = parseAiJson(rawJson);
    res.json(parsed);
  } catch (error) {
    console.error('Face analysis error:', error);
    res.status(502).json({
      error: 'Unable to analyze facial expression right now. Please check your connection or try again.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Emotion Clone AI Agent running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
