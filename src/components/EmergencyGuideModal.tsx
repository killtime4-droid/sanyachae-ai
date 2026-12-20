import React, { useEffect } from 'react';
import { AlertTriangle, Clock, PhoneCall, ShieldAlert, X } from 'lucide-react';

export interface RecentIdentificationSummary {
  name: string;
  status: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  timestamp?: number;
}

export interface EmergencyGuideModalProps {
  recentItem?: RecentIdentificationSummary | null;
  onClose: () => void;
}

const EmergencyGuideModal: React.FC<EmergencyGuideModalProps> = ({ recentItem, onClose }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const statusLabel = (status: 'EDIBLE' | 'CAUTION' | 'TOXIC') => {
    if (status === 'TOXIC') return '독성/식용불가';
    if (status === 'CAUTION') return '주의/재확인';
    return '식용 가능';
  };

  return (
    <div
      className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label="오식 응급 대응 안내"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#161D26] border border-rose-400/25 rounded-2xl p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-400/25 text-rose-300 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">오식 응급 대응 안내</h2>
              <p className="text-[11px] text-slate-400">오프라인에서도 즉시 열람 가능</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 transition"
            title="닫기"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 119 Direct Emergency Call */}
        <a
          href="tel:119"
          className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition active:scale-[0.99]"
        >
          <PhoneCall className="w-4 h-4" />
          <span>119 긴급 전화 연결</span>
        </a>

        {/* 3 Core Emergency Rules */}
        <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-3.5 flex flex-col gap-2.5 text-xs text-slate-200 leading-relaxed">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>핵심 응급 수칙 3가지</span>
          </div>
          <ol className="flex flex-col gap-2 list-decimal list-inside text-slate-300">
            <li>
              <strong className="text-slate-100">임의로 구토를 유도하지 마십시오.</strong> 기도 흡인이나 식도 손상을 악화시킬 수 있습니다.
            </li>
            <li>
              <strong className="text-slate-100">섭취한 식물·버섯의 남은 조각과 촬영 사진을 보존</strong>해 의료진에게 그대로 보여주세요.
            </li>
            <li>
              <strong className="text-slate-100">섭취 시각과 최초 증상 발생 시각을 메모</strong>해 즉시 가까운 응급실·의료기관으로 이동하십시오.
            </li>
          </ol>
        </div>

        {/* Recent Identification Summary (if available) */}
        {recentItem && (
          <div className="bg-[#0F141B] border border-white/[0.08] rounded-xl px-3.5 py-2.5 flex flex-col gap-1">
            <span className="text-[10px] text-slate-400 flex items-center gap-1 font-medium">
              <Clock className="w-3 h-3 text-slate-400" />
              최근 판별 기록 (의료진 전달용)
            </span>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-100 truncate">
                {recentItem.name}{' '}
                <span className="text-[11px] font-normal text-slate-400">
                  ({statusLabel(recentItem.status)})
                </span>
              </span>
              {recentItem.timestamp && (
                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                  {new Date(recentItem.timestamp).toLocaleString('ko-KR')}
                </span>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-200 font-medium text-xs transition"
        >
          닫기
        </button>
      </div>
    </div>
  );
};

export default EmergencyGuideModal;
