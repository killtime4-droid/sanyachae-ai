import React, { useEffect, useState } from 'react';
import { Archive, BookOpen, ChevronDown, Clock, PhoneCall, RefreshCw, Settings, ShieldCheck, Trash2, Wifi, WifiOff, X } from 'lucide-react';
import { OFFLINE_TOXIC_REFERENCE_PAIRS } from '../utils/offlineToxicReference.ts';
import { formatSystemEventTime, getSystemEventLogs } from '../utils/systemEventLog.ts';

const ESTIMATED_LOCAL_STORAGE_QUOTA_BYTES = 5 * 1024 * 1024; // ~5 MB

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

export interface AppStatusModalProps {
  isOnline: boolean;
  encyclopediaCount: number;
  searchCacheCount: number;
  pendingQueueCount: number;
  totalQueueCount: number;
  todayPhotoCount: number;
  fontScale: 'normal' | 'large';
  onChangeFontScale: (scale: 'normal' | 'large') => void;
  lowPowerMode: boolean;
  onToggleLowPowerMode: (enabled: boolean) => void;
  onResetDisplaySettings: () => void;
  onRunDataIntegrityCheck: () => Promise<{ validCount: number; repairedCount: number }>;
  onOpenEmergencyGuide: () => void;
  onClearSearchCache: () => void;
  onClearOfflineQueue: () => void;
  onClose: () => void;
}

const AppStatusModal: React.FC<AppStatusModalProps> = ({
  isOnline,
  encyclopediaCount,
  searchCacheCount,
  pendingQueueCount,
  totalQueueCount,
  todayPhotoCount,
  fontScale,
  onChangeFontScale,
  lowPowerMode,
  onToggleLowPowerMode,
  onResetDisplaySettings,
  onRunDataIntegrityCheck,
  onOpenEmergencyGuide,
  onClearSearchCache,
  onClearOfflineQueue,
  onClose,
}) => {
  const usedBytes = measureLocalStorageBytes();
  const usedMb = (usedBytes / (1024 * 1024)).toFixed(2);
  const usagePct = Math.min(100, Math.round((usedBytes / ESTIMATED_LOCAL_STORAGE_QUOTA_BYTES) * 100));

  let lastBackupLabel = '기록 없음';
  try {
    const rawBackupTs = localStorage.getItem('sanyachae_last_backup_at_v1');
    if (rawBackupTs) {
      const ts = Number(rawBackupTs);
      if (Number.isFinite(ts) && ts > 0) {
        lastBackupLabel = new Date(ts).toLocaleString('ko-KR', {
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

  const [apiKeyStatus, setApiKeyStatus] = useState<'checking' | 'configured' | 'missing' | 'offline'>(
    isOnline ? 'checking' : 'offline'
  );

  useEffect(() => {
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
  }, [isOnline]);

  const gpsSupported = typeof navigator !== 'undefined' && 'geolocation' in navigator;
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const storageHealthy = usagePct < 80;
  const [integrityResult, setIntegrityResult] = useState<{
    validCount: number;
    repairedCount: number;
  } | null>(null);
  const [checkingIntegrity, setCheckingIntegrity] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [logsOpen, setLogsOpen] = useState<boolean>(false);
  const recentSystemLogs = getSystemEventLogs();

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
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#161D26] border border-white/[0.1] rounded-2xl p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#0F141B] border border-white/[0.08] text-emerald-400/90 flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">앱 상태 점검</h2>
              <p className="text-[11px] text-slate-400">저장소 및 네트워크 진단</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-300 transition"
            title="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2.5">
            <span className="text-slate-400">네트워크 상태</span>
            <span
              className={`font-medium flex items-center gap-1.5 ${
                isOnline ? 'text-emerald-300/90' : 'text-amber-300/90'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnline ? '온라인 연결됨' : '오프라인 모드'}
            </span>
          </div>

          <div className="flex items-center justify-between bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2.5">
            <span className="text-slate-400">내 도감 저장 건수</span>
            <span className="font-mono font-semibold text-slate-100">{encyclopediaCount}건</span>
          </div>

          <div className="flex items-center justify-between bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2.5">
            <span className="text-slate-400">검색 캐시 건수</span>
            <span className="font-mono font-semibold text-slate-200">{searchCacheCount}건 / 최대 30건</span>
          </div>

          <div className="flex items-center justify-between bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2.5">
            <span className="text-slate-400">임시 보관 대기 건수</span>
            <span className="font-mono font-semibold text-amber-300/90">
              미분석 {pendingQueueCount}건{' '}
              <span className="text-slate-500 font-normal">(전체 {totalQueueCount}건)</span>
            </span>
          </div>

          <div className="flex items-center justify-between bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2.5">
            <span className="text-slate-400">오늘 판별 횟수</span>
            <span className="font-mono font-semibold text-emerald-300/90">{todayPhotoCount}회</span>
          </div>

          <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">로컬 저장공간 사용량</span>
              <span className="font-mono text-[11px] font-medium text-slate-200">
                {usedMb} MB <span className="text-slate-500">/ 약 5 MB</span>
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  usagePct >= 85
                    ? 'bg-rose-500/80'
                    : usagePct >= 65
                    ? 'bg-amber-500/80'
                    : 'bg-[#3D8B6E]'
                }`}
                style={{ width: `${Math.max(usagePct, usedBytes > 0 ? 3 : 0)}%` }}
              />
            </div>
          </div>

          {/* Pre-Hike Self-Check List */}
          <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-slate-200">출발 전 자가 점검</span>
            <div className="grid grid-cols-1 gap-1 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">네트워크 연결</span>
                <span className={isOnline ? 'text-emerald-300/90 font-medium' : 'text-amber-300 font-medium'}>
                  {isOnline ? '온라인' : '오프라인'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Gemini API 키</span>
                <span
                  className={
                    apiKeyStatus === 'configured'
                      ? 'text-emerald-300/90 font-medium'
                      : apiKeyStatus === 'missing'
                      ? 'text-rose-300 font-medium'
                      : 'text-slate-400'
                  }
                >
                  {apiKeyStatus === 'configured'
                    ? '설정됨'
                    : apiKeyStatus === 'missing'
                    ? '미설정'
                    : apiKeyStatus === 'checking'
                    ? '확인 중...'
                    : '오프라인(확인 불가)'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">위치(GPS) API</span>
                <span className={gpsSupported ? 'text-emerald-300/90 font-medium' : 'text-amber-300 font-medium'}>
                  {gpsSupported ? '지원됨' : '미지원'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">음성 안내(TTS)</span>
                <span className={ttsSupported ? 'text-emerald-300/90 font-medium' : 'text-amber-300 font-medium'}>
                  {ttsSupported ? '지원됨' : '미지원'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">로컬 저장소 상태</span>
                <span className={storageHealthy ? 'text-emerald-300/90 font-medium' : 'text-amber-300 font-medium'}>
                  {storageHealthy ? `양호 (${usedMb} MB)` : `정리 권장 (${usedMb} MB)`}
                </span>
              </div>
            </div>
          </div>

          {/* Collapsible Recent System Events Diagnostic Log (Max 5, Default: Collapsed) */}
          <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setLogsOpen((prev) => !prev)}
              aria-expanded={logsOpen}
              className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-white/[0.04] transition"
            >
              <span className="text-[11px] font-medium text-slate-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>최근 로그 보기</span>
                <span className="text-[10px] font-mono text-slate-500">
                  ({recentSystemLogs.length}/5)
                </span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  logsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {logsOpen && (
              <div className="px-3.5 pb-3 pt-2 border-t border-white/[0.06] flex flex-col gap-1.5">
                {recentSystemLogs.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    기록된 최근 시스템 이벤트가 없습니다.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {recentSystemLogs.map((entry) => (
                      <li
                        key={entry.id}
                        className="text-[11px] leading-snug text-slate-300 bg-[#161D26] border border-white/[0.06] rounded-lg px-2.5 py-1.5"
                      >
                        <span className="font-mono text-[10px] text-slate-500">
                          {formatSystemEventTime(entry.timestamp)}
                        </span>
                        <span className="text-slate-600 mx-1">·</span>
                        <span
                          className={`font-medium ${
                            entry.type === '판별 실패' || entry.type === '검색 실패'
                              ? 'text-rose-300'
                              : entry.type === '오프라인 차단' || entry.type === 'JSON 파싱 보정'
                              ? 'text-amber-300'
                              : 'text-emerald-300/90'
                          }`}
                        >
                          {entry.type}
                        </span>
                        <span className="text-slate-600 mx-1">·</span>
                        <span className="text-slate-300 break-words">{entry.summary}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2.5">
            <div className="flex flex-col">
              <span className="text-slate-200 font-medium">글자 크기</span>
              <span className="text-[10px] text-slate-500">야외 시인성 조절</span>
            </div>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#161D26] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => onChangeFontScale('normal')}
                aria-pressed={fontScale === 'normal'}
                className={`px-3 py-1 rounded-md text-[11px] font-medium transition ${
                  fontScale === 'normal'
                    ? 'bg-[#2F7A60] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                보통
              </button>
              <button
                type="button"
                onClick={() => onChangeFontScale('large')}
                aria-pressed={fontScale === 'large'}
                className={`px-3 py-1 rounded-md text-[11px] font-medium transition ${
                  fontScale === 'large'
                    ? 'bg-[#2F7A60] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                크게
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2.5">
            <div className="flex flex-col">
              <span className="text-slate-200 font-medium">저전력 현장 모드</span>
              <span className="text-[10px] text-slate-500">진동·자동 음성·애니메이션 절약</span>
            </div>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#161D26] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => onToggleLowPowerMode(false)}
                aria-pressed={!lowPowerMode}
                className={`px-3 py-1 rounded-md text-[11px] font-medium transition ${
                  !lowPowerMode
                    ? 'bg-[#2F7A60] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                꺼짐
              </button>
              <button
                type="button"
                onClick={() => onToggleLowPowerMode(true)}
                aria-pressed={lowPowerMode}
                className={`px-3 py-1 rounded-md text-[11px] font-medium transition ${
                  lowPowerMode
                    ? 'bg-[#2F7A60] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                켜짐
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2">
            <span className="text-[11px] text-slate-400">테마·글자 크기 기본값 복원</span>
            <button
              type="button"
              onClick={onResetDisplaySettings}
              className="px-2.5 py-1 rounded-lg bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.08] text-slate-200 text-[11px] font-medium flex items-center gap-1 transition shrink-0"
              title="도감과 임시 보관함은 유지하고 테마와 글자 크기만 기본값으로 되돌립니다"
            >
              <RefreshCw className="w-3 h-3 text-slate-400" />
              <span>화면 설정 초기화</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 bg-[#0F141B] border border-white/[0.06] rounded-xl px-3.5 py-2">
            <div className="flex flex-col min-w-0">
              <span className="text-[11px] text-slate-400">도감·보관함 무결성 점검</span>
              {integrityResult && (
                <span className="text-[10px] font-mono text-emerald-300/90 mt-0.5">
                  정상 {integrityResult.validCount}건 · 보정 {integrityResult.repairedCount}건
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={checkingIntegrity}
              onClick={handleCheckIntegrity}
              className="px-2.5 py-1 rounded-lg bg-[#161D26] hover:bg-[#1E2733] disabled:opacity-50 border border-white/[0.08] text-slate-200 text-[11px] font-medium flex items-center gap-1 transition shrink-0"
              title="내 도감과 임시 보관함의 필수 필드 누락·손상을 점검하고 자동 보정합니다"
            >
              <ShieldCheck className="w-3 h-3 text-emerald-400/90" />
              <span>{checkingIntegrity ? '점검 중...' : '저장 데이터 점검'}</span>
            </button>
          </div>

          {/* Collapsible 1-Minute Field Usage Guide (Default: Collapsed) */}
          <div className="bg-[#0F141B] border border-white/[0.06] rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setGuideOpen((prev) => !prev)}
              aria-expanded={guideOpen}
              className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-white/[0.04] transition"
            >
              <span className="text-[11px] font-medium text-slate-200 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-emerald-400/90" />
                <span>현장 사용 요약 (1분 가이드)</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  guideOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {guideOpen && (
              <ol className="px-3.5 pb-3 pt-1.5 border-t border-white/[0.06] flex flex-col gap-1.5 text-[11px] text-slate-300 leading-relaxed list-decimal list-inside">
                <li>잎·줄기·뒷면 등 다각도 2~3장 촬영</li>
                <li>자생 환경·생육 상태·감각 태그 선택</li>
                <li>안전 등급(○/△/✕/!) 및 미확인 부위 점검</li>
                <li>오프라인 시 임시 보관 및 내장 독초 대조표 활용</li>
              </ol>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenEmergencyGuide();
            }}
            className="w-full py-2.5 px-3 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] border border-rose-400/25 text-rose-300 font-medium text-xs flex items-center justify-center gap-1.5 transition"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>응급 대처 안내 (오프라인 119)</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onClearSearchCache}
              disabled={searchCacheCount === 0}
              className="py-2.5 px-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 disabled:cursor-not-allowed border border-rose-400/25 text-rose-200 font-medium text-xs flex items-center justify-center gap-1 transition"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>검색 캐시 비우기</span>
            </button>
            <button
              type="button"
              onClick={onClearOfflineQueue}
              disabled={totalQueueCount === 0}
              className="py-2.5 px-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed border border-amber-400/25 text-amber-200 font-medium text-xs flex items-center justify-center gap-1 transition"
              title="내 도감 기록은 유지하고 임시 보관함만 비웁니다"
            >
              <Archive className="w-3.5 h-3.5 shrink-0" />
              <span>임시 보관함 비우기</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-[#0F141B] hover:bg-[#1E2733] border border-white/[0.08] text-slate-200 font-medium text-xs transition"
          >
            닫기
          </button>

          {/* Quiet Version & Offline DB Status Footer */}
          <div className="pt-2.5 mt-0.5 border-t border-white/[0.06] flex flex-col gap-0.5 text-[10px] text-slate-500">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-400">산야채-ai · Field Guide v6.5 (출시 준비 1차 - Capacitor)</span>
              <span className="font-mono shrink-0">
                독초·독버섯 {OFFLINE_TOXIC_REFERENCE_PAIRS.length}종 내장
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>최근 백업 시각</span>
              <span className="font-mono text-slate-400">{lastBackupLabel}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AppStatusModal;
