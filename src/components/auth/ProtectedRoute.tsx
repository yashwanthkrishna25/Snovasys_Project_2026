import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { useAuth } from '@/contexts/AuthContext';
import type { UserRole } from '@/types/domain';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const { user, role, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-100 text-moss dark:bg-[#0F1410] dark:text-stone-100">
        <SeaturaLoader label="Verifying your SEATURA session…" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    // Route admins or organizers cleanly to their own home workspace instead of Access Denied when visiting another role URL
    if (role === 'admin' && location.pathname.startsWith('/organizer')) {
      return <Navigate to="/admin/dashboard" replace />;
    }
    if (role === 'organizer' && location.pathname.startsWith('/admin')) {
      return <Navigate to="/organizer/dashboard" replace />;
    }
    return <Navigate to="/access-denied" replace />;
  }

  return <>{children}</>;
};

