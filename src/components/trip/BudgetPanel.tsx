import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { AlertTriangle, Check } from 'lucide-react';
import { BudgetSummary, Trip } from '../../types/trip';
import { formatCentsExact } from '../../utils/format';

const CHART_COLORS = ['#E8963A', '#38BDF8', '#34D399', '#A78BFA', '#F472B6'];

interface BudgetPanelProps {
  trip: Trip;
  budget: BudgetSummary;
  myTripRole: string;
  onUpdateSplit: (splitMode: 'equal' | 'weighted', weights: Array<{ userId: string; weight: number }>) => Promise<void>;
}

export function BudgetPanel({ trip, budget, myTripRole, onUpdateSplit }: BudgetPanelProps) {
  const isLeaderOrAdmin = myTripRole === 'Leader' || myTripRole === 'Admin';
  const [splitMode, setSplitMode] = useState<'equal' | 'weighted'>(budget.splitMode);
  const [weightMap, setWeightMap] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const m of trip.members) {
      initial[m.user._id] = m.weight || 1;
    }
    return initial;
  });
  const [saving, setSaving] = useState(false);

  const handleSaveSplit = async () => {
    setSaving(true);
    try {
      const weights = Object.entries(weightMap).map(([userId, weight]) => ({
        userId,
        weight: Math.max(0.25, Number(weight) || 1),
      }));
      await onUpdateSplit(splitMode, weights);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {budget.warnings.length > 0 && (
        <div className="space-y-2">
          {budget.warnings.map((w) => (
            <div
              key={w.code}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${
                w.level === 'error'
                  ? 'border-red-400/35 bg-red-500/15 text-red-200'
                  : 'border-amber-400/35 bg-amber-500/15 text-amber-100'
              }`}
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Summary Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-5">
          <p className="text-xs text-[#F5EFE6]/60">Group Budget Ceiling</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#F5EFE6] tabular-nums">
            {formatCentsExact(budget.totalBudgetCents)}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-5">
          <p className="text-xs text-[#F5EFE6]/60">Total Planned Spend</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#E8963A] tabular-nums">
            {formatCentsExact(budget.totalPlannedCents)}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-5">
          <p className="text-xs text-[#F5EFE6]/60">Remaining Balance</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              budget.isOverBudget ? 'text-red-400' : 'text-emerald-400'
            }`}
          >
            {formatCentsExact(budget.remainingCents)}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-5">
          <p className="text-xs text-[#F5EFE6]/60">Budget Utilization</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#38BDF8] tabular-nums">
            {budget.utilizationPercent}%
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-6">
          <h4 className="font-display text-lg font-semibold text-[#F5EFE6] mb-4">
            Daily Planned Spend (USD)
          </h4>
          {budget.dailyBreakdown.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-[#F5EFE6]/55">
              Add itinerary items with costs to view daily spend distribution.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={budget.dailyBreakdown}>
                  <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1424',
                      borderColor: 'rgba(255,255,255,0.15)',
                      color: '#F5EFE6',
                      borderRadius: '12px',
                    }}
                  />
                  <Bar dataKey="amountDollars" fill="#E8963A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-6">
          <h4 className="font-display text-lg font-semibold text-[#F5EFE6] mb-4">
            Category Breakdown (USD)
          </h4>
          {budget.categoryBreakdown.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-[#F5EFE6]/55">
              No categorized expenses logged yet.
            </div>
          ) : (
            <div className="h-56 w-full flex items-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={budget.categoryBreakdown}
                    dataKey="amountDollars"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={({ name, value }) => `${name}: $${value}`}
                  >
                    {budget.categoryBreakdown.map((_entry, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1424',
                      borderColor: 'rgba(255,255,255,0.15)',
                      color: '#F5EFE6',
                      borderRadius: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Per-Person Split Table & Controls */}
      <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h4 className="font-display text-lg font-semibold text-[#F5EFE6]">
              Per-Traveler Split Breakdown
            </h4>
            <p className="text-xs text-[#F5EFE6]/65">
              Computed in integer minor currency units (cents) with zero rounding drift.
            </p>
          </div>

          {isLeaderOrAdmin && (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 rounded-xl bg-[#0B1424] p-1">
                <button
                  type="button"
                  onClick={() => setSplitMode('equal')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    splitMode === 'equal' ? 'bg-[#1D6FA5] text-white' : 'text-[#F5EFE6]/70'
                  }`}
                >
                  Equal
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('weighted')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    splitMode === 'weighted' ? 'bg-[#1D6FA5] text-white' : 'text-[#F5EFE6]/70'
                  }`}
                >
                  Weighted
                </button>
              </div>
              <button
                type="button"
                onClick={handleSaveSplit}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8963A] px-4 py-2 text-xs font-semibold text-[#0B1424] hover:bg-amber-400"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{saving ? 'Applying...' : 'Apply Split'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#F5EFE6]/60">
                <th className="pb-3 font-medium">Traveler</th>
                <th className="pb-3 font-medium">Role</th>
                <th className="pb-3 font-medium text-right">Weight</th>
                <th className="pb-3 font-medium text-right">Share %</th>
                <th className="pb-3 font-medium text-right">Amount Owed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {budget.perPersonBreakdown.map((person) => (
                <tr key={person.userId} className="hover:bg-white/5">
                  <td className="py-3 font-medium text-[#F5EFE6]">{person.name}</td>
                  <td className="py-3 text-xs text-[#F5EFE6]/70">{person.role}</td>
                  <td className="py-3 text-right font-mono tabular-nums">
                    {isLeaderOrAdmin && splitMode === 'weighted' ? (
                      <input
                        type="number"
                        min="0.25"
                        max="10"
                        step="0.25"
                        value={weightMap[person.userId] ?? person.weight}
                        onChange={(e) =>
                          setWeightMap((prev) => ({
                            ...prev,
                            [person.userId]: Number(e.target.value),
                          }))
                        }
                        className="w-20 rounded-lg border border-white/15 bg-[#0B1424] px-2 py-1 text-right text-xs text-[#F5EFE6]"
                      />
                    ) : (
                      <span>{person.weight}x</span>
                    )}
                  </td>
                  <td className="py-3 text-right font-mono tabular-nums text-[#F5EFE6]/80">
                    {person.sharePercent}%
                  </td>
                  <td className="py-3 text-right font-mono font-semibold text-[#E8963A] tabular-nums">
                    {formatCentsExact(person.shareCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
