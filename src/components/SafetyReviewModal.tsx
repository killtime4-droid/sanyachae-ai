import React, { useEffect, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, ImageOff, ShieldAlert, X } from 'lucide-react';
import type { EncyclopediaItem } from '../App.tsx';

export interface SafetyReviewModalProps {
  items: EncyclopediaItem[];
  onClose: () => void;
}

const reviewThumbCache = new Map<string, string | null>();

async function fetchReviewThumb(scientificName?: string, commonName?: string): Promise<string | null> {
  const cleanSci = (scientificName || '').replace(/[()[\]{},;]/g, ' ').trim().split(/\s+/).slice(0, 2).join(' ');
  const cleanCommon = (commonName || '').trim();
  const key = `${cleanSci}__${cleanCommon}`;
  if (reviewThumbCache.has(key)) return reviewThumbCache.get(key) || null;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const urls = [
    cleanSci ? `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanSci.replace(/ /g, '_'))}` : null,
    cleanCommon ? `https://ko.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanCommon.replace(/ /g, '_'))}` : null,
  ].filter(Boolean) as string[];

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const img = data?.thumbnail?.source || data?.originalimage?.source;
        if (img) {
          reviewThumbCache.set(key, img);
          return img;
        }
      }
    } catch {
      // continue
    }
  }
  reviewThumbCache.set(key, null);
  return null;
}

const SafetyReviewModal: React.FC<SafetyReviewModalProps> = ({ items, onClose }) => {
  const [index, setIndex] = useState<number>(0);
  const [revealed, setRevealed] = useState<boolean>(false);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  const safeIndex = Math.min(index, Math.max(0, items.length - 1));
  const current = items[safeIndex];

  useEffect(() => {
    setRevealed(false);
    setThumbUrl(null);
    if (!current) return;
    let cancelled = false;
    fetchReviewThumb(current.scientific_name, current.name).then((url) => {
      if (!cancelled) setThumbUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [current?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!current) return null;

  const habitats =
    Array.isArray(current.habitatTags) && current.habitatTags.length > 0
      ? current.habitatTags.join(', ')
      : Array.isArray(current.fullData?.habitat_tags) && current.fullData.habitat_tags.length > 0
      ? current.fullData.habitat_tags.join(', ')
      : current.fullData?.detailed_info?.habitat || '기록된 자생 환경 없음';

  const keyDiff = current.fullData?.quick_diff?.[0];
  const distinctionText = keyDiff
    ? `[${keyDiff.feature}] ${keyDiff.target}${keyDiff.toxic ? ` (유사 종: ${keyDiff.toxic})` : ''}`
    : current.basis || '상세 구별 기록 없음';

  return (
    <div
      className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label="독성·주의 기록 빠른 복습"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#161D26] border border-white/[0.1] rounded-2xl p-5 flex flex-col gap-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400/90" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">독성·주의 안전 복습</h2>
              <p className="text-[11px] text-slate-400">
                산행 전 위험 종 자가 점검 · {safeIndex + 1} / {items.length}
              </p>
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

        {/* Photo Preview */}
        <div className="w-full h-44 rounded-xl overflow-hidden bg-[#0F141B] border border-white/[0.08] flex items-center justify-center">
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt="복습 대상 사진"
              className="w-full h-full object-cover"
              onError={() => setThumbUrl(null)}
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-slate-500 px-4 text-center">
              <ImageOff className="w-5 h-5" />
              <span className="text-[11px]">오프라인 또는 참고 사진 없음 · 자생 환경으로 떠올려 보세요</span>
            </div>
          )}
        </div>

        {/* Always Visible Clues: Grade & Habitat */}
        <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-3 flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400 text-[11px]">위험 등급</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${
                current.status === 'TOXIC'
                  ? 'bg-rose-500/10 border-rose-400/25 text-rose-300'
                  : 'bg-amber-500/10 border-amber-400/25 text-amber-300'
              }`}
            >
              {current.status === 'TOXIC' ? '✕ 독성 (TOXIC)' : '△ 주의 (CAUTION)'}
            </span>
          </div>
          <div className="flex flex-col gap-0.5 pt-1.5 border-t border-white/[0.06]">
            <span className="text-[10px] text-slate-400">자생 환경 단서</span>
            <p className="text-xs text-slate-200 leading-snug">{habitats}</p>
          </div>
        </div>

        {/* Revealable Answer Area */}
        {!revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="w-full py-3 rounded-xl bg-[#2F7A60] hover:bg-[#388D6F] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>구별 포인트 확인 (이름 공개)</span>
          </button>
        ) : (
          <div className="bg-[#0F141B] border border-[#3D8B6E]/35 rounded-xl p-3.5 flex flex-col gap-2 animate-fadeIn">
            <div className="flex items-baseline justify-between gap-2 flex-wrap">
              <span className="text-sm font-bold text-slate-100">{current.name}</span>
              {current.scientific_name && (
                <span className="text-[10px] font-mono text-emerald-400/90 italic">
                  {current.scientific_name}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">{distinctionText}</p>
            {current.fullData?.similar_toxic_warning && (
              <div className="text-[11px] text-amber-300/90 flex items-start gap-1.5 pt-1.5 border-t border-white/[0.06]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{current.fullData.similar_toxic_warning}</span>
              </div>
            )}
          </div>
        )}

        {/* Navigation Footer */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={safeIndex === 0}
            onClick={() => setIndex((prev) => Math.max(0, prev - 1))}
            className="flex-1 py-2 px-3 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] disabled:opacity-35 border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center justify-center gap-1 transition"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>이전</span>
          </button>
          <button
            type="button"
            disabled={safeIndex >= items.length - 1}
            onClick={() => setIndex((prev) => Math.min(items.length - 1, prev + 1))}
            className="flex-1 py-2 px-3 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] disabled:opacity-35 border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center justify-center gap-1 transition"
          >
            <span>다음</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default SafetyReviewModal;
