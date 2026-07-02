import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import Avatar from './Avatar';
import Modal from './Modal';
import { SearchIcon } from './Icons';

/** Pick a family member to start (or reopen) a one-to-one chat. */
export default function NewChatModal({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const { users, startDirectChat, setActiveId } = useChat();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const candidates = users.filter(
    (u) =>
      u._id !== user!._id &&
      (!query.trim() || u.displayName.toLowerCase().includes(query.trim().toLowerCase()))
  );

  const pick = async (userId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const conversation = await startDirectChat(userId);
      setActiveId(conversation._id);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="New chat" onClose={onClose}>
      <div className="mb-3 flex items-center gap-2 rounded-xl bg-panel px-3 py-2 dark:bg-surface-dark">
        <SearchIcon className="h-4 w-4 text-gray-400" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search people"
          className="w-full bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
        />
      </div>
      <div className="max-h-80 overflow-y-auto">
        {candidates.length === 0 && (
          <p className="py-8 text-center text-sm text-gray-400">No one found</p>
        )}
        {candidates.map((u) => (
          <button
            key={u._id}
            onClick={() => void pick(u._id)}
            disabled={busy}
            className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-gray-50 dark:hover:bg-white/5"
          >
            <Avatar name={u.displayName} src={u.avatar} size={42} online={u.online} showPresence />
            <div className="min-w-0">
              <p className="truncate font-medium text-gray-900 dark:text-white">{u.displayName}</p>
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                {u.online ? 'online' : `@${u.username}`}
              </p>
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}
