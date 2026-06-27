import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useSupabase } from "./hooks/useSupabase";
import Home from "./pages/Home";
import InterviewRoom from "./pages/InterviewRoom";
import Onboarding from "./pages/Onboarding";
import CandidateDashboard from "./pages/CandidateDashboard";
import HireDashboard from "./pages/HireDashboard";

// Auth guard: redirects to / if not logged in
function RequireAuth({ children }) {
  const { user, loading } = useSupabase();
  const location = useLocation();
  
  if (loading) return <AppLoader />;
  if (!user) return <Navigate to="/" state={{ from: location }} replace />;
  return children;
}

// Role guard: redirects to /onboarding if no role selected
function RequireRole({ children, role }) {
  const { user, profile, loading } = useSupabase();
  
  if (loading) return <AppLoader />;
  if (!user) return <Navigate to="/" replace />;
  if (!profile?.account_type) return <Navigate to="/onboarding" replace />;
  if (role && profile.account_type !== role) {
    // Wrong role → send to their correct dashboard
    const redirect = profile.account_type === "candidate" ? "/dashboard" : "/hire";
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
    <BrowserRouter>
      <Routes>
        {/* Public landing page */}
        <Route path="/" element={<Home user={user} onSignIn={signInWithGoogle} />} />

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

        {/* Hirer Dashboard */}
        <Route
          path="/hire"
          element={
            <RequireRole role="hirer">
              <HireDashboard user={user} profile={profile} signOut={signOut} />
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

        {/* Smart redirect: logged-in users going to "/" get sent to dashboard */}
        <Route
          path="/app"
          element={
            !user ? <Navigate to="/" replace /> :
            !profile?.account_type ? <Navigate to="/onboarding" replace /> :
            profile.account_type === "candidate" ? <Navigate to="/dashboard" replace /> :
            <Navigate to="/hire" replace />
          }
        />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
