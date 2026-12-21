/**
 * Commercial Phase 1: Firebase Firestore Client, Free Daily Quota & Anonymous Shared Species Log
 *
 * - Safe lazy initialization guard: initializes Firebase ONLY when
 *   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`,
 *   and `VITE_FIREBASE_APP_ID` are all present.
 * - Never blocks or crashes when env vars are missing or when offline; seamlessly
 *   falls back to local offline / personal API key mode.
 * - Never logs raw API keys and never uploads personal photos, GPS, or private notes.
 */

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  increment,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';

export const DEVICE_ID_STORAGE_KEY = 'sanyachae_device_id';
export const DEFAULT_DAILY_FREE_QUOTA = 5;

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

export interface FirestoreDailyUsageResult {
  configured: boolean;
  count: number;
  limit: number;
  remaining: number;
  dateKey: string;
}

export interface SharedSpeciesLogInput {
  scientificName: string;
  commonName: string;
  safetyLevel: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  confidence: number;
  modelSource: 'gemini' | 'gemini+plantnet' | 'proxy';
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
  if (!cfg.appId) missingKeys.push('VITE_FIREBASE_APP_ID');

  const configured = Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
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

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;

/**
 * Lazily initializes Firebase App & Firestore only when all required env vars exist.
 * Returns `null` safely if unconfigured or initialization fails.
 */
export function getFirebaseDb(): Firestore | null {
  if (cachedDb) return cachedDb;
  if (!isFirebaseConfigured()) return null;

  try {
    const cfg = getFirebaseConfig();
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(cfg);
    cachedDb = getFirestore(cachedApp);
    return cachedDb;
  } catch (err) {
    console.warn('[firebaseClient] Safe fallback: Firebase init skipped.', err);
    return null;
  }
}

/**
 * Returns a persistent anonymous device UUID stored in `localStorage` (`sanyachae_device_id`).
 */
export function getOrCreateAnonymousDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim().length >= 8) {
      return existing.trim();
    }
  } catch {
    // ignore storage read errors
  }

  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

  try {
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
  } catch {
    // ignore storage write errors
  }
  return generated;
}

function getLocalTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Reads today's AI identification usage count from Firestore `daily_usage/{deviceId}_{YYYY-MM-DD}`.
 */
export async function getFirestoreDailyUsage(
  limit: number = DEFAULT_DAILY_FREE_QUOTA
): Promise<FirestoreDailyUsageResult> {
  const dateKey = getLocalTodayKey();
  const db = getFirebaseDb();
  if (!db || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return {
      configured: Boolean(db),
      count: 0,
      limit,
      remaining: limit,
      dateKey,
    };
  }

  try {
    const deviceId = getOrCreateAnonymousDeviceId();
    const ref = doc(db, 'daily_usage', `${deviceId}_${dateKey}`);
    const snap = await getDoc(ref);
    const count = snap.exists() ? Math.max(0, Number(snap.data()?.count) || 0) : 0;
    return {
      configured: true,
      count,
      limit,
      remaining: Math.max(0, limit - count),
      dateKey,
    };
  } catch {
    return {
      configured: true,
      count: 0,
      limit,
      remaining: limit,
      dateKey,
    };
  }
}

/**
 * Atomically increments today's usage count in Firestore `daily_usage/{deviceId}_{YYYY-MM-DD}`.
 * Never throws or blocks offline / personal API key usage.
 */
export async function incrementFirestoreDailyUsage(): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return false;
  }

  try {
    const deviceId = getOrCreateAnonymousDeviceId();
    const dateKey = getLocalTodayKey();
    const ref = doc(db, 'daily_usage', `${deviceId}_${dateKey}`);
    await setDoc(
      ref,
      {
        deviceId,
        date: dateKey,
        count: increment(1),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Anonymously logs high-confidence, non-personal species metadata to `shared_species_logs`.
 * Strictly excludes user photos, GPS coordinates, personal notes, and API keys.
 */
export async function logAnonymousSharedSpecies(
  entry: SharedSpeciesLogInput
): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return false;
  }

  const sci = String(entry.scientificName || '').trim();
  const common = String(entry.commonName || '').trim();
  const conf = Number.isFinite(Number(entry.confidence))
    ? Math.max(0, Math.min(100, Math.round(Number(entry.confidence))))
    : 0;

  // Only record high-confidence (>= 75%) identifications with a valid species name
  if ((!sci && !common) || conf < 75) {
    return false;
  }

  try {
    await addDoc(collection(db, 'shared_species_logs'), {
      scientificName: sci,
      commonName: common,
      safetyLevel: entry.safetyLevel,
      confidence: conf,
      modelSource: entry.modelSource,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}
