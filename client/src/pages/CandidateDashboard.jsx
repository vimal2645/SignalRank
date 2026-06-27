import { useState, useRef, useEffect, useCallback } from "react";
import { supabase } from "../lib/supabase";

const API_BASE = import.meta.env.VITE_API_URL || "";

export default function CandidateDashboard({ user, profile, signOut }) {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [result, setResult] = useState(null); // Parsed resume data

  const onResumeResult = (res) => {
    setResult(res);
    // Auto-navigate to prep kit after successful parse
    setTimeout(() => setActiveTab("prep"), 300);
  };

  return (
    <div className="candidate-layout">
      {/* ── 3D Sidebar ── */}
      <aside className="sidebar-3d">
        <div className="sidebar-brand">
          <div className="sidebar-brand-name">◆ SignalRank</div>
          <div className="sidebar-brand-sub">Candidate Portal</div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`sidebar-nav-item ${activeTab === item.id ? "active" : ""}`}
              onClick={() => setActiveTab(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
              {item.id === "prep" && result && (
                <span style={{
                  marginLeft: "auto",
                  width: 8, height: 8,
                  borderRadius: "50%",
                  background: "#22c55e",
                  boxShadow: "0 0 8px #22c55e",
                  flexShrink: 0
                }} />
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-user">
          <div className="sidebar-avatar">
            {(profile?.full_name?.[0] || user?.email?.[0] || "C").toUpperCase()}
          </div>
          <div style={{ overflow: "hidden", flex: 1 }}>
            <div className="sidebar-user-name" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {profile?.full_name || "Candidate"}
            </div>
            <div className="sidebar-user-email" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {user?.email}
            </div>
            {signOut && (
              <button className="sidebar-signout" onClick={signOut}>Sign out</button>
            )}
          </div>
        </div>
      </aside>

      {/* ── Main Content ── */}
      <main className="dashboard-main-content">
        {activeTab === "dashboard" && (
          <DashboardOverview
            user={user}
            result={result}
            onGoToVet={() => setActiveTab("vet")}
          />
        )}
        {activeTab === "vet" && (
          <VetResumeView
            user={user}
            result={result}
            setResult={onResumeResult}
          />
        )}
        {activeTab === "prep" && (
          <PrepKitView result={result} onGoToVet={() => setActiveTab("vet")} />
        )}
        {activeTab === "mock" && (
          <MockInterviewView user={user} result={result} onGoToVet={() => setActiveTab("vet")} />
        )}
      </main>
    </div>
  );
}

const NAV_ITEMS = [
  { id: "dashboard", icon: "⊞", label: "Dashboard" },
  { id: "vet",       icon: "⬆", label: "Resume Parser" },
  { id: "prep",      icon: "📊", label: "Prep Kit" },
  { id: "mock",      icon: "🤖", label: "Mock Interview" },
];

/* ── Dashboard Overview ── */
function DashboardOverview({ user, result, onGoToVet }) {
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      try {
        const { data, error } = await supabase
          .from("assessments")
          .select("*, job_postings(title, company)")
          .eq("candidate_id", user.id)
          .order("created_at", { ascending: false });
        if (!error && data) setAssessments(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    if (user?.id) fetch();
    else setLoading(false);
  }, [user]);

  return (
    <div style={{ maxWidth: 960 }}>
      {/* Header */}
      <div style={{ marginBottom: "2.5rem" }}>
        <h1 style={{
          fontFamily: "var(--font-display)",
          fontSize: "2.25rem",
          fontWeight: 900,
          letterSpacing: "-0.04em",
          color: "var(--text-primary)",
          marginBottom: "0.375rem"
        }}>
          Welcome back{result?.candidate_name ? `, ${result.candidate_name.split(" ")[0]}` : ""}!
        </h1>
        <p style={{ color: "var(--text-secondary)", fontSize: "1rem" }}>
          Your AI-powered career command center.
        </p>
      </div>

      {/* Stats */}
      <div className="overview-grid" style={{ marginBottom: "2rem" }}>
        <div className="stat-card-3d">
          <div className="stat-card-label">Total Interviews</div>
          <div className="stat-card-value">{assessments.length}</div>
          <div className="stat-card-glow stat-glow-blue" />
        </div>
        <div className="stat-card-3d">
          <div className="stat-card-label">Resume Status</div>
          <div className="stat-card-value" style={{
            fontSize: "1.25rem",
            color: result ? "var(--accent-emerald)" : "var(--accent-amber)"
          }}>
            {result ? "✓ Analyzed" : "⟳ Pending"}
          </div>
          <div className="stat-card-glow" style={{ background: result ? "var(--accent-emerald)" : "var(--accent-amber)" }} />
        </div>
        {result && (
          <div className="stat-card-3d">
            <div className="stat-card-label">Impact Score</div>
            <div className="stat-card-value" style={{ color: scoreColor(result.impact_score) }}>
              {result.impact_score || "—"}
            </div>
            <div className="stat-card-glow stat-glow-violet" />
          </div>
        )}
      </div>

      {/* Upload prompt if no resume */}
      {!result && (
        <div style={{
          background: "linear-gradient(135deg, rgba(59,130,246,0.08), rgba(124,58,237,0.06))",
          border: "1px solid rgba(59,130,246,0.2)",
          borderRadius: "var(--radius-xl)",
          padding: "2rem 2.5rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "1.5rem",
          marginBottom: "2rem",
          boxShadow: "0 0 40px rgba(59,130,246,0.06)"
        }}>
          <div>
            <h3 style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "1.125rem", marginBottom: "0.375rem" }}>
              🚀 Unlock Your Full Potential
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9375rem" }}>
              Upload your resume to get AI-analyzed, generate a personalized prep kit, and unlock mock interviews.
            </p>
          </div>
          <button onClick={onGoToVet} className="btn btn-primary" style={{ whiteSpace: "nowrap" }}>
            Parse Resume →
          </button>
        </div>
      )}

      {/* Resume summary if parsed */}
      {result && (
        <div style={{
          background: "linear-gradient(145deg, rgba(15,26,51,0.9), rgba(10,18,37,0.95))",
          border: "1px solid rgba(16,185,129,0.2)",
          borderRadius: "var(--radius-xl)",
          padding: "1.75rem 2rem",
          marginBottom: "2rem",
          boxShadow: "0 0 30px rgba(16,185,129,0.06)"
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem" }}>
                <span style={{ color: "var(--accent-emerald)", fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>Resume Analyzed</span>
              </div>
              <h3 style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "1.25rem", marginBottom: "0.25rem", letterSpacing: "-0.02em" }}>
                {result.candidate_name || "Your Profile"}
              </h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                {result.current_title} · {result.years_experience} yrs exp
              </p>
            </div>
            <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
              <ScorePill label="Impact" score={result.impact_score} />
              <ScorePill label="Technical" score={result.technical_skills_score} />
              <ScorePill label="Clarity" score={result.clarity_score} />
            </div>
          </div>

          {result.skills?.technical?.length > 0 && (
            <div style={{ marginTop: "1.25rem", display: "flex", flexWrap: "wrap", gap: "0.375rem" }}>
              {result.skills.technical.slice(0, 8).map((s, i) => (
                <span key={i} className="skill-chip">{s}</span>
              ))}
              {result.skills.technical.length > 8 && (
                <span className="skill-chip" style={{ opacity: 0.6 }}>+{result.skills.technical.length - 8} more</span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Assessments */}
      <div>
        <h2 style={{
          fontFamily: "var(--font-display)",
          fontSize: "1.375rem",
          fontWeight: 800,
          letterSpacing: "-0.03em",
          color: "var(--text-primary)",
          marginBottom: "1.25rem"
        }}>
          Recent Assessments
        </h2>
        {loading ? (
          <div style={{ padding: "3rem", textAlign: "center", color: "var(--text-muted)" }}>
            <div className="spinner" style={{ margin: "0 auto 1rem" }} />
            Loading...
          </div>
        ) : assessments.length === 0 ? (
          <div style={{
            background: "rgba(15,26,51,0.5)",
            border: "1px solid var(--glass-border)",
            borderRadius: "var(--radius-xl)",
            padding: "3rem",
            textAlign: "center",
            color: "var(--text-muted)"
          }}>
            No assessments yet. Complete interviews to see them here.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {assessments.map(a => (
              <div key={a.id} style={{
                background: "linear-gradient(145deg, rgba(15,26,51,0.9), rgba(10,18,37,0.95))",
                border: "1px solid var(--glass-border)",
                borderRadius: "var(--radius-lg)",
                padding: "1.25rem 1.5rem",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "1rem",
                transition: "all var(--t-fast)"
              }}>
                <div>
                  <h3 style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "0.9375rem" }}>
                    {a.job_postings?.title || "Mock Interview"}
                  </h3>
                  <p style={{ color: "var(--text-muted)", fontSize: "0.8125rem", marginTop: "0.2rem" }}>
                    {a.job_postings?.company || "SignalRank Platform"}
                  </p>
                </div>
                <div style={{ textAlign: "right" }}>
                  <span style={{
                    fontSize: "0.75rem",
                    padding: "0.2rem 0.625rem",
                    borderRadius: "100px",
                    fontWeight: 600,
                    background: a.status === "scored" ? "rgba(16,185,129,0.1)" : "rgba(59,130,246,0.1)",
                    color: a.status === "scored" ? "var(--accent-emerald)" : "#93c5fd",
                    border: `1px solid ${a.status === "scored" ? "rgba(16,185,129,0.2)" : "rgba(59,130,246,0.2)"}`
                  }}>
                    {a.status}
                  </span>
                  {a.total_score && (
                    <p style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "1.125rem", marginTop: "0.375rem", fontFamily: "var(--font-display)" }}>
                      {a.total_score}<span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 400 }}>/100</span>
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Resume Parser View ── */
function VetResumeView({ user, result, setResult }) {
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [parseStep, setParseStep] = useState(0);

  const STEPS = [
    "Reading document...",
    "Extracting skills & experience...",
    "Running AI analysis...",
    "Generating prep kit..."
  ];

  useEffect(() => {
    if (!loading) { setParseStep(0); return; }
    const interval = setInterval(() => {
      setParseStep(s => (s < STEPS.length - 1 ? s + 1 : s));
    }, 3500);
    return () => clearInterval(interval);
  }, [loading]);

  const processFile = async (file) => {
    const allowed = ["application/pdf", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
    const ext = file.name.toLowerCase();
    if (!ext.endsWith(".pdf") && !ext.endsWith(".txt") && !ext.endsWith(".docx")) {
      setError("Please upload a PDF, DOCX, or TXT file.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("resume_file", file);
      if (user?.id) formData.append("candidate_id", user.id);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000); // 60s timeout

      const res = await fetch(`${API_BASE}/api/vet-resume`, {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || `Server Error: ${res.status}`);
      }

      const data = await res.json();
      
      if (data.error) {
        throw new Error(data.error);
      }

      setResult(data);
    } catch (err) {
      if (err.name === "AbortError") {
        setError("Request timed out. The AI may be busy — please try again.");
      } else {
        setError(err.message || "Failed to parse resume. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="parser-wrap">
      <h1 className="parser-title">
        <span className="title-gradient">AI Resume</span> Parser
      </h1>
      <p className="parser-sub">
        Upload your resume for instant AI analysis. Get a complete skill breakdown, 
        gap analysis, and personalized prep kit — in under 30 seconds.
      </p>

      {loading ? (
        <div className="parsing-loader">
          <div className="parsing-orb">
            <div className="parsing-ring parsing-ring-1" />
            <div className="parsing-ring parsing-ring-2" />
            <div className="parsing-ring parsing-ring-3" />
            <div className="parsing-brain">🧠</div>
          </div>
          <div className="parsing-text">Neural Engine Processing...</div>
          <div className="parsing-steps">
            {STEPS.map((step, i) => (
              <div key={i} className={`parsing-step ${i === parseStep ? "active" : ""}`}>
                {i === parseStep ? <span className="step-dot" /> : <span style={{ width: 6, height: 6 }} />}
                {step}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          className={`dropzone-3d ${dragging ? "dragging" : ""}`}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files[0]) processFile(e.dataTransfer.files[0]);
          }}
        >
          <div className="dropzone-icon">
            {dragging ? "📂" : "📄"}
          </div>
          <div className="dropzone-text">
            {result ? "Upload a new resume to refresh your profile" : "Drop your resume here"}
          </div>
          <div className="dropzone-hint">PDF, DOCX, or TXT · Max 10MB</div>
          <label className="browse-btn">
            Browse Files
            <input
              type="file"
              style={{ display: "none" }}
              accept=".pdf,.docx,.txt"
              onChange={e => { if (e.target.files[0]) processFile(e.target.files[0]); e.target.value = ""; }}
            />
          </label>
        </div>
      )}

      {error && (
        <div className="alert-panel alert-error">
          <div className="alert-title">⚠ Parsing Error</div>
          <div className="alert-msg">{error}</div>
          <button className="alert-dismiss" onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      {result && !loading && !error && (
        <div className="alert-panel alert-success">
          <div className="alert-title">✓ Resume Analyzed Successfully</div>
          <div className="alert-msg">
            Found <strong>{result.candidate_name}</strong> — {(result.skills?.technical?.length || 0) + (result.skills?.soft?.length || 0)} skills extracted. 
            Redirecting to your Prep Kit...
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Prep Kit View ── */
function PrepKitView({ result, onGoToVet }) {
  if (!result) {
    return (
      <div className="empty-state-3d">
        <div className="empty-icon-3d">📊</div>
        <h2 style={{ fontFamily: "var(--font-display)", fontSize: "2rem", fontWeight: 900, letterSpacing: "-0.04em", color: "var(--text-primary)" }}>
          AI Prep Kit
        </h2>
        <p style={{ color: "var(--text-secondary)", maxWidth: 440, lineHeight: 1.65, fontSize: "1rem" }}>
          Parse your resume first to unlock your personalized prep kit with skill gap analysis and focus areas.
        </p>
        <button onClick={onGoToVet} className="btn btn-primary btn-lg" style={{ marginTop: "0.5rem" }}>
          Go to Resume Parser →
        </button>
      </div>
    );
  }

  const techSkills = result.skills?.technical || [];
  const softSkills = result.skills?.soft || [];
  const tools = result.skills?.tools || [];

  return (
    <div className="prep-kit-section" style={{ maxWidth: 960 }}>
      {/* Header */}
      <div style={{ marginBottom: "1.75rem" }}>
        <h1 style={{
          fontFamily: "var(--font-display)",
          fontSize: "2.25rem",
          fontWeight: 900,
          letterSpacing: "-0.04em",
          color: "var(--text-primary)",
          marginBottom: "0.5rem"
        }}>
          Your <span className="title-gradient">AI Prep Kit</span>
        </h1>
        <p style={{ color: "var(--text-secondary)" }}>
          Personalized insights based on your resume. Focus on these areas before your interviews.
        </p>
      </div>

      {/* Score Cards */}
      <div className="score-grid">
        <ScoreCard label="Impact Score" score={result.impact_score || 0} />
        <ScoreCard label="Technical Skills" score={result.technical_skills_score || 0} />
        <ScoreCard label="Resume Clarity" score={result.clarity_score || 0} />
      </div>

      {/* Summary */}
      {result.summary && (
        <div style={{
          background: "linear-gradient(145deg, rgba(15,26,51,0.9), rgba(10,18,37,0.95))",
          border: "1px solid var(--glass-border)",
          borderRadius: "var(--radius-xl)",
          padding: "1.75rem",
          marginBottom: "1.25rem"
        }}>
          <h3 style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: "0.875rem", fontSize: "1rem" }}>
            📝 Professional Summary
          </h3>
          <p style={{ color: "var(--text-secondary)", lineHeight: 1.7, fontSize: "0.9375rem" }}>
            {result.summary}
          </p>
        </div>
      )}

      {/* Gaps & Focus */}
      <div className="skills-analysis-grid">
        {result.technical_gaps?.length > 0 && (
          <div className="analysis-card">
            <div className="analysis-card-title">
              <span style={{ color: "#f87171" }}>⚠</span> Technical Gaps
            </div>
            {result.technical_gaps.map((gap, i) => (
              <div key={i} className="analysis-item">
                <span className="analysis-dot dot-danger" />
                <span>{gap}</span>
              </div>
            ))}
          </div>
        )}

        {result.focus_areas?.length > 0 && (
          <div className="analysis-card">
            <div className="analysis-card-title">
              <span style={{ color: "#60a5fa" }}>🎯</span> Interview Focus Areas
            </div>
            {result.focus_areas.map((area, i) => (
              <div key={i} className="analysis-item">
                <span className="analysis-dot dot-blue" />
                <span>{area}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Strengths & Red Flags */}
      <div className="skills-analysis-grid" style={{ marginTop: 0 }}>
        {result.strengths?.length > 0 && (
          <div className="analysis-card">
            <div className="analysis-card-title">
              <span style={{ color: "#34d399" }}>✦</span> Your Strengths
            </div>
            {result.strengths.map((s, i) => (
              <div key={i} className="analysis-item">
                <span className="analysis-dot" style={{ background: "#34d399", boxShadow: "0 0 6px rgba(52,211,153,0.4)" }} />
                <span>{s}</span>
              </div>
            ))}
          </div>
        )}

        {result.recommended_roles?.length > 0 && (
          <div className="analysis-card">
            <div className="analysis-card-title">
              <span style={{ color: "#fbbf24" }}>🚀</span> Recommended Roles
            </div>
            {result.recommended_roles.map((role, i) => (
              <div key={i} className="analysis-item">
                <span className="analysis-dot" style={{ background: "#fbbf24", boxShadow: "0 0 6px rgba(251,191,36,0.4)" }} />
                <span>{role}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Skills Cloud */}
      {techSkills.length > 0 && (
        <div style={{
          background: "linear-gradient(145deg, rgba(15,26,51,0.9), rgba(10,18,37,0.95))",
          border: "1px solid var(--glass-border)",
          borderRadius: "var(--radius-xl)",
          padding: "1.75rem",
          marginTop: "1.25rem"
        }}>
          <h3 style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: "1.25rem", fontSize: "1rem" }}>
            ⚡ Extracted Skills
          </h3>
          {techSkills.length > 0 && (
            <>
              <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.625rem" }}>Technical</div>
              <div className="skills-cloud" style={{ marginBottom: "1rem" }}>
                {techSkills.map((s, i) => <span key={i} className="skill-chip">{s}</span>)}
              </div>
            </>
          )}
          {softSkills.length > 0 && (
            <>
              <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.625rem" }}>Soft Skills</div>
              <div className="skills-cloud" style={{ marginBottom: "1rem" }}>
                {softSkills.map((s, i) => <span key={i} className="skill-chip skill-chip-violet">{s}</span>)}
              </div>
            </>
          )}
          {tools.length > 0 && (
            <>
              <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.625rem" }}>Tools</div>
              <div className="skills-cloud">
                {tools.map((s, i) => <span key={i} className="skill-chip skill-chip-emerald">{s}</span>)}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Mock Interview View ── */
function MockInterviewView({ user, result, onGoToVet }) {
  if (!result) {
    return (
      <div className="empty-state-3d">
        <div className="empty-icon-3d">🤖</div>
        <h2 style={{ fontFamily: "var(--font-display)", fontSize: "2rem", fontWeight: 900, letterSpacing: "-0.04em", color: "var(--text-primary)" }}>
          Mock Interview
        </h2>
        <p style={{ color: "var(--text-secondary)", maxWidth: 440, lineHeight: 1.65, fontSize: "1rem" }}>
          Parse your resume first. The AI recruiter will tailor every question specifically to your background and identified gaps.
        </p>
        <button onClick={onGoToVet} className="btn btn-primary btn-lg" style={{ marginTop: "0.5rem" }}>
          Parse Resume First →
        </button>
      </div>
    );
  }

  const [history, setHistory] = useState([{
    role: "model",
    content: `Hi ${result?.candidate_name?.split(" ")[0] || "there"}! I'm your AI technical recruiter from SignalRank. I've reviewed your resume and I'm excited to conduct your mock screening. Ready to dive in?`
  }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history, loading]);

  const handleSend = async () => {
    if (!input.trim() || loading) return;

    const msg = input.trim();
    const newHistory = [...history, { role: "user", content: msg }];
    setHistory(newHistory);
    setInput("");
    setLoading(true);
    setError(null);

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 35000);

      const res = await fetch(`${API_BASE}/api/mock-interview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          history: newHistory,
          context: result ? {
            summary: result.summary,
            current_title: result.current_title,
            focus_areas: result.focus_areas,
            technical_gaps: result.technical_gaps
          } : null
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const data = await res.json();

      if (!res.ok) {
        // If quota error, show the fallback reply if provided
        if (data.reply) {
          setHistory(h => [...h, { role: "model", content: data.reply }]);
        } else {
          throw new Error(data.error || "Network error");
        }
        return;
      }

      setHistory(h => [...h, { role: "model", content: data.reply }]);
    } catch (err) {
      if (err.name === "AbortError") {
        setError("Response timed out (35s). The AI may be busy — please try again.");
        setHistory(h => [...h, { role: "model", content: "I seem to be experiencing some delays. Please try sending your response again." }]);
      } else {
        setError(err.message);
        setHistory(h => [...h, { role: "model", content: "I'm having a brief technical issue. Please try again in a moment." }]);
      }
    } finally {
      setLoading(false);
    }
  };

  const candidateResponses = history.filter(m => m.role === "user").length;
  const isComplete = candidateResponses >= 5;

  return (
    <div className="mock-interview-wrap">
      <div className="interview-header">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <h1 style={{
              fontFamily: "var(--font-display)",
              fontSize: "2rem",
              fontWeight: 900,
              letterSpacing: "-0.04em",
              color: "var(--text-primary)",
              marginBottom: "0.375rem"
            }}>
              <span className="title-gradient">AI Mock</span> Interview
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9375rem" }}>
              Your recruiter will ask {5 - candidateResponses > 0 ? 5 - candidateResponses : "no"} more question{5 - candidateResponses !== 1 ? "s" : ""}.
              {" "}Questions are tailored to your resume gaps.
            </p>
          </div>
          {/* Progress indicator */}
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            padding: "0.5rem 1rem",
            background: "rgba(15,26,51,0.8)",
            border: "1px solid var(--glass-border)",
            borderRadius: "100px"
          }}>
            {[1,2,3,4,5].map(n => (
              <div key={n} style={{
                width: 10, height: 10,
                borderRadius: "50%",
                background: n <= candidateResponses
                  ? "var(--accent-emerald)"
                  : n === candidateResponses + 1
                    ? "var(--accent-blue)"
                    : "rgba(255,255,255,0.1)",
                boxShadow: n <= candidateResponses ? "0 0 6px var(--accent-emerald)" : n === candidateResponses + 1 ? "0 0 6px var(--accent-blue)" : "none",
                transition: "all var(--t-base)"
              }} />
            ))}
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginLeft: "0.25rem" }}>
              {candidateResponses}/5
            </span>
          </div>
        </div>
        {error && (
          <div className="alert-panel alert-error" style={{ marginTop: "0.75rem", padding: "0.75rem 1rem" }}>
            <div className="alert-msg">⚠ {error}</div>
            <button className="alert-dismiss" onClick={() => setError(null)}>Dismiss</button>
          </div>
        )}
      </div>

      {/* Terminal */}
      <div className="terminal-3d">
        {/* Header bar */}
        <div className="terminal-header">
          <div className="term-dot term-dot-red" />
          <div className="term-dot term-dot-amber" />
          <div className="term-dot term-dot-green" />
          <span className="term-title">recruiter@signalrank ~ mock-interview</span>
        </div>

        {/* Messages */}
        <div className="terminal-messages">
          {history.map((msg, i) => (
            <div key={i} className={`msg-row ${msg.role === "user" ? "user-row" : ""}`}>
              <div className={`msg-avatar ${msg.role === "model" ? "msg-avatar-ai" : "msg-avatar-user"}`}>
                {msg.role === "model" ? "AI" : (result?.candidate_name?.[0] || "Y").toUpperCase()}
              </div>
              <div className={`msg-bubble ${msg.role === "model" ? "msg-bubble-ai" : "msg-bubble-user"}`}>
                <div className="msg-role">{msg.role === "model" ? "AI Recruiter" : "You"}</div>
                <div style={{ whiteSpace: "pre-wrap" }}>{msg.content}</div>
              </div>
            </div>
          ))}

          {loading && (
            <div className="msg-row">
              <div className="msg-avatar msg-avatar-ai">AI</div>
              <div className="msg-bubble msg-bubble-ai">
                <div className="msg-role">AI Recruiter</div>
                <div className="msg-typing">
                  <div className="typing-dot" />
                  <div className="typing-dot" />
                  <div className="typing-dot" />
                </div>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input */}
        <div className="terminal-input-area">
          {isComplete ? (
            <div style={{ textAlign: "center", padding: "0.5rem", color: "var(--accent-emerald)", fontSize: "0.9rem", fontWeight: 600 }}>
              ✓ Interview Complete! Check your Prep Kit for detailed feedback.
            </div>
          ) : (
            <div className="terminal-input-wrap">
              <span className="term-prompt">›</span>
              <input
                className="term-input"
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleSend()}
                placeholder="Type your response and press Enter..."
                autoFocus
                disabled={loading}
              />
              <button
                className="term-send-btn"
                onClick={handleSend}
                disabled={loading || !input.trim()}
              >
                {loading ? "..." : "Send →"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Shared Helpers ── */
function ScoreCard({ label, score }) {
  const level = score >= 80 ? "high" : score >= 60 ? "mid" : "low";
  return (
    <div className={`score-card-3d score-${level}`}>
      <div className="score-label">{label}</div>
      <div className="score-value">{score}<span style={{ fontSize: "1.25rem", opacity: 0.4 }}>/100</span></div>
      <div className="score-bar-wrap">
        <div className="score-bar-fill" style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

function ScorePill({ label, score }) {
  const color = scoreColor(score);
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", fontWeight: 900, color, letterSpacing: "-0.03em" }}>
        {score}
      </div>
      <div style={{ fontSize: "0.7rem", fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
        {label}
      </div>
    </div>
  );
}

function scoreColor(score) {
  if (!score) return "var(--text-muted)";
  if (score >= 80) return "#34d399";
  if (score >= 60) return "#fbbf24";
  return "#f87171";
}
