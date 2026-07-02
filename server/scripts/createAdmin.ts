/**
 * Creates (or resets) the administrator account.
 *
 * Usage:
 *   npm run create-admin -- <username> <password> [display name]
 * Example:
 *   npm run create-admin -- dad supersecret "Dad"
 */
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

import User from '../src/models/User';

async function main() {
  const [username, password, displayName] = process.argv.slice(2);
  if (!username || !password) {
    console.error('Usage: npm run create-admin -- <username> <password> [display name]');
    process.exit(1);
  }
  if (!/^[a-z0-9_.]{3,30}$/.test(username.toLowerCase())) {
    console.error('Username must be 3-30 chars: lowercase letters, numbers, _ or .');
    process.exit(1);
  }
  if (password.length < 6) {
    console.error('Password must be at least 6 characters.');
    process.exit(1);
  }

  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/familychat';
  await mongoose.connect(uri);

  const passwordHash = await bcrypt.hash(password, 10);
  const existing = await User.findOne({ username: username.toLowerCase() });
  if (existing) {
    existing.passwordHash = passwordHash;
    existing.role = 'admin';
    await existing.save();
    console.log(`Updated existing user "${username}" — password reset, role set to admin.`);
  } else {
    await User.create({
      username: username.toLowerCase(),
      displayName: displayName || username,
      passwordHash,
      role: 'admin',
    });
    console.log(`Admin account "${username}" created.`);
  }
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
