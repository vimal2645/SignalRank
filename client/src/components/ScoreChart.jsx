import { useMemo } from "react";

/**
 * ScoreChart — SVG Radar chart + score bar visualization for skill scores.
 * Pure SVG, no external chart library needed.
 */
export default function ScoreChart({ skillScores, totalScore, size = 280 }) {
  const skills = useMemo(() => {
    if (!skillScores || typeof skillScores !== "object") return [];
    return Object.entries(skillScores).map(([name, score]) => ({
      name: name.replace(/_/g, " "),
      score: Math.max(0, Math.min(100, Number(score) || 0)),
    }));
  }, [skillScores]);

  if (skills.length === 0) {
    return (
      <div className="score-chart-empty">
        <span>No scores available yet</span>
      </div>
    );
  }

  const center = size / 2;
  const radius = size / 2 - 40;
  const levels = [20, 40, 60, 80, 100];
  const angleStep = (2 * Math.PI) / skills.length;

  // Generate polygon points for a given level
  const getPolygonPoints = (level) => {
    return skills
      .map((_, i) => {
        const angle = i * angleStep - Math.PI / 2;
        const r = (level / 100) * radius;
        return `${center + r * Math.cos(angle)},${center + r * Math.sin(angle)}`;
      })
      .join(" ");
  };

  // Generate data polygon points
  const dataPoints = skills
    .map((skill, i) => {
      const angle = i * angleStep - Math.PI / 2;
      const r = (skill.score / 100) * radius;
      return `${center + r * Math.cos(angle)},${center + r * Math.sin(angle)}`;
    })
    .join(" ");

  // Label positions
  const labelPositions = skills.map((skill, i) => {
    const angle = i * angleStep - Math.PI / 2;
    const labelR = radius + 24;
    return {
      x: center + labelR * Math.cos(angle),
      y: center + labelR * Math.sin(angle),
      name: skill.name,
      score: skill.score,
    };
  });

  return (
    <div className="score-chart">
      {/* Total Score Circle */}
      <div className="total-score-wrapper">
        <svg width="100" height="100" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="42" fill="none" stroke="var(--glass-border)" strokeWidth="4" />
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="url(#scoreGradient)"
            strokeWidth="4"
            strokeDasharray={`${(totalScore / 100) * 264} 264`}
            strokeLinecap="round"
            transform="rotate(-90 50 50)"
            className="score-ring-animated"
          />
          <defs>
            <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--accent-primary)" />
              <stop offset="100%" stopColor="var(--accent-secondary)" />
            </linearGradient>
          </defs>
          <text x="50" y="46" textAnchor="middle" className="score-number">
            {totalScore}
          </text>
          <text x="50" y="62" textAnchor="middle" className="score-label-small">
            / 100
          </text>
        </svg>
        <span className="total-label">Overall Score</span>
      </div>

      {/* Radar Chart */}
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="radar-chart"
      >
        {/* Background grid */}
        {levels.map((level) => (
          <polygon
            key={level}
            points={getPolygonPoints(level)}
            fill="none"
            stroke="var(--glass-border)"
            strokeWidth="1"
            opacity="0.3"
          />
        ))}

        {/* Axis lines */}
        {skills.map((_, i) => {
          const angle = i * angleStep - Math.PI / 2;
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={center + radius * Math.cos(angle)}
              y2={center + radius * Math.sin(angle)}
              stroke="var(--glass-border)"
              strokeWidth="1"
              opacity="0.2"
            />
          );
        })}

        {/* Data polygon */}
        <polygon
          points={dataPoints}
          fill="url(#radarFill)"
          stroke="var(--accent-primary)"
          strokeWidth="2"
          className="radar-data-polygon"
        />

        {/* Data points */}
        {skills.map((skill, i) => {
          const angle = i * angleStep - Math.PI / 2;
          const r = (skill.score / 100) * radius;
          return (
            <circle
              key={i}
              cx={center + r * Math.cos(angle)}
              cy={center + r * Math.sin(angle)}
              r="4"
              fill="var(--accent-primary)"
              stroke="var(--bg-primary)"
              strokeWidth="2"
              className="radar-point"
            />
          );
        })}

        {/* Labels */}
        {labelPositions.map((pos, i) => (
          <text
            key={i}
            x={pos.x}
            y={pos.y}
            textAnchor="middle"
            dominantBaseline="central"
            className="radar-label"
          >
            {pos.name}
          </text>
        ))}

        <defs>
          <linearGradient id="radarFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.3" />
            <stop offset="100%" stopColor="var(--accent-secondary)" stopOpacity="0.1" />
          </linearGradient>
        </defs>
      </svg>

      {/* Skill Bars */}
      <div className="skill-bars">
        {skills.map((skill) => (
          <div key={skill.name} className="skill-bar-row">
            <div className="skill-bar-header">
              <span className="skill-bar-name">{skill.name}</span>
              <span className="skill-bar-value">{skill.score}</span>
            </div>
            <div className="skill-bar-track">
              <div
                className="skill-bar-fill"
                style={{ width: `${skill.score}%` }}
                data-score={skill.score}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
