import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, LogOut, User } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError } from '../services/api';

const DIETARY_CHOICES = ['vegetarian', 'vegan', 'gluten-free', 'halal', 'pescatarian', 'dairy-free'];

export default function ProfileSettingsPage() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [homeCity, setHomeCity] = useState(user?.preferences?.homeCity || '');
  const [budgetCeilingDollars, setBudgetCeilingDollars] = useState(
    String(((user?.preferences?.budgetCeilingCents ?? 250000) / 100).toFixed(0))
  );
  const [dietaryTags, setDietaryTags] = useState<string[]>(user?.preferences?.dietaryTags || []);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleTag = (tag: string) => {
    setDietaryTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api.put('/users/profile', {
        name: name.trim(),
        homeCity: homeCity.trim(),
        budgetCeilingCents: Math.max(0, Math.round(Number(budgetCeilingDollars || 0) * 100)),
        dietaryTags,
      });
      setUser(res.data.data.user);
      setMessage('Profile and travel preferences saved to MongoDB.');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <AppShell
      title="Profile & Settings"
      subtitle="Configure your dietary profile, personal budget ceiling, and session preferences."
      background="adminAndProfile"
      backTo="/dashboard"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Profile & Settings' }]}
    >
      <div className="mx-auto max-w-2xl rounded-2xl border border-white/15 bg-[#101E36]/85 p-6 sm:p-8 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-5 mb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1D6FA5]/25 text-[#38BDF8]">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F5EFE6]">{user?.name}</h2>
              <p className="text-xs text-[#F5EFE6]/65">
                {user?.email} · Account Role: {user?.role}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/20"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>

        {message && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100">
            <Check className="h-4 w-4" />
            <span>{message}</span>
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          <div>
            <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#0B1424]/85 px-4 py-2.5 text-sm text-[#F5EFE6]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">Home City</label>
              <input
                type="text"
                value={homeCity}
                onChange={(e) => setHomeCity(e.target.value)}
                placeholder="San Francisco, CA"
                className="w-full rounded-xl border border-white/15 bg-[#0B1424]/85 px-4 py-2.5 text-sm text-[#F5EFE6]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-1.5">
                Personal Budget Ceiling (USD)
              </label>
              <input
                type="number"
                min="0"
                value={budgetCeilingDollars}
                onChange={(e) => setBudgetCeilingDollars(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0B1424]/85 px-4 py-2.5 font-mono text-sm text-[#F5EFE6]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#F5EFE6]/80 mb-2">
              Dietary Requirements
            </label>
            <div className="flex flex-wrap gap-2">
              {DIETARY_CHOICES.map((tag) => {
                const active = dietaryTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-lg border px-3 py-1.5 text-xs capitalize transition-colors ${
                      active
                        ? 'border-[#E8963A] bg-[#E8963A]/20 text-[#F5EFE6]'
                        : 'border-white/15 bg-[#0B1424]/70 text-[#F5EFE6]/70 hover:border-white/30'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#E8963A] px-6 py-2.5 text-sm font-semibold text-[#0B1424] hover:bg-amber-400 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
