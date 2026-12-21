import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarClock,
  Camera,
  ChevronDown,
  ChevronRight,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  MapPin,
  Pin,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import type { EncyclopediaItem, FieldActionStatus } from '../App.tsx';
import { FIELD_ACTION_OPTIONS } from '../App.tsx';
import { buildLocalHikingProfile } from '../utils/hikingProfile.ts';
import EncyclopediaCompareModal from './EncyclopediaCompareModal.tsx';
import SafetyReviewModal from './SafetyReviewModal.tsx';
import { ResolvedLocale, t } from '../i18n.ts';
import { matchesSmartKoreanQuery } from '../utils/koreanSearch.ts';

export interface EncyclopediaTabProps {
  locale?: ResolvedLocale;
  encyclopediaList: EncyclopediaItem[];
  lastBackupAt?: number | null;
  backupReminderDays?: 14 | 30 | 60 | 0;
  monthFilter?: number | null;
  onChangeMonthFilter?: (month: number | null) => void;
  memoDrafts: Record<string, string>;
  onChangeMemoDraft: (itemId: string, value: string) => void;
  onSaveMemo: (itemId: string, fallbackCurrent: string) => void;
  onToggleRecheck: (itemId: string) => void;
  onClearAllRecheck?: () => void;
  onChangeFieldAction: (itemId: string, action: FieldActionStatus) => void;
  onDeleteItem: (itemId: string) => void;
  onClearAll: () => void;
  onExport: () => void;
  onExportLight: () => void;
  onExportCsv: () => void;
  onImportFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onCopyFieldLog: () => void;
  onOpenItem: (item: EncyclopediaItem, savedMemo: string) => void;
  onStartIdentify: () => void;
}

const QUICK_MEMO_CHIPS = [
  '군락 자생',
  '개체 적음',
  '향 뚜렷함',
  '어린 순',
  '전문가 확인 필요',
] as const;

const extractMemoGpsCoords = (text: string): { lat: string; lng: string } | null => {
  if (!text) return null;
  const match = text.match(/(-?\d{1,2}\.\d{3,6})\s*,\s*(-?\d{1,3}\.\d{3,6})/);
  if (!match) return null;
  const latNum = Number(match[1]);
  const lngNum = Number(match[2]);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return null;
  if (Math.abs(latNum) > 90 || Math.abs(lngNum) > 180) return null;
  return { lat: match[1], lng: match[2] };
};

const EncyclopediaTab: React.FC<EncyclopediaTabProps> = ({
  locale = 'ko',
  encyclopediaList,
  lastBackupAt,
  backupReminderDays = 30,
  monthFilter = null,
  onChangeMonthFilter,
  memoDrafts,
  onChangeMemoDraft,
  onSaveMemo,
  onToggleRecheck,
  onClearAllRecheck,
  onChangeFieldAction,
  onDeleteItem,
  onClearAll,
  onExport,
  onExportLight,
  onExportCsv,
  onImportFile,
  onCopyFieldLog,
  onOpenItem,
  onStartIdentify,
}) => {
  const backupImportInputRef = useRef<HTMLInputElement>(null);
  const [locatingItemId, setLocatingItemId] = useState<string | null>(null);
  const [radarExpanded, setRadarExpanded] = useState<boolean>(false);
  const [archiveStatsOpen, setArchiveStatsOpen] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'EDIBLE' | 'CAUTION' | 'TOXIC' | 'RECHECK'>('ALL');
  const [sortOrder, setSortOrder] = useState<'latest' | 'name' | 'monthly'>('latest');
  const [pinFirst, setPinFirst] = useState<boolean>(false);
  const [localQuery, setLocalQuery] = useState<string>('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState<boolean>(false);
  const [reviewModalOpen, setReviewModalOpen] = useState<boolean>(false);

  const riskReviewItems = encyclopediaList.filter(
    (item) => item.status === 'TOXIC' || item.status === 'CAUTION'
  );
  const pinnedRecheckCount = encyclopediaList.filter((item) => Boolean(item.needsRecheck)).length;
  const reminderIntervalMs = backupReminderDays * 24 * 60 * 60 * 1000;
  const shouldShowBackupReminder =
    backupReminderDays > 0 &&
    encyclopediaList.length >= 15 &&
    (!lastBackupAt || Date.now() - lastBackupAt >= reminderIntervalMs);

  const handleToggleCompare = (itemId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(itemId)) {
        return prev.filter((id) => id !== itemId);
      }
      if (prev.length >= 2) {
        return [prev[1], itemId];
      }
      return [...prev, itemId];
    });
  };

  const selectedCompareItems = compareIds
    .map((id) => encyclopediaList.find((item) => item.id === id))
    .filter((item): item is EncyclopediaItem => Boolean(item));

  const normalizedLocalQuery = localQuery.trim().toLowerCase();

  const nameCountMap = new Map<string, number>();
  for (const entry of encyclopediaList) {
    const key = (entry.name || '').trim().toLowerCase();
    if (key) nameCountMap.set(key, (nameCountMap.get(key) || 0) + 1);
  }

  const filteredAndSortedList = encyclopediaList
    .filter((item) => {
      if (monthFilter !== null) {
        if (!Number.isFinite(item.timestamp)) return false;
        if (new Date(item.timestamp).getMonth() + 1 !== monthFilter) return false;
      }
      if (statusFilter === 'RECHECK' && !item.needsRecheck) return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'RECHECK' && item.status !== statusFilter) {
        return false;
      }
      if (!normalizedLocalQuery) return true;

      const memoText =
        memoDrafts[item.id] !== undefined
          ? memoDrafts[item.id]
          : item.fieldMemo || item.fullData?.field_memo || '';
      const habitatList =
        Array.isArray(item.habitatTags) && item.habitatTags.length > 0
          ? item.habitatTags
          : Array.isArray(item.fullData?.habitat_tags)
          ? item.fullData.habitat_tags
          : [];
      const sensory = item.sensoryNotes || item.fullData?.sensory_notes;
      const sensoryText = [sensory?.scent, sensory?.sap, sensory?.texture, item.sizeScale, item.fullData?.size_scale]
        .filter(Boolean)
        .join(' ');

      const haystack = [
        item.name,
        item.scientific_name,
        item.category,
        memoText,
        habitatList.join(' '),
        item.fullData?.detailed_info?.habitat || '',
        sensoryText,
      ]
        .join(' ')
        .toLowerCase();

      return matchesSmartKoreanQuery(localQuery, [
        haystack,
        item.name,
        item.scientific_name,
        item.category,
        item.fieldMemo,
      ]);
    })
    .slice()
    .sort((a, b) => {
      if (pinFirst) {
        const pinDiff = Number(Boolean(b.needsRecheck)) - Number(Boolean(a.needsRecheck));
        if (pinDiff !== 0) return pinDiff;
      }
      return sortOrder === 'name'
        ? a.name.localeCompare(b.name, 'ko')
        : b.timestamp - a.timestamp;
    });

  // Local-only seasonal revisit radar (current month & next month)
  const nowDate = new Date();
  const currentMonth = nowDate.getMonth() + 1;
  const nextMonth = (currentMonth % 12) + 1;

  const seasonalRadarMatches = encyclopediaList
    .map((item) => {
      const months = new Set<number>();
      if (Number.isFinite(item.timestamp)) {
        months.add(new Date(item.timestamp).getMonth() + 1);
      }
      const memoText = item.fieldMemo || item.fullData?.field_memo || '';
      const tagRegex = /\[(\d{4})-(\d{2})-(\d{2})(?:\s*\|\s*([-\d.]+,\s*[-\d.]+))?\]/g;
      let match: RegExpExecArray | null;
      let gpsCoords: string | null = null;
      while ((match = tagRegex.exec(memoText)) !== null) {
        const parsedMonth = Number(match[2]);
        if (parsedMonth >= 1 && parsedMonth <= 12) {
          months.add(parsedMonth);
        }
        if (match[4]) {
          gpsCoords = match[4].trim();
        }
      }
      const matched = months.has(currentMonth) || months.has(nextMonth);
      return matched ? { item, gpsCoords } : null;
    })
    .filter((entry): entry is { item: EncyclopediaItem; gpsCoords: string | null } => entry !== null);

  const getLocalDateTag = (): string => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const handleAppendDateLocationTag = (itemId: string, currentMemo: string) => {
    const dateStr = getLocalDateTag();
    const appendLine = (tag: string) => {
      const trimmed = currentMemo.replace(/\s+$/, '');
      const nextValue = trimmed ? `${trimmed}\n${tag}` : tag;
      onChangeMemoDraft(itemId, nextValue);
    };

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      appendLine(`[${dateStr}]`);
      return;
    }

    setLocatingItemId(itemId);
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude.toFixed(4);
          const lng = pos.coords.longitude.toFixed(4);
          appendLine(`[${dateStr} | ${lat}, ${lng}]`);
          setLocatingItemId(null);
        },
        () => {
          appendLine(`[${dateStr}]`);
          setLocatingItemId(null);
        },
        {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 60000,
        }
      );
    } catch {
      appendLine(`[${dateStr}]`);
      setLocatingItemId(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onImportFile(e);
    if (backupImportInputRef.current) {
      backupImportInputRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-4 animate-fadeIn">
      <input
        type="file"
        ref={backupImportInputRef}
        onChange={handleFileChange}
        accept="application/json,.json"
        className="hidden"
      />

      {/* Quiet 1-Line Backup Reminder */}
      {shouldShowBackupReminder && (
        <div className="border-y border-amber-400/25 bg-amber-500/10 px-3 py-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-300 leading-snug">
            {locale === 'en'
              ? 'Your archive is growing · Consider backing up your records.'
              : '기록이 쌓였습니다 · 안전한 보관을 위해 백업을 권장합니다'}
          </span>
          <button
            type="button"
            onClick={onExport}
            className="px-2.5 py-1 rounded-md bg-[#2F7A60] hover:bg-[#388D6F] text-white text-[11px] shrink-0 transition"
          >
            {locale === 'en' ? 'Backup' : '바로 백업'}
          </button>
        </div>
      )}

      {/* 2-Column Core KPI Summary Box (1px hairline, tabular-nums) */}
      <div className="border-y border-[var(--border-hairline)] grid grid-cols-2 divide-x divide-[var(--border-hairline)]">
        <div className="py-3.5 pr-3 flex flex-col gap-0.5">
          <span className="text-[11px] text-[var(--text-secondary)]">{t(locale, 'kpiTotalRecords')}</span>
          <span className="text-xl tabular-nums text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
            {encyclopediaList.length}
            <span className="text-xs text-[var(--text-secondary)] ml-1">{locale === 'en' ? '' : '건'}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'RECHECK' ? 'ALL' : 'RECHECK'))}
          className="py-3.5 pl-4 flex flex-col gap-0.5 text-left hover:bg-[var(--bg-hover)] transition"
          title={locale === 'en' ? 'Filter recheck pins' : '재확인 대기 항목만 모아보기'}
        >
          <span className="text-[11px] text-[var(--text-secondary)]">{t(locale, 'kpiRecheckPending')}</span>
          <span
            className="text-xl tabular-nums"
            style={{
              fontWeight: 500,
              color: pinnedRecheckCount > 0 ? 'var(--safe-caution)' : 'var(--text-primary)',
            }}
          >
            {pinnedRecheckCount}
            <span className="text-xs text-[var(--text-secondary)] ml-1">{locale === 'en' ? '' : '건'}</span>
          </span>
        </button>
      </div>

      {/* Collapsible Archive Summary Stats Mini Panel (Default: Collapsed) */}
      {encyclopediaList.length > 0 && (() => {
        const total = encyclopediaList.length;
        const edible = encyclopediaList.filter((i) => i.status === 'EDIBLE').length;
        const caution = encyclopediaList.filter((i) => i.status === 'CAUTION').length;
        const toxic = encyclopediaList.filter((i) => i.status === 'TOXIC').length;
        const pinnedCount = encyclopediaList.filter((i) => Boolean(i.needsRecheck)).length;

        const monthCounts = new Map<number, number>();
        const habCounts = new Map<string, number>();
        for (const entry of encyclopediaList) {
          if (Number.isFinite(entry.timestamp)) {
            const m = new Date(entry.timestamp).getMonth() + 1;
            monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
          }
          const hTags =
            Array.isArray(entry.habitatTags) && entry.habitatTags.length > 0
              ? entry.habitatTags
              : Array.isArray(entry.fullData?.habitat_tags)
              ? entry.fullData.habitat_tags
              : [];
          for (const t of hTags) {
            const c = typeof t === 'string' ? t.trim() : '';
            if (c) habCounts.set(c, (habCounts.get(c) || 0) + 1);
          }
        }
        let peakMonth: number | null = null;
        let peakMonthCnt = 0;
        for (const [m, c] of monthCounts.entries()) {
          if (c > peakMonthCnt) {
            peakMonth = m;
            peakMonthCnt = c;
          }
        }
        let peakHabitat: string | null = null;
        let peakHabitatCnt = 0;
        for (const [h, c] of habCounts.entries()) {
          if (c > peakHabitatCnt) {
            peakHabitat = h;
            peakHabitatCnt = c;
          }
        }

        return (
          <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setArchiveStatsOpen((prev) => !prev)}
              aria-expanded={archiveStatsOpen}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/[0.04] transition"
            >
              <span className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-emerald-400/90" />
                <span>기록 통계 보기</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  archiveStatsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {archiveStatsOpen && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-white/[0.06] grid grid-cols-2 gap-2 text-[11px]">
                <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-2.5 flex flex-col gap-0.5">
                  <span className="text-slate-400">총 기록 수</span>
                  <span className="text-sm font-mono font-semibold text-slate-100">{total}건</span>
                </div>
                <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-2.5 flex flex-col gap-0.5">
                  <span className="text-slate-400">재확인 핀 대기</span>
                  <span className="text-sm font-mono font-semibold text-amber-300">{pinnedCount}건</span>
                </div>
                <div className="col-span-2 bg-[#0F141B] border border-white/[0.06] rounded-xl p-2.5 flex items-center justify-between">
                  <span className="text-slate-400">안전 등급 분포</span>
                  <span className="font-mono text-slate-200">
                    식용 {edible} · 주의 {caution} · 독성 {toxic}
                  </span>
                </div>
                <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-2.5 flex flex-col gap-0.5">
                  <span className="text-slate-400">최다 기록 월</span>
                  <span className="text-xs font-semibold text-slate-100">
                    {peakMonth ? `${peakMonth}월 (${peakMonthCnt}건)` : '-'}
                  </span>
                </div>
                <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-2.5 flex flex-col gap-0.5">
                  <span className="text-slate-400">최다 자생 환경</span>
                  <span className="text-xs font-semibold text-slate-100 truncate">
                    {peakHabitat ? `${peakHabitat} (${peakHabitatCnt})` : '기록 없음'}
                  </span>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Local Seasonal Revisit Radar (hidden when no matching records) */}
      {seasonalRadarMatches.length > 0 && (
        <div className="bg-[#161D26] border border-[#3D8B6E]/30 rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setRadarExpanded((prev) => !prev)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/[0.04] transition"
            aria-expanded={radarExpanded}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CalendarClock className="w-3.5 h-3.5 text-emerald-400/90 shrink-0" />
              <span className="text-xs text-slate-200 truncate">
                과거 <strong className="text-emerald-300 font-semibold">{currentMonth}~{nextMonth}월</strong> 기록 항목{' '}
                <strong className="text-slate-100 font-mono">{seasonalRadarMatches.length}건</strong>이 있습니다 · 클릭해 다시 확인
              </span>
            </div>
            {radarExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
          </button>

          {radarExpanded && (
            <div className="px-3.5 pb-3 pt-1 border-t border-white/[0.06] flex flex-col gap-1.5">
              {seasonalRadarMatches.map(({ item, gpsCoords }) => (
                <button
                  key={`radar_${item.id}`}
                  type="button"
                  onClick={() => {
                    const savedMemo =
                      memoDrafts[item.id] !== undefined
                        ? memoDrafts[item.id].trim()
                        : item.fieldMemo || item.fullData.field_memo || '';
                    onOpenItem(item, savedMemo);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.06] flex items-center justify-between gap-2 text-left transition"
                >
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-100 truncate">{item.name}</span>
                      <span className="text-[10px] text-slate-400 font-mono shrink-0">
                        {new Date(item.timestamp).toLocaleDateString('ko-KR')}
                      </span>
                    </div>
                    {gpsCoords && (
                      <span className="text-[10px] text-emerald-300/90 font-mono flex items-center gap-1">
                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                        {gpsCoords}
                      </span>
                    )}
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-400/90" />
              {locale === 'en' ? 'My Field Archive' : '내 도감 기록'}
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#0F141B] border border-white/[0.08] text-slate-300 font-mono">
                {encyclopediaList.length}{locale === 'en' ? '' : '건'}
              </span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
              {locale === 'en'
                ? 'Up to 30 scan and search records are saved locally for offline access.'
                : '판별·검색 기록이 최대 30건까지 로컬에 자동 저장되며 오프라인에서도 열람할 수 있습니다.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {riskReviewItems.length > 0 && (
              <button
                type="button"
                onClick={() => setReviewModalOpen(true)}
                className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/25 text-amber-300 text-xs font-medium transition flex items-center gap-1 shrink-0"
                title={locale === 'en' ? 'Self-review toxic and caution records' : '저장된 독성·주의 항목을 이름 가리고 자가 복습합니다'}
              >
                <ShieldAlert className="w-3.5 h-3.5" /> {locale === 'en' ? 'Safety Quiz' : '안전 복습'}
              </button>
            )}
            {encyclopediaList.length > 0 && (
              <button
                onClick={onClearAll}
                className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/20 text-rose-300 text-xs transition flex items-center gap-1 shrink-0"
                title={locale === 'en' ? 'Clear all records' : '전체 비우기'}
              >
                <Trash2 className="w-3.5 h-3.5" /> {locale === 'en' ? 'Clear All' : '전체 삭제'}
              </button>
            )}
          </div>
        </div>

        {/* Backup / Light Backup / CSV / Restore / Copy Field Log Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-2.5 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={onExport}
            disabled={encyclopediaList.length === 0}
            className="py-2 px-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1B2430] disabled:opacity-40 disabled:cursor-not-allowed border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center justify-center gap-1 transition"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400/90 shrink-0" />
            <span>{locale === 'en' ? 'Full Backup' : '전체 백업'}</span>
          </button>
          <button
            type="button"
            onClick={onExportLight}
            disabled={encyclopediaList.length === 0}
            className="py-2 px-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1B2430] disabled:opacity-40 disabled:cursor-not-allowed border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center justify-center gap-1 transition"
          >
            <Download className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            <span>{locale === 'en' ? 'Light Backup' : '경량 백업'}</span>
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            disabled={encyclopediaList.length === 0}
            className="py-2 px-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1B2430] disabled:opacity-40 disabled:cursor-not-allowed border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center justify-center gap-1 transition"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400/90 shrink-0" />
            <span>{locale === 'en' ? 'Export CSV' : 'CSV 내보내기'}</span>
          </button>
          <button
            type="button"
            onClick={() => backupImportInputRef.current?.click()}
            className="py-2 px-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1B2430] border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center justify-center gap-1 transition"
          >
            <FileUp className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            <span>{locale === 'en' ? 'Restore' : '복원'}</span>
          </button>
          <button
            type="button"
            onClick={onCopyFieldLog}
            disabled={encyclopediaList.length === 0}
            className="col-span-2 sm:col-span-2 py-2 px-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1B2430] disabled:opacity-40 disabled:cursor-not-allowed border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center justify-center gap-1 transition"
          >
            <Copy className="w-3.5 h-3.5 text-emerald-400/90 shrink-0" />
            <span>{locale === 'en' ? 'Copy Field Log' : '일지 복사'}</span>
          </button>
        </div>
      </div>

      {/* Tab 4: 내 도감 AI 요약 대시보드 */}
      {encyclopediaList.length > 0 && (() => {
        const totalCount = encyclopediaList.length;
        const edibleCount = encyclopediaList.filter((i) => i.status === 'EDIBLE').length;
        const cautionCount = encyclopediaList.filter((i) => i.status === 'CAUTION').length;
        const toxicCount = encyclopediaList.filter((i) => i.status === 'TOXIC').length;
        const riskCount = cautionCount + toxicCount;

        const ediblePct = Math.round((edibleCount / totalCount) * 100);
        const cautionPct = Math.round((cautionCount / totalCount) * 100);
        const toxicPct = Math.max(0, 100 - ediblePct - cautionPct);

        const categoryMap = new Map<string, number>();
        for (const item of encyclopediaList) {
          const cat = (item.category || '기타').trim();
          categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
        }
        let topCategory = '기타';
        let topCategoryCount = 0;
        for (const [cat, cnt] of categoryMap.entries()) {
          if (cnt > topCategoryCount) {
            topCategory = cat;
            topCategoryCount = cnt;
          }
        }

        const habitatMap = new Map<string, number>();
        for (const item of encyclopediaList) {
          const tags =
            Array.isArray(item.habitatTags) && item.habitatTags.length > 0
              ? item.habitatTags
              : Array.isArray(item.fullData?.habitat_tags)
              ? item.fullData.habitat_tags
              : [];
          for (const tag of tags) {
            const cleaned = typeof tag === 'string' ? tag.trim() : '';
            if (cleaned) {
              habitatMap.set(cleaned, (habitatMap.get(cleaned) || 0) + 1);
            }
          }
        }
        let topHabitat: string | null = null;
        let topHabitatCount = 0;
        for (const [hab, cnt] of habitatMap.entries()) {
          if (cnt > topHabitatCount) {
            topHabitat = hab;
            topHabitatCount = cnt;
          }
        }

        const hikingProfile = buildLocalHikingProfile(encyclopediaList);

        return (
          <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-emerald-400/90" />
                도감 통계 요약
              </span>
              {riskCount > 0 && (
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-400/25 text-amber-200 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400/90 shrink-0" />
                  주의·독성 기록 {riskCount}건 포함
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-3 flex flex-col gap-0.5">
                <span className="text-[11px] text-slate-400">총 기록 수</span>
                <span className="text-lg font-semibold text-slate-100 font-mono">
                  {totalCount}<span className="text-xs font-normal text-slate-400 ml-1">건</span>
                </span>
              </div>
              <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-3 flex flex-col gap-0.5">
                <span className="text-[11px] text-slate-400">최다 분류</span>
                <span className="text-sm font-semibold text-emerald-300/90 truncate">
                  {topCategory}{' '}
                  <span className="text-xs font-mono text-slate-400">({topCategoryCount}건)</span>
                </span>
              </div>
            </div>

            {/* Edible / Caution / Toxic Stacked Ratio Bar */}
            <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>안전 등급 비율</span>
                <span className="font-mono">
                  식용 {ediblePct}% · 주의 {cautionPct}% · 독성 {toxicPct}%
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-800/90 overflow-hidden flex">
                {edibleCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter((prev) => (prev === 'EDIBLE' ? 'ALL' : 'EDIBLE'))}
                    className="h-full bg-[#3D8B6E] hover:brightness-110 transition-all duration-300 cursor-pointer"
                    style={{ width: `${(edibleCount / totalCount) * 100}%` }}
                    title={`식용 ${edibleCount}건만 보기`}
                    aria-label={`식용 ${edibleCount}건 필터`}
                  />
                )}
                {cautionCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter((prev) => (prev === 'CAUTION' ? 'ALL' : 'CAUTION'))}
                    className="h-full bg-amber-500/80 hover:brightness-110 transition-all duration-300 cursor-pointer"
                    style={{ width: `${(cautionCount / totalCount) * 100}%` }}
                    title={`주의 ${cautionCount}건만 보기`}
                    aria-label={`주의 ${cautionCount}건 필터`}
                  />
                )}
                {toxicCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter((prev) => (prev === 'TOXIC' ? 'ALL' : 'TOXIC'))}
                    className="h-full bg-rose-500/80 hover:brightness-110 transition-all duration-300 cursor-pointer"
                    style={{ width: `${(toxicCount / totalCount) * 100}%` }}
                    title={`독성 ${toxicCount}건만 보기`}
                    aria-label={`독성 ${toxicCount}건 필터`}
                  />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] pt-0.5">
                <button
                  type="button"
                  onClick={() => setStatusFilter((prev) => (prev === 'EDIBLE' ? 'ALL' : 'EDIBLE'))}
                  className={`font-medium transition px-1.5 py-0.5 rounded-md ${
                    statusFilter === 'EDIBLE'
                      ? 'bg-emerald-500/15 text-emerald-300 underline underline-offset-2'
                      : 'text-emerald-300/90 hover:bg-white/[0.04]'
                  }`}
                >
                  식용 {edibleCount}건
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter((prev) => (prev === 'CAUTION' ? 'ALL' : 'CAUTION'))}
                  className={`font-medium transition px-1.5 py-0.5 rounded-md ${
                    statusFilter === 'CAUTION'
                      ? 'bg-amber-500/15 text-amber-300 underline underline-offset-2'
                      : 'text-amber-300/90 hover:bg-white/[0.04]'
                  }`}
                >
                  주의 {cautionCount}건
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter((prev) => (prev === 'TOXIC' ? 'ALL' : 'TOXIC'))}
                  className={`font-medium transition px-1.5 py-0.5 rounded-md ${
                    statusFilter === 'TOXIC'
                      ? 'bg-rose-500/15 text-rose-300 underline underline-offset-2'
                      : 'text-rose-300/90 hover:bg-white/[0.04]'
                  }`}
                >
                  독성 {toxicCount}건
                </button>
              </div>
              {topHabitat && (
                <div className="flex items-center justify-between text-[11px] pt-2 mt-0.5 border-t border-white/[0.06]">
                  <span className="text-slate-400">최다 기록 자생 환경</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('ALL');
                      setLocalQuery((prev) => (prev.trim() === topHabitat ? '' : topHabitat));
                    }}
                    className={`px-2 py-0.5 rounded-md border font-medium transition ${
                      localQuery.trim() === topHabitat
                        ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                        : 'bg-[#161D26] hover:bg-[#1E2733] border-white/[0.08] text-slate-200'
                    }`}
                    title={`"${topHabitat}" 환경 기록만 모아보기`}
                  >
                    {topHabitat}{' '}
                    <span className={`font-mono ${localQuery.trim() === topHabitat ? 'text-emerald-100' : 'text-slate-400'}`}>
                      ({topHabitatCount}건)
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Local Personal Hiking AI Profile Insight */}
            {hikingProfile && (
              <div className="bg-[#0F141B] border border-white/[0.08] rounded-xl px-3 py-2.5 flex items-start gap-2">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400/80 shrink-0 mt-0.5" />
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  <strong className="text-slate-100 mr-1">산행 기록 요약:</strong>
                  {hikingProfile.insightSentence}
                </p>
              </div>
            )}
          </div>
        );
      })()}

      {encyclopediaList.length === 0 ? (
        <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#0F141B] border border-white/[0.08] flex items-center justify-center">
            <BookOpen className="w-6 h-6 text-emerald-400/90" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-200">{t(locale, 'emptyArchiveTitle')}</p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              {t(locale, 'emptyArchiveSub')}
            </p>
          </div>
          <button
            onClick={onStartIdentify}
            className="mt-2 px-4 py-2 bg-[#2F7A60] hover:bg-[#388D6F] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Camera className="w-3.5 h-3.5" /> {t(locale, 'startIdentifyBtn')}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Minimal Local Instant Search, Safety Grade Filter & Sort Bar */}
          <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-2.5 flex flex-col gap-2">
            {/* Local Instant Search Input */}
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                placeholder={
                  locale === 'en'
                    ? 'Search archive (name, memo, habitat, sensory notes)'
                    : '내 도감 검색 (이름·메모·자생 환경·감각 태그)'
                }
                className="w-full bg-[#0F141B] border border-white/[0.08] rounded-xl pl-8 pr-8 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#3D8B6E]/50 transition"
              />
              {localQuery && (
                <button
                  type="button"
                  onClick={() => setLocalQuery('')}
                  className="absolute right-2 p-1 rounded-md text-slate-400 hover:text-slate-200 transition"
                  title={locale === 'en' ? 'Clear search' : '검색어 지우기'}
                  aria-label={locale === 'en' ? 'Clear search' : '검색어 지우기'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* 1px Underline Filter Tabs */}
            <div className="flex items-center gap-4 border-b border-[var(--border-hairline)] overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'ALL', label: locale === 'en' ? 'All' : '전체' },
                  { id: 'EDIBLE', label: locale === 'en' ? 'Edible' : '식용' },
                  { id: 'CAUTION', label: locale === 'en' ? 'Caution' : '주의' },
                  { id: 'TOXIC', label: locale === 'en' ? 'Toxic' : '독성' },
                  { id: 'RECHECK', label: locale === 'en' ? 'Recheck' : '재확인' },
                ] as const
              ).map((chip) => {
                const isActive = statusFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setStatusFilter(chip.id)}
                    className={`pb-2 -mb-px text-xs border-b-2 transition whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'border-[var(--accent)] text-[var(--accent)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {pinnedRecheckCount >= 2 && onClearAllRecheck && (
                  <button
                    type="button"
                    onClick={onClearAllRecheck}
                    className="px-2 py-1 rounded-md border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] text-[11px] transition"
                    title={locale === 'en' ? `Unpin all ${pinnedRecheckCount} recheck items` : `재확인 핀 ${pinnedRecheckCount}건을 한 번에 해제`}
                  >
                    {locale === 'en' ? 'Unpin All' : '핀 전체 해제'}
                  </button>
                )}

                <button
                  type="button"
                  aria-pressed={pinFirst}
                  onClick={() => setPinFirst((prev) => !prev)}
                  className={`px-2 py-1 rounded-md border text-[11px] flex items-center gap-1 transition ${
                    pinFirst
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <Pin className="w-3 h-3" />
                  <span>{locale === 'en' ? 'Pinned First' : '재확인 우선'}</span>
                </button>
              </div>

              <div className="inline-flex items-center gap-3 text-[11px] shrink-0">
                {(
                  [
                    { id: 'latest', label: locale === 'en' ? 'Latest' : '최신순' },
                    { id: 'name', label: locale === 'en' ? 'Name' : '이름순' },
                    { id: 'monthly', label: locale === 'en' ? 'Monthly' : '월별' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={sortOrder === opt.id}
                    onClick={() => setSortOrder(opt.id)}
                    className={`pb-0.5 border-b transition ${
                      sortOrder === opt.id
                        ? 'border-[var(--accent)] text-[var(--accent)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Current Filter Result Count Caption */}
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1.5 border-t border-white/[0.06] flex-wrap">
              <span className="tabular-nums">
                {locale === 'en' ? (
                  <>
                    Showing <strong className="text-slate-200">{filteredAndSortedList.length}</strong> / {encyclopediaList.length}
                    {monthFilter !== null && (
                      <span className="ml-1.5 text-[var(--accent)]">· Month {monthFilter}</span>
                    )}
                  </>
                ) : (
                  <>
                    표시 <strong className="text-slate-200">{filteredAndSortedList.length}건</strong> / 전체 {encyclopediaList.length}건
                    {monthFilter !== null && (
                      <span className="ml-1.5 text-[var(--accent)]">· {monthFilter}월 필터</span>
                    )}
                  </>
                )}
              </span>
              {(normalizedLocalQuery || statusFilter !== 'ALL' || monthFilter !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalQuery('');
                    setStatusFilter('ALL');
                    onChangeMonthFilter?.(null);
                  }}
                  className="text-[var(--accent)] hover:opacity-80 transition"
                >
                  {locale === 'en' ? 'Reset Filters' : '검색·필터 초기화'}
                </button>
              )}
            </div>
          </div>

          {/* 2-Item Comparison Selection Bar */}
          {selectedCompareItems.length > 0 && (
            <div className="bg-[#161D26] border border-[#3D8B6E]/35 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0 text-xs">
                <Columns2 className="w-3.5 h-3.5 text-emerald-400/90 shrink-0" />
                <span className="text-slate-200 truncate">
                  {selectedCompareItems.length === 2
                    ? `${selectedCompareItems[0].name} vs ${selectedCompareItems[1].name}`
                    : `${selectedCompareItems[0].name} 선택됨 · 1개 더 선택`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setCompareIds([])}
                  className="px-2 py-1 rounded-lg bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-400 text-[11px] transition"
                >
                  해제
                </button>
                {selectedCompareItems.length === 2 && (
                  <button
                    type="button"
                    onClick={() => setCompareModalOpen(true)}
                    className="px-3 py-1 rounded-lg bg-[#2F7A60] hover:bg-[#388D6F] text-white text-[11px] font-semibold flex items-center gap-1 transition"
                  >
                    <Columns2 className="w-3 h-3" />
                    <span>2종 비교 보기</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {filteredAndSortedList.length === 0 ? (
            <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-6 text-center flex flex-col items-center gap-2">
              <p className="text-xs text-slate-400">
                {normalizedLocalQuery
                  ? `"${localQuery.trim()}"에 일치하는 도감 기록이 없습니다.`
                  : '선택한 등급에 해당하는 도감 기록이 없습니다.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setLocalQuery('');
                }}
                className="text-xs font-medium text-emerald-300 hover:text-emerald-200 px-3 py-1 rounded-lg bg-[#0F141B] border border-white/[0.08] transition"
              >
                {normalizedLocalQuery ? '검색어 지우기' : '전체 보기'}
              </button>
            </div>
          ) : (
            (() => {
              const renderCard = (item: EncyclopediaItem) => (
                <div
                  key={item.id}
                  className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-4 flex flex-col gap-3"
                >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-slate-100">{item.name}</span>
                    {(() => {
                      const cnt = nameCountMap.get((item.name || '').trim().toLowerCase()) || 0;
                      if (cnt < 2) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setStatusFilter('ALL');
                            setLocalQuery(item.name);
                          }}
                          className="text-[10px] font-mono px-1.5 py-0.2 rounded-md bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.1] text-slate-300 transition"
                          title={`"${item.name}" 기록 ${cnt}건만 모아보기`}
                        >
                          ×{cnt}
                        </button>
                      );
                    })()}
                    <span className="text-[10px] font-mono text-emerald-400/80 italic">{item.scientific_name}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${
                        item.status === 'EDIBLE'
                          ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300'
                          : item.status === 'CAUTION'
                          ? 'bg-amber-500/10 border-amber-400/25 text-amber-300'
                          : 'bg-rose-500/10 border-rose-400/25 text-rose-300'
                      }`}
                    >
                      {item.status === 'EDIBLE'
                        ? '○ 식용'
                        : item.status === 'CAUTION'
                        ? '△ 주의'
                        : '✕ 독성'}{' '}
                      ({item.confidence}%)
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {new Date(item.timestamp).toLocaleString('ko-KR')} · {item.category}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleCompare(item.id)}
                    aria-pressed={compareIds.includes(item.id)}
                    className={`px-2 py-1 rounded-lg border text-[10px] font-medium flex items-center gap-1 transition ${
                      compareIds.includes(item.id)
                        ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                        : 'bg-[#0F141B] hover:bg-[#1E2733] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                    title="2종 나란히 비교 대상으로 선택 (최대 2개)"
                  >
                    <Columns2 className="w-3 h-3" />
                    <span>{compareIds.includes(item.id) ? '선택됨' : '비교'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleRecheck(item.id)}
                    aria-pressed={Boolean(item.needsRecheck)}
                    className={`px-2 py-1 rounded-lg border text-[10px] font-medium flex items-center gap-1 transition ${
                      item.needsRecheck
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                        : 'bg-[#0F141B] hover:bg-[#1E2733] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                    title={item.needsRecheck ? '재확인 핀 해제' : '재확인 필요로 핀 고정'}
                  >
                    <Pin className="w-3 h-3" />
                    <span>{item.needsRecheck ? '재확인' : '핀'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-300 transition"
                    title="삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-300 bg-[#0F141B] p-3 rounded-xl border border-white/[0.06] leading-relaxed">
                {item.basis}
              </p>

              {/* Saved Field Condition Snapshot Caption */}
              {(() => {
                const mode = item.captureMode || item.fullData?.capture_mode;
                const growth = item.growthStage || item.fullData?.growth_stage;
                const habitats =
                  Array.isArray(item.habitatTags) && item.habitatTags.length > 0
                    ? item.habitatTags
                    : Array.isArray(item.fullData?.habitat_tags) && item.fullData.habitat_tags.length > 0
                    ? item.fullData.habitat_tags
                    : [];
                const scale = item.sizeScale || item.fullData?.size_scale;
                const sensory = item.sensoryNotes || item.fullData?.sensory_notes;
                const parts: string[] = [];
                if (mode) parts.push(`분류: ${mode}`);
                if (growth) parts.push(`생육: ${growth}`);
                if (habitats.length > 0) parts.push(`환경: ${habitats.join(', ')}`);
                if (scale && scale !== '크기 미지정') parts.push(`크기: ${scale}`);
                const sensoryItems = [
                  sensory?.scent ? `향(${sensory.scent})` : '',
                  sensory?.sap ? `진액(${sensory.sap})` : '',
                  sensory?.texture ? `촉감(${sensory.texture})` : '',
                ].filter(Boolean);
                if (sensoryItems.length > 0) parts.push(sensoryItems.join(' · '));
                if (parts.length === 0) return null;
                return (
                  <div className="px-3 py-1.5 rounded-lg bg-[#0F141B]/70 border border-white/[0.06] text-[11px] text-slate-400 leading-snug">
                    <span className="text-slate-500 mr-1.5">당시 조건</span>
                    <span className="text-slate-300">{parts.join(' · ')}</span>
                  </div>
                );
              })()}

              {/* Field Action Status Chips */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] text-slate-400 font-medium">현장 조치</span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {FIELD_ACTION_OPTIONS.map((opt) => {
                      const active = (item.fieldAction || item.fullData?.field_action) === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeFieldAction(item.id, opt)}
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition ${
                            active
                              ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                              : 'bg-[#0F141B] hover:bg-[#1E2733] border-white/[0.08] text-slate-300'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {(item.status === 'TOXIC' || item.status === 'CAUTION') &&
                  (item.fieldAction || item.fullData?.field_action) === '보관/채취' && (
                    <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-lg px-2.5 py-1.5 leading-snug">
                      안전 장갑 착용 및 다른 식용 식물과 분리 보관을 권장합니다.
                    </p>
                  )}
              </div>

              {/* Field Memo Editor */}
              {(() => {
                const currentMemoText =
                  memoDrafts[item.id] !== undefined
                    ? memoDrafts[item.id]
                    : item.fieldMemo || item.fullData?.field_memo || '';
                const gpsPoint = extractMemoGpsCoords(currentMemoText);
                return (
              <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-medium text-amber-300/90 flex items-center gap-1.5">
                    <StickyNote className="w-3.5 h-3.5 text-amber-400/80" />
                    현장 메모
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {gpsPoint && (
                      <a
                        href={`https://maps.google.com/?q=${gpsPoint.lat},${gpsPoint.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded-lg bg-[#161D26] hover:bg-[#1E2733] border border-[#3D8B6E]/35 text-emerald-300 text-[11px] font-medium flex items-center gap-1 transition"
                        title={`구글 지도에서 ${gpsPoint.lat}, ${gpsPoint.lng} 위치 열기`}
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span>위치 열기</span>
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={locatingItemId === item.id}
                      onClick={() => handleAppendDateLocationTag(item.id, currentMemoText)}
                      className="px-2 py-1 rounded-lg bg-[#161D26] hover:bg-[#1E2733] disabled:opacity-50 border border-white/[0.08] text-slate-300 text-[11px] font-medium flex items-center gap-1 transition"
                      title="현재 날짜와 위치(허용 시)를 메모 끝에 한 줄로 추가"
                    >
                      <MapPin className="w-3 h-3 text-emerald-400/90" />
                      <span>{locatingItemId === item.id ? '확인 중...' : '날짜·위치 기록'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSaveMemo(item.id, item.fieldMemo || '')}
                      className="px-2.5 py-1 rounded-lg bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.1] text-slate-200 text-[11px] font-medium flex items-center gap-1 transition"
                    >
                      <Save className="w-3 h-3 text-amber-400/80" /> 메모 저장
                    </button>
                  </div>
                </div>
                {/* Quick Field Memo Chips */}
                <div className="flex flex-wrap gap-1">
                  {QUICK_MEMO_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        const base = currentMemoText.replace(/\s+$/, '');
                        if (base.endsWith(chip)) return;
                        const sep = !base ? '' : base.endsWith('\n') ? '' : ', ';
                        onChangeMemoDraft(item.id, `${base}${sep}${chip}`);
                      }}
                      className="px-2 py-0.5 rounded-md bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.08] text-[10px] text-slate-300 font-medium transition"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={memoDrafts[item.id] !== undefined ? memoDrafts[item.id] : item.fieldMemo || ''}
                  onChange={(e) => onChangeMemoDraft(item.id, e.target.value)}
                  placeholder="예: 계곡 그늘, 비 온 뒤 발견, 은은한 향, 줄기 속이 비어 있음"
                  className="w-full bg-[#161D26] border border-white/[0.08] rounded-lg px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50 resize-none transition"
                />
              </div>
                );
              })()}

              <button
                type="button"
                onClick={() => {
                  const savedMemo =
                    memoDrafts[item.id] !== undefined
                      ? memoDrafts[item.id].trim()
                      : item.fieldMemo || item.fullData.field_memo || '';
                  onOpenItem(item, savedMemo);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-[#2F7A60] hover:bg-[#388D6F] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <BookOpen className="w-3.5 h-3.5 text-emerald-100" />
                <span>결과 화면으로 다시 열기</span>
              </button>
            </div>
              );

              if (sortOrder === 'monthly') {
                const pinnedTop = pinFirst
                  ? filteredAndSortedList.filter((item) => Boolean(item.needsRecheck))
                  : [];
                const monthlySource = pinFirst
                  ? filteredAndSortedList.filter((item) => !item.needsRecheck)
                  : filteredAndSortedList;

                const groups: Array<{ key: string; label: string; items: EncyclopediaItem[] }> = [];
                const groupMap = new Map<string, { key: string; label: string; items: EncyclopediaItem[] }>();
                for (const item of monthlySource) {
                  const d = new Date(Number.isFinite(item.timestamp) ? item.timestamp : Date.now());
                  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                  const label = `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
                  let group = groupMap.get(key);
                  if (!group) {
                    group = { key, label, items: [] };
                    groupMap.set(key, group);
                    groups.push(group);
                  }
                  group.items.push(item);
                }

                return (
                  <>
                    {pinnedTop.length > 0 && (
                      <div className="flex flex-col gap-2.5">
                        <div className="flex items-center gap-2 pt-1">
                          <span className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5 shrink-0">
                            <Pin className="w-3.5 h-3.5 text-amber-400/90" />
                            <span>재확인 우선</span>
                            <span className="font-mono text-slate-400 font-normal">({pinnedTop.length}건)</span>
                          </span>
                          <div className="flex-1 h-px bg-white/[0.08]" />
                        </div>
                        {pinnedTop.map((item) => renderCard(item))}
                      </div>
                    )}
                    {groups.map((group) => (
                      <div key={group.key} className="flex flex-col gap-2.5">
                        <div className="flex items-center gap-2 pt-1">
                          <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5 shrink-0">
                            <CalendarClock className="w-3.5 h-3.5 text-emerald-400/90" />
                            <span>{group.label}</span>
                            <span className="font-mono text-slate-400 font-normal">({group.items.length}건)</span>
                          </span>
                          <div className="flex-1 h-px bg-white/[0.08]" />
                        </div>
                        {group.items.map((item) => renderCard(item))}
                      </div>
                    ))}
                  </>
                );
              }

              return filteredAndSortedList.map((item) => renderCard(item));
            })()
          )}
        </div>
      )}

      {/* 2-Item Side-by-Side Comparison Modal */}
      {compareModalOpen && selectedCompareItems.length === 2 && (
        <EncyclopediaCompareModal
          items={[selectedCompareItems[0], selectedCompareItems[1]]}
          onClose={() => setCompareModalOpen(false)}
        />
      )}

      {/* Offline Toxic/Caution Quick Self-Review Modal */}
      {reviewModalOpen && riskReviewItems.length > 0 && (
        <SafetyReviewModal
          items={riskReviewItems}
          onClose={() => setReviewModalOpen(false)}
        />
      )}
    </div>
  );
};

export default EncyclopediaTab;
