export type SeatVisualStatus = 'available' | 'selected' | 'held' | 'confirmed';

export const SEATS_PER_ROW = 14;
export const MAX_INTERACTIVE_3D_SEATS = 140; // 10 curved rows x 14 seats

export function rowIndexToLabel(rowIdx: number): string {
  let n = rowIdx;
  let label = '';
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

export function indexToSeatLabel(index: number): string {
  const rowIdx = Math.floor(index / SEATS_PER_ROW);
  const seatNum = (index % SEATS_PER_ROW) + 1;
  return `${rowIndexToLabel(rowIdx)}${seatNum}`;
}

export function generateSeatLabels(capacity: number, maxSeats = MAX_INTERACTIVE_3D_SEATS): string[] {
  const count = Math.max(0, Math.min(capacity, maxSeats));
  const labels: string[] = [];
  for (let i = 0; i < count; i++) {
    labels.push(indexToSeatLabel(i));
  }
  return labels;
}

export function isEventBookingClosed(event: {
  status?: string;
  bookingClosesAt?: number | null;
}): boolean {
  if (event.status === 'closed' || event.status === 'archived' || event.status === 'cancelled') {
    return true;
  }
  if (event.bookingClosesAt && Date.now() >= Number(event.bookingClosesAt)) {
    return true;
  }
  return false;
}

