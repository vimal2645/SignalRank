import { useState, useCallback, useRef } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "";

/**
 * useInterview — Manages the interview lifecycle.
 * Handles starting interviews, sending messages via SSE, and ending sessions.
 */
export function useInterview() {
  const [messages, setMessages] = useState([]);
  const [assessmentId, setAssessmentId] = useState(null);
  const [jobTitle, setJobTitle] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [questionNumber, setQuestionNumber] = useState(0);
  const [maxQuestions, setMaxQuestions] = useState(10);
  const [interviewStatus, setInterviewStatus] = useState("idle"); // idle | active | completed | scored
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  /**
   * Start a new interview session.
   */
  const startInterview = useCallback(async (candidateId, jobId) => {
    setIsStarting(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/api/interview/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidate_id: candidateId, job_id: jobId }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to start interview");
      }

      const data = await res.json();
      setAssessmentId(data.assessment_id);
      setJobTitle(data.job_title);
      setMessages([
        { role: "assistant", content: data.first_message, timestamp: new Date() },
      ]);
      setQuestionNumber(1);
      setInterviewStatus("active");
    } catch (err) {
      setError(err.message);
    } finally {
      setIsStarting(false);
    }
  }, []);

  /**
   * Send a message and receive streamed AI response via SSE.
   */
  const sendMessage = useCallback(
    async (messageText, jobId) => {
      if (!assessmentId || isStreaming) return;

      setIsStreaming(true);
      setError(null);

      // Add user message immediately
      const userMsg = {
        role: "user",
        content: messageText,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, userMsg]);

      // Add placeholder for AI response
      const aiMsgIndex = messages.length + 1;
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "", timestamp: new Date(), isStreaming: true },
      ]);

      try {
        const controller = new AbortController();
        abortRef.current = controller;

        const res = await fetch(`${API_BASE}/api/interview/message`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assessment_id: assessmentId,
            message: messageText,
            job_id: jobId,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Failed to send message");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let fullResponse = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const text = decoder.decode(value, { stream: true });
          const lines = text.split("\n");

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const data = JSON.parse(line.slice(6));

                if (data.error) {
                  throw new Error(data.error);
                }

                if (data.chunk) {
                  fullResponse += data.chunk;
                  setMessages((prev) => {
                    const updated = [...prev];
                    updated[updated.length - 1] = {
                      role: "assistant",
                      content: fullResponse,
                      timestamp: new Date(),
                      isStreaming: !data.done,
                    };
                    return updated;
                  });
                }

                if (data.done) {
                  if (data.question_number) setQuestionNumber(data.question_number);
                  if (data.max_questions) setMaxQuestions(data.max_questions);
                }
              } catch (parseErr) {
                // Skip invalid JSON lines
              }
            }
          }
        }
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message);
          // Remove the empty AI message on error
          setMessages((prev) => prev.filter((_, i) => i !== prev.length - 1));
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [assessmentId, isStreaming, messages.length]
  );

  /**
   * End the interview session.
   */
  const endInterview = useCallback(async () => {
    if (!assessmentId) return;

    try {
      const res = await fetch(`${API_BASE}/api/interview/end`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assessment_id: assessmentId }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to end interview");
      }

      const data = await res.json();
      setInterviewStatus("completed");
      return data;
    } catch (err) {
      setError(err.message);
    }
  }, [assessmentId]);

  /**
   * Score the completed interview.
   */
  const scoreInterview = useCallback(async () => {
    if (!assessmentId) return null;

    try {
      const res = await fetch(`${API_BASE}/api/score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assessment_id: assessmentId }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Scoring failed");
      }

      const data = await res.json();
      setInterviewStatus("scored");
      return data;
    } catch (err) {
      setError(err.message);
      return null;
    }
  }, [assessmentId]);

  /**
   * Cancel streaming response.
   */
  const cancelStream = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      setIsStreaming(false);
    }
  }, []);

  /**
   * Reset interview state.
   */
  const resetInterview = useCallback(() => {
    setMessages([]);
    setAssessmentId(null);
    setJobTitle("");
    setIsStreaming(false);
    setQuestionNumber(0);
    setInterviewStatus("idle");
    setError(null);
  }, []);

  return {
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
    cancelStream,
    resetInterview,
  };
}
