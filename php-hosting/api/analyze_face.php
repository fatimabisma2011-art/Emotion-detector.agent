<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/../config/secrets.php';

function sendFaceError(string $message, int $code = 400): void
{
    http_response_code($code);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendFaceError('Method not allowed.', 405);
}

$body = json_decode((string) file_get_contents('php://input'), true);
$imageDataUrl = (string) ($body['image'] ?? '');

if (!preg_match('/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/=]+)$/', $imageDataUrl, $matches)) {
    sendFaceError('Invalid webcam frame format.', 400);
}

$mimeType = $matches[1];
$base64Data = $matches[2];
if (strlen($base64Data) > 2500000) {
    sendFaceError('Captured image is too large.', 400);
}

if (GEMINI_API_KEY === '' || GEMINI_API_KEY === 'YOUR_GEMINI_API_KEY') {
    sendFaceError('Gemini API key is not configured yet. Update config/secrets.php.', 500);
}

$payload = [
    'contents' => [
        [
            'role' => 'user',
            'parts' => [
                [
                    'inlineData' => [
                        'mimeType' => $mimeType,
                        'data'     => $base64Data,
                    ],
                ],
                [
                    'text' => 'Inspect this webcam photo honestly. If no clear human face is visible, set faceDetected=false and explain honestly. If a face IS visible, set faceDetected=true, classify the expression into Happiness, Sadness, Anger, Fear, Stress, Excitement, Loneliness, Confusion, Calm, or Neutral, with a matching emoji and 1-sentence explanation.',
                ],
            ],
        ],
    ],
    'generationConfig' => [
        'responseMimeType' => 'application/json',
        'responseSchema' => [
            'type' => 'OBJECT',
            'properties' => [
                'faceDetected' => ['type' => 'BOOLEAN'],
                'emotion'      => ['type' => 'STRING'],
                'emoji'        => ['type' => 'STRING'],
                'explanation'  => ['type' => 'STRING'],
            ],
            'required' => ['faceDetected', 'emotion', 'emoji', 'explanation'],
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
    sendFaceError('Could not connect to AI service: ' . $curlError, 502);
}

$decoded = json_decode($rawResponse, true);
if ($httpStatus >= 400 || !is_array($decoded)) {
    sendFaceError($decoded['error']['message'] ?? 'Facial analysis failed.', 502);
}

$textJson = $decoded['candidates'][0]['content']['parts'][0]['text'] ?? '';
$result = json_decode(trim((string) $textJson), true);
if (!is_array($result)) {
    sendFaceError('Invalid response from facial analysis.', 502);
}

echo json_encode($result, JSON_UNESCAPED_UNICODE);
