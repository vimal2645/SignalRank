import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useSupabase } from "./hooks/useSupabase";
import { ToastProvider } from "./components/Toast";
import Home from "./pages/Home";
import InterviewRoom from "./pages/InterviewRoom";
import Onboarding from "./pages/Onboarding";
import CandidateDashboard from "./pages/CandidateDashboard";
import HireDashboard from "./pages/HireDashboard";
import HirerDashboard from "./pages/HirerDashboard";
import PublicProfile from "./pages/PublicProfile";

// Auth guard: redirects to / if not logged in
function RequireAuth({ children }) {
  const { user, loading } = useSupabase();
  const location = useLocation();

  if (loading) return <AppLoader />;
  if (!user) return <Navigate to="/" state={{ from: location }} replace />;
  return children;
}

// Role guard: checks profile.role and redirects if wrong role
function RequireRole({ children, role }) {
  const { user, profile, loading } = useSupabase();

  if (loading) return <AppLoader />;
  if (!user) return <Navigate to="/" replace />;

  // Profile loaded but no role → onboarding
  if (!profile?.role) return <Navigate to="/onboarding" replace />;

  // Wrong role → send to correct dashboard
  if (role && profile.role !== role) {
    const redirect = profile.role === "candidate" ? "/dashboard" : "/hire";
    return <Navigate to={redirect} replace />;
  }

  return children;
}

function AppLoader() {
  return (
    <div className="app-loading">
      <div className="loader-3d">
        <div className="loader-cube">
          <div className="cube-face cube-front" />
          <div className="cube-face cube-back" />
          <div className="cube-face cube-left" />
          <div className="cube-face cube-right" />
          <div className="cube-face cube-top" />
          <div className="cube-face cube-bottom" />
        </div>
      </div>
      <span className="loader-text">SignalRank</span>
    </div>
  );
}

export default function App() {
  const { user, profile, loading, signInWithGoogle, signOut } = useSupabase();

  if (loading) return <AppLoader />;

  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          {/* Public landing page */}
          <Route path="/" element={<Home user={user} onSignIn={signInWithGoogle} />} />

          {/* Public profile */}
          <Route path="/profile/:candidateId" element={<PublicProfile />} />

          {/* Onboarding — must be logged in */}
          <Route
            path="/onboarding"
            element={
              <RequireAuth>
                <Onboarding user={user} profile={profile} />
              </RequireAuth>
            }
          />

          {/* Candidate Dashboard */}
          <Route
            path="/dashboard"
            element={
              <RequireRole role="candidate">
                <CandidateDashboard user={user} profile={profile} signOut={signOut} />
              </RequireRole>
            }
          />

          {/* Hirer Dashboard — main view with candidates list */}
          <Route
            path="/hire"
            element={
              <RequireRole role="recruiter">
                <HireDashboard user={user} profile={profile} signOut={signOut} />
              </RequireRole>
            }
          />

          {/* Hirer Dashboard — job management */}
          <Route
            path="/hire/jobs"
            element={
              <RequireRole role="recruiter">
                <HirerDashboard user={user} profile={profile} signOut={signOut} />
              </RequireRole>
            }
          />

          {/* Interview Room — requires auth */}
          <Route
            path="/interview"
            element={
              <RequireAuth>
                <InterviewRoom user={user} />
              </RequireAuth>
            }
          />

          {/* Smart redirect for logged-in users */}
          <Route
            path="/app"
            element={
              !user ? <Navigate to="/" replace /> :
              !profile?.role ? <Navigate to="/onboarding" replace /> :
              profile.role === "candidate" ? <Navigate to="/dashboard" replace /> :
              <Navigate to="/hire" replace />
            }
          />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
