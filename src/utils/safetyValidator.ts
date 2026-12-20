/**
 * Constellation Phase 1: Safety Conflict Auto-Block Engine & Self-Integrity Audit
 *
 * 1. Highest-Risk Wins Rule:
 *    TOXIC (독초/맹독) > CAUTION (주의/조건부) > EDIBLE (식용) > UNCERTAIN (판별 유보)
 *    Whenever `userSpeciesDb`, `userOverrides`, or any external result matches a species
 *    in the built-in `speciesDb.ts` (by scientific name first, then common name),
 *    any attempt to downgrade a TOXIC or CAUTION base entry to a lower risk level
 *    is automatically blocked and the base DB's toxicity grade & warning are enforced.
 *
 * 2. Self-Integrity Audit:
 *    - Deduplicates `userSpeciesDb` by normalized scientificName / name (keeping newest valid entry)
 *    - Quarantines / repairs missing required fields or corrupted JSON entries
 *    - Scans `sanyachae_search_cache_v1` for abnormal locale-mixed or stale (>30d) entries
 *    - Persists audit metrics for the SlideDrawer Constellation status card
 */

import { findLocalSpeciesMatch, type LocalSpeciesEntry } from '../data/speciesDb.ts';
import {
  USER_SPECIES_DB_KEY,
  USER_OVERRIDES_KEY,
  normalizeSpeciesLookupKey,
  type UserSpeciesEntry,
  type UserSpeciesOverride,
} from './userSpeciesDb.ts';
import { GBIF_CACHE_STORAGE_KEY, getGbifCacheCount } from './gbifClient.ts';

const CONSTELLATION_STATUS_KEY = 'sanyachae_constellation_status_v1';
const QUARANTINE_STORAGE_KEY = 'sanyachae_integrity_quarantine_v1';
const SEARCH_CACHE_KEY = 'sanyachae_search_cache_v1';
const STALE_CACHE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const KOREAN_CHAR_REGEX = /[가-힣]/;

export type SafetyGrade = 'EDIBLE' | 'CAUTION' | 'TOXIC';

export interface ConstellationStatusReport {
  conflictBlockedCount: number;
  dedupedCount: number;
  repairedCount: number;
  cacheAnomalyCount: number;
  gbifCacheCount: number;
  lastCheckedAt: number | null;
}

const DEFAULT_STATUS: ConstellationStatusReport = {
  conflictBlockedCount: 0,
  dedupedCount: 0,
  repairedCount: 0,
  cacheAnomalyCount: 0,
  gbifCacheCount: 0,
  lastCheckedAt: null,
};

export function getSafetyRiskRank(level: string | null | undefined): number {
  const norm = String(level || '').trim().toUpperCase();
  if (norm === 'TOXIC') return 4;
  if (norm === 'CAUTION') return 3;
  if (norm === 'EDIBLE') return 2;
  return 1; // UNCERTAIN / unknown
}

export function getConstellationStatus(): ConstellationStatusReport {
  try {
    const raw = localStorage.getItem(CONSTELLATION_STATUS_KEY);
    if (!raw) return { ...DEFAULT_STATUS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_STATUS };
    return {
      conflictBlockedCount: Number.isFinite(Number(parsed.conflictBlockedCount))
        ? Math.max(0, Number(parsed.conflictBlockedCount))
        : 0,
      dedupedCount: Number.isFinite(Number(parsed.dedupedCount))
        ? Math.max(0, Number(parsed.dedupedCount))
        : 0,
      repairedCount: Number.isFinite(Number(parsed.repairedCount))
        ? Math.max(0, Number(parsed.repairedCount))
        : 0,
      cacheAnomalyCount: Number.isFinite(Number(parsed.cacheAnomalyCount))
        ? Math.max(0, Number(parsed.cacheAnomalyCount))
        : 0,
      gbifCacheCount: Number.isFinite(Number(parsed.gbifCacheCount))
        ? Math.max(0, Number(parsed.gbifCacheCount))
        : getGbifCacheCount(),
      lastCheckedAt:
        typeof parsed.lastCheckedAt === 'number' && Number.isFinite(parsed.lastCheckedAt)
          ? parsed.lastCheckedAt
          : null,
    };
  } catch {
    return { ...DEFAULT_STATUS };
  }
}

function saveConstellationStatus(report: ConstellationStatusReport): void {
  try {
    localStorage.setItem(CONSTELLATION_STATUS_KEY, JSON.stringify(report));
  } catch {
    // ignore storage quota errors
  }
}

const recordedRuntimeConflictKeys = new Set<string>();

export function recordRuntimeSafetyConflictBlock(conflictKey: string): void {
  const norm = normalizeSpeciesLookupKey(conflictKey);
  if (!norm || recordedRuntimeConflictKeys.has(norm)) return;
  recordedRuntimeConflictKeys.add(norm);
  const current = getConstellationStatus();
  saveConstellationStatus({
    ...current,
    conflictBlockedCount: current.conflictBlockedCount + 1,
  });
}

function buildBaseDbWarningText(base: LocalSpeciesEntry, locale: 'ko' | 'en'): string {
  const en = locale === 'en';
  const lookalike = en ? base.lookalikeEn || base.lookalikeKo : base.lookalikeKo;
  const distinguish = en ? base.distinguishEn || base.distinguishKo : base.distinguishKo;
  if (base.safetyLevel === 'TOXIC') {
    return en
      ? `TOXIC SPECIES (${base.nameEn || base.scientificName}) — ${distinguish || `Often confused with ${lookalike}.`} Do not consume.`
      : `맹독성 주의 (${base.nameKo}) — ${distinguish || `${lookalike} 등과 혼동 주의.`} 절대 섭취하지 마세요.`;
  }
  return en
    ? `CAUTION (${base.nameEn || base.scientificName}) — ${distinguish || `Verify against ${lookalike}.`}`
    : `주의 필요 (${base.nameKo}) — ${distinguish || `${lookalike} 등과 구분을 재확인하세요.`}`;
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

export interface SafetyConflictValidationOutcome<T> {
  result: T;
  conflictBlocked: boolean;
  enforcedBaseEntry: LocalSpeciesEntry | null;
}

/**
 * Enforces the Highest-Risk Wins rule against the built-in `speciesDb.ts`.
 * Checks scientific name first, then common name.
 */
export function validateAndEnforceSafetyGuard<T extends Record<string, any>>(
  candidate: T,
  locale: 'ko' | 'en',
  options?: {
    hasUserOverride?: boolean;
    overrideCautionText?: string;
    overrideSummaryText?: string;
    recordCount?: boolean;
  }
): SafetyConflictValidationOutcome<T> {
  if (!candidate || typeof candidate !== 'object') {
    return { result: candidate, conflictBlocked: false, enforcedBaseEntry: null };
  }

  const baseMatch =
    (candidate.scientific_name ? findLocalSpeciesMatch(String(candidate.scientific_name)) : null) ||
    (candidate.name ? findLocalSpeciesMatch(String(candidate.name)) : null);

  if (!baseMatch) {
    return { result: candidate, conflictBlocked: false, enforcedBaseEntry: null };
  }

  const baseRank = getSafetyRiskRank(baseMatch.safetyLevel);
  const candidateRank = getSafetyRiskRank(candidate.status);
  const isBaseRisky = baseMatch.safetyLevel === 'TOXIC' || baseMatch.safetyLevel === 'CAUTION';

  const statusDowngraded = isBaseRisky && candidateRank < baseRank;
  const overrideSoftensRiskyBase =
    isBaseRisky &&
    Boolean(options?.hasUserOverride) &&
    (containsSofteningClaim(options?.overrideSummaryText || '') ||
      containsSofteningClaim(options?.overrideCautionText || ''));

  const conflictBlocked = statusDowngraded || overrideSoftensRiskyBase;

  if (!conflictBlocked) {
    return { result: candidate, conflictBlocked: false, enforcedBaseEntry: baseMatch };
  }

  if (options?.recordCount !== false) {
    recordRuntimeSafetyConflictBlock(baseMatch.scientificName || baseMatch.nameKo);
  }

  const enforcedWarning = buildBaseDbWarningText(baseMatch, locale);
  const existingWarning =
    typeof candidate.similar_toxic_warning === 'string' ? candidate.similar_toxic_warning.trim() : '';
  const mergedWarning =
    existingWarning && !containsSofteningClaim(existingWarning) && existingWarning !== enforcedWarning
      ? `${enforcedWarning} / ${existingWarning}`
      : enforcedWarning;

  const enforcedResult: T = {
    ...candidate,
    status: baseMatch.safetyLevel,
    similar_toxic_warning: mergedWarning,
    similar_toxic_name:
      candidate.similar_toxic_name ||
      (locale === 'en' ? baseMatch.lookalikeEn || baseMatch.lookalikeKo : baseMatch.lookalikeKo) ||
      null,
    // Enforce Safety Lock: remove recipe and prep_tip whenever base DB enforces TOXIC/CAUTION
    recipe: undefined,
    prep_tip: null,
    preparation: {
      ...(candidate.preparation || {
        summary: '-',
        boiling_time_seconds: 0,
        soaking_time_minutes: 0,
        warnings: '',
      }),
      warnings: enforcedWarning,
    },
  };

  return {
    result: enforcedResult,
    conflictBlocked: true,
    enforcedBaseEntry: baseMatch,
  };
}

/**
 * Checks a single `UserSpeciesEntry` against `speciesDb.ts` before saving to `userSpeciesDb`.
 * Guarantees that saved offline entries never store a lower risk grade than the base DB.
 */
export function enforceSafetyOnUserSpeciesEntry(entry: UserSpeciesEntry): {
  entry: UserSpeciesEntry;
  conflictBlocked: boolean;
} {
  const baseMatch =
    (entry.scientificName ? findLocalSpeciesMatch(entry.scientificName) : null) ||
    (entry.nameKo ? findLocalSpeciesMatch(entry.nameKo) : null) ||
    (entry.nameEn ? findLocalSpeciesMatch(entry.nameEn) : null);

  if (!baseMatch) {
    return { entry, conflictBlocked: false };
  }

  const isBaseRisky = baseMatch.safetyLevel === 'TOXIC' || baseMatch.safetyLevel === 'CAUTION';
  if (!isBaseRisky) {
    return { entry, conflictBlocked: false };
  }

  if (getSafetyRiskRank(entry.safetyLevel) < getSafetyRiskRank(baseMatch.safetyLevel)) {
    return {
      conflictBlocked: true,
      entry: {
        ...entry,
        safetyLevel: baseMatch.safetyLevel,
        distinguishKo: baseMatch.distinguishKo || entry.distinguishKo,
        distinguishEn: baseMatch.distinguishEn || entry.distinguishEn,
        lookalikeKo: baseMatch.lookalikeKo || entry.lookalikeKo,
        lookalikeEn: baseMatch.lookalikeEn || entry.lookalikeEn,
      },
    };
  }

  return { entry, conflictBlocked: false };
}

function appendQuarantineItem(sourceKey: string, rawItem: unknown, reason: string): void {
  try {
    const raw = localStorage.getItem(QUARANTINE_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    safeList.unshift({
      sourceKey,
      reason,
      quarantinedAt: Date.now(),
      rawItem,
    });
    localStorage.setItem(QUARANTINE_STORAGE_KEY, JSON.stringify(safeList.slice(0, 30)));
  } catch {
    // ignore
  }
}

/**
 * Runs a full self-integrity audit across `userSpeciesDb`, `userOverrides`,
 * and `sanyachae_search_cache_v1`. Safe to call on app startup and on-demand.
 */
export function runConstellationIntegrityCheck(): ConstellationStatusReport {
  const prevStatus = getConstellationStatus();
  let dedupedCount = 0;
  let repairedCount = 0;
  let auditConflictBlocked = 0;
  let cacheAnomalyCount = 0;

  // 1. Audit & repair `userSpeciesDb`
  try {
    const raw = localStorage.getItem(USER_SPECIES_DB_KEY);
    if (raw) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        appendQuarantineItem(USER_SPECIES_DB_KEY, raw.slice(0, 500), 'corrupted_json');
        localStorage.setItem(USER_SPECIES_DB_KEY, '[]');
        repairedCount += 1;
        parsed = [];
      }

      if (Array.isArray(parsed)) {
        const validMap = new Map<string, UserSpeciesEntry>();
        let mutated = false;

        for (const item of parsed) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            appendQuarantineItem(USER_SPECIES_DB_KEY, item, 'invalid_entry_type');
            repairedCount += 1;
            mutated = true;
            continue;
          }

          const rawObj = item as Record<string, any>;
          const sci = typeof rawObj.scientificName === 'string' ? rawObj.scientificName.trim() : '';
          const nameKo = typeof rawObj.nameKo === 'string' ? rawObj.nameKo.trim() : '';
          const nameEn = typeof rawObj.nameEn === 'string' ? rawObj.nameEn.trim() : '';

          // Drop completely unidentifiable orphan entries to quarantine
          if (!sci && !nameKo && !nameEn) {
            appendQuarantineItem(USER_SPECIES_DB_KEY, rawObj, 'missing_identity_fields');
            repairedCount += 1;
            mutated = true;
            continue;
          }

          const rawLevel = String(rawObj.safetyLevel || '').trim().toUpperCase();
          const validLevel =
            rawLevel === 'EDIBLE' || rawLevel === 'CAUTION' || rawLevel === 'TOXIC';
          const safetyLevel: SafetyGrade = validLevel ? (rawLevel as SafetyGrade) : 'CAUTION';
          if (!validLevel || !nameKo || !nameEn) {
            repairedCount += 1;
            mutated = true;
          }

          let cleaned: UserSpeciesEntry = {
            id:
              typeof rawObj.id === 'string' && rawObj.id.trim()
                ? rawObj.id.trim()
                : `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            scientificName: sci,
            nameKo: nameKo || nameEn || sci,
            nameEn: nameEn || sci || nameKo,
            category:
              typeof rawObj.category === 'string' && rawObj.category.trim()
                ? rawObj.category.trim()
                : '산야채·버섯',
            safetyLevel,
            summaryKo: typeof rawObj.summaryKo === 'string' ? rawObj.summaryKo.trim() : '',
            summaryEn: typeof rawObj.summaryEn === 'string' ? rawObj.summaryEn.trim() : '',
            distinguishKo:
              typeof rawObj.distinguishKo === 'string' ? rawObj.distinguishKo.trim() : '',
            distinguishEn:
              typeof rawObj.distinguishEn === 'string' ? rawObj.distinguishEn.trim() : '',
            lookalikeKo: typeof rawObj.lookalikeKo === 'string' ? rawObj.lookalikeKo.trim() : '',
            lookalikeEn: typeof rawObj.lookalikeEn === 'string' ? rawObj.lookalikeEn.trim() : '',
            imageUrl: typeof rawObj.imageUrl === 'string' ? rawObj.imageUrl : null,
            imageCredit: typeof rawObj.imageCredit === 'string' ? rawObj.imageCredit : null,
            savedAt:
              typeof rawObj.savedAt === 'number' && Number.isFinite(rawObj.savedAt)
                ? rawObj.savedAt
                : Date.now(),
            source:
              rawObj.source === 'public_wiki' ||
              rawObj.source === 'wikimedia_commons' ||
              rawObj.source === 'ai_scan' ||
              rawObj.source === 'user_manual'
                ? rawObj.source
                : 'ai_scan',
          };

          // Highest-Risk Wins enforcement against base DB
          const guarded = enforceSafetyOnUserSpeciesEntry(cleaned);
          if (guarded.conflictBlocked) {
            auditConflictBlocked += 1;
            mutated = true;
          }
          cleaned = guarded.entry;

          const dedupKey = sci
            ? `sci:${normalizeSpeciesLookupKey(sci)}`
            : `name:${normalizeSpeciesLookupKey(cleaned.nameKo || cleaned.nameEn)}`;

          const existing = validMap.get(dedupKey);
          if (existing) {
            dedupedCount += 1;
            mutated = true;
            // Keep newer entry while preserving the higher risk grade and non-empty fields
            const newer = cleaned.savedAt >= existing.savedAt ? cleaned : existing;
            const older = cleaned.savedAt >= existing.savedAt ? existing : cleaned;
            const highestLevel: SafetyGrade =
              getSafetyRiskRank(newer.safetyLevel) >= getSafetyRiskRank(older.safetyLevel)
                ? newer.safetyLevel
                : older.safetyLevel;
            validMap.set(dedupKey, {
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
            validMap.set(dedupKey, cleaned);
          }
        }

        if (mutated) {
          const nextEntries = Array.from(validMap.values()).sort((a, b) => b.savedAt - a.savedAt);
          localStorage.setItem(USER_SPECIES_DB_KEY, JSON.stringify(nextEntries));
        }
      }
    }
  } catch {
    // ignore unexpected storage errors
  }

  // 2. Audit & deduplicate `userOverrides`
  try {
    const raw = localStorage.getItem(USER_OVERRIDES_KEY);
    if (raw) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        appendQuarantineItem(USER_OVERRIDES_KEY, raw.slice(0, 500), 'corrupted_json');
        localStorage.setItem(USER_OVERRIDES_KEY, '[]');
        repairedCount += 1;
        parsed = [];
      }

      if (Array.isArray(parsed)) {
        const overrideMap = new Map<string, UserSpeciesOverride>();
        let mutated = false;

        for (const item of parsed) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            appendQuarantineItem(USER_OVERRIDES_KEY, item, 'invalid_override_entry');
            repairedCount += 1;
            mutated = true;
            continue;
          }
          const o = item as UserSpeciesOverride;
          const key = typeof o.key === 'string' && o.key.trim() ? o.key.trim() : '';
          if (!key) {
            repairedCount += 1;
            mutated = true;
            continue;
          }

          // Check if override text tries to soften a base DB toxic/caution species
          const baseMatch =
            (o.scientificName ? findLocalSpeciesMatch(o.scientificName) : null) ||
            (o.nameKo ? findLocalSpeciesMatch(o.nameKo) : null) ||
            (o.nameEn ? findLocalSpeciesMatch(o.nameEn) : null);
          if (
            baseMatch &&
            (baseMatch.safetyLevel === 'TOXIC' || baseMatch.safetyLevel === 'CAUTION') &&
            (containsSofteningClaim(o.summaryKo || '') ||
              containsSofteningClaim(o.summaryEn || '') ||
              containsSofteningClaim(o.cautionKo || '') ||
              containsSofteningClaim(o.cautionEn || ''))
          ) {
            auditConflictBlocked += 1;
          }

          const existing = overrideMap.get(key);
          if (existing) {
            dedupedCount += 1;
            mutated = true;
            const newer = (o.updatedAt || 0) >= (existing.updatedAt || 0) ? o : existing;
            overrideMap.set(key, newer);
          } else {
            overrideMap.set(key, o);
          }
        }

        if (mutated) {
          const nextOverrides = Array.from(overrideMap.values()).sort(
            (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
          );
          localStorage.setItem(USER_OVERRIDES_KEY, JSON.stringify(nextOverrides));
        }
      }
    }
  } catch {
    // ignore
  }

  // 3. Audit `sanyachae_search_cache_v1` for locale mixing or stale (>30d) items
  try {
    const rawCache = localStorage.getItem(SEARCH_CACHE_KEY);
    if (rawCache) {
      let parsedCache: unknown;
      try {
        parsedCache = JSON.parse(rawCache);
      } catch {
        cacheAnomalyCount += 1;
        parsedCache = [];
      }
      if (Array.isArray(parsedCache)) {
        const now = Date.now();
        for (const entry of parsedCache) {
          if (!entry || typeof entry !== 'object') {
            cacheAnomalyCount += 1;
            continue;
          }
          const e = entry as { key?: string; cachedAt?: number; data?: Record<string, any> };
          const isStale =
            typeof e.cachedAt === 'number' && Number.isFinite(e.cachedAt)
              ? now - e.cachedAt > STALE_CACHE_MS
              : true;
          const isLocaleMixed =
            typeof e.key === 'string' &&
            e.key.startsWith('en:') &&
            (KOREAN_CHAR_REGEX.test(String(e.data?.name || '')) ||
              KOREAN_CHAR_REGEX.test(String(e.data?.basis || '')));
          if (isStale || isLocaleMixed) {
            cacheAnomalyCount += 1;
          }
        }
      }
    }
  } catch {
    // ignore
  }

  // 4. Audit & clean `gbifCache`
  let gbifCacheCount = 0;
  try {
    const rawGbif = localStorage.getItem(GBIF_CACHE_STORAGE_KEY);
    if (rawGbif) {
      let parsedGbif: unknown;
      try {
        parsedGbif = JSON.parse(rawGbif);
      } catch {
        appendQuarantineItem(GBIF_CACHE_STORAGE_KEY, rawGbif.slice(0, 500), 'corrupted_json');
        localStorage.setItem(GBIF_CACHE_STORAGE_KEY, '{}');
        repairedCount += 1;
        parsedGbif = {};
      }

      if (parsedGbif && typeof parsedGbif === 'object' && !Array.isArray(parsedGbif)) {
        const cleanMap: Record<string, any> = {};
        let mutated = false;
        for (const [k, val] of Object.entries(parsedGbif as Record<string, any>)) {
          if (
            !val ||
            typeof val !== 'object' ||
            Array.isArray(val) ||
            typeof val.scientificName !== 'string' ||
            !val.scientificName.trim() ||
            typeof val.cachedAt !== 'number'
          ) {
            repairedCount += 1;
            mutated = true;
            continue;
          }
          cleanMap[k] = val;
        }
        gbifCacheCount = Object.keys(cleanMap).length;
        if (mutated) {
          localStorage.setItem(GBIF_CACHE_STORAGE_KEY, JSON.stringify(cleanMap));
        }
      } else if (parsedGbif !== null) {
        appendQuarantineItem(GBIF_CACHE_STORAGE_KEY, parsedGbif, 'invalid_gbif_cache_shape');
        localStorage.setItem(GBIF_CACHE_STORAGE_KEY, '{}');
        repairedCount += 1;
      }
    }
  } catch {
    // ignore
  }

  const nextReport: ConstellationStatusReport = {
    conflictBlockedCount: Math.max(prevStatus.conflictBlockedCount, auditConflictBlocked),
    dedupedCount: prevStatus.dedupedCount + dedupedCount,
    repairedCount: prevStatus.repairedCount + repairedCount,
    cacheAnomalyCount,
    gbifCacheCount,
    lastCheckedAt: Date.now(),
  };

  saveConstellationStatus(nextReport);
  return nextReport;
}

export function formatConstellationCheckTime(
  ts: number | null,
  locale: 'ko' | 'en'
): string {
  if (!ts) return locale === 'en' ? 'Not checked' : '점검 전';
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  } catch {
    return locale === 'en' ? 'Checked' : '점검됨';
  }
}
