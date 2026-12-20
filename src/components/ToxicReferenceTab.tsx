import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import { OFFLINE_TOXIC_REFERENCE_PAIRS } from '../utils/offlineToxicReference.ts';

export interface ToxicReferenceTabProps {
  filterKeyword: string;
  onChangeFilterKeyword: (value: string) => void;
  onSearchComparison: (query: string) => void;
}

const ToxicReferenceTab: React.FC<ToxicReferenceTabProps> = ({
  filterKeyword,
  onChangeFilterKeyword,
  onSearchComparison,
}) => {
  const [category, setCategory] = useState<'ALL' | '독초' | '독버섯'>('ALL');
  const [expandedNames, setExpandedNames] = useState<Record<string, boolean>>({});

  const filteredPairs = useMemo(() => {
    const kw = filterKeyword.trim().toLowerCase();
    return OFFLINE_TOXIC_REFERENCE_PAIRS.filter((pair) => {
      if (category !== 'ALL' && pair.category !== category) return false;
      if (!kw) return true;
      return `${pair.toxicName} ${pair.edibleLookalike} ${pair.keyDistinction} ${pair.category}`
        .toLowerCase()
        .includes(kw);
    });
  }, [category, filterKeyword]);

  // Auto-expand matched items when navigated with a prefilled keyword
  useEffect(() => {
    const kw = filterKeyword.trim();
    if (!kw) return;
    if (filteredPairs.length > 0 && filteredPairs.length <= 3) {
      const next: Record<string, boolean> = {};
      for (const p of filteredPairs) next[p.toxicName] = true;
      setExpandedNames(next);
    }
  }, [filterKeyword, filteredPairs]);

  const allExpanded =
    filteredPairs.length > 0 && filteredPairs.every((p) => Boolean(expandedNames[p.toxicName]));

  const handleToggleAll = () => {
    if (allExpanded) {
      setExpandedNames({});
    } else {
      const next: Record<string, boolean> = {};
      for (const p of filteredPairs) next[p.toxicName] = true;
      setExpandedNames(next);
    }
  };

  const toggleItem = (name: string) => {
    setExpandedNames((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <div className="flex flex-col gap-4 animate-fadeIn">
      {/* Header & Summary */}
      <div className="pb-3 border-b border-[var(--border-hairline)] flex items-end justify-between gap-2">
        <div>
          <h2 className="text-[16px] text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
            오프라인 독초·독버섯 대조표
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
            통신 없이 즉시 확인 · 국내 오식 다발 {OFFLINE_TOXIC_REFERENCE_PAIRS.length}종 내장
          </p>
        </div>
        <button
          type="button"
          onClick={handleToggleAll}
          disabled={filteredPairs.length === 0}
          className="text-xs text-[var(--accent)] hover:opacity-80 disabled:opacity-40 transition shrink-0 pb-0.5"
        >
          {allExpanded ? '모두 접기' : '모두 펼치기'}
        </button>
      </div>

      {/* 1px Underline Category Tabs */}
      <div className="flex items-center gap-5 border-b border-[var(--border-hairline)] text-[13px]">
        {(
          [
            { id: 'ALL', label: `전체 ${OFFLINE_TOXIC_REFERENCE_PAIRS.length}` },
            {
              id: '독초',
              label: `독초 ${OFFLINE_TOXIC_REFERENCE_PAIRS.filter((p) => p.category === '독초').length}`,
            },
            {
              id: '독버섯',
              label: `독버섯 ${OFFLINE_TOXIC_REFERENCE_PAIRS.filter((p) => p.category === '독버섯').length}`,
            },
          ] as const
        ).map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`pb-2.5 -mb-px border-b-2 transition tabular-nums ${
                active
                  ? 'border-[var(--accent)] text-[var(--accent)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Minimal Search Filter */}
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={filterKeyword}
          onChange={(e) => onChangeFilterKeyword(e.target.value)}
          placeholder="독초·식용 이름 또는 구별 특징 검색 (예: 박새, 산마늘, 곰취)"
          className="w-full bg-[var(--bg-inset)] border border-[var(--border-hairline)] rounded-lg pl-9 pr-9 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)] transition"
        />
        {filterKeyword && (
          <button
            type="button"
            onClick={() => onChangeFilterKeyword('')}
            className="absolute right-2.5 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
            aria-label="검색어 지우기"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
        <span>
          표시 {filteredPairs.length}건 / 전체 {OFFLINE_TOXIC_REFERENCE_PAIRS.length}종
        </span>
        {(filterKeyword || category !== 'ALL') && (
          <button
            type="button"
            onClick={() => {
              onChangeFilterKeyword('');
              setCategory('ALL');
            }}
            className="text-[var(--accent)] hover:opacity-80 transition"
          >
            필터 초기화
          </button>
        )}
      </div>

      {/* Hairline Accordion List */}
      {filteredPairs.length === 0 ? (
        <div className="py-10 text-center text-xs text-[var(--text-secondary)] border-y border-[var(--border-hairline)]">
          일치하는 내장 독초·독버섯 항목이 없습니다.
        </div>
      ) : (
        <div className="border-y border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
          {filteredPairs.map((pair, idx) => {
            const isOpen = Boolean(expandedNames[pair.toxicName]);
            return (
              <div key={pair.toxicName}>
                <button
                  type="button"
                  onClick={() => toggleItem(pair.toxicName)}
                  aria-expanded={isOpen}
                  className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-hover)] transition px-1"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[11px] tabular-nums text-[var(--text-tertiary)] w-4 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className="text-[14px] text-[var(--safe-toxic)] truncate"
                        style={{ fontWeight: 500 }}
                      >
                        ✕ {pair.toxicName}
                      </span>
                      <span className="text-[11px] text-[var(--text-tertiary)] shrink-0">
                        {pair.category}
                      </span>
                    </div>
                    {!isOpen && (
                      <p className="text-xs text-[var(--text-secondary)] mt-1 pl-6 truncate">
                        혼동 대상: {pair.edibleLookalike}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-[11px] text-[var(--text-secondary)]">
                    <span className="hidden sm:inline">{isOpen ? '접기' : '구별점'}</span>
                    <ChevronRight
                      className={`w-4 h-4 text-[var(--text-tertiary)] transition-transform ${
                        isOpen ? 'rotate-90' : ''
                      }`}
                    />
                  </div>
                </button>

                {isOpen && (
                  <div className="pl-7 pr-2 pb-4 pt-1 flex flex-col gap-2.5 text-xs animate-fadeIn">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[var(--text-secondary)] w-16 shrink-0">혼동 식용</span>
                      <span className="text-[var(--text-primary)]">{pair.edibleLookalike}</span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-[var(--text-secondary)] w-16 shrink-0">핵심 구별</span>
                      <span className="text-[var(--text-primary)] leading-relaxed">
                        {pair.keyDistinction}
                      </span>
                    </div>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSearchComparison(`${pair.toxicName} ${pair.edibleLookalike} 구별`)
                        }
                        className="text-xs text-[var(--accent)] hover:opacity-80 inline-flex items-center gap-1 transition"
                      >
                        <span>통합 검색으로 상세 비교</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ToxicReferenceTab;
