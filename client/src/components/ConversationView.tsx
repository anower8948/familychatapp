import { useState, useEffect, useCallback } from 'react';
import { Conversation, Message } from '../lib/types';
import { api } from '../lib/api';
import { formatLastSeen } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useCall } from '../context/CallContext';
import { otherParticipant, conversationTitle } from './ChatList';
import Avatar from './Avatar';
import MessageList from './MessageList';
import Composer from './Composer';
import ForwardModal from './ForwardModal';
import { BackIcon, PhoneIcon, VideoIcon, SearchIcon, CloseIcon } from './Icons';

interface ConversationViewProps {
  conversation: Conversation;
  onBack: () => void;
}

export default function ConversationView({ conversation, onBack }: ConversationViewProps) {
  const { user } = useAuth();
  const { messages, loadMessages } = useChat();
  const { startCall, call } = useCall();

  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [forwarding, setForwarding] = useState<Message | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Message[] | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const list = messages[conversation._id];
  const other = otherParticipant(conversation, user!._id);
  const title = conversationTitle(conversation, user!._id);

  useEffect(() => {
    if (!list) void loadMessages(conversation._id);
  }, [conversation._id, list, loadMessages]);

  // Reset per-conversation UI state on switch
  useEffect(() => {
    setReplyTo(null);
    setEditing(null);
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults(null);
    setHighlightId(null);
  }, [conversation._id]);

  const runSearch = useCallback(async () => {
    const q = searchQuery.trim();
    if (q.length < 2) return;
    const { messages: results } = await api<{ messages: Message[] }>(
      `/api/conversations/${conversation._id}/search?q=${encodeURIComponent(q)}`
    );
    setSearchResults(results);
  }, [conversation._id, searchQuery]);

  const subtitle =
    conversation.type === 'group'
      ? `${conversation.participants.length} members`
      : other?.online
        ? 'online'
        : other
          ? formatLastSeen(other.lastSeen)
          : '';

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-surface dark:bg-surface-dark">
      {/* Header */}
      <header className="safe-top flex items-center gap-2 border-b border-hairline bg-surface/90 px-2 py-2 backdrop-blur dark:border-hairline-dark dark:bg-surface-dark/90">
        <button onClick={onBack} className="rounded-full p-1.5 text-accent md:hidden" aria-label="Back">
          <BackIcon />
        </button>
        <Avatar
          name={title}
          src={conversation.type === 'group' ? conversation.avatar : other?.avatar}
          size={38}
          online={other?.online}
          showPresence={conversation.type === 'direct'}
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold leading-tight text-gray-900 dark:text-white">{title}</h2>
          <p className={`truncate text-xs ${other?.online ? 'text-green-500' : 'text-gray-400'}`}>{subtitle}</p>
        </div>
        <button
          onClick={() => setSearchOpen((v) => !v)}
          className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/10"
          aria-label="Search in conversation"
        >
          <SearchIcon />
        </button>
        {conversation.type === 'direct' && other && (
          <>
            <button
              onClick={() => void startCall(other._id, other.displayName, other.avatar, 'audio')}
              disabled={call.phase !== 'idle'}
              className="rounded-full p-2 text-accent transition hover:bg-accent/10 disabled:opacity-40"
              aria-label="Voice call"
            >
              <PhoneIcon />
            </button>
            <button
              onClick={() => void startCall(other._id, other.displayName, other.avatar, 'video')}
              disabled={call.phase !== 'idle'}
              className="rounded-full p-2 text-accent transition hover:bg-accent/10 disabled:opacity-40"
              aria-label="Video call"
            >
              <VideoIcon />
            </button>
          </>
        )}
      </header>

      {/* In-conversation search bar + results */}
      {searchOpen && (
        <div className="border-b border-hairline bg-panel px-3 py-2 dark:border-hairline-dark dark:bg-panel-dark animate-fade-in">
          <div className="flex items-center gap-2">
            <SearchIcon className="h-4 w-4 shrink-0 text-gray-400" />
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void runSearch()}
              placeholder="Search messages… (Enter)"
              className="w-full bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
            />
            <button
              onClick={() => { setSearchOpen(false); setSearchResults(null); setSearchQuery(''); }}
              className="p-1 text-gray-400"
              aria-label="Close search"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
          {searchResults && (
            <div className="mt-2 max-h-48 overflow-y-auto rounded-xl bg-surface dark:bg-surface-dark">
              {searchResults.length === 0 && (
                <p className="p-3 text-center text-xs text-gray-400">No messages found</p>
              )}
              {searchResults.map((m) => (
                <button
                  key={m._id}
                  onClick={() => setHighlightId(m._id)}
                  className="block w-full border-b border-hairline px-3 py-2 text-left text-sm last:border-0 hover:bg-gray-50 dark:border-hairline-dark dark:hover:bg-white/5"
                >
                  <span className="font-medium text-gray-800 dark:text-gray-100">{m.sender.displayName}: </span>
                  <span className="text-gray-500 dark:text-gray-400">{m.text.slice(0, 120)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      {list ? (
        <MessageList
          conversation={conversation}
          messages={list}
          onReply={setReplyTo}
          onForward={setForwarding}
          onEdit={setEditing}
          highlightId={highlightId}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        </div>
      )}

      <Composer
        conversationId={conversation._id}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        editing={editing}
        onCancelEdit={() => setEditing(null)}
      />

      {forwarding && <ForwardModal message={forwarding} onClose={() => setForwarding(null)} />}
    </div>
  );
}
