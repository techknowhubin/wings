import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useListings';
import { useRole } from '@/hooks/useRole';
import { Skeleton } from '@/components/ui/skeleton';
import { Shield } from 'lucide-react';

interface ProtectedAdminRouteProps {
  children: React.ReactNode;
}

export function ProtectedAdminRoute({ children }: ProtectedAdminRouteProps) {
  const { user, loading: authLoading } = useAuth();
  const { data: isAdminUser, isLoading: roleLoading } = useIsAdmin(user?.id);
  // useRole gives us the correct dashboard URL for non-admin logged-in roles
  const { dashboard: fallbackDashboard, isLoading: roleInfoLoading } = useRole();

  if (authLoading) return <AdminLoadingScreen />;

  if (!user) {
    localStorage.setItem('intended_url', window.location.pathname + window.location.search);
    return <Navigate to="/auth" replace />;
  }

  if (roleLoading || roleInfoLoading) return <AdminLoadingScreen />;

  if (!isAdminUser) {
    // Send non-admin users to their own dashboard, not to the traveler home
    return <Navigate to={fallbackDashboard} replace />;
  }

  return <>{children}</>;
}

function AdminLoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4 text-muted-foreground">
        <Shield className="h-10 w-10 animate-pulse text-primary-text" />
        <div className="space-y-2 w-48">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/4" />
        </div>
        <p className="text-xs font-medium tracking-widest uppercase">
          Verifying access…
        </p>
      </div>
    </div>
  );
}
