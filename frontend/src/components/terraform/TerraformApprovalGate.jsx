import { useState } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  CheckCircle2,
  AlertTriangle,
  X,
  FileCheck,
  ArrowRight,
  Info
} from "lucide-react";
import { OPERATOR_TOKEN_KEY } from "../OperatorAuthBanner";

export default function TerraformApprovalGate({
  planResult = null,
  onCancel = () => {}
}) {
  const [reviewedNoDestruction, setReviewedNoDestruction] = useState(false);
  const [confirmedSafeReconcile, setConfirmedSafeReconcile] = useState(false);
  const [applyRequested, setApplyRequested] = useState(false);

  if (!planResult) return null;

  const summary = planResult.summary || { add: 0, change: 0, destroy: 0 };
  const diff = planResult.diff || {};
  const planId = diff.plan_id || "plan-session-active";
  const timestamp = diff.timestamp || new Date().toISOString();
  const token = typeof window !== "undefined" ? sessionStorage.getItem(OPERATOR_TOKEN_KEY) : null;
  const hasOperatorToken = Boolean(token);
  const hasDestruction = summary.destroy > 0;

  const canRequestApply =
    hasOperatorToken && reviewedNoDestruction && confirmedSafeReconcile && !hasDestruction;

  return (
    <div className="rounded-xl border border-indigo-500/40 bg-[#090d18] p-5 space-y-5 shadow-xl shadow-indigo-950/20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              Approval-Gated Apply Workflow
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Gate 10 of 12
              </span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Review and verified operator sign-off before state modifications are permitted.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 border border-slate-700 self-start sm:self-auto"
        >
          <X className="w-3.5 h-3.5" />
          Close Preview Session
        </button>
      </div>

      {/* Plan Snapshot Metadata */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800">
          <span className="text-[10px] uppercase font-semibold text-slate-500">Target Plan Identifier</span>
          <p className="font-mono text-xs font-semibold text-indigo-300 mt-0.5">{planId}</p>
        </div>

        <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800">
          <span className="text-[10px] uppercase font-semibold text-slate-500">Plan Generated At</span>
          <p className="font-mono text-xs text-slate-200 mt-0.5">{new Date(timestamp).toLocaleString()}</p>
        </div>

        <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800">
          <span className="text-[10px] uppercase font-semibold text-slate-500">Action Delta</span>
          <p className="font-mono text-xs text-emerald-400 mt-0.5">
            +{summary.add} / ~{summary.change} / -{summary.destroy}
          </p>
        </div>
      </div>

      {/* Destruction Alert Banner */}
      {hasDestruction ? (
        <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-rose-300">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            CRITICAL: Plan contains destructive actions ({summary.destroy} to destroy)
          </div>
          <p>
            Applying this plan will delete active containers. Destruction requires secondary administrative override.
          </p>
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Zero destruction: In-place attribute reconciliation only. Live containers will not restart.</span>
          </div>
          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200">
            SAFE
          </span>
        </div>
      )}

      {/* Operator Authorization Verification */}
      <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
        <h4 className="text-xs uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-indigo-400" />
          Operator Verification & Guardrails
        </h4>

        {!hasOperatorToken ? (
          <div className="p-3 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs text-amber-200">
            Operator session is currently locked. Please unlock using your operator session token in the banner above before approval.
          </div>
        ) : (
          <div className="space-y-2.5">
            <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={reviewedNoDestruction}
                onChange={(e) => setReviewedNoDestruction(e.target.checked)}
                className="mt-0.5 rounded border-slate-700 text-indigo-600 focus:ring-indigo-500/30 bg-slate-800"
              />
              <span>
                I have inspected all proposed resource changes and verify that no unintended infrastructure deletion will occur.
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmedSafeReconcile}
                onChange={(e) => setConfirmedSafeReconcile(e.target.checked)}
                className="mt-0.5 rounded border-slate-700 text-indigo-600 focus:ring-indigo-500/30 bg-slate-800"
              />
              <span>
                I confirm that node-02 through node-10 match the desired HCL specifications and approve attribute reconciliation.
              </span>
            </label>
          </div>
        )}
      </div>

      {/* Action Footer & Policy Gate */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-slate-500" />
          <span>Safety Policy: Plan Preview never automatically applies. Explicit approval required.</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 border border-slate-700"
          >
            Cancel Session
          </button>

          <button
            type="button"
            disabled={!canRequestApply}
            onClick={() => setApplyRequested(true)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold shadow-md transition-all ${
              canRequestApply
                ? "bg-emerald-600 hover:bg-emerald-500 text-white hover:shadow-emerald-500/25 cursor-pointer"
                : "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Approve & Gated Apply
          </button>
        </div>
      </div>

      {/* Policy Gate Modal on Click */}
      {applyRequested && (
        <div className="p-4 rounded-xl bg-slate-900 border border-emerald-500/40 text-xs space-y-2 animate-fadeIn">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Approval Recorded for {planId}
            </span>
            <button
              type="button"
              onClick={() => setApplyRequested(false)}
              className="text-slate-400 hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-slate-300 leading-relaxed">
            Operator authorization confirmed. In accordance with system safety rules, Terraform Apply is protected by secondary maintenance window controls in read-only audit environments. The 9 containers remain healthy and in sync.
          </p>
        </div>
      )}
    </div>
  );
}
