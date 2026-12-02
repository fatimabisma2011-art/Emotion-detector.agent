<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/../config/database.php';

function jsonError(string $message, int $code = 400): void
{
    http_response_code($code);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function isValidSessionId(string $id): bool
{
    return (bool) preg_match('/^[a-zA-Z0-9_-]{8,64}$/', $id);
}

try {
    $pdo = getDbConnection();
    $action = $_GET['action'] ?? $_POST['action'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    // List all conversations
    if ($method === 'GET' && $action === 'list') {
        $stmt = $pdo->query(
            'SELECT c.id, c.title, c.last_emotion, c.last_emoji, c.created_at, c.updated_at,
                    COUNT(m.id) AS message_count
             FROM conversations c
             LEFT JOIN messages m ON m.session_id = c.id
             GROUP BY c.id
             ORDER BY c.updated_at DESC'
        );
        echo json_encode(['sessions' => $stmt->fetchAll()], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // Load messages for one conversation
    if ($method === 'GET' && $action === 'messages') {
        $sessionId = trim((string) ($_GET['session_id'] ?? ''));
        if (!isValidSessionId($sessionId)) {
            jsonError('Invalid conversation ID.', 400);
        }

        $check = $pdo->prepare('SELECT id, title, last_emotion, last_emoji FROM conversations WHERE id = ?');
        $check->execute([$sessionId]);
        $session = $check->fetch();
        if (!$session) {
            jsonError('Conversation not found.', 404);
        }

        $stmt = $pdo->prepare(
            'SELECT id, session_id, role, content, emotion, emoji, explanation, suggestion, input_mode, created_at
             FROM messages WHERE session_id = ? ORDER BY id ASC'
        );
        $stmt->execute([$sessionId]);
        echo json_encode([
            'session' => $session,
            'messages' => $stmt->fetchAll(),
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $body = json_decode((string) file_get_contents('php://input'), true) ?? [];

    // Create a new conversation
    if ($method === 'POST' && $action === 'create') {
        $sessionId = bin2hex(random_bytes(16));
        $stmt = $pdo->prepare('INSERT INTO conversations (id, title) VALUES (?, ?)');
        $stmt->execute([$sessionId, 'New Conversation']);

        echo json_encode([
            'session' => [
                'id'            => $sessionId,
                'title'         => 'New Conversation',
                'last_emotion'  => null,
                'last_emoji'    => null,
                'message_count' => 0,
                'updated_at'    => date('Y-m-d H:i:s'),
            ],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // Clear messages in a conversation
    if ($method === 'POST' && $action === 'clear') {
        $sessionId = trim((string) ($body['session_id'] ?? ''));
        if (!isValidSessionId($sessionId)) {
            jsonError('Invalid conversation ID.', 400);
        }

        $pdo->prepare('DELETE FROM messages WHERE session_id = ?')->execute([$sessionId]);
        $pdo->prepare(
            "UPDATE conversations SET title = 'New Conversation', last_emotion = NULL, last_emoji = NULL WHERE id = ?"
        )->execute([$sessionId]);

        echo json_encode(['ok' => true]);
        exit;
    }

    // Delete a conversation
    if ($method === 'POST' && $action === 'delete') {
        $sessionId = trim((string) ($body['session_id'] ?? ''));
        if (!isValidSessionId($sessionId)) {
            jsonError('Invalid conversation ID.', 400);
        }

        $stmt = $pdo->prepare('DELETE FROM conversations WHERE id = ?');
        $stmt->execute([$sessionId]);
        echo json_encode(['ok' => true]);
        exit;
    }

    jsonError('Unsupported action.', 400);
} catch (Throwable $e) {
    error_log('History API error: ' . $e->getMessage());
    jsonError('Database error while managing chat history. Check config/database.php.', 500);
}
