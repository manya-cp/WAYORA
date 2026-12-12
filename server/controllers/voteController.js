import crypto from 'crypto';
import { Vote } from '../models/Vote.js';
import { ItineraryItem } from '../models/ItineraryItem.js';
import { Interaction } from '../models/Interaction.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { sanitizeString, isValidTimeHHMM, timeToMinutes, isValidObjectId } from '../utils/sanitize.js';
import { buildTripRoomState, emitRoomUpdate } from '../services/tripRoomState.js';

export const openVote = asyncHandler(async (req, res) => {
  const slotLabel = sanitizeString(req.body.slotLabel, 120);
  const day = Math.round(Number(req.body.day || 1));
  const startTime = sanitizeString(req.body.startTime || '18:00', 5);
  const endTime = sanitizeString(req.body.endTime || '20:00', 5);
  const durationMinutes = Math.max(1, Math.min(10080, Number(req.body.durationMinutes || 60)));
  const rawOptions = Array.isArray(req.body.options) ? req.body.options : [];

  if (!slotLabel) throw new AppError('Vote slot label is required.', 400, 'VALIDATION_ERROR');
  if (!isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime) || (timeToMinutes(endTime) ?? 0) <= (timeToMinutes(startTime) ?? 0)) {
    throw new AppError('Valid start and end times are required.', 400, 'VALIDATION_ERROR');
  }
  if (rawOptions.length < 2) {
    throw new AppError('At least 2 options are required to open a contested-slot vote.', 400, 'VALIDATION_ERROR');
  }

  const options = rawOptions.slice(0, 6).map((opt) => ({
    optionId: crypto.randomUUID(),
    title: sanitizeString(opt.title, 140) || 'Option',
    description: sanitizeString(opt.description || '', 600),
    category: sanitizeString(opt.category || 'activity', 30),
    costCents: Math.max(0, Math.round(Number(opt.costCents || 0))),
    venueId: isValidObjectId(opt.venueId) ? opt.venueId : null,
    location: {
      name: sanitizeString(opt.location?.name || '', 160),
      lat: opt.location?.lat ?? null,
      lng: opt.location?.lng ?? null,
    },
    votes: [],
  }));

  const vote = await Vote.create({
    tripId: req.trip._id,
    slotLabel,
    day,
    startTime,
    endTime,
    options,
    deadline: new Date(Date.now() + durationMinutes * 60_000),
    status: 'open',
    createdBy: req.user._id,
  });

  const state = await buildTripRoomState(req.trip._id);
  emitRoomUpdate(req.app.locals.io, req.trip._id.toString(), 'vote:updated', {
    vote,
    state,
    action: 'opened',
  });

  res.status(201).json({ success: true, data: { vote, state } });
});

export const castVote = asyncHandler(async (req, res) => {
  const { voteId } = req.params;
  const optionId = sanitizeString(req.body.optionId, 80);
  if (!isValidObjectId(voteId)) throw new AppError('Invalid vote ID.', 400, 'INVALID_ID');

  const vote = await Vote.findOne({ _id: voteId, tripId: req.trip._id });
  if (!vote) throw new AppError('Vote session not found.', 404, 'NOT_FOUND');
  if (vote.status !== 'open') throw new AppError('This vote is already closed.', 409, 'VOTE_CLOSED');

  const userId = req.user._id.toString();
  const alreadyVoted = vote.options.some((opt) =>
    opt.votes.some((v) => v.toString() === userId)
  );
  if (alreadyVoted) {
    throw new AppError('Duplicate vote rejected: you have already voted in this slot.', 409, 'DUPLICATE_VOTE');
  }

  const targetOption = vote.options.find((o) => o.optionId === optionId);
  if (!targetOption) throw new AppError('Selected vote option does not exist.', 404, 'OPTION_NOT_FOUND');

  targetOption.votes.push(req.user._id);
  await vote.save();

  if (targetOption.venueId) {
    await Interaction.create({
      userId: req.user._id,
      tripId: req.trip._id,
      venueId: targetOption.venueId,
      interactionType: 'vote',
    });
  }

  const state = await buildTripRoomState(req.trip._id);
  emitRoomUpdate(req.app.locals.io, req.trip._id.toString(), 'vote:updated', {
    vote,
    state,
    action: 'cast',
  });

  res.json({ success: true, data: { vote, state } });
});

export async function resolveVoteInternal(vote, actorUserId) {
  if (vote.status === 'resolved') return { vote, appliedItem: null };

  // Select winning option (highest vote count; deterministic tie-break by first option)
  let winner = vote.options[0];
  for (const opt of vote.options) {
    if (opt.votes.length > winner.votes.length) {
      winner = opt;
    }
  }

  const appliedItem = await ItineraryItem.create({
    tripId: vote.tripId,
    title: winner.title,
    description: winner.description || `Selected via group vote (${vote.slotLabel})`,
    category: ['activity', 'lodging', 'restaurant', 'attraction', 'transit'].includes(winner.category)
      ? winner.category
      : 'activity',
    day: vote.day,
    startTime: vote.startTime,
    endTime: vote.endTime,
    costCents: winner.costCents || 0,
    venueId: winner.venueId || null,
    location: winner.location || { name: '', lat: null, lng: null },
    status: 'Locked',
    lockedBy: actorUserId,
    version: 1,
    createdBy: actorUserId,
  });

  vote.status = 'resolved';
  vote.winningOptionId = winner.optionId;
  vote.appliedItemId = appliedItem._id;
  await vote.save();

  return { vote, appliedItem, winner };
}

export const resolveVote = asyncHandler(async (req, res) => {
  const { voteId } = req.params;
  if (!isValidObjectId(voteId)) throw new AppError('Invalid vote ID.', 400, 'INVALID_ID');

  const vote = await Vote.findOne({ _id: voteId, tripId: req.trip._id });
  if (!vote) throw new AppError('Vote session not found.', 404, 'NOT_FOUND');
  if (vote.status !== 'open') throw new AppError('Vote has already been resolved.', 409, 'ALREADY_RESOLVED');

  const { appliedItem, winner } = await resolveVoteInternal(vote, req.user._id);
  const state = await buildTripRoomState(req.trip._id);

  emitRoomUpdate(req.app.locals.io, req.trip._id.toString(), 'vote:updated', {
    vote,
    appliedItem,
    winner,
    state,
    action: 'resolved',
  });
  emitRoomUpdate(req.app.locals.io, req.trip._id.toString(), 'board:updated', {
    ...state,
    reason: 'vote_resolved',
  });

  res.json({ success: true, data: { vote, appliedItem, winner, state } });
});
