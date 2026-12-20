/**
 * Local-only Gemini API key storage & masking helper.
 * Never hardcodes keys or logs raw key values.
 */

const GEMINI_API_KEY_STORAGE_KEY = 'sanyachae_gemini_api_key_v1';

export function getStoredGeminiApiKey(): string {
  try {
    const raw = localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY);
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function setStoredGeminiApiKey(key: string): void {
  const cleaned = key.trim();
  try {
    if (!cleaned) {
      localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
      return;
    }
    localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, cleaned);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearStoredGeminiApiKey(): void {
  try {
    localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
  } catch {
    // Ignore errors
  }
}

export function maskGeminiApiKey(key: string): string {
  const cleaned = key.trim();
  if (!cleaned) return '';
  const tail = cleaned.length >= 4 ? cleaned.slice(-4) : cleaned;
  return `••••${tail}`;
}
