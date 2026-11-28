import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SeaturaLogo } from '@/components/branding/SeaturaLogo';
import { EventCard } from '@/components/events/EventCard';
import { CountdownTimer } from '@/components/ui/UIPrimitives';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext';
import { NotFoundPage, AccessDeniedPage } from '@/pages/public/StaticPages';
import type { SeaturaEvent } from '@/types/domain';
import { generateSeatLabels, isEventBookingClosed } from '@/utils/seatLayout';
import { toggleSessionSavedId, getSessionSavedIds } from '@/utils/savedEventsSession';
import { Hero3DArchitecturalFallback } from '@/components/three/EventArenaScene';
import { SolarisDashboardVisual } from '@/components/three/SolarisDashboardVisual';

const ThemeToggleHarness = () => {
  const { theme, toggleTheme } = useTheme();
  return (
    <button type="button" onClick={toggleTheme}>
      Theme: {theme}
    </button>
  );
};

describe('SEATURA UI Components & Route Pages', () => {
  it('renders SeaturaLogo variants with unique SVG gradient IDs', () => {
    const { container } = render(
      <>
        <SeaturaLogo variant="horizontal" theme="light" />
        <SeaturaLogo variant="full" theme="dark" />
      </>
    );
    const grads = container.querySelectorAll('linearGradient');
    expect(grads.length).toBe(2);
    expect(grads[0].id).not.toBe(grads[1].id);
  });

  it('toggles light and dark theme class on documentElement', () => {
    render(
      <ThemeProvider>
        <ThemeToggleHarness />
      </ThemeProvider>
    );
    const btn = screen.getByRole('button', { name: /Theme:/i });
    expect(btn).toHaveTextContent('Theme: dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.click(btn);
    expect(btn).toHaveTextContent('Theme: light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('calls onExpired at most once when countdown reaches zero', async () => {
    vi.useFakeTimers();
    const onExpired = vi.fn();
    render(<CountdownTimer expiresAt={Date.now() - 1000} onExpired={onExpired} />);
    await vi.advanceTimersByTimeAsync(5000);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Hold expired/i)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('renders EventCard with accurate live availability calculation', () => {
    const sampleEvent: SeaturaEvent = {
      eventId: 'ev-1',
      title: 'Symphony Under The Stars',
      slug: 'symphony',
      description: 'Open air orchestral performance.',
      category: 'Music',
      coverImage: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819',
      gallery: [],
      organizerId: 'org-1',
      organizerName: 'Aarav Mehta',
      venue: 'Grand Lyric Hall',
      city: 'Bengaluru',
      country: 'India',
      eventDate: '2026-12-20',
      startTime: '19:30',
      endTime: '22:00',
      pricePerSeat: 799,
      currency: 'INR',
      capacity: 100,
      activeHeldSeats: 8,
      confirmedSeats: 22,
      availableSeats: 70,
      status: 'published',
      createdAt: 1000,
      updatedAt: 1000,
    };

    render(
      <MemoryRouter>
        <AuthProvider>
          <EventCard event={sampleEvent} />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('Symphony Under The Stars')).toBeInTheDocument();
    expect(screen.getByText('70 / 100 open')).toBeInTheDocument();
    expect(screen.getByText(/Confirmed: 22/i)).toBeInTheDocument();
  });

  it('renders NotFoundPage and AccessDeniedPage cleanly', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
        <AccessDeniedPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Page Not Found')).toBeInTheDocument();
    expect(screen.getByText('Access Denied')).toBeInTheDocument();
  });

  it('generates seat labels, detects closed schedules, and toggles session saved state', () => {
    const labels = generateSeatLabels(20);
    expect(labels[0]).toBe('A1');
    expect(labels[14]).toBe('B1');
    expect(labels.length).toBe(20);

    expect(isEventBookingClosed({ status: 'closed' })).toBe(true);
    expect(isEventBookingClosed({ status: 'published', bookingClosesAt: Date.now() - 1000 })).toBe(true);
    expect(isEventBookingClosed({ status: 'published', bookingClosesAt: Date.now() + 60000 })).toBe(false);

    toggleSessionSavedId('ev-favor-test', 'u-1');
    expect(getSessionSavedIds('u-1')).toContain('ev-favor-test');
    toggleSessionSavedId('ev-favor-test', 'u-1');
    expect(getSessionSavedIds('u-1')).not.toContain('ev-favor-test');
  });

  it('renders Hero3DArchitecturalFallback and SolarisDashboardVisual without WebGL dependency', () => {
    render(
      <>
        <Hero3DArchitecturalFallback
          capacity={120}
          availableSeats={90}
          activeHeldSeats={6}
          confirmedSeats={24}
        />
        <SolarisDashboardVisual
          role="organizer"
          greeting="Organizer Hub"
          headlineStatLabel="Net Revenue"
          headlineStatValue="₹7,193"
          headlineSubtext="Live seat velocity"
          accentCardTitle="Fill Rate"
          accentCardValue="42%"
          accentCardSubtitle="Booked + held"
          gaugeLabel="Seat Utilization"
          gaugePercent={42}
          gaugeDetailA="24 Confirmed"
          gaugeDetailB="6 Active Holds"
          callouts={[
            { label: 'OPEN', value: '90', accent: 'emerald' },
            { label: 'HELD', value: '6', accent: 'amber' },
            { label: 'BOOKED', value: '24', accent: 'coral' },
            { label: 'TOTAL', value: '120', accent: 'cyan' },
          ]}
          pillars={[{ label: 'HYD', value: 24, maxValue: 100, displayValue: '24', color: '#FF5C7A' }]}
          waveValues={[12, 18, 26, 34]}
          feedTitle="Live Telemetry"
          feedItems={[{ id: 'f1', title: 'Booking confirmed', detail: '2 seats', timeLabel: 'Now', status: 'success' }]}
        />
      </>
    );

    expect(screen.getByText(/3D Venue Engine Live/i)).toBeInTheDocument();
    expect(screen.getByText(/Organizer Hub/i)).toBeInTheDocument();
    expect(screen.getByText(/₹7,193/i)).toBeInTheDocument();
    expect(screen.getByText(/Booking confirmed/i)).toBeInTheDocument();
  });
});
