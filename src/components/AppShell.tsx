import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Compass,
  LayoutDashboard,
  MapPin,
  PlusCircle,
  UserPlus,
  Wallet,
  Sparkles,
  Shield,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageBackground } from './PageBackground';
import { BackgroundKey } from '../utils/backgrounds';

interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface AppShellProps {
  title: string;
  subtitle?: string;
  background: BackgroundKey;
  backTo?: string;
  breadcrumbs?: BreadcrumbItem[];
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({
  title,
  subtitle,
  background,
  backTo = '/dashboard',
  breadcrumbs = [],
  headerActions,
  children,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleBack = () => {
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate(backTo);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const navItems = [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'My Trips', to: '/trips', icon: MapPin },
    { label: 'Create Trip', to: '/trips/new', icon: PlusCircle },
    { label: 'Join Trip', to: '/join', icon: UserPlus },
    { label: 'Group Budget', to: '/budget', icon: Wallet },
    { label: 'Recommendations', to: '/recommendations', icon: Sparkles },
    ...(user?.role === 'Admin' ? [{ label: 'Admin Console', to: '/admin', icon: Shield }] : []),
    { label: 'Profile & Settings', to: '/settings', icon: Settings },
  ];

  const isActive = (path: string) =>
    location.pathname === path || (path === '/trips' && location.pathname.startsWith('/trips/') && location.pathname !== '/trips/new');

  return (
    <PageBackground variant={background}>
      <div className="flex min-h-screen w-full">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-white/10 bg-[#0B1424]/82 backdrop-blur-xl">
          <div className="flex items-center gap-2.5 px-6 py-5 border-b border-white/10">
            <Compass className="h-6 w-6 text-[#E8963A] shrink-0" />
            <Link
              to="/dashboard"
              className="font-display text-xl font-semibold tracking-tight text-[#F5EFE6] whitespace-nowrap"
            >
              WAYORA
            </Link>
          </div>

          <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Primary Workspace Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1D6FA5]/25 text-[#F5EFE6] border border-[#38BDF8]/30'
                      : 'text-[#F5EFE6]/70 hover:bg-white/5 hover:text-[#F5EFE6]'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#E8963A]' : 'text-[#F5EFE6]/55'}`} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-white/10 p-4">
            <div className="mb-3 px-2">
              <p className="text-sm font-medium text-[#F5EFE6] truncate">{user?.name}</p>
              <p className="text-xs text-[#F5EFE6]/60 truncate">
                {user?.role} · {user?.email}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 px-3.5 py-2 text-sm font-medium text-[#F5EFE6]/80 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 flex w-72 flex-col bg-[#0B1424] border-r border-white/15">
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="font-display text-xl font-semibold text-[#F5EFE6]"
                >
                  WAYORA
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-2 text-[#F5EFE6]/70 hover:bg-white/10"
                  aria-label="Close navigation menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 p-3">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'bg-[#1D6FA5]/25 text-[#F5EFE6] border border-[#38BDF8]/30'
                          : 'text-[#F5EFE6]/75 hover:bg-white/5'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
              <div className="border-t border-white/10 p-4">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-xl border border-white/15 px-3.5 py-2 text-sm text-[#F5EFE6]/85"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1424]/75 backdrop-blur-xl px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden rounded-lg border border-white/15 p-2 text-[#F5EFE6]/85 hover:bg-white/10"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#F5EFE6] hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
                  aria-label="Go back"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>

                <div className="min-w-0">
                  {breadcrumbs.length > 0 && (
                    <nav className="flex items-center gap-1 text-xs text-[#F5EFE6]/55 mb-0.5 overflow-hidden">
                      {breadcrumbs.map((crumb, idx) => (
                        <React.Fragment key={idx}>
                          {idx > 0 && <ChevronRight className="h-3 w-3 shrink-0" />}
                          {crumb.to ? (
                            <Link to={crumb.to} className="hover:text-[#F5EFE6] truncate">
                              {crumb.label}
                            </Link>
                          ) : (
                            <span className="text-[#F5EFE6]/80 truncate">{crumb.label}</span>
                          )}
                        </React.Fragment>
                      ))}
                    </nav>
                  )}
                  <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#F5EFE6] truncate">
                    {title}
                  </h1>
                  {subtitle && (
                    <p className="text-xs sm:text-sm text-[#F5EFE6]/70 truncate">{subtitle}</p>
                  )}
                </div>
              </div>

              {headerActions && <div className="flex items-center gap-2.5 flex-wrap">{headerActions}</div>}
            </div>
          </header>

          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </PageBackground>
  );
}
