import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, UserPlus } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { api, extractApiError } from '../services/api';

export default function JoinTripPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [inviteCode, setInviteCode] = useState(searchParams.get('code') || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get('code');
    if (code) setInviteCode(code.toUpperCase());
  }, [searchParams]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = inviteCode.trim().toUpperCase();
    if (!cleaned) {
      setError('Please enter a trip invitation code.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/trips/join', { inviteCode: cleaned });
      const tripId = res.data?.data?.trip?._id;
      navigate(`/trips/${tripId}`);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Join a Trip Room"
      subtitle="Enter a shareable WAYORA invite code to receive the live itinerary board and group budget."
      background="budgetAndRecs"
      backTo="/dashboard"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Join Trip' }]}
    >
      <div className="mx-auto max-w-lg rounded-2xl border border-white/15 bg-[#101E36]/85 p-7 sm:p-8 backdrop-blur-xl">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1D6FA5]/25 text-[#38BDF8]">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F5EFE6]">
              Redeem Invitation Code
            </h2>
            <p className="text-xs text-[#F5EFE6]/65">
              Room capacity and role permissions are validated automatically.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleJoin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
              Invitation Code
            </label>
            <div className="relative">
              <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#E8963A]" />
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="WY-A1B2C3"
                className="w-full rounded-xl border border-white/15 bg-[#0B1424]/85 pl-10 pr-4 py-3 font-mono text-sm uppercase tracking-wider text-[#F5EFE6] placeholder:text-[#F5EFE6]/35 focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#E8963A] py-3 text-sm font-semibold text-[#0B1424] hover:bg-amber-400 disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Validating Invitation...' : 'Join Trip Room'}
          </button>
        </form>
      </div>
    </AppShell>
  );
}
