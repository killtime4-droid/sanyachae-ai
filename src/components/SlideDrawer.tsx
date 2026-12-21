import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileUp,
  KeyRound,
  Moon,
  PhoneCall,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { OFFLINE_TOXIC_REFERENCE_PAIRS } from '../utils/offlineToxicReference.ts';
import { formatSystemEventTime, getSystemEventLogs } from '../utils/systemEventLog.ts';
import {
  clearStoredGeminiApiKey,
  getStoredGeminiApiKey,
  maskGeminiApiKey,
  setStoredGeminiApiKey,
} from '../utils/apiKeyStorage.ts';
import {
  clearStoredPlantNetApiKey,
  getStoredPlantNetApiKey,
  maskPlantNetApiKey,
  setStoredPlantNetApiKey,
} from '../utils/plantnetClient.ts';
import {
  exportUserSpeciesDbJson,
  getUserDbStats,
  type UserDbStats,
} from '../utils/userSpeciesDb.ts';
import {
  formatConstellationCheckTime,
  getConstellationStatus,
  runConstellationIntegrityCheck,
  type ConstellationStatusReport,
} from '../utils/safetyValidator.ts';
import { getInjectedRuleCount } from '../utils/feedbackInjector.ts';
import {
  buildSystemDiagnosticReport,
  exportUserData,
  importUserData,
  getOfflineCacheLifecycleStats,
  pruneStaleGbifCache,
  type OfflineCacheLifecycleStats,
} from '../utils/backupManager.ts';
import { isFirebaseConfigured } from '../utils/firebaseClient.ts';
import { getActiveIdentifyMode } from '../services/aiClient.ts';
import {
  clearTemporaryCachesOnly,
  getStorageBreakdownStats,
  type StorageBreakdownStats,
} from '../utils/storageGuard.ts';
import { AppLocaleSetting, ResolvedLocale, t } from '../i18n.ts';

const ESTIMATED_LOCAL_STORAGE_QUOTA_BYTES = 5 * 1024 * 1024;

function measureLocalStorageBytes(): number {
  try {
    let totalBytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) || '';
      totalBytes += (key.length + val.length) * 2;
    }
    return totalBytes;
  } catch {
    return 0;
  }
}

export interface SlideDrawerProps {
  open: boolean;
  onClose: () => void;
  isOnline: boolean;
  locale?: ResolvedLocale;
  localeSetting?: AppLocaleSetting;
  onChangeLocaleSetting?: (setting: AppLocaleSetting) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  fontScale: 'normal' | 'large';
  onChangeFontScale: (scale: 'normal' | 'large') => void;
  lowPowerMode: boolean;
  onToggleLowPowerMode: (enabled: boolean) => void;
  wakeLockSupported?: boolean;
  wakeLockEnabled?: boolean;
  onToggleWakeLock?: (enabled: boolean) => void;
  encyclopediaCount: number;
  searchCacheCount: number;
  pendingQueueCount: number;
  totalQueueCount: number;
  todayPhotoCount: number;
  companionChannelConnected?: boolean;
  companionPeerCount?: number;
  onOpenQueueTab: () => void;
  onExport: () => void;
  onExportLight: () => void;
  onExportCsv: () => void;
  onImportFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  backupReminderDays?: 14 | 30 | 60 | 0;
  onChangeBackupReminderDays?: (days: 14 | 30 | 60 | 0) => void;
  onRunDataIntegrityCheck: () => Promise<{ validCount: number; repairedCount: number }>;
  onOpenCompanionSafety?: () => void;
  onOpenEmergencyGuide: () => void;
  onOpenSafetyConsent: () => void;
  onClearSearchCache: () => void;
  onClearOfflineQueue: () => void;
  onResetDisplaySettings: () => void;
  onShowToast?: (msg: string) => void;
}

const SlideDrawer: React.FC<SlideDrawerProps> = ({
  open,
  onClose,
  isOnline,
  locale = 'ko',
  localeSetting = 'auto',
  onChangeLocaleSetting,
  theme,
  onToggleTheme,
  fontScale,
  onChangeFontScale,
  lowPowerMode,
  onToggleLowPowerMode,
  wakeLockSupported = false,
  wakeLockEnabled = false,
  onToggleWakeLock,
  encyclopediaCount,
  searchCacheCount,
  pendingQueueCount,
  totalQueueCount,
  todayPhotoCount,
  companionChannelConnected = false,
  companionPeerCount = 0,
  onOpenQueueTab,
  onExport,
  onExportLight,
  onExportCsv,
  onImportFile,
  backupReminderDays = 30,
  onChangeBackupReminderDays,
  onRunDataIntegrityCheck,
  onOpenCompanionSafety,
  onOpenEmergencyGuide,
  onOpenSafetyConsent,
  onClearSearchCache,
  onClearOfflineQueue,
  onResetDisplaySettings,
  onShowToast,
}) => {
  const importInputRef = useRef<HTMLInputElement>(null);
  const immortalRestoreInputRef = useRef<HTMLInputElement>(null);
  const apiKeySectionRef = useRef<HTMLDivElement>(null);
  const apiKeyInputRef = useRef<HTMLInputElement>(null);
  const [apiKeyStatus, setApiKeyStatus] = useState<'checking' | 'configured' | 'missing' | 'offline'>(
    isOnline ? 'checking' : 'offline'
  );
  const [storedApiKey, setStoredApiKey] = useState<string>(() => getStoredGeminiApiKey());
  const [apiKeyEditing, setApiKeyEditing] = useState<boolean>(false);
  const [apiKeyDraft, setApiKeyDraft] = useState<string>('');
  const [storedPlantNetKey, setStoredPlantNetKey] = useState<string>(() => getStoredPlantNetApiKey());
  const [plantNetEditing, setPlantNetEditing] = useState<boolean>(false);
  const [plantNetDraft, setPlantNetDraft] = useState<string>('');
  const [swCacheStatus, setSwCacheStatus] = useState<'ready' | 'unregistered'>('unregistered');
  const [selfCheckOpen, setSelfCheckOpen] = useState<boolean>(false);
  const [logsOpen, setLogsOpen] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [integrityResult, setIntegrityResult] = useState<{
    validCount: number;
    repairedCount: number;
  } | null>(null);
  const [checkingIntegrity, setCheckingIntegrity] = useState<boolean>(false);
  const [updatingApp, setUpdatingApp] = useState<boolean>(false);
  const [userDbStats, setUserDbStats] = useState<UserDbStats>(() => getUserDbStats());
  const [constellationStatus, setConstellationStatus] = useState<ConstellationStatusReport>(() =>
    getConstellationStatus()
  );
  const [injectedRuleCount, setInjectedRuleCount] = useState<number>(() => getInjectedRuleCount());
  const [cacheStats, setCacheStats] = useState<OfflineCacheLifecycleStats>(() =>
    getOfflineCacheLifecycleStats()
  );
  const [storageBreakdown, setStorageBreakdown] = useState<StorageBreakdownStats>(() =>
    getStorageBreakdownStats()
  );
  const [immortalRestoreSummary, setImmortalRestoreSummary] = useState<string | null>(null);
  const [emergencyCardOpen, setEmergencyCardOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    if (!isOnline) {
      setApiKeyStatus('offline');
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    fetch('/api/health', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && typeof data.apiKeyConfigured === 'boolean') {
          setApiKeyStatus(data.apiKeyConfigured ? 'configured' : 'missing');
        } else {
          setApiKeyStatus('offline');
        }
      })
      .catch(() => {
        if (!cancelled) setApiKeyStatus('offline');
      })
      .finally(() => window.clearTimeout(timer));

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, isOnline]);

  useEffect(() => {
    if (!open) return;
    setStoredApiKey(getStoredGeminiApiKey());
    setStoredPlantNetKey(getStoredPlantNetApiKey());
    setUserDbStats(getUserDbStats());
    setConstellationStatus(getConstellationStatus());
    setInjectedRuleCount(getInjectedRuleCount());
    setCacheStats(getOfflineCacheLifecycleStats());
    setStorageBreakdown(getStorageBreakdownStats());
    setImmortalRestoreSummary(null);
    setEmergencyCardOpen(false);
    setApiKeyEditing(false);
    setApiKeyDraft('');
    setPlantNetEditing(false);
    setPlantNetDraft('');

    let swCancelled = false;
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (swCancelled) return;
          const isReady = Boolean(reg && (reg.active || reg.waiting || reg.installing));
          setSwCacheStatus(isReady ? 'ready' : 'unregistered');
        })
        .catch(() => {
          if (!swCancelled) setSwCacheStatus('unregistered');
        });
    } else {
      setSwCacheStatus('unregistered');
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      swCancelled = true;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const en = locale === 'en';
  const usedBytes = measureLocalStorageBytes();
  const usedKb = Math.round(usedBytes / 1024);
  const usedMb = (usedBytes / (1024 * 1024)).toFixed(2);
  const usedDisplayLabel = usedBytes < 1024 * 1024 ? `${usedKb} KB` : `${usedMb} MB`;
  const usagePct = Math.min(100, Math.round((usedBytes / ESTIMATED_LOCAL_STORAGE_QUOTA_BYTES) * 100));
  const gpsSupported = typeof navigator !== 'undefined' && 'geolocation' in navigator;
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const storageHealthy = usagePct < 80;
  const recentLogs = getSystemEventLogs();

  let lastBackupLabel = en ? 'None' : '기록 없음';
  try {
    const rawBackupTs = localStorage.getItem('sanyachae_last_backup_at_v1');
    if (rawBackupTs) {
      const ts = Number(rawBackupTs);
      if (Number.isFinite(ts) && ts > 0) {
        lastBackupLabel = new Date(ts).toLocaleString(en ? 'en-US' : 'ko-KR', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
      }
    }
  } catch {
    // ignore
  }

  const handleCheckIntegrity = async () => {
    if (checkingIntegrity) return;
    setCheckingIntegrity(true);
    try {
      const res = await onRunDataIntegrityCheck();
      setIntegrityResult(res);
    } finally {
      setCheckingIntegrity(false);
    }
  };

  const handleRunConstellationIntegrity = () => {
    const report = runConstellationIntegrityCheck();
    setConstellationStatus(report);
    setUserDbStats(getUserDbStats());
    setInjectedRuleCount(getInjectedRuleCount());
    setCacheStats(getOfflineCacheLifecycleStats());
    onShowToast?.(t(locale, 'toastIntegrityDone'));
  };

  const handleImmortalExport = () => {
    const res = exportUserData();
    if (res.ok) {
      onShowToast?.(t(locale, 'toastImmortalBackupDone'));
    } else {
      onShowToast?.(t(locale, 'toastImmortalBackupFail'));
    }
  };

  const handleImmortalRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const outcome = importUserData(text);
      if (!outcome.ok) {
        onShowToast?.(
          outcome.errorCode === 'invalid_json'
            ? t(locale, 'toastImmortalRestoreInvalidJson')
            : t(locale, 'toastImmortalRestoreInvalidSchema')
        );
      } else {
        const summary = en
          ? `Added ${outcome.addedCount} · Merged ${outcome.mergedCount} · Blocked ${outcome.safetyBlockedCount}`
          : `추가 ${outcome.addedCount}건 · 병합 ${outcome.mergedCount}건 · 안전 차단 ${outcome.safetyBlockedCount}건`;
        setImmortalRestoreSummary(summary);
        setUserDbStats(getUserDbStats());
        setConstellationStatus(getConstellationStatus());
        setInjectedRuleCount(getInjectedRuleCount());
        setCacheStats(getOfflineCacheLifecycleStats());
        onShowToast?.(summary);
      }
      if (immortalRestoreInputRef.current) {
        immortalRestoreInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      onShowToast?.(t(locale, 'toastImmortalRestoreInvalidJson'));
      if (immortalRestoreInputRef.current) {
        immortalRestoreInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handlePruneStaleCache = () => {
    const res = pruneStaleGbifCache();
    setCacheStats(getOfflineCacheLifecycleStats());
    setStorageBreakdown(getStorageBreakdownStats());
    setConstellationStatus(getConstellationStatus());
    if (res.removedCount === 0) {
      onShowToast?.(t(locale, 'toastImmortalPruneNone'));
      return;
    }
    onShowToast?.(
      en
        ? `Pruned ${res.removedCount} stale GBIF cache entr${res.removedCount === 1 ? 'y' : 'ies'}.`
        : `90일 초과 GBIF 캐시 ${res.removedCount}건을 정리했습니다.`
    );
  };

  const handleClearTempCachesOnly = () => {
    clearTemporaryCachesOnly();
    setCacheStats(getOfflineCacheLifecycleStats());
    setStorageBreakdown(getStorageBreakdownStats());
    setConstellationStatus(getConstellationStatus());
    onShowToast?.(t(locale, 'toastClearCacheOnlyDone'));
  };

  const handleJumpToApiKeySetup = () => {
    setApiKeyEditing(true);
    window.setTimeout(() => {
      apiKeySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      apiKeyInputRef.current?.focus();
    }, 60);
  };

  const handleCopyDiagnosticReport = async () => {
    const report = buildSystemDiagnosticReport({
      locale,
      isOnline,
      pendingQueueCount,
    });
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(report);
      } else {
        const ta = document.createElement('textarea');
        ta.value = report;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      onShowToast?.(t(locale, 'toastDiagCopied'));
    } catch {
      onShowToast?.(t(locale, 'toastDiagCopyFail'));
    }
  };

  const handleExportUserDbJson = () => {
    const latest = getUserDbStats();
    setUserDbStats(latest);
    if (latest.speciesCount === 0 && latest.editFeedbackTotal === 0) {
      onShowToast?.(t(locale, 'drawerExportUserDbEmptyToast'));
      return;
    }
    try {
      const jsonText = exportUserSpeciesDbJson();
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `sanyachae-user-db-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onShowToast?.(t(locale, 'drawerExportUserDbDoneToast'));
    } catch {
      onShowToast?.(t(locale, 'drawerExportUserDbEmptyToast'));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onImportFile(e);
    if (importInputRef.current) {
      importInputRef.current.value = '';
    }
    onClose();
  };

  const allExpanded = selfCheckOpen && logsOpen && guideOpen;
  const handleToggleAllAccordions = () => {
    const next = !allExpanded;
    setSelfCheckOpen(next);
    setLogsOpen(next);
    setGuideOpen(next);
  };

  const handleCheckLatestVersion = async () => {
    if (updatingApp) return;
    setUpdatingApp(true);
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update().catch(() => {});
        }
      }
      if (typeof window !== 'undefined' && 'caches' in window) {
        const cacheNames = await window.caches.keys();
        await Promise.all(cacheNames.map((name) => window.caches.delete(name)));
      }
      onShowToast?.('최신 버전을 확인하고 캐시를 갱신합니다. 잠시 후 새로고침됩니다.');
      window.setTimeout(() => {
        window.location.reload();
      }, 650);
    } catch {
      onShowToast?.('캐시 갱신 후 페이지를 새로고침합니다.');
      window.setTimeout(() => {
        window.location.reload();
      }, 650);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex justify-end animate-fadeIn"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="설정 및 메뉴"
    >
      <input
        type="file"
        ref={importInputRef}
        onChange={handleFileChange}
        accept="application/json,.json"
        className="hidden"
      />
      <input
        type="file"
        ref={immortalRestoreInputRef}
        onChange={handleImmortalRestoreFileChange}
        accept="application/json,.json"
        className="hidden"
      />

      <aside
        className="w-[min(86vw,340px)] h-full bg-[var(--bg-canvas)] border-l border-[var(--border-hairline)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header — uniform px-5 */}
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0 safe-area-top">
          <div>
            <h2 className="text-[15px] text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
              {t(locale, 'drawerTitle')}
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
              {isOnline ? t(locale, 'onlineLabel') : t(locale, 'offlineBadge')} ·{' '}
              {locale === 'en' ? `Scans today ${todayPhotoCount}` : `오늘 판별 ${todayPhotoCount}회`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
            aria-label={t(locale, 'closeBtn')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Drawer Body — strictly aligned px-5 on every row */}
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-hairline)] text-[13px]">
          {/* Immortal Phase 3: 3-Second Pre-Hike Field Readiness 1-Line Summary */}
          <div className="px-5 py-2.5 bg-[var(--bg-inset)] flex flex-col gap-1">
            <span className="text-[11px] text-[var(--text-secondary)]" style={{ fontWeight: 500 }}>
              {t(locale, 'drawerFieldReadinessTitle')}
            </span>
            <div
              className="text-xs text-[var(--text-primary)] leading-snug flex items-center flex-wrap gap-x-1.5 gap-y-0.5"
              style={{ fontWeight: 400 }}
            >
              {storedApiKey || apiKeyStatus === 'configured' ? (
                <>
                  <span>{t(locale, 'fieldReadinessDbReady')}</span>
                  <span className="text-[var(--text-secondary)]">·</span>
                  <span>{t(locale, 'fieldReadinessGuardActive')}</span>
                  <span className="text-[var(--text-secondary)]">·</span>
                  <span className="text-[var(--accent)]" style={{ fontWeight: 500 }}>
                    {t(locale, 'fieldReadinessApiKey')} {t(locale, 'fieldReadinessSet')}
                  </span>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleJumpToApiKeySetup}
                  className="text-[var(--text-primary)] hover:text-[var(--accent)] transition text-left"
                  style={{ fontWeight: 400 }}
                >
                  {t(locale, 'offlineNoApiReadiness')}
                </button>
              )}
            </div>
            {/* Commercial Phase 1: Cloud DB & Identify Mode 1-Line Status */}
            {(() => {
              const fbConnected = isFirebaseConfigured();
              const scanMode = getActiveIdentifyMode(isOnline);
              const scanModeText =
                scanMode === 'proxy'
                  ? t(locale, 'identifyModeProxy')
                  : scanMode === 'personal_key'
                  ? t(locale, 'identifyModePersonalKey')
                  : t(locale, 'identifyModeOffline');
              return (
                <div
                  className="text-[11px] text-[var(--text-secondary)] pt-1.5 mt-1 border-t border-[var(--border-hairline)] flex items-center flex-wrap gap-x-1.5 gap-y-0.5"
                  style={{ fontWeight: 400 }}
                >
                  <span>
                    {t(locale, 'cloudDbLabel')}:{' '}
                    <span
                      className={fbConnected ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}
                      style={{ fontWeight: fbConnected ? 500 : 400 }}
                    >
                      {fbConnected ? t(locale, 'cloudDbConnected') : t(locale, 'cloudDbUnset')}
                    </span>
                  </span>
                  <span>·</span>
                  <span>
                    {t(locale, 'identifyModeLabel')}:{' '}
                    <span className="text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                      {scanModeText}
                    </span>
                  </span>
                </div>
              );
            })()}
          </div>

          {/* Section 1: Display & Power */}
          <div className="py-2">
            <div className="px-5 py-2 text-[11px] text-[var(--text-secondary)]">
              {t(locale, 'drawerSectionDisplay')}
            </div>

            {/* Language 3-Way Selector (Auto / 한국어 / EN) */}
            {onChangeLocaleSetting && (
              <div className="px-5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-[var(--text-primary)] shrink-0">
                  {t(locale, 'drawerLanguage')}
                </span>
                <div className="inline-flex items-center gap-3 text-xs shrink-0">
                  {(
                    [
                      { id: 'auto', label: t(locale, 'langAuto') },
                      { id: 'ko', label: t(locale, 'langKo') },
                      { id: 'en', label: t(locale, 'langEn') },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={localeSetting === opt.id}
                      onClick={() => onChangeLocaleSetting(opt.id)}
                      className={`pb-0.5 border-b transition whitespace-nowrap ${
                        localeSetting === opt.id
                          ? 'border-[var(--accent)] text-[var(--accent)]'
                          : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="px-5 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[var(--text-primary)] flex items-center gap-2">
                {theme === 'light' ? (
                  <Sun className="w-4 h-4 text-[var(--text-secondary)]" />
                ) : (
                  <Moon className="w-4 h-4 text-[var(--text-secondary)]" />
                )}
                <span>{t(locale, 'drawerTheme')}</span>
              </span>
              <button
                type="button"
                onClick={onToggleTheme}
                className="text-xs text-[var(--accent)] hover:opacity-80 transition py-1"
              >
                {theme === 'light' ? t(locale, 'themeToDark') : t(locale, 'themeToLight')}
              </button>
            </div>

            <div className="px-5 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[var(--text-primary)]">{t(locale, 'drawerFontSize')}</span>
              <div className="inline-flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onChangeFontScale('normal')}
                  aria-pressed={fontScale === 'normal'}
                  className={`pb-0.5 border-b transition ${
                    fontScale === 'normal'
                      ? 'border-[var(--accent)] text-[var(--accent)]'
                      : 'border-transparent text-[var(--text-secondary)]'
                  }`}
                >
                  {t(locale, 'fontNormal')}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFontScale('large')}
                  aria-pressed={fontScale === 'large'}
                  className={`pb-0.5 border-b transition ${
                    fontScale === 'large'
                      ? 'border-[var(--accent)] text-[var(--accent)]'
                      : 'border-transparent text-[var(--text-secondary)]'
                  }`}
                >
                  {t(locale, 'fontLarge')}
                </button>
              </div>
            </div>

            <div className="px-5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[var(--text-primary)] block">{t(locale, 'drawerLowPower')}</span>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {t(locale, 'drawerLowPowerSub')}
                </span>
              </div>
              <div className="inline-flex items-center gap-3 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleLowPowerMode(false)}
                  aria-pressed={!lowPowerMode}
                  className={`pb-0.5 border-b transition ${
                    !lowPowerMode
                      ? 'border-[var(--accent)] text-[var(--accent)]'
                      : 'border-transparent text-[var(--text-secondary)]'
                  }`}
                >
                  {t(locale, 'toggleOff')}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleLowPowerMode(true)}
                  aria-pressed={lowPowerMode}
                  className={`pb-0.5 border-b transition ${
                    lowPowerMode
                      ? 'border-[var(--accent)] text-[var(--accent)]'
                      : 'border-transparent text-[var(--text-secondary)]'
                  }`}
                >
                  {t(locale, 'toggleOn')}
                </button>
              </div>
            </div>

            {/* Screen Wake Lock Toggle Row */}
            <div className="px-5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[var(--text-primary)] block">{t(locale, 'drawerWakeLock')}</span>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {!wakeLockSupported
                    ? t(locale, 'drawerWakeLockUnsupported')
                    : lowPowerMode
                    ? t(locale, 'drawerWakeLockLowPower')
                    : t(locale, 'drawerWakeLockSub')}
                </span>
              </div>
              {wakeLockSupported ? (
                <div className="inline-flex items-center gap-3 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleWakeLock?.(false)}
                    aria-pressed={!wakeLockEnabled || lowPowerMode}
                    className={`pb-0.5 border-b transition ${
                      !wakeLockEnabled || lowPowerMode
                        ? 'border-[var(--accent)] text-[var(--accent)]'
                        : 'border-transparent text-[var(--text-secondary)]'
                    }`}
                  >
                    {t(locale, 'toggleOff')}
                  </button>
                  <button
                    type="button"
                    disabled={lowPowerMode}
                    onClick={() => onToggleWakeLock?.(true)}
                    aria-pressed={wakeLockEnabled && !lowPowerMode}
                    className={`pb-0.5 border-b transition disabled:opacity-40 ${
                      wakeLockEnabled && !lowPowerMode
                        ? 'border-[var(--accent)] text-[var(--accent)]'
                        : 'border-transparent text-[var(--text-secondary)]'
                    }`}
                  >
                    {t(locale, 'toggleOn')}
                  </button>
                </div>
              ) : (
                <span className="text-[11px] text-[var(--text-tertiary)] shrink-0">
                  {t(locale, 'toggleOff')}
                </span>
              )}
            </div>

            {/* Gemini API Key Safe Management Row */}
            <div ref={apiKeySectionRef} className="px-5 py-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[var(--text-primary)] flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                    <span>{t(locale, 'drawerApiKey')}</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--text-secondary)] block pl-6 mt-0.5 truncate">
                    {storedApiKey
                      ? `${locale === 'en' ? 'Set' : '설정됨'} (${maskGeminiApiKey(storedApiKey)})`
                      : t(locale, 'apiKeyUnset')}
                  </span>
                </div>
                <div className="inline-flex items-center gap-2.5 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setApiKeyDraft('');
                      setApiKeyEditing((prev) => !prev);
                    }}
                    className="text-[var(--accent)] hover:opacity-80 transition py-1"
                  >
                    {storedApiKey ? t(locale, 'apiKeyChange') : t(locale, 'apiKeyRegister')}
                  </button>
                  {storedApiKey && (
                    <button
                      type="button"
                      onClick={() => {
                        clearStoredGeminiApiKey();
                        setStoredApiKey('');
                        setApiKeyEditing(false);
                        setApiKeyDraft('');
                        onShowToast?.(
                          locale === 'en'
                            ? 'Removed saved Gemini API key.'
                            : '저장된 Gemini API 키를 삭제했습니다.'
                        );
                      }}
                      className="text-[var(--safe-toxic)] hover:opacity-80 transition py-1"
                    >
                      {t(locale, 'apiKeyDelete')}
                    </button>
                  )}
                </div>
              </div>

              {apiKeyEditing && (
                <div className="pl-6 flex items-center gap-1.5">
                  <input
                    ref={apiKeyInputRef}
                    type="password"
                    value={apiKeyDraft}
                    onChange={(e) => setApiKeyDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && apiKeyDraft.trim()) {
                        setStoredGeminiApiKey(apiKeyDraft);
                        setStoredApiKey(apiKeyDraft.trim());
                        setApiKeyDraft('');
                        setApiKeyEditing(false);
                        onShowToast?.(
                          locale === 'en'
                            ? 'Gemini API key saved locally.'
                            : 'Gemini API 키가 기기 로컬에 안전하게 저장되었습니다.'
                        );
                      }
                    }}
                    placeholder={
                      locale === 'en' ? 'Enter API key (local only)' : '새 API 키 입력 (기기 내 저장)'
                    }
                    autoComplete="off"
                    className="flex-1 min-w-0 bg-[var(--bg-inset)] border border-[var(--border-hairline)] rounded-md px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    disabled={!apiKeyDraft.trim()}
                    onClick={() => {
                      if (!apiKeyDraft.trim()) return;
                      setStoredGeminiApiKey(apiKeyDraft);
                      setStoredApiKey(apiKeyDraft.trim());
                      setApiKeyDraft('');
                      setApiKeyEditing(false);
                      onShowToast?.(
                        locale === 'en'
                          ? 'Gemini API key saved locally.'
                          : 'Gemini API 키가 기기 로컬에 안전하게 저장되었습니다.'
                      );
                    }}
                    className="px-2.5 py-1.5 rounded-md bg-[var(--accent)] text-white btn-accent-solid text-[11px] disabled:opacity-40 shrink-0 transition"
                  >
                    {t(locale, 'saveBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setApiKeyEditing(false);
                      setApiKeyDraft('');
                    }}
                    className="px-2 py-1.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 transition"
                  >
                    {t(locale, 'cancelBtn')}
                  </button>
                </div>
              )}
            </div>

            {/* Pl@ntNet API Key (Optional · Free 500/day, Local-only) */}
            <div className="px-5 py-2.5 border-t border-[var(--border-hairline)] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[var(--text-primary)] flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                    <span className="truncate">{t(locale, 'drawerPlantNetKeyTitle')}</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--text-secondary)] block pl-6 mt-0.5 truncate">
                    {storedPlantNetKey
                      ? `${locale === 'en' ? 'Set' : '설정됨'} (${maskPlantNetApiKey(storedPlantNetKey)})`
                      : t(locale, 'apiKeyUnset')}
                  </span>
                </div>
                <div className="inline-flex items-center gap-2.5 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setPlantNetDraft('');
                      setPlantNetEditing((prev) => !prev);
                    }}
                    className="text-[var(--accent)] hover:opacity-80 transition py-1"
                  >
                    {storedPlantNetKey ? t(locale, 'apiKeyChange') : t(locale, 'apiKeyRegister')}
                  </button>
                  {storedPlantNetKey && (
                    <button
                      type="button"
                      onClick={() => {
                        clearStoredPlantNetApiKey();
                        setStoredPlantNetKey('');
                        setPlantNetEditing(false);
                        setPlantNetDraft('');
                        onShowToast?.(t(locale, 'drawerPlantNetKeyDeletedToast'));
                      }}
                      className="text-[var(--safe-toxic)] hover:opacity-80 transition py-1"
                    >
                      {t(locale, 'apiKeyDelete')}
                    </button>
                  )}
                </div>
              </div>

              {plantNetEditing && (
                <div className="pl-6 flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="password"
                      value={plantNetDraft}
                      onChange={(e) => setPlantNetDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && plantNetDraft.trim()) {
                          setStoredPlantNetApiKey(plantNetDraft);
                          setStoredPlantNetKey(plantNetDraft.trim());
                          setPlantNetDraft('');
                          setPlantNetEditing(false);
                          onShowToast?.(t(locale, 'drawerPlantNetKeySavedToast'));
                        }
                      }}
                      placeholder={t(locale, 'drawerPlantNetKeyPlaceholder')}
                      autoComplete="off"
                      className="flex-1 min-w-0 bg-[var(--bg-inset)] border border-[var(--border-hairline)] rounded-md px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      disabled={!plantNetDraft.trim()}
                      onClick={() => {
                        if (!plantNetDraft.trim()) return;
                        setStoredPlantNetApiKey(plantNetDraft);
                        setStoredPlantNetKey(plantNetDraft.trim());
                        setPlantNetDraft('');
                        setPlantNetEditing(false);
                        onShowToast?.(t(locale, 'drawerPlantNetKeySavedToast'));
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-[var(--accent)] text-white btn-accent-solid text-[11px] disabled:opacity-40 shrink-0 transition"
                    >
                      {t(locale, 'saveBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlantNetEditing(false);
                        setPlantNetDraft('');
                      }}
                      className="px-2 py-1.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 transition"
                    >
                      {t(locale, 'cancelBtn')}
                    </button>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                    {t(locale, 'drawerPlantNetKeyHint')}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Queue & Data Backup */}
          <div className="py-2">
            <div className="px-5 py-2 text-[11px] text-[var(--text-secondary)]">
              {t(locale, 'drawerSectionBackup')}
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQueueTab();
              }}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
            >
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <Archive className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>{t(locale, 'drawerOfflineQueue')}</span>
              </span>
              <span className="flex items-center gap-1.5 text-xs tabular-nums text-[var(--text-secondary)]">
                <span>{locale === 'en' ? `${pendingQueueCount} pending` : `미분석 ${pendingQueueCount}건`}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              disabled={encyclopediaCount === 0}
              onClick={onExport}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] disabled:opacity-40 transition"
            >
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <Download className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>{t(locale, 'drawerBackupFull')}</span>
              </span>
              <span className="text-xs tabular-nums text-[var(--text-secondary)]">{encyclopediaCount}</span>
            </button>

            <button
              type="button"
              disabled={encyclopediaCount === 0}
              onClick={onExportLight}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] disabled:opacity-40 transition"
            >
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <Download className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>{t(locale, 'drawerBackupLight')}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            </button>

            <button
              type="button"
              disabled={encyclopediaCount === 0}
              onClick={onExportCsv}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] disabled:opacity-40 transition"
            >
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <Download className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>{t(locale, 'drawerExportCsv')}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            </button>

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
            >
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <FileUp className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>{t(locale, 'drawerRestore')}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            </button>

            {/* Self-Evolving Local DB Status & JSON Export (군림 63차) */}
            <div className="px-5 py-2.5 border-t border-[var(--border-hairline)] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--text-secondary)]" style={{ fontWeight: 500 }}>
                  {t(locale, 'drawerUserDbTitle')}
                </span>
              </div>
              <p className="text-xs tabular-nums text-[var(--text-primary)]" style={{ fontWeight: 400 }}>
                {en
                  ? `Local Species ${userDbStats.speciesCount} · Edit Feedback ${userDbStats.editFeedbackTotal}`
                  : `누적 로컬 종 ${userDbStats.speciesCount}개 · 수정 피드백 ${userDbStats.editFeedbackTotal}건`}
              </p>
              <button
                type="button"
                onClick={handleExportUserDbJson}
                className="w-full py-2 px-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-xs text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition"
                style={{ fontWeight: 500 }}
              >
                <Download className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span>{t(locale, 'drawerExportUserDbBtn')}</span>
              </button>
            </div>

            {/* Constellation Phase 1: Safety Conflict Guard & Integrity Status (성좌 1차) */}
            <div className="px-5 py-2.5 border-t border-[var(--border-hairline)] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--text-secondary)]" style={{ fontWeight: 500 }}>
                  {t(locale, 'drawerConstellationTitle')}
                </span>
                <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                  {formatConstellationCheckTime(constellationStatus.lastCheckedAt, locale)}
                </span>
              </div>
              <p className="text-xs tabular-nums text-[var(--text-primary)]" style={{ fontWeight: 400 }}>
                {en
                  ? `Blocked ${constellationStatus.conflictBlockedCount} · Deduped ${constellationStatus.dedupedCount} · GBIF ${constellationStatus.gbifCacheCount}`
                  : `충돌 차단 ${constellationStatus.conflictBlockedCount}건 · 중복 정리 ${constellationStatus.dedupedCount}건 · GBIF ${constellationStatus.gbifCacheCount}건`}
              </p>
              <p className="text-[11px] tabular-nums text-[var(--text-secondary)]" style={{ fontWeight: 400 }}>
                {en
                  ? `${t(locale, 'drawerInjectedRulesLabel')} ${injectedRuleCount}`
                  : `${t(locale, 'drawerInjectedRulesLabel')} ${injectedRuleCount}건`}
              </p>
              {(constellationStatus.repairedCount > 0 || constellationStatus.cacheAnomalyCount > 0) && (
                <p className="text-[11px] tabular-nums text-[var(--text-secondary)]" style={{ fontWeight: 400 }}>
                  {en
                    ? `Repaired ${constellationStatus.repairedCount} · Cache flags ${constellationStatus.cacheAnomalyCount}`
                    : `복구 ${constellationStatus.repairedCount}건 · 캐시 점검 ${constellationStatus.cacheAnomalyCount}건`}
                </p>
              )}
              <button
                type="button"
                onClick={handleRunConstellationIntegrity}
                className="w-full py-2 px-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-xs text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition"
                style={{ fontWeight: 500 }}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span>{t(locale, 'drawerRunIntegrityBtn')}</span>
              </button>
            </div>

            {/* Immortal Phase 1: JSON Backup, Safe Merge Restore & Cache Lifecycle (영속 1차) */}
            <div className="px-5 py-2.5 border-t border-[var(--border-hairline)] flex flex-col gap-2">
              <span className="text-[11px] text-[var(--text-secondary)]" style={{ fontWeight: 500 }}>
                {t(locale, 'drawerImmortalTitle')}
              </span>
              <p className="text-xs tabular-nums text-[var(--text-primary)]" style={{ fontWeight: 400 }}>
                {en
                  ? `Storage: ${storageBreakdown.totalKb} KB (Guide ${storageBreakdown.userSpeciesCount} · Notes ${storageBreakdown.fieldNotesCount})`
                  : `저장공간: ${storageBreakdown.totalKb} KB (도감 ${storageBreakdown.userSpeciesCount} · 메모 ${storageBreakdown.fieldNotesCount})`}
              </p>
              <p className="text-[11px] tabular-nums text-[var(--text-secondary)]" style={{ fontWeight: 400 }}>
                {en
                  ? `GBIF Cache ${cacheStats.gbifTotalCount} (>90d: ${cacheStats.gbifStaleCount})`
                  : `GBIF 캐시 ${cacheStats.gbifTotalCount}건 (90일 초과 ${cacheStats.gbifStaleCount}건)`}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleImmortalExport}
                  className="py-2 px-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-xs text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition"
                  style={{ fontWeight: 500 }}
                >
                  <Download className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className="truncate">{t(locale, 'drawerImmortalBackupBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => immortalRestoreInputRef.current?.click()}
                  className="py-2 px-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-xs text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition"
                  style={{ fontWeight: 500 }}
                >
                  <FileUp className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className="truncate">{t(locale, 'drawerImmortalRestoreBtn')}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleClearTempCachesOnly}
                  className="py-2 px-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-[11px] text-[var(--text-primary)] flex items-center justify-center gap-1 transition"
                  style={{ fontWeight: 500 }}
                >
                  <Trash2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className="truncate">{t(locale, 'drawerClearCacheOnlyBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePruneStaleCache}
                  className="py-2 px-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-[11px] text-[var(--text-secondary)] flex items-center justify-center gap-1 transition"
                  style={{ fontWeight: 400 }}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t(locale, 'drawerImmortalPruneBtn')}</span>
                </button>
              </div>
              {immortalRestoreSummary && (
                <p className="text-[11px] tabular-nums text-[var(--accent)] leading-snug" style={{ fontWeight: 500 }}>
                  {immortalRestoreSummary}
                </p>
              )}
              <button
                type="button"
                onClick={handleCopyDiagnosticReport}
                className="w-full py-2 px-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-xs text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition"
                style={{ fontWeight: 500 }}
              >
                <Copy className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span>{t(locale, 'drawerCopyDiagBtn')}</span>
              </button>
            </div>

            {/* Backup Reminder Interval Setting (14d / 30d / 60d / Off) */}
            {onChangeBackupReminderDays && (
              <div className="px-5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[var(--text-primary)] shrink-0">
                  {t(locale, 'drawerBackupInterval')}
                </span>
                <div className="inline-flex items-center gap-2.5 text-xs tabular-nums shrink-0">
                  {(
                    [
                      { value: 14, label: locale === 'en' ? '14d' : '14일' },
                      { value: 30, label: locale === 'en' ? '30d' : '30일' },
                      { value: 60, label: locale === 'en' ? '60d' : '60일' },
                      { value: 0, label: t(locale, 'toggleOff') },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={backupReminderDays === opt.value}
                      onClick={() => onChangeBackupReminderDays(opt.value)}
                      className={`pb-0.5 border-b transition whitespace-nowrap ${
                        backupReminderDays === opt.value
                          ? 'border-[var(--accent)] text-[var(--accent)]'
                          : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Diagnostics & Guides (Accordion with Expand/Collapse All) */}
          <div className="py-2">
            <div className="px-5 py-2 flex items-center justify-between">
              <span className="text-[11px] text-[var(--text-secondary)]">
                {t(locale, 'drawerSectionDiag')}
              </span>
              <button
                type="button"
                onClick={handleToggleAllAccordions}
                className="text-[11px] text-[var(--accent)] hover:opacity-80 transition"
              >
                {allExpanded ? t(locale, 'collapseAll') : t(locale, 'expandAll')}
              </button>
            </div>

            {/* Accordion: Pre-Hike Self Check */}
            <div>
              <button
                type="button"
                onClick={() => setSelfCheckOpen((p) => !p)}
                aria-expanded={selfCheckOpen}
                className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
              >
                <span className="text-[var(--text-primary)]">{t(locale, 'drawerSelfCheck')}</span>
                <span className="flex items-center gap-1.5 text-[11px] tabular-nums text-[var(--text-secondary)]">
                  <span>
                    {usedMb}MB · {storageHealthy ? (en ? 'OK' : '양호') : en ? 'Cleanup' : '정리 권장'}
                  </span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 transition-transform ${selfCheckOpen ? 'rotate-90' : ''}`}
                  />
                </span>
              </button>
              {selfCheckOpen && (
                <div className="px-5 pb-3 pt-1 flex flex-col gap-1.5 text-xs bg-[var(--bg-inset)] border-y border-[var(--border-hairline)]">
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-[var(--text-secondary)]">
                      {en ? 'Network' : '네트워크 연결'}
                    </span>
                    <span className="text-[var(--text-primary)]">
                      {isOnline ? (en ? 'Online' : '온라인') : en ? 'Offline' : '오프라인'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-[var(--text-secondary)]">Gemini API Key</span>
                    <span className="tabular-nums text-[var(--text-primary)]">
                      {storedApiKey
                        ? `${en ? 'Set' : '설정됨'} (${maskGeminiApiKey(storedApiKey)})`
                        : apiKeyStatus === 'configured'
                        ? en
                          ? 'Configured'
                          : '설정됨'
                        : apiKeyStatus === 'missing'
                        ? en
                          ? 'Not set'
                          : '미설정'
                        : apiKeyStatus === 'checking'
                        ? en
                          ? 'Checking'
                          : '확인 중'
                        : en
                        ? 'Offline'
                        : '오프라인'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-[var(--text-secondary)]">
                      {en ? 'Offline App Cache' : '오프라인 앱 캐시'}
                    </span>
                    <span
                      className="tabular-nums"
                      style={{
                        color:
                          swCacheStatus === 'ready'
                            ? 'var(--accent)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      {swCacheStatus === 'ready'
                        ? en
                          ? 'Ready'
                          : '준비됨'
                        : en
                        ? 'Not registered'
                        : '미등록'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-[var(--text-secondary)]">
                      {en ? 'GPS · Voice (TTS)' : '위치(GPS) · 음성(TTS)'}
                    </span>
                    <span className="text-[var(--text-primary)]">
                      {gpsSupported ? (en ? 'Yes' : '지원') : en ? 'No' : '미지원'} ·{' '}
                      {ttsSupported ? (en ? 'Yes' : '지원') : en ? 'No' : '미지원'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5 py-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">
                        {en ? 'Local Storage' : '로컬 저장공간'}
                      </span>
                      <span className="tabular-nums text-[var(--text-primary)]">
                        {usedDisplayLabel} / 5 MB ({usagePct}%)
                      </span>
                    </div>
                    <svg
                      viewBox="0 0 200 4"
                      preserveAspectRatio="none"
                      className="w-full h-1 block rounded-full overflow-hidden"
                      role="img"
                      aria-label={en ? `Local storage usage ${usagePct}%` : `로컬 저장공간 사용률 ${usagePct}%`}
                    >
                      <rect x="0" y="0" width="200" height="4" rx="2" fill="var(--border-hairline)" />
                      <rect
                        x="0"
                        y="0"
                        width={Math.max(usedBytes > 0 ? 4 : 0, Math.round((usagePct / 100) * 200))}
                        height="4"
                        rx="2"
                        fill={usagePct >= 80 ? 'var(--safe-caution)' : 'var(--accent)'}
                      />
                    </svg>
                    {usagePct >= 80 && (
                      <span className="text-[11px] text-[var(--safe-caution)]">
                        {en ? 'Backup & cleanup recommended' : '백업 및 정리 권장'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-[var(--text-secondary)]">
                      {en ? 'Search Cache' : '검색 캐시'}
                    </span>
                    <span className="tabular-nums text-[var(--text-primary)]">
                      {searchCacheCount} / 30{en ? '' : '건'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Accordion: Recent 5 System Events Log */}
            <div>
              <button
                type="button"
                onClick={() => setLogsOpen((p) => !p)}
                aria-expanded={logsOpen}
                className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
              >
                <span className="flex items-center gap-2 text-[var(--text-primary)]">
                  <Clock className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span>{t(locale, 'drawerRecentLogs')}</span>
                </span>
                <span className="flex items-center gap-1.5 text-[11px] tabular-nums text-[var(--text-secondary)]">
                  <span>{recentLogs.length}/5건</span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 transition-transform ${logsOpen ? 'rotate-90' : ''}`}
                  />
                </span>
              </button>
              {logsOpen && (
                <div className="px-5 py-2.5 bg-[var(--bg-inset)] border-y border-[var(--border-hairline)]">
                  {recentLogs.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {t(locale, 'emptyLogsText')}
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--border-hairline)]">
                      {recentLogs.map((entry) => (
                        <li key={entry.id} className="py-1.5 text-[11px] leading-snug">
                          <span className="tabular-nums text-[var(--text-secondary)]">
                            {formatSystemEventTime(entry.timestamp)}
                          </span>
                          <span className="mx-1 text-[var(--text-tertiary)]">·</span>
                          <span className="text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                            {entry.type}
                          </span>
                          <span className="mx-1 text-[var(--text-tertiary)]">·</span>
                          <span className="text-[var(--text-secondary)] break-words">{entry.summary}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Accordion: 1-Minute Field Guide */}
            <div>
              <button
                type="button"
                onClick={() => setGuideOpen((p) => !p)}
                aria-expanded={guideOpen}
                className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
              >
                <span className="flex items-center gap-2 text-[var(--text-primary)]">
                  <BookOpen className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span>{t(locale, 'drawerFieldGuide')}</span>
                </span>
                <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span>{en ? '4 steps' : '4단계'}</span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 transition-transform ${guideOpen ? 'rotate-90' : ''}`}
                  />
                </span>
              </button>
              {guideOpen && (
                <ol className="px-5 py-2.5 bg-[var(--bg-inset)] border-y border-[var(--border-hairline)] flex flex-col gap-1.5 text-[11px] text-[var(--text-secondary)] leading-relaxed list-decimal list-inside">
                  {en ? (
                    <>
                      <li>Capture 2–3 angles: whole plant, leaf underside, and stem/base.</li>
                      <li>Select habitat, growth stage, and sensory notes.</li>
                      <li>Verify safety grade (○/△/✕/!) and unverified features.</li>
                      <li>Use Offline Queue and Built-in Toxic Look-alikes when offline.</li>
                    </>
                  ) : (
                    <>
                      <li>잎·줄기·뒷면 등 다각도 2~3장 촬영</li>
                      <li>자생 환경·생육 상태·감각 태그 선택</li>
                      <li>안전 등급(○/△/✕/!) 및 미확인 부위 점검</li>
                      <li>오프라인 시 임시 보관 및 내장 독초 대조표 활용</li>
                    </>
                  )}
                </ol>
              )}
            </div>

            {/* Data Integrity Check */}
            <button
              type="button"
              disabled={checkingIntegrity}
              onClick={handleCheckIntegrity}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] disabled:opacity-50 transition"
            >
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <ShieldCheck className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>
                  {checkingIntegrity
                    ? locale === 'en'
                      ? 'Checking data...'
                      : '저장 데이터 점검 중...'
                    : t(locale, 'drawerIntegrity')}
                </span>
              </span>
              <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                {integrityResult
                  ? en
                    ? `OK ${integrityResult.validCount} · Fixed ${integrityResult.repairedCount}`
                    : `정상 ${integrityResult.validCount} · 보정 ${integrityResult.repairedCount}`
                  : en
                  ? 'Run'
                  : '실행'}
              </span>
            </button>
          </div>

          {/* Section 4: Safety & Maintenance */}
          <div className="py-2">
            <div className="px-5 py-2 text-[11px] text-[var(--text-secondary)]">
              {t(locale, 'drawerSectionSafety')}
            </div>

            {onOpenCompanionSafety && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCompanionSafety();
                }}
                className="w-full min-h-[44px] px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
              >
                <span className="flex items-center gap-2 text-[var(--accent)]">
                  <Radio className="w-4 h-4 shrink-0" />
                  <span>{t(locale, 'drawerCompanionSafety')}</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
              </button>
            )}

            {/* Immortal Phase 5: Offline Emergency Safety Card */}
            <button
              type="button"
              onClick={() => setEmergencyCardOpen(true)}
              className="w-full min-h-[44px] px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
            >
              <span className="min-w-0 flex flex-col">
                <span className="flex items-center gap-2 text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                  <ShieldAlert className="w-4 h-4 text-[var(--safe-toxic)] shrink-0" />
                  <span>{t(locale, 'drawerEmergencyCardBtn')}</span>
                </span>
                <span className="text-[11px] text-[var(--text-secondary)] pl-6 mt-0.5 truncate" style={{ fontWeight: 400 }}>
                  {t(locale, 'drawerEmergencyCardSub')}
                </span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEmergencyGuide();
              }}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
            >
              <span className="flex items-center gap-2 text-[var(--safe-toxic)]">
                <PhoneCall className="w-4 h-4" />
                <span>{t(locale, 'drawerEmergency119')}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSafetyConsent();
              }}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
            >
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <ShieldAlert className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>{t(locale, 'drawerDisclaimer')}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            </button>

            <button
              type="button"
              disabled={searchCacheCount === 0}
              onClick={onClearSearchCache}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] disabled:opacity-40 transition"
            >
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <Trash2 className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>{t(locale, 'drawerClearCache')}</span>
              </span>
              <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">{searchCacheCount}</span>
            </button>

            <button
              type="button"
              disabled={totalQueueCount === 0}
              onClick={onClearOfflineQueue}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] disabled:opacity-40 transition"
            >
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <Trash2 className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>{t(locale, 'drawerClearQueue')}</span>
              </span>
              <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">{totalQueueCount}</span>
            </button>

            <button
              type="button"
              onClick={onResetDisplaySettings}
              className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
            >
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <RefreshCw className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>{t(locale, 'drawerResetDisplay')}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            </button>
          </div>
        </div>

        {/* Drawer Footer — uniform px-5 */}
        <div className="border-t border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)] flex flex-col shrink-0 safe-area-bottom">
          {/* Core Status Summary Line (1px hairline) */}
          <div className="px-5 py-2.5 border-b border-[var(--border-hairline)] text-[10.5px] tabular-nums text-[var(--text-secondary)] leading-relaxed">
            {en
              ? `Archive ${encyclopediaCount} / DB ${OFFLINE_TOXIC_REFERENCE_PAIRS.length} / Cache ${
                  swCacheStatus === 'ready' ? 'Ready' : 'None'
                } / Channel ${companionChannelConnected ? `Live(${companionPeerCount + 1})` : 'Idle'}`
              : `내 도감 ${encyclopediaCount}건 / 대조 DB ${OFFLINE_TOXIC_REFERENCE_PAIRS.length}종 / 캐시 ${
                  swCacheStatus === 'ready' ? '준비됨' : '미등록'
                } / 동행 ${companionChannelConnected ? `연결(${companionPeerCount + 1}명)` : '대기'}`}
          </div>
          <div className="px-5 py-3 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-primary)] truncate">
                {en
                  ? 'Sanyachae AI · Field Guide v6.5 (Release Prep 1 - Capacitor)'
                  : '산야채-ai · Field Guide v6.5 (출시 준비 1차 - Capacitor)'}
              </span>
              <button
                type="button"
                disabled={updatingApp}
                onClick={handleCheckLatestVersion}
                className="text-[11px] text-[var(--accent)] hover:opacity-80 disabled:opacity-40 transition shrink-0"
              >
                {updatingApp ? t(locale, 'drawerUpdating') : t(locale, 'drawerCheckUpdate')}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>{t(locale, 'drawerLastBackup')}</span>
              <span className="tabular-nums truncate">{lastBackupLabel}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Immortal Phase 5: Offline Emergency Safety Card Modal (Zero network required) */}
      {emergencyCardOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/65 flex items-center justify-center p-4 animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-label={t(locale, 'emergencyCardTitle')}
          onClick={(e) => {
            e.stopPropagation();
            setEmergencyCardOpen(false);
          }}
        >
          <div
            className="w-full max-w-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-lg overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[var(--border-hairline)] flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm text-[var(--text-primary)] flex items-center gap-1.5" style={{ fontWeight: 500 }}>
                  <ShieldAlert className="w-4 h-4 text-[var(--safe-toxic)] shrink-0" />
                  <span>{t(locale, 'emergencyCardTitle')}</span>
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5" style={{ fontWeight: 400 }}>
                  {t(locale, 'emergencyCardSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmergencyCardOpen(false)}
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition shrink-0"
                aria-label={t(locale, 'closeBtn')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-[var(--border-hairline)] px-4 text-xs">
              {(
                [
                  { title: t(locale, 'emergencyStep1Title'), desc: t(locale, 'emergencyStep1Desc') },
                  { title: t(locale, 'emergencyStep2Title'), desc: t(locale, 'emergencyStep2Desc') },
                  { title: t(locale, 'emergencyStep3Title'), desc: t(locale, 'emergencyStep3Desc') },
                  { title: t(locale, 'emergencyStep4Title'), desc: t(locale, 'emergencyStep4Desc') },
                ] as const
              ).map((step) => (
                <div key={step.title} className="py-3 flex flex-col gap-1">
                  <p className="text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                    {step.title}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed" style={{ fontWeight: 400 }}>
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>

            <div className="px-4 py-3 border-t border-[var(--border-hairline)] bg-[var(--bg-inset)] flex items-center justify-between gap-2">
              <a
                href="tel:119"
                className="px-3 py-2 rounded-md border border-[var(--safe-toxic)] text-[var(--safe-toxic)] hover:opacity-80 text-xs inline-flex items-center gap-1.5 transition"
                style={{ fontWeight: 500 }}
              >
                <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                <span>{t(locale, 'emergencyCall119Btn')}</span>
              </a>
              <button
                type="button"
                onClick={() => setEmergencyCardOpen(false)}
                className="px-3.5 py-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white btn-accent-solid text-xs transition"
                style={{ fontWeight: 500 }}
              >
                {t(locale, 'closeBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SlideDrawer;
