import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IConversation extends Document {
  _id: Types.ObjectId;
  type: 'direct' | 'group';
  /** Group name (groups only) */
  name: string | null;
  /** Group avatar (groups only) */
  avatar: string | null;
  participants: Types.ObjectId[];
  createdBy: Types.ObjectId | null;
  /** Users who pinned this conversation to the top of their list */
  pinnedBy: Types.ObjectId[];
  /** Denormalized preview for the chat list */
  lastMessage: {
    text: string;
    sender: Types.ObjectId;
    type: string;
    at: Date;
  } | null;
  createdAt: Date;
  updatedAt: Date;
}

const conversationSchema = new Schema<IConversation>(
  {
    type: { type: String, enum: ['direct', 'group'], required: true },
    name: { type: String, default: null, trim: true, maxlength: 60 },
    avatar: { type: String, default: null },
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    pinnedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    lastMessage: {
      // Explicit sub-schema: the field named "type" inside would otherwise
      // confuse Mongoose's shorthand syntax.
      type: new Schema(
        {
          text: String,
          sender: { type: Schema.Types.ObjectId, ref: 'User' },
          type: String,
          at: Date,
        },
        { _id: false }
      ),
      default: null,
    },
  },
  { timestamps: true }
);

conversationSchema.index({ participants: 1, updatedAt: -1 });

export default mongoose.model<IConversation>('Conversation', conversationSchema);
