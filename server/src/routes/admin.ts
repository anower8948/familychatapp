import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import User, { publicUser } from '../models/User';
import Conversation from '../models/Conversation';
import Message from '../models/Message';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { isNonEmptyString, isObjectId, isValidPassword, isValidUsername } from '../utils/validate';
import { isUserOnline } from '../socket/presence';
import { getIO } from '../socket';
import { serializeConversation } from '../socket/serialize';

const router = Router();
router.use(requireAuth, requireAdmin);

// POST /api/admin/users — create a family member account
router.post('/users', async (req, res) => {
  const { username, displayName, password } = req.body ?? {};
  if (!isValidUsername(String(username || '').toLowerCase())) {
    res.status(400).json({ error: 'Username: 3-30 chars, lowercase letters, numbers, _ or .' });
    return;
  }
  if (!isNonEmptyString(displayName, 50) || !isValidPassword(password)) {
    res.status(400).json({ error: 'Display name and a password of 6+ characters are required' });
    return;
  }
  const existing = await User.findOne({ username: String(username).toLowerCase() });
  if (existing) {
    res.status(409).json({ error: 'Username is already taken' });
    return;
  }
  const user = await User.create({
    username: String(username).toLowerCase(),
    displayName: String(displayName).trim(),
    passwordHash: await bcrypt.hash(password, 10),
    role: 'user',
  });
  res.status(201).json({ user: publicUser(user) });
});

// DELETE /api/admin/users/:id — remove an account and its memberships
router.delete('/users/:id', async (req, res) => {
  if (!isObjectId(req.params.id)) {
    res.status(400).json({ error: 'Invalid user id' });
    return;
  }
  if (req.params.id === req.user!.id) {
    res.status(400).json({ error: 'You cannot delete your own admin account' });
    return;
  }
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const userId = new Types.ObjectId(req.params.id);
  // Delete their 1:1 conversations, remove them from groups. Their past
  // group messages remain (normal chat-app behavior).
  const directs = await Conversation.find({ type: 'direct', participants: userId });
  await Message.deleteMany({ conversation: { $in: directs.map((c) => c._id) } });
  await Conversation.deleteMany({ _id: { $in: directs.map((c) => c._id) } });
  await Conversation.updateMany({ participants: userId }, { $pull: { participants: userId } });
  // Force any open sessions of that user to disconnect
  getIO()?.in(`user:${req.params.id}`).disconnectSockets(true);
  res.json({ ok: true });
});

// POST /api/admin/users/:id/reset-password
router.post('/users/:id/reset-password', async (req, res) => {
  const { password } = req.body ?? {};
  if (!isObjectId(req.params.id) || !isValidPassword(password)) {
    res.status(400).json({ error: 'A password of 6-128 characters is required' });
    return;
  }
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  user.passwordHash = await bcrypt.hash(password, 10);
  await user.save();
  res.json({ ok: true });
});

// POST /api/admin/groups — create a group chat
router.post('/groups', async (req, res) => {
  const { name, memberIds } = req.body ?? {};
  if (!isNonEmptyString(name, 60)) {
    res.status(400).json({ error: 'Group name is required' });
    return;
  }
  if (!Array.isArray(memberIds) || memberIds.some((id) => !isObjectId(id))) {
    res.status(400).json({ error: 'memberIds must be a list of user ids' });
    return;
  }
  const ids = [...new Set([...memberIds, req.user!.id])]; // admin is always a member
  const users = await User.find({ _id: { $in: ids } });
  if (users.length < 2) {
    res.status(400).json({ error: 'A group needs at least 2 members' });
    return;
  }
  const conversation = await Conversation.create({
    type: 'group',
    name: String(name).trim(),
    participants: users.map((u) => u._id),
    createdBy: new Types.ObjectId(req.user!.id),
  });
  await conversation.populate('participants', 'username displayName avatar status role lastSeen');

  // Tell every member their chat list has a new conversation
  const io = getIO();
  for (const u of users) {
    io?.in(`user:${u._id.toString()}`).socketsJoin(`convo:${conversation._id.toString()}`);
    io?.to(`user:${u._id.toString()}`).emit('conversation:new', {
      conversation: { ...serializeConversation(conversation, u._id.toString()), unreadCount: 0 },
    });
  }
  res.status(201).json({ conversation: { ...serializeConversation(conversation, req.user!.id), unreadCount: 0 } });
});

// PUT /api/admin/groups/:id/members — add or remove one member
router.put('/groups/:id/members', async (req, res) => {
  const { userId, action } = req.body ?? {};
  if (!isObjectId(req.params.id) || !isObjectId(userId) || !['add', 'remove'].includes(action)) {
    res.status(400).json({ error: 'userId and action ("add"|"remove") are required' });
    return;
  }
  const conversation = await Conversation.findOne({ _id: req.params.id, type: 'group' });
  if (!conversation) {
    res.status(404).json({ error: 'Group not found' });
    return;
  }
  const target = new Types.ObjectId(userId);
  const isMember = conversation.participants.some((id) => id.toString() === userId);
  const io = getIO();

  if (action === 'add' && !isMember) {
    conversation.participants.push(target);
  } else if (action === 'remove' && isMember) {
    conversation.participants = conversation.participants.filter((id) => id.toString() !== userId);
    io?.to(`user:${userId}`).emit('conversation:removed', { conversationId: req.params.id });
    io?.in(`user:${userId}`).socketsLeave(`convo:${req.params.id}`);
  }
  await conversation.save();
  await conversation.populate('participants', 'username displayName avatar status role lastSeen');

  for (const p of conversation.participants) {
    const pid = (p as any)._id.toString();
    if (action === 'add' && pid === userId) {
      io?.in(`user:${pid}`).socketsJoin(`convo:${req.params.id}`);
      io?.to(`user:${pid}`).emit('conversation:new', {
        conversation: { ...serializeConversation(conversation, pid), unreadCount: 0 },
      });
    } else {
      io?.to(`user:${pid}`).emit('conversation:updated', {
        conversation: serializeConversation(conversation, pid),
      });
    }
  }
  res.json({ conversation: serializeConversation(conversation, req.user!.id) });
});

// GET /api/admin/groups — all groups (for the admin panel)
router.get('/groups', async (req, res) => {
  const groups = await Conversation.find({ type: 'group' })
    .sort({ updatedAt: -1 })
    .populate('participants', 'username displayName avatar status role lastSeen');
  res.json({ groups: groups.map((g) => serializeConversation(g, req.user!.id)) });
});

// GET /api/admin/users — user list with online state
router.get('/users', async (_req, res) => {
  const users = await User.find().sort({ createdAt: 1 });
  res.json({ users: users.map((u) => publicUser(u, isUserOnline(u._id.toString()))) });
});

export default router;
