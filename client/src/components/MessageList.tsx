import { useEffect, useRef, useCallback, Fragment } from 'react';
import { Message, Conversation } from '../lib/types';
import { formatDayLabel } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import MessageBubble from './MessageBubble';

interface MessageListProps {
  conversation: Conversation;
  messages: Message[];
  onReply: (m: Message) => void;
  onForward: (m: Message) => void;
  onEdit: (m: Message) => void;
  /** Message id to highlight (after a search jump) */
  highlightId?: string | null;
}

export default function MessageList({ conversation, messages, onReply, onForward, onEdit, highlightId }: MessageListProps) {
  const { user } = useAuth();
  const { hasMore, loadMessages, deleteMessage, reactToMessage, typing } = useChat();
  const containerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const loadingOlder = useRef(false);

  const typingNames = typing[conversation._id] ?? [];
  const othersCount = conversation.participants.filter((p) => p._id !== user!._id).length;

  // Track whether the user is near the bottom so new messages auto-scroll
  const onScroll = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;

    // Infinite scroll up: load older pages
    if (el.scrollTop < 80 && hasMore[conversation._id] && !loadingOlder.current && messages.length > 0) {
      loadingOlder.current = true;
      const prevHeight = el.scrollHeight;
      await loadMessages(conversation._id, messages[0].createdAt);
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight - prevHeight + el.scrollTop;
        loadingOlder.current = false;
      });
    }
  }, [conversation._id, hasMore, loadMessages, messages]);

  useEffect(() => {
    if (stickToBottom.current) bottomRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messages.length, typingNames.length, conversation._id]);

  useEffect(() => {
    if (!highlightId) return;
    document.getElementById(`msg-${highlightId}`)?.scrollIntoView({ block: 'center' });
  }, [highlightId]);

  return (
    <div
      ref={containerRef}
      onScroll={onScroll}
      className="flex-1 overflow-y-auto overscroll-contain py-3"
    >
      {hasMore[conversation._id] && (
        <p className="py-2 text-center text-xs text-gray-400">Scroll up for older messages…</p>
      )}

      {messages.map((message, i) => {
        const prev = messages[i - 1];
        const next = messages[i + 1];
        const isMine = message.sender._id === user!._id;
        const newDay = !prev || dayKey(prev.createdAt) !== dayKey(message.createdAt);
        const isFirstOfGroup = newDay || !prev || prev.sender._id !== message.sender._id;
        const isLastOfGroup =
          !next || next.sender._id !== message.sender._id || dayKey(next.createdAt) !== dayKey(message.createdAt);

        return (
          <Fragment key={message._id}>
            {newDay && (
              <div className="my-3 flex justify-center">
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-500 dark:bg-white/10 dark:text-gray-400">
                  {formatDayLabel(message.createdAt)}
                </span>
              </div>
            )}
            <div
              id={`msg-${message._id}`}
              className={highlightId === message._id ? 'rounded-2xl ring-2 ring-accent/50 transition' : ''}
            >
              <MessageBubble
                message={message}
                isMine={isMine}
                isGroup={conversation.type === 'group'}
                othersCount={othersCount}
                isFirstOfGroup={isFirstOfGroup}
                isLastOfGroup={isLastOfGroup}
                onReply={onReply}
                onForward={onForward}
                onEdit={onEdit}
                onDelete={(m) => {
                  if (confirm('Delete this message for everyone?')) deleteMessage(m._id);
                }}
                onReact={reactToMessage}
              />
            </div>
          </Fragment>
        );
      })}

      {/* Typing indicator bubble */}
      {typingNames.length > 0 && (
        <div className="mt-2 flex items-end gap-2 px-3">
          <div className="rounded-3xl rounded-bl-md bg-bubble-in px-4 py-3 dark:bg-bubble-in-dark animate-pop-in">
            <div className="flex gap-1">
              <span className="typing-dot h-2 w-2 rounded-full bg-gray-400" />
              <span className="typing-dot h-2 w-2 rounded-full bg-gray-400" />
              <span className="typing-dot h-2 w-2 rounded-full bg-gray-400" />
            </div>
          </div>
          <span className="mb-1 text-xs text-gray-400">
            {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing
          </span>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}

function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
