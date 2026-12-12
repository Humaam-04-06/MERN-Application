import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { AuthCheckState } from './AuthCheckState.jsx';

export function ProtectedRoute() {
  const { isAuthenticated, isLoading, isError, refreshUser } = useAuth();
  const location = useLocation();

  if (isLoading || isError) {
    return (
      <AuthCheckState
        isLoading={isLoading}
        isError={isError}
        onRetry={refreshUser}
        loadingLabel="Checking session"
      />
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
