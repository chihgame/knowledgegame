import React from 'react';
import { FileSpreadsheet, ShieldCheck, X } from 'lucide-react';

export interface SheetConfirmDetail {
  label: string;
  value: string;
}

export interface SheetConfirmRequest {
  title: string;
  description: string;
  actionButtonLabel: string;
  details: SheetConfirmDetail[];
  onConfirm: () => Promise<void> | void;
}

interface SheetConfirmModalProps {
  request: SheetConfirmRequest | null;
  busy: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export const SheetConfirmModal: React.FC<SheetConfirmModalProps> = ({
  request,
  busy,
  error,
  onCancel,
  onConfirm,
}) => {
  if (!request) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-confirm-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-amber-400/50 bg-[#162038] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 id="sheet-confirm-title" className="text-lg font-black text-white">
                {request.title}
              </h3>
              <p className="mt-0.5 text-xs text-slate-300">{request.description}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white disabled:opacity-50"
            aria-label="關閉"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2 rounded-xl border border-slate-700/80 bg-[#0E1629] p-4">
          {request.details.map((item) => (
            <div
              key={`${item.label}-${item.value}`}
              className="flex items-start justify-between gap-4 text-xs"
            >
              <span className="shrink-0 font-semibold text-slate-400">{item.label}</span>
              <span className="text-right font-bold text-slate-100 break-all">{item.value}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-[11px] text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            試算表僅寫入玩家暱稱、學歷、就學狀態、性別與對戰勝負等統計欄位，完全不包含任何密碼或雜湊資訊。
          </span>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-500/50 bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200">
            {error}
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? '寫入試算表中⋯⋯' : request.actionButtonLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
