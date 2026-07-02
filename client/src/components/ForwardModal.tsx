import { useState } from 'react';
import { Message } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { conversationTitle, otherParticipant } from './ChatList';
import Avatar from './Avatar';
import Modal from './Modal';
import { CheckIcon } from './Icons';

/** Send an existing message to another conversation. */
export default function ForwardModal({ message, onClose }: { message: Message; onClose: () => void }) {
  const { user } = useAuth();
  const { conversations, sendMessage } = useChat();
  const [sentTo, setSentTo] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const forward = async (conversationId: string) => {
    if (busy || sentTo.has(conversationId)) return;
    setBusy(true);
    try {
      await sendMessage({
        conversationId,
        type: message.type,
        text: message.text,
        file: message.file ?? undefined,
        forwardedFrom: message.sender.displayName,
      });
      setSentTo((prev) => new Set(prev).add(conversationId));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Forward to…" onClose={onClose}>
      <div className="max-h-80 overflow-y-auto">
        {conversations.map((c) => {
          const title = conversationTitle(c, user!._id);
          const other = otherParticipant(c, user!._id);
          const sent = sentTo.has(c._id);
          return (
            <button
              key={c._id}
              onClick={() => void forward(c._id)}
              disabled={sent || busy}
              className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-gray-50 dark:hover:bg-white/5"
            >
              <Avatar name={title} src={c.type === 'group' ? c.avatar : other?.avatar} size={40} />
              <span className="min-w-0 flex-1 truncate font-medium text-gray-900 dark:text-white">{title}</span>
              {sent ? (
                <span className="flex items-center gap-1 text-xs font-semibold text-green-500">
                  <CheckIcon className="h-4 w-4" /> Sent
                </span>
              ) : (
                <span className="text-xs font-semibold text-accent">Send</span>
              )}
            </button>
          );
        })}
      </div>
      <button
        onClick={onClose}
        className="mt-3 w-full rounded-xl bg-panel py-2.5 text-sm font-semibold text-gray-700 transition dark:bg-white/10 dark:text-gray-200"
      >
        Done
      </button>
    </Modal>
  );
}
