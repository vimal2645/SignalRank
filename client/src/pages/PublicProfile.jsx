import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import ScoreChart from "../components/ScoreChart";

export default function PublicProfile() {
  const { candidateId } = useParams();
  const [profile, setProfile] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        // Fetch public profile
        const { data: profileData, error: profileErr } = await supabase
          .from("profiles")
          .select("id, full_name, email, role, company, avatar_url, created_at")
          .eq("id", candidateId)
          .single();

        if (profileErr) throw profileErr;
        setProfile(profileData);

        // Fetch scored assessments
        const { data: asmtData } = await supabase
          .from("assessments")
          .select("id, total_score, skill_scores, ai_summary, strengths, status, created_at, job_postings(title, company)")
          .eq("candidate_id", candidateId)
          .in("status", ["scored", "reviewed"])
          .order("created_at", { ascending: false })
          .limit(5);

        setAssessments(asmtData || []);
      } catch (err) {
        console.error(err);
        setError("Profile not found or not public.");
      } finally {
        setLoading(false);
      }
    }
    if (candidateId) load();
  }, [candidateId]);

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-0)" }}>
        <div style={{ textAlign: "center", color: "var(--text-muted)" }}>
          <div className="spinner" style={{ margin: "0 auto 1rem", width: 32, height: 32 }} />
          <p>Loading profile…</p>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-0)" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: "4rem", marginBottom: "1rem" }}>👤</div>
          <h2 style={{ color: "var(--text-primary)", marginBottom: "0.5rem" }}>Profile Not Found</h2>
          <p style={{ color: "var(--text-muted)", marginBottom: "1.5rem" }}>
            {error || "This profile doesn't exist or isn't public."}
          </p>
          <Link to="/" className="btn btn-primary">← Home</Link>
        </div>
      </div>
    );
  }

  const bestAssessment = assessments[0];
  const avgScore = assessments.length > 0
    ? Math.round(assessments.reduce((s, a) => s + (a.total_score || 0), 0) / assessments.length)
    : null;

  // Aggregate skills from all assessments
  const allSkills = {};
  assessments.forEach(a => {
    if (a.skill_scores) {
      Object.entries(a.skill_scores).forEach(([k, v]) => {
        if (!allSkills[k] || v > allSkills[k]) allSkills[k] = v;
      });
    }
  });

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-0)", padding: "2rem 1rem" }}>
      {/* Navbar */}
      <nav style={{
        maxWidth: 900, margin: "0 auto 2rem",
        display: "flex", justifyContent: "space-between", alignItems: "center"
      }}>
        <Link to="/" style={{
          fontFamily: "var(--font-display)", fontWeight: 800, fontSize: "1.25rem",
          background: "var(--grad-brand)", WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent", backgroundClip: "text",
          textDecoration: "none"
        }}>
          ◆ SignalRank
        </Link>
        <Link to="/" className="btn btn-ghost btn-sm">← Back</Link>
      </nav>

      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        {/* Profile Header */}
        <div style={{
          background: "linear-gradient(145deg, rgba(15,26,51,0.95), rgba(10,18,37,0.98))",
          border: "1px solid var(--glass-border)",
          borderRadius: "var(--radius-xl)",
          padding: "2.5rem",
          marginBottom: "1.5rem",
          boxShadow: "var(--shadow-card)",
          display: "flex", gap: "2rem", alignItems: "center", flexWrap: "wrap"
        }}>
          {/* Avatar */}
          <div style={{
            width: 80, height: 80, borderRadius: "50%",
            background: "var(--grad-brand)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "2rem", fontWeight: 800, color: "white",
            fontFamily: "var(--font-display)",
            flexShrink: 0,
            boxShadow: "0 0 24px rgba(59,130,246,0.3)",
          }}>
            {profile.avatar_url
              ? <img src={profile.avatar_url} alt="" style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} />
              : (profile.full_name?.[0] || profile.email?.[0] || "C").toUpperCase()
            }
          </div>

          <div style={{ flex: 1 }}>
            <h1 style={{
              fontFamily: "var(--font-display)", fontSize: "2rem", fontWeight: 900,
              letterSpacing: "-0.03em", color: "var(--text-primary)", marginBottom: "0.25rem"
            }}>
              {profile.full_name || "Anonymous Candidate"}
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9375rem" }}>
              {profile.email}
            </p>
            <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <span style={{
                fontSize: "0.75rem", padding: "0.2rem 0.75rem", borderRadius: "100px",
                background: "rgba(59,130,246,0.1)", color: "#93c5fd",
                border: "1px solid rgba(59,130,246,0.2)", fontWeight: 600
              }}>
                ✓ SignalRank Verified
              </span>
              <span style={{
                fontSize: "0.75rem", padding: "0.2rem 0.75rem", borderRadius: "100px",
                background: "rgba(16,185,129,0.1)", color: "#34d399",
                border: "1px solid rgba(16,185,129,0.2)", fontWeight: 600
              }}>
                {assessments.length} Assessment{assessments.length !== 1 ? "s" : ""}
              </span>
            </div>
          </div>

          {/* Score summary */}
          {avgScore !== null && (
            <div style={{ textAlign: "center" }}>
              <div style={{
                fontFamily: "var(--font-display)", fontSize: "3.5rem", fontWeight: 900,
                letterSpacing: "-0.04em",
                background: avgScore >= 80 ? "linear-gradient(135deg, #34d399, #10b981)"
                  : avgScore >= 60 ? "linear-gradient(135deg, #fbbf24, #f59e0b)"
                  : "linear-gradient(135deg, #f87171, #ef4444)",
                WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}>
                {avgScore}
              </div>
              <div style={{ color: "var(--text-muted)", fontSize: "0.75rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Avg Score
              </div>
            </div>
          )}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
          {/* Skill Radar */}
          {bestAssessment?.skill_scores && Object.keys(bestAssessment.skill_scores).length > 0 && (
            <div style={{
              background: "linear-gradient(145deg, rgba(15,26,51,0.9), rgba(10,18,37,0.95))",
              border: "1px solid var(--glass-border)", borderRadius: "var(--radius-xl)", padding: "2rem"
            }}>
              <h2 style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: "1.5rem", fontSize: "1rem" }}>
                🎯 Best Performance
              </h2>
              <ScoreChart
                skillScores={bestAssessment.skill_scores}
                totalScore={bestAssessment.total_score}
                size={200}
              />
              {bestAssessment.ai_summary && (
                <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", lineHeight: 1.65, marginTop: "1.25rem" }}>
                  {bestAssessment.ai_summary}
                </p>
              )}
            </div>
          )}

          {/* Top Skills & Strengths */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {Object.keys(allSkills).length > 0 && (
              <div style={{
                background: "linear-gradient(145deg, rgba(15,26,51,0.9), rgba(10,18,37,0.95))",
                border: "1px solid var(--glass-border)", borderRadius: "var(--radius-xl)", padding: "1.75rem"
              }}>
                <h2 style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: "1.25rem", fontSize: "1rem" }}>
                  ⚡ Verified Skills
                </h2>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.625rem" }}>
                  {Object.entries(allSkills)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 6)
                    .map(([skill, score]) => (
                      <div key={skill} style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                        <span style={{ color: "var(--text-secondary)", fontSize: "0.875rem", width: 120, flexShrink: 0, textTransform: "capitalize" }}>
                          {skill.replace(/_/g, " ")}
                        </span>
                        <div style={{ flex: 1, height: 6, background: "var(--bg-3)", borderRadius: 3, overflow: "hidden" }}>
                          <div style={{
                            height: "100%", borderRadius: 3, transition: "width 0.8s ease",
                            width: `${score}%`,
                            background: score >= 80 ? "var(--accent-emerald)"
                              : score >= 60 ? "var(--accent-blue)"
                              : "var(--accent-amber)"
                          }} />
                        </div>
                        <span style={{ color: "var(--text-primary)", fontSize: "0.875rem", fontWeight: 700, width: 32, textAlign: "right" }}>
                          {score}
                        </span>
                      </div>
                    ))
                  }
                </div>
              </div>
            )}

            {/* Strengths */}
            {bestAssessment?.strengths?.length > 0 && (
              <div style={{
                background: "linear-gradient(145deg, rgba(15,26,51,0.9), rgba(10,18,37,0.95))",
                border: "1px solid rgba(16,185,129,0.2)", borderRadius: "var(--radius-xl)", padding: "1.75rem"
              }}>
                <h2 style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: "1rem", fontSize: "1rem" }}>
                  💪 Key Strengths
                </h2>
                {bestAssessment.strengths.map((s, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: "0.625rem", marginBottom: "0.5rem" }}>
                    <span style={{ color: "#34d399", fontSize: "0.75rem" }}>✦</span>
                    <span style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>{s}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Interview History */}
        {assessments.length > 0 && (
          <div style={{
            background: "linear-gradient(145deg, rgba(15,26,51,0.9), rgba(10,18,37,0.95))",
            border: "1px solid var(--glass-border)", borderRadius: "var(--radius-xl)", padding: "2rem", marginTop: "1.5rem"
          }}>
            <h2 style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: "1.25rem", fontSize: "1rem" }}>
              📋 Interview History
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {assessments.map((a) => (
                <div key={a.id} style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                  padding: "1rem 1.25rem",
                  background: "rgba(255,255,255,0.02)",
                  border: "1px solid var(--glass-border)",
                  borderRadius: "var(--radius-lg)", gap: "1rem"
                }}>
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: "0.9375rem" }}>
                      {a.job_postings?.title || "Technical Assessment"}
                    </div>
                    <div style={{ color: "var(--text-muted)", fontSize: "0.8125rem", marginTop: "0.125rem" }}>
                      {a.job_postings?.company || "SignalRank"}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    {a.total_score && (
                      <div style={{
                        fontFamily: "var(--font-display)", fontSize: "1.5rem", fontWeight: 900,
                        color: a.total_score >= 80 ? "#34d399" : a.total_score >= 60 ? "#fbbf24" : "#f87171"
                      }}>
                        {a.total_score}<span style={{ fontSize: "0.875rem", color: "var(--text-muted)", fontWeight: 400 }}>/100</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div style={{ textAlign: "center", marginTop: "2rem", color: "var(--text-muted)", fontSize: "0.8125rem" }}>
          Verified by <span style={{ background: "var(--grad-brand)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", fontWeight: 700 }}>SignalRank AI</span>
        </div>
      </div>
    </div>
  );
}
