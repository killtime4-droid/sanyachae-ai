/**
 * Centralized AI API Client & Search Result Caching Layer
 *
 * Designed for commercial deployment:
 * - Swap `VITE_API_BASE_URL` (or `AI_CLIENT_CONFIG.baseUrl`) to point to a
 *   serverless proxy (Cloud Run / Cloudflare Workers / Vercel) in one place.
 * - Add auth/subscription headers inside `buildAiHeaders()` when IAP/auth is added.
 */

import { recordSystemEvent } from '../utils/systemEventLog.ts';
import { getActiveLocale } from '../i18n.ts';

export const AI_CLIENT_CONFIG = {
  baseUrl: (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, ''),
  timeoutMs: 22000, // 22s timeout for weak mountain signal protection
  endpoints: {
    identify: '/api/identify',
    search: '/api/search',
    reverify: '/api/reverify',
    followup: '/api/followup',
  },
} as const;

export const WEAK_SIGNAL_TIMEOUT_MESSAGE =
  '신호가 불안정합니다. 임시 보관함에 저장하고 나중에 분석해 보세요.';

export class AiTimeoutError extends Error {
  readonly isTimeout = true;
  constructor(message = WEAK_SIGNAL_TIMEOUT_MESSAGE) {
    super(message);
    this.name = 'AiTimeoutError';
  }
}

export function buildAiHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...extra,
  };
}

function getEndpointUrl(path: string): string {
  return `${AI_CLIENT_CONFIG.baseUrl}${path}`;
}

async function postJson<T>(
  path: string,
  body: unknown,
  fallbackError: string,
  timeoutMs: number = AI_CLIENT_CONFIG.timeoutMs
): Promise<T> {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(getEndpointUrl(path), {
      method: 'POST',
      headers: buildAiHeaders(),
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawBody = await res.text();
    let data: any = {};
    if (rawBody && rawBody.trim()) {
      try {
        data = JSON.parse(rawBody);
      } catch {
        const fenced = rawBody.match(/```(?:json)?\s*([\s\S]*?)```/i);
        const start = rawBody.indexOf('{');
        const end = rawBody.lastIndexOf('}');
        const extracted = fenced?.[1]?.trim() || (start !== -1 && end > start ? rawBody.slice(start, end + 1) : '');
        if (extracted) {
          try {
            data = JSON.parse(extracted.replace(/,\s*([}\]])/g, '$1'));
            recordSystemEvent(
              'JSON 파싱 보정',
              `${path} 응답에서 JSON 블록을 자동 보정해 복구했습니다.`
            );
          } catch {
            recordSystemEvent('판별 실패', `${path} 응답 JSON 형식 해석에 실패했습니다.`);
            throw new Error(
              getActiveLocale() === 'en'
                ? 'Unable to parse server response. Your photos and tags are preserved—tap Retry or Save to Drafts.'
                : '응답 형식을 해석하지 못했습니다. 사진과 태그는 그대로 유지되니 [다시 판별] 또는 [임시 보관함에 저장]을 이용해 주세요.'
            );
          }
        } else {
          recordSystemEvent('판별 실패', `${path} 응답에서 유효한 JSON을 찾지 못했습니다.`);
          throw new Error(
            getActiveLocale() === 'en'
              ? 'Unable to parse server response. Your photos and tags are preserved—tap Retry or Save to Drafts.'
              : '응답 형식을 해석하지 못했습니다. 사진과 태그는 그대로 유지되니 [다시 판별] 또는 [임시 보관함에 저장]을 이용해 주세요.'
          );
        }
      }
    }
    if (!res.ok) {
      throw new Error(data?.error || fallbackError);
    }
    return data as T;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new AiTimeoutError(WEAK_SIGNAL_TIMEOUT_MESSAGE);
    }
    throw err;
  } finally {
    clearTimeout(timerId);
  }
}

// ============================================================
// Search Result Cache (localStorage, max 50 entries, oldest pruned)
// ============================================================

const SEARCH_CACHE_STORAGE_KEY = 'sanyachae_search_cache_v1';
const MAX_SEARCH_CACHE_ENTRIES = 50;

interface SearchCacheEntry<T = any> {
  key: string;
  query: string;
  cachedAt: number;
  data: T;
}

export function normalizeSearchCacheKey(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, '');
}

function buildLocaleSearchCacheKey(query: string, lang: 'ko' | 'en' = getActiveLocale()): string {
  const norm = normalizeSearchCacheKey(query);
  return norm ? `${lang}:${norm}` : '';
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

function readSearchCache(): SearchCacheEntry[] {
  try {
    const raw = localStorage.getItem(SEARCH_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSearchCache(entries: SearchCacheEntry[]): void {
  const working = [...entries].slice(0, MAX_SEARCH_CACHE_ENTRIES);
  while (working.length > 0) {
    try {
      localStorage.setItem(SEARCH_CACHE_STORAGE_KEY, JSON.stringify(working));
      return;
    } catch (err) {
      if (isQuotaError(err) && working.length > 1) {
        working.pop(); // Drop oldest entry
        continue;
      }
      console.warn('[검색 캐시 저장 생략] localStorage 용량 부족', err);
      return;
    }
  }
}

export function getCachedSearchResult<T = any>(
  query: string,
  lang: 'ko' | 'en' = getActiveLocale()
): { data: T; cachedAt: number } | null {
  const key = buildLocaleSearchCacheKey(query, lang);
  if (!key) return null;
  const entries = readSearchCache();
  const found = entries.find((e) => e.key === key);
  if (!found) return null;
  return { data: found.data as T, cachedAt: found.cachedAt };
}

export function setCachedSearchResult<T = any>(
  query: string,
  data: T,
  lang: 'ko' | 'en' = getActiveLocale()
): void {
  const key = buildLocaleSearchCacheKey(query, lang);
  if (!key) return;
  const entries = readSearchCache().filter((e) => e.key !== key);
  const nextEntry: SearchCacheEntry<T> = {
    key,
    query: query.trim(),
    cachedAt: Date.now(),
    data,
  };
  writeSearchCache([nextEntry, ...entries]);
}

export function getSearchCacheCount(): number {
  return readSearchCache().length;
}

export function clearSearchCache(): void {
  try {
    localStorage.removeItem(SEARCH_CACHE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function searchLocalCacheByKeyword<T = any>(
  query: string,
  lang: 'ko' | 'en' = getActiveLocale()
): { data: T; cachedAt: number; matchedQuery: string } | null {
  const norm = normalizeSearchCacheKey(query);
  const localeKey = buildLocaleSearchCacheKey(query, lang);
  if (!norm || !localeKey) return null;

  // Only search entries matching the active locale prefix (`${lang}:`)
  const localePrefix = `${lang}:`;
  const entries = readSearchCache().filter((e) => e.key.startsWith(localePrefix));

  // Exact normalized locale-key match first
  const exact = entries.find((e) => e.key === localeKey);
  if (exact) {
    return { data: exact.data as T, cachedAt: exact.cachedAt, matchedQuery: exact.query };
  }

  // Substring match against query, name, scientific_name, or category within same locale
  const partial = entries.find((e) => {
    const qNorm = normalizeSearchCacheKey(e.query || '');
    const nameNorm = normalizeSearchCacheKey(String(e.data?.name || ''));
    const sciNorm = normalizeSearchCacheKey(String(e.data?.scientific_name || ''));
    const catNorm = normalizeSearchCacheKey(String(e.data?.category || ''));
    return (
      qNorm.includes(norm) ||
      norm.includes(qNorm) ||
      (nameNorm && (nameNorm.includes(norm) || norm.includes(nameNorm))) ||
      (sciNorm && sciNorm.includes(norm)) ||
      (catNorm && catNorm.includes(norm))
    );
  });

  if (!partial) return null;
  return { data: partial.data as T, cachedAt: partial.cachedAt, matchedQuery: partial.query };
}

// ============================================================
// Public AI Client Methods
// ============================================================

export interface IdentifyImageInput {
  data: string;
  mimeType: string;
}

export interface SensoryNotesInput {
  scent?: string;
  sap?: string;
  texture?: string;
}

export interface IdentifyContextOptions {
  habitatTags?: string[];
  sizeScale?: string;
  growthStage?: string;
  sensoryNotes?: SensoryNotesInput;
  conservativeMode?: boolean;
}

export async function identifyImages<T = any>(
  images: IdentifyImageInput[],
  context?: string[] | IdentifyContextOptions
): Promise<T> {
  const payload: {
    images: IdentifyImageInput[];
    habitatTags?: string[];
    sizeScale?: string;
    growthStage?: string;
    sensoryNotes?: SensoryNotesInput;
    conservativeMode?: boolean;
    currentMonth: number;
    language: 'ko' | 'en';
  } = {
    images,
    currentMonth: new Date().getMonth() + 1,
    language: getActiveLocale(),
  };

  const habitatTags = Array.isArray(context) ? context : context?.habitatTags;
  const sizeScale = Array.isArray(context) ? undefined : context?.sizeScale;
  const growthStage = Array.isArray(context) ? undefined : context?.growthStage;
  const sensoryNotes = Array.isArray(context) ? undefined : context?.sensoryNotes;
  const conservativeMode = Array.isArray(context) ? false : Boolean(context?.conservativeMode);

  if (Array.isArray(habitatTags) && habitatTags.length > 0) {
    payload.habitatTags = habitatTags;
  }
  if (typeof sizeScale === 'string' && sizeScale.trim().length > 0) {
    payload.sizeScale = sizeScale.trim();
  }
  if (typeof growthStage === 'string' && growthStage.trim().length > 0) {
    payload.growthStage = growthStage.trim();
  }
  if (sensoryNotes) {
    const cleaned: SensoryNotesInput = {};
    if (sensoryNotes.scent?.trim()) cleaned.scent = sensoryNotes.scent.trim();
    if (sensoryNotes.sap?.trim()) cleaned.sap = sensoryNotes.sap.trim();
    if (sensoryNotes.texture?.trim()) cleaned.texture = sensoryNotes.texture.trim();
    if (Object.keys(cleaned).length > 0) {
      payload.sensoryNotes = cleaned;
    }
  }
  if (conservativeMode) {
    payload.conservativeMode = true;
  }

  return postJson<T>(
    AI_CLIENT_CONFIG.endpoints.identify,
    payload,
    getActiveLocale() === 'en' ? 'Photo identification failed.' : '사진 분석에 실패했습니다.'
  );
}

export interface SearchWithCacheResult<T = any> {
  data: T;
  fromCache: boolean;
  cachedAt?: number;
}

export async function searchWildEdible<T = any>(
  query: string,
  options?: { bypassCache?: boolean }
): Promise<SearchWithCacheResult<T>> {
  const trimmed = query.trim();
  if (!options?.bypassCache) {
    const cached = getCachedSearchResult<T>(trimmed);
    if (cached) {
      return {
        data: cached.data,
        fromCache: true,
        cachedAt: cached.cachedAt,
      };
    }
  }

  const freshData = await postJson<T>(
    AI_CLIENT_CONFIG.endpoints.search,
    { query: trimmed, language: getActiveLocale() },
    getActiveLocale() === 'en' ? 'Search request failed.' : '검색에 실패했습니다.'
  );
  setCachedSearchResult(trimmed, freshData);
  return {
    data: freshData,
    fromCache: false,
    cachedAt: Date.now(),
  };
}

export async function requestCustomRecipe<T = any>(query: string): Promise<T> {
  return postJson<T>(
    AI_CLIENT_CONFIG.endpoints.search,
    { query: query.trim(), language: getActiveLocale() },
    getActiveLocale() === 'en' ? 'Failed to generate recipe.' : '맞춤 레시피 생성에 실패했습니다.'
  );
}

export interface ReverifyAnswerPayload {
  id: string;
  question: string;
  yes_hint: string;
  no_hint: string;
  answer: 'yes' | 'no' | 'unknown';
}

export async function reverifyResult<T = any>(
  previousResult: unknown,
  answers: ReverifyAnswerPayload[]
): Promise<T> {
  return postJson<T>(
    AI_CLIENT_CONFIG.endpoints.reverify,
    { previousResult, answers, language: getActiveLocale() },
    'AI 재판정에 실패했습니다.'
  );
}

export interface FollowupHistoryItem {
  role: 'user' | 'ai';
  text: string;
}

export interface FollowupResponse {
  answer: string;
  safetyRestricted?: boolean;
}

export async function askFollowupQuestion(
  resultContext: unknown,
  question: string,
  history: FollowupHistoryItem[]
): Promise<FollowupResponse> {
  return postJson<FollowupResponse>(
    AI_CLIENT_CONFIG.endpoints.followup,
    { resultContext, question, history, language: getActiveLocale() },
    'AI 답변을 가져오지 못했습니다.'
  );
}
