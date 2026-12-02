<?php
declare(strict_types=1);
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Emotion Clone AI Agent — Your Emotions Matter</title>
  <meta name="description" content="An empathetic AI companion that understands your emotions through text, voice, and facial expressions." />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="assets/css/style.css" />
</head>
<body>
  <canvas id="cheersCanvas" class="cheers-canvas" aria-hidden="true"></canvas>

  <div class="app-shell">
    <!-- Top Bar -->
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" id="mobileMenuBtn" class="icon-btn mobile-only" aria-label="Open chat history">☰</button>
        <a href="index.php" class="brand">❤️ Emotion Clone</a>
      </div>
      <nav class="topbar-nav">
        <button type="button" id="toggleFaceNavBtn" class="nav-link">Face Scan</button>
      </nav>
      <div class="topbar-actions">
        <button type="button" id="themeToggleBtn" class="icon-btn" aria-label="Toggle light or dark mode" title="Toggle light/dark mode">🌙</button>
        <button type="button" id="newChatHeaderBtn" class="btn-primary">New Chat</button>
      </div>
    </header>

    <div class="workspace">
      <!-- Chat History Sidebar -->
      <aside id="historySidebar" class="sidebar">
        <div class="sidebar-header">
          <span>Chat History</span>
          <div class="sidebar-header-actions">
            <button type="button" id="newChatSidebarBtn" class="btn-small">+ New</button>
            <button type="button" id="closeSidebarBtn" class="icon-btn mobile-only" aria-label="Close history">✕</button>
          </div>
        </div>
        <div id="sessionList" class="session-list">
          <p class="empty-note">Loading conversations...</p>
        </div>
      </aside>
      <div id="sidebarBackdrop" class="backdrop hidden"></div>

      <!-- Main Chat Area -->
      <main class="main-area">
        <div class="chat-scroll" id="chatScroll">
          <div class="chat-container">
            <section class="hero">
              <div class="hero-top-row">
                <h1>
                  <span class="text-2d" style="animation-delay: 0ms;">Your</span>
                  <span class="text-2d hero-accent" style="animation-delay: 90ms;">Emotions</span>
                  <span class="text-2d" style="animation-delay: 180ms;">Matter</span>
                  <span class="heart-beat" aria-hidden="true">❤️</span>
                </h1>
                <div class="cheer-actions">
                  <button type="button" class="btn-cheer" data-emojis="🎉,🥳,✨,🌟,👏">🎉 Cheer</button>
                  <button type="button" class="btn-cheer" data-emojis="💖,🫂,❤️,🌸,✨">💖 Hug</button>
                  <button type="button" class="btn-cheer" data-emojis="🌈,☀️,🦋,💫,😊">🌈 Vibes</button>
                </div>
              </div>
              <p class="text-2d" style="animation-delay: 240ms;">
                Share how you feel by typing, speaking into your microphone, or scanning your facial expression.
                Emotion Clone listens with care and responds naturally to support you.
              </p>
            </section>

            <!-- Webcam Face Scan Panel -->
            <section id="facePanel" class="face-panel hidden">
              <div class="face-panel-head">
                <strong>Facial Expression Detection</strong>
                <button type="button" id="closeFaceBtn" class="btn-ghost">Close</button>
              </div>
              <div class="face-panel-grid">
                <div class="video-box">
                  <video id="webcamVideo" muted playsinline></video>
                  <p id="cameraStatus" class="camera-status">Starting camera...</p>
                </div>
                <div class="face-controls">
                  <p class="muted-text">
                    Your webcam preview stays private in your browser until you click Scan Expression.
                  </p>
                  <button type="button" id="scanFaceBtn" class="btn-primary" disabled>Scan Expression</button>
                  <div id="faceResultBox" class="face-result hidden"></div>
                </div>
              </div>
            </section>

            <!-- Active Facial Cue Banner -->
            <div id="activeFaceCue" class="cue-banner hidden">
              <span id="activeFaceCueText"></span>
              <button type="button" id="clearFaceCueBtn" class="btn-ghost" aria-label="Clear facial cue">✕</button>
            </div>

            <!-- Live Emotion Insight Card -->
            <section id="emotionInsight" class="emotion-insight hidden">
              <span id="insightEmoji" class="insight-emoji" aria-hidden="true">💭</span>
              <div class="insight-body">
                <div id="insightTitle" class="insight-title"></div>
                <p id="insightExplanation" class="insight-explanation"></p>
                <p id="insightSuggestion" class="insight-suggestion"></p>
              </div>
            </section>

            <!-- Starter Prompts (when empty) -->
            <section id="starterSection" class="starter-section">
              <p class="muted-text">Not sure where to begin? Try one of these or write in your own words:</p>
              <div class="starter-grid">
                <button type="button" class="starter-btn" data-prompt="I'm feeling a bit overwhelmed with everything on my plate today.">
                  I'm feeling a bit overwhelmed with everything on my plate today.
                </button>
                <button type="button" class="starter-btn" data-prompt="I just got great news and feel super excited!">
                  I just got great news and feel super excited!
                </button>
                <button type="button" class="starter-btn" data-prompt="Honestly, I feel lonely and could use someone to talk to.">
                  Honestly, I feel lonely and could use someone to talk to.
                </button>
                <button type="button" class="starter-btn" data-prompt="I'm frustrated about something and trying to calm down.">
                  I'm frustrated about something and trying to calm down.
                </button>
              </div>
            </section>

            <!-- Chat Messages -->
            <div id="messageList" class="message-list"></div>

            <!-- Typing & Loading Wave Indicator -->
            <div id="typingIndicator" class="typing-row hidden">
              <div class="typing-bubble" aria-label="Emotion Clone is typing">
                <span class="wave-bars" aria-hidden="true">
                  <span class="wave"></span>
                  <span class="wave"></span>
                  <span class="wave"></span>
                  <span class="wave"></span>
                </span>
                <span id="loadingStatusText" class="loading-status-text">Listening closely to your words...</span>
                <span class="dots-wrap">
                  <span class="dot"></span>
                  <span class="dot"></span>
                  <span class="dot"></span>
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Composer -->
        <footer class="composer-wrap">
          <div class="chat-container">
            <div id="errorBanner" class="error-banner hidden" role="alert">
              <span id="errorText"></span>
              <button type="button" id="dismissErrorBtn" class="btn-ghost" aria-label="Dismiss error">✕</button>
            </div>

            <form id="chatForm" class="composer-box">
              <textarea
                id="messageInput"
                rows="2"
                placeholder="Share how you are feeling right now..."
                aria-label="Share how you are feeling"
              ></textarea>
              <div class="composer-toolbar">
                <div class="tool-buttons">
                  <button type="button" id="voiceBtn" class="btn-tool">🎤 Voice</button>
                  <button type="button" id="faceBtn" class="btn-tool">📷 Face</button>
                  <button type="button" id="clearChatBtn" class="btn-tool" disabled>🧹 Clear Chat</button>
                </div>
                <button type="submit" id="sendBtn" class="btn-primary">Send</button>
              </div>
            </form>
          </div>
        </footer>
      </main>
    </div>
  </div>

  <script src="assets/js/app.js"></script>
</body>
</html>
