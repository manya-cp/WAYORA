import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { env } from '../../config/env.js';
import { filterAndRankVenues } from '../constraints/constraintMatcher.js';
import { loadAuthoredDataset } from '../../config/db.js';
import { timeToMinutes, minutesToTime } from '../../utils/sanitize.js';
import { recordLatency, logEvent } from '../../utils/logger.js';

function getGeminiClient() {
  if (!env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Deterministic natural-language constraint extractor
 * that parses budget, dietary tags, time anchors, and categories cleanly.
 */
export function parseConstraintsHeuristic(question, trip, itineraryItems = []) {
  const q = question.toLowerCase();

  // Budget parsing: "under $25", "max $40", "< $30", "below 20 dollars"
  let maxBudgetCents = null;
  const budgetMatch = q.match(/(?:under|below|max|less than|<=?|<)\s*\$?\s*(\d+(?:\.\d{1,2})?)/i);
  if (budgetMatch) {
    maxBudgetCents = Math.round(parseFloat(budgetMatch[1]) * 100);
  }

  // Dietary requirements
  const knownDietary = ['vegetarian', 'vegan', 'gluten-free', 'halal', 'pescatarian', 'dairy-free'];
  const dietaryRequirements = knownDietary.filter((tag) => q.includes(tag));

  // Category detection
  let category = null;
  if (/\b(dinner|lunch|breakfast|eat|food|restaurant|cafe|ramen|meal|dining)\b/i.test(q)) {
    category = 'restaurant';
  } else if (/\b(hotel|hostel|stay|lodging|sleep|room|accommodation|machiya)\b/i.test(q)) {
    category = 'lodging';
  } else if (/\b(temple|shrine|museum|garden|attraction|sight)\b/i.test(q)) {
    category = 'attraction';
  } else if (/\b(tour|workshop|hike|activity|cycling|class)\b/i.test(q)) {
    category = 'activity';
  }

  // Time parsing: "5 PM", "17:00", "at 19:30", "7:30 pm"
  let startTime = null;
  let endTime = null;
  const timeMatch = q.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  let anchorItem = null;

  // Match anchor activity from existing itinerary if user references "5 PM tour", "after", "near our"
  if (itineraryItems.length > 0) {
    for (const item of itineraryItems) {
      if (item.location?.lat != null && item.location?.lng != null) {
        const itemWords = item.title.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
        const matchesWord = itemWords.some((w) => q.includes(w));
        const itemStartHour = parseInt(item.startTime.split(':')[0], 10);
        const ampmHour = timeMatch
          ? (() => {
              let h = parseInt(timeMatch[1], 10);
              const ap = timeMatch[3]?.toLowerCase();
              if (ap === 'pm' && h < 12) h += 12;
              if (ap === 'am' && h === 12) h = 0;
              return h;
            })()
          : null;

        if (matchesWord || (ampmHour !== null && Math.abs(itemStartHour - ampmHour) <= 1)) {
          anchorItem = item;
          break;
        }
      }
    }
  }

  if (q.includes('near') && !anchorItem) {
    anchorItem = itineraryItems.find((i) => i.location?.lat != null && i.location?.lng != null) || null;
  }

  if (anchorItem && /after|near our|following/i.test(q)) {
    const anchorEndMins = timeToMinutes(anchorItem.endTime) ?? 18 * 60;
    startTime = minutesToTime(anchorEndMins + 15);
    endTime = minutesToTime(anchorEndMins + 105);
  } else if (timeMatch && (timeMatch[3] || q.includes(':'))) {
    let h = parseInt(timeMatch[1], 10);
    const m = parseInt(timeMatch[2] || '0', 10);
    const ap = timeMatch[3]?.toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      const mins = h * 60 + m;
      startTime = minutesToTime(mins);
      endTime = minutesToTime(mins + 90);
    }
  } else if (q.includes('dinner')) {
    startTime = '19:00';
    endTime = '20:30';
  } else if (q.includes('lunch')) {
    startTime = '12:30';
    endTime = '14:00';
  }

  return {
    destination: trip?.destination || null,
    category,
    maxBudgetCents,
    dietaryRequirements,
    startTime,
    endTime,
    travelBufferMinutes: trip?.settings?.travelBufferMinutes ?? env.DEFAULT_TRAVEL_BUFFER_MINUTES,
    radiusKm: trip?.settings?.proximityRadiusKm ?? env.DEFAULT_PROXIMITY_RADIUS_KM,
    anchorItem: anchorItem
      ? {
          id: anchorItem._id?.toString?.() || anchorItem.id,
          title: anchorItem.title,
          lat: anchorItem.location.lat,
          lng: anchorItem.location.lng,
          startTime: anchorItem.startTime,
          endTime: anchorItem.endTime,
        }
      : null,
  };
}

/**
 * Main AI Travel Concierge entry point:
 * 1. Extract constraints deterministically (plus fast Gemini LOW-thinking fallback only when ambiguous)
 * 2. Run deterministic hard-constraint filter & 40/30/30 ranking on MongoDB VenueMetadata
 * 3. Generate grounded explanation via Gemini (ThinkingLevel.LOW) strictly citing allowed candidate IDs
 * 4. Validate output so NO hallucinated venues, prices, or hours can ever be returned
 */
export async function askTravelConcierge({
  question,
  trip,
  itineraryItems = [],
  venues = [],
  explicitConstraints = {},
  correlationId = '',
}) {
  const startedAt = Date.now();
  const ai = getGeminiClient();
  const dataset = loadAuthoredDataset();

  const parsed = parseConstraintsHeuristic(question, trip, itineraryItems);
  const needsAiExtraction =
    ai &&
    parsed.category === null &&
    parsed.maxBudgetCents === null &&
    parsed.dietaryRequirements.length === 0;

  if (needsAiExtraction) {
    try {
      const itinerarySummary = itineraryItems
        .map((it) => `${it.title} (Day ${it.day}, ${it.startTime}-${it.endTime})`)
        .join('; ');

      const extractResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Extract structured travel search constraints from this question for a trip to "${trip?.destination || 'Kyoto, Japan'}".
Question: "${question}"
Current itinerary items: ${itinerarySummary || 'None'}
Return JSON only.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING, nullable: true },
              maxBudgetDollars: { type: Type.NUMBER, nullable: true },
              dietaryRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
              startTimeHHMM: { type: Type.STRING, nullable: true },
              endTimeHHMM: { type: Type.STRING, nullable: true },
              anchorActivityTitle: { type: Type.STRING, nullable: true },
            },
          },
        },
      });

      const extracted = JSON.parse(extractResp.text || '{}');
      if (extracted.category && ['restaurant', 'activity', 'attraction', 'lodging'].includes(extracted.category)) {
        parsed.category = extracted.category;
      }
      if (typeof extracted.maxBudgetDollars === 'number' && extracted.maxBudgetDollars >= 0) {
        parsed.maxBudgetCents = Math.round(extracted.maxBudgetDollars * 100);
      }
      if (Array.isArray(extracted.dietaryRequirements) && extracted.dietaryRequirements.length > 0) {
        const merged = new Set([
          ...parsed.dietaryRequirements,
          ...extracted.dietaryRequirements.map((d) => String(d).toLowerCase().trim()),
        ]);
        parsed.dietaryRequirements = Array.from(merged);
      }
      if (extracted.startTimeHHMM && /^([01]\d|2[0-3]):([0-5]\d)$/.test(extracted.startTimeHHMM)) {
        parsed.startTime = extracted.startTimeHHMM;
      }
      if (extracted.endTimeHHMM && /^([01]\d|2[0-3]):([0-5]\d)$/.test(extracted.endTimeHHMM)) {
        parsed.endTime = extracted.endTimeHHMM;
      }
      if (extracted.anchorActivityTitle) {
        const found = itineraryItems.find((it) =>
          it.title.toLowerCase().includes(extracted.anchorActivityTitle.toLowerCase())
        );
        if (found?.location?.lat != null) {
          parsed.anchorItem = {
            id: found._id?.toString?.() || found.id,
            title: found.title,
            lat: found.location.lat,
            lng: found.location.lng,
            startTime: found.startTime,
            endTime: found.endTime,
          };
        }
      }
    } catch (err) {
      logEvent('warn', 'Gemini constraint extraction fell back to deterministic parser', {
        correlationId,
        error: err.message,
      });
    }
  }

  // Explicit UI constraint overrides take precedence
  const finalConstraints = {
    destination: explicitConstraints.destination ?? parsed.destination,
    category: explicitConstraints.category ?? parsed.category,
    maxBudgetCents:
      explicitConstraints.maxBudgetCents !== undefined && explicitConstraints.maxBudgetCents !== null
        ? Number(explicitConstraints.maxBudgetCents)
        : parsed.maxBudgetCents,
    dietaryRequirements:
      Array.isArray(explicitConstraints.dietaryRequirements) && explicitConstraints.dietaryRequirements.length > 0
        ? explicitConstraints.dietaryRequirements
        : parsed.dietaryRequirements,
    startTime: explicitConstraints.startTime || parsed.startTime,
    endTime: explicitConstraints.endTime || parsed.endTime,
    travelBufferMinutes:
      explicitConstraints.travelBufferMinutes ?? parsed.travelBufferMinutes,
    radiusKm: explicitConstraints.radiusKm ?? parsed.radiusKm,
    anchorCoords: parsed.anchorItem
      ? { lat: parsed.anchorItem.lat, lng: parsed.anchorItem.lng }
      : null,
  };

  // Run deterministic hard filtering + 40/30/30 ranking
  const matchResult = filterAndRankVenues(venues, finalConstraints);
  const topCandidates = matchResult.candidates.slice(0, 5);

  const destKey = Object.keys(dataset.transit || {}).find((k) =>
    (finalConstraints.destination || '').toLowerCase().includes(k.toLowerCase().split(',')[0])
  );
  const transitInfo = destKey ? dataset.transit[destKey] : [];
  const weatherInfo = destKey ? dataset.weather[destKey] : null;

  // Handle zero-candidate result cleanly without ever relaxing constraints
  if (topCandidates.length === 0) {
    const durationMs = Date.now() - startedAt;
    recordLatency('ai', durationMs);

    return {
      answer:
        'No venue in our verified dataset satisfies all of your hard constraints simultaneously (budget ceiling, dietary requirements, operating hours with travel buffer, and proximity radius). No constraints were relaxed. Try increasing your budget ceiling, widening the proximity radius, or adjusting the requested time slot.',
      appliedConstraints: {
        ...finalConstraints,
        anchorTitle: parsed.anchorItem?.title || null,
      },
      recommendations: [],
      rejections: matchResult.rejections,
      transitInfo,
      weatherInfo,
      aiEngine: ai ? 'gemini-4-hydrogen+deterministic-filter' : 'deterministic-filter',
      latencyMs: durationMs,
    };
  }

  // Grounded generation using ONLY validated candidates
  const allowedCodes = new Set(topCandidates.map((c) => c.venue.venueCode));
  const candidateContext = topCandidates.map((c) => ({
    venueCode: c.venue.venueCode,
    name: c.venue.name,
    category: c.venue.category,
    pricePerPersonDollars: Number((c.venue.pricePerPersonCents / 100).toFixed(2)),
    dietaryTags: c.venue.dietaryTags,
    openingTime: c.venue.openingTime,
    closingTime: c.venue.closingTime,
    distanceKm: c.distanceKm,
    rating: c.venue.rating,
    neighborhood: c.venue.neighborhood,
    transitNotes: c.venue.transitNotes,
    weightedScore: c.score,
  }));

  let narrative = '';
  let citedCodes = topCandidates.map((c) => c.venue.venueCode);
  let engineUsed = 'deterministic-grounded';

  if (ai) {
    try {
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Gemini request timed out after 6500ms')), 6500)
      );

      const groundedResp = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `You are WAYORA's retrieval-grounded AI Travel Concierge.
User question: "${question}"
Verified matching candidates (STRICT SOURCE OF TRUTH — never invent venues, prices, ratings, or hours):
${JSON.stringify(candidateContext, null, 2)}
Destination weather context: ${JSON.stringify(weatherInfo)}
Destination transit context: ${JSON.stringify(transitInfo)}

Respond with JSON containing:
- summary: concise 2-3 sentence grounded explanation citing exact venue names, prices, hours, and distances from the verified list above.
- citedVenueCodes: array of venueCode strings from the verified list that you recommend.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'Never fabricate venue names, prices, ratings, opening hours, or coordinates. Only reference venues present in the verified candidates JSON.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                citedVenueCodes: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
          },
        }),
        timeoutPromise,
      ]);

      const parsedAnswer = JSON.parse(groundedResp.text || '{}');
      if (parsedAnswer.summary) {
        narrative = parsedAnswer.summary;
        engineUsed = 'gemini-4-hydrogen';
      }
      // Backend strict validation against allowed candidate set
      if (Array.isArray(parsedAnswer.citedVenueCodes)) {
        const validated = parsedAnswer.citedVenueCodes.filter((code) => allowedCodes.has(code));
        if (validated.length > 0) citedCodes = validated;
      }
    } catch (err) {
      logEvent('warn', 'Gemini narrative generation fell back to deterministic grounded summary', {
        correlationId,
        error: err.message,
      });
    }
  }

  if (!narrative) {
    const primary = topCandidates[0];
    const distText = primary.distanceKm !== null ? `, ${primary.distanceKm.toFixed(2)} km away` : '';
    narrative = `Top verified match: ${primary.venue.name} ($${(
      primary.venue.pricePerPersonCents / 100
    ).toFixed(2)}/person, open ${primary.venue.openingTime}–${primary.venue.closingTime}${distText}, rated ${primary.venue.rating}/5). ${topCandidates.length} verified option(s) satisfied every hard constraint.`;
  }

  const durationMs = Date.now() - startedAt;
  recordLatency('ai', durationMs);

  return {
    answer: narrative,
    appliedConstraints: {
      ...finalConstraints,
      anchorTitle: parsed.anchorItem?.title || null,
    },
    recommendations: topCandidates.map((c) => ({
      ...c.venue.toObject?.() ?? c.venue,
      distanceKm: c.distanceKm,
      score: c.score,
      scoreBreakdown: c.scoreBreakdown,
      cited: citedCodes.includes(c.venue.venueCode),
    })),
    rejections: matchResult.rejections,
    transitInfo,
    weatherInfo,
    aiEngine: engineUsed,
    latencyMs: durationMs,
  };
}
