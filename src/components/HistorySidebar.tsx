import { MessageSquarePlus, Trash2, X, MessageCircle } from 'lucide-react';
import type { ChatSession } from '../types';

interface HistorySidebarProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  loading: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onSelectSession: (sessionId: string) => void;
  onNewChat: () => void;
  onDeleteSession: (sessionId: string) => void;
}

function formatShortDate(dateStr: string): string {
  const normalized = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function HistorySidebar({
  sessions,
  activeSessionId,
  loading,
  isOpenMobile,
  onCloseMobile,
  onSelectSession,
  onNewChat,
  onDeleteSession,
}: HistorySidebarProps) {
  const sidebarBody = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Chat History
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New</span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close chat history"
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {loading ? (
          <div className="space-y-2 p-1" aria-label="Loading conversations">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse"
              />
            ))}
          </div>
        ) : sessions.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <MessageCircle
              className="w-7 h-7 mx-auto mb-2.5 text-slate-300 dark:text-slate-600"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No saved chats yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Your conversations and detected emotions will be saved here automatically.
            </p>
          </div>
        ) : (
          sessions.map((session) => {
            const isActive = session.id === activeSessionId;
            return (
              <div
                key={session.id}
                className={`group flex items-start justify-between gap-2 rounded-lg px-3 py-2.5 transition-colors ${
                  isActive
                    ? 'bg-rose-50/90 dark:bg-rose-950/35 text-slate-900 dark:text-slate-100'
                    : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectSession(session.id);
                    onCloseMobile();
                  }}
                  className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-rose-500 rounded"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base leading-none shrink-0" aria-hidden="true">
                      {session.last_emoji || '💬'}
                    </span>
                    <span className="text-sm font-medium truncate">
                      {session.title || 'New Conversation'}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{session.last_emotion || 'Ready'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{session.message_count} msgs</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatShortDate(session.updated_at)}</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSession(session.id);
                  }}
                  aria-label={`Delete conversation ${session.title}`}
                  title="Delete conversation"
                  className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-white dark:hover:bg-slate-800 opacity-70 group-hover:opacity-100 transition-all cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-72 shrink-0 h-full">{sidebarBody}</aside>

      {/* Mobile/Tablet drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
