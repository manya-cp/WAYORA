import crypto from 'crypto';
import { Trip } from '../models/Trip.js';
import { User } from '../models/User.js';
import { ItineraryItem } from '../models/ItineraryItem.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { Vote } from '../models/Vote.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { sanitizeString, sanitizeStringArray, isValidObjectId } from '../utils/sanitize.js';
import { buildTripRoomState, emitRoomUpdate } from '../services/tripRoomState.js';

function generateInviteCode() {
  return 'WY-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw new AppError('User not found.', 404, 'NOT_FOUND');

  if (req.body.name !== undefined) {
    const cleanName = sanitizeString(req.body.name, 80);
    if (cleanName.length < 2) throw new AppError('Name must be at least 2 characters.', 400, 'VALIDATION_ERROR');
    user.name = cleanName;
  }

  if (req.body.dietaryTags !== undefined) {
    user.preferences.dietaryTags = sanitizeStringArray(req.body.dietaryTags);
  }
  if (req.body.budgetCeilingCents !== undefined) {
    const cents = Math.round(Number(req.body.budgetCeilingCents));
    if (Number.isNaN(cents) || cents < 0) {
      throw new AppError('Budget ceiling must be a non-negative amount.', 400, 'VALIDATION_ERROR');
    }
    user.preferences.budgetCeilingCents = cents;
  }
  if (req.body.homeCity !== undefined) {
    user.preferences.homeCity = sanitizeString(req.body.homeCity, 80);
  }
  if (req.body.travelStyle !== undefined) {
    user.preferences.travelStyle = sanitizeString(req.body.travelStyle, 40);
  }

  await user.save();
  res.json({ success: true, data: { user: user.toSafeJSON() } });
});

export const listMyTrips = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const query =
    req.user.role === 'Admin'
      ? {}
      : { $or: [{ owner: userId }, { 'members.user': userId }] };

  const trips = await Trip.find(query)
    .populate('owner', 'name email role')
    .populate('members.user', 'name email role')
    .sort({ startDate: 1 });

  const enriched = await Promise.all(
    trips.map(async (t) => {
      const items = await ItineraryItem.find({ tripId: t._id });
      const totalPlannedCents = items.reduce((s, it) => s + (it.costCents || 0), 0);
      return {
        ...t.toObject(),
        itemCount: items.length,
        totalPlannedCents,
      };
    })
  );

  res.json({ success: true, data: { trips: enriched } });
});

export const createTrip = asyncHandler(async (req, res) => {
  const name = sanitizeString(req.body.name, 120);
  const destination = sanitizeString(req.body.destination, 120);
  const description = sanitizeString(req.body.description || '', 1000);
  const startDate = new Date(req.body.startDate);
  const endDate = new Date(req.body.endDate);
  const totalBudgetCents = Math.round(Number(req.body.totalBudgetCents));
  const maxTravelers = Math.round(Number(req.body.maxTravelers || 6));

  if (name.length < 2) throw new AppError('Trip name is required.', 400, 'VALIDATION_ERROR');
  if (destination.length < 2) throw new AppError('Destination is required.', 400, 'VALIDATION_ERROR');
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new AppError('Valid start and end dates are required.', 400, 'VALIDATION_ERROR');
  }
  if (endDate < startDate) {
    throw new AppError('End date cannot be earlier than start date.', 400, 'VALIDATION_ERROR');
  }
  if (Number.isNaN(totalBudgetCents) || totalBudgetCents < 0) {
    throw new AppError('Total group budget must be non-negative.', 400, 'VALIDATION_ERROR');
  }
  if (Number.isNaN(maxTravelers) || maxTravelers < 1 || maxTravelers > 50) {
    throw new AppError('Number of travelers must be between 1 and 50.', 400, 'VALIDATION_ERROR');
  }

  let inviteCode = generateInviteCode();
  while (await Trip.exists({ inviteCode })) {
    inviteCode = generateInviteCode();
  }

  const trip = await Trip.create({
    name,
    destination,
    startDate,
    endDate,
    totalBudgetCents,
    maxTravelers,
    description,
    inviteCode,
    owner: req.user._id,
    members: [
      {
        user: req.user._id,
        role: 'Leader',
        weight: 1,
      },
    ],
    settings: {
      splitMode: req.body.splitMode === 'weighted' ? 'weighted' : 'equal',
    },
  });

  const populated = await Trip.findById(trip._id)
    .populate('owner', 'name email role')
    .populate('members.user', 'name email role preferences');

  res.status(201).json({ success: true, data: { trip: populated } });
});

export const getTripRoom = asyncHandler(async (req, res) => {
  const state = await buildTripRoomState(req.trip._id);
  res.json({
    success: true,
    data: {
      ...state,
      myTripRole: req.tripRole,
    },
  });
});

export const updateTrip = asyncHandler(async (req, res) => {
  const trip = req.trip;
  if (req.body.name !== undefined) {
    const clean = sanitizeString(req.body.name, 120);
    if (clean.length < 2) throw new AppError('Trip name must be at least 2 characters.', 400, 'VALIDATION_ERROR');
    trip.name = clean;
  }
  if (req.body.description !== undefined) {
    trip.description = sanitizeString(req.body.description, 1000);
  }
  if (req.body.totalBudgetCents !== undefined) {
    const cents = Math.round(Number(req.body.totalBudgetCents));
    if (Number.isNaN(cents) || cents < 0) throw new AppError('Budget must be non-negative.', 400, 'VALIDATION_ERROR');
    trip.totalBudgetCents = cents;
  }
  if (req.body.splitMode !== undefined && ['equal', 'weighted'].includes(req.body.splitMode)) {
    trip.settings.splitMode = req.body.splitMode;
  }
  if (req.body.status !== undefined && ['planning', 'active', 'completed'].includes(req.body.status)) {
    trip.status = req.body.status;
  }
  await trip.save();

  const state = await buildTripRoomState(trip._id);
  emitRoomUpdate(req.app.locals.io, trip._id.toString(), 'board:updated', {
    ...state,
    reason: 'trip_settings_updated',
  });

  res.json({ success: true, data: state });
});

export const deleteTrip = asyncHandler(async (req, res) => {
  const tripId = req.trip._id;
  await Promise.all([
    ItineraryItem.deleteMany({ tripId }),
    ChatMessage.deleteMany({ tripId }),
    Vote.deleteMany({ tripId }),
    Trip.deleteOne({ _id: tripId }),
  ]);
  emitRoomUpdate(req.app.locals.io, tripId.toString(), 'trip:deleted', { tripId: tripId.toString() });
  res.json({ success: true, data: { deleted: true } });
});

export const regenerateInviteCode = asyncHandler(async (req, res) => {
  let inviteCode = generateInviteCode();
  while (await Trip.exists({ inviteCode })) {
    inviteCode = generateInviteCode();
  }
  req.trip.inviteCode = inviteCode;
  await req.trip.save();
  res.json({ success: true, data: { inviteCode } });
});

export const joinTripByCode = asyncHandler(async (req, res) => {
  const code = sanitizeString(req.body.inviteCode || '', 24).toUpperCase();
  if (!code) throw new AppError('Invite code is required.', 400, 'VALIDATION_ERROR');

  const trip = await Trip.findOne({ inviteCode: code });
  if (!trip) throw new AppError('Invalid or expired invitation code.', 404, 'INVITE_NOT_FOUND');

  const userId = req.user._id.toString();
  const alreadyMember = trip.members.some((m) => m.user.toString() === userId);

  if (!alreadyMember) {
    if (trip.members.length >= trip.maxTravelers) {
      throw new AppError(
        `This trip room has reached its maximum capacity of ${trip.maxTravelers} travelers.`,
        409,
        'ROOM_FULL'
      );
    }

    const assignedRole =
      req.user.role === 'Viewer' ? 'Viewer' : 'Planner';

    trip.members.push({
      user: req.user._id,
      role: assignedRole,
      weight: 1,
    });
    await trip.save();
  }

  const state = await buildTripRoomState(trip._id);
  emitRoomUpdate(req.app.locals.io, trip._id.toString(), 'board:updated', {
    ...state,
    reason: 'member_joined',
  });

  res.json({
    success: true,
    data: {
      ...state,
      alreadyMember,
    },
  });
});

export const updateMemberWeights = asyncHandler(async (req, res) => {
  const weights = req.body.weights;
  if (!Array.isArray(weights)) {
    throw new AppError('Weights array is required.', 400, 'VALIDATION_ERROR');
  }

  for (const entry of weights) {
    if (!isValidObjectId(entry.userId)) continue;
    const member = req.trip.members.find(
      (m) => (m.user?._id?.toString?.() || m.user?.toString?.()) === entry.userId
    );
    if (member) {
      const w = Number(entry.weight);
      if (!Number.isNaN(w) && w >= 0.25 && w <= 10) {
        member.weight = w;
      }
      if (entry.role && ['Viewer', 'Planner', 'Leader'].includes(entry.role)) {
        // Prevent demoting the trip owner
        if (req.trip.owner.toString() !== entry.userId) {
          member.role = entry.role;
        }
      }
    }
  }

  if (req.body.splitMode && ['equal', 'weighted'].includes(req.body.splitMode)) {
    req.trip.settings.splitMode = req.body.splitMode;
  }

  await req.trip.save();
  const state = await buildTripRoomState(req.trip._id);
  emitRoomUpdate(req.app.locals.io, req.trip._id.toString(), 'board:updated', {
    ...state,
    reason: 'budget_weights_updated',
  });

  res.json({ success: true, data: state });
});
