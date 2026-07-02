import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { Types } from 'mongoose';
import { verifyToken } from '../middleware/auth';
import User from '../models/User';
import Conversation from '../models/Conversation';
import Message, { MessageType } from '../models/Message';
import { addSocket, removeSocket, isUserOnline } from './presence';
import { serializeConversation } from './serialize';

let io: Server | null = null;
export function getIO(): Server | null {
  return io;
}

const MESSAGE_TYPES: MessageType[] = ['text', 'image', 'video', 'audio', 'voice', 'file'];

/** Short preview text for the chat list. */
function preview(type: MessageType, text: string): string {
  switch (type) {
    case 'image': return '📷 Photo';
    case 'video': return '🎬 Video';
    case 'voice': return '🎤 Voice message';
    case 'audio': return '🎵 Audio';
    case 'file': return '📎 File';
    default: return text.slice(0, 120);
  }
}

async function loadMessage(id: Types.ObjectId) {
  return Message.findById(id)
    .populate('sender', 'username displayName avatar')
    .populate({ path: 'replyTo', populate: { path: 'sender', select: 'displayName' } });
}

export function initSocket(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    maxHttpBufferSize: 1e6,
    cors: { origin: true, credentials: true },
  });

  // Authenticate every socket with the same JWT used by the REST API
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    const payload = token ? verifyToken(token) : null;
    if (!payload) return next(new Error('unauthorized'));
    socket.data.userId = payload.id;
    socket.data.role = payload.role;
    next();
  });

  io.on('connection', async (socket: Socket) => {
    const userId: string = socket.data.userId;
    socket.join(`user:${userId}`);

    // Join a room per conversation for targeted broadcasts
    const conversations = await Conversation.find({ participants: userId }).select('_id participants');
    for (const c of conversations) socket.join(`convo:${c._id.toString()}`);

    const cameOnline = addSocket(userId, socket.id);
    if (cameOnline) {
      io!.emit('presence', { userId, online: true });
      // Mark messages addressed to this user as delivered, and tell the rooms
      const convoIds = conversations.map((c) => c._id);
      await Message.updateMany(
        { conversation: { $in: convoIds }, sender: { $ne: userId }, deliveredTo: { $ne: userId } },
        { $addToSet: { deliveredTo: new Types.ObjectId(userId) } }
      );
      for (const c of conversations) {
        socket.to(`convo:${c._id.toString()}`).emit('messages:delivered', {
          conversationId: c._id.toString(),
          userId,
        });
      }
    }

    // ---- Messaging -------------------------------------------------------

    socket.on('message:send', async (payload, ack) => {
      try {
        const { conversationId, type = 'text', text = '', file = null, replyTo = null, forwardedFrom = null } = payload ?? {};
        if (typeof conversationId !== 'string') return ack?.({ error: 'conversationId required' });
        if (!MESSAGE_TYPES.includes(type)) return ack?.({ error: 'Invalid message type' });
        const trimmed = typeof text === 'string' ? text.slice(0, 8000) : '';
        if (type === 'text' && !trimmed.trim()) return ack?.({ error: 'Message is empty' });
        if (type !== 'text' && (!file || typeof file.url !== 'string' || !file.url.startsWith('/uploads/'))) {
          return ack?.({ error: 'Attachment missing' });
        }

        const conversation = await Conversation.findOne({ _id: conversationId, participants: userId });
        if (!conversation) return ack?.({ error: 'Conversation not found' });

        // Everyone online in this conversation has effectively received it
        const deliveredTo = conversation.participants
          .map((p) => p.toString())
          .filter((p) => p !== userId && isUserOnline(p))
          .map((p) => new Types.ObjectId(p));

        const created = await Message.create({
          conversation: conversation._id,
          sender: new Types.ObjectId(userId),
          type,
          text: trimmed,
          file: type === 'text' ? null : {
            url: String(file.url),
            name: String(file.name || 'file').slice(0, 255),
            size: Number(file.size) || 0,
            mime: String(file.mime || 'application/octet-stream').slice(0, 100),
            duration: typeof file.duration === 'number' ? file.duration : undefined,
          },
          replyTo: replyTo && Types.ObjectId.isValid(replyTo) ? new Types.ObjectId(String(replyTo)) : null,
          forwardedFrom: typeof forwardedFrom === 'string' ? forwardedFrom.slice(0, 50) : null,
          deliveredTo,
          readBy: [new Types.ObjectId(userId)],
        });

        conversation.lastMessage = {
          text: preview(type, trimmed),
          sender: new Types.ObjectId(userId),
          type,
          at: created.createdAt,
        };
        conversation.updatedAt = new Date();
        await conversation.save();

        const message = await loadMessage(created._id);
        io!.to(`convo:${conversationId}`).emit('message:new', { message, conversationId });
        ack?.({ ok: true, message });
      } catch (err) {
        console.error('message:send failed:', err);
        ack?.({ error: 'Failed to send message' });
      }
    });

    socket.on('message:edit', async ({ messageId, text }, ack) => {
      try {
        if (!Types.ObjectId.isValid(messageId) || typeof text !== 'string' || !text.trim()) {
          return ack?.({ error: 'Invalid edit' });
        }
        const msg = await Message.findOne({ _id: messageId, sender: userId, deleted: false });
        if (!msg || msg.type !== 'text') return ack?.({ error: 'Message cannot be edited' });
        msg.text = text.slice(0, 8000);
        msg.editedAt = new Date();
        await msg.save();
        const message = await loadMessage(msg._id);
        io!.to(`convo:${msg.conversation.toString()}`).emit('message:updated', { message });
        ack?.({ ok: true });
      } catch {
        ack?.({ error: 'Failed to edit message' });
      }
    });

    socket.on('message:delete', async ({ messageId }, ack) => {
      try {
        if (!Types.ObjectId.isValid(messageId)) return ack?.({ error: 'Invalid message' });
        const msg = await Message.findOne({ _id: messageId, sender: userId });
        if (!msg) return ack?.({ error: 'Message not found' });
        msg.deleted = true;
        msg.text = '';
        msg.file = null;
        msg.reactions = [];
        await msg.save();
        const message = await loadMessage(msg._id);
        io!.to(`convo:${msg.conversation.toString()}`).emit('message:updated', { message });
        ack?.({ ok: true });
      } catch {
        ack?.({ error: 'Failed to delete message' });
      }
    });

    socket.on('message:react', async ({ messageId, emoji }, ack) => {
      try {
        if (!Types.ObjectId.isValid(messageId) || typeof emoji !== 'string' || emoji.length > 16) {
          return ack?.({ error: 'Invalid reaction' });
        }
        const msg = await Message.findById(messageId);
        if (!msg || msg.deleted) return ack?.({ error: 'Message not found' });
        const member = await Conversation.exists({ _id: msg.conversation, participants: userId });
        if (!member) return ack?.({ error: 'Not a participant' });

        const existing = msg.reactions.find((r) => r.user.toString() === userId);
        if (existing && existing.emoji === emoji) {
          // Same emoji again toggles the reaction off
          msg.reactions = msg.reactions.filter((r) => r.user.toString() !== userId);
        } else {
          msg.reactions = msg.reactions.filter((r) => r.user.toString() !== userId);
          msg.reactions.push({ user: new Types.ObjectId(userId), emoji });
        }
        await msg.save();
        io!.to(`convo:${msg.conversation.toString()}`).emit('message:reactions', {
          messageId,
          conversationId: msg.conversation.toString(),
          reactions: msg.reactions,
        });
        ack?.({ ok: true });
      } catch {
        ack?.({ error: 'Failed to react' });
      }
    });

    // Viewer opened a conversation: mark everything in it as read
    socket.on('conversation:read', async ({ conversationId }) => {
      if (!Types.ObjectId.isValid(conversationId)) return;
      const member = await Conversation.exists({ _id: conversationId, participants: userId });
      if (!member) return;
      await Message.updateMany(
        { conversation: conversationId, sender: { $ne: userId }, readBy: { $ne: userId } },
        { $addToSet: { readBy: new Types.ObjectId(userId), deliveredTo: new Types.ObjectId(userId) } }
      );
      io!.to(`convo:${conversationId}`).emit('conversation:read', { conversationId, userId });
    });

    // ---- Typing indicator ------------------------------------------------

    socket.on('typing', async ({ conversationId, typing }) => {
      if (!Types.ObjectId.isValid(conversationId)) return;
      const user = await User.findById(userId).select('displayName');
      socket.to(`convo:${conversationId}`).emit('typing', {
        conversationId,
        userId,
        displayName: user?.displayName ?? '',
        typing: Boolean(typing),
      });
    });

    // ---- WebRTC call signaling (relay only — media flows peer to peer) ----

    socket.on('call:offer', async ({ to, sdp, callType, conversationId }) => {
      if (typeof to !== 'string' || !isUserOnline(to)) {
        socket.emit('call:unavailable', { to });
        return;
      }
      const caller = await User.findById(userId).select('displayName avatar');
      io!.to(`user:${to}`).emit('call:incoming', {
        from: userId,
        fromName: caller?.displayName ?? 'Unknown',
        fromAvatar: caller?.avatar ?? null,
        sdp,
        callType: callType === 'video' ? 'video' : 'audio',
        conversationId,
      });
    });

    socket.on('call:answer', ({ to, sdp }) => {
      if (typeof to === 'string') io!.to(`user:${to}`).emit('call:answer', { from: userId, sdp });
    });

    socket.on('call:candidate', ({ to, candidate }) => {
      if (typeof to === 'string') io!.to(`user:${to}`).emit('call:candidate', { from: userId, candidate });
    });

    socket.on('call:reject', ({ to }) => {
      if (typeof to === 'string') io!.to(`user:${to}`).emit('call:reject', { from: userId });
    });

    socket.on('call:end', ({ to }) => {
      if (typeof to === 'string') io!.to(`user:${to}`).emit('call:end', { from: userId });
    });

    // ---- Direct conversations created via REST need rooms joined live ----

    socket.on('conversation:join', async ({ conversationId }) => {
      if (!Types.ObjectId.isValid(conversationId)) return;
      const conversation = await Conversation.findOne({ _id: conversationId, participants: userId })
        .populate('participants', 'username displayName avatar status role lastSeen');
      if (!conversation) return;
      // Join all participants' active sockets so everyone gets live events
      for (const p of conversation.participants) {
        const pid = (p as any)._id.toString();
        io!.in(`user:${pid}`).socketsJoin(`convo:${conversationId}`);
        if (pid !== userId) {
          io!.to(`user:${pid}`).emit('conversation:new', {
            conversation: { ...serializeConversation(conversation, pid), unreadCount: 0 },
          });
        }
      }
    });

    // ---- Presence --------------------------------------------------------

    socket.on('disconnect', async () => {
      const wentOffline = removeSocket(userId, socket.id);
      if (wentOffline) {
        const lastSeen = new Date();
        await User.findByIdAndUpdate(userId, { lastSeen }).catch(() => undefined);
        io!.emit('presence', { userId, online: false, lastSeen });
      }
    });
  });

  return io;
}
