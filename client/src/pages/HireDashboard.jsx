import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import CandidateCard from "../components/CandidateCard";
import ScoreChart from "../components/ScoreChart";
import { supabase } from "../lib/supabase";

const API_BASE = import.meta.env.VITE_API_URL || "";

export default function HireDashboard({ user, profile }) {
  const [assessments, setAssessments] = useState([]);
  const [selectedAssessment, setSelectedAssessment] = useState(null);
  const [learningStats, setLearningStats] = useState(null);
  const [filterStatus, setFilterStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshingWeights, setRefreshingWeights] = useState(false);

  const isRecruiter = profile?.role === "recruiter" || profile?.role === "admin";

  // Fetch assessments with candidate profiles
  const fetchAssessments = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("assessments")
        .select(`
          *,
          profiles!assessments_candidate_id_fkey(id, email, full_name, avatar_url),
          job_postings!assessments_job_id_fkey(title, company),
          hiring_outcome(hired, decision_notes)
        `)
        .order("created_at", { ascending: false });

      if (filterStatus !== "all") {
        query = query.eq("status", filterStatus);
      }

      const { data, error } = await query;
      if (!error && data) {
        setAssessments(data);
      }
    } catch (err) {
      console.error("Failed to fetch assessments:", err);
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => {
    fetchAssessments();
  }, [fetchAssessments]);

  // Fetch learning stats
  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await fetch(`${API_BASE}/api/learn/weights`);
        if (res.ok) {
          const data = await res.json();
          setLearningStats(data);
        }
      } catch {
        // Silently fail — stats are optional
      }
    }
    fetchStats();
  }, []);

  // Real-time subscription for new assessments
  useEffect(() => {
    const channel = supabase
      .channel("assessments-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "assessments" },
        () => {
          fetchAssessments();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchAssessments]);

  // Handle hire/reject decision
  const handleDecision = async (assessmentId, hired) => {
    try {
      const { error } = await supabase.from("hiring_outcome").insert({
        assessment_id: assessmentId,
        decided_by: user?.id,
        hired,
      });

      if (!error) {
        // Update assessment status
        await supabase
          .from("assessments")
          .update({ status: "reviewed" })
          .eq("id", assessmentId);

        fetchAssessments();
      }
    } catch (err) {
      console.error("Failed to record decision:", err);
    }
  };

  // Refresh learning weights
  const handleRefreshWeights = async () => {
    setRefreshingWeights(true);
    try {
      const res = await fetch(`${API_BASE}/api/learn/refresh`, {
        method: "POST",
      });
      if (res.ok) {
        const data = await res.json();
        setLearningStats({
          stats: data.stats,
          prompt: data.prompt,
          has_data: true,
        });
      }
    } catch (err) {
      console.error("Failed to refresh weights:", err);
    } finally {
      setRefreshingWeights(false);
    }
  };

  // Stats calculations
  const totalAssessments = assessments.length;
  const scoredAssessments = assessments.filter((a) => a.status === "scored" || a.status === "reviewed");
  const avgScore = scoredAssessments.length > 0
    ? Math.round(scoredAssessments.reduce((sum, a) => sum + (a.total_score || 0), 0) / scoredAssessments.length)
    : 0;
  const hiredCount = assessments.filter((a) => a.hiring_outcome?.[0]?.hired === true).length;

  return (
    <div className="dashboard-page">
      {/* Dashboard Header */}
      <div className="dashboard-header">
        <div>
          <h1 className="dashboard-title">Hiring Dashboard</h1>
          <p className="dashboard-subtitle">
            Track candidates, review scores, and make data-driven hiring decisions
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          <Link to="/hire/jobs" className="btn btn-ghost btn-sm">
            📋 Manage Jobs
          </Link>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="stats-grid">
        <div className="stat-card glass-card">
          <div className="stat-card-icon stat-icon-total">📝</div>
          <div className="stat-card-body">
            <span className="stat-card-number">{totalAssessments}</span>
            <span className="stat-card-label">Total Interviews</span>
          </div>
        </div>
        <div className="stat-card glass-card">
          <div className="stat-card-icon stat-icon-scored">📊</div>
          <div className="stat-card-body">
            <span className="stat-card-number">{scoredAssessments.length}</span>
            <span className="stat-card-label">Scored</span>
          </div>
        </div>
        <div className="stat-card glass-card">
          <div className="stat-card-icon stat-icon-avg">⚡</div>
          <div className="stat-card-body">
            <span className="stat-card-number">{avgScore}</span>
            <span className="stat-card-label">Avg Score</span>
          </div>
        </div>
        <div className="stat-card glass-card">
          <div className="stat-card-icon stat-icon-hired">✓</div>
          <div className="stat-card-body">
            <span className="stat-card-number">{hiredCount}</span>
            <span className="stat-card-label">Hired</span>
          </div>
        </div>
      </div>

      <div className="dashboard-layout">
        {/* Main Content */}
        <div className="dashboard-main">
          {/* Filter Bar */}
          <div className="filter-bar">
            <div className="filter-tabs">
              {["all", "in_progress", "completed", "scored", "reviewed"].map((status) => (
                <button
                  key={status}
                  onClick={() => setFilterStatus(status)}
                  className={`filter-tab ${filterStatus === status ? "filter-tab-active" : ""}`}
                >
                  {status === "all" ? "All" : status.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>

          {/* Candidates List */}
          {loading ? (
            <div className="dashboard-loading">
              <span className="spinner" />
              <p>Loading assessments...</p>
            </div>
          ) : assessments.length === 0 ? (
            <div className="dashboard-empty">
              <div className="empty-illustration">📋</div>
              <h3>No interviews yet</h3>
              <p>Candidates will appear here after completing interviews.</p>
            </div>
          ) : (
            <div className="candidates-grid">
              {assessments.map((assessment) => (
                <CandidateCard
                  key={assessment.id}
                  candidate={assessment.profiles}
                  assessment={assessment}
                  onViewDetails={() => setSelectedAssessment(assessment)}
                  onHire={(id) => handleDecision(id, true)}
                  onReject={(id) => handleDecision(id, false)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="dashboard-sidebar">
          {/* Detail Panel */}
          {selectedAssessment && (
            <div className="detail-panel glass-card">
              <div className="detail-panel-header">
                <h3>Assessment Details</h3>
                <button
                  onClick={() => setSelectedAssessment(null)}
                  className="close-btn"
                >
                  ✕
                </button>
              </div>

              <div className="detail-info">
                <div className="detail-field">
                  <span className="field-label">Candidate</span>
                  <span className="field-value">
                    {selectedAssessment.profiles?.full_name ||
                      selectedAssessment.profiles?.email}
                  </span>
                </div>
                <div className="detail-field">
                  <span className="field-label">Position</span>
                  <span className="field-value">
                    {selectedAssessment.job_postings?.title}
                  </span>
                </div>
                <div className="detail-field">
                  <span className="field-label">Status</span>
                  <span className="field-value">{selectedAssessment.status}</span>
                </div>
              </div>

              {selectedAssessment.skill_scores && (
                <ScoreChart
                  skillScores={selectedAssessment.skill_scores}
                  totalScore={selectedAssessment.total_score}
                  size={220}
                />
              )}

              {selectedAssessment.ai_summary && (
                <div className="detail-summary">
                  <h4>AI Summary</h4>
                  <p>{selectedAssessment.ai_summary}</p>
                </div>
              )}
            </div>
          )}

          {/* Learning Engine Card */}
          {isRecruiter && (
            <div className="learning-card glass-card">
              <div className="learning-header">
                <h3 className="learning-title">🧠 Learning Engine</h3>
                <button
                  onClick={handleRefreshWeights}
                  disabled={refreshingWeights}
                  className="btn btn-ghost btn-sm"
                >
                  {refreshingWeights ? "⟳" : "↻"} Refresh
                </button>
              </div>

              {learningStats?.has_data ? (
                <>
                  <p className="learning-info">
                    Analyzed {learningStats.stats?.total_hired || 0} successful hires
                  </p>

                  {learningStats.stats?.skill_averages && (
                    <div className="learning-skills">
                      <h4>Ideal Skill Profile</h4>
                      {Object.entries(learningStats.stats.skill_averages)
                        .sort(([, a], [, b]) => b - a)
                        .slice(0, 6)
                        .map(([skill, avg]) => (
                          <div key={skill} className="learning-skill-row">
                            <span className="learning-skill-name">
                              {skill.replace(/_/g, " ")}
                            </span>
                            <div className="learning-skill-bar">
                              <div
                                className="learning-skill-fill"
                                style={{ width: `${avg}%` }}
                              />
                            </div>
                            <span className="learning-skill-score">{Math.round(avg)}</span>
                          </div>
                        ))}
                    </div>
                  )}

                  {learningStats.stats?.common_strengths?.length > 0 && (
                    <div className="learning-traits">
                      <h4>Key Traits</h4>
                      <div className="trait-chips">
                        {learningStats.stats.common_strengths.map((trait) => (
                          <span key={trait} className="trait-chip">{trait}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="learning-empty">
                  No hiring data yet. Make hire/reject decisions to train the AI.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
