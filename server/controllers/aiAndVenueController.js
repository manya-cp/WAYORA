import { VenueMetadata, VENUE_CATEGORIES } from '../models/VenueMetadata.js';
import { ItineraryItem } from '../models/ItineraryItem.js';
import { Interaction, INTERACTION_TYPES } from '../models/Interaction.js';
import { Trip } from '../models/Trip.js';
import { User, USER_ROLES } from '../models/User.js';
import { loadAuthoredDataset } from '../config/db.js';
import { askTravelConcierge } from '../services/ai/conciergeService.js';
import {
  generateRecommendations,
  evaluatePrecisionAtK,
} from '../services/recommendations/recommendationEngine.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { sanitizeString, sanitizeStringArray, isValidTimeHHMM, isValidObjectId } from '../utils/sanitize.js';

export const listVenues = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.destination) {
    filter.destination = { $regex: sanitizeString(String(req.query.destination), 80), $options: 'i' };
  }
  if (req.query.category && VENUE_CATEGORIES.includes(String(req.query.category))) {
    filter.category = String(req.query.category);
  }
  if (req.query.maxPriceCents !== undefined && req.query.maxPriceCents !== '') {
    const maxCents = Number(req.query.maxPriceCents);
    if (!Number.isNaN(maxCents) && maxCents >= 0) {
      filter.pricePerPersonCents = { $lte: maxCents };
    }
  }
  if (req.query.dietary) {
    const tags = sanitizeStringArray(String(req.query.dietary).split(','));
    if (tags.length > 0) filter.dietaryTags = { $all: tags };
  }

  const venues = await VenueMetadata.find(filter).sort({ rating: -1, popularityScore: -1 });
  res.json({ success: true, data: { venues } });
});

export const getTransitAndWeather = asyncHandler(async (req, res) => {
  const dataset = loadAuthoredDataset();
  const dest = sanitizeString(String(req.query.destination || ''), 100).toLowerCase();
  if (!dest) {
    return res.json({
      success: true,
      data: { transit: dataset.transit, weather: dataset.weather },
    });
  }
  const key = Object.keys(dataset.transit || {}).find((k) =>
    k.toLowerCase().includes(dest.split(',')[0].trim())
  );
  res.json({
    success: true,
    data: {
      destination: key || dest,
      transit: key ? dataset.transit[key] : [],
      weather: key ? dataset.weather[key] : null,
    },
  });
});

export const queryConcierge = asyncHandler(async (req, res) => {
  const question = sanitizeString(req.body.question || '', 600);
  if (!question) throw new AppError('Please enter a question for the AI Travel Concierge.', 400, 'VALIDATION_ERROR');

  const [items, venues] = await Promise.all([
    ItineraryItem.find({ tripId: req.trip._id }).sort({ day: 1, startTime: 1 }),
    VenueMetadata.find({}),
  ]);

  const result = await askTravelConcierge({
    question,
    trip: req.trip,
    itineraryItems: items,
    venues,
    explicitConstraints: req.body.constraints || {},
    correlationId: req.correlationId,
  });

  res.json({ success: true, data: result });
});

export const getPersonalizedRecommendations = asyncHandler(async (req, res) => {
  const tripId = req.query.tripId ? String(req.query.tripId) : null;
  let trip = null;
  if (tripId && isValidObjectId(tripId)) {
    trip = await Trip.findById(tripId);
  }

  const [venues, interactions] = await Promise.all([
    VenueMetadata.find({}),
    Interaction.find({}).sort({ timestamp: -1 }).limit(1000),
  ]);

  const recommendations = generateRecommendations({
    user: req.user,
    trip,
    venues,
    interactions,
    limit: Math.min(20, Math.max(1, Number(req.query.limit || 8))),
  });

  res.json({ success: true, data: { recommendations } });
});

export const recordInteraction = asyncHandler(async (req, res) => {
  const { venueId, tripId, interactionType } = req.body;
  if (!isValidObjectId(venueId)) throw new AppError('Valid venueId is required.', 400, 'VALIDATION_ERROR');
  if (!INTERACTION_TYPES.includes(interactionType)) {
    throw new AppError('Invalid interactionType.', 400, 'VALIDATION_ERROR');
  }

  const venue = await VenueMetadata.findById(venueId);
  if (!venue) throw new AppError('Venue not found.', 404, 'NOT_FOUND');

  const interaction = await Interaction.create({
    userId: req.user._id,
    tripId: isValidObjectId(tripId) ? tripId : null,
    venueId: venue._id,
    interactionType,
  });

  res.status(201).json({ success: true, data: { interaction } });
});

export const evaluateRecommendations = asyncHandler(async (_req, res) => {
  const venues = await VenueMetadata.find({});
  const interactions = await Interaction.find({});

  // Synthetic realistic Kyoto vegetarian planner evaluation scenario
  const testUser = {
    _id: 'eval-user-1',
    preferences: { dietaryTags: ['vegetarian'], budgetCeilingCents: 3500 },
  };
  const testTrip = {
    destination: 'Kyoto, Japan',
    totalBudgetCents: 180000,
    maxTravelers: 4,
  };
  const relevantVenueCodes = [
    'KYO-RES-003',
    'KYO-RES-005',
    'KYO-RES-007',
    'KYO-RES-009',
    'KYO-ACT-010',
    'KYO-ATT-001',
    'KYO-ATT-011',
  ];

  const evaluation = evaluatePrecisionAtK({
    user: testUser,
    trip: testTrip,
    venues,
    interactions,
    relevantVenueCodes,
    k: 5,
  });

  res.json({ success: true, data: { evaluation } });
});

export const adminGetStats = asyncHandler(async (_req, res) => {
  const [userCount, tripCount, itemCount, venueCount, messageCount, voteCount, interactionCount] =
    await Promise.all([
      User.countDocuments(),
      Trip.countDocuments(),
      ItineraryItem.countDocuments(),
      VenueMetadata.countDocuments(),
      import('../models/ChatMessage.js').then((m) => m.ChatMessage.countDocuments()),
      import('../models/Vote.js').then((m) => m.Vote.countDocuments()),
      Interaction.countDocuments(),
    ]);

  res.json({
    success: true,
    data: {
      stats: {
        users: userCount,
        trips: tripCount,
        itineraryItems: itemCount,
        venues: venueCount,
        chatMessages: messageCount,
        votes: voteCount,
        interactions: interactionCount,
      },
    },
  });
});

export const adminListUsers = asyncHandler(async (_req, res) => {
  const users = await User.find({}).select('-passwordHash -refreshTokens').sort({ createdAt: -1 });
  res.json({ success: true, data: { users: users.map((u) => u.toSafeJSON()) } });
});

export const adminUpdateUserRole = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const role = sanitizeString(req.body.role, 20);
  if (!isValidObjectId(userId)) throw new AppError('Invalid user ID.', 400, 'INVALID_ID');
  if (!USER_ROLES.includes(role)) throw new AppError('Invalid role.', 400, 'VALIDATION_ERROR');

  const user = await User.findById(userId);
  if (!user) throw new AppError('User not found.', 404, 'NOT_FOUND');

  user.role = role;
  await user.save();
  res.json({ success: true, data: { user: user.toSafeJSON() } });
});

export const adminUploadVenues = asyncHandler(async (req, res) => {
  const records = Array.isArray(req.body) ? req.body : req.body.venues;
  if (!Array.isArray(records) || records.length === 0) {
    throw new AppError('Request body must contain a non-empty array of venue records.', 400, 'VALIDATION_ERROR');
  }

  const validRecords = [];
  const validationErrors = [];

  records.forEach((raw, idx) => {
    const rowErrors = [];
    const venueCode = sanitizeString(raw?.venueCode || '', 40);
    const name = sanitizeString(raw?.name || '', 140);
    const destination = sanitizeString(raw?.destination || '', 120);
    const category = sanitizeString(raw?.category || '', 30);
    const description = sanitizeString(raw?.description || '', 1000);
    const pricePerPersonCents = Number(raw?.pricePerPersonCents);
    const openingTime = sanitizeString(raw?.openingTime || '', 5);
    const closingTime = sanitizeString(raw?.closingTime || '', 5);
    const lat = Number(raw?.coordinates?.lat);
    const lng = Number(raw?.coordinates?.lng);
    const rating = Number(raw?.rating);

    if (!venueCode) rowErrors.push('Missing venueCode');
    if (!name) rowErrors.push('Missing name');
    if (!destination) rowErrors.push('Missing destination');
    if (!VENUE_CATEGORIES.includes(category)) rowErrors.push(`Invalid category (${category})`);
    if (!description) rowErrors.push('Missing description');
    if (Number.isNaN(pricePerPersonCents) || pricePerPersonCents < 0) rowErrors.push('Invalid pricePerPersonCents');
    if (!isValidTimeHHMM(openingTime)) rowErrors.push('Invalid openingTime (HH:MM)');
    if (!isValidTimeHHMM(closingTime)) rowErrors.push('Invalid closingTime (HH:MM)');
    if (Number.isNaN(lat) || lat < -90 || lat > 90) rowErrors.push('Invalid coordinates.lat');
    if (Number.isNaN(lng) || lng < -180 || lng > 180) rowErrors.push('Invalid coordinates.lng');
    if (Number.isNaN(rating) || rating < 0 || rating > 5) rowErrors.push('Invalid rating (0..5)');

    if (rowErrors.length > 0) {
      validationErrors.push({ index: idx, venueCode: venueCode || `row-${idx}`, errors: rowErrors });
    } else {
      validRecords.push({
        venueCode,
        name,
        destination,
        category,
        description,
        pricePerPersonCents: Math.round(pricePerPersonCents),
        dietaryTags: sanitizeStringArray(raw.dietaryTags || []),
        openingTime,
        closingTime,
        coordinates: { lat, lng },
        rating,
        popularityScore: Math.min(100, Math.max(0, Number(raw.popularityScore || 80))),
        neighborhood: sanitizeString(raw.neighborhood || '', 100),
        transitNotes: sanitizeString(raw.transitNotes || '', 300),
      });
    }
  });

  if (validRecords.length === 0) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'DATASET_VALIDATION_FAILED',
        message: 'All uploaded venue records failed validation.',
        details: validationErrors,
      },
    });
  }

  let savedCount = 0;
  for (const record of validRecords) {
    await VenueMetadata.updateOne(
      { venueCode: record.venueCode },
      { $set: record },
      { upsert: true }
    );
    savedCount++;
  }

  res.status(validationErrors.length > 0 ? 207 : 201).json({
    success: true,
    data: {
      savedCount,
      rejectedCount: validationErrors.length,
      validationErrors,
    },
  });
});
