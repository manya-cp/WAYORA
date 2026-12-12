import { Trip } from '../models/Trip.js';
import { ItineraryItem } from '../models/ItineraryItem.js';
import { VenueMetadata } from '../models/VenueMetadata.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { Vote } from '../models/Vote.js';
import { calculateTripBudget } from './budget/budgetEngine.js';
import { detectTripConflicts } from './conflicts/conflictEngine.js';

export async function buildTripRoomState(tripId) {
  const trip = await Trip.findById(tripId)
    .populate('owner', 'name email role')
    .populate('members.user', 'name email role preferences');

  if (!trip) return null;

  const [items, votes, messages, venues] = await Promise.all([
    ItineraryItem.find({ tripId }).sort({ day: 1, startTime: 1, order: 1 }),
    Vote.find({ tripId }).sort({ createdAt: -1 }),
    ChatMessage.find({ tripId }).sort({ timestamp: 1 }).limit(200),
    VenueMetadata.find({}),
  ]);

  const venuesById = new Map();
  for (const v of venues) {
    venuesById.set(v._id.toString(), v);
    venuesById.set(v.venueCode, v);
  }

  const budget = calculateTripBudget({
    totalBudgetCents: trip.totalBudgetCents,
    items,
    members: trip.members,
    splitMode: trip.settings?.splitMode || 'equal',
    plannedTravelers: trip.maxTravelers,
  });

  const conflicts = detectTripConflicts({
    trip,
    items,
    venuesById,
    budgetSummary: budget,
  });

  return {
    trip,
    items,
    votes,
    messages,
    budget,
    conflicts,
  };
}

export function emitRoomUpdate(io, tripId, event, payload) {
  if (!io) return;
  const startedAt = process.hrtime.bigint();
  io.to(`trip:${tripId}`).emit(event, payload);
  const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
  import('../utils/logger.js').then(({ recordLatency }) => recordLatency('socketFanout', durationMs));
}
