import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { SeaturaLogo } from '@/components/branding/SeaturaLogo';
import { SeaturaIcon, type SeaturaIconName } from '@/components/icons/SeaturaIcon';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { cn } from '@/utils/cn';
import { prefetchRoute } from '@/utils/routePrefetch';

export interface SidebarItem {
  to: string;
  label: string;
  icon: SeaturaIconName;
  end?: boolean;
  badge?: number | string;
}

export const DashboardShell: React.FC<{
  title: string;
  subtitle?: string;
  darkSidebar?: boolean;
  workspaceBadge?: string;
  items: SidebarItem[];
  children: React.ReactNode;
}> = ({ title, subtitle, darkSidebar = false, workspaceBadge, items, children }) => {
  const { profile, role, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const isSidebarDark = darkSidebar || theme === 'dark';
  const roleLabel =
    workspaceBadge ||
    (role === 'admin'
      ? 'Admin Command'
      : role === 'organizer'
        ? 'Organizer Studio'
        : 'Attendee Hub');

  const navContent = (
    <nav
      className="flex flex-col gap-1 px-3 py-2"
      aria-label="Dashboard navigation"
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onMouseEnter={() => prefetchRoute(item.to)}
          onFocus={() => prefetchRoute(item.to)}
          onClick={() => setMobileNavOpen(false)}
          className={({ isActive }) =>
            cn(
              'group flex items-center justify-between gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors',
              isActive
                ? 'bg-coral text-white shadow-sm'
                : isSidebarDark
                  ? 'text-stone-300 hover:bg-moss-800 hover:text-white'
                  : 'text-moss/80 hover:bg-stone-100 hover:text-moss'
            )
          }
        >
          <span className="flex items-center gap-2.5">
            <SeaturaIcon name={item.icon} size={16} />
            <span>{item.label}</span>
          </span>
          {item.badge !== undefined && Number(item.badge) > 0 && (
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold tabular-nums">
              {item.badge}
            </span>
          )}
        </NavLink>
      ))}

      <button
        type="button"
        onClick={handleLogout}
        className={cn(
          'group flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors mt-3',
          isSidebarDark
            ? 'text-stone-400 hover:bg-moss-800 hover:text-coral-300'
            : 'text-stone-600 hover:bg-stone-100 hover:text-status-error'
        )}
      >
        <SeaturaIcon name="logout" size={16} />
        <span>Logout</span>
      </button>

      <div className="mt-3 flex gap-2 border-t border-moss-800/40 pt-3 lg:hidden">
        <Link
          to="/"
          onClick={() => setMobileNavOpen(false)}
          className="btn-secondary flex-1 py-2 px-3 text-xs"
        >
          Home
        </Link>
        <Link
          to="/events"
          onClick={() => setMobileNavOpen(false)}
          className="btn-coral flex-1 py-2 px-3 text-xs"
        >
          Browse Events
        </Link>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-stone-100 text-moss transition-colors duration-300 dark:bg-[#0F1410] dark:text-stone-100 lg:flex">
      <aside
        className={cn(
          'w-full shrink-0 border-b lg:w-64 lg:border-b-0 lg:border-r',
          isSidebarDark
            ? 'border-moss-800 bg-moss-950 text-stone-200'
            : 'border-stone-200 bg-white text-moss'
        )}
      >
        <div className="flex items-center justify-between px-4 py-4 sm:px-5 lg:block lg:py-5">
          <div className="flex items-center gap-2.5 lg:block">
            <Link to="/" className="inline-flex items-center">
              <SeaturaLogo variant="compact" theme={isSidebarDark ? 'dark' : 'light'} />
              <span className="ml-2.5 font-sans text-sm font-bold tracking-[0.16em]">SEATURA</span>
            </Link>
            <span
              className={cn(
                'lg:mt-3 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest',
                isSidebarDark ? 'bg-coral/20 text-coral-300' : 'bg-stone-100 text-stone-600'
              )}
            >
              {roleLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen((p) => !p)}
            aria-label="Toggle workspace menu"
            aria-expanded={mobileNavOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-moss-700 bg-moss-900 text-stone-100 lg:hidden"
          >
            {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {/* Desktop sidebar navigation */}
        <div className="hidden lg:block">{navContent}</div>

        {/* Mobile / Tablet collapsible navigation */}
        {mobileNavOpen && (
          <div className="border-t border-moss-800 pb-3 lg:hidden">{navContent}</div>
        )}
      </aside>

      <div className="flex-1 min-w-0 w-full">
        <header className="border-b border-stone-200 bg-white/80 px-4 py-4 backdrop-blur-sm dark:border-moss-800 dark:bg-moss-950/80 sm:px-8 sm:py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="font-serif text-xl font-semibold text-moss dark:text-stone-100 sm:text-3xl break-words">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">{subtitle}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 bg-white text-moss hover:border-coral dark:border-moss-700 dark:bg-moss-900 dark:text-stone-100"
              >
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>
              <Link to="/events" className="btn-secondary py-2 px-3.5 sm:px-4 text-xs">
                Browse Events
              </Link>
              <div className="hidden sm:block text-right">
                <p className="text-xs font-semibold text-moss dark:text-stone-100">
                  {profile?.displayName || 'Member'}
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">{profile?.email}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="p-4 pb-24 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
};
