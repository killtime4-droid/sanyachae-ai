import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Columns2, Search, X } from 'lucide-react';
import { OFFLINE_TOXIC_REFERENCE_PAIRS, OfflineToxicPair } from '../utils/offlineToxicReference.ts';
import { ResolvedLocale, t } from '../i18n.ts';

export interface ToxicReferenceTabProps {
  locale?: ResolvedLocale;
  filterKeyword: string;
  onChangeFilterKeyword: (value: string) => void;
  onSearchComparison: (query: string) => void;
}

const ToxicReferenceTab: React.FC<ToxicReferenceTabProps> = ({
  locale = 'ko',
  filterKeyword,
  onChangeFilterKeyword,
  onSearchComparison,
}) => {
  const [category, setCategory] = useState<'ALL' | '독초' | '독버섯'>('ALL');
  const [expandedNames, setExpandedNames] = useState<Record<string, boolean>>({});
  const [compareNames, setCompareNames] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState<boolean>(false);

  const handleToggleCompare = (toxicName: string) => {
    setCompareNames((prev) => {
      if (prev.includes(toxicName)) {
        return prev.filter((n) => n !== toxicName);
      }
      if (prev.length >= 2) {
        return [prev[1], toxicName];
      }
      return [...prev, toxicName];
    });
  };

  const selectedComparePairs: OfflineToxicPair[] = useMemo(
    () =>
      compareNames
        .map((n) => OFFLINE_TOXIC_REFERENCE_PAIRS.find((p) => p.toxicName === n))
        .filter((p): p is OfflineToxicPair => Boolean(p)),
    [compareNames]
  );

  const filteredPairs = useMemo(() => {
    const kw = filterKeyword.trim().toLowerCase();
    return OFFLINE_TOXIC_REFERENCE_PAIRS.filter((pair) => {
      if (category !== 'ALL' && pair.category !== category) return false;
      if (!kw) return true;
      return `${pair.toxicName} ${pair.edibleLookalike} ${pair.keyDistinction} ${pair.category} ${pair.nameEn} ${pair.lookalikeEn} ${pair.distinguishEn} ${pair.categoryEn} ${pair.toxicityEn}`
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
            {t(locale, 'toxicPageTitle')}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
            {locale === 'en'
              ? `100% offline · ${OFFLINE_TOXIC_REFERENCE_PAIRS.length} high-risk look-alikes built-in`
              : `통신 없이 즉시 확인 · 국내 오식 다발 ${OFFLINE_TOXIC_REFERENCE_PAIRS.length}종 내장`}
          </p>
        </div>
        <button
          type="button"
          onClick={handleToggleAll}
          disabled={filteredPairs.length === 0}
          className="text-xs text-[var(--accent)] hover:opacity-80 disabled:opacity-40 transition shrink-0 pb-0.5"
        >
          {allExpanded ? t(locale, 'collapseAll') : t(locale, 'expandAll')}
        </button>
      </div>

      {/* 1px Underline Category Tabs */}
      <div className="flex items-center gap-5 border-b border-[var(--border-hairline)] text-[13px]">
        {(
          [
            {
              id: 'ALL',
              label:
                locale === 'en'
                  ? `All ${OFFLINE_TOXIC_REFERENCE_PAIRS.length}`
                  : `전체 ${OFFLINE_TOXIC_REFERENCE_PAIRS.length}`,
            },
            {
              id: '독초',
              label: `${locale === 'en' ? 'Toxic Plants' : '독초'} ${
                OFFLINE_TOXIC_REFERENCE_PAIRS.filter((p) => p.category === '독초').length
              }`,
            },
            {
              id: '독버섯',
              label: `${locale === 'en' ? 'Toxic Mushrooms' : '독버섯'} ${
                OFFLINE_TOXIC_REFERENCE_PAIRS.filter((p) => p.category === '독버섯').length
              }`,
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
          placeholder={
            locale === 'en'
              ? 'Search toxic species, look-alikes, or key traits'
              : '독초·식용 이름 또는 구별 특징 검색 (예: 박새, 산마늘, 곰취)'
          }
          className="w-full bg-[var(--bg-inset)] border border-[var(--border-hairline)] rounded-lg pl-9 pr-9 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)] transition"
        />
        {filterKeyword && (
          <button
            type="button"
            onClick={() => onChangeFilterKeyword('')}
            className="absolute right-2.5 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
            aria-label={locale === 'en' ? 'Clear search' : '검색어 지우기'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
        <span>
          {locale === 'en'
            ? `Showing ${filteredPairs.length} / ${OFFLINE_TOXIC_REFERENCE_PAIRS.length} species`
            : `표시 ${filteredPairs.length}건 / 전체 ${OFFLINE_TOXIC_REFERENCE_PAIRS.length}종`}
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
            {locale === 'en' ? 'Reset Filter' : '필터 초기화'}
          </button>
        )}
      </div>

      {/* 2-Species Comparison Selection Bar */}
      {selectedComparePairs.length > 0 && (
        <div className="border-y border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2.5 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0 text-xs text-[var(--text-primary)]">
            <Columns2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span className="truncate">
              {selectedComparePairs.length === 2
                ? `${locale === 'en' ? selectedComparePairs[0].nameEn : selectedComparePairs[0].toxicName} vs ${
                    locale === 'en' ? selectedComparePairs[1].nameEn : selectedComparePairs[1].toxicName
                  }`
                : locale === 'en'
                ? `${selectedComparePairs[0].nameEn} selected · Pick 1 more`
                : `${selectedComparePairs[0].toxicName} 선택됨 · 1종 더 선택`}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCompareNames([])}
              className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-1.5 py-1 transition"
            >
              {locale === 'en' ? 'Clear' : '해제'}
            </button>
            {selectedComparePairs.length === 2 && (
              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                className="px-2.5 py-1 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white btn-accent-solid text-[11px] transition"
              >
                {locale === 'en' ? 'Compare 2 Side-by-Side' : '2종 나란히 비교'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Hairline Accordion List */}
      {filteredPairs.length === 0 ? (
        <div className="py-10 text-center text-xs text-[var(--text-secondary)] border-y border-[var(--border-hairline)]">
          {t(locale, 'emptyToxicTitle')}
        </div>
      ) : (
        <div className="border-y border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
          {filteredPairs.map((pair, idx) => {
            const isOpen = Boolean(expandedNames[pair.toxicName]);
            const isSelected = compareNames.includes(pair.toxicName);
            return (
              <div key={pair.toxicName}>
                <div className="flex items-center justify-between gap-2 px-1">
                  <button
                    type="button"
                    onClick={() => toggleItem(pair.toxicName)}
                    aria-expanded={isOpen}
                    className="flex-1 min-w-0 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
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
                          ✕ {locale === 'en' ? pair.nameEn : pair.toxicName}
                        </span>
                        <span className="text-[11px] text-[var(--text-tertiary)] shrink-0">
                          {locale === 'en' ? pair.categoryEn : pair.category}
                        </span>
                      </div>
                      {!isOpen && (
                        <p className="text-xs text-[var(--text-secondary)] mt-1 pl-6 truncate">
                          {locale === 'en'
                            ? `Look-alike: ${pair.lookalikeEn}`
                            : `혼동 대상: ${pair.edibleLookalike}`}
                        </p>
                      )}
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 text-[var(--text-tertiary)] shrink-0 transition-transform ${
                        isOpen ? 'rotate-90' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleToggleCompare(pair.toxicName)}
                    className={`min-h-[36px] px-2 py-1 rounded-md border text-[11px] shrink-0 transition ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {isSelected
                      ? locale === 'en'
                        ? 'Added'
                        : '담김'
                      : locale === 'en'
                      ? 'Compare'
                      : '비교 담기'}
                  </button>
                </div>

                {isOpen && (
                  <div className="pl-7 pr-2 pb-4 pt-1 flex flex-col gap-2.5 text-xs animate-fadeIn">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[var(--text-secondary)] w-20 shrink-0">
                        {locale === 'en' ? 'Look-alike' : '혼동 식용'}
                      </span>
                      <span className="text-[var(--text-primary)]">
                        {locale === 'en' ? pair.lookalikeEn : pair.edibleLookalike}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-[var(--text-secondary)] w-20 shrink-0">
                        {locale === 'en' ? 'Distinction' : '핵심 구별'}
                      </span>
                      <span className="text-[var(--text-primary)] leading-relaxed">
                        {locale === 'en' ? pair.distinguishEn : pair.keyDistinction}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-[var(--text-secondary)] w-20 shrink-0">
                        {locale === 'en' ? 'Toxicity' : '독성·증상'}
                      </span>
                      <span className="text-[var(--text-secondary)] leading-relaxed">
                        {locale === 'en' ? pair.toxicityEn : pair.toxicitySymptoms}
                      </span>
                    </div>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSearchComparison(
                            locale === 'en'
                              ? `${pair.nameEn} vs ${pair.lookalikeEn} distinction`
                              : `${pair.toxicName} ${pair.edibleLookalike} 구별`
                          )
                        }
                        className="text-xs text-[var(--accent)] hover:opacity-80 inline-flex items-center gap-1 transition"
                      >
                        <span>
                          {locale === 'en' ? 'Compare in Search' : '통합 검색으로 상세 비교'}
                        </span>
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

      {/* 2-Species Side-by-Side Comparison Modal */}
      {compareModalOpen && selectedComparePairs.length === 2 && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 animate-fadeIn"
          onClick={() => setCompareModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="독초 2종 나란히 비교"
        >
          <div
            className="w-full max-w-md max-h-[88vh] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[15px] text-[var(--text-primary)] truncate" style={{ fontWeight: 500 }}>
                  {locale === 'en' ? 'Side-by-Side Comparison' : '2종 나란히 비교'}
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
                  {locale === 'en'
                    ? 'Built-in offline toxic look-alike reference'
                    : '오프라인 내장 독초·독버섯 대조'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                className="w-10 h-10 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 transition"
                aria-label={t(locale, 'closeBtn')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
              <div className="border-y border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] text-xs">
                {/* Column Header */}
                <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] py-2.5 bg-[var(--bg-inset)]">
                  {selectedComparePairs.map((p) => (
                    <div key={p.toxicName} className="px-2.5 min-w-0">
                      <span
                        className="text-[13px] text-[var(--safe-toxic)] block truncate"
                        style={{ fontWeight: 500 }}
                      >
                        ✕ {locale === 'en' ? p.nameEn : p.toxicName}
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {locale === 'en' ? p.categoryEn : p.category}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Row 1: Safety Grade */}
                <div className="py-2.5">
                  <div className="text-[11px] text-[var(--text-secondary)] mb-1.5">
                    {locale === 'en' ? 'Safety Grade' : '안전 등급'}
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)]">
                    {selectedComparePairs.map((p) => (
                      <div key={p.toxicName} className="px-2.5 text-[var(--safe-toxic)]">
                        {locale === 'en'
                          ? `✕ Toxic (${p.categoryEn}) · Do not eat`
                          : `✕ 독성 (${p.category}) · 섭취 불가`}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Row 2: Lookalike Target */}
                <div className="py-2.5">
                  <div className="text-[11px] text-[var(--text-secondary)] mb-1.5">
                    {locale === 'en' ? 'Look-alike Species' : '혼동 주의 대상'}
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)]">
                    {selectedComparePairs.map((p) => (
                      <div key={p.toxicName} className="px-2.5 text-[var(--text-primary)] leading-snug">
                        {locale === 'en' ? p.lookalikeEn : p.edibleLookalike}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Row 3: Key Distinction */}
                <div className="py-2.5">
                  <div className="text-[11px] text-[var(--text-secondary)] mb-1.5">
                    {locale === 'en' ? 'Key Distinction' : '핵심 구별 포인트'}
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)]">
                    {selectedComparePairs.map((p) => (
                      <div key={p.toxicName} className="px-2.5 text-[var(--text-primary)] leading-relaxed">
                        {locale === 'en' ? p.distinguishEn : p.keyDistinction}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Row 4: Toxicity / Symptoms */}
                <div className="py-2.5">
                  <div className="text-[11px] text-[var(--text-secondary)] mb-1.5">
                    {locale === 'en' ? 'Toxicity & Symptoms' : '독성 / 주요 증상'}
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)]">
                    {selectedComparePairs.map((p) => (
                      <div key={p.toxicName} className="px-2.5 text-[var(--text-secondary)] leading-relaxed">
                        {locale === 'en' ? p.toxicityEn : p.toxicitySymptoms}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-[var(--border-hairline)] flex justify-end">
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                className="min-h-[44px] px-4 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-primary)] transition"
              >
                {t(locale, 'closeBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ToxicReferenceTab;
