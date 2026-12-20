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
  cachedAt: number;
}

const WIKI_CACHE_STORAGE_KEY = 'sanyachae_wiki_cache_v1';
export const MAX_WIKI_CACHE_ENTRIES = 50;

interface WikiCacheEntry {
  key: string;
  data: PublicWikiSummary;
  cachedAt: number;
}

function normalizeWikiKey(query: string, lang: 'ko' | 'en'): string {
  return `${lang}::${query.trim().toLowerCase().replace(/\s+/g, ' ')}`;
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
  } catch {
    // ignore
  }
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
    saveCachedWikiSummary(cacheLookupKey, primaryLang, result);
    if (trimmed && trimmed !== cacheLookupKey) {
      saveCachedWikiSummary(trimmed, primaryLang, result);
    }
    return { summary: result, fromCache: false };
  }

  return null;
}
