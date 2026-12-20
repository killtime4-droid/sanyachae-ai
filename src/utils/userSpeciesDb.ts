/**
 * Self-Accumulating Offline User Species DB & Accuracy Feedback / Override Loop
 *
 * Storage keys (localStorage):
 * - `userSpeciesDb`: Newly discovered species saved by the user for offline reuse
 * - `userOverrides`: User-edited name/summary/caution overrides (highest lookup priority)
 * - `userAccuracyFeedback`: Lightweight accuracy feedback ratings (accurate / needs_info / edited)
 */

export const USER_SPECIES_DB_KEY = 'userSpeciesDb';
export const USER_OVERRIDES_KEY = 'userOverrides';
export const USER_FEEDBACK_KEY = 'userAccuracyFeedback';

export type UserSpeciesSource = 'public_wiki' | 'wikimedia_commons' | 'ai_scan' | 'user_manual';
export type AccuracyFeedbackRating = 'accurate' | 'needs_info' | 'edited';

export interface UserSpeciesEntry {
  id: string;
  scientificName: string;
  nameKo: string;
  nameEn: string;
  category: string;
  safetyLevel: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  summaryKo: string;
  summaryEn: string;
  distinguishKo: string;
  distinguishEn: string;
  lookalikeKo: string;
  lookalikeEn: string;
  imageUrl?: string | null;
  imageCredit?: string | null;
  savedAt: number;
  source: UserSpeciesSource;
}

export interface UserSpeciesOverride {
  key: string;
  scientificName?: string;
  matchNames: string[];
  nameKo?: string;
  nameEn?: string;
  summaryKo?: string;
  summaryEn?: string;
  cautionKo?: string;
  cautionEn?: string;
  updatedAt: number;
}

export interface UserAccuracyFeedbackEntry {
  key: string;
  scientificName?: string;
  name?: string;
  rating: AccuracyFeedbackRating;
  updatedAt: number;
}

export function normalizeSpeciesLookupKey(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9가-힣]/g, '');
}

export function buildSpeciesIdentityKey(scientificName?: string | null, name?: string | null): string {
  const sci = normalizeSpeciesLookupKey(scientificName || '');
  if (sci) return `sci:${sci}`;
  const nm = normalizeSpeciesLookupKey(name || '');
  return nm ? `name:${nm}` : '';
}

function safeReadArray<T>(storageKey: string): T[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function safeWriteArray<T>(storageKey: string, items: T[]): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

// ============================================================
// 1. User Species DB (`userSpeciesDb`)
// ============================================================

export function getUserSpeciesDb(): UserSpeciesEntry[] {
  return safeReadArray<UserSpeciesEntry>(USER_SPECIES_DB_KEY);
}

export function findUserSpeciesMatch(query: string): UserSpeciesEntry | null {
  const norm = normalizeSpeciesLookupKey(query);
  if (!norm) return null;
  const entries = getUserSpeciesDb();

  // 1st: exact scientific name match
  const exactSci = entries.find(
    (e) => e.scientificName && normalizeSpeciesLookupKey(e.scientificName) === norm
  );
  if (exactSci) return exactSci;

  // 2nd: exact ko / en common name match
  const exactName = entries.find(
    (e) =>
      normalizeSpeciesLookupKey(e.nameKo) === norm ||
      normalizeSpeciesLookupKey(e.nameEn) === norm
  );
  if (exactName) return exactName;

  // 3rd: partial match (min 2 chars to avoid accidental hits)
  if (norm.length >= 2) {
    const partial = entries.find((e) => {
      const sci = normalizeSpeciesLookupKey(e.scientificName);
      const ko = normalizeSpeciesLookupKey(e.nameKo);
      const en = normalizeSpeciesLookupKey(e.nameEn);
      return (
        (sci && (sci.includes(norm) || norm.includes(sci))) ||
        (ko && (ko.includes(norm) || norm.includes(ko))) ||
        (en && (en.includes(norm) || norm.includes(en)))
      );
    });
    if (partial) return partial;
  }

  return null;
}

export function isInUserSpeciesDb(scientificName?: string | null, name?: string | null): boolean {
  const sciKey = normalizeSpeciesLookupKey(scientificName || '');
  const nameKey = normalizeSpeciesLookupKey(name || '');
  if (!sciKey && !nameKey) return false;
  const entries = getUserSpeciesDb();
  return entries.some((e) => {
    const eSci = normalizeSpeciesLookupKey(e.scientificName);
    const eKo = normalizeSpeciesLookupKey(e.nameKo);
    const eEn = normalizeSpeciesLookupKey(e.nameEn);
    if (sciKey && eSci && sciKey === eSci) return true;
    if (nameKey && ((eKo && nameKey === eKo) || (eEn && nameKey === eEn))) return true;
    return false;
  });
}

export function saveToUserSpeciesDb(
  input: Omit<UserSpeciesEntry, 'id' | 'savedAt'>
): { saved: boolean; updated: boolean; entries: UserSpeciesEntry[] } {
  const entries = getUserSpeciesDb();
  const sciKey = normalizeSpeciesLookupKey(input.scientificName);
  const koKey = normalizeSpeciesLookupKey(input.nameKo);
  const enKey = normalizeSpeciesLookupKey(input.nameEn);

  const existingIndex = entries.findIndex((e) => {
    const eSci = normalizeSpeciesLookupKey(e.scientificName);
    const eKo = normalizeSpeciesLookupKey(e.nameKo);
    const eEn = normalizeSpeciesLookupKey(e.nameEn);
    if (sciKey && eSci && sciKey === eSci) return true;
    if (koKey && eKo && koKey === eKo) return true;
    if (enKey && eEn && enKey === eEn) return true;
    return false;
  });

  const now = Date.now();
  if (existingIndex !== -1) {
    const prev = entries[existingIndex];
    const merged: UserSpeciesEntry = {
      ...prev,
      scientificName: input.scientificName || prev.scientificName,
      nameKo: input.nameKo || prev.nameKo,
      nameEn: input.nameEn || prev.nameEn,
      category: input.category || prev.category,
      safetyLevel: input.safetyLevel || prev.safetyLevel,
      summaryKo: input.summaryKo || prev.summaryKo,
      summaryEn: input.summaryEn || prev.summaryEn,
      distinguishKo: input.distinguishKo || prev.distinguishKo,
      distinguishEn: input.distinguishEn || prev.distinguishEn,
      lookalikeKo: input.lookalikeKo || prev.lookalikeKo,
      lookalikeEn: input.lookalikeEn || prev.lookalikeEn,
      imageUrl: input.imageUrl || prev.imageUrl || null,
      imageCredit: input.imageCredit || prev.imageCredit || null,
      savedAt: now,
      source: input.source || prev.source,
    };
    const next = [merged, ...entries.filter((_, idx) => idx !== existingIndex)];
    const ok = safeWriteArray(USER_SPECIES_DB_KEY, next);
    return { saved: ok, updated: true, entries: next };
  }

  const newEntry: UserSpeciesEntry = {
    ...input,
    id: `usr_${now}_${Math.random().toString(36).slice(2, 6)}`,
    savedAt: now,
  };
  const next = [newEntry, ...entries].slice(0, 300);
  const ok = safeWriteArray(USER_SPECIES_DB_KEY, next);
  return { saved: ok, updated: false, entries: next };
}

// ============================================================
// 2. User Overrides (`userOverrides`) — Priority 1
// ============================================================

export function getUserOverrides(): UserSpeciesOverride[] {
  return safeReadArray<UserSpeciesOverride>(USER_OVERRIDES_KEY);
}

export function findUserOverrideMatch(
  scientificName?: string | null,
  name?: string | null
): UserSpeciesOverride | null {
  const sciNorm = normalizeSpeciesLookupKey(scientificName || '');
  const nameNorm = normalizeSpeciesLookupKey(name || '');
  if (!sciNorm && !nameNorm) return null;

  const overrides = getUserOverrides();

  // 1st: scientific name match
  if (sciNorm) {
    const bySci = overrides.find(
      (o) =>
        (o.scientificName && normalizeSpeciesLookupKey(o.scientificName) === sciNorm) ||
        o.key === `sci:${sciNorm}` ||
        o.matchNames.includes(sciNorm)
    );
    if (bySci) return bySci;
  }

  // 2nd: common name / alias match
  if (nameNorm) {
    const byName = overrides.find(
      (o) =>
        o.key === `name:${nameNorm}` ||
        o.matchNames.includes(nameNorm) ||
        (o.nameKo && normalizeSpeciesLookupKey(o.nameKo) === nameNorm) ||
        (o.nameEn && normalizeSpeciesLookupKey(o.nameEn) === nameNorm)
    );
    if (byName) return byName;
  }

  return null;
}

export function findUserOverrideByQuery(query: string): UserSpeciesOverride | null {
  const norm = normalizeSpeciesLookupKey(query);
  if (!norm) return null;
  const overrides = getUserOverrides();
  return (
    overrides.find(
      (o) =>
        (o.scientificName && normalizeSpeciesLookupKey(o.scientificName) === norm) ||
        o.matchNames.includes(norm) ||
        (o.nameKo && normalizeSpeciesLookupKey(o.nameKo) === norm) ||
        (o.nameEn && normalizeSpeciesLookupKey(o.nameEn) === norm)
    ) || null
  );
}

export function saveUserOverride(input: {
  scientificName?: string | null;
  originalName?: string | null;
  nameKo?: string;
  nameEn?: string;
  summaryKo?: string;
  summaryEn?: string;
  cautionKo?: string;
  cautionEn?: string;
}): UserSpeciesOverride[] {
  const overrides = getUserOverrides();
  const key =
    buildSpeciesIdentityKey(input.scientificName, input.originalName || input.nameKo || input.nameEn) ||
    `custom:${Date.now()}`;

  const rawAliases = [
    input.scientificName || '',
    input.originalName || '',
    input.nameKo || '',
    input.nameEn || '',
  ]
    .map((v) => normalizeSpeciesLookupKey(v))
    .filter(Boolean);

  const existingIndex = overrides.findIndex(
    (o) => o.key === key || rawAliases.some((a) => o.matchNames.includes(a))
  );

  const prev = existingIndex !== -1 ? overrides[existingIndex] : null;
  const matchNames = Array.from(new Set([...(prev?.matchNames || []), ...rawAliases]));

  const clean = (val?: string) => (typeof val === 'string' && val.trim() ? val.trim() : undefined);

  const nextItem: UserSpeciesOverride = {
    key: prev?.key || key,
    scientificName: clean(input.scientificName || undefined) || prev?.scientificName,
    matchNames,
    nameKo: clean(input.nameKo) ?? prev?.nameKo,
    nameEn: clean(input.nameEn) ?? prev?.nameEn,
    summaryKo: clean(input.summaryKo) ?? prev?.summaryKo,
    summaryEn: clean(input.summaryEn) ?? prev?.summaryEn,
    cautionKo: clean(input.cautionKo) ?? prev?.cautionKo,
    cautionEn: clean(input.cautionEn) ?? prev?.cautionEn,
    updatedAt: Date.now(),
  };

  const next =
    existingIndex !== -1
      ? [nextItem, ...overrides.filter((_, idx) => idx !== existingIndex)]
      : [nextItem, ...overrides].slice(0, 300);

  safeWriteArray(USER_OVERRIDES_KEY, next);
  return next;
}

export function applyUserOverrideToResult<T extends Record<string, any>>(
  result: T,
  locale: 'ko' | 'en',
  preMatchedOverride?: UserSpeciesOverride | null
): { result: T; appliedOverride: UserSpeciesOverride | null } {
  const override =
    preMatchedOverride !== undefined
      ? preMatchedOverride
      : findUserOverrideMatch(result?.scientific_name, result?.name);

  if (!override) {
    return { result, appliedOverride: null };
  }

  const en = locale === 'en';
  const nextName = en ? override.nameEn || result.name : override.nameKo || result.name;
  const nextBasis = en ? override.summaryEn || result.basis : override.summaryKo || result.basis;
  const nextCaution = en ? override.cautionEn : override.cautionKo;

  const merged: T = {
    ...result,
    name: nextName,
    basis: nextBasis,
    ...(nextCaution
      ? {
          similar_toxic_warning: nextCaution,
          preparation: {
            ...(result.preparation || {
              summary: '-',
              boiling_time_seconds: 0,
              soaking_time_minutes: 0,
              warnings: '',
            }),
            warnings: nextCaution,
          },
        }
      : {}),
  };

  return { result: merged, appliedOverride: override };
}

// ============================================================
// 3. Accuracy Feedback Log (`userAccuracyFeedback`)
// ============================================================

export function getAccuracyFeedbackList(): UserAccuracyFeedbackEntry[] {
  return safeReadArray<UserAccuracyFeedbackEntry>(USER_FEEDBACK_KEY);
}

export function recordAccuracyFeedback(input: {
  scientificName?: string | null;
  name?: string | null;
  rating: AccuracyFeedbackRating;
}): UserAccuracyFeedbackEntry[] {
  const key = buildSpeciesIdentityKey(input.scientificName, input.name);
  if (!key) return getAccuracyFeedbackList();
  const list = getAccuracyFeedbackList().filter((item) => item.key !== key);
  const next: UserAccuracyFeedbackEntry[] = [
    {
      key,
      scientificName: input.scientificName || undefined,
      name: input.name || undefined,
      rating: input.rating,
      updatedAt: Date.now(),
    },
    ...list,
  ].slice(0, 500);
  safeWriteArray(USER_FEEDBACK_KEY, next);
  return next;
}

export function getAccuracyFeedbackForSpecies(
  scientificName?: string | null,
  name?: string | null
): AccuracyFeedbackRating | null {
  const key = buildSpeciesIdentityKey(scientificName, name);
  if (!key) return null;
  const found = getAccuracyFeedbackList().find((item) => item.key === key);
  return found ? found.rating : null;
}

// ============================================================
// 4. Stats & JSON Backup Export
// ============================================================

export interface UserDbStats {
  speciesCount: number;
  overrideCount: number;
  feedbackCount: number;
  editFeedbackTotal: number;
}

export function getUserDbStats(): UserDbStats {
  const speciesCount = getUserSpeciesDb().length;
  const overrideCount = getUserOverrides().length;
  const feedbackList = getAccuracyFeedbackList();
  const feedbackCount = feedbackList.length;
  // Count unique edited overrides + feedback entries (at least overrideCount)
  const editFeedbackTotal = Math.max(overrideCount, feedbackCount);
  return {
    speciesCount,
    overrideCount,
    feedbackCount,
    editFeedbackTotal,
  };
}

export function exportUserSpeciesDbJson(): string {
  const payload = {
    schema: 'sanyachae_user_db_v1',
    exportedAt: new Date().toISOString(),
    userSpeciesDb: getUserSpeciesDb(),
    userOverrides: getUserOverrides(),
    userAccuracyFeedback: getAccuracyFeedbackList(),
  };
  return JSON.stringify(payload, null, 2);
}
