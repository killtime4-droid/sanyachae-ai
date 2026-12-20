import React, { useEffect, useState } from 'react';
import { AlertTriangle, ImageOff, Leaf, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { ResolvedLocale } from '../i18n.ts';

export interface FieldGuideCardModalProps {
  locale?: ResolvedLocale;
  name: string;
  scientificName?: string;
  category?: string;
  status: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  confidence: number;
  photoUrl?: string | null;
  keyTraits?: string[];
  keyDistinction: string;
  companionOrSeasonNote?: string | null;
  onClose: () => void;
}

const cardWikiCache = new Map<string, string | null>();

async function fetchCardPhoto(scientificName?: string, commonName?: string): Promise<string | null> {
  const cleanSci = (scientificName || '').replace(/[()[\]{},;]/g, ' ').trim().split(/\s+/).slice(0, 2).join(' ');
  const cleanCommon = (commonName || '').trim();
  const key = `${cleanSci}__${cleanCommon}`;
  if (cardWikiCache.has(key)) return cardWikiCache.get(key) || null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const endpoints = [
    cleanSci ? `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanSci.replace(/ /g, '_'))}` : null,
    cleanCommon ? `https://ko.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanCommon.replace(/ /g, '_'))}` : null,
  ].filter(Boolean) as string[];

  for (const url of endpoints) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const img = data?.thumbnail?.source || data?.originalimage?.source;
        if (img) {
          cardWikiCache.set(key, img);
          return img;
        }
      }
    } catch {
      // continue
    }
  }
  cardWikiCache.set(key, null);
  return null;
}

const FieldGuideCardModal: React.FC<FieldGuideCardModalProps> = ({
  locale = 'ko',
  name,
  scientificName,
  category,
  status,
  confidence,
  photoUrl,
  keyTraits = [],
  keyDistinction,
  companionOrSeasonNote,
  onClose,
}) => {
  const [resolvedPhoto, setResolvedPhoto] = useState<string | null>(photoUrl || null);

  useEffect(() => {
    if (photoUrl) {
      setResolvedPhoto(photoUrl);
      return;
    }
    let cancelled = false;
    fetchCardPhoto(scientificName, name).then((url) => {
      if (!cancelled) setResolvedPhoto(url);
    });
    return () => {
      cancelled = true;
    };
  }, [photoUrl, scientificName, name]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const en = locale === 'en';

  const statusMeta =
    status === 'EDIBLE'
      ? {
          label: en ? '○ Edible' : '○ 식용',
          cls: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
          icon: <ShieldCheck className="w-3.5 h-3.5" />,
        }
      : status === 'CAUTION'
      ? {
          label: en ? '△ Caution' : '△ 주의',
          cls: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
          icon: <AlertTriangle className="w-3.5 h-3.5" />,
        }
      : {
          label: en ? '✕ Toxic' : '✕ 독성',
          cls: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
          icon: <ShieldAlert className="w-3.5 h-3.5" />,
        };

  return (
    <div
      className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label="도감 카드 뷰"
      onClick={onClose}
    >
      {/* Minimal Top Bar Outside Card */}
      <div
        className="w-full max-w-sm flex items-center justify-between mb-2 px-1"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-[11px] text-slate-300 font-medium">
          {en ? 'Field Specimen Card (Share / Capture)' : '캡처 · 공유용 도감 카드'}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.1] text-slate-200 transition"
          title="닫기"
          aria-label="도감 카드 닫기"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Clean Field Guide Specimen Card */}
      <div
        className="w-full max-w-sm bg-[#161D26] border border-white/[0.1] rounded-2xl overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Representative Photo */}
        <div className="w-full h-48 bg-[#0F141B] border-b border-white/[0.08] flex items-center justify-center overflow-hidden">
          {resolvedPhoto ? (
            <img
              src={resolvedPhoto}
              alt={name}
              className="w-full h-full object-cover"
              onError={() => setResolvedPhoto(null)}
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-slate-500">
              <ImageOff className="w-5 h-5" />
              <span className="text-[11px]">{en ? 'No photo available' : '대표 사진 없음'}</span>
            </div>
          )}
        </div>

        {/* Card Content */}
        <div className="p-4 flex flex-col gap-3">
          {/* Name & Status */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {category && (
                <span className="text-[10px] text-slate-400 block mb-0.5">{category}</span>
              )}
              <h2 className="text-lg font-bold text-slate-100 leading-tight break-words">
                {name}
              </h2>
              {scientificName && (
                <p className="text-[11px] font-mono text-emerald-400/90 italic mt-0.5 truncate">
                  {scientificName}
                </p>
              )}
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${statusMeta.cls}`}
              >
                {statusMeta.icon}
                <span>{statusMeta.label}</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                {en ? `Match ${confidence}%` : `일치도 ${confidence}%`}
              </span>
            </div>
          </div>

          {/* Key Traits */}
          {keyTraits.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {keyTraits.slice(0, 4).map((trait, idx) => (
                <span
                  key={`card_trait_${idx}`}
                  className="text-[10px] px-2 py-0.5 rounded-md bg-[#0F141B] border border-white/[0.08] text-slate-200 font-medium"
                >
                  {trait}
                </span>
              ))}
            </div>
          )}

          {/* Key Distinction 1-Line */}
          <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl px-3 py-2.5 flex flex-col gap-1">
            <span className="text-[10px] font-semibold text-emerald-300/90">
              {en ? 'Key Distinction' : '핵심 구별 포인트'}
            </span>
            <p className="text-xs text-slate-200 leading-relaxed break-words">{keyDistinction}</p>
          </div>

          {/* Companion / Seasonal Caution (if any) */}
          {companionOrSeasonNote && (
            <div className="bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2 flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400/90 shrink-0 mt-0.5" />
              <p className="text-[11px] text-amber-200 leading-snug break-words">
                {companionOrSeasonNote}
              </p>
            </div>
          )}

          {/* Quiet Botanical Footer */}
          <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-slate-500">
            <span className="flex items-center gap-1 font-medium text-slate-400">
              <Leaf className="w-3 h-3 text-emerald-400/80" />
              {en ? 'Sanyachae AI · Field Guide' : '산야채 AI · Field Guide'}
            </span>
            <span>{en ? 'Expert verification required' : '채취 전 전문가 교차 확인 필수'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FieldGuideCardModal;
