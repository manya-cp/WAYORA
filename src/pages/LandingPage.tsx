import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Users,
  Vote,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageBackground } from '../components/PageBackground';
import { BACKGROUNDS } from '../utils/backgrounds';

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <PageBackground variant="landing" scrimOpacity="light">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1424]/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <Link
            to="/"
            className="font-display text-xl font-semibold tracking-tight text-[#F5EFE6] whitespace-nowrap shrink-0"
          >
            WAYORA
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#F5EFE6]/80">
            <a href="#workflow" className="hover:text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0">
              Trip Room
            </a>
            <a href="#concierge" className="hover:text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0">
              AI Concierge
            </a>
            <a href="#budget" className="hover:text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0">
              Group Budget
            </a>
            <a href="#destinations" className="hover:text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0">
              Destinations
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <Link
                to="/dashboard"
                className="rounded-lg bg-[#E8963A] px-4 py-2 text-sm font-semibold text-[#0B1424] hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </Link>
            ) : (
              <Link
                to="/register"
                className="rounded-lg bg-[#E8963A] px-4 py-2 text-sm font-semibold text-[#0B1424] hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                Start Planning
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-6 py-16 lg:py-24">
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-[#E8963A] tracking-wide mb-4">
            Collaborative Group Travel Workspace · Real-Time Itinerary Canvas
          </p>
          <h1
            className="font-display font-semibold text-[#F5EFE6] leading-[1.08] tracking-tight text-balance"
            style={{ fontSize: 'clamp(2.5rem, 5vw, 4.25rem)' }}
          >
            Every Journey, Better Together.
          </h1>
          <p className="mt-6 max-w-2xl text-base sm:text-lg leading-relaxed text-[#F5EFE6]/85">
            Stop juggling fragmented spreadsheets and endless group chats. WAYORA brings your entire
            travel crew into one live Trip Room to co-edit daily itineraries, vote on contested time
            slots, split budgets to the exact cent, and consult a grounded AI Travel Concierge.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#E8963A] px-6 py-3 text-sm font-semibold text-[#0B1424] hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/trips/new"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-[#101E36]/75 px-6 py-3 text-sm font-medium text-[#F5EFE6] hover:bg-white/10 transition-colors backdrop-blur-md whitespace-nowrap shrink-0"
                >
                  <span>Create New Trip</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#E8963A] px-6 py-3 text-sm font-semibold text-[#0B1424] hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Create Free Account</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-[#101E36]/75 px-6 py-3 text-sm font-medium text-[#F5EFE6] hover:bg-white/10 transition-colors backdrop-blur-md whitespace-nowrap shrink-0"
                >
                  <span>Log In</span>
                </Link>
              </>
            )}
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#F5EFE6]/70">
            <span>Live Socket.IO Sync</span>
            <span aria-hidden="true">·</span>
            <span>Role-Based Access Control</span>
            <span aria-hidden="true">·</span>
            <span>Verified Venue Grounding</span>
            <span aria-hidden="true">·</span>
            <span>Automatic Conflict Detection</span>
          </div>
        </div>
      </section>

      {/* Core Capabilities Section */}
      <section id="workflow" className="border-t border-white/10 bg-[#0B1424]/85 backdrop-blur-xl py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5EFE6] text-balance">
              Built for groups that actually make it out of the chat.
            </h2>
            <p className="mt-3 text-[#F5EFE6]/75 leading-relaxed">
              Every decision moves cleanly from proposal to consensus with server-authoritative
              synchronization and zero conflicting edits.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 rounded-2xl border border-white/10 bg-[#101E36]/80 p-7">
              <div className="flex items-center gap-3 text-[#E8963A] mb-4">
                <CalendarDays className="h-5 w-5" />
                <span className="text-sm font-semibold">01. Real-Time Itinerary Canvas</span>
              </div>
              <h3 className="text-xl font-semibold text-[#F5EFE6]">
                Drag, reorder, vote, and lock daily schedules together
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#F5EFE6]/75">
                Every itinerary card progresses through a structured lifecycle: Drafting, Voting,
                and Locked. Drag cards across days while Socket.IO keeps up to 50 concurrent planners
                synchronized with versioned optimistic concurrency and automatic conflict resolution.
              </p>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/10 pt-5 text-sm">
                <div>
                  <p className="font-mono text-xs text-[#E8963A]">Drafting → Voting</p>
                  <p className="mt-1 text-xs text-[#F5EFE6]/70">Collaborators pin & reorder options freely</p>
                </div>
                <div>
                  <p className="font-mono text-xs text-[#38BDF8]">Timed Slot Votes</p>
                  <p className="mt-1 text-xs text-[#F5EFE6]/70">Resolving ties applies the winner to the board</p>
                </div>
                <div>
                  <p className="font-mono text-xs text-emerald-400">Leader Lock</p>
                  <p className="mt-1 text-xs text-[#F5EFE6]/70">Prevents accidental edits to confirmed bookings</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-7">
              <div className="flex items-center gap-3 text-[#38BDF8] mb-4">
                <MessageSquare className="h-5 w-5" />
                <span className="text-sm font-semibold">02. Room Presence & Chat</span>
              </div>
              <h3 className="text-xl font-semibold text-[#F5EFE6]">
                Contextual discussion inside every trip
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#F5EFE6]/75">
                Live presence badges show who is currently active in the Trip Room, alongside
                persisted group chat, typing indicators, emoji reactions, and instant reconnection
                resynchronization.
              </p>
            </div>

            <div id="concierge" className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-7">
              <div className="flex items-center gap-3 text-[#E8963A] mb-4">
                <Sparkles className="h-5 w-5" />
                <span className="text-sm font-semibold">03. Grounded AI Concierge</span>
              </div>
              <h3 className="text-xl font-semibold text-[#F5EFE6]">
                Hard-constrained recommendations
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#F5EFE6]/75">
                Ask natural-language questions like “Suggest a vegetarian dinner near our 5 PM tour
                under $25.” WAYORA filters budget, dietary tags, operating hours with a 30-minute
                travel buffer, and 2 km proximity before ranking—never inventing venues or prices.
              </p>
            </div>

            <div id="budget" className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-7">
              <div className="flex items-center gap-3 text-emerald-400 mb-4">
                <Wallet className="h-5 w-5" />
                <span className="text-sm font-semibold">04. Deterministic Budget Engine</span>
              </div>
              <h3 className="text-xl font-semibold text-[#F5EFE6]">
                Exact-cent equal and weighted splits
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#F5EFE6]/75">
                Track planned expenses against the group ceiling in integer minor currency units.
                Switch between equal and weighted traveler shares with instant budget alerts and
                daily category charts.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#101E36]/80 p-7">
              <div className="flex items-center gap-3 text-[#38BDF8] mb-4">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-sm font-semibold">05. Conflict Detection</span>
              </div>
              <h3 className="text-xl font-semibold text-[#F5EFE6]">
                Zero double-booked afternoons
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#F5EFE6]/75">
                Automatically flags overlapping activities, tight transit gaps between distant
                neighborhoods, operating-hour violations, and budget ceiling breaches as you plan.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Curated Destinations Preview */}
      <section id="destinations" className="border-t border-white/10 bg-[#070E1A]/92 py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EFE6]">
                Verified destination intelligence built in
              </h2>
              <p className="mt-2 text-sm text-[#F5EFE6]/70">
                Authored venue coordinates, opening hours, dietary tags, transit corridors, and
                weather advisories ready for your group.
              </p>
            </div>
            <Link
              to={user ? '/trips/new' : '/register'}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#E8963A] hover:text-amber-300 transition-colors"
            >
              <span>Launch a Trip Room</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                title: 'Kyoto, Japan',
                detail: '16 Verified Venues · Rail & Walking Corridors',
                desc: 'Higashiyama temples, Gion lantern tours, plant-forward ramen & machiya stays.',
                img: BACKGROUNDS.auth.src,
              },
              {
                title: 'Amalfi Coast, Italy',
                detail: '5 Coastal Venues · Ferry & SITA Transit',
                desc: 'Cliffside agriturismo dining, Path of the Gods ridge hike, Positano villas.',
                img: BACKGROUNDS.landing.src,
              },
              {
                title: 'Alpine & Nordic Routes',
                detail: 'Custom Group Canvases · Shared Splits',
                desc: 'Add custom stops, lodging, and flights for any destination worldwide.',
                img: BACKGROUNDS.dashboard.src,
              },
            ].map((card) => (
              <div
                key={card.title}
                className="overflow-hidden rounded-2xl border border-white/10 bg-[#101E36]/70"
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-[#0B1424]">
                  <img
                    src={card.img}
                    alt={card.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-5">
                  <p className="text-xs text-[#E8963A]">{card.detail}</p>
                  <h3 className="mt-1 font-display text-xl font-semibold text-[#F5EFE6]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#F5EFE6]/70">{card.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 bg-[#070E1A] py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[#F5EFE6]/60">
          <div className="flex items-center gap-4">
            <span className="font-display text-sm font-semibold text-[#F5EFE6]">WAYORA</span>
            <span>Every Journey, Better Together.</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-[#F5EFE6]">Sign In</Link>
            <Link to="/register" className="hover:text-[#F5EFE6]">Register</Link>
            <Link to="/join" className="hover:text-[#F5EFE6]">Join with Invite Code</Link>
          </div>
        </div>
      </footer>
    </PageBackground>
  );
}
