import { useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";

export default function Home({ user, onSignIn }) {
  const navigate = useNavigate();
  const particleRef = useRef(null);

  const handleCTA = () => {
    if (user) navigate("/app");
    else onSignIn();
  };

  // Particle effect
  useEffect(() => {
    const container = particleRef.current;
    if (!container) return;

    const particles = [];
    for (let i = 0; i < 28; i++) {
      const p = document.createElement("div");
      p.className = "particle";
      p.style.left = `${Math.random() * 100}%`;
      p.style.animationDuration = `${8 + Math.random() * 16}s`;
      p.style.animationDelay = `${Math.random() * 10}s`;
      p.style.opacity = `${0.2 + Math.random() * 0.6}`;
      p.style.width = p.style.height = `${2 + Math.random() * 3}px`;
      container.appendChild(p);
      particles.push(p);
    }

    return () => particles.forEach(p => p.remove());
  }, []);

  return (
    <div className="home-page">
      {/* ── NAVBAR ── */}
      <nav className="navbar">
        <div className="navbar-inner">
          <a href="/" className="navbar-logo">
            <span className="logo-icon logo-pulse">◆</span>
            <span className="logo-text">SignalRank</span>
          </a>
          <div className="navbar-links">
            <a href="#features" className="nav-link">Features</a>
            <a href="#how" className="nav-link">How it Works</a>
          </div>
          <div className="navbar-auth">
            {user ? (
              <div className="auth-user">
                <Link to="/app" className="btn btn-primary btn-sm">Dashboard →</Link>
              </div>
            ) : (
              <button onClick={onSignIn} className="btn btn-primary">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* ── HERO SECTION ── */}
      <section className="hero-scene">
        {/* Animated mesh gradient */}
        <div className="hero-mesh" />
        
        {/* Floating orbs */}
        <div className="hero-orb hero-orb-1" />
        <div className="hero-orb hero-orb-2" />
        <div className="hero-orb hero-orb-3" />

        {/* 3D Grid */}
        <div className="hero-grid" />

        {/* Particles */}
        <div ref={particleRef} style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }} />

        <div className="hero-content">
          <div className="hero-badge">
            <span className="badge-pulse" />
            AI-Powered Hiring Platform — Now Live
          </div>

          <h1 className="hero-title">
            Get Hired Based on{" "}
            <span className="title-gradient">Real Skill,</span>
            {" "}Not Just Résumé
          </h1>

          <p className="hero-subtitle">
            Upload your resume, get AI-analyzed in seconds, practice with mock interviews, 
            and reach final rounds faster. Built for engineers who deserve better.
          </p>

          <div className="hero-ctas">
            <button onClick={handleCTA} className="btn-hero-primary">
              {user ? "Go to Dashboard →" : "Start Free — No Card Needed"}
            </button>
            <a href="#features" className="btn-hero-secondary">
              See How It Works
            </a>
          </div>

          <div className="hero-stats">
            <div className="stat-item">
              <span className="stat-number">2.4K+</span>
              <span className="stat-label">Candidates Verified</span>
            </div>
            <div className="stat-divider" />
            <div className="stat-item">
              <span className="stat-number">98%</span>
              <span className="stat-label">Parse Accuracy</span>
            </div>
            <div className="stat-divider" />
            <div className="stat-item">
              <span className="stat-number">3×</span>
              <span className="stat-label">Faster Hiring</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── FEATURES SECTION ── */}
      <section id="features" className="features-wrap">
        <div>
          <div className="section-tag">✦ Platform Capabilities</div>
          <h2 className="section-title">
            Everything You Need to{" "}
            <span className="title-gradient">Stand Out</span>
          </h2>
          <p className="section-subtitle">
            From AI resume analysis to real-time mock interviews — one platform, end to end.
          </p>
        </div>

        <div className="features-grid">
          {FEATURES.map((f, i) => (
            <div key={i} className="feature-card-3d">
              <div className={`feature-icon-wrap ${f.iconClass}`}>
                <span>{f.icon}</span>
              </div>
              <h3 className="feature-title">{f.title}</h3>
              <p className="feature-desc">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section id="how" className="features-wrap" style={{ paddingTop: 0 }}>
        <div>
          <div className="section-tag">✦ The Flow</div>
          <h2 className="section-title">Three Steps to <span className="title-gradient">Get Verified</span></h2>
        </div>

        <div className="features-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginTop: "3rem" }}>
          {STEPS.map((s, i) => (
            <div key={i} className="feature-card-3d" style={{ textAlign: "center" }}>
              <div style={{
                width: 52, height: 52,
                borderRadius: "50%",
                background: "var(--grad-brand)",
                display: "flex", alignItems: "center", justifyContent: "center",
                margin: "0 auto 1.5rem",
                fontFamily: "var(--font-display)",
                fontWeight: 900,
                fontSize: "1.25rem",
                color: "white",
                boxShadow: "0 0 24px rgba(59,130,246,0.3)"
              }}>
                {i + 1}
              </div>
              <h3 className="feature-title">{s.title}</h3>
              <p className="feature-desc">{s.desc}</p>
            </div>
          ))}
        </div>

        {/* Final CTA */}
        <div style={{ textAlign: "center", marginTop: "4rem" }}>
          <button onClick={handleCTA} className="btn-hero-primary" style={{ fontSize: "1.125rem", padding: "1rem 2.75rem" }}>
            {user ? "Go to Dashboard →" : "Get Started for Free →"}
          </button>
          <p style={{ marginTop: "1rem", fontSize: "0.875rem", color: "var(--text-muted)" }}>
            No credit card required · Takes 2 minutes
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer style={{
        borderTop: "1px solid var(--glass-border)",
        padding: "2rem 1.5rem",
        textAlign: "center",
        color: "var(--text-muted)",
        fontSize: "0.875rem"
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <span style={{ fontFamily: "var(--font-display)", fontWeight: 800, background: "var(--grad-brand)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
            SignalRank
          </span>
        </div>
        <p>© 2026 SignalRank. AI-powered hiring for the modern era.</p>
      </footer>
    </div>
  );
}

const FEATURES = [
  {
    icon: "🧠",
    iconClass: "feature-icon-blue",
    title: "AI Resume Parser",
    desc: "Upload your PDF/DOCX resume. Our AI extracts skills, experience, and scores your profile in seconds with stunning accuracy."
  },
  {
    icon: "💬",
    iconClass: "feature-icon-violet",
    title: "Mock AI Interviews",
    desc: "Practice real technical interviews with our AI recruiter. Get instant feedback and improve before the actual round."
  },
  {
    icon: "📊",
    iconClass: "feature-icon-emerald",
    title: "Skill Gap Analysis",
    desc: "Know exactly what to prepare. Our AI pinpoints technical gaps and generates a personalized prep kit just for you."
  },
  {
    icon: "⚡",
    iconClass: "feature-icon-amber",
    title: "Live Interview Scoring",
    desc: "Real-time AI-powered interview assessment with streamed responses. Know your score immediately after completion."
  },
  {
    icon: "🎯",
    iconClass: "feature-icon-pink",
    title: "Smart Role Matching",
    desc: "Get matched with jobs that fit your actual skills using vector similarity search — not just keyword matching."
  },
  {
    icon: "🔄",
    iconClass: "feature-icon-cyan",
    title: "Learning Engine",
    desc: "The system learns from hiring outcomes to continuously improve candidate scoring and matching over time."
  }
];

const STEPS = [
  {
    title: "Upload Your Resume",
    desc: "Drop your PDF or DOCX file. Our AI reads it instantly — no forms, no manual entry."
  },
  {
    title: "Get Your AI Prep Kit",
    desc: "Receive a personalized report: skill gaps, focus areas, and scores — ready in under 30 seconds."
  },
  {
    title: "Ace the Interview",
    desc: "Practice with AI mock interviews. Build confidence, then apply to matched jobs with your verified profile."
  }
];
