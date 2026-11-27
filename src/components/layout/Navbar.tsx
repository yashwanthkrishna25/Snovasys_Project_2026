import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { SeaturaLogo } from '@/components/branding/SeaturaLogo';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import { useAuth } from '@/contexts/AuthContext';

export const Navbar: React.FC = () => {
  const { user, role, logout } = useAuth();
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
      isActive ? 'text-coral' : 'text-moss/80 hover:text-moss'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-stone-100/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link to="/" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral rounded-lg">
          <SeaturaLogo variant="horizontal" theme="light" />
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
          <NavLink to="/" className={navLinkClass} end>
            Discover
          </NavLink>
          <NavLink to="/events" className={navLinkClass}>
            Events
          </NavLink>
          <Link
            to="/#how-it-works"
            className="text-sm font-medium text-moss/80 hover:text-moss transition-colors"
          >
            How It Works
          </Link>
          <NavLink to="/about" className={navLinkClass}>
            About
          </NavLink>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <Link
                to="/my-holds"
                className="group inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-moss hover:bg-stone-200/60 transition-colors"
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
                className="group inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 py-2 text-xs font-medium text-moss hover:border-moss transition-colors"
                aria-label="Log out"
              >
                <SeaturaIcon name="logout" size={15} />
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-sm font-medium text-moss hover:text-coral transition-colors px-3 py-2">
                Login
              </Link>
              <Link to="/register" className="btn-coral py-2.5 px-5 text-xs">
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-xl border border-stone-200 bg-white p-2 text-moss md:hidden"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-stone-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            <Link to="/" onClick={() => setMobileOpen(false)} className="py-1.5 text-sm font-medium text-moss">
              Discover
            </Link>
            <Link to="/events" onClick={() => setMobileOpen(false)} className="py-1.5 text-sm font-medium text-moss">
              Events
            </Link>
            <Link
              to="/#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 text-sm font-medium text-moss"
            >
              How It Works
            </Link>
            <Link to="/about" onClick={() => setMobileOpen(false)} className="py-1.5 text-sm font-medium text-moss">
              About
            </Link>
            <div className="mt-2 flex flex-col gap-2 border-t border-stone-200 pt-3">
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
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary w-full">
                    Login
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-coral w-full">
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

