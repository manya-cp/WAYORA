import { ItineraryItem, ITEM_CATEGORIES, ITEM_STATUSES } from '../models/ItineraryItem.js';
import { VenueMetadata } from '../models/VenueMetadata.js';
import { Interaction } from '../models/Interaction.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { sanitizeString, isValidTimeHHMM, timeToMinutes, isValidObjectId } from '../utils/sanitize.js';
import { buildTripRoomState, emitRoomUpdate } from '../services/tripRoomState.js';

export const createItineraryItem = asyncHandler(async (req, res) => {
  const tripId = req.trip._id;
  const title = sanitizeString(req.body.title, 140);
  const description = sanitizeString(req.body.description || '', 800);
  const category = ITEM_CATEGORIES.includes(req.body.category) ? req.body.category : 'activity';
  const day = Math.round(Number(req.body.day || 1));
  const startTime = sanitizeString(req.body.startTime || '09:00', 5);
  const endTime = sanitizeString(req.body.endTime || '10:30', 5);
  const costCents = Math.max(0, Math.round(Number(req.body.costCents || 0)));

  if (!title) throw new AppError('Activity title is required.', 400, 'VALIDATION_ERROR');
  if (Number.isNaN(day) || day < 1 || day > 60) throw new AppError('Day must be between 1 and 60.', 400, 'VALIDATION_ERROR');
  if (!isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime)) {
    throw new AppError('Valid HH:MM start and end times are required.', 400, 'VALIDATION_ERROR');
  }
  if ((timeToMinutes(endTime) ?? 0) <= (timeToMinutes(startTime) ?? 0)) {
    throw new AppError('End time must be after start time.', 400, 'VALIDATION_ERROR');
  }

  let venue = null;
  if (req.body.venueId && isValidObjectId(req.body.venueId)) {
    venue = await VenueMetadata.findById(req.body.venueId);
  } else if (req.body.venueCode) {
    venue = await VenueMetadata.findOne({ venueCode: sanitizeString(req.body.venueCode, 40) });
  }

  const location = {
    name: sanitizeString(req.body.location?.name || venue?.neighborhood || venue?.name || '', 160),
    lat: req.body.location?.lat ?? venue?.coordinates?.lat ?? null,
    lng: req.body.location?.lng ?? venue?.coordinates?.lng ?? null,
  };

  const item = await ItineraryItem.create({
    tripId,
    title,
    description,
    category,
    day,
    startTime,
    endTime,
    costCents,
    venueId: venue?._id || null,
    venueCode: venue?.venueCode || null,
    location,
    status: 'Drafting',
    version: 1,
    order: Number(req.body.order || 0),
    createdBy: req.user._id,
  });

  if (venue) {
    await Interaction.create({
      userId: req.user._id,
      tripId,
      venueId: venue._id,
      interactionType: 'add_to_itinerary',
    });
  }

  const state = await buildTripRoomState(tripId);
  emitRoomUpdate(req.app.locals.io, tripId.toString(), 'board:updated', {
    ...state,
    reason: 'item_created',
    actorId: req.user._id.toString(),
  });

  res.status(201).json({ success: true, data: { item, state } });
});

export const updateItineraryItem = asyncHandler(async (req, res) => {
  const { itemId } = req.params;
  if (!isValidObjectId(itemId)) throw new AppError('Invalid itinerary item ID.', 400, 'INVALID_ID');

  const item = await ItineraryItem.findOne({ _id: itemId, tripId: req.trip._id });
  if (!item) throw new AppError('Itinerary item not found.', 404, 'NOT_FOUND');

  // Lock enforcement: Locked items cannot be edited by ordinary Planners or Viewers
  const isLeaderOrAdmin = req.tripRole === 'Leader' || req.tripRole === 'Admin';
  if (item.status === 'Locked' && !isLeaderOrAdmin) {
    throw new AppError(
      'This itinerary item is Locked. Only the Trip Leader can edit or override locked items.',
      403,
      'ITEM_LOCKED'
    );
  }

  // Optimistic concurrency check
  const expectedVersion = req.body.expectedVersion !== undefined ? Number(req.body.expectedVersion) : null;
  let conflictDetected = false;
  if (expectedVersion !== null && expectedVersion !== item.version) {
    if (req.body.forceOverwrite) {
      conflictDetected = true;
    } else {
      throw new AppError(
        `Version conflict: item was updated by another planner (server v${item.version} vs your v${expectedVersion}).`,
        409,
        'VERSION_CONFLICT',
        { serverItem: item, serverVersion: item.version }
      );
    }
  }

  if (req.body.title !== undefined) {
    const clean = sanitizeString(req.body.title, 140);
    if (!clean) throw new AppError('Title cannot be empty.', 400, 'VALIDATION_ERROR');
    item.title = clean;
  }
  if (req.body.description !== undefined) item.description = sanitizeString(req.body.description, 800);
  if (req.body.category !== undefined && ITEM_CATEGORIES.includes(req.body.category)) {
    item.category = req.body.category;
  }
  if (req.body.day !== undefined) {
    const d = Math.round(Number(req.body.day));
    if (Number.isNaN(d) || d < 1 || d > 60) throw new AppError('Invalid day.', 400, 'VALIDATION_ERROR');
    item.day = d;
  }
  if (req.body.startTime !== undefined) {
    if (!isValidTimeHHMM(req.body.startTime)) throw new AppError('Invalid startTime.', 400, 'VALIDATION_ERROR');
    item.startTime = req.body.startTime;
  }
  if (req.body.endTime !== undefined) {
    if (!isValidTimeHHMM(req.body.endTime)) throw new AppError('Invalid endTime.', 400, 'VALIDATION_ERROR');
    item.endTime = req.body.endTime;
  }
  if ((timeToMinutes(item.endTime) ?? 0) <= (timeToMinutes(item.startTime) ?? 0)) {
    throw new AppError('End time must be after start time.', 400, 'VALIDATION_ERROR');
  }
  if (req.body.costCents !== undefined) {
    item.costCents = Math.max(0, Math.round(Number(req.body.costCents) || 0));
  }
  if (req.body.order !== undefined) {
    item.order = Number(req.body.order) || 0;
  }
  if (req.body.location !== undefined) {
    item.location = {
      name: sanitizeString(req.body.location?.name || '', 160),
      lat: req.body.location?.lat ?? item.location?.lat ?? null,
      lng: req.body.location?.lng ?? item.location?.lng ?? null,
    };
  }

  item.version += 1;
  await item.save();

  const state = await buildTripRoomState(req.trip._id);
  emitRoomUpdate(req.app.locals.io, req.trip._id.toString(), 'board:updated', {
    ...state,
    reason: 'item_updated',
    itemId: item._id.toString(),
    conflictResolvedLWW: conflictDetected,
  });

  res.json({ success: true, data: { item, state, conflictResolvedLWW: conflictDetected } });
});

export const transitionItemStatus = asyncHandler(async (req, res) => {
  const { itemId } = req.params;
  const targetStatus = sanitizeString(req.body.status, 20);
  if (!isValidObjectId(itemId)) throw new AppError('Invalid itinerary item ID.', 400, 'INVALID_ID');
  if (!ITEM_STATUSES.includes(targetStatus)) {
    throw new AppError('Invalid status. Must be Drafting, Voting, or Locked.', 400, 'VALIDATION_ERROR');
  }

  const item = await ItineraryItem.findOne({ _id: itemId, tripId: req.trip._id });
  if (!item) throw new AppError('Itinerary item not found.', 404, 'NOT_FOUND');

  const isLeaderOrAdmin = req.tripRole === 'Leader' || req.tripRole === 'Admin';

  // State machine enforcement:
  // Drafting -> Voting (Planner/Leader/Admin)
  // Voting -> Locked (Leader/Admin) or Drafting -> Locked (Leader/Admin)
  // Locked -> Drafting or Voting (Leader/Admin override ONLY)
  if (item.status === 'Locked' && !isLeaderOrAdmin) {
    throw new AppError('Only the Trip Leader can unlock or override a Locked item.', 403, 'ITEM_LOCKED');
  }
  if (targetStatus === 'Locked' && !isLeaderOrAdmin) {
    throw new AppError('Only the Trip Leader can lock itinerary items.', 403, 'LEADER_REQUIRED');
  }

  item.status = targetStatus;
  item.lockedBy = targetStatus === 'Locked' ? req.user._id : null;
  item.version += 1;
  await item.save();

  const state = await buildTripRoomState(req.trip._id);
  emitRoomUpdate(req.app.locals.io, req.trip._id.toString(), 'board:updated', {
    ...state,
    reason: 'item_status_changed',
    itemId: item._id.toString(),
  });

  res.json({ success: true, data: { item, state } });
});

export const deleteItineraryItem = asyncHandler(async (req, res) => {
  const { itemId } = req.params;
  if (!isValidObjectId(itemId)) throw new AppError('Invalid itinerary item ID.', 400, 'INVALID_ID');

  const item = await ItineraryItem.findOne({ _id: itemId, tripId: req.trip._id });
  if (!item) throw new AppError('Itinerary item not found.', 404, 'NOT_FOUND');

  const isLeaderOrAdmin = req.tripRole === 'Leader' || req.tripRole === 'Admin';
  if (item.status === 'Locked' && !isLeaderOrAdmin) {
    throw new AppError('Locked items cannot be removed by ordinary planners.', 403, 'ITEM_LOCKED');
  }

  await ItineraryItem.deleteOne({ _id: item._id });
  const state = await buildTripRoomState(req.trip._id);
  emitRoomUpdate(req.app.locals.io, req.trip._id.toString(), 'board:updated', {
    ...state,
    reason: 'item_deleted',
    itemId,
  });

  res.json({ success: true, data: { deleted: true, state } });
});
