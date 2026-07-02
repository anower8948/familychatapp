import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
  ReactNode,
} from 'react';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { playMessageSound, showNotification, updateBadge } from '../lib/notify';
import { Conversation, Message, User, FileMeta, MessageType } from '../lib/types';
import { useAuth } from './AuthContext';

interface SendPayload {
  conversationId: string;
  type?: MessageType;
  text?: string;
  file?: FileMeta;
  replyTo?: string | null;
  forwardedFrom?: string | null;
}

interface ChatContextValue {
  conversations: Conversation[];
  users: User[];
  /** conversationId -> messages (only loaded conversations) */
  messages: Record<string, Message[]>;
  /** conversationId -> whether older pages exist */
  hasMore: Record<string, boolean>;
  /** conversationId -> names of people typing right now */
  typing: Record<string, string[]>;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  loadMessages: (conversationId: string, before?: string) => Promise<void>;
  sendMessage: (payload: SendPayload) => Promise<void>;
  editMessage: (messageId: string, text: string) => void;
  deleteMessage: (messageId: string) => void;
  reactToMessage: (messageId: string, emoji: string) => void;
  setTyping: (conversationId: string, typing: boolean) => void;
  startDirectChat: (userId: string) => Promise<Conversation>;
  togglePin: (conversationId: string) => Promise<void>;
  refreshUsers: () => Promise<void>;
}

const ChatContext = createContext<ChatContextValue>(null!);

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [hasMore, setHasMore] = useState<Record<string, boolean>>({});
  const [typing, setTypingState] = useState<Record<string, string[]>>({});
  const [activeId, setActiveIdState] = useState<string | null>(null);

  // Refs so socket handlers always see current values without re-subscribing
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const userIdRef = useRef(user?._id);
  userIdRef.current = user?._id;

  const refreshUsers = useCallback(async () => {
    const { users } = await api<{ users: User[] }>('/api/users');
    setUsers(users);
  }, []);

  // Initial data load
  useEffect(() => {
    if (!user) return;
    api<{ conversations: Conversation[] }>('/api/conversations').then(({ conversations }) =>
      setConversations(conversations)
    );
    void refreshUsers();
  }, [user, refreshUsers]);

  // Keep the app badge in sync with total unread
  useEffect(() => {
    updateBadge(conversations.reduce((sum, c) => sum + c.unreadCount, 0));
  }, [conversations]);

  const patchMessage = useCallback((updated: Message) => {
    setMessages((prev) => {
      const list = prev[updated.conversation];
      if (!list) return prev;
      return {
        ...prev,
        [updated.conversation]: list.map((m) => (m._id === updated._id ? { ...m, ...updated } : m)),
      };
    });
  }, []);

  // ---- Socket event wiring ----------------------------------------------
  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    if (!socket) return;

    const onNewMessage = ({ message }: { message: Message; conversationId: string }) => {
      const convoId = message.conversation;
      const isMine = message.sender._id === userIdRef.current;
      const isActive = activeIdRef.current === convoId && document.visibilityState === 'visible';

      setMessages((prev) => {
        const list = prev[convoId];
        if (!list) return prev; // conversation not loaded yet; fetched on open
        if (list.some((m) => m._id === message._id)) return prev;
        return { ...prev, [convoId]: [...list, message] };
      });

      setConversations((prev) => {
        const existing = prev.find((c) => c._id === convoId);
        if (!existing) return prev;
        const updated: Conversation = {
          ...existing,
          lastMessage: {
            text: message.type === 'text' ? message.text : existing.lastMessage?.text ?? '',
            sender: message.sender._id,
            type: message.type,
            at: message.createdAt,
          },
          updatedAt: message.createdAt,
          unreadCount: isMine || isActive ? existing.unreadCount : existing.unreadCount + 1,
        };
        // Fix preview text for media using same labels as the server
        if (message.type !== 'text') {
          const labels: Record<string, string> = {
            image: '📷 Photo', video: '🎬 Video', voice: '🎤 Voice message',
            audio: '🎵 Audio', file: '📎 File',
          };
          updated.lastMessage!.text = labels[message.type] ?? '📎 File';
        }
        return [updated, ...prev.filter((c) => c._id !== convoId)];
      });

      if (!isMine) {
        playMessageSound();
        if (!isActive) {
          showNotification(message.sender.displayName, previewText(message), convoId);
        } else {
          // Viewing the conversation — immediately mark read
          socket.emit('conversation:read', { conversationId: convoId });
        }
      }
    };

    const onMessageUpdated = ({ message }: { message: Message }) => patchMessage(message);

    const onReactions = ({ messageId, conversationId, reactions }: any) => {
      setMessages((prev) => {
        const list = prev[conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [conversationId]: list.map((m) => (m._id === messageId ? { ...m, reactions } : m)),
        };
      });
    };

    const onRead = ({ conversationId, userId }: { conversationId: string; userId: string }) => {
      setMessages((prev) => {
        const list = prev[conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [conversationId]: list.map((m) =>
            m.readBy.includes(userId) ? m : { ...m, readBy: [...m.readBy, userId] }
          ),
        };
      });
      if (userId === userIdRef.current) {
        setConversations((prev) =>
          prev.map((c) => (c._id === conversationId ? { ...c, unreadCount: 0 } : c))
        );
      }
    };

    const onDelivered = ({ conversationId, userId }: { conversationId: string; userId: string }) => {
      setMessages((prev) => {
        const list = prev[conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [conversationId]: list.map((m) =>
            m.deliveredTo.includes(userId) ? m : { ...m, deliveredTo: [...m.deliveredTo, userId] }
          ),
        };
      });
    };

    const onTyping = ({ conversationId, userId, displayName, typing }: any) => {
      if (userId === userIdRef.current) return;
      setTypingState((prev) => {
        const names = new Set(prev[conversationId] ?? []);
        if (typing) names.add(displayName);
        else names.delete(displayName);
        return { ...prev, [conversationId]: [...names] };
      });
    };

    const onPresence = ({ userId, online, lastSeen }: any) => {
      const patch = (u: User) =>
        u._id === userId ? { ...u, online, ...(lastSeen ? { lastSeen } : {}) } : u;
      setUsers((prev) => prev.map(patch));
      setConversations((prev) =>
        prev.map((c) => ({ ...c, participants: c.participants.map(patch) }))
      );
    };

    const onConversationNew = ({ conversation }: { conversation: Conversation }) => {
      setConversations((prev) =>
        prev.some((c) => c._id === conversation._id)
          ? prev.map((c) => (c._id === conversation._id ? { ...c, ...conversation } : c))
          : [conversation, ...prev]
      );
    };

    const onConversationUpdated = ({ conversation }: { conversation: Conversation }) => {
      setConversations((prev) =>
        prev.map((c) => (c._id === conversation._id ? { ...c, ...conversation, unreadCount: c.unreadCount } : c))
      );
    };

    const onConversationRemoved = ({ conversationId }: { conversationId: string }) => {
      setConversations((prev) => prev.filter((c) => c._id !== conversationId));
      if (activeIdRef.current === conversationId) setActiveIdState(null);
    };

    socket.on('message:new', onNewMessage);
    socket.on('message:updated', onMessageUpdated);
    socket.on('message:reactions', onReactions);
    socket.on('conversation:read', onRead);
    socket.on('messages:delivered', onDelivered);
    socket.on('typing', onTyping);
    socket.on('presence', onPresence);
    socket.on('conversation:new', onConversationNew);
    socket.on('conversation:updated', onConversationUpdated);
    socket.on('conversation:removed', onConversationRemoved);

    return () => {
      socket.off('message:new', onNewMessage);
      socket.off('message:updated', onMessageUpdated);
      socket.off('message:reactions', onReactions);
      socket.off('conversation:read', onRead);
      socket.off('messages:delivered', onDelivered);
      socket.off('typing', onTyping);
      socket.off('presence', onPresence);
      socket.off('conversation:new', onConversationNew);
      socket.off('conversation:updated', onConversationUpdated);
      socket.off('conversation:removed', onConversationRemoved);
    };
  }, [user, patchMessage]);

  // ---- Actions ------------------------------------------------------------

  const setActiveId = useCallback((id: string | null) => {
    setActiveIdState(id);
    if (id) {
      getSocket()?.emit('conversation:read', { conversationId: id });
      setConversations((prev) => prev.map((c) => (c._id === id ? { ...c, unreadCount: 0 } : c)));
    }
  }, []);

  const loadMessages = useCallback(async (conversationId: string, before?: string) => {
    const query = before ? `?before=${encodeURIComponent(before)}` : '';
    const { messages: page, hasMore: more } = await api<{ messages: Message[]; hasMore: boolean }>(
      `/api/conversations/${conversationId}/messages${query}`
    );
    setMessages((prev) => {
      const existing = before ? prev[conversationId] ?? [] : [];
      const seen = new Set(existing.map((m) => m._id));
      const merged = [...page.filter((m) => !seen.has(m._id)), ...existing];
      return { ...prev, [conversationId]: merged };
    });
    setHasMore((prev) => ({ ...prev, [conversationId]: more }));
  }, []);

  const sendMessage = useCallback(async (payload: SendPayload) => {
    const socket = getSocket();
    if (!socket) throw new Error('Not connected');
    await new Promise<void>((resolve, reject) => {
      socket.emit('message:send', payload, (res: { ok?: boolean; error?: string }) => {
        if (res?.ok) resolve();
        else reject(new Error(res?.error || 'Failed to send'));
      });
    });
  }, []);

  const editMessage = useCallback((messageId: string, text: string) => {
    getSocket()?.emit('message:edit', { messageId, text });
  }, []);

  const deleteMessage = useCallback((messageId: string) => {
    getSocket()?.emit('message:delete', { messageId });
  }, []);

  const reactToMessage = useCallback((messageId: string, emoji: string) => {
    getSocket()?.emit('message:react', { messageId, emoji });
  }, []);

  const typingTimers = useRef<Record<string, number>>({});
  const setTyping = useCallback((conversationId: string, isTyping: boolean) => {
    const socket = getSocket();
    if (!socket) return;
    socket.emit('typing', { conversationId, typing: isTyping });
    // Safety: auto-clear "typing" after 4s in case the stop event is lost
    clearTimeout(typingTimers.current[conversationId]);
    if (isTyping) {
      typingTimers.current[conversationId] = window.setTimeout(
        () => socket.emit('typing', { conversationId, typing: false }),
        4000
      );
    }
  }, []);

  const startDirectChat = useCallback(async (userId: string) => {
    const { conversation } = await api<{ conversation: Conversation }>('/api/conversations', {
      method: 'POST',
      body: { userId },
    });
    setConversations((prev) =>
      prev.some((c) => c._id === conversation._id) ? prev : [conversation, ...prev]
    );
    // Make sure both sides' sockets join the room for live events
    getSocket()?.emit('conversation:join', { conversationId: conversation._id });
    return conversation;
  }, []);

  const togglePin = useCallback(async (conversationId: string) => {
    const { pinned } = await api<{ pinned: boolean }>(`/api/conversations/${conversationId}/pin`, {
      method: 'POST',
    });
    setConversations((prev) => prev.map((c) => (c._id === conversationId ? { ...c, pinned } : c)));
  }, []);

  const value = useMemo(
    () => ({
      conversations, users, messages, hasMore, typing, activeId,
      setActiveId, loadMessages, sendMessage, editMessage, deleteMessage,
      reactToMessage, setTyping, startDirectChat, togglePin, refreshUsers,
    }),
    [conversations, users, messages, hasMore, typing, activeId,
     setActiveId, loadMessages, sendMessage, editMessage, deleteMessage,
     reactToMessage, setTyping, startDirectChat, togglePin, refreshUsers]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

function previewText(message: Message): string {
  switch (message.type) {
    case 'image': return '📷 Photo';
    case 'video': return '🎬 Video';
    case 'voice': return '🎤 Voice message';
    case 'audio': return '🎵 Audio';
    case 'file': return `📎 ${message.file?.name ?? 'File'}`;
    default: return message.text;
  }
}

export function useChat() {
  return useContext(ChatContext);
}
