export interface User {
  _id: string;
  username: string;
  displayName: string;
  avatar: string | null;
  status: string;
  role: 'admin' | 'user';
  lastSeen: string;
  online: boolean;
}

export type MessageType = 'text' | 'image' | 'video' | 'audio' | 'voice' | 'file';

export interface FileMeta {
  url: string;
  name: string;
  size: number;
  mime: string;
  duration?: number;
}

export interface Reaction {
  user: string;
  emoji: string;
}

export interface Message {
  _id: string;
  conversation: string;
  sender: Pick<User, '_id' | 'username' | 'displayName' | 'avatar'>;
  type: MessageType;
  text: string;
  file: FileMeta | null;
  replyTo: (Omit<Message, 'replyTo'> & { sender: { _id: string; displayName: string } }) | null;
  forwardedFrom: string | null;
  reactions: Reaction[];
  deliveredTo: string[];
  readBy: string[];
  editedAt: string | null;
  deleted: boolean;
  createdAt: string;
  /** Local-only flag while a send is in flight */
  pending?: boolean;
}

export interface Conversation {
  _id: string;
  type: 'direct' | 'group';
  name: string | null;
  avatar: string | null;
  createdBy: string | null;
  participants: User[];
  lastMessage: { text: string; sender: string; type: string; at: string } | null;
  pinned: boolean;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export type CallType = 'audio' | 'video';

export type CallState =
  | { phase: 'idle' }
  | {
      phase: 'incoming' | 'outgoing' | 'connecting' | 'active';
      peerId: string;
      peerName: string;
      peerAvatar: string | null;
      callType: CallType;
      startedAt?: number;
    };
