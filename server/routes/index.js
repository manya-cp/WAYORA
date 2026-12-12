import express from 'express';
import mongoose from 'mongoose';
import {
  register,
  login,
  refreshSession,
  getSessionStatus,
  logout,
  getMe,
  getAdminBootstrapStatus,
  claimInitialAdmin,
} from '../controllers/authController.js';
import {
  updateProfile,
  listMyTrips,
  createTrip,
  getTripRoom,
  updateTrip,
  deleteTrip,
  regenerateInviteCode,
  joinTripByCode,
  updateMemberWeights,
} from '../controllers/tripController.js';
import {
  createItineraryItem,
  updateItineraryItem,
  transitionItemStatus,
  deleteItineraryItem,
} from '../controllers/itineraryController.js';
import { openVote, castVote, resolveVote } from '../controllers/voteController.js';
import { getTripChat, postTripChat, toggleChatReaction } from '../controllers/chatController.js';
import {
  listVenues,
  getTransitAndWeather,
  queryConcierge,
  getPersonalizedRecommendations,
  recordInteraction,
  evaluateRecommendations,
  adminGetStats,
  adminListUsers,
  adminUpdateUserRole,
  adminUploadVenues,
} from '../controllers/aiAndVenueController.js';
import { authenticateJWT, requireRole, requireTripMembership } from '../middleware/auth.js';
import { authLimiter, aiLimiter } from '../middleware/rateLimiter.js';
import { getPerformanceMetrics } from '../utils/logger.js';

const router = express.Router();

// Health & performance metrics
router.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      uptimeSeconds: Math.round(process.uptime()),
      metrics: getPerformanceMetrics(),
    },
  });
});

// Authentication
router.post('/auth/register', authLimiter, register);
router.post('/auth/login', authLimiter, login);
router.post('/auth/refresh', refreshSession);
router.get('/auth/session', getSessionStatus);
router.post('/auth/logout', logout);
router.get('/auth/me', authenticateJWT, getMe);
router.get('/auth/admin-status', getAdminBootstrapStatus);
router.post('/auth/claim-admin', authLimiter, claimInitialAdmin);

// User Profile
router.put('/users/profile', authenticateJWT, updateProfile);

// Trips & Invitations
router.get('/trips', authenticateJWT, listMyTrips);
router.post('/trips', authenticateJWT, requireRole('Planner', 'Leader', 'Admin'), createTrip);
router.post('/trips/join', authenticateJWT, joinTripByCode);
router.get('/trips/:id', authenticateJWT, requireTripMembership('Viewer'), getTripRoom);
router.put('/trips/:id', authenticateJWT, requireTripMembership('Leader'), updateTrip);
router.delete('/trips/:id', authenticateJWT, requireTripMembership('Leader'), deleteTrip);
router.post('/trips/:id/invite', authenticateJWT, requireTripMembership('Leader'), regenerateInviteCode);

// Budget & Splits
router.get('/trips/:id/budget', authenticateJWT, requireTripMembership('Viewer'), async (req, res) => {
  const { buildTripRoomState } = await import('../services/tripRoomState.js');
  const state = await buildTripRoomState(req.trip._id);
  res.json({ success: true, data: { budget: state.budget } });
});
router.put('/trips/:id/budget/weights', authenticateJWT, requireTripMembership('Leader'), updateMemberWeights);

// Itinerary Items
router.post('/trips/:id/items', authenticateJWT, requireTripMembership('Planner'), createItineraryItem);
router.patch('/trips/:id/items/:itemId', authenticateJWT, requireTripMembership('Planner'), updateItineraryItem);
router.patch('/trips/:id/items/:itemId/status', authenticateJWT, requireTripMembership('Planner'), transitionItemStatus);
router.delete('/trips/:id/items/:itemId', authenticateJWT, requireTripMembership('Planner'), deleteItineraryItem);

// Contested-Slot Voting
router.post('/trips/:id/votes', authenticateJWT, requireTripMembership('Leader'), openVote);
router.post('/trips/:id/votes/:voteId/cast', authenticateJWT, requireTripMembership('Planner'), castVote);
router.post('/trips/:id/votes/:voteId/resolve', authenticateJWT, requireTripMembership('Leader'), resolveVote);

// Group Chat
router.get('/trips/:id/chat', authenticateJWT, requireTripMembership('Viewer'), getTripChat);
router.post('/trips/:id/chat', authenticateJWT, requireTripMembership('Planner'), postTripChat);
router.post('/trips/:id/chat/:messageId/react', authenticateJWT, requireTripMembership('Viewer'), toggleChatReaction);

// AI Travel Concierge
router.post('/trips/:id/ai/concierge', authenticateJWT, requireTripMembership('Viewer'), aiLimiter, queryConcierge);

// Venues, Transit, Weather & Recommendations
router.get('/venues', authenticateJWT, listVenues);
router.get('/venues/transit-weather', authenticateJWT, getTransitAndWeather);
router.get('/recommendations', authenticateJWT, getPersonalizedRecommendations);
router.post('/recommendations/interactions', authenticateJWT, recordInteraction);
router.get('/recommendations/evaluate', authenticateJWT, evaluateRecommendations);

// Admin Dataset & User Management (Admin-only)
router.get('/admin/stats', authenticateJWT, requireRole('Admin'), adminGetStats);
router.get('/admin/users', authenticateJWT, requireRole('Admin'), adminListUsers);
router.patch('/admin/users/:userId/role', authenticateJWT, requireRole('Admin'), adminUpdateUserRole);
router.get('/admin/venues', authenticateJWT, requireRole('Admin'), listVenues);
router.post('/admin/venues/upload', authenticateJWT, requireRole('Admin'), adminUploadVenues);

export default router;
