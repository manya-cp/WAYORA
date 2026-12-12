import React, { useState } from 'react';
import { CheckCircle2, Clock, Plus, Vote as VoteIcon, X } from 'lucide-react';
import { VoteSession } from '../../types/trip';
import { formatCents } from '../../utils/format';

interface VotingPanelProps {
  votes: VoteSession[];
  dayCount: number;
  myUserId: string;
  myTripRole: string;
  onOpenVote: (payload: {
    slotLabel: string;
    day: number;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    options: Array<{ title: string; description: string; category: string; costCents: number }>;
  }) => Promise<void>;
  onCastVote: (voteId: string, optionId: string) => Promise<void>;
  onResolveVote: (voteId: string) => Promise<void>;
}

export function VotingPanel({
  votes,
  dayCount,
  myUserId,
  myTripRole,
  onOpenVote,
  onCastVote,
  onResolveVote,
}: VotingPanelProps) {
  const isLeaderOrAdmin = myTripRole === 'Leader' || myTripRole === 'Admin';
  const canVote = myTripRole !== 'Viewer';

  const [showCreate, setShowCreate] = useState(false);
  const [slotLabel, setSlotLabel] = useState('Day 2 Dinner Choice');
  const [day, setDay] = useState(2);
  const [startTime, setStartTime] = useState('19:00');
  const [endTime, setEndTime] = useState('20:30');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [optionA, setOptionA] = useState({ title: 'Gion Soy Milk Ramen Uno Yukiko', costDollars: '64', category: 'restaurant' });
  const [optionB, setOptionB] = useState({ title: 'Pontocho Kappa Zushi', costDollars: '96', category: 'restaurant' });
  const [submitting, setSubmitting] = useState(false);

  const handleCreateVote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onOpenVote({
        slotLabel: slotLabel.trim(),
        day: Number(day),
        startTime,
        endTime,
        durationMinutes: Number(durationMinutes) || 30,
        options: [
          {
            title: optionA.title.trim(),
            description: 'Candidate option A',
            category: optionA.category,
            costCents: Math.round(Number(optionA.costDollars || 0) * 100),
          },
          {
            title: optionB.title.trim(),
            description: 'Candidate option B',
            category: optionB.category,
            costCents: Math.round(Number(optionB.costDollars || 0) * 100),
          },
        ],
      });
      setShowCreate(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#101E36]/85 p-5 backdrop-blur-xl">
        <div>
          <h3 className="font-display text-xl font-semibold text-[#F5EFE6]">
            Contested-Slot Group Voting
          </h3>
          <p className="text-xs text-[#F5EFE6]/70">
            Resolve competing time-slot options democratically and lock the winning plan onto the board.
          </p>
        </div>

        {isLeaderOrAdmin && (
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8963A] px-4 py-2 text-xs font-semibold text-[#0B1424] hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            <span>Open Timed Vote</span>
          </button>
        )}
      </div>

      {showCreate && isLeaderOrAdmin && (
        <form
          onSubmit={handleCreateVote}
          className="rounded-2xl border border-[#E8963A]/35 bg-[#101E36]/95 p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-[#F5EFE6]">New Contested-Slot Vote</h4>
            <button type="button" onClick={() => setShowCreate(false)} className="text-[#F5EFE6]/60 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#F5EFE6]/75 mb-1">Slot Label</label>
              <input
                type="text"
                required
                value={slotLabel}
                onChange={(e) => setSlotLabel(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 text-sm text-[#F5EFE6]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#F5EFE6]/75 mb-1">Day</label>
              <select
                value={day}
                onChange={(e) => setDay(Number(e.target.value))}
                className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 text-sm text-[#F5EFE6]"
              >
                {Array.from({ length: Math.max(1, dayCount) }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    Day {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#F5EFE6]/75 mb-1">Timer (min)</label>
              <input
                type="number"
                min="1"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 font-mono text-sm text-[#F5EFE6]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#F5EFE6]/75 mb-1">Start Time</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 font-mono text-sm text-[#F5EFE6]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#F5EFE6]/75 mb-1">End Time</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1424] px-3 py-2 font-mono text-sm text-[#F5EFE6]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-white/10 bg-[#0B1424]/70 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#38BDF8]">Option A</p>
              <input
                type="text"
                required
                value={optionA.title}
                onChange={(e) => setOptionA({ ...optionA, title: e.target.value })}
                placeholder="Option A title"
                className="w-full rounded-lg border border-white/15 bg-[#101E36] px-3 py-2 text-xs text-[#F5EFE6]"
              />
              <input
                type="number"
                min="0"
                value={optionA.costDollars}
                onChange={(e) => setOptionA({ ...optionA, costDollars: e.target.value })}
                placeholder="Group Cost ($)"
                className="w-full rounded-lg border border-white/15 bg-[#101E36] px-3 py-2 font-mono text-xs text-[#F5EFE6]"
              />
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0B1424]/70 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#E8963A]">Option B</p>
              <input
                type="text"
                required
                value={optionB.title}
                onChange={(e) => setOptionB({ ...optionB, title: e.target.value })}
                placeholder="Option B title"
                className="w-full rounded-lg border border-white/15 bg-[#101E36] px-3 py-2 text-xs text-[#F5EFE6]"
              />
              <input
                type="number"
                min="0"
                value={optionB.costDollars}
                onChange={(e) => setOptionB({ ...optionB, costDollars: e.target.value })}
                placeholder="Group Cost ($)"
                className="w-full rounded-lg border border-white/15 bg-[#101E36] px-3 py-2 font-mono text-xs text-[#F5EFE6]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#E8963A] px-5 py-2 text-xs font-semibold text-[#0B1424] hover:bg-amber-400"
            >
              {submitting ? 'Launching...' : 'Launch Live Vote'}
            </button>
          </div>
        </form>
      )}

      {votes.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-8 text-center text-sm text-[#F5EFE6]/65">
          No contested-slot votes open right now.
        </div>
      ) : (
        <div className="space-y-4">
          {votes.map((vote) => {
            const totalVotes = vote.options.reduce((s, o) => s + o.votes.length, 0);
            const hasVoted = vote.options.some((o) => o.votes.includes(myUserId));

            return (
              <div
                key={vote._id}
                className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-6 backdrop-blur-xl"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          vote.status === 'open' ? 'text-[#38BDF8]' : 'text-emerald-300'
                        }`}
                      >
                        {vote.status === 'open' ? 'Live Vote Open' : 'Resolved & Locked'}
                      </span>
                      <span>·</span>
                      <span className="font-mono text-[#F5EFE6]/70">
                        Day {vote.day} · {vote.startTime}–{vote.endTime}
                      </span>
                    </div>
                    <h4 className="mt-1 font-display text-lg font-semibold text-[#F5EFE6]">
                      {vote.slotLabel}
                    </h4>
                  </div>

                  {vote.status === 'open' && isLeaderOrAdmin && (
                    <button
                      type="button"
                      onClick={() => onResolveVote(vote._id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Resolve & Apply Winner</span>
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {vote.options.map((opt) => {
                    const count = opt.votes.length;
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                    const isWinner = vote.winningOptionId === opt.optionId;
                    const iVotedThis = opt.votes.includes(myUserId);

                    return (
                      <div
                        key={opt.optionId}
                        className={`rounded-xl border p-4 ${
                          isWinner
                            ? 'border-emerald-400/50 bg-emerald-500/10'
                            : 'border-white/10 bg-[#0B1424]/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-[#F5EFE6]">
                              {opt.title}
                              {isWinner && (
                                <span className="ml-2 text-xs text-emerald-300 font-medium">
                                  (Winner)
                                </span>
                              )}
                            </p>
                            <p className="mt-0.5 text-xs text-[#F5EFE6]/65">
                              {opt.category} · Est. {formatCents(opt.costCents)}
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs text-[#F5EFE6]/80 tabular-nums">
                              {count} vote{count === 1 ? '' : 's'} ({pct}%)
                            </span>
                            {vote.status === 'open' && canVote && !hasVoted && (
                              <button
                                type="button"
                                onClick={() => onCastVote(vote._id, opt.optionId)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1D6FA5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600"
                              >
                                <VoteIcon className="h-3.5 w-3.5" />
                                <span>Vote</span>
                              </button>
                            )}
                            {iVotedThis && (
                              <span className="text-xs font-medium text-[#E8963A]">Your Vote</span>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full transition-all ${
                              isWinner ? 'bg-emerald-400' : 'bg-[#38BDF8]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center gap-2 text-xs text-[#F5EFE6]/55">
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    {vote.status === 'open'
                      ? `Closes ${new Date(vote.deadline).toLocaleTimeString()}`
                      : 'Applied directly to the itinerary canvas'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
