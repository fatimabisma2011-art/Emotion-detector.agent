-- Emotion Clone AI Agent - MySQL Database Schema
-- Import this file via phpMyAdmin or MySQL CLI before using the PHP website.

CREATE DATABASE IF NOT EXISTS emotion_clone
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE emotion_clone;

CREATE TABLE IF NOT EXISTS conversations (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  title VARCHAR(120) NOT NULL DEFAULT 'New Conversation',
  last_emotion VARCHAR(50) DEFAULT NULL,
  last_emoji VARCHAR(16) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS messages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id VARCHAR(64) NOT NULL,
  role ENUM('user', 'assistant') NOT NULL,
  content TEXT NOT NULL,
  emotion VARCHAR(50) DEFAULT NULL,
  emoji VARCHAR(16) DEFAULT NULL,
  explanation TEXT DEFAULT NULL,
  suggestion TEXT DEFAULT NULL,
  input_mode ENUM('text', 'voice') NOT NULL DEFAULT 'text',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_messages_session (session_id, id),
  CONSTRAINT fk_messages_conversation
    FOREIGN KEY (session_id) REFERENCES conversations(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
