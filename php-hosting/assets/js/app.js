(() => {
  'use strict';

  const state = {
    sessionId: null,
    sessions: [],
    messages: [],
    inputMode: 'text',
    sending: false,
    listening: false,
    recognition: null,
    mediaStream: null,
    activeFaceCue: null,
  };

  const els = {
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    mobileMenuBtn: document.getElementById('mobileMenuBtn'),
    closeSidebarBtn: document.getElementById('closeSidebarBtn'),
    sidebar: document.getElementById('historySidebar'),
    backdrop: document.getElementById('sidebarBackdrop'),
    sessionList: document.getElementById('sessionList'),
    newChatHeaderBtn: document.getElementById('newChatHeaderBtn'),
    newChatSidebarBtn: document.getElementById('newChatSidebarBtn'),
    toggleFaceNavBtn: document.getElementById('toggleFaceNavBtn'),
    facePanel: document.getElementById('facePanel'),
    closeFaceBtn: document.getElementById('closeFaceBtn'),
    webcamVideo: document.getElementById('webcamVideo'),
    cameraStatus: document.getElementById('cameraStatus'),
    scanFaceBtn: document.getElementById('scanFaceBtn'),
    faceResultBox: document.getElementById('faceResultBox'),
    activeFaceCue: document.getElementById('activeFaceCue'),
    activeFaceCueText: document.getElementById('activeFaceCueText'),
    clearFaceCueBtn: document.getElementById('clearFaceCueBtn'),
    emotionInsight: document.getElementById('emotionInsight'),
    insightEmoji: document.getElementById('insightEmoji'),
    insightTitle: document.getElementById('insightTitle'),
    insightExplanation: document.getElementById('insightExplanation'),
    insightSuggestion: document.getElementById('insightSuggestion'),
    starterSection: document.getElementById('starterSection'),
    messageList: document.getElementById('messageList'),
    typingIndicator: document.getElementById('typingIndicator'),
    chatScroll: document.getElementById('chatScroll'),
    errorBanner: document.getElementById('errorBanner'),
    errorText: document.getElementById('errorText'),
    dismissErrorBtn: document.getElementById('dismissErrorBtn'),
    chatForm: document.getElementById('chatForm'),
    messageInput: document.getElementById('messageInput'),
    voiceBtn: document.getElementById('voiceBtn'),
    faceBtn: document.getElementById('faceBtn'),
    clearChatBtn: document.getElementById('clearChatBtn'),
    sendBtn: document.getElementById('sendBtn'),
  };

  function showError(msg) {
    els.errorText.textContent = msg;
    els.errorBanner.classList.remove('hidden');
  }

  function hideError() {
    els.errorBanner.classList.add('hidden');
    els.errorText.textContent = '';
  }

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    els.themeToggleBtn.textContent = isDark ? '☀️' : '🌙';
    try {
      localStorage.setItem('emotion_clone_theme', theme);
    } catch (_) {}
  }

  const savedTheme = (() => {
    try {
      return localStorage.getItem('emotion_clone_theme');
    } catch (_) {
      return null;
    }
  })();
  applyTheme(savedTheme === 'dark' ? 'dark' : 'light');

  els.themeToggleBtn.addEventListener('click', () => {
    const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
    applyTheme(next);
  });

  function openMobileSidebar() {
    els.sidebar.classList.add('open');
    els.backdrop.classList.remove('hidden');
  }

  function closeMobileSidebar() {
    els.sidebar.classList.remove('open');
    els.backdrop.classList.add('hidden');
  }

  els.mobileMenuBtn.addEventListener('click', openMobileSidebar);
  els.closeSidebarBtn.addEventListener('click', closeMobileSidebar);
  els.backdrop.addEventListener('click', closeMobileSidebar);
  els.dismissErrorBtn.addEventListener('click', hideError);

  function renderSessions() {
    els.sessionList.textContent = '';
    if (!state.sessions.length) {
      const p = document.createElement('p');
      p.className = 'empty-note';
      p.textContent = 'No saved chats yet. Start typing below to save your first conversation.';
      els.sessionList.appendChild(p);
      return;
    }

    state.sessions.forEach((s) => {
      const item = document.createElement('div');
      item.className = 'session-item' + (s.id === state.sessionId ? ' active' : '');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'session-btn';
      btn.addEventListener('click', () => {
        loadMessages(s.id);
        closeMobileSidebar();
      });

      const title = document.createElement('span');
      title.className = 'session-title';
      title.textContent = `${s.last_emoji || '💬'} ${s.title || 'New Conversation'}`;

      const meta = document.createElement('span');
      meta.className = 'session-meta';
      meta.textContent = `${s.last_emotion || 'Ready'} · ${s.message_count || 0} msgs`;

      btn.appendChild(title);
      btn.appendChild(meta);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-ghost';
      delBtn.title = 'Delete conversation';
      delBtn.textContent = '🗑';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteSession(s.id);
      });

      item.appendChild(btn);
      item.appendChild(delBtn);
      els.sessionList.appendChild(item);
    });
  }

  function renderMessages() {
    els.messageList.textContent = '';
    const hasMessages = state.messages.length > 0;
    els.starterSection.classList.toggle('hidden', hasMessages);
    els.clearChatBtn.disabled = !hasMessages || state.sending;

    let latestAi = null;
    state.messages.forEach((m) => {
      if (m.role === 'assistant' && m.emotion) {
        latestAi = m;
      }

      const row = document.createElement('div');
      row.className = `msg-row ${m.role}`;

      const bubble = document.createElement('div');
      bubble.className = 'msg-bubble';
      bubble.textContent = m.content;

      const meta = document.createElement('div');
      meta.className = 'msg-meta';
      const parts = [m.role === 'user' ? 'You' : 'Emotion Clone'];
      if (m.emotion) parts.push(`${m.emoji || ''} ${m.emotion}`.trim());
      if (m.input_mode === 'voice') parts.push('Voice');
      meta.textContent = parts.join(' · ');

      row.appendChild(bubble);
      row.appendChild(meta);
      els.messageList.appendChild(row);
    });

    if (latestAi) {
      els.emotionInsight.classList.remove('hidden');
      els.insightEmoji.textContent = latestAi.emoji || '💭';
      els.insightTitle.textContent = `Detected Emotion: ${latestAi.emotion}`;
      els.insightExplanation.textContent = latestAi.explanation || '';
      els.insightSuggestion.textContent = latestAi.suggestion ? `Gentle suggestion: ${latestAi.suggestion}` : '';
    } else {
      els.emotionInsight.classList.add('hidden');
    }

    els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
  }

  async function fetchSessions(selectFirst = false) {
    try {
      const res = await fetch('api/history.php?action=list');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load chat history.');
      state.sessions = data.sessions || [];
      renderSessions();
      if (selectFirst && state.sessions.length > 0 && !state.sessionId) {
        await loadMessages(state.sessions[0].id);
      }
    } catch (err) {
      showError(err.message);
    }
  }

  async function loadMessages(sessionId) {
    hideError();
    state.sessionId = sessionId;
    renderSessions();
    try {
      const res = await fetch(`api/history.php?action=messages&session_id=${encodeURIComponent(sessionId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load messages.');
      state.messages = data.messages || [];
      renderMessages();
    } catch (err) {
      showError(err.message);
    }
  }

  async function createNewChat() {
    hideError();
    try {
      const res = await fetch('api/history.php?action=create', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start new chat.');
      state.sessionId = data.session.id;
      state.messages = [];
      state.activeFaceCue = null;
      els.activeFaceCue.classList.add('hidden');
      await fetchSessions(false);
      renderMessages();
      els.messageInput.focus();
    } catch (err) {
      showError(err.message);
    }
  }

  async function clearCurrentChat() {
    if (!state.sessionId || !state.messages.length) return;
    hideError();
    try {
      const res = await fetch('api/history.php?action=clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: state.sessionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not clear chat.');
      state.messages = [];
      renderMessages();
      await fetchSessions(false);
    } catch (err) {
      showError(err.message);
    }
  }

  async function deleteSession(sessionId) {
    hideError();
    try {
      const res = await fetch('api/history.php?action=delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete chat.');
      if (state.sessionId === sessionId) {
        state.sessionId = null;
        state.messages = [];
      }
      await fetchSessions(true);
      renderMessages();
    } catch (err) {
      showError(err.message);
    }
  }

  async function sendMessage(overrideText = null) {
    const text = (overrideText !== null ? overrideText : els.messageInput.value).trim();
    if (!text || state.sending) return;

    if (state.listening && state.recognition) {
      state.recognition.stop();
    }

    hideError();
    state.sending = true;
    els.sendBtn.disabled = true;
    if (overrideText === null) els.messageInput.value = '';

    const tempMsg = { role: 'user', content: text, input_mode: state.inputMode };
    state.messages.push(tempMsg);
    renderMessages();
    els.typingIndicator.classList.remove('hidden');
    els.chatScroll.scrollTop = els.chatScroll.scrollHeight;

    try {
      const res = await fetch('api/chat.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: state.sessionId,
          message: text,
          input_mode: state.inputMode,
          face_emotion: state.activeFaceCue
            ? `${state.activeFaceCue.emotion} (${state.activeFaceCue.explanation})`
            : '',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate AI response.');

      state.sessionId = data.session_id;
      state.messages.pop();
      state.messages.push(data.user_message, data.assistant_message);
      state.inputMode = 'text';
      await fetchSessions(false);
    } catch (err) {
      state.messages.pop();
      if (overrideText === null) els.messageInput.value = text;
      showError(err.message);
    } finally {
      state.sending = false;
      els.sendBtn.disabled = false;
      els.typingIndicator.classList.add('hidden');
      renderMessages();
    }
  }

  // Voice Recognition
  els.voiceBtn.addEventListener('click', () => {
    hideError();
    if (state.listening && state.recognition) {
      state.recognition.stop();
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showError('Voice input is not supported in this browser. Please try Chrome, Edge, or Safari, or type your message.');
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      els.messageInput.value = transcript.trimStart();
      state.inputMode = 'voice';
    };

    recognition.onerror = (event) => {
      state.listening = false;
      els.voiceBtn.classList.remove('active');
      els.voiceBtn.textContent = '🎤 Voice';
      if (event.error === 'not-allowed') {
        showError('Microphone access was denied. Allow permission to use voice input.');
      } else if (event.error !== 'aborted') {
        showError(`Voice recognition stopped (${event.error}).`);
      }
    };

    recognition.onend = () => {
      state.listening = false;
      els.voiceBtn.classList.remove('active');
      els.voiceBtn.textContent = '🎤 Voice';
    };

    state.recognition = recognition;
    state.listening = true;
    els.voiceBtn.classList.add('active');
    els.voiceBtn.textContent = '⏹ Stop Voice';
    recognition.start();
  });

  // Webcam Face Detection
  function stopCamera() {
    if (state.mediaStream) {
      state.mediaStream.getTracks().forEach((t) => t.stop());
      state.mediaStream = null;
    }
    els.webcamVideo.srcObject = null;
    els.scanFaceBtn.disabled = true;
  }

  async function openFacePanel() {
    els.facePanel.classList.remove('hidden');
    els.faceResultBox.classList.add('hidden');
    els.cameraStatus.classList.remove('hidden');
    els.cameraStatus.textContent = 'Requesting camera permission...';

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      els.cameraStatus.textContent = 'Webcam access is not supported in this browser or requires HTTPS.';
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      state.mediaStream = stream;
      els.webcamVideo.srcObject = stream;
      await els.webcamVideo.play().catch(() => {});
      els.cameraStatus.classList.add('hidden');
      els.scanFaceBtn.disabled = false;
    } catch (err) {
      els.cameraStatus.textContent =
        err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow access to scan facial expressions.'
          : 'No webcam was detected or camera access failed.';
    }
  }

  function closeFacePanel() {
    stopCamera();
    els.facePanel.classList.add('hidden');
  }

  els.faceBtn.addEventListener('click', () => {
    if (els.facePanel.classList.contains('hidden')) openFacePanel();
    else closeFacePanel();
  });
  els.toggleFaceNavBtn.addEventListener('click', () => {
    if (els.facePanel.classList.contains('hidden')) openFacePanel();
    else closeFacePanel();
  });
  els.closeFaceBtn.addEventListener('click', closeFacePanel);

  els.scanFaceBtn.addEventListener('click', async () => {
    const video = els.webcamVideo;
    if (!video.videoWidth) return;

    els.scanFaceBtn.disabled = true;
    els.scanFaceBtn.textContent = 'Analyzing...';
    hideError();

    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(480, video.videoWidth);
      canvas.height = Math.round((video.videoHeight / video.videoWidth) * canvas.width);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);

      const res = await fetch('api/analyze_face.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Facial analysis failed.');

      els.faceResultBox.classList.remove('hidden');
      els.faceResultBox.textContent = `${data.emoji || '💭'} ${
        data.faceDetected ? `Detected: ${data.emotion}` : 'No clear face detected'
      } — ${data.explanation}`;

      if (data.faceDetected) {
        state.activeFaceCue = data;
        els.activeFaceCueText.textContent = `${data.emoji} Active face cue: ${data.emotion} — ${data.explanation}`;
        els.activeFaceCue.classList.remove('hidden');
      }
    } catch (err) {
      showError(err.message);
    } finally {
      els.scanFaceBtn.disabled = false;
      els.scanFaceBtn.textContent = 'Scan Expression';
    }
  });

  els.clearFaceCueBtn.addEventListener('click', () => {
    state.activeFaceCue = null;
    els.activeFaceCue.classList.add('hidden');
  });

  els.chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage();
  });

  els.messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  document.querySelectorAll('.starter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sendMessage(btn.getAttribute('data-prompt') || '');
    });
  });

  const cheersCanvas = document.getElementById('cheersCanvas');
  const loadingStatusText = document.getElementById('loadingStatusText');
  const loadingPhrases = [
    'Listening closely to your words...',
    'Sensing your emotional tone...',
    'Preparing a warm, supportive reply...',
  ];
  let loadingTimer = null;
  const cheerParticles = [];
  let cheerRaf = null;

  function launchCheers(emojis) {
    if (!cheersCanvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = cheersCanvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cheersCanvas.width = window.innerWidth * dpr;
    cheersCanvas.height = window.innerHeight * dpr;

    const palette = ['#e11d48', '#6366f1', '#f59e0b', '#10b981', '#ec4899', '#38bdf8'];
    const ox = window.innerWidth * 0.5;
    const oy = window.innerHeight * 0.62;

    for (let i = 0; i < 34; i += 1) {
      const isEmoji = i % 3 === 0;
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = 5 + Math.random() * 8;
      cheerParticles.push({
        x: ox + (Math.random() - 0.5) * 160,
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.15,
        alpha: 1,
        color: palette[i % palette.length],
        emoji: isEmoji ? emojis[i % emojis.length] : null,
      });
    }

    const tick = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      for (let i = cheerParticles.length - 1; i >= 0; i -= 1) {
        const p = cheerParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24;
        p.vx *= 0.985;
        p.rot += p.vr;
        p.alpha -= 0.012;

        if (p.alpha <= 0.02 || p.y > h + 40) {
          cheerParticles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (p.emoji) {
          ctx.font = '24px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.emoji, 0, 0);
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(-4, -3, 8, 6);
        }
        ctx.restore();
      }

      if (cheerParticles.length > 0) {
        cheerRaf = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
        cheerRaf = null;
      }
    };

    if (!cheerRaf) {
      cheerRaf = window.requestAnimationFrame(tick);
    }
  }

  document.querySelectorAll('.btn-cheer').forEach((btn) => {
    btn.addEventListener('click', () => {
      const list = (btn.getAttribute('data-emojis') || '🎉,✨,💖').split(',');
      launchCheers(list);
    });
  });

  els.newChatHeaderBtn.addEventListener('click', () => {
    createNewChat();
  });
  els.newChatSidebarBtn.addEventListener('click', () => {
    createNewChat();
    closeMobileSidebar();
  });
  els.clearChatBtn.addEventListener('click', clearCurrentChat);

  const origSend = sendMessage;
  void origSend;

  // Rotate loading status phrases while typing indicator is visible
  const observer = new MutationObserver(() => {
    const isVisible = !els.typingIndicator.classList.contains('hidden');
    if (isVisible && !loadingTimer) {
      let idx = 0;
      loadingTimer = window.setInterval(() => {
        idx = (idx + 1) % loadingPhrases.length;
        if (loadingStatusText) loadingStatusText.textContent = loadingPhrases[idx];
      }, 1500);
    } else if (!isVisible && loadingTimer) {
      window.clearInterval(loadingTimer);
      loadingTimer = null;
      if (loadingStatusText) loadingStatusText.textContent = loadingPhrases[0];
    }
  });
  observer.observe(els.typingIndicator, { attributes: true, attributeFilter: ['class'] });

  // Trigger cheers automatically when positive emotion insight appears
  const insightObserver = new MutationObserver(() => {
    if (!els.emotionInsight.classList.contains('hidden')) {
      const title = els.insightTitle.textContent || '';
      if (/Happiness|Excitement|Gratitude/i.test(title)) {
        launchCheers([els.insightEmoji.textContent || '🎉', '✨', '🥳', '💖']);
      }
    }
  });
  insightObserver.observe(els.emotionInsight, { attributes: true, attributeFilter: ['class'] });

  fetchSessions(true);
})();
