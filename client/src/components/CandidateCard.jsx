/**
 * CandidateCard — Summary card for a candidate's assessment.
 * Shows score, status, and key metrics in a glassmorphism card.
 */
export default function CandidateCard({
  candidate,
  assessment,
  onViewDetails,
  onHire,
  onReject,
}) {
  const score = assessment?.total_score ?? null;
  const status = assessment?.status ?? "pending";
  const name = candidate?.full_name || candidate?.email?.split("@")[0] || "Unknown";
  const avatar = candidate?.avatar_url;
  const skills = assessment?.skill_scores || {};
  const topSkills = Object.entries(skills)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3);

  const getScoreColor = (s) => {
    if (s >= 80) return "score-excellent";
    if (s >= 60) return "score-good";
    if (s >= 40) return "score-average";
    return "score-low";
  };

  const statusConfig = {
    pending: { label: "Pending", cls: "status-pending" },
    in_progress: { label: "In Progress", cls: "status-progress" },
    completed: { label: "Completed", cls: "status-completed" },
    scored: { label: "Scored", cls: "status-scored" },
    reviewed: { label: "Reviewed", cls: "status-reviewed" },
  };

  const st = statusConfig[status] || statusConfig.pending;

  return (
    <div className="candidate-card" onClick={onViewDetails}>
      {/* Header */}
      <div className="card-header-row">
        <div className="card-avatar-section">
          {avatar ? (
            <img src={avatar} alt={name} className="card-avatar" />
          ) : (
            <div className="card-avatar-fallback">
              {name[0].toUpperCase()}
            </div>
          )}
          <div>
            <h4 className="card-name">{name}</h4>
            <span className={`status-badge ${st.cls}`}>{st.label}</span>
          </div>
        </div>

        {score !== null && (
          <div className={`card-score ${getScoreColor(score)}`}>
            <span className="card-score-number">{score}</span>
            <span className="card-score-label">/ 100</span>
          </div>
        )}
      </div>

      {/* Top Skills */}
      {topSkills.length > 0 && (
        <div className="card-skills">
          {topSkills.map(([skill, value]) => (
            <div key={skill} className="card-skill-chip">
              <span className="chip-name">{skill.replace(/_/g, " ")}</span>
              <span className="chip-score">{value}</span>
            </div>
          ))}
        </div>
      )}

      {/* Summary */}
      {assessment?.ai_summary && (
        <p className="card-summary">{assessment.ai_summary}</p>
      )}

      {/* Duration */}
      {assessment?.duration_seconds && (
        <div className="card-meta">
          <span className="meta-item">
            ⏱ {Math.round(assessment.duration_seconds / 60)} min
          </span>
          <span className="meta-item">
            📝 {assessment.question_count || 0} questions
          </span>
        </div>
      )}

      {/* Actions */}
      {status === "scored" && (
        <div className="card-actions">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onHire?.(assessment.id);
            }}
            className="btn btn-success btn-sm"
          >
            ✓ Hire
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onReject?.(assessment.id);
            }}
            className="btn btn-ghost btn-sm"
          >
            ✗ Reject
          </button>
        </div>
      )}
    </div>
  );
}
