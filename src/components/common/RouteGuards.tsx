import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Ban } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, authReady, isBlocked } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="h-9 w-9 rounded-full border-2 border-[#8B5CF6] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  if (isBlocked) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-6 pt-20">
        <div className="max-w-md w-full rounded-2xl bg-[#11111A] border border-white/10 p-8 text-center">
          <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-[#E50914]/15 flex items-center justify-center">
            <Ban className="h-6 w-6 text-[#E50914]" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">Account Restricted</h1>
          <p className="mt-2 text-sm text-[#A1A1B5]">
            Your account has been suspended by an administrator. Contact support if you believe this is a mistake.
          </p>
          <Link to="/" className="mt-6 inline-block rounded-lg bg-[#8B5CF6] px-5 py-2.5 text-sm font-semibold text-white">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, authReady, isAdmin } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="h-9 w-9 rounded-full border-2 border-[#8B5CF6] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
