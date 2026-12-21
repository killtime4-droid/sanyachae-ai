/**
 * Constellation Phase 5: Lightweight Korean Chosung & Space-Insensitive Smart Search
 *
 * - Supports Hangul initial consonant (초성) queries such as `ㄱㅁ` -> `곰취`, `ㄱㅁㅂㅊ` -> `곰보배추`
 * - Supports space-insensitive & case-insensitive substring matching for ko/en/Latin names
 * - Zero external dependencies, 100% offline-ready
 */

const CHOSUNG_LIST = [
  'ㄱ',
  'ㄲ',
  'ㄴ',
  'ㄷ',
  'ㄸ',
  'ㄹ',
  'ㅁ',
  'ㅂ',
  'ㅃ',
  'ㅅ',
  'ㅆ',
  'ㅇ',
  'ㅈ',
  'ㅉ',
  'ㅊ',
  'ㅋ',
  'ㅌ',
  'ㅍ',
  'ㅎ',
] as const;

const HANGUL_BASE = 0xac00;
const HANGUL_END = 0xd7a3;
const CHOSUNG_ONLY_REGEX = /^[ㄱ-ㅎ]+$/;

/**
 * Strips whitespace & punctuation and lowercases text for space-insensitive matching.
 */
export function normalizeCompactSearch(text: string | null | undefined): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s\-_·.,()/]+/g, '');
}

/**
 * Extracts Hangul initial consonants (초성) while keeping existing jamo & alphanumeric chars.
 * Example: "곰취 (Ligularia)" -> "ㄱㅊligularia"
 */
export function extractChosung(text: string | null | undefined): string {
  const input = String(text || '');
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= HANGUL_BASE && code <= HANGUL_END) {
      const idx = Math.floor((code - HANGUL_BASE) / 588);
      out += CHOSUNG_LIST[idx] || '';
    } else {
      const ch = input[i];
      if (!/[\s\-_·.,()/]/.test(ch)) {
        out += ch.toLowerCase();
      }
    }
  }
  return out;
}

/**
 * Returns true if the query (ignoring whitespace) consists solely of Hangul consonants (ㄱ~ㅎ).
 */
export function isChosungQuery(query: string | null | undefined): boolean {
  const compact = String(query || '').replace(/\s+/g, '');
  return compact.length > 0 && CHOSUNG_ONLY_REGEX.test(compact);
}

/**
 * Evaluates whether `query` matches any of the candidate target strings
 * via space-insensitive substring OR Korean chosung search.
 */
export function matchesSmartKoreanQuery(
  query: string | null | undefined,
  targets: Array<string | null | undefined>
): boolean {
  const compactQuery = normalizeCompactSearch(query);
  if (!compactQuery) return true;

  const chosungMode = isChosungQuery(query);
  const compactChosungQuery = String(query || '').replace(/\s+/g, '');

  for (const target of targets) {
    if (!target) continue;
    if (chosungMode) {
      if (extractChosung(target).includes(compactChosungQuery)) {
        return true;
      }
    } else {
      if (normalizeCompactSearch(target).includes(compactQuery)) {
        return true;
      }
    }
  }
  return false;
}
