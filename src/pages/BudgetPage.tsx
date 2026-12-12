import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { BudgetPanel } from '../components/trip/BudgetPanel';
import { api, extractApiError } from '../services/api';
import { BudgetSummary, Trip } from '../types/trip';

export default function BudgetPage() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [tripDetail, setTripDetail] = useState<Trip | null>(null);
  const [budget, setBudget] = useState<BudgetSummary | null>(null);
  const [myTripRole, setMyTripRole] = useState<string>('Planner');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/trips')
      .then((res) => {
        const list = res.data?.data?.trips || [];
        setTrips(list);
        if (list.length > 0) setSelectedTripId(list[0]._id);
      })
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedTripId) return;
    api
      .get(`/trips/${selectedTripId}`)
      .then((res) => {
        setTripDetail(res.data.data.trip);
        setBudget(res.data.data.budget);
        setMyTripRole(res.data.data.myTripRole);
      })
      .catch((err) => setError(extractApiError(err)));
  }, [selectedTripId]);

  const handleUpdateSplit = async (
    splitMode: 'equal' | 'weighted',
    weights: Array<{ userId: string; weight: number }>
  ) => {
    if (!selectedTripId) return;
    const res = await api.put(`/trips/${selectedTripId}/budget/weights`, { splitMode, weights });
    setTripDetail(res.data.data.trip);
    setBudget(res.data.data.budget);
  };

  return (
    <AppShell
      title="Group Budget Engine"
      subtitle="Deterministic minor-currency calculations, equal or weighted splits, and daily spending charts."
      background="budgetAndRecs"
      backTo="/dashboard"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Group Budget' }]}
    >
      {error && (
        <div className="mb-6 rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl border border-white/10 bg-[#101E36]/70" />
      ) : trips.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-10 text-center">
          <p className="text-base font-semibold text-[#F5EFE6]">No trip budgets to calculate yet</p>
          <p className="mt-1 text-sm text-[#F5EFE6]/70">
            Create or join a trip room to track group expenses and traveler splits.
          </p>
          <Link
            to="/trips/new"
            className="mt-4 inline-block rounded-xl bg-[#E8963A] px-5 py-2.5 text-xs font-semibold text-[#0B1424]"
          >
            Create Trip
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#101E36]/85 p-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-[#F5EFE6]/75">Select Trip Room:</label>
              <select
                value={selectedTripId}
                onChange={(e) => setSelectedTripId(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#0B1424] px-3.5 py-2 text-sm text-[#F5EFE6]"
              >
                {trips.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name} ({t.destination})
                  </option>
                ))}
              </select>
            </div>
            {tripDetail && (
              <Link
                to={`/trips/${tripDetail._id}`}
                className="rounded-xl bg-[#1D6FA5] px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600"
              >
                Open Trip Room
              </Link>
            )}
          </div>

          {tripDetail && budget && (
            <BudgetPanel
              trip={tripDetail}
              budget={budget}
              myTripRole={myTripRole}
              onUpdateSplit={handleUpdateSplit}
            />
          )}
        </div>
      )}
    </AppShell>
  );
}
