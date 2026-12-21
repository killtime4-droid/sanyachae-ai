/**
 * Immortal Phase 1: JSON Backup, Safe Merge Restore & Offline Cache Lifecycle Manager
 *
 * Security Rule:
 * - NEVER reads or exports personal API keys (`sanyachae_gemini_api_key_v1`,
 *   `sanyachae_plantnet_api_key_v1`, or any other credential keys).
 *
 * Safety Rule:
 * - On import/merge, applies Constellation Phase 1's Highest-Risk Wins rule
 *   against the built-in `speciesDb.ts` so TOXIC/CAUTION warnings can never
 *   be downgraded by imported files.
 *
 * Cache Lifecycle Rule:
 * - `pruneStaleGbifCache()` removes ONLY `gbifCache` entries older than 90 days.
 * - NEVER deletes or modifies `userSpeciesDb` or `userOverrides`.
 */

import { findLocalSpeciesMatch } from '../data/speciesDb.ts';
import {
  USER_SPECIES_DB_KEY,
  USER_OVERRIDES_KEY,
  getUserSpeciesDb,
  getUserOverrides,
  normalizeSpeciesLookupKey,
  type UserSpeciesEntry,
  type UserSpeciesOverride,
} from './userSpeciesDb.ts';
import {
  GBIF_CACHE_STORAGE_KEY,
  type GbifTaxonomyMatch,
} from './gbifClient.ts';
import {
  enforceSafetyOnUserSpeciesEntry,
  formatConstellationCheckTime,
  getConstellationStatus,
  getSafetyRiskRank,
  recordRuntimeSafetyConflictBlock,
  runConstellationIntegrityCheck,
  type SafetyGrade,
} from './safetyValidator.ts';
import { getStoredGeminiApiKey } from './apiKeyStorage.ts';
import { getStoredPlantNetApiKey } from './plantnetClient.ts';
import { safeGetJson, safeSetItem } from './storageGuard.ts';
import {
  FIELD_NOTES_STORAGE_KEY,
  getAllFieldNotes,
  type FieldNoteEntry,
} from './fieldNotes.ts';

export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_APP_VERSION = 'v6.5 (출시 준비 1차 - Capacitor)';
export const BACKUP_APP_VERSION_EN = 'v6.5 (Release Prep 1 - Capacitor)';
export const CURRENT_SW_CACHE_KEY = 'sanyachae-static-v12-cap-1';
export const STALE_GBIF_CACHE_DAYS = 90;
const STALE_GBIF_CACHE_MS = STALE_GBIF_CACHE_DAYS * 24 * 60 * 60 * 1000;
const MAX_MERGED_GBIF_ENTRIES = 150;

export interface ImmortalBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  appVersion: string;
  userSpeciesDb: UserSpeciesEntry[];
  userOverrides: UserSpeciesOverride[];
  gbifCache: Record<string, GbifTaxonomyMatch>;
  fieldNotes?: FieldNoteEntry[];
}

export interface ExportUserDataResult {
  ok: boolean;
  filename: string;
  speciesCount: number;
  overrideCount: number;
  gbifCount: number;
}

export interface ImportUserDataResult {
  ok: boolean;
  errorCode?: 'invalid_json' | 'invalid_schema';
  addedCount: number;
  mergedCount: number;
  safetyBlockedCount: number;
}

export interface OfflineCacheLifecycleStats {
  storageUsedKb: number;
  gbifTotalCount: number;
  gbifStaleCount: number;
}

export interface PruneStaleCacheResult {
  removedCount: number;
  remainingCount: number;
}

function readRawGbifCache(): Record<string, GbifTaxonomyMatch> {
  const parsed = safeGetJson<Record<string, GbifTaxonomyMatch>>(GBIF_CACHE_STORAGE_KEY, {});
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return parsed;
}

function formatYyyymmdd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function containsSofteningClaim(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('식용 가능') ||
    lower.includes('먹어도') ||
    lower.includes('안전함') ||
    lower.includes('독 없음') ||
    lower.includes('무독') ||
    lower.includes('safe to eat') ||
    lower.includes('edible') ||
    lower.includes('non-toxic') ||
    lower.includes('not toxic')
  );
}

/**
 * Exports `userSpeciesDb`, `userOverrides`, and `gbifCache` with metadata
 * as `sanyachae-backup-YYYYMMDD.json`. Never includes any API keys.
 */
export function exportUserData(): ExportUserDataResult {
  const userSpeciesDb = getUserSpeciesDb();
  const userOverrides = getUserOverrides();
  const gbifCache = readRawGbifCache();
  const fieldNotes = getAllFieldNotes();
  const gbifCount = Object.keys(gbifCache).length;

  const payload: ImmortalBackupPayload = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: BACKUP_APP_VERSION,
    userSpeciesDb,
    userOverrides,
    gbifCache,
    fieldNotes,
  };

  const filename = `sanyachae-backup-${formatYyyymmdd(new Date())}.json`;

  try {
    const jsonText = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return {
      ok: true,
      filename,
      speciesCount: userSpeciesDb.length,
      overrideCount: userOverrides.length,
      gbifCount,
    };
  } catch {
    return {
      ok: false,
      filename,
      speciesCount: userSpeciesDb.length,
      overrideCount: userOverrides.length,
      gbifCount,
    };
  }
}

/**
 * Validates and safely merges an uploaded JSON backup into localStorage.
 * Enforces Highest-Risk Wins against `speciesDb.ts` on every imported record.
 */
export function importUserData(rawJsonText: string): ImportUserDataResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(rawJsonText || '').replace(/^\uFEFF/, '').trim());
  } catch {
    return {
      ok: false,
      errorCode: 'invalid_json',
      addedCount: 0,
      mergedCount: 0,
      safetyBlockedCount: 0,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errorCode: 'invalid_schema',
      addedCount: 0,
      mergedCount: 0,
      safetyBlockedCount: 0,
    };
  }

  const obj = parsed as Record<string, unknown>;
  const hasSpeciesArray = Array.isArray(obj.userSpeciesDb);
  const hasOverridesArray = Array.isArray(obj.userOverrides);
  const hasGbifObject =
    Boolean(obj.gbifCache) &&
    typeof obj.gbifCache === 'object' &&
    !Array.isArray(obj.gbifCache);
  const hasFieldNotesArray = Array.isArray(obj.fieldNotes);

  if (!hasSpeciesArray && !hasOverridesArray && !hasGbifObject && !hasFieldNotesArray) {
    return {
      ok: false,
      errorCode: 'invalid_schema',
      addedCount: 0,
      mergedCount: 0,
      safetyBlockedCount: 0,
    };
  }

  let addedCount = 0;
  let mergedCount = 0;
  let safetyBlockedCount = 0;

  // 1. Merge `userSpeciesDb`
  if (hasSpeciesArray) {
    const existingList = getUserSpeciesDb();
    const map = new Map<string, UserSpeciesEntry>();

    for (const item of existingList) {
      const key = item.scientificName
        ? `sci:${normalizeSpeciesLookupKey(item.scientificName)}`
        : `name:${normalizeSpeciesLookupKey(item.nameKo || item.nameEn)}`;
      if (key !== 'name:') map.set(key, item);
    }

    for (const rawItem of obj.userSpeciesDb as unknown[]) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue;
      const r = rawItem as Record<string, any>;
      const sci = typeof r.scientificName === 'string' ? r.scientificName.trim() : '';
      const nameKo = typeof r.nameKo === 'string' ? r.nameKo.trim() : '';
      const nameEn = typeof r.nameEn === 'string' ? r.nameEn.trim() : '';
      if (!sci && !nameKo && !nameEn) continue;

      const rawLevel = String(r.safetyLevel || '').trim().toUpperCase();
      const safetyLevel: SafetyGrade =
        rawLevel === 'EDIBLE' || rawLevel === 'CAUTION' || rawLevel === 'TOXIC'
          ? (rawLevel as SafetyGrade)
          : 'CAUTION';

      let normalized: UserSpeciesEntry = {
        id:
          typeof r.id === 'string' && r.id.trim()
            ? r.id.trim()
            : `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        scientificName: sci,
        nameKo: nameKo || nameEn || sci,
        nameEn: nameEn || sci || nameKo,
        category: typeof r.category === 'string' && r.category.trim() ? r.category.trim() : '산야채·버섯',
        safetyLevel,
        summaryKo: typeof r.summaryKo === 'string' ? r.summaryKo.trim() : '',
        summaryEn: typeof r.summaryEn === 'string' ? r.summaryEn.trim() : '',
        distinguishKo: typeof r.distinguishKo === 'string' ? r.distinguishKo.trim() : '',
        distinguishEn: typeof r.distinguishEn === 'string' ? r.distinguishEn.trim() : '',
        lookalikeKo: typeof r.lookalikeKo === 'string' ? r.lookalikeKo.trim() : '',
        lookalikeEn: typeof r.lookalikeEn === 'string' ? r.lookalikeEn.trim() : '',
        imageUrl: typeof r.imageUrl === 'string' ? r.imageUrl : null,
        imageCredit: typeof r.imageCredit === 'string' ? r.imageCredit : null,
        savedAt: typeof r.savedAt === 'number' && Number.isFinite(r.savedAt) ? r.savedAt : Date.now(),
        source:
          r.source === 'public_wiki' ||
          r.source === 'wikimedia_commons' ||
          r.source === 'ai_scan' ||
          r.source === 'user_manual'
            ? r.source
            : 'user_manual',
      };

      // Highest-Risk Wins against base speciesDb.ts
      const guarded = enforceSafetyOnUserSpeciesEntry(normalized);
      if (guarded.conflictBlocked) {
        safetyBlockedCount += 1;
        recordRuntimeSafetyConflictBlock(normalized.scientificName || normalized.nameKo);
      }
      normalized = guarded.entry;

      const key = sci
        ? `sci:${normalizeSpeciesLookupKey(sci)}`
        : `name:${normalizeSpeciesLookupKey(normalized.nameKo || normalized.nameEn)}`;
      const existing = map.get(key);
      if (existing) {
        mergedCount += 1;
        const newer = normalized.savedAt >= existing.savedAt ? normalized : existing;
        const older = normalized.savedAt >= existing.savedAt ? existing : normalized;
        const highestLevel: SafetyGrade =
          getSafetyRiskRank(newer.safetyLevel) >= getSafetyRiskRank(older.safetyLevel)
            ? newer.safetyLevel
            : older.safetyLevel;
        map.set(key, {
          ...older,
          ...newer,
          safetyLevel: highestLevel,
          summaryKo: newer.summaryKo || older.summaryKo,
          summaryEn: newer.summaryEn || older.summaryEn,
          distinguishKo: newer.distinguishKo || older.distinguishKo,
          distinguishEn: newer.distinguishEn || older.distinguishEn,
          imageUrl: newer.imageUrl || older.imageUrl || null,
        });
      } else {
        addedCount += 1;
        map.set(key, normalized);
      }
    }

    const nextSpecies = Array.from(map.values())
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, 300);
    safeSetItem(USER_SPECIES_DB_KEY, JSON.stringify(nextSpecies));
  }

  // 2. Merge `userOverrides`
  if (hasOverridesArray) {
    const existingOverrides = getUserOverrides();
    const map = new Map<string, UserSpeciesOverride>();
    for (const ov of existingOverrides) {
      if (ov.key) map.set(ov.key, ov);
    }

    for (const rawItem of obj.userOverrides as unknown[]) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue;
      const r = rawItem as Record<string, any>;
      const key = typeof r.key === 'string' && r.key.trim() ? r.key.trim() : '';
      if (!key) continue;

      const sci = typeof r.scientificName === 'string' ? r.scientificName.trim() : undefined;
      const nameKo = typeof r.nameKo === 'string' ? r.nameKo.trim() : undefined;
      const nameEn = typeof r.nameEn === 'string' ? r.nameEn.trim() : undefined;
      let summaryKo = typeof r.summaryKo === 'string' ? r.summaryKo.trim() : undefined;
      let summaryEn = typeof r.summaryEn === 'string' ? r.summaryEn.trim() : undefined;
      let cautionKo = typeof r.cautionKo === 'string' ? r.cautionKo.trim() : undefined;
      let cautionEn = typeof r.cautionEn === 'string' ? r.cautionEn.trim() : undefined;

      // Highest-Risk Wins: block softening claims on TOXIC/CAUTION base DB species
      const baseMatch =
        (sci ? findLocalSpeciesMatch(sci) : null) ||
        (nameKo ? findLocalSpeciesMatch(nameKo) : null) ||
        (nameEn ? findLocalSpeciesMatch(nameEn) : null);

      if (baseMatch && (baseMatch.safetyLevel === 'TOXIC' || baseMatch.safetyLevel === 'CAUTION')) {
        const hasSoftening =
          containsSofteningClaim(summaryKo || '') ||
          containsSofteningClaim(summaryEn || '') ||
          containsSofteningClaim(cautionKo || '') ||
          containsSofteningClaim(cautionEn || '');
        if (hasSoftening) {
          safetyBlockedCount += 1;
          recordRuntimeSafetyConflictBlock(baseMatch.scientificName || baseMatch.nameKo);
          if (containsSofteningClaim(summaryKo || '')) summaryKo = undefined;
          if (containsSofteningClaim(summaryEn || '')) summaryEn = undefined;
          if (containsSofteningClaim(cautionKo || '')) cautionKo = baseMatch.distinguishKo || undefined;
          if (containsSofteningClaim(cautionEn || '')) cautionEn = baseMatch.distinguishEn || undefined;
        }
      }

      const matchNames = Array.isArray(r.matchNames)
        ? r.matchNames.filter((m: unknown): m is string => typeof m === 'string' && m.trim().length > 0)
        : [];
      const updatedAt =
        typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : Date.now();

      const candidate: UserSpeciesOverride = {
        key,
        scientificName: sci,
        matchNames,
        nameKo,
        nameEn,
        summaryKo,
        summaryEn,
        cautionKo,
        cautionEn,
        updatedAt,
      };

      const existing = map.get(key);
      if (existing) {
        mergedCount += 1;
        const newer = candidate.updatedAt >= existing.updatedAt ? candidate : existing;
        const older = candidate.updatedAt >= existing.updatedAt ? existing : candidate;
        map.set(key, {
          ...older,
          ...newer,
          matchNames: Array.from(new Set([...(older.matchNames || []), ...(newer.matchNames || [])])),
        });
      } else {
        addedCount += 1;
        map.set(key, candidate);
      }
    }

    const nextOverrides = Array.from(map.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 300);
    safeSetItem(USER_OVERRIDES_KEY, JSON.stringify(nextOverrides));
  }

  // 3. Merge `gbifCache`
  if (hasGbifObject) {
    const existingMap = readRawGbifCache();
    const incomingMap = obj.gbifCache as Record<string, any>;

    for (const [k, rawVal] of Object.entries(incomingMap)) {
      if (
        !rawVal ||
        typeof rawVal !== 'object' ||
        Array.isArray(rawVal) ||
        typeof rawVal.scientificName !== 'string' ||
        !rawVal.scientificName.trim() ||
        typeof rawVal.cachedAt !== 'number'
      ) {
        continue;
      }
      const existing = existingMap[k];
      if (existing) {
        mergedCount += 1;
        if (rawVal.cachedAt >= (existing.cachedAt || 0)) {
          existingMap[k] = rawVal as GbifTaxonomyMatch;
        }
      } else {
        addedCount += 1;
        existingMap[k] = rawVal as GbifTaxonomyMatch;
      }
    }

    const sortedEntries = Object.entries(existingMap)
      .sort((a, b) => (b[1]?.cachedAt || 0) - (a[1]?.cachedAt || 0))
      .slice(0, MAX_MERGED_GBIF_ENTRIES);
    const nextMap: Record<string, GbifTaxonomyMatch> = {};
    for (const [k, v] of sortedEntries) {
      nextMap[k] = v;
    }
    safeSetItem(GBIF_CACHE_STORAGE_KEY, JSON.stringify(nextMap));
  }

  // 4. Merge `fieldNotes` (`sanyachae_field_notes`)
  if (hasFieldNotesArray) {
    const existingNotes = getAllFieldNotes();
    const noteMap = new Map<string, FieldNoteEntry>();
    for (const n of existingNotes) {
      noteMap.set(n.id, n);
    }

    for (const rawNote of obj.fieldNotes as unknown[]) {
      if (!rawNote || typeof rawNote !== 'object' || Array.isArray(rawNote)) continue;
      const r = rawNote as Record<string, any>;
      const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
      const speciesKey = typeof r.speciesKey === 'string' ? r.speciesKey.trim() : '';
      const speciesName = typeof r.speciesName === 'string' ? r.speciesName.trim() : '';
      if (!id || (!speciesKey && !speciesName)) continue;

      const validSeason =
        r.season === 'spring' || r.season === 'summer' || r.season === 'autumn' || r.season === 'winter'
          ? r.season
          : 'spring';
      const validHabitat =
        r.habitat === 'shade' || r.habitat === 'sun' || r.habitat === 'valley' || r.habitat === 'ridge'
          ? r.habitat
          : 'shade';

      const candidate: FieldNoteEntry = {
        id,
        speciesKey: speciesKey || speciesName,
        speciesName: speciesName || speciesKey,
        scientificName: typeof r.scientificName === 'string' ? r.scientificName.trim() : undefined,
        date: typeof r.date === 'string' && r.date.trim() ? r.date.trim() : new Date().toISOString().slice(0, 10),
        season: validSeason,
        habitat: validHabitat,
        memo: typeof r.memo === 'string' ? r.memo.trim() : '',
        updatedAt: typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : Date.now(),
      };

      const prev = noteMap.get(id);
      if (prev) {
        mergedCount += 1;
        if (candidate.updatedAt >= (prev.updatedAt || 0)) {
          noteMap.set(id, candidate);
        }
      } else {
        addedCount += 1;
        noteMap.set(id, candidate);
      }
    }

    const nextNotes = Array.from(noteMap.values())
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 500);
    safeSetItem(FIELD_NOTES_STORAGE_KEY, JSON.stringify(nextNotes));
  }

  // Run integrity audit to keep Constellation status metrics synchronized
  runConstellationIntegrityCheck();

  return {
    ok: true,
    addedCount,
    mergedCount,
    safetyBlockedCount,
  };
}

/**
 * Measures approximate localStorage usage (KB) and counts total & >90d stale `gbifCache` items.
 */
export function getOfflineCacheLifecycleStats(): OfflineCacheLifecycleStats {
  let totalBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) || '';
      totalBytes += (key.length + val.length) * 2;
    }
  } catch {
    totalBytes = 0;
  }

  const gbifMap = readRawGbifCache();
  const entries = Object.values(gbifMap);
  const now = Date.now();
  const gbifStaleCount = entries.filter(
    (item) =>
      !item ||
      typeof item.cachedAt !== 'number' ||
      !Number.isFinite(item.cachedAt) ||
      now - item.cachedAt > STALE_GBIF_CACHE_MS
  ).length;

  return {
    storageUsedKb: Math.max(0, Math.round(totalBytes / 1024)),
    gbifTotalCount: entries.length,
    gbifStaleCount,
  };
}

/**
 * Safely deletes ONLY `gbifCache` entries older than 90 days.
 * Never touches `userSpeciesDb` or `userOverrides`.
 */
export function pruneStaleGbifCache(): PruneStaleCacheResult {
  const gbifMap = readRawGbifCache();
  const now = Date.now();
  const nextMap: Record<string, GbifTaxonomyMatch> = {};
  let removedCount = 0;

  for (const [k, item] of Object.entries(gbifMap)) {
    const isStale =
      !item ||
      typeof item.cachedAt !== 'number' ||
      !Number.isFinite(item.cachedAt) ||
      now - item.cachedAt > STALE_GBIF_CACHE_MS;
    if (isStale) {
      removedCount += 1;
    } else {
      nextMap[k] = item;
    }
  }

  if (removedCount > 0) {
    safeSetItem(GBIF_CACHE_STORAGE_KEY, JSON.stringify(nextMap));
    runConstellationIntegrityCheck();
  }

  return {
    removedCount,
    remainingCount: Object.keys(nextMap).length,
  };
}

/**
 * Builds a concise plain-text system diagnostic summary for troubleshooting.
 * STRICT SECURITY RULE: Never includes raw API keys — only boolean configured/unset status.
 */
export function buildSystemDiagnosticReport(params: {
  locale: 'ko' | 'en';
  isOnline: boolean;
  pendingQueueCount: number;
}): string {
  const en = params.locale === 'en';
  const speciesCount = getUserSpeciesDb().length;
  const overrideCount = getUserOverrides().length;
  const cacheStats = getOfflineCacheLifecycleStats();
  const constellation = getConstellationStatus();
  const hasGeminiKey = Boolean(getStoredGeminiApiKey());
  const hasPlantNetKey = Boolean(getStoredPlantNetApiKey());
  const checkedAt = formatConstellationCheckTime(constellation.lastCheckedAt, params.locale);

  if (en) {
    return [
      '[Sanyachae AI · System Diagnostic Report]',
      `Version: ${BACKUP_APP_VERSION_EN}`,
      `Language: en | Network: ${params.isOnline ? 'Online' : 'Offline'}`,
      `SW Cache Key: ${CURRENT_SW_CACHE_KEY}`,
      `API Keys: Gemini=${hasGeminiKey ? 'Set' : 'Not set'}, Pl@ntNet=${hasPlantNetKey ? 'Set' : 'Not set'}`,
      `Local Data: userSpeciesDb=${speciesCount}, userOverrides=${overrideCount}, gbifCache=${cacheStats.gbifTotalCount} (>90d: ${cacheStats.gbifStaleCount}), pendingQueue=${params.pendingQueueCount}`,
      `Storage Usage: ${cacheStats.storageUsedKb} KB`,
      `Constellation Integrity: blocked=${constellation.conflictBlockedCount}, deduped=${constellation.dedupedCount}, repaired=${constellation.repairedCount}, cacheFlags=${constellation.cacheAnomalyCount}, lastChecked=${checkedAt}`,
    ].join('\n');
  }

  return [
    '[산야채 AI · 시스템 진단 리포트]',
    `앱 버전: ${BACKUP_APP_VERSION}`,
    `언어: ko | 네트워크: ${params.isOnline ? '온라인' : '오프라인'}`,
    `SW 캐시 키: ${CURRENT_SW_CACHE_KEY}`,
    `API 키 설정: Gemini=${hasGeminiKey ? '설정됨' : '미설정'}, Pl@ntNet=${hasPlantNetKey ? '설정됨' : '미설정'}`,
    `로컬 데이터: userSpeciesDb=${speciesCount}건, userOverrides=${overrideCount}건, gbifCache=${cacheStats.gbifTotalCount}건(90일 초과 ${cacheStats.gbifStaleCount}건), 대기열=${params.pendingQueueCount}건`,
    `로컬 저장소 사용량: ${cacheStats.storageUsedKb} KB`,
    `성좌 무결성 점검: 충돌차단=${constellation.conflictBlockedCount}건, 중복정리=${constellation.dedupedCount}건, 복구=${constellation.repairedCount}건, 캐시이상=${constellation.cacheAnomalyCount}건, 마지막점검=${checkedAt}`,
  ].join('\n');
}
