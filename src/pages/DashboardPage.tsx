import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  MapPin,
  PlusCircle,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../services/api';
import { formatCents, formatDateRange } from '../utils/format';

interface TripSummary {
  _id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  totalBudgetCents: number;
  totalPlannedCents: number;
  maxTravelers: number;
  members: Array<{ user: { _id: string; name: string } | string; role: string }>;
  status: string;
  itemCount: number;
  inviteCode: string;
}

interface RecommendationItem {
  venue: {
    _id: string;
    venueCode: string;
    name: string;
    destination: string;
    category: string;
    pricePerPersonCents: number;
    rating: number;
    neighborhood: string;
  };
  score: number;
  reasons: string[];
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [trips, setTrips] = useState<TripSummary[]>([]);
  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      try {
        const [tripsRes, recsRes] = await Promise.all([
          api.get('/trips'),
          api.get('/recommendations?limit=4'),
        ]);
        if (!active) return;
        setTrips(tripsRes.data?.data?.trips || []);
        setRecs(recsRes.data?.data?.recommendations || []);
      } catch (err) {
        if (active) setError(extractApiError(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const totalBudgetSum = trips.reduce((s, t) => s + (t.totalBudgetCents || 0), 0);
  const totalPlannedSum = trips.reduce((s, t) => s + (t.totalPlannedCents || 0), 0);
  const totalActivities = trips.reduce((s, t) => s + (t.itemCount || 0), 0);

  return (
    <AppShell
      title={`Welcome, ${user?.name || 'Traveler'}`}
      subtitle={`${user?.role} workspace · ${user?.preferences?.dietaryTags?.length ? user.preferences.dietaryTags.join(', ') : 'All dietary profiles'}`}
      background="dashboard"
      backTo="/"
      breadcrumbs={[{ label: 'Dashboard' }]}
      headerActions={
        <>
          <Link
            to="/join"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-[#F5EFE6] hover:bg-white/15 transition-colors whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4" />
            <span>Join Trip</span>
          </Link>
          {user?.role !== 'Viewer' && (
            <Link
              to="/trips/new"
              className="inline-flex items-center gap-2 rounded-xl bg-[#E8963A] px-4 py-2 text-xs font-semibold text-[#0B1424] hover:bg-amber-400 transition-colors whitespace-nowrap"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Create Trip</span>
            </Link>
          )}
        </>
      }
    >
      {error && (
        <div className="mb-6 rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-5 backdrop-blur-xl">
          <p className="text-xs text-[#F5EFE6]/60">Active Trips</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#F5EFE6] tabular-nums">
            {loading ? '—' : trips.length}
          </p>
          <p className="mt-1 text-xs text-[#F5EFE6]/55">Synced in MongoDB</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-5 backdrop-blur-xl">
          <p className="text-xs text-[#F5EFE6]/60">Scheduled Activities</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#F5EFE6] tabular-nums">
            {loading ? '—' : totalActivities}
          </p>
          <p className="mt-1 text-xs text-[#F5EFE6]/55">Across all canvases</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-5 backdrop-blur-xl">
          <p className="text-xs text-[#F5EFE6]/60">Group Budgets</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#F5EFE6] tabular-nums">
            {loading ? '—' : formatCents(totalBudgetSum)}
          </p>
          <p className="mt-1 text-xs text-[#F5EFE6]/55">
            {formatCents(totalPlannedSum)} planned
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-5 backdrop-blur-xl">
          <p className="text-xs text-[#F5EFE6]/60">Personal Budget Ceiling</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#E8963A] tabular-nums">
            {formatCents(user?.preferences?.budgetCeilingCents ?? 250000)}
          </p>
          <Link to="/settings" className="mt-1 inline-block text-xs text-[#38BDF8] hover:underline">
            Update preferences
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Trips Column */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-[#F5EFE6]">
              Your Trip Rooms
            </h2>
            <Link to="/trips" className="text-xs font-medium text-[#38BDF8] hover:underline">
              View all trips
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-32 animate-pulse rounded-2xl border border-white/10 bg-[#101E36]/60"
                />
              ))}
            </div>
          ) : trips.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-8 text-center backdrop-blur-xl">
              <MapPin className="mx-auto h-8 w-8 text-[#E8963A]" />
              <h3 className="mt-3 text-lg font-semibold text-[#F5EFE6]">No trips planned yet</h3>
              <p className="mt-1.5 text-sm text-[#F5EFE6]/70 max-w-md mx-auto">
                Create a collaborative Trip Room for Kyoto or the Amalfi Coast, or join an existing
                group using an invitation code.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {user?.role !== 'Viewer' && (
                  <Link
                    to="/trips/new"
                    className="rounded-xl bg-[#E8963A] px-5 py-2.5 text-xs font-semibold text-[#0B1424] hover:bg-amber-400"
                  >
                    Create Your First Trip
                  </Link>
                )}
                <Link
                  to="/join"
                  className="rounded-xl border border-white/15 px-5 py-2.5 text-xs font-semibold text-[#F5EFE6] hover:bg-white/10"
                >
                  Enter Invite Code
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {trips.slice(0, 4).map((trip) => (
                <div
                  key={trip._id}
                  className="rounded-2xl border border-white/10 bg-[#101E36]/82 p-5 backdrop-blur-xl hover:border-white/25 transition-colors"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#E8963A]">
                        {trip.destination} · {trip.status}
                      </p>
                      <h3 className="mt-1 font-display text-xl font-semibold text-[#F5EFE6]">
                        {trip.name}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#F5EFE6]/70">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {formatDateRange(trip.startDate, trip.endDate)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5" />
                          {trip.members.length}/{trip.maxTravelers} travelers
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                          <Wallet className="h-3.5 w-3.5" />
                          {formatCents(trip.totalPlannedCents)} / {formatCents(trip.totalBudgetCents)}
                        </span>
                      </div>
                    </div>

                    <Link
                      to={`/trips/${trip._id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D6FA5] px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Open Trip Room</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Personalized Recommendations Rail */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-[#F5EFE6]">
              For Your Profile
            </h2>
            <Link to="/recommendations" className="text-xs font-medium text-[#38BDF8] hover:underline">
              Explore all
            </Link>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#101E36]/82 p-5 backdrop-blur-xl space-y-4">
            {recs.length === 0 && !loading ? (
              <p className="text-sm text-[#F5EFE6]/70">
                No personalized recommendations available yet.
              </p>
            ) : (
              recs.map((rec) => (
                <div
                  key={rec.venue._id}
                  className="border-b border-white/10 pb-4 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#F5EFE6]/60">
                        {rec.venue.destination} · {rec.venue.category}
                      </p>
                      <h4 className="mt-0.5 text-sm font-semibold text-[#F5EFE6]">
                        {rec.venue.name}
                      </h4>
                      <p className="mt-1 text-xs text-[#38BDF8]">
                        {rec.reasons.join(' · ')}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#E8963A] tabular-nums shrink-0">
                      {formatCents(rec.venue.pricePerPersonCents)}
                    </span>
                  </div>
                </div>
              ))
            )}
            <Link
              to="/recommendations"
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 py-2.5 text-xs font-medium text-[#F5EFE6] hover:bg-white/10 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#E8963A]" />
              <span>Open Recommendation Engine</span>
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
