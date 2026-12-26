/**
 * Offline Public Plants DB Loader (100% Offline, Zero API Cost)
 *
 * Loads `public/plants_db.json` (generated once by `scripts/build_plants_db.py` from
 * data.go.kr / nature.go.kr / NARIS / GBIF / WFO downloads) into IndexedDB on first launch,
 * then serves instant in-memory lookups with no network.
 *
 * Joins the existing 3-stage hybrid lookup as an extension of Stage 1 (Local DB):
 *   1. Built-in curated DB (speciesDb.ts)  ->  1b. Public plants DB (this file)
 *   2. Free Public Wikipedia REST API      ->  3. Gemini API fallback
 *
 * Safety: entries only carry EDIBLE / TOXIC when the source data said so explicitly.
 * Unknown entries are surfaced as CAUTION and never relax an existing safety lock.
 */

import type { LocalSpeciesEntry, SpeciesCategory, SpeciesSafetyLevel } from './speciesDb.ts';

export interface PlantsDbEntry {
  id: string;
  nameKo?: string;
  nameEn?: string;
  scientificName?: string;
  family?: string;
  category?: SpeciesCategory;
  safetyLevel?: SpeciesSafetyLevel;
  summaryKo?: string;
  featuresKo?: string;
  seasonKo?: string;
  habitatKo?: string;
  /** Aggregated Korean provinces from distribution surveys, e.g. "강원, 경북, 제주 등" */
  distributionKo?: string;
  /** Traditional herbal medicine name (약재명) */
  herbNameKo?: string;
  /** Statutory designation, e.g. "멸종위기 야생생물 Ⅱ급", "생태계 교란식물" */
  designationKo?: string;
  lookalikeKo?: string;
  aliases?: string[];
  sources?: number[];
}

export interface PlantsDbSource {
  name: string;
  publisher?: string;
  license?: string;
  url?: string;
  rows?: number;
}

export interface PlantsDbFile {
  schemaVersion: number;
  dataVersion: string;
  generatedAt: string;
  sources: PlantsDbSource[];
  stats?: Record<string, number>;
  entries: PlantsDbEntry[];
}

export interface OfflinePlantsDbStatus {
  loaded: boolean;
  count: number;
  dataVersion: string | null;
  generatedAt: string | null;
  sources: PlantsDbSource[];
  origin: 'none' | 'indexeddb' | 'network';
}

const SUPPORTED_SCHEMA = 1;
const IDB_NAME = 'sanyachae_plants_db';
const IDB_STORE = 'kv';
const IDB_KEY = 'plants_db_v1';

let memoryDb: PlantsDbFile | null = null;
let loadOrigin: OfflinePlantsDbStatus['origin'] = 'none';
let initPromise: Promise<OfflinePlantsDbStatus> | null = null;

// Prebuilt lookup indexes
let exactIndex = new Map<string, PlantsDbEntry>();
let sciIndex = new Map<string, PlantsDbEntry>();
let containList: Array<{ key: string; entry: PlantsDbEntry }> = [];
/** Entries in file order, except that rows sharing a Korean name are grouped with the documented one first */
let listOrder: PlantsDbEntry[] = [];
const matchCache = new Map<string, PlantsDbEntry | null>();
const MATCH_CACHE_LIMIT = 300;

const listeners = new Set<(status: OfflinePlantsDbStatus) => void>();

// ------------------------------------------------------------
// Normalization (kept in sync with speciesDb.ts query normalization)
// ------------------------------------------------------------
function normalizeText(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function compactText(text: string): string {
  return normalizeText(text).replace(/\s+/g, '');
}

const RANK_MARKERS: Record<string, string> = {
  'subsp.': 'subsp.',
  subsp: 'subsp.',
  'ssp.': 'subsp.',
  'var.': 'var.',
  var: 'var.',
  'f.': 'f.',
  forma: 'f.',
};

/** "Caltha palustris L. var. membranacea Turcz." -> "caltha palustris var. membranacea" */
export function canonicalScientificKey(raw: string): string {
  const tokens = (raw || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[,_]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0 || !/^[A-Za-z×][A-Za-z-]+$/.test(tokens[0])) return '';
  const out: string[] = [tokens[0].toLowerCase()];
  let i = 1;
  if (i < tokens.length && /^[a-z][a-z-]+$/.test(tokens[i])) {
    out.push(tokens[i]);
    i += 1;
  } else if (i + 1 < tokens.length && /^[×xX]$/.test(tokens[i]) && /^[a-z][a-z-]+$/.test(tokens[i + 1])) {
    // Hybrid: "Quercus × mccormickii" / "Quercus x mccormickii" -> "quercus ×mccormickii"
    out.push(`×${tokens[i + 1]}`);
    i += 2;
  } else if (i < tokens.length && /^×[a-z][a-z-]+$/.test(tokens[i])) {
    out.push(tokens[i]);
    i += 1;
  } else {
    return '';
  }
  while (i < tokens.length - 1) {
    const marker = RANK_MARKERS[tokens[i].toLowerCase()];
    if (marker && /^[a-z][a-z-]+$/.test(tokens[i + 1])) {
      out.push(marker, tokens[i + 1]);
      i += 2;
    } else {
      i += 1;
    }
  }
  return out.join(' ');
}

function binomialKey(sciKey: string): string {
  return sciKey.split(' ').slice(0, 2).join(' ');
}

function buildIndexes(db: PlantsDbFile): void {
  exactIndex = new Map();
  sciIndex = new Map();
  containList = [];
  matchCache.clear();

  // Pass 1: primary names (Korean / English / scientific) always win over aliases,
  // so an alias such as "한대리곰취" on 곰취 never shadows the species named 한대리곰취.
  // When several entries share a name (synonym rows), a toxic entry wins first, then the
  // one with curated distinguishing features / a safety grade, so a bare synonym row never
  // hides the documented species.
  const namePriority = (e: PlantsDbEntry): number =>
    (e.safetyLevel === 'TOXIC' ? 4 : 0) + (e.featuresKo ? 2 : 0) + (e.safetyLevel ? 1 : 0);
  const byNamePriority = [...db.entries].sort((a, b) => namePriority(b) - namePriority(a));

  // List order for search lists: keep file order, but put same-name rows together at the
  // first one's position, toxic / documented row first (e.g. 녹나무 with features before its bare synonym row).
  const groups = new Map<string, PlantsDbEntry[]>();
  for (const entry of db.entries) {
    const key = entry.nameKo ? compactText(entry.nameKo) : `#${entry.id}`;
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  listOrder = [];
  for (const group of groups.values()) {
    if (group.length > 1) group.sort((a, b) => namePriority(b) - namePriority(a));
    listOrder.push(...group);
  }

  for (const entry of byNamePriority) {
    for (const name of [entry.nameKo, entry.nameEn]) {
      const key = name ? compactText(name) : '';
      if (key && !exactIndex.has(key)) exactIndex.set(key, entry);
    }
  }

  for (const entry of db.entries) {
    if (entry.scientificName) {
      const full = canonicalScientificKey(entry.scientificName);
      if (full) {
        if (!sciIndex.has(full)) sciIndex.set(full, entry);
        const bi = binomialKey(full);
        // Species-level entry wins over its own var./subsp. for binomial lookups
        if (!sciIndex.has(bi) || full === bi) sciIndex.set(bi, entry);
        // Hybrids are also found when the "×" is left out, unless a non-hybrid owns that name
        if (full.includes('×')) {
          const plain = full.replace(/×/g, '');
          if (!sciIndex.has(plain)) sciIndex.set(plain, entry);
          const plainBi = binomialKey(plain);
          if (!sciIndex.has(plainBi)) sciIndex.set(plainBi, entry);
        }
      }
    }

    const names = [entry.nameKo, entry.nameEn, ...(entry.aliases || [])].filter(
      (v): v is string => typeof v === 'string' && v.trim() !== ''
    );
    for (const name of names) {
      const sciAlias = canonicalScientificKey(name);
      if (sciAlias && !sciIndex.has(sciAlias)) sciIndex.set(sciAlias, entry);

      const key = compactText(name);
      if (!key) continue;
      if (!exactIndex.has(key)) exactIndex.set(key, entry);
      const isHangul = /[가-힣]/.test(key);
      if ((isHangul && key.length >= 3) || (!isHangul && key.length >= 6)) {
        containList.push({ key, entry });
      }
    }
  }
  // Longest names first so "독미나리" beats "미나리"
  containList.sort((a, b) => b.key.length - a.key.length);
}

function setMemoryDb(db: PlantsDbFile, origin: OfflinePlantsDbStatus['origin']): void {
  memoryDb = db;
  loadOrigin = origin;
  buildIndexes(db);
  const status = getOfflinePlantsDbStatus();
  listeners.forEach((fn) => {
    try {
      fn(status);
    } catch {
      // ignore listener errors
    }
  });
}

function isValidDbFile(value: unknown): value is PlantsDbFile {
  if (!value || typeof value !== 'object') return false;
  const v = value as PlantsDbFile;
  return v.schemaVersion === SUPPORTED_SCHEMA && typeof v.dataVersion === 'string' && Array.isArray(v.entries);
}

// ------------------------------------------------------------
// IndexedDB persistence
// ------------------------------------------------------------
function openIdb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readFromIdb(): Promise<PlantsDbFile | null> {
  const idb = await openIdb();
  if (!idb) return null;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        idb.close();
        resolve(isValidDbFile(req.result) ? req.result : null);
      };
      req.onerror = () => {
        idb.close();
        resolve(null);
      };
    } catch {
      idb.close();
      resolve(null);
    }
  });
}

async function writeToIdb(db: PlantsDbFile): Promise<boolean> {
  const idb = await openIdb();
  if (!idb) return false;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(db, IDB_KEY);
      tx.oncomplete = () => {
        idb.close();
        resolve(true);
      };
      tx.onerror = () => {
        idb.close();
        resolve(false);
      };
      tx.onabort = () => {
        idb.close();
        resolve(false);
      };
    } catch {
      idb.close();
      resolve(false);
    }
  });
}

async function fetchBundledDb(): Promise<PlantsDbFile | null> {
  try {
    const base = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/');
    const res = await fetch(`${base}plants_db.json`, { cache: 'no-cache' });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    return isValidDbFile(data) ? data : null;
  } catch {
    return null;
  }
}

/**
 * Initializes the offline plants DB once per app session.
 * 1) Instantly restores the IndexedDB copy (works fully offline).
 * 2) Then checks the bundled `plants_db.json`; if its dataVersion differs, refreshes IndexedDB.
 * Never throws — a missing/invalid file simply leaves the curated DB as the only Stage 1 source.
 */
export function initOfflinePlantsDb(): Promise<OfflinePlantsDbStatus> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const cached = await readFromIdb();
    if (cached && cached.entries.length > 0) {
      setMemoryDb(cached, 'indexeddb');
    }

    const bundled = await fetchBundledDb();
    if (bundled && bundled.dataVersion !== cached?.dataVersion) {
      if (bundled.entries.length > 0 || !cached) {
        setMemoryDb(bundled, 'network');
        await writeToIdb(bundled);
      }
    }
    return getOfflinePlantsDbStatus();
  })().catch(() => getOfflinePlantsDbStatus());
  return initPromise;
}

export function getOfflinePlantsDbStatus(): OfflinePlantsDbStatus {
  return {
    loaded: Boolean(memoryDb && memoryDb.entries.length > 0),
    count: memoryDb?.entries.length || 0,
    dataVersion: memoryDb?.dataVersion || null,
    generatedAt: memoryDb?.generatedAt || null,
    sources: memoryDb?.sources || [],
    origin: loadOrigin,
  };
}

export function subscribeOfflinePlantsDb(fn: (status: OfflinePlantsDbStatus) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getOfflinePlantEntries(): PlantsDbEntry[] {
  return memoryDb?.entries || [];
}

/**
 * Entries for search lists: file order, but rows sharing a Korean name are grouped with the
 * toxic / documented (distinguishing features, safety grade) row first.
 */
export function getOfflinePlantEntriesForList(): PlantsDbEntry[] {
  return memoryDb ? listOrder : [];
}

// ------------------------------------------------------------
// Matching
// ------------------------------------------------------------
function rawMatch(query: string, exactOnly = false): PlantsDbEntry | null {
  const trimmed = (query || '').trim();
  if (!trimmed || !memoryDb) return null;

  // 1. Scientific name (full -> binomial), scientific-name-first policy
  const sci = canonicalScientificKey(trimmed);
  if (sci) {
    const hit = sciIndex.get(sci) || sciIndex.get(binomialKey(sci));
    if (hit) return hit;
  }

  // 2. Exact Korean / English / alias name
  const compact = compactText(trimmed);
  if (!compact) return null;
  const exact = exactIndex.get(compact);
  if (exact) return exact;
  if (exactOnly) return null;

  // 3. Query contains a full species name (e.g. "삿갓나물 독성 구분")
  if (compact.length >= 3) {
    for (const item of containList) {
      if (item.key.length <= compact.length && compact.includes(item.key)) {
        return item.entry;
      }
    }
  }
  return null;
}

/**
 * Finds a public plants DB entry for a search query / scan name / scientific name.
 * @param options.knownSafetyOnly only return entries whose source data stated EDIBLE / CAUTION / TOXIC
 */
export function findOfflinePlantMatch(
  query: string,
  options?: { knownSafetyOnly?: boolean }
): LocalSpeciesEntry | null {
  if (!memoryDb) return null;
  const cacheKey = (query || '').trim();
  let entry: PlantsDbEntry | null;
  if (matchCache.has(cacheKey)) {
    entry = matchCache.get(cacheKey) || null;
  } else {
    entry = rawMatch(cacheKey);
    if (matchCache.size >= MATCH_CACHE_LIMIT) {
      const firstKey = matchCache.keys().next().value;
      if (firstKey !== undefined) matchCache.delete(firstKey);
    }
    matchCache.set(cacheKey, entry);
  }
  if (!entry) return null;
  if (options?.knownSafetyOnly && !entry.safetyLevel) return null;
  return toLocalSpeciesEntry(entry);
}

/**
 * Exact scientific / Korean / English / alias name hit only (no substring guessing).
 * Used to stop a curated substring match (e.g. "털진달래" -> "달래") when the public DB
 * knows the exact species. Returns entries with or without a safety grade.
 */
export function findOfflinePlantExactMatch(query: string): LocalSpeciesEntry | null {
  if (!memoryDb) return null;
  const entry = rawMatch(query, true);
  return entry ? toLocalSpeciesEntry(entry) : null;
}

/**
 * Exact name hit on an entry that carries curated distinguishing features, even without a
 * safety grade (shown conservatively as CAUTION). Used only by the text search so a documented
 * species shows the app's own card instead of a generic encyclopedia summary.
 * Not for the scan safety lock: unverified grades must never drive that.
 */
export function findOfflinePlantDocumentedMatch(query: string): LocalSpeciesEntry | null {
  if (!memoryDb) return null;
  const entry = rawMatch(query, true);
  return entry && (entry.featuresKo || '').trim() ? toLocalSpeciesEntry(entry) : null;
}

function sourceLabel(entry: PlantsDbEntry): string {
  const names = (entry.sources || [])
    .map((idx) => memoryDb?.sources[idx]?.name)
    .filter((v): v is string => Boolean(v));
  return names.length > 0 ? names.join(', ') : '';
}

/** Converts a public DB entry into the shared LocalSpeciesEntry shape used by every Stage 1 consumer. */
export function toLocalSpeciesEntry(entry: PlantsDbEntry): LocalSpeciesEntry {
  const safetyKnown = Boolean(entry.safetyLevel);
  const safety: SpeciesSafetyLevel = entry.safetyLevel || 'CAUTION';
  const isFungus = entry.category === '버섯' || entry.category === '독버섯';
  const category: SpeciesCategory =
    entry.category || (safety === 'TOXIC' ? (isFungus ? '독버섯' : '독초') : '식물');
  const sci = entry.scientificName || '';
  const src = sourceLabel(entry);
  const familyKo = entry.family ? `${entry.family} ` : '';

  const designation = (entry.designationKo || '').trim();
  const isProtected = /멸종위기|천연기념물|보호/.test(designation);
  const designationNoteKo = designation
    ? isProtected
      ? `법정 보호종(${designation})으로 채취·훼손이 금지됩니다. `
      : `법정 지정: ${designation}. `
    : '';
  const designationNoteEn = designation
    ? isProtected
      ? `Legally protected species (${designation}): collecting or damaging it is prohibited. `
      : `Statutory designation: ${designation}. `
    : '';
  const herbNoteKo =
    entry.herbNameKo && !(entry.summaryKo || '').includes(entry.herbNameKo) ? `약재명 ${entry.herbNameKo}. ` : '';

  const toxicNoteKo =
    safety === 'TOXIC' ? '원본 자료에 독성 경고가 있는 종입니다. 약용 정보가 있어도 절대 임의로 섭취하지 마세요. ' : '';

  const baseSummaryKo =
    toxicNoteKo +
    designationNoteKo +
    herbNoteKo +
    ((entry.summaryKo || '').trim() ||
      `${familyKo}${isFungus ? '균류' : '식물'}입니다. 공공 식물 데이터의 기본 정보만 수록되어 있습니다.`);
  const unknownNoteKo = safetyKnown
    ? ''
    : ' 원본 자료에 식용·독성 여부가 없어 보수적으로 \'주의\' 등급으로 표시합니다.';
  const sourceNoteKo = src ? ` (출처: ${src})` : '';

  const toxicNoteEn =
    safety === 'TOXIC' ? 'The source data carries a toxicity warning for this species. Never consume it, even if medicinal uses are listed. ' : '';
  const baseSummaryEn = `${toxicNoteEn}${designationNoteEn}${entry.family ? `${entry.family} ` : ''}${
    isFungus ? 'fungus' : 'plant'
  } from the offline public plant database${src ? ` (source: ${src})` : ''}.`;
  const unknownNoteEn = safetyKnown
    ? ''
    : ' Edibility and toxicity are not recorded in the source data, so it is conservatively marked as Caution.';

  return {
    id: entry.id,
    category,
    nameKo: entry.nameKo || sci || entry.nameEn || '',
    nameEn: entry.nameEn || sci || entry.nameKo || '',
    scientificName: sci,
    safetyLevel: safety,
    summaryKo: `${baseSummaryKo}${unknownNoteKo}${sourceNoteKo}`,
    summaryEn: `${baseSummaryEn}${unknownNoteEn}`,
    distinguishKo:
      (entry.featuresKo || '').trim() || '잎 모양·잎맥·줄기·꽃·향을 도감 사진과 반드시 교차 확인하세요.',
    distinguishEn: 'Cross-check leaf shape, venation, stem, flower, and scent against a field guide.',
    lookalikeKo: (entry.lookalikeKo || '').trim() || '유사종 정보 없음 — 현장에서 추가 확인 필요',
    lookalikeEn: 'No look-alike data recorded — verify in the field.',
    wikiQueryKo: entry.nameKo || sci,
    wikiQueryEn: sci ? sci.replace(/\s+/g, '_') : entry.nameEn || '',
    seasonKo: entry.seasonKo,
    habitatKo:
      [entry.habitatKo, entry.distributionKo ? `국내 분포: ${entry.distributionKo}` : '']
        .filter(Boolean)
        .join(' / ') || undefined,
    aliases: entry.aliases,
    source: 'plantsDb',
    safetyVerified: safetyKnown,
  };
}
