import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IUser extends Document {
  _id: Types.ObjectId;
  username: string;
  displayName: string;
  passwordHash: string;
  avatar: string | null;
  /** Short status text shown on the profile, e.g. "At work" */
  status: string;
  role: 'admin' | 'user';
  lastSeen: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-z0-9_.]+$/,
    },
    displayName: { type: String, required: true, trim: true, maxlength: 50 },
    passwordHash: { type: String, required: true },
    avatar: { type: String, default: null },
    status: { type: String, default: 'Hey there! I am using Family Chat.', maxlength: 120 },
    role: { type: String, enum: ['admin', 'user'], default: 'user' },
    lastSeen: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

/** Shape sent to clients — never includes the password hash. */
export function publicUser(user: IUser, online = false) {
  return {
    _id: user._id.toString(),
    username: user.username,
    displayName: user.displayName,
    avatar: user.avatar,
    status: user.status,
    role: user.role,
    lastSeen: user.lastSeen,
    online,
  };
}

export default mongoose.model<IUser>('User', userSchema);
