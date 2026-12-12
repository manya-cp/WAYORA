import { timeToMinutes } from '../../utils/sanitize.js';

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(3));
}

/**
 * Deterministic hard-constraint filter and weighted ranker (40/30/30).
 * Never relaxes hard constraints.
 */
export function filterAndRankVenues(venues, constraints = {}) {
  const {
    destination = null,
    category = null,
    maxBudgetCents = null,
    dietaryRequirements = [],
    startTime = null,
    endTime = null,
    travelBufferMinutes = 30,
    anchorCoords = null,
    radiusKm = 2,
  } = constraints;

  const reqDietary = (dietaryRequirements || []).map((t) => String(t).toLowerCase().trim()).filter(Boolean);
  const buffer = Math.max(0, Number(travelBufferMinutes) || 0);
  const maxRadius = Math.max(0.1, Number(radiusKm) || 2);

  const reqStartMins = startTime ? timeToMinutes(startTime) : null;
  const reqEndMins = endTime ? timeToMinutes(endTime) : null;

  const rejections = {
    destination: 0,
    category: 0,
    budget: 0,
    dietary: 0,
    operatingHours: 0,
    proximity: 0,
  };

  const valid = [];

  for (const venue of venues) {
    // Destination match (if specified)
    if (destination && !venue.destination.toLowerCase().includes(destination.toLowerCase().split(',')[0].trim())) {
      rejections.destination++;
      continue;
    }

    // Category filter (if specified)
    if (category && venue.category !== category) {
      rejections.category++;
      continue;
    }

    // A. Hard Constraint: Budget ceiling
    if (maxBudgetCents !== null && maxBudgetCents !== undefined) {
      if (venue.pricePerPersonCents > maxBudgetCents) {
        rejections.budget++;
        continue;
      }
    }

    // B. Hard Constraint: Dietary compatibility (every required tag must exist)
    if (reqDietary.length > 0) {
      const venueTags = new Set((venue.dietaryTags || []).map((t) => t.toLowerCase()));
      const allSatisfied = reqDietary.every((reqTag) => venueTags.has(reqTag));
      if (!allSatisfied) {
        rejections.dietary++;
        continue;
      }
    }

    // C. Hard Constraint: Operating hours containing requested slot + travel buffer
    if (reqStartMins !== null) {
      const effectiveEnd = reqEndMins !== null ? reqEndMins : reqStartMins + 60;
      const openMins = timeToMinutes(venue.openingTime);
      const closeMins = timeToMinutes(venue.closingTime);
      const is24h = venue.openingTime === '00:00' && venue.closingTime === '23:59';

      if (!is24h && openMins !== null && closeMins !== null) {
        const fitsOpen = openMins <= reqStartMins;
        const fitsClose = closeMins >= effectiveEnd + buffer;
        if (!fitsOpen || !fitsClose) {
          rejections.operatingHours++;
          continue;
        }
      }
    }

    // D. Hard Constraint: Proximity radius
    let distanceKm = null;
    if (anchorCoords && anchorCoords.lat != null && anchorCoords.lng != null) {
      distanceKm = haversineDistanceKm(
        anchorCoords.lat,
        anchorCoords.lng,
        venue.coordinates.lat,
        venue.coordinates.lng
      );
      if (distanceKm > maxRadius) {
        rejections.proximity++;
        continue;
      }
    }

    // E. Weighted Ranking: Proximity 40% + Rating/Popularity 30% + Budget Headroom 30%
    const proximityScore =
      distanceKm !== null ? Math.max(0, 1 - distanceKm / maxRadius) : 1.0;

    const qualityScore =
      0.7 * (Math.min(5, Math.max(0, venue.rating || 0)) / 5) +
      0.3 * (Math.min(100, Math.max(0, venue.popularityScore || 80)) / 100);

    const budgetHeadroomScore =
      maxBudgetCents && maxBudgetCents > 0
        ? Math.max(0, (maxBudgetCents - venue.pricePerPersonCents) / maxBudgetCents)
        : 1.0;

    const totalScore = Number(
      (0.4 * proximityScore + 0.3 * qualityScore + 0.3 * budgetHeadroomScore).toFixed(4)
    );

    valid.push({
      venue,
      distanceKm,
      score: totalScore,
      scoreBreakdown: {
        proximity: Number(proximityScore.toFixed(3)),
        quality: Number(qualityScore.toFixed(3)),
        budgetHeadroom: Number(budgetHeadroomScore.toFixed(3)),
      },
    });
  }

  valid.sort((a, b) => b.score - a.score);

  return {
    candidates: valid,
    totalEvaluated: venues.length,
    rejections,
  };
}
