/**
 * Immortal Phase 3: Storage Safe Write & Auto-Heal Guard
 *
 * - `safeSetItem(key, value)`:
 *   Catches `QuotaExceededError` and progressively prunes the oldest `gbifCache`
 *   entries while strictly preserving core user assets (`userSpeciesDb`, `userOverrides`),
 *   then retries the write automatically.
 * - `safeGetJson(key, fallback)`:
 *   Safely parses JSON from `localStorage`. On corruption, never crashes the app —
 *   returns `fallback`, logs a console warning, and records an integrity event.
 */

import { recordSystemEvent } from './systemEventLog.ts';

const GBIF_CACHE_KEY = 'gbifCache';
const CONSTELLATION_STATUS_KEY = 'sanyachae_constellation_status_v1';

export interface SafeSetItemResult {
  ok: boolean;
  autoHealed: boolean;
  prunedCount: number;
}

export function isStorageQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

function incrementConstellationRepairedCount(): void {
  try {
    const raw = localStorage.getItem(CONSTELLATION_STATUS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    parsed.repairedCount = (Number(parsed.repairedCount) || 0) + 1;
    localStorage.setItem(CONSTELLATION_STATUS_KEY, JSON.stringify(parsed));
  } catch {
    // ignore
  }
}

function pruneOldestGbifEntries(): number {
  try {
    const raw = localStorage.getItem(GBIF_CACHE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      localStorage.removeItem(GBIF_CACHE_KEY);
      return 1;
    }
    const entries = Object.entries(parsed as Record<string, { cachedAt?: number }>);
    if (entries.length === 0) return 0;

    // Sort newest first so we drop the oldest 25% (at least 1 entry)
    entries.sort((a, b) => (Number(b[1]?.cachedAt) || 0) - (Number(a[1]?.cachedAt) || 0));
    const dropCount = Math.max(1, Math.ceil(entries.length * 0.25));
    const kept = entries.slice(0, Math.max(0, entries.length - dropCount));

    if (kept.length === 0) {
      localStorage.removeItem(GBIF_CACHE_KEY);
    } else {
      const nextObj: Record<string, unknown> = {};
      for (const [k, v] of kept) {
        nextObj[k] = v;
      }
      localStorage.setItem(GBIF_CACHE_KEY, JSON.stringify(nextObj));
    }
    return dropCount;
  } catch {
    try {
      localStorage.removeItem(GBIF_CACHE_KEY);
      return 1;
    } catch {
      return 0;
    }
  }
}

/**
 * Safely writes a value to `localStorage`. On `QuotaExceededError`, automatically
 * prunes the oldest `gbifCache` entries (never touching `userSpeciesDb` or `userOverrides`)
 * and retries until the write succeeds.
 */
export function safeSetItem(key: string, value: string): SafeSetItemResult {
  try {
    localStorage.setItem(key, value);
    return { ok: true, autoHealed: false, prunedCount: 0 };
  } catch (err) {
    if (!isStorageQuotaError(err)) {
      console.warn(`[storageGuard] Failed to save "${key}":`, err);
      return { ok: false, autoHealed: false, prunedCount: 0 };
    }

    let totalPruned = 0;
    // Try up to 6 progressive prune passes on gbifCache
    for (let attempt = 0; attempt < 6; attempt++) {
      const pruned = pruneOldestGbifEntries();
      if (pruned <= 0) break;
      totalPruned += pruned;
      try {
        localStorage.setItem(key, value);
        recordSystemEvent(
          '백업 복원',
          `저장 용량 초과 자동 복구(Auto-Heal): 오래된 GBIF 캐시 ${totalPruned}건을 정리해 "${key}" 저장을 완료했습니다.`
        );
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('sanyachae-storage-autoheal', {
              detail: { key, prunedCount: totalPruned },
            })
          );
        }
        return { ok: true, autoHealed: true, prunedCount: totalPruned };
      } catch (retryErr) {
        if (!isStorageQuotaError(retryErr)) {
          return { ok: false, autoHealed: false, prunedCount: totalPruned };
        }
      }
    }

    console.warn(`[storageGuard] Quota exceeded even after Auto-Heal for "${key}".`);
    return { ok: false, autoHealed: false, prunedCount: totalPruned };
  }
}

/**
 * Safely reads and parses JSON from `localStorage`.
 * On parse error (corrupted JSON), logs a warning, records a Constellation integrity
 * event, and returns `fallback` so the app never crashes.
 */
export function safeGetJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null || raw === '') return fallback;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    return parsed as T;
  } catch (err) {
    console.warn(`[storageGuard] Corrupted JSON detected in "${key}", falling back safely.`, err);
    recordSystemEvent(
      'JSON 파싱 보정',
      `손상된 로컬 JSON("${key}")을 감지해 안전 기본값으로 자동 복구했습니다.`
    );
    incrementConstellationRepairedCount();
    return fallback;
  }
}
