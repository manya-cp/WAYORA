export interface Venue {
  _id: string;
  venueCode: string;
  name: string;
  destination: string;
  category: 'restaurant' | 'activity' | 'attraction' | 'lodging';
  description: string;
  pricePerPersonCents: number;
  dietaryTags: string[];
  openingTime: string;
  closingTime: string;
  coordinates: { lat: number; lng: number };
  rating: number;
  popularityScore: number;
  neighborhood?: string;
  transitNotes?: string;
  distanceKm?: number | null;
  score?: number;
  scoreBreakdown?: {
    proximity: number;
    quality: number;
    budgetHeadroom: number;
  };
  cited?: boolean;
}

export interface ItineraryItem {
  _id: string;
  tripId: string;
  title: string;
  description: string;
  category: 'activity' | 'lodging' | 'restaurant' | 'attraction' | 'transit';
  day: number;
  startTime: string;
  endTime: string;
  costCents: number;
  venueId?: string | null;
  venueCode?: string | null;
  location?: {
    name?: string;
    lat?: number | null;
    lng?: number | null;
  };
  status: 'Drafting' | 'Voting' | 'Locked';
  version: number;
  order: number;
}

export interface TripMember {
  user: {
    _id: string;
    name: string;
    email: string;
    role: string;
    preferences?: {
      dietaryTags?: string[];
      budgetCeilingCents?: number;
    };
  };
  role: 'Viewer' | 'Planner' | 'Leader';
  weight: number;
  joinedAt: string;
}

export interface Trip {
  _id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  totalBudgetCents: number;
  maxTravelers: number;
  description: string;
  inviteCode: string;
  owner: { _id: string; name: string; email: string } | string;
  members: TripMember[];
  settings: {
    splitMode: 'equal' | 'weighted';
    currency: string;
    travelBufferMinutes: number;
    proximityRadiusKm: number;
  };
  status: 'planning' | 'active' | 'completed';
}

export interface BudgetSummary {
  totalBudgetCents: number;
  totalPlannedCents: number;
  remainingCents: number;
  overBudgetCents: number;
  utilizationPercent: number;
  isOverBudget: boolean;
  isNearCeiling: boolean;
  splitMode: 'equal' | 'weighted';
  travelerCount: number;
  perPersonBreakdown: Array<{
    userId: string;
    name: string;
    role: string;
    weight: number;
    sharePercent: number;
    shareCents: number;
    shareDollars: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    amountCents: number;
    amountDollars: number;
  }>;
  dailyBreakdown: Array<{
    day: string;
    dayNumber: number;
    amountCents: number;
    amountDollars: number;
  }>;
  warnings: Array<{ level: string; code: string; message: string }>;
}

export interface ConflictItem {
  id: string;
  type: string;
  severity: 'high' | 'medium';
  day: number | null;
  itemIds: string[];
  title: string;
  description: string;
  resolutionHint: string;
}

export interface ChatMessageItem {
  _id: string;
  tripId: string;
  sender: string;
  senderName: string;
  senderRole: string;
  message: string;
  reactions: Array<{ emoji: string; users: string[] }>;
  timestamp: string;
}

export interface VoteSession {
  _id: string;
  tripId: string;
  slotLabel: string;
  day: number;
  startTime: string;
  endTime: string;
  options: Array<{
    optionId: string;
    title: string;
    description: string;
    category: string;
    costCents: number;
    venueId?: string | null;
    location?: { name?: string; lat?: number | null; lng?: number | null };
    votes: string[];
  }>;
  deadline: string;
  status: 'open' | 'resolved' | 'cancelled';
  winningOptionId?: string | null;
  appliedItemId?: string | null;
}

export interface PresenceUser {
  userId: string;
  name: string;
  role: string;
  connections: number;
}
