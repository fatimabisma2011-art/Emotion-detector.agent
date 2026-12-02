<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/secrets.php';

function sendJsonError(string $message, int $code = 400): void
{
    http_response_code($code);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendJsonError('Method not allowed.', 405);
}

$body = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($body)) {
    sendJsonError('Invalid JSON request.', 400);
}

$message = trim((string) ($body['message'] ?? ''));
$sessionId = trim((string) ($body['session_id'] ?? ''));
$inputMode = ($body['input_mode'] ?? 'text') === 'voice' ? 'voice' : 'text';
$faceEmotion = trim((string) ($body['face_emotion'] ?? ''));

if ($message === '') {
    sendJsonError('Please enter how you are feeling before sending.', 400);
}
if (mb_strlen($message) > 4000) {
    sendJsonError('Message is too long. Please keep it under 4,000 characters.', 400);
}
if ($sessionId === '' || !preg_match('/^[a-zA-Z0-9_-]{8,64}$/', $sessionId)) {
    $sessionId = bin2hex(random_bytes(16));
}

if (GEMINI_API_KEY === '' || GEMINI_API_KEY === 'YOUR_GEMINI_API_KEY') {
    sendJsonError('Gemini API key is not configured yet. Update config/secrets.php.', 500);
}

try {
    $pdo = getDbConnection();

    // Ensure conversation row exists
    $stmt = $pdo->prepare('SELECT id, title FROM conversations WHERE id = ?');
    $stmt->execute([$sessionId]);
    $session = $stmt->fetch();

    $shortTitle = mb_strlen($message) > 36
        ? mb_substr(preg_replace('/\s+/', ' ', $message), 0, 33) . '...'
        : preg_replace('/\s+/', ' ', $message);

    if (!$session) {
        $pdo->prepare('INSERT INTO conversations (id, title) VALUES (?, ?)')->execute([$sessionId, $shortTitle]);
        $session = ['id' => $sessionId, 'title' => $shortTitle];
    }

    // Fetch last 10 messages for natural context
    $histStmt = $pdo->prepare(
        'SELECT role, content, emotion FROM messages WHERE session_id = ? ORDER BY id DESC LIMIT 10'
    );
    $histStmt->execute([$sessionId]);
    $recent = array_reverse($histStmt->fetchAll());

    $contextLines = [];
    foreach ($recent as $row) {
        $speaker = $row['role'] === 'user' ? 'User' : 'Emotion Clone';
        $emo = $row['emotion'] ? " [{$row['emotion']}]" : '';
        $contextLines[] = "{$speaker}{$emo}: {$row['content']}";
    }

    $promptParts = [];
    if (!empty($contextLines)) {
        $promptParts[] = "Recent conversation:\n" . implode("\n", $contextLines);
    }
    if ($faceEmotion !== '') {
        $promptParts[] = "Optional facial expression cue from webcam: " . mb_substr($faceEmotion, 0, 120);
    }
    $promptParts[] = "Input method: {$inputMode}";
    $promptParts[] = "Latest user message:\n\"{$message}\"";

    $systemInstruction = "You are Emotion Clone, a warm, caring, empathetic emotional support companion. "
        . "Analyze the user's emotional state and respond naturally and kindly.\n"
        . "Return strict JSON with keys:\n"
        . "- emotion: one of Happiness, Sadness, Anger, Fear, Stress, Excitement, Loneliness, Confusion, Calm, Gratitude\n"
        . "- emoji: single matching emoji\n"
        . "- explanation: 1 concise sentence explaining what cues signaled this emotion\n"
        . "- suggestion: 1 gentle, practical supportive suggestion tailored to the emotion\n"
        . "- reply: 2 to 4 warm, natural, human sentences validating their feelings and inviting continued conversation.";

    $payload = [
        'system_instruction' => [
            'parts' => [['text' => $systemInstruction]],
        ],
        'contents' => [
            [
                'role' => 'user',
                'parts' => [['text' => implode("\n\n", $promptParts)]],
            ],
        ],
        'generationConfig' => [
            'responseMimeType' => 'application/json',
            'responseSchema' => [
                'type' => 'OBJECT',
                'properties' => [
                    'emotion'     => ['type' => 'STRING'],
                    'emoji'       => ['type' => 'STRING'],
                    'explanation' => ['type' => 'STRING'],
                    'suggestion'  => ['type' => 'STRING'],
                    'reply'       => ['type' => 'STRING'],
                ],
                'required' => ['emotion', 'emoji', 'explanation', 'suggestion', 'reply'],
            ],
        ],
    ];

    $endpoint = sprintf(
        'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent',
        rawurlencode(GEMINI_MODEL)
    );

    $ch = curl_init($endpoint);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 30,
        CURLOPT_HTTPHEADER     => [
            'Content-Type: application/json',
            'x-goog-api-key: ' . GEMINI_API_KEY,
        ],
        CURLOPT_POSTFIELDS     => json_encode($payload, JSON_UNESCAPED_UNICODE),
    ]);

    $rawResponse = curl_exec($ch);
    $curlError = curl_error($ch);
    $httpStatus = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($rawResponse === false || $curlError !== '') {
        sendJsonError('Could not connect to AI service: ' . $curlError, 502);
    }

    $decoded = json_decode($rawResponse, true);
    if ($httpStatus >= 400 || !is_array($decoded)) {
        $apiMsg = $decoded['error']['message'] ?? 'AI service returned an unexpected error.';
        sendJsonError($apiMsg, 502);
    }

    $textJson = $decoded['candidates'][0]['content']['parts'][0]['text'] ?? '';
    $aiData = json_decode(trim((string) $textJson), true);
    if (!is_array($aiData) || empty($aiData['reply'])) {
        sendJsonError('Received an incomplete response from the AI service.', 502);
    }

    $emotion = (string) ($aiData['emotion'] ?? 'Calm');
    $emoji = (string) ($aiData['emoji'] ?? '💭');
    $explanation = (string) ($aiData['explanation'] ?? '');
    $suggestion = (string) ($aiData['suggestion'] ?? '');
    $reply = (string) $aiData['reply'];

    // Save messages in MySQL transaction
    $pdo->beginTransaction();

    $insUser = $pdo->prepare(
        "INSERT INTO messages (session_id, role, content, emotion, emoji, input_mode)
         VALUES (?, 'user', ?, ?, ?, ?)"
    );
    $insUser->execute([$sessionId, $message, $emotion, $emoji, $inputMode]);
    $userMsgId = (int) $pdo->lastInsertId();

    $insAi = $pdo->prepare(
        "INSERT INTO messages (session_id, role, content, emotion, emoji, explanation, suggestion, input_mode)
         VALUES (?, 'assistant', ?, ?, ?, ?, ?, 'text')"
    );
    $insAi->execute([$sessionId, $reply, $emotion, $emoji, $explanation, $suggestion]);
    $aiMsgId = (int) $pdo->lastInsertId();

    $newTitle = ($session['title'] !== 'New Conversation') ? $session['title'] : $shortTitle;
    $updConv = $pdo->prepare(
        'UPDATE conversations SET title = ?, last_emotion = ?, last_emoji = ? WHERE id = ?'
    );
    $updConv->execute([$newTitle, $emotion, $emoji, $sessionId]);

    $pdo->commit();

    $fetchMsg = $pdo->prepare('SELECT * FROM messages WHERE id = ?');
    $fetchMsg->execute([$userMsgId]);
    $userRow = $fetchMsg->fetch();

    $fetchMsg->execute([$aiMsgId]);
    $aiRow = $fetchMsg->fetch();

    echo json_encode([
        'session_id'        => $sessionId,
        'user_message'      => $userRow,
        'assistant_message' => $aiRow,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Chat API error: ' . $e->getMessage());
    sendJsonError('Server error while processing your message. Check database and PHP logs.', 500);
}
