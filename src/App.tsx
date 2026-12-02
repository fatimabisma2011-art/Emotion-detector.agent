import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Eraser,
  Heart,
  Loader2,
  Menu,
  Mic,
  MicOff,
  Moon,
  PartyPopper,
  Send,
  Sun,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatSession, FaceAnalysisResult } from './types';
import { HistorySidebar } from './components/HistorySidebar';
import { FaceScanPanel } from './components/FaceScanPanel';
import { EmotionGuideView } from './components/EmotionGuideView';
import { CheersCanvas, type CheerBurst } from './components/CheersCanvas';
import { EmotionSlides } from './components/EmotionSlides';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionResultEvent {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [subIndex: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionErrorEvent {
  error: string;
}

const POSITIVE_EMOTIONS = new Set(['Happiness', 'Excitement', 'Gratitude']);

const LOADING_MESSAGES = [
  'Listening closely to your words...',
  'Sensing your emotional tone...',
  'Preparing a warm, supportive reply...',
];

const CHEER_BUTTONS = [
  { label: 'Cheer', emoji: '🎉', emojis: ['🎉', '🥳', '✨', '🌟', '👏'] },
  { label: 'Warm Hug', emoji: '💖', emojis: ['💖', '🫂', '❤️', '🌸', '✨'] },
  { label: 'Good Vibes', emoji: '🌈', emojis: ['🌈', '☀️', '🦋', '💫', '😊'] },
];

function formatTime(dateStr: string): string {
  const normalized = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function AnimatedReplyText({ text, animate }: { text: string; animate: boolean }) {
  if (!animate) {
    return <p className="whitespace-pre-wrap break-words">{text}</p>;
  }
  const tokens = text.split(/(\s+)/);
  let wordIndex = 0;
  return (
    <p className="whitespace-pre-wrap break-words">
      {tokens.map((token, idx) => {
        if (/^\s+$/.test(token)) {
          return <span key={idx}>{token}</span>;
        }
        const delayMs = Math.min(wordIndex * 26, 650);
        wordIndex += 1;
        return (
          <span
            key={idx}
            className="animate-word-2d"
            style={{ animationDelay: `${delayMs}ms` }}
          >
            {token}
          </span>
        );
      })}
    </p>
  );
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem('emotion_clone_theme');
        if (saved === 'dark' || saved === 'light') return saved;
      } catch {
        // Ignore storage error
      }
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  });

  const [activeTab, setActiveTab] = useState<'chat' | 'guide'>('chat');
  const [showFacePanel, setShowFacePanel] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [newestAiId, setNewestAiId] = useState<number | null>(null);

  const [inputText, setInputText] = useState('');
  const [inputMode, setInputMode] = useState<'text' | 'voice'>('text');
  const [sending, setSending] = useState(false);
  const [loadingPhraseIdx, setLoadingPhraseIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Cheers & emoji burst state
  const [cheerBurst, setCheerBurst] = useState<CheerBurst | null>(null);

  // Voice detection state
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Optional active face cue from webcam scan
  const [activeFaceCue, setActiveFaceCue] = useState<FaceAnalysisResult | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const triggerCheer = (emojis: string[]) => {
    setCheerBurst({ id: Date.now() + Math.random(), emojis });
  };

  // Sync theme to document root
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('emotion_clone_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  // Rotate loading status messages while waiting for AI
  useEffect(() => {
    if (!sending) {
      setLoadingPhraseIdx(0);
      return;
    }
    const interval = window.setInterval(() => {
      setLoadingPhraseIdx((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 1500);
    return () => window.clearInterval(interval);
  }, [sending]);

  const loadSessionMessages = async (sessionId: string) => {
    setMessagesLoading(true);
    setErrorMsg(null);
    setNewestAiId(null);
    try {
      const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/messages`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load messages.');
      }
      setMessages((data.messages || []) as ChatMessage[]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open this conversation.');
    } finally {
      setMessagesLoading(false);
    }
  };

  const fetchSessions = async (selectFirstWithMessages = false) => {
    try {
      const res = await fetch('/api/sessions');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load chat history.');
      }
      const list = (data.sessions || []) as ChatSession[];
      setSessions(list);
      if (selectFirstWithMessages && list.length > 0) {
        const firstPopulated = list.find((s) => s.message_count > 0) || list[0];
        setActiveSessionId(firstPopulated.id);
        await loadSessionMessages(firstPopulated.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load chat history.');
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    void fetchSessions(true);
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSelectSession = async (sessionId: string) => {
    setActiveTab('chat');
    setActiveSessionId(sessionId);
    await loadSessionMessages(sessionId);
  };

  const handleNewChat = async () => {
    setActiveTab('chat');
    setErrorMsg(null);
    setActiveFaceCue(null);
    setNewestAiId(null);
    try {
      const res = await fetch('/api/sessions', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not create a new chat.');
      }
      const created = data.session as ChatSession;
      setSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
      setMessages([]);
      textareaRef.current?.focus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start a new conversation.');
    }
  };

  const handleClearChat = async () => {
    if (!activeSessionId || messages.length === 0) return;
    setErrorMsg(null);
    setNewestAiId(null);
    try {
      const res = await fetch(`/api/sessions/${encodeURIComponent(activeSessionId)}/clear`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not clear chat.');
      }
      setMessages([]);
      setActiveFaceCue(null);
      await fetchSessions(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not clear conversation.');
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not delete conversation.');
      }
      const remaining = sessions.filter((s) => s.id !== sessionId);
      setSessions(remaining);
      if (activeSessionId === sessionId) {
        setNewestAiId(null);
        if (remaining.length > 0) {
          setActiveSessionId(remaining[0].id);
          await loadSessionMessages(remaining[0].id);
        } else {
          setActiveSessionId(null);
          setMessages([]);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete conversation.');
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? inputText).trim();
    if (!text || sending) return;

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }

    setErrorMsg(null);
    setSending(true);
    if (!overrideText) {
      setInputText('');
    }

    const tempId = -Date.now();
    const optimisticUser: ChatMessage = {
      id: tempId,
      session_id: activeSessionId || 'pending',
      role: 'user',
      content: text,
      emotion: null,
      emoji: null,
      explanation: null,
      suggestion: null,
      input_mode: inputMode,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSessionId,
          message: text,
          inputMode,
          faceEmotion: activeFaceCue?.faceDetected
            ? `${activeFaceCue.emotion} (${activeFaceCue.explanation})`
            : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate a response.');
      }

      const returnedSessionId = data.sessionId as string;
      const savedUser = data.userMessage as ChatMessage;
      const savedAi = data.assistantMessage as ChatMessage;

      setActiveSessionId(returnedSessionId);
      setNewestAiId(savedAi.id);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        savedUser,
        savedAi,
      ]);
      setInputMode('text');

      if (savedAi.emotion && POSITIVE_EMOTIONS.has(savedAi.emotion)) {
        triggerCheer([savedAi.emoji || '🎉', '✨', '🥳', '💖', '🌟']);
      }

      await fetchSessions(false);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (!overrideText) {
        setInputText(text);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not reach the Emotion Clone AI service. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceInput = () => {
    setErrorMsg(null);

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setErrorMsg(
        'Voice input (Web Speech API) is not supported in this browser. Try Chrome, Edge, or Safari, or type your message below.'
      );
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0].transcript;
        }
        setInputText(transcript.trimStart());
        setInputMode('voice');
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMsg(
            'Microphone permission was denied. Please allow microphone access to use voice input.'
          );
        } else if (event.error === 'no-speech') {
          setErrorMsg('No speech was detected. Please try speaking closer to your microphone.');
        } else if (event.error !== 'aborted') {
          setErrorMsg(`Voice recognition stopped (${event.error}). You can type your feelings anytime.`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setErrorMsg('Could not start voice recognition in this browser.');
    }
  };

  const latestAiMessage = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant' && m.emotion);

  return (
    <div className="h-dvh flex flex-col bg-gradient-to-br from-rose-50/70 via-slate-50 to-indigo-50/50 dark:from-slate-950 dark:via-slate-950 dark:to-indigo-950/25 text-slate-900 dark:text-slate-100 transition-colors duration-200 overflow-hidden">
      {/* 2D Cheers & Emoji Celebration Canvas Overlay */}
      <CheersCanvas burst={cheerBurst} />

      {/* Clean 3-Zone Top Bar */}
      <header className="h-14 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open chat history"
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('chat');
            }}
            className="inline-flex items-center gap-2 text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            <Heart className="w-5 h-5 text-rose-600 dark:text-rose-400 fill-rose-600/15" aria-hidden="true" />
            <span>Emotion Clone</span>
          </a>
        </div>

        {/* Zone 2: Concise Navigation Links */}
        <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'chat'
                ? 'border-rose-600 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Conversation
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('chat');
              setShowFacePanel((prev) => !prev);
            }}
            className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors cursor-pointer ${
              showFacePanel && activeTab === 'chat'
                ? 'border-rose-600 text-rose-600 dark:text-rose-400'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Face Scan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'guide'
                ? 'border-rose-600 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Emotion Guide
          </button>
        </nav>

        {/* Zone 3: Theme Toggle & Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleNewChat}
            className="hidden sm:inline-flex items-center px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Chat
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <HistorySidebar
          sessions={sessions}
          activeSessionId={activeSessionId}
          loading={sessionsLoading}
          isOpenMobile={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onSelectSession={handleSelectSession}
          onNewChat={handleNewChat}
          onDeleteSession={handleDeleteSession}
        />

        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {activeTab === 'guide' ? (
            <div className="flex-1 overflow-y-auto">
              <EmotionGuideView />
            </div>
          ) : (
            <>
              {/* Scrollable Chat Viewport */}
              <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6 animate-slide-left">
                <div className="max-w-3xl mx-auto">
                  {/* Welcoming Banner with 2D Kinetic Text Animation */}
                  <section className="mb-6 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                        <span className="animate-text-2d" style={{ animationDelay: '0ms' }}>
                          Your
                        </span>{' '}
                        <span className="animate-text-2d text-rose-600 dark:text-rose-400" style={{ animationDelay: '90ms' }}>
                          Emotions
                        </span>{' '}
                        <span className="animate-text-2d" style={{ animationDelay: '180ms' }}>
                          Matter
                        </span>{' '}
                        <span className="animate-heart-beat" aria-hidden="true">
                          ❤️
                        </span>
                      </h1>

                      {/* Quick Cheers & Emoji Burst Buttons */}
                      <div className="flex items-center gap-1.5">
                        {CHEER_BUTTONS.map((btn) => (
                          <button
                            key={btn.label}
                            type="button"
                            onClick={() => triggerCheer(btn.emojis)}
                            title={`Launch ${btn.label} effect`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-rose-300 dark:hover:border-rose-700 hover:-translate-y-0.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <span aria-hidden="true">{btn.emoji}</span>
                            <span>{btn.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <p
                      className="mt-2 text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl animate-text-2d"
                      style={{ animationDelay: '240ms' }}
                    >
                      Share what is on your mind through text, voice, or an optional facial scan.
                      Emotion Clone listens without judgment, recognizes how you feel, and responds
                      with warm, supportive guidance.
                    </p>
                  </section>

                  {/* Collapsible Webcam Facial Expression Panel */}
                  {showFacePanel && (
                    <FaceScanPanel
                      onClose={() => setShowFacePanel(false)}
                      onEmotionDetected={(res) => {
                        setActiveFaceCue(res);
                        if (POSITIVE_EMOTIONS.has(res.emotion)) {
                          triggerCheer([res.emoji || '😊', '✨', '🎉']);
                        }
                      }}
                    />
                  )}

                  {/* Active Facial Expression Context Banner */}
                  {activeFaceCue?.faceDetected && (
                    <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-2.5 text-xs animate-slide-down">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-lg shrink-0 animate-emoji-pop" aria-hidden="true">
                          {activeFaceCue.emoji}
                        </span>
                        <span className="text-slate-700 dark:text-slate-200 truncate">
                          Active face expression cue: <strong>{activeFaceCue.emotion}</strong> — {activeFaceCue.explanation}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveFaceCue(null)}
                        aria-label="Clear facial cue"
                        className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Latest Detected Emotion Insight Strip */}
                  {latestAiMessage && (
                    <div
                      key={latestAiMessage.id}
                      className="mb-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs animate-slide-down"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <span
                            className="text-3xl leading-none animate-float-emoji shrink-0 mt-0.5"
                            aria-hidden="true"
                          >
                            {latestAiMessage.emoji || '💭'}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                Detected Emotion: {latestAiMessage.emotion}
                              </span>
                              <span className="text-slate-400" aria-hidden="true">·</span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                Live analysis
                              </span>
                            </div>
                            {latestAiMessage.explanation && (
                              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                {latestAiMessage.explanation}
                              </p>
                            )}
                            {latestAiMessage.suggestion && (
                              <p className="text-xs sm:text-sm text-rose-700 dark:text-rose-300 font-medium pt-0.5 leading-relaxed">
                                Gentle suggestion: {latestAiMessage.suggestion}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            triggerCheer([latestAiMessage.emoji || '✨', '💖', '🌟', '🎉'])
                          }
                          title="Send a cheer"
                          className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                          aria-label="Send emoji cheer"
                        >
                          <PartyPopper className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Messages List / Interactive Emotion Slides Empty State */}
                  {messagesLoading ? (
                    <div className="space-y-4 py-4" aria-label="Loading conversation">
                      <div className="h-16 w-2/3 ml-auto rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
                      <div className="h-24 w-3/4 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-2">
                      <EmotionSlides onPickPrompt={(prompt) => void handleSendMessage(prompt)} />
                    </div>
                  ) : (
                    <div className="space-y-4 pb-2">
                      {messages.map((msg) => {
                        const isUser = msg.role === 'user';
                        const isFreshAi = !isUser && msg.id === newestAiId;
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${
                              isUser ? 'items-end animate-slide-right' : 'items-start animate-slide-left'
                            }`}
                          >
                            <div
                              className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                                isUser
                                  ? 'bg-rose-600 text-white rounded-br-sm shadow-xs'
                                  : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-bl-sm shadow-xs'
                              }`}
                            >
                              <AnimatedReplyText text={msg.content} animate={isFreshAi} />
                            </div>
                            <div className="mt-1 px-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              <span>{isUser ? 'You' : 'Emotion Clone'}</span>
                              {msg.emotion && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    <span className="inline-block animate-emoji-pop">{msg.emoji}</span>{' '}
                                    {msg.emotion}
                                  </span>
                                </>
                              )}
                              {msg.input_mode === 'voice' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Voice</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>{formatTime(msg.created_at)}</span>
                            </div>
                          </div>
                        );
                      })}

                      {/* Enhanced 2D Loading & Typing Animation Indicator */}
                      {sending && (
                        <div className="flex flex-col items-start animate-slide-left" aria-live="polite">
                          <div className="rounded-2xl rounded-bl-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-xs flex items-center gap-3.5">
                            <div className="flex items-center gap-1 h-4" aria-hidden="true">
                              <span className="w-1 h-4 rounded-full bg-rose-500 animate-wave-1" />
                              <span className="w-1 h-4 rounded-full bg-rose-400 animate-wave-2" />
                              <span className="w-1 h-4 rounded-full bg-indigo-500 animate-wave-3" />
                              <span className="w-1 h-4 rounded-full bg-rose-500 animate-wave-4" />
                            </div>
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                              {LOADING_MESSAGES[loadingPhraseIdx]}
                            </span>
                            <div className="flex items-center gap-1" aria-label="Emotion Clone is typing">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-typing-dot-1" />
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-typing-dot-2" />
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-typing-dot-3" />
                            </div>
                          </div>
                        </div>
                      )}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </div>
              </div>

              {/* Composer Footer */}
              <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 sm:px-6 lg:px-10 py-3.5">
                <div className="max-w-3xl mx-auto space-y-2.5">
                  {errorMsg && (
                    <div
                      role="alert"
                      className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 animate-slide-down"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                        <span>{errorMsg}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setErrorMsg(null)}
                        aria-label="Dismiss error"
                        className="text-rose-600 dark:text-rose-300 hover:opacity-80 cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSendMessage();
                    }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 focus-within:border-rose-500 dark:focus-within:border-rose-500 transition-colors"
                  >
                    <textarea
                      ref={textareaRef}
                      rows={2}
                      value={inputText}
                      onChange={(e) => {
                        setInputText(e.target.value);
                        if (inputMode === 'voice' && e.target.value === '') {
                          setInputMode('text');
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendMessage();
                        }
                      }}
                      placeholder={
                        isListening
                          ? 'Listening to your voice... speak naturally'
                          : 'Share how you are feeling right now...'
                      }
                      aria-label="Share how you are feeling"
                      className="w-full resize-none bg-transparent px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                    />

                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={toggleVoiceInput}
                          aria-pressed={isListening}
                          title={isListening ? 'Stop voice input' : 'Speak using microphone'}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            isListening
                              ? 'bg-rose-600 text-white hover:bg-rose-700'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                          }`}
                        >
                          {isListening ? (
                            <>
                              <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Stop Voice</span>
                            </>
                          ) : (
                            <>
                              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Voice</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowFacePanel((prev) => !prev)}
                          aria-pressed={showFacePanel}
                          title="Scan facial expression with webcam"
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            showFacePanel
                              ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Face</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleClearChat}
                          disabled={messages.length === 0 || sending}
                          title="Clear current chat"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Clear Chat</span>
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={!inputText.trim() || sending}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {sending ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>Sending...</span>
                          </>
                        ) : (
                          <>
                            <span>Send</span>
                            <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
