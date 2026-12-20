import React, { useEffect, useState } from 'react';
import { Columns2, ImageOff, X } from 'lucide-react';
import type { EncyclopediaItem } from '../App.tsx';

export interface EncyclopediaCompareModalProps {
  items: [EncyclopediaItem, EncyclopediaItem];
  onClose: () => void;
}

const compareThumbCache = new Map<string, string | null>();

async function fetchCompareThumbnail(scientificName?: string, commonName?: string): Promise<string | null> {
  const cleanSci = (scientificName || '').replace(/[()[\]{},;]/g, ' ').trim().split(/\s+/).slice(0, 2).join(' ');
  const cleanCommon = (commonName || '').trim();
  const key = `${cleanSci}__${cleanCommon}`;
  if (compareThumbCache.has(key)) return compareThumbCache.get(key) || null;

  const tryEndpoints = [
    cleanSci ? `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanSci.replace(/ /g, '_'))}` : null,
    cleanCommon ? `https://ko.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanCommon.replace(/ /g, '_'))}` : null,
  ].filter(Boolean) as string[];

  for (const url of tryEndpoints) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const img = data?.thumbnail?.source || data?.originalimage?.source;
        if (img) {
          compareThumbCache.set(key, img);
          return img;
        }
      }
    } catch {
      // continue
    }
  }

  compareThumbCache.set(key, null);
  return null;
}

const CompareThumb: React.FC<{ item: EncyclopediaItem }> = ({ item }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    fetchCompareThumbnail(item.scientific_name, item.name).then((res) => {
      if (!cancelled) {
        setUrl(res);
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [item.scientific_name, item.name]);

  if (!loaded || !url) {
    return (
      <div className="w-full h-24 rounded-xl bg-[#0F141B] border border-white/[0.06] flex flex-col items-center justify-center gap-1 text-slate-500">
        <ImageOff className="w-4 h-4" />
        <span className="text-[10px]">참고 사진 없음</span>
      </div>
    );
  }

  return (
    <div className="w-full h-24 rounded-xl overflow-hidden bg-black/40 border border-white/[0.08]">
      <img
        src={url}
        alt={item.name}
        className="w-full h-full object-cover"
        loading="lazy"
        onError={() => setUrl(null)}
      />
    </div>
  );
};

const EncyclopediaCompareModal: React.FC<EncyclopediaCompareModalProps> = ({ items, onClose }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const statusMeta = (status: EncyclopediaItem['status']) => {
    if (status === 'EDIBLE') {
      return {
        label: '○ 식용',
        cls: 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300',
      };
    }
    if (status === 'CAUTION') {
      return {
        label: '△ 주의',
        cls: 'bg-amber-500/10 border-amber-400/25 text-amber-300',
      };
    }
    return {
      label: '✕ 독성',
      cls: 'bg-rose-500/10 border-rose-400/25 text-rose-300',
    };
  };

  const formatHabitat = (item: EncyclopediaItem): string => {
    const tags =
      Array.isArray(item.habitatTags) && item.habitatTags.length > 0
        ? item.habitatTags
        : Array.isArray(item.fullData?.habitat_tags) && item.fullData.habitat_tags.length > 0
        ? item.fullData.habitat_tags
        : [];
    if (tags.length > 0) return tags.join(', ');
    return item.fullData?.detailed_info?.habitat || '-';
  };

  const formatScaleAndSensory = (item: EncyclopediaItem): string => {
    const parts: string[] = [];
    const scale = item.sizeScale || item.fullData?.size_scale;
    if (scale && scale !== '크기 미지정') parts.push(`크기: ${scale}`);
    const sensory = item.sensoryNotes || item.fullData?.sensory_notes;
    if (sensory?.scent) parts.push(`향: ${sensory.scent}`);
    if (sensory?.sap) parts.push(`진액: ${sensory.sap}`);
    if (sensory?.texture) parts.push(`촉감: ${sensory.texture}`);
    return parts.length > 0 ? parts.join(' · ') : '기록된 태그 없음';
  };

  const formatKeyDistinction = (item: EncyclopediaItem): string => {
    const diff = item.fullData?.quick_diff?.[0];
    if (diff && diff.feature && diff.target) {
      return `[${diff.feature}] ${diff.target}`;
    }
    return item.basis || '-';
  };

  return (
    <div
      className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label="내 도감 2종 나란히 비교"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88vh] bg-[#161D26] border border-white/[0.1] rounded-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Columns2 className="w-4 h-4 text-emerald-400/90" />
            <h2 className="text-sm font-semibold text-slate-100">2종 나란히 비교</h2>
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

        {/* Scrollable 2-Column Comparison Body */}
        <div className="p-3.5 overflow-y-auto flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2.5">
            {items.map((item) => {
              const sm = statusMeta(item.status);
              return (
                <div
                  key={item.id}
                  className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-2.5 flex flex-col gap-2.5 min-w-0"
                >
                  <CompareThumb item={item} />

                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-semibold text-slate-100 truncate">{item.name}</span>
                    <span className="text-[10px] font-mono text-slate-400 italic truncate">
                      {item.scientific_name || '-'}
                    </span>
                  </div>

                  <div>
                    <span
                      className={`inline-flex items-center text-[10px] px-2 py-0.5 rounded-full font-medium border ${sm.cls}`}
                    >
                      {sm.label} ({item.confidence}%)
                    </span>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06] flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400 font-medium">자생 환경</span>
                    <p className="text-[11px] text-slate-200 leading-snug break-words">
                      {formatHabitat(item)}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06] flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400 font-medium">크기 · 감각 태그</span>
                    <p className="text-[11px] text-slate-300 leading-snug break-words">
                      {formatScaleAndSensory(item)}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06] flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400 font-medium">핵심 구별 포인트</span>
                    <p className="text-[11px] text-slate-200 leading-relaxed break-words">
                      {formatKeyDistinction(item)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-white/[0.08] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-200 font-medium text-xs transition"
          >
            비교 닫기
          </button>
        </div>
      </div>
    </div>
  );
};

export default EncyclopediaCompareModal;
