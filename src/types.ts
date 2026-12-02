export type EmotionLabel =
  | 'Happiness'
  | 'Sadness'
  | 'Anger'
  | 'Fear'
  | 'Stress'
  | 'Excitement'
  | 'Loneliness'
  | 'Confusion'
  | 'Calm'
  | 'Gratitude';

export interface ChatMessage {
  id: number;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  emotion: string | null;
  emoji: string | null;
  explanation: string | null;
  suggestion: string | null;
  input_mode: 'text' | 'voice';
  created_at: string;
}

export interface ChatSession {
  id: string;
  title: string;
  last_emotion: string | null;
  last_emoji: string | null;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface FaceAnalysisResult {
  faceDetected: boolean;
  emotion: string;
  emoji: string;
  explanation: string;
}
