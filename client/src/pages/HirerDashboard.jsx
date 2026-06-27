import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";

const API_BASE = import.meta.env.VITE_API_URL || "";

/** Get the current session's access token for authenticated API calls. */
async function getAuthHeaders() {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  return token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
    : { "Content-Type": "application/json" };
}

export default function HirerDashboard({ user, profile, signOut }) {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editJob, setEditJob] = useState(null);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const emptyForm = {
    title: "",
    company: profile?.company || "",
    description: "",
    requirements: "",
    skills_required: "",
    experience_level: "mid",
    interview_config: { max_questions: 10, difficulty: "adaptive" },
  };
  const [form, setForm] = useState(emptyForm);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/jobs?all=true`);
      if (res.ok) setJobs(await res.json());
    } catch (err) {
      console.error("Failed to fetch jobs:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchJobs(); }, [fetchJobs]);

  const handleFormChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const headers = await getAuthHeaders();
      const payload = {
        ...form,
        requirements: form.requirements
          .split("\n").map((s) => s.trim()).filter(Boolean),
        skills_required: form.skills_required
          .split(",").map((s) => s.trim()).filter(Boolean),
      };

      const url = editJob
        ? `${API_BASE}/api/jobs/${editJob.id}`
        : `${API_BASE}/api/jobs`;
      const method = editJob ? "PUT" : "POST";

      const res = await fetch(url, { method, headers, body: JSON.stringify(payload) });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || err.detail || "Failed to save job");
      }

      setSuccessMsg(editJob ? "Job updated successfully!" : "Job posting created!");
      setForm(emptyForm);
      setShowForm(false);
      setEditJob(null);
      fetchJobs();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (job) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`${API_BASE}/api/jobs/${job.id}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ is_active: !job.is_active }),
      });
      if (res.ok) fetchJobs();
      else {
        const err = await res.json();
        setErrorMsg(err.error || err.detail || "Failed to update job");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleEdit = (job) => {
    setForm({
      title: job.title || "",
      company: job.company || "",
      description: job.description || "",
      requirements: (job.requirements || []).join("\n"),
      skills_required: (job.skills_required || []).join(", "),
      experience_level: job.experience_level || "mid",
      interview_config: job.interview_config || { max_questions: 10, difficulty: "adaptive" },
    });
    setEditJob(job);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditJob(null);
    setForm(emptyForm);
    setErrorMsg("");
  };

  const LEVELS = ["intern", "junior", "mid", "senior", "lead", "principal"];

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-0)", display: "flex" }}>
      {/* Sidebar */}
      <aside className="sidebar-3d">
        <div className="sidebar-brand">
          <div className="sidebar-brand-name">◆ SignalRank</div>
          <div className="sidebar-brand-sub">Recruiter Portal</div>
        </div>
        <nav className="sidebar-nav">
          <Link to="/hire" className="sidebar-nav-item">
            <span className="nav-icon">⊞</span>
            <span>Candidates</span>
          </Link>
          <div className="sidebar-nav-item active">
            <span className="nav-icon">📋</span>
            <span>Job Postings</span>
          </div>
        </nav>
        <div className="sidebar-user">
          <div className="sidebar-avatar">
            {(profile?.full_name?.[0] || user?.email?.[0] || "R").toUpperCase()}
          </div>
          <div style={{ overflow: "hidden", flex: 1 }}>
            <div className="sidebar-user-name">{profile?.full_name || "Recruiter"}</div>
            <div className="sidebar-user-email">{user?.email}</div>
            {signOut && (
              <button className="sidebar-signout" onClick={signOut}>Sign out</button>
            )}
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="dashboard-main-content" style={{ flex: 1, padding: "2.5rem 2rem" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "2rem", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <h1 style={{ fontFamily: "var(--font-display)", fontSize: "2rem", fontWeight: 900, letterSpacing: "-0.04em", color: "var(--text-primary)", marginBottom: "0.375rem" }}>
              Job Postings
            </h1>
            <p style={{ color: "var(--text-secondary)" }}>
              Create and manage job postings for AI-powered interviews.
            </p>
          </div>
          {!showForm && (
            <button
              onClick={() => { setShowForm(true); setEditJob(null); setForm(emptyForm); }}
              className="btn btn-primary"
            >
              + New Job Posting
            </button>
          )}
        </div>

        {/* Success / Error */}
        {successMsg && (
          <div className="alert-panel alert-success" style={{ marginBottom: "1.5rem" }}>
            <div className="alert-title">✓ {successMsg}</div>
            <button className="alert-dismiss" onClick={() => setSuccessMsg("")}>Dismiss</button>
          </div>
        )}
        {errorMsg && (
          <div className="alert-panel alert-error" style={{ marginBottom: "1.5rem" }}>
            <div className="alert-title">⚠ Error</div>
            <div className="alert-msg">{errorMsg}</div>
            <button className="alert-dismiss" onClick={() => setErrorMsg("")}>Dismiss</button>
          </div>
        )}

        {/* Create / Edit Form */}
        {showForm && (
          <div style={{
            background: "linear-gradient(145deg, rgba(15,26,51,0.95), rgba(10,18,37,0.98))",
            border: "1px solid rgba(59,130,246,0.2)",
            borderRadius: "var(--radius-xl)",
            padding: "2rem",
            marginBottom: "2rem",
            boxShadow: "0 0 40px rgba(59,130,246,0.06)"
          }}>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", fontWeight: 800, color: "var(--text-primary)", marginBottom: "1.75rem", letterSpacing: "-0.03em" }}>
              {editJob ? "✏ Edit Job Posting" : "✦ New Job Posting"}
            </h2>

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <FormField label="Job Title *">
                  <input
                    required className="form-input"
                    value={form.title}
                    onChange={e => handleFormChange("title", e.target.value)}
                    placeholder="e.g. Senior React Engineer"
                  />
                </FormField>
                <FormField label="Company *">
                  <input
                    required className="form-input"
                    value={form.company}
                    onChange={e => handleFormChange("company", e.target.value)}
                    placeholder="e.g. Acme Corp"
                  />
                </FormField>
              </div>

              <FormField label="Experience Level">
                <select
                  className="form-input"
                  value={form.experience_level}
                  onChange={e => handleFormChange("experience_level", e.target.value)}
                >
                  {LEVELS.map(l => (
                    <option key={l} value={l}>{l.charAt(0).toUpperCase() + l.slice(1)}</option>
                  ))}
                </select>
              </FormField>

              <FormField label="Job Description *">
                <textarea
                  required className="form-input"
                  rows={5}
                  value={form.description}
                  onChange={e => handleFormChange("description", e.target.value)}
                  placeholder="Describe the role, responsibilities, and what you're looking for..."
                  style={{ resize: "vertical", minHeight: 120 }}
                />
              </FormField>

              <FormField label="Required Skills" hint="Comma-separated, e.g. React, Node.js, PostgreSQL">
                <input
                  className="form-input"
                  value={form.skills_required}
                  onChange={e => handleFormChange("skills_required", e.target.value)}
                  placeholder="React, TypeScript, AWS, Node.js"
                />
              </FormField>

              <FormField label="Requirements" hint="One per line">
                <textarea
                  className="form-input"
                  rows={4}
                  value={form.requirements}
                  onChange={e => handleFormChange("requirements", e.target.value)}
                  placeholder={"3+ years of React experience\nStrong TypeScript skills\nExperience with REST APIs"}
                  style={{ resize: "vertical", fontFamily: "var(--font-mono)", fontSize: "0.875rem" }}
                />
              </FormField>

              <FormField label={`Interview Length: ${form.interview_config?.max_questions || 10} questions`}>
                <input
                  type="range" min={5} max={20} step={1}
                  value={form.interview_config?.max_questions || 10}
                  onChange={e => handleFormChange("interview_config", {
                    ...form.interview_config,
                    max_questions: parseInt(e.target.value)
                  })}
                  style={{ width: "100%", accentColor: "var(--accent-blue)" }}
                />
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                  <span>5 (quick)</span><span>10 (standard)</span><span>20 (deep)</span>
                </div>
              </FormField>

              <div style={{ display: "flex", gap: "0.75rem", paddingTop: "0.5rem" }}>
                <button type="submit" disabled={saving} className="btn btn-primary">
                  {saving
                    ? <><span className="spinner" style={{ width: 16, height: 16, marginRight: 8, display: "inline-block" }} />Saving...</>
                    : editJob ? "Update Job" : "Create Job Posting"}
                </button>
                <button type="button" onClick={handleCancel} className="btn btn-ghost">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Jobs List */}
        {loading ? (
          <div style={{ textAlign: "center", padding: "4rem", color: "var(--text-muted)" }}>
            <div className="spinner" style={{ margin: "0 auto 1rem" }} />
            Loading job postings...
          </div>
        ) : jobs.length === 0 ? (
          <div style={{
            background: "rgba(15,26,51,0.5)", border: "1px solid var(--glass-border)",
            borderRadius: "var(--radius-xl)", padding: "4rem", textAlign: "center"
          }}>
            <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>📋</div>
            <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", fontWeight: 800, color: "var(--text-primary)", marginBottom: "0.5rem" }}>
              No Job Postings Yet
            </h3>
            <p style={{ color: "var(--text-secondary)", marginBottom: "1.5rem" }}>
              Create your first job posting to start AI-powered interviews.
            </p>
            <button onClick={() => setShowForm(true)} className="btn btn-primary">
              + Create First Job
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {jobs.map((job) => (
              <div key={job.id} style={{
                background: "linear-gradient(145deg, rgba(15,26,51,0.9), rgba(10,18,37,0.95))",
                border: `1px solid ${job.is_active ? "rgba(16,185,129,0.2)" : "var(--glass-border)"}`,
                borderRadius: "var(--radius-xl)", padding: "1.5rem 2rem",
                display: "flex", alignItems: "center", gap: "1.5rem", flexWrap: "wrap",
                opacity: job.is_active ? 1 : 0.6,
                transition: "all var(--t-base)"
              }}>
                <div style={{
                  width: 10, height: 10, borderRadius: "50%",
                  background: job.is_active ? "#10b981" : "#4a5778",
                  boxShadow: job.is_active ? "0 0 8px rgba(16,185,129,0.5)" : "none",
                  flexShrink: 0
                }} />

                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.25rem", flexWrap: "wrap" }}>
                    <h3 style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "1.0625rem" }}>
                      {job.title}
                    </h3>
                    <span style={{
                      fontSize: "0.7rem", padding: "0.15rem 0.625rem", borderRadius: "100px",
                      background: "rgba(59,130,246,0.1)", color: "#93c5fd",
                      border: "1px solid rgba(59,130,246,0.2)", fontWeight: 600, textTransform: "capitalize"
                    }}>
                      {job.experience_level}
                    </span>
                    {!job.is_active && (
                      <span style={{
                        fontSize: "0.7rem", padding: "0.15rem 0.625rem", borderRadius: "100px",
                        background: "rgba(74,87,120,0.2)", color: "var(--text-muted)",
                        border: "1px solid var(--glass-border)", fontWeight: 600
                      }}>Inactive</span>
                    )}
                  </div>
                  <p style={{ color: "var(--text-muted)", fontSize: "0.8125rem" }}>{job.company}</p>
                  {job.skills_required?.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem", marginTop: "0.625rem" }}>
                      {job.skills_required.slice(0, 6).map(s => (
                        <span key={s} className="skill-chip" style={{ fontSize: "0.7rem", padding: "0.1rem 0.5rem" }}>{s}</span>
                      ))}
                      {job.skills_required.length > 6 && (
                        <span className="skill-chip" style={{ fontSize: "0.7rem", padding: "0.1rem 0.5rem", opacity: 0.6 }}>
                          +{job.skills_required.length - 6}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div style={{ textAlign: "center", color: "var(--text-muted)", fontSize: "0.8125rem" }}>
                  <div style={{ fontWeight: 700, color: "var(--text-secondary)", fontSize: "1.25rem" }}>
                    {job.interview_config?.max_questions || 10}
                  </div>
                  <div>questions</div>
                </div>

                <div style={{ display: "flex", gap: "0.5rem", flexShrink: 0 }}>
                  <button onClick={() => handleEdit(job)} className="btn btn-ghost btn-sm">✏ Edit</button>
                  <button
                    onClick={() => handleToggleActive(job)}
                    className={`btn btn-sm ${job.is_active ? "btn-danger" : "btn-primary"}`}
                  >
                    {job.is_active ? "Deactivate" : "Activate"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function FormField({ label, hint, children }) {
  return (
    <div>
      <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "0.5rem", letterSpacing: "0.02em" }}>
        {label}
        {hint && <span style={{ fontWeight: 400, color: "var(--text-muted)", marginLeft: "0.375rem" }}>— {hint}</span>}
      </label>
      {children}
    </div>
  );
}
