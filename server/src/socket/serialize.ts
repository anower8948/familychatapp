import { IConversation } from '../models/Conversation';
import { isUserOnline } from './presence';

/**
 * Shape a conversation for the client: participants get an `online` flag and
 * `pinnedBy` collapses into a per-user `pinned` boolean.
 */
export function serializeConversation(conversation: IConversation, viewerId: string) {
  const obj = conversation.toObject({ virtuals: false }) as Record<string, any>;
  return {
    _id: obj._id.toString(),
    type: obj.type,
    name: obj.name,
    avatar: obj.avatar,
    createdBy: obj.createdBy?.toString() ?? null,
    participants: (obj.participants as any[]).map((p) =>
      p && p.username !== undefined
        ? {
            _id: p._id.toString(),
            username: p.username,
            displayName: p.displayName,
            avatar: p.avatar,
            status: p.status,
            role: p.role,
            lastSeen: p.lastSeen,
            online: isUserOnline(p._id.toString()),
          }
        : { _id: p.toString() }
    ),
    lastMessage: obj.lastMessage,
    pinned: (obj.pinnedBy as any[]).some((id) => id.toString() === viewerId),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}
