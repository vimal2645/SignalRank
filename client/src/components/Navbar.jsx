import { useState } from "react";
import { Link, useLocation } from "react-router-dom";

export default function Navbar({ user, profile, onSignIn, onSignOut }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const navLinks = [
    { path: "/", label: "Home", icon: "⚡" },
    { path: "/interview", label: "Interview", icon: "🎯" },
    { path: "/dashboard", label: "Dashboard", icon: "📊" },
  ];

  const isActive = (path) => location.pathname === path;

  return (
    <nav className="navbar">
      <div className="navbar-inner">
        {/* Logo */}
        <Link to="/" className="navbar-logo">
          <span className="logo-icon">◇</span>
          <span className="logo-text">SignalRank</span>
        </Link>

        {/* Desktop Navigation */}
        <div className="navbar-links">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`nav-link ${isActive(link.path) ? "nav-link-active" : ""}`}
            >
              <span className="nav-link-icon">{link.icon}</span>
              {link.label}
            </Link>
          ))}
        </div>

        {/* Auth Section */}
        <div className="navbar-auth">
          {user ? (
            <div className="auth-user">
              <div className="user-info">
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name || "User"}
                    className="user-avatar"
                  />
                ) : (
                  <div className="user-avatar-fallback">
                    {(profile?.full_name || user.email || "U")[0].toUpperCase()}
                  </div>
                )}
                <span className="user-name">
                  {profile?.full_name || user.email?.split("@")[0]}
                </span>
                {profile?.role && (
                  <span className={`role-badge role-${profile.role}`}>
                    {profile.role}
                  </span>
                )}
              </div>
              <button onClick={onSignOut} className="btn btn-ghost btn-sm">
                Sign Out
              </button>
            </div>
          ) : (
            <button onClick={onSignIn} className="btn btn-primary btn-sm">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="google-icon">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
              </svg>
              Sign in with Google
            </button>
          )}
        </div>

        {/* Mobile Toggle */}
        <button
          className="mobile-toggle"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle menu"
        >
          <span className={`hamburger ${mobileOpen ? "open" : ""}`} />
        </button>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="mobile-menu">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`mobile-link ${isActive(link.path) ? "mobile-link-active" : ""}`}
              onClick={() => setMobileOpen(false)}
            >
              <span>{link.icon}</span>
              {link.label}
            </Link>
          ))}
          {!user && (
            <button onClick={onSignIn} className="btn btn-primary mobile-cta">
              Sign in with Google
            </button>
          )}
        </div>
      )}
    </nav>
  );
}
