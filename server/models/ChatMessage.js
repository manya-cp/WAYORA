import mongoose from 'mongoose';

const reactionSchema = new mongoose.Schema(
  {
    emoji: { type: String, required: true, maxlength: 16 },
    users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { _id: false }
);

const chatMessageSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    senderName: { type: String, required: true, trim: true },
    senderRole: { type: String, default: 'Planner' },
    message: { type: String, required: true, trim: true, maxlength: 1500 },
    reactions: { type: [reactionSchema], default: [] },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

chatMessageSchema.index({ tripId: 1, timestamp: 1 });

export const ChatMessage =
  mongoose.models.ChatMessage || mongoose.model('ChatMessage', chatMessageSchema);
