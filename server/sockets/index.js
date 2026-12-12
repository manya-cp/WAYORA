import crypto from 'crypto';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Trip } from '../models/Trip.js';
import { ItineraryItem, ITEM_CATEGORIES, ITEM_STATUSES } from '../models/ItineraryItem.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { Vote } from '../models/Vote.js';
import { resolveVoteInternal } from '../controllers/voteController.js';
import { buildTripRoomState } from '../services/tripRoomState.js';
import { sanitizeString, isValidObjectId, isValidTimeHHMM, timeToMinutes } from '../utils/sanitize.js';
import { logEvent, recordLatency } from '../utils/logger.js';

const ROLE_RANK = { Viewer: 1, Planner: 2, Leader: 3, Admin: 4 };

// tripId -> Map(userId -> { userId, name, role, socketIds: Set })
const roomPresence = new Map();

function getPresenceList(tripId) {
  const map = roomPresence.get(tripId);
  if (!map) return [];
  return Array.from(map.values()).map((entry) => ({
    userId: entry.userId,
    name: entry.name,
    role: entry.role,
    connections: entry.socketIds.size,
  }));
}

async function authorizeRoom(user, tripId, minRole = 'Viewer') {
  if (!isValidObjectId(tripId)) return { ok: false, error: 'Invalid trip ID.' };
  const trip = await Trip.findById(tripId);
  if (!trip) return { ok: false, error: 'Trip not found.' };

  const uid = user._id.toString();
  const isAdmin = user.role === 'Admin';
  const isOwner = trip.owner.toString() === uid;
  const member = trip.members.find((m) => m.user.toString() === uid);

  if (!isAdmin && !isOwner && !member) {
    return { ok: false, error: 'Forbidden: not a member of this trip.' };
  }

  const effectiveRole = isAdmin ? 'Admin' : isOwner ? 'Leader' : member.role;
  if ((ROLE_RANK[effectiveRole] || 0) < (ROLE_RANK[minRole] || 1)) {
    return { ok: false, error: `Requires ${minRole} role.` };
  }

  return { ok: true, trip, effectiveRole };
}

export function attachSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => cb(null, true),
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 10000,
  });

  // Authenticate every WebSocket connection via JWT
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
      if (!token) return next(new Error('UNAUTHORIZED'));

      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
      const user = await User.findById(decoded.sub).select('-passwordHash -refreshTokens');
      if (!user) return next(new Error('UNAUTHORIZED'));

      socket.user = user;
      socket.joinedTrips = new Set();
      next();
    } catch {
      next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user._id.toString();

    const broadcastFanout = (tripId, event, payload) => {
      const t0 = process.hrtime.bigint();
      io.to(`trip:${tripId}`).emit(event, payload);
      const ms = Number(process.hrtime.bigint() - t0) / 1_000_000;
      recordLatency('socketFanout', ms);
    };

    socket.on('trip:join', async ({ tripId } = {}, ack) => {
      const auth = await authorizeRoom(socket.user, tripId, 'Viewer');
      if (!auth.ok) {
        if (typeof ack === 'function') ack({ ok: false, error: auth.error });
        return socket.emit('socket:error', { code: 'FORBIDDEN', message: auth.error });
      }

      const roomKey = `trip:${tripId}`;
      await socket.join(roomKey);
      socket.joinedTrips.add(tripId);

      if (!roomPresence.has(tripId)) roomPresence.set(tripId, new Map());
      const tripMap = roomPresence.get(tripId);
      if (!tripMap.has(userId)) {
        tripMap.set(userId, {
          userId,
          name: socket.user.name,
          role: auth.effectiveRole,
          socketIds: new Set(),
        });
      }
      tripMap.get(userId).socketIds.add(socket.id);

      const state = await buildTripRoomState(tripId);
      broadcastFanout(tripId, 'presence:update', {
        tripId,
        activeUsers: getPresenceList(tripId),
      });

      if (typeof ack === 'function') {
        ack({ ok: true, state, myTripRole: auth.effectiveRole, activeUsers: getPresenceList(tripId) });
      } else {
        socket.emit('board:updated', { ...state, reason: 'initial_sync' });
      }
    });

    socket.on('trip:leave', ({ tripId } = {}) => {
      if (!tripId) return;
      socket.leave(`trip:${tripId}`);
      socket.joinedTrips.delete(tripId);
      const tripMap = roomPresence.get(tripId);
      if (tripMap && tripMap.has(userId)) {
        tripMap.get(userId).socketIds.delete(socket.id);
        if (tripMap.get(userId).socketIds.size === 0) tripMap.delete(userId);
      }
      broadcastFanout(tripId, 'presence:update', {
        tripId,
        activeUsers: getPresenceList(tripId),
      });
    });

    socket.on('trip:resync', async ({ tripId } = {}, ack) => {
      const auth = await authorizeRoom(socket.user, tripId, 'Viewer');
      if (!auth.ok) {
        if (typeof ack === 'function') ack({ ok: false, error: auth.error });
        return;
      }
      const state = await buildTripRoomState(tripId);
      if (typeof ack === 'function') {
        ack({ ok: true, state, activeUsers: getPresenceList(tripId) });
      } else {
        socket.emit('board:updated', { ...state, reason: 'reconnect_resync' });
      }
    });

    socket.on('item:pin', async (payload = {}, ack) => {
      const { tripId } = payload;
      const auth = await authorizeRoom(socket.user, tripId, 'Planner');
      if (!auth.ok) {
        if (typeof ack === 'function') ack({ ok: false, error: auth.error });
        return socket.emit('socket:error', { code: 'FORBIDDEN', message: auth.error });
      }

      const title = sanitizeString(payload.title || '', 140);
      const day = Math.round(Number(payload.day || 1));
      const startTime = sanitizeString(payload.startTime || '09:00', 5);
      const endTime = sanitizeString(payload.endTime || '10:30', 5);
      if (!title || !isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid item fields.' });
        return;
      }

      const item = await ItineraryItem.create({
        tripId,
        title,
        description: sanitizeString(payload.description || '', 800),
        category: ITEM_CATEGORIES.includes(payload.category) ? payload.category : 'activity',
        day,
        startTime,
        endTime,
        costCents: Math.max(0, Math.round(Number(payload.costCents || 0))),
        venueId: isValidObjectId(payload.venueId) ? payload.venueId : null,
        location: {
          name: sanitizeString(payload.location?.name || '', 160),
          lat: payload.location?.lat ?? null,
          lng: payload.location?.lng ?? null,
        },
        status: 'Drafting',
        version: 1,
        createdBy: socket.user._id,
      });

      const state = await buildTripRoomState(tripId);
      broadcastFanout(tripId, 'board:updated', { ...state, reason: 'item_pinned', actorId: userId });
      if (typeof ack === 'function') ack({ ok: true, item, state });
    });

    socket.on('item:move', async (payload = {}, ack) => {
      const { tripId, itemId, day, startTime, endTime, order, expectedVersion, forceLWW = true } = payload;
      const auth = await authorizeRoom(socket.user, tripId, 'Planner');
      if (!auth.ok) {
        if (typeof ack === 'function') ack({ ok: false, error: auth.error });
        return socket.emit('socket:error', { code: 'FORBIDDEN', message: auth.error });
      }

      if (!isValidObjectId(itemId)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid item ID.' });
        return;
      }

      const item = await ItineraryItem.findOne({ _id: itemId, tripId });
      if (!item) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Item not found.' });
        return;
      }

      const isLeaderOrAdmin = auth.effectiveRole === 'Leader' || auth.effectiveRole === 'Admin';
      if (item.status === 'Locked' && !isLeaderOrAdmin) {
        const msg = 'Locked items cannot be moved by ordinary planners.';
        socket.emit('socket:error', { code: 'ITEM_LOCKED', message: msg });
        if (typeof ack === 'function') ack({ ok: false, error: msg });
        return;
      }

      // Optimistic concurrency: check server-assigned version
      if (expectedVersion !== undefined && Number(expectedVersion) !== item.version) {
        // Deterministic conflict resolution: notify losing/stale client and enforce server authority
        socket.emit('sync:conflict', {
          itemId: item._id.toString(),
          clientVersion: Number(expectedVersion),
          serverVersion: item.version,
          serverItem: item,
          resolution: forceLWW ? 'LWW_APPLIED' : 'REJECTED',
          message: `Concurrent edit detected on "${item.title}" (expected v${expectedVersion}, server at v${item.version}).`,
        });
        if (!forceLWW) {
          const state = await buildTripRoomState(tripId);
          if (typeof ack === 'function') ack({ ok: false, conflict: true, state });
          return;
        }
      }

      if (day !== undefined) item.day = Math.max(1, Math.round(Number(day)));
      if (startTime && isValidTimeHHMM(startTime)) item.startTime = startTime;
      if (endTime && isValidTimeHHMM(endTime)) item.endTime = endTime;
      if ((timeToMinutes(item.endTime) ?? 0) <= (timeToMinutes(item.startTime) ?? 0)) {
        item.endTime = '23:59';
      }
      if (order !== undefined) item.order = Number(order) || 0;

      item.version += 1;
      await item.save();

      const state = await buildTripRoomState(tripId);
      broadcastFanout(tripId, 'board:updated', {
        ...state,
        reason: 'item_moved',
        itemId: item._id.toString(),
        actorId: userId,
      });
      if (typeof ack === 'function') ack({ ok: true, item, state });
    });

    socket.on('item:lock', async (payload = {}, ack) => {
      const { tripId, itemId, status } = payload;
      const auth = await authorizeRoom(socket.user, tripId, 'Planner');
      if (!auth.ok) {
        if (typeof ack === 'function') ack({ ok: false, error: auth.error });
        return;
      }
      if (!isValidObjectId(itemId) || !ITEM_STATUSES.includes(status)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid lock payload.' });
        return;
      }

      const item = await ItineraryItem.findOne({ _id: itemId, tripId });
      if (!item) return;

      const isLeaderOrAdmin = auth.effectiveRole === 'Leader' || auth.effectiveRole === 'Admin';
      if ((item.status === 'Locked' || status === 'Locked') && !isLeaderOrAdmin) {
        const msg = 'Only the Trip Leader can lock or override locked items.';
        socket.emit('socket:error', { code: 'LEADER_REQUIRED', message: msg });
        if (typeof ack === 'function') ack({ ok: false, error: msg });
        return;
      }

      item.status = status;
      item.lockedBy = status === 'Locked' ? socket.user._id : null;
      item.version += 1;
      await item.save();

      const state = await buildTripRoomState(tripId);
      broadcastFanout(tripId, 'board:updated', { ...state, reason: 'item_status_changed', actorId: userId });
      if (typeof ack === 'function') ack({ ok: true, item, state });
    });

    socket.on('chat:send', async (payload = {}, ack) => {
      const { tripId, message } = payload;
      const auth = await authorizeRoom(socket.user, tripId, 'Planner');
      if (!auth.ok) {
        if (typeof ack === 'function') ack({ ok: false, error: auth.error });
        return;
      }
      const clean = sanitizeString(message || '', 1500);
      if (!clean) return;

      const msg = await ChatMessage.create({
        tripId,
        sender: socket.user._id,
        senderName: socket.user.name,
        senderRole: auth.effectiveRole,
        message: clean,
        timestamp: new Date(),
      });

      broadcastFanout(tripId, 'chat:message', msg);
      if (typeof ack === 'function') ack({ ok: true, message: msg });
    });

    socket.on('chat:typing', async ({ tripId, isTyping } = {}) => {
      const auth = await authorizeRoom(socket.user, tripId, 'Planner');
      if (!auth.ok) return;
      socket.to(`trip:${tripId}`).emit('chat:typing', {
        userId,
        name: socket.user.name,
        isTyping: Boolean(isTyping),
      });
    });

    socket.on('chat:react', async ({ tripId, messageId, emoji } = {}) => {
      const auth = await authorizeRoom(socket.user, tripId, 'Viewer');
      if (!auth.ok || !isValidObjectId(messageId)) return;
      const cleanEmoji = sanitizeString(emoji || '', 16);
      if (!cleanEmoji) return;

      const msg = await ChatMessage.findOne({ _id: messageId, tripId });
      if (!msg) return;
      let bucket = msg.reactions.find((r) => r.emoji === cleanEmoji);
      if (!bucket) {
        msg.reactions.push({ emoji: cleanEmoji, users: [socket.user._id] });
      } else {
        const exists = bucket.users.some((u) => u.toString() === userId);
        if (exists) {
          bucket.users = bucket.users.filter((u) => u.toString() !== userId);
          if (bucket.users.length === 0) msg.reactions = msg.reactions.filter((r) => r.emoji !== cleanEmoji);
        } else {
          bucket.users.push(socket.user._id);
        }
      }
      await msg.save();
      broadcastFanout(tripId, 'chat:reaction', msg);
    });

    socket.on('vote:open', async (payload = {}, ack) => {
      const { tripId, slotLabel, day = 1, startTime = '18:00', endTime = '20:00', options = [], durationMinutes = 60 } = payload;
      const auth = await authorizeRoom(socket.user, tripId, 'Leader');
      if (!auth.ok) {
        if (typeof ack === 'function') ack({ ok: false, error: auth.error });
        return;
      }
      if (!slotLabel || !Array.isArray(options) || options.length < 2) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Slot label and at least 2 options required.' });
        return;
      }

      const vote = await Vote.create({
        tripId,
        slotLabel: sanitizeString(slotLabel, 120),
        day: Math.max(1, Number(day)),
        startTime,
        endTime,
        options: options.slice(0, 6).map((o) => ({
          optionId: crypto.randomUUID(),
          title: sanitizeString(o.title, 140),
          description: sanitizeString(o.description || '', 600),
          category: o.category || 'activity',
          costCents: Math.max(0, Math.round(Number(o.costCents || 0))),
          venueId: isValidObjectId(o.venueId) ? o.venueId : null,
          location: o.location || { name: '', lat: null, lng: null },
          votes: [],
        })),
        deadline: new Date(Date.now() + Math.max(1, Number(durationMinutes)) * 60_000),
        status: 'open',
        createdBy: socket.user._id,
      });

      const state = await buildTripRoomState(tripId);
      broadcastFanout(tripId, 'vote:updated', { vote, state, action: 'opened' });
      if (typeof ack === 'function') ack({ ok: true, vote, state });
    });

    socket.on('vote:cast', async ({ tripId, voteId, optionId } = {}, ack) => {
      const auth = await authorizeRoom(socket.user, tripId, 'Planner');
      if (!auth.ok || !isValidObjectId(voteId)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Unauthorized or invalid vote.' });
        return;
      }
      const vote = await Vote.findOne({ _id: voteId, tripId });
      if (!vote || vote.status !== 'open') {
        if (typeof ack === 'function') ack({ ok: false, error: 'Vote closed or missing.' });
        return;
      }
      if (vote.options.some((opt) => opt.votes.some((v) => v.toString() === userId))) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Duplicate vote rejected.' });
        return;
      }
      const opt = vote.options.find((o) => o.optionId === optionId);
      if (!opt) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Option not found.' });
        return;
      }
      opt.votes.push(socket.user._id);
      await vote.save();

      const state = await buildTripRoomState(tripId);
      broadcastFanout(tripId, 'vote:updated', { vote, state, action: 'cast' });
      if (typeof ack === 'function') ack({ ok: true, vote, state });
    });

    socket.on('vote:resolve', async ({ tripId, voteId } = {}, ack) => {
      const auth = await authorizeRoom(socket.user, tripId, 'Leader');
      if (!auth.ok || !isValidObjectId(voteId)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Leader role required.' });
        return;
      }
      const vote = await Vote.findOne({ _id: voteId, tripId });
      if (!vote || vote.status !== 'open') {
        if (typeof ack === 'function') ack({ ok: false, error: 'Vote already resolved.' });
        return;
      }

      const { appliedItem, winner } = await resolveVoteInternal(vote, socket.user._id);
      const state = await buildTripRoomState(tripId);
      broadcastFanout(tripId, 'vote:updated', { vote, appliedItem, winner, state, action: 'resolved' });
      broadcastFanout(tripId, 'board:updated', { ...state, reason: 'vote_resolved' });
      if (typeof ack === 'function') ack({ ok: true, vote, appliedItem, winner, state });
    });

    socket.on('disconnect', () => {
      for (const tripId of socket.joinedTrips || []) {
        const tripMap = roomPresence.get(tripId);
        if (tripMap && tripMap.has(userId)) {
          tripMap.get(userId).socketIds.delete(socket.id);
          if (tripMap.get(userId).socketIds.size === 0) tripMap.delete(userId);
          broadcastFanout(tripId, 'presence:update', {
            tripId,
            activeUsers: getPresenceList(tripId),
          });
        }
      }
      logEvent('info', 'Socket disconnected', { userId, socketId: socket.id });
    });
  });

  return io;
}
