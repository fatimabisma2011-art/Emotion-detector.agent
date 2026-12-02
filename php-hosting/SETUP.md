# Emotion Clone AI Agent — PHP & MySQL Setup Guide

Follow these steps to upload and run the PHP + MySQL version on your hosting server (cPanel, Apache, Nginx, or local XAMPP/Laragon).

## 1. Files Included
- `index.php` — Main responsive website (`Your Emotions Matter ❤️`)
- `database.sql` — MySQL database & table schema (`conversations` and `messages`)
- `config/database.php` — PDO MySQL connection settings
- `config/secrets.php` — Server-side Gemini API key configuration (never exposed to browser JS)
- `api/chat.php` — Emotion analysis + empathetic AI reply + MySQL storage
- `api/analyze_face.php` — Optional webcam facial expression analysis
- `api/history.php` — Load, create, clear, and delete chat history
- `assets/css/style.css` & `assets/js/app.js` — Styling, animations, dark mode, voice & webcam handlers

## 2. Create and Import the MySQL Database
1. Open **phpMyAdmin** (or MySQL CLI) on your hosting control panel.
2. Create a database (for example, `emotion_clone`) with `utf8mb4_unicode_ci` collation.
3. Import `database.sql` into that database.

## 3. Configure Database & Gemini API Key
1. Open `config/database.php` and update:
   - `DB_HOST` (usually `localhost`)
   - `DB_NAME` (your database name)
   - `DB_USER` (your MySQL username)
   - `DB_PASS` (your MySQL password)
2. Open `config/secrets.php` and replace `YOUR_GEMINI_API_KEY` with your Gemini API key from Google AI Studio (or set `GEMINI_API_KEY` as a server environment variable).

## 4. Upload to Your Server
1. Upload the entire contents of `php-hosting/` into your server's `public_html/` (or subfolder) via FTP or cPanel File Manager.
2. Ensure PHP 8.0+ with `pdo_mysql` and `curl` extensions is enabled (standard on almost all hosts).
3. Use **HTTPS** so browser microphone (Voice) and webcam (Face Scan) permissions work properly.
