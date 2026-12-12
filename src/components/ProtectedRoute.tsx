import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageBackground } from './PageBackground';

export function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <PageBackground variant="dashboard">
        <div className="flex min-h-screen items-center justify-center">
          <div className="rounded-2xl bg-[#101E36]/85 border border-white/15 px-8 py-6 text-center backdrop-blur-xl">
            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-[#E8963A] border-t-transparent" />
            <p className="mt-3 text-sm text-[#F5EFE6]/80">Restoring your WAYORA session...</p>
          </div>
        </div>
      </PageBackground>
    );
  }

  if (!user) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  if (requireAdmin && user.role !== 'Admin') {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
