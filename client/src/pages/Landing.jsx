import { Link } from "react-router-dom";

export default function Landing({ user, onSignIn }) {
  return (
    <div className="landing-page">
      {/* Hero Section */}
      <section className="hero">
        <div className="hero-bg-effects">
          <div className="hero-orb hero-orb-1" />
          <div className="hero-orb hero-orb-2" />
          <div className="hero-orb hero-orb-3" />
          <div className="hero-grid" />
        </div>

        <div className="hero-content">
          <div className="hero-badge">
            <span className="badge-dot" />
            AI-Native Technical Assessment
          </div>

          <h1 className="hero-title">
            Hire Smarter with
            <span className="gradient-text"> SignalRank</span>
          </h1>

          <p className="hero-description">
            An AI interviewer that learns from your hiring decisions.
            Powered by Gemini, backed by pgvector memory, and designed
            to find your best candidates — automatically.
          </p>

          <div className="hero-cta-row">
            {user ? (
              <Link to="/interview" className="btn btn-primary btn-lg hero-cta">
                <span className="btn-glow" />
                Start Interview
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </Link>
            ) : (
              <button onClick={onSignIn} className="btn btn-primary btn-lg hero-cta">
                <span className="btn-glow" />
                Get Started Free
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>
            )}
            <Link to="/dashboard" className="btn btn-ghost btn-lg">
              View Dashboard
            </Link>
          </div>

          {/* Stats Row */}
          <div className="hero-stats">
            <div className="stat-item">
              <span className="stat-number">10x</span>
              <span className="stat-label">Faster Screening</span>
            </div>
            <div className="stat-divider" />
            <div className="stat-item">
              <span className="stat-number">Zero</span>
              <span className="stat-label">Cost Infrastructure</span>
            </div>
            <div className="stat-divider" />
            <div className="stat-item">
              <span className="stat-number">AI</span>
              <span className="stat-label">Learns Each Cycle</span>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="features-section">
        <div className="section-header">
          <h2 className="section-title">How It Works</h2>
          <p className="section-subtitle">
            Four blocks that turn interviewing into a competitive advantage
          </p>
        </div>

        <div className="features-grid">
          <div className="feature-card">
            <div className="feature-icon feature-icon-brain">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M9.5 2A5.5 5.5 0 0 0 4 7.5c0 1.08.31 2.09.85 2.94L3.5 12l1.83-1.17A5.47 5.47 0 0 0 9.5 13 5.5 5.5 0 0 0 15 7.5 5.5 5.5 0 0 0 9.5 2z" />
                <path d="M14.5 11A5.5 5.5 0 0 0 9 16.5c0 1.08.31 2.09.85 2.94L8.5 21l1.83-1.17A5.47 5.47 0 0 0 14.5 22 5.5 5.5 0 0 0 20 16.5 5.5 5.5 0 0 0 14.5 11z" />
              </svg>
            </div>
            <h3 className="feature-title">The Brain</h3>
            <p className="feature-desc">
              Supabase + pgvector stores every interview as searchable memory.
              The AI retrieves relevant context before each question.
            </p>
            <div className="feature-tags">
              <span className="tag">PostgreSQL</span>
              <span className="tag">pgvector</span>
              <span className="tag">RAG</span>
            </div>
          </div>

          <div className="feature-card">
            <div className="feature-icon feature-icon-agent">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
            </div>
            <h3 className="feature-title">The Agent</h3>
            <p className="feature-desc">
              Gemini 3 Flash conducts adaptive interviews. It changes difficulty,
              probes deeper on weak answers, and covers all required skills.
            </p>
            <div className="feature-tags">
              <span className="tag">Gemini AI</span>
              <span className="tag">SSE Streaming</span>
              <span className="tag">Adaptive</span>
            </div>
          </div>

          <div className="feature-card">
            <div className="feature-icon feature-icon-score">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <line x1="18" y1="20" x2="18" y2="10" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="14" />
              </svg>
            </div>
            <h3 className="feature-title">The Score</h3>
            <p className="feature-desc">
              After each interview, AI generates per-skill scores (1-100),
              strengths, weaknesses, and an overall assessment — stored as JSONB.
            </p>
            <div className="feature-tags">
              <span className="tag">JSONB Scores</span>
              <span className="tag">Radar Charts</span>
              <span className="tag">AI Summary</span>
            </div>
          </div>

          <div className="feature-card">
            <div className="feature-icon feature-icon-learn">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
                <polyline points="17 6 23 6 23 12" />
              </svg>
            </div>
            <h3 className="feature-title">The Learning Loop</h3>
            <p className="feature-desc">
              Every hire/reject decision feeds back into the system. The AI
              learns what skills predict success at your company.
            </p>
            <div className="feature-tags">
              <span className="tag">Feedback Loop</span>
              <span className="tag">Dynamic Prompts</span>
              <span className="tag">Self-Improving</span>
            </div>
          </div>
        </div>
      </section>

      {/* Tech Stack Section */}
      <section className="tech-section">
        <div className="section-header">
          <h2 className="section-title">Built for Zero Cost</h2>
          <p className="section-subtitle">
            100% serverless. No servers to manage. No idle costs.
          </p>
        </div>

        <div className="tech-grid">
          {[
            { name: "React + Vite", desc: "Lightning-fast frontend", icon: "⚛" },
            { name: "Supabase", desc: "Auth, DB, Realtime", icon: "⚡" },
            { name: "Gemini AI", desc: "Interview + Scoring", icon: "✦" },
            { name: "pgvector", desc: "RAG Memory Store", icon: "◈" },
            { name: "Vercel", desc: "Serverless Deploy", icon: "▲" },
            { name: "Tailwind CSS", desc: "Utility-first Styling", icon: "🎨" },
          ].map((tech) => (
            <div key={tech.name} className="tech-card">
              <span className="tech-icon">{tech.icon}</span>
              <span className="tech-name">{tech.name}</span>
              <span className="tech-desc">{tech.desc}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <span className="logo-icon">◇</span>
            <span className="logo-text">SignalRank</span>
          </div>
          <p className="footer-text">
            AI-Native Technical Assessment Platform
          </p>
        </div>
      </footer>
    </div>
  );
}
