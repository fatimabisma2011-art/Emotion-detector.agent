<?php
// Server-side API configuration (NEVER expose this file or key to browser JavaScript)
// Replace YOUR_GEMINI_API_KEY with your Google AI Studio Gemini API key,
// or set the GEMINI_API_KEY environment variable on your hosting server.

$envKey = getenv('GEMINI_API_KEY');
define('GEMINI_API_KEY', ($envKey !== false && trim($envKey) !== '') ? trim($envKey) : 'YOUR_GEMINI_API_KEY');
define('GEMINI_MODEL', 'gemini-2.5-flash');
