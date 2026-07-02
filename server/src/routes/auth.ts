import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User, { publicUser } from '../models/User';
import { requireAuth, signToken } from '../middleware/auth';
import { isNonEmptyString, isValidPassword } from '../utils/validate';
import { isUserOnline } from '../socket/presence';

const router = Router();

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { username, password } = req.body ?? {};
  if (!isNonEmptyString(username, 100) || !isNonEmptyString(password, 200)) {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }
  const user = await User.findOne({ username: String(username).toLowerCase().trim() });
  // Same error for unknown user and wrong password — don't leak which one it was.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }
  const token = signToken({ id: user._id.toString(), role: user.role });
  res.json({ token, user: publicUser(user, true) });
});

// GET /api/auth/me — current user from token
router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user!.id);
  if (!user) {
    res.status(401).json({ error: 'User no longer exists' });
    return;
  }
  res.json({ user: publicUser(user, isUserOnline(user._id.toString())) });
});

// POST /api/auth/change-password
router.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (!isNonEmptyString(currentPassword, 200) || !isValidPassword(newPassword)) {
    res.status(400).json({ error: 'New password must be 6-128 characters' });
    return;
  }
  const user = await User.findById(req.user!.id);
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    res.status(400).json({ error: 'Current password is incorrect' });
    return;
  }
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ ok: true });
});

export default router;
