import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { SeaturaChatbot } from '@/components/chat/SeaturaChatbot';
import { AppLayout } from '@/components/layout/AppLayout';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';

const HomePage = lazy(() => import('@/pages/public/HomePage').then((m) => ({ default: m.HomePage })));
const EventsPage = lazy(() =>
  import('@/pages/public/EventsPage').then((m) => ({ default: m.EventsPage }))
);
const EventDetailPage = lazy(() =>
  import('@/pages/public/EventDetailPage').then((m) => ({ default: m.EventDetailPage }))
);
const AboutPage = lazy(() =>
  import('@/pages/public/StaticPages').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('@/pages/public/StaticPages').then((m) => ({ default: m.ContactPage }))
);
const PrivacyPage = lazy(() =>
  import('@/pages/public/StaticPages').then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import('@/pages/public/StaticPages').then((m) => ({ default: m.TermsPage }))
);
const AccessDeniedPage = lazy(() =>
  import('@/pages/public/StaticPages').then((m) => ({ default: m.AccessDeniedPage }))
);
const NotFoundPage = lazy(() =>
  import('@/pages/public/StaticPages').then((m) => ({ default: m.NotFoundPage }))
);

const LoginPage = lazy(() =>
  import('@/pages/auth/AuthPages').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('@/pages/auth/AuthPages').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('@/pages/auth/AuthPages').then((m) => ({ default: m.ForgotPasswordPage }))
);

const UserDashboardPage = lazy(() =>
  import('@/pages/user/UserPages').then((m) => ({ default: m.UserDashboardPage }))
);
const MyHoldsPage = lazy(() =>
  import('@/pages/user/UserPages').then((m) => ({ default: m.MyHoldsPage }))
);
const MyBookingsPage = lazy(() =>
  import('@/pages/user/UserPages').then((m) => ({ default: m.MyBookingsPage }))
);
const MyPaymentsPage = lazy(() =>
  import('@/pages/user/UserPages').then((m) => ({ default: m.MyPaymentsPage }))
);
const SavedEventsPage = lazy(() =>
  import('@/pages/user/UserPages').then((m) => ({ default: m.SavedEventsPage }))
);
const BookingDetailPage = lazy(() =>
  import('@/pages/user/UserPages').then((m) => ({ default: m.BookingDetailPage }))
);
const CheckoutHoldPage = lazy(() =>
  import('@/pages/user/UserPages').then((m) => ({ default: m.CheckoutHoldPage }))
);
const ProfilePage = lazy(() =>
  import('@/pages/user/UserPages').then((m) => ({ default: m.ProfilePage }))
);

const OrganizerDashboardPage = lazy(() =>
  import('@/pages/organizer/OrganizerPages').then((m) => ({ default: m.OrganizerDashboardPage }))
);
const OrganizerEventsPage = lazy(() =>
  import('@/pages/organizer/OrganizerPages').then((m) => ({ default: m.OrganizerEventsPage }))
);
const EventFormPage = lazy(() =>
  import('@/pages/organizer/OrganizerPages').then((m) => ({ default: m.EventFormPage }))
);
const OrganizerBookingsPage = lazy(() =>
  import('@/pages/organizer/OrganizerPages').then((m) => ({ default: m.OrganizerBookingsPage }))
);
const OrganizerPaymentsPage = lazy(() =>
  import('@/pages/organizer/OrganizerPages').then((m) => ({ default: m.OrganizerPaymentsPage }))
);
const OrganizerAnalyticsPage = lazy(() =>
  import('@/pages/organizer/OrganizerPages').then((m) => ({ default: m.OrganizerAnalyticsPage }))
);
const OrganizerSettingsPage = lazy(() =>
  import('@/pages/organizer/OrganizerPages').then((m) => ({ default: m.OrganizerSettingsPage }))
);

const AdminDashboardPage = lazy(() =>
  import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminUsersPage = lazy(() =>
  import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminEventsPage = lazy(() =>
  import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminEventsPage }))
);
const AdminBookingsPage = lazy(() =>
  import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminBookingsPage }))
);
const AdminPaymentsPage = lazy(() =>
  import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminPaymentsPage }))
);
const AdminInventoryPage = lazy(() =>
  import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminInventoryPage }))
);
const AdminAuditLogsPage = lazy(() =>
  import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminSettingsPage = lazy(() =>
  import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminLiveMonitorPage = lazy(() =>
  import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminLiveMonitorPage }))
);
const AdminEventFormPage = lazy(() =>
  import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminEventFormPage }))
);

const PageFallback = () => (
  <div className="flex min-h-screen items-center justify-center bg-stone-100 text-moss dark:bg-[#0F1410] dark:text-stone-100">
    <SeaturaLoader />
  </div>
);

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            {/* Public pages with Navbar + Footer */}
            <Route path="/" element={<AppLayout><HomePage /></AppLayout>} />
            <Route path="/events" element={<AppLayout><EventsPage /></AppLayout>} />
            <Route path="/events/:eventId" element={<AppLayout><EventDetailPage /></AppLayout>} />
            <Route path="/about" element={<AppLayout><AboutPage /></AppLayout>} />
            <Route path="/contact" element={<AppLayout><ContactPage /></AppLayout>} />
            <Route path="/privacy" element={<AppLayout><PrivacyPage /></AppLayout>} />
            <Route path="/terms" element={<AppLayout><TermsPage /></AppLayout>} />
            <Route path="/access-denied" element={<AppLayout><AccessDeniedPage /></AppLayout>} />
            <Route path="/login" element={<AppLayout><LoginPage /></AppLayout>} />
            <Route path="/register" element={<AppLayout><RegisterPage /></AppLayout>} />
            <Route path="/forgot-password" element={<AppLayout><ForgotPasswordPage /></AppLayout>} />

            {/* User routes */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <UserDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-holds"
              element={
                <ProtectedRoute>
                  <MyHoldsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-bookings"
              element={
                <ProtectedRoute>
                  <MyBookingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-payments"
              element={
                <ProtectedRoute>
                  <MyPaymentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/saved"
              element={
                <ProtectedRoute>
                  <SavedEventsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/checkout/:holdId"
              element={
                <ProtectedRoute>
                  <AppLayout><CheckoutHoldPage /></AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/booking/:bookingId"
              element={
                <ProtectedRoute>
                  <AppLayout><BookingDetailPage /></AppLayout>
                </ProtectedRoute>
              }
            />

            {/* Organizer routes */}
            <Route
              path="/organizer/dashboard"
              element={
                <ProtectedRoute allowedRoles={['organizer']}>
                  <OrganizerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/events"
              element={
                <ProtectedRoute allowedRoles={['organizer']}>
                  <OrganizerEventsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/events/create"
              element={
                <ProtectedRoute allowedRoles={['organizer']}>
                  <EventFormPage mode="create" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/events/:eventId/edit"
              element={
                <ProtectedRoute allowedRoles={['organizer']}>
                  <EventFormPage mode="edit" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/bookings"
              element={
                <ProtectedRoute allowedRoles={['organizer']}>
                  <OrganizerBookingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/payments"
              element={
                <ProtectedRoute allowedRoles={['organizer']}>
                  <OrganizerPaymentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/analytics"
              element={
                <ProtectedRoute allowedRoles={['organizer']}>
                  <OrganizerAnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/settings"
              element={
                <ProtectedRoute allowedRoles={['organizer']}>
                  <OrganizerSettingsPage />
                </ProtectedRoute>
              }
            />

            {/* Admin routes */}
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/live"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLiveMonitorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminUsersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/events"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminEventsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/events/create"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminEventFormPage mode="create" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/events/:eventId/edit"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminEventFormPage mode="edit" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/bookings"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminBookingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/payments"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminPaymentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/inventory"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminInventoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/audit-logs"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminAuditLogsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/settings"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminSettingsPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<AppLayout><NotFoundPage /></AppLayout>} />
          </Routes>
          <SeaturaChatbot />
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
    </ThemeProvider>
  );
};

export default App;

