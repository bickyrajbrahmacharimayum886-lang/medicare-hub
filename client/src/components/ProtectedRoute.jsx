import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";

// Guards routes that require login and (optionally) a specific role.
// NOTE: This is for good UX. Real security is enforced on the Express server.
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 shadow-sm max-w-md mx-auto text-center">
        <p className="text-sm font-semibold text-teal-800">Checking your session...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="bg-white rounded-3xl p-8 shadow-sm max-w-lg mx-auto">
        <span className="inline-block text-xs font-semibold uppercase bg-red-100 text-red-800 px-3 py-1 rounded-full">
          Access denied (403)
        </span>
        <h1 className="text-2xl font-extrabold text-teal-800 mt-3">
          {roles.includes("doctor") ? "Doctor access only" : "Not available for your account"}
        </h1>
        <p className="text-slate-600 mt-2 text-sm">
          You are signed in as <strong>{user.name}</strong> ({user.role}). Only authorized{" "}
          {roles.join(" / ")} accounts can open this page.
        </p>
        <div className="mt-5 flex gap-3 flex-wrap">
          <Link
            to="/"
            className="bg-teal-700 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-teal-800 transition"
          >
            Back to Home
          </Link>
          <Link
            to="/reports"
            className="border border-slate-300 text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-teal-50 transition"
          >
            Go to Report Analyzer
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
