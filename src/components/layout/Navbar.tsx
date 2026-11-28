import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { SeaturaLogo } from '@/components/branding/SeaturaLogo';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { prefetchRoute } from '@/utils/routePrefetch';

export const Navbar: React.FC = () => {
  const { user, role, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const dashboardPath =
    role === 'admin'
      ? '/admin/dashboard'
      : role === 'organizer'
        ? '/organizer/dashboard'
        : '/dashboard';

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors ${
      isActive ? 'text-coral' : 'text-moss/80 hover:text-moss dark:text-stone-300 dark:hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-stone-100/90 backdrop-blur-md dark:border-moss-800 dark:bg-moss-950/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral rounded-lg"
        >
          <SeaturaLogo variant="horizontal" theme={theme} />
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
          <NavLink to="/" onMouseEnter={() => prefetchRoute('/')} className={navLinkClass} end>
            Discover
          </NavLink>
          <NavLink to="/events" onMouseEnter={() => prefetchRoute('/events')} className={navLinkClass}>
            Events
          </NavLink>
          <Link
            to="/#how-it-works"
            className="text-sm font-medium text-moss/80 hover:text-moss dark:text-stone-300 dark:hover:text-white transition-colors"
          >
            How It Works
          </Link>
          <NavLink to="/about" onMouseEnter={() => prefetchRoute('/about')} className={navLinkClass}>
            About
          </NavLink>
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 bg-white text-moss transition-colors hover:border-coral dark:border-moss-700 dark:bg-moss-900 dark:text-stone-100"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          {user ? (
            <>
              <Link
                to="/my-holds"
                className="group inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-moss hover:bg-stone-200/60 dark:text-stone-200 dark:hover:bg-moss-800 transition-colors"
              >
                <SeaturaIcon name="clock" size={16} />
                My Holds
              </Link>
              <Link to={dashboardPath} className="btn-primary py-2 px-5 text-xs">
                <SeaturaIcon name="dashboard" size={15} />
                Dashboard
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="group inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 py-2 text-xs font-medium text-moss hover:border-moss dark:border-moss-700 dark:bg-moss-900 dark:text-stone-100 transition-colors"
                aria-label="Log out"
              >
                <SeaturaIcon name="logout" size={15} />
                Log out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="text-sm font-medium text-moss hover:text-coral dark:text-stone-200 transition-colors px-3 py-2"
              >
                Login
              </Link>
              <Link to="/register" className="btn-coral py-2.5 px-5 text-xs">
                Get Started
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-moss dark:border-moss-700 dark:bg-moss-900 dark:text-stone-100"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-xl border border-stone-200 bg-white p-2 text-moss dark:border-moss-700 dark:bg-moss-900 dark:text-stone-100"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-stone-200 bg-white px-4 py-4 dark:border-moss-800 dark:bg-moss-950 md:hidden">
          <div className="flex flex-col gap-3">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 text-sm font-medium text-moss dark:text-stone-100"
            >
              Discover
            </Link>
            <Link
              to="/events"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 text-sm font-medium text-moss dark:text-stone-100"
            >
              Events
            </Link>
            <Link
              to="/#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 text-sm font-medium text-moss dark:text-stone-100"
            >
              How It Works
            </Link>
            <Link
              to="/about"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 text-sm font-medium text-moss dark:text-stone-100"
            >
              About
            </Link>
            <div className="mt-2 flex flex-col gap-2 border-t border-stone-200 pt-3 dark:border-moss-800">
              {user ? (
                <>
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileOpen(false)}
                    className="btn-primary w-full justify-center"
                  >
                    Go to Dashboard
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-secondary w-full justify-center"
                  >
                    Log out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="btn-secondary w-full"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="btn-coral w-full"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
