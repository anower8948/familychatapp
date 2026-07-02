import { useState, useRef, useEffect } from 'react';
import { Message } from '../lib/types';
import { formatMessageTime, formatFileSize, formatDuration } from '../lib/format';
import { QUICK_REACTIONS } from '../lib/emojis';
import Avatar from './Avatar';
import {
  CheckIcon, DoubleCheckIcon, ReplyIcon, ForwardIcon, EditIcon, TrashIcon,
  DocumentIcon, DownloadIcon,
} from './Icons';

interface MessageBubbleProps {
  message: Message;
  isMine: boolean;
  isGroup: boolean;
  /** Number of other participants — for read/delivered ticks */
  othersCount: number;
  /** First message of a sender run: show avatar + name */
  isFirstOfGroup: boolean;
  /** Last message of a sender run: show the bubble tail */
  isLastOfGroup: boolean;
  onReply: (message: Message) => void;
  onForward: (message: Message) => void;
  onEdit: (message: Message) => void;
  onDelete: (message: Message) => void;
  onReact: (messageId: string, emoji: string) => void;
}

export default function MessageBubble({
  message, isMine, isGroup, othersCount, isFirstOfGroup, isLastOfGroup,
  onReply, onForward, onEdit, onDelete, onReact,
}: MessageBubbleProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<number>();

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent | TouchEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
    };
  }, [menuOpen]);

  // Read/delivered state (only meaningful for my own messages)
  const readCount = message.readBy.filter((id) => id !== message.sender._id).length;
  const deliveredCount = message.deliveredTo.filter((id) => id !== message.sender._id).length;
  const isRead = readCount >= Math.max(othersCount, 1);
  const isDelivered = deliveredCount >= 1;

  // Group reactions by emoji for display
  const reactionGroups = message.reactions.reduce<Record<string, number>>((acc, r) => {
    acc[r.emoji] = (acc[r.emoji] ?? 0) + 1;
    return acc;
  }, {});

  const bubbleColor = message.deleted
    ? 'bg-gray-100 text-gray-400 italic dark:bg-white/5 dark:text-gray-500'
    : isMine
      ? 'bg-accent text-white'
      : 'bg-bubble-in text-gray-900 dark:bg-bubble-in-dark dark:text-gray-100';

  // Rounded bubble with a flatter corner on the tail side of the last message
  const corners = isMine
    ? `rounded-3xl ${isLastOfGroup ? 'rounded-br-md' : ''}`
    : `rounded-3xl ${isLastOfGroup ? 'rounded-bl-md' : ''}`;

  const startLongPress = () => {
    longPressTimer.current = window.setTimeout(() => setMenuOpen(true), 450);
  };
  const cancelLongPress = () => clearTimeout(longPressTimer.current);

  return (
    <div
      className={`group flex items-end gap-2 px-3 ${isMine ? 'flex-row-reverse' : ''} ${isFirstOfGroup ? 'mt-2.5' : 'mt-0.5'}`}
    >
      {/* Avatar column for group chats (incoming only) */}
      {!isMine && isGroup && (
        <div className="w-7 shrink-0">
          {isLastOfGroup && (
            <Avatar name={message.sender.displayName} src={message.sender.avatar} size={28} />
          )}
        </div>
      )}

      <div className={`relative flex max-w-[78%] flex-col sm:max-w-[65%] ${isMine ? 'items-end' : 'items-start'}`}>
        {/* Sender name at the start of a run in group chats */}
        {!isMine && isGroup && isFirstOfGroup && (
          <span className="mb-0.5 ml-3 text-xs font-medium text-gray-500 dark:text-gray-400">
            {message.sender.displayName}
          </span>
        )}

        <div
          className={`relative px-3.5 py-2 ${corners} ${bubbleColor} animate-pop-in`}
          onContextMenu={(e) => {
            e.preventDefault();
            if (!message.deleted) setMenuOpen(true);
          }}
          onTouchStart={startLongPress}
          onTouchEnd={cancelLongPress}
          onTouchMove={cancelLongPress}
        >
          {message.forwardedFrom && !message.deleted && (
            <p className={`mb-1 flex items-center gap-1 text-xs ${isMine ? 'text-white/70' : 'text-gray-500 dark:text-gray-400'}`}>
              <ForwardIcon className="h-3 w-3" /> Forwarded from {message.forwardedFrom}
            </p>
          )}

          {message.replyTo && !message.deleted && (
            <div
              className={`mb-1.5 rounded-xl border-l-2 px-2.5 py-1.5 text-xs ${
                isMine ? 'border-white/60 bg-white/15 text-white/90' : 'border-accent bg-black/5 text-gray-600 dark:bg-white/10 dark:text-gray-300'
              }`}
            >
              <p className="font-semibold">{message.replyTo.sender.displayName}</p>
              <p className="line-clamp-2">
                {message.replyTo.deleted ? 'Message deleted' : message.replyTo.text || attachmentLabel(message.replyTo.type)}
              </p>
            </div>
          )}

          {message.deleted ? (
            <p className="text-sm">This message was deleted</p>
          ) : (
            <MessageContent message={message} isMine={isMine} />
          )}

          {/* time + ticks inside the bubble, bottom-right */}
          <span
            className={`float-right ml-2 mt-1.5 flex select-none items-center gap-1 text-[10px] leading-none ${
              isMine ? 'text-white/70' : 'text-gray-400 dark:text-gray-500'
            }`}
          >
            {message.editedAt && !message.deleted && <span>edited</span>}
            {formatMessageTime(message.createdAt)}
            {isMine && !message.deleted && (
              isRead ? (
                <DoubleCheckIcon className="h-3.5 w-3.5 text-sky-200" />
              ) : isDelivered ? (
                <DoubleCheckIcon className="h-3.5 w-3.5" />
              ) : (
                <CheckIcon className="h-3 w-3" />
              )
            )}
          </span>
        </div>

        {/* Reactions pill */}
        {Object.keys(reactionGroups).length > 0 && (
          <div className={`-mt-1.5 z-10 flex gap-0.5 ${isMine ? 'mr-2' : 'ml-2'}`}>
            {Object.entries(reactionGroups).map(([emoji, count]) => (
              <button
                key={emoji}
                onClick={() => onReact(message._id, emoji)}
                className="flex items-center gap-0.5 rounded-full border border-hairline bg-surface px-1.5 py-0.5 text-xs shadow-sm transition active:scale-90 dark:border-hairline-dark dark:bg-panel-dark"
              >
                <span>{emoji}</span>
                {count > 1 && <span className="text-gray-500">{count}</span>}
              </button>
            ))}
          </div>
        )}

        {/* Context menu: quick reactions + actions */}
        {menuOpen && (
          <div
            ref={menuRef}
            className={`absolute top-full z-30 mt-1 w-48 overflow-hidden rounded-2xl border border-hairline bg-surface shadow-2xl animate-pop-in dark:border-hairline-dark dark:bg-panel-dark ${isMine ? 'right-0' : 'left-0'}`}
          >
            <div className="flex justify-between border-b border-hairline px-2 py-1.5 dark:border-hairline-dark">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => { onReact(message._id, emoji); setMenuOpen(false); }}
                  className="rounded-full p-1 text-lg transition hover:scale-125 active:scale-95"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <MenuItem icon={<ReplyIcon className="h-4 w-4" />} label="Reply" onClick={() => { onReply(message); setMenuOpen(false); }} />
            <MenuItem icon={<ForwardIcon className="h-4 w-4" />} label="Forward" onClick={() => { onForward(message); setMenuOpen(false); }} />
            {isMine && message.type === 'text' && (
              <MenuItem icon={<EditIcon className="h-4 w-4" />} label="Edit" onClick={() => { onEdit(message); setMenuOpen(false); }} />
            )}
            {isMine && (
              <MenuItem
                icon={<TrashIcon className="h-4 w-4" />}
                label="Delete"
                destructive
                onClick={() => { onDelete(message); setMenuOpen(false); }}
              />
            )}
          </div>
        )}
      </div>

      {/* Hover quick-reply shortcut (desktop) */}
      {!message.deleted && (
        <button
          onClick={() => onReply(message)}
          className="hidden self-center rounded-full p-1.5 text-gray-400 opacity-0 transition hover:bg-gray-100 group-hover:opacity-100 dark:hover:bg-white/10 sm:block"
          aria-label="Reply"
        >
          <ReplyIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

function MenuItem({ icon, label, onClick, destructive = false }: {
  icon: React.ReactNode; label: string; onClick: () => void; destructive?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm transition hover:bg-gray-50 dark:hover:bg-white/5 ${
        destructive ? 'text-red-500' : 'text-gray-800 dark:text-gray-100'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function attachmentLabel(type: string): string {
  switch (type) {
    case 'image': return '📷 Photo';
    case 'video': return '🎬 Video';
    case 'voice': return '🎤 Voice message';
    case 'audio': return '🎵 Audio';
    default: return '📎 File';
  }
}

/** Renders text, image, video, audio/voice or a generic file card. */
function MessageContent({ message, isMine }: { message: Message; isMine: boolean }) {
  const file = message.file;

  switch (message.type) {
    case 'image':
      return (
        <div className="-mx-1.5 -mt-0.5">
          <a href={file?.url} target="_blank" rel="noreferrer">
            <img
              src={file?.url}
              alt={file?.name ?? 'photo'}
              loading="lazy"
              className="max-h-80 min-h-16 min-w-16 rounded-2xl object-cover"
            />
          </a>
          {message.text && <p className="mt-1 px-1.5 text-[15px] whitespace-pre-wrap break-words">{message.text}</p>}
        </div>
      );
    case 'video':
      return (
        <div className="-mx-1.5 -mt-0.5">
          <video src={file?.url} controls preload="metadata" className="max-h-80 rounded-2xl" />
          {message.text && <p className="mt-1 px-1.5 text-[15px] whitespace-pre-wrap break-words">{message.text}</p>}
        </div>
      );
    case 'voice':
    case 'audio':
      return (
        <div className="flex min-w-52 flex-col gap-0.5 py-0.5">
          <audio src={file?.url} controls preload="metadata" className="h-10 w-full max-w-64" />
          <span className={`text-xs ${isMine ? 'text-white/70' : 'text-gray-500'}`}>
            {message.type === 'voice' ? 'Voice message' : file?.name}
            {file?.duration ? ` · ${formatDuration(file.duration)}` : ''}
          </span>
        </div>
      );
    case 'file':
      return (
        <a
          href={file?.url}
          download={file?.name}
          target="_blank"
          rel="noreferrer"
          className={`flex items-center gap-3 rounded-xl p-1 pr-2 transition active:scale-[0.98] ${isMine ? 'hover:bg-white/10' : 'hover:bg-black/5 dark:hover:bg-white/10'}`}
        >
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${isMine ? 'bg-white/20' : 'bg-accent/10 text-accent'}`}>
            <DocumentIcon className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{file?.name}</span>
            <span className={`text-xs ${isMine ? 'text-white/70' : 'text-gray-500'}`}>{formatFileSize(file?.size ?? 0)}</span>
          </span>
          <DownloadIcon className="ml-1 h-4 w-4 shrink-0 opacity-60" />
        </a>
      );
    default:
      return <p className="text-[15px] whitespace-pre-wrap break-words">{message.text}</p>;
  }
}
