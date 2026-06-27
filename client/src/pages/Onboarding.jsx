import { useState } from "react";
import { useSupabase } from "../hooks/useSupabase";
import { useNavigate } from "react-router-dom";

export default function Onboarding() {
  const { user, supabase } = useSupabase();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSelectRole = async (role) => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ account_type: role })
        .eq("id", user.id);

      if (updateError) throw updateError;

      // Navigate to the correct dashboard
      if (role === "candidate") navigate("/dashboard");
      else navigate("/hire");
    } catch (err) {
      console.error("Error setting role:", err);
      setError(err.message || "Failed to update profile. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="onboarding-page">
      <div className="onboarding-mesh" />

      {/* Floating orbs */}
      <div className="hero-orb hero-orb-1" style={{ opacity: 0.08 }} />
      <div className="hero-orb hero-orb-2" style={{ opacity: 0.08 }} />

      <div className="onboarding-card">
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <div style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.5rem",
            fontFamily: "var(--font-display)",
            fontSize: "1.5rem",
            fontWeight: 800,
            letterSpacing: "-0.03em",
            background: "var(--grad-brand)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text",
            marginBottom: "2rem"
          }}>
            ◆ SignalRank
          </div>
          <h1 className="onboarding-title">
            Welcome to <span className="title-gradient">SignalRank</span>
          </h1>
          <p className="onboarding-sub">
            Choose how you'll use the platform. You can always switch later.
          </p>
        </div>

        {error && (
          <div className="alert-panel alert-error" style={{ marginBottom: "1.5rem" }}>
            <div className="alert-msg">⚠ {error}</div>
          </div>
        )}

        <div className="onboarding-grid">
          {/* Candidate */}
          <button
            className="role-card role-card-candidate"
            onClick={() => handleSelectRole("candidate")}
            disabled={loading}
          >
            <div className="role-card-glow role-card-glow-blue" />
            <div className="role-icon">🚀</div>
            <h2 className="role-title">I'm a Candidate</h2>
            <p className="role-desc">
              Upload your resume, get AI-verified, practice mock interviews, and land your dream role faster.
            </p>
            <div style={{
              marginTop: "1.5rem",
              display: "flex",
              flexWrap: "wrap",
              gap: "0.375rem"
            }}>
              {["Resume AI", "Mock Interview", "Skill Gap Analysis"].map(t => (
                <span key={t} style={{
                  fontSize: "0.7rem",
                  padding: "0.2rem 0.6rem",
                  borderRadius: "100px",
                  background: "rgba(59,130,246,0.1)",
                  color: "#93c5fd",
                  border: "1px solid rgba(59,130,246,0.2)",
                  fontWeight: 600
                }}>{t}</span>
              ))}
            </div>
          </button>

          {/* Hirer */}
          <button
            className="role-card role-card-hirer"
            onClick={() => handleSelectRole("hirer")}
            disabled={loading}
          >
            <div className="role-card-glow role-card-glow-violet" />
            <div className="role-icon">🎯</div>
            <h2 className="role-title">I'm a Hirer</h2>
            <p className="role-desc">
              Review AI-scored candidates, make data-driven hiring decisions, and build your ideal team.
            </p>
            <div style={{
              marginTop: "1.5rem",
              display: "flex",
              flexWrap: "wrap",
              gap: "0.375rem"
            }}>
              {["Candidate Scores", "AI Insights", "Hire/Reject"].map(t => (
                <span key={t} style={{
                  fontSize: "0.7rem",
                  padding: "0.2rem 0.6rem",
                  borderRadius: "100px",
                  background: "rgba(124,58,237,0.1)",
                  color: "#c4b5fd",
                  border: "1px solid rgba(124,58,237,0.2)",
                  fontWeight: 600
                }}>{t}</span>
              ))}
            </div>
          </button>
        </div>

        {loading && (
          <div style={{ textAlign: "center", marginTop: "2rem", color: "var(--text-muted)", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.75rem" }}>
            <div className="spinner" />
            Setting up your account...
          </div>
        )}
      </div>
    </div>
  );
}
