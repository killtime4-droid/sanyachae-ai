/**
 * Constellation Phase 4: User Correction / Exception Rule Prompt Injector
 *
 * Extracts up to 20 concise species rules from `userOverrides` (highest priority)
 * and `userSpeciesDb` (verified offline entries), strictly capped to <= 1,200 chars
 * so Gemini photo identification learns from user corrections at zero extra cost
 * without bloating prompt tokens.
 */

import {
  getUserOverrides,
  getUserSpeciesDb,
  normalizeSpeciesLookupKey,
} from './userSpeciesDb.ts';

export const MAX_INJECTED_FEEDBACK_RULES = 20;
export const MAX_INJECTED_FEEDBACK_CHARS = 1200;

export interface FeedbackPromptContext {
  text: string;
  ruleCount: number;
}

function truncateNote(raw: string | undefined | null, maxLen = 46): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

export function buildFeedbackPromptContext(): FeedbackPromptContext {
  const overrides = getUserOverrides();
  const userSpecies = getUserSpeciesDb();

  if (overrides.length === 0 && userSpecies.length === 0) {
    return { text: '', ruleCount: 0 };
  }

  const seenKeys = new Set<string>();
  const lines: string[] = [];

  // 1st priority: userOverrides (explicit user corrections & confusion notes)
  for (const ov of overrides) {
    if (lines.length >= MAX_INJECTED_FEEDBACK_RULES) break;
    const sci = (ov.scientificName || '').trim();
    const label = [ov.nameKo, ov.nameEn].filter(Boolean).join('/');
    const dedupKey = normalizeSpeciesLookupKey(sci || ov.nameKo || ov.nameEn || ov.key);
    if (!dedupKey || seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    const note = truncateNote(ov.cautionKo || ov.cautionEn || ov.summaryKo || ov.summaryEn);
    const idPart = sci ? (label ? `${sci} (${label})` : sci) : label || ov.key;
    const line = note ? `- ${idPart} [USER_EDIT]: ${note}` : `- ${idPart} [USER_EDIT]`;
    lines.push(line);
  }

  // 2nd priority: userSpeciesDb (user-verified offline species)
  for (const sp of userSpecies) {
    if (lines.length >= MAX_INJECTED_FEEDBACK_RULES) break;
    const sci = (sp.scientificName || '').trim();
    const label = [sp.nameKo, sp.nameEn].filter(Boolean).join('/');
    const dedupKey = normalizeSpeciesLookupKey(sci || sp.nameKo || sp.nameEn);
    if (!dedupKey || seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    const note = truncateNote(
      sp.distinguishKo || sp.distinguishEn || sp.lookalikeKo || sp.lookalikeEn
    );
    const idPart = sci ? (label ? `${sci} (${label})` : sci) : label;
    if (!idPart) continue;
    const line = note
      ? `- ${idPart} [${sp.safetyLevel}]: ${note}`
      : `- ${idPart} [${sp.safetyLevel}]`;
    lines.push(line);
  }

  if (lines.length === 0) {
    return { text: '', ruleCount: 0 };
  }

  const header =
    '[User Field Correction Notes (reference only; never downgrade real toxic risks)]:';
  let result = header;
  let included = 0;

  for (const line of lines) {
    const candidate = `${result}\n${line}`;
    if (candidate.length > MAX_INJECTED_FEEDBACK_CHARS) {
      break;
    }
    result = candidate;
    included += 1;
  }

  if (included === 0) {
    return { text: '', ruleCount: 0 };
  }

  return { text: result, ruleCount: included };
}

export function getInjectedRuleCount(): number {
  return buildFeedbackPromptContext().ruleCount;
}
