import { useState } from "react";
import { KeyRound, Lock, ShieldCheck } from "lucide-react";
import { apiClient } from "../api/client";

export const OPERATOR_TOKEN_KEY = "dcc_operator_token";

export default function OperatorAuthBanner({ actionLabel = "operational actions", onAuthChange }) {
  const [tokenInput, setTokenInput] = useState("");
  const [unlocked, setUnlocked] = useState(() => Boolean(sessionStorage.getItem(OPERATOR_TOKEN_KEY)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleUnlock = async (e) => {
    e.preventDefault();
    const candidate = tokenInput.trim();
    if (!candidate) return;
    setBusy(true);
    setError("");
    try {
      await apiClient.verifyOperatorToken(candidate);
      sessionStorage.setItem(OPERATOR_TOKEN_KEY, candidate);
      setUnlocked(true);
      setTokenInput("");
      if (onAuthChange) onAuthChange(candidate);
    } catch (err) {
      setError(err.message || "Operator token rejected");
    } finally {
      setBusy(false);
    }
  };

  const handleLock = () => {
    sessionStorage.removeItem(OPERATOR_TOKEN_KEY);
    setUnlocked(false);
    if (onAuthChange) onAuthChange("");
  };

  return (
    <div className="bg-panel border border-panelBorder rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        {unlocked ? (
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        ) : (
          <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
        )}
        <div>
          <p className="text-xs font-medium text-slate-200">
            {unlocked
              ? `Operator session unlocked (authorized for ${actionLabel})`
              : `Operator authentication required for ${actionLabel}`}
          </p>
          {error && <p className="text-[11px] text-rose-300 mt-0.5">{error}</p>}
        </div>
      </div>

      {unlocked ? (
        <button
          type="button"
          onClick={handleLock}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 self-start md:self-auto"
        >
          <Lock className="w-3.5 h-3.5" />
          Lock Session
        </button>
      ) : (
        <form onSubmit={handleUnlock} className="flex items-center gap-2">
          <input
            type="password"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Enter operator token"
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 w-48 focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={busy || !tokenInput.trim()}
            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-medium text-white"
          >
            {busy ? "Verifying..." : "Unlock"}
          </button>
        </form>
      )}
    </div>
  );
}
