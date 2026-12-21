/**
 * Centralized AI API Client & Search Result Caching Layer
 *
 * Designed for commercial deployment & static GitHub Pages compatibility:
 * - Swap `VITE_API_BASE_URL` (or `AI_CLIENT_CONFIG.baseUrl`) to point to a
 *   serverless proxy (Cloud Run / Cloudflare Workers / Vercel) in one place.
 * - When a user stores a personal Gemini API key in localStorage, calls the
 *   Gemini REST API directly with `generationConfig.responseMimeType = 'application/json'`.
 * - Hardens all responses with safe JSON extraction, field normalization,
 *   and structured error codes (`AiErrorCode`).
 */

import { recordSystemEvent } from '../utils/systemEventLog.ts';
import { getActiveLocale } from '../i18n.ts';
import { getStoredGeminiApiKey } from '../utils/apiKeyStorage.ts';
import { buildFeedbackPromptContext } from '../utils/feedbackInjector.ts';

export const AI_CLIENT_CONFIG = {
  baseUrl: (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, ''),
  proxyUrl: (import.meta.env.VITE_AI_PROXY_URL || '').replace(/\/$/, ''),
  timeoutMs: 22000, // 22s timeout for weak mountain signal protection
  endpoints: {
    identify: '/api/identify',
    search: '/api/search',
    reverify: '/api/reverify',
    followup: '/api/followup',
  },
} as const;

export type ActiveIdentifyMode = 'proxy' | 'personal_key' | 'offline';

export function getActiveIdentifyMode(isOnline: boolean): ActiveIdentifyMode {
  if (!isOnline) return 'offline';
  if (AI_CLIENT_CONFIG.proxyUrl) return 'proxy';
  if (getStoredGeminiApiKey()) return 'personal_key';
  if (AI_CLIENT_CONFIG.baseUrl) return 'proxy';
  return 'offline';
}

export const WEAK_SIGNAL_TIMEOUT_MESSAGE =
  '신호가 불안정합니다. 임시 보관함에 저장하고 나중에 분석해 보세요.';

export type AiErrorCode =
  | 'json_parse'
  | 'api_key_missing'
  | 'api_key_invalid'
  | 'quota_exceeded'
  | 'server_busy'
  | 'timeout'
  | 'offline'
  | 'network'
  | 'unknown';

export class AiClientError extends Error {
  readonly code: AiErrorCode;
  readonly httpStatus?: number;
  readonly isTimeout?: boolean;

  constructor(message: string, code: AiErrorCode, httpStatus?: number) {
    super(message);
    this.name = 'AiClientError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.isTimeout = code === 'timeout';
  }
}

export class AiTimeoutError extends AiClientError {
  readonly isTimeout = true;
  constructor(message = WEAK_SIGNAL_TIMEOUT_MESSAGE) {
    super(message, 'timeout');
    this.name = 'AiTimeoutError';
  }
}

export function classifyAiError(err: unknown): AiErrorCode {
  if (err instanceof AiClientError) {
    return err.code;
  }
  if (err && typeof err === 'object') {
    const e = err as {
      code?: unknown;
      name?: unknown;
      isTimeout?: unknown;
      httpStatus?: unknown;
      status?: unknown;
      message?: unknown;
    };
    if (
      typeof e.code === 'string' &&
      [
        'json_parse',
        'api_key_missing',
        'api_key_invalid',
        'quota_exceeded',
        'server_busy',
        'timeout',
        'offline',
        'network',
        'unknown',
      ].includes(e.code)
    ) {
      return e.code as AiErrorCode;
    }
    if (e.isTimeout || e.name === 'AbortError' || e.name === 'AiTimeoutError') {
      return 'timeout';
    }
    const status = Number(e.httpStatus ?? e.status ?? 0);
    if (status === 429) return 'quota_exceeded';
    if (status === 503) return 'server_busy';
    if (status === 401 || status === 403) return 'api_key_invalid';
  }

  const msg = String((err as { message?: string })?.message || err || '');
  const lower = msg.toLowerCase();

  if (
    lower.includes('오프라인') ||
    lower.includes('offline') ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return 'offline';
  }
  if (
    msg.includes('응답 형식을 해석하지 못했습니다') ||
    lower.includes('unable to parse') ||
    lower.includes('invalid json') ||
    lower.includes('unexpected token') ||
    lower.includes('json')
  ) {
    return 'json_parse';
  }
  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    msg.includes('할당량') ||
    msg.includes('한도 초과')
  ) {
    return 'quota_exceeded';
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated') ||
    msg.includes('API 키가 올바르지')
  ) {
    return 'api_key_invalid';
  }
  if (
    lower.includes('gemini_api_key is not configured') ||
    lower.includes('api key is not configured') ||
    lower.includes('api key missing') ||
    msg.includes('API 키가 설정되지') ||
    msg.includes('API 키를 등록')
  ) {
    return 'api_key_missing';
  }
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    msg.includes('사용자가 몰려')
  ) {
    return 'server_busy';
  }
  if (
    msg.includes(WEAK_SIGNAL_TIMEOUT_MESSAGE) ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborted')
  ) {
    return 'timeout';
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('err_internet_disconnected')
  ) {
    return 'network';
  }
  return 'unknown';
}

function getLocalizedParseErrorMessage(lang: 'ko' | 'en' = getActiveLocale()): string {
  return lang === 'en'
    ? 'Unable to parse AI response format. Your photos and tags are preserved—tap Retry or Save to Drafts.'
    : '응답 형식을 해석하지 못했습니다. 사진과 태그는 그대로 유지되니 [다시 판별] 또는 [임시 보관함에 저장]을 이용해 주세요.';
}

/**
 * Safely strips markdown fences / prose, extracts the outermost `{...}` JSON object,
 * and parses it with trailing-comma tolerance.
 */
export function safeParseGeminiJson<T = Record<string, any>>(
  rawText: string,
  lang: 'ko' | 'en' = getActiveLocale()
): T {
  const cleaned = String(rawText || '')
    .replace(/^\uFEFF/, '')
    .trim();

  if (!cleaned) {
    throw new AiClientError(getLocalizedParseErrorMessage(lang), 'json_parse');
  }

  // Strip outer markdown code fences (```json ... ``` or ``` ... ```)
  const strippedFence = cleaned
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const candidates: string[] = [];
  const pushUnique = (val: string) => {
    const v = val.trim();
    if (v && !candidates.includes(v)) candidates.push(v);
  };

  pushUnique(strippedFence);

  const fencedMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    pushUnique(fencedMatch[1]);
  }

  const firstBrace = strippedFence.indexOf('{');
  const lastBrace = strippedFence.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    pushUnique(strippedFence.slice(firstBrace, lastBrace + 1));
  }

  const rawFirstBrace = cleaned.indexOf('{');
  const rawLastBrace = cleaned.lastIndexOf('}');
  if (rawFirstBrace !== -1 && rawLastBrace > rawFirstBrace) {
    pushUnique(cleaned.slice(rawFirstBrace, rawLastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as T;
      }
    } catch {
      try {
        const sanitized = candidate.replace(/,\s*([}\]])/g, '$1');
        const parsed = JSON.parse(sanitized);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as T;
        }
      } catch {
        // try next candidate
      }
    }
  }

  throw new AiClientError(getLocalizedParseErrorMessage(lang), 'json_parse');
}

function asNonEmptyString(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
}

function asNullableString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function asStringArray(val: unknown, maxLen = 10): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, maxLen);
}

function asSafeNumber(val: unknown, fallback = 0, min = 0, max = 100000): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

/**
 * Normalizes a parsed WildEdibleResult object so missing or mistyped fields
 * never cause runtime errors. Unknown safety levels safely default to 'CAUTION'.
 */
export function normalizeWildEdibleResult<T = any>(
  raw: unknown,
  lang: 'ko' | 'en' = getActiveLocale()
): T {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, any>) : {};
  const en = lang === 'en';

  const rawStatus = String(obj.status ?? obj.safetyLevel ?? '').trim().toUpperCase();
  const status: 'EDIBLE' | 'CAUTION' | 'TOXIC' =
    rawStatus === 'EDIBLE' || rawStatus === 'CAUTION' || rawStatus === 'TOXIC'
      ? rawStatus
      : 'CAUTION';

  const fallbackName = en ? 'Uncertain' : '판별 유보';
  const fallbackCategory = en ? 'Wild Plant / Mushroom' : '산야채·버섯';
  const fallbackBasis = en
    ? 'Unable to verify all morphological details from the photo. Please re-verify carefully before any use.'
    : '사진만으로 모든 형태 특징을 단정하기 어렵습니다. 반드시 실물 특징을 재확인하세요.';
  const fallbackDisclaimer = en
    ? 'Wild foraging carries serious poisoning risks. AI identification is for reference only and must be verified by a qualified expert before consumption.'
    : '야생 산나물·버섯 채취는 중독 위험이 따릅니다. AI 판별 결과는 참고용이며 섭취 전 반드시 전문가의 실물 확인을 거쳐야 합니다.';

  const rawDetail = obj.detailed_info && typeof obj.detailed_info === 'object' ? obj.detailed_info : {};
  const rawPrep = obj.preparation && typeof obj.preparation === 'object' ? obj.preparation : {};
  const rawDongui = obj.donguibogam && typeof obj.donguibogam === 'object' ? obj.donguibogam : null;
  const rawPreserv =
    obj.preservation_guide && typeof obj.preservation_guide === 'object' ? obj.preservation_guide : null;
  const rawRecipe = obj.recipe && typeof obj.recipe === 'object' ? obj.recipe : null;

  const normalizedQuickDiff = Array.isArray(obj.quick_diff)
    ? obj.quick_diff
        .filter((row: any) => row && typeof row === 'object')
        .map((row: any) => ({
          feature: asNonEmptyString(row.feature, en ? 'Trait' : '특징'),
          target: asNonEmptyString(row.target, '-'),
          toxic: asNonEmptyString(row.toxic, '-'),
        }))
        .slice(0, 5)
    : null;

  const normalizedVerificationQuestions = Array.isArray(obj.verification_questions)
    ? obj.verification_questions
        .filter((q: any) => q && typeof q === 'object' && asNonEmptyString(q.question))
        .map((q: any, idx: number) => ({
          id: asNonEmptyString(q.id, `q${idx + 1}`),
          question: asNonEmptyString(q.question),
          yes_hint: asNonEmptyString(q.yes_hint, ''),
          no_hint: asNonEmptyString(q.no_hint, ''),
        }))
        .slice(0, 5)
    : [];

  const normalizedCandidateElim = Array.isArray(obj.candidate_elimination)
    ? obj.candidate_elimination
        .filter((c: any) => c && typeof c === 'object' && asNonEmptyString(c.question))
        .map((c: any) => ({
          question: asNonEmptyString(c.question),
          yes_favors: asNonEmptyString(c.yes_favors, ''),
          no_favors: asNonEmptyString(c.no_favors, ''),
        }))
        .slice(0, 3)
    : null;

  const normalized = {
    ...obj,
    name: asNonEmptyString(obj.name, fallbackName),
    scientific_name: asNonEmptyString(obj.scientific_name, ''),
    category: asNonEmptyString(obj.category, fallbackCategory),
    status,
    confidence: Math.round(asSafeNumber(obj.confidence, status === 'CAUTION' ? 0 : 50, 0, 100)),
    basis: asNonEmptyString(obj.basis ?? obj.summary, fallbackBasis),
    similar_toxic_warning: asNullableString(obj.similar_toxic_warning),
    similar_toxic_name: asNullableString(obj.similar_toxic_name),
    similar_toxic_scientific_name: asNullableString(obj.similar_toxic_scientific_name),
    companion_toxic_warning: asNullableString(obj.companion_toxic_warning),
    quick_diff: normalizedQuickDiff && normalizedQuickDiff.length > 0 ? normalizedQuickDiff : null,
    season_warning: asNullableString(obj.season_warning),
    seasonal_mismatch_warning: asNullableString(obj.seasonal_mismatch_warning),
    verification_questions: normalizedVerificationQuestions,
    candidate_elimination:
      normalizedCandidateElim && normalizedCandidateElim.length > 0 ? normalizedCandidateElim : null,
    detailed_info: {
      season: asNonEmptyString(rawDetail.season, '-'),
      habitat: asNonEmptyString(rawDetail.habitat, '-'),
      efficacy: asNonEmptyString(rawDetail.efficacy, '-'),
      side_effects: asNonEmptyString(rawDetail.side_effects, '-'),
      storage: asNonEmptyString(rawDetail.storage, '-'),
    },
    preparation: {
      summary: asNonEmptyString(rawPrep.summary, '-'),
      boiling_time_seconds: asSafeNumber(rawPrep.boiling_time_seconds, 0, 0, 7200),
      soaking_time_minutes: asSafeNumber(rawPrep.soaking_time_minutes, 0, 0, 10080),
      warnings: asNonEmptyString(rawPrep.warnings, ''),
    },
    donguibogam: rawDongui
      ? {
          recorded: Boolean(rawDongui.recorded),
          taste_nature: asNonEmptyString(rawDongui.taste_nature, ''),
          meridian: asNonEmptyString(rawDongui.meridian, ''),
          efficacy: asNonEmptyString(rawDongui.efficacy, ''),
          caution: asNonEmptyString(rawDongui.caution, ''),
        }
      : undefined,
    preservation_guide: rawPreserv
      ? {
          jangajji_ratio: asNonEmptyString(rawPreserv.jangajji_ratio, '-'),
          drying_method: asNonEmptyString(rawPreserv.drying_method, '-'),
          liquor_method: asNonEmptyString(rawPreserv.liquor_method, '-'),
          freezing_tip: asNonEmptyString(rawPreserv.freezing_tip, '-'),
        }
      : undefined,
    recipe:
      status === 'EDIBLE' && rawRecipe && asNonEmptyString(rawRecipe.title)
        ? {
            title: asNonEmptyString(rawRecipe.title),
            difficulty: asNonEmptyString(rawRecipe.difficulty, en ? 'Medium' : '보통'),
            cooking_time_minutes: asSafeNumber(rawRecipe.cooking_time_minutes, 15, 0, 1440),
            ingredients: asStringArray(rawRecipe.ingredients, 20),
            steps: asStringArray(rawRecipe.steps, 20),
          }
        : undefined,
    additional_photo_request: asNullableString(obj.additional_photo_request),
    recommended_next_shots: asStringArray(obj.recommended_next_shots, 5),
    unverified_features: asStringArray(obj.unverified_features, 6),
    prep_tip: status === 'EDIBLE' ? asNullableString(obj.prep_tip) : null,
    key_traits: asStringArray(obj.key_traits, 6),
    disclaimer: asNonEmptyString(obj.disclaimer, fallbackDisclaimer),
    related_candidates: asStringArray(obj.related_candidates, 8),
  };

  return normalized as T;
}

export function buildAiHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...extra,
  };
}

function getEndpointUrl(path: string): string {
  const base = AI_CLIENT_CONFIG.proxyUrl || AI_CLIENT_CONFIG.baseUrl;
  return `${base}${path}`;
}

function mapHttpErrorCode(status: number, message: string, serverCode?: string): AiErrorCode {
  if (
    serverCode &&
    [
      'json_parse',
      'api_key_missing',
      'api_key_invalid',
      'quota_exceeded',
      'server_busy',
      'timeout',
      'offline',
      'network',
      'unknown',
    ].includes(serverCode)
  ) {
    return serverCode as AiErrorCode;
  }
  const lower = message.toLowerCase();
  if (status === 429 || lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return 'quota_exceeded';
  }
  if (status === 503 || lower.includes('503') || lower.includes('unavailable') || lower.includes('overloaded')) {
    return 'server_busy';
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    status === 401 ||
    status === 403
  ) {
    return 'api_key_invalid';
  }
  if (lower.includes('gemini_api_key is not configured') || lower.includes('api key is not configured')) {
    return 'api_key_missing';
  }
  return 'unknown';
}

async function postJson<T>(
  path: string,
  body: unknown,
  fallbackError: string,
  timeoutMs: number = AI_CLIENT_CONFIG.timeoutMs
): Promise<T> {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);
  const lang = getActiveLocale();

  try {
    const res = await fetch(getEndpointUrl(path), {
      method: 'POST',
      headers: buildAiHeaders(),
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawBody = await res.text();
    const trimmedRaw = (rawBody || '').trim();
    const looksLikeHtml =
      trimmedRaw.startsWith('<!DOCTYPE') ||
      trimmedRaw.startsWith('<html') ||
      trimmedRaw.startsWith('<HTML');

    // Static hosting (e.g. GitHub Pages) returns 404 HTML when no backend & no local API key exist
    if ((res.status === 404 || res.status === 405) && looksLikeHtml) {
      recordSystemEvent('판별 실패', `${path} 정적 배포 환경에서 Gemini API 키가 미설정 상태입니다.`);
      throw new AiClientError(
        lang === 'en'
          ? 'Gemini API key is not configured. Please enter your Gemini API key in Settings.'
          : 'Gemini API 키가 설정되지 않았습니다. 우측 메뉴(설정)에서 개인 Gemini API 키를 등록해 주세요.',
        'api_key_missing',
        res.status
      );
    }

    let data: any = {};
    if (trimmedRaw) {
      if (!res.ok) {
        try {
          data = JSON.parse(trimmedRaw);
        } catch {
          data = {};
        }
        const errMessage = data?.error || fallbackError;
        const code = mapHttpErrorCode(res.status, String(errMessage), data?.errorCode);
        throw new AiClientError(String(errMessage), code, res.status);
      }

      try {
        data = safeParseGeminiJson<any>(trimmedRaw, lang);
      } catch (parseErr) {
        recordSystemEvent('판별 실패', `${path} 응답 JSON 형식 해석에 실패했습니다.`);
        throw parseErr;
      }
    }

    if (!res.ok) {
      const errMessage = data?.error || fallbackError;
      const code = mapHttpErrorCode(res.status, String(errMessage), data?.errorCode);
      throw new AiClientError(String(errMessage), code, res.status);
    }
    return data as T;
  } catch (err: any) {
    if (err instanceof AiClientError) {
      throw err;
    }
    if (err?.name === 'AbortError') {
      throw new AiTimeoutError(WEAK_SIGNAL_TIMEOUT_MESSAGE);
    }
    const code = classifyAiError(err);
    const msg =
      code === 'network'
        ? lang === 'en'
          ? 'Network connection failed. Please check your signal and try again.'
          : '네트워크 연결에 실패했습니다. 통신 상태를 확인한 뒤 다시 시도해 주세요.'
        : err?.message || fallbackError;
    throw new AiClientError(msg, code);
  } finally {
    clearTimeout(timerId);
  }
}

// ============================================================
// Direct Gemini REST API Caller (used when localStorage API key is set)
// ============================================================

async function callDirectGeminiApi(
  apiKey: string,
  parts: Array<Record<string, unknown>>,
  options: {
    expectJson: boolean;
    temperature?: number;
    timeoutMs?: number;
  }
): Promise<string> {
  const modelsToTry = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  const lang = getActiveLocale();
  const timeoutMs = options.timeoutMs ?? AI_CLIENT_CONFIG.timeoutMs;

  let lastError: AiClientError | null = null;

  for (const modelName of modelsToTry) {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;

      const generationConfig: Record<string, unknown> = {
        temperature: options.temperature ?? 0.2,
      };
      if (options.expectJson) {
        generationConfig.responseMimeType = 'application/json';
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig,
        }),
        signal: controller.signal,
      });

      const rawText = await res.text();
      let payload: any = null;
      try {
        payload = rawText ? JSON.parse(rawText) : null;
      } catch {
        payload = null;
      }

      if (!res.ok) {
        const apiMsg = String(payload?.error?.message || rawText || '');
        const code = mapHttpErrorCode(res.status, apiMsg);

        if (code === 'server_busy') {
          lastError = new AiClientError(
            lang === 'en'
              ? 'AI server is currently busy. Please try again shortly.'
              : '현재 AI 서버에 사용자가 몰려 있습니다. 잠시 후 다시 시도해 주세요.',
            'server_busy',
            res.status
          );
          continue; // try fallback model
        }
        if (code === 'quota_exceeded') {
          throw new AiClientError(
            lang === 'en'
              ? 'API quota exceeded (429). Please try again shortly.'
              : '잠시 후 다시 시도해 주세요(API 호출 한도 초과).',
            'quota_exceeded',
            429
          );
        }
        if (code === 'api_key_invalid') {
          throw new AiClientError(
            lang === 'en'
              ? 'Your Gemini API key is invalid or unauthorized. Please check Settings.'
              : '등록된 Gemini API 키가 올바르지 않거나 권한이 없습니다. 설정에서 키를 다시 확인해 주세요.',
            'api_key_invalid',
            res.status
          );
        }
        throw new AiClientError(
          lang === 'en'
            ? 'AI request failed. Please try again shortly.'
            : 'AI 요청 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
          code,
          res.status
        );
      }

      const textParts: string[] = Array.isArray(payload?.candidates?.[0]?.content?.parts)
        ? payload.candidates[0].content.parts
            .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
            .filter(Boolean)
        : [];
      const combinedText = textParts.join('\n').trim();
      if (!combinedText) {
        throw new AiClientError(getLocalizedParseErrorMessage(lang), 'json_parse');
      }
      return combinedText;
    } catch (err: any) {
      if (err instanceof AiClientError) {
        if (err.code === 'server_busy') {
          lastError = err;
          continue;
        }
        throw err;
      }
      if (err?.name === 'AbortError') {
        throw new AiTimeoutError(WEAK_SIGNAL_TIMEOUT_MESSAGE);
      }
      const code = classifyAiError(err);
      throw new AiClientError(
        code === 'network'
          ? lang === 'en'
            ? 'Network connection failed. Please check your signal and try again.'
            : '네트워크 연결에 실패했습니다. 통신 상태를 확인한 뒤 다시 시도해 주세요.'
          : err?.message ||
              (lang === 'en' ? 'AI request failed.' : 'AI 요청 처리 중 오류가 발생했습니다.'),
        code
      );
    } finally {
      clearTimeout(timerId);
    }
  }

  throw (
    lastError ||
    new AiClientError(
      lang === 'en'
        ? 'AI server is currently busy. Please try again shortly.'
        : '현재 AI 서버에 사용자가 몰려 있습니다. 잠시 후 다시 시도해 주세요.',
      'server_busy',
      503
    )
  );
}

function getClientSeasonContext(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  let season = '겨울철';
  if (month >= 3 && month <= 5) season = '봄철';
  else if (month >= 6 && month <= 8) season = '여름철';
  else if (month >= 9 && month <= 11) season = '가을철';
  return `${year}-${month}-${day} (${season}, month ${month})`;
}

const DIRECT_WILD_EDIBLE_JSON_SHAPE = `{
  "name": "string",
  "scientific_name": "Latin binomial string",
  "category": "string",
  "status": "EDIBLE | CAUTION | TOXIC",
  "confidence": 0-100,
  "basis": "detailed morphological rationale",
  "similar_toxic_warning": "string or null",
  "similar_toxic_name": "string or null",
  "similar_toxic_scientific_name": "Latin name or null",
  "companion_toxic_warning": "string or null",
  "quick_diff": [{ "feature": "string", "target": "string", "toxic": "string" }],
  "detailed_info": { "season": "string", "habitat": "string", "efficacy": "string", "side_effects": "string", "storage": "string" },
  "preparation": { "summary": "string", "boiling_time_seconds": 0, "soaking_time_minutes": 0, "warnings": "string" },
  "recipe": { "title": "string", "difficulty": "string", "cooking_time_minutes": 15, "ingredients": ["string"], "steps": ["string"] },
  "donguibogam": { "recorded": false, "taste_nature": "string", "meridian": "string", "efficacy": "string", "caution": "string" },
  "preservation_guide": { "jangajji_ratio": "string", "drying_method": "string", "liquor_method": "string", "freezing_tip": "string" },
  "additional_photo_request": "string or null",
  "recommended_next_shots": ["string"],
  "unverified_features": ["string"],
  "prep_tip": "string or null (MUST be null if CAUTION or TOXIC)",
  "key_traits": ["string"],
  "season_warning": "string or null",
  "seasonal_mismatch_warning": "string or null",
  "verification_questions": [{ "id": "q1", "question": "string", "yes_hint": "string", "no_hint": "string" }],
  "candidate_elimination": [{ "question": "string", "yes_favors": "string", "no_favors": "string" }],
  "disclaimer": "safety disclaimer string",
  "related_candidates": ["string"]
}`;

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
  const lang = getActiveLocale();
  const payload: {
    images: IdentifyImageInput[];
    habitatTags?: string[];
    sizeScale?: string;
    growthStage?: string;
    sensoryNotes?: SensoryNotesInput;
    conservativeMode?: boolean;
    feedbackRules?: string;
    currentMonth: number;
    language: 'ko' | 'en';
  } = {
    images,
    currentMonth: new Date().getMonth() + 1,
    language: lang,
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

  // Constellation Phase 4: Inject up to 20 concise user correction/exception rules (<= 1,200 chars)
  const feedbackCtx = buildFeedbackPromptContext();
  if (feedbackCtx.text) {
    payload.feedbackRules = feedbackCtx.text;
  }

  // Direct Gemini REST API path when no proxy is configured and user has a personal key in Settings
  const localApiKey = !AI_CLIENT_CONFIG.proxyUrl ? getStoredGeminiApiKey() : '';
  if (localApiKey) {
    const isEnglish = lang === 'en';
    const contextLines: string[] = [];
    if (payload.habitatTags?.length) contextLines.push(`Habitat tags: ${payload.habitatTags.join(', ')}`);
    if (payload.sizeScale) contextLines.push(`Size scale: ${payload.sizeScale}`);
    if (payload.growthStage) contextLines.push(`Growth stage: ${payload.growthStage}`);
    if (payload.sensoryNotes) {
      const sParts = [
        payload.sensoryNotes.scent ? `Scent: ${payload.sensoryNotes.scent}` : '',
        payload.sensoryNotes.sap ? `Sap: ${payload.sensoryNotes.sap}` : '',
        payload.sensoryNotes.texture ? `Texture: ${payload.sensoryNotes.texture}` : '',
      ].filter(Boolean);
      if (sParts.length) contextLines.push(`Sensory notes: ${sParts.join(' / ')}`);
    }
    if (payload.conservativeMode) {
      contextLines.push(
        'CONSERVATIVE MODE: Prioritize toxic lookalike suspicion. Never guess unseen parts; list them in unverified_features. If uncertain, return CAUTION or TOXIC with lower confidence.'
      );
    }

    const prompt = `${
      isEnglish
        ? 'IMPORTANT: Output ALL JSON string values strictly in natural English. Do NOT output Korean text. Keep status strictly EDIBLE, CAUTION, or TOXIC.'
        : '모든 JSON 문자열 값은 정확하고 간결한 한국어로 작성하세요. status는 반드시 EDIBLE, CAUTION, TOXIC 중 하나로 지정하세요.'
    }
You are a Korean forest ecology, wild edible plants, medicinal herbs, and mycology safety specialist.
Current date/season: ${getClientSeasonContext()}
${contextLines.length ? `Field context:\n${contextLines.join('\n')}\n` : ''}${feedbackCtx.text ? `${feedbackCtx.text}\n` : ''}
Analyze the provided ${images.length} photo(s) thoroughly and return ONLY a single valid JSON object matching this exact schema (no markdown, no extra prose):
${DIRECT_WILD_EDIBLE_JSON_SHAPE}
Safety rules:
- If status is CAUTION or TOXIC, omit recipe and set prep_tip to null.
- Include lookalike toxic warnings, quick_diff (up to 3 rows), verification_questions (2-3 Yes/No checks), and unverified_features.`;

    const parts: Array<Record<string, unknown>> = [
      { text: prompt },
      ...images.map((img) => ({
        inlineData: {
          mimeType: img.mimeType || 'image/jpeg',
          data: img.data,
        },
      })),
    ];

    const rawText = await callDirectGeminiApi(localApiKey, parts, {
      expectJson: true,
      temperature: 0.2,
    });
    const parsed = safeParseGeminiJson<Record<string, any>>(rawText, lang);
    return normalizeWildEdibleResult<T>(parsed, lang);
  }

  const rawResult = await postJson<T>(
    AI_CLIENT_CONFIG.endpoints.identify,
    payload,
    lang === 'en' ? 'Photo identification failed.' : '사진 분석에 실패했습니다.'
  );
  return normalizeWildEdibleResult<T>(rawResult, lang);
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
  const lang = getActiveLocale();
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

  const localApiKey = !AI_CLIENT_CONFIG.proxyUrl ? getStoredGeminiApiKey() : '';
  let freshData: T;
  if (localApiKey) {
    const isEnglish = lang === 'en';
    const prompt = `${
      isEnglish
        ? 'IMPORTANT: Output ALL JSON string values strictly in natural English. Do NOT output Korean text. Keep status strictly EDIBLE, CAUTION, or TOXIC.'
        : '모든 JSON 문자열 값은 정확하고 간결한 한국어로 작성하세요. status는 반드시 EDIBLE, CAUTION, TOXIC 중 하나로 지정하세요.'
    }
You are a Korean forest ecology, wild edible plants, medicinal herbs, and mycology safety specialist.
Current date/season: ${getClientSeasonContext()}
Analyze ONLY the exact queried species/term: "${trimmed}".
Return ONLY a single valid JSON object matching this exact schema (no markdown, no extra prose):
${DIRECT_WILD_EDIBLE_JSON_SHAPE}`;

    const rawText = await callDirectGeminiApi(localApiKey, [{ text: prompt }], {
      expectJson: true,
      temperature: 0.2,
    });
    const parsed = safeParseGeminiJson<Record<string, any>>(rawText, lang);
    freshData = normalizeWildEdibleResult<T>(parsed, lang);
  } else {
    const rawResult = await postJson<T>(
      AI_CLIENT_CONFIG.endpoints.search,
      { query: trimmed, language: lang },
      lang === 'en' ? 'Search request failed.' : '검색에 실패했습니다.'
    );
    freshData = normalizeWildEdibleResult<T>(rawResult, lang);
  }

  setCachedSearchResult(trimmed, freshData);
  return {
    data: freshData,
    fromCache: false,
    cachedAt: Date.now(),
  };
}

export async function requestCustomRecipe<T = any>(query: string): Promise<T> {
  const res = await searchWildEdible<T>(query.trim(), { bypassCache: true });
  return res.data;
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
  const lang = getActiveLocale();
  const localApiKey = !AI_CLIENT_CONFIG.proxyUrl ? getStoredGeminiApiKey() : '';
  if (localApiKey) {
    const isEnglish = lang === 'en';
    const prompt = `${
      isEnglish
        ? 'IMPORTANT: Write ALL JSON string values strictly in natural English. Keep status strictly EDIBLE, CAUTION, or TOXIC.'
        : '모든 JSON 문자열 값은 간결하고 명확한 한국어로 작성하세요. status는 EDIBLE, CAUTION, TOXIC 중 하나로 지정하세요.'
    }
Re-evaluate safety status and confidence based on the 1st-pass result and user's on-site Yes/No/Unknown answers.
Never upgrade TOXIC to EDIBLE from text answers alone.
Previous result: ${JSON.stringify(previousResult)}
User answers: ${JSON.stringify(answers)}
Return ONLY a valid JSON object:
{"status":"EDIBLE|CAUTION|TOXIC","confidence":0-100,"reverification_summary":"string","final_safety_guidance":"string","basis":"string","similar_toxic_warning":"string or null","season_warning":"string or null","additional_photo_request":"string or null","recommended_next_shots":["string"],"disclaimer":"string"}`;

    const rawText = await callDirectGeminiApi(localApiKey, [{ text: prompt }], {
      expectJson: true,
      temperature: 0.2,
    });
    return safeParseGeminiJson<T>(rawText, lang);
  }

  return postJson<T>(
    AI_CLIENT_CONFIG.endpoints.reverify,
    { previousResult, answers, language: lang },
    lang === 'en' ? 'AI re-verification failed.' : 'AI 재판정에 실패했습니다.'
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
  const lang = getActiveLocale();
  const localApiKey = !AI_CLIENT_CONFIG.proxyUrl ? getStoredGeminiApiKey() : '';
  if (localApiKey) {
    const ctx = (resultContext || {}) as Record<string, any>;
    const status = String(ctx.status || 'CAUTION').toUpperCase();
    const confidence = Number(ctx.confidence ?? 0);
    const safetyRestricted = status === 'CAUTION' || status === 'TOXIC' || confidence < 80;
    const isEnglish = lang === 'en';
    const recentHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .map((m) => `${m.role === 'user' ? 'User' : 'AI'}: ${m.text}`)
          .join('\n')
      : '';
    const prompt = `You are a Korean wild plant/mushroom field safety guide.
Context: ${JSON.stringify({ name: ctx.name, scientific_name: ctx.scientific_name, status, confidence, basis: ctx.basis, similar_toxic_name: ctx.similar_toxic_name })}
${recentHistory ? `History:\n${recentHistory}\n` : ''}
${
  safetyRestricted
    ? 'STRICT SAFETY LOCK: Status is CAUTION/TOXIC or confidence < 80%. NEVER provide eating, cooking, recipe, or storage instructions. Only give safety warnings and recommend expert verification or additional photos.'
    : 'Safety principle: Mention any lookalike or overconsumption caution briefly if relevant.'
}
${isEnglish ? 'Answer strictly in natural English in 3-4 concise sentences.' : '반드시 3~4줄 이내의 간결한 한국어로 답변하세요.'}
Question: ${question.trim()}`;

    const answer = await callDirectGeminiApi(localApiKey, [{ text: prompt }], {
      expectJson: false,
      temperature: 0.3,
    });
    return { answer, safetyRestricted };
  }

  return postJson<FollowupResponse>(
    AI_CLIENT_CONFIG.endpoints.followup,
    { resultContext, question, history, language: lang },
    lang === 'en' ? 'Failed to fetch AI answer.' : 'AI 답변을 가져오지 못했습니다.'
  );
}
