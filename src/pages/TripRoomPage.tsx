import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Copy,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Users,
  Vote as VoteIcon,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ItineraryBoard } from '../components/trip/ItineraryBoard';
import { GroupChatPanel } from '../components/trip/GroupChatPanel';
import { AIConciergePanel } from '../components/trip/AIConciergePanel';
import { VotingPanel } from '../components/trip/VotingPanel';
import { BudgetPanel } from '../components/trip/BudgetPanel';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError, getAccessToken } from '../services/api';
import { formatCents, formatDateRange, getTripDayCount } from '../utils/format';
import {
  BudgetSummary,
  ChatMessageItem,
  ConflictItem,
  ItineraryItem,
  PresenceUser,
  Trip,
  Venue,
  VoteSession,
} from '../types/trip';

type RoomTab = 'itinerary' | 'chat' | 'concierge' | 'voting' | 'budget';

export default function TripRoomPage() {
  const { id: tripId } = useParams<{ id: string }>();
  const { user, accessToken } = useAuth();

  const [tab, setTab] = useState<RoomTab>('itinerary');
  const [trip, setTrip] = useState<Trip | null>(null);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [votes, setVotes] = useState<VoteSession[]>([]);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [budget, setBudget] = useState<BudgetSummary | null>(null);
  const [conflicts, setConflicts] = useState<ConflictItem[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [myTripRole, setMyTripRole] = useState<string>('Planner');
  const [activeUsers, setActiveUsers] = useState<PresenceUser[]>([]);
  const [typingMap, setTypingMap] = useState<Record<string, string>>({});

  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const socketRef = useRef<Socket | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const applyRoomState = useCallback((state: {
    trip?: Trip;
    items?: ItineraryItem[];
    votes?: VoteSession[];
    messages?: ChatMessageItem[];
    budget?: BudgetSummary;
    conflicts?: ConflictItem[];
    myTripRole?: string;
  }) => {
    if (state.trip) setTrip(state.trip);
    if (state.items) setItems(state.items);
    if (state.votes) setVotes(state.votes);
    if (state.messages) setMessages(state.messages);
    if (state.budget) setBudget(state.budget);
    if (state.conflicts) setConflicts(state.conflicts);
    if (state.myTripRole) setMyTripRole(state.myTripRole);
  }, []);

  const loadInitialRoom = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    setError(null);
    try {
      const [roomRes, venuesRes] = await Promise.all([
        api.get(`/trips/${tripId}`),
        api.get('/venues'),
      ]);
      applyRoomState(roomRes.data.data);
      setVenues(venuesRes.data?.data?.venues || []);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [tripId, applyRoomState]);

  useEffect(() => {
    loadInitialRoom();
  }, [loadInitialRoom]);

  // Socket.IO connection, room join, reconnect resync & optimistic concurrency notifications
  useEffect(() => {
    const token = accessToken || getAccessToken();
    if (!tripId || !token) return;

    const socket = io({
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 800,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('trip:join', { tripId }, (ack: { ok: boolean; state?: Record<string, unknown>; activeUsers?: PresenceUser[]; myTripRole?: string }) => {
        if (ack?.ok && ack.state) {
          applyRoomState({ ...(ack.state as object), myTripRole: ack.myTripRole });
          if (ack.activeUsers) setActiveUsers(ack.activeUsers);
        }
      });
    });

    socket.io.on('reconnect', () => {
      socket.emit('trip:resync', { tripId }, (ack: { ok: boolean; state?: Record<string, unknown>; activeUsers?: PresenceUser[] }) => {
        if (ack?.ok && ack.state) {
          applyRoomState(ack.state as object);
          if (ack.activeUsers) setActiveUsers(ack.activeUsers);
          showToast('Reconnected and resynchronized Trip Room state.');
        }
      });
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('presence:update', (payload: { activeUsers: PresenceUser[] }) => {
      setActiveUsers(payload.activeUsers || []);
    });

    socket.on('board:updated', (payload: Record<string, unknown>) => {
      applyRoomState(payload as object);
    });

    socket.on('sync:conflict', (payload: { message: string }) => {
      showToast(payload.message);
    });

    socket.on('socket:error', (payload: { message: string }) => {
      showToast(payload.message);
    });

    socket.on('chat:message', (msg: ChatMessageItem) => {
      setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
    });

    socket.on('chat:reaction', (updatedMsg: ChatMessageItem) => {
      setMessages((prev) => prev.map((m) => (m._id === updatedMsg._id ? updatedMsg : m)));
    });

    socket.on('chat:typing', ({ userId, name, isTyping }: { userId: string; name: string; isTyping: boolean }) => {
      if (userId === user?.id) return;
      setTypingMap((prev) => {
        const next = { ...prev };
        if (isTyping) next[userId] = name;
        else delete next[userId];
        return next;
      });
    });

    socket.on('vote:updated', (payload: { state?: Record<string, unknown> }) => {
      if (payload.state) applyRoomState(payload.state as object);
    });

    return () => {
      socket.emit('trip:leave', { tripId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [tripId, accessToken, applyRoomState, showToast, user?.id]);

  const handleCopyInvite = async () => {
    if (!trip) return;
    const shareUrl = `${window.location.origin}/join?code=${trip.inviteCode}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast(`Invite link copied (${trip.inviteCode}).`);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast(`Share invite code: ${trip.inviteCode}`);
    }
  };

  const handleManualResync = () => {
    if (socketRef.current && connected && tripId) {
      socketRef.current.emit('trip:resync', { tripId }, (ack: { ok: boolean; state?: Record<string, unknown> }) => {
        if (ack?.ok && ack.state) {
          applyRoomState(ack.state as object);
          showToast('Board resynchronized with server.');
        }
      });
    } else {
      loadInitialRoom();
    }
  };

  // Itinerary handlers
  const handleCreateItem = async (payload: Partial<ItineraryItem> & { venueId?: string | null }) => {
    const res = await api.post(`/trips/${tripId}/items`, payload);
    if (res.data?.data?.state) applyRoomState(res.data.data.state);
  };

  const handleUpdateItem = async (
    itemId: string,
    payload: Partial<ItineraryItem> & { expectedVersion?: number }
  ) => {
    try {
      const res = await api.patch(`/trips/${tripId}/items/${itemId}`, payload);
      if (res.data?.data?.state) applyRoomState(res.data.data.state);
    } catch (err) {
      const msg = extractApiError(err);
      showToast(msg);
      await loadInitialRoom();
    }
  };

  const handleStatusChange = async (itemId: string, status: 'Drafting' | 'Voting' | 'Locked') => {
    try {
      const res = await api.patch(`/trips/${tripId}/items/${itemId}/status`, { status });
      if (res.data?.data?.state) applyRoomState(res.data.data.state);
    } catch (err) {
      showToast(extractApiError(err));
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    try {
      const res = await api.delete(`/trips/${tripId}/items/${itemId}`);
      if (res.data?.data?.state) applyRoomState(res.data.data.state);
    } catch (err) {
      showToast(extractApiError(err));
    }
  };

  const handlePinFromConcierge = async (venue: Venue, startTime = '18:30', endTime = '20:00') => {
    const travelers = Math.max(1, trip?.members.length || trip?.maxTravelers || 1);
    await handleCreateItem({
      title: venue.name,
      description: venue.description,
      category: venue.category,
      day: 1,
      startTime,
      endTime,
      costCents: venue.pricePerPersonCents * travelers,
      venueId: venue._id,
      location: {
        name: venue.neighborhood || venue.destination,
        lat: venue.coordinates.lat,
        lng: venue.coordinates.lng,
      },
    });
    showToast(`Pinned "${venue.name}" to Day 1.`);
    setTab('itinerary');
  };

  // Chat handlers
  const handleSendMessage = async (text: string) => {
    if (socketRef.current && connected) {
      socketRef.current.emit('chat:send', { tripId, message: text });
    } else {
      await api.post(`/trips/${tripId}/chat`, { message: text });
    }
  };

  const handleTypingChange = (isTyping: boolean) => {
    if (socketRef.current && connected) {
      socketRef.current.emit('chat:typing', { tripId, isTyping });
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (socketRef.current && connected) {
      socketRef.current.emit('chat:react', { tripId, messageId, emoji });
    } else {
      await api.post(`/trips/${tripId}/chat/${messageId}/react`, { emoji });
    }
  };

  // Vote handlers
  const handleOpenVote = async (payload: {
    slotLabel: string;
    day: number;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    options: Array<{ title: string; description: string; category: string; costCents: number }>;
  }) => {
    const res = await api.post(`/trips/${tripId}/votes`, payload);
    if (res.data?.data?.state) applyRoomState(res.data.data.state);
  };

  const handleCastVote = async (voteId: string, optionId: string) => {
    try {
      const res = await api.post(`/trips/${tripId}/votes/${voteId}/cast`, { optionId });
      if (res.data?.data?.state) applyRoomState(res.data.data.state);
    } catch (err) {
      showToast(extractApiError(err));
    }
  };

  const handleResolveVote = async (voteId: string) => {
    try {
      const res = await api.post(`/trips/${tripId}/votes/${voteId}/resolve`);
      if (res.data?.data?.state) applyRoomState(res.data.data.state);
      showToast('Vote resolved and winning option locked onto the itinerary.');
    } catch (err) {
      showToast(extractApiError(err));
    }
  };

  // Budget split handler
  const handleUpdateSplit = async (
    splitMode: 'equal' | 'weighted',
    weights: Array<{ userId: string; weight: number }>
  ) => {
    const res = await api.put(`/trips/${tripId}/budget/weights`, { splitMode, weights });
    if (res.data?.data) applyRoomState(res.data.data);
    showToast('Group budget split updated.');
  };

  if (loading) {
    return (
      <AppShell
        title="Loading Trip Room..."
        background="tripRoom"
        backTo="/trips"
        breadcrumbs={[{ label: 'My Trips', to: '/trips' }, { label: 'Trip Room' }]}
      >
        <div className="h-64 animate-pulse rounded-2xl border border-white/10 bg-[#101E36]/70" />
      </AppShell>
    );
  }

  if (error || !trip) {
    return (
      <AppShell
        title="Trip Room Unavailable"
        background="tripRoom"
        backTo="/trips"
        breadcrumbs={[{ label: 'My Trips', to: '/trips' }, { label: 'Error' }]}
      >
        <div className="rounded-2xl border border-red-400/30 bg-red-500/15 p-6 text-sm text-red-200">
          {error || 'Trip not found.'}
        </div>
      </AppShell>
    );
  }

  const dayCount = getTripDayCount(trip.startDate, trip.endDate);
  const openVoteCount = votes.filter((v) => v.status === 'open').length;

  return (
    <AppShell
      title={trip.name}
      subtitle={`${trip.destination} · ${formatDateRange(trip.startDate, trip.endDate)} · Your role: ${myTripRole}`}
      background="tripRoom"
      backTo="/trips"
      breadcrumbs={[
        { label: 'Dashboard', to: '/dashboard' },
        { label: 'My Trips', to: '/trips' },
        { label: trip.name },
      ]}
      headerActions={
        <>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B1424]/75 px-3 py-1.5 text-xs">
            {connected ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Live</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                <span className="text-amber-300">Reconnecting</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleManualResync}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#F5EFE6] hover:bg-white/15"
            title="Resync room state"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sync</span>
          </button>

          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8963A] px-3.5 py-1.5 text-xs font-semibold text-[#0B1424] hover:bg-amber-400"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="font-mono">{trip.inviteCode}</span>
          </button>
        </>
      }
    >
      {toast && (
        <div className="mb-4 rounded-xl border border-[#38BDF8]/40 bg-[#101E36]/95 px-4 py-3 text-xs font-medium text-[#F5EFE6] shadow-lg">
          {toast}
        </div>
      )}

      {/* Room Status Strip: Presence + Budget + Conflicts */}
      <div className="mb-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/82 p-4 backdrop-blur-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Users className="h-5 w-5 text-[#38BDF8] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-[#F5EFE6]/60">
                Participants ({trip.members.length}/{trip.maxTravelers}) · {activeUsers.length} online
              </p>
              <p className="text-xs font-medium text-[#F5EFE6] truncate">
                {activeUsers.length > 0
                  ? activeUsers.map((u) => u.name).join(', ')
                  : trip.members.map((m) => m.user?.name || 'Member').join(', ')}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#101E36]/82 p-4 backdrop-blur-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Wallet className="h-5 w-5 text-[#E8963A] shrink-0" />
            <div>
              <p className="text-xs text-[#F5EFE6]/60">Group Budget Running Total</p>
              <p className="font-mono text-sm font-semibold text-[#F5EFE6] tabular-nums">
                {formatCents(budget?.totalPlannedCents)} / {formatCents(budget?.totalBudgetCents)}
              </p>
            </div>
          </div>
          <span
            className={`font-mono text-xs font-semibold ${
              budget?.isOverBudget ? 'text-red-400' : 'text-emerald-300'
            }`}
          >
            {budget?.isOverBudget
              ? `Over ${formatCents(budget.overBudgetCents)}`
              : `${formatCents(budget?.remainingCents)} left`}
          </span>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#101E36]/82 p-4 backdrop-blur-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AlertTriangle
              className={`h-5 w-5 shrink-0 ${
                conflicts.length > 0 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            />
            <div className="min-w-0">
              <p className="text-xs text-[#F5EFE6]/60">Schedule & Logistics Conflicts</p>
              <p className="text-xs font-medium text-[#F5EFE6] truncate">
                {conflicts.length === 0
                  ? 'No overlaps or budget breaches detected'
                  : `${conflicts.length} conflict(s) require attention`}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Conflict Alerts */}
      {conflicts.length > 0 && (
        <div className="mb-6 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 space-y-2">
          <p className="text-xs font-semibold text-amber-200">
            Active Conflict Notifications ({conflicts.length})
          </p>
          {conflicts.map((c) => (
            <div key={c.id} className="text-xs text-[#F5EFE6]/85 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
              <div>
                <span className="font-semibold text-amber-200">{c.title}:</span> {c.description}
              </div>
              <span className="text-[#38BDF8]">{c.resolutionHint}</span>
            </div>
          ))}
        </div>
      )}

      {/* Workspace Section Tabs */}
      <div className="mb-6 flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-[#0B1424]/80 p-1.5 backdrop-blur-xl">
        {[
          { id: 'itinerary', label: `Itinerary (${items.length})`, icon: CalendarDays },
          { id: 'chat', label: `Group Chat (${messages.length})`, icon: MessageSquare },
          { id: 'concierge', label: 'AI Concierge', icon: Sparkles },
          { id: 'voting', label: `Voting${openVoteCount ? ` (${openVoteCount})` : ''}`, icon: VoteIcon },
          { id: 'budget', label: 'Group Budget', icon: Wallet },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as RoomTab)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1D6FA5] text-white shadow-sm'
                  : 'text-[#F5EFE6]/70 hover:bg-white/5 hover:text-[#F5EFE6]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Workspace Panel */}
      {tab === 'itinerary' && (
        <ItineraryBoard
          items={items}
          dayCount={dayCount}
          venues={venues}
          myTripRole={myTripRole}
          travelerCount={Math.max(1, trip.members.length)}
          onCreateItem={handleCreateItem}
          onUpdateItem={handleUpdateItem}
          onStatusChange={handleStatusChange}
          onDeleteItem={handleDeleteItem}
        />
      )}

      {tab === 'chat' && (
        <GroupChatPanel
          messages={messages}
          typingUsers={Object.values(typingMap)}
          myUserId={user?.id || ''}
          canSend={myTripRole !== 'Viewer'}
          onSendMessage={handleSendMessage}
          onTypingChange={handleTypingChange}
          onToggleReaction={handleToggleReaction}
        />
      )}

      {tab === 'concierge' && (
        <AIConciergePanel
          tripId={trip._id}
          travelerCount={Math.max(1, trip.members.length)}
          canEdit={myTripRole !== 'Viewer'}
          onPinVenue={handlePinFromConcierge}
        />
      )}

      {tab === 'voting' && (
        <VotingPanel
          votes={votes}
          dayCount={dayCount}
          myUserId={user?.id || ''}
          myTripRole={myTripRole}
          onOpenVote={handleOpenVote}
          onCastVote={handleCastVote}
          onResolveVote={handleResolveVote}
        />
      )}

      {tab === 'budget' && budget && (
        <BudgetPanel
          trip={trip}
          budget={budget}
          myTripRole={myTripRole}
          onUpdateSplit={handleUpdateSplit}
        />
      )}
    </AppShell>
  );
}
