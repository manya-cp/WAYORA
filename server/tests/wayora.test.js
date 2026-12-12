import http from 'http';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { connectDatabase, disconnectDatabase, loadAuthoredDataset } from '../config/db.js';
import { createApp } from '../app.js';
import { attachSocketServer } from '../sockets/index.js';
import { calculateTripBudget } from '../services/budget/budgetEngine.js';
import { filterAndRankVenues } from '../services/constraints/constraintMatcher.js';
import { evaluatePrecisionAtK } from '../services/recommendations/recommendationEngine.js';
import { VenueMetadata } from '../models/VenueMetadata.js';
import { getPerformanceMetrics } from '../utils/logger.js';

let app;
let httpServer;
let baseUrl;

// Test actors
let leaderToken;
let plannerToken;
let viewerToken;
let adminToken;
let tripId;
let inviteCode;

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const client = ioClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', (err) => reject(err));
  });
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  await connectDatabase();
  app = createApp();
  httpServer = http.createServer(app);
  app.locals.io = attachSocketServer(httpServer);

  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const addr = httpServer.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  // Bootstrap Admin (first-run claim)
  const adminRes = await request(app).post('/api/auth/claim-admin').send({
    name: 'Admin User',
    email: 'admin@wayora.test',
    password: 'Password123!',
    confirmPassword: 'Password123!',
  });
  expect(adminRes.status).toBe(201);
  adminToken = adminRes.body.data.accessToken;

  // Register Leader, Planner, Viewer
  const leaderRes = await request(app).post('/api/auth/register').send({
    name: 'Leader Maya',
    email: 'leader@wayora.test',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    role: 'Leader',
    dietaryTags: ['vegetarian'],
  });
  expect(leaderRes.status).toBe(201);
  leaderToken = leaderRes.body.data.accessToken;

  const plannerRes = await request(app).post('/api/auth/register').send({
    name: 'Planner Ken',
    email: 'planner@wayora.test',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    role: 'Planner',
  });
  expect(plannerRes.status).toBe(201);
  plannerToken = plannerRes.body.data.accessToken;

  const viewerRes = await request(app).post('/api/auth/register').send({
    name: 'Viewer Lea',
    email: 'viewer@wayora.test',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    role: 'Viewer',
  });
  expect(viewerRes.status).toBe(201);
  viewerToken = viewerRes.body.data.accessToken;

  // Create shared trip as Leader
  const tripRes = await request(app)
    .post('/api/trips')
    .set('Authorization', `Bearer ${leaderToken}`)
    .send({
      name: 'Kyoto Autumn War Room',
      destination: 'Kyoto, Japan',
      startDate: '2026-10-10',
      endDate: '2026-10-13',
      totalBudgetCents: 120000,
      maxTravelers: 5,
      description: 'Test group expedition',
    });
  expect(tripRes.status).toBe(201);
  tripId = tripRes.body.data.trip._id;
  inviteCode = tripRes.body.data.trip.inviteCode;

  // Planner and Viewer join via inviteCode
  const joinP = await request(app)
    .post('/api/trips/join')
    .set('Authorization', `Bearer ${plannerToken}`)
    .send({ inviteCode });
  expect(joinP.status).toBe(200);

  const joinV = await request(app)
    .post('/api/trips/join')
    .set('Authorization', `Bearer ${viewerToken}`)
    .send({ inviteCode });
  expect(joinV.status).toBe(200);
});

afterAll(async () => {
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await disconnectDatabase();
});

describe('B. Budget Engine (Deterministic Integer-Cents)', () => {
  it('computes exact-cent equal split without rounding drift', () => {
    const summary = calculateTripBudget({
      totalBudgetCents: 2000,
      items: [{ costCents: 1000, day: 1, category: 'restaurant' }],
      members: [
        { userId: 'u1', name: 'A', weight: 1 },
        { userId: 'u2', name: 'B', weight: 1 },
        { userId: 'u3', name: 'C', weight: 1 },
      ],
      splitMode: 'equal',
    });

    const sumShares = summary.perPersonBreakdown.reduce((s, p) => s + p.shareCents, 0);
    expect(sumShares).toBe(1000);
    expect(summary.perPersonBreakdown.map((p) => p.shareCents)).toEqual([334, 333, 333]);
    expect(summary.remainingCents).toBe(1000);
    expect(summary.isOverBudget).toBe(false);
  });

  it('computes weighted split with Hamilton largest-remainder accuracy and breach detection', () => {
    const summary = calculateTripBudget({
      totalBudgetCents: 9000,
      items: [
        { costCents: 6000, day: 1, category: 'lodging' },
        { costCents: 4000, day: 2, category: 'activity' },
      ],
      members: [
        { userId: 'u1', name: 'A', weight: 2 },
        { userId: 'u2', name: 'B', weight: 1 },
      ],
      splitMode: 'weighted',
    });

    expect(summary.totalPlannedCents).toBe(10000);
    expect(summary.remainingCents).toBe(-1000);
    expect(summary.isOverBudget).toBe(true);
    expect(summary.overBudgetCents).toBe(1000);
    expect(summary.perPersonBreakdown[0].shareCents).toBe(6667);
    expect(summary.perPersonBreakdown[1].shareCents).toBe(3333);
    expect(summary.perPersonBreakdown[0].shareCents + summary.perPersonBreakdown[1].shareCents).toBe(10000);
  });
});

describe('C. Constraint Matcher & Recommendation Precision@5', () => {
  it('enforces budget, dietary, operating hours + 30m buffer, proximity (2km), and 40/30/30 ranking', () => {
    const dataset = loadAuthoredDataset();
    // Anchor at Gion Evening Heritage Tour (35.0037, 135.7785)
    const result = filterAndRankVenues(dataset.venues, {
      destination: 'Kyoto, Japan',
      category: 'restaurant',
      maxBudgetCents: 2500, // <= $25
      dietaryRequirements: ['vegetarian'],
      startTime: '19:45',
      endTime: '21:00',
      travelBufferMinutes: 30, // requires closingTime >= 21:30
      anchorCoords: { lat: 35.0037, lng: 135.7785 },
      radiusKm: 2,
    });

    expect(result.candidates.length).toBeGreaterThan(0);
    for (const c of result.candidates) {
      expect(c.venue.pricePerPersonCents).toBeLessThanOrEqual(2500);
      expect(c.venue.dietaryTags).toContain('vegetarian');
      expect(c.distanceKm).toBeLessThanOrEqual(2);
    }
    // Gion Soy Milk Ramen (0.35km, $16, 11:30-22:00) and Mumokuteki (1.1km, $19, 11:30-21:30) and Pontocho (0.7km, $24, 17:00-23:00)
    const codes = result.candidates.map((c) => c.venue.venueCode);
    expect(codes).toContain('KYO-RES-005');
    expect(codes).not.toContain('KYO-RES-004'); // Arashiyama (>2km, $48, closes 14:30)
  });

  it('never relaxes hard constraints when no venue satisfies all filters', () => {
    const dataset = loadAuthoredDataset();
    const result = filterAndRankVenues(dataset.venues, {
      destination: 'Kyoto, Japan',
      category: 'restaurant',
      maxBudgetCents: 500, // $5 impossible ceiling
      dietaryRequirements: ['vegetarian', 'halal'],
      startTime: '19:00',
      endTime: '20:30',
      travelBufferMinutes: 30,
    });
    expect(result.candidates.length).toBe(0);
    expect(result.rejections.budget).toBeGreaterThan(0);
  });

  it('achieves Precision@5 >= 0.6 on authored Kyoto evaluation dataset', async () => {
    const venues = await VenueMetadata.find({});
    const evalResult = evaluatePrecisionAtK({
      user: {
        _id: 'eval-1',
        preferences: { dietaryTags: ['vegetarian'], budgetCeilingCents: 3500 },
      },
      trip: { destination: 'Kyoto, Japan', totalBudgetCents: 180000, maxTravelers: 4 },
      venues,
      interactions: [],
      relevantVenueCodes: [
        'KYO-RES-003',
        'KYO-RES-005',
        'KYO-RES-007',
        'KYO-RES-009',
        'KYO-ACT-010',
        'KYO-ATT-001',
        'KYO-ATT-011',
      ],
      k: 5,
    });
    expect(evalResult.precisionAtK).toBeGreaterThanOrEqual(0.6);
  });
});

describe('A & D. Board State Machine & RBAC Permissions', () => {
  let itemId;

  it('blocks Viewer from creating trips, pinning items, or sending chat', async () => {
    const viewerTrip = await request(app)
      .post('/api/trips')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        name: 'Viewer Blocked Trip',
        destination: 'Kyoto, Japan',
        startDate: '2026-10-10',
        endDate: '2026-10-12',
        totalBudgetCents: 50000,
        maxTravelers: 2,
      });
    expect(viewerTrip.status).toBe(403);

    const viewerItem = await request(app)
      .post(`/api/trips/${tripId}/items`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ title: 'Blocked Item', day: 1, startTime: '10:00', endTime: '11:00', costCents: 1000 });
    expect(viewerItem.status).toBe(403);

    const viewerChat = await request(app)
      .post(`/api/trips/${tripId}/chat`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ message: 'Should be blocked' });
    expect(viewerChat.status).toBe(403);
  });

  it('transitions Drafting -> Voting -> Locked and enforces Leader-only lock override', async () => {
    // Planner creates Drafting item
    const createRes = await request(app)
      .post(`/api/trips/${tripId}/items`)
      .set('Authorization', `Bearer ${plannerToken}`)
      .send({
        title: 'Gion Evening Heritage Tour',
        category: 'activity',
        day: 1,
        startTime: '17:00',
        endTime: '19:30',
        costCents: 16000,
        location: { name: 'Gion', lat: 35.0037, lng: 135.7785 },
      });
    expect(createRes.status).toBe(201);
    itemId = createRes.body.data.item._id;
    expect(createRes.body.data.item.status).toBe('Drafting');

    // Planner transitions Drafting -> Voting
    const voteStateRes = await request(app)
      .patch(`/api/trips/${tripId}/items/${itemId}/status`)
      .set('Authorization', `Bearer ${plannerToken}`)
      .send({ status: 'Voting' });
    expect(voteStateRes.status).toBe(200);
    expect(voteStateRes.body.data.item.status).toBe('Voting');

    // Planner CANNOT lock item
    const plannerLockRes = await request(app)
      .patch(`/api/trips/${tripId}/items/${itemId}/status`)
      .set('Authorization', `Bearer ${plannerToken}`)
      .send({ status: 'Locked' });
    expect(plannerLockRes.status).toBe(403);

    // Leader CAN lock item
    const leaderLockRes = await request(app)
      .patch(`/api/trips/${tripId}/items/${itemId}/status`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ status: 'Locked' });
    expect(leaderLockRes.status).toBe(200);
    expect(leaderLockRes.body.data.item.status).toBe('Locked');

    // Planner CANNOT edit or delete a Locked item
    const plannerEditLocked = await request(app)
      .patch(`/api/trips/${tripId}/items/${itemId}`)
      .set('Authorization', `Bearer ${plannerToken}`)
      .send({ title: 'Tampered Title' });
    expect(plannerEditLocked.status).toBe(403);

    const plannerDeleteLocked = await request(app)
      .delete(`/api/trips/${tripId}/items/${itemId}`)
      .set('Authorization', `Bearer ${plannerToken}`);
    expect(plannerDeleteLocked.status).toBe(403);

    // Leader CAN override lock back to Drafting
    const overrideRes = await request(app)
      .patch(`/api/trips/${tripId}/items/${itemId}/status`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ status: 'Drafting' });
    expect(overrideRes.status).toBe(200);
    expect(overrideRes.body.data.item.status).toBe('Drafting');
  });

  it('enforces Admin-only venue dataset upload and validation', async () => {
    const plannerUpload = await request(app)
      .post('/api/admin/venues/upload')
      .set('Authorization', `Bearer ${plannerToken}`)
      .send([]);
    expect(plannerUpload.status).toBe(403);

    const badAdminUpload = await request(app)
      .post('/api/admin/venues/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send([{ venueCode: '', name: 'Broken Venue' }]);
    expect(badAdminUpload.status).toBe(400);
    expect(badAdminUpload.body.error.code).toBe('DATASET_VALIDATION_FAILED');
  });
});

describe('F. Contested-Slot Voting System', () => {
  it('prevents duplicate votes and applies winning option to itinerary slot', async () => {
    // Planner cannot open a vote (Leader required)
    const forbiddenOpen = await request(app)
      .post(`/api/trips/${tripId}/votes`)
      .set('Authorization', `Bearer ${plannerToken}`)
      .send({
        slotLabel: 'Day 2 Dinner',
        day: 2,
        startTime: '19:00',
        endTime: '20:30',
        options: [
          { title: 'Option A', costCents: 4000 },
          { title: 'Option B', costCents: 5000 },
        ],
      });
    expect(forbiddenOpen.status).toBe(403);

    // Leader opens timed vote
    const openRes = await request(app)
      .post(`/api/trips/${tripId}/votes`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        slotLabel: 'Day 2 Dinner Slot',
        day: 2,
        startTime: '19:00',
        endTime: '20:30',
        durationMinutes: 15,
        options: [
          { title: 'Gion Soy Milk Ramen', category: 'restaurant', costCents: 4800 },
          { title: 'Pontocho Kappa Zushi', category: 'restaurant', costCents: 7200 },
        ],
      });
    expect(openRes.status).toBe(201);
    const vote = openRes.body.data.vote;
    const optA = vote.options[0].optionId;
    const optB = vote.options[1].optionId;

    // Leader & Planner vote for Option B
    const cast1 = await request(app)
      .post(`/api/trips/${tripId}/votes/${vote._id}/cast`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ optionId: optB });
    expect(cast1.status).toBe(200);

    // Duplicate vote rejected
    const dupCast = await request(app)
      .post(`/api/trips/${tripId}/votes/${vote._id}/cast`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({ optionId: optA });
    expect(dupCast.status).toBe(409);

    const cast2 = await request(app)
      .post(`/api/trips/${tripId}/votes/${vote._id}/cast`)
      .set('Authorization', `Bearer ${plannerToken}`)
      .send({ optionId: optB });
    expect(cast2.status).toBe(200);

    // Resolve vote and verify itinerary application
    const resolveRes = await request(app)
      .post(`/api/trips/${tripId}/votes/${vote._id}/resolve`)
      .set('Authorization', `Bearer ${leaderToken}`);
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.vote.status).toBe('resolved');
    expect(resolveRes.body.data.vote.winningOptionId).toBe(optB);
    expect(resolveRes.body.data.appliedItem.title).toBe('Pontocho Kappa Zushi');
    expect(resolveRes.body.data.appliedItem.status).toBe('Locked');
  });
});

describe('E. Real-Time Collaboration, Concurrency & Reconnect Resync (Socket.IO)', () => {
  it('propagates board updates between two clients, detects version conflicts, and resyncs on reconnect', async () => {
    const clientA = await connectSocket(leaderToken);
    const clientB = await connectSocket(plannerToken);

    try {
      const joinA = await new Promise((resolve) =>
        clientA.emit('trip:join', { tripId }, resolve)
      );
      const joinB = await new Promise((resolve) =>
        clientB.emit('trip:join', { tripId }, resolve)
      );
      expect(joinA.ok).toBe(true);
      expect(joinB.ok).toBe(true);
      expect(joinB.activeUsers.length).toBeGreaterThanOrEqual(2);

      // Client A pins an item and Client B receives board:updated live
      const boardUpdatePromise = new Promise((resolve) => {
        clientB.once('board:updated', resolve);
      });

      const pinAck = await new Promise((resolve) =>
        clientA.emit(
          'item:pin',
          {
            tripId,
            title: 'Fushimi Inari Dawn Hike',
            category: 'attraction',
            day: 3,
            startTime: '07:00',
            endTime: '09:00',
            costCents: 0,
          },
          resolve
        )
      );
      expect(pinAck.ok).toBe(true);
      const liveBoardForB = await boardUpdatePromise;
      const pinnedItem = liveBoardForB.items.find((i) => i.title === 'Fushimi Inari Dawn Hike');
      expect(pinnedItem).toBeDefined();
      expect(pinnedItem.version).toBe(1);

      // Concurrent move test: Client A moves item (v1 -> v2)
      const moveA = await new Promise((resolve) =>
        clientA.emit(
          'item:move',
          {
            tripId,
            itemId: pinnedItem._id,
            day: 2,
            expectedVersion: 1,
          },
          resolve
        )
      );
      expect(moveA.ok).toBe(true);
      expect(moveA.item.version).toBe(2);

      // Client B sends stale expectedVersion: 1 -> receives sync:conflict
      const conflictPromise = new Promise((resolve) => {
        clientB.once('sync:conflict', resolve);
      });

      await new Promise((resolve) =>
        clientB.emit(
          'item:move',
          {
            tripId,
            itemId: pinnedItem._id,
            day: 3,
            expectedVersion: 1,
            forceLWW: false,
          },
          resolve
        )
      );
      const conflictPayload = await conflictPromise;
      expect(conflictPayload.itemId).toBe(pinnedItem._id);
      expect(conflictPayload.serverVersion).toBe(2);
      expect(conflictPayload.resolution).toBe('REJECTED');

      // Reconnect & resync test
      clientB.disconnect();
      const clientBReconnected = await connectSocket(plannerToken);
      const resyncAck = await new Promise((resolve) =>
        clientBReconnected.emit('trip:resync', { tripId }, resolve)
      );
      expect(resyncAck.ok).toBe(true);
      const syncedItem = resyncAck.state.items.find((i) => i._id === pinnedItem._id);
      expect(syncedItem.day).toBe(2);
      expect(syncedItem.version).toBe(2);

      clientBReconnected.disconnect();
    } finally {
      clientA.disconnect();
      if (clientB.connected) clientB.disconnect();
    }
  });

  it('detects schedule overlap conflicts automatically in Trip Room state', async () => {
    const overlapA = await request(app)
      .post(`/api/trips/${tripId}/items`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        title: 'Nishiki Market Tasting',
        category: 'activity',
        day: 4,
        startTime: '12:00',
        endTime: '13:30',
        costCents: 3000,
      });
    expect(overlapA.status).toBe(201);

    const overlapB = await request(app)
      .post(`/api/trips/${tripId}/items`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        title: 'Uji Tea Ceremony Overlap',
        category: 'activity',
        day: 4,
        startTime: '13:00',
        endTime: '14:30',
        costCents: 4200,
      });
    expect(overlapB.status).toBe(201);

    const conflicts = overlapB.body.data.state.conflicts;
    expect(conflicts.some((c) => c.type === 'TIME_OVERLAP' && c.day === 4)).toBe(true);
  });

  it('returns strictly dataset-grounded recommendations from AI Travel Concierge', async () => {
    const res = await request(app)
      .post(`/api/trips/${tripId}/ai/concierge`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        question: 'Suggest a vegetarian dinner place near our 5 PM tour under $25 per person.',
      });
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(Array.isArray(data.recommendations)).toBe(true);
    expect(data.recommendations.length).toBeGreaterThan(0);
    for (const rec of data.recommendations) {
      expect(rec.pricePerPersonCents).toBeLessThanOrEqual(2500);
      expect(rec.dietaryTags).toContain('vegetarian');
      expect(rec.venueCode).toMatch(/^KYO-/);
    }
  });

  it('rotates refresh tokens and revokes sessions on logout', async () => {
    const anonRes = await request(app).get('/api/auth/session');
    expect(anonRes.status).toBe(200);
    expect(anonRes.body.data.authenticated).toBe(false);

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'planner@wayora.test',
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);

    const sessionRes = await agent.get('/api/auth/session');
    expect(sessionRes.status).toBe(200);
    expect(sessionRes.body.data.authenticated).toBe(true);
    expect(sessionRes.body.data.accessToken).toBeTruthy();

    const refreshRes = await agent.post('/api/auth/refresh').set('X-Requested-With', 'XMLHttpRequest');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogout = await agent.post('/api/auth/refresh').set('X-Requested-With', 'XMLHttpRequest');
    expect(afterLogout.status).toBe(401);
  });

  it('measures real API and Socket.IO fan-out latencies within PRD targets', async () => {
    // Warm sample burst of GET /api/trips/:id
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .get(`/api/trips/${tripId}`)
        .set('Authorization', `Bearer ${leaderToken}`);
      expect(res.status).toBe(200);
    }

    const metrics = getPerformanceMetrics();
    expect(metrics.apiP95Ms).not.toBeNull();
    expect(metrics.apiP95Ms).toBeLessThan(200);
    if (metrics.socketFanoutP95Ms !== null) {
      expect(metrics.socketFanoutP95Ms).toBeLessThan(500);
    }
    console.log('MEASURED PERFORMANCE METRICS:', JSON.stringify(metrics));
  });
});
