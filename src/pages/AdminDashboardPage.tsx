import React, { useEffect, useState } from 'react';
import { Database, Shield, Upload, Users } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { api, extractApiError } from '../services/api';
import { Venue } from '../types/trip';
import { formatCents } from '../utils/format';

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: 'Viewer' | 'Planner' | 'Leader' | 'Admin';
}

const SAMPLE_JSON_TEMPLATE = JSON.stringify(
  [
    {
      venueCode: 'KYO-RES-101',
      name: 'Shijo Tofu Garden',
      destination: 'Kyoto, Japan',
      category: 'restaurant',
      description: 'Seasonal Kyoto tofu tasting room with river courtyard.',
      pricePerPersonCents: 2200,
      dietaryTags: ['vegetarian', 'vegan', 'gluten-free'],
      openingTime: '11:30',
      closingTime: '22:00',
      coordinates: { lat: 35.0041, lng: 135.7725 },
      rating: 4.7,
      popularityScore: 88,
      neighborhood: 'Shijo',
    },
  ],
  null,
  2
);

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [jsonPayload, setJsonPayload] = useState(SAMPLE_JSON_TEMPLATE);
  const [uploadResult, setUploadResult] = useState<{
    savedCount?: number;
    rejectedCount?: number;
    validationErrors?: Array<{ index: number; venueCode: string; errors: string[] }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadAdminData = async () => {
    try {
      const [statsRes, usersRes, venuesRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/users'),
        api.get('/admin/venues'),
      ]);
      setStats(statsRes.data?.data?.stats || null);
      setUsers(usersRes.data?.data?.users || []);
      setVenues(venuesRes.data?.data?.venues || []);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const handleRoleChange = async (userId: string, role: string) => {
    try {
      await api.patch(`/admin/users/${userId}/role`, { role });
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: role as AdminUserRow['role'] } : u))
      );
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleUploadJson = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUploadResult(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonPayload);
    } catch {
      setError('Invalid JSON syntax. Please fix the JSON formatting before uploading.');
      return;
    }

    setUploading(true);
    try {
      const res = await api.post('/admin/venues/upload', parsed);
      setUploadResult(res.data?.data || null);
      await loadAdminData();
    } catch (err: unknown) {
      setError(extractApiError(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <AppShell
      title="Admin Console"
      subtitle="Manage platform roles, inspect MongoDB statistics, and validate JSON venue datasets."
      background="adminAndProfile"
      backTo="/dashboard"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Admin Console' }]}
    >
      {error && (
        <div className="mb-6 rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* System Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-8">
          {Object.entries(stats).map(([key, val]) => (
            <div key={key} className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-4">
              <p className="text-[11px] capitalize text-[#F5EFE6]/60">{key}</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#F5EFE6] tabular-nums">
                {val}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Upload JSON Dataset */}
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-6 backdrop-blur-xl">
          <div className="flex items-center gap-2.5 mb-3">
            <Upload className="h-5 w-5 text-[#E8963A]" />
            <h2 className="font-display text-xl font-semibold text-[#F5EFE6]">
              Upload Venue Dataset (JSON)
            </h2>
          </div>
          <p className="text-xs text-[#F5EFE6]/70 mb-4">
            Validates schema fields, price cents, HH:MM operating hours, coordinates, and ratings
            before upserting into MongoDB.
          </p>

          <form onSubmit={handleUploadJson} className="space-y-4">
            <textarea
              rows={10}
              value={jsonPayload}
              onChange={(e) => setJsonPayload(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#0B1424]/90 p-3.5 font-mono text-xs text-[#F5EFE6] focus:border-[#38BDF8] focus:outline-none"
            />
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E8963A] px-5 py-2.5 text-xs font-semibold text-[#0B1424] hover:bg-amber-400 disabled:opacity-60"
            >
              <Database className="h-4 w-4" />
              <span>{uploading ? 'Validating & Saving...' : 'Validate & Upload JSON'}</span>
            </button>
          </form>

          {uploadResult && (
            <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-500/15 p-3.5 text-xs text-emerald-100">
              Saved {uploadResult.savedCount} venue(s). Rejected: {uploadResult.rejectedCount}.
              {uploadResult.validationErrors && uploadResult.validationErrors.length > 0 && (
                <ul className="mt-2 space-y-1 text-amber-200">
                  {uploadResult.validationErrors.map((ve) => (
                    <li key={ve.index}>
                      {ve.venueCode}: {ve.errors.join(', ')}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* User Role Management */}
        <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-6 backdrop-blur-xl">
          <div className="flex items-center gap-2.5 mb-4">
            <Users className="h-5 w-5 text-[#38BDF8]" />
            <h2 className="font-display text-xl font-semibold text-[#F5EFE6]">
              Users & Role Permissions ({users.length})
            </h2>
          </div>

          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#F5EFE6]/60">
                  <th className="pb-2.5">Name</th>
                  <th className="pb-2.5">Email</th>
                  <th className="pb-2.5 text-right">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 font-medium text-[#F5EFE6]">{u.name}</td>
                    <td className="py-2.5 text-[#F5EFE6]/70">{u.email}</td>
                    <td className="py-2.5 text-right">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        className="rounded-lg border border-white/15 bg-[#0B1424] px-2.5 py-1 text-xs text-[#F5EFE6]"
                      >
                        <option value="Viewer">Viewer</option>
                        <option value="Planner">Planner</option>
                        <option value="Leader">Leader</option>
                        <option value="Admin">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Venue Dataset Table */}
      <div className="rounded-2xl border border-white/10 bg-[#101E36]/85 p-6 backdrop-blur-xl">
        <div className="flex items-center gap-2.5 mb-4">
          <Shield className="h-5 w-5 text-[#E8963A]" />
          <h2 className="font-display text-xl font-semibold text-[#F5EFE6]">
            MongoDB Venue Dataset ({venues.length} records)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#F5EFE6]/60">
                <th className="pb-3">Code</th>
                <th className="pb-3">Venue</th>
                <th className="pb-3">Destination</th>
                <th className="pb-3">Category</th>
                <th className="pb-3">Hours</th>
                <th className="pb-3 text-right">Price/pp</th>
                <th className="pb-3 text-right">Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {venues.map((v) => (
                <tr key={v._id} className="hover:bg-white/5">
                  <td className="py-2.5 font-mono text-[#E8963A]">{v.venueCode}</td>
                  <td className="py-2.5 font-medium text-[#F5EFE6]">{v.name}</td>
                  <td className="py-2.5 text-[#F5EFE6]/75">{v.destination}</td>
                  <td className="py-2.5 capitalize text-[#F5EFE6]/75">{v.category}</td>
                  <td className="py-2.5 font-mono text-[#F5EFE6]/75">
                    {v.openingTime}–{v.closingTime}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {formatCents(v.pricePerPersonCents)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums">{v.rating}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
