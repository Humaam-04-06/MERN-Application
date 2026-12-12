import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { AuthCheckState } from './AuthCheckState.jsx';

export function AdminRoute() {
  const { isAuthenticated, isAdmin, isLoading, isError, refreshUser } = useAuth();

  if (isLoading || isError) {
    return (
      <AuthCheckState
        isLoading={isLoading}
        isError={isError}
        onRetry={refreshUser}
        loadingLabel="Verifying permissions"
      />
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
