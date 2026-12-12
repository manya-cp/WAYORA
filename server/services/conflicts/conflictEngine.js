import { timeToMinutes } from '../../utils/sanitize.js';
import { haversineDistanceKm } from '../constraints/constraintMatcher.js';

/**
 * Automatic conflict detection engine for itinerary overlaps, transit gaps,
 * venue operating hours violations, and budget ceiling breaches.
 */
export function detectTripConflicts({ trip, items = [], venuesById = new Map(), budgetSummary = null }) {
  const conflicts = [];

  // Group non-cancelled items by day
  const byDay = new Map();
  for (const item of items) {
    const day = Number(item.day) || 1;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(item);
  }

  for (const [day, dayItems] of byDay.entries()) {
    const sorted = [...dayItems].sort((a, b) => {
      return (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0);
    });

    // 1. Time-slot overlaps & transit feasibility
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      const aStart = timeToMinutes(a.startTime);
      const aEnd = timeToMinutes(a.endTime);

      // Operating hours check if linked to a venue
      const venueKey = a.venueId?._id?.toString?.() || a.venueId?.toString?.() || a.venueCode;
      const venue = venueKey ? venuesById.get(venueKey) : null;
      if (venue && aStart !== null && aEnd !== null) {
        const vOpen = timeToMinutes(venue.openingTime);
        const vClose = timeToMinutes(venue.closingTime);
        const isAllDay = venue.openingTime === '00:00' && venue.closingTime === '23:59';
        if (!isAllDay && vOpen !== null && vClose !== null) {
          if (aStart < vOpen || aEnd > vClose) {
            conflicts.push({
              id: `hours-${a._id?.toString?.() || i}`,
              type: 'OPERATING_HOURS_VIOLATION',
              severity: 'high',
              day,
              itemIds: [a._id?.toString?.()].filter(Boolean),
              title: `Outside operating hours: ${a.title}`,
              description: `Scheduled ${a.startTime}–${a.endTime}, but ${venue.name} operates ${venue.openingTime}–${venue.closingTime}.`,
              resolutionHint: `Move ${a.title} inside ${venue.openingTime}–${venue.closingTime}.`,
            });
          }
        }
      }

      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j];
        const bStart = timeToMinutes(b.startTime);
        const bEnd = timeToMinutes(b.endTime);
        if (aStart === null || aEnd === null || bStart === null || bEnd === null) continue;

        if (aStart < bEnd && aEnd > bStart) {
          conflicts.push({
            id: `overlap-${a._id?.toString?.() || i}-${b._id?.toString?.() || j}`,
            type: 'TIME_OVERLAP',
            severity: 'high',
            day,
            itemIds: [a._id?.toString?.(), b._id?.toString?.()].filter(Boolean),
            title: `Day ${day} schedule overlap`,
            description: `"${a.title}" (${a.startTime}–${a.endTime}) overlaps with "${b.title}" (${b.startTime}–${b.endTime}).`,
            resolutionHint: 'Adjust start/end times or open a contested-slot vote.',
          });
        } else {
          // Location transit feasibility check for adjacent activities
          const gapMinutes = bStart - aEnd;
          if (
            gapMinutes >= 0 &&
            gapMinutes < 20 &&
            a.location?.lat != null &&
            a.location?.lng != null &&
            b.location?.lat != null &&
            b.location?.lng != null
          ) {
            const distKm = haversineDistanceKm(a.location.lat, a.location.lng, b.location.lat, b.location.lng);
            if (distKm > 4) {
              conflicts.push({
                id: `transit-${a._id?.toString?.() || i}-${b._id?.toString?.() || j}`,
                type: 'TRANSIT_CONFLICT',
                severity: 'medium',
                day,
                itemIds: [a._id?.toString?.(), b._id?.toString?.()].filter(Boolean),
                title: `Tight transit gap on Day ${day}`,
                description: `Only ${gapMinutes} min between "${a.title}" and "${b.title}" across ${distKm.toFixed(1)} km.`,
                resolutionHint: 'Add at least 25–30 minutes of transit buffer.',
              });
            }
          }
        }
      }
    }
  }

  // 2. Budget ceiling breach
  const totalPlannedCents = items.reduce((sum, item) => sum + (Number(item.costCents) || 0), 0);
  const totalBudgetCents = budgetSummary?.totalBudgetCents ?? trip?.totalBudgetCents ?? 0;

  if (totalBudgetCents > 0 && totalPlannedCents > totalBudgetCents) {
    const overDollars = ((totalPlannedCents - totalBudgetCents) / 100).toFixed(2);
    conflicts.push({
      id: 'budget-ceiling-breach',
      type: 'BUDGET_CEILING_BREACH',
      severity: 'high',
      day: null,
      itemIds: [],
      title: 'Group budget ceiling exceeded',
      description: `Planned total ($${(totalPlannedCents / 100).toFixed(2)}) exceeds the trip budget ($${(totalBudgetCents / 100).toFixed(2)}) by $${overDollars}.`,
      resolutionHint: 'Swap a high-cost item or ask the Trip Leader to raise the trip budget.',
    });
  }

  return conflicts;
}
