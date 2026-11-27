import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { eventFormSchema, seatQuantitySchema } from '@/schemas/validation';
import {
  clearConfirmationIdempotencyKey,
  getOrCreateConfirmationIdempotencyKey,
} from '@/services/booking/idempotency';
import { CountdownTimer } from '@/components/ui/UIPrimitives';

describe('SEATURA Unit Validation & Client Guarantees', () => {
  it('validates seat quantities strictly as positive integers', () => {
    expect(seatQuantitySchema.safeParse(1).success).toBe(true);
    expect(seatQuantitySchema.safeParse(5).success).toBe(true);
    expect(seatQuantitySchema.safeParse(0).success).toBe(false);
    expect(seatQuantitySchema.safeParse(-3).success).toBe(false);
    expect(seatQuantitySchema.safeParse(1.5).success).toBe(false);
    expect(seatQuantitySchema.safeParse(Number.NaN).success).toBe(false);
    expect(seatQuantitySchema.safeParse(null).success).toBe(false);
    expect(seatQuantitySchema.safeParse(1000).success).toBe(false);
  });

  it('validates event creation schema and rejects invalid capacities', () => {
    const valid = eventFormSchema.safeParse({
      title: 'Architectural Gala Night',
      description: 'An evening of chamber music and spatial lighting in the main hall.',
      category: 'Music',
      coverImage: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819',
      venue: 'Lyric Pavilion',
      city: 'Bengaluru',
      country: 'India',
      eventDate: '2026-12-20',
      startTime: '19:30',
      endTime: '22:00',
      capacity: 150,
      status: 'published',
    });
    expect(valid.success).toBe(true);

    expect(
      eventFormSchema.safeParse({ ...valid.data, capacity: 0 }).success
    ).toBe(false);
    expect(
      eventFormSchema.safeParse({ ...valid.data, capacity: -10 }).success
    ).toBe(false);
    expect(
      eventFormSchema.safeParse({ ...valid.data, capacity: 12.5 }).success
    ).toBe(false);
  });

  it('persists the same confirmation idempotency key across retries until cleared', () => {
    const holdId = 'hold-unit-test-123';
    clearConfirmationIdempotencyKey(holdId);

    const first = getOrCreateConfirmationIdempotencyKey(holdId);
    const retry = getOrCreateConfirmationIdempotencyKey(holdId);
    expect(first).toBe(retry);
    expect(first.length).toBeGreaterThanOrEqual(8);

    clearConfirmationIdempotencyKey(holdId);
    const afterClear = getOrCreateConfirmationIdempotencyKey(holdId);
    expect(afterClear).not.toBe(first);
    clearConfirmationIdempotencyKey(holdId);
  });

  it('renders expired hold state when countdown passes zero', () => {
    render(React.createElement(CountdownTimer, { expiresAt: Date.now() - 5000 }));
    expect(screen.getByText(/Hold expired/i)).toBeInTheDocument();
  });
});

