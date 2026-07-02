import { Router } from 'express';
import User, { publicUser } from '../models/User';
import { requireAuth } from '../middleware/auth';
import { upload } from '../middleware/upload';
import { isOptionalString } from '../utils/validate';
import { isUserOnline } from '../socket/presence';

const router = Router();
router.use(requireAuth);

// GET /api/users — everyone in the family (small, trusted user base)
router.get('/', async (_req, res) => {
  const users = await User.find().sort({ displayName: 1 });
  res.json({ users: users.map((u) => publicUser(u, isUserOnline(u._id.toString()))) });
});

// PUT /api/users/me — update display name / status text
router.put('/me', async (req, res) => {
  const { displayName, status } = req.body ?? {};
  if (!isOptionalString(displayName, 50) || !isOptionalString(status, 120)) {
    res.status(400).json({ error: 'Invalid profile fields' });
    return;
  }
  const user = await User.findById(req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (typeof displayName === 'string' && displayName.trim()) user.displayName = displayName.trim();
  if (typeof status === 'string') user.status = status.trim();
  await user.save();
  res.json({ user: publicUser(user, true) });
});

// POST /api/users/me/avatar — upload a new profile picture
router.post('/me/avatar', upload.single('avatar'), async (req, res) => {
  if (!req.file || !req.file.mimetype.startsWith('image/')) {
    res.status(400).json({ error: 'An image file is required' });
    return;
  }
  const user = await User.findById(req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  user.avatar = `/uploads/${req.file.filename}`;
  await user.save();
  res.json({ user: publicUser(user, true) });
});

export default router;
