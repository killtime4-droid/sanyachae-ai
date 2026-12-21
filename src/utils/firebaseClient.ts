/**
 * Firebase Client Configuration Loader (Environment-Only, Zero Hardcoded Secrets)
 *
 * Reads `VITE_FIREBASE_*` variables injected by Vite from local `.env` (excluded via `.gitignore`)
 * or CI/CD repository secrets. Never logs or exposes raw `apiKey` values.
 */

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface FirebaseConfigStatus {
  configured: boolean;
  projectId: string;
  missingKeys: string[];
}

function readViteEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
    const raw = env?.[key];
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function getFirebaseConfig(): FirebaseClientConfig {
  return {
    apiKey: readViteEnv('VITE_FIREBASE_API_KEY'),
    authDomain: readViteEnv('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: readViteEnv('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: readViteEnv('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: readViteEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: readViteEnv('VITE_FIREBASE_APP_ID'),
  };
}

export function getFirebaseConfigStatus(): FirebaseConfigStatus {
  const cfg = getFirebaseConfig();
  const missingKeys: string[] = [];

  if (!cfg.apiKey) missingKeys.push('VITE_FIREBASE_API_KEY');
  if (!cfg.authDomain) missingKeys.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!cfg.projectId) missingKeys.push('VITE_FIREBASE_PROJECT_ID');
  if (!cfg.storageBucket) missingKeys.push('VITE_FIREBASE_STORAGE_BUCKET');
  if (!cfg.messagingSenderId) missingKeys.push('VITE_FIREBASE_MESSAGING_SENDER_ID');
  if (!cfg.appId) missingKeys.push('VITE_FIREBASE_APP_ID');

  const configured = Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
  return {
    configured,
    projectId: cfg.projectId,
    missingKeys,
  };
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfigStatus().configured;
}

export function getFirestoreRestBaseUrl(): string | null {
  const cfg = getFirebaseConfig();
  if (!cfg.projectId || !cfg.apiKey) return null;
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/(default)/documents`;
}
