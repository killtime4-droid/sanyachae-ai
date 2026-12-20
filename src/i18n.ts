/**
 * Zero-dependency, 100% offline i18n dictionary (Korean / English)
 * with automatic device language detection (`navigator.language`).
 * Falls back safely to Korean without altering built-in Korean safety DB records.
 */

export type AppLocaleSetting = 'auto' | 'ko' | 'en';
export type ResolvedLocale = 'ko' | 'en';

export const LOCALE_STORAGE_KEY = 'sanyachae_locale_v1';

export function getInitialLocaleSetting(): AppLocaleSetting {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'auto' || saved === 'ko' || saved === 'en') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'auto';
}

export function saveLocaleSetting(setting: AppLocaleSetting): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, setting);
  } catch {
    // ignore
  }
}

export function resolveLocale(setting: AppLocaleSetting): ResolvedLocale {
  if (setting === 'ko' || setting === 'en') return setting;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
      return navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en';
    }
  } catch {
    // ignore
  }
  return 'ko';
}

export function getActiveLocale(): ResolvedLocale {
  return resolveLocale(getInitialLocaleSetting());
}

const KO_DICT = {
  // Header
  appTitle: '산야채 AI',
  appSubtitle: '산나물·약초·버섯 식별 도감',
  offlineBadge: '오프라인',
  onlineLabel: '온라인',
  openDrawerAria: '설정 및 메뉴 열기',

  // Bottom Arch Dock
  tabSearch: '통합 검색',
  tabArchive: '내 도감',
  tabCapture: '촬영',
  tabToxic: '독초 대조',
  tabStats: '안전 통계',
  newIdentifyAria: '새 판별 시작 (다각도 촬영)',

  // Common Actions
  identifyBtn: '판별하기',
  saveDraftBtn: '임시 보관',
  saveDraftFullBtn: '임시 보관함에 저장',
  searchBtn: '검색',
  copiedBtn: '복사됨',
  copyBtn: '복사',
  saveBtn: '저장',
  cancelBtn: '취소',
  closeBtn: '닫기',
  expandAll: '모두 펼치기',
  collapseAll: '모두 접기',
  startIdentifyBtn: '식별 시작하기',
  startNewIdentifyBtn: '새 판별 시작하기',

  // Slide Drawer
  drawerTitle: '설정 및 도구',
  drawerSectionDisplay: '화면 및 현장 환경',
  drawerLanguage: '언어',
  langAuto: '자동',
  langKo: '한국어',
  langEn: 'EN',
  drawerTheme: '화면 테마',
  themeToDark: '라이트 → 다크',
  themeToLight: '다크 → 라이트',
  drawerFontSize: '글자 크기',
  fontNormal: '보통',
  fontLarge: '크게',
  drawerLowPower: '저전력 현장 모드',
  drawerLowPowerSub: '진동·음성·모션 절약',
  drawerWakeLock: '화면 켜둠 유지',
  drawerWakeLockSub: '판별·비교 중 자동 꺼짐 방지',
  drawerWakeLockUnsupported: '미지원 기기',
  drawerWakeLockLowPower: '저전력 모드 연동 꺼짐',
  toggleOff: '꺼짐',
  toggleOn: '켜짐',
  drawerApiKey: 'Gemini API 키',
  apiKeyUnset: '미설정',
  apiKeyChange: '변경',
  apiKeyRegister: '등록',
  apiKeyDelete: '삭제',
  drawerSectionBackup: '임시 보관 및 데이터 백업',
  drawerOfflineQueue: '오프라인 임시 보관함',
  drawerBackupFull: '전체 도감 백업 (JSON)',
  drawerBackupLight: '경량 백업 (텍스트·좌표)',
  drawerExportCsv: 'CSV 내보내기',
  drawerRestore: '백업 파일 복원',
  drawerBackupInterval: '백업 알림 주기',
  drawerSectionDiag: '진단 및 현장 안내',
  drawerSelfCheck: '출발 전 자가 점검',
  drawerRecentLogs: '최근 로그 보기',
  drawerFieldGuide: '현장 사용 요약',
  drawerIntegrity: '저장 데이터 무결성 점검',
  drawerSectionSafety: '안전 및 초기화',
  drawerCompanionSafety: '동행 안전 · 비상 신호',
  drawerEmergency119: '응급 대처 안내 (오프라인 119)',
  drawerDisclaimer: '안전 면책 안내 다시 보기',
  drawerClearCache: '검색 캐시 비우기',
  drawerClearQueue: '임시 보관함 비우기',
  drawerResetDisplay: '화면 설정 초기화',
  drawerCheckUpdate: '최신 버전 확인',
  drawerUpdating: '갱신 중...',
  drawerLastBackup: '최근 백업',

  // Empty States & Section Headings
  emptyArchiveTitle: '저장된 도감 기록이 없습니다.',
  emptyArchiveSub: '다각도 촬영 또는 통합 검색으로 식별을 완료하면 이곳에 자동 기록됩니다.',
  emptyStatsTitle: '아직 집계할 도감 기록이 없습니다.',
  emptyStatsSub: '하단 중앙 + 버튼으로 촬영하거나 통합 검색을 이용하면 통계가 자동 집계됩니다.',
  emptyToxicTitle: '일치하는 내장 독초·독버섯 항목이 없습니다.',
  emptyLogsText: '기록된 최근 시스템 이벤트가 없습니다.',
  toxicPageTitle: '오프라인 독초·독버섯 대조표',
  statsPageTitle: '안전 통계 및 활동 요약',
  statsPageSub: '로컬 도감 기록 기반 안전 등급 분포와 빈도 순위',
  kpiTotalRecords: '총 기록',
  kpiRecheckPending: '재확인 대기',
} as const;

export type I18nKey = keyof typeof KO_DICT;

const EN_DICT: Record<I18nKey, string> = {
  // Header
  appTitle: 'Sanyachae AI',
  appSubtitle: 'Wild Plant · Herb · Mushroom Field Guide',
  offlineBadge: 'Offline',
  onlineLabel: 'Online',
  openDrawerAria: 'Open settings and menu',

  // Bottom Arch Dock
  tabSearch: 'Search',
  tabArchive: 'Archive',
  tabCapture: 'Scan',
  tabToxic: 'Look-alikes',
  tabStats: 'Stats',
  newIdentifyAria: 'Start new identification',

  // Common Actions
  identifyBtn: 'Identify',
  saveDraftBtn: 'Save Draft',
  saveDraftFullBtn: 'Save to Offline Queue',
  searchBtn: 'Search',
  copiedBtn: 'Copied',
  copyBtn: 'Copy',
  saveBtn: 'Save',
  cancelBtn: 'Cancel',
  closeBtn: 'Close',
  expandAll: 'Expand All',
  collapseAll: 'Collapse All',
  startIdentifyBtn: 'Start Identification',
  startNewIdentifyBtn: 'Start New Scan',

  // Slide Drawer
  drawerTitle: 'Settings & Tools',
  drawerSectionDisplay: 'Display & Field Mode',
  drawerLanguage: 'Language',
  langAuto: 'Auto',
  langKo: '한국어',
  langEn: 'EN',
  drawerTheme: 'Theme',
  themeToDark: 'Light → Dark',
  themeToLight: 'Dark → Light',
  drawerFontSize: 'Text Size',
  fontNormal: 'Normal',
  fontLarge: 'Large',
  drawerLowPower: 'Low-Power Field Mode',
  drawerLowPowerSub: 'Reduce haptics, voice & motion',
  drawerWakeLock: 'Keep Screen Awake',
  drawerWakeLockSub: 'Prevent sleep while reviewing',
  drawerWakeLockUnsupported: 'Not supported',
  drawerWakeLockLowPower: 'Off in Low-Power mode',
  toggleOff: 'Off',
  toggleOn: 'On',
  drawerApiKey: 'Gemini API Key',
  apiKeyUnset: 'Not set',
  apiKeyChange: 'Edit',
  apiKeyRegister: 'Add',
  apiKeyDelete: 'Remove',
  drawerSectionBackup: 'Offline Queue & Backup',
  drawerOfflineQueue: 'Offline Photo Queue',
  drawerBackupFull: 'Full Backup (JSON)',
  drawerBackupLight: 'Light Backup (Text & GPS)',
  drawerExportCsv: 'Export CSV',
  drawerRestore: 'Restore Backup',
  drawerBackupInterval: 'Backup Reminder',
  drawerSectionDiag: 'Diagnostics & Field Guide',
  drawerSelfCheck: 'Pre-Hike Self-Check',
  drawerRecentLogs: 'Recent System Logs',
  drawerFieldGuide: '1-Min Field Guide',
  drawerIntegrity: 'Data Integrity Check',
  drawerSectionSafety: 'Safety & Maintenance',
  drawerCompanionSafety: 'Companion Safety · SOS',
  drawerEmergency119: 'Emergency Guide (Offline 119)',
  drawerDisclaimer: 'View Safety Disclaimer',
  drawerClearCache: 'Clear Search Cache',
  drawerClearQueue: 'Clear Offline Queue',
  drawerResetDisplay: 'Reset Display Settings',
  drawerCheckUpdate: 'Check Updates',
  drawerUpdating: 'Updating...',
  drawerLastBackup: 'Last Backup',

  // Empty States & Section Headings
  emptyArchiveTitle: 'No saved archive records yet.',
  emptyArchiveSub: 'Completed scans and searches are automatically saved here for offline viewing.',
  emptyStatsTitle: 'No records available for statistics yet.',
  emptyStatsSub: 'Tap the center + button to scan or search to start building your field stats.',
  emptyToxicTitle: 'No matching built-in toxic look-alikes found.',
  emptyLogsText: 'No recent system events recorded.',
  toxicPageTitle: 'Offline Toxic Look-alike Reference',
  statsPageTitle: 'Safety Stats & Activity',
  statsPageSub: 'Safety grade ratio and frequency ranking from your local archive',
  kpiTotalRecords: 'Total Records',
  kpiRecheckPending: 'Recheck Pins',
};

export function t(locale: ResolvedLocale, key: I18nKey): string {
  return (locale === 'en' ? EN_DICT[key] : KO_DICT[key]) || KO_DICT[key];
}
