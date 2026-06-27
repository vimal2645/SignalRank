import { useState, useEffect } from "react";
import ChatAgent from "../components/ChatAgent";
import ScoreChart from "../components/ScoreChart";
import { useInterview } from "../hooks/useInterview";
import { supabase } from "../lib/supabase";

export default function InterviewRoom({ user }) {
  const [jobs, setJobs] = useState([]);
  const [selectedJob, setSelectedJob] = useState(null);
  const [scoreData, setScoreData] = useState(null);
  const [loadingJobs, setLoadingJobs] = useState(true);

  const {
    messages,
    assessmentId,
    jobTitle,
    isStreaming,
    isStarting,
    questionNumber,
    maxQuestions,
    interviewStatus,
    error,
    startInterview,
    sendMessage,
    endInterview,
    scoreInterview,
    resetInterview,
  } = useInterview();

  // Fetch available jobs
  useEffect(() => {
    async function fetchJobs() {
      try {
        const { data, error: fetchError } = await supabase
          .from("job_postings")
          .select("id, title, company, experience_level, skills_required")
          .eq("is_active", true)
          .order("created_at", { ascending: false });

        if (!fetchError && data) {
          setJobs(data);
          if (data.length > 0) setSelectedJob(data[0]);
        }
      } catch (err) {
        console.error("Failed to fetch jobs:", err);
      } finally {
        setLoadingJobs(false);
      }
    }
    fetchJobs();
  }, []);

  const handleStart = () => {
    if (!user || !selectedJob) return;
    startInterview(user.id, selectedJob.id);
  };

  const handleSend = (messageText) => {
    sendMessage(messageText, selectedJob?.id);
  };

  const handleEnd = async () => {
    await endInterview();
    // Auto-score after ending
    const scores = await scoreInterview();
    if (scores) {
      setScoreData(scores);
    }
  };

  const handleNewInterview = () => {
    setScoreData(null);
    resetInterview();
  };

  // Pre-interview: Job selection
  if (interviewStatus === "idle") {
    return (
      <div className="interview-page">
        <div className="interview-setup">
          <div className="setup-card">
            <div className="setup-header">
              <h2 className="setup-title">Start Your Interview</h2>
              <p className="setup-subtitle">
                Select a position and let our AI interviewer assess your skills
              </p>
            </div>

            {!user ? (
              <div className="setup-auth-prompt">
                <div className="auth-icon">🔒</div>
                <p>Please sign in to start an interview</p>
              </div>
            ) : loadingJobs ? (
              <div className="setup-loading">
                <span className="spinner" />
                <p>Loading available positions...</p>
              </div>
            ) : jobs.length === 0 ? (
              <div className="setup-empty">
                <div className="empty-icon">📋</div>
                <p>No job postings available yet.</p>
                <p className="text-muted">
                  Ask a recruiter to create a job posting first.
                </p>
              </div>
            ) : (
              <>
                <div className="job-select-grid">
                  {jobs.map((job) => (
                    <div
                      key={job.id}
                      className={`job-select-card ${selectedJob?.id === job.id ? "job-selected" : ""}`}
                      onClick={() => setSelectedJob(job)}
                    >
                      <div className="job-select-header">
                        <h3 className="job-select-title">{job.title}</h3>
                        <span className="job-level-badge">{job.experience_level}</span>
                      </div>
                      <p className="job-select-company">{job.company}</p>
                      {job.skills_required?.length > 0 && (
                        <div className="job-select-skills">
                          {job.skills_required.slice(0, 4).map((skill) => (
                            <span key={skill} className="skill-tag-sm">{skill}</span>
                          ))}
                          {job.skills_required.length > 4 && (
                            <span className="skill-tag-sm skill-tag-more">
                              +{job.skills_required.length - 4}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  onClick={handleStart}
                  disabled={!selectedJob || isStarting}
                  className="btn btn-primary btn-lg start-btn"
                >
                  {isStarting ? (
                    <>
                      <span className="spinner" />
                      Preparing Interview...
                    </>
                  ) : (
                    <>
                      🎯 Begin Interview
                      {selectedJob && ` — ${selectedJob.title}`}
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Post-interview: Show scores
  if (scoreData) {
    return (
      <div className="interview-page">
        <div className="score-results">
          <div className="score-results-header">
            <h2 className="results-title">Interview Complete</h2>
            <p className="results-subtitle">
              Here's your performance assessment for {jobTitle}
            </p>
          </div>

          <div className="score-results-grid">
            <div className="score-chart-card glass-card">
              <ScoreChart
                skillScores={scoreData.skill_scores}
                totalScore={scoreData.total_score}
              />
            </div>

            <div className="score-details-card glass-card">
              <h3 className="details-title">AI Assessment</h3>

              {scoreData.summary && (
                <div className="details-section">
                  <h4>Summary</h4>
                  <p>{scoreData.summary}</p>
                </div>
              )}

              {scoreData.strengths?.length > 0 && (
                <div className="details-section">
                  <h4>💪 Strengths</h4>
                  <ul className="details-list strengths-list">
                    {scoreData.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {scoreData.weaknesses?.length > 0 && (
                <div className="details-section">
                  <h4>📈 Areas for Growth</h4>
                  <ul className="details-list weaknesses-list">
                    {scoreData.weaknesses.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                onClick={handleNewInterview}
                className="btn btn-primary btn-lg new-interview-btn"
              >
                Start New Interview
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active interview
  return (
    <div className="interview-page">
      <div className="interview-active-layout">
        {/* Main chat area */}
        <div className="interview-chat-area">
          <ChatAgent
            messages={messages}
            isStreaming={isStreaming}
            onSendMessage={handleSend}
            onEndInterview={handleEnd}
            questionNumber={questionNumber}
            maxQuestions={maxQuestions}
            interviewStatus={interviewStatus}
            jobTitle={jobTitle}
          />
          {error && (
            <div className="interview-error">
              <span>⚠️ {error}</span>
            </div>
          )}
        </div>

        {/* Sidebar with job context */}
        <div className="interview-sidebar">
          <div className="sidebar-card glass-card">
            <h3 className="sidebar-title">📋 Position Details</h3>
            {selectedJob && (
              <>
                <div className="sidebar-field">
                  <span className="field-label">Role</span>
                  <span className="field-value">{selectedJob.title}</span>
                </div>
                <div className="sidebar-field">
                  <span className="field-label">Company</span>
                  <span className="field-value">{selectedJob.company}</span>
                </div>
                <div className="sidebar-field">
                  <span className="field-label">Level</span>
                  <span className="field-value">{selectedJob.experience_level}</span>
                </div>
                {selectedJob.skills_required?.length > 0 && (
                  <div className="sidebar-field">
                    <span className="field-label">Skills</span>
                    <div className="sidebar-skills">
                      {selectedJob.skills_required.map((skill) => (
                        <span key={skill} className="skill-tag-sm">{skill}</span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="sidebar-card glass-card">
            <h3 className="sidebar-title">🎯 Progress</h3>
            <div className="sidebar-progress">
              <div className="progress-ring-wrapper">
                <svg width="80" height="80" viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r="34" fill="none" stroke="var(--glass-border)" strokeWidth="3" />
                  <circle
                    cx="40"
                    cy="40"
                    r="34"
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth="3"
                    strokeDasharray={`${(questionNumber / maxQuestions) * 214} 214`}
                    strokeLinecap="round"
                    transform="rotate(-90 40 40)"
                    className="score-ring-animated"
                  />
                  <text x="40" y="38" textAnchor="middle" className="progress-ring-text">
                    {questionNumber}
                  </text>
                  <text x="40" y="50" textAnchor="middle" className="progress-ring-label">
                    of {maxQuestions}
                  </text>
                </svg>
              </div>
              <p className="progress-hint">
                {questionNumber < 3
                  ? "Warming up..."
                  : questionNumber < maxQuestions - 2
                  ? "Deep dive phase"
                  : "Wrapping up soon"}
              </p>
            </div>
          </div>

          <div className="sidebar-card glass-card">
            <h3 className="sidebar-title">💡 Tips</h3>
            <ul className="tips-list">
              <li>Be specific and give examples</li>
              <li>It's okay to ask for clarification</li>
              <li>Explain your thought process</li>
              <li>Mention trade-offs in your solutions</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
