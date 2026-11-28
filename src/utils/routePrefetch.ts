const prefetched = new Set<string>();

const ROUTE_PREFETCHERS: Array<{ match: (path: string) => boolean; load: () => Promise<unknown> }> = [
  { match: (p) => p === '/', load: () => import('@/pages/public/HomePage') },
  { match: (p) => p === '/events', load: () => import('@/pages/public/EventsPage') },
  { match: (p) => p.startsWith('/events/'), load: () => import('@/pages/public/EventDetailPage') },
  { match: (p) => p === '/login' || p === '/register', load: () => import('@/pages/auth/AuthPages') },
  { match: (p) => p === '/about', load: () => import('@/pages/public/StaticPages') },
  {
    match: (p) =>
      p.startsWith('/dashboard') ||
      p.startsWith('/my-') ||
      p.startsWith('/saved') ||
      p.startsWith('/profile') ||
      p.startsWith('/booking/') ||
      p.startsWith('/hold/'),
    load: () => import('@/pages/user/UserPages'),
  },
  { match: (p) => p.startsWith('/organizer'), load: () => import('@/pages/organizer/OrganizerPages') },
  { match: (p) => p.startsWith('/admin'), load: () => import('@/pages/admin/AdminPages') },
];

/**
 * Warms the JS chunk for a destination route on pointer hover/focus so
 * transitions feel instantaneous across public and authenticated pages.
 */
export function prefetchRoute(path: string): void {
  const loader = ROUTE_PREFETCHERS.find((r) => r.match(path));
  if (!loader) return;
  const key = loader.match.toString();
  if (prefetched.has(key)) return;
  prefetched.add(key);
  loader.load().catch(() => {
    prefetched.delete(key);
  });
}

