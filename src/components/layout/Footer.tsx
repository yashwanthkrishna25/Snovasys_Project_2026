import React from 'react';
import { Link } from 'react-router-dom';
import { SeaturaLogo } from '@/components/branding/SeaturaLogo';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-moss-800 bg-moss-950 text-stone-300">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <SeaturaLogo variant="horizontal" theme="dark" showTagline />
            <p className="mt-4 max-w-md text-sm leading-relaxed text-stone-400">
              A premium event discovery and transactional reservation platform built to guarantee
              zero overselling, automatic hold release, and transparent real-time availability.
            </p>
          </div>

          <div>
            <h4 className="font-sans text-xs font-semibold uppercase tracking-[0.18em] text-stone-100">
              Platform
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/events" className="hover:text-coral transition-colors">
                  Browse Events
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-coral transition-colors">
                  About SEATURA
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-coral transition-colors">
                  Create Account
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-coral transition-colors">
                  Contact Concierge
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-sans text-xs font-semibold uppercase tracking-[0.18em] text-stone-100">
              Legal &amp; Trust
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/privacy" className="hover:text-coral transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-coral transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-moss-800 pt-6 text-xs text-stone-500 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} SEATURA. Every Seat. Every Moment.</p>
          <p>Transactional Firestore Inventory Engine &bull; Built for Reliability</p>
        </div>
      </div>
    </footer>
  );
};

