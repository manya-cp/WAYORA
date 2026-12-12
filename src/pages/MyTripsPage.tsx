import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  PlusCircle,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../services/api';
import { formatCents, formatDateRange } from '../utils/format';

interface TripRecord {
  _id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  totalBudgetCents: number;
  totalPlannedCents: number;
  maxTravelers: number;
  members: Array<{ user: { _id: string; name: string } | string; role: string }>;
  owner: { _id: string; name: string } | string;
  status: string;
  inviteCode: string;
  itemCount: number;
}

export default function MyTripsPage() {
  const { user } = useAuth();
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'planning' | 'active' | 'completed'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tripToDelete, setTripToDelete] = useState<TripRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadTrips = async () => {
    setLoading(true);
    try {
      const res = await api.get('/trips');
      setTrips(res.data?.data?.trips || []);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrips();
  }, []);

  const handleDeleteTrip = async () => {
    if (!tripToDelete) return;
    setDeleting(true);
    try {
      await api.delete(`/trips/${tripToDelete._id}`);
      setTrips((prev) => prev.filter((t) => t._id !== tripToDelete._id));
      setTripToDelete(null);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setDeleting(false);
    }
  };

  const filtered = trips.filter((t) => {
    const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q || t.name.toLowerCase().includes(q) || t.destination.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <AppShell
      title="My Trips"
      subtitle="Open any shared Trip Room or create a new collaborative canvas."
      background="dashboard"
      backTo="/dashboard"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'My Trips' }]}
      headerActions={
        <>
          <Link
            to="/join"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-[#F5EFE6] hover:bg-white/15"
          >
            <UserPlus className="h-4 w-4" />
            <span>Join Trip</span>
          </Link>
          {user?.role !== 'Viewer' && (
            <Link
              to="/trips/new"
              className="inline-flex items-center gap-2 rounded-xl bg-[#E8963A] px-4 py-2 text-xs font-semibold text-[#0B1424] hover:bg-amber-400"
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

      {/* Search & Filter Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#101E36]/80 p-4 backdrop-blur-xl">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#F5EFE6]/50" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by trip name or destination..."
            className="w-full rounded-xl border border-white/15 bg-[#0B1424]/75 pl-10 pr-4 py-2 text-sm text-[#F5EFE6] placeholder:text-[#F5EFE6]/40 focus:border-[#38BDF8] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-[#0B1424]/75 p-1">
          {(['all', 'planning', 'active', 'completed'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                statusFilter === s
                  ? 'bg-[#1D6FA5] text-white'
                  : 'text-[#F5EFE6]/70 hover:text-white'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl border border-white/10 bg-[#101E36]/60" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-10 text-center backdrop-blur-xl">
          <p className="text-base font-semibold text-[#F5EFE6]">No matching trips found</p>
          <p className="mt-1 text-sm text-[#F5EFE6]/70">
            Adjust your filter or create a new trip room to begin planning.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((trip) => {
            const ownerId = typeof trip.owner === 'string' ? trip.owner : trip.owner?._id;
            const canDelete = user?.role === 'Admin' || ownerId === user?.id;

            return (
              <div
                key={trip._id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#101E36]/82 p-6 backdrop-blur-xl"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#E8963A]">
                        {trip.destination} · {trip.status}
                      </p>
                      <h3 className="mt-1 font-display text-xl font-semibold text-[#F5EFE6]">
                        {trip.name}
                      </h3>
                    </div>
                    <span className="font-mono text-xs text-[#F5EFE6]/65">
                      {trip.inviteCode}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-xs text-[#F5EFE6]/75">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-[#38BDF8]" />
                      <span>{formatDateRange(trip.startDate, trip.endDate)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-[#E8963A]" />
                      <span>
                        {trip.members.length} / {trip.maxTravelers} travelers
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <Wallet className="h-4 w-4 text-emerald-400" />
                      <span>Budget: {formatCents(trip.totalBudgetCents)}</span>
                    </div>
                    <div className="font-mono tabular-nums text-[#F5EFE6]/70">
                      {trip.itemCount} itinerary items
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                  {canDelete ? (
                    <button
                      type="button"
                      onClick={() => setTripToDelete(trip)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/25 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/15 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  ) : (
                    <span className="text-xs text-[#F5EFE6]/50">Shared participant</span>
                  )}

                  <Link
                    to={`/trips/${trip._id}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#1D6FA5] px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600 transition-colors"
                  >
                    <span>Open Trip Room</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(tripToDelete)}
        title="Delete Trip Room?"
        description={`This will permanently delete "${tripToDelete?.name}" along with all itinerary cards, chat messages, and group votes.`}
        confirmLabel="Delete Trip"
        loading={deleting}
        onCancel={() => setTripToDelete(null)}
        onConfirm={handleDeleteTrip}
      />
    </AppShell>
  );
}
