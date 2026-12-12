import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, MapPin, Users, Wallet } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { api, extractApiError } from '../services/api';

const PRESET_DESTINATIONS = [
  'Kyoto, Japan',
  'Amalfi Coast, Italy',
  'Tokyo, Japan',
  'Zermatt, Switzerland',
  'Bergen, Norway',
];

export default function CreateTripPage() {
  const navigate = useNavigate();

  const today = new Date();
  const nextMonth = new Date(today.getTime() + 14 * 86400000);
  const endDefault = new Date(nextMonth.getTime() + 3 * 86400000);
  const toIsoDate = (d: Date) => d.toISOString().split('T')[0];

  const [name, setName] = useState('');
  const [destination, setDestination] = useState('Kyoto, Japan');
  const [startDate, setStartDate] = useState(toIsoDate(nextMonth));
  const [endDate, setEndDate] = useState(toIsoDate(endDefault));
  const [totalBudgetDollars, setTotalBudgetDollars] = useState('2400');
  const [maxTravelers, setMaxTravelers] = useState('6');
  const [splitMode, setSplitMode] = useState<'equal' | 'weighted'>('equal');
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Trip name must be at least 2 characters.');
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      setError('End date must be on or after the start date.');
      return;
    }
    const budgetNum = Number(totalBudgetDollars);
    if (Number.isNaN(budgetNum) || budgetNum < 0) {
      setError('Please enter a valid non-negative group budget.');
      return;
    }
    const travelersNum = Number(maxTravelers);
    if (Number.isNaN(travelersNum) || travelersNum < 1 || travelersNum > 50) {
      setError('Number of travelers must be between 1 and 50.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/trips', {
        name: name.trim(),
        destination: destination.trim(),
        startDate,
        endDate,
        totalBudgetCents: Math.round(budgetNum * 100),
        maxTravelers: Math.round(travelersNum),
        splitMode,
        description: description.trim(),
      });
      const createdId = res.data?.data?.trip?._id;
      navigate(`/trips/${createdId}`);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Create a New Trip"
      subtitle="Configure dates, group budget ceiling, and invite your travel crew into a live Trip Room."
      background="dashboard"
      backTo="/dashboard"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Create Trip' }]}
    >
      <div className="mx-auto max-w-3xl rounded-2xl border border-white/15 bg-[#101E36]/85 p-6 sm:p-8 backdrop-blur-xl">
        {error && (
          <div className="mb-6 rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                Trip Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Autumn Kyoto & Uji Expedition"
                className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 px-4 py-2.5 text-sm text-[#F5EFE6] placeholder:text-[#F5EFE6]/35 focus:border-[#38BDF8] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                Destination
              </label>
              <div className="relative">
                <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#E8963A]" />
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Kyoto, Japan"
                  className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 pl-10 pr-4 py-2.5 text-sm text-[#F5EFE6] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {PRESET_DESTINATIONS.map((dest) => (
                  <button
                    key={dest}
                    type="button"
                    onClick={() => setDestination(dest)}
                    className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                      destination === dest
                        ? 'border-[#E8963A] bg-[#E8963A]/20 text-[#F5EFE6]'
                        : 'border-white/10 bg-white/5 text-[#F5EFE6]/70 hover:bg-white/10'
                    }`}
                  >
                    {dest}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                Start Date
              </label>
              <div className="relative">
                <CalendarDays className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#F5EFE6]/50" />
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 pl-10 pr-3.5 py-2.5 text-sm text-[#F5EFE6] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                End Date
              </label>
              <div className="relative">
                <CalendarDays className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#F5EFE6]/50" />
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 pl-10 pr-3.5 py-2.5 text-sm text-[#F5EFE6] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                Total Group Budget (USD)
              </label>
              <div className="relative">
                <Wallet className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#F5EFE6]/50" />
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={totalBudgetDollars}
                  onChange={(e) => setTotalBudgetDollars(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 pl-10 pr-3.5 py-2.5 font-mono text-sm text-[#F5EFE6] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                Number of Travelers (1–50)
              </label>
              <div className="relative">
                <Users className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#F5EFE6]/50" />
                <input
                  type="number"
                  min="1"
                  max="50"
                  required
                  value={maxTravelers}
                  onChange={(e) => setMaxTravelers(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 pl-10 pr-3.5 py-2.5 font-mono text-sm text-[#F5EFE6] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                Default Budget Split Mode
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSplitMode('equal')}
                  className={`rounded-xl border px-4 py-3 text-left text-xs transition-colors ${
                    splitMode === 'equal'
                      ? 'border-[#E8963A] bg-[#E8963A]/15 text-[#F5EFE6]'
                      : 'border-white/15 bg-[#0B1424]/60 text-[#F5EFE6]/70'
                  }`}
                >
                  <p className="font-semibold">Equal Split</p>
                  <p className="mt-0.5 text-[#F5EFE6]/60">Divides costs evenly to the exact cent</p>
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('weighted')}
                  className={`rounded-xl border px-4 py-3 text-left text-xs transition-colors ${
                    splitMode === 'weighted'
                      ? 'border-[#E8963A] bg-[#E8963A]/15 text-[#F5EFE6]'
                      : 'border-white/15 bg-[#0B1424]/60 text-[#F5EFE6]/70'
                  }`}
                >
                  <p className="font-semibold">Weighted Split</p>
                  <p className="mt-0.5 text-[#F5EFE6]/60">Custom weights per traveler or couple</p>
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                Trip Brief & Notes
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Share priorities, pace, dietary notes, or arrival times for your group..."
                className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 px-4 py-2.5 text-sm text-[#F5EFE6] placeholder:text-[#F5EFE6]/35 focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-[#F5EFE6]/80 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#E8963A] px-6 py-2.5 text-sm font-semibold text-[#0B1424] hover:bg-amber-400 disabled:opacity-60"
            >
              {submitting ? 'Creating Trip Room...' : 'Create Trip & Open Room'}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
