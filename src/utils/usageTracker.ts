/**
 * Daily AI Photo Identification Usage Tracker (localStorage)
 * Prepares counting & display foundation for future subscription/tier gating
 * without blocking usage during development & testing.
 */

const DAILY_USAGE_STORAGE_KEY = 'sanyachae_daily_photo_usage_v1';
const MAX_STORED_DAYS = 30;

export type DailyUsageMap = Record<string, number>;

export function getTodayDateKey(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getDailyUsageHistory(): DailyUsageMap {
  try {
    const raw = localStorage.getItem(DAILY_USAGE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as DailyUsageMap;
  } catch {
    return {};
  }
}

function saveDailyUsageHistory(map: DailyUsageMap): void {
  try {
    const sortedKeys = Object.keys(map).sort().slice(-MAX_STORED_DAYS);
    const pruned: DailyUsageMap = {};
    for (const k of sortedKeys) {
      pruned[k] = map[k];
    }
    localStorage.setItem(DAILY_USAGE_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // ignore storage errors for non-critical counter
  }
}

export function getTodayPhotoIdentifyCount(): number {
  const history = getDailyUsageHistory();
  const today = getTodayDateKey();
  return Number(history[today] || 0);
}

export function incrementTodayPhotoIdentifyCount(delta = 1): number {
  const history = getDailyUsageHistory();
  const today = getTodayDateKey();
  const nextCount = Number(history[today] || 0) + delta;
  history[today] = nextCount;
  saveDailyUsageHistory(history);
  return nextCount;
}
