/**
 * Pl@ntNet API v2 Client & Local-Only Key Storage (Free 500 req/day)
 *
 * - Calls `https://my-api.plantnet.org/v2/identify/all?api-key={key}` ONLY when
 *   the user has saved a personal Pl@ntNet API key in localStorage.
 * - Uses 8-second timeout and silently returns `null` when key is missing,
 *   offline, or request fails so Gemini single-model identification never blocks.
 */

const PLANTNET_API_KEY_STORAGE_KEY = 'sanyachae_plantnet_api_key_v1';
const PLANTNET_API_ENDPOINT = 'https://my-api.plantnet.org/v2/identify/all';
const PLANTNET_TIMEOUT_MS = 8000;

export function getStoredPlantNetApiKey(): string {
  try {
    const raw = localStorage.getItem(PLANTNET_API_KEY_STORAGE_KEY);
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function setStoredPlantNetApiKey(key: string): void {
  const cleaned = key.trim();
  try {
    if (!cleaned) {
      localStorage.removeItem(PLANTNET_API_KEY_STORAGE_KEY);
      return;
    }
    localStorage.setItem(PLANTNET_API_KEY_STORAGE_KEY, cleaned);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearStoredPlantNetApiKey(): void {
  try {
    localStorage.removeItem(PLANTNET_API_KEY_STORAGE_KEY);
  } catch {
    // Ignore errors
  }
}

export function maskPlantNetApiKey(key: string): string {
  const cleaned = key.trim();
  if (!cleaned) return '';
  const tail = cleaned.length >= 4 ? cleaned.slice(-4) : cleaned;
  return `••••${tail}`;
}

export interface PlantNetCandidate {
  scientificName: string;
  score: number; // 0..100 integer percentage
  commonNames: string[];
  family: string;
  genus: string;
}

export interface PlantNetIdentifyResult {
  topMatch: PlantNetCandidate;
  candidates: PlantNetCandidate[];
}

function base64ToBlob(base64Data: string, mimeType: string): Blob {
  const cleaned = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const binary = atob(cleaned);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'image/jpeg' });
}

export async function identifyWithPlantNet(
  images: Array<{ data: string; mimeType: string }>
): Promise<PlantNetIdentifyResult | null> {
  const apiKey = getStoredPlantNetApiKey();
  if (!apiKey || !Array.isArray(images) || images.length === 0) {
    return null;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), PLANTNET_TIMEOUT_MS);

  try {
    const formData = new FormData();
    const usableImages = images.slice(0, 3);
    usableImages.forEach((img, idx) => {
      const mime = img.mimeType || 'image/jpeg';
      const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
      const blob = base64ToBlob(img.data, mime);
      formData.append('images', blob, `scan_${idx + 1}.${ext}`);
      formData.append('organs', 'auto');
    });

    const url = `${PLANTNET_API_ENDPOINT}?api-key=${encodeURIComponent(apiKey)}&nb-results=3`;
    const res = await fetch(url, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });

    if (!res.ok) {
      return null;
    }

    const json: Record<string, any> = await res.json();
    const rawResults = Array.isArray(json?.results) ? json.results : [];
    if (rawResults.length === 0) {
      return null;
    }

    const candidates: PlantNetCandidate[] = rawResults
      .slice(0, 3)
      .map((item: any): PlantNetCandidate | null => {
        const species = item?.species;
        if (!species || typeof species !== 'object') return null;
        const sci = String(
          species.scientificNameWithoutAuthor || species.scientificName || ''
        ).trim();
        if (!sci) return null;
        const rawScore = Number(item?.score ?? 0);
        const scorePct = Number.isFinite(rawScore)
          ? Math.max(0, Math.min(100, Math.round(rawScore <= 1 ? rawScore * 100 : rawScore)))
          : 0;
        const commonNames = Array.isArray(species.commonNames)
          ? species.commonNames
              .filter((c: unknown): c is string => typeof c === 'string' && c.trim().length > 0)
              .map((c: string) => c.trim())
              .slice(0, 3)
          : [];
        const family = String(
          species.family?.scientificNameWithoutAuthor || species.family?.scientificName || ''
        ).trim();
        const genus = String(
          species.genus?.scientificNameWithoutAuthor || species.genus?.scientificName || ''
        ).trim();
        return {
          scientificName: sci,
          score: scorePct,
          commonNames,
          family,
          genus,
        };
      })
      .filter((c): c is PlantNetCandidate => c !== null);

    if (candidates.length === 0) {
      return null;
    }

    return {
      topMatch: candidates[0],
      candidates,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timerId);
  }
}
