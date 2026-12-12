import React, { useEffect, useState } from 'react';
import { Bookmark, Check, Clock, MapPin, Sparkles, Star } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { api, extractApiError } from '../services/api';
import { Venue } from '../types/trip';
import { formatCents } from '../utils/format';

interface RankedRec {
  venue: Venue;
  score: number;
  breakdown: { contentScore: number; collabScore: number; communitySignals: number };
  reasons: string[];
}

interface PrecisionEval {
  k: number;
  hits: number;
  precisionAtK: number;
  recommendedCodes: string[];
  relevantCodes: string[];
}

export default function RecommendationsPage() {
  const [recs, setRecs] = useState<RankedRec[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dietaryFilter, setDietaryFilter] = useState<string>('');
  const [evalResult, setEvalResult] = useState<PrecisionEval | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [recsRes, venuesRes, evalRes] = await Promise.all([
        api.get('/recommendations?limit=8'),
        api.get('/venues', {
          params: {
            ...(categoryFilter !== 'all' ? { category: categoryFilter } : {}),
            ...(dietaryFilter ? { dietary: dietaryFilter } : {}),
          },
        }),
        api.get('/recommendations/evaluate'),
      ]);
      setRecs(recsRes.data?.data?.recommendations || []);
      setVenues(venuesRes.data?.data?.venues || []);
      setEvalResult(evalRes.data?.data?.evaluation || null);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [categoryFilter, dietaryFilter]);

  const trackInteraction = async (venueId: string, interactionType: 'view' | 'save') => {
    try {
      await api.post('/recommendations/interactions', { venueId, interactionType });
      if (interactionType === 'save') {
        setSavedIds((prev) => new Set(prev).add(venueId));
      }
      // Refresh ranked rail so collaborative + affinity updates immediately
      const recsRes = await api.get('/recommendations?limit=8');
      setRecs(recsRes.data?.data?.recommendations || []);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <AppShell
      title="Personalized Recommendations"
      subtitle="Hybrid content-based and collaborative filtering ranked from real user interactions."
      background="budgetAndRecs"
      backTo="/dashboard"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Recommendations' }]}
    >
      {error && (
        <div className="mb-6 rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Offline Precision@5 Benchmark Card */}
      {evalResult && (
        <div className="mb-6 rounded-2xl border border-[#38BDF8]/25 bg-[#101E36]/85 p-5 backdrop-blur-xl flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#38BDF8]">
              Offline Recommendation Benchmark (Precision@{evalResult.k})
            </p>
            <p className="mt-1 text-sm text-[#F5EFE6]/85">
              Measured Precision@{evalResult.k}:{' '}
              <span className="font-mono font-semibold text-[#E8963A]">
                {evalResult.precisionAtK.toFixed(2)}
              </span>{' '}
              ({evalResult.hits}/{evalResult.k} relevant venues matched for Kyoto vegetarian budget profile)
            </p>
          </div>
          <p className="font-mono text-xs text-[#F5EFE6]/60">
            Top-{evalResult.k}: {evalResult.recommendedCodes.join(', ')}
          </p>
        </div>
      )}

      {/* Personalized Ranked Rail */}
      <section className="mb-10">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="h-5 w-5 text-[#E8963A]" />
          <h2 className="font-display text-xl font-semibold text-[#F5EFE6]">
            Ranked For You
          </h2>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-2xl border border-white/10 bg-[#101E36]/60" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {recs.slice(0, 4).map((r) => {
              const isSaved = savedIds.has(r.venue._id);
              return (
                <div
                  key={r.venue._id}
                  onClick={() => trackInteraction(r.venue._id, 'view')}
                  className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#101E36]/85 p-5 cursor-pointer hover:border-[#38BDF8]/40 transition-colors"
                >
                  <div>
                    <p className="text-xs text-[#E8963A]">
                      {r.venue.destination} · {r.venue.category}
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-[#F5EFE6]">{r.venue.name}</h3>
                    <p className="mt-1.5 text-xs text-[#38BDF8]">{r.reasons.join(' · ')}</p>
                    <p className="mt-2 font-mono text-xs text-[#F5EFE6]/65 tabular-nums">
                      Score {(r.score * 100).toFixed(0)} · {formatCents(r.venue.pricePerPersonCents)}/pp
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      trackInteraction(r.venue._id, 'save');
                    }}
                    className={`mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors ${
                      isSaved
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/15 bg-white/5 text-[#F5EFE6] hover:bg-white/15'
                    }`}
                  >
                    {isSaved ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                    <span>{isSaved ? 'Saved' : 'Save Venue'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Full Authored Venue Explorer */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <h2 className="font-display text-xl font-semibold text-[#F5EFE6]">
            Verified Destination Catalog ({venues.length})
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#0B1424]/85 px-3 py-2 text-xs text-[#F5EFE6]"
            >
              <option value="all">All Categories</option>
              <option value="restaurant">Restaurants</option>
              <option value="activity">Activities</option>
              <option value="attraction">Attractions</option>
              <option value="lodging">Lodging</option>
            </select>

            <select
              value={dietaryFilter}
              onChange={(e) => setDietaryFilter(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#0B1424]/85 px-3 py-2 text-xs text-[#F5EFE6]"
            >
              <option value="">Any Dietary</option>
              <option value="vegetarian">Vegetarian</option>
              <option value="vegan">Vegan</option>
              <option value="gluten-free">Gluten-Free</option>
              <option value="halal">Halal</option>
              <option value="pescatarian">Pescatarian</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {venues.map((v) => (
            <div
              key={v._id}
              className="rounded-2xl border border-white/10 bg-[#101E36]/82 p-5 backdrop-blur-xl flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#E8963A]">
                      {v.venueCode} · {v.destination}
                    </p>
                    <h4 className="mt-0.5 text-base font-semibold text-[#F5EFE6]">{v.name}</h4>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#E8963A] tabular-nums">
                    {formatCents(v.pricePerPersonCents)}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#F5EFE6]/75">{v.description}</p>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#F5EFE6]/65">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Clock className="h-3.5 w-3.5 text-[#38BDF8]" />
                    {v.openingTime}–{v.closingTime}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Star className="h-3.5 w-3.5 text-amber-400" />
                    {v.rating}
                  </span>
                  {v.neighborhood && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#E8963A]" />
                      {v.neighborhood}
                    </span>
                  )}
                </div>
                {v.dietaryTags.length > 0 && (
                  <p className="mt-2 text-[11px] text-emerald-300">
                    Dietary: {v.dietaryTags.join(', ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => trackInteraction(v._id, 'save')}
                className="mt-4 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-medium text-[#F5EFE6] hover:bg-white/15"
              >
                {savedIds.has(v._id) ? 'Saved to Profile' : 'Save & Record Preference'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
