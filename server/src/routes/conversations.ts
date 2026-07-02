import { Router } from 'express';
import { Types } from 'mongoose';
import Conversation from '../models/Conversation';
import Message from '../models/Message';
import { requireAuth } from '../middleware/auth';
import { isObjectId } from '../utils/validate';
import { serializeConversation } from '../socket/serialize';

const router = Router();
router.use(requireAuth);

// GET /api/conversations — the user's chat list with unread counts
router.get('/', async (req, res) => {
  const userId = new Types.ObjectId(req.user!.id);
  const conversations = await Conversation.find({ participants: userId })
    .sort({ updatedAt: -1 })
    .populate('participants', 'username displayName avatar status role lastSeen');

  // Unread = messages from others that I haven't read yet, per conversation
  const unread = await Message.aggregate([
    {
      $match: {
        conversation: { $in: conversations.map((c) => c._id) },
        sender: { $ne: userId },
        readBy: { $ne: userId },
        deleted: false,
      },
    },
    { $group: { _id: '$conversation', count: { $sum: 1 } } },
  ]);
  const unreadMap = new Map(unread.map((u) => [u._id.toString(), u.count as number]));

  res.json({
    conversations: conversations.map((c) => ({
      ...serializeConversation(c, req.user!.id),
      unreadCount: unreadMap.get(c._id.toString()) ?? 0,
    })),
  });
});

// POST /api/conversations — start (or reopen) a one-to-one chat
router.post('/', async (req, res) => {
  const { userId } = req.body ?? {};
  if (!isObjectId(userId)) {
    res.status(400).json({ error: 'userId is required' });
    return;
  }
  if (userId === req.user!.id) {
    res.status(400).json({ error: 'You cannot chat with yourself' });
    return;
  }
  const me = new Types.ObjectId(req.user!.id);
  const other = new Types.ObjectId(userId);

  let conversation = await Conversation.findOne({
    type: 'direct',
    participants: { $all: [me, other], $size: 2 },
  });
  if (!conversation) {
    conversation = await Conversation.create({
      type: 'direct',
      participants: [me, other],
      createdBy: me,
    });
  }
  await conversation.populate('participants', 'username displayName avatar status role lastSeen');
  res.json({ conversation: { ...serializeConversation(conversation, req.user!.id), unreadCount: 0 } });
});

// POST /api/conversations/:id/pin — toggle pin for the current user
router.post('/:id/pin', async (req, res) => {
  if (!isObjectId(req.params.id)) {
    res.status(400).json({ error: 'Invalid conversation id' });
    return;
  }
  const conversation = await Conversation.findOne({
    _id: req.params.id,
    participants: req.user!.id,
  });
  if (!conversation) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  const me = req.user!.id;
  const pinned = conversation.pinnedBy.some((id) => id.toString() === me);
  if (pinned) {
    conversation.pinnedBy = conversation.pinnedBy.filter((id) => id.toString() !== me);
  } else {
    conversation.pinnedBy.push(new Types.ObjectId(me));
  }
  await conversation.save();
  res.json({ pinned: !pinned });
});

// GET /api/conversations/:id/messages?before=<iso>&limit=50 — paginated history
router.get('/:id/messages', async (req, res) => {
  if (!isObjectId(req.params.id)) {
    res.status(400).json({ error: 'Invalid conversation id' });
    return;
  }
  const conversation = await Conversation.findOne({
    _id: req.params.id,
    participants: req.user!.id,
  });
  if (!conversation) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  const limit = Math.min(parseInt(String(req.query.limit || '50'), 10) || 50, 100);
  const before = req.query.before ? new Date(String(req.query.before)) : null;
  const filter: Record<string, unknown> = { conversation: conversation._id };
  if (before && !isNaN(before.getTime())) filter.createdAt = { $lt: before };

  const messages = await Message.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('sender', 'username displayName avatar')
    .populate({ path: 'replyTo', populate: { path: 'sender', select: 'displayName' } });

  res.json({ messages: messages.reverse(), hasMore: messages.length === limit });
});

// GET /api/conversations/:id/search?q=... — search inside one conversation
router.get('/:id/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!isObjectId(req.params.id) || q.length < 2) {
    res.status(400).json({ error: 'A search term of at least 2 characters is required' });
    return;
  }
  const conversation = await Conversation.findOne({
    _id: req.params.id,
    participants: req.user!.id,
  });
  if (!conversation) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const messages = await Message.find({
    conversation: conversation._id,
    deleted: false,
    text: { $regex: escaped, $options: 'i' },
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('sender', 'username displayName avatar');
  res.json({ messages });
});

export default router;
