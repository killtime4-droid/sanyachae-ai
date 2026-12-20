/**
 * Dual Cross-Check Engine (Gemini + Pl@ntNet)
 *
 * Compares the top-1 scientific name proposed by Pl@ntNet against Gemini's
 * identified scientific name (normalized genus/species level) and returns:
 * - `matched`: Both models agree on the same species (or same genus when species epithet is absent)
 * - `mismatch`: Models disagree -> triggers highest-level safety alert
 * - `single`: Pl@ntNet key not configured or unavailable -> Gemini-only scan
 */

import type { PlantNetIdentifyResult } from './plantnetClient.ts';

export type CrossCheckStatus = 'matched' | 'mismatch' | 'single';

export interface CrossCheckSummary {
  status: CrossCheckStatus;
  geminiScientificName: string;
  geminiConfidence: number;
  plantnetScientificName: string | null;
  plantnetConfidence: number | null;
  plantnetCommonName: string | null;
  matchLevel: 'species' | 'genus' | 'none';
}

export interface NormalizedBinomial {
  full: string;
  genus: string;
  epithet: string;
}

export function normalizeBinomial(raw: string | null | undefined): NormalizedBinomial {
  const cleaned = String(raw || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(?:var|subsp|ssp|f|cf|aff|sp|spp)\.?\b/gi, ' ')
    .replace(/[^A-Za-z\s-]/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

  if (!cleaned) {
    return { full: '', genus: '', epithet: '' };
  }

  const parts = cleaned.split(' ').filter(Boolean);
  const genus = parts[0] || '';
  const epithet = parts[1] || '';
  const full = epithet ? `${genus} ${epithet}` : genus;
  return { full, genus, epithet };
}

export function evaluateDualCrossCheck(params: {
  geminiScientificName?: string | null;
  geminiConfidence?: number;
  plantnetResult?: PlantNetIdentifyResult | null;
}): CrossCheckSummary {
  const geminiSciRaw = String(params.geminiScientificName || '').trim();
  const geminiConf = Number.isFinite(Number(params.geminiConfidence))
    ? Math.max(0, Math.min(100, Math.round(Number(params.geminiConfidence))))
    : 0;

  const pnTop = params.plantnetResult?.topMatch || null;
  if (!pnTop || !pnTop.scientificName) {
    return {
      status: 'single',
      geminiScientificName: geminiSciRaw,
      geminiConfidence: geminiConf,
      plantnetScientificName: null,
      plantnetConfidence: null,
      plantnetCommonName: null,
      matchLevel: 'none',
    };
  }

  const gNorm = normalizeBinomial(geminiSciRaw);
  const pNorm = normalizeBinomial(pnTop.scientificName);

  let status: CrossCheckStatus = 'mismatch';
  let matchLevel: 'species' | 'genus' | 'none' = 'none';

  if (gNorm.full && pNorm.full) {
    if (gNorm.full === pNorm.full) {
      status = 'matched';
      matchLevel = gNorm.epithet ? 'species' : 'genus';
    } else if (
      gNorm.genus &&
      pNorm.genus &&
      gNorm.genus === pNorm.genus &&
      (!gNorm.epithet || !pNorm.epithet)
    ) {
      status = 'matched';
      matchLevel = 'genus';
    } else {
      status = 'mismatch';
      matchLevel = gNorm.genus && gNorm.genus === pNorm.genus ? 'genus' : 'none';
    }
  } else {
    status = 'mismatch';
    matchLevel = 'none';
  }

  return {
    status,
    geminiScientificName: geminiSciRaw || '-',
    geminiConfidence: geminiConf,
    plantnetScientificName: pnTop.scientificName,
    plantnetConfidence: pnTop.score,
    plantnetCommonName: pnTop.commonNames[0] || null,
    matchLevel,
  };
}
