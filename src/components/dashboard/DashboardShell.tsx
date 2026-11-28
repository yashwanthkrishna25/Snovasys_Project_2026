import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { SeaturaLogo } from '@/components/branding/SeaturaLogo';
import { SeaturaIcon, type SeaturaIconName } from '@/components/icons/SeaturaIcon';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { cn } from '@/utils/cn';

export interface SidebarItem {
  to: string;
  label: string;
  icon: SeaturaIconName;
  end?: boolean;
}

export const DashboardShell: React.FC<{
  title: string;
  subtitle?: string;
  darkSidebar?: boolean;
  items: SidebarItem[];
  children: React.ReactNode;
}> = ({ title, subtitle, darkSidebar = false, items, children }) => {
  const { profile, role, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const isSidebarDark = darkSidebar || theme === 'dark';

  return (
    <div className="min-h-screen bg-stone-100 text-moss transition-colors duration-300 dark:bg-[#0F1410] dark:text-stone-100 lg:flex">
      <aside
        className={cn(
          'w-full shrink-0 border-b lg:w-64 lg:border-b-0 lg:border-r',
          isSidebarDark
            ? 'border-moss-800 bg-moss-950 text-stone-200'
            : 'border-stone-200 bg-white text-moss'
        )}
      >
        <div className="flex items-center justify-between px-5 py-5 lg:block">
          <Link to="/" className="inline-flex items-center">
            <SeaturaLogo variant="compact" theme={isSidebarDark ? 'dark' : 'light'} />
            <span className="ml-2.5 font-sans text-sm font-bold tracking-[0.16em]">SEATURA</span>
          </Link>
          <span
            className={cn(
              'mt-0 lg:mt-3 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest',
              isSidebarDark ? 'bg-coral/20 text-coral-300' : 'bg-stone-100 text-stone-600'
            )}
          >
            {role} workspace
          </span>
        </div>

        <nav
          className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3 lg:py-2"
          aria-label="Dashboard navigation"
        >
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors',
                  isActive
                    ? 'bg-coral text-white shadow-sm'
                    : isSidebarDark
                      ? 'text-stone-300 hover:bg-moss-800 hover:text-white'
                      : 'text-moss/80 hover:bg-stone-100 hover:text-moss'
                )
              }
            >
              <SeaturaIcon name={item.icon} size={16} />
              <span>{item.label}</span>
            </NavLink>
          ))}

          <button
            type="button"
            onClick={handleLogout}
            className={cn(
              'group flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors lg:mt-4',
              isSidebarDark
                ? 'text-stone-400 hover:bg-moss-800 hover:text-coral-300'
                : 'text-stone-600 hover:bg-stone-100 hover:text-status-error'
            )}
          >
            <SeaturaIcon name="logout" size={16} />
            <span>Logout</span>
          </button>
        </nav>
      </aside>

      <div className="flex-1 min-w-0">
        <header className="border-b border-stone-200 bg-white/80 px-5 py-5 backdrop-blur-sm dark:border-moss-800 dark:bg-moss-950/80 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-serif text-2xl font-semibold text-moss dark:text-stone-100 sm:text-3xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">{subtitle}</p>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 bg-white text-moss hover:border-coral dark:border-moss-700 dark:bg-moss-900 dark:text-stone-100"
              >
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>
              <Link to="/events" className="btn-secondary py-2 px-4 text-xs">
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

        <main className="p-5 sm:p-8">{children}</main>
      </div>
    </div>
  );
};
