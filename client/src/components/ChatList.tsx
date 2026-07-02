import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Conversation, User } from '../lib/types';
import { formatListTime } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import Avatar from './Avatar';
import NewChatModal from './NewChatModal';
import { PlusIcon, SearchIcon, SettingsIcon, PinIcon, UsersIcon } from './Icons';

/** For a direct chat, the person who isn't me. */
export function otherParticipant(conversation: Conversation, myId: string): User | undefined {
  return conversation.participants.find((p) => p._id !== myId);
}

export function conversationTitle(conversation: Conversation, myId: string): string {
  if (conversation.type === 'group') return conversation.name ?? 'Group';
  return otherParticipant(conversation, myId)?.displayName ?? 'Chat';
}

export default function ChatList() {
  const { user } = useAuth();
  const { conversations, activeId, setActiveId, togglePin, typing } = useChat();
  const [query, setQuery] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations
      .filter((c) => !q || conversationTitle(c, user!._id).toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [conversations, query, user]);

  return (
    <div className="flex h-full flex-col bg-surface dark:bg-surface-dark">
      {/* Header */}
      <div className="safe-top px-4 pb-2 pt-4">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Chats</h1>
          <div className="flex items-center gap-1">
            <Link
              to="/settings"
              className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/10"
              aria-label="Settings"
            >
              <SettingsIcon />
            </Link>
            <button
              onClick={() => setNewChatOpen(true)}
              className="rounded-full bg-accent p-2 text-white shadow-sm transition hover:bg-accent-deep active:scale-90"
              aria-label="New chat"
            >
              <PlusIcon />
            </button>
          </div>
        </div>
        {/* Search */}
        <div className="flex items-center gap-2 rounded-xl bg-panel px-3 py-2 dark:bg-panel-dark">
          <SearchIcon className="h-4 w-4 text-gray-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats"
            className="w-full bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
          />
        </div>
      </div>

      {/* Conversation rows */}
      <div className="flex-1 overflow-y-auto">
        {sorted.length === 0 && (
          <div className="mt-16 flex flex-col items-center gap-2 px-6 text-center text-gray-400">
            <UsersIcon className="h-10 w-10 opacity-40" />
            <p className="text-sm">No chats yet. Tap + to start one.</p>
          </div>
        )}
        {sorted.map((c) => {
          const other = otherParticipant(c, user!._id);
          const title = conversationTitle(c, user!._id);
          const typingNames = typing[c._id] ?? [];
          const isActive = activeId === c._id;
          return (
            <button
              key={c._id}
              onClick={() => setActiveId(c._id)}
              onContextMenu={(e) => {
                e.preventDefault();
                void togglePin(c._id);
              }}
              className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition ${
                isActive
                  ? 'bg-accent/10 dark:bg-accent/20'
                  : 'hover:bg-gray-50 active:bg-gray-100 dark:hover:bg-white/5'
              }`}
            >
              {c.type === 'group' ? (
                <Avatar name={title} src={c.avatar} size={48} />
              ) : (
                <Avatar name={title} src={other?.avatar} size={48} online={other?.online} showPresence />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold text-gray-900 dark:text-white">{title}</span>
                  {c.lastMessage && (
                    <span className={`shrink-0 text-xs ${c.unreadCount > 0 ? 'font-semibold text-accent' : 'text-gray-400'}`}>
                      {formatListTime(c.lastMessage.at)}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`truncate text-sm ${c.unreadCount > 0 ? 'font-medium text-gray-700 dark:text-gray-200' : 'text-gray-500 dark:text-gray-400'}`}>
                    {typingNames.length > 0 ? (
                      <span className="text-accent">typing…</span>
                    ) : c.lastMessage ? (
                      <>
                        {c.lastMessage.sender === user!._id && <span className="text-gray-400">You: </span>}
                        {c.lastMessage.text}
                      </>
                    ) : (
                      'Say hello 👋'
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {c.pinned && <PinIcon className="h-3.5 w-3.5 text-gray-400" />}
                    {c.unreadCount > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-white">
                        {c.unreadCount > 99 ? '99+' : c.unreadCount}
                      </span>
                    )}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <p className="border-t border-hairline px-4 py-1.5 text-center text-[10px] text-gray-300 dark:border-hairline-dark dark:text-gray-600">
        Tip: right-click / long-press a chat to pin it
      </p>

      {newChatOpen && <NewChatModal onClose={() => setNewChatOpen(false)} />}
    </div>
  );
}
