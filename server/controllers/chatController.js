import { ChatMessage } from '../models/ChatMessage.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { sanitizeString, isValidObjectId } from '../utils/sanitize.js';
import { emitRoomUpdate } from '../services/tripRoomState.js';

export const getTripChat = asyncHandler(async (req, res) => {
  const messages = await ChatMessage.find({ tripId: req.trip._id })
    .sort({ timestamp: 1 })
    .limit(200);
  res.json({ success: true, data: { messages } });
});

export const postTripChat = asyncHandler(async (req, res) => {
  const text = sanitizeString(req.body.message, 1500);
  if (!text) throw new AppError('Message cannot be empty.', 400, 'VALIDATION_ERROR');

  const msg = await ChatMessage.create({
    tripId: req.trip._id,
    sender: req.user._id,
    senderName: req.user.name,
    senderRole: req.tripRole || req.user.role,
    message: text,
    timestamp: new Date(),
  });

  emitRoomUpdate(req.app.locals.io, req.trip._id.toString(), 'chat:message', msg);
  res.status(201).json({ success: true, data: { message: msg } });
});

export const toggleChatReaction = asyncHandler(async (req, res) => {
  const { messageId } = req.params;
  const emoji = sanitizeString(req.body.emoji, 16);
  if (!isValidObjectId(messageId)) throw new AppError('Invalid message ID.', 400, 'INVALID_ID');
  if (!emoji) throw new AppError('Emoji is required.', 400, 'VALIDATION_ERROR');

  const msg = await ChatMessage.findOne({ _id: messageId, tripId: req.trip._id });
  if (!msg) throw new AppError('Chat message not found.', 404, 'NOT_FOUND');

  const userId = req.user._id.toString();
  let bucket = msg.reactions.find((r) => r.emoji === emoji);
  if (!bucket) {
    msg.reactions.push({ emoji, users: [req.user._id] });
  } else {
    const exists = bucket.users.some((u) => u.toString() === userId);
    if (exists) {
      bucket.users = bucket.users.filter((u) => u.toString() !== userId);
      if (bucket.users.length === 0) {
        msg.reactions = msg.reactions.filter((r) => r.emoji !== emoji);
      }
    } else {
      bucket.users.push(req.user._id);
    }
  }

  await msg.save();
  emitRoomUpdate(req.app.locals.io, req.trip._id.toString(), 'chat:reaction', msg);
  res.json({ success: true, data: { message: msg } });
});
