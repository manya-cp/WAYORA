/**
 * Deterministic group budget engine using integer minor currency units (cents).
 * Guarantees zero floating-point rounding drift across equal and weighted splits.
 */
export function calculateTripBudget({
  totalBudgetCents = 0,
  items = [],
  members = [],
  splitMode = 'equal',
  plannedTravelers = 1,
}) {
  const safeTotalBudget = Math.max(0, Math.round(Number(totalBudgetCents) || 0));
  const totalPlannedCents = items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(Number(item.costCents) || 0)),
    0
  );

  const remainingCents = safeTotalBudget - totalPlannedCents;
  const overBudgetCents = remainingCents < 0 ? Math.abs(remainingCents) : 0;
  const utilizationPercent =
    safeTotalBudget > 0 ? Number(((totalPlannedCents / safeTotalBudget) * 100).toFixed(1)) : 0;

  const isOverBudget = totalPlannedCents > safeTotalBudget;
  const isNearCeiling = !isOverBudget && safeTotalBudget > 0 && totalPlannedCents / safeTotalBudget >= 0.85;

  // Build participant list (fallback to plannedTravelers virtual slots if no members array supplied)
  const effectiveMembers =
    members.length > 0
      ? members.map((m, idx) => ({
          userId: m.user?._id?.toString?.() || m.user?.toString?.() || m.userId || `member-${idx + 1}`,
          name: m.user?.name || m.name || `Traveler ${idx + 1}`,
          role: m.role || 'Planner',
          weight: Math.max(0.25, Number(m.weight) || 1),
        }))
      : Array.from({ length: Math.max(1, Number(plannedTravelers) || 1) }, (_, idx) => ({
          userId: `slot-${idx + 1}`,
          name: `Traveler ${idx + 1}`,
          role: 'Planner',
          weight: 1,
        }));

  const perPersonBreakdown = computeSplitShares(totalPlannedCents, effectiveMembers, splitMode);

  // Per-category breakdown
  const categoryMap = new Map();
  for (const item of items) {
    const cat = item.category || 'activity';
    const cost = Math.max(0, Math.round(Number(item.costCents) || 0));
    categoryMap.set(cat, (categoryMap.get(cat) || 0) + cost);
  }
  const categoryBreakdown = Array.from(categoryMap.entries()).map(([category, amountCents]) => ({
    category,
    amountCents,
    amountDollars: Number((amountCents / 100).toFixed(2)),
  }));

  // Per-day breakdown
  const dayMap = new Map();
  for (const item of items) {
    const day = Number(item.day) || 1;
    const cost = Math.max(0, Math.round(Number(item.costCents) || 0));
    dayMap.set(day, (dayMap.get(day) || 0) + cost);
  }
  const dailyBreakdown = Array.from(dayMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([day, amountCents]) => ({
      day: `Day ${day}`,
      dayNumber: day,
      amountCents,
      amountDollars: Number((amountCents / 100).toFixed(2)),
    }));

  const warnings = [];
  if (isOverBudget) {
    warnings.push({
      level: 'error',
      code: 'BUDGET_EXCEEDED',
      message: `Planned expenses exceed total group budget by $${(overBudgetCents / 100).toFixed(2)}.`,
    });
  } else if (isNearCeiling) {
    warnings.push({
      level: 'warning',
      code: 'BUDGET_NEAR_CEILING',
      message: `Group spending has reached ${utilizationPercent}% of the total budget.`,
    });
  }

  return {
    totalBudgetCents: safeTotalBudget,
    totalPlannedCents,
    remainingCents,
    overBudgetCents,
    utilizationPercent,
    isOverBudget,
    isNearCeiling,
    splitMode,
    travelerCount: effectiveMembers.length,
    perPersonBreakdown,
    categoryBreakdown,
    dailyBreakdown,
    warnings,
  };
}

function computeSplitShares(totalCents, members, splitMode) {
  const count = members.length;
  if (count === 0) return [];

  if (splitMode !== 'weighted') {
    const base = Math.floor(totalCents / count);
    const remainder = totalCents - base * count;
    return members.map((m, idx) => {
      const shareCents = base + (idx < remainder ? 1 : 0);
      return {
        ...m,
        weight: 1,
        sharePercent: Number(((100 / count)).toFixed(1)),
        shareCents,
        shareDollars: Number((shareCents / 100).toFixed(2)),
      };
    });
  }

  // Largest-remainder (Hamilton) integer apportionment for weighted split
  const totalWeight = members.reduce((sum, m) => sum + m.weight, 0);
  const raw = members.map((m, idx) => {
    const exact = totalWeight > 0 ? (totalCents * m.weight) / totalWeight : totalCents / count;
    const floored = Math.floor(exact);
    return {
      member: m,
      idx,
      floored,
      fraction: exact - floored,
    };
  });

  const allocated = raw.reduce((s, r) => s + r.floored, 0);
  const remainder = totalCents - allocated;

  const sortedByFraction = [...raw].sort((a, b) => {
    if (b.fraction !== a.fraction) return b.fraction - a.fraction;
    return a.idx - b.idx;
  });

  const bonusSet = new Set(sortedByFraction.slice(0, remainder).map((r) => r.idx));

  return raw.map((r) => {
    const shareCents = r.floored + (bonusSet.has(r.idx) ? 1 : 0);
    return {
      ...r.member,
      sharePercent: totalWeight > 0 ? Number(((r.member.weight / totalWeight) * 100).toFixed(1)) : 0,
      shareCents,
      shareDollars: Number((shareCents / 100).toFixed(2)),
    };
  });
}
