import { useState, useRef } from "react";

/**
 * ResumeUpload — Drag-and-drop/paste resume upload component.
 */
export default function ResumeUpload({ onAnalyze, isLoading }) {
  const [dragActive, setDragActive] = useState(false);
  const [resumeText, setResumeText] = useState("");
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState("");
  const fileInputRef = useRef(null);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleFile = (selectedFile) => {
    if (!selectedFile) return;

    setFile(selectedFile);
    setFileName(selectedFile.name);
    // Clear the text area to indicate that the file has taken precedence
    setResumeText("");
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const droppedFile = e.dataTransfer.files?.[0];
    handleFile(droppedFile);
  };

  const handleFileInput = (e) => {
    const selectedFile = e.target.files?.[0];
    handleFile(selectedFile);
  };

  const handleSubmit = () => {
    if (!onAnalyze || isLoading) return;

    if (file) {
      onAnalyze(file);
    } else if (resumeText.trim()) {
      // If user only pasted text, create a file from it
      const blob = new Blob([resumeText.trim()], { type: "text/plain" });
      const textFile = new File([blob], "pasted-resume.txt", { type: "text/plain" });
      onAnalyze(textFile);
    }
  };

  return (
    <div className="resume-upload">
      <div
        className={`drop-zone ${dragActive ? "drop-zone-active" : ""}`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt,.md"
          onChange={handleFileInput}
          className="hidden-input"
        />
        <div className="drop-zone-content">
          <div className="drop-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="12" y1="18" x2="12" y2="12" />
              <polyline points="9 15 12 12 15 15" />
            </svg>
          </div>
          <p className="drop-text">
            {fileName || "Drop resume here or click to upload"}
          </p>
          <p className="drop-hint">Supports .pdf, .docx, .txt, and .md</p>
        </div>
      </div>

      {/* Text area for pasting resume content */}
      <div className="resume-text-area">
        <label className="text-area-label">Or paste resume text below:</label>
        <textarea
          value={resumeText}
          onChange={(e) => {
            setResumeText(e.target.value);
            setFile(null); // Typing in the text area clears the file selection
            setFileName("");
          }}
          placeholder="Paste the full text content of your resume here..."
          className="resume-textarea"
          rows={8}
        />
      </div>

      <button
        onClick={handleSubmit}
        disabled={(!file && !resumeText.trim()) || isLoading}
        className="btn btn-primary btn-lg resume-analyze-btn"
      >
        {isLoading ? (
          <>
            <span className="spinner" />
            Analyzing...
          </>
        ) : (
          <>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            Analyze Resume
          </>
        )}
      </button>
    </div>
  );
}
