/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo, Suspense, lazy } from 'react';
import {
  Camera,
  Upload,
  Search,
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  Sparkles,
  Clock,
  Droplets,
  BookOpen,
  Bookmark,
  ChefHat,
  RefreshCw,
  Info,
  ChevronRight,
  ChevronDown,
  Flame,
  Leaf,
  Layers,
  ExternalLink,
  Image as ImageIcon,
  ImageOff,
  Archive,
  Trash2,
  Wifi,
  WifiOff,
  Plus,
  X,
  CheckCircle2,
  Columns2,
  Utensils,
  Volume2,
  Square,
  HelpCircle,
  CalendarClock,
  MessageCircle,
  Send,
  BarChart3,
  Mic,
  MicOff,
  StickyNote,
  Save,
  Settings,
  Download,
  FileUp,
  PhoneCall,
  Copy,
  Check,
  Sun,
  Moon,
  Pin,
  Menu
} from 'lucide-react';
import {
  addToOfflineQueue,
  getOfflineQueue,
  deleteFromOfflineQueue,
  clearOfflineQueue,
  updateQueueItem,
  OfflineQueueItem
} from './utils/offlineQueue.ts';
import { compressImageFile, formatBytes } from './utils/imageCompressor.ts';
import {
  startKoreanSpeechRecognition,
  SpeechSessionHandle
} from './utils/speechRecognition.ts';
import {
  AI_CLIENT_CONFIG,
  identifyImages,
  searchWildEdible,
  requestCustomRecipe,
  reverifyResult,
  askFollowupQuestion,
  getSearchCacheCount,
  clearSearchCache,
  searchLocalCacheByKeyword,
  normalizeSearchCacheKey,
  WEAK_SIGNAL_TIMEOUT_MESSAGE,
  classifyAiError,
  type AiErrorCode,
} from './services/aiClient.ts';
import {
  getTodayPhotoIdentifyCount,
  incrementTodayPhotoIdentifyCount
} from './utils/usageTracker.ts';
import { computeConfidenceAudit } from './utils/confidenceAudit.ts';
import {
  isLowPowerModeActive,
  triggerSafetyHaptic,
  triggerSuccessHaptic,
  triggerTapHaptic,
} from './utils/hapticFeedback.ts';
import {
  OFFLINE_TOXIC_REFERENCE_PAIRS,
  findMatchedOfflineToxicName,
} from './utils/offlineToxicReference.ts';
import {
  LOCAL_SPECIES_DB,
  findLocalSpeciesMatch,
  findLocalToxicCrossMatch,
  type LocalSpeciesEntry,
} from './data/speciesDb.ts';
import {
  findOfflinePlantDocumentedMatch,
  findOfflinePlantMatch,
  getOfflinePlantEntriesForList,
} from './data/offlinePlantsDb.ts';
import {
  getUserSpeciesDb,
  saveToUserSpeciesDb,
  findUserSpeciesMatch,
  isInUserSpeciesDb,
  findUserOverrideMatch,
  findUserOverrideByQuery,
  saveUserOverride,
  applyUserOverrideToResult,
  recordAccuracyFeedback,
  getAccuracyFeedbackForSpecies,
  type UserSpeciesEntry,
  type UserSpeciesOverride,
  type AccuracyFeedbackRating,
} from './utils/userSpeciesDb.ts';
import {
  validateAndEnforceSafetyGuard,
  runConstellationIntegrityCheck,
} from './utils/safetyValidator.ts';
import {
  verifySpeciesWithGbif,
  isPlausibleScientificName,
  type GbifTaxonomyMatch,
  type GbifVerificationState,
} from './utils/gbifClient.ts';
import { identifyWithPlantNet } from './utils/plantnetClient.ts';
import {
  evaluateDualCrossCheck,
  type CrossCheckSummary,
} from './utils/crossCheck.ts';
import {
  incrementFirestoreDailyUsage,
  logAnonymousSharedSpecies,
} from './utils/firebaseClient.ts';
import { matchesSmartKoreanQuery } from './utils/koreanSearch.ts';
import {
  getAllFieldNotes,
  getFieldNotesForSpecies,
  saveFieldNote,
  deleteFieldNote,
  getDefaultSeasonForDate,
  getTodayDateInputValue,
  type FieldNoteEntry,
  type FieldNoteSeason,
  type FieldNoteHabitat,
} from './utils/fieldNotes.ts';
import {
  fetchPublicWikiSummary,
  resolveSpeciesReferencePhoto,
  clearWikiCache,
  type PublicWikiSummary,
  type ResolvedSpeciesPhoto,
} from './utils/wikiPublicClient.ts';
import {
  autoTranslateResultToEnglish,
  hasKoreanTextInResult,
} from './utils/resultTranslator.ts';
import { recordSystemEvent } from './utils/systemEventLog.ts';
import {
  AppLocaleSetting,
  ResolvedLocale,
  formatMonthlyQuickPicksTitle,
  getInitialLocaleSetting,
  resolveLocale,
  saveLocaleSetting,
  t,
  translateCaptureLabel,
  translateDynamicMessage,
  translateQualityWarning,
  translateSearchChip,
} from './i18n.ts';
import ImageLightboxModal, { LightboxImageData } from './components/ImageLightboxModal.tsx';
import EmergencyGuideModal from './components/EmergencyGuideModal.tsx';
import DistinctionLargeModal from './components/DistinctionLargeModal.tsx';
import FieldGuideCardModal from './components/FieldGuideCardModal.tsx';
import type { CompanionChannelHandle } from './components/CompanionSafetyModal.tsx';
import { ConfidenceArcGauge } from './components/SvgCharts.tsx';

const ImageLightboxContext = React.createContext<((img: LightboxImageData) => void) | null>(null);

const LazyEncyclopediaTab = lazy(() => import('./components/EncyclopediaTab.tsx'));
const LazySlideDrawer = lazy(() => import('./components/SlideDrawer.tsx'));
const LazyToxicReferenceTab = lazy(() => import('./components/ToxicReferenceTab.tsx'));
const LazySafetyStatsTab = lazy(() => import('./components/SafetyStatsTab.tsx'));
const LazyCompanionSafetyModal = lazy(() => import('./components/CompanionSafetyModal.tsx'));
const LazySafetyConsentModal = lazy(() => import('./components/SafetyConsentModal.tsx'));

function getAiErrorCauseText(locale: ResolvedLocale, code: AiErrorCode): string {
  switch (code) {
    case 'json_parse':
      return t(locale, 'errCauseJsonParse');
    case 'api_key_missing':
      return t(locale, 'errCauseApiKeyMissing');
    case 'api_key_invalid':
      return t(locale, 'errCauseApiKeyInvalid');
    case 'quota_exceeded':
      return t(locale, 'errCauseQuotaExceeded');
    case 'server_busy':
      return t(locale, 'errCauseServerBusy');
    case 'timeout':
      return t(locale, 'errCauseTimeout');
    case 'offline':
      return t(locale, 'errCauseOffline');
    case 'network':
      return t(locale, 'errCauseNetwork');
    default:
      return t(locale, 'errCauseUnknown');
  }
}

const SAFETY_CONSENT_STORAGE_KEY = 'sanyachae_safety_consent_v1';
const THEME_STORAGE_KEY = 'sanyachae_theme_v1';
type AppTheme = 'dark' | 'light';
const FONT_SCALE_STORAGE_KEY = 'sanyachae_font_scale_v1';
type AppFontScale = 'normal' | 'large';
const LOW_POWER_MODE_KEY = 'sanyachae_low_power_mode_v1';
const BACKUP_REMINDER_DAYS_KEY = 'sanyachae_backup_reminder_days_v1';
type BackupReminderDays = 14 | 30 | 60 | 0;

function getInitialBackupReminderDays(): BackupReminderDays {
  try {
    const raw = localStorage.getItem(BACKUP_REMINDER_DAYS_KEY);
    if (raw === '0' || raw === '14' || raw === '30' || raw === '60') {
      return Number(raw) as BackupReminderDays;
    }
  } catch {
    // ignore
  }
  return 30;
}

function getInitialLowPowerMode(): boolean {
  try {
    return localStorage.getItem(LOW_POWER_MODE_KEY) === 'on';
  } catch {
    return false;
  }
}

function getInitialTheme(): AppTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

function getInitialFontScale(): AppFontScale {
  try {
    const saved = localStorage.getItem(FONT_SCALE_STORAGE_KEY);
    if (saved === 'large' || saved === 'normal') return saved;
  } catch {
    // ignore
  }
  return 'normal';
}

const SAFETY_HIDE_UNTIL_KEY = 'sanyachae_safety_hide_until_v1';

function isSafetyNoticeHiddenToday(): boolean {
  try {
    const raw = localStorage.getItem(SAFETY_HIDE_UNTIL_KEY);
    if (!raw) return false;
    const hideUntil = Number(raw);
    return Number.isFinite(hideUntil) && Date.now() < hideUntil;
  } catch {
    return false;
  }
}

function saveSafetyNoticeChoice(hideForToday: boolean): void {
  try {
    if (hideForToday) {
      const now = new Date();
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0,
        0
      ).getTime();
      localStorage.setItem(SAFETY_HIDE_UNTIL_KEY, String(midnight));
    } else {
      localStorage.removeItem(SAFETY_HIDE_UNTIL_KEY);
    }
  } catch {
    // ignore
  }
}

interface DonguibogamInfo {
  recorded: boolean;
  taste_nature?: string;
  meridian?: string;
  efficacy?: string;
  caution?: string;
}

interface PreservationGuideInfo {
  jangajji_ratio: string;
  drying_method: string;
  liquor_method: string;
  freezing_tip: string;
}

export type FieldActionStatus = '관찰만' | '사진 기록' | '보관/채취';

export const FIELD_ACTION_OPTIONS: FieldActionStatus[] = ['관찰만', '사진 기록', '보관/채취'];

export interface EncyclopediaItem {
  id: string;
  name: string;
  scientific_name: string;
  category: string;
  status: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  confidence: number;
  basis: string;
  timestamp: number;
  fieldMemo?: string;
  fieldAction?: FieldActionStatus;
  captureMode?: string;
  growthStage?: string;
  habitatTags?: string[];
  sizeScale?: string;
  sensoryNotes?: {
    scent?: string;
    sap?: string;
    texture?: string;
  };
  needsRecheck?: boolean;
  fullData: WildEdibleResult;
}

const ENCYCLOPEDIA_STORAGE_KEY = 'sanyachae_encyclopedia_log_v1';

function getSavedEncyclopedia(): EncyclopediaItem[] {
  try {
    const raw = localStorage.getItem(ENCYCLOPEDIA_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

function saveToEncyclopedia(
  item: WildEdibleResult,
  options?: { confirmDuplicateToday?: boolean }
): { saved: boolean; prunedCount: number; skippedDuplicate?: boolean } {
  try {
    const list = getSavedEncyclopedia();
    const normalizedName = (item.name || '').trim().toLowerCase();
    const todayKey = getDateKeyFromTimestamp(Date.now());
    const sameDayDuplicate = list.find(
      (x) =>
        (x.name || '').trim().toLowerCase() === normalizedName &&
        getDateKeyFromTimestamp(x.timestamp) === todayKey
    );

    let addAsSeparateEntry = false;
    if (options?.confirmDuplicateToday && sameDayDuplicate) {
      const shouldAdd = window.confirm(
        `오늘 같은 이름("${item.name}")으로 저장된 기록이 있습니다. 추가 저장할까요?`
      );
      if (!shouldAdd) {
        return { saved: false, prunedCount: 0, skippedDuplicate: true };
      }
      addAsSeparateEntry = true;
    }

    const existing = list.find((x) => x.name === item.name);
    const preservedMemo =
      item.field_memo !== undefined ? item.field_memo : existing?.fieldMemo || '';
    const preservedAction = item.field_action || existing?.fieldAction;
    const preservedCaptureMode = item.capture_mode || existing?.captureMode;
    const preservedGrowthStage = item.growth_stage || existing?.growthStage;
    const preservedHabitats =
      Array.isArray(item.habitat_tags) && item.habitat_tags.length > 0
        ? item.habitat_tags
        : existing?.habitatTags;
    const preservedSizeScale = item.size_scale || existing?.sizeScale;
    const preservedSensory = item.sensory_notes || existing?.sensoryNotes;
    const newItem: EncyclopediaItem = {
      id: addAsSeparateEntry
        ? `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`
        : existing?.id || `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: item.name,
      scientific_name: item.scientific_name,
      category: item.category,
      status: item.status,
      confidence: item.confidence,
      basis: item.basis,
      timestamp: Date.now(),
      fieldMemo: preservedMemo,
      fieldAction: preservedAction,
      captureMode: preservedCaptureMode,
      growthStage: preservedGrowthStage,
      habitatTags: preservedHabitats,
      sizeScale: preservedSizeScale,
      sensoryNotes: preservedSensory,
      needsRecheck: existing?.needsRecheck ?? false,
      fullData: {
        ...item,
        field_memo: preservedMemo || undefined,
        field_action: preservedAction,
        capture_mode: preservedCaptureMode,
        growth_stage: preservedGrowthStage,
        habitat_tags: preservedHabitats,
        size_scale: preservedSizeScale,
        sensory_notes: preservedSensory,
      }
    };
    const filtered = addAsSeparateEntry ? list : list.filter((x) => x.name !== item.name);
    const updated = [newItem, ...filtered].slice(0, 30);

    let prunedCount = 0;
    while (updated.length > 0) {
      try {
        localStorage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(updated));
        if (prunedCount > 0) {
          console.warn(
            `[내 도감 저장 최적화] localStorage 용량 초과(QuotaExceededError)로 오래된 도감 기록 ${prunedCount}건을 안전하게 정리했습니다.`
          );
        }
        return { saved: true, prunedCount };
      } catch (err) {
        if (isQuotaExceededError(err) && updated.length > 1) {
          updated.pop(); // Remove oldest record safely
          prunedCount += 1;
          continue;
        }
        console.warn('[내 도감 저장 실패] 저장 공간이 부족합니다.', err);
        return { saved: false, prunedCount };
      }
    }
    return { saved: false, prunedCount };
  } catch {
    return { saved: false, prunedCount: 0 };
  }
}

function updateEncyclopediaFieldMemo(id: string, memo: string): EncyclopediaItem[] {
  const list = getSavedEncyclopedia();
  const trimmed = memo.trim();
  const updated = list.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          fieldMemo: trimmed,
          fullData: {
            ...entry.fullData,
            field_memo: trimmed || undefined,
          },
        }
      : entry
  );
  try {
    localStorage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('[현장 메모 저장 오류]', err);
  }
  return updated;
}

function toggleEncyclopediaRecheck(idOrName: string, byName = false): { list: EncyclopediaItem[]; pinned: boolean } {
  const list = getSavedEncyclopedia();
  let nextPinned = false;
  const updated = list.map((entry) => {
    const matched = byName ? entry.name === idOrName : entry.id === idOrName;
    if (!matched) return entry;
    nextPinned = !Boolean(entry.needsRecheck);
    return {
      ...entry,
      needsRecheck: nextPinned,
    };
  });
  try {
    localStorage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('[재확인 핀 저장 오류]', err);
  }
  return { list: updated, pinned: nextPinned };
}

function clearAllEncyclopediaRecheck(): { list: EncyclopediaItem[]; clearedCount: number } {
  const list = getSavedEncyclopedia();
  let clearedCount = 0;
  const updated = list.map((entry) => {
    if (!entry.needsRecheck) return entry;
    clearedCount += 1;
    return {
      ...entry,
      needsRecheck: false,
    };
  });
  try {
    localStorage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('[재확인 핀 일괄 해제 오류]', err);
  }
  return { list: updated, clearedCount };
}

function updateEncyclopediaFieldAction(
  idOrName: string,
  action: FieldActionStatus,
  byName = false
): EncyclopediaItem[] {
  const list = getSavedEncyclopedia();
  const updated = list.map((entry) => {
    const matched = byName ? entry.name === idOrName : entry.id === idOrName;
    if (!matched) return entry;
    return {
      ...entry,
      fieldAction: action,
      fullData: {
        ...entry.fullData,
        field_action: action,
      },
    };
  });
  try {
    localStorage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('[현장 조치 상태 저장 오류]', err);
  }
  return updated;
}

function getDateKeyFromTimestamp(ts: number): string {
  const d = new Date(Number.isFinite(ts) ? ts : Date.now());
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function mergeImportedEncyclopedia(rawItems: unknown[]): {
  merged: EncyclopediaItem[];
  addedCount: number;
  skippedCount: number;
} {
  const existing = getSavedEncyclopedia();
  const existingIds = new Set(existing.map((i) => i.id));
  const existingNameDates = new Set(
    existing.map((i) => `${(i.name || '').trim().toLowerCase()}|${getDateKeyFromTimestamp(i.timestamp)}`)
  );

  const newlyAdded: EncyclopediaItem[] = [];
  let skippedCount = 0;

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      skippedCount++;
      continue;
    }
    const candidate = raw as Partial<EncyclopediaItem>;
    if (
      typeof candidate.name !== 'string' ||
      !candidate.name.trim() ||
      (candidate.status !== 'EDIBLE' && candidate.status !== 'CAUTION' && candidate.status !== 'TOXIC') ||
      !candidate.fullData ||
      typeof candidate.fullData !== 'object'
    ) {
      skippedCount++;
      continue;
    }

    const ts = typeof candidate.timestamp === 'number' && Number.isFinite(candidate.timestamp)
      ? candidate.timestamp
      : Date.now();
    const id =
      typeof candidate.id === 'string' && candidate.id.trim()
        ? candidate.id.trim()
        : `${ts}_${Math.random().toString(36).substring(2, 6)}`;
    const nameDateKey = `${candidate.name.trim().toLowerCase()}|${getDateKeyFromTimestamp(ts)}`;

    if (existingIds.has(id) || existingNameDates.has(nameDateKey)) {
      skippedCount++;
      continue;
    }

    const memo = typeof candidate.fieldMemo === 'string'
      ? candidate.fieldMemo.trim()
      : typeof (candidate.fullData as WildEdibleResult).field_memo === 'string'
      ? (candidate.fullData as WildEdibleResult).field_memo!.trim()
      : '';

    const normalized: EncyclopediaItem = {
      id,
      name: candidate.name.trim(),
      scientific_name: typeof candidate.scientific_name === 'string' ? candidate.scientific_name : '',
      category: typeof candidate.category === 'string' ? candidate.category : '기타',
      status: candidate.status,
      confidence: typeof candidate.confidence === 'number' ? candidate.confidence : 0,
      basis: typeof candidate.basis === 'string' ? candidate.basis : '',
      timestamp: ts,
      fieldMemo: memo,
      fullData: {
        ...(candidate.fullData as WildEdibleResult),
        field_memo: memo || undefined,
      },
    };

    existingIds.add(id);
    existingNameDates.add(nameDateKey);
    newlyAdded.push(normalized);
  }

  const combined = [...newlyAdded, ...existing].sort((a, b) => b.timestamp - a.timestamp);

  // Persist with QuotaExceededError defense
  const working = [...combined];
  while (working.length > 0) {
    try {
      localStorage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(working));
      return { merged: working, addedCount: newlyAdded.length, skippedCount };
    } catch (err) {
      if (isQuotaExceededError(err) && working.length > 1) {
        working.pop();
        continue;
      }
      throw new Error('브라우저 저장 공간이 부족하여 일부 항목을 복원할 수 없습니다.');
    }
  }

  return { merged: existing, addedCount: 0, skippedCount };
}

function replaceEncyclopediaWithImported(items: EncyclopediaItem[]): EncyclopediaItem[] {
  const sorted = [...items].sort((a, b) => b.timestamp - a.timestamp);
  const working = [...sorted];
  while (working.length > 0) {
    try {
      localStorage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(working));
      return working;
    } catch (err) {
      if (isQuotaExceededError(err) && working.length > 1) {
        working.pop();
        continue;
      }
      throw new Error('브라우저 저장 공간이 부족하여 일부 항목을 복원할 수 없습니다.');
    }
  }
  return [];
}

function validateImportPayload(rawItems: unknown[]): {
  validItems: EncyclopediaItem[];
  newUniqueCount: number;
  duplicateCount: number;
  invalidCount: number;
} {
  const existing = getSavedEncyclopedia();
  const existingIds = new Set(existing.map((i) => i.id));
  const existingNameDates = new Set(
    existing.map((i) => `${(i.name || '').trim().toLowerCase()}|${getDateKeyFromTimestamp(i.timestamp)}`)
  );

  const validItems: EncyclopediaItem[] = [];
  const seenIds = new Set<string>();
  const seenNameDates = new Set<string>();
  let newUniqueCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      invalidCount++;
      continue;
    }
    const candidate = raw as Partial<EncyclopediaItem>;
    if (
      typeof candidate.name !== 'string' ||
      !candidate.name.trim() ||
      (candidate.status !== 'EDIBLE' && candidate.status !== 'CAUTION' && candidate.status !== 'TOXIC') ||
      !candidate.fullData ||
      typeof candidate.fullData !== 'object'
    ) {
      invalidCount++;
      continue;
    }

    const ts =
      typeof candidate.timestamp === 'number' && Number.isFinite(candidate.timestamp)
        ? candidate.timestamp
        : Date.now();
    const id =
      typeof candidate.id === 'string' && candidate.id.trim()
        ? candidate.id.trim()
        : `${ts}_${Math.random().toString(36).substring(2, 6)}`;
    const nameDateKey = `${candidate.name.trim().toLowerCase()}|${getDateKeyFromTimestamp(ts)}`;

    if (seenIds.has(id) || seenNameDates.has(nameDateKey)) {
      duplicateCount++;
      continue;
    }

    const memo =
      typeof candidate.fieldMemo === 'string'
        ? candidate.fieldMemo.trim()
        : typeof (candidate.fullData as WildEdibleResult).field_memo === 'string'
        ? (candidate.fullData as WildEdibleResult).field_memo!.trim()
        : '';

    const normalized: EncyclopediaItem = {
      id,
      name: candidate.name.trim(),
      scientific_name: typeof candidate.scientific_name === 'string' ? candidate.scientific_name : '',
      category: typeof candidate.category === 'string' ? candidate.category : '기타',
      status: candidate.status,
      confidence: typeof candidate.confidence === 'number' ? candidate.confidence : 0,
      basis: typeof candidate.basis === 'string' ? candidate.basis : '',
      timestamp: ts,
      fieldMemo: memo,
      fieldAction:
        candidate.fieldAction === '관찰만' ||
        candidate.fieldAction === '사진 기록' ||
        candidate.fieldAction === '보관/채취'
          ? candidate.fieldAction
          : undefined,
      captureMode: typeof candidate.captureMode === 'string' ? candidate.captureMode : undefined,
      growthStage: typeof candidate.growthStage === 'string' ? candidate.growthStage : undefined,
      habitatTags: Array.isArray(candidate.habitatTags) ? candidate.habitatTags : undefined,
      sizeScale: typeof candidate.sizeScale === 'string' ? candidate.sizeScale : undefined,
      sensoryNotes: candidate.sensoryNotes,
      needsRecheck: Boolean(candidate.needsRecheck),
      fullData: {
        ...(candidate.fullData as WildEdibleResult),
        field_memo: memo || undefined,
      },
    };

    seenIds.add(id);
    seenNameDates.add(nameDateKey);
    validItems.push(normalized);

    if (existingIds.has(id) || existingNameDates.has(nameDateKey)) {
      duplicateCount++;
    } else {
      newUniqueCount++;
    }
  }

  return { validItems, newUniqueCount, duplicateCount, invalidCount };
}

interface VerificationQuestion {
  id: string;
  question: string;
  yes_hint: string;
  no_hint: string;
}

interface CandidateEliminationItem {
  question: string;
  yes_favors: string;
  no_favors: string;
}

interface ReverificationInfo {
  reverification_summary: string;
  final_safety_guidance: string;
  answered_at: number;
  initial_confidence?: number;
  initial_status?: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  updated_confidence?: number;
  updated_status?: 'EDIBLE' | 'CAUTION' | 'TOXIC';
}

interface QuickDiffRow {
  feature: string;
  target: string;
  toxic: string;
}

interface WildEdibleResult {
  name: string;
  scientific_name: string;
  category: string;
  status: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  confidence: number;
  basis: string;
  similar_toxic_warning?: string | null;
  similar_toxic_name?: string | null;
  similar_toxic_scientific_name?: string | null;
  companion_toxic_warning?: string | null;
  quick_diff?: QuickDiffRow[] | null;
  season_warning?: string | null;
  seasonal_mismatch_warning?: string | null;
  verification_questions?: VerificationQuestion[];
  candidate_elimination?: CandidateEliminationItem[] | null;
  reverification?: ReverificationInfo;
  field_memo?: string;
  field_action?: FieldActionStatus;
  capture_mode?: string;
  growth_stage?: string;
  habitat_tags?: string[];
  size_scale?: string;
  sensory_notes?: {
    scent?: string;
    sap?: string;
    texture?: string;
  };
  detailed_info: {
    season: string;
    habitat: string;
    efficacy: string;
    side_effects: string;
    storage: string;
  };
  preparation: {
    summary: string;
    boiling_time_seconds: number;
    soaking_time_minutes: number;
    warnings: string;
  };
  donguibogam?: DonguibogamInfo;
  preservation_guide?: PreservationGuideInfo;
  recipe?: {
    title: string;
    difficulty: string;
    cooking_time_minutes: number;
    ingredients: string[];
    steps: string[];
  };
  additional_photo_request?: string | null;
  recommended_next_shots?: string[];
  unverified_features?: string[] | null;
  prep_tip?: string | null;
  key_traits?: string[] | null;
  disclaimer: string;
  related_candidates: string[];
  data_source?: 'local_db' | 'public_wiki' | 'ai_scan';
  /** Set when a local_db result came from the offline public plants DB (plants_db.json). */
  data_source_detail?: 'public_plants_db';
  image_url?: string | null;
  image_credit?: string | null;
  wiki_query?: string | null;
  wiki_page_url?: string | null;
  cross_check?: CrossCheckSummary | null;
}

function buildResultFromLocalSpecies(
  entry: LocalSpeciesEntry,
  locale: ResolvedLocale
): WildEdibleResult {
  const en = locale === 'en';
  const name = en
    ? (entry.nameEn || '').trim() || entry.scientificName || 'Wild Species'
    : entry.nameKo;
  const categoryMap: Record<LocalSpeciesEntry['category'], string> = {
    '산나물': en ? 'Wild Vegetable' : '산나물',
    '약초': en ? 'Medicinal Herb' : '약초',
    '버섯': en ? 'Mushroom' : '버섯',
    '독초': en ? 'Toxic Plant' : '독초',
    '독버섯': en ? 'Toxic Mushroom' : '독버섯',
    '식물': en ? 'Plant' : '식물',
    '꽃': en ? 'Wildflower' : '들꽃',
    '나무': en ? 'Tree' : '나무',
    '열매나무': en ? 'Fruit & Nut Tree' : '열매·견과 나무',
    '덩굴식물': en ? 'Vine' : '덩굴식물',
    '풀': en ? 'Herbaceous Plant' : '풀',
  };
  const lookalike = en
    ? (entry.lookalikeEn || '').trim() || 'Check regional look-alikes carefully.'
    : entry.lookalikeKo;
  const distinguish = en
    ? (entry.distinguishEn || '').trim() || 'Inspect leaf, stem, and habitat features closely.'
    : entry.distinguishKo;
  const summary = en
    ? (entry.summaryEn || '').trim() || 'Built-in field guide species entry.'
    : entry.summaryKo;
  const isToxic = entry.safetyLevel === 'TOXIC';
  const isCaution = entry.safetyLevel === 'CAUTION';

  const result: WildEdibleResult = {
    name,
    scientific_name: entry.scientificName,
    category: categoryMap[entry.category] || entry.category,
    status: entry.safetyLevel,
    confidence: 100,
    basis: summary,
    similar_toxic_name: lookalike || null,
    similar_toxic_warning: isToxic
      ? en
        ? `TOXIC SPECIES — Often confused with ${lookalike}. Key distinction: ${distinguish}`
        : `맹독성 주의 — ${lookalike} 등과 혼동하기 쉽습니다. 핵심 구별점: ${distinguish}`
      : en
      ? `Watch for look-alike: ${lookalike}. Key distinction: ${distinguish}`
      : `혼동 주의 대상: ${lookalike}. 핵심 구별점: ${distinguish}`,
    key_traits: [distinguish],
    detailed_info: {
      season: (en ? entry.seasonEn : entry.seasonKo) || (en ? 'Seasonal check required' : '계절별 생육 상태 확인 필요'),
      habitat: (en ? entry.habitatEn : entry.habitatKo) || (en ? 'Mountain forests and valleys' : '산지 및 숲속'),
      efficacy: summary,
      side_effects: isToxic
        ? en
          ? 'Do NOT consume or touch carelessly. Seek immediate medical care (119 / emergency) if ingested.'
          : '절대 섭취하거나 맨손으로 무리하게 접촉하지 마세요. 오식 의심 시 즉시 119 및 의료기관에 연락하세요.'
        : isCaution
        ? en
          ? 'Must be properly processed/cooked or consumed only in moderate amounts. Verify species 100% first.'
          : '반드시 정확한 손질·가열 과정을 거치거나 적정량만 섭취하세요. 100% 확신할 때만 이용하세요.'
        : en
        ? 'Individual allergies or misidentification with toxic look-alikes may cause harm. Always verify leaf, scent, and habitat.'
        : '유사 독초·독버섯과의 혼동 및 개인 알레르기 반응에 주의하세요. 잎·향·서식지를 반드시 교차 확인하세요.',
      storage: en
        ? 'Store fresh specimens cool and check local field guide before any culinary use.'
        : '채취 후 신선 보관하며, 식용 전 반드시 도감과 현장 특징을 재확인하세요.',
    },
    preparation: {
      summary: isToxic
        ? en
          ? 'INEDIBLE / TOXIC — Do not prepare or consume.'
          : '식용 불가(독성) — 절대 조리하거나 섭취하지 마세요.'
        : (en ? entry.prepEn : entry.prepKo) ||
          (en
            ? 'Wash thoroughly and blanch or cook completely before eating.'
            : '깨끗이 씻은 뒤 충분히 데치거나 익혀서 조리하세요.'),
      boiling_time_seconds: isToxic ? 0 : isCaution ? 90 : 30,
      soaking_time_minutes: isToxic ? 0 : isCaution ? 120 : 10,
      warnings: isToxic
        ? en
          ? 'Fatal or severe poisoning risk. Never ingest.'
          : '심각한 중독 위험이 있어 절대 섭취 금지입니다.'
        : en
        ? `Always distinguish from: ${lookalike}`
        : `반드시 구별할 대상: ${lookalike}`,
    },
    disclaimer: en
      ? 'Built-in offline field guide entry. Never consume wild plants or mushrooms without 100% expert verification.'
      : '내장 로컬 도감 DB 정보입니다. 야생 식물·버섯은 100% 확신 및 전문가 확인 없이 절대 섭취하지 마세요.',
    related_candidates: [],
    data_source: 'local_db',
    image_url: entry.imageUrl || null,
    image_credit: entry.imageUrl ? 'Wikimedia/Wikipedia' : null,
    wiki_query: en ? entry.wikiQueryEn : entry.wikiQueryKo,
  };

  // Offline public plants DB entry without edibility/toxicity data: never imply it is edible
  if (entry.safetyVerified === false) {
    const unverifiedWarning = en
      ? 'Edibility not verified in the source data. Do NOT eat until confirmed by an expert.'
      : '원본 자료에 식용 여부가 없습니다. 전문가 확인 전에는 절대 섭취하지 마세요.';
    result.recipe = undefined;
    result.prep_tip = null;
    result.detailed_info = { ...result.detailed_info, side_effects: unverifiedWarning };
    result.preparation = {
      ...result.preparation,
      summary: unverifiedWarning,
      boiling_time_seconds: 0,
      soaking_time_minutes: 0,
      warnings: unverifiedWarning,
    };
  }
  if (entry.source === 'plantsDb') {
    result.data_source_detail = 'public_plants_db';
    result.disclaimer = en
      ? 'Offline public plant database entry (Korea Forest Service, Korea National Arboretum, Korea National Park Service open data). Never consume wild plants or mushrooms without 100% expert verification.'
      : '오프라인 공공 식물 DB(산림청·국립수목원·국립공원공단 등 공공데이터) 정보입니다. 야생 식물·버섯은 100% 확신 및 전문가 확인 없이 절대 섭취하지 마세요.';
  }
  return result;
}

function buildResultFromUserSpecies(
  entry: UserSpeciesEntry,
  locale: ResolvedLocale
): WildEdibleResult {
  const en = locale === 'en';
  const name = en
    ? (entry.nameEn || '').trim() || entry.scientificName || entry.nameKo || 'Wild Species'
    : (entry.nameKo || '').trim() || entry.nameEn || entry.scientificName || '야생 종';
  const summary = en
    ? (entry.summaryEn || entry.summaryKo || '').trim() || 'User-saved offline field guide entry.'
    : (entry.summaryKo || entry.summaryEn || '').trim() || '사용자가 오프라인 로컬 DB에 축적한 종 정보입니다.';
  const distinguish = en
    ? (entry.distinguishEn || entry.distinguishKo || '').trim()
    : (entry.distinguishKo || entry.distinguishEn || '').trim();
  const lookalike = en
    ? (entry.lookalikeEn || entry.lookalikeKo || '').trim()
    : (entry.lookalikeKo || entry.lookalikeEn || '').trim();
  const isToxic = entry.safetyLevel === 'TOXIC';

  return {
    name,
    scientific_name: entry.scientificName || '',
    category: entry.category || (en ? 'User Local DB' : '로컬 축적 DB'),
    status: entry.safetyLevel,
    confidence: 100,
    basis: summary,
    similar_toxic_name: lookalike || null,
    similar_toxic_warning: distinguish
      ? isToxic
        ? en
          ? `TOXIC SPECIES — ${distinguish}`
          : `독성 주의 — ${distinguish}`
        : distinguish
      : null,
    detailed_info: {
      season: '-',
      habitat: '-',
      efficacy: summary,
      side_effects: distinguish || '-',
      storage: '-',
    },
    preparation: {
      summary:
        entry.safetyLevel === 'EDIBLE'
          ? en
            ? 'Verify physical traits carefully before preparation.'
            : '손질 전 실물 특징을 반드시 재확인하세요.'
          : en
          ? 'Do not consume. Verify with an expert.'
          : '섭취하지 마세요. 전문가 확인이 필요합니다.',
      boiling_time_seconds: 0,
      soaking_time_minutes: 0,
      warnings: distinguish || '',
    },
    disclaimer: en
      ? 'Personal offline Local DB entry. Never consume wild plants or mushrooms without 100% expert verification.'
      : '사용자가 직접 축적한 오프라인 로컬 DB 정보입니다. 100% 확신 및 전문가 확인 없이 절대 섭취하지 마세요.',
    related_candidates: [],
    data_source: 'local_db',
    image_url: entry.imageUrl || null,
    image_credit: entry.imageCredit || (entry.imageUrl ? 'Wikimedia/Wikipedia' : null),
  };
}

function buildResultFromUserOverrideOnly(
  override: UserSpeciesOverride,
  locale: ResolvedLocale
): WildEdibleResult {
  const en = locale === 'en';
  const name = en
    ? override.nameEn || override.nameKo || override.scientificName || 'Custom Entry'
    : override.nameKo || override.nameEn || override.scientificName || '사용자 수정 항목';
  const basis = en
    ? override.summaryEn || override.summaryKo || 'User-edited field note.'
    : override.summaryKo || override.summaryEn || '사용자가 직접 보정한 현장 정보입니다.';
  const caution = en ? override.cautionEn || override.cautionKo : override.cautionKo || override.cautionEn;

  return {
    name,
    scientific_name: override.scientificName || '',
    category: en ? 'User Override' : '사용자 보정 DB',
    status: 'CAUTION',
    confidence: 100,
    basis,
    similar_toxic_warning: caution || null,
    detailed_info: {
      season: '-',
      habitat: '-',
      efficacy: basis,
      side_effects: caution || '-',
      storage: '-',
    },
    preparation: {
      summary: '-',
      boiling_time_seconds: 0,
      soaking_time_minutes: 0,
      warnings: caution || '',
    },
    disclaimer: en
      ? 'User-edited override entry. Always verify wild species with an expert before consumption.'
      : '사용자가 직접 수정한 우선 반영 항목입니다. 섭취 전 반드시 전문가의 확인을 거치세요.',
    related_candidates: [],
    data_source: 'local_db',
  };
}

function buildResultFromPublicWiki(
  summary: PublicWikiSummary,
  query: string,
  locale: ResolvedLocale
): WildEdibleResult {
  const en = locale === 'en';
  const combined = `${summary.title} ${summary.extract} ${summary.description || ''}`.toLowerCase();
  const toxicKeywords = [
    '독초',
    '독버섯',
    '맹독',
    '유독',
    '치명적',
    'poisonous',
    'toxic',
    'deadly',
    'lethal',
    'venomous',
  ];
  const isToxicHint = toxicKeywords.some((kw) => combined.includes(kw));

  return {
    name: summary.title || query,
    scientific_name: summary.description || '',
    category: en ? 'Public Encyclopedia' : '공개 백과',
    status: isToxicHint ? 'TOXIC' : 'CAUTION',
    confidence: 70,
    basis: summary.extract,
    similar_toxic_warning: isToxicHint
      ? en
        ? 'Public encyclopedia mentions toxicity or poisoning hazards. Do NOT consume.'
        : '공개 백과 설명에 독성·중독 위험이 언급되어 있습니다. 절대 섭취하지 마세요.'
      : en
      ? 'General encyclopedia summary only — edibility and toxic look-alikes are NOT fully verified. Use Deep AI Analysis or expert guides before any foraging.'
      : '일반 공개 백과 요약 정보입니다. 식용 가능 여부와 유사 독초 구별은 반드시 [AI 정밀 분석] 및 전문가 도감으로 추가 확인하세요.',
    detailed_info: {
      season: en ? 'Check regional field guide' : '지역·계절별 현장 도감 확인 필요',
      habitat: summary.description || (en ? 'See encyclopedia summary above' : '상단 백과 요약 참고'),
      efficacy: summary.extract,
      side_effects: en
        ? 'Public encyclopedia summaries do not guarantee edibility or safety.'
        : '공개 백과 요약만으로 식용 안전성을 보장할 수 없습니다.',
      storage: en ? 'Not specified in public summary.' : '공개 백과 요약에 보관 정보 없음',
    },
    preparation: {
      summary: en
        ? 'Not verified for consumption from encyclopedia summary alone.'
        : '공개 백과 정보만으로는 식용 손질법을 단정할 수 없습니다. 필요 시 [AI 정밀 분석]을 실행하세요.',
      boiling_time_seconds: 0,
      soaking_time_minutes: 0,
      warnings: en
        ? 'Source: Wikipedia / Wikimedia. Verify with an expert before consumption.'
        : '출처: Wikipedia / Wikimedia. 섭취 전 반드시 전문가 확인이 필요합니다.',
    },
    disclaimer: en
      ? 'Fetched from free Public Wiki (Wikimedia/Wikipedia). For detailed toxicity and look-alike checks, tap Deep AI Analysis.'
      : '무료 공개 백과(Wikimedia/Wikipedia)에서 불러온 정보입니다. 정밀 독성·유사종 비교는 [AI 정밀 분석]을 이용해 주세요.',
    related_candidates: [],
    data_source: 'public_wiki',
    image_url: summary.thumbnailUrl || null,
    image_credit: summary.thumbnailUrl ? summary.sourceCredit : null,
    wiki_query: summary.title || query,
    wiki_page_url: summary.pageUrl || null,
  };
}

interface SectionOpenState {
  warning: boolean;
  details: boolean;
  dongui: boolean;
  prep: boolean;
  recipe: boolean;
  preservation: boolean;
  candidates: boolean;
  followup: boolean;
}

const DEFAULT_SECTION_STATE: SectionOpenState = {
  warning: true,     // 안전을 위해 항상 열림
  details: false,    // 기본 접힘
  dongui: false,     // 기본 접힘
  prep: false,       // 기본 접힘
  recipe: false,     // 기본 접힘
  preservation: false, // 기본 접힘
  candidates: true,  // 기본 열림
  followup: false    // 기본 접힘
};

const POPULAR_SEARCHES = [
  '곰취 효능과 손질법',
  '참두릅 데치는 시간',
  '능이버섯 특징',
  '동의나물 독성 구분',
  '원추리 독성 및 조리법',
  '인삼 효능과 복용법'
];

interface MonthlyExploreChip {
  label: string;
  query: string;
  caution?: boolean;
}

const MONTHLY_QUICK_EXPLORE: Record<number, MonthlyExploreChip[]> = {
  1: [
    { label: '겨우살이', query: '겨우살이 특징과 복용법' },
    { label: '상황버섯', query: '상황버섯 특징과 구별법' },
    { label: '더덕', query: '더덕 뿌리 특징과 손질법' },
    { label: '독미나리 주의', query: '독미나리 독성 구분', caution: true },
  ],
  2: [
    { label: '냉이', query: '냉이 특징과 손질법' },
    { label: '달래', query: '달래 특징과 구별법' },
    { label: '겨우살이', query: '겨우살이 특징과 복용법' },
    { label: '복수초 독성', query: '복수초 독성과 주의사항', caution: true },
  ],
  3: [
    { label: '냉이', query: '냉이 특징과 손질법' },
    { label: '달래', query: '달래 특징과 구별법' },
    { label: '쑥', query: '쑥 어린잎 특징과 구별법' },
    { label: '동의나물 주의', query: '동의나물 독성 구분', caution: true },
  ],
  4: [
    { label: '곰취', query: '곰취 효능과 손질법' },
    { label: '참두릅', query: '참두릅 데치는 시간' },
    { label: '원추리', query: '원추리 독성 및 조리법' },
    { label: '박새 독성', query: '박새 독초 구별법', caution: true },
  ],
  5: [
    { label: '산마늘(명이나물)', query: '산마늘 명이나물 구별법' },
    { label: '취나물', query: '취나물 손질법과 효능' },
    { label: '고사리', query: '고사리 독성 제거와 데치는 법' },
    { label: '은방울꽃 주의', query: '은방울꽃 산마늘 독초 구별', caution: true },
  ],
  6: [
    { label: '다래순', query: '다래순 특징과 데치는 법' },
    { label: '고비', query: '고비 나물 손질법' },
    { label: '산딸기', query: '산딸기 특징과 효능' },
    { label: '자리공 독성', query: '자리공 독성과 구별법', caution: true },
  ],
  7: [
    { label: '표고버섯', query: '야생 표고버섯 특징과 구별법' },
    { label: '노루궁뎅이버섯', query: '노루궁뎅이버섯 특징과 효능' },
    { label: '더덕', query: '더덕 특징과 구별법' },
    { label: '붉은사슴뿔버섯', query: '붉은사슴뿔버섯 맹독성 구별', caution: true },
  ],
  8: [
    { label: '싸리버섯', query: '싸리버섯 식용과 독버섯 구별' },
    { label: '꾀꼬리버섯', query: '꾀꼬리버섯 특징과 조리법' },
    { label: '도라지', query: '야생 도라지 특징과 효능' },
    { label: '독우산광대버섯', query: '독우산광대버섯 맹독성 구별', caution: true },
  ],
  9: [
    { label: '능이버섯', query: '능이버섯 특징과 손질법' },
    { label: '송이버섯', query: '송이버섯 특징과 구별법' },
    { label: '까치버섯', query: '까치버섯 특징과 조리법' },
    { label: '화경솔밭버섯', query: '화경솔밭버섯 독성 구별', caution: true },
  ],
  10: [
    { label: '능이버섯', query: '능이버섯 특징' },
    { label: '뽕나무버섯', query: '뽕나무버섯 특징과 주의사항' },
    { label: '산머루', query: '산머루 특징과 활용법' },
    { label: '노란다발버섯', query: '노란다발버섯 독성 구별', caution: true },
  ],
  11: [
    { label: '느타리버섯', query: '야생 느타리버섯 구별법' },
    { label: '팽이버섯', query: '야생 팽이버섯 특징과 구별법' },
    { label: '겨우살이', query: '겨우살이 특징과 복용법' },
    { label: '갈황색미치광이버섯', query: '갈황색미치광이버섯 독성 구별', caution: true },
  ],
  12: [
    { label: '겨우살이', query: '겨우살이 특징과 복용법' },
    { label: '상황버섯', query: '상황버섯 특징과 구별법' },
    { label: '영지버섯', query: '영지버섯 특징과 달이는 법' },
    { label: '독버섯 주의', query: '겨울 야생버섯 독성 구별 주의', caution: true },
  ],
};

const AVAILABLE_HOME_INGREDIENTS = [
  '간장', '된장', '고추장', '마늘', '참기름', '식초', '설탕', '소금', '들기름', '대파', '청양고추', '고춧가루'
];

interface SlotPhoto {
  slotId: number;
  title: string;
  subtitle: string;
  tag: string;
  data: string | null;
  mimeType: string;
  previewUrl: string | null;
  compressionInfo?: {
    originalBytes: number;
    compressedBytes: number;
    savedPercent: number;
    width: number;
    height: number;
    qualityScore?: number;
    qualityLabel?: string;
    qualityWarning?: string | null;
  } | null;
}

type CaptureGuideMode = 'greens' | 'herbs' | 'mushroom';

const CAPTURE_GUIDE_MODES: {
  id: CaptureGuideMode;
  label: string;
  slots: Record<number, { title: string; subtitle: string }>;
}[] = [
  {
    id: 'greens',
    label: '산나물',
    slots: {
      1: { title: '1. 전체 수형 · 잎 앞면', subtitle: '개체의 전체 수형과 잎 앞면 형태·톱니' },
      2: { title: '2. 잎 뒷면 맥 · 줄기 단면', subtitle: '잎 뒷면 엽맥·털 유무와 줄기 꺾인 단면' },
      3: { title: '3. 뿌리 · 어린 순 색감', subtitle: '뿌리 형태와 어린 순·새싹의 색감' },
    },
  },
  {
    id: 'herbs',
    label: '약초',
    slots: {
      1: { title: '1. 전초 · 꽃 · 열매', subtitle: '식물 전체(전초)와 꽃·열매의 형태' },
      2: { title: '2. 잎 배열 · 줄기 털', subtitle: '잎 배열(마주나기/어긋나기)과 줄기 털·마디' },
      3: { title: '3. 뿌리(뇌두) · 절단면', subtitle: '뿌리(뇌두) 생김새와 절단면 색·유액 여부' },
    },
  },
  {
    id: 'mushroom',
    label: '버섯',
    slots: {
      1: { title: '1. 갓 윗면 · 군생 환경', subtitle: '갓 윗면 색·인편과 자라는 기질(고목·땅·낙엽)' },
      2: { title: '2. 갓 아랫면 주름살 · 턱받이', subtitle: '주름살 색·배열과 대의 턱받이(고리) 유무' },
      3: { title: '3. 대 절단면 · 대주머니', subtitle: '대 절단면 변색 여부와 밑동 대주머니 형태' },
    },
  },
];

const HABITAT_CONTEXT_TAGS = [
  '활엽수 아래',
  '침엽수 아래',
  '계곡·습지',
  '양지·풀밭',
  '고사목·썩은 나무',
  '바위틈·이끼',
];

const SIZE_SCALE_OPTIONS = [
  '크기 미지정',
  '동전 이하(소형)',
  '손가락 크기',
  '손바닥 크기 이상',
] as const;

const GROWTH_STAGE_OPTIONS = [
  '어린 순',
  '성체·잎 전개',
  '꽃·열매 있음',
  '시듦·변색',
] as const;

const SENSORY_SCENT_OPTIONS = ['무취', '마늘·파향', '미나리·풀향', '불쾌·역한 향'] as const;
const SENSORY_SAP_OPTIONS = ['진액 없음', '투명', '흰색(유액)', '노랑·주황'] as const;
const SENSORY_TEXTURE_OPTIONS = ['매끈함', '털 있음', '끈적·미끈', '거침'] as const;

const CAPTURE_TAGS_DRAFT_KEY = 'sanyachae_capture_tags_draft_v1';
const LAST_IDENTIFIED_TAGS_KEY = 'sanyachae_last_identified_tags_v1';
const LAST_BACKUP_AT_KEY = 'sanyachae_last_backup_at_v1';
const RECENT_SEARCHES_STORAGE_KEY = 'sanyachae_recent_searches_v1';

function recordLastBackupTimestamp(): void {
  try {
    localStorage.setItem(LAST_BACKUP_AT_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

function loadLastIdentifiedTags(): CaptureTagsDraft | null {
  try {
    const raw = localStorage.getItem(LAST_IDENTIFIED_TAGS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const mode: CaptureGuideMode =
      parsed.mode === 'herbs' || parsed.mode === 'mushroom' || parsed.mode === 'greens'
        ? parsed.mode
        : 'greens';
    return {
      mode,
      habitatTags: Array.isArray(parsed.habitatTags)
        ? parsed.habitatTags.filter((t: unknown): t is string => typeof t === 'string')
        : [],
      sizeScale:
        typeof parsed.sizeScale === 'string' && parsed.sizeScale.trim()
          ? parsed.sizeScale
          : '크기 미지정',
      growthStage: typeof parsed.growthStage === 'string' ? parsed.growthStage : '',
      scent: typeof parsed.scent === 'string' ? parsed.scent : '',
      sap: typeof parsed.sap === 'string' ? parsed.sap : '',
      texture: typeof parsed.texture === 'string' ? parsed.texture : '',
    };
  } catch {
    return null;
  }
}

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .slice(0, 8);
  } catch {
    return [];
  }
}

function saveRecentSearches(list: string[]): void {
  try {
    localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    // ignore
  }
}

interface CaptureTagsDraft {
  mode: CaptureGuideMode;
  habitatTags: string[];
  sizeScale: string;
  growthStage: string;
  scent: string;
  sap: string;
  texture: string;
}

function loadCaptureTagsDraft(): CaptureTagsDraft {
  const fallback: CaptureTagsDraft = {
    mode: 'greens',
    habitatTags: [],
    sizeScale: '크기 미지정',
    growthStage: '',
    scent: '',
    sap: '',
    texture: '',
  };
  try {
    const raw = localStorage.getItem(CAPTURE_TAGS_DRAFT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const mode: CaptureGuideMode =
      parsed?.mode === 'herbs' || parsed?.mode === 'mushroom' || parsed?.mode === 'greens'
        ? parsed.mode
        : 'greens';
    const habitatTags = Array.isArray(parsed?.habitatTags)
      ? parsed.habitatTags.filter((t: unknown): t is string => typeof t === 'string')
      : [];
    const sizeScale =
      typeof parsed?.sizeScale === 'string' && parsed.sizeScale.trim()
        ? parsed.sizeScale
        : '크기 미지정';
    return {
      mode,
      habitatTags,
      sizeScale,
      growthStage: typeof parsed?.growthStage === 'string' ? parsed.growthStage : '',
      scent: typeof parsed?.scent === 'string' ? parsed.scent : '',
      sap: typeof parsed?.sap === 'string' ? parsed.sap : '',
      texture: typeof parsed?.texture === 'string' ? parsed.texture : '',
    };
  } catch {
    return fallback;
  }
}

const INITIAL_SLOTS: SlotPhoto[] = [
  {
    slotId: 1,
    title: '1. 전체 모습 & 잎 앞면',
    subtitle: '개체의 전체적인 형태와 잎의 앞면 모습',
    tag: '필수 (대표 사진)',
    data: null,
    mimeType: 'image/jpeg',
    previewUrl: null,
  },
  {
    slotId: 2,
    title: '2. 잎 뒷면 & 줄기 단면',
    subtitle: '잎 뒷면 맥, 털 유무, 줄기 능선 또는 꺾인 단면',
    tag: '권장 (독초 구별)',
    data: null,
    mimeType: 'image/jpeg',
    previewUrl: null,
  },
  {
    slotId: 3,
    title: '3. 뿌리 & 갓 아랫면 / 주름살',
    subtitle: '뿌리 생김새 또는 버섯의 경우 갓 아랫면 주름살과 대',
    tag: '선택 (정밀 판별)',
    data: null,
    mimeType: 'image/jpeg',
    previewUrl: null,
  },
];

// In-memory cache for Wikipedia / Wikimedia thumbnail URLs
const wikiImageCache = new Map<string, string | null>();

// Clean scientific name to standard genus + species
function cleanScientificName(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw.replace(/[()[\]{},;]/g, ' ').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]} ${words[1]}`;
  }
  return cleaned;
}

// Extract toxic plant/mushroom name from warning text if not explicitly provided
function extractToxicName(warning?: string | null, explicitName?: string | null): string | null {
  if (explicitName && explicitName.trim()) return explicitName.trim();
  if (!warning) return null;
  const match = warning.match(/([가-힣]{2,10}(?:나물|버섯|풀|꽃|대|목|초|삼))/);
  if (match) return match[1];
  return null;
}

// Confidence color helper (80%+ green, 50-79% yellow, <50% red)
function getConfidenceStyle(conf: number) {
  if (conf >= 80) {
    return {
      colorCode: '#22c55e',
      textColor: 'text-[#22c55e]',
      barColor: 'bg-[#22c55e]',
      badgeBg: 'bg-[#22c55e]/15 border-[#22c55e]/30 text-[#22c55e]',
      label: '높은 일치도',
    };
  } else if (conf >= 50) {
    return {
      colorCode: '#eab308',
      textColor: 'text-[#eab308]',
      barColor: 'bg-[#eab308]',
      badgeBg: 'bg-[#eab308]/15 border-[#eab308]/30 text-[#eab308]',
      label: '보통 일치도',
    };
  } else {
    return {
      colorCode: '#ef4444',
      textColor: 'text-[#ef4444]',
      barColor: 'bg-[#ef4444]',
      badgeBg: 'bg-[#ef4444]/15 border-[#ef4444]/30 text-[#ef4444]',
      label: '낮은 일치도 (주의)',
    };
  }
}

// Fetch image thumbnail using free Wikipedia REST API and Wikimedia API strictly with Latin scientific name or pure common name
async function fetchWikiImage(scientificName?: string, commonName?: string): Promise<string | null> {
  const cleanSci = cleanScientificName(scientificName);
  const cleanCommon = (commonName || '').trim();

  const cacheKey = `${cleanSci}__${cleanCommon}`;
  if (wikiImageCache.has(cacheKey)) {
    return wikiImageCache.get(cacheKey) || null;
  }

  const validateImageResult = (dataTitle: string, imageUrl?: string): boolean => {
    if (!imageUrl) return false;
    const lowerTitle = dataTitle.toLowerCase();
    if (lowerTitle.includes('rabbit') || lowerTitle.includes('hare') || lowerTitle.includes('mammal') || lowerTitle.includes('animal') || lowerTitle.includes('bird')) {
      return false;
    }
    return true;
  };

  if (cleanSci) {
    try {
      const enUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanSci.replace(/ /g, '_'))}`;
      const res = await fetch(enUrl);
      if (res.ok) {
        const data = await res.json();
        const img = data.thumbnail?.source || data.originalimage?.source;
        if (img && validateImageResult(data.title || cleanSci, img)) {
          wikiImageCache.set(cacheKey, img);
          return img;
        }
      }
    } catch {
      // Continue
    }
  }

  if (cleanCommon) {
    try {
      const koUrl = `https://ko.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanCommon.replace(/ /g, '_'))}`;
      const res = await fetch(koUrl);
      if (res.ok) {
        const data = await res.json();
        const img = data.thumbnail?.source || data.originalimage?.source;
        if (img && validateImageResult(data.title || cleanCommon, img)) {
          wikiImageCache.set(cacheKey, img);
          return img;
        }
      }
    } catch {
      // Continue
    }
  }

  if (cleanSci) {
    try {
      const enQueryUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(cleanSci)}&prop=pageimages&format=json&pithumbsize=640&origin=*`;
      const res = await fetch(enQueryUrl);
      if (res.ok) {
        const data = await res.json();
        if (data.query?.pages) {
          const pages = Object.values(data.query.pages) as any[];
          for (const page of pages) {
            if (page.thumbnail?.source && validateImageResult(page.title || cleanSci, page.thumbnail.source)) {
              wikiImageCache.set(cacheKey, page.thumbnail.source);
              return page.thumbnail.source;
            }
          }
        }
      }
    } catch {
      // Continue
    }
  }

  if (cleanCommon) {
    try {
      const koQueryUrl = `https://ko.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(cleanCommon)}&prop=pageimages&format=json&pithumbsize=640&origin=*`;
      const res = await fetch(koQueryUrl);
      if (res.ok) {
        const data = await res.json();
        if (data.query?.pages) {
          const pages = Object.values(data.query.pages) as any[];
          for (const page of pages) {
            if (page.thumbnail?.source && validateImageResult(page.title || cleanCommon, page.thumbnail.source)) {
              wikiImageCache.set(cacheKey, page.thumbnail.source);
              return page.thumbnail.source;
            }
          }
        }
      }
    } catch {
      // Continue
    }
  }

  wikiImageCache.set(cacheKey, null);
  return null;
}

// Subcomponent: Wikimedia Reference Photo with Clean Empty Fallback
interface WikiImageProps {
  scientificName?: string;
  commonName: string;
  title: string;
  badgeTitle?: string;
  accent?: 'emerald' | 'rose';
  confidence?: number;
  compact?: boolean;
  preferredImageUrl?: string | null;
  wikiQuery?: string | null;
  wikiQueryEn?: string | null;
  wikiQueryKo?: string | null;
  locale?: ResolvedLocale;
}

const WikiReferenceImage: React.FC<WikiImageProps> = ({
  scientificName,
  commonName,
  title,
  badgeTitle,
  accent = 'emerald',
  confidence,
  compact = false,
  preferredImageUrl,
  wikiQuery,
  wikiQueryEn,
  wikiQueryKo,
  locale = 'ko',
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(preferredImageUrl || null);
  const [photoMeta, setPhotoMeta] = useState<Pick<
    ResolvedSpeciesPhoto,
    'source' | 'creditText'
  > | null>(preferredImageUrl ? { source: 'local', creditText: null } : null);
  const [loading, setLoading] = useState<boolean>(!preferredImageUrl);
  const openLightbox = React.useContext(ImageLightboxContext);
  const en = locale === 'en';

  useEffect(() => {
    let isCancelled = false;
    if (preferredImageUrl) {
      setImageUrl(preferredImageUrl);
      setPhotoMeta({ source: 'local', creditText: null });
      setLoading(false);
      return () => {
        isCancelled = true;
      };
    }

    setLoading(true);
    setPhotoMeta(null);
    const resolvedQueryEn = (wikiQueryEn || (locale === 'en' ? wikiQuery : '') || '').trim();
    const resolvedQueryKo = (wikiQueryKo || (locale === 'ko' ? wikiQuery : '') || '').trim();

    const resolveImage = async (): Promise<{
      url: string | null;
      meta: Pick<ResolvedSpeciesPhoto, 'source' | 'creditText'> | null;
    }> => {
      const resolved = await resolveSpeciesReferencePhoto({
        localImageUrl: preferredImageUrl,
        scientificName: scientificName || undefined,
        wikiQueryEn: resolvedQueryEn || undefined,
        wikiQueryKo: resolvedQueryKo || undefined,
        commonName: commonName || undefined,
        locale,
      });
      if (resolved?.url) {
        return {
          url: resolved.url,
          meta: { source: resolved.source, creditText: resolved.creditText || null },
        };
      }
      const fallbackUrl = await fetchWikiImage(scientificName, commonName);
      if (fallbackUrl) {
        return {
          url: fallbackUrl,
          meta: { source: 'wikipedia', creditText: null },
        };
      }
      return { url: null, meta: null };
    };

    resolveImage()
      .then(({ url, meta }) => {
        if (!isCancelled) {
          setImageUrl(url);
          setPhotoMeta(meta);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setImageUrl(null);
          setPhotoMeta(null);
          setLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [scientificName, commonName, preferredImageUrl, wikiQuery, wikiQueryEn, wikiQueryKo, locale]);

  const confStyle = confidence !== undefined ? getConfidenceStyle(confidence) : null;
  const heightClass = compact ? 'h-36 sm:h-44' : 'h-52 sm:h-64';

  if (loading) {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl border ${
          accent === 'rose' ? 'border-rose-500/25' : 'border-[var(--border)]'
        } bg-[var(--surface-soft)] flex flex-col items-center justify-center gap-2 overflow-hidden`}
      >
        <div className="w-9 h-9 rounded-lg border border-[var(--border)] flex items-center justify-center text-[var(--fg-muted)] animate-pulse">
          <ImageIcon className="w-4 h-4" />
        </div>
        <div className="flex flex-col items-center gap-0.5 px-2 text-center">
          <p className="text-[11px] font-normal text-[var(--fg)] animate-pulse">
            {t(locale, 'wikiLoadingPhoto')}
          </p>
          {!compact && (
            <p className="text-[10px] text-[var(--fg-muted)]">
              {t(locale, 'wikiLoadingSub')}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (!imageUrl) {
    return (
      <div
        className={`w-full ${compact ? 'py-4' : 'py-5'} px-4 rounded-xl border ${
          accent === 'rose' ? 'border-rose-500/25' : 'border-[var(--border)]'
        } bg-[var(--surface-soft)] flex flex-col items-center justify-center text-center gap-2`}
      >
        {/* Clean 3-color restrained SVG botanical line-art fallback */}
        <svg
          width="44"
          height="44"
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="opacity-85"
        >
          <rect
            x="2"
            y="2"
            width="44"
            height="44"
            rx="10"
            stroke="currentColor"
            strokeOpacity="0.18"
            strokeWidth="1.2"
          />
          <path
            d="M15 33C15 22 22 14 33 13C32 24 25 32 15 33Z"
            stroke="#1699B8"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14 34L27 21"
            stroke="#1699B8"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M21 27L21 22M25 23L29 23"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
        <div>
          <p className="text-xs text-[var(--fg)] font-normal">
            {t(locale, 'wikiFallbackPlaceholder')}
          </p>
          <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">
            {t(locale, 'wikiFallbackHint')}
          </p>
        </div>
      </div>
    );
  }

  const resolvedSourceLabel =
    photoMeta?.source === 'wikimedia_commons'
      ? t(locale, 'sourceWikimediaCommons')
      : photoMeta?.source === 'local'
      ? t(locale, 'sourceLocalPhoto')
      : t(locale, 'sourceWikipedia');

  const lightboxCaption = photoMeta?.creditText
    ? `${title} · ${t(locale, 'rcSourceLabel')}: ${photoMeta.creditText}`
    : title;

  return (
    <div className="w-full flex flex-col gap-1">
      <div
        role="button"
        tabIndex={0}
        onClick={() =>
          openLightbox?.({
            src: imageUrl,
            alt: title,
            caption: lightboxCaption,
            badge: badgeTitle || resolvedSourceLabel,
          })
        }
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openLightbox?.({
              src: imageUrl,
              alt: title,
              caption: lightboxCaption,
              badge: badgeTitle || resolvedSourceLabel,
            });
          }
        }}
        title={t(locale, 'rcTapToEnlarge')}
        className={`relative w-full rounded-xl overflow-hidden bg-black/50 border cursor-zoom-in ${
          accent === 'rose' ? 'border-rose-500/35' : 'border-[var(--border)]'
        } group transition-colors`}
      >
        <img
          src={imageUrl}
          alt={title}
          className={`w-full ${heightClass} object-cover group-hover:scale-[1.02] transition-transform duration-300`}
          loading="lazy"
          onError={() => {
            setImageUrl(null);
            setPhotoMeta(null);
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/35 pointer-events-none" />

        {/* Top Source Badge */}
        <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-black/70 px-2 py-0.5 rounded border border-white/15 text-[10px] text-slate-200 font-normal">
          <BookOpen className="w-3 h-3 text-[#1699B8] shrink-0" />
          <span className="truncate max-w-[140px]">{badgeTitle || resolvedSourceLabel}</span>
        </div>

        {/* Top Right Confidence Badge (if confidence passed) */}
        {confStyle && !compact && (
          <div className="absolute top-2 right-2 flex items-center gap-1 bg-black/70 px-2 py-0.5 rounded border border-white/15 text-[11px] tabular-nums font-normal">
            <span className={confStyle.textColor}>
              {en ? `Match ${confidence}%` : `일치도 ${confidence}%`}
            </span>
          </div>
        )}

        {/* Bottom Title & Source Attribution */}
        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2 text-xs text-slate-200">
          <span className="font-normal text-white truncate text-[11px]">{title}</span>
          <span className="text-[10px] text-slate-200 bg-black/65 px-1.5 py-0.5 rounded border border-white/15 shrink-0">
            {resolvedSourceLabel}
          </span>
        </div>
      </div>
      {photoMeta?.creditText && (
        <div className="px-1.5 flex items-center justify-between gap-2 text-[10px] font-normal text-slate-400">
          <span className="truncate">
            {t(locale, 'rcSourceLabel')}: {photoMeta.creditText}
          </span>
        </div>
      )}
    </div>
  );
};

interface CustomRecipe {
  title: string;
  difficulty?: string;
  cooking_time_minutes?: number;
  ingredients?: string[];
  steps: string[];
}

// Result Card Component with Collapsible Accordion Sections
interface ResultCardProps {
  resData: WildEdibleResult;
  isSearchTab: boolean;
  onCandidateClick: (name: string) => void;
  onRequestAdditionalPhoto?: () => void;
  onUpdateResult?: (updated: WildEdibleResult) => void;
  isCachedResult?: boolean;
  isOfflineFallback?: boolean;
  onForceRefreshSearch?: () => void;
  onRequestDeepAiSearch?: () => void;
  photoCount?: number;
  avgPhotoQualityScore?: number | null;
  onShowToast?: (msg: string) => void;
  isRecheckPinned?: boolean;
  onToggleRecheck?: () => void;
  onOpenEmergencyGuide?: () => void;
  onConservativeReidentify?: () => void;
  onSaveToEncyclopedia?: () => void;
  previousResult?: WildEdibleResult | null;
  primaryPhotoUrl?: string | null;
  fieldAction?: FieldActionStatus;
  onChangeFieldAction?: (action: FieldActionStatus) => void;
  onOpenOfflineToxicRef?: (keyword: string) => void;
  isChannelConnected?: boolean;
  onSendToChannel?: (summary: string) => boolean;
  locale?: ResolvedLocale;
}

const ResultCardView: React.FC<ResultCardProps> = ({
  resData: rawResData,
  isSearchTab,
  onCandidateClick,
  onRequestAdditionalPhoto,
  onUpdateResult,
  isCachedResult,
  isOfflineFallback,
  onForceRefreshSearch,
  onRequestDeepAiSearch,
  photoCount,
  avgPhotoQualityScore,
  onShowToast,
  isRecheckPinned,
  onToggleRecheck,
  onOpenEmergencyGuide,
  onConservativeReidentify,
  onSaveToEncyclopedia,
  previousResult,
  primaryPhotoUrl,
  fieldAction,
  onChangeFieldAction,
  onOpenOfflineToxicRef,
  isChannelConnected,
  onSendToChannel,
  locale = 'ko'
}) => {
  const en = locale === 'en';
  const openLightbox = React.useContext(ImageLightboxContext);
  const [translatedResData, setTranslatedResData] = useState<WildEdibleResult | null>(null);
  const [isAutoTranslatingEn, setIsAutoTranslatingEn] = useState<boolean>(false);

  // Auto-English translation fallback whenever EN mode receives any Korean result content
  useEffect(() => {
    let cancelled = false;
    if (locale !== 'en' || !hasKoreanTextInResult(rawResData)) {
      setTranslatedResData(null);
      setIsAutoTranslatingEn(false);
      return;
    }

    // Priority 1: Built-in Local DB English fields (instant, zero API call)
    const localHit = findLocalSpeciesMatch(rawResData.scientific_name || rawResData.name);
    if (localHit && rawResData.data_source === 'local_db') {
      const rebuilt = buildResultFromLocalSpecies(localHit, 'en');
      setTranslatedResData({
        ...rebuilt,
        image_url: rawResData.image_url ?? rebuilt.image_url,
        image_credit: rawResData.image_credit ?? rebuilt.image_credit,
        wiki_page_url: rawResData.wiki_page_url ?? rebuilt.wiki_page_url,
      });
      setIsAutoTranslatingEn(false);
      return;
    }

    // Priority 2: Automatic 1-shot AI English translation (cached in localStorage `en` namespace)
    setIsAutoTranslatingEn(true);
    autoTranslateResultToEnglish(rawResData)
      .then((tr) => {
        if (cancelled) return;
        if (tr) {
          setTranslatedResData(tr);
        } else if (localHit) {
          // Graceful offline/no-key fallback to Local DB English fields if species is known
          const rebuilt = buildResultFromLocalSpecies(localHit, 'en');
          setTranslatedResData({
            ...rebuilt,
            data_source: rawResData.data_source || rebuilt.data_source,
            confidence: rawResData.confidence,
            image_url: rawResData.image_url ?? rebuilt.image_url,
            image_credit: rawResData.image_credit ?? rebuilt.image_credit,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsAutoTranslatingEn(false);
      });

    return () => {
      cancelled = true;
    };
  }, [rawResData, locale]);

  const baseResData = en && translatedResData ? translatedResData : rawResData;
  const [overrideRevision, setOverrideRevision] = useState<number>(0);
  const activeOverride = useMemo(
    () => findUserOverrideMatch(baseResData.scientific_name, baseResData.name),
    [baseResData.scientific_name, baseResData.name, overrideRevision]
  );
  const safetyGuardOutcome = useMemo(() => {
    const overridden = applyUserOverrideToResult(baseResData, locale, activeOverride).result;
    return validateAndEnforceSafetyGuard(overridden, locale, {
      hasUserOverride: Boolean(activeOverride),
      overrideSummaryText: en ? activeOverride?.summaryEn : activeOverride?.summaryKo,
      overrideCautionText: en ? activeOverride?.cautionEn : activeOverride?.cautionKo,
      recordCount: true,
    });
  }, [baseResData, locale, activeOverride, en]);
  const resData = safetyGuardOutcome.result;
  const safetyGuardEnforced = safetyGuardOutcome.conflictBlocked;

  // Self-Accumulating Local DB & Accuracy Feedback Loop state
  const isBuiltInLocalSpecies = useMemo(
    () =>
      Boolean(
        findLocalSpeciesMatch(resData.scientific_name || '') ||
          findLocalSpeciesMatch(resData.name || '')
      ),
    [resData.scientific_name, resData.name]
  );
  const [savedInUserLocalDb, setSavedInUserLocalDb] = useState<boolean>(() =>
    isInUserSpeciesDb(resData.scientific_name, resData.name)
  );
  const [feedbackRating, setFeedbackRating] = useState<AccuracyFeedbackRating | null>(() =>
    getAccuracyFeedbackForSpecies(resData.scientific_name, resData.name)
  );
  const [editFormOpen, setEditFormOpen] = useState<boolean>(false);
  const [editNameKo, setEditNameKo] = useState<string>('');
  const [editNameEn, setEditNameEn] = useState<string>('');
  const [editSummaryKo, setEditSummaryKo] = useState<string>('');
  const [editSummaryEn, setEditSummaryEn] = useState<string>('');
  const [editCautionKo, setEditCautionKo] = useState<string>('');
  const [editCautionEn, setEditCautionEn] = useState<string>('');

  // Constellation Phase 5: Offline Field Notes Journal state
  const [speciesFieldNotes, setSpeciesFieldNotes] = useState<FieldNoteEntry[]>(() =>
    getFieldNotesForSpecies(resData.scientific_name, resData.name)
  );
  const [noteFormOpen, setNoteFormOpen] = useState<boolean>(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDate, setNoteDate] = useState<string>(() => getTodayDateInputValue());
  const [noteSeason, setNoteSeason] = useState<FieldNoteSeason>(() => getDefaultSeasonForDate());
  const [noteHabitat, setNoteHabitat] = useState<FieldNoteHabitat>('shade');
  const [noteMemo, setNoteMemo] = useState<string>('');

  useEffect(() => {
    setSpeciesFieldNotes(getFieldNotesForSpecies(resData.scientific_name, resData.name));
    setNoteFormOpen(false);
    setEditingNoteId(null);
  }, [resData.scientific_name, resData.name]);

  const handleOpenNewFieldNote = () => {
    const today = getTodayDateInputValue();
    setEditingNoteId(null);
    setNoteDate(today);
    setNoteSeason(getDefaultSeasonForDate(today));
    setNoteHabitat('shade');
    setNoteMemo('');
    setNoteFormOpen((prev) => !prev);
  };

  const handleEditFieldNote = (note: FieldNoteEntry) => {
    setEditingNoteId(note.id);
    setNoteDate(note.date);
    setNoteSeason(note.season);
    setNoteHabitat(note.habitat);
    setNoteMemo(note.memo);
    setNoteFormOpen(true);
  };

  const handleSubmitFieldNote = () => {
    saveFieldNote({
      id: editingNoteId || undefined,
      scientificName: resData.scientific_name,
      speciesName: resData.name,
      date: noteDate || getTodayDateInputValue(),
      season: noteSeason,
      habitat: noteHabitat,
      memo: noteMemo,
    });
    setSpeciesFieldNotes(getFieldNotesForSpecies(resData.scientific_name, resData.name));
    setNoteFormOpen(false);
    setEditingNoteId(null);
    setNoteMemo('');
    onShowToast?.(t(locale, 'fieldNotesSavedToast'));
  };

  const handleDeleteFieldNote = (id: string) => {
    deleteFieldNote(id);
    setSpeciesFieldNotes(getFieldNotesForSpecies(resData.scientific_name, resData.name));
    onShowToast?.(t(locale, 'fieldNotesDeletedToast'));
  };

  const getSeasonLabel = (s: FieldNoteSeason) =>
    s === 'spring'
      ? t(locale, 'seasonSpring')
      : s === 'summer'
      ? t(locale, 'seasonSummer')
      : s === 'autumn'
      ? t(locale, 'seasonAutumn')
      : t(locale, 'seasonWinter');

  const getHabitatLabel = (h: FieldNoteHabitat) =>
    h === 'shade'
      ? t(locale, 'habitatShade')
      : h === 'sun'
      ? t(locale, 'habitatSun')
      : h === 'valley'
      ? t(locale, 'habitatValley')
      : t(locale, 'habitatRidge');

  // Constellation Phase 2: Asynchronous GBIF v1 taxonomy verification
  const [gbifState, setGbifState] = useState<GbifVerificationState>('idle');
  const [gbifMatch, setGbifMatch] = useState<GbifTaxonomyMatch | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sciName = (resData.scientific_name || '').trim();
    if (!isPlausibleScientificName(sciName)) {
      setGbifState('idle');
      setGbifMatch(null);
      return;
    }
    setGbifState('loading');
    verifySpeciesWithGbif(sciName)
      .then((res) => {
        if (cancelled) return;
        setGbifMatch(res.data);
        setGbifState(res.state);
      })
      .catch(() => {
        if (cancelled) return;
        setGbifMatch(null);
        setGbifState('unverified');
      });
    return () => {
      cancelled = true;
    };
  }, [resData.scientific_name]);

  useEffect(() => {
    setSavedInUserLocalDb(isInUserSpeciesDb(resData.scientific_name, resData.name));
    setFeedbackRating(getAccuracyFeedbackForSpecies(resData.scientific_name, resData.name));
    setEditFormOpen(false);
  }, [resData.scientific_name, resData.name]);

  const handleSaveToUserLocalDb = () => {
    const source: 'public_wiki' | 'wikimedia_commons' | 'ai_scan' | 'user_manual' =
      resData.data_source === 'public_wiki'
        ? 'public_wiki'
        : resData.image_credit?.toLowerCase().includes('commons')
        ? 'wikimedia_commons'
        : 'ai_scan';
    const distinguishText = resData.similar_toxic_warning || resData.preparation?.warnings || '';
    const res = saveToUserSpeciesDb({
      scientificName: resData.scientific_name || '',
      nameKo: en ? activeOverride?.nameKo || resData.name : resData.name,
      nameEn: en ? resData.name : activeOverride?.nameEn || resData.scientific_name || resData.name,
      category: resData.category || (en ? 'Wild Plant' : '산야채·버섯'),
      safetyLevel: resData.status,
      summaryKo: en ? activeOverride?.summaryKo || '' : resData.basis || '',
      summaryEn: en ? resData.basis || '' : activeOverride?.summaryEn || '',
      distinguishKo: en ? activeOverride?.cautionKo || '' : distinguishText,
      distinguishEn: en ? distinguishText : activeOverride?.cautionEn || '',
      lookalikeKo: en ? '' : resData.similar_toxic_name || '',
      lookalikeEn: en ? resData.similar_toxic_name || '' : '',
      imageUrl: resData.image_url || null,
      imageCredit: resData.image_credit || null,
      source,
    });
    if (res.saved) {
      setSavedInUserLocalDb(true);
      onShowToast?.(t(locale, 'toastSavedToLocalDb'));
    }
  };

  const handleOpenInlineEditForm = () => {
    setEditNameKo(activeOverride?.nameKo || (!en ? resData.name : ''));
    setEditNameEn(activeOverride?.nameEn || (en ? resData.name : ''));
    setEditSummaryKo(activeOverride?.summaryKo || (!en ? resData.basis || '' : ''));
    setEditSummaryEn(activeOverride?.summaryEn || (en ? resData.basis || '' : ''));
    setEditCautionKo(
      activeOverride?.cautionKo || (!en ? resData.similar_toxic_warning || resData.preparation?.warnings || '' : '')
    );
    setEditCautionEn(
      activeOverride?.cautionEn || (en ? resData.similar_toxic_warning || resData.preparation?.warnings || '' : '')
    );
    setEditFormOpen((prev) => !prev);
  };

  const handleSelectAccuracyFeedback = (rating: AccuracyFeedbackRating) => {
    if (rating === 'edited') {
      handleOpenInlineEditForm();
      return;
    }
    recordAccuracyFeedback({
      scientificName: resData.scientific_name,
      name: resData.name,
      rating,
    });
    setFeedbackRating(rating);
    setEditFormOpen(false);
    onShowToast?.(t(locale, 'feedbackRecordedToast'));
  };

  const handleSaveUserOverrideForm = () => {
    saveUserOverride({
      scientificName: resData.scientific_name,
      originalName: baseResData.name,
      nameKo: editNameKo,
      nameEn: editNameEn,
      summaryKo: editSummaryKo,
      summaryEn: editSummaryEn,
      cautionKo: editCautionKo,
      cautionEn: editCautionEn,
    });
    recordAccuracyFeedback({
      scientificName: resData.scientific_name,
      name: editNameKo || editNameEn || resData.name,
      rating: 'edited',
    });
    setFeedbackRating('edited');
    setEditFormOpen(false);
    setOverrideRevision((r) => r + 1);
    onShowToast?.(t(locale, 'feedbackOverrideSavedToast'));
  };
  const [openSections, setOpenSections] = useState<SectionOpenState>(DEFAULT_SECTION_STATE);
  
  // Home ingredients interactive recipe state
  const [selectedHomeIngredients, setSelectedHomeIngredients] = useState<string[]>(['간장', '마늘', '참기름']);
  const [customIngredientInput, setCustomIngredientInput] = useState<string>('');
  const [customRecipeResult, setCustomRecipeResult] = useState<CustomRecipe | null>(null);
  const [customRecipeLoading, setCustomRecipeLoading] = useState<boolean>(false);

  // Interactive cross-verification Q&A state
  const [verificationAnswers, setVerificationAnswers] = useState<Record<string, 'yes' | 'no' | 'unknown'>>({});
  const [reverifyLoading, setReverifyLoading] = useState<boolean>(false);
  const [reverifyError, setReverifyError] = useState<string | null>(null);

  // Web Speech API (TTS) state
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isBriefing3Speaking, setIsBriefing3Speaking] = useState<boolean>(false);
  const [isSafety30Speaking, setIsSafety30Speaking] = useState<boolean>(false);
  const [summaryCopied, setSummaryCopied] = useState<boolean>(false);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  // Emergency First-Aid Guide open state (default open for TOXIC, collapsed for CAUTION)
  const [emergencyGuideOpen, setEmergencyGuideOpen] = useState<boolean>(
    resData.status === 'TOXIC'
  );

  useEffect(() => {
    setEmergencyGuideOpen(resData.status === 'TOXIC');
  }, [resData.name, resData.status]);

  // Follow-up contextual Q&A chat state
  const [followupMessages, setFollowupMessages] = useState<
    Array<{ id: string; role: 'user' | 'ai'; text: string }>
  >([]);
  const [followupInput, setFollowupInput] = useState<string>('');
  const [followupLoading, setFollowupLoading] = useState<boolean>(false);
  const [followupError, setFollowupError] = useState<string | null>(null);
  const [isFollowupListening, setIsFollowupListening] = useState<boolean>(false);
  const [followupSttNotice, setFollowupSttNotice] = useState<string | null>(null);
  const [autoSpeakFollowup, setAutoSpeakFollowup] = useState<boolean>(false);
  const [isFollowupSpeaking, setIsFollowupSpeaking] = useState<boolean>(false);
  const followupSpeechRef = useRef<SpeechSessionHandle | null>(null);
  const autoSpeakFollowupRef = useRef<boolean>(false);

  useEffect(() => {
    autoSpeakFollowupRef.current = autoSpeakFollowup;
    if (!autoSpeakFollowup && isFollowupSpeaking) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsFollowupSpeaking(false);
    }
  }, [autoSpeakFollowup, isFollowupSpeaking]);

  useEffect(() => {
    setOpenSections(DEFAULT_SECTION_STATE);
    setCustomRecipeResult(null);
    setVerificationAnswers({});
    setReverifyError(null);
    setFollowupMessages([]);
    setFollowupInput('');
    setFollowupError(null);
    setFollowupSttNotice(null);
    followupSpeechRef.current?.stop();
    followupSpeechRef.current = null;
    setIsFollowupListening(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setIsBriefing3Speaking(false);
    setIsSafety30Speaking(false);
    setIsFollowupSpeaking(false);
  }, [resData.name]);

  useEffect(() => {
    return () => {
      followupSpeechRef.current?.stop();
      followupSpeechRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const buildBriefingText = () => {
    const statusText =
      resData.status === 'EDIBLE'
        ? '식용 가능'
        : resData.status === 'CAUTION'
        ? '주의 및 재촬영 필요'
        : '독성, 절대 식용 불가';

    const trimSentence = (text: string, maxLen = 120) => {
      const cleaned = text.replace(/\s+/g, ' ').trim();
      if (cleaned.length <= maxLen) return cleaned;
      const firstSentence = cleaned.split(/(?<=[.!?다])\s+/)[0];
      if (firstSentence && firstSentence.length >= 20 && firstSentence.length <= maxLen) {
        return firstSentence;
      }
      return cleaned.slice(0, maxLen) + '...';
    };

    const parts: string[] = [
      `${resData.name}. 안전 등급은 ${statusText}, 일치도는 ${resData.confidence}퍼센트입니다.`
    ];

    if (resData.season_warning && resData.season_warning !== 'null') {
      parts.push(`계절 주의. ${trimSentence(resData.season_warning, 90)}`);
    }

    if (resData.similar_toxic_warning && resData.similar_toxic_warning !== 'null') {
      parts.push(`독초 주의. ${trimSentence(resData.similar_toxic_warning, 120)}`);
    } else if (resData.reverification?.final_safety_guidance) {
      parts.push(`재판정 안내. ${trimSentence(resData.reverification.final_safety_guidance, 120)}`);
    } else if (resData.basis) {
      parts.push(`핵심 특징. ${trimSentence(resData.basis, 120)}`);
    }

    return parts.join(' ');
  };

  const handleToggleSpeech = () => {
    if (!ttsSupported) {
      alert('현재 브라우저에서는 음성 브리핑(TTS) 기능을 지원하지 않습니다.');
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setIsBriefing3Speaking(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      setIsBriefing3Speaking(false);
      const utterance = new SpeechSynthesisUtterance(buildBriefingText());
      utterance.lang = 'ko-KR';
      utterance.rate = 1.0;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const koVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ko'));
      if (koVoice) {
        utterance.voice = koVoice;
      }

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
      setIsSpeaking(true);
    } catch {
      setIsSpeaking(false);
    }
  };

  const getCompactOneLine = (text: string, maxLen = 78) => {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (cleaned.length <= maxLen) return cleaned;
    const first = cleaned.split(/(?<=[.!?다])\s+/)[0];
    if (first && first.length >= 16 && first.length <= maxLen) return first;
    return cleaned.slice(0, maxLen) + '...';
  };

  const isSafeEdibleBrief = resData.status === 'EDIBLE' && resData.confidence >= 80;
  const briefStatusLabel =
    resData.status === 'EDIBLE'
      ? '식용 가능'
      : resData.status === 'CAUTION'
      ? '주의·재촬영'
      : '독성·식용 불가';
  const briefConclusion = `${resData.name} · ${briefStatusLabel} (일치도 ${resData.confidence}%)`;
  const briefDistinction =
    resData.similar_toxic_warning && resData.similar_toxic_warning !== 'null'
      ? getCompactOneLine(resData.similar_toxic_warning)
      : getCompactOneLine(resData.basis || '잎 모양, 줄기 단면, 서식 환경을 함께 대조하세요.');
  const briefAction = isSafeEdibleBrief
    ? '손질·보관 가이드를 확인한 뒤 안전하게 조리하세요.'
    : '채취·섭취를 보류하고 다각도 추가 촬영 및 전문가 확인을 거치세요.';

  const handleToggle3LineSpeech = () => {
    if (!ttsSupported) {
      alert('현재 브라우저에서는 음성 브리핑(TTS) 기능을 지원하지 않습니다.');
      return;
    }

    if (isBriefing3Speaking) {
      window.speechSynthesis.cancel();
      setIsBriefing3Speaking(false);
      setIsSpeaking(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      const speechText = `결론, ${resData.name}, ${briefStatusLabel}, 일치도 ${resData.confidence}퍼센트. 핵심 구별점, ${briefDistinction}. 권장 행동, ${briefAction}`;
      const utterance = new SpeechSynthesisUtterance(speechText);
      utterance.lang = 'ko-KR';
      utterance.rate = 1.05;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const koVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ko'));
      if (koVoice) {
        utterance.voice = koVoice;
      }

      utterance.onstart = () => setIsBriefing3Speaking(true);
      utterance.onend = () => setIsBriefing3Speaking(false);
      utterance.onerror = () => setIsBriefing3Speaking(false);

      window.speechSynthesis.speak(utterance);
      setIsBriefing3Speaking(true);
    } catch {
      setIsBriefing3Speaking(false);
    }
  };

  const handleSelectVerificationAnswer = (qId: string, answer: 'yes' | 'no' | 'unknown') => {
    setVerificationAnswers((prev) => ({ ...prev, [qId]: answer }));
    setReverifyError(null);
  };

  const handleReverifySubmit = async () => {
    const questions = (resData.verification_questions || []).slice(0, 3);
    if (questions.length === 0) return;

    const answeredPayload = questions
      .filter((q) => verificationAnswers[q.id])
      .map((q) => ({
        id: q.id,
        question: q.question,
        yes_hint: q.yes_hint,
        no_hint: q.no_hint,
        answer: verificationAnswers[q.id],
      }));

    if (answeredPayload.length === 0) {
      setReverifyError('최소 1개 이상의 질문에 [예 / 아니오 / 모름]을 선택해주세요.');
      return;
    }

    setReverifyLoading(true);
    setReverifyError(null);

    try {
      const data = await reverifyResult<any>(resData, answeredPayload);

      const nextStatus: 'EDIBLE' | 'CAUTION' | 'TOXIC' =
        data.status === 'EDIBLE' || data.status === 'CAUTION' || data.status === 'TOXIC'
          ? data.status
          : resData.status;

      const nextConfidence =
        typeof data.confidence === 'number' ? data.confidence : resData.confidence;
      const initialConfidence =
        resData.reverification?.initial_confidence ?? resData.confidence;
      const initialStatus =
        resData.reverification?.initial_status ?? resData.status;

      const updatedResult: WildEdibleResult = {
        ...resData,
        status: nextStatus,
        confidence: nextConfidence,
        basis: data.basis || resData.basis,
        similar_toxic_warning:
          data.similar_toxic_warning !== undefined ? data.similar_toxic_warning : resData.similar_toxic_warning,
        season_warning:
          data.season_warning !== undefined ? data.season_warning : resData.season_warning,
        additional_photo_request:
          data.additional_photo_request !== undefined
            ? data.additional_photo_request
            : resData.additional_photo_request,
        recommended_next_shots: Array.isArray(data.recommended_next_shots)
          ? data.recommended_next_shots
          : resData.recommended_next_shots,
        disclaimer: data.disclaimer || resData.disclaimer,
        recipe: nextStatus === 'EDIBLE' ? resData.recipe : undefined,
        reverification: {
          reverification_summary: data.reverification_summary || '사용자 답변을 반영해 재판정을 완료했습니다.',
          final_safety_guidance: data.final_safety_guidance || data.disclaimer || resData.disclaimer,
          answered_at: Date.now(),
          initial_confidence: initialConfidence,
          initial_status: initialStatus,
          updated_confidence: nextConfidence,
          updated_status: nextStatus,
        },
      };

      if (onUpdateResult) {
        onUpdateResult(updatedResult);
      }
    } catch (err: any) {
      setReverifyError(err?.message || 'AI 재판정 중 오류가 발생했습니다.');
    } finally {
      setReverifyLoading(false);
    }
  };

  const toggleSection = (key: keyof SectionOpenState) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExpandAll = () => {
    setOpenSections({
      warning: true,
      details: true,
      dongui: true,
      prep: true,
      recipe: true,
      preservation: true,
      candidates: true,
      followup: true,
    });
  };

  const handleCollapseAll = () => {
    setOpenSections({
      warning: false,
      details: false,
      dongui: false,
      prep: false,
      recipe: false,
      preservation: false,
      candidates: false,
      followup: false,
    });
  };

  const speakFollowupAnswer = (rawText: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const cleaned = rawText
      .replace(/[*#`_>-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return;
    const concise = cleaned.length > 220 ? `${cleaned.slice(0, 220)}...` : cleaned;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(concise);
      utterance.lang = 'ko-KR';
      utterance.rate = 1.02;
      utterance.onstart = () => setIsFollowupSpeaking(true);
      utterance.onend = () => setIsFollowupSpeaking(false);
      utterance.onerror = () => setIsFollowupSpeaking(false);
      setIsFollowupSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsFollowupSpeaking(false);
    }
  };

  const stopFollowupSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsFollowupSpeaking(false);
  };

  const handleSendFollowup = async (customQuestion?: string) => {
    const q = (customQuestion ?? followupInput).trim();
    if (!q || followupLoading) return;

    const userMsg = { id: `u_${Date.now()}`, role: 'user' as const, text: q };
    const nextHistory = [...followupMessages, userMsg];
    setFollowupMessages(nextHistory);
    setFollowupInput('');
    setFollowupError(null);
    setFollowupLoading(true);

    try {
      const data = await askFollowupQuestion(resData, q, followupMessages.slice(-6));

      setFollowupMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'ai', text: data.answer }
      ]);
      if (autoSpeakFollowupRef.current && data.answer && !isLowPowerModeActive()) {
        speakFollowupAnswer(data.answer);
      }
    } catch (err: any) {
      setFollowupError(err?.message || '추가 질문 처리 중 오류가 발생했습니다.');
    } finally {
      setFollowupLoading(false);
    }
  };

  const handleToggleFollowupVoice = () => {
    if (isFollowupListening) {
      followupSpeechRef.current?.stop();
      followupSpeechRef.current = null;
      setIsFollowupListening(false);
      return;
    }

    setFollowupSttNotice(null);
    const session = startKoreanSpeechRecognition({
      onStart: () => setIsFollowupListening(true),
      onResult: (transcript) => {
        setFollowupInput(transcript);
        setFollowupSttNotice(null);
        handleSendFollowup(transcript);
      },
      onError: (msg) => {
        setFollowupSttNotice(msg);
      },
      onEnd: () => {
        setIsFollowupListening(false);
        followupSpeechRef.current = null;
      },
    });
    followupSpeechRef.current = session;
  };

  const toggleHomeIngredient = (ing: string) => {
    setSelectedHomeIngredients((prev) =>
      prev.includes(ing) ? prev.filter((i) => i !== ing) : [...prev, ing]
    );
  };

  const handleAddCustomIngredient = () => {
    if (!customIngredientInput.trim()) return;
    const item = customIngredientInput.trim();
    if (!selectedHomeIngredients.includes(item)) {
      setSelectedHomeIngredients((prev) => [...prev, item]);
    }
    setCustomIngredientInput('');
  };

  const handleGenerateCustomRecipe = async () => {
    if (selectedHomeIngredients.length === 0) {
      alert('최소 1개 이상의 집에 있는 재료를 선택하거나 입력해주세요.');
      return;
    }

    setCustomRecipeLoading(true);
    setCustomRecipeResult(null);

    try {
      const data = await requestCustomRecipe<any>(
        `${resData.name} 요리 레시피 (집에 있는 재료: ${selectedHomeIngredients.join(', ')}) 활용법`
      );
      if (data?.recipe) {
        setCustomRecipeResult(data.recipe);
      } else {
        // Fallback custom text
        setCustomRecipeResult({
          title: `${resData.name} 맞춤 조림 및 무침`,
          difficulty: '보통',
          cooking_time_minutes: 20,
          ingredients: [resData.name, ...selectedHomeIngredients],
          steps: [
            `손질한 ${resData.name}를 끓는 물에 소금을 넣고 살짝 데친 후 찬물에 헹궈 물기를 짭니다.`,
            `선택하신 재료(${selectedHomeIngredients.join(', ')})를 적절한 비율로 섞어 양념장을 만듭니다.`,
            `준비된 양념에 ${resData.name}를 넣고 조물조물 무치거나 팬에 살짝 볶아 완성합니다.`
          ]
        });
      }
    } catch {
      setCustomRecipeResult({
        title: `${resData.name} 맞춤 레시피`,
        difficulty: '쉬움',
        cooking_time_minutes: 15,
        ingredients: [resData.name, ...selectedHomeIngredients],
        steps: [`데친 ${resData.name}에 ${selectedHomeIngredients.join(', ')}을 더해 맛있게 조리하세요.`]
      });
    } finally {
      setCustomRecipeLoading(false);
    }
  };

  const toxicName = extractToxicName(resData.similar_toxic_warning, resData.similar_toxic_name);
  const toxicScientificName = resData.similar_toxic_scientific_name;
  const localToxicCrossMatch = findLocalToxicCrossMatch([
    resData.name,
    resData.scientific_name,
    resData.similar_toxic_name,
    resData.similar_toxic_warning,
    resData.companion_toxic_warning,
  ]);
  const matchedOfflineToxicName =
    findMatchedOfflineToxicName([
      resData.name,
      resData.similar_toxic_name,
      resData.similar_toxic_warning,
      resData.companion_toxic_warning,
    ]) || localToxicCrossMatch?.toxicKeyword || null;
  const matchedToxicDisplayLabel = localToxicCrossMatch
    ? en
      ? localToxicCrossMatch.toxicNameEn
      : localToxicCrossMatch.toxicNameKo
    : matchedOfflineToxicName;
  const confStyle = getConfidenceStyle(resData.confidence);
  const needsMorePhotos = resData.status === 'CAUTION' || resData.confidence < 80;
  const seasonWarningText =
    resData.season_warning && resData.season_warning.trim() !== '' && resData.season_warning !== 'null'
      ? resData.season_warning
      : null;
  const verificationQuestions = Array.isArray(resData.verification_questions)
    ? resData.verification_questions.slice(0, 3)
    : [];
  const candidateEliminationItems = Array.isArray(resData.candidate_elimination)
    ? resData.candidate_elimination
        .filter((item) => item && item.question && item.yes_favors && item.no_favors)
        .slice(0, 3)
    : [];
  const [eliminationAnswers, setEliminationAnswers] = useState<Record<number, 'yes' | 'no'>>({});
  const [doubleCheckMap, setDoubleCheckMap] = useState<Record<number, boolean>>({});
  const [doubleCheckSaved, setDoubleCheckSaved] = useState<boolean>(false);
  const [saveGateOpen, setSaveGateOpen] = useState<boolean>(false);
  const [saveGateChecked, setSaveGateChecked] = useState<boolean>(false);
  const [largeDistinctionOpen, setLargeDistinctionOpen] = useState<boolean>(false);
  const [fieldCardOpen, setFieldCardOpen] = useState<boolean>(false);
  const [prevCompareOpen, setPrevCompareOpen] = useState<boolean>(false);

  const requiresRiskySaveGate =
    resData.status === 'TOXIC' ||
    resData.status === 'CAUTION' ||
    resData.confidence < 65 ||
    (Array.isArray(resData.unverified_features) &&
      resData.unverified_features.filter((f) => typeof f === 'string' && f.trim()).length >= 2);

  const handleRequestSaveToEncyclopedia = () => {
    if (!onSaveToEncyclopedia) return;
    if (requiresRiskySaveGate) {
      setSaveGateChecked(false);
      setSaveGateOpen(true);
      return;
    }
    onSaveToEncyclopedia();
    setDoubleCheckSaved(true);
  };

  useEffect(() => {
    setEliminationAnswers({});
    setDoubleCheckMap({});
    setDoubleCheckSaved(false);
    setSaveGateOpen(false);
    setSaveGateChecked(false);
    setLargeDistinctionOpen(false);
    setFieldCardOpen(false);
    setPrevCompareOpen(false);
  }, [resData.name, resData.basis]);
  const shouldShowVerificationCard =
    (verificationQuestions.length > 0 &&
      (resData.confidence < 85 ||
        resData.status === 'CAUTION' ||
        resData.status === 'TOXIC' ||
        Boolean(resData.similar_toxic_warning))) ||
    Boolean(resData.reverification);
  const shouldShowNextShotsAdvisor =
    resData.confidence < 85 || resData.status === 'CAUTION' || resData.status === 'TOXIC';
  const recommendedNextShots =
    Array.isArray(resData.recommended_next_shots) && resData.recommended_next_shots.length > 0
      ? resData.recommended_next_shots.filter((s) => typeof s === 'string' && s.trim()).slice(0, 3)
      : ['잎 뒷면 잎맥 접사', '줄기 절단면', '뿌리·갓 아랫면 형태'];
  const quickDiffRows = Array.isArray(resData.quick_diff)
    ? resData.quick_diff
        .filter((row) => row && row.feature && row.target && row.toxic)
        .slice(0, 3)
    : [];
  const confidenceAudit = computeConfidenceAudit({
    aiConfidence: resData.confidence,
    status: resData.status,
    isSearchTab,
    photoCount,
    avgPhotoQualityScore,
    hasSeasonWarning: Boolean(seasonWarningText),
    isReverified: Boolean(resData.reverification),
  });

  const getStatusBadge = (status: 'EDIBLE' | 'CAUTION' | 'TOXIC') => {
    switch (status) {
      case 'EDIBLE':
        return (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-semibold text-sm">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>{en ? '○ Edible' : '○ 식용 (EDIBLE)'}</span>
          </div>
        );
      case 'CAUTION':
        return (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 font-semibold text-sm">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span>{en ? '△ Caution' : '△ 주의 (CAUTION)'}</span>
          </div>
        );
      case 'TOXIC':
        return (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 font-semibold text-sm">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            <span>{en ? '✕ Toxic' : '✕ 독성 (TOXIC)'}</span>
          </div>
        );
    }
  };

  const handleCopyExpertSummary = async () => {
    const memoText = resData.field_memo?.trim() ? resData.field_memo.trim() : en ? 'None' : '없음';
    const summaryText = en
      ? [
          '[Sanyachae AI Field Identification Summary]',
          `• Name: ${resData.name}`,
          `• Scientific Name: ${resData.scientific_name || '-'}`,
          `• Safety Grade: ${resData.status}`,
          `• Match: ${resData.confidence}%`,
          `• Key Distinction: ${briefDistinction}`,
          `• Field Memo: ${memoText}`,
        ].join('\n')
      : [
          '[산야채 AI 현장 판별 요약]',
          `• 이름: ${resData.name}`,
          `• 학명: ${resData.scientific_name || '-'}`,
          `• 안전 등급: ${briefStatusLabel} (${resData.status})`,
          `• 일치도: ${resData.confidence}%`,
          `• 교차 검증 신뢰도: ${confidenceAudit.grade} (${confidenceAudit.rationale})`,
          `• 핵심 구별점: ${briefDistinction}`,
          `• 현장 메모: ${memoText}`,
        ].join('\n');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summaryText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = summaryText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setSummaryCopied(true);
      triggerSuccessHaptic();
      onShowToast?.(
        en
          ? 'Field summary copied to clipboard.'
          : '전문가 확인용 요약이 클립보드에 복사되었습니다.'
      );
      setTimeout(() => setSummaryCopied(false), 1500);
    } catch {
      onShowToast?.(en ? 'Failed to copy to clipboard.' : '클립보드 복사에 실패했습니다.');
    }
  };

  const [inquiryCopied, setInquiryCopied] = useState<boolean>(false);
  const [companionCopied, setCompanionCopied] = useState<boolean>(false);
  const [channelSent, setChannelSent] = useState<boolean>(false);
  const [nameCopied, setNameCopied] = useState<boolean>(false);
  const [sciNameCopied, setSciNameCopied] = useState<boolean>(false);

  const handleCopyCompanionShare = async () => {
    const statusKo =
      resData.status === 'EDIBLE'
        ? '식용 가능'
        : resData.status === 'CAUTION'
        ? '주의·재확인'
        : '독성·식용불가';
    const keyLine =
      quickDiffRows.length > 0
        ? `${quickDiffRows[0].feature}: ${quickDiffRows[0].target}`
        : (resData.basis || '').split(/[.!?]\s*/)[0] || resData.basis;
    const companionWarn =
      resData.companion_toxic_warning &&
      resData.companion_toxic_warning.trim() !== '' &&
      resData.companion_toxic_warning !== 'null'
        ? resData.companion_toxic_warning.trim()
        : null;

    const lines = [
      `${resData.name} (${statusKo})`,
      `핵심 구별: ${keyLine}`,
      ...(companionWarn ? [`혼입 주의: ${companionWarn}`] : []),
    ];
    const shareText = lines.join('\n');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCompanionCopied(true);
      triggerSuccessHaptic();
      onShowToast?.('산행 일행 공유용 3줄 요약이 클립보드에 복사되었습니다.');
      setTimeout(() => setCompanionCopied(false), 1500);
    } catch {
      onShowToast?.('클립보드 복사에 실패했습니다.');
    }
  };

  const handleCopySciName = async () => {
    const sci = (resData.scientific_name || '').trim();
    if (!sci) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(sci);
      } else {
        const ta = document.createElement('textarea');
        ta.value = sci;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setSciNameCopied(true);
      triggerSuccessHaptic();
      onShowToast?.(`"${sci}" 학명이 클립보드에 복사되었습니다.`);
      setTimeout(() => setSciNameCopied(false), 1500);
    } catch {
      onShowToast?.('학명 복사에 실패했습니다.');
    }
  };

  const handleCopyPlantName = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(resData.name);
      } else {
        const ta = document.createElement('textarea');
        ta.value = resData.name;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setNameCopied(true);
      triggerSuccessHaptic();
      onShowToast?.(`"${resData.name}" 이름이 클립보드에 복사되었습니다.`);
      setTimeout(() => setNameCopied(false), 1500);
    } catch {
      onShowToast?.('이름 복사에 실패했습니다.');
    }
  };

  const handleCopyInquirySummary = async () => {
    const statusKo =
      resData.status === 'EDIBLE'
        ? '식용 가능 (EDIBLE)'
        : resData.status === 'CAUTION'
        ? '주의/재확인 (CAUTION)'
        : '독성/식용불가 (TOXIC)';

    const habitats =
      Array.isArray(resData.habitat_tags) && resData.habitat_tags.length > 0
        ? resData.habitat_tags.join(', ')
        : '미지정';
    const scaleStr =
      resData.size_scale && resData.size_scale !== '크기 미지정' ? resData.size_scale : '미지정';
    const sensoryParts = [
      resData.sensory_notes?.scent ? `향(${resData.sensory_notes.scent})` : '',
      resData.sensory_notes?.sap ? `진액(${resData.sensory_notes.sap})` : '',
      resData.sensory_notes?.texture ? `촉감(${resData.sensory_notes.texture})` : '',
    ].filter(Boolean);
    const sensoryStr = sensoryParts.length > 0 ? sensoryParts.join(' · ') : '미지정';

    const unverifiedList = Array.isArray(resData.unverified_features)
      ? resData.unverified_features.filter((f) => typeof f === 'string' && f.trim())
      : [];

    const lines = [
      `[산야채 AI · 전문가 2차 확인 문의]`,
      `• 추정 후보: ${resData.name}${resData.scientific_name ? ` (${resData.scientific_name})` : ''}`,
      `• 일치도 / 안전 등급: ${resData.confidence}% / ${statusKo}`,
      `• 자생 환경: ${habitats}`,
      `• 크기 기준: ${scaleStr}`,
      `• 감각 메모: ${sensoryStr}`,
      ...(unverifiedList.length > 0 ? [`• 미확인 핵심 부위: ${unverifiedList.join(', ')}`] : []),
      ...(toxicName ? [`• 유사 독초 주의: ${toxicName}`] : []),
    ];

    const summaryText = lines.join('\n');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summaryText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = summaryText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setInquiryCopied(true);
      triggerSuccessHaptic();
      onShowToast?.('전문가 문의용 요약이 클립보드에 복사되었습니다.');
      setTimeout(() => setInquiryCopied(false), 1500);
    } catch {
      onShowToast?.('클립보드 복사에 실패했습니다.');
    }
  };

  const handleToggleSafety30Briefing = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onShowToast?.('이 브라우저에서는 음성 읽기 기능을 지원하지 않습니다.');
      return;
    }

    if (isSafety30Speaking) {
      window.speechSynthesis.cancel();
      setIsSafety30Speaking(false);
      return;
    }

    const statusKo =
      resData.status === 'EDIBLE'
        ? '식용 가능'
        : resData.status === 'CAUTION'
        ? '주의 및 재확인 필요'
        : '독성, 식용 불가';

    const keyPoint =
      quickDiffRows.length > 0
        ? `핵심 구별 포인트는 ${quickDiffRows[0].feature}에서 ${quickDiffRows[0].target}입니다.`
        : resData.basis
        ? `핵심 특징은 ${resData.basis.split(/[.!?]\s*/)[0]}입니다.`
        : '';

    const companionPart =
      resData.companion_toxic_warning &&
      resData.companion_toxic_warning.trim() !== '' &&
      resData.companion_toxic_warning !== 'null'
        ? `동시 자생 혼입 주의. ${resData.companion_toxic_warning}`
        : '';

    const script = [
      `${resData.name}, 안전 등급은 ${statusKo}입니다.`,
      keyPoint,
      companionPart,
    ]
      .filter(Boolean)
      .join(' ');

    try {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setIsBriefing3Speaking(false);
      setIsFollowupSpeaking(false);

      const utterance = new SpeechSynthesisUtterance(script);
      utterance.lang = 'ko-KR';
      utterance.rate = 1.0;
      utterance.onstart = () => setIsSafety30Speaking(true);
      utterance.onend = () => setIsSafety30Speaking(false);
      utterance.onerror = () => setIsSafety30Speaking(false);
      setIsSafety30Speaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSafety30Speaking(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 animate-fadeIn">
      {/* Constellation Phase 3: Pl@ntNet + Gemini Dual Cross-Check Banner */}
      {resData.cross_check && resData.cross_check.status === 'mismatch' && (
        <div
          className="border-y border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-3 flex flex-col gap-2"
          role="alert"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-[var(--safe-toxic)] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[var(--safe-toxic)] leading-snug" style={{ fontWeight: 500 }}>
                {t(locale, 'crossCheckMismatchTitle')}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-relaxed" style={{ fontWeight: 400 }}>
                {t(locale, 'crossCheckMismatchSub')}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-md bg-[var(--bg-canvas)] text-[11px]">
            <div className="px-2.5 py-2 min-w-0">
              <p className="text-[10px] text-[var(--text-secondary)]" style={{ fontWeight: 500 }}>
                {t(locale, 'crossCheckGeminiLabel')}
              </p>
              <p className="italic text-[var(--text-primary)] truncate mt-0.5" style={{ fontWeight: 500 }}>
                {resData.cross_check.geminiScientificName || '-'}
              </p>
              <p className="text-[10px] tabular-nums text-[var(--text-secondary)] mt-0.5">
                {resData.cross_check.geminiConfidence}%
              </p>
            </div>
            <div className="px-2.5 py-2 min-w-0">
              <p className="text-[10px] text-[var(--text-secondary)]" style={{ fontWeight: 500 }}>
                {t(locale, 'crossCheckPlantNetLabel')}
              </p>
              <p className="italic text-[var(--text-primary)] truncate mt-0.5" style={{ fontWeight: 500 }}>
                {resData.cross_check.plantnetScientificName || '-'}
              </p>
              <p className="text-[10px] tabular-nums text-[var(--text-secondary)] mt-0.5">
                {resData.cross_check.plantnetConfidence ?? 0}%
              </p>
            </div>
          </div>
        </div>
      )}

      {resData.cross_check && resData.cross_check.status === 'matched' && (
        <div className="border-y border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 flex items-center justify-between gap-2 flex-wrap text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--accent)]" style={{ fontWeight: 500 }}>
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{t(locale, 'crossCheckMatchedTitle')}</span>
          </span>
          <span className="tabular-nums text-[var(--text-secondary)]" style={{ fontWeight: 400 }}>
            Gemini {resData.cross_check.geminiConfidence}% · Pl@ntNet {resData.cross_check.plantnetConfidence ?? 0}%
          </span>
        </div>
      )}

      {resData.cross_check &&
        resData.cross_check.status === 'single' &&
        resData.data_source === 'ai_scan' && (
          <div className="border-y border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]" style={{ fontWeight: 400 }}>
            <span>{t(locale, 'crossCheckSingleLabel')}</span>
            <span className="tabular-nums">{resData.cross_check.geminiConfidence}%</span>
          </div>
        )}

      {/* Constellation Safety Guard 1-Line Conflict-Blocked Badge */}
      {safetyGuardEnforced && (
        <div
          className="border-y border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 flex items-center gap-2 text-[11px] text-[var(--safe-toxic)]"
          style={{ fontWeight: 500 }}
          role="status"
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t(locale, 'safetyGuardEnforcedBadge')}</span>
        </div>
      )}

      {/* Constellation Phase 2: GBIF Taxonomy Verification 1-Line Bar */}
      {gbifState !== 'idle' && (
        <div className="border-y border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 flex flex-col gap-1">
          {gbifState === 'verified' && gbifMatch ? (
            <>
              <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-[var(--accent)]" style={{ fontWeight: 500 }}>
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{t(locale, 'gbifVerifiedBadge')}</span>
                  {gbifMatch.status === 'SYNONYM' && (
                    <span className="px-1.5 py-0.5 rounded border border-[var(--border-hairline)] text-[10px] text-[var(--text-secondary)]" style={{ fontWeight: 400 }}>
                      {t(locale, 'gbifSynonymLabel')}
                    </span>
                  )}
                </span>
                {(gbifMatch.family || gbifMatch.genus) && (
                  <span className="text-[var(--text-secondary)] truncate" style={{ fontWeight: 400 }}>
                    {gbifMatch.family ? `${t(locale, 'gbifFamilyLabel')} ${gbifMatch.family}` : ''}
                    {gbifMatch.family && gbifMatch.genus ? ' · ' : ''}
                    {gbifMatch.genus ? `${t(locale, 'gbifGenusLabel')} ${gbifMatch.genus}` : ''}
                  </span>
                )}
              </div>
              {gbifMatch.status === 'SYNONYM' && (gbifMatch.acceptedName || gbifMatch.canonicalName) && (
                <p className="text-[11px] text-[var(--text-secondary)] leading-snug" style={{ fontWeight: 400 }}>
                  {t(locale, 'gbifAcceptedNameLabel')}:{' '}
                  <span className="italic text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                    {gbifMatch.acceptedName || gbifMatch.canonicalName}
                  </span>
                </p>
              )}
            </>
          ) : (
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]" style={{ fontWeight: 400 }}>
              <span>{t(locale, 'gbifTaxonomyLabel')}</span>
              <span>
                {gbifState === 'loading'
                  ? t(locale, 'gbifChecking')
                  : gbifState === 'offline'
                  ? t(locale, 'gbifOfflineLabel')
                  : t(locale, 'gbifUnverifiedLabel')}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Constellation Phase 4: Priority External Expert Links for Mismatch / TOXIC / CAUTION */}
      {(() => {
        const expertSci = (
          resData.scientific_name ||
          gbifMatch?.canonicalName ||
          gbifMatch?.scientificName ||
          ''
        ).trim();
        const isPriorityVerify =
          resData.cross_check?.status === 'mismatch' ||
          resData.status === 'TOXIC' ||
          resData.status === 'CAUTION';
        if (!expertSci || !isPriorityVerify) return null;
        const inatUrl = `https://www.inaturalist.org/taxa/search?q=${encodeURIComponent(expertSci)}`;
        const gbifUrl = gbifMatch?.usageKey
          ? `https://www.gbif.org/species/${gbifMatch.usageKey}`
          : `https://www.gbif.org/species/search?q=${encodeURIComponent(expertSci)}`;
        return (
          <div className="border-y border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2.5 flex flex-col gap-1.5">
            <span className="text-[11px] text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
              {t(locale, 'expertVerifyPriorityHeading')}
            </span>
            <div className="flex items-center gap-3 flex-wrap text-xs">
              <a
                href={inatUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--accent)] hover:opacity-80 transition"
                style={{ fontWeight: 500 }}
              >
                <span>{t(locale, 'expertInatLink')}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              <span className="text-[var(--border-hairline)]">|</span>
              <a
                href={gbifUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--accent)] hover:opacity-80 transition"
                style={{ fontWeight: 500 }}
              >
                <span>{t(locale, 'expertGbifLink')}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>
          </div>
        );
      })()}

      {/* Top 3-Line Quick Briefing Card (Outdoor At-a-Glance) */}
      <div
        className={`rounded-2xl p-4 border flex flex-col gap-2.5 ${
          resData.status === 'TOXIC'
            ? 'bg-[#1A1519] border-rose-400/25'
            : resData.status === 'CAUTION' || resData.confidence < 80
            ? 'bg-[#191815] border-amber-400/25'
            : 'bg-[#141D1B] border-emerald-400/25'
        }`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-semibold text-slate-100 flex items-center gap-1.5 flex-wrap">
            <BookOpen className="w-3.5 h-3.5 text-emerald-400/90" />
            <span>{en ? 'Summary' : '판별 요약'}</span>
            {(resData.confidence < 65 ||
              (Array.isArray(resData.unverified_features) &&
                resData.unverified_features.filter((f) => typeof f === 'string' && f.trim()).length >= 2)) && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-400/30 text-amber-300 font-medium">
                {en ? '! Uncertain · Verify' : '! 유보 · 추가 확인 권장'}
              </span>
            )}
            {(resData.capture_mode === '버섯' ||
              (resData.category || '').includes('버섯') ||
              Boolean(
                resData.similar_toxic_warning &&
                  resData.similar_toxic_warning.trim() !== '' &&
                  resData.similar_toxic_warning !== 'null'
              ) ||
              Boolean(toxicName)) && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-400/30 text-amber-300 font-medium">
                {en ? 'High-Risk · Expert Check' : '고위험군 · 전문가 교차 확인 권장'}
              </span>
            )}
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setFieldCardOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border bg-[#0F141B] hover:bg-[#1C2430] border-white/[0.1] text-slate-200 transition active:scale-[0.98] shrink-0"
            >
              <ImageIcon className="w-3 h-3 text-emerald-400/90" />
              <span>{en ? 'Card View' : '카드 뷰'}</span>
            </button>
            {!isSearchTab && previousResult && (
              <button
                type="button"
                onClick={() => setPrevCompareOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border bg-[#0F141B] hover:bg-[#1C2430] border-white/[0.1] text-slate-200 transition active:scale-[0.98] shrink-0"
              >
                <Columns2 className="w-3 h-3 text-emerald-400/90" />
                <span>{en ? 'Compare Prev' : '직전 결과와 비교'}</span>
              </button>
            )}
            {!isSearchTab && onConservativeReidentify && (
              <button
                type="button"
                onClick={onConservativeReidentify}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border bg-[#0F141B] hover:bg-[#1C2430] border-amber-400/25 text-amber-300 transition active:scale-[0.98] shrink-0"
              >
                <ShieldAlert className="w-3 h-3" />
                <span>{en ? 'Strict Rescan' : '보수적 재판별'}</span>
              </button>
            )}
            {onToggleRecheck && (
              <button
                type="button"
                onClick={onToggleRecheck}
                aria-pressed={Boolean(isRecheckPinned)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition active:scale-[0.98] shrink-0 ${
                  isRecheckPinned
                    ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                    : 'bg-[#0F141B] hover:bg-[#1C2430] border-white/[0.1] text-slate-200'
                }`}
              >
                <Pin className="w-3 h-3" />
                <span>
                  {isRecheckPinned
                    ? en
                      ? 'Pinned'
                      : '재확인됨'
                    : en
                    ? 'Pin Recheck'
                    : '재확인 핀'}
                </span>
              </button>
            )}
            {isChannelConnected && onSendToChannel && (
              <button
                type="button"
                onClick={() => {
                  const isHold =
                    resData.confidence < 65 ||
                    (Array.isArray(resData.unverified_features) &&
                      resData.unverified_features.filter((f) => typeof f === 'string' && f.trim()).length >= 2);
                  const gradeSymbol = en
                    ? resData.status === 'TOXIC'
                      ? '✕ Toxic'
                      : resData.status === 'CAUTION'
                      ? '△ Caution'
                      : isHold
                      ? '! Uncertain'
                      : '○ Edible'
                    : resData.status === 'TOXIC'
                    ? '✕ 독성'
                    : resData.status === 'CAUTION'
                    ? '△ 주의'
                    : isHold
                    ? '! 유보'
                    : '○ 식용';
                  const summary = `${resData.name}(${gradeSymbol}) · ${briefDistinction}`;
                  const ok = onSendToChannel(summary);
                  if (ok) {
                    setChannelSent(true);
                    triggerSuccessHaptic();
                    window.setTimeout(() => setChannelSent(false), 1500);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] transition active:scale-[0.98] shrink-0"
              >
                {channelSent ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>{en ? 'Sent' : '전송됨'}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3 h-3" />
                    <span>{en ? 'Send to Channel' : '채널 전송'}</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyExpertSummary}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border bg-[#0F141B] hover:bg-[#1C2430] border-white/[0.1] text-slate-200 transition active:scale-[0.98] shrink-0"
            >
              {summaryCopied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-300">{en ? 'Copied' : '복사됨'}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-slate-300" />
                  <span>{en ? 'Copy Summary' : '요약 복사'}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleSafety30Briefing}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition active:scale-[0.98] shrink-0 ${
                isSafety30Speaking
                  ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                  : 'bg-[#0F141B] hover:bg-[#1C2430] border-white/[0.1] text-slate-200'
              }`}
              title="이름·안전 등급·핵심 구별 포인트·혼입 주의 30초 브리핑 듣기"
            >
              {isSafety30Speaking ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>{t(locale, 'rcBriefingStop')}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3 h-3 text-emerald-400/90" />
                  <span>{t(locale, 'rcBriefing30s')}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleToggle3LineSpeech}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition active:scale-[0.98] shrink-0 ${
                isBriefing3Speaking
                  ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                  : 'bg-[#0F141B] hover:bg-[#1C2430] border-white/[0.1] text-slate-200'
              }`}
              title={en ? 'Listen to 3-line summary' : '핵심 3줄 요약을 음성으로 듣기'}
            >
              {isBriefing3Speaking ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>{t(locale, 'rcStopAudio')}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3 h-3 text-emerald-400/90" />
                  <span>{t(locale, 'rcListenSummary')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {isAutoTranslatingEn && (
          <div className="text-[11px] text-[#1699B8] border-b border-[var(--border)] pb-1.5 flex items-center gap-1.5">
            <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
            <span>{t(locale, 'rcTranslatingEn')}</span>
          </div>
        )}

        <div className="flex flex-col gap-1.5 text-xs leading-snug bg-[#0F141B] rounded-xl p-3 border border-white/[0.06]">
          <div className="flex items-start gap-2">
            <span className="text-[11px] font-normal text-emerald-300/90 shrink-0 w-16">{t(locale, 'rcConclusion')}</span>
            <span className="text-slate-100 font-medium">{briefConclusion}</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-[11px] font-normal text-amber-300/90 shrink-0 w-16">{t(locale, 'rcDistinctionRule')}</span>
            <span className="text-slate-300">{briefDistinction}</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-[11px] font-normal text-slate-400 shrink-0 w-16">{t(locale, 'rcRecAction')}</span>
            <span className={isSafeEdibleBrief ? 'text-emerald-200/90' : 'text-amber-200 font-normal'}>
              {briefAction}
            </span>
          </div>
        </div>
      </div>

      {/* Multi-Signal Confidence Audit Strip */}
      <div className="bg-[#161D26] border border-white/[0.08] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 flex-wrap">
        <span
          className={`text-[11px] font-normal px-2.5 py-0.5 rounded-full border shrink-0 ${
            confidenceAudit.grade === '높음'
              ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300'
              : confidenceAudit.grade === '보통'
              ? 'bg-amber-500/10 border-amber-400/25 text-amber-300'
              : 'bg-rose-500/10 border-rose-400/25 text-rose-300'
          }`}
        >
          {t(locale, 'rcCrossConfidence')}:{' '}
          {en
            ? confidenceAudit.grade === '높음'
              ? 'High'
              : confidenceAudit.grade === '보통'
              ? 'Moderate'
              : 'Low'
            : confidenceAudit.grade}
        </span>
        <span className="text-[11px] text-slate-400 leading-snug flex-1 min-w-[180px]">
          {en
            ? confidenceAudit.grade === '높음'
              ? 'Cross-checked against field guide safety criteria.'
              : confidenceAudit.grade === '보통'
              ? 'Verify distinguishing traits and look-alikes before any use.'
              : 'Low certainty — do not consume without expert verification.'
            : confidenceAudit.rationale}
        </span>
      </div>

      {/* Top Reference Image / Side-by-Side Scan Comparison */}
      {isSearchTab ? (
        <WikiReferenceImage
          scientificName={resData.scientific_name}
          commonName={resData.name}
          title={resData.scientific_name ? `${resData.name} (${resData.scientific_name})` : resData.name}
          badgeTitle={t(locale, 'rcReferencePhoto')}
          accent="emerald"
          confidence={resData.confidence}
          preferredImageUrl={resData.image_url}
          wikiQuery={resData.wiki_query}
          locale={locale}
        />
      ) : (() => {
        const effectiveToxicName = toxicName || matchedToxicDisplayLabel || null;
        const effectiveToxicSci =
          toxicScientificName || localToxicCrossMatch?.toxicScientificName || undefined;
        const toxicDistinguishNote = localToxicCrossMatch
          ? en
            ? localToxicCrossMatch.toxicDistinguishEn
            : localToxicCrossMatch.toxicDistinguishKo
          : null;
        const localSelfEntry = findLocalSpeciesMatch(resData.scientific_name || resData.name || '');

        return (
          <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-3.5 flex flex-col gap-3">
            {/* Section Header with 1px divider */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-100">
                <Columns2 className="w-3.5 h-3.5 text-[#1699B8] shrink-0" />
                <span>{t(locale, 'rcScanCompareTitle')}</span>
              </span>
              <span className="text-[11px] font-normal text-slate-400 shrink-0">
                {t(locale, 'rcScanCompareSub')}
              </span>
            </div>

            {primaryPhotoUrl ? (
              <div className="grid grid-cols-2 gap-2.5">
                {/* Left: User's Captured Photo */}
                <div className="flex flex-col gap-1.5 bg-[#0F141B]/60 p-2 rounded-xl border border-white/[0.08]">
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="font-medium text-slate-200 truncate">
                      {t(locale, 'rcCapturedPhoto')}
                    </span>
                    <span className="text-[10px] font-normal text-slate-400 shrink-0">
                      {t(locale, 'tabCapture')}
                    </span>
                  </div>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      openLightbox?.({
                        src: primaryPhotoUrl,
                        alt: t(locale, 'rcCapturedPhoto'),
                        caption: resData.name,
                        badge: t(locale, 'rcCapturedPhoto'),
                      })
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openLightbox?.({
                          src: primaryPhotoUrl,
                          alt: t(locale, 'rcCapturedPhoto'),
                          caption: resData.name,
                          badge: t(locale, 'rcCapturedPhoto'),
                        });
                      }
                    }}
                    title={t(locale, 'rcTapToEnlarge')}
                    className="relative w-full rounded-xl overflow-hidden bg-black/50 border border-white/[0.08] cursor-zoom-in group"
                  >
                    <img
                      src={primaryPhotoUrl}
                      alt={t(locale, 'rcCapturedPhoto')}
                      className="w-full h-36 sm:h-44 object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1 text-[10px] text-slate-200">
                      <span className="truncate font-normal text-white">{resData.name}</span>
                    </div>
                  </div>
                </div>

                {/* Right: Auto-Resolved Free Reference Photo (Local -> Wikipedia -> Wikimedia Commons) */}
                <div className="flex flex-col gap-1.5 bg-[#0F141B]/60 p-2 rounded-xl border border-[#1699B8]/30">
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="font-medium text-[#1699B8] truncate">
                      {t(locale, 'rcReferencePhoto')}
                    </span>
                    <span className="text-[10px] font-normal text-slate-400 truncate max-w-[85px]">
                      {resData.scientific_name || resData.name}
                    </span>
                  </div>
                  <WikiReferenceImage
                    scientificName={resData.scientific_name || localSelfEntry?.scientificName}
                    commonName={resData.name}
                    title={resData.name}
                    badgeTitle={t(locale, 'rcReferencePhoto')}
                    accent="emerald"
                    compact={true}
                    preferredImageUrl={resData.image_url || localSelfEntry?.imageUrl}
                    wikiQuery={resData.wiki_query}
                    wikiQueryEn={localSelfEntry?.wikiQueryEn}
                    wikiQueryKo={localSelfEntry?.wikiQueryKo}
                    locale={locale}
                  />
                </div>
              </div>
            ) : (
              <WikiReferenceImage
                scientificName={resData.scientific_name || localSelfEntry?.scientificName}
                commonName={resData.name}
                title={resData.scientific_name ? `${resData.name} (${resData.scientific_name})` : resData.name}
                badgeTitle={t(locale, 'rcReferencePhoto')}
                accent="emerald"
                confidence={resData.confidence}
                preferredImageUrl={resData.image_url || localSelfEntry?.imageUrl}
                wikiQuery={resData.wiki_query}
                wikiQueryEn={localSelfEntry?.wikiQueryEn}
                wikiQueryKo={localSelfEntry?.wikiQueryKo}
                locale={locale}
              />
            )}

            <p className="text-[11px] font-normal text-slate-400 px-0.5">
              {t(locale, 'rcCompareWithPhotoHint')}
            </p>

            {/* Connected Toxic Look-alike Reference Photo (when local DB or AI flags a toxic look-alike) */}
            {effectiveToxicName && !localToxicCrossMatch?.isDirectToxic && (
              <div className="pt-2.5 border-t border-white/[0.08] flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span className="text-xs font-medium text-rose-200 truncate">
                      {t(locale, 'rcToxicLookalikePhotoTitle')} · {effectiveToxicName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCandidateClick(effectiveToxicName)}
                    className="text-[10px] px-2 py-0.5 rounded border border-rose-500/35 text-rose-200 hover:bg-rose-500/15 font-normal shrink-0 transition"
                  >
                    {t(locale, 'rcViewGuideLink')}
                  </button>
                </div>
                <WikiReferenceImage
                  scientificName={effectiveToxicSci}
                  commonName={effectiveToxicName}
                  title={
                    effectiveToxicSci
                      ? `${effectiveToxicName} (${effectiveToxicSci})`
                      : effectiveToxicName
                  }
                  badgeTitle={t(locale, 'rcToxicBadge')}
                  accent="rose"
                  compact={true}
                  preferredImageUrl={localToxicCrossMatch?.toxicImageUrl}
                  wikiQueryEn={localToxicCrossMatch?.toxicWikiQueryEn}
                  wikiQueryKo={localToxicCrossMatch?.toxicWikiQueryKo}
                  locale={locale}
                />
                {toxicDistinguishNote && (
                  <p className="text-[11px] font-normal text-rose-200/85 leading-relaxed px-2.5 py-2 rounded-lg bg-[#0F141B]/60 border border-rose-500/20">
                    {toxicDistinguishNote}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Top Summary Card with Visual Confidence Gauge Bar */}
      <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-5 flex flex-col gap-4 relative overflow-hidden">

        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Calm 1-line Data Source Badge (Local DB / Public Wiki / AI Scan) */}
              {(() => {
                const src = resData.data_source || (isSearchTab ? 'ai_scan' : 'ai_scan');
                const sourceLabel =
                  src === 'local_db'
                    ? resData.data_source_detail === 'public_plants_db'
                      ? t(locale, 'sourcePlantsDb')
                      : t(locale, 'sourceLocalDb')
                    : src === 'public_wiki'
                    ? t(locale, 'sourcePublicWiki')
                    : t(locale, 'sourceAiScan');
                const sourceStyle =
                  src === 'local_db'
                    ? 'border-[#1699B8]/40 text-[#1699B8] bg-[#1699B8]/10'
                    : src === 'public_wiki'
                    ? 'border-slate-500/40 text-slate-300 bg-slate-800/70'
                    : 'border-slate-600/50 text-slate-200 bg-slate-800/80';
                return (
                  <span
                    className={`text-[11px] font-normal px-2 py-0.5 rounded border ${sourceStyle}`}
                  >
                    {sourceLabel}
                  </span>
                );
              })()}
              <span className="text-xs font-normal px-2.5 py-0.5 rounded bg-slate-800 text-slate-300 w-fit border border-slate-700/60">
                {resData.category}
              </span>
              {isSearchTab &&
                (resData.data_source === 'local_db' || resData.data_source === 'public_wiki') &&
                onRequestDeepAiSearch && (
                  <button
                    type="button"
                    onClick={onRequestDeepAiSearch}
                    className="text-[11px] font-normal px-2 py-0.5 rounded border border-[#1699B8]/45 text-[#1699B8] hover:bg-[#1699B8]/10 inline-flex items-center gap-1 transition"
                    title={t(locale, 'deepAiAnalyzeTitle')}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{t(locale, 'deepAiAnalyzeBtn')}</span>
                  </button>
                )}
              {isSearchTab && isOfflineFallback && (
                <span className="text-[10px] font-normal px-2 py-0.5 rounded border border-amber-400/35 text-amber-300 bg-amber-500/10">
                  {en ? 'Saved Offline Archive' : '저장된 오프라인 도감'}
                </span>
              )}
              {isSearchTab && isCachedResult && !isOfflineFallback && (
                <>
                  <span className="text-[10px] font-normal px-2 py-0.5 rounded border border-[#1699B8]/35 text-[#1699B8] bg-[#1699B8]/10">
                    {en ? 'Cached' : '캐시됨'}
                  </span>
                  {onForceRefreshSearch && (
                    <button
                      type="button"
                      onClick={onForceRefreshSearch}
                      className="text-[10px] font-normal px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center gap-1 transition"
                      title={en ? 'Bypass cache and re-analyze with AI' : '캐시를 무시하고 AI로 새로 분석합니다'}
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>{en ? 'Refresh' : '새로 분석'}</span>
                    </button>
                  )}
                </>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-2xl font-bold text-white tracking-tight">
                {resData.name}
              </h2>
              <button
                type="button"
                onClick={handleCopyPlantName}
                className="px-2 py-1 rounded-lg bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 hover:text-slate-100 text-[11px] font-medium inline-flex items-center gap-1 transition"
                title={`"${resData.name}" 국명 복사`}
                aria-label={`${resData.name} 이름 복사`}
              >
                {nameCopied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-300">{en ? 'Copied' : '복사됨'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>{en ? 'Copy' : '복사'}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onCandidateClick(resData.name)}
                className="px-2 py-1 rounded-lg bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 hover:text-slate-100 text-[11px] font-medium flex items-center gap-1 transition"
                title={en ? `Cross-check "${resData.name}" in Search` : `"${resData.name}" 통합 검색으로 2차 확인`}
              >
                <Search className="w-3 h-3 text-emerald-400/90" />
                <span>{en ? 'Search' : '상세 검색'}</span>
              </button>
              {matchedOfflineToxicName && onOpenOfflineToxicRef && (
                <button
                  type="button"
                  onClick={() => onOpenOfflineToxicRef(matchedOfflineToxicName)}
                  className="px-2 py-1 rounded-lg bg-[#0F141B] hover:bg-[#1E2733] border border-rose-400/25 text-rose-300 text-[11px] font-normal flex items-center gap-1 transition"
                  title={
                    en
                      ? `Compare "${matchedToxicDisplayLabel}" in Offline Look-alikes Guide`
                      : `오프라인 내장 대조표에서 "${matchedOfflineToxicName}" 즉시 비교`
                  }
                >
                  <ShieldAlert className="w-3 h-3 shrink-0" />
                  <span>{t(locale, 'checkLookalikesGuideBtn')}</span>
                </button>
              )}
            </div>
            {resData.scientific_name && resData.scientific_name.trim() !== '' && (
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <p className="text-xs font-normal text-slate-400 italic">
                  {resData.scientific_name}
                </p>
                <button
                  type="button"
                  onClick={handleCopySciName}
                  className="px-1.5 py-0.5 rounded-md bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 text-[10px] font-normal inline-flex items-center gap-1 transition"
                  title={en ? 'Copy scientific name' : '학명 복사'}
                >
                  {sciNameCopied ? (
                    <>
                      <Check className="w-2.5 h-2.5 text-[#1699B8]" />
                      <span className="text-[#1699B8]">{en ? 'Copied' : '복사됨'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-2.5 h-2.5" />
                      <span>{en ? 'Copy Latin' : '학명 복사'}</span>
                    </>
                  )}
                </button>
                <a
                  href={`https://www.google.com/search?q=${encodeURIComponent(resData.scientific_name.trim())}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-1.5 py-0.5 rounded-md bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 text-[10px] font-normal inline-flex items-center gap-1 transition"
                  title={en ? 'Cross-check scientific name on Google' : '구글에서 학명으로 외부 교차 검색'}
                >
                  <ExternalLink className="w-2.5 h-2.5 text-slate-400" />
                  <span>{en ? 'Search Latin' : '학명 검색'}</span>
                </a>
              </div>
            )}
          </div>
          <div className="text-right flex flex-col items-end gap-2">
            <div>
              <div className="text-[11px] text-slate-400 mb-1">{t(locale, 'rcEdibilityVerdict')}</div>
              {getStatusBadge(resData.status)}
            </div>
            <button
              type="button"
              onClick={handleToggleSpeech}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-normal border transition active:scale-[0.98] ${
                isSpeaking
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-300 hover:bg-rose-500/30'
                  : 'bg-[#1699B8]/15 border-[#1699B8]/35 text-[#1699B8] hover:bg-[#1699B8]/25'
              }`}
              title={en ? 'Read key summary aloud' : '핵심 내용을 한국어 음성으로 브리핑합니다'}
            >
              {isSpeaking ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{t(locale, 'rcVoiceStop')}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#1699B8]" />
                  <span>{t(locale, 'rcVoiceGuide')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 1-Second Outdoor Visual Scan Bar (Key Morphological Traits) */}
        {Array.isArray(resData.key_traits) &&
          resData.key_traits.filter((t) => typeof t === 'string' && t.trim()).length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {resData.key_traits
                .filter((t) => typeof t === 'string' && t.trim())
                .slice(0, 4)
                .map((trait, idx) => (
                  <span
                    key={`key_trait_${idx}`}
                    className="text-[11px] px-2 py-0.5 rounded-md bg-[#0F141B] border border-white/[0.08] text-slate-200 font-medium"
                  >
                    {trait}
                  </span>
                ))}
            </div>
          )}

        {/* Calm 3-Column Safety Summary Bar */}
        {(() => {
          const unverifiedCount = Array.isArray(resData.unverified_features)
            ? resData.unverified_features.filter((f) => typeof f === 'string' && f.trim()).length
            : 0;
          const hasCompanionWarn = Boolean(
            resData.companion_toxic_warning &&
              resData.companion_toxic_warning.trim() !== '' &&
              resData.companion_toxic_warning !== 'null'
          );
          const hasSeasonalMismatch = Boolean(
            (resData.seasonal_mismatch_warning &&
              resData.seasonal_mismatch_warning.trim() !== '' &&
              resData.seasonal_mismatch_warning !== 'null') ||
              seasonWarningText
          );
          const hasAlert = hasCompanionWarn || hasSeasonalMismatch;

          return (
            <div className="flex items-center gap-3 border-y border-[var(--border-hairline)] py-3">
              <ConfidenceArcGauge
                confidence={resData.confidence}
                status={resData.status}
                size={84}
                locale={locale}
              />
              <div className="flex-1 grid grid-cols-3 divide-x divide-[var(--border-hairline)] text-center min-w-0">
                <div className="px-1.5 py-1 flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-400">{en ? 'Match' : '신뢰도'}</span>
                  <span className="text-xs tabular-nums text-slate-100">
                    {resData.confidence}%
                  </span>
                </div>
                <div className="px-1.5 py-1 flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-400">{en ? 'Unverified' : '미확인'}</span>
                  <span
                    className={`text-xs tabular-nums ${
                      unverifiedCount > 0 ? 'text-amber-300' : 'text-slate-200'
                    }`}
                  >
                    {unverifiedCount > 0
                      ? en
                        ? `${unverifiedCount}`
                        : `${unverifiedCount}개`
                      : en
                      ? 'None'
                      : '없음'}
                  </span>
                </div>
                <div className="px-1.5 py-1 flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-400">{en ? 'Season/Mix' : '혼입/시기'}</span>
                  <span
                    className={`text-xs ${
                      hasAlert ? 'text-amber-300' : 'text-slate-200'
                    }`}
                  >
                    {hasAlert ? (en ? 'Caution' : '주의') : en ? 'OK' : '양호'}
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Season / Timing Cross-Verification Warning Badge */}
        {seasonWarningText && (
          <div className="bg-yellow-500/15 border border-yellow-500/40 rounded-xl p-3.5 flex items-start gap-2.5 text-yellow-200">
            <CalendarClock className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-yellow-500/25 border border-yellow-400/40 text-yellow-200">
                  {t(locale, 'rcSeasonWarningTitle')}
                </span>
                <span className="text-[11px] text-yellow-300/80">{t(locale, 'rcSeasonMismatchBadge')}</span>
              </div>
              <p className="text-xs text-yellow-100/95 leading-relaxed">{seasonWarningText}</p>
            </div>
          </div>
        )}

        {/* Confidence Gauge Bar Component */}
        <div className="bg-[#0F141B] rounded-xl p-3.5 border border-white/[0.08] flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 font-normal text-slate-200">
              <Sparkles className="w-3.5 h-3.5 text-[#1699B8]" />
              <span>{t(locale, 'rcAiMatchRate')}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full border ${confStyle.badgeBg}`}>
                {en
                  ? resData.confidence >= 85
                    ? 'High'
                    : resData.confidence >= 65
                    ? 'Moderate'
                    : 'Low'
                  : confStyle.label}
              </span>
            </div>
            <span className={`font-medium tabular-nums text-sm ${confStyle.textColor}`}>
              {t(locale, 'rcMatchLabel')} {resData.confidence}%
            </span>
          </div>
          {/* Progress Bar with 3-tier colors */}
          <div className="w-full h-2.5 rounded-full bg-slate-800/90 overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full transition-all duration-700 ease-out ${confStyle.barColor}`}
              style={{ width: `${Math.min(100, Math.max(5, resData.confidence))}%` }}
            />
          </div>

          {/* One-Line Re-verification Confidence Timeline */}
          {resData.reverification &&
            typeof resData.reverification.initial_confidence === 'number' &&
            resData.reverification.initial_status && (() => {
              const statusShort = (st: 'EDIBLE' | 'CAUTION' | 'TOXIC') =>
                st === 'EDIBLE' ? '식용' : st === 'CAUTION' ? '주의' : '독성';
              const initConf = resData.reverification!.initial_confidence!;
              const initSt = statusShort(resData.reverification!.initial_status!);
              const finalConf = resData.reverification!.updated_confidence ?? resData.confidence;
              const finalSt = statusShort(resData.reverification!.updated_status ?? resData.status);

              return (
                <div className="pt-1.5 mt-0.5 border-t border-white/[0.06] flex items-center gap-1.5 text-[11px] text-slate-300 flex-wrap">
                  <span className="text-slate-400 shrink-0">재검증 이력:</span>
                  <span className="font-mono text-slate-300">
                    초기 판별 {initConf}% ({initSt})
                  </span>
                  <span className="text-slate-500">→</span>
                  <span className="font-mono font-semibold text-emerald-300">
                    확인 질문 반영 {finalConf}% ({finalSt})
                  </span>
                </div>
              );
            })()}
        </div>

        {/* Seasonal Sanity Check: Month Mismatch Hairline Alert */}
        {resData.seasonal_mismatch_warning &&
          resData.seasonal_mismatch_warning.trim() !== '' &&
          resData.seasonal_mismatch_warning !== 'null' && (
            <div className="bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2 flex items-start gap-2">
              <CalendarClock className="w-3.5 h-3.5 text-amber-400/90 shrink-0 mt-0.5" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-semibold text-amber-300">시기 불일치 주의</span>
                <p className="text-xs text-amber-200/90 leading-relaxed">
                  {resData.seasonal_mismatch_warning}
                </p>
              </div>
            </div>
          )}

        {/* Basis */}
        <div className="bg-[#0F141B] rounded-xl p-3.5 border border-white/[0.08] flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-normal text-slate-300 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#1699B8]" /> {t(locale, 'rcBasisHeading')}
            </span>
            <button
              type="button"
              onClick={() => setLargeDistinctionOpen(true)}
              className="px-2 py-0.5 rounded-md bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.08] text-[11px] font-normal text-slate-200 transition shrink-0"
              title={en ? 'View key traits in large high-contrast text' : '햇빛 아래에서 핵심 구별 포인트만 큰 글씨로 보기'}
            >
              {t(locale, 'rcLargeView')}
            </button>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">{resData.basis}</p>
        </div>

        {/* 1:1 Quick Comparison Modal with Previous Identification */}
        {prevCompareOpen && previousResult && (
          <div
            className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
            role="dialog"
            aria-modal="true"
            aria-label="직전 판별과 1:1 비교"
            onClick={() => setPrevCompareOpen(false)}
          >
            <div
              className="w-full max-w-lg max-h-[86vh] bg-[#161D26] border border-white/[0.1] rounded-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <Columns2 className="w-4 h-4 text-emerald-400/90" />
                  <h3 className="text-sm font-semibold text-slate-100">직전 판별과 1:1 비교</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPrevCompareOpen(false)}
                  className="p-1.5 rounded-lg bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 transition"
                  title="닫기"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 overflow-y-auto">
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { tag: '현재 판별', data: resData },
                    { tag: '직전 판별', data: previousResult },
                  ].map(({ tag, data }) => {
                    const stLabel =
                      data.status === 'EDIBLE'
                        ? '○ 식용'
                        : data.status === 'CAUTION'
                        ? '△ 주의'
                        : '✕ 독성';
                    const stCls =
                      data.status === 'EDIBLE'
                        ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300'
                        : data.status === 'CAUTION'
                        ? 'bg-amber-500/10 border-amber-400/25 text-amber-300'
                        : 'bg-rose-500/10 border-rose-400/25 text-rose-300';
                    const traits = Array.isArray(data.key_traits)
                      ? data.key_traits.filter((t) => typeof t === 'string' && t.trim()).slice(0, 4)
                      : [];
                    const unverified = Array.isArray(data.unverified_features)
                      ? data.unverified_features.filter((f) => typeof f === 'string' && f.trim()).slice(0, 4)
                      : [];
                    const diffLine =
                      data.quick_diff && data.quick_diff[0]
                        ? `[${data.quick_diff[0].feature}] ${data.quick_diff[0].target}`
                        : data.basis;

                    return (
                      <div
                        key={tag}
                        className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-2.5 flex flex-col gap-2 min-w-0"
                      >
                        <span className="text-[10px] font-medium text-slate-400">{tag}</span>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs font-semibold text-slate-100 truncate">
                            {data.name}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 italic truncate">
                            {data.scientific_name || '-'}
                          </span>
                        </div>
                        <div>
                          <span
                            className={`inline-flex items-center text-[10px] px-2 py-0.5 rounded-full font-medium border ${stCls}`}
                          >
                            {stLabel} ({data.confidence}%)
                          </span>
                        </div>
                        <div className="pt-2 border-t border-white/[0.06] flex flex-col gap-1">
                          <span className="text-[10px] text-slate-400 font-medium">핵심 형태 키워드</span>
                          {traits.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {traits.map((tr, i) => (
                                <span
                                  key={`${tag}_tr_${i}`}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-[#161D26] border border-white/[0.08] text-slate-200"
                                >
                                  {tr}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-500">-</span>
                          )}
                        </div>
                        <div className="pt-2 border-t border-white/[0.06] flex flex-col gap-0.5">
                          <span className="text-[10px] text-slate-400 font-medium">핵심 구별 포인트</span>
                          <p className="text-[11px] text-slate-200 leading-snug break-words">
                            {diffLine}
                          </p>
                        </div>
                        <div className="pt-2 border-t border-white/[0.06] flex flex-col gap-0.5">
                          <span className="text-[10px] text-slate-400 font-medium">미확인 부위</span>
                          <p className="text-[11px] text-slate-300 leading-snug break-words">
                            {unverified.length > 0 ? unverified.join(', ') : '없음'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-4 py-3 border-t border-white/[0.08] shrink-0">
                <button
                  type="button"
                  onClick={() => setPrevCompareOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-200 font-medium text-xs transition"
                >
                  비교 닫기
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Clean Screenshot/Share Field Guide Card Modal */}
        {fieldCardOpen && (
          <FieldGuideCardModal
            locale={locale}
            name={resData.name}
            scientificName={resData.scientific_name}
            category={resData.category}
            status={resData.status}
            confidence={resData.confidence}
            photoUrl={primaryPhotoUrl}
            keyTraits={
              Array.isArray(resData.key_traits)
                ? resData.key_traits.filter((t) => typeof t === 'string' && t.trim()).slice(0, 4)
                : []
            }
            keyDistinction={
              quickDiffRows.length > 0
                ? `[${quickDiffRows[0].feature}] ${quickDiffRows[0].target}`
                : (resData.basis || '').split(/[.!?]\s*/)[0] || resData.basis
            }
            companionOrSeasonNote={
              resData.companion_toxic_warning &&
              resData.companion_toxic_warning.trim() !== '' &&
              resData.companion_toxic_warning !== 'null'
                ? `혼입 주의: ${resData.companion_toxic_warning}`
                : resData.seasonal_mismatch_warning &&
                  resData.seasonal_mismatch_warning.trim() !== '' &&
                  resData.seasonal_mismatch_warning !== 'null'
                ? `시기 주의: ${resData.seasonal_mismatch_warning}`
                : seasonWarningText
            }
            onClose={() => setFieldCardOpen(false)}
          />
        )}

        {/* Large Outdoor Distinction Modal */}
        {largeDistinctionOpen && (
          <DistinctionLargeModal
            name={resData.name}
            scientificName={resData.scientific_name}
            status={resData.status}
            confidence={resData.confidence}
            keyDistinction={
              quickDiffRows.length > 0
                ? `[${quickDiffRows[0].feature}] ${quickDiffRows[0].target}`
                : resData.basis
            }
            toxicName={toxicName}
            toxicWarning={
              quickDiffRows.length > 0
                ? `${quickDiffRows[0].feature}: ${quickDiffRows[0].toxic}`
                : resData.similar_toxic_warning
            }
            onClose={() => setLargeDistinctionOpen(false)}
          />
        )}

        {/* Companion Toxic Alert (Co-growing Lookalike Warning for EDIBLE results) */}
        {resData.status === 'EDIBLE' &&
          resData.companion_toxic_warning &&
          resData.companion_toxic_warning.trim() !== '' &&
          resData.companion_toxic_warning !== 'null' && (
            <div className="bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2.5 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400/90 shrink-0 mt-0.5" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-semibold text-amber-300">동시 자생 혼입 주의</span>
                <p className="text-xs text-amber-200/90 leading-relaxed">
                  {resData.companion_toxic_warning}
                </p>
              </div>
            </div>
          )}

        {/* Unverified Key Features (Transparent separation of unseen parts) */}
        {Array.isArray(resData.unverified_features) &&
          resData.unverified_features.filter((f) => typeof f === 'string' && f.trim()).length > 0 && (
            <div className="bg-[#0F141B] border border-white/[0.08] rounded-xl px-3 py-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  사진에서 미확인된 부위
                </span>
                {onRequestAdditionalPhoto && (
                  <button
                    type="button"
                    onClick={onRequestAdditionalPhoto}
                    className="px-2.5 py-1 rounded-lg bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.1] text-slate-200 text-[11px] font-medium flex items-center gap-1 transition"
                  >
                    <Camera className="w-3 h-3 text-emerald-400/90" />
                    <span>부위 추가 촬영</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {resData.unverified_features
                  .filter((f) => typeof f === 'string' && f.trim())
                  .slice(0, 4)
                  .map((part, idx) => (
                    <span
                      key={`unverified_${idx}`}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-[#161D26] border border-white/[0.08] text-slate-300"
                    >
                      {part}
                    </span>
                  ))}
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                제출된 사진에서 확인되지 않아 추측하지 않은 부위입니다. 빈 촬영 슬롯에 보완 촬영을 추가해 보세요.
              </p>
            </div>
          )}

        {/* Saved Field Memo from My Encyclopedia */}
        {resData.field_memo && resData.field_memo.trim() !== '' && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-start gap-2">
            <StickyNote className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-amber-300">내 도감 현장 메모</span>
              <p className="text-xs text-amber-100/90 leading-relaxed whitespace-pre-line">
                {resData.field_memo}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Missing Evidence Advisor: Recommended Next Shots */}
      {shouldShowNextShotsAdvisor && (
        <div className="bg-[#161D26] border border-cyan-500/35 rounded-2xl p-4 shadow-lg flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-cyan-200 flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-cyan-400" />
              정확도 향상을 위해 추가로 찍으면 좋은 부위
            </span>
            {onRequestAdditionalPhoto && (
              <button
                type="button"
                onClick={onRequestAdditionalPhoto}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 flex items-center gap-1 transition"
              >
                <Camera className="w-3 h-3" />
                <span>다각도 촬영으로 이동</span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {recommendedNextShots.map((shot, idx) => (
              <button
                key={`${shot}_${idx}`}
                type="button"
                onClick={() => onRequestAdditionalPhoto?.()}
                className="text-xs px-3 py-1.5 rounded-xl bg-[#0F141B] hover:bg-cyan-500/15 border border-cyan-500/30 text-cyan-100 font-medium flex items-center gap-1.5 transition"
                title="클릭하여 다각도 촬영 탭으로 이동"
              >
                <span className="text-cyan-400 font-bold">#{idx + 1}</span>
                <span>{shot}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 1:1 Candidate Elimination Tournament Card */}
      {candidateEliminationItems.length > 0 && (() => {
        const answeredEntries = Object.entries(eliminationAnswers);
        const answeredCount = answeredEntries.length;
        const tally = new Map<string, number>();
        for (const [idxStr, choice] of answeredEntries) {
          const item = candidateEliminationItems[Number(idxStr)];
          if (!item) continue;
          const favored = (choice === 'yes' ? item.yes_favors : item.no_favors).trim();
          if (favored) tally.set(favored, (tally.get(favored) || 0) + 1);
        }
        const sortedTally = Array.from(tally.entries()).sort((a, b) => b[1] - a[1]);
        const isTie = sortedTally.length >= 2 && sortedTally[0][1] === sortedTally[1][1];
        const leadingCandidate = !isTie && sortedTally.length > 0 ? sortedTally[0] : null;
        const pairLabels = Array.from(
          new Set(
            candidateEliminationItems.flatMap((q) => [q.yes_favors.trim(), q.no_favors.trim()]).filter(Boolean)
          )
        ).slice(0, 2);

        return (
          <div className="bg-[#161D26] border border-white/[0.1] rounded-2xl p-5 flex flex-col gap-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0F141B] border border-white/[0.08] text-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                  <Columns2 className="w-4 h-4 text-emerald-400/90" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5 flex-wrap">
                    <span>후보 소거 확인</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#0F141B] border border-white/[0.08] text-slate-300 font-mono">
                      {answeredCount}/{candidateEliminationItems.length}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                    {pairLabels.length === 2
                      ? `${pairLabels[0]} vs ${pairLabels[1]} — 현장 특징을 선택해 후보를 좁혀보세요.`
                      : '현장 특징을 예/아니오로 선택해 유력 후보를 좁혀보세요.'}
                  </p>
                </div>
              </div>
              {answeredCount > 0 && (
                <button
                  type="button"
                  onClick={() => setEliminationAnswers({})}
                  className="text-[11px] text-slate-400 hover:text-slate-200 px-2 py-1 rounded-lg bg-[#0F141B] border border-white/[0.08] transition shrink-0"
                >
                  초기화
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2">
              {candidateEliminationItems.map((item, idx) => {
                const selected = eliminationAnswers[idx];
                return (
                  <div
                    key={`${item.question}_${idx}`}
                    className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-3 flex flex-col gap-2"
                  >
                    <p className="text-xs font-medium text-slate-100 leading-snug">
                      <span className="text-emerald-400/90 font-mono mr-1.5">Q{idx + 1}.</span>
                      {item.question}
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEliminationAnswers((prev) => ({ ...prev, [idx]: 'yes' }))}
                        className={`py-2 px-2.5 rounded-lg text-xs font-medium border transition text-left flex flex-col gap-0.5 ${
                          selected === 'yes'
                            ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                            : 'bg-[#161D26] hover:bg-[#1E2733] border-white/[0.08] text-slate-200'
                        }`}
                      >
                        <span className="font-semibold">예</span>
                        <span className={`text-[10px] truncate ${selected === 'yes' ? 'text-emerald-100' : 'text-slate-400'}`}>
                          → {item.yes_favors}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEliminationAnswers((prev) => ({ ...prev, [idx]: 'no' }))}
                        className={`py-2 px-2.5 rounded-lg text-xs font-medium border transition text-left flex flex-col gap-0.5 ${
                          selected === 'no'
                            ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                            : 'bg-[#161D26] hover:bg-[#1E2733] border-white/[0.08] text-slate-200'
                        }`}
                      >
                        <span className="font-semibold">아니오</span>
                        <span className={`text-[10px] truncate ${selected === 'no' ? 'text-emerald-100' : 'text-slate-400'}`}>
                          → {item.no_favors}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {answeredCount > 0 && (
              <div className="bg-[#0F141B] border border-white/[0.08] rounded-xl p-3 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-slate-100">
                    {leadingCandidate
                      ? `현장 특징 일치 우세: ${leadingCandidate[0]}`
                      : '두 후보 특징 경합 — 추가 부위 관찰 권장'}
                  </span>
                  {leadingCandidate && (
                    <span className="text-[11px] font-mono text-emerald-300/90">
                      {leadingCandidate[1]}/{answeredCount} 일치
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-amber-300/90 leading-relaxed">
                  소거 결과는 현장 판별 보조 참고용이며, 최종 채취·섭취 전 반드시 전문가 교차 확인을 거치십시오.
                </p>
              </div>
            )}
          </div>
        );
      })()}

      {/* AI Interactive Cross-Verification Card */}
      {shouldShowVerificationCard && (
        <div className="bg-[#161D26] border border-white/[0.1] rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0F141B] border border-white/[0.08] text-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                <HelpCircle className="w-4 h-4 text-emerald-400/90" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5 flex-wrap">
                  <span>현장 교차 확인</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-400/25 text-amber-300 font-medium">
                    추가 확인 필요
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  현장에서 직접 관찰한 특징을 선택하면 일치도와 안전 기준을 재검토합니다.
                </p>
              </div>
            </div>
          </div>

          {resData.reverification && (
            <div className="bg-emerald-500/10 border border-emerald-500/35 rounded-xl p-3.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" /> AI 재판정 완료 (일치도 {resData.confidence}%)
                </span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {resData.reverification.reverification_summary}
              </p>
              <p className="text-xs text-amber-200/95 bg-black/30 rounded-lg p-2.5 border border-amber-500/25 leading-relaxed">
                <strong className="text-amber-300">최종 안전 안내:</strong> {resData.reverification.final_safety_guidance}
              </p>
            </div>
          )}

          {verificationQuestions.length > 0 && (
            <div className="flex flex-col gap-3">
              {verificationQuestions.map((q, idx) => {
                const selected = verificationAnswers[q.id];
                return (
                  <div
                    key={q.id || idx}
                    className="bg-[#0F141B] border border-white/[0.08] rounded-xl p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="text-xs font-semibold text-slate-100 leading-relaxed">
                      <span className="text-emerald-400/90 mr-1.5">Q{idx + 1}.</span>
                      {q.question}
                    </div>
                    <div className="flex flex-col gap-1 text-[11px] text-slate-400">
                      {q.yes_hint && <span>• 예: {q.yes_hint}</span>}
                      {q.no_hint && <span>• 아니오: {q.no_hint}</span>}
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-0.5">
                      {(
                        [
                          { value: 'yes', label: '예' },
                          { value: 'no', label: '아니오' },
                          { value: 'unknown', label: '모름' }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleSelectVerificationAnswer(q.id, opt.value)}
                          className={`py-2 px-2.5 rounded-lg text-xs font-semibold border transition ${
                            selected === opt.value
                              ? opt.value === 'yes'
                                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                                : opt.value === 'no'
                                ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                                : 'bg-amber-500/25 border-amber-400 text-amber-200'
                              : 'bg-[#161D26] border-slate-700/80 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}

              {reverifyError && (
                <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                  {reverifyError}
                </div>
              )}

              <button
                type="button"
                onClick={handleReverifySubmit}
                disabled={reverifyLoading || Object.keys(verificationAnswers).length === 0}
                className="w-full py-3 px-4 rounded-xl bg-[#2F7A60] hover:bg-[#388D6F] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98]"
              >
                {reverifyLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>관찰 내용 반영 중...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>관찰 내용으로 재판정</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Prominent Re-analysis CTA Card when CAUTION or Confidence < 80 */}
      {needsMorePhotos && onRequestAdditionalPhoto && (
        <div className="bg-[#161D26] border border-amber-400/25 rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-400/25 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
              <Camera className="w-4 h-4" />
            </div>
            <div className="flex flex-col gap-1 flex-1">
              <h4 className="text-sm font-semibold text-amber-200 flex items-center gap-1.5">
                <span>추가 촬영 권고</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/25 text-amber-200">
                  {resData.status === 'CAUTION' ? '주의 등급' : `일치도 ${resData.confidence}%`}
                </span>
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                {resData.additional_photo_request || '잎 뒷면 맥, 줄기 단면, 또는 뿌리 부분을 추가로 촬영하면 더 높은 정확도로 식별할 수 있습니다.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRequestAdditionalPhoto}
            className="w-full py-2.5 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-100 font-semibold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98]"
          >
            <Camera className="w-4 h-4 text-amber-300" />
            <span>추가 부위 촬영 후 재분석</span>
          </button>
        </div>
      )}

      {/* CAUTION or TOXIC Safety Block Banner */}
      {(resData.status === 'CAUTION' || resData.status === 'TOXIC') && (
        <div className="bg-[#191815] border border-amber-400/25 rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>안전 유의사항</span>
          </div>
          {resData.additional_photo_request && (
            <div className="bg-[#0F141B] rounded-xl p-3.5 border border-amber-500/20 text-xs text-slate-200 flex flex-col gap-1">
              <span className="font-semibold text-amber-300 flex items-center gap-1">
                <Camera className="w-3.5 h-3.5" /> 정확한 식별을 위한 추가 촬영 가이드
              </span>
              <p className="text-slate-300">{resData.additional_photo_request}</p>
            </div>
          )}
          <p className="text-xs text-slate-400 leading-relaxed italic bg-[#0F141B] p-3 rounded-xl border border-white/[0.08]">
            {resData.disclaimer}
          </p>
        </div>
      )}

      {/* Collapsible Emergency First-Aid Guide Card for TOXIC / CAUTION */}
      {(resData.status === 'TOXIC' || resData.status === 'CAUTION') && (
        <div
          className={`rounded-2xl border shadow-lg overflow-hidden transition-all ${
            resData.status === 'TOXIC'
              ? 'bg-rose-500/15 border-rose-500/45'
              : 'bg-amber-500/10 border-amber-500/35'
          }`}
        >
          <button
            type="button"
            onClick={() => setEmergencyGuideOpen((prev) => !prev)}
            className="w-full p-4 flex items-center justify-between hover:bg-black/15 transition text-left"
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  resData.status === 'TOXIC'
                    ? 'bg-rose-500/25 text-rose-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                <PhoneCall className="w-4 h-4" />
              </div>
              <div>
                <h3
                  className={`text-sm font-bold flex items-center gap-1.5 ${
                    resData.status === 'TOXIC' ? 'text-rose-200' : 'text-amber-200'
                  }`}
                >
                  <span>오식 의심 시 응급 대처 안내</span>
                  {resData.status === 'TOXIC' && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/30 border border-rose-400/40 text-rose-100">
                      필수 확인
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-slate-300/80">
                  섭취 후 이상 증상 발생 시 행동 수칙
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 shrink-0 ${
                resData.status === 'TOXIC' ? 'text-rose-300' : 'text-amber-300'
              } ${emergencyGuideOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {emergencyGuideOpen && (
            <div className="p-4 pt-2 border-t border-white/10 flex flex-col gap-2 text-xs text-slate-200 leading-relaxed animate-fadeIn">
              <div className="bg-black/30 rounded-xl p-3 border border-white/10 flex flex-col gap-2">
                <p>
                  <strong className="text-rose-300">1. 즉시 섭취 중단:</strong> 독성·오식이 의심되는 즉시 남은 식물·버섯이나 음식 섭취를 멈추세요.
                </p>
                <p>
                  <strong className="text-rose-300">2. 임의로 구토 유도 금지:</strong> 억지로 토하게 하면 기도 흡인 및 식도 손상 위험이 있으므로 의료진 지시 없이 구토를 유도하지 마세요.
                </p>
                <p>
                  <strong className="text-amber-300">3. 표본·사진 보관:</strong> 정확한 진단과 해독을 위해 섭취한 식물·버섯 조각 또는 촬영한 사진을 반드시 챙겨 의료진에게 보여주세요.
                </p>
                <p>
                  <strong className="text-rose-300">4. 즉시 119 또는 응급실 방문:</strong> 메스꺼움·복통·구토·설사·어지럼증·호흡곤란 등 이상 증상이 나타나면 지체 없이 <strong>119</strong>에 신고하거나 가까운 응급실을 방문하세요.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Accordion Controls Bar */}
      {(() => {
        const allSectionsOpen =
          openSections.warning &&
          openSections.details &&
          openSections.dongui &&
          openSections.prep &&
          openSections.recipe &&
          openSections.preservation &&
          openSections.candidates &&
          openSections.followup;
        return (
          <div className="flex items-center justify-between px-1 py-2 border-b border-[var(--border-hairline)] text-xs">
            <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[var(--accent)]" /> {t(locale, 'rcAnalysisDetails')}
            </span>
            <button
              type="button"
              onClick={allSectionsOpen ? handleCollapseAll : handleExpandAll}
              className="text-xs text-[var(--accent)] hover:opacity-80 transition"
            >
              {allSectionsOpen ? t(locale, 'collapseAll') : t(locale, 'expandAll')}
            </button>
          </div>
        );
      })()}

      {/* Accordion 1: Similar Toxic Warning Card with Side-by-Side Comparison (Default: Open) */}
      {resData.similar_toxic_warning && (
        <div className="bg-rose-500/15 border border-rose-500/40 rounded-2xl shadow-lg overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleSection('warning')}
            className="w-full p-4 flex items-center justify-between hover:bg-rose-500/10 transition text-left"
          >
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 animate-pulse" />
              <div>
                <h3 className="text-sm font-medium text-rose-300 flex items-center gap-1.5 flex-wrap">
                  <span>{t(locale, 'rcToxicSectionTitle')}</span>
                  {toxicName && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-500/40 text-rose-200 font-normal">
                      {t(locale, 'rcToxicConfusionRisk')}: {toxicName}
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-rose-300/80">{t(locale, 'rcToxicTopPriority')}</p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-rose-400 transition-transform duration-200 shrink-0 ${
                openSections.warning ? 'rotate-180' : ''
              }`}
            />
          </button>

          {openSections.warning && (
            <div className="p-4 pt-1 border-t border-rose-500/30 flex flex-col gap-3.5 animate-fadeIn">
              {/* Decisive 1-Line Difference Comparison Table */}
              {quickDiffRows.length > 0 && (
                <div className="bg-[#0F141B]/90 border border-rose-500/30 rounded-xl overflow-hidden mt-2">
                  <div className="px-3 py-1.5 bg-rose-500/15 border-b border-rose-500/25 text-[11px] font-medium text-rose-200">
                    {t(locale, 'rcQuickDiffTitle')}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="border-b border-white/[0.08] text-slate-400">
                          <th className="py-2 px-2.5 font-medium w-[24%]">{t(locale, 'rcQuickDiffCol')}</th>
                          <th className="py-2 px-2.5 font-medium text-emerald-300 w-[38%]">
                            {resData.name}
                          </th>
                          <th className="py-2 px-2.5 font-medium text-rose-300 w-[38%]">
                            {toxicName || t(locale, 'rcToxicDefaultName')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {quickDiffRows.map((row, idx) => (
                          <tr key={`${row.feature}_${idx}`} className="align-top">
                            <td className="py-2 px-2.5 font-medium text-slate-300">
                              {row.feature}
                            </td>
                            <td className="py-2 px-2.5 text-slate-200 leading-snug">
                              {row.target}
                            </td>
                            <td className="py-2 px-2.5 text-rose-200/95 leading-snug">
                              {row.toxic}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <p className="text-xs text-rose-200/90 leading-relaxed bg-black/30 p-3 rounded-xl border border-rose-500/20">
                {resData.similar_toxic_warning}
              </p>

              {/* Side-by-Side 2-Column Comparison Cards */}
              {toxicName && (
                <div className="pt-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs px-1">
                    <span className="font-medium text-slate-200 flex items-center gap-1.5">
                      <Columns2 className="w-3.5 h-3.5 text-[#1699B8]" />
                      {t(locale, 'rcSideBySideTitle')}
                    </span>
                    <span className="text-[10px] text-slate-400">{t(locale, 'rcWikimediaSpecimen')}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {/* Left: Target Plant */}
                    <div className="flex flex-col gap-1.5 bg-[#0F141B]/60 p-2 rounded-xl border border-emerald-500/30">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-emerald-300 truncate max-w-[90px]">
                          {resData.name}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400 shrink-0">
                          {t(locale, 'rcTargetLabel')}
                        </span>
                      </div>
                      <WikiReferenceImage
                        scientificName={resData.scientific_name}
                        commonName={resData.name}
                        title={resData.name}
                        badgeTitle={t(locale, 'rcTargetBadge')}
                        accent="emerald"
                        compact={true}
                        locale={locale}
                      />
                    </div>

                    {/* Right: Toxic Lookalike */}
                    <div className="flex flex-col gap-1.5 bg-[#0F141B]/60 p-2 rounded-xl border border-rose-500/40">
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-medium text-rose-300 truncate">
                          {toxicName}
                        </span>
                        <button
                          type="button"
                          onClick={() => onCandidateClick(toxicName)}
                          className="text-[10px] px-1.5 py-0.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 text-rose-200 font-normal shrink-0 transition"
                          title={en ? `Search "${toxicName}" in Field Guide` : `${toxicName} 통합 검색으로 바로 보기`}
                        >
                          {t(locale, 'rcViewGuideLink')}
                        </button>
                      </div>
                      <WikiReferenceImage
                        scientificName={
                          toxicScientificName || localToxicCrossMatch?.toxicScientificName || undefined
                        }
                        commonName={toxicName}
                        title={toxicName}
                        badgeTitle={t(locale, 'rcToxicBadge')}
                        accent="rose"
                        compact={true}
                        preferredImageUrl={localToxicCrossMatch?.toxicImageUrl}
                        wikiQueryEn={localToxicCrossMatch?.toxicWikiQueryEn}
                        wikiQueryKo={localToxicCrossMatch?.toxicWikiQueryKo}
                        locale={locale}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Google Images comparison buttons */}
              {toxicName && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <a
                    href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                      en ? `${toxicName} toxic plant mushroom` : `${toxicName} 독초 독버섯`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-3.5 rounded-xl bg-rose-950/70 hover:bg-rose-900/80 border border-rose-500/40 text-rose-200 hover:text-white font-normal text-xs flex items-center justify-center gap-2 transition shadow-sm group"
                  >
                    <Search className="w-3.5 h-3.5 text-rose-400 group-hover:scale-110 transition-transform" />
                    <span>
                      {en
                        ? `Compare "${toxicName}" Toxic Photos on Google`
                        : `구글에서 "${toxicName}" 독초 사진 비교 검색`}
                    </span>
                    <ExternalLink className="w-3 h-3 text-rose-300 ml-0.5" />
                  </a>
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(
                      en
                        ? `${resData.name} vs ${toxicName} difference identification`
                        : `${resData.name} ${toxicName} 구별법 차이점`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2 px-3 rounded-lg bg-black/40 hover:bg-black/60 border border-white/[0.08] text-[11px] text-slate-400 hover:text-slate-200 flex items-center justify-center gap-1.5 transition"
                  >
                    <span>
                      {en
                        ? `Search ${resData.name} vs ${toxicName} Differences`
                        : `${resData.name} vs ${toxicName} 구별법 검색`}
                    </span>
                    <ExternalLink className="w-3 h-3 text-slate-500" />
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* On-Site 2nd-Check Safety Checklist (No extra API call) */}
      {(Boolean(resData.similar_toxic_warning || toxicName) ||
        resData.status === 'CAUTION' ||
        resData.status === 'TOXIC') && (() => {
        const checklistItems: Array<{ title: string; detail?: string }> = [];
        for (const row of quickDiffRows.slice(0, 3)) {
          checklistItems.push({
            title: `[${row.feature}] ${row.target}`,
            detail: en
              ? `${toxicName || t(locale, 'rcToxicDefaultName')} diff: ${row.toxic}`
              : `${toxicName || '유사 독초'} 차이: ${row.toxic}`,
          });
        }
        if (checklistItems.length < 3) {
          for (const q of verificationQuestions) {
            if (checklistItems.length >= 3) break;
            checklistItems.push({
              title: q.question,
              detail: q.yes_hint,
            });
          }
        }
        const fallbackChecks = en
          ? [
              {
                title: 'Inspect hidden traits: leaf underside veins, stem cross-section, root, or gills',
                detail: 'Never judge by surface alone—check cut surface, scent, and sap.',
              },
              {
                title: 'Verify habitat and season against toxic look-alikes',
                detail: 'In overlapping habitats, inspect every single plant individually.',
              },
              {
                title: 'Complete secondary expert or field guide verification before foraging',
                detail: 'When in doubt, never harvest or consume.',
              },
            ]
          : [
              {
                title: '잎 뒷면·줄기 단면·뿌리(또는 주름살) 등 숨겨진 부위 특징 직접 확인',
                detail: '겉모습만으로 판단하지 말고 절단면·냄새·유액 유무를 함께 점검하세요.',
              },
              {
                title: '유사 독초·독버섯과의 자생 환경 및 시기 일치 여부 확인',
                detail: '혼생 가능성이 있는 서식지에서는 개체별 교차 확인이 필수입니다.',
              },
              {
                title: '채취·섭취 전 전문가 또는 도감 2차 교차 확인 완료',
                detail: '조금이라도 불확실하면 채취하지 않는 것이 가장 안전합니다.',
              },
            ];
        for (const fb of fallbackChecks) {
          if (checklistItems.length >= 3) break;
          checklistItems.push(fb);
        }

        const checkedCount = checklistItems.filter((_, idx) => Boolean(doubleCheckMap[idx])).length;
        const allChecked = checkedCount === checklistItems.length && checklistItems.length > 0;

        return (
          <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${
                    allChecked ? 'text-emerald-400/90' : 'text-amber-400/90'
                  }`}
                />
                <h3 className="text-xs font-medium text-slate-100">{t(locale, 'rcChecklistTitle')}</h3>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-normal tabular-nums border ${
                  allChecked
                    ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300'
                    : 'bg-amber-500/10 border-amber-400/25 text-amber-300'
                }`}
              >
                {allChecked
                  ? `${t(locale, 'rcChecklistDone')} (${checkedCount}/${checklistItems.length})`
                  : `${t(locale, 'rcChecklistPending')} (${checkedCount}/${checklistItems.length})`}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              {checklistItems.map((chk, idx) => {
                const isChecked = Boolean(doubleCheckMap[idx]);
                return (
                  <label
                    key={`dblchk_${idx}`}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer select-none transition ${
                      isChecked
                        ? 'bg-[#0F141B] border-[#3D8B6E]/30'
                        : 'bg-[#0F141B] border-white/[0.06] hover:border-white/[0.12]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() =>
                        setDoubleCheckMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="mt-0.5 w-4 h-4 rounded accent-[#2F7A60] shrink-0"
                    />
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <span
                        className={`text-xs leading-snug font-medium ${
                          isChecked ? 'text-slate-400 line-through' : 'text-slate-100'
                        }`}
                      >
                        {chk.title}
                      </span>
                      {chk.detail && (
                        <span className="text-[11px] text-slate-400 leading-snug">
                          {chk.detail}
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>

            {allChecked && onSaveToEncyclopedia && (
              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] text-emerald-300/90 font-normal">
                  {t(locale, 'rcChecklistCompleteHint')}
                </span>
                <button
                  type="button"
                  onClick={handleRequestSaveToEncyclopedia}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-medium border flex items-center gap-1 transition shrink-0 ${
                    doubleCheckSaved
                      ? 'bg-[#162620] border-[#3D8B6E]/40 text-emerald-200'
                      : 'bg-[#2F7A60] hover:bg-[#388D6F] border-[#3D8B6E]/40 text-white'
                  }`}
                >
                  {doubleCheckSaved ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>{t(locale, 'rcSavedToArchive')}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3 h-3" />
                      <span>{t(locale, 'rcSaveToArchive')}</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Accordion 2: Detailed Info Card (Default: Closed) */}
      <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl shadow-xl overflow-hidden transition-all">
        <button
          type="button"
          onClick={() => toggleSection('details')}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-800/40 transition text-left"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
              <Info className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-medium text-white">{t(locale, 'rcAccDetailsTitle')}</h3>
              <p className="text-[11px] text-slate-400">{t(locale, 'rcAccDetailsSub')}</p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
              openSections.details ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>

        {openSections.details && (
          <div className="p-4 pt-1 border-t border-white/[0.08] grid grid-cols-1 gap-2.5 text-xs animate-fadeIn">
            <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
              <span className="text-slate-400 font-semibold">제철 시기</span>
              <span className="text-slate-200">{resData.detailed_info.season}</span>
            </div>
            <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
              <span className="text-slate-400 font-semibold">서식지 및 자생지</span>
              <span className="text-slate-200">{resData.detailed_info.habitat}</span>
            </div>
            <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
              <span className="text-slate-400 font-semibold">효능 및 특징</span>
              <span className="text-slate-200">{resData.detailed_info.efficacy}</span>
            </div>
            <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
              <span className="text-slate-400 font-semibold">부작용 및 주의사항</span>
              <span className="text-slate-300">{resData.detailed_info.side_effects}</span>
            </div>
            <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
              <span className="text-slate-400 font-semibold">보관 및 손질법</span>
              <span className="text-slate-200">{resData.detailed_info.storage}</span>
            </div>
          </div>
        )}
      </div>

      {/* Accordion 3: Donguibogam (東醫寶鑑) Card (Default: Closed) */}
      <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl shadow-xl overflow-hidden transition-all">
        <button
          type="button"
          onClick={() => toggleSection('dongui')}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-800/40 transition text-left"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-medium text-white flex items-center gap-2">
                <span>{t(locale, 'rcAccDonguiTitle')}</span>
                {resData.donguibogam?.recorded ? (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-normal">
                    {en ? 'Recorded' : '원문 등재'}
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 font-normal">
                    {en ? 'Traditional' : '민간·전통'}
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-400">{t(locale, 'rcAccDonguiSub')}</p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
              openSections.dongui ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>

        {openSections.dongui && (
          <div className="p-4 pt-1 border-t border-white/[0.08] flex flex-col gap-2.5 text-xs animate-fadeIn">
            {resData.donguibogam?.recorded === false && (
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-white/[0.08] text-[11px] text-slate-400 flex items-center gap-2">
                <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>동의보감 직접 등재 기록은 없으나, 민간 한방 및 전통 본초학 기준의 약성 정보입니다.</span>
              </div>
            )}

            {resData.donguibogam?.taste_nature && (
              <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
                <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                  기미(氣味) - 성질과 맛
                </span>
                <span className="text-slate-200">{resData.donguibogam.taste_nature}</span>
              </div>
            )}

            {resData.donguibogam?.meridian && (
              <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
                <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                  귀경(歸經) - 작용 장기
                </span>
                <span className="text-slate-200">{resData.donguibogam.meridian}</span>
              </div>
            )}

            {resData.donguibogam?.efficacy && (
              <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
                <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                  전통 약효 및 치료 효능
                </span>
                <span className="text-slate-200 leading-relaxed">{resData.donguibogam.efficacy}</span>
              </div>
            )}

            {resData.donguibogam?.caution && (
              <div className="bg-amber-500/10 p-3 rounded-xl border border-amber-500/25 flex flex-col gap-1 text-amber-200">
                <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  금기 및 주의 체질
                </span>
                <span className="text-xs text-amber-200/90 leading-relaxed">{resData.donguibogam.caution}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Accordion 4: Preparation Card (Default: Closed) */}
      <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl shadow-xl overflow-hidden transition-all">
        <button
          type="button"
          onClick={() => toggleSection('prep')}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-800/40 transition text-left"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
              <Droplets className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-medium text-white">{t(locale, 'rcAccPrepTitle')}</h3>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {t(locale, 'rcBlanchTime')}:{' '}
                {resData.preparation.boiling_time_seconds > 0
                  ? en
                    ? `${resData.preparation.boiling_time_seconds}s`
                    : `${resData.preparation.boiling_time_seconds}초`
                  : t(locale, 'rcNotApplicable')}{' '}
                · {t(locale, 'rcSoakTime')}:{' '}
                {resData.preparation.soaking_time_minutes > 0
                  ? en
                    ? `${resData.preparation.soaking_time_minutes}m`
                    : `${resData.preparation.soaking_time_minutes}분`
                  : t(locale, 'rcNoneLabel')}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
              openSections.prep ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>

        {openSections.prep && (
          <div className="p-4 pt-1 border-t border-white/[0.08] flex flex-col gap-3 text-xs animate-fadeIn">
            <p className="text-xs text-slate-300 leading-relaxed bg-[#0F141B] p-3 rounded-xl border border-white/[0.08]">
              {resData.preparation.summary}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
                  <Flame className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">데치는 시간</span>
                  <span className="text-sm font-bold text-slate-200">
                    {resData.preparation.boiling_time_seconds > 0
                      ? `${resData.preparation.boiling_time_seconds}초`
                      : '해당 없음'}
                  </span>
                </div>
              </div>
              <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-400 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">우리는 시간</span>
                  <span className="text-sm font-bold text-slate-200">
                    {resData.preparation.soaking_time_minutes > 0
                      ? `${resData.preparation.soaking_time_minutes}분`
                      : '필요 없음'}
                  </span>
                </div>
              </div>
            </div>
            {resData.preparation.warnings && (
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 text-xs text-amber-300">
                <span className="font-semibold">전처리 주의: </span>
                {resData.preparation.warnings}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Accordion 5: Recommended Recipe Card (ONLY when EDIBLE, Default: Closed) */}
      {resData.status === 'EDIBLE' && resData.recipe && (
        <div className="bg-[#161D26] border border-emerald-500/30 rounded-2xl shadow-xl overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleSection('recipe')}
            className="w-full p-4 flex items-center justify-between hover:bg-emerald-500/10 transition text-left"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <ChefHat className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-emerald-400">
                  추천 전통 레시피: {resData.recipe.title}
                </h3>
                <p className="text-[11px] text-slate-400">
                  난이도: {resData.recipe.difficulty} · 조리시간: {resData.recipe.cooking_time_minutes}분
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-emerald-400 transition-transform duration-200 shrink-0 ${
                openSections.recipe ? 'rotate-180' : ''
              }`}
            />
          </button>

          {openSections.recipe && (
            <div className="p-4 pt-1 border-t border-white/[0.08] flex flex-col gap-4 text-xs animate-fadeIn">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-slate-300">필요 재료</span>
                <div className="flex flex-wrap gap-1.5">
                  {resData.recipe.ingredients.map((ing, i) => (
                    <span key={i} className="text-xs bg-[#0F141B] text-slate-200 px-2.5 py-1 rounded-lg border border-white/[0.08]">
                      {ing}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-white/[0.08]">
                <span className="text-xs font-semibold text-slate-300">단계별 조리법</span>
                <div className="flex flex-col gap-2">
                  {resData.recipe.steps.map((step, idx) => (
                    <div key={idx} className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <p className="text-xs text-slate-300 leading-relaxed">{step}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Home Ingredients Interactive Recipe Customizer */}
              <div className="bg-[#0F141B] p-4 rounded-2xl border border-emerald-500/30 flex flex-col gap-3 mt-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <Utensils className="w-4 h-4 text-emerald-400" />
                  <span>집에 있는 재료로 맞춤 레시피 만들기</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  냉장고에 있는 재료를 선택하거나 입력하면, 해당 재료를 활용한 맞춤 조리법을 제안해 드립니다.
                </p>

                {/* Chips */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {AVAILABLE_HOME_INGREDIENTS.map((ing) => {
                    const isSelected = selectedHomeIngredients.includes(ing);
                    return (
                      <button
                        key={ing}
                        type="button"
                        onClick={() => toggleHomeIngredient(ing)}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border transition ${
                          isSelected
                            ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300 font-semibold'
                            : 'bg-slate-900 border-white/[0.08] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {isSelected ? `✓ ${ing}` : `+ ${ing}`}
                      </button>
                    );
                  })}
                </div>

                {/* Custom input */}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={customIngredientInput}
                    onChange={(e) => setCustomIngredientInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddCustomIngredient()}
                    placeholder="기타 재료 직접 입력 (예: 버터, 양파)"
                    className="flex-1 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomIngredient}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-medium transition border border-slate-700"
                  >
                    추가
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateCustomRecipe}
                  disabled={customRecipeLoading}
                  className="w-full mt-2 py-3 bg-[#2F7A60] hover:bg-[#388D6F] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition shadow-md"
                >
                  {customRecipeLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-emerald-200" />
                  )}
                  <span>선택한 재료로 맞춤 레시피 만들기 ({selectedHomeIngredients.length}개 재료)</span>
                </button>

                {/* Custom Recipe Result View */}
                {customRecipeResult && typeof customRecipeResult === 'object' && (
                  <div className="bg-slate-900/90 border border-emerald-500/40 rounded-xl p-3.5 flex flex-col gap-2.5 mt-2 animate-fadeIn">
                    <div className="flex items-center justify-between text-xs border-b border-white/[0.08] pb-2">
                      <span className="font-bold text-emerald-300">{customRecipeResult.title}</span>
                      <span className="text-[10px] text-slate-400">조리시간: {customRecipeResult.cooking_time_minutes}분</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-300">맞춤 조리 순서</span>
                      {customRecipeResult.steps?.map((st: string, idx: number) => (
                        <div key={idx} className="text-xs text-slate-300 flex items-start gap-2 bg-black/30 p-2 rounded-lg">
                          <span className="text-emerald-400 font-bold">{idx + 1}.</span>
                          <span>{st}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Accordion 6: Preservation Guide Card ( 장기 보관 & 가공 가이드 ) */}
      <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl shadow-xl overflow-hidden transition-all">
        <button
          type="button"
          onClick={() => toggleSection('preservation')}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-800/40 transition text-left"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
              <Archive className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-medium text-white">{t(locale, 'rcAccPreservationTitle')}</h3>
              <p className="text-[11px] text-slate-400">{t(locale, 'rcAccPreservationSub')}</p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
              openSections.preservation ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>

        {openSections.preservation && (
          <div className="p-4 pt-1 border-t border-white/[0.08] grid grid-cols-1 gap-2.5 text-xs animate-fadeIn">
            {resData.preservation_guide ? (
              <>
                <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
                  <span className="text-sky-400 font-semibold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
                    장아찌 황금 비율
                  </span>
                  <span className="text-slate-200">{resData.preservation_guide.jangajji_ratio}</span>
                </div>
                <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
                  <span className="text-sky-400 font-semibold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
                    건나물(말리기) 가이드
                  </span>
                  <span className="text-slate-200">{resData.preservation_guide.drying_method}</span>
                </div>
                <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
                  <span className="text-sky-400 font-semibold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
                    담금주 숙성 팁
                  </span>
                  <span className="text-slate-200">{resData.preservation_guide.liquor_method}</span>
                </div>
                <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] flex flex-col gap-1">
                  <span className="text-sky-400 font-semibold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
                    데치기 & 냉동 보관법
                  </span>
                  <span className="text-slate-200">{resData.preservation_guide.freezing_tip}</span>
                </div>
              </>
            ) : (
              <div className="bg-[#0F141B] p-3 rounded-xl border border-white/[0.08] text-slate-300">
                기본 보관법: 살짝 데쳐 물기를 짜서 냉동 보관하거나, 간장물(1:1:1:1)을 달여 부어 장아찌로 오래 보관할 수 있습니다.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Accordion 7: Related Candidates Chips (Default: Open) */}
      {resData.related_candidates && resData.related_candidates.length > 0 && (
        <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl shadow-xl overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleSection('candidates')}
            className="w-full p-4 flex items-center justify-between hover:bg-slate-800/40 transition text-left"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-white">{t(locale, 'rcAccCandidatesTitle')}</h3>
                <p className="text-[11px] text-slate-400">{t(locale, 'rcAccCandidatesSub')}</p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
                openSections.candidates ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>

          {openSections.candidates && (
            <div className="p-4 pt-1 border-t border-white/[0.08] flex flex-wrap gap-1.5 animate-fadeIn">
              {resData.related_candidates.map((candidate) => (
                <button
                  key={candidate}
                  onClick={() => onCandidateClick(candidate)}
                  className="text-xs bg-[#0F141B] hover:bg-emerald-600/20 hover:border-emerald-500/50 hover:text-emerald-300 text-slate-300 px-3 py-1.5 rounded-xl border border-white/[0.08] transition flex items-center gap-1"
                >
                  <span>{candidate}</span>
                  <ChevronRight className="w-3 h-3 text-slate-500" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Accordion 8: Contextual Follow-up AI Q&A (Default: Collapsed) */}
      <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl shadow-xl overflow-hidden transition-all">
        <button
          type="button"
          onClick={() => toggleSection('followup')}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-800/40 transition text-left"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 text-cyan-400 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-medium text-slate-100 flex items-center gap-1.5">
                <span>{t(locale, 'rcAccFollowupTitle')}</span>
                {followupMessages.length > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#0F141B] border border-white/[0.08] text-slate-300 tabular-nums">
                    {Math.ceil(followupMessages.length / 2)}
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-400">
                {t(locale, 'rcAccFollowupSub')}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
              openSections.followup ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>

        {openSections.followup && (
          <div className="p-4 pt-3 border-t border-white/[0.08] flex flex-col gap-3 animate-fadeIn">
            {/* Hands-Free Voice Q&A Auto-Speak Toggle Bar */}
            <div className="flex items-center justify-between gap-2 bg-[#0F141B] border border-white/[0.06] rounded-xl px-3 py-2">
              <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-emerald-400/90 shrink-0" />
                <span>음성으로 질문하고 답변을 바로 들을 수 있습니다</span>
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {isFollowupSpeaking && (
                  <button
                    type="button"
                    onClick={stopFollowupSpeech}
                    className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 text-rose-300 text-[11px] font-medium flex items-center gap-1 transition"
                    title="음성 읽기 중지"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    <span>중지</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAutoSpeakFollowup((prev) => !prev)}
                  aria-pressed={autoSpeakFollowup}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border flex items-center gap-1 transition ${
                    autoSpeakFollowup
                      ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                      : 'bg-[#161D26] hover:bg-[#1E2733] border-white/[0.08] text-slate-300'
                  }`}
                >
                  <Volume2 className="w-3 h-3" />
                  <span>답변 자동 듣기</span>
                </button>
              </div>
            </div>

            {(resData.status === 'CAUTION' || resData.status === 'TOXIC' || resData.confidence < 80) && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2 text-[11px] text-amber-200/90 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  안전 잠금 활성화: 주의/독성 또는 일치도 80% 미만 항목은 섭취·조리·보관 질문에 레시피를 제공하지 않고 안전 안내만 응답합니다.
                </span>
              </div>
            )}

            {/* Quick Suggestion Chips */}
            {followupMessages.length === 0 && (
              <div className="flex flex-wrap gap-1.5">
                {[
                  '현장에서 독초와 가장 확실히 구별하는 법은?',
                  '이 식물의 냄새나 줄기 특징이 궁금해요',
                  '주로 어떤 환경(그늘/양지)에서 자라나요?'
                ].map((sampleQ) => (
                  <button
                    key={sampleQ}
                    type="button"
                    onClick={() => handleSendFollowup(sampleQ)}
                    disabled={followupLoading}
                    className="text-[11px] bg-[#0F141B] hover:bg-[#1C2430] text-slate-300 hover:text-slate-100 px-2.5 py-1.5 rounded-lg border border-white/[0.08] transition flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>{sampleQ}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Chat Bubbles */}
            {followupMessages.length > 0 && (
              <div className="flex flex-col gap-2.5 max-h-72 overflow-y-auto pr-1">
                {followupMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                        msg.role === 'user'
                          ? 'bg-emerald-600/90 text-white rounded-br-sm'
                          : 'bg-[#0F141B] border border-white/[0.08] text-slate-200 rounded-bl-sm'
                      }`}
                    >
                      {msg.role === 'ai' && (
                        <div className="text-[10px] font-semibold text-emerald-400/90 mb-1 flex items-center gap-1">
                          <BookOpen className="w-3 h-3" /> 필드 가이드 응답
                        </div>
                      )}
                      {msg.text}
                    </div>
                  </div>
                ))}
                {followupLoading && (
                  <div className="flex justify-start">
                    <div className="bg-[#0F141B] border border-white/[0.08] text-slate-400 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                      <span>현재 결과 컨텍스트로 답변 생성 중...</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {followupError && (
              <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                {followupError}
              </div>
            )}

            {followupSttNotice && (
              <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
                {followupSttNotice}
              </div>
            )}

            {/* Tailored One-Touch Follow-up Chips (Always handy above input) */}
            {(() => {
              const isDeferred =
                resData.confidence < 65 ||
                (Array.isArray(resData.unverified_features) &&
                  resData.unverified_features.filter((f) => typeof f === 'string' && f.trim()).length >= 2);
              const tailoredQuestions = [
                '가장 헷갈리는 독초와 차이점은?',
                '어린 개체일 때 확인 포인트는?',
                ...(resData.status === 'EDIBLE' && !isDeferred ? ['기본 손질·데치기 주의점은?'] : []),
              ];
              return (
                <div className="flex flex-wrap gap-1.5">
                  {tailoredQuestions.map((qText) => (
                    <button
                      key={qText}
                      type="button"
                      onClick={() => handleSendFollowup(qText)}
                      disabled={followupLoading}
                      className="text-[11px] bg-[#0F141B] hover:bg-[#1E2733] disabled:opacity-40 text-slate-200 px-2.5 py-1 rounded-lg border border-white/[0.08] transition"
                    >
                      {qText}
                    </button>
                  ))}
                </div>
              );
            })()}

            {/* Input Form */}
            <div className="flex gap-1.5">
              <input
                type="text"
                value={followupInput}
                onChange={(e) => setFollowupInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendFollowup();
                  }
                }}
                placeholder={
                  isFollowupListening
                    ? '음성을 듣고 있습니다. 질문 내용을 말씀해 주세요.'
                    : `"${resData.name}"에 대해 추가로 확인할 내용을 입력하세요`
                }
                className="flex-1 bg-[#0F141B] border border-slate-700/80 rounded-xl px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 transition"
              />
              <button
                type="button"
                onClick={handleToggleFollowupVoice}
                disabled={followupLoading}
                className={`px-2.5 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1 transition shrink-0 ${
                  isFollowupListening
                    ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
                    : 'bg-[#0F141B] hover:bg-slate-800 border-slate-700/80 text-slate-200'
                }`}
                title="한국어 음성으로 질문하기"
              >
                {isFollowupListening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    <span>중지</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-cyan-400" />
                    <span>음성</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleSendFollowup()}
                disabled={followupLoading || !followupInput.trim()}
                className="px-3 py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>전송</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Google Images External Link Button */}
      <div className="flex flex-col gap-2 pt-1">
        <a
          href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(resData.name)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-3.5 px-4 rounded-xl bg-[#161D26] hover:bg-slate-800 border border-slate-700/80 hover:border-emerald-500/50 text-slate-200 hover:text-white font-normal text-xs flex items-center justify-center gap-2 transition shadow-md group"
        >
          <Search className="w-4 h-4 text-[#1699B8] group-hover:scale-110 transition-transform" />
          <span>
            {en
              ? `View More "${resData.name}" Photos on Google`
              : `구글에서 "${resData.name}" 실제 사진 더 보기`}
          </span>
          <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-200 ml-0.5" />
        </a>
      </div>

      {/* Safe 1-Line Prep Tip (Strictly EDIBLE & NOT deferred — double-blocked for CAUTION/TOXIC/deferred) */}
      {(() => {
        const isDeferred =
          resData.confidence < 65 ||
          (Array.isArray(resData.unverified_features) &&
            resData.unverified_features.filter((f) => typeof f === 'string' && f.trim()).length >= 2);
        const prepTipText =
          typeof resData.prep_tip === 'string' &&
          resData.prep_tip.trim() !== '' &&
          resData.prep_tip !== 'null'
            ? resData.prep_tip.trim()
            : null;
        if (resData.status !== 'EDIBLE' || isDeferred || !prepTipText) return null;
        return (
          <div className="bg-[#161D26] border border-[#3D8B6E]/30 rounded-xl px-3.5 py-2.5 flex items-start gap-2">
            <Utensils className="w-3.5 h-3.5 text-emerald-400/90 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold text-emerald-300">핵심 손질 1줄</span>
              <p className="text-xs text-slate-200 leading-relaxed">{prepTipText}</p>
            </div>
          </div>
        );
      })()}

      {/* Field Action Status Selector (관찰만 / 사진 기록 / 보관·채취) */}
      {onChangeFieldAction && (
        <div className="bg-[#161D26] border border-white/[0.08] rounded-xl px-3.5 py-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-normal text-slate-400">{t(locale, 'rcFieldActionLabel')}</span>
            <div className="flex items-center gap-1 flex-wrap">
              {FIELD_ACTION_OPTIONS.map((opt) => {
                const isSelected = fieldAction === opt;
                const optLabel = en
                  ? opt === '관찰만'
                    ? 'Observe Only'
                    : opt === '사진 기록'
                    ? 'Photo Log'
                    : 'Collect / Store'
                  : opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onChangeFieldAction(opt)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-normal transition ${
                      isSelected
                        ? 'bg-[#1699B8] border-[#1699B8] text-white'
                        : 'bg-[#0F141B] hover:bg-[#1E2733] border-white/[0.08] text-slate-300'
                    }`}
                  >
                    {optLabel}
                  </button>
                );
              })}
            </div>
          </div>
          {(resData.status === 'TOXIC' || resData.status === 'CAUTION') &&
            fieldAction === '보관/채취' && (
              <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-lg px-2.5 py-1.5 leading-snug">
                {en
                  ? 'Wear protective gloves and store strictly separated from edible plants.'
                  : '안전 장갑 착용 및 다른 식용 식물과 분리 보관을 권장합니다.'}
              </p>
            )}
        </div>
      )}

      {/* Share & Expert 2nd-Check Copy Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleCopyCompanionShare}
          className="py-2.5 px-3 rounded-xl bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.08] text-slate-200 font-normal text-xs flex items-center justify-center gap-1.5 transition"
          title={en ? 'Copy concise 3-line summary for hiking companions' : '산행 일행에게 보낼 3줄 초간결 요약을 복사합니다'}
        >
          {companionCopied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#1699B8] shrink-0" />
              <span className="text-[#1699B8]">{en ? 'Copied' : '복사됨'}</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[#1699B8] shrink-0" />
              <span>{t(locale, 'rcShareCompanionBtn')}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleCopyInquirySummary}
          className="py-2.5 px-3 rounded-xl bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.08] text-slate-200 font-normal text-xs flex items-center justify-center gap-1.5 transition"
          title={en ? 'Copy formatted summary for expert or community 2nd-check' : '지인·식물 커뮤니티 전문가에게 바로 붙여넣어 문의할 요약 텍스트를 복사합니다'}
        >
          {inquiryCopied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#1699B8] shrink-0" />
              <span className="text-[#1699B8]">{en ? 'Copied' : '복사됨'}</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span>{t(locale, 'rcCopyInquiryBtn')}</span>
            </>
          )}
        </button>
      </div>

      {/* Offline Emergency Guide CTA for TOXIC / CAUTION results */}
      {(resData.status === 'TOXIC' || resData.status === 'CAUTION') && onOpenEmergencyGuide && (
        <button
          type="button"
          onClick={onOpenEmergencyGuide}
          className="w-full py-2.5 px-3.5 rounded-xl bg-[#161D26] hover:bg-[#1E2733] border border-rose-400/25 text-rose-300 font-normal text-xs flex items-center justify-center gap-1.5 transition"
        >
          <PhoneCall className="w-3.5 h-3.5 shrink-0" />
          <span>{t(locale, 'rcEmergencyGuideBtn')}</span>
        </button>
      )}

      {/* Self-Accumulating Local DB Save CTA (shown when species is not in built-in speciesDb.ts) */}
      {!isBuiltInLocalSpecies && (
        <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--text-secondary)] truncate" style={{ fontWeight: 400 }}>
            {resData.scientific_name || resData.name}
          </span>
          <button
            type="button"
            onClick={handleSaveToUserLocalDb}
            className={`px-3 py-1.5 rounded-md border text-xs inline-flex items-center gap-1.5 shrink-0 transition ${
              savedInUserLocalDb
                ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-inset)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-primary)]'
            }`}
            style={{ fontWeight: 500 }}
          >
            {savedInUserLocalDb ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Bookmark className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {savedInUserLocalDb ? t(locale, 'savedToLocalDbBtn') : t(locale, 'saveToLocalDbBtn')}
            </span>
          </button>
        </div>
      )}

      {/* Constellation Phase 4: External Expert Links (calm bottom bar for EDIBLE non-mismatch) */}
      {(() => {
        const expertSci = (
          resData.scientific_name ||
          gbifMatch?.canonicalName ||
          gbifMatch?.scientificName ||
          ''
        ).trim();
        const isPriorityVerify =
          resData.cross_check?.status === 'mismatch' ||
          resData.status === 'TOXIC' ||
          resData.status === 'CAUTION';
        if (!expertSci || isPriorityVerify) return null;
        const inatUrl = `https://www.inaturalist.org/taxa/search?q=${encodeURIComponent(expertSci)}`;
        const gbifUrl = gbifMatch?.usageKey
          ? `https://www.gbif.org/species/${gbifMatch.usageKey}`
          : `https://www.gbif.org/species/search?q=${encodeURIComponent(expertSci)}`;
        return (
          <div className="pt-2.5 border-t border-[var(--border-hairline)] flex flex-col gap-1.5">
            <span className="text-[11px] text-[var(--text-secondary)]" style={{ fontWeight: 500 }}>
              {t(locale, 'expertVerifyHeading')}
            </span>
            <div className="flex items-center gap-3 flex-wrap text-xs">
              <a
                href={inatUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--accent)] hover:opacity-80 transition"
                style={{ fontWeight: 400 }}
              >
                <span>{t(locale, 'expertInatLink')}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              <span className="text-[var(--border-hairline)]">|</span>
              <a
                href={gbifUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--accent)] hover:opacity-80 transition"
                style={{ fontWeight: 400 }}
              >
                <span>{t(locale, 'expertGbifLink')}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>
          </div>
        );
      })()}

      {/* Constellation Phase 5: Offline Field Notes Journal (`sanyachae_field_notes`) */}
      <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
            {t(locale, 'fieldNotesTitle')}{' '}
            {speciesFieldNotes.length > 0 && (
              <span className="tabular-nums text-[var(--text-secondary)]" style={{ fontWeight: 400 }}>
                ({speciesFieldNotes.length})
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={handleOpenNewFieldNote}
            className="text-[11px] text-[var(--accent)] hover:opacity-80 transition"
            style={{ fontWeight: 500 }}
          >
            {noteFormOpen ? t(locale, 'cancelBtn') : `+ ${t(locale, 'fieldNotesAddBtn')}`}
          </button>
        </div>

        {noteFormOpen && (
          <div className="p-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] flex flex-col gap-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {t(locale, 'fieldNotesDateLabel')}
                </span>
                <input
                  type="date"
                  value={noteDate}
                  onChange={(e) => {
                    setNoteDate(e.target.value);
                    setNoteSeason(getDefaultSeasonForDate(e.target.value));
                  }}
                  className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </label>
              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {t(locale, 'fieldNotesSeasonLabel')}
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {(['spring', 'summer', 'autumn', 'winter'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setNoteSeason(s)}
                      className={`py-1.5 rounded border text-[11px] transition ${
                        noteSeason === s
                          ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-canvas)]'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                      }`}
                      style={{ fontWeight: noteSeason === s ? 500 : 400 }}
                    >
                      {getSeasonLabel(s)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--text-secondary)]">
                {t(locale, 'fieldNotesHabitatLabel')}
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(['shade', 'sun', 'valley', 'ridge'] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setNoteHabitat(h)}
                    className={`py-1.5 rounded border text-[11px] transition ${
                      noteHabitat === h
                        ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-canvas)]'
                        : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                    }`}
                    style={{ fontWeight: noteHabitat === h ? 500 : 400 }}
                  >
                    {getHabitatLabel(h)}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--text-secondary)]">
                {t(locale, 'fieldNotesMemoLabel')}
              </span>
              <textarea
                rows={2}
                value={noteMemo}
                onChange={(e) => setNoteMemo(e.target.value)}
                placeholder={t(locale, 'fieldNotesMemoPlaceholder')}
                className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)] resize-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setNoteFormOpen(false);
                  setEditingNoteId(null);
                }}
                className="px-3 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
              >
                {t(locale, 'cancelBtn')}
              </button>
              <button
                type="button"
                onClick={handleSubmitFieldNote}
                className="px-3 py-1.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white btn-accent-solid text-xs transition"
                style={{ fontWeight: 500 }}
              >
                {t(locale, 'saveBtn')}
              </button>
            </div>
          </div>
        )}

        {speciesFieldNotes.length === 0 ? (
          !noteFormOpen && (
            <p className="text-[11px] text-[var(--text-secondary)]" style={{ fontWeight: 400 }}>
              {t(locale, 'fieldNotesEmpty')}
            </p>
          )
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-md bg-[var(--bg-inset)]">
            {speciesFieldNotes.map((note) => (
              <div key={note.id} className="px-3 py-2 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="tabular-nums text-[var(--text-secondary)]" style={{ fontWeight: 400 }}>
                    {note.date} · {getSeasonLabel(note.season)} · {getHabitatLabel(note.habitat)}
                  </span>
                  <div className="inline-flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditFieldNote(note)}
                      className="text-[var(--accent)] hover:opacity-80 transition"
                    >
                      {t(locale, 'fieldNotesEditBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteFieldNote(note.id)}
                      className="text-[var(--safe-toxic)] hover:opacity-80 transition"
                    >
                      {t(locale, 'fieldNotesDeleteBtn')}
                    </button>
                  </div>
                </div>
                {note.memo && (
                  <p className="text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap" style={{ fontWeight: 400 }}>
                    {note.memo}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Accuracy Feedback & Inline Override Loop */}
      <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
            {t(locale, 'feedbackSectionTitle')}
          </span>
          {activeOverride && (
            <span className="text-[11px] text-[var(--accent)]" style={{ fontWeight: 500 }}>
              {t(locale, 'userOverrideAppliedBadge')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'accurate', label: t(locale, 'feedbackAccurate') },
              { id: 'needs_info', label: t(locale, 'feedbackNeedsInfo') },
              { id: 'edited', label: t(locale, 'feedbackEdit') },
            ] as const
          ).map((opt) => {
            const isActive =
              (opt.id === 'edited' && (editFormOpen || feedbackRating === 'edited')) ||
              feedbackRating === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleSelectAccuracyFeedback(opt.id)}
                className={`py-2 px-2 rounded-md border text-[11px] text-center transition truncate ${
                  isActive
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-inset)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={{ fontWeight: isActive ? 500 : 400 }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {editFormOpen && (
          <div className="p-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] flex flex-col gap-2.5">
            <p className="text-[11px] text-[var(--text-secondary)]" style={{ fontWeight: 500 }}>
              {t(locale, 'feedbackEditTitle')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {t(locale, 'feedbackNameKoLabel')}
                </span>
                <input
                  type="text"
                  value={editNameKo}
                  onChange={(e) => setEditNameKo(e.target.value)}
                  className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {t(locale, 'feedbackNameEnLabel')}
                </span>
                <input
                  type="text"
                  value={editNameEn}
                  onChange={(e) => setEditNameEn(e.target.value)}
                  className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--text-secondary)]">
                {t(locale, 'feedbackSummaryKoLabel')}
              </span>
              <textarea
                rows={2}
                value={editSummaryKo}
                onChange={(e) => setEditSummaryKo(e.target.value)}
                className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] resize-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--text-secondary)]">
                {t(locale, 'feedbackSummaryEnLabel')}
              </span>
              <textarea
                rows={2}
                value={editSummaryEn}
                onChange={(e) => setEditSummaryEn(e.target.value)}
                className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] resize-none"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {t(locale, 'feedbackCautionKoLabel')}
                </span>
                <input
                  type="text"
                  value={editCautionKo}
                  onChange={(e) => setEditCautionKo(e.target.value)}
                  className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {t(locale, 'feedbackCautionEnLabel')}
                </span>
                <input
                  type="text"
                  value={editCautionEn}
                  onChange={(e) => setEditCautionEn(e.target.value)}
                  className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditFormOpen(false)}
                className="px-3 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
              >
                {t(locale, 'feedbackCancelBtn')}
              </button>
              <button
                type="button"
                onClick={handleSaveUserOverrideForm}
                className="px-3 py-1.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white btn-accent-solid text-xs transition"
                style={{ fontWeight: 500 }}
              >
                {t(locale, 'feedbackSaveBtn')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 1-Step Safety Confirmation Gate for TOXIC / CAUTION / Deferred Saves */}
      {saveGateOpen && onSaveToEncyclopedia && (
        <div
          className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-label={t(locale, 'rcSaveConfirmTitle')}
          onClick={() => setSaveGateOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-[#161D26] border border-amber-400/30 rounded-2xl p-5 flex flex-col gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-slate-100">{t(locale, 'rcSaveConfirmTitle')}</h3>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  {en ? (
                    <>
                      <strong>{resData.name}</strong> is flagged as hazardous or unverified — not confirmed edible.
                    </>
                  ) : (
                    <>
                      <strong>{resData.name}</strong>은(는) 식용 확정이 아닌 위험 또는 재확인 필요 항목입니다.
                    </>
                  )}
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer select-none bg-[#0F141B] border border-white/[0.08] rounded-xl p-3 text-xs text-slate-200 leading-snug">
              <input
                type="checkbox"
                checked={saveGateChecked}
                onChange={(e) => setSaveGateChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-[#1699B8] shrink-0"
              />
              <span>
                {en
                  ? 'I understand this item is hazardous or unverified and am saving it strictly for field logging.'
                  : '위험 또는 재확인 필요 항목임을 확인하고 기록용으로 저장합니다'}
              </span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSaveGateOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 text-xs font-normal transition"
              >
                {t(locale, 'cancelBtn')}
              </button>
              <button
                type="button"
                disabled={!saveGateChecked}
                onClick={() => {
                  onSaveToEncyclopedia();
                  setDoubleCheckSaved(true);
                  setSaveGateOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#1699B8] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium transition"
              >
                {t(locale, 'rcSaveForRecordBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auto-matched Toxic Look-alike 1-line Warning Link (Local DB Cross-check) */}
      {matchedOfflineToxicName && onOpenOfflineToxicRef && (
        <div className="border-t border-b border-[var(--border)] py-3 px-1 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-rose-400 shrink-0" aria-hidden="true">✕</span>
            <span className="text-xs font-normal text-[var(--fg-muted)] truncate">
              {t(locale, 'toxicCrossMatchCaption')}:{' '}
              <span className="text-[var(--fg)] font-medium">{matchedToxicDisplayLabel}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenOfflineToxicRef(matchedOfflineToxicName)}
            className="text-xs font-normal text-[#1699B8] hover:underline inline-flex items-center gap-1 shrink-0 min-h-[36px]"
          >
            <span>[{t(locale, 'checkLookalikesGuideBtn')}]</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Disclaimer */}
      <div className="p-4 rounded-xl bg-[#121820] border border-white/[0.08] text-[11px] text-slate-400 leading-relaxed">
        <p className="font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
          <span>{en ? 'Safety Disclaimer & Notice' : '면책 및 안전 유의사항'}</span>
        </p>
        {resData.disclaimer}
      </div>
    </div>
  );
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'photo' | 'search' | 'queue' | 'encyclopedia' | 'toxic' | 'stats'>('photo');
  const [encyclopediaList, setEncyclopediaList] = useState<EncyclopediaItem[]>([]);

  // Network online/offline status & recovery banner
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showQueueRecoveryBanner, setShowQueueRecoveryBanner] = useState<boolean>(false);
  const wasOfflineRef = useRef<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Voice search (STT) state for 통합 검색
  const [isSearchListening, setIsSearchListening] = useState<boolean>(false);
  const [searchSttNotice, setSearchSttNotice] = useState<string | null>(null);
  const searchSpeechRef = useRef<SpeechSessionHandle | null>(null);

  // Field memo drafts for 내 도감 cards
  const [memoDrafts, setMemoDrafts] = useState<Record<string, string>>({});

  // Safety Disclaimer Modal (shown on every launch unless hidden for today)
  const [safetyConsentAccepted, setSafetyConsentAccepted] = useState<boolean>(() =>
    isSafetyNoticeHiddenToday()
  );

  // Daily AI photo identification usage tracker (Monetization prep, no hard limit)
  const [todayPhotoCount, setTodayPhotoCount] = useState<number>(() =>
    getTodayPhotoIdentifyCount()
  );

  // Search cache metadata
  const [searchFromCache, setSearchFromCache] = useState<boolean>(false);
  const [searchFromOfflineFallback, setSearchFromOfflineFallback] = useState<boolean>(false);
  const [lastSearchedQuery, setLastSearchedQuery] = useState<string>('');

  // Weak-signal timeout tracking & App Diagnostics Modal
  const [photoErrorIsTimeout, setPhotoErrorIsTimeout] = useState<boolean>(false);
  const [photoErrorIsOffline, setPhotoErrorIsOffline] = useState<boolean>(false);
  const [photoErrorCode, setPhotoErrorCode] = useState<AiErrorCode | null>(null);
  const [statusPanelOpen, setStatusPanelOpen] = useState<boolean>(false);
  const [emergencyModalOpen, setEmergencyModalOpen] = useState<boolean>(false);
  const [companionSafetyOpen, setCompanionSafetyOpen] = useState<boolean>(false);
  const [companionChannelConnected, setCompanionChannelConnected] = useState<boolean>(false);
  const [companionPeerCount, setCompanionPeerCount] = useState<number>(0);
  const companionChannelRef = useRef<CompanionChannelHandle | null>(null);

  const handleSendResultToCompanionChannel = (summary: string): boolean => {
    const ok = companionChannelRef.current?.sendExternalSummary(summary) ?? false;
    if (ok) {
      showToast('동행 채널에 판별 요약을 전송했습니다.');
    }
    return ok;
  };
  const [searchCacheCount, setSearchCacheCount] = useState<number>(() => getSearchCacheCount());
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(LAST_BACKUP_AT_KEY);
      if (!raw) return null;
      const n = Number(raw);
      return Number.isFinite(n) && n > 0 ? n : null;
    } catch {
      return null;
    }
  });

  // Theme state (default: dark, persisted in localStorage, synced to mobile status bar theme-color)
  const [theme, setTheme] = useState<AppTheme>(() => getInitialTheme());
  const [fontScale, setFontScale] = useState<AppFontScale>(() => getInitialFontScale());
  const [lowPowerMode, setLowPowerMode] = useState<boolean>(() => getInitialLowPowerMode());
  const [localeSetting, setLocaleSetting] = useState<AppLocaleSetting>(() =>
    getInitialLocaleSetting()
  );
  const locale = resolveLocale(localeSetting);
  const [backupReminderDays, setBackupReminderDays] = useState<BackupReminderDays>(() =>
    getInitialBackupReminderDays()
  );
  const [encyclopediaMonthFilter, setEncyclopediaMonthFilter] = useState<number | null>(null);
  const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [wakeLockEnabled, setWakeLockEnabled] = useState<boolean>(false);
  const wakeLockSentinelRef = useRef<{ release: () => Promise<void> } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<LightboxImageData | null>(null);

  useEffect(() => {
    document.documentElement.lang = locale;
    // Instantly re-render active Local DB search card in the newly selected language
    setSearchResult((prev) => {
      if (!prev || prev.data_source !== 'local_db') return prev;
      const matched = findLocalSpeciesMatch(prev.scientific_name || prev.name);
      if (!matched) return prev;
      const rebuilt = buildResultFromLocalSpecies(matched, locale);
      return {
        ...rebuilt,
        image_url: prev.image_url ?? rebuilt.image_url,
        image_credit: prev.image_credit ?? rebuilt.image_credit,
        wiki_page_url: prev.wiki_page_url ?? rebuilt.wiki_page_url,
      };
    });

    // If a Public Wiki result is currently displayed, immediately re-fetch in the new locale
    if (searchResult?.data_source === 'public_wiki') {
      const targetQuery = searchResult.wiki_query || lastSearchedQuery || searchResult.name;
      if (targetQuery) {
        fetchPublicWikiSummary(targetQuery, locale, {
          scientificName: searchResult.scientific_name || undefined,
        })
          .then((hit) => {
            if (hit?.summary) {
              setSearchResult(buildResultFromPublicWiki(hit.summary, targetQuery, locale));
            }
          })
          .catch(() => {
            // Leave ResultCardView's auto-English translator to handle gracefully
          });
      }
    }
  }, [locale]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    } else {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', theme === 'light' ? '#F5F6F4' : '#0B0F14');
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-font-scale', fontScale);
    root.style.fontSize = fontScale === 'large' ? '112.5%' : '100%';
    try {
      localStorage.setItem(FONT_SCALE_STORAGE_KEY, fontScale);
    } catch {
      // ignore
    }
  }, [fontScale]);

  useEffect(() => {
    const root = document.documentElement;
    if (lowPowerMode) {
      root.setAttribute('data-low-power', 'on');
    } else {
      root.removeAttribute('data-low-power');
    }
    try {
      localStorage.setItem(LOW_POWER_MODE_KEY, lowPowerMode ? 'on' : 'off');
    } catch {
      // ignore
    }
    if (lowPowerMode && wakeLockEnabled) {
      setWakeLockEnabled(false);
    }
  }, [lowPowerMode, wakeLockEnabled]);

  useEffect(() => {
    const releaseWakeLock = () => {
      if (wakeLockSentinelRef.current) {
        wakeLockSentinelRef.current.release().catch(() => {});
        wakeLockSentinelRef.current = null;
      }
    };

    if (!wakeLockEnabled || lowPowerMode || !wakeLockSupported) {
      releaseWakeLock();
      return;
    }

    let cancelled = false;
    const acquireWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (!nav.wakeLock || cancelled) return;
        const sentinel = await nav.wakeLock.request('screen');
        if (cancelled) {
          sentinel.release().catch(() => {});
          return;
        }
        wakeLockSentinelRef.current = sentinel;
      } catch {
        // Ignore permission or battery-saver rejection silently
      }
    };

    acquireWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && wakeLockEnabled && !lowPowerMode) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      releaseWakeLock();
    };
  }, [wakeLockEnabled, lowPowerMode, wakeLockSupported]);

  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      wasOfflineRef.current = false;
      const items = await getOfflineQueue();
      setOfflineQueue(items);
      if (items.some((it) => !it.analyzed)) {
        setShowQueueRecoveryBanner(true);
      }
    };
    const handleOffline = () => {
      wasOfflineRef.current = true;
      setIsOnline(false);
      setShowQueueRecoveryBanner(false);
    };

    const handleStorageAutoHeal = () => {
      showToast(t(resolveLocale(localeSetting), 'toastStorageAutoHealed'));
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('sanyachae-storage-autoheal', handleStorageAutoHeal);
    getOfflineQueue().then((items) => {
      setOfflineQueue(items);
      if (
        (typeof navigator === 'undefined' || navigator.onLine !== false) &&
        items.some((it) => !it.analyzed)
      ) {
        setShowQueueRecoveryBanner(true);
      }
    });
    setEncyclopediaList(getSavedEncyclopedia());
    runConstellationIntegrityCheck();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('sanyachae-storage-autoheal', handleStorageAutoHeal);
      searchSpeechRef.current?.stop();
      searchSpeechRef.current = null;
    };
  }, []);

  const handleSaveEncyclopediaMemo = (itemId: string, fallbackCurrent: string) => {
    const nextMemo = memoDrafts[itemId] !== undefined ? memoDrafts[itemId] : fallbackCurrent;
    const updatedList = updateEncyclopediaFieldMemo(itemId, nextMemo);
    setEncyclopediaList(updatedList);
    setMemoDrafts((prev) => ({ ...prev, [itemId]: nextMemo.trim() }));
    triggerSuccessHaptic();
    showToast('현장 메모가 내 도감에 저장되었습니다.');
  };

  const handleToggleEncyclopediaRecheck = (itemId: string) => {
    const { list, pinned } = toggleEncyclopediaRecheck(itemId, false);
    setEncyclopediaList(list);
    triggerSuccessHaptic();
    showToast(pinned ? '재확인 필요 항목으로 핀 고정했습니다.' : '재확인 핀을 해제했습니다.');
  };

  const handleClearAllEncyclopediaRecheck = () => {
    const pinnedCount = encyclopediaList.filter((item) => Boolean(item.needsRecheck)).length;
    if (pinnedCount < 1) return;
    if (
      !window.confirm(
        locale === 'en'
          ? `Unpin all ${pinnedCount} recheck item(s)?`
          : `재확인 핀 ${pinnedCount}건을 모두 해제할까요?`
      )
    ) {
      return;
    }
    const { list, clearedCount } = clearAllEncyclopediaRecheck();
    setEncyclopediaList(list);
    triggerSuccessHaptic();
    showToast(
      locale === 'en'
        ? `Unpinned ${clearedCount} recheck item(s).`
        : `재확인 핀 ${clearedCount}건을 모두 해제했습니다.`
    );
  };

  const handleToggleResultRecheck = (name: string) => {
    const { list, pinned } = toggleEncyclopediaRecheck(name, true);
    setEncyclopediaList(list);
    triggerSuccessHaptic();
    showToast(pinned ? '내 도감에 재확인 핀으로 표시했습니다.' : '재확인 핀을 해제했습니다.');
  };

  const handleChangeEncyclopediaFieldAction = (itemId: string, action: FieldActionStatus) => {
    const updated = updateEncyclopediaFieldAction(itemId, action, false);
    setEncyclopediaList(updated);
    triggerSuccessHaptic();
    showToast(`현장 조치 상태를 "${action}"(으)로 저장했습니다.`);
  };

  const handleChangeResultFieldAction = (name: string, action: FieldActionStatus) => {
    const updated = updateEncyclopediaFieldAction(name, action, true);
    setEncyclopediaList(updated);
    triggerSuccessHaptic();
    showToast(`현장 조치 상태를 "${action}"(으)로 기록했습니다.`);
  };

  const handleToggleSearchVoice = () => {
    if (isSearchListening) {
      searchSpeechRef.current?.stop();
      searchSpeechRef.current = null;
      setIsSearchListening(false);
      return;
    }

    setSearchSttNotice(null);
    const session = startKoreanSpeechRecognition({
      onStart: () => setIsSearchListening(true),
      onResult: (transcript) => {
        setSearchQuery(transcript);
        setSearchSttNotice(null);
        handleSearch(transcript);
      },
      onError: (msg) => {
        setSearchSttNotice(msg);
      },
      onEnd: () => {
        setIsSearchListening(false);
        searchSpeechRef.current = null;
      },
    });
    searchSpeechRef.current = session;
  };

  const refreshEncyclopedia = () => {
    setEncyclopediaList(getSavedEncyclopedia());
  };

  const [deletedEncyclopediaUndo, setDeletedEncyclopediaUndo] = useState<{
    item: EncyclopediaItem;
    index: number;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const handleDeleteEncyclopediaItem = (id: string) => {
    try {
      const list = getSavedEncyclopedia();
      const idx = list.findIndex((i) => i.id === id);
      if (idx === -1) return;
      const targetItem = list[idx];
      const updated = list.filter((i) => i.id !== id);
      localStorage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(updated));
      setEncyclopediaList(updated);

      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      setDeletedEncyclopediaUndo({ item: targetItem, index: idx });
      undoTimerRef.current = window.setTimeout(() => {
        setDeletedEncyclopediaUndo(null);
        undoTimerRef.current = null;
      }, 5000);
    } catch {
      // ignore
    }
  };

  const handleUndoDeleteEncyclopedia = () => {
    if (!deletedEncyclopediaUndo) return;
    try {
      const list = getSavedEncyclopedia();
      const alreadyExists = list.some((i) => i.id === deletedEncyclopediaUndo.item.id);
      if (!alreadyExists) {
        const next = [...list];
        const insertAt = Math.min(deletedEncyclopediaUndo.index, next.length);
        next.splice(insertAt, 0, deletedEncyclopediaUndo.item);
        localStorage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(next));
        setEncyclopediaList(next);
      }
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
      const restoredName = deletedEncyclopediaUndo.item.name;
      setDeletedEncyclopediaUndo(null);
      triggerSuccessHaptic();
      showToast(`"${restoredName}" 기록을 복구했습니다.`);
    } catch {
      // ignore
    }
  };

  const handleClearAllEncyclopedia = () => {
    if (confirm('모든 도감 기록을 비우시겠습니까?')) {
      localStorage.removeItem(ENCYCLOPEDIA_STORAGE_KEY);
      setEncyclopediaList([]);
      showToast('모든 도감 기록이 비워졌습니다.');
    }
  };

  // Multi-Angle Photo Slots State (up to 3 photos) + Auto-restored lightweight tag draft
  const initialCaptureDraft = useRef<CaptureTagsDraft | null>(null);
  if (initialCaptureDraft.current === null) {
    initialCaptureDraft.current = loadCaptureTagsDraft();
  }
  const [captureGuideMode, setCaptureGuideMode] = useState<CaptureGuideMode>(
    () => initialCaptureDraft.current!.mode
  );
  const [selectedHabitatTags, setSelectedHabitatTags] = useState<string[]>(
    () => initialCaptureDraft.current!.habitatTags
  );
  const [selectedSizeScale, setSelectedSizeScale] = useState<string>(
    () => initialCaptureDraft.current!.sizeScale
  );
  const [selectedGrowthStage, setSelectedGrowthStage] = useState<string>(
    () => initialCaptureDraft.current!.growthStage
  );
  const [sensoryOpen, setSensoryOpen] = useState<boolean>(() =>
    Boolean(
      initialCaptureDraft.current!.scent ||
        initialCaptureDraft.current!.sap ||
        initialCaptureDraft.current!.texture
    )
  );
  const [sensoryScent, setSensoryScent] = useState<string>(
    () => initialCaptureDraft.current!.scent
  );
  const [sensorySap, setSensorySap] = useState<string>(
    () => initialCaptureDraft.current!.sap
  );
  const [sensoryTexture, setSensoryTexture] = useState<string>(
    () => initialCaptureDraft.current!.texture
  );
  const [lastIdentifiedTags, setLastIdentifiedTags] = useState<CaptureTagsDraft | null>(() =>
    loadLastIdentifiedTags()
  );
  const [photoSlots, setPhotoSlots] = useState<SlotPhoto[]>(INITIAL_SLOTS);
  const [recentPhotoChecks, setRecentPhotoChecks] = useState<
    Array<{
      id: string;
      name: string;
      status: 'EDIBLE' | 'CAUTION' | 'TOXIC';
      confidence: number;
      timestamp: number;
      result: WildEdibleResult;
    }>
  >([]);
  const [importPreviewModal, setImportPreviewModal] = useState<{
    fileName: string;
    rawItems: unknown[];
    validItems: EncyclopediaItem[];
    newUniqueCount: number;
    duplicateCount: number;
    invalidCount: number;
  } | null>(null);

  const pushRecentPhotoCheck = (res: WildEdibleResult) => {
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: res.name,
      status: res.status,
      confidence: res.confidence,
      timestamp: Date.now(),
      result: res,
    };
    setRecentPhotoChecks((prev) => [entry, ...prev.filter((x) => x.name !== res.name)].slice(0, 5));
  };

  useEffect(() => {
    try {
      const draft: CaptureTagsDraft = {
        mode: captureGuideMode,
        habitatTags: selectedHabitatTags,
        sizeScale: selectedSizeScale,
        growthStage: selectedGrowthStage,
        scent: sensoryScent,
        sap: sensorySap,
        texture: sensoryTexture,
      };
      localStorage.setItem(CAPTURE_TAGS_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage quota/privacy mode errors
    }
  }, [
    captureGuideMode,
    selectedHabitatTags,
    selectedSizeScale,
    selectedGrowthStage,
    sensoryScent,
    sensorySap,
    sensoryTexture,
  ]);
  const [activeSlotTarget, setActiveSlotTarget] = useState<number>(1);
  const [photoLoading, setPhotoLoading] = useState<boolean>(false);
  const [photoLoadingStage, setPhotoLoadingStage] = useState<1 | 2 | 3>(1);
  const [photoLoadingStep, setPhotoLoadingStep] = useState<string>('산림 생태 분석 중...');
  const isIdentifyingRef = useRef<boolean>(false);
  const [photoResult, setPhotoResult] = useState<WildEdibleResult | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Offline Queue State
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [saveModalOpen, setSaveModalOpen] = useState<boolean>(false);
  const [saveMemoInput, setSaveMemoInput] = useState<string>('');
  const [batchAnalyzing, setBatchAnalyzing] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  // Prevent accidental reload/close while AI identification is in progress
  useEffect(() => {
    if (!photoLoading && !batchAnalyzing) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [photoLoading, batchAnalyzing]);

  // Independent Search Tab State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [offlineToxicTableOpen, setOfflineToxicTableOpen] = useState<boolean>(false);
  const [offlineToxicFilter, setOfflineToxicFilter] = useState<string>('');
  const offlineToxicTableRef = useRef<HTMLDivElement>(null);

  const handleOpenOfflineToxicReference = (keyword: string) => {
    setOfflineToxicFilter(keyword);
    setOfflineToxicTableOpen(true);
    setActiveTab('toxic');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchLoadingStep, setSearchLoadingStep] = useState<string>('백과사전 대조 중...');
  const [searchResult, setSearchResult] = useState<WildEdibleResult | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchErrorCode, setSearchErrorCode] = useState<AiErrorCode | null>(null);
  const [searchLocalFilter, setSearchLocalFilter] = useState<
    'all' | 'EDIBLE' | 'CAUTION' | 'TOXIC' | 'mine'
  >('all');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const slotCardRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // Load offline queue on mount
  useEffect(() => {
    getOfflineQueue().then((items) => setOfflineQueue(items));
  }, []);

  const refreshQueue = async () => {
    const items = await getOfflineQueue();
    setOfflineQueue(items);
  };

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => {
      setFeedbackToast((current) => (current === msg ? null : current));
    }, 3500);
  };

  // Upload photo into a specific slot with auto-compression
  const handleSlotFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const compressed = await compressImageFile(file, 1280, 0.8);
      setPhotoSlots((prev) =>
        prev.map((slot) => {
          if (slot.slotId === activeSlotTarget) {
            return {
              ...slot,
              data: compressed.data,
              mimeType: compressed.mimeType,
              previewUrl: compressed.previewUrl,
              compressionInfo: {
                originalBytes: compressed.originalBytes,
                compressedBytes: compressed.compressedBytes,
                savedPercent: compressed.savedPercent,
                width: compressed.width,
                height: compressed.height,
                qualityScore: compressed.qualityScore,
                qualityLabel: compressed.qualityLabel,
                qualityWarning: compressed.qualityWarning ?? null,
              },
            };
          }
          return slot;
        })
      );
      setPhotoResult(null);
      setPhotoError(null);
      setPhotoErrorCode(null);
    } catch (err: any) {
      alert(err.message || '사진 처리에 실패했습니다.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const removeSlotPhoto = (slotId: number) => {
    setPhotoSlots((prev) =>
      prev.map((s) =>
        s.slotId === slotId ? { ...s, data: null, previewUrl: null, compressionInfo: null } : s
      )
    );
  };

  const uploadedCount = photoSlots.filter((s) => s.data !== null).length;

  const handleIdentify = async (options?: { conservativeMode?: boolean }) => {
    if (isIdentifyingRef.current || photoLoading) return;

    const filledSlots = photoSlots.filter((s) => s.data !== null);
    if (filledSlots.length === 0) {
      alert('최소 1장 이상의 사진을 등록해주세요.');
      return;
    }

    // Immediate offline short-circuit (prevent unnecessary API wait in mountain dead zones)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      recordSystemEvent('오프라인 차단', '오프라인 상태에서 사진 판별 요청이 차단되었습니다.');
      setPhotoErrorIsOffline(true);
      setPhotoErrorIsTimeout(false);
      setPhotoErrorCode('offline');
      setPhotoError(
        '현재 오프라인(통신 음영 지역) 상태입니다. 등록한 사진과 현장 태그는 그대로 유지되니 임시 보관함에 저장하거나 오프라인 독초 대조표를 바로 확인해 주세요.'
      );
      return;
    }

    isIdentifyingRef.current = true;
    const snapshotTags: CaptureTagsDraft = {
      mode: captureGuideMode,
      habitatTags: [...selectedHabitatTags],
      sizeScale: selectedSizeScale,
      growthStage: selectedGrowthStage,
      scent: sensoryScent,
      sap: sensorySap,
      texture: sensoryTexture,
    };
    setLastIdentifiedTags(snapshotTags);
    try {
      localStorage.setItem(LAST_IDENTIFIED_TAGS_KEY, JSON.stringify(snapshotTags));
    } catch {
      // ignore
    }
    const isConservative = Boolean(options?.conservativeMode);
    setPhotoResult(null);
    setPhotoError(null);
    setPhotoErrorCode(null);
    setPhotoErrorIsTimeout(false);
    setPhotoErrorIsOffline(false);
    setPhotoLoading(true);
    setPhotoLoadingStage(1);
    setPhotoLoadingStep(
      isConservative
        ? '보수적 2차 교차 검증 모드 진행 중'
        : filledSlots.length > 1
        ? `${filledSlots.length}장 다각도 종합 분석 진행 중`
        : '산림 생태 및 독성 정밀 분석 진행 중'
    );

    const stage2Timer = window.setTimeout(() => setPhotoLoadingStage(2), 1400);
    const stage3Timer = window.setTimeout(() => setPhotoLoadingStage(3), 3400);

    try {
      const imagesPayload = filledSlots.map((s) => ({
        data: s.data!,
        mimeType: s.mimeType,
      }));

      const [data, plantnetResult] = await Promise.all([
        identifyImages<WildEdibleResult>(imagesPayload, {
          habitatTags: selectedHabitatTags,
          sizeScale: selectedSizeScale !== '크기 미지정' ? selectedSizeScale : undefined,
          growthStage: selectedGrowthStage || undefined,
          sensoryNotes: {
            scent: sensoryScent || undefined,
            sap: sensorySap || undefined,
            texture: sensoryTexture || undefined,
          },
          conservativeMode: isConservative,
        }),
        identifyWithPlantNet(imagesPayload).catch(() => null),
      ]);
      const modeLabel =
        CAPTURE_GUIDE_MODES.find((m) => m.id === captureGuideMode)?.label || '산나물';
      const localSpeciesMatch =
        findLocalSpeciesMatch(data.scientific_name || '') ||
        findLocalSpeciesMatch(data.name || '');
      const localToxicCross = findLocalToxicCrossMatch([
        data.name,
        data.scientific_name,
        data.similar_toxic_name,
        data.similar_toxic_warning,
        data.companion_toxic_warning,
      ]);
      const crossCheck = evaluateDualCrossCheck({
        geminiScientificName: data.scientific_name || localSpeciesMatch?.scientificName || '',
        geminiConfidence: data.confidence,
        plantnetResult,
      });
      const isCrossMismatch = crossCheck.status === 'mismatch';
      const rawEnrichedData: WildEdibleResult = {
        ...data,
        status: isCrossMismatch && data.status === 'EDIBLE' ? 'CAUTION' : data.status,
        ...(isCrossMismatch ? { recipe: undefined, prep_tip: null } : {}),
        cross_check: crossCheck,
        data_source: 'ai_scan',
        ...(localSpeciesMatch
          ? {
              scientific_name: data.scientific_name || localSpeciesMatch.scientificName,
              wiki_query:
                locale === 'en'
                  ? localSpeciesMatch.wikiQueryEn
                  : localSpeciesMatch.wikiQueryKo,
              ...(localSpeciesMatch.imageUrl ? { image_url: localSpeciesMatch.imageUrl } : {}),
            }
          : {}),
        ...(localToxicCross
          ? {
              similar_toxic_name:
                data.similar_toxic_name ||
                (locale === 'en' ? localToxicCross.toxicNameEn : localToxicCross.toxicNameKo),
              similar_toxic_scientific_name:
                data.similar_toxic_scientific_name || localToxicCross.toxicScientificName,
            }
          : {}),
        capture_mode: modeLabel,
        ...(selectedGrowthStage ? { growth_stage: selectedGrowthStage } : {}),
        ...(selectedHabitatTags.length > 0 ? { habitat_tags: [...selectedHabitatTags] } : {}),
        ...(selectedSizeScale !== '크기 미지정' ? { size_scale: selectedSizeScale } : {}),
        ...(sensoryScent || sensorySap || sensoryTexture
          ? {
              sensory_notes: {
                scent: sensoryScent || undefined,
                sap: sensorySap || undefined,
                texture: sensoryTexture || undefined,
              },
            }
          : {}),
      };
      const enrichedData = validateAndEnforceSafetyGuard(
        applyUserOverrideToResult(rawEnrichedData, locale).result,
        locale
      ).result;
      setTodayPhotoCount(incrementTodayPhotoIdentifyCount());
      // Commercial Phase 1: Non-blocking Firestore daily quota & anonymous shared species log
      void incrementFirestoreDailyUsage();
      void logAnonymousSharedSpecies({
        scientificName: enrichedData.scientific_name || '',
        commonName: enrichedData.name || '',
        safetyLevel: enrichedData.status,
        confidence: enrichedData.confidence,
        modelSource: AI_CLIENT_CONFIG.proxyUrl
          ? 'proxy'
          : crossCheck.status !== 'single'
          ? 'gemini+plantnet'
          : 'gemini',
      });
      setPhotoResult(enrichedData);
      pushRecentPhotoCheck(enrichedData);
      triggerSafetyHaptic(enrichedData.status);
      saveToEncyclopedia(enrichedData, { confirmDuplicateToday: true });
      refreshEncyclopedia();

      // Opportunistically resolve free reference photo (Local -> Wikipedia -> Wikimedia Commons)
      if (!enrichedData.image_url && !(typeof navigator !== 'undefined' && navigator.onLine === false)) {
        resolveSpeciesReferencePhoto({
          localImageUrl: localSpeciesMatch?.imageUrl,
          scientificName: enrichedData.scientific_name || localSpeciesMatch?.scientificName,
          wikiQueryEn: localSpeciesMatch?.wikiQueryEn,
          wikiQueryKo: localSpeciesMatch?.wikiQueryKo,
          commonName: enrichedData.name,
          locale,
        })
          .then((resolvedPhoto) => {
            if (!resolvedPhoto?.url) return;
            setPhotoResult((prev) =>
              prev && prev.name === enrichedData.name
                ? {
                    ...prev,
                    image_url: resolvedPhoto.url,
                    image_credit:
                      resolvedPhoto.creditText ||
                      (resolvedPhoto.source === 'wikimedia_commons'
                        ? 'Wikimedia Commons'
                        : 'Wikimedia/Wikipedia'),
                  }
                : prev
            );
          })
          .catch(() => {
            // Safe fallback to existing 3-color SVG placeholder
          });
      }
    } catch (err: any) {
      const msg = err?.message || '서버 통신 중 오류가 발생했습니다.';
      const errCode = classifyAiError(err);
      const isTimeoutErr = Boolean(
        errCode === 'timeout' || err?.isTimeout || msg.includes(WEAK_SIGNAL_TIMEOUT_MESSAGE)
      );
      recordSystemEvent(
        '판별 실패',
        isTimeoutErr ? '통신 시간 초과로 사진 판별이 중단되었습니다.' : msg
      );
      setPhotoError(msg);
      setPhotoErrorCode(errCode);
      setPhotoErrorIsTimeout(isTimeoutErr);
    } finally {
      window.clearTimeout(stage2Timer);
      window.clearTimeout(stage3Timer);
      isIdentifyingRef.current = false;
      setPhotoLoading(false);
    }
  };

  const handleRequestAdditionalPhoto = () => {
    const targetSlot = !photoSlots[1].data ? 2 : !photoSlots[2].data ? 3 : 2;
    setActiveTab('photo');
    setActiveSlotTarget(targetSlot);
    setTimeout(() => {
      slotCardRefs.current[targetSlot]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 80);
    showToast(`${targetSlot}번 슬롯에 미확인 부위(잎 뒷면·줄기 단면·뿌리 등)를 추가 촬영해 주세요.`);
  };

  const handleSaveToOfflineQueue = async () => {
    const filledSlots = photoSlots.filter((s) => s.data !== null);
    if (filledSlots.length === 0) {
      alert('저장할 사진이 최소 1장 이상 등록되어야 합니다.');
      return;
    }

    const newItem: OfflineQueueItem = {
      id: `queue_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
      memo: saveMemoInput.trim() || '산행 중 촬영한 야생 식물/버섯',
      images: filledSlots.map((s) => ({
        slotId: s.slotId,
        label: s.title,
        data: s.data!,
        mimeType: s.mimeType,
      })),
      habitatTags: selectedHabitatTags.length > 0 ? [...selectedHabitatTags] : undefined,
      sizeScale: selectedSizeScale !== '크기 미지정' ? selectedSizeScale : undefined,
      growthStage: selectedGrowthStage || undefined,
      sensoryNotes:
        sensoryScent || sensorySap || sensoryTexture
          ? {
              scent: sensoryScent || undefined,
              sap: sensorySap || undefined,
              texture: sensoryTexture || undefined,
            }
          : undefined,
      analyzed: false,
    };

    await addToOfflineQueue(newItem);
    await refreshQueue();
    setSaveModalOpen(false);
    setSaveMemoInput('');
    triggerSuccessHaptic();
    showToast('임시 보관함에 안전하게 저장되었습니다! [임시 보관함] 탭에서 확인하세요.');
  };

  const handleQuickSaveOfflineQueue = async () => {
    const filledSlots = photoSlots.filter((s) => s.data !== null);
    if (filledSlots.length === 0) {
      showToast('저장할 사진이 최소 1장 이상 등록되어야 합니다.');
      return;
    }
    const newItem: OfflineQueueItem = {
      id: `queue_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
      memo: `오프라인 현장 촬영 (${filledSlots.length}장)`,
      images: filledSlots.map((s) => ({
        slotId: s.slotId,
        label: s.title,
        data: s.data!,
        mimeType: s.mimeType,
      })),
      habitatTags: selectedHabitatTags.length > 0 ? [...selectedHabitatTags] : undefined,
      sizeScale: selectedSizeScale !== '크기 미지정' ? selectedSizeScale : undefined,
      growthStage: selectedGrowthStage || undefined,
      sensoryNotes:
        sensoryScent || sensorySap || sensoryTexture
          ? {
              scent: sensoryScent || undefined,
              sap: sensorySap || undefined,
              texture: sensoryTexture || undefined,
            }
          : undefined,
      analyzed: false,
    };

    await addToOfflineQueue(newItem);
    await refreshQueue();
    triggerSuccessHaptic();
    showToast(
      locale === 'en'
        ? 'Photos and tags saved to Drafts. Analyze them once back online.'
        : '사진과 현장 태그를 임시 보관함에 저장했습니다. 하산 후 이어서 판별하세요.'
    );
  };

  const handleLoadQueueItemToCapture = (item: OfflineQueueItem) => {
    setPhotoSlots((prev) =>
      prev.map((slot) => {
        const matchingImg = item.images.find((img) => img.slotId === slot.slotId);
        if (matchingImg) {
          return {
            ...slot,
            data: matchingImg.data,
            mimeType: matchingImg.mimeType,
            previewUrl: `data:${matchingImg.mimeType};base64,${matchingImg.data}`,
            compressionInfo: null,
          };
        }
        return { ...slot, data: null, previewUrl: null, compressionInfo: null };
      })
    );
    setSelectedHabitatTags(Array.isArray(item.habitatTags) ? [...item.habitatTags] : []);
    setSelectedSizeScale(item.sizeScale || '크기 미지정');
    setSelectedGrowthStage(item.growthStage || '');
    const restoredScent = item.sensoryNotes?.scent || '';
    const restoredSap = item.sensoryNotes?.sap || '';
    const restoredTexture = item.sensoryNotes?.texture || '';
    setSensoryScent(restoredScent);
    setSensorySap(restoredSap);
    setSensoryTexture(restoredTexture);
    if (restoredScent || restoredSap || restoredTexture) {
      setSensoryOpen(true);
    }
    setPhotoResult(null);
    setPhotoError(null);
    setPhotoErrorCode(null);
    setPhotoErrorIsTimeout(false);
    setActiveTab('photo');
    triggerSuccessHaptic();
    showToast('보관함 사진과 현장 태그를 촬영 화면으로 불러왔습니다.');
  };

  const handleAnalyzeQueueItem = async (item: OfflineQueueItem) => {
    setActiveTab('photo');
    setPhotoSlots((prev) =>
      prev.map((slot) => {
        const matchingImg = item.images.find((img) => img.slotId === slot.slotId);
        if (matchingImg) {
          return {
            ...slot,
            data: matchingImg.data,
            mimeType: matchingImg.mimeType,
            previewUrl: `data:${matchingImg.mimeType};base64,${matchingImg.data}`,
          };
        }
        return { ...slot, data: null, previewUrl: null };
      })
    );

    if (item.result) {
      setPhotoResult(item.result);
      return;
    }

    setPhotoResult(null);
    setPhotoError(null);
    setPhotoErrorCode(null);
    setPhotoErrorIsTimeout(false);
    setPhotoLoading(true);
    setPhotoLoadingStep(`보관함 항목("${item.memo}") AI 분석 중...`);

    try {
      const imagesPayload = item.images.map((img) => ({
        data: img.data,
        mimeType: img.mimeType,
      }));

      const data = await identifyImages<WildEdibleResult>(imagesPayload, selectedHabitatTags);
      setTodayPhotoCount(incrementTodayPhotoIdentifyCount());

      setPhotoResult(data);
      saveToEncyclopedia(data);
      refreshEncyclopedia();
      const updated: OfflineQueueItem = {
        ...item,
        analyzed: true,
        result: data,
      };
      await updateQueueItem(updated);
      await refreshQueue();
    } catch (err: any) {
      const msg = err?.message || '서버 통신 중 오류가 발생했습니다.';
      const errCode = classifyAiError(err);
      const isTimeoutErr = Boolean(
        errCode === 'timeout' || err?.isTimeout || msg.includes(WEAK_SIGNAL_TIMEOUT_MESSAGE)
      );
      recordSystemEvent(
        '판별 실패',
        isTimeoutErr ? '통신 시간 초과로 사진 판별이 중단되었습니다.' : msg
      );
      setPhotoError(msg);
      setPhotoErrorCode(errCode);
      setPhotoErrorIsTimeout(isTimeoutErr);
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleBatchAnalyzeQueue = async () => {
    if (batchAnalyzing) return;
    const unanalyzed = offlineQueue.filter((item) => !item.analyzed);
    if (unanalyzed.length === 0) {
      showToast(t(locale, 'queueNoPendingAlert'));
      return;
    }

    setBatchAnalyzing(true);
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < unanalyzed.length; i++) {
      const item = unanalyzed[i];
      setBatchProgress({ current: i + 1, total: unanalyzed.length });

      try {
        const imagesPayload = item.images.map((img) => ({
          data: img.data,
          mimeType: img.mimeType,
        }));

        // Full sequential pipeline: Gemini + optional Pl@ntNet dual cross-check
        const [data, plantnetResult] = await Promise.all([
          identifyImages<WildEdibleResult>(imagesPayload, {
            habitatTags: item.habitatTags?.length ? item.habitatTags : selectedHabitatTags,
            sizeScale: item.sizeScale || undefined,
            growthStage: item.growthStage || undefined,
            sensoryNotes: item.sensoryNotes || undefined,
          }),
          identifyWithPlantNet(imagesPayload).catch(() => null),
        ]);

        const localSpeciesMatch =
          findLocalSpeciesMatch(data.scientific_name || '') ||
          findLocalSpeciesMatch(data.name || '');
        const crossCheck = evaluateDualCrossCheck({
          geminiScientificName: data.scientific_name || localSpeciesMatch?.scientificName || '',
          geminiConfidence: data.confidence,
          plantnetResult,
        });
        const isCrossMismatch = crossCheck.status === 'mismatch';

        const rawMerged: WildEdibleResult = {
          ...data,
          status: isCrossMismatch && data.status === 'EDIBLE' ? 'CAUTION' : data.status,
          ...(isCrossMismatch ? { recipe: undefined, prep_tip: null } : {}),
          cross_check: crossCheck,
          data_source: 'ai_scan',
          ...(localSpeciesMatch
            ? {
                scientific_name: data.scientific_name || localSpeciesMatch.scientificName,
                ...(localSpeciesMatch.imageUrl ? { image_url: localSpeciesMatch.imageUrl } : {}),
              }
            : {}),
        };

        // Highest-Risk Wins safety validation & user override check
        const finalData = validateAndEnforceSafetyGuard(
          applyUserOverrideToResult(rawMerged, locale).result,
          locale
        ).result;

        // Warm GBIF taxonomy cache silently when scientific name is available
        if (isPlausibleScientificName(finalData.scientific_name)) {
          await verifySpeciesWithGbif(finalData.scientific_name).catch(() => null);
        }

        setTodayPhotoCount(incrementTodayPhotoIdentifyCount());
        void incrementFirestoreDailyUsage();
        void logAnonymousSharedSpecies({
          scientificName: finalData.scientific_name || '',
          commonName: finalData.name || '',
          safetyLevel: finalData.status,
          confidence: finalData.confidence,
          modelSource: AI_CLIENT_CONFIG.proxyUrl
            ? 'proxy'
            : crossCheck.status !== 'single'
            ? 'gemini+plantnet'
            : 'gemini',
        });
        await updateQueueItem({
          ...item,
          analyzed: true,
          result: finalData,
        });
        saveToEncyclopedia(finalData);
        refreshEncyclopedia();
        successCount++;
      } catch (e) {
        // Keep failed item untouched in queue so user never loses field photos
        failCount++;
        console.error('Batch analyze item error:', e);
      }
    }

    await refreshQueue();
    setBatchAnalyzing(false);
    setBatchProgress(null);
    if (failCount === 0) {
      setShowQueueRecoveryBanner(false);
    }
    showToast(
      locale === 'en'
        ? `Batch scan complete: ${successCount} succeeded${failCount > 0 ? ` · ${failCount} failed (kept in queue)` : ''}.`
        : `일괄 판별 완료: 성공 ${successCount}건${failCount > 0 ? ` · 실패 ${failCount}건(대기열 유지)` : ''}`
    );
  };

  const handleDeleteQueueItem = async (id: string) => {
    if (confirm('이 항목을 보관함에서 삭제하시겠습니까?')) {
      await deleteFromOfflineQueue(id);
      await refreshQueue();
    }
  };

  const handleClearAllQueue = async () => {
    if (confirm('임시 보관함의 모든 사진과 기록을 비우시겠습니까?')) {
      await clearOfflineQueue();
      await refreshQueue();
      showToast('임시 보관함이 모두 비워졌습니다.');
    }
  };

  const findOfflineSearchMatch = (queryText: string): WildEdibleResult | null => {
    const norm = normalizeSearchCacheKey(queryText);
    if (!norm) return null;

    // 1. Search saved My Encyclopedia records first
    const saved = getSavedEncyclopedia();
    const encMatch = saved.find((item) => {
      const nameNorm = normalizeSearchCacheKey(item.name || '');
      const sciNorm = normalizeSearchCacheKey(item.scientific_name || '');
      const catNorm = normalizeSearchCacheKey(item.category || '');
      const memoNorm = normalizeSearchCacheKey(item.fieldMemo || '');
      return (
        (nameNorm && (nameNorm.includes(norm) || norm.includes(nameNorm))) ||
        (sciNorm && sciNorm.includes(norm)) ||
        (catNorm && catNorm.includes(norm)) ||
        (memoNorm && memoNorm.includes(norm))
      );
    });
    if (encMatch?.fullData) {
      return {
        ...encMatch.fullData,
        field_memo: encMatch.fieldMemo || encMatch.fullData.field_memo,
      };
    }

    // 2. Fallback to locale-isolated localStorage search cache
    const cachedMatch = searchLocalCacheByKeyword<WildEdibleResult>(queryText, locale);
    if (cachedMatch?.data) {
      return cachedMatch.data;
    }

    return null;
  };

  const handleSearch = async (
    queryText?: string,
    options?: { bypassCache?: boolean; forceAi?: boolean }
  ) => {
    const q = queryText || searchQuery;
    if (!q.trim()) return;

    if (queryText) {
      setSearchQuery(queryText);
    }

    setSearchResult(null);
    setSearchError(null);
    setSearchErrorCode(null);
    setSearchFromCache(false);
    setSearchFromOfflineFallback(false);
    const trimmedQuery = q.trim();
    setLastSearchedQuery(trimmedQuery);
    setRecentSearches((prev) => {
      const next = [
        trimmedQuery,
        ...prev.filter((term) => term.toLowerCase() !== trimmedQuery.toLowerCase()),
      ].slice(0, 8);
      saveRecentSearches(next);
      return next;
    });

    const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

    // ------------------------------------------------------------
    // PRIORITY 1: User Override -> PRIORITY 2: Built-in Local DB + User Local DB
    // (Instant, 0 API calls, 100% Offline-ready)
    // ------------------------------------------------------------
    if (!options?.forceAi) {
      const matchedOverride = findUserOverrideByQuery(trimmedQuery);
      const localSpecies =
        findLocalSpeciesMatch(trimmedQuery) ||
        (matchedOverride?.scientificName ? findLocalSpeciesMatch(matchedOverride.scientificName) : null) ||
        // Documented public DB species without a safety grade (shown as CAUTION) beat a generic wiki summary
        findOfflinePlantDocumentedMatch(trimmedQuery);

      if (localSpecies) {
        const localResult = validateAndEnforceSafetyGuard(
          applyUserOverrideToResult(
            buildResultFromLocalSpecies(localSpecies, locale),
            locale,
            matchedOverride || undefined
          ).result,
          locale,
          {
            hasUserOverride: Boolean(matchedOverride),
            overrideSummaryText: locale === 'en' ? matchedOverride?.summaryEn : matchedOverride?.summaryKo,
            overrideCautionText: locale === 'en' ? matchedOverride?.cautionEn : matchedOverride?.cautionKo,
          }
        ).result;
        setSearchResult(localResult);
        triggerSafetyHaptic(localResult.status);
        showToast(t(locale, 'toastLocalDbHit'));

        // Opportunistically fetch free reference photo (Local -> Wikipedia -> Wikimedia Commons)
        // Prioritizes scientificName first to avoid homonym mismatches
        if (!isOfflineNow && !localResult.image_url) {
          resolveSpeciesReferencePhoto({
            localImageUrl: localSpecies.imageUrl,
            scientificName: localSpecies.scientificName || undefined,
            wikiQueryEn: localSpecies.wikiQueryEn,
            wikiQueryKo: localSpecies.wikiQueryKo,
            commonName: locale === 'en' ? localSpecies.nameEn : localSpecies.nameKo,
            locale,
          })
            .then((resolvedPhoto) => {
              if (resolvedPhoto?.url) {
                setSearchResult((prev) =>
                  prev && prev.name === localResult.name
                    ? {
                        ...prev,
                        image_url: resolvedPhoto.url,
                        image_credit:
                          resolvedPhoto.creditText ||
                          (resolvedPhoto.source === 'wikimedia_commons'
                            ? 'Wikimedia Commons'
                            : 'Wikimedia/Wikipedia'),
                      }
                    : prev
                );
              }
            })
            .catch(() => {
              // Silent fallback to 3-color SVG placeholder
            });
        }
        return;
      }

      const userSpecies =
        findUserSpeciesMatch(trimmedQuery) ||
        (matchedOverride?.scientificName ? findUserSpeciesMatch(matchedOverride.scientificName) : null);

      if (userSpecies) {
        const userResult = validateAndEnforceSafetyGuard(
          applyUserOverrideToResult(
            buildResultFromUserSpecies(userSpecies, locale),
            locale,
            matchedOverride || undefined
          ).result,
          locale,
          {
            hasUserOverride: Boolean(matchedOverride),
            overrideSummaryText: locale === 'en' ? matchedOverride?.summaryEn : matchedOverride?.summaryKo,
            overrideCautionText: locale === 'en' ? matchedOverride?.cautionEn : matchedOverride?.cautionKo,
          }
        ).result;
        setSearchResult(userResult);
        triggerSafetyHaptic(userResult.status);
        showToast(t(locale, 'toastUserLocalDbHit'));

        if (!isOfflineNow && !userResult.image_url) {
          resolveSpeciesReferencePhoto({
            scientificName: userSpecies.scientificName || undefined,
            commonName: locale === 'en' ? userSpecies.nameEn : userSpecies.nameKo,
            locale,
          })
            .then((resolvedPhoto) => {
              if (resolvedPhoto?.url) {
                setSearchResult((prev) =>
                  prev && prev.name === userResult.name
                    ? {
                        ...prev,
                        image_url: resolvedPhoto.url,
                        image_credit:
                          resolvedPhoto.creditText ||
                          (resolvedPhoto.source === 'wikimedia_commons'
                            ? 'Wikimedia Commons'
                            : 'Wikimedia/Wikipedia'),
                      }
                    : prev
                );
              }
            })
            .catch(() => {
              // Silent fallback
            });
        }
        return;
      }

      if (matchedOverride) {
        const overrideResult = validateAndEnforceSafetyGuard(
          buildResultFromUserOverrideOnly(matchedOverride, locale),
          locale,
          {
            hasUserOverride: true,
            overrideSummaryText: locale === 'en' ? matchedOverride.summaryEn : matchedOverride.summaryKo,
            overrideCautionText: locale === 'en' ? matchedOverride.cautionEn : matchedOverride.cautionKo,
          }
        ).result;
        setSearchResult(overrideResult);
        triggerSafetyHaptic(overrideResult.status);
        showToast(t(locale, 'userOverrideAppliedBadge'));
        return;
      }
    }

    // Offline-first local fallback (Encyclopedia + Search Cache)
    if (isOfflineNow) {
      const offlineHit = findOfflineSearchMatch(trimmedQuery);
      // Offline public plants DB (basic info even without a safety grade; unknown = CAUTION)
      const offlinePlant = !offlineHit && !options?.forceAi ? findOfflinePlantMatch(trimmedQuery) : null;
      if (offlineHit) {
        setSearchResult(offlineHit);
        setSearchFromOfflineFallback(true);
        showToast(
          locale === 'en'
            ? 'Offline: loaded from your saved archive/cache.'
            : '오프라인 상태여서 저장된 도감·캐시 기록에서 불러왔습니다.'
        );
      } else if (offlinePlant) {
        const plantResult = validateAndEnforceSafetyGuard(
          buildResultFromLocalSpecies(offlinePlant, locale),
          locale
        ).result;
        setSearchResult(plantResult);
        setSearchFromOfflineFallback(true);
        triggerSafetyHaptic(plantResult.status);
        showToast(t(locale, 'toastPlantsDbHit'));
      } else {
        recordSystemEvent('오프라인 차단', '오프라인 상태에서 일치하는 로컬 검색 기록이 없어 차단되었습니다.');
        setSearchErrorCode('offline');
        setSearchError(
          locale === 'en'
            ? `Offline: no matching entry for "${trimmedQuery}" found in Local DB, Archive, or cache.`
            : `오프라인 상태이며, 로컬 DB·내 도감 및 검색 캐시에서 "${trimmedQuery}"와 일치하는 기록을 찾지 못했습니다.`
        );
      }
      return;
    }

    setSearchLoading(true);

    // ------------------------------------------------------------
    // STAGE 2: Free Public Wikipedia REST API + 50-entry Local Cache (0 Gemini API calls)
    // ------------------------------------------------------------
    if (!options?.forceAi) {
      setSearchLoadingStep(t(locale, 'hybridSearchingWiki'));
      try {
        const wikiHit = await fetchPublicWikiSummary(trimmedQuery, locale, {
          bypassCache: options?.bypassCache,
        });
        if (wikiHit?.summary) {
          const wikiResult = buildResultFromPublicWiki(wikiHit.summary, trimmedQuery, locale);
          setSearchResult(wikiResult);
          setSearchFromCache(wikiHit.fromCache);
          triggerSafetyHaptic(wikiResult.status);
          showToast(
            wikiHit.fromCache
              ? t(locale, 'toastPublicWikiCached')
              : t(locale, 'toastPublicWikiHit')
          );
          setSearchLoading(false);
          return;
        }
      } catch {
        // Proceed smoothly to Stage 3 Gemini API fallback
      }
    }

    // ------------------------------------------------------------
    // STAGE 3: Gemini API Fallback (Deep AI Analysis / Unlisted Queries)
    // ------------------------------------------------------------
    setSearchLoadingStep(
      options?.bypassCache || options?.forceAi
        ? locale === 'en'
          ? `Running Deep AI Analysis for "${trimmedQuery}"...`
          : `"${trimmedQuery}" AI 정밀 분석 중...`
        : locale === 'en'
        ? `Analyzing "${trimmedQuery}" with AI...`
        : `"${trimmedQuery}"에 대한 정확한 식생 정보 검색 중...`
    );

    try {
      const { data, fromCache } = await searchWildEdible<WildEdibleResult>(trimmedQuery, {
        bypassCache: Boolean(options?.bypassCache || options?.forceAi),
      });
      const taggedData: WildEdibleResult = {
        ...data,
        data_source: 'ai_scan',
      };
      setSearchResult(taggedData);
      triggerSafetyHaptic(taggedData.status);
      setSearchFromCache(fromCache);
      saveToEncyclopedia(taggedData, { confirmDuplicateToday: true });
      refreshEncyclopedia();
      if (fromCache) {
        showToast(
          locale === 'en'
            ? 'Loaded instantly from cached AI search.'
            : '저장된 검색 캐시에서 즉시 불러왔습니다.'
        );
      }
    } catch (err: any) {
      const offlineHit = findOfflineSearchMatch(trimmedQuery);
      if (offlineHit) {
        setSearchResult(offlineHit);
        setSearchFromOfflineFallback(true);
        setSearchError(null);
    setSearchErrorCode(null);
        showToast(
          locale === 'en'
            ? 'Loaded from saved offline archive cache.'
            : '저장된 오프라인 도감 캐시에서 결과를 불러왔습니다.'
        );
        return;
      }
      const errMsg = err?.message || '서버 통신 중 오류가 발생했습니다.';
      const errCode = classifyAiError(err);
      recordSystemEvent('검색 실패', errMsg);
      setSearchError(errMsg);
      setSearchErrorCode(errCode);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleCandidateClick = (candidateName: string) => {
    setActiveTab('search');
    setSearchQuery(candidateName);
    handleSearch(candidateName);
  };

  const handleOpenStatusPanel = () => {
    setSearchCacheCount(getSearchCacheCount());
    setStatusPanelOpen(true);
  };

  const handleClearSearchCache = () => {
    clearSearchCache();
    clearWikiCache();
    setSearchCacheCount(0);
    setSearchFromCache(false);
    showToast(
      locale === 'en'
        ? 'Search & Public Wiki cache cleared.'
        : '검색 및 공개 백과 캐시가 모두 비워졌습니다.'
    );
  };

  const handleExportEncyclopedia = () => {
    if (encyclopediaList.length === 0) {
      showToast('백업할 내 도감 기록이 없습니다.');
      return;
    }
    const now = new Date();
    const yyyymmdd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const payload = {
      app: '산야채 AI',
      version: '1.0',
      exportedAt: now.toISOString(),
      count: encyclopediaList.length,
      items: encyclopediaList,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wildplant_collection_${yyyymmdd}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    recordLastBackupTimestamp();
    setLastBackupAt(Date.now());
    showToast(`내 도감 ${encyclopediaList.length}건을 JSON 파일로 백업했습니다.`);
  };

  const handleExportLightEncyclopedia = () => {
    if (encyclopediaList.length === 0) {
      showToast('백업할 도감 기록이 없습니다.');
      return;
    }
    const statusKo: Record<EncyclopediaItem['status'], string> = {
      EDIBLE: '식용',
      CAUTION: '주의',
      TOXIC: '독성',
    };
    const gpsRegex = /(-?\d{1,2}\.\d{3,6})\s*,\s*(-?\d{1,3}\.\d{3,6})/;
    const records = encyclopediaList.map((item) => {
      const memo = (item.fieldMemo || item.fullData?.field_memo || '').trim();
      const gpsMatch = memo.match(gpsRegex);
      return {
        date: getDateKeyFromTimestamp(item.timestamp),
        name: item.name,
        scientificName: item.scientific_name || '',
        category: item.category || '기타',
        status: statusKo[item.status] || item.status,
        confidence: item.confidence,
        captureMode: item.captureMode || item.fullData?.capture_mode || null,
        habitatTags:
          Array.isArray(item.habitatTags) && item.habitatTags.length > 0
            ? item.habitatTags
            : Array.isArray(item.fullData?.habitat_tags)
            ? item.fullData.habitat_tags
            : [],
        sizeScale: item.sizeScale || item.fullData?.size_scale || null,
        sensoryNotes: item.sensoryNotes || item.fullData?.sensory_notes || null,
        fieldMemo: memo || null,
        gpsCoords: gpsMatch ? `${gpsMatch[1]}, ${gpsMatch[2]}` : null,
        needsRecheck: Boolean(item.needsRecheck),
      };
    });
    const payload = {
      app: '산야채 AI',
      type: 'lightweight_text_backup',
      version: '1.0',
      exportedAt: new Date().toISOString(),
      count: records.length,
      records,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sanyachae-ai-light-backup-${getDateKeyFromTimestamp(Date.now())}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    recordLastBackupTimestamp();
    setLastBackupAt(Date.now());
    triggerSuccessHaptic();
    showToast(`내 도감 ${records.length}건을 경량 텍스트 JSON으로 백업했습니다.`);
  };

  const handleExportCsvEncyclopedia = () => {
    if (encyclopediaList.length === 0) {
      showToast('내보낼 도감 기록이 없습니다.');
      return;
    }
    const statusKo: Record<EncyclopediaItem['status'], string> = {
      EDIBLE: '식용',
      CAUTION: '주의',
      TOXIC: '독성',
    };
    const escapeCsvCell = (val: string): string => {
      const cleaned = val.replace(/\r?\n/g, ' ').trim();
      if (cleaned.includes(',') || cleaned.includes('"') || cleaned.includes('\n')) {
        return `"${cleaned.replace(/"/g, '""')}"`;
      }
      return cleaned;
    };

    const header = ['날짜', '이름', '안전등급', '모드', '생육상태', '자생환경', '크기', '현장조치', '현장메모'];
    const rows = encyclopediaList.map((item) => {
      const dateStr = getDateKeyFromTimestamp(item.timestamp);
      const grade = statusKo[item.status] || item.status;
      const mode = item.captureMode || item.fullData?.capture_mode || '';
      const growth = item.growthStage || item.fullData?.growth_stage || '';
      const habitats =
        Array.isArray(item.habitatTags) && item.habitatTags.length > 0
          ? item.habitatTags.join(' / ')
          : Array.isArray(item.fullData?.habitat_tags) && item.fullData.habitat_tags.length > 0
          ? item.fullData.habitat_tags.join(' / ')
          : '';
      const scale =
        item.sizeScale && item.sizeScale !== '크기 미지정'
          ? item.sizeScale
          : item.fullData?.size_scale && item.fullData.size_scale !== '크기 미지정'
          ? item.fullData.size_scale
          : '';
      const action = item.fieldAction || item.fullData?.field_action || '';
      const memo =
        memoDrafts[item.id] !== undefined
          ? memoDrafts[item.id]
          : item.fieldMemo || item.fullData?.field_memo || '';

      return [dateStr, item.name, grade, mode, growth, habitats, scale, action, memo]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvContent = `\uFEFF${header.join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sanyachae-ai-encyclopedia-${getDateKeyFromTimestamp(Date.now())}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    recordLastBackupTimestamp();
    setLastBackupAt(Date.now());
    triggerSuccessHaptic();
    showToast(`내 도감 ${encyclopediaList.length}건을 CSV 파일로 내보냈습니다.`);
  };

  const handleImportEncyclopediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      let parsed: any;
      try {
        parsed = JSON.parse(text);
      } catch {
        recordSystemEvent('백업 복원', '손상되었거나 유효하지 않은 JSON 파일로 복원이 취소되었습니다.');
        showToast('손상되었거나 유효하지 않은 JSON 파일입니다. 기존 도감은 안전하게 유지되었습니다.');
        return;
      }

      const rawItems = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.items)
        ? parsed.items
        : null;

      if (!rawItems) {
        recordSystemEvent('백업 복원', '백업 JSON 형식이 올바르지 않아 복원이 취소되었습니다.');
        showToast('올바른 산야채 AI 도감 백업 JSON 형식이 아닙니다. 기존 도감은 유지되었습니다.');
        return;
      }

      const validation = validateImportPayload(rawItems);
      if (validation.validItems.length === 0) {
        recordSystemEvent('백업 복원', '복원 가능한 유효 항목이 없어 복원이 취소되었습니다.');
        showToast('복원할 수 있는 유효한 도감 항목이 없습니다. 파일을 다시 확인해 주세요.');
        return;
      }

      setImportPreviewModal({
        fileName: file.name,
        rawItems,
        ...validation,
      });
    } catch (err: any) {
      showToast(err?.message || '백업 파일을 읽는 중 오류가 발생했습니다. 기존 도감은 유지되었습니다.');
    }
  };

  const handleConfirmImportMerge = () => {
    if (!importPreviewModal) return;
    try {
      const { merged, addedCount, skippedCount } = mergeImportedEncyclopedia(
        importPreviewModal.rawItems
      );
      setEncyclopediaList(merged);
      setImportPreviewModal(null);
      triggerSuccessHaptic();
      recordSystemEvent(
        '백업 복원',
        `병합 복원 완료 (신규 ${addedCount}건 추가${skippedCount > 0 ? `, 제외 ${skippedCount}건` : ''})`
      );
      showToast(
        addedCount > 0
          ? `병합 복원 완료: 신규 ${addedCount}건 추가${skippedCount > 0 ? ` (중복·제외 ${skippedCount}건)` : ''}`
          : `새로 추가된 항목이 없습니다 (중복·제외 ${skippedCount}건).`
      );
    } catch (err: any) {
      recordSystemEvent('백업 복원', err?.message || '병합 복원 중 저장 공간 오류가 발생했습니다.');
      showToast(err?.message || '복원 중 저장 공간 오류가 발생했습니다.');
    }
  };

  const handleConfirmImportReplace = () => {
    if (!importPreviewModal) return;
    try {
      const replaced = replaceEncyclopediaWithImported(importPreviewModal.validItems);
      setEncyclopediaList(replaced);
      setImportPreviewModal(null);
      triggerSuccessHaptic();
      recordSystemEvent('백업 복원', `전체 교체 복원 완료 (총 ${replaced.length}건 반영)`);
      showToast(`전체 교체 복원 완료: 총 ${replaced.length}건이 반영되었습니다.`);
    } catch (err: any) {
      recordSystemEvent('백업 복원', err?.message || '교체 복원 중 저장 공간 오류가 발생했습니다.');
      showToast(err?.message || '복원 중 저장 공간 오류가 발생했습니다.');
    }
  };

  return (
    <ImageLightboxContext.Provider value={setLightboxImage}>
    <div className="min-h-screen bg-[#0B0F14] text-slate-100 flex flex-col font-sans antialiased selection:bg-emerald-500/25">
      {/* Network Offline Banner */}
      {!isOnline && (
        <div className="bg-amber-500/20 border-b border-amber-500/40 px-4 py-2.5 flex items-center justify-between text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
            <span>
              <strong>오프라인 상태:</strong> 산속 통신 불가 지역입니다. 촬영한 사진은 [오프라인 임시 저장] 후 하산 시 일괄 분석하세요.
            </span>
          </div>
          <button
            onClick={() => setActiveTab('queue')}
            className="px-2.5 py-1 rounded bg-amber-500/30 hover:bg-amber-500/40 text-amber-100 text-[11px] font-semibold shrink-0 ml-2 border border-amber-500/30"
          >
            보관함 보기
          </button>
        </div>
      )}

      {/* Header — Clean 1px bottom hairline, left logo+title, right theme + ≡ slide drawer */}
      <header className="sticky top-0 z-40 bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] px-4 py-2.5 safe-area-top">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('photo')}
            className="flex items-center gap-2 text-left min-w-0"
          >
            <Leaf className="w-[18px] h-[18px] text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <h1 className="text-[15px] tracking-tight text-[var(--text-primary)] leading-tight truncate" style={{ fontWeight: 500 }}>
                {t(locale, 'appTitle')}
              </h1>
              <p className="text-[11px] text-[var(--text-secondary)] leading-tight mt-0.5 truncate">
                {t(locale, 'appSubtitle')}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--safe-caution)] pr-1.5">
                <WifiOff className="w-3.5 h-3.5" />
                <span>{t(locale, 'offlineBadge')}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="w-9 h-9 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition"
              title={theme === 'dark' ? t(locale, 'themeToLight') : t(locale, 'themeToDark')}
              aria-label={theme === 'dark' ? t(locale, 'themeToLight') : t(locale, 'themeToDark')}
            >
              {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <button
              type="button"
              onClick={handleOpenStatusPanel}
              className="w-9 h-9 flex items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition"
              title={t(locale, 'openDrawerAria')}
              aria-label={t(locale, 'openDrawerAria')}
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Network Offline / Queue Recovery Strip (Hidden cleanly during normal online state) */}
      {(!isOnline ||
        offlineQueue.filter((i) => !i.analyzed).length > 0 ||
        (isOnline &&
          showQueueRecoveryBanner &&
          offlineQueue.some((i) => !i.analyzed))) && (
        <div className="bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] px-4">
          <div className="max-w-md mx-auto flex flex-col divide-y divide-[var(--border-hairline)]">
            {(!isOnline || offlineQueue.filter((i) => !i.analyzed).length > 0) && (
              <div className="py-1.5 flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5">
                  {!isOnline && (
                    <span className="inline-flex items-center gap-1 text-[var(--safe-caution)]">
                      <WifiOff className="w-3 h-3" />
                      <span>{locale === 'en' ? 'Offline Mode' : '오프라인 모드'}</span>
                    </span>
                  )}
                </div>
                {offlineQueue.filter((i) => !i.analyzed).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('queue')}
                    className="text-[11px] tabular-nums text-[var(--safe-caution)] hover:opacity-80 transition flex items-center gap-1"
                  >
                    <Archive className="w-3 h-3" />
                    <span>
                      {locale === 'en'
                        ? `Pending ${offlineQueue.filter((i) => !i.analyzed).length}`
                        : `대기 사진 ${offlineQueue.filter((i) => !i.analyzed).length}건`}
                    </span>
                  </button>
                )}
              </div>
            )}

            {isOnline &&
              showQueueRecoveryBanner &&
              offlineQueue.some((i) => !i.analyzed) &&
              (() => {
                const pendingCount = offlineQueue.filter((i) => !i.analyzed).length;
                return (
                  <div className="py-2 flex items-center justify-between gap-2 text-xs animate-fadeIn">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Wifi className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span
                        className="text-[var(--text-primary)] tabular-nums truncate"
                        style={{ fontWeight: 400 }}
                      >
                        {batchAnalyzing && batchProgress
                          ? `${t(locale, 'queueBatchScanningLabel')} (${batchProgress.current} / ${batchProgress.total})`
                          : locale === 'en'
                          ? `Pending photos ${pendingCount} · Back online`
                          : `대기 중인 사진 ${pendingCount}장 · 온라인 복귀 완료`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={batchAnalyzing}
                        onClick={handleBatchAnalyzeQueue}
                        className="px-2 py-0.5 rounded border border-[var(--accent)] text-[11px] text-[var(--accent)] hover:opacity-80 disabled:opacity-50 transition whitespace-nowrap"
                        style={{ fontWeight: 500 }}
                      >
                        {batchAnalyzing && batchProgress
                          ? `${batchProgress.current}/${batchProgress.total}`
                          : t(locale, 'queueBatchScanBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQueueRecoveryBanner(false)}
                        className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                        title={t(locale, 'closeBtn')}
                        aria-label={t(locale, 'closeBtn')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}
          </div>
        </div>
      )}

      {/* Undo Delete Toast for My Encyclopedia (5 seconds) */}
      {deletedEncyclopediaUndo && (
        <div className="fixed left-1/2 -translate-x-1/2 z-50 safe-area-toast bg-[#161D26] border border-white/[0.12] text-slate-100 px-3.5 py-2.5 rounded-2xl shadow-2xl text-xs flex items-center gap-3 backdrop-blur-md animate-fadeIn max-w-[92vw]">
          <span className="truncate">
            <strong className="font-semibold">{deletedEncyclopediaUndo.item.name}</strong> 삭제됨
          </span>
          <button
            type="button"
            onClick={handleUndoDeleteEncyclopedia}
            className="px-2.5 py-1 rounded-lg bg-[#2F7A60] hover:bg-[#388D6F] text-white font-semibold text-[11px] shrink-0 transition"
          >
            실행 취소
          </button>
        </div>
      )}

      {/* Floating Feedback Toast */}
      {feedbackToast && !deletedEncyclopediaUndo && (
        <div className="fixed left-1/2 -translate-x-1/2 z-50 safe-area-toast bg-slate-900/95 border border-emerald-500/40 text-emerald-300 px-4 py-2.5 rounded-2xl shadow-2xl text-xs flex items-center gap-2 backdrop-blur-md animate-fadeIn max-w-[90vw]">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{feedbackToast}</span>
        </div>
      )}

      {/* Safety & Disclaimer Modal (Every launch unless hidden for today) */}
      {!safetyConsentAccepted && (
        <Suspense fallback={null}>
          <LazySafetyConsentModal
            locale={locale}
            onAccept={(hideForToday) => {
              saveSafetyNoticeChoice(hideForToday);
              setSafetyConsentAccepted(true);
            }}
          />
        </Suspense>
      )}

      {/* Right Slide Drawer (Settings, Backup/Restore, Diagnostics, Logs, Guides) */}
      {statusPanelOpen && (
        <Suspense fallback={null}>
          <LazySlideDrawer
            open={statusPanelOpen}
            onClose={() => setStatusPanelOpen(false)}
            isOnline={isOnline}
            locale={locale}
            localeSetting={localeSetting}
            onChangeLocaleSetting={(nextSetting) => {
              setLocaleSetting(nextSetting);
              saveLocaleSetting(nextSetting);
              const resolved = resolveLocale(nextSetting);
              showToast(
                resolved === 'en'
                  ? 'Language updated to English.'
                  : '언어가 한국어로 변경되었습니다.'
              );
            }}
            theme={theme}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            encyclopediaCount={encyclopediaList.length}
            searchCacheCount={searchCacheCount}
            pendingQueueCount={offlineQueue.filter((i) => !i.analyzed).length}
            totalQueueCount={offlineQueue.length}
            todayPhotoCount={todayPhotoCount}
            companionChannelConnected={companionChannelConnected}
            companionPeerCount={companionPeerCount}
            fontScale={fontScale}
            onChangeFontScale={setFontScale}
            lowPowerMode={lowPowerMode}
            onToggleLowPowerMode={(enabled) => {
              setLowPowerMode(enabled);
              if (enabled && wakeLockEnabled) {
                setWakeLockEnabled(false);
              }
              showToast(
                enabled
                  ? '저전력 현장 모드가 켜졌습니다 (진동·자동 음성·화면 켜둠 유지 해제).'
                  : '저전력 현장 모드가 꺼졌습니다.'
              );
            }}
            wakeLockSupported={wakeLockSupported}
            wakeLockEnabled={wakeLockEnabled}
            onToggleWakeLock={(enabled) => {
              if (enabled && lowPowerMode) {
                showToast('저전력 현장 모드가 켜져 있어 화면 켜둠 유지를 켤 수 없습니다.');
                return;
              }
              setWakeLockEnabled(enabled);
              showToast(
                enabled
                  ? '화면 켜둠 유지(Wake Lock)가 켜졌습니다.'
                  : '화면 켜둠 유지가 꺼졌습니다.'
              );
            }}
            onOpenQueueTab={() => setActiveTab('queue')}
            onExport={handleExportEncyclopedia}
            onExportLight={handleExportLightEncyclopedia}
            onExportCsv={handleExportCsvEncyclopedia}
            onImportFile={handleImportEncyclopediaFile}
            backupReminderDays={backupReminderDays}
            onChangeBackupReminderDays={(days) => {
              setBackupReminderDays(days);
              try {
                localStorage.setItem(BACKUP_REMINDER_DAYS_KEY, String(days));
              } catch {
                // ignore
              }
              showToast(
                days === 0
                  ? '백업 알림을 껐습니다.'
                  : `백업 알림 주기를 ${days}일로 설정했습니다.`
              );
            }}
            onOpenSafetyConsent={() => setSafetyConsentAccepted(false)}
            onResetDisplaySettings={() => {
              setTheme('light');
              setFontScale('normal');
              triggerSuccessHaptic();
              showToast('화면 설정(라이트 모드 · 보통 글자 크기)을 기본값으로 복원했습니다.');
            }}
            onRunDataIntegrityCheck={async () => {
              let validCount = 0;
              let repairedCount = 0;

              // 1) Scan & auto-repair localStorage Encyclopedia items
              try {
                const rawEnc = localStorage.getItem(ENCYCLOPEDIA_STORAGE_KEY);
                const parsedEnc = rawEnc ? JSON.parse(rawEnc) : [];
                if (Array.isArray(parsedEnc)) {
                  let encDirty = false;
                  const fixedEnc: EncyclopediaItem[] = parsedEnc
                    .filter((item) => item && typeof item === 'object')
                    .map((item: any, idx: number) => {
                      let needsFix = false;
                      const id =
                        typeof item.id === 'string' && item.id.trim()
                          ? item.id.trim()
                          : `repaired_${Date.now()}_${idx}`;
                      if (id !== item.id) needsFix = true;

                      const name =
                        typeof item.name === 'string' && item.name.trim()
                          ? item.name.trim()
                          : '이름 미상';
                      if (name !== item.name) needsFix = true;

                      const status: 'EDIBLE' | 'CAUTION' | 'TOXIC' =
                        item.status === 'EDIBLE' ||
                        item.status === 'CAUTION' ||
                        item.status === 'TOXIC'
                          ? item.status
                          : 'CAUTION';
                      if (status !== item.status) needsFix = true;

                      const timestamp =
                        typeof item.timestamp === 'number' &&
                        Number.isFinite(item.timestamp) &&
                        item.timestamp > 0
                          ? item.timestamp
                          : Date.now();
                      if (timestamp !== item.timestamp) needsFix = true;

                      if (needsFix) {
                        repairedCount += 1;
                        encDirty = true;
                      } else {
                        validCount += 1;
                      }

                      return {
                        ...item,
                        id,
                        name,
                        status,
                        timestamp,
                        scientific_name:
                          typeof item.scientific_name === 'string' ? item.scientific_name : '',
                        category: typeof item.category === 'string' ? item.category : '기타',
                        confidence:
                          typeof item.confidence === 'number' && Number.isFinite(item.confidence)
                            ? item.confidence
                            : 0,
                        basis: typeof item.basis === 'string' ? item.basis : '',
                      };
                    });

                  if (encDirty) {
                    localStorage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(fixedEnc));
                    setEncyclopediaList(fixedEnc);
                  }
                }
              } catch {
                // ignore malformed storage read
              }

              // 2) Scan & auto-repair Offline Queue items
              try {
                const qItems = await getOfflineQueue();
                for (let idx = 0; idx < qItems.length; idx++) {
                  const q = qItems[idx] as any;
                  if (!q || typeof q !== 'object') continue;
                  let qFix = false;
                  const id =
                    typeof q.id === 'string' && q.id.trim()
                      ? q.id.trim()
                      : `queue_repaired_${Date.now()}_${idx}`;
                  if (id !== q.id) qFix = true;

                  const timestamp =
                    typeof q.timestamp === 'number' &&
                    Number.isFinite(q.timestamp) &&
                    q.timestamp > 0
                      ? q.timestamp
                      : Date.now();
                  if (timestamp !== q.timestamp) qFix = true;

                  const memo =
                    typeof q.memo === 'string' && q.memo.trim()
                      ? q.memo.trim()
                      : '산행 중 촬영 항목';
                  if (memo !== q.memo) qFix = true;

                  const images = Array.isArray(q.images) ? q.images : [];
                  if (!Array.isArray(q.images)) qFix = true;

                  if (qFix) {
                    repairedCount += 1;
                    await updateQueueItem({ ...q, id, timestamp, memo, images });
                  } else {
                    validCount += 1;
                  }
                }
                await refreshQueue();
              } catch {
                // ignore queue scan error
              }

              triggerSuccessHaptic();
              showToast(`데이터 점검 완료: 정상 ${validCount}건 · 보정 ${repairedCount}건`);
              return { validCount, repairedCount };
            }}
            onOpenCompanionSafety={() => setCompanionSafetyOpen(true)}
            onOpenEmergencyGuide={() => setEmergencyModalOpen(true)}
            onClearSearchCache={handleClearSearchCache}
            onClearOfflineQueue={async () => {
              if (offlineQueue.length === 0) return;
              if (confirm('내 도감 기록은 그대로 보존하고 임시 보관함 항목만 비우시겠습니까?')) {
                await clearOfflineQueue();
                await refreshQueue();
                triggerSuccessHaptic();
                showToast('임시 보관함이 안전하게 비워졌습니다. (내 도감 보존됨)');
              }
            }}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {/* Companion P2P Safety & Offline Emergency Whistle/SOS Modal */}
      {(companionSafetyOpen || companionChannelConnected) && (
        <Suspense fallback={null}>
          <LazyCompanionSafetyModal
            ref={companionChannelRef}
            open={companionSafetyOpen}
            isOnline={isOnline}
            locale={locale}
            onConnectionStateChange={(connected, peerCount) => {
              setCompanionChannelConnected(connected);
              setCompanionPeerCount(peerCount);
            }}
            recentResultSummary={(() => {
              const latest = photoResult || searchResult;
              if (latest) {
                const sym =
                  latest.status === 'EDIBLE'
                    ? '○ 식용'
                    : latest.status === 'CAUTION'
                    ? '△ 주의'
                    : '✕ 독성';
                return `${latest.name} (${sym}, ${latest.confidence}%)`;
              }
              const firstEnc = encyclopediaList[0];
              if (firstEnc) {
                const sym =
                  firstEnc.status === 'EDIBLE'
                    ? '○ 식용'
                    : firstEnc.status === 'CAUTION'
                    ? '△ 주의'
                    : '✕ 독성';
                return `${firstEnc.name} (${sym})`;
              }
              return null;
            })()}
            onShowToast={showToast}
            onClose={() => setCompanionSafetyOpen(false)}
          />
        </Suspense>
      )}

      {/* Offline Emergency Response Modal */}
      {emergencyModalOpen && (
        <EmergencyGuideModal
          locale={locale}
          recentItem={
            photoResult
              ? { name: photoResult.name, status: photoResult.status, timestamp: Date.now() }
              : searchResult
              ? { name: searchResult.name, status: searchResult.status, timestamp: Date.now() }
              : encyclopediaList[0]
              ? {
                  name: encyclopediaList[0].name,
                  status: encyclopediaList[0].status,
                  timestamp: encyclopediaList[0].timestamp,
                }
              : null
          }
          onClose={() => setEmergencyModalOpen(false)}
        />
      )}

      {/* Fullscreen Image Lightbox Modal */}
      <ImageLightboxModal
        image={lightboxImage}
        onClose={() => setLightboxImage(null)}
      />

      {/* Hidden File Inputs for Slot Photo Uploads */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleSlotFileSelected}
        accept="image/*"
        className="hidden"
      />
      <input
        type="file"
        ref={cameraInputRef}
        onChange={handleSlotFileSelected}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      {/* Main Content Area — strictly >= calc(96px + env(safe-area-inset-bottom)) bottom clearance */}
      <main className="flex-1 max-w-md w-full mx-auto px-4 pt-4 pb-[calc(108px+env(safe-area-inset-bottom))] flex flex-col gap-3.5">
        {/* Tab 1: 다각도 사진 식별 (최대 3장) */}
        {activeTab === 'photo' && (
          <div className="flex flex-col gap-3 animate-fadeIn">
            {/* Multi-angle Guidance Box */}
            <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-emerald-400/90" />
                  {locale === 'en' ? 'Multi-angle Photo Scan (Max 3)' : '다각도 사진 촬영 (최대 3장)'}
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-slate-500 font-mono">
                    {locale === 'en' ? `Today ${todayPhotoCount}` : `오늘 판별 ${todayPhotoCount}회`}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">
                    {uploadedCount === 0 && (locale === 'en' ? '1+ photo required' : '1장 이상 필수')}
                    {uploadedCount === 1 && (locale === 'en' ? '1 added' : '1장 완료')}
                    {uploadedCount === 2 && (locale === 'en' ? '2 added' : '2장 완료')}
                    {uploadedCount === 3 && (locale === 'en' ? '3 ready' : '3장 완비')}
                  </span>
                </div>
              </div>

              {/* Mode-Specific Capture Guide Selector */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0F141B] border border-white/[0.06]">
                {CAPTURE_GUIDE_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setCaptureGuideMode(mode.id)}
                    aria-pressed={captureGuideMode === mode.id}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition ${
                      captureGuideMode === mode.id
                        ? 'bg-[#2F7A60] text-white'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                    }`}
                  >
                    {translateCaptureLabel(locale, mode.label)}
                  </button>
                ))}
              </div>

              {/* 1-Line Capture Progress & Next Recommended Part */}
              {(() => {
                const modeCfg =
                  CAPTURE_GUIDE_MODES.find((m) => m.id === captureGuideMode) || CAPTURE_GUIDE_MODES[0];
                const nextEmpty = photoSlots.find((s) => s.data === null);
                const nextRawTitle = nextEmpty
                  ? modeCfg.slots[nextEmpty.slotId]?.title || nextEmpty.title
                  : '';
                const nextLabel = nextRawTitle
                  ? translateCaptureLabel(locale, nextRawTitle).replace(/^\d+\.\s*/, '')
                  : '';
                return (
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#0F141B]/70 border border-white/[0.06] text-[11px] flex items-center justify-between gap-2">
                    <span className="truncate text-slate-300">
                      <span className="font-mono font-semibold text-slate-100">
                        {locale === 'en' ? `Photos ${uploadedCount}/3` : `촬영 ${uploadedCount}/3`}
                      </span>
                      <span className="text-slate-500 mx-1.5">·</span>
                      {uploadedCount === 3 ? (
                        <span className="text-emerald-300/90 font-medium">{t(locale, 'scanReady')}</span>
                      ) : (
                        <span className="text-slate-400">
                          {uploadedCount === 0 ? t(locale, 'scanRecFirst') : t(locale, 'scanRecNext')}{' '}
                          <span className="text-slate-200">{nextLabel}</span>
                        </span>
                      )}
                    </span>
                  </div>
                );
              })()}

              {/* 3 Photo Slots Grid */}
              <div className="flex flex-col gap-2">
                {photoSlots.map((slot) => {
                  const isSlotActive = slot.slotId === activeSlotTarget;
                  const isPrimarySlot = slot.slotId === 1;
                  const hasPhoto = slot.data !== null;
                  const modeConfig =
                    CAPTURE_GUIDE_MODES.find((m) => m.id === captureGuideMode) || CAPTURE_GUIDE_MODES[0];
                  const slotGuide = modeConfig.slots[slot.slotId];
                  const displayTitle = translateCaptureLabel(locale, slotGuide?.title || slot.title);
                  const displaySubtitle = translateCaptureLabel(locale, slotGuide?.subtitle || slot.subtitle);
                  const displayTag = translateCaptureLabel(locale, slot.tag);

                  return (
                    <div
                      key={slot.slotId}
                      ref={(el) => {
                        slotCardRefs.current[slot.slotId] = el;
                      }}
                      className={`rounded-xl border p-2.5 transition-all ${
                        hasPhoto
                          ? 'bg-[#0F141B] border-[#3D8B6E]/35'
                          : isSlotActive
                          ? 'bg-[#0F141B] border-[#3D8B6E]/25'
                          : 'bg-[#0F141B]/70 border-white/[0.07] hover:border-white/[0.12]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-semibold text-slate-100">{displayTitle}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium ${
                                slot.slotId === 1
                                  ? 'bg-emerald-500/12 text-emerald-300/90 border border-emerald-400/20'
                                  : slot.slotId === 2
                                  ? 'bg-amber-500/10 text-amber-300/85 border border-amber-400/20'
                                  : 'bg-white/[0.04] text-slate-400 border border-white/[0.06]'
                              }`}
                            >
                              {displayTag}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400/85 mt-0.5 leading-snug">{displaySubtitle}</p>
                        </div>

                        {hasPhoto && (
                          <button
                            type="button"
                            onClick={() => removeSlotPhoto(slot.slotId)}
                            className="p-1 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 transition shrink-0"
                            title={t(locale, 'scanDeletePhoto')}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {hasPhoto ? (
                        <div className="flex flex-col gap-1.5">
                          <div className="relative w-full h-40 rounded-xl overflow-hidden bg-[#121820] border border-white/[0.08] flex items-center justify-center p-1">
                            <img
                              src={slot.previewUrl!}
                              alt={displayTitle}
                              onClick={() =>
                                setLightboxImage({
                                  src: slot.previewUrl!,
                                  alt: displayTitle,
                                  caption: displayTitle,
                                  badge: displayTag,
                                })
                              }
                              title={locale === 'en' ? 'Tap to enlarge' : '클릭하여 크게 보기'}
                              className="w-full h-full object-contain rounded-lg cursor-zoom-in"
                            />
                            {slot.compressionInfo && (
                              <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/75 border border-emerald-500/30 text-[10px] text-emerald-300 font-mono backdrop-blur-sm">
                                {locale === 'en' ? 'Compressed' : '압축'} {formatBytes(slot.compressionInfo.originalBytes)} → {formatBytes(slot.compressionInfo.compressedBytes)}
                                {slot.compressionInfo.savedPercent > 0 ? ` (-${slot.compressionInfo.savedPercent}%)` : ''}
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => removeSlotPhoto(slot.slotId)}
                              className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 hover:bg-black text-slate-200 hover:text-rose-300 border border-white/15 backdrop-blur-md transition"
                              title={t(locale, 'scanDeletePhoto')}
                              aria-label={t(locale, 'scanDeletePhoto')}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                            <div className="absolute bottom-2 right-2 flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveSlotTarget(slot.slotId);
                                  fileInputRef.current?.click();
                                }}
                                className="px-2 py-1 bg-black/80 hover:bg-black text-slate-200 text-[10px] rounded-md backdrop-blur-md border border-white/15 transition flex items-center gap-1"
                              >
                                <Upload className="w-3 h-3" /> {t(locale, 'scanReplacePhoto')}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveSlotTarget(slot.slotId);
                                  cameraInputRef.current?.click();
                                }}
                                className="px-2.5 py-1 bg-black/80 hover:bg-black text-slate-200 text-[10px] rounded-md backdrop-blur-md border border-white/15 transition flex items-center gap-1"
                              >
                                <Camera className="w-3 h-3" /> {t(locale, 'scanRetakePhoto')}
                              </button>
                            </div>
                          </div>
                          {slot.compressionInfo?.qualityWarning && (
                            <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-300 flex items-center gap-1.5">
                              <AlertTriangle className="w-3 h-3 text-amber-400/90 shrink-0" />
                              <span className="truncate">
                                {translateQualityWarning(locale, slot.compressionInfo.qualityWarning)}
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSlotTarget(slot.slotId);
                              cameraInputRef.current?.click();
                            }}
                            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition border ${
                              isPrimarySlot
                                ? 'bg-[#2F7A60] hover:bg-[#388D6F] text-white border-[#3D8B6E]/40'
                                : 'bg-[#1A232E] hover:bg-[#222E3C] text-slate-200 border-white/[0.1]'
                            }`}
                          >
                            <Camera className={`w-3.5 h-3.5 ${isPrimarySlot ? 'text-white' : 'text-slate-300'}`} /> {t(locale, 'scanTakePhoto')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSlotTarget(slot.slotId);
                              fileInputRef.current?.click();
                            }}
                            className="flex-1 py-1.5 px-3 bg-[#121820] hover:bg-[#1A232E] text-slate-300 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition border border-white/[0.08]"
                          >
                            <Upload className="w-3.5 h-3.5 text-slate-400" /> {t(locale, 'scanChooseGallery')}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Optional Habitat Context Tags */}
              <div className="flex flex-col gap-1.5 pt-1.5 border-t border-white/[0.06]">
                <div className="flex items-center justify-between gap-2 text-[11px] flex-wrap">
                  <span className="text-slate-400 font-medium">{t(locale, 'scanHabitatTitle')}</span>
                  <div className="flex items-center gap-2">
                    {lastIdentifiedTags && (
                      <button
                        type="button"
                        onClick={() => {
                          setCaptureGuideMode(lastIdentifiedTags.mode);
                          setSelectedHabitatTags([...lastIdentifiedTags.habitatTags]);
                          setSelectedSizeScale(lastIdentifiedTags.sizeScale || '크기 미지정');
                          setSelectedGrowthStage(lastIdentifiedTags.growthStage || '');
                          setSensoryScent(lastIdentifiedTags.scent || '');
                          setSensorySap(lastIdentifiedTags.sap || '');
                          setSensoryTexture(lastIdentifiedTags.texture || '');
                          if (
                            lastIdentifiedTags.scent ||
                            lastIdentifiedTags.sap ||
                            lastIdentifiedTags.texture
                          ) {
                            setSensoryOpen(true);
                          }
                          triggerSuccessHaptic();
                          showToast(
                            locale === 'en'
                              ? 'Loaded tags from previous scan.'
                              : '직전 판별의 현장 조건 태그를 불러왔습니다.'
                          );
                        }}
                        className="px-2 py-0.5 rounded-md bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 text-[10px] font-medium transition"
                      >
                        {t(locale, 'scanLoadPrevTags')}
                      </button>
                    )}
                    {selectedHabitatTags.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedHabitatTags([])}
                        className="text-slate-500 hover:text-slate-300 transition"
                      >
                        {t(locale, 'scanClearSelection')} ({selectedHabitatTags.length})
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {HABITAT_CONTEXT_TAGS.map((tag) => {
                    const isSelected = selectedHabitatTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() =>
                          setSelectedHabitatTags((prev) =>
                            prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
                          )
                        }
                        className={`text-[11px] px-2.5 py-1 rounded-lg border transition font-medium ${
                          isSelected
                            ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                            : 'bg-[#0F141B] hover:bg-[#1E2733] border-white/[0.08] text-slate-300'
                        }`}
                      >
                        {translateCaptureLabel(locale, tag)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Size Scale Reference Chips */}
              <div className="flex flex-col gap-1.5 pt-1.5 border-t border-white/[0.06]">
                <span className="text-[11px] text-slate-400 font-medium">{t(locale, 'scanScaleTitle')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {SIZE_SCALE_OPTIONS.map((scaleOption) => {
                    const isSelected = selectedSizeScale === scaleOption;
                    return (
                      <button
                        key={scaleOption}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedSizeScale(scaleOption)}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border transition font-medium ${
                          isSelected
                            ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                            : 'bg-[#0F141B] hover:bg-[#1E2733] border-white/[0.08] text-slate-300'
                        }`}
                      >
                        {translateCaptureLabel(locale, scaleOption)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Growth Stage (Maturity) Chips */}
              <div className="flex flex-col gap-1.5 pt-1.5 border-t border-white/[0.06]">
                <span className="text-[11px] text-slate-400 font-medium">{t(locale, 'scanGrowthTitle')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {GROWTH_STAGE_OPTIONS.map((stage) => {
                    const isSelected = selectedGrowthStage === stage;
                    return (
                      <button
                        key={stage}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedGrowthStage(isSelected ? '' : stage)}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border transition font-medium ${
                          isSelected
                            ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                            : 'bg-[#0F141B] hover:bg-[#1E2733] border-white/[0.08] text-slate-300'
                        }`}
                      >
                        {translateCaptureLabel(locale, stage)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Collapsible On-Site Sensory Input Chips (Scent / Sap / Texture) */}
              {(() => {
                const sensoryCount = [sensoryScent, sensorySap, sensoryTexture].filter(Boolean).length;
                return (
                  <div className="pt-1.5 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setSensoryOpen((prev) => !prev)}
                      aria-expanded={sensoryOpen}
                      className="w-full flex items-center justify-between text-[11px] text-slate-400 hover:text-slate-200 transition py-0.5"
                    >
                      <span className="font-medium flex items-center gap-1.5">
                        <span>{t(locale, 'scanSensoryTitle')}</span>
                        {sensoryCount > 0 && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 font-mono">
                            {sensoryCount}
                          </span>
                        )}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                          sensoryOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {sensoryOpen && (
                      <div className="mt-2 flex flex-col gap-2 bg-[#0F141B] border border-white/[0.06] rounded-xl p-2.5">
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] text-slate-400 font-medium">{t(locale, 'scanSensoryScent')}</span>
                          <div className="flex flex-wrap gap-1">
                            {SENSORY_SCENT_OPTIONS.map((opt) => {
                              const active = sensoryScent === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setSensoryScent(active ? '' : opt)}
                                  className={`text-[11px] px-2 py-0.5 rounded-md border transition font-medium ${
                                    active
                                      ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                                      : 'bg-[#161D26] hover:bg-[#1E2733] border-white/[0.08] text-slate-300'
                                  }`}
                                >
                                  {translateCaptureLabel(locale, opt)}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] text-slate-400 font-medium">{t(locale, 'scanSensorySap')}</span>
                          <div className="flex flex-wrap gap-1">
                            {SENSORY_SAP_OPTIONS.map((opt) => {
                              const active = sensorySap === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setSensorySap(active ? '' : opt)}
                                  className={`text-[11px] px-2 py-0.5 rounded-md border transition font-medium ${
                                    active
                                      ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                                      : 'bg-[#161D26] hover:bg-[#1E2733] border-white/[0.08] text-slate-300'
                                  }`}
                                >
                                  {translateCaptureLabel(locale, opt)}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] text-slate-400 font-medium">{t(locale, 'scanSensoryTexture')}</span>
                          <div className="flex flex-wrap gap-1">
                            {SENSORY_TEXTURE_OPTIONS.map((opt) => {
                              const active = sensoryTexture === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setSensoryTexture(active ? '' : opt)}
                                  className={`text-[11px] px-2 py-0.5 rounded-md border transition font-medium ${
                                    active
                                      ? 'bg-[#2F7A60] border-[#3D8B6E]/40 text-white'
                                      : 'bg-[#161D26] hover:bg-[#1E2733] border-white/[0.08] text-slate-300'
                                  }`}
                                >
                                  {translateCaptureLabel(locale, opt)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Status Indicator */}
              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1.5 border-t border-white/[0.06]">
                <span>
                  {t(locale, 'scanRegisteredPhotos')}{' '}
                  <strong className="text-slate-200 font-mono">
                    {uploadedCount}{locale === 'en' ? '' : '장'}
                  </strong>
                </span>
                <span className="text-slate-500">{t(locale, 'scanOnePhotoHint')}</span>
              </div>
            </div>

            {/* Analysis, Offline Save & Reset Action Buttons */}
            {(uploadedCount > 0 || photoResult !== null || photoError !== null) && !photoLoading && (
              <div className="flex flex-col gap-2">
                {uploadedCount > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={photoLoading}
                      onClick={() => handleIdentify()}
                      className="w-full py-3.5 bg-[#2F7A60] hover:bg-[#388D6F] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-2xl flex items-center justify-center gap-2 transition active:scale-[0.98]"
                    >
                      <Sparkles className="w-5 h-5 text-emerald-200" />
                      <span>
                        {locale === 'en'
                          ? `${t(locale, 'identifyBtn')} (${uploadedCount} photo${uploadedCount > 1 ? 's' : ''})`
                          : `AI 정밀 식별 시작 (${uploadedCount}장 종합 분석)`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSaveModalOpen(true)}
                      className="w-full py-3 bg-[#161D26] hover:bg-slate-800 border border-slate-700/80 text-amber-300 hover:text-amber-200 font-medium rounded-2xl flex items-center justify-center gap-2 transition shadow-md"
                    >
                      <Archive className="w-4 h-4 text-amber-400" />
                      <span>
                        {locale === 'en'
                          ? `${t(locale, 'saveDraftBtn')} (Offline Queue)`
                          : '오프라인 임시 저장 (산속 보관함)'}
                      </span>
                    </button>
                  </>
                )}

                {/* Reset / Start Over Button */}
                <button
                  type="button"
                  onClick={() => {
                    const hasAnySelection =
                      uploadedCount > 0 ||
                      selectedHabitatTags.length > 0 ||
                      selectedSizeScale !== '크기 미지정' ||
                      Boolean(selectedGrowthStage) ||
                      Boolean(sensoryScent || sensorySap || sensoryTexture);
                    if (
                      hasAnySelection &&
                      !window.confirm(t(locale, 'clearResetConfirm'))
                    ) {
                      return;
                    }
                    setPhotoSlots(INITIAL_SLOTS);
                    setCaptureGuideMode('greens');
                    setSelectedHabitatTags([]);
                    setSelectedSizeScale('크기 미지정');
                    setSelectedGrowthStage('');
                    setSensoryScent('');
                    setSensorySap('');
                    setSensoryTexture('');
                    try {
                      localStorage.removeItem(CAPTURE_TAGS_DRAFT_KEY);
                    } catch {
                      // ignore
                    }
                    setPhotoResult(null);
                    setPhotoError(null);
                    setPhotoErrorCode(null);
                    showToast(t(locale, 'clearResetDoneToast'));
                  }}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 border border-white/[0.08] text-slate-300 hover:text-white font-medium rounded-2xl flex items-center justify-center gap-1.5 transition text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t(locale, 'clearResetAllBtn')}</span>
                </button>
              </div>
            )}

            {/* Calm 3-Step Sequential Progress Indicator for Photo Tab */}
            {photoLoading && (
              <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">{photoLoadingStep}</span>
                  <span className="text-[11px] font-mono text-emerald-300/90">
                    {photoLoadingStage} / 3
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {[
                    { step: 1, label: t(locale, 'loadingStep1') },
                    { step: 2, label: t(locale, 'loadingStep2') },
                    { step: 3, label: t(locale, 'loadingStep3') },
                  ].map((item) => {
                    const isDone = photoLoadingStage > item.step;
                    const isActive = photoLoadingStage === item.step;
                    return (
                      <div
                        key={item.step}
                        className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between transition ${
                          isActive
                            ? 'bg-[#0F141B] border-[#3D8B6E]/35 text-slate-100 font-medium'
                            : isDone
                            ? 'bg-[#0F141B]/70 border-white/[0.06] text-emerald-300/90'
                            : 'bg-[#0F141B]/40 border-white/[0.04] text-slate-500'
                        }`}
                      >
                        <span>{item.label}</span>
                        {isDone && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        {isActive && (
                          <span className="text-[10px] font-mono text-emerald-300/90">
                            {t(locale, 'loadingInProgress')}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Error Banner for Photo Tab */}
            {photoError && (
              <div className="border-y border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-3 text-sm flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {photoErrorIsOffline ? (
                      <WifiOff className="w-4 h-4 text-[var(--safe-caution)] shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[var(--safe-toxic)] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                        {photoErrorIsOffline
                          ? t(locale, 'errOfflineTitle')
                          : photoErrorIsTimeout
                          ? t(locale, 'errTimeoutTitle')
                          : t(locale, 'errIdentifyFailed')}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                        {translateDynamicMessage(locale, photoError)}
                      </p>
                      {photoErrorCode && (
                        <p
                          className="text-[11px] text-[var(--text-secondary)] mt-1.5 pt-1.5 border-t border-[var(--border-hairline)] leading-snug"
                          style={{ fontWeight: 400 }}
                        >
                          {getAiErrorCauseText(locale, photoErrorCode)}
                        </p>
                      )}
                      {uploadedCount > 0 && (
                        <p className="text-[11px] tabular-nums text-[var(--text-secondary)] mt-1">
                          {locale === 'en'
                            ? `Your ${uploadedCount} photo${uploadedCount > 1 ? 's' : ''} and field tags are preserved.`
                            : `등록된 사진 ${uploadedCount}장과 현장 태그는 그대로 유지됩니다.`}
                        </p>
                      )}
                    </div>
                  </div>
                  {uploadedCount > 0 && photoErrorIsOffline && (
                    <button
                      type="button"
                      onClick={handleQuickSaveOfflineQueue}
                      className="px-2.5 py-1.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white btn-accent-solid text-[11px] inline-flex items-center gap-1 shrink-0 transition"
                    >
                      <Archive className="w-3.5 h-3.5 shrink-0" />
                      <span>{t(locale, 'saveToDraftsBtn')}</span>
                    </button>
                  )}
                </div>
                {uploadedCount > 0 && (
                  photoErrorIsOffline ? (
                    <div className="flex items-center justify-end gap-3 pt-1 border-t border-[var(--border-hairline)]">
                      <button
                        type="button"
                        onClick={() => {
                          setOfflineToxicTableOpen(true);
                          setActiveTab('toxic');
                        }}
                        className="text-xs text-[var(--accent)] hover:opacity-80 inline-flex items-center gap-1 transition"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{t(locale, 'viewOfflineToxicBtn')}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={photoLoading}
                        onClick={() => handleIdentify()}
                        className="py-2 px-3 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-white btn-accent-solid text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{t(locale, 'retryIdentifyBtn')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSaveModalOpen(true)}
                        className="py-2 px-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <Archive className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        <span>{t(locale, 'saveToDraftsBtn')}</span>
                      </button>
                    </div>
                  )
                )}
              </div>
            )}

            {/* Recent 5 Identifications Quick Re-open Chips (In-memory, lightweight) */}
            {recentPhotoChecks.length > 0 && !photoLoading && (
              <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl px-3.5 py-2.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400 font-medium flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>최근 판별 ({recentPhotoChecks.length})</span>
                  </span>
                  <span className="text-[10px] text-slate-500">탭하여 바로 다시 보기</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentPhotoChecks.map((entry) => {
                    const isCurrent = photoResult?.name === entry.name;
                    const dotColor =
                      entry.status === 'EDIBLE'
                        ? 'bg-[#3D8B6E]'
                        : entry.status === 'CAUTION'
                        ? 'bg-amber-400'
                        : 'bg-rose-400';
                    const timeStr = new Date(entry.timestamp).toLocaleTimeString('ko-KR', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    });
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => {
                          setPhotoResult(entry.result);
                          setPhotoError(null);
                          setPhotoErrorCode(null);
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition ${
                          isCurrent
                            ? 'bg-[#162620] border-[#3D8B6E]/40 text-emerald-200'
                            : 'bg-[#0F141B] hover:bg-[#1E2733] border-white/[0.08] text-slate-200'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                        <span className="truncate max-w-[110px]">{entry.name}</span>
                        <span className="text-[10px] text-slate-500 font-mono">{timeStr}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Photo Result View with Accordion & Additional Photo CTA */}
            {photoResult && !photoLoading && (() => {
              const qualityScores = photoSlots
                .map((s) => s.compressionInfo?.qualityScore)
                .filter((q): q is number => typeof q === 'number');
              const avgQuality =
                qualityScores.length > 0
                  ? Math.round(qualityScores.reduce((a, b) => a + b, 0) / qualityScores.length)
                  : null;
              return (
                <ResultCardView
                  resData={photoResult}
                  isSearchTab={false}
                  photoCount={uploadedCount}
                  avgPhotoQualityScore={avgQuality}
                  onCandidateClick={handleCandidateClick}
                  onRequestAdditionalPhoto={handleRequestAdditionalPhoto}
                  onShowToast={showToast}
                  isRecheckPinned={Boolean(
                    encyclopediaList.find((x) => x.name === photoResult.name)?.needsRecheck
                  )}
                  onToggleRecheck={() => handleToggleResultRecheck(photoResult.name)}
                  onOpenEmergencyGuide={() => setEmergencyModalOpen(true)}
                  onConservativeReidentify={
                    uploadedCount > 0
                      ? () => handleIdentify({ conservativeMode: true })
                      : undefined
                  }
                  onSaveToEncyclopedia={() => {
                    saveToEncyclopedia(photoResult);
                    refreshEncyclopedia();
                    triggerSuccessHaptic();
                    showToast(`"${photoResult.name}" 기록을 내 도감에 저장했습니다.`);
                  }}
                  previousResult={
                    recentPhotoChecks.length >= 2
                      ? recentPhotoChecks.find((r) => r.name !== photoResult.name)?.result ||
                        recentPhotoChecks[1]?.result ||
                        null
                      : null
                  }
                  primaryPhotoUrl={photoSlots.find((s) => s.previewUrl)?.previewUrl || null}
                  fieldAction={
                    encyclopediaList.find((x) => x.name === photoResult.name)?.fieldAction
                  }
                  onChangeFieldAction={(action) =>
                    handleChangeResultFieldAction(photoResult.name, action)
                  }
                  onOpenOfflineToxicRef={handleOpenOfflineToxicReference}
                  isChannelConnected={companionChannelConnected}
                  onSendToChannel={handleSendResultToCompanionChannel}
                  locale={locale}
                  onUpdateResult={(updated) => {
                    setPhotoResult(updated);
                    saveToEncyclopedia(updated);
                    refreshEncyclopedia();
                  }}
                />
              );
            })()}
          </div>
        )}

        {/* Tab 2: 통합 검색 */}
        {activeTab === 'search' && (
          <div className="flex flex-col gap-4 animate-fadeIn">
            {/* Search Box */}
            <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-4 shadow-lg flex flex-col gap-3">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-emerald-400" /> {t(locale, 'searchPageHeading')}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  placeholder={
                    isSearchListening
                      ? locale === 'en'
                        ? 'Listening... Speak a plant or mushroom name.'
                        : '음성을 듣고 있습니다. 산나물이나 버섯 이름을 말씀해 주세요.'
                      : t(locale, 'searchPlaceholder')
                  }
                  className="flex-1 bg-[#0F141B] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60 transition"
                />
                <button
                  type="button"
                  onClick={handleToggleSearchVoice}
                  className={`px-2.5 py-2.5 rounded-xl font-medium text-xs border transition flex items-center gap-1 shrink-0 ${
                    isSearchListening
                      ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                      : 'bg-[#0F141B] hover:bg-[#1C2430] border-white/[0.1] text-slate-200'
                  }`}
                  title="한국어 음성으로 검색하기"
                >
                  {isSearchListening ? (
                    <>
                      <MicOff className="w-4 h-4" />
                      <span>{t(locale, 'scanStopBtn')}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4 text-emerald-400/90" />
                      <span>{t(locale, 'scanVoiceBtn')}</span>
                    </>
                  )}
                </button>
                <button
                  onClick={() => handleSearch()}
                  className="px-3.5 py-2.5 bg-[#2F7A60] hover:bg-[#388D6F] text-white rounded-xl font-medium text-sm transition flex items-center gap-1 shrink-0"
                >
                  <Search className="w-4 h-4" /> {t(locale, 'searchBtn')}
                </button>
              </div>

              {searchSttNotice && (
                <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
                  {searchSttNotice}
                </div>
              )}

              {/* Constellation Phase 5: 1-Line Smart Filter Chips & Instant Offline Chosung Matches */}
              <div className="flex flex-col gap-2 pt-1 border-t border-[var(--border-hairline)]">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(
                    [
                      { id: 'all', label: t(locale, 'filterChipAll') },
                      { id: 'EDIBLE', label: t(locale, 'filterChipEdible') },
                      { id: 'CAUTION', label: t(locale, 'filterChipCaution') },
                      { id: 'TOXIC', label: t(locale, 'filterChipToxic') },
                      { id: 'mine', label: t(locale, 'filterChipMine') },
                    ] as const
                  ).map((chip) => {
                    const active = searchLocalFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSearchLocalFilter(chip.id)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] whitespace-nowrap transition ${
                          active
                            ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-inset)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                        style={{ fontWeight: active ? 500 : 400 }}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                {(searchLocalFilter !== 'all' || searchQuery.trim().length > 0) &&
                  (() => {
                    const userList = getUserSpeciesDb();
                    const fieldNotesList = getAllFieldNotes();
                    const noteKeys = new Set(fieldNotesList.map((n) => n.speciesKey));

                    type CombinedItem = {
                      id: string;
                      nameKo: string;
                      nameEn: string;
                      scientificName: string;
                      safetyLevel: 'EDIBLE' | 'CAUTION' | 'TOXIC';
                      isMine: boolean;
                      queryTerm: string;
                    };

                    const seen = new Set<string>();
                    const combined: CombinedItem[] = [];

                    for (const u of userList) {
                      const k = (u.scientificName || u.nameKo || u.nameEn).toLowerCase();
                      if (!k || seen.has(k)) continue;
                      seen.add(k);
                      combined.push({
                        id: u.id,
                        nameKo: u.nameKo,
                        nameEn: u.nameEn,
                        scientificName: u.scientificName,
                        safetyLevel: u.safetyLevel,
                        isMine: true,
                        queryTerm: locale === 'en' ? u.nameEn || u.scientificName : u.nameKo || u.nameEn,
                      });
                    }

                    for (const s of LOCAL_SPECIES_DB) {
                      const k = (s.scientificName || s.nameKo).toLowerCase();
                      if (seen.has(k)) continue;
                      seen.add(k);
                      const hasNote =
                        noteKeys.has(`sci:${s.scientificName.toLowerCase().replace(/[^a-z0-9가-힣]/g, '')}`) ||
                        noteKeys.has(`name:${s.nameKo.toLowerCase().replace(/[^a-z0-9가-힣]/g, '')}`);
                      combined.push({
                        id: s.id,
                        nameKo: s.nameKo,
                        nameEn: s.nameEn,
                        scientificName: s.scientificName,
                        safetyLevel: s.safetyLevel,
                        isMine: hasNote,
                        queryTerm: locale === 'en' ? s.nameEn || s.scientificName : s.nameKo,
                      });
                    }

                    // Offline public plants DB (public/plants_db.json) — capped to keep typing smooth
                    if (searchLocalFilter !== 'mine') {
                      let publicAdded = 0;
                      const hasQuery = searchQuery.trim().length > 0;
                      for (const p of getOfflinePlantEntriesForList()) {
                        if (publicAdded >= 30) break;
                        const sci = p.scientificName || '';
                        const nameKo = p.nameKo || sci;
                        const k = (sci || nameKo).toLowerCase();
                        if (!k || seen.has(k)) continue;
                        const level = p.safetyLevel || 'CAUTION';
                        if (searchLocalFilter !== 'all' && level !== searchLocalFilter) continue;
                        if (
                          hasQuery &&
                          !matchesSmartKoreanQuery(searchQuery, [nameKo, p.nameEn, sci, ...(p.aliases || [])])
                        ) {
                          continue;
                        }
                        seen.add(k);
                        publicAdded += 1;
                        combined.push({
                          id: p.id,
                          nameKo,
                          nameEn: p.nameEn || sci,
                          scientificName: sci,
                          safetyLevel: level,
                          isMine: false,
                          queryTerm: locale === 'en' ? sci || nameKo : nameKo,
                        });
                      }
                    }

                    const matched = combined
                      .filter((item) => {
                        if (searchLocalFilter === 'mine' && !item.isMine) return false;
                        if (
                          searchLocalFilter !== 'all' &&
                          searchLocalFilter !== 'mine' &&
                          item.safetyLevel !== searchLocalFilter
                        ) {
                          return false;
                        }
                        return matchesSmartKoreanQuery(searchQuery, [
                          item.nameKo,
                          item.nameEn,
                          item.scientificName,
                        ]);
                      })
                      .slice(0, 12);

                    if (matched.length === 0) {
                      return (
                        <p className="text-[11px] text-[var(--text-secondary)] py-1" style={{ fontWeight: 400 }}>
                          {t(locale, 'smartFilterEmpty')}
                        </p>
                      );
                    }

                    return (
                      <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-md bg-[var(--bg-canvas)] max-h-52 overflow-y-auto">
                        {matched.map((item) => {
                          const displayName =
                            locale === 'en' ? item.nameEn || item.scientificName : item.nameKo;
                          const badgeColor =
                            item.safetyLevel === 'TOXIC'
                              ? 'text-[var(--safe-toxic)]'
                              : item.safetyLevel === 'CAUTION'
                              ? 'text-[var(--safe-caution)]'
                              : 'text-[var(--accent)]';
                          const badgeLabel =
                            item.safetyLevel === 'TOXIC'
                              ? t(locale, 'filterChipToxic')
                              : item.safetyLevel === 'CAUTION'
                              ? t(locale, 'filterChipCaution')
                              : t(locale, 'filterChipEdible');
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSearch(item.queryTerm)}
                              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
                            >
                              <div className="min-w-0">
                                <p className="text-xs text-[var(--text-primary)] truncate" style={{ fontWeight: 500 }}>
                                  {displayName}
                                </p>
                                {item.scientificName && (
                                  <p className="text-[11px] italic text-[var(--text-secondary)] truncate" style={{ fontWeight: 400 }}>
                                    {item.scientificName}
                                  </p>
                                )}
                              </div>
                              <span className={`text-[11px] shrink-0 ${badgeColor}`} style={{ fontWeight: 500 }}>
                                {badgeLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
              </div>

              {/* Recent Searches Local Chips (Max 8, Offline Ready) */}
              {recentSearches.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-0.5">
                  <span className="text-[11px] text-slate-400 font-medium">
                    {t(locale, 'searchRecentTitle')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <div
                        key={term}
                        className="inline-flex items-center rounded-lg bg-[#0F141B] border border-white/[0.08] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => handleSearch(term)}
                          className="pl-2.5 pr-1.5 py-1 text-[11px] text-slate-200 hover:bg-[#1E2733] transition truncate max-w-[160px]"
                        >
                          {term}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRecentSearches((prev) => {
                              const next = prev.filter((item) => item !== term);
                              saveRecentSearches(next);
                              return next;
                            });
                          }}
                          className="px-1.5 py-1 text-slate-500 hover:text-slate-200 hover:bg-[#1E2733] transition"
                          title={`"${term}" 삭제`}
                          aria-label={`${term} 최근 검색어 삭제`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Monthly Quick-Explore Chips */}
              {(() => {
                const currentMonth = new Date().getMonth() + 1;
                const monthlyChips = MONTHLY_QUICK_EXPLORE[currentMonth] || MONTHLY_QUICK_EXPLORE[4];
                return (
                  <div className="flex flex-col gap-1.5 pt-0.5">
                    <span className="text-[11px] text-slate-400 font-medium">
                      {formatMonthlyQuickPicksTitle(locale, currentMonth)}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {monthlyChips.map((chip) => {
                        const displayLabel = translateSearchChip(locale, chip.label);
                        return (
                          <button
                            key={chip.label}
                            type="button"
                            onClick={() =>
                              handleSearch(locale === 'en' ? displayLabel : chip.query)
                            }
                            className={`text-[11px] px-2.5 py-1 rounded-lg border transition font-medium ${
                              chip.caution
                                ? 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-400/25 text-amber-300'
                                : 'bg-[#0F141B] hover:bg-[#1E2733] border-white/[0.08] text-slate-200'
                            }`}
                          >
                            {displayLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Popular Search Chips */}
              <div className="flex flex-col gap-1.5 pt-1">
                <span className="text-[11px] text-slate-400 font-medium">
                  {t(locale, 'searchPopularTitle')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {POPULAR_SEARCHES.map((term) => {
                    const displayTerm = translateSearchChip(locale, term);
                    return (
                      <button
                        key={term}
                        onClick={() => handleSearch(displayTerm)}
                        className="text-xs bg-[#0F141B] hover:bg-slate-800 text-slate-300 px-3 py-1.5 rounded-lg border border-white/[0.08] transition flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3 text-emerald-400" /> {displayTerm}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Loading Indicator for Search Tab */}
            {searchLoading && (
              <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-8 flex flex-col items-center justify-center gap-4 text-center my-4 shadow-xl">
                <div className="relative">
                  <div className="w-12 h-12 rounded-full border-2 border-emerald-500/20 border-t-emerald-500 animate-spin"></div>
                  <Search className="w-5 h-5 text-emerald-400 absolute inset-0 m-auto animate-pulse" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-200">{searchLoadingStep}</p>
                  <p className="text-xs text-slate-400 mt-1">{t(locale, 'searchLoadingSub')}</p>
                </div>
              </div>
            )}

            {/* Error Banner for Search Tab */}
            {searchError && (
              <div className="border-y border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-3 text-sm flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[var(--safe-toxic)] shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                    {t(locale, 'searchErrorHeading')}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    {translateDynamicMessage(locale, searchError)}
                  </p>
                  {searchErrorCode && (
                    <p
                      className="text-[11px] text-[var(--text-secondary)] mt-1.5 pt-1.5 border-t border-[var(--border-hairline)] leading-snug"
                      style={{ fontWeight: 400 }}
                    >
                      {getAiErrorCauseText(locale, searchErrorCode)}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Search Result View with Accordion */}
            {searchResult && !searchLoading && (
              <ResultCardView
                resData={searchResult}
                isSearchTab={true}
                isCachedResult={searchFromCache}
                isOfflineFallback={searchFromOfflineFallback}
                onForceRefreshSearch={() => {
                  const targetQuery = lastSearchedQuery || searchQuery || searchResult.name;
                  if (targetQuery) {
                    handleSearch(targetQuery, { bypassCache: true });
                  }
                }}
                onRequestDeepAiSearch={() => {
                  const targetQuery = lastSearchedQuery || searchQuery || searchResult.name;
                  if (targetQuery) {
                    handleSearch(targetQuery, { bypassCache: true, forceAi: true });
                  }
                }}
                onCandidateClick={handleCandidateClick}
                onRequestAdditionalPhoto={handleRequestAdditionalPhoto}
                onShowToast={showToast}
                isRecheckPinned={Boolean(
                  encyclopediaList.find((x) => x.name === searchResult.name)?.needsRecheck
                )}
                onToggleRecheck={() => handleToggleResultRecheck(searchResult.name)}
                onOpenEmergencyGuide={() => setEmergencyModalOpen(true)}
                onSaveToEncyclopedia={() => {
                  saveToEncyclopedia(searchResult);
                  refreshEncyclopedia();
                  triggerSuccessHaptic();
                  showToast(`"${searchResult.name}" 기록을 내 도감에 저장했습니다.`);
                }}
                fieldAction={
                  encyclopediaList.find((x) => x.name === searchResult.name)?.fieldAction
                }
                onChangeFieldAction={(action) =>
                  handleChangeResultFieldAction(searchResult.name, action)
                }
                onOpenOfflineToxicRef={handleOpenOfflineToxicReference}
                isChannelConnected={companionChannelConnected}
                onSendToChannel={handleSendResultToCompanionChannel}
                locale={locale}
                onUpdateResult={(updated) => {
                  setSearchResult(updated);
                  saveToEncyclopedia(updated);
                  refreshEncyclopedia();
                }}
              />
            )}

            {/* Offline Built-in Toxic Lookalike Quick Reference Table */}
            <div
              ref={offlineToxicTableRef}
              className="bg-[#161D26] border border-white/[0.08] rounded-2xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOfflineToxicTableOpen((prev) => !prev)}
                aria-expanded={offlineToxicTableOpen}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-white/[0.04] transition"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert className="w-4 h-4 text-rose-400/90 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-slate-100 block">
                      {t(locale, 'searchOfflineGuideTitle')}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {t(locale, 'searchOfflineGuideSub')}
                    </span>
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                    offlineToxicTableOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {offlineToxicTableOpen && (() => {
                const kw = offlineToxicFilter.trim();
                const kwLower = kw.toLowerCase();
                const filteredPairs = kwLower
                  ? OFFLINE_TOXIC_REFERENCE_PAIRS.filter((p) =>
                      `${p.toxicName} ${p.edibleLookalike} ${p.keyDistinction} ${p.category} ${p.nameEn} ${p.lookalikeEn} ${p.distinguishEn} ${p.categoryEn}`
                        .toLowerCase()
                        .includes(kwLower)
                    )
                  : OFFLINE_TOXIC_REFERENCE_PAIRS;

                const renderHighlight = (text: string) => {
                  if (!kw) return text;
                  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
                  return parts.map((part, idx) =>
                    part.toLowerCase() === kwLower ? (
                      <mark
                        key={idx}
                        className="bg-amber-500/20 text-amber-200 rounded px-0.5 font-semibold"
                      >
                        {part}
                      </mark>
                    ) : (
                      <React.Fragment key={idx}>{part}</React.Fragment>
                    )
                  );
                };

                return (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-white/[0.06] flex flex-col gap-2">
                    <div className="relative flex items-center">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={offlineToxicFilter}
                        onChange={(e) => setOfflineToxicFilter(e.target.value)}
                        placeholder={
                          locale === 'en'
                            ? 'Filter keywords (e.g., hellebore, leek, stem)'
                            : '키워드 필터 (예: 곰취, 박새, 줄기, 붉은)'
                        }
                        className="w-full bg-[#0F141B] border border-white/[0.08] rounded-xl pl-8 pr-8 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#3D8B6E]/50 transition"
                      />
                      {offlineToxicFilter && (
                        <button
                          type="button"
                          onClick={() => setOfflineToxicFilter('')}
                          className="absolute right-2 p-1 text-slate-400 hover:text-slate-200 transition"
                          title={locale === 'en' ? 'Clear filter' : '필터 지우기'}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 px-0.5">
                      <span className="font-mono">
                        {locale === 'en' ? (
                          <>
                            Showing <strong className="text-slate-200">{filteredPairs.length}</strong> / {OFFLINE_TOXIC_REFERENCE_PAIRS.length}
                          </>
                        ) : (
                          <>
                            표시 <strong className="text-slate-200">{filteredPairs.length}건</strong> / 전체 {OFFLINE_TOXIC_REFERENCE_PAIRS.length}건
                          </>
                        )}
                      </span>
                      {kw && (
                        <button
                          type="button"
                          onClick={() => setOfflineToxicFilter('')}
                          className="text-slate-400 hover:text-slate-200 transition"
                        >
                          {locale === 'en' ? 'Clear' : '검색어 지우기'}
                        </button>
                      )}
                    </div>

                    {filteredPairs.length === 0 ? (
                      <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl py-4 px-3 flex flex-col items-center gap-2 text-center">
                        <p className="text-[11px] text-slate-400">
                          {locale === 'en'
                            ? `No offline look-alike matches "${kw}".`
                            : `"${kw}"와 일치하는 오프라인 대조 항목이 없습니다.`}
                        </p>
                        <button
                          type="button"
                          onClick={() => setOfflineToxicFilter('')}
                          className="px-2.5 py-1 rounded-lg bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.08] text-slate-200 text-[11px] font-medium transition"
                        >
                          {locale === 'en' ? 'Clear' : '검색어 지우기'}
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {filteredPairs.map((pair) => (
                          <div
                            key={pair.toxicName}
                            className="bg-[#0F141B] border border-white/[0.06] rounded-xl px-3 py-2 flex flex-col gap-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                <span className="font-semibold text-rose-300">
                                  {renderHighlight(locale === 'en' ? pair.nameEn : pair.toxicName)}
                                </span>
                                <span className="text-[10px] text-slate-500">↔</span>
                                <span className="font-medium text-emerald-300/90">
                                  {renderHighlight(locale === 'en' ? pair.lookalikeEn : pair.edibleLookalike)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSearch(
                                    locale === 'en'
                                      ? `${pair.nameEn} vs ${pair.lookalikeEn} distinction`
                                      : `${pair.toxicName} ${pair.edibleLookalike} 구별`
                                  )
                                }
                                className="text-[10px] px-2 py-0.5 rounded-md bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 shrink-0 transition"
                              >
                                {locale === 'en' ? 'Search' : '검색'}
                              </button>
                            </div>
                            <p className="text-[11px] text-slate-300 leading-snug">
                              {renderHighlight(locale === 'en' ? pair.distinguishEn : pair.keyDistinction)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* Tab 3: 산속 오프라인 임시 저장 큐(Queue) */}
        {activeTab === 'queue' && (
          <div className="flex flex-col gap-4 animate-fadeIn">
            {/* Queue Control Bar */}
            <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-4 shadow-lg flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Archive className="w-4 h-4 text-amber-400" />
                    산속 오프라인 보관함
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-amber-300 font-mono">
                      {offlineQueue.length}건
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    산행 중 통신이 안 될 때 촬영해두고, 하산 시 일괄 분석하세요.
                  </p>
                </div>

                {offlineQueue.length > 0 && (
                  <button
                    onClick={handleClearAllQueue}
                    className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs transition flex items-center gap-1"
                    title="전체 비우기"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 전체 삭제
                  </button>
                )}
              </div>

              {/* Batch Analyze CTA */}
              {offlineQueue.length > 0 && (
                <button
                  type="button"
                  onClick={handleBatchAnalyzeQueue}
                  disabled={batchAnalyzing || !isOnline}
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition ${
                    batchAnalyzing
                      ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                      : !isOnline
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-[#2F7A60] hover:bg-[#388D6F] text-white'
                  }`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${batchAnalyzing ? 'animate-spin' : ''}`} />
                  <span>
                    {!isOnline
                      ? '오프라인 (인터넷 연결 시 일괄 분석 가능)'
                      : batchAnalyzing
                      ? `일괄 분석 진행 중... (${batchProgress?.current}/${batchProgress?.total})`
                      : '미분석 항목 전체 일괄 분석'}
                  </span>
                </button>
              )}
            </div>

            {/* Queue Item List */}
            {offlineQueue.length === 0 ? (
              <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-800/80 flex items-center justify-center text-slate-500">
                  <Archive className="w-6 h-6 text-slate-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-300">보관함이 비어 있습니다.</p>
                  <p className="text-xs text-slate-500 mt-1">
                    산행 중 통신이 불안정하거나 나중에 분석할 사진을 [다각도 촬영] 탭에서 [오프라인 임시 저장]해보세요.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('photo')}
                  className="mt-2 px-4 py-2 bg-[#2F7A60] hover:bg-[#388D6F] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <Camera className="w-3.5 h-3.5" /> 사진 찍으러 가기
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {offlineQueue.map((item) => (
                  <div
                    key={item.id}
                    className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-4 shadow-lg flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white truncate max-w-[200px]">
                            {item.memo}
                          </span>
                          {item.analyzed ? (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> 분석 완료
                            </span>
                          ) : (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                              미분석
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {new Date(item.timestamp).toLocaleString('ko-KR')} · 사진 {item.images.length}장
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteQueueItem(item.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-400 transition"
                        title="삭제"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Image Thumbnails */}
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {item.images.map((img, idx) => (
                        <div
                          key={idx}
                          onClick={() =>
                            setLightboxImage({
                              src: `data:${img.mimeType};base64,${img.data}`,
                              alt: img.label,
                              caption: img.label,
                              badge: `${img.slotId}번 촬영`,
                            })
                          }
                          title="클릭하여 크게 보기"
                          className="relative w-20 h-20 rounded-lg overflow-hidden bg-[#1e222a] border border-slate-700/60 shrink-0 flex items-center justify-center p-0.5 cursor-zoom-in"
                        >
                          <img
                            src={`data:${img.mimeType};base64,${img.data}`}
                            alt={img.label}
                            className="w-full h-full object-contain rounded"
                          />
                          <span className="absolute bottom-1 left-1 bg-black/70 px-1 py-0.2 rounded text-[9px] text-slate-300">
                            {img.slotId}번
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Analyzed summary banner if available */}
                    {item.analyzed && item.result && (
                      <div className="bg-[#0F141B] p-2.5 rounded-xl border border-white/[0.08] text-xs flex items-center justify-between">
                        <div>
                          <span className="font-bold text-white">{item.result.name}</span>
                          <span className="text-[11px] text-emerald-400 ml-2">
                            일치도 {item.result.confidence}%
                          </span>
                        </div>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                            item.result.status === 'EDIBLE'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : item.result.status === 'CAUTION'
                              ? 'bg-amber-500/20 text-amber-400'
                              : 'bg-rose-500/20 text-rose-400'
                          }`}
                        >
                          {item.result.status}
                        </span>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleLoadQueueItemToCapture(item)}
                        className="py-2.5 px-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.1] text-slate-200 font-medium text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <Camera className="w-3.5 h-3.5 text-emerald-400/90 shrink-0" />
                        <span>촬영 화면으로 불러오기</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAnalyzeQueueItem(item)}
                        className="py-2.5 px-2.5 rounded-xl bg-[#2F7A60] hover:bg-[#388D6F] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
                        <span>{item.analyzed ? '결과 보기' : '지금 AI 분석'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: 내 도감 (My Encyclopedia Logbook - Lazy Loaded) */}
        {activeTab === 'encyclopedia' && (
          <Suspense
            fallback={
              <div className="bg-[#161D26] border border-white/[0.08] rounded-2xl p-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                <span>내 도감을 불러오는 중...</span>
              </div>
            }
          >
            <LazyEncyclopediaTab
              locale={locale}
              encyclopediaList={encyclopediaList}
              lastBackupAt={lastBackupAt}
              backupReminderDays={backupReminderDays}
              monthFilter={encyclopediaMonthFilter}
              onChangeMonthFilter={setEncyclopediaMonthFilter}
              memoDrafts={memoDrafts}
              onChangeMemoDraft={(itemId, value) =>
                setMemoDrafts((prev) => ({ ...prev, [itemId]: value }))
              }
              onSaveMemo={handleSaveEncyclopediaMemo}
              onToggleRecheck={handleToggleEncyclopediaRecheck}
              onClearAllRecheck={handleClearAllEncyclopediaRecheck}
              onChangeFieldAction={handleChangeEncyclopediaFieldAction}
              onDeleteItem={handleDeleteEncyclopediaItem}
              onClearAll={handleClearAllEncyclopedia}
              onExport={handleExportEncyclopedia}
              onExportLight={handleExportLightEncyclopedia}
              onExportCsv={handleExportCsvEncyclopedia}
              onImportFile={handleImportEncyclopediaFile}
              onCopyFieldLog={async () => {
                if (encyclopediaList.length === 0) return;
                const statusLabelMap: Record<EncyclopediaItem['status'], string> = {
                  EDIBLE: '식용',
                  CAUTION: '주의',
                  TOXIC: '독성',
                };
                const lines = encyclopediaList.map((item) => {
                  const dateStr = getDateKeyFromTimestamp(item.timestamp);
                  const grade = statusLabelMap[item.status] || item.status;
                  const habitats =
                    Array.isArray(item.habitatTags) && item.habitatTags.length > 0
                      ? item.habitatTags.join(', ')
                      : Array.isArray(item.fullData?.habitat_tags) && item.fullData.habitat_tags.length > 0
                      ? item.fullData.habitat_tags.join(', ')
                      : '-';
                  const rawMemo =
                    memoDrafts[item.id] !== undefined
                      ? memoDrafts[item.id].trim()
                      : (item.fieldMemo || item.fullData?.field_memo || '').trim();
                  const memoOneLine = rawMemo ? rawMemo.replace(/\s+/g, ' ') : '-';
                  return `${dateStr} | ${item.name} | ${grade} | ${habitats} | ${memoOneLine}`;
                });
                const text = `[산야채 AI 산행 일지 · 총 ${encyclopediaList.length}건]\n날짜 | 이름 | 안전 등급 | 자생 환경 | 현장 메모\n${lines.join('\n')}`;
                try {
                  if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(text);
                  } else {
                    const ta = document.createElement('textarea');
                    ta.value = text;
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    document.body.appendChild(ta);
                    ta.focus();
                    ta.select();
                    document.execCommand('copy');
                    document.body.removeChild(ta);
                  }
                  triggerSuccessHaptic();
                  showToast('산행 일지 텍스트가 클립보드에 복사되었습니다.');
                } catch {
                  showToast('클립보드 복사에 실패했습니다. 브라우저 권한을 확인해 주세요.');
                }
              }}
              onOpenItem={(item, savedMemo) => {
                setPhotoResult({
                  ...item.fullData,
                  field_memo: savedMemo || undefined,
                });
                setActiveTab('photo');
              }}
              onStartIdentify={() => setActiveTab('photo')}
            />
          </Suspense>
        )}

        {/* Tab 5: 독초 대조 (Built-in Offline Toxic Reference Table) */}
        {activeTab === 'toxic' && (
          <Suspense
            fallback={
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                <RefreshCw className="w-4 h-4 animate-spin text-[var(--accent)]" />
                <span>독초 대조표를 불러오는 중...</span>
              </div>
            }
          >
            <LazyToxicReferenceTab
              locale={locale}
              filterKeyword={offlineToxicFilter}
              onChangeFilterKeyword={setOfflineToxicFilter}
              onSearchComparison={(query) => {
                setActiveTab('search');
                handleSearch(query);
              }}
            />
          </Suspense>
        )}

        {/* Tab 6: 안전 통계 (KPI Summary, 1·2·3 Podium, Pure SVG Donut & Monthly Trend) */}
        {activeTab === 'stats' && (
          <Suspense
            fallback={
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                <RefreshCw className="w-4 h-4 animate-spin text-[var(--accent)]" />
                <span>안전 통계를 불러오는 중...</span>
              </div>
            }
          >
            <LazySafetyStatsTab
              locale={locale}
              encyclopediaList={encyclopediaList}
              todayPhotoCount={todayPhotoCount}
              pendingQueueCount={offlineQueue.filter((i) => !i.analyzed).length}
              onOpenQueue={() => setActiveTab('queue')}
              onOpenEncyclopedia={() => {
                setEncyclopediaMonthFilter(null);
                setActiveTab('encyclopedia');
              }}
              onSelectMonth={(month) => {
                setEncyclopediaMonthFilter(month);
                setActiveTab('encyclopedia');
                showToast(`내 도감에서 ${month}월 기록만 필터링했습니다.`);
              }}
              onStartIdentify={() => setActiveTab('photo')}
            />
          </Suspense>
        )}
      </main>

      {/* Bottom Arch-Shaped Dock Navigation with Center Circular + Primary Action */}
      <nav
        aria-label="하단 주요 메뉴"
        className="fixed bottom-0 inset-x-0 z-40 pointer-events-none"
      >
        <div className="max-w-md mx-auto relative pointer-events-auto">
          {/* Subtle SVG Arch Crest */}
          <svg
            viewBox="0 0 390 22"
            preserveAspectRatio="none"
            className="w-full h-[22px] block -mb-px"
            aria-hidden="true"
          >
            <path
              d="M 0 22 L 0 20 Q 150 20 165 8 Q 195 -10 225 8 Q 240 20 390 20 L 390 22 Z"
              fill="var(--bg-canvas)"
            />
            <path
              d="M 0 20 Q 150 20 165 8 Q 195 -10 225 8 Q 240 20 390 20"
              fill="none"
              stroke="var(--border-hairline)"
              strokeWidth="1"
            />
          </svg>

          {/* Center Floating + Button (52px >= 44px, #1699B8) */}
          <button
            type="button"
            onClick={() => {
              triggerTapHaptic();
              setActiveTab('photo');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label={t(locale, 'newIdentifyAria')}
            title={t(locale, 'newIdentifyAria')}
            className="absolute left-1/2 -translate-x-1/2 -top-2.5 w-[52px] h-[52px] min-w-[48px] min-h-[48px] rounded-full bg-[#1699B8] hover:bg-[#12809A] active:scale-95 text-white btn-accent-solid flex items-center justify-center border-4 border-[var(--bg-canvas)] transition z-10"
          >
            <Plus className="w-6 h-6" strokeWidth={2} />
          </button>

          {/* 4 Balanced Tabs: [통합 검색 · 내 도감] | + | [독초 대조 · 안전 통계] */}
          <div className="bg-[var(--bg-canvas)] grid grid-cols-5 items-center pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] px-1">
            <button
              type="button"
              onClick={() => {
                triggerTapHaptic();
                setActiveTab('search');
              }}
              className={`min-h-[48px] min-w-[44px] w-full flex flex-col items-center justify-center gap-1 px-0.5 text-[11px] transition ${
                activeTab === 'search'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Search className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
              <span className="truncate">{t(locale, 'tabSearch')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerTapHaptic();
                setActiveTab('encyclopedia');
              }}
              className={`relative min-h-[48px] min-w-[44px] w-full flex flex-col items-center justify-center gap-1 px-0.5 text-[11px] transition ${
                activeTab === 'encyclopedia'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BookOpen className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
              <span className="truncate">{t(locale, 'tabArchive')}</span>
              {encyclopediaList.length > 0 && (
                <span className="absolute top-1.5 right-2 text-[9px] tabular-nums text-[var(--accent)]">
                  {encyclopediaList.length}
                </span>
              )}
            </button>

            {/* Center Spacer under + CTA */}
            <button
              type="button"
              onClick={() => {
                triggerTapHaptic();
                setActiveTab('photo');
              }}
              className={`min-h-[48px] min-w-[44px] w-full flex flex-col items-center justify-end pb-1 text-[10px] transition ${
                activeTab === 'photo'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <span>{t(locale, 'tabCapture')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerTapHaptic();
                setActiveTab('toxic');
              }}
              className={`min-h-[48px] min-w-[44px] w-full flex flex-col items-center justify-center gap-1 px-0.5 text-[11px] transition ${
                activeTab === 'toxic'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ShieldAlert className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
              <span className="truncate">{t(locale, 'tabToxic')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerTapHaptic();
                setActiveTab('stats');
              }}
              className={`relative min-h-[48px] min-w-[44px] w-full flex flex-col items-center justify-center gap-1 px-0.5 text-[11px] transition ${
                activeTab === 'stats'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BarChart3 className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
              <span className="truncate">{t(locale, 'tabStats')}</span>
              {offlineQueue.filter((i) => !i.analyzed).length > 0 && (
                <span className="absolute top-1.5 right-2.5 w-1.5 h-1.5 rounded-full bg-[var(--safe-caution)]" />
              )}
            </button>
          </div>
        </div>
      </nav>

      {/* Encyclopedia Backup Import Verification & Merge/Replace Modal */}
      {importPreviewModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setImportPreviewModal(null)}
        >
          <div
            className="w-full max-w-sm bg-[#161D26] border border-white/[0.1] rounded-2xl p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#0F141B] border border-white/[0.08] text-emerald-400/90 flex items-center justify-center shrink-0">
                  <FileUp className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-100">도감 백업 복원 확인</h3>
                  <p className="text-[11px] text-slate-400 truncate max-w-[210px]">
                    {importPreviewModal.fileName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImportPreviewModal(null)}
                className="p-1.5 rounded-lg bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 transition"
                title="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl p-3 flex flex-col gap-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">검증된 유효 기록</span>
                <span className="font-mono font-semibold text-slate-100">
                  {importPreviewModal.validItems.length}건
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">신규 추가 예정 (중복 제외)</span>
                <span className="font-mono font-semibold text-emerald-300/90">
                  +{importPreviewModal.newUniqueCount}건
                </span>
              </div>
              {(importPreviewModal.duplicateCount > 0 || importPreviewModal.invalidCount > 0) && (
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-white/[0.06]">
                  <span className="text-slate-500">중복 / 형식 제외</span>
                  <span className="font-mono text-slate-400">
                    중복 {importPreviewModal.duplicateCount}건 · 제외 {importPreviewModal.invalidCount}건
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleConfirmImportMerge}
                className="w-full py-2.5 px-3 rounded-xl bg-[#2F7A60] hover:bg-[#388D6F] text-white font-semibold text-xs transition"
              >
                중복 제외하고 병합 (+{importPreviewModal.newUniqueCount}건)
              </button>
              <button
                type="button"
                onClick={handleConfirmImportReplace}
                className="w-full py-2.5 px-3 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] border border-amber-400/30 text-amber-300 font-medium text-xs transition"
              >
                기존 도감 전체 교체 ({importPreviewModal.validItems.length}건으로 덮어쓰기)
              </button>
              <button
                type="button"
                onClick={() => setImportPreviewModal(null)}
                className="w-full py-2 rounded-xl text-slate-400 hover:text-slate-200 text-xs transition"
              >
                취소
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offline Save Modal Sheet */}
      {saveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-4 animate-fadeIn">
          <div className="bg-[#161D26] border border-white/[0.08] rounded-3xl p-5 max-w-sm w-full shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Archive className="w-4 h-4 text-amber-400" />
                산속 임시 보관함에 저장
              </h3>
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              산속 통신이 불안정할 때는 사진을 먼저 저장해두고, 하산 후 편리하게 AI 분석을 진행할 수 있습니다.
            </p>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-300">
                발견 장소 및 메모 (선택)
              </label>
              <input
                type="text"
                value={saveMemoInput}
                onChange={(e) => setSaveMemoInput(e.target.value)}
                placeholder="예: 오대산 750m 능선 그늘 바위틈"
                className="bg-[#0F141B] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="text-[11px] text-slate-400 bg-[#0F141B] p-2.5 rounded-xl border border-white/[0.08]">
              저장 대상: <strong>다각도 사진 {uploadedCount}장</strong>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium transition"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleSaveToOfflineQueue}
                className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition shadow-md"
              >
                보관함에 저장
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sticky One-Hand Bottom Action Bar for Photo Tab */}
      {activeTab === 'photo' && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-[#0B0F14]/92 backdrop-blur-md border-t border-white/[0.08] px-4 py-2 safe-area-bottom">
          <div className="max-w-md mx-auto grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={uploadedCount === 0 || photoLoading}
              onClick={() => setSaveModalOpen(true)}
              className="py-2.5 px-3 rounded-xl bg-[#161D26] hover:bg-[#1E2733] disabled:opacity-40 disabled:cursor-not-allowed border border-white/[0.1] text-amber-300 font-medium text-xs flex items-center justify-center gap-1.5 transition"
            >
              <Archive className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>임시 보관</span>
            </button>
            <button
              type="button"
              disabled={uploadedCount === 0 || photoLoading}
              onClick={() => handleIdentify()}
              className="py-2.5 px-3 rounded-xl bg-[#2F7A60] hover:bg-[#388D6F] disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
              <span>
                {photoLoading
                  ? '판별 진행 중...'
                  : uploadedCount > 0
                  ? `판별하기 (${uploadedCount}장)`
                  : '판별하기'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="pt-4 safe-area-bottom text-center text-xs text-slate-500 border-t border-white/[0.08] bg-[#0B0F14]">
        <p>산야채 AI &copy; 2026 · 야생 채취 시 반드시 전문가의 교차 확인을 거치십시오.</p>
      </footer>
    </div>
    </ImageLightboxContext.Provider>
  );
}
