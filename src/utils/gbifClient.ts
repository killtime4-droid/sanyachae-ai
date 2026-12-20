/**
 * GBIF (Global Biodiversity Information Facility) v1 Species Match API Client
 *
 * - Free, keyless global taxonomy verification:
 *   `https://api.gbif.org/v1/species/match?name={scientificName}`
 * - 5-second timeout & silent fallback on offline/error so the app never blocks.
 * - Persists verified results in `localStorage` (`gbifCache`) keyed by normalized
 *   scientific name for instant offline reuse.
 */

export const GBIF_CACHE_STORAGE_KEY = 'gbifCache';
const GBIF_API_ENDPOINT = 'https://api.gbif.org/v1/species/match';
const GBIF_TIMEOUT_MS = 5000;
const MAX_GBIF_CACHE_ENTRIES = 150;

export interface GbifTaxonomyMatch {
  queryName: string;
  matchType: string;
  status: string;
  confidence: number;
  scientificName: string;
  canonicalName: string;
  acceptedName?: string;
  family: string;
  genus: string;
  kingdom: string;
  usageKey: number | null;
  verified: boolean;
  cachedAt: number;
}

export type GbifVerificationState = 'idle' | 'loading' | 'verified' | 'offline' | 'unverified';

export interface GbifVerifyResult {
  data: GbifTaxonomyMatch | null;
  state: 'verified' | 'offline' | 'unverified';
  fromCache: boolean;
}

export function normalizeGbifCacheKey(scientificName: string): string {
  return String(scientificName || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function isPlausibleScientificName(raw: string | null | undefined): boolean {
  const cleaned = String(raw || '').trim();
  if (cleaned.length < 4) return false;
  // Must contain Latin letters and not be purely Korean/punctuation
  return /[A-Za-z]{2,}/.test(cleaned);
}

function readGbifCacheMap(): Record<string, GbifTaxonomyMatch> {
  try {
    const raw = localStorage.getItem(GBIF_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, GbifTaxonomyMatch>;
  } catch {
    return {};
  }
}

function writeGbifCacheMap(map: Record<string, GbifTaxonomyMatch>): void {
  const entries = Object.entries(map);
  // Prune oldest entries if exceeding cap
  if (entries.length > MAX_GBIF_CACHE_ENTRIES) {
    entries.sort((a, b) => (b[1]?.cachedAt || 0) - (a[1]?.cachedAt || 0));
  }
  let working = entries.slice(0, MAX_GBIF_CACHE_ENTRIES);
  while (working.length > 0) {
    try {
      const nextObj: Record<string, GbifTaxonomyMatch> = {};
      for (const [k, v] of working) {
        nextObj[k] = v;
      }
      localStorage.setItem(GBIF_CACHE_STORAGE_KEY, JSON.stringify(nextObj));
      return;
    } catch {
      if (working.length > 1) {
        working = working.slice(0, Math.floor(working.length * 0.8));
      } else {
        return;
      }
    }
  }
}

export function getCachedGbifMatch(scientificName: string): GbifTaxonomyMatch | null {
  const key = normalizeGbifCacheKey(scientificName);
  if (!key) return null;
  const map = readGbifCacheMap();
  const hit = map[key];
  if (!hit || typeof hit !== 'object' || !hit.verified) return null;
  return hit;
}

export function getGbifCacheCount(): number {
  return Object.keys(readGbifCacheMap()).length;
}

export async function verifySpeciesWithGbif(
  scientificName: string
): Promise<GbifVerifyResult> {
  const cleaned = String(scientificName || '').trim();
  if (!isPlausibleScientificName(cleaned)) {
    return { data: null, state: 'unverified', fromCache: false };
  }

  // 1. Check localStorage cache first (instant & offline-ready)
  const cached = getCachedGbifMatch(cleaned);
  if (cached) {
    return { data: cached, state: 'verified', fromCache: true };
  }

  // 2. Offline short-circuit
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { data: null, state: 'offline', fromCache: false };
  }

  // 3. Live GBIF v1 API lookup with 5s timeout
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), GBIF_TIMEOUT_MS);

  try {
    const url = `${GBIF_API_ENDPOINT}?name=${encodeURIComponent(cleaned)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!res.ok) {
      return { data: null, state: 'unverified', fromCache: false };
    }

    const json: Record<string, any> = await res.json();
    const matchType = String(json?.matchType || 'NONE').toUpperCase();
    const usageKey =
      typeof json?.usageKey === 'number' && Number.isFinite(json.usageKey) ? json.usageKey : null;

    if (matchType === 'NONE' || usageKey === null) {
      return { data: null, state: 'unverified', fromCache: false };
    }

    const status = String(json?.status || '').toUpperCase();
    const confidence =
      typeof json?.confidence === 'number' && Number.isFinite(json.confidence)
        ? Math.max(0, Math.min(100, Math.round(json.confidence)))
        : 0;
    const sciName = typeof json?.scientificName === 'string' ? json.scientificName.trim() : cleaned;
    const canonicalName =
      typeof json?.canonicalName === 'string' ? json.canonicalName.trim() : sciName;
    const speciesName = typeof json?.species === 'string' ? json.species.trim() : '';
    const family = typeof json?.family === 'string' ? json.family.trim() : '';
    const genus = typeof json?.genus === 'string' ? json.genus.trim() : '';
    const kingdom = typeof json?.kingdom === 'string' ? json.kingdom.trim() : '';

    // For SYNONYM matches, GBIF `species` typically holds the accepted binomial name;
    // fall back to canonicalName / scientificName if identical or absent.
    const acceptedName =
      status === 'SYNONYM'
        ? speciesName || canonicalName || sciName
        : canonicalName || sciName;

    const record: GbifTaxonomyMatch = {
      queryName: cleaned,
      matchType,
      status: status || 'ACCEPTED',
      confidence,
      scientificName: sciName,
      canonicalName,
      acceptedName,
      family,
      genus,
      kingdom,
      usageKey,
      verified: true,
      cachedAt: Date.now(),
    };

    const cacheMap = readGbifCacheMap();
    cacheMap[normalizeGbifCacheKey(cleaned)] = record;
    writeGbifCacheMap(cacheMap);

    return { data: record, state: 'verified', fromCache: false };
  } catch {
    return {
      data: null,
      state:
        typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'unverified',
      fromCache: false,
    };
  } finally {
    clearTimeout(timerId);
  }
}
