import type { SidebarItem } from '@/components/dashboard/DashboardShell';
import type { UserRole } from '@/types/domain';

export function getRoleWorkspaceNav(role: UserRole): {
  badge: string;
  items: SidebarItem[];
} {
  if (role === 'admin') {
    return {
      badge: 'Admin Command',
      items: [
        { to: '/admin/dashboard', label: 'Overview', icon: 'dashboard', end: true },
        { to: '/admin/live', label: 'Live Monitor', icon: 'analytics' },
        { to: '/admin/users', label: 'Users & Roles', icon: 'users' },
        { to: '/admin/events', label: 'All Events', icon: 'calendar' },
        { to: '/admin/events/create', label: 'Create Event', icon: 'ticket' },
        { to: '/admin/bookings', label: 'All Bookings', icon: 'booking' },
        { to: '/admin/payments', label: 'Payments', icon: 'analytics' },
        { to: '/admin/inventory', label: 'Inventory Audit', icon: 'analytics' },
        { to: '/admin/audit-logs', label: 'Audit Logs', icon: 'booking' },
        { to: '/admin/settings', label: 'Platform Settings', icon: 'settings' },
      ],
    };
  }

  if (role === 'organizer') {
    return {
      badge: 'Organizer Studio',
      items: [
        { to: '/organizer/dashboard', label: 'Overview', icon: 'dashboard', end: true },
        { to: '/organizer/events', label: 'My Events', icon: 'calendar' },
        { to: '/organizer/events/create', label: 'Create Event', icon: 'ticket' },
        { to: '/organizer/bookings', label: 'Bookings', icon: 'booking' },
        { to: '/organizer/payments', label: 'Payments', icon: 'analytics' },
        { to: '/organizer/analytics', label: 'Analytics', icon: 'analytics' },
        { to: '/organizer/settings', label: 'Settings', icon: 'settings' },
      ],
    };
  }

  return {
    badge: 'Attendee Hub',
    items: [
      { to: '/dashboard', label: 'Overview', icon: 'dashboard', end: true },
      { to: '/events', label: '3D Seat Explorer', icon: 'calendar' },
      { to: '/my-holds', label: 'Active Holds', icon: 'clock' },
      { to: '/my-bookings', label: 'My Bookings', icon: 'ticket' },
      { to: '/my-payments', label: 'Payments', icon: 'booking' },
      { to: '/saved', label: 'Saved Events', icon: 'heart' },
      { to: '/profile', label: 'Profile & Settings', icon: 'user' },
    ],
  };
}

