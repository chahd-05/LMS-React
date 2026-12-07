import { Navigate, Outlet } from "react-router";
import { useSelector } from "react-redux";

import {
  selectAuth,
  selectIsAuthenticated,
} from "../../features/auth/authSlice";
import Loading from "../common/Loading";

function ProtectedView({ allowedRoles }) {
  const { user, loading, error } = useSelector(selectAuth);
  const isAuthenticated = useSelector(selectIsAuthenticated);

  if (loading) {
    return <Loading message="Verifying your session..." />;
  }

  if (error && !isAuthenticated) {
    return (
      <main className="page">
        <p className="error-message" role="alert">{error}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
        >
          Retry session verification
        </button>
      </main>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/403" replace />;
  }

  return <Outlet />;
}

export default ProtectedView;