import mongoose, { Schema, Document, Types } from 'mongoose';

export type MessageType = 'text' | 'image' | 'video' | 'audio' | 'voice' | 'file';

export interface IMessage extends Document {
  _id: Types.ObjectId;
  conversation: Types.ObjectId;
  sender: Types.ObjectId;
  type: MessageType;
  text: string;
  file: {
    url: string;
    name: string;
    size: number;
    mime: string;
    /** Duration in seconds for audio/voice/video, when known */
    duration?: number;
  } | null;
  replyTo: Types.ObjectId | null;
  /** Display name of the original sender when forwarded */
  forwardedFrom: string | null;
  reactions: { user: Types.ObjectId; emoji: string }[];
  deliveredTo: Types.ObjectId[];
  readBy: Types.ObjectId[];
  editedAt: Date | null;
  deleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const messageSchema = new Schema<IMessage>(
  {
    conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
      type: String,
      enum: ['text', 'image', 'video', 'audio', 'voice', 'file'],
      default: 'text',
    },
    text: { type: String, default: '', maxlength: 8000 },
    file: {
      type: new Schema(
        { url: String, name: String, size: Number, mime: String, duration: Number },
        { _id: false }
      ),
      default: null,
    },
    replyTo: { type: Schema.Types.ObjectId, ref: 'Message', default: null },
    forwardedFrom: { type: String, default: null },
    reactions: [
      {
        user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        emoji: { type: String, required: true, maxlength: 16 },
      },
    ],
    deliveredTo: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    editedAt: { type: Date, default: null },
    deleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

messageSchema.index({ conversation: 1, createdAt: -1 });
messageSchema.index({ text: 'text' });

export default mongoose.model<IMessage>('Message', messageSchema);
