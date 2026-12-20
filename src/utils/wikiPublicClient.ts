/**
 * Free Public Wikipedia / Wikimedia REST API Client + 50-Entry Local Cache
 *
 * Stage 2 of the 3-stage hybrid lookup:
 *   1. Local DB -> 2. Free Public Wikipedia REST API -> 3. Gemini API fallback
 *
 * - Zero API keys, zero paid servers
 * - Fetches `https://{lang}.wikipedia.org/api/rest_v1/page/summary/{title}`
 * - Caches up to 50 recent entries in localStorage (`sanyachae_wiki_cache_v1`)
 * - Graceful offline & error handling
 */

import type { ResolvedLocale } from '../i18n.ts';

export interface PublicWikiSummary {
  title: string;
  extract: string;
  description?: string;
  thumbnailUrl?: string | null;
  pageUrl?: string | null;
  lang: 'ko' | 'en';
  sourceCredit: 'Wikimedia/Wikipedia';
  imageSource?: 'wikipedia' | 'wikimedia_commons';
  imageAttribution?: string | null;
  cachedAt: number;
}

export interface CommonsPhotoResult {
  url: string;
  source: 'wikimedia_commons';
  artist?: string | null;
  license?: string | null;
  creditText: string;
  cachedAt: number;
}

export interface ResolvedSpeciesPhoto {
  url: string;
  source: 'local' | 'wikipedia' | 'wikimedia_commons';
  artist?: string | null;
  license?: string | null;
  creditText?: string | null;
  fromCache: boolean;
}

const WIKI_CACHE_STORAGE_KEY = 'sanyachae_wiki_cache_v1';
const COMMONS_MEDIA_CACHE_KEY = 'sanyachae_commons_media_cache_v1';
export const MAX_WIKI_CACHE_ENTRIES = 50;
export const MAX_COMMONS_CACHE_ENTRIES = 80;

interface WikiCacheEntry {
  key: string;
  data: PublicWikiSummary;
  cachedAt: number;
}

interface CommonsCacheEntry {
  key: string;
  data: CommonsPhotoResult;
  cachedAt: number;
}

function normalizeWikiKey(query: string, lang: 'ko' | 'en'): string {
  return `${lang}::${query.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

function normalizeCommonsKey(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ');
}

function readCommonsCache(): CommonsCacheEntry[] {
  try {
    const raw = localStorage.getItem(COMMONS_MEDIA_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCommonsCache(entries: CommonsCacheEntry[]): void {
  try {
    localStorage.setItem(
      COMMONS_MEDIA_CACHE_KEY,
      JSON.stringify(entries.slice(0, MAX_COMMONS_CACHE_ENTRIES))
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getCachedCommonsPhoto(query: string): CommonsPhotoResult | null {
  const key = normalizeCommonsKey(query);
  if (!key) return null;
  const found = readCommonsCache().find((e) => e.key === key);
  return found?.data || null;
}

function saveCachedCommonsPhoto(query: string, data: CommonsPhotoResult): void {
  const key = normalizeCommonsKey(query);
  if (!key) return;
  const existing = readCommonsCache().filter((e) => e.key !== key);
  const next: CommonsCacheEntry[] = [{ key, data, cachedAt: Date.now() }, ...existing].slice(
    0,
    MAX_COMMONS_CACHE_ENTRIES
  );
  writeCommonsCache(next);
}

function readWikiCache(): WikiCacheEntry[] {
  try {
    const raw = localStorage.getItem(WIKI_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeWikiCache(entries: WikiCacheEntry[]): void {
  try {
    localStorage.setItem(
      WIKI_CACHE_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_WIKI_CACHE_ENTRIES))
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getCachedWikiSummary(query: string, lang: 'ko' | 'en'): PublicWikiSummary | null {
  const key = normalizeWikiKey(query, lang);
  const found = readWikiCache().find((e) => e.key === key);
  return found?.data || null;
}

function saveCachedWikiSummary(query: string, lang: 'ko' | 'en', data: PublicWikiSummary): void {
  const key = normalizeWikiKey(query, lang);
  const existing = readWikiCache().filter((e) => e.key !== key);
  const next: WikiCacheEntry[] = [{ key, data, cachedAt: Date.now() }, ...existing].slice(
    0,
    MAX_WIKI_CACHE_ENTRIES
  );
  writeWikiCache(next);
}

export function clearWikiCache(): void {
  try {
    localStorage.removeItem(WIKI_CACHE_STORAGE_KEY);
    localStorage.removeItem(COMMONS_MEDIA_CACHE_KEY);
  } catch {
    // ignore
  }
}

function stripHtmlText(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trim()}…` : cleaned;
}

function isUsableBotanicalPhotoCandidate(title: string, url: string): boolean {
  const lowerTitle = (title || '').toLowerCase();
  const lowerUrl = (url || '').toLowerCase();
  if (!lowerUrl.startsWith('http://') && !lowerUrl.startsWith('https://')) return false;

  // Reject vector/document/video/audio files
  if (/\.(svg|pdf|ogv|ogg|webm|mp4|mp3|wav|flac|djvu)(\?|$)/i.test(lowerTitle)) return false;
  if (/\.(svg|pdf|ogv|ogg|webm|mp4|mp3|wav|flac|djvu)(\?|$)/i.test(lowerUrl)) return false;

  // Reject obvious non-botanical diagrams, maps, icons, logos, portraits
  const blockedTokens = [
    'commons-logo',
    'wiki_logo',
    'flag_of_',
    'coat_of_arms',
    'distribution_map',
    'range_map',
    'location_map',
    'blank_map',
    'icon_',
    'pictogram',
    'signature',
    'barcode',
  ];
  for (const tok of blockedTokens) {
    if (lowerTitle.includes(tok) || lowerUrl.includes(tok)) return false;
  }

  return true;
}

async function queryCommonsActionApi(
  searchTerm: string,
  timeoutMs = 7000
): Promise<CommonsPhotoResult | null> {
  const cleanTerm = searchTerm.trim();
  if (!cleanTerm) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const apiUrl =
      'https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=3&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json&origin=*&gsrsearch=' +
      encodeURIComponent(cleanTerm);

    const res = await fetch(apiUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const pagesObj = data?.query?.pages;
    if (!pagesObj || typeof pagesObj !== 'object') return null;

    const pages = Object.values(pagesObj) as any[];
    // Prefer search order (`index` field returned by MediaWiki generator=search)
    pages.sort((a, b) => (a?.index ?? 999) - (b?.index ?? 999));

    for (const page of pages) {
      const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
      if (!info) continue;
      const thumbUrl = typeof info.thumburl === 'string' && info.thumburl ? info.thumburl : null;
      const directUrl = typeof info.url === 'string' && info.url ? info.url : null;
      const chosenUrl = thumbUrl || directUrl;
      if (!chosenUrl) continue;

      const pageTitle = String(page?.title || '');
      if (!isUsableBotanicalPhotoCandidate(pageTitle, chosenUrl)) continue;

      const ext = info.extmetadata || {};
      const artist = stripHtmlText(ext?.Artist?.value, 36);
      const license = stripHtmlText(ext?.LicenseShortName?.value, 24);
      const creditParts = [artist, license].filter(Boolean);
      const creditText =
        creditParts.length > 0 ? creditParts.join(' · ') : 'Wikimedia Commons';

      return {
        url: chosenUrl,
        source: 'wikimedia_commons',
        artist,
        license,
        creditText,
        cachedAt: Date.now(),
      };
    }

    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Direct Wikimedia Commons Action API fallback (zero API key).
 * Always prioritizes `scientificName` first, falling back to `wikiQueryEn` / `wikiQueryKo` / `commonName`
 * only when scientificName is absent or yields no usable photo.
 * Results + attribution metadata are cached in localStorage (`sanyachae_commons_media_cache_v1`).
 */
export async function fetchWikimediaCommonsPhoto(params: {
  scientificName?: string | null;
  wikiQueryEn?: string | null;
  wikiQueryKo?: string | null;
  commonName?: string | null;
  bypassCache?: boolean;
}): Promise<{ photo: CommonsPhotoResult; fromCache: boolean } | null> {
  const cleanSci = (params.scientificName || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanEn = (params.wikiQueryEn || '').replace(/_/g, ' ').trim();
  const cleanKo = (params.wikiQueryKo || '').replace(/_/g, ' ').trim();
  const cleanCommon = (params.commonName || '').replace(/\([^)]*\)/g, '').trim();

  // Deduplicated priority list: scientificName ALWAYS first
  const candidates: string[] = [];
  for (const raw of [cleanSci, cleanEn, cleanKo, cleanCommon]) {
    if (!raw) continue;
    const norm = normalizeCommonsKey(raw);
    if (!candidates.some((c) => normalizeCommonsKey(c) === norm)) {
      candidates.push(raw);
    }
  }

  if (candidates.length === 0) return null;

  if (!params.bypassCache) {
    for (const key of candidates) {
      const cached = getCachedCommonsPhoto(key);
      if (cached?.url) {
        return { photo: cached, fromCache: true };
      }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const primaryKey = candidates[0];
  for (const term of candidates) {
    const hit = await queryCommonsActionApi(term);
    if (hit) {
      saveCachedCommonsPhoto(primaryKey, hit);
      if (normalizeCommonsKey(term) !== normalizeCommonsKey(primaryKey)) {
        saveCachedCommonsPhoto(term, hit);
      }
      return { photo: hit, fromCache: false };
    }
  }

  return null;
}

function isNonBotanicalNoise(title: string, extract: string): boolean {
  const combined = `${title} ${extract}`.toLowerCase();
  // Filter obvious disambiguation or unrelated animal pages
  if (combined.includes('may refer to:') || combined.includes('동음이의')) {
    return true;
  }
  return false;
}

async function fetchSummaryFromHost(
  hostLang: 'ko' | 'en',
  rawTitle: string,
  timeoutMs = 7000
): Promise<PublicWikiSummary | null> {
  const cleanTitle = rawTitle.trim();
  if (!cleanTitle) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://${hostLang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      cleanTitle.replace(/\s+/g, '_')
    )}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.type === 'disambiguation') return null;

    const title = String(data.title || cleanTitle);
    const extract = String(data.extract || '').trim();
    if (!extract || isNonBotanicalNoise(title, extract)) return null;

    const thumbnailUrl: string | null =
      data.thumbnail?.source || data.originalimage?.source || null;
    const pageUrl: string | null = data.content_urls?.desktop?.page || null;

    return {
      title,
      extract,
      description: typeof data.description === 'string' ? data.description : undefined,
      thumbnailUrl,
      pageUrl,
      lang: hostLang,
      sourceCredit: 'Wikimedia/Wikipedia',
      cachedAt: Date.now(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolves a Wikipedia REST summary + thumbnail for a query.
 * 1. Checks localStorage cache (max 50 entries)
 * 2. If `scientificName` is provided, queries Wikipedia by scientificName FIRST
 *    to avoid homonym mismatches (e.g. bird vs plant).
 * 3. Falls back to `query` (wikiQueryKo / wikiQueryEn / common name) and OpenSearch
 *    only when scientificName is absent or yields no match.
 * 4. Saves hit into localStorage cache.
 */
export async function fetchPublicWikiSummary(
  query: string,
  locale: ResolvedLocale,
  options?: { bypassCache?: boolean; fallbackQuery?: string; scientificName?: string }
): Promise<{ summary: PublicWikiSummary; fromCache: boolean } | null> {
  const primaryLang: 'ko' | 'en' = locale === 'en' ? 'en' : 'ko';
  const altLang: 'ko' | 'en' = primaryLang === 'ko' ? 'en' : 'ko';
  const trimmed = (query || '').trim();
  const cleanSci = (options?.scientificName || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!trimmed && !cleanSci) return null;

  const cacheLookupKey = cleanSci || trimmed;

  if (!options?.bypassCache) {
    const cachedBySci = cleanSci ? getCachedWikiSummary(cleanSci, primaryLang) : null;
    if (cachedBySci) {
      return { summary: cachedBySci, fromCache: true };
    }
    const cachedByQuery = trimmed ? getCachedWikiSummary(trimmed, primaryLang) : null;
    if (cachedByQuery) {
      return { summary: cachedByQuery, fromCache: true };
    }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  let result: PublicWikiSummary | null = null;

  // Priority 1: Scientific Name lookup (reduces homonym mis-matches dramatically)
  if (cleanSci) {
    // Always query active locale host first (`en.wikipedia.org` for EN, `ko.wikipedia.org` for KO)
    const primarySciHit = await fetchSummaryFromHost(primaryLang, cleanSci);
    if (primarySciHit) {
      result = primarySciHit;
      // Only in KO mode: if ko hit lacks thumbnail, borrow exact Wikimedia thumbnail from en.wikipedia
      if (!result.thumbnailUrl && primaryLang === 'ko') {
        const enSciHit = await fetchSummaryFromHost('en', cleanSci);
        if (enSciHit?.thumbnailUrl) {
          result = { ...result, thumbnailUrl: enSciHit.thumbnailUrl };
        }
      }
    } else if (primaryLang === 'ko') {
      // Only in KO mode: fallback to en.wikipedia by scientific name when ko lacks article
      const enSciHit = await fetchSummaryFromHost('en', cleanSci);
      if (enSciHit) {
        result = enSciHit;
      }
    }
  }

  // Priority 2: Common / Wiki query strictly on active locale host
  if (!result && trimmed) {
    result = await fetchSummaryFromHost(primaryLang, trimmed);
  }

  // Priority 3: OpenSearch strictly on active locale host
  if (!result && trimmed) {
    try {
      const searchUrl = `https://${primaryLang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
        trimmed
      )}&limit=3&namespace=0&format=json&origin=*`;
      const sRes = await fetch(searchUrl);
      if (sRes.ok) {
        const sData = await sRes.json();
        const titles: string[] = Array.isArray(sData?.[1]) ? sData[1] : [];
        for (const candidateTitle of titles) {
          const hit = await fetchSummaryFromHost(primaryLang, candidateTitle);
          if (hit) {
            result = hit;
            break;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // Priority 4: Optional fallback query — strictly keep EN mode on en.wikipedia.org so Korean never leaks into EN!
  if (!result && options?.fallbackQuery) {
    const fallbackHost: 'ko' | 'en' = primaryLang === 'en' ? 'en' : altLang;
    result = await fetchSummaryFromHost(fallbackHost, options.fallbackQuery);
  }

  if (result) {
    // If Wikipedia REST summary has no thumbnail, fall back directly to Wikimedia Commons Action API
    if (!result.thumbnailUrl) {
      const commonsHit = await fetchWikimediaCommonsPhoto({
        scientificName: cleanSci || undefined,
        wikiQueryEn: primaryLang === 'en' ? trimmed : options?.fallbackQuery,
        wikiQueryKo: primaryLang === 'ko' ? trimmed : undefined,
        bypassCache: options?.bypassCache,
      });
      if (commonsHit?.photo?.url) {
        result = {
          ...result,
          thumbnailUrl: commonsHit.photo.url,
          imageSource: 'wikimedia_commons',
          imageAttribution: commonsHit.photo.creditText,
        };
      }
    } else if (!result.imageSource) {
      result = {
        ...result,
        imageSource: 'wikipedia',
      };
    }

    saveCachedWikiSummary(cacheLookupKey, primaryLang, result);
    if (trimmed && trimmed !== cacheLookupKey) {
      saveCachedWikiSummary(trimmed, primaryLang, result);
    }
    return { summary: result, fromCache: false };
  }

  return null;
}

/**
 * Unified 3-stage free photo resolver:
 *   1. Local image URL (`localImageUrl`)
 *   2. Wikipedia REST API (`page/summary` thumbnail, prioritizing `scientificName`)
 *   3. Wikimedia Commons Action API (`generator=search`, prioritizing `scientificName`)
 *
 * Returns null safely when offline or when no photo is found so the caller can render the SVG fallback.
 */
export async function resolveSpeciesReferencePhoto(params: {
  localImageUrl?: string | null;
  scientificName?: string | null;
  wikiQueryEn?: string | null;
  wikiQueryKo?: string | null;
  commonName?: string | null;
  locale: ResolvedLocale;
  bypassCache?: boolean;
}): Promise<ResolvedSpeciesPhoto | null> {
  if (params.localImageUrl && params.localImageUrl.trim()) {
    return {
      url: params.localImageUrl.trim(),
      source: 'local',
      fromCache: true,
    };
  }

  const primaryQuery =
    params.locale === 'en'
      ? params.wikiQueryEn || params.commonName || params.wikiQueryKo || ''
      : params.wikiQueryKo || params.commonName || params.wikiQueryEn || '';

  const fallbackQuery =
    params.locale === 'en'
      ? params.commonName || params.scientificName || undefined
      : params.wikiQueryEn || params.commonName || params.scientificName || undefined;

  // Stage 2: Wikipedia REST API (which also checks its cache and Commons fallback if summary exists)
  if (primaryQuery || params.scientificName) {
    const wikiHit = await fetchPublicWikiSummary(primaryQuery, params.locale, {
      scientificName: params.scientificName || undefined,
      fallbackQuery,
      bypassCache: params.bypassCache,
    });
    if (wikiHit?.summary?.thumbnailUrl) {
      return {
        url: wikiHit.summary.thumbnailUrl,
        source: wikiHit.summary.imageSource || 'wikipedia',
        creditText: wikiHit.summary.imageAttribution || null,
        fromCache: wikiHit.fromCache,
      };
    }
  }

  // Stage 3: Direct Wikimedia Commons Action API fallback (scientificName first, then common/wiki names)
  const commonsHit = await fetchWikimediaCommonsPhoto({
    scientificName: params.scientificName,
    wikiQueryEn: params.wikiQueryEn,
    wikiQueryKo: params.wikiQueryKo,
    commonName: params.commonName,
    bypassCache: params.bypassCache,
  });
  if (commonsHit?.photo?.url) {
    return {
      url: commonsHit.photo.url,
      source: 'wikimedia_commons',
      artist: commonsHit.photo.artist,
      license: commonsHit.photo.license,
      creditText: commonsHit.photo.creditText,
      fromCache: commonsHit.fromCache,
    };
  }

  return null;
}
