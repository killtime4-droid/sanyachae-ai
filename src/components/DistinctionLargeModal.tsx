import React, { useEffect } from 'react';
import { AlertTriangle, ShieldAlert, ShieldCheck, X } from 'lucide-react';

export interface DistinctionLargeModalProps {
  name: string;
  scientificName?: string;
  status: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  confidence: number;
  keyDistinction: string;
  toxicName?: string | null;
  toxicWarning?: string | null;
  onClose: () => void;
}

const DistinctionLargeModal: React.FC<DistinctionLargeModalProps> = ({
  name,
  scientificName,
  status,
  confidence,
  keyDistinction,
  toxicName,
  toxicWarning,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const statusInfo =
    status === 'EDIBLE'
      ? {
          label: '○ 식용 (EDIBLE)',
          badgeCls: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
          icon: <ShieldCheck className="w-5 h-5 shrink-0" />,
        }
      : status === 'CAUTION'
      ? {
          label: '△ 주의 (CAUTION)',
          badgeCls: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
          icon: <AlertTriangle className="w-5 h-5 shrink-0" />,
        }
      : {
          label: '✕ 독성 (TOXIC)',
          badgeCls: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
          icon: <ShieldAlert className="w-5 h-5 shrink-0" />,
        };

  return (
    <div
      className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label="구별 포인트 크게 보기"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#161D26] border border-white/[0.12] rounded-2xl p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] text-slate-400 font-medium">야외 큰 글씨 대조</span>
            <h2 className="text-2xl font-bold text-slate-100 tracking-tight leading-tight mt-0.5 break-words">
              {name}
            </h2>
            {scientificName && (
              <p className="text-xs font-mono text-slate-400 italic mt-0.5 truncate">
                {scientificName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 transition shrink-0"
            title="닫기"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Pill */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-semibold ${statusInfo.badgeCls}`}
          >
            {statusInfo.icon}
            <span>{statusInfo.label}</span>
          </div>
          <span className="text-sm font-mono font-semibold text-slate-300">
            일치도 {confidence}%
          </span>
        </div>

        {/* Large Key Distinction 1-Line */}
        <div className="bg-[#0F141B] border border-white/[0.08] rounded-xl p-4 flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-emerald-300">핵심 구별 포인트</span>
          <p className="text-base font-medium text-slate-100 leading-relaxed break-words">
            {keyDistinction}
          </p>
        </div>

        {/* Similar Toxic Warning (if present) */}
        {(toxicName || toxicWarning) && (
          <div className="bg-rose-500/10 border border-rose-400/30 rounded-xl p-4 flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>유사 독초 주의{toxicName ? ` · ${toxicName}` : ''}</span>
            </div>
            {toxicWarning && (
              <p className="text-sm font-medium text-rose-200 leading-relaxed break-words">
                {toxicWarning}
              </p>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-100 font-semibold text-sm transition"
        >
          닫기
        </button>
      </div>
    </div>
  );
};

export default DistinctionLargeModal;
