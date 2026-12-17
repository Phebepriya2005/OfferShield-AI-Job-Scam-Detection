import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { PageLoader } from "./Spinner";

function Forbidden() {
  return (
    <div className="card mx-auto mt-10 max-w-lg text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-navy-400" aria-hidden="true" />
      <h1 className="mt-4 text-xl font-semibold text-navy-900">You do not have access to this page</h1>
      <p className="mt-2 text-sm text-navy-500">
        This area is only available to accounts with a different role.
      </p>
      <Link to="/dashboard" className="btn-primary mt-6">
        Back to dashboard
      </Link>
    </div>
  );
}

/** Pages for logged-in users. Pass `roles` to limit them to certain roles. */
export function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (roles && !roles.includes(user.role)) return <Forbidden />;
  return <Outlet />;
}

/** Pages like Login and Register: logged-in users are sent onward. */
export function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader />;
  if (user) {
    return <Navigate to={location.state?.from?.pathname || "/dashboard"} replace />;
  }
  return <Outlet />;
}