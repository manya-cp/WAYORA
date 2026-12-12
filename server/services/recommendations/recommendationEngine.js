/**
 * Hybrid Recommendation Engine combining:
 * 1. Content-based signals (destination, budget ceiling, dietary compatibility, user preferences)
 * 2. Collaborative filtering signals (peer user-venue interaction matrix cosine similarity)
 */
export function generateRecommendations({
  user,
  trip = null,
  venues = [],
  interactions = [],
  limit = 8,
}) {
  const userId = user?._id?.toString?.() || user?.id || '';
  const preferredDestination = trip?.destination || '';
  const userDietary = new Set([
    ...(user?.preferences?.dietaryTags || []).map((t) => t.toLowerCase()),
  ]);
  const budgetCeiling =
    trip && trip.totalBudgetCents && trip.maxTravelers
      ? Math.round(trip.totalBudgetCents / Math.max(1, trip.maxTravelers) / 3)
      : user?.preferences?.budgetCeilingCents || 10000;

  // Build user -> venue weight map for collaborative filtering
  const userVenueWeights = new Map();
  const venuePopularityFromInteractions = new Map();

  for (const inter of interactions) {
    const uId = inter.userId?.toString?.() || String(inter.userId);
    const vId = inter.venueId?.toString?.() || String(inter.venueId);
    const w = Number(inter.weight) || 1;

    if (!userVenueWeights.has(uId)) userVenueWeights.set(uId, new Map());
    const uMap = userVenueWeights.get(uId);
    uMap.set(vId, (uMap.get(vId) || 0) + w);

    venuePopularityFromInteractions.set(vId, (venuePopularityFromInteractions.get(vId) || 0) + w);
  }

  const targetUserVec = userVenueWeights.get(userId) || new Map();

  // Compute cosine similarity with every other user
  const peerSimilarities = new Map();
  for (const [peerId, peerVec] of userVenueWeights.entries()) {
    if (peerId === userId) continue;
    const sim = cosineSimilarity(targetUserVec, peerVec);
    if (sim > 0) peerSimilarities.set(peerId, sim);
  }

  const maxCollabRaw = Math.max(1, ...Array.from(venuePopularityFromInteractions.values()));

  const scored = venues.map((venue) => {
    const vId = venue._id?.toString?.() || venue.venueCode;

    // Content-based score (0..1)
    let contentScore = 0;
    const destMatch =
      !preferredDestination ||
      venue.destination.toLowerCase().includes(preferredDestination.toLowerCase().split(',')[0].trim())
        ? 1
        : 0.25;

    const budgetFit =
      budgetCeiling > 0 && venue.pricePerPersonCents <= budgetCeiling
        ? 1 - (venue.pricePerPersonCents / budgetCeiling) * 0.4
        : 0.2;

    let dietaryFit = 1;
    if (userDietary.size > 0 && venue.category === 'restaurant') {
      const vTags = new Set((venue.dietaryTags || []).map((t) => t.toLowerCase()));
      const matched = Array.from(userDietary).filter((t) => vTags.has(t)).length;
      dietaryFit = matched / userDietary.size;
    }

    const baseQuality = (venue.rating || 4.0) / 5;
    contentScore = 0.35 * destMatch + 0.25 * budgetFit + 0.2 * dietaryFit + 0.2 * baseQuality;

    // Collaborative score (0..1)
    let collabScore = 0;
    if (peerSimilarities.size > 0) {
      let weightedSum = 0;
      let simTotal = 0;
      for (const [peerId, sim] of peerSimilarities.entries()) {
        const peerWeight = userVenueWeights.get(peerId)?.get(vId) || 0;
        if (peerWeight > 0) {
          weightedSum += sim * Math.min(1, peerWeight / 5);
          simTotal += sim;
        }
      }
      if (simTotal > 0) {
        collabScore = weightedSum / simTotal;
      }
    }

    // Community interaction boost + personal direct affinity
    const communitySignals = (venuePopularityFromInteractions.get(vId) || 0) / maxCollabRaw;
    const personalAffinity = Math.min(1, (targetUserVec.get(vId) || 0) / 5);

    const finalScore = Number(
      (0.55 * contentScore + 0.25 * collabScore + 0.12 * communitySignals + 0.08 * personalAffinity).toFixed(4)
    );

    const reasons = [];
    if (preferredDestination && destMatch === 1) reasons.push(`Matches ${venue.destination}`);
    if (userDietary.size > 0 && dietaryFit === 1 && venue.category === 'restaurant') {
      reasons.push('Matches dietary profile');
    }
    if (venue.pricePerPersonCents <= budgetCeiling) reasons.push('Within budget target');
    if (collabScore > 0.35) reasons.push('Popular with similar travelers');
    if (reasons.length === 0) reasons.push(`Top-rated ${venue.category}`);

    return {
      venue,
      score: finalScore,
      breakdown: {
        contentScore: Number(contentScore.toFixed(3)),
        collabScore: Number(collabScore.toFixed(3)),
        communitySignals: Number(communitySignals.toFixed(3)),
      },
      reasons,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

function cosineSimilarity(mapA, mapB) {
  if (mapA.size === 0 || mapB.size === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const val of mapA.values()) normA += val * val;
  for (const val of mapB.values()) normB += val * val;
  for (const [k, valA] of mapA.entries()) {
    const valB = mapB.get(k);
    if (valB) dot += valA * valB;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Offline evaluation computing Precision@K (default K=5) against a ground-truth relevance set.
 */
export function evaluatePrecisionAtK({ user, trip, venues, interactions, relevantVenueCodes, k = 5 }) {
  const relevantSet = new Set(relevantVenueCodes);
  const recs = generateRecommendations({ user, trip, venues, interactions, limit: k });
  const hits = recs.filter((r) => relevantSet.has(r.venue.venueCode)).length;
  const precisionAtK = Number((hits / Math.max(1, recs.length)).toFixed(3));
  return {
    k,
    hits,
    recommendedCodes: recs.map((r) => r.venue.venueCode),
    relevantCodes: Array.from(relevantSet),
    precisionAtK,
  };
}
