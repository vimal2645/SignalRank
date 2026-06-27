import { useState, useRef, useEffect } from "react";

/**
 * ChatAgent — Real-time chat interface for AI interviews.
 * Displays message bubbles with typing indicator and streaming support.
 */
export default function ChatAgent({
  messages,
  isStreaming,
  onSendMessage,
  onEndInterview,
  questionNumber,
  maxQuestions,
  interviewStatus,
  jobTitle,
}) {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Focus input after AI finishes streaming
  useEffect(() => {
    if (!isStreaming && interviewStatus === "active") {
      inputRef.current?.focus();
    }
  }, [isStreaming, interviewStatus]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isStreaming) return;
    onSendMessage(text);
    setInput("");
  };

  const progressPercent = maxQuestions > 0 ? (questionNumber / maxQuestions) * 100 : 0;

  return (
    <div className="chat-container">
      {/* Chat Header */}
      <div className="chat-header">
        <div className="chat-header-left">
          <div className="chat-avatar-ai">
            <span>◇</span>
          </div>
          <div>
            <h3 className="chat-title">SignalRank AI Interviewer</h3>
            <p className="chat-subtitle">
              {jobTitle ? `Interview for ${jobTitle}` : "Technical Assessment"}
            </p>
          </div>
        </div>
        <div className="chat-header-right">
          <div className="question-progress">
            <span className="progress-text">
              Q{questionNumber}/{maxQuestions}
            </span>
            <div className="progress-bar">
              <div
                className="progress-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
          {interviewStatus === "active" && (
            <button
              onClick={onEndInterview}
              className="btn btn-danger btn-sm"
              title="End Interview"
            >
              End
            </button>
          )}
        </div>
      </div>

      {/* Messages Area */}
      <div className="chat-messages">
        {messages.map((msg, i) => (
          <div key={i} className={`chat-bubble-row ${msg.role}`}>
            {msg.role === "assistant" && (
              <div className="chat-avatar-small">◇</div>
            )}
            <div className={`chat-bubble ${msg.role}`}>
              <div className="bubble-content">
                {msg.content || (msg.isStreaming && <TypingIndicator />)}
              </div>
              {msg.isStreaming && msg.content && (
                <span className="streaming-cursor">▊</span>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      {interviewStatus === "active" ? (
        <form className="chat-input-area" onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isStreaming ? "AI is thinking..." : "Type your answer..."}
            disabled={isStreaming}
            className="chat-input"
            autoComplete="off"
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            className="chat-send-btn"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </form>
      ) : interviewStatus === "completed" || interviewStatus === "scored" ? (
        <div className="chat-ended">
          <span className="ended-icon">✓</span>
          Interview completed
        </div>
      ) : null}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="typing-indicator">
      <span className="dot" />
      <span className="dot" />
      <span className="dot" />
    </div>
  );
}
