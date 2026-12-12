import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Compass, Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../services/api';
import { PageBackground } from '../components/PageBackground';

const DIETARY_OPTIONS = ['vegetarian', 'vegan', 'gluten-free', 'halal', 'pescatarian', 'dairy-free'];

export default function AuthPage({ defaultMode }: { defaultMode: 'login' | 'register' }) {
  const { login, register, claimInitialAdmin, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState<'login' | 'register' | 'claim-admin'>(defaultMode);
  const [canClaimAdmin, setCanClaimAdmin] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'Planner' | 'Leader' | 'Viewer'>('Leader');
  const [dietaryTags, setDietaryTags] = useState<string[]>([]);
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redirectPath = searchParams.get('redirect') || '/dashboard';

  useEffect(() => {
    setMode(defaultMode);
    setError(null);
  }, [defaultMode, location.pathname]);

  useEffect(() => {
    if (user) {
      navigate(decodeURIComponent(redirectPath), { replace: true });
    }
  }, [user, navigate, redirectPath]);

  useEffect(() => {
    api
      .get('/auth/admin-status')
      .then((res) => {
        setCanClaimAdmin(Boolean(res.data?.data?.canClaimInitialAdmin));
      })
      .catch(() => setCanClaimAdmin(false));
  }, []);

  const toggleDietary = (tag: string) => {
    setDietaryTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    if (mode !== 'login') {
      if (name.trim().length < 2) {
        setError('Name must be at least 2 characters.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Password and Confirm Password must match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else if (mode === 'claim-admin') {
        await claimInitialAdmin({ name: name.trim(), email: email.trim(), password, confirmPassword });
      } else {
        await register({
          name: name.trim(),
          email: email.trim(),
          password,
          confirmPassword,
          role,
          dietaryTags,
        });
      }
      navigate(decodeURIComponent(redirectPath), { replace: true });
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageBackground variant="auth">
      <div className="flex min-h-screen flex-col px-6 py-6">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0B1424]/70 px-3.5 py-2 text-xs font-medium text-[#F5EFE6] hover:bg-white/15 transition-colors backdrop-blur-md"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>

          <Link to="/" className="flex items-center gap-2 font-display text-xl font-semibold text-[#F5EFE6]">
            <Compass className="h-5 w-5 text-[#E8963A]" />
            <span>WAYORA</span>
          </Link>
        </div>

        <div className="mx-auto my-auto flex w-full max-w-md flex-col py-10">
          <div className="rounded-2xl border border-white/15 bg-[#101E36]/85 p-7 sm:p-8 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center gap-1 rounded-xl bg-[#0B1424]/80 p-1 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                  mode === 'login' ? 'bg-[#1D6FA5] text-white' : 'text-[#F5EFE6]/70 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                  mode === 'register' ? 'bg-[#1D6FA5] text-white' : 'text-[#F5EFE6]/70 hover:text-white'
                }`}
              >
                Create Account
              </button>
              {canClaimAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('claim-admin');
                    setError(null);
                  }}
                  className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                    mode === 'claim-admin'
                      ? 'bg-[#E8963A] text-[#0B1424]'
                      : 'text-[#E8963A]/85 hover:text-[#E8963A]'
                  }`}
                >
                  Admin Setup
                </button>
              )}
            </div>

            <h1 className="font-display text-2xl font-semibold text-[#F5EFE6]">
              {mode === 'login'
                ? 'Welcome back to WAYORA'
                : mode === 'claim-admin'
                ? 'Initialize Workspace Admin'
                : 'Start planning together'}
            </h1>
            <p className="mt-1.5 text-sm text-[#F5EFE6]/70">
              {mode === 'login'
                ? 'Sign in to join your live Trip Rooms and itineraries.'
                : mode === 'claim-admin'
                ? 'First-run setup: create the primary Admin account to manage venue datasets and roles.'
                : 'Create your account to lead trips, vote on plans, and split group budgets.'}
            </p>

            {error && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-3 text-xs text-red-200">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode !== 'login' && (
                <div>
                  <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder:text-[#F5EFE6]/35 focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="maya@example.com"
                  className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder:text-[#F5EFE6]/35 focus:border-[#38BDF8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'login' ? 'Enter your password' : 'Minimum 8 characters'}
                    className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 px-3.5 py-2.5 pr-10 text-sm text-[#F5EFE6] placeholder:text-[#F5EFE6]/35 focus:border-[#38BDF8] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#F5EFE6]/55 hover:text-[#F5EFE6]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode !== 'login' && (
                <div>
                  <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder:text-[#F5EFE6]/35 focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>
              )}

              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                      Primary Account Role
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as 'Planner' | 'Leader' | 'Viewer')}
                      className="w-full rounded-xl border border-white/15 bg-[#0B1424]/80 px-3.5 py-2.5 text-sm text-[#F5EFE6] focus:border-[#38BDF8] focus:outline-none"
                    >
                      <option value="Leader">Leader — Create trips, lock items, resolve votes</option>
                      <option value="Planner">Planner — Collaborate, edit drafts, cast votes</option>
                      <option value="Viewer">Viewer — Read-only itinerary & chat reactions</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-2">
                      Dietary Preferences (optional, used by AI Concierge)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {DIETARY_OPTIONS.map((tag) => {
                        const active = dietaryTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleDietary(tag)}
                            className={`rounded-lg border px-2.5 py-1 text-xs capitalize transition-colors ${
                              active
                                ? 'border-[#E8963A] bg-[#E8963A]/20 text-[#F5EFE6]'
                                : 'border-white/15 bg-[#0B1424]/60 text-[#F5EFE6]/70 hover:border-white/30'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#E8963A] py-3 text-sm font-semibold text-[#0B1424] hover:bg-amber-400 disabled:opacity-60 transition-colors"
              >
                {submitting
                  ? 'Authenticating...'
                  : mode === 'login'
                  ? 'Sign In'
                  : mode === 'claim-admin'
                  ? 'Claim Admin Account'
                  : 'Create Account'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </PageBackground>
  );
}
