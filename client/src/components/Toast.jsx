import { createContext, useContext, useState, useCallback, useEffect } from "react";

// ─── Toast Context ───────────────────────────────────────────
const ToastContext = createContext(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within a ToastProvider");
  return ctx;
}

// ─── Provider ────────────────────────────────────────────────
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback(({ message, type = "info", duration = 4000 }) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type, duration }]);
    return id;
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = {
    success: (msg, opts = {}) => addToast({ message: msg, type: "success", ...opts }),
    error:   (msg, opts = {}) => addToast({ message: msg, type: "error",   ...opts }),
    info:    (msg, opts = {}) => addToast({ message: msg, type: "info",    ...opts }),
    warn:    (msg, opts = {}) => addToast({ message: msg, type: "warn",    ...opts }),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

// ─── Container ───────────────────────────────────────────────
function ToastContainer({ toasts, onRemove }) {
  if (!toasts.length) return null;
  return (
    <div style={{
      position: "fixed",
      bottom: "1.5rem",
      right: "1.5rem",
      zIndex: 9999,
      display: "flex",
      flexDirection: "column",
      gap: "0.625rem",
      pointerEvents: "none",
    }}>
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onRemove={onRemove} />
      ))}
    </div>
  );
}

// ─── Individual toast ────────────────────────────────────────
const TYPE_STYLES = {
  success: { border: "rgba(16,185,129,0.35)", glow: "rgba(16,185,129,0.12)", icon: "✓", color: "#34d399" },
  error:   { border: "rgba(239,68,68,0.35)",  glow: "rgba(239,68,68,0.12)",  icon: "✕", color: "#f87171" },
  warn:    { border: "rgba(245,158,11,0.35)", glow: "rgba(245,158,11,0.12)", icon: "⚠", color: "#fbbf24" },
  info:    { border: "rgba(59,130,246,0.35)", glow: "rgba(59,130,246,0.12)", icon: "ℹ", color: "#93c5fd" },
};

function ToastItem({ toast, onRemove }) {
  const [visible, setVisible] = useState(false);
  const style = TYPE_STYLES[toast.type] || TYPE_STYLES.info;

  useEffect(() => {
    // Animate in
    const inTimer = requestAnimationFrame(() => setVisible(true));
    // Auto-remove
    const outTimer = setTimeout(() => {
      setVisible(false);
      setTimeout(() => onRemove(toast.id), 300);
    }, toast.duration);

    return () => {
      cancelAnimationFrame(inTimer);
      clearTimeout(outTimer);
    };
  }, [toast.id, toast.duration, onRemove]);

  return (
    <div
      onClick={() => { setVisible(false); setTimeout(() => onRemove(toast.id), 300); }}
      style={{
        pointerEvents: "all",
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        gap: "0.75rem",
        padding: "0.875rem 1.25rem",
        borderRadius: "14px",
        background: "rgba(10, 18, 37, 0.96)",
        border: `1px solid ${style.border}`,
        boxShadow: `0 8px 32px rgba(0,0,0,0.5), 0 0 20px ${style.glow}`,
        backdropFilter: "blur(12px)",
        maxWidth: "380px",
        minWidth: "260px",
        transform: visible ? "translateX(0) scale(1)" : "translateX(120%) scale(0.95)",
        opacity: visible ? 1 : 0,
        transition: "transform 300ms cubic-bezier(0.34,1.56,0.64,1), opacity 300ms ease",
      }}
    >
      <span style={{
        width: 28, height: 28,
        borderRadius: "50%",
        background: `${style.glow}`,
        border: `1px solid ${style.border}`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: "0.875rem",
        color: style.color,
        flexShrink: 0,
        fontWeight: 700,
      }}>
        {style.icon}
      </span>
      <span style={{
        color: "var(--text-primary)",
        fontSize: "0.875rem",
        lineHeight: 1.5,
        flex: 1,
      }}>
        {toast.message}
      </span>
    </div>
  );
}

export default ToastProvider;
