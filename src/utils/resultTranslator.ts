/**
 * Automatic English Translation Fallback for Result Objects (EN Mode)
 *
 * When the active locale is 'en' and a search/scan/cached result still contains
 * Korean text ([가-힣]):
 *  1. Checks `en` localStorage cache first (0 API calls)
 *  2. If user has a Gemini API key in localStorage, translates directly via Gemini REST API
 *     (works on GitHub Pages static deployment without backend)
 *  3. Otherwise attempts backend `/api/translate` if available
 *  4. Stores translated result into `en` cache so subsequent views are instant
 */

import { getStoredGeminiApiKey } from './apiKeyStorage.ts';
import {
  AI_CLIENT_CONFIG,
  getCachedSearchResult,
  setCachedSearchResult,
} from '../services/aiClient.ts';

const KOREAN_REGEX = /[가-힣]/;

export function hasKoreanTextInResult(result: Record<string, any> | null | undefined): boolean {
  if (!result || typeof result !== 'object') return false;
  const fields: Array<unknown> = [
    result.name,
    result.category,
    result.basis,
    result.similar_toxic_name,
    result.similar_toxic_warning,
    result.companion_toxic_warning,
    result.season_warning,
    result.seasonal_mismatch_warning,
    result.additional_photo_request,
    result.prep_tip,
    result.disclaimer,
    result.detailed_info?.season,
    result.detailed_info?.habitat,
    result.detailed_info?.efficacy,
    result.detailed_info?.side_effects,
    result.detailed_info?.storage,
    result.preparation?.summary,
    result.preparation?.warnings,
    result.recipe?.title,
    result.donguibogam?.efficacy,
    result.donguibogam?.caution,
  ];
  if (fields.some((v) => typeof v === 'string' && KOREAN_REGEX.test(v))) {
    return true;
  }
  if (Array.isArray(result.key_traits) && result.key_traits.some((s: unknown) => typeof s === 'string' && KOREAN_REGEX.test(s))) {
    return true;
  }
  if (Array.isArray(result.quick_diff) && result.quick_diff.some((r: any) => KOREAN_REGEX.test(`${r?.feature || ''} ${r?.target || ''} ${r?.toxic || ''}`))) {
    return true;
  }
  return false;
}

function buildTranslationPrompt(result: Record<string, any>): string {
  return `IMPORTANT: The user's app language is English (en). Translate ALL Korean string values in the following JSON object into clear, concise, natural botanical English.
Rules:
- Preserve the exact JSON structure, keys, numbers, booleans, and null values.
- Keep "status" strictly as "EDIBLE", "CAUTION", or "TOXIC".
- Keep "scientific_name" and "data_source" and "image_url" and "image_credit" unchanged.
- Do NOT output any Korean characters anywhere in the returned JSON.
- Output ONLY valid JSON.

JSON to translate:
${JSON.stringify(result)}`;
}

function safeParseJsonObject(raw: string): Record<string, any> | null {
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    const candidate = fenced?.[1]?.trim() || (start !== -1 && end > start ? raw.slice(start, end + 1) : '');
    if (!candidate) return null;
    try {
      return JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1'));
    } catch {
      return null;
    }
  }
}

export async function autoTranslateResultToEnglish<T extends Record<string, any>>(
  result: T
): Promise<T | null> {
  if (!result || !hasKoreanTextInResult(result)) return null;

  const cacheKey = `en_tr::${String(result.scientific_name || result.name || '').trim()}`;
  if (cacheKey !== 'en_tr::') {
    const cached = getCachedSearchResult<T>(cacheKey, 'en');
    if (cached?.data && !hasKoreanTextInResult(cached.data)) {
      return {
        ...result,
        ...cached.data,
        data_source: result.data_source ?? cached.data.data_source,
        image_url: result.image_url ?? cached.data.image_url,
        image_credit: result.image_credit ?? cached.data.image_credit,
      };
    }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const prompt = buildTranslationPrompt(result);
  let translated: Record<string, any> | null = null;

  // Path A: Direct Gemini REST API using user's localStorage key (works on GitHub Pages)
  const localApiKey = getStoredGeminiApiKey();
  if (localApiKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          localApiKey
        )}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1,
            },
          }),
          signal: controller.signal,
        });
        if (res.ok) {
          const json = await res.json();
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          translated = safeParseJsonObject(text);
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      translated = null;
    }
  }

  // Path B: Backend `/api/translate` fallback (works in local dev / server deployments)
  if (!translated) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      try {
        const res = await fetch(`${AI_CLIENT_CONFIG.baseUrl}/api/translate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ result, targetLanguage: 'en' }),
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === 'object' && data.name) {
            translated = data;
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      translated = null;
    }
  }

  if (!translated || typeof translated !== 'object') {
    return null;
  }

  const merged: T = {
    ...result,
    ...translated,
    // Always preserve safety status enum & non-translatable metadata
    status:
      translated.status === 'EDIBLE' ||
      translated.status === 'CAUTION' ||
      translated.status === 'TOXIC'
        ? translated.status
        : result.status,
    scientific_name: result.scientific_name || translated.scientific_name || '',
    data_source: result.data_source,
    image_url: result.image_url ?? translated.image_url ?? null,
    image_credit: result.image_credit ?? translated.image_credit ?? null,
    wiki_query: result.wiki_query ?? translated.wiki_query ?? null,
    wiki_page_url: result.wiki_page_url ?? translated.wiki_page_url ?? null,
  };

  if (cacheKey !== 'en_tr::') {
    setCachedSearchResult(cacheKey, merged, 'en');
  }

  return merged;
}
