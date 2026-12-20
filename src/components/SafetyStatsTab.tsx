import React, { useMemo } from 'react';
import { Archive, ChevronRight, ShieldAlert } from 'lucide-react';
import type { EncyclopediaItem } from '../App.tsx';
import { buildLocalHikingProfile } from '../utils/hikingProfile.ts';
import { MonthlyTrendChart, SafetyDonutChart } from './SvgCharts.tsx';
import { ResolvedLocale, t } from '../i18n.ts';

export interface SafetyStatsTabProps {
  locale?: ResolvedLocale;
  encyclopediaList: EncyclopediaItem[];
  todayPhotoCount: number;
  pendingQueueCount: number;
  onOpenQueue: () => void;
  onOpenEncyclopedia: () => void;
  onSelectMonth?: (month: number) => void;
  onStartIdentify: () => void;
}

const SafetyStatsTab: React.FC<SafetyStatsTabProps> = ({
  locale = 'ko',
  encyclopediaList,
  todayPhotoCount,
  pendingQueueCount,
  onOpenQueue,
  onOpenEncyclopedia,
  onSelectMonth,
  onStartIdentify,
}) => {
  const totalCount = encyclopediaList.length;
  const edibleCount = encyclopediaList.filter((i) => i.status === 'EDIBLE').length;
  const cautionCount = encyclopediaList.filter((i) => i.status === 'CAUTION').length;
  const toxicCount = encyclopediaList.filter((i) => i.status === 'TOXIC').length;
  const pinnedCount = encyclopediaList.filter((i) => Boolean(i.needsRecheck)).length;

  // Species frequency ranking (for 1·2·3 podium + 4th+ compact list)
  const speciesRanking = useMemo(() => {
    const map = new Map<
      string,
      { name: string; count: number; status: EncyclopediaItem['status']; category: string }
    >();
    for (const item of encyclopediaList) {
      const key = (item.name || '').trim();
      if (!key) continue;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          name: key,
          count: 1,
          status: item.status,
          category: item.category || '기타',
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
  }, [encyclopediaList]);

  // 1~12월 전체 월별 기록 추이 집계
  const monthlyPoints = useMemo(() => {
    const counts = Array.from({ length: 12 }, (_, idx) => ({
      month: idx + 1,
      label: `${idx + 1}`,
      count: 0,
    }));
    for (const item of encyclopediaList) {
      if (!Number.isFinite(item.timestamp)) continue;
      const m = new Date(item.timestamp).getMonth();
      if (m >= 0 && m < 12) {
        counts[m].count += 1;
      }
    }
    return counts;
  }, [encyclopediaList]);

  const hikingProfile = useMemo(() => buildLocalHikingProfile(encyclopediaList), [encyclopediaList]);

  const top3 = speciesRanking.slice(0, 3);
  const restRanking = speciesRanking.slice(3, 10);

  // Arrange podium visually as [2nd, 1st, 3rd] when 2+ entries exist
  const podiumSlots = useMemo(() => {
    if (top3.length === 0) return [];
    const second = top3[1] ? { rank: 2, item: top3[1], heightClass: 'h-16' } : null;
    const first = { rank: 1, item: top3[0], heightClass: 'h-24' };
    const third = top3[2] ? { rank: 3, item: top3[2], heightClass: 'h-12' } : null;
    return [second, first, third];
  }, [top3]);

  const statusSymbol = (status: EncyclopediaItem['status']) =>
    status === 'EDIBLE' ? '○' : status === 'CAUTION' ? '△' : '✕';

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      {/* Page Title */}
      <div className="pb-3 border-b border-[var(--border-hairline)]">
        <h2 className="text-[16px] text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
          {t(locale, 'statsPageTitle')}
        </h2>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          {t(locale, 'statsPageSub')}
        </p>
      </div>

      {/* 2-Column Core KPI Summary Box (1px hairline, 360px safe) */}
      <div className="border-y border-[var(--border-hairline)] grid grid-cols-2 divide-x divide-[var(--border-hairline)] overflow-hidden">
        <div className="py-3.5 pr-3 flex flex-col gap-1 min-w-0">
          <span className="text-xs text-[var(--text-secondary)] truncate">{t(locale, 'kpiTotalRecords')}</span>
          <span className="text-2xl tabular-nums text-[var(--text-primary)] whitespace-nowrap" style={{ fontWeight: 500 }}>
            {totalCount}
            <span className="text-xs text-[var(--text-secondary)] ml-1">{locale === 'en' ? '' : '건'}</span>
          </span>
        </div>
        <div className="py-3.5 pl-3.5 flex flex-col gap-1 min-w-0">
          <span className="text-xs text-[var(--text-secondary)] truncate">{t(locale, 'kpiRecheckPending')}</span>
          <span
            className="text-2xl tabular-nums whitespace-nowrap"
            style={{
              fontWeight: 500,
              color: pinnedCount > 0 ? 'var(--safe-caution)' : 'var(--text-primary)',
            }}
          >
            {pinnedCount}
            <span className="text-xs text-[var(--text-secondary)] ml-1">{locale === 'en' ? '' : '건'}</span>
          </span>
        </div>
      </div>

      {/* Secondary 2-Col Operational Strip */}
      <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] -mt-6 overflow-hidden">
        <div className="py-3 pr-3 flex items-center justify-between gap-1.5 text-xs min-w-0">
          <span className="text-[var(--text-secondary)] truncate">
            {locale === 'en' ? 'Scans Today' : '오늘 판별'}
          </span>
          <span className="tabular-nums text-[var(--text-primary)] shrink-0 whitespace-nowrap">
            {todayPhotoCount}{locale === 'en' ? '' : '회'}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenQueue}
          className="py-3 pl-3.5 flex items-center justify-between gap-1.5 text-xs hover:bg-[var(--bg-hover)] transition text-left min-w-0"
        >
          <span className="text-[var(--text-secondary)] flex items-center gap-1 min-w-0 truncate">
            <Archive className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{locale === 'en' ? 'Offline Queue' : '임시 보관'}</span>
          </span>
          <span className="tabular-nums text-[var(--accent)] flex items-center gap-0.5 shrink-0 whitespace-nowrap">
            <span>{pendingQueueCount}{locale === 'en' ? '' : '건'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </button>
      </div>

      {totalCount === 0 ? (
        <div className="py-10 text-center flex flex-col items-center gap-3 border-b border-[var(--border-hairline)]">
          <p className="text-sm text-[var(--text-primary)]">{t(locale, 'emptyStatsTitle')}</p>
          <p className="text-xs text-[var(--text-secondary)]">
            {t(locale, 'emptyStatsSub')}
          </p>
          <button
            type="button"
            onClick={onStartIdentify}
            className="mt-1 px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-xs btn-accent-solid transition"
          >
            {t(locale, 'startNewIdentifyBtn')}
          </button>
        </div>
      ) : (
        <>
          {/* Safety Grade Donut Chart (Pure SVG) */}
          <section className="pb-5 border-b border-[var(--border-hairline)] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                {locale === 'en' ? 'Safety Grade Ratio' : '안전 등급 비율'}
              </h3>
              <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                {locale === 'en'
                  ? `Caution · Toxic ${cautionCount + toxicCount}`
                  : `주의·독성 ${cautionCount + toxicCount}건`}
              </span>
            </div>
            <SafetyDonutChart
              edible={edibleCount}
              caution={cautionCount}
              toxic={toxicCount}
              locale={locale}
              onSelectStatus={() => onOpenEncyclopedia()}
            />
          </section>

          {/* 12-Month Interactive Trend Chart (Pure SVG) */}
          <section className="pb-5 border-b border-[var(--border-hairline)] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                {locale === 'en' ? '1–12 Month Trend' : '1~12월 기록 추이'}
              </h3>
              <span className="text-[11px] text-[var(--text-secondary)] truncate">
                {locale === 'en' ? 'Tap bar to filter archive' : '월 막대 탭 시 내 도감 필터'}
              </span>
            </div>
            <MonthlyTrendChart points={monthlyPoints} onSelectMonth={onSelectMonth} />
          </section>

          {/* Top Species Ranking: 1·2·3 Podium + 4th+ Compact List */}
          {speciesRanking.length > 0 && (
            <section className="pb-5 border-b border-[var(--border-hairline)] flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                  {locale === 'en' ? 'Top Recorded Species' : '최다 기록 종 순위'}
                </h3>
                <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {locale === 'en' ? `${speciesRanking.length} species` : `총 ${speciesRanking.length}종`}
                </span>
              </div>

              {/* 1·2·3 Podium (360px safe) */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2 items-end pt-2 px-0.5 overflow-hidden">
                {podiumSlots.map((slot, idx) => {
                  if (!slot) {
                    return <div key={`empty_${idx}`} className="min-w-0" />;
                  }
                  const isFirst = slot.rank === 1;
                  return (
                    <div
                      key={slot.item.name}
                      className="flex flex-col items-center text-center min-w-0 overflow-hidden"
                    >
                      <span
                        className="text-xs text-[var(--text-primary)] truncate w-full px-0.5"
                        style={{ fontWeight: isFirst ? 500 : 400 }}
                        title={slot.item.name}
                      >
                        {slot.item.name}
                      </span>
                      <span className="text-[11px] tabular-nums text-[var(--text-secondary)] mt-0.5 mb-2 whitespace-nowrap">
                        {statusSymbol(slot.item.status)} {slot.item.count}건
                      </span>
                      <div
                        className={`w-full ${slot.heightClass} rounded-t-md border border-b-0 flex items-start justify-center pt-2 tabular-nums text-xs ${
                          isFirst
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                            : slot.rank === 2
                            ? 'bg-[var(--bg-inset)] border-[var(--border-hairline)] text-[var(--text-primary)]'
                            : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        }`}
                        style={{ fontWeight: 500 }}
                      >
                        {slot.rank}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 4th+ 1px Hairline Compact List */}
              {restRanking.length > 0 && (
                <div className="border-t border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
                  {restRanking.map((entry, idx) => (
                    <div
                      key={entry.name}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 text-right tabular-nums text-[var(--text-tertiary)] shrink-0">
                          {idx + 4}
                        </span>
                        <span className="text-[var(--text-primary)] truncate">{entry.name}</span>
                        <span className="text-[11px] text-[var(--text-tertiary)] shrink-0">
                          {entry.category}
                        </span>
                      </div>
                      <span className="tabular-nums text-[var(--text-secondary)] shrink-0">
                        {statusSymbol(entry.status)} {entry.count}건
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Calm Hiking Profile Summary */}
          {hikingProfile && (
            <div className="py-2 flex items-start gap-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <p>{hikingProfile.insightSentence}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default SafetyStatsTab;
