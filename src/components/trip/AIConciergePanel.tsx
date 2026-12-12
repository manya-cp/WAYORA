import React, { useState } from 'react';
import { Clock, MapPin, Plus, Search, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { api, extractApiError } from '../../services/api';
import { Venue } from '../../types/trip';
import { formatCents } from '../../utils/format';

interface ConciergeResponse {
  answer: string;
  appliedConstraints: {
    destination: string | null;
    category: string | null;
    maxBudgetCents: number | null;
    dietaryRequirements: string[];
    startTime: string | null;
    endTime: string | null;
    travelBufferMinutes: number;
    radiusKm: number;
    anchorTitle: string | null;
  };
  recommendations: Venue[];
  rejections: Record<string, number>;
  transitInfo: Array<{
    mode: string;
    route: string;
    durationMinutes: number;
    estimatedCostCents: number;
    notes: string;
  }>;
  weatherInfo: {
    season: string;
    avgHighC: number;
    avgLowC: number;
    rainProbabilityPercent: number;
    advisory: string;
  } | null;
  aiEngine: string;
  latencyMs: number;
}

const EXAMPLE_PROMPTS = [
  'Suggest a vegetarian dinner place near our 5 PM tour under $25 per person.',
  'Find a vegan gluten-free meal in Kyoto under $20 around 18:00.',
  'Recommend a cultural tea or temple attraction under $45.',
];

export function AIConciergePanel({
  tripId,
  travelerCount,
  canEdit,
  onPinVenue,
}: {
  tripId: string;
  travelerCount: number;
  canEdit: boolean;
  onPinVenue: (venue: Venue, startTime?: string, endTime?: string) => Promise<void>;
}) {
  const [question, setQuestion] = useState(EXAMPLE_PROMPTS[0]);
  const [maxBudgetDollars, setMaxBudgetDollars] = useState('');
  const [radiusKm, setRadiusKm] = useState('2');
  const [bufferMins, setBufferMins] = useState('30');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConciergeResponse | null>(null);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const constraints: Record<string, unknown> = {
        radiusKm: Number(radiusKm) || 2,
        travelBufferMinutes: Number(bufferMins) || 30,
      };
      if (maxBudgetDollars !== '') {
        constraints.maxBudgetCents = Math.round(Number(maxBudgetDollars) * 100);
      }
      const res = await api.post(`/trips/${tripId}/ai/concierge`, {
        question: question.trim(),
        constraints,
      });
      setResult(res.data?.data || null);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-6 backdrop-blur-xl">
        <div className="flex items-start gap-3 mb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8963A]/20 text-[#E8963A]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-xl font-semibold text-[#F5EFE6]">
              AI Travel Concierge
            </h3>
            <p className="text-xs text-[#F5EFE6]/70">
              Retrieval-grounded against the authored venue dataset with strict budget, dietary,
              operating-hour buffer, and proximity constraints.
            </p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {EXAMPLE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => setQuestion(prompt)}
              className="rounded-lg border border-white/10 bg-[#0B1424]/70 px-3 py-1.5 text-left text-xs text-[#F5EFE6]/80 hover:border-[#38BDF8]/50 hover:text-white transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={handleAsk} className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-[#F5EFE6]/45" />
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about dining, tours, transit, or budget-constrained options..."
                className="w-full rounded-xl border border-white/15 bg-[#0B1424]/85 pl-10 pr-4 py-3 text-sm text-[#F5EFE6] placeholder:text-[#F5EFE6]/40 focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-[#E8963A] px-6 py-3 text-sm font-semibold text-[#0B1424] hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap"
            >
              {loading ? 'Analyzing...' : 'Ask Concierge'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[#F5EFE6]/65 mb-1">Override Max $/Person (optional)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={maxBudgetDollars}
                onChange={(e) => setMaxBudgetDollars(e.target.value)}
                placeholder="Auto-parsed from prompt"
                className="w-full rounded-lg border border-white/15 bg-[#0B1424]/70 px-3 py-2 font-mono text-[#F5EFE6]"
              />
            </div>
            <div>
              <label className="block text-[#F5EFE6]/65 mb-1">Proximity Radius (km)</label>
              <input
                type="number"
                min="0.5"
                max="25"
                step="0.5"
                value={radiusKm}
                onChange={(e) => setRadiusKm(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#0B1424]/70 px-3 py-2 font-mono text-[#F5EFE6]"
              />
            </div>
            <div>
              <label className="block text-[#F5EFE6]/65 mb-1">Travel Buffer (minutes)</label>
              <input
                type="number"
                min="0"
                max="120"
                step="5"
                value={bufferMins}
                onChange={(e) => setBufferMins(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#0B1424]/70 px-3 py-2 font-mono text-[#F5EFE6]"
              />
            </div>
          </div>
        </form>

        {error && (
          <div className="mt-4 rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}
      </div>

      {result && (
        <div className="space-y-5">
          {/* Grounded Narrative & Applied Hard Constraints */}
          <div className="rounded-2xl border border-[#38BDF8]/30 bg-[#101E36]/90 p-6 backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#38BDF8]">
                <ShieldCheck className="h-4 w-4" />
                <span>Grounded Recommendation Summary</span>
              </div>
              <span className="font-mono text-[11px] text-[#F5EFE6]/55">
                {result.aiEngine} · {result.latencyMs} ms
              </span>
            </div>

            <p className="text-sm leading-relaxed text-[#F5EFE6]">{result.answer}</p>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/10 pt-3 text-xs text-[#F5EFE6]/70">
              <span>
                Budget:{' '}
                {result.appliedConstraints.maxBudgetCents !== null
                  ? `<= ${formatCents(result.appliedConstraints.maxBudgetCents)}/pp`
                  : 'Any'}
              </span>
              <span>·</span>
              <span>
                Dietary:{' '}
                {result.appliedConstraints.dietaryRequirements.length > 0
                  ? result.appliedConstraints.dietaryRequirements.join(', ')
                  : 'None'}
              </span>
              <span>·</span>
              <span>
                Window:{' '}
                {result.appliedConstraints.startTime
                  ? `${result.appliedConstraints.startTime}–${result.appliedConstraints.endTime} (+${result.appliedConstraints.travelBufferMinutes}m buffer)`
                  : 'Flexible'}
              </span>
              {result.appliedConstraints.anchorTitle && (
                <>
                  <span>·</span>
                  <span>
                    Anchor: {result.appliedConstraints.anchorTitle} (&le;{result.appliedConstraints.radiusKm} km)
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Ranked Verified Candidates */}
          {result.recommendations.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {result.recommendations.map((v, idx) => (
                <div
                  key={v._id}
                  className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#101E36]/85 p-5 backdrop-blur-xl"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#E8963A]">
                          #{idx + 1} · {v.venueCode} · {v.category}
                        </p>
                        <h4 className="mt-0.5 text-base font-semibold text-[#F5EFE6]">{v.name}</h4>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#E8963A] tabular-nums">
                        {formatCents(v.pricePerPersonCents)}/pp
                      </span>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-[#F5EFE6]/75">{v.description}</p>

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#F5EFE6]/70">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="h-3.5 w-3.5 text-[#38BDF8]" />
                        {v.openingTime}–{v.closingTime}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Star className="h-3.5 w-3.5 text-amber-400" />
                        {v.rating}
                      </span>
                      {v.distanceKm !== null && v.distanceKm !== undefined && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                          {v.distanceKm.toFixed(2)} km away
                        </span>
                      )}
                    </div>

                    {v.dietaryTags.length > 0 && (
                      <p className="mt-2 text-[11px] text-emerald-300">
                        Dietary: {v.dietaryTags.join(', ')}
                      </p>
                    )}

                    {v.scoreBreakdown && (
                      <p className="mt-2 font-mono text-[11px] text-[#F5EFE6]/55">
                        Score {(v.score! * 100).toFixed(0)}/100 (Prox {(v.scoreBreakdown.proximity * 40).toFixed(0)} + Qual {(v.scoreBreakdown.quality * 30).toFixed(0)} + Budget {(v.scoreBreakdown.budgetHeadroom * 30).toFixed(0)})
                      </p>
                    )}
                  </div>

                  {canEdit && (
                    <div className="mt-4 border-t border-white/10 pt-3 flex items-center justify-between">
                      <span className="font-mono text-[11px] text-[#F5EFE6]/60">
                        Group est. ({travelerCount}x): {formatCents(v.pricePerPersonCents * Math.max(1, travelerCount))}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onPinVenue(
                            v,
                            result.appliedConstraints.startTime || '18:30',
                            result.appliedConstraints.endTime || '20:00'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D6FA5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Pin to Itinerary</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-5 text-xs text-amber-100">
              Filtered out {result.rejections.budget || 0} by budget,{' '}
              {result.rejections.dietary || 0} by dietary tags,{' '}
              {result.rejections.operatingHours || 0} by operating hours/buffer, and{' '}
              {result.rejections.proximity || 0} by proximity radius.
            </div>
          )}

          {/* Transit & Weather Reference */}
          {(result.weatherInfo || result.transitInfo.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {result.weatherInfo && (
                <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-5">
                  <h4 className="text-sm font-semibold text-[#F5EFE6]">Destination Weather</h4>
                  <p className="mt-1 text-xs text-[#E8963A]">
                    {result.weatherInfo.season} · High {result.weatherInfo.avgHighC}°C / Low{' '}
                    {result.weatherInfo.avgLowC}°C · {result.weatherInfo.rainProbabilityPercent}% rain
                  </p>
                  <p className="mt-2 text-xs text-[#F5EFE6]/75">{result.weatherInfo.advisory}</p>
                </div>
              )}

              {result.transitInfo.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-5">
                  <h4 className="text-sm font-semibold text-[#F5EFE6]">Verified Transit Corridors</h4>
                  <ul className="mt-2 space-y-2 text-xs text-[#F5EFE6]/75">
                    {result.transitInfo.map((t, i) => (
                      <li key={i}>
                        <span className="font-semibold text-[#F5EFE6]">{t.mode}</span> ({t.route}, ~
                        {t.durationMinutes} min, {formatCents(t.estimatedCostCents)})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
