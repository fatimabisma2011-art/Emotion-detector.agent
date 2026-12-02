import { MessageSquare, Mic, Camera, Database, FileCode2 } from 'lucide-react';

const EMOTIONS = [
  { emoji: '😊', name: 'Happiness', description: 'Warmth, contentment, or joy. Emotion Clone celebrates with you.' },
  { emoji: '😢', name: 'Sadness', description: 'Heaviness, grief, or hurt. Emotion Clone responds with gentle kindness.' },
  { emoji: '😠', name: 'Anger', description: 'Frustration or unfairness. Emotion Clone stays calm and validates your space.' },
  { emoji: '😨', name: 'Fear', description: 'Worry or uncertainty. Emotion Clone offers steady grounding.' },
  { emoji: '😫', name: 'Stress', description: 'Overwhelm or pressure. Emotion Clone suggests simple breathing resets.' },
  { emoji: '🤩', name: 'Excitement', description: 'High energy and anticipation. Emotion Clone shares your momentum.' },
  { emoji: '😔', name: 'Loneliness', description: 'Feeling disconnected. Emotion Clone keeps warm, attentive company.' },
  { emoji: '🤔', name: 'Confusion', description: 'Feeling stuck or unsure. Emotion Clone helps break thoughts down gently.' },
];

export function EmotionGuideView() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-10 animate-slide-right">
      <section className="space-y-3">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          How Emotion Clone Works
        </h2>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
          Emotion Clone combines natural language understanding, browser speech recognition, and optional
          webcam expression analysis to recognize what you are going through and offer genuine, caring support.
        </p>

        <div className="pt-3 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <MessageSquare className="w-5 h-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Text Emotion Analysis</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Reads tone, phrasing, and context across your conversation to identify subtle feelings accurately.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <Mic className="w-5 h-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Voice Recognition</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Converts spoken words directly into text using your browser&apos;s speech recognition when supported.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <Camera className="w-5 h-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Facial Expression Scan</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              With your permission, analyzes a snapshot from your webcam and shares that emotional cue with the chat.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Core Emotions Supported
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {EMOTIONS.map((item) => (
            <div
              key={item.name}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <span className="text-2xl" aria-hidden="true">
                  {item.emoji}
                </span>
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {item.name}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <FileCode2 className="w-5 h-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            PHP &amp; MySQL Hosting Package Included
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Ready to upload to your own cPanel or Apache/Nginx hosting server? The complete PHP 8 + MySQL
          deliverable files live in the <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">php-hosting/</code> directory
          with <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">index.php</code>, PDO database config,
          server-side Gemini API handlers, <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">database.sql</code>, and step-by-step setup instructions.
        </p>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
          <Database className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Current live preview persists conversations to SQLite on the server.</span>
        </div>
      </section>
    </div>
  );
}
