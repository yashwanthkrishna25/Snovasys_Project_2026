import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';

export const AboutPage: React.FC = () => (
  <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
    <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">About Us</span>
    <h1 className="mt-2 font-serif text-4xl font-semibold text-moss">
      Every Seat. Every Moment.
    </h1>
    <p className="mt-5 text-base leading-relaxed text-stone-600">
      SEATURA is a concurrency-safe event discovery and reservation platform engineered for the
      Snovasys Fresher Hiring Challenge 2026. Rather than relying on fragile client-side checks,
      SEATURA serializes every hold, confirmation, expiration, and cancellation inside atomic
      Firestore transactions backed by Cloud Functions.
    </p>
    <div className="mt-10 grid gap-6 sm:grid-cols-2">
      <div className="card-editorial p-6">
        <h2 className="font-serif text-xl font-semibold text-moss">Strict No-Oversell Guarantee</h2>
        <p className="mt-2 text-sm text-stone-600">
          Each event document acts as the shared serialization point so active holds plus confirmed
          bookings never exceed capacity even under parallel traffic bursts.
        </p>
      </div>
      <div className="card-editorial p-6">
        <h2 className="font-serif text-xl font-semibold text-moss">Idempotent Confirmations</h2>
        <p className="mt-2 text-sm text-stone-600">
          Network retries reuse deterministic idempotency records committed atomically alongside
          each booking, ensuring duplicate charges or duplicate tickets never occur.
        </p>
      </div>
    </div>
  </div>
);

export const ContactPage: React.FC = () => {
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 lg:px-8">
      <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">Concierge</span>
      <h1 className="mt-2 font-serif text-4xl font-semibold text-moss">Contact SEATURA</h1>
      <p className="mt-3 text-sm text-stone-600">
        Questions about hosting an event or verifying an enterprise reservation? Reach our team.
      </p>

      {submitted ? (
        <div className="card-editorial mt-8 p-8 text-center">
          <SeaturaIcon name="success" size={36} className="mx-auto text-status-success" />
          <h2 className="mt-3 font-serif text-2xl font-semibold text-moss">Message Received</h2>
          <p className="mt-2 text-sm text-stone-600">
            Thank you for reaching out. Our concierge desk will respond via email.
          </p>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
          }}
          className="card-editorial mt-8 space-y-4 p-6 sm:p-8"
        >
          <div>
            <label className="block text-xs font-medium text-moss">Full Name</label>
            <input required type="text" className="input-editorial mt-1.5" placeholder="Your name" />
          </div>
          <div>
            <label className="block text-xs font-medium text-moss">Email</label>
            <input
              required
              type="email"
              className="input-editorial mt-1.5"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-moss">Message</label>
            <textarea
              required
              rows={4}
              className="input-editorial mt-1.5"
              placeholder="Tell us about your event or inquiry…"
            />
          </div>
          <button type="submit" className="btn-coral w-full py-3">
            Send Inquiry
          </button>
        </form>
      )}
    </div>
  );
};

export const PrivacyPage: React.FC = () => (
  <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8 space-y-4">
    <h1 className="font-serif text-4xl font-semibold text-moss">Privacy Policy</h1>
    <p className="text-sm leading-relaxed text-stone-600">
      SEATURA stores only the authentication details, profile attributes, temporary seat holds, and
      booking records required to deliver secure event reservations. Private hold and booking
      documents are isolated by strict Firestore Security Rules and server-side ownership checks.
    </p>
    <p className="text-sm leading-relaxed text-stone-600">
      Passwords are handled exclusively by Firebase Authentication and are never stored in Firestore.
    </p>
  </div>
);

export const TermsPage: React.FC = () => (
  <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8 space-y-4">
    <h1 className="font-serif text-4xl font-semibold text-moss">Terms &amp; Conditions</h1>
    <p className="text-sm leading-relaxed text-stone-600">
      Temporary seat holds remain valid for 120 seconds from server creation time. Unconfirmed holds
      automatically expire and return seats to public inventory. Confirmed bookings may be cancelled
      by the booking owner or authorized administrators subject to event rules.
    </p>
  </div>
);

export const AccessDeniedPage: React.FC = () => (
  <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-status-error/15 text-status-error">
      <SeaturaIcon name="error" size={28} />
    </div>
    <h1 className="mt-5 font-serif text-3xl font-semibold text-moss">Access Denied</h1>
    <p className="mt-2 text-sm text-stone-600">
      Your account does not have the required role permissions to view this area.
    </p>
    <div className="mt-6 flex gap-3">
      <Link to="/" className="btn-secondary">
        Go Home
      </Link>
      <Link to="/events" className="btn-primary">
        Browse Events
      </Link>
    </div>
  </div>
);

export const NotFoundPage: React.FC = () => (
  <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
    <span className="text-xs font-semibold uppercase tracking-[0.22em] text-coral">404</span>
    <h1 className="mt-3 font-serif text-3xl font-semibold text-moss">Page Not Found</h1>
    <p className="mt-2 text-sm text-stone-600">
      The page you are looking for does not exist or may have moved.
    </p>
    <div className="mt-6 flex gap-3">
      <Link to="/" className="btn-secondary">
        Return Home
      </Link>
      <Link to="/events" className="btn-coral">
        Explore Events
      </Link>
    </div>
  </div>
);

