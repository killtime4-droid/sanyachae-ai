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

  // Scan (Photo) Screen
  scanTitle: '다각도 사진 촬영 (최대 3장)',
  scanReady: '판별 준비 완료',
  scanRecFirst: '권장 첫 부위:',
  scanRecNext: '권장 추가 부위:',
  scanTakePhoto: '카메라 촬영',
  scanChooseGallery: '갤러리 선택',
  scanReplacePhoto: '교체',
  scanRetakePhoto: '다시 촬영',
  scanDeletePhoto: '사진 삭제',
  scanHabitatTitle: '자생 환경 태그 (선택)',
  scanLoadPrevTags: '직전 조건 불러오기',
  scanClearSelection: '선택 해제',
  scanScaleTitle: '크기(스케일) 기준 (선택)',
  scanGrowthTitle: '생육 상태 (선택)',
  scanSensoryTitle: '현장 감각 입력 (향·진액·촉감, 선택)',
  scanSensoryScent: '향',
  scanSensorySap: '진액',
  scanSensoryTexture: '촉감',
  scanRegisteredPhotos: '등록된 사진',
  scanOnePhotoHint: '1장만 등록해도 바로 판별 가능',
  scanResetAll: '사진·태그 초기화',
  scanVoiceBtn: '음성',
  scanStopBtn: '중지',
  searchRecentTitle: '최근 검색',
  searchPopularTitle: '추천 검색어',
  searchPageHeading: '산나물·버섯·약초 통합 검색',
  searchPlaceholder: '예: 곰취 효능, 인삼, 능이버섯',
  searchLoadingSub: '백과사전 및 식생 데이터 대조 중...',
  searchOfflineGuideTitle: '주의 독초·독버섯 빠른 대조',
  searchOfflineGuideSub: '오프라인 내장 · 국내 오식 다발 대표 10종',
  clearResetAllBtn: '새로 시작 / 전체 초기화',
  clearResetConfirm: '등록한 사진과 선택 태그를 초기화할까요?',
  clearResetDoneToast: '처음부터 새로 시작하도록 초기화되었습니다.',
  errIdentifyFailed: '판별 요청 실패',
  errOfflineTitle: '오프라인 상태 · 사진·태그 유지됨',
  errTimeoutTitle: '산속 약신호 · 응답 시간 초과',
  errCauseJsonParse: '원인: 응답 JSON 형식 오류',
  errCauseApiKeyMissing: '원인: API 키 미설정',
  errCauseApiKeyInvalid: '원인: API 키 인증 오류',
  errCauseQuotaExceeded: '원인: 호출 한도 초과(429)',
  errCauseServerBusy: '원인: AI 서버 혼잡(503)',
  errCauseTimeout: '원인: 응답 시간 초과',
  errCauseOffline: '원인: 오프라인 상태',
  errCauseNetwork: '원인: 네트워크 연결 오류',
  errCauseUnknown: '원인: 서버 응답 오류',
  retryIdentifyBtn: '다시 판별',
  saveToDraftsBtn: '임시 보관함에 저장',
  viewOfflineToxicBtn: '오프라인 독초 대조표 보기',
  searchErrorHeading: '오류 발생',
  loadingStep1: '1. 사진·현장 태그 정리 중',
  loadingStep2: '2. 형태 및 유사 종 대조 중',
  loadingStep3: '3. 독성·안전 교차 검증 중',
  loadingInProgress: '진행 중',
  openQueueBtn: '보관함 열기',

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

  // 3-Stage Hybrid DB & Public Wiki
  sourceLocalDb: '검증됨 (로컬 DB)',
  sourcePlantsDb: '공공 식물 DB (오프라인)',
  sourcePublicWiki: '참고 (공개 백과)',
  sourceAiScan: 'AI 추정 (Gemini)',
  checkLookalikesGuideBtn: '독초 대조표에서 구별법 확인',
  toxicCrossMatchCaption: '혼동 주의 독초·독버섯 감지',
  sourceCreditWiki: '출처: Wikimedia/Wikipedia',
  wikiLoadingPhoto: '표본 사진 조회 중...',
  wikiLoadingSub: 'Wikimedia / Wikipedia 공용 DB 조회',
  wikiFallbackPlaceholder: '표본 사진 없음 (오프라인·미등록)',
  wikiFallbackHint: '아래 텍스트 특징과 [구글 이미지 비교]를 참고하세요.',
  deepAiAnalyzeBtn: 'AI 정밀 분석',
  deepAiAnalyzeTitle: 'Gemini AI로 더 상세한 효능·손질법·독성 분석을 요청합니다',
  toastLocalDbHit: '내장 로컬 DB에서 즉시 불러왔습니다. (API 호출 없음)',
  toastPlantsDbHit: '오프라인 공공 식물 DB에서 불러왔습니다. 식용 여부는 반드시 교차 확인하세요.',
  toastPublicWikiHit: '무료 공개 백과(Wikipedia)에서 정보를 불러왔습니다.',
  toastPublicWikiCached: '저장된 공개 백과 캐시에서 즉시 불러왔습니다.',
  hybridSearchingWiki: '공개 백과(Wikipedia)에서 검색 중...',

  // Result Card UI, Accordions, Checklist & Actions
  rcTranslatingEn: '영문으로 자동 변환 중...',
  rcBriefing30s: '30초 브리핑',
  rcBriefingStop: '브리핑 중지',
  rcListenSummary: '요약 듣기',
  rcStopAudio: '중지',
  rcConclusion: '결론',
  rcDistinctionRule: '구별 기준',
  rcRecAction: '권장 조치',
  rcCrossConfidence: '교차 검증 신뢰도',
  rcEdibilityVerdict: '식용 판정',
  rcVoiceGuide: '음성 안내',
  rcVoiceStop: '음성 중지',
  rcAiMatchRate: 'AI 판별 일치도',
  rcMatchLabel: '일치도',
  rcSeasonWarningTitle: '계절·시기 교차 검증 경고',
  rcSeasonMismatchBadge: '제철 불일치 감지',
  rcBasisHeading: '판별 근거 및 식생 특징',
  rcLargeView: '크게 보기',
  rcAnalysisDetails: '분석 상세 항목',
  rcToxicSectionTitle: '유사 독성 종 구별 기준',
  rcToxicConfusionRisk: '혼동 위험',
  rcToxicTopPriority: '안전을 위해 최우선 확인 필요',
  rcQuickDiffTitle: '결정적 1줄 차이 대조표',
  rcQuickDiffCol: '구분',
  rcToxicDefaultName: '유사 독초',
  rcSideBySideTitle: '실물 표본 좌우 비교 (대조)',
  rcWikimediaSpecimen: '위키미디어 공용 표본',
  rcTargetLabel: '식별 대상',
  rcTargetBadge: '식별 대상 표본',
  rcToxicBadge: '유사 독초 표본',
  rcViewGuideLink: '도감 보기',
  rcChecklistTitle: '현장 2중 확인',
  rcChecklistDone: '확인 완료',
  rcChecklistPending: '확인 미완료',
  rcChecklistCompleteHint: '현장 2중 확인 완료 · 기록을 도감에 안전하게 남겨두세요',
  rcSavedToArchive: '도감 저장됨',
  rcSaveToArchive: '내 도감에 저장',
  rcAccDetailsTitle: '상세 정보 (제철·서식지·효능·보관법)',
  rcAccDetailsSub: '자생 환경, 채취 시기, 보관 방법',
  rcAccDonguiTitle: '동의보감(東醫寶鑑) 전통 약성',
  rcAccDonguiSub: '성질·맛(氣味), 귀경(작용 장기), 전통 효능, 금기 체질',
  rcAccPrepTitle: '손질법 & 섭취 전처리 가이드',
  rcBlanchTime: '데치는 시간',
  rcSoakTime: '우리는 시간',
  rcPrepWarningPrefix: '전처리 주의:',
  rcNotApplicable: '해당 없음',
  rcNoneLabel: '없음',
  rcAccRecipeTitle: '추천 전통 레시피',
  rcIngredients: '필요 재료',
  rcCookingSteps: '단계별 조리법',
  rcAccPreservationTitle: '장기 보관 & 가공 가이드 (장아찌·건나물·담금주)',
  rcAccPreservationSub: '오랫동안 맛있고 안전하게 즐기는 보존법',
  rcAccCandidatesTitle: '연관 산나물·버섯 후보',
  rcAccCandidatesSub: '클릭 시 해당 품목으로 즉시 검색',
  rcAccFollowupTitle: '상세 질의응답',
  rcAccFollowupSub: '현재 판별 결과를 기준으로 추가 확인 사항을 질의합니다',
  rcFieldGuideReply: '필드 가이드 응답',
  rcSendBtn: '전송',
  rcFieldActionLabel: '현장 조치 상태',
  rcShareCompanionBtn: '일행 공유 복사',
  rcCopyInquiryBtn: '문의용 요약 복사',
  rcEmergencyGuideBtn: '응급 대처 안내 (오프라인 119 · 수칙)',
  rcSaveConfirmTitle: '기록용 저장 안전 확인',
  rcSaveForRecordBtn: '기록용으로 저장',
  rcReferencePhoto: '참고 사진',
  rcCapturedPhoto: '촬영 사진',
  rcScanCompareTitle: '촬영 사진 · 참고 사진 비교',
  rcScanCompareSub: '육안 대조',
  rcToxicLookalikePhotoTitle: '닮은 독초 비교 사진',
  rcSourceLabel: '출처',
  sourceWikimediaCommons: '위키미디어 공용',
  sourceWikipedia: '위키백과',
  sourceLocalPhoto: '로컬 표본',
  rcTapToEnlarge: '클릭하여 크게 보기',
  rcCompareWithPhotoHint: '촬영 사진과 형태·색상을 나란히 대조하세요',

  // Self-Accumulating Local DB & Accuracy Feedback Loop (군림 63차)
  saveToLocalDbBtn: '로컬 DB에 저장',
  savedToLocalDbBtn: '로컬 DB 저장됨',
  toastSavedToLocalDb: '오프라인 로컬 DB에 저장했습니다. 다음부터 오프라인에서도 즉시 조회됩니다.',
  toastUserLocalDbHit: '직접 축적한 로컬 DB에서 즉시 불러왔습니다. (API 호출 없음)',
  userOverrideAppliedBadge: '사용자 수정 반영됨',
  feedbackSectionTitle: '정확도 피드백',
  feedbackAccurate: '정확함',
  feedbackNeedsInfo: '정보 보완 필요',
  feedbackEdit: '이름·내용 수정',
  feedbackRecordedToast: '정확도 피드백이 로컬에 기록되었습니다.',
  feedbackEditTitle: '종 정보 직접 보정 (다음 조회 시 최우선 반영)',
  feedbackNameKoLabel: '한국어 이름',
  feedbackNameEnLabel: '영문 이름',
  feedbackSummaryKoLabel: '요약 (한국어)',
  feedbackSummaryEnLabel: '요약 (영문)',
  feedbackCautionKoLabel: '주의사항 (한국어)',
  feedbackCautionEnLabel: '주의사항 (영문)',
  feedbackSaveBtn: '수정 저장',
  feedbackCancelBtn: '취소',
  feedbackOverrideSavedToast: '수정 내용이 저장되었습니다. 같은 종을 다시 볼 때 우선 반영됩니다.',
  drawerUserDbTitle: '자가 진화 DB 현황',
  drawerExportUserDbBtn: '내 DB JSON 내보내기',
  drawerExportUserDbDoneToast: '자가 축적 로컬 DB JSON 백업 파일을 내보냈습니다.',
  drawerExportUserDbEmptyToast: '내보낼 로컬 축적 종 또는 수정 피드백이 없습니다.',

  // Constellation Phase 1: Safety Conflict Auto-Block & Integrity Audit (성좌 1차)
  safetyGuardEnforcedBadge: '안전 검증: 기본 DB 독초 경고 우선 적용',
  drawerConstellationTitle: '성좌 안전 검증',
  drawerRunIntegrityBtn: '무결성 점검 실행',
  drawerIntegrityNotRun: '점검 전',
  toastIntegrityDone: '성좌 무결성 점검을 완료했습니다.',

  // Constellation Phase 2: GBIF Taxonomy Verification (성좌 2차)
  gbifVerifiedBadge: 'GBIF 학명 검증',
  gbifTaxonomyLabel: 'GBIF 분류',
  gbifChecking: 'GBIF 분류 대조 중...',
  gbifFamilyLabel: '과',
  gbifGenusLabel: '속',
  gbifAcceptedNameLabel: '정명',
  gbifSynonymLabel: '이명',
  gbifUnverifiedLabel: '미확인',
  gbifOfflineLabel: '오프라인',

  // Constellation Phase 3: Pl@ntNet + Gemini Dual Cross-Check (성좌 3차)
  crossCheckMismatchTitle: '판별 불일치 — 채취 금지 / 전문가 확인 필요',
  crossCheckMismatchSub: '두 AI 모델이 서로 다른 학명을 지목했습니다. 절대 섭취하지 말고 실물을 전문가와 재확인하세요.',
  crossCheckMatchedTitle: '이중 교차 판별 일치 (Gemini · Pl@ntNet)',
  crossCheckSingleLabel: '단일 모델 판별 (Gemini)',
  crossCheckGeminiLabel: 'Gemini 제안',
  crossCheckPlantNetLabel: 'Pl@ntNet 제안',
  drawerPlantNetKeyTitle: 'Pl@ntNet API 키 (선택 · 하루 500건 무료)',
  drawerPlantNetKeyPlaceholder: 'Pl@ntNet API 키 입력',
  drawerPlantNetKeySavedToast: 'Pl@ntNet API 키가 로컬 기기에 저장되었습니다.',
  drawerPlantNetKeyDeletedToast: '저장된 Pl@ntNet API 키를 삭제했습니다.',
  drawerPlantNetKeyHint: '입력 시 사진 판별에서 Gemini와 Pl@ntNet을 동시에 교차 검증합니다.',

  // Constellation Phase 4: Feedback Prompt Injection & External Expert Links (성좌 4차)
  expertVerifyHeading: '외부 전문가 교차 확인',
  expertVerifyPriorityHeading: '주의 — 외부 전문가·도감 교차 확인 권장',
  expertInatLink: 'iNaturalist 관측·전문가 확인',
  expertGbifLink: 'GBIF 분류·분포 상세',
  drawerInjectedRulesLabel: '주입 규칙',

  // Immortal Phase 1: JSON Backup, Safe Merge Restore & Cache Lifecycle (영속 1차)
  drawerImmortalTitle: '영속 백업·캐시',
  drawerImmortalBackupBtn: 'JSON 백업',
  drawerImmortalRestoreBtn: 'JSON 복원',
  drawerImmortalPruneBtn: '오래된 캐시 정리',
  toastImmortalBackupDone: '자가 진화 DB·캐시 JSON 백업 파일을 저장했습니다. (API 키 제외)',
  toastImmortalBackupFail: '백업 파일 생성에 실패했습니다.',
  toastImmortalRestoreInvalidJson: '올바른 JSON 파일이 아닙니다. 백업 파일을 다시 확인해 주세요.',
  toastImmortalRestoreInvalidSchema: '지원하지 않는 백업 형식입니다. 필수 키(userSpeciesDb/userOverrides/gbifCache)가 없습니다.',
  toastImmortalPruneNone: '정리할 90일 초과 GBIF 캐시가 없습니다.',

  // Immortal Phase 2: Offline Queue Recovery Batch Scan & System Diagnostic Report (영속 2차)
  queueBatchScanBtn: '일괄 판별',
  queueBatchScanningLabel: '일괄 판별 중',
  queueNoPendingAlert: '판별할 대기 항목이 없습니다. 모든 항목이 이미 완료되었습니다.',
  drawerCopyDiagBtn: '진단 리포트 복사',
  toastDiagCopied: '시스템 진단 리포트가 클립보드에 복사되었습니다. (API 키 원문 제외)',
  toastDiagCopyFail: '진단 리포트 복사에 실패했습니다.',

  // Immortal Phase 3: Storage Auto-Heal & Field Readiness Summary (영속 3차)
  drawerFieldReadinessTitle: '현장 준비 상태',
  fieldReadinessDbReady: '오프라인 DB 준비됨',
  fieldReadinessGuardActive: '안전 검증 활성',
  fieldReadinessApiKey: 'API 키',
  fieldReadinessSet: '설정됨',
  fieldReadinessUnset: '미설정',
  toastStorageAutoHealed: '저장 공간 부족으로 오래된 캐시를 자동 정리하고 저장을 복구했습니다.',

  // Commercial Phase 1: Firebase Firestore & Identify Mode Status (상용화 1차)
  cloudDbLabel: '클라우드 DB',
  cloudDbConnected: 'Firebase 연결됨',
  cloudDbUnset: 'Firebase 미설정',
  identifyModeLabel: '판별 모드',
  identifyModePersonalKey: '개인 키',
  identifyModeProxy: '프록시',
  identifyModeOffline: '오프라인',

  // Constellation Phase 5: Smart Chosung Filter & Offline Field Notes (성좌 5차)
  filterChipAll: '전체',
  filterChipEdible: '식용',
  filterChipCaution: '주의',
  filterChipToxic: '독초',
  filterChipMine: '내 기록',
  smartSearchHint: '초성(예: ㄱㅊ) 또는 이름으로 로컬 DB 즉시 검색',
  smartFilterEmpty: '조건에 일치하는 로컬 종이 없습니다.',
  fieldNotesTitle: '오프라인 현장 메모',
  fieldNotesAddBtn: '메모 추가',
  fieldNotesEmpty: '아직 등록된 현장 메모가 없습니다.',
  fieldNotesDateLabel: '발견 날짜',
  fieldNotesSeasonLabel: '계절',
  fieldNotesHabitatLabel: '서식 환경',
  fieldNotesMemoLabel: '간단 메모',
  fieldNotesMemoPlaceholder: '군락 위치, 잎 특징, 채취 여부 등 간단 메모',
  fieldNotesEditBtn: '수정',
  fieldNotesDeleteBtn: '삭제',
  fieldNotesSavedToast: '현장 메모가 오프라인 기록장에 저장되었습니다.',
  fieldNotesDeletedToast: '현장 메모를 삭제했습니다.',
  seasonSpring: '봄',
  seasonSummer: '여름',
  seasonAutumn: '가을',
  seasonWinter: '겨울',
  habitatShade: '음지',
  habitatSun: '양지',
  habitatValley: '계곡',
  habitatRidge: '능선',
  offlineNoApiReadiness: '오프라인 도감 활성 · API 미사용 모드',

  // Immortal Phase 5: Storage Breakdown, Cache-Only Clear & Offline Emergency Safety Card (영속 5차)
  drawerClearCacheOnlyBtn: '캐시만 정리',
  toastClearCacheOnlyDone: '임시 캐시만 정리했습니다. 내 도감·수정 기록·현장 메모는 그대로 보존됩니다.',
  drawerEmergencyCardBtn: '비상 안전 카드',
  drawerEmergencyCardSub: '오프라인 즉시 열람 · 119 응급 행동 요령',
  emergencyCardTitle: '오프라인 비상 안전 카드',
  emergencyCardSubtitle: '독초·독버섯 오식 의심 시 즉시 행동 요령',
  emergencyStep1Title: '1. 즉시 119 연락 및 응급실 이동',
  emergencyStep1Desc: '구토·복통·어지럼증이 약하더라도 지체 없이 119에 신고하고, 섭취 시각과 대략적인 섭취량을 전달하세요.',
  emergencyStep2Title: '2. 섭취물 실물·사진 보관',
  emergencyStep2Desc: '남은 식물·버섯 실물, 조리 전 촬영 사진, 토사물 일부를 지퍼백 등에 보관해 의료진에게 제시하세요.',
  emergencyStep3Title: '3. 억지로 구토 유도 금지',
  emergencyStep3Desc: '의식이 흐리거나 독성 성분이 불명확할 때 억지로 토하게 하면 기도 흡인·식도 손상 위험이 커집니다.',
  emergencyStep4Title: '4. 동반자 확인 및 민간요법 금지',
  emergencyStep4Desc: '함께 섭취한 동반자도 증상 유무와 관계없이 함께 진료를 받으세요. 소금물·우유 등 검증되지 않은 처치는 피하세요.',
  emergencyCall119Btn: '119 응급 전화 걸기',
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

  // Scan (Photo) Screen
  scanTitle: 'Multi-angle Photo Scan (Max 3)',
  scanReady: 'Ready to identify',
  scanRecFirst: 'Recommended 1st angle:',
  scanRecNext: 'Recommended next angle:',
  scanTakePhoto: 'Take Photo',
  scanChooseGallery: 'Choose Gallery',
  scanReplacePhoto: 'Replace',
  scanRetakePhoto: 'Retake',
  scanDeletePhoto: 'Remove photo',
  scanHabitatTitle: 'Habitat Tags (Optional)',
  scanLoadPrevTags: 'Load Previous',
  scanClearSelection: 'Clear',
  scanScaleTitle: 'Size Scale (Optional)',
  scanGrowthTitle: 'Growth Stage (Optional)',
  scanSensoryTitle: 'Field Sensory Notes (Scent · Sap · Texture, Optional)',
  scanSensoryScent: 'Scent',
  scanSensorySap: 'Sap',
  scanSensoryTexture: 'Texture',
  scanRegisteredPhotos: 'Photos added',
  scanOnePhotoHint: 'Ready to identify with just 1 photo',
  scanResetAll: 'Reset Photos & Tags',
  scanVoiceBtn: 'Voice',
  scanStopBtn: 'Stop',
  searchRecentTitle: 'Recent Searches',
  searchPopularTitle: 'Suggested Searches',
  searchPageHeading: 'Wild Plant, Mushroom & Herb Search',
  searchPlaceholder: 'e.g., wild greens, ginseng, mushrooms',
  searchLoadingSub: 'Cross-checking field guide & flora data...',
  searchOfflineGuideTitle: 'Toxic Look-alikes Quick Guide',
  searchOfflineGuideSub: 'Offline · 10 Common Misidentified Species',
  clearResetAllBtn: 'Clear Photos / Reset All',
  clearResetConfirm: 'Reset uploaded photos and selected tags?',
  clearResetDoneToast: 'Reset complete. Ready to start fresh.',
  errIdentifyFailed: 'Identification Failed',
  errOfflineTitle: 'Offline · Photos & Tags Preserved',
  errTimeoutTitle: 'Weak Signal · Request Timeout',
  errCauseJsonParse: 'Cause: Invalid JSON format',
  errCauseApiKeyMissing: 'Cause: API key not configured',
  errCauseApiKeyInvalid: 'Cause: Invalid API key',
  errCauseQuotaExceeded: 'Cause: Quota exceeded (429)',
  errCauseServerBusy: 'Cause: AI server busy (503)',
  errCauseTimeout: 'Cause: Request timed out',
  errCauseOffline: 'Cause: Offline',
  errCauseNetwork: 'Cause: Network error',
  errCauseUnknown: 'Cause: Server response error',
  retryIdentifyBtn: 'Retry',
  saveToDraftsBtn: 'Save to Drafts',
  viewOfflineToxicBtn: 'View Offline Toxic Guide',
  searchErrorHeading: 'Error',
  loadingStep1: '1. Preparing photos & field tags',
  loadingStep2: '2. Matching morphology & look-alikes',
  loadingStep3: '3. Cross-checking toxicity & safety',
  loadingInProgress: 'Running',
  openQueueBtn: 'Open Queue',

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

  // 3-Stage Hybrid DB & Public Wiki
  sourceLocalDb: 'Verified (Local DB)',
  sourcePlantsDb: 'Public Plant DB (Offline)',
  sourcePublicWiki: 'Reference (Public Wiki)',
  sourceAiScan: 'AI Estimate (Gemini)',
  checkLookalikesGuideBtn: 'Check Look-alikes Guide',
  toxicCrossMatchCaption: 'Look-alike hazard detected',
  sourceCreditWiki: 'Source: Wikimedia/Wikipedia',
  wikiLoadingPhoto: 'Loading reference photo...',
  wikiLoadingSub: 'Querying Wikimedia / Wikipedia public DB',
  wikiFallbackPlaceholder: 'No reference photo (offline or unavailable)',
  wikiFallbackHint: 'Compare using the field guide traits or Google Image Search below.',
  deepAiAnalyzeBtn: 'Deep AI Analysis',
  deepAiAnalyzeTitle: 'Run Gemini AI for deeper safety, prep, and look-alike analysis',
  toastLocalDbHit: 'Loaded instantly from Local DB (no API call).',
  toastPlantsDbHit: 'Loaded from the offline public plant DB. Always cross-check edibility.',
  toastPublicWikiHit: 'Loaded from free Public Wiki (Wikipedia).',
  toastPublicWikiCached: 'Loaded instantly from cached Public Wiki.',
  hybridSearchingWiki: 'Searching Public Wiki (Wikipedia)...',

  // Result Card UI, Accordions, Checklist & Actions
  rcTranslatingEn: 'Auto-translating details to English...',
  rcBriefing30s: '30s Briefing',
  rcBriefingStop: 'Stop Briefing',
  rcListenSummary: 'Listen',
  rcStopAudio: 'Stop',
  rcConclusion: 'Verdict',
  rcDistinctionRule: 'Key Trait',
  rcRecAction: 'Action',
  rcCrossConfidence: 'Cross-check Reliability',
  rcEdibilityVerdict: 'Safety Grade',
  rcVoiceGuide: 'Read Aloud',
  rcVoiceStop: 'Stop Audio',
  rcAiMatchRate: 'AI Match Confidence',
  rcMatchLabel: 'Match',
  rcSeasonWarningTitle: 'Seasonal Cross-check Warning',
  rcSeasonMismatchBadge: 'Out-of-season detected',
  rcBasisHeading: 'Identification Basis & Traits',
  rcLargeView: 'Large Text',
  rcAnalysisDetails: 'Detailed Field Sections',
  rcToxicSectionTitle: 'Toxic Look-alike Distinction',
  rcToxicConfusionRisk: 'Confusion risk',
  rcToxicTopPriority: 'Top priority safety check required',
  rcQuickDiffTitle: 'Key 1-Line Differences',
  rcQuickDiffCol: 'Feature',
  rcToxicDefaultName: 'Toxic Look-alike',
  rcSideBySideTitle: 'Side-by-Side Reference Specimens',
  rcWikimediaSpecimen: 'Wikimedia Commons Specimen',
  rcTargetLabel: 'Identified Target',
  rcTargetBadge: 'Target Specimen',
  rcToxicBadge: 'Toxic Look-alike Specimen',
  rcViewGuideLink: 'Open Entry',
  rcChecklistTitle: 'Field Double-Check List',
  rcChecklistDone: 'Completed',
  rcChecklistPending: 'Pending',
  rcChecklistCompleteHint: 'Field check complete — save this record to your archive',
  rcSavedToArchive: 'Saved to Archive',
  rcSaveToArchive: 'Save to Archive',
  rcAccDetailsTitle: 'Details (Season · Habitat · Properties · Storage)',
  rcAccDetailsSub: 'Habitat, harvest season, properties & storage',
  rcAccDonguiTitle: 'Traditional Herbal Profile (Donguibogam)',
  rcAccDonguiSub: 'Nature & taste, meridians, traditional use & cautions',
  rcAccPrepTitle: 'Preparation & Pre-treatment Guide',
  rcBlanchTime: 'Blanching Time',
  rcSoakTime: 'Soaking Time',
  rcPrepWarningPrefix: 'Prep Caution:',
  rcNotApplicable: 'N/A',
  rcNoneLabel: 'None',
  rcAccRecipeTitle: 'Recommended Recipe',
  rcIngredients: 'Ingredients',
  rcCookingSteps: 'Preparation Steps',
  rcAccPreservationTitle: 'Preservation & Storage Guide',
  rcAccPreservationSub: 'Pickling, drying, infusing & freezing tips',
  rcAccCandidatesTitle: 'Related Species Candidates',
  rcAccCandidatesSub: 'Tap any species to search immediately',
  rcAccFollowupTitle: 'Contextual Field Q&A',
  rcAccFollowupSub: 'Ask follow-up questions based on this identification',
  rcFieldGuideReply: 'Field Guide Response',
  rcSendBtn: 'Send',
  rcFieldActionLabel: 'Field Action Status',
  rcShareCompanionBtn: 'Copy Companion Summary',
  rcCopyInquiryBtn: 'Copy Expert Inquiry',
  rcEmergencyGuideBtn: 'Emergency Guide (Offline 119 · Steps)',
  rcSaveConfirmTitle: 'Safety Confirmation Before Saving',
  rcSaveForRecordBtn: 'Save for Record',
  rcReferencePhoto: 'Reference Photo',
  rcCapturedPhoto: 'Captured Photo',
  rcScanCompareTitle: 'Captured vs. Reference Photo',
  rcScanCompareSub: 'Visual Check',
  rcToxicLookalikePhotoTitle: 'Toxic Look-alike Comparison',
  rcSourceLabel: 'Source',
  sourceWikimediaCommons: 'Wikimedia Commons',
  sourceWikipedia: 'Wikipedia',
  sourceLocalPhoto: 'Local Specimen',
  rcTapToEnlarge: 'Tap to enlarge',
  rcCompareWithPhotoHint: 'Compare shape and color side by side',

  // Self-Accumulating Local DB & Accuracy Feedback Loop (군림 63차)
  saveToLocalDbBtn: 'Save to Local DB',
  savedToLocalDbBtn: 'Saved to Local DB',
  toastSavedToLocalDb: 'Saved to your offline Local DB for instant future lookup.',
  toastUserLocalDbHit: 'Loaded instantly from your personal Local DB. (0 API calls)',
  userOverrideAppliedBadge: 'User Edit Applied',
  feedbackSectionTitle: 'Accuracy Feedback',
  feedbackAccurate: 'Accurate',
  feedbackNeedsInfo: 'Needs Info',
  feedbackEdit: 'Edit Name & Details',
  feedbackRecordedToast: 'Accuracy feedback recorded locally.',
  feedbackEditTitle: 'Edit Species Details (Applied with highest priority)',
  feedbackNameKoLabel: 'Korean Name',
  feedbackNameEnLabel: 'English Name',
  feedbackSummaryKoLabel: 'Summary (Korean)',
  feedbackSummaryEnLabel: 'Summary (English)',
  feedbackCautionKoLabel: 'Caution (Korean)',
  feedbackCautionEnLabel: 'Caution (English)',
  feedbackSaveBtn: 'Save Changes',
  feedbackCancelBtn: 'Cancel',
  feedbackOverrideSavedToast: 'Changes saved. Your edits will take priority whenever this species appears.',
  drawerUserDbTitle: 'Self-Evolving DB Status',
  drawerExportUserDbBtn: 'Export My DB JSON',
  drawerExportUserDbDoneToast: 'Exported your local DB and feedback overrides as JSON.',
  drawerExportUserDbEmptyToast: 'No saved local species or feedback overrides to export yet.',

  // Constellation Phase 1: Safety Conflict Auto-Block & Integrity Audit (성좌 1차)
  safetyGuardEnforcedBadge: 'Safety Guard: Base DB toxicity warning enforced',
  drawerConstellationTitle: 'Constellation Safety Guard',
  drawerRunIntegrityBtn: 'Run Integrity Check',
  drawerIntegrityNotRun: 'Not checked',
  toastIntegrityDone: 'Constellation integrity check completed.',

  // Constellation Phase 2: GBIF Taxonomy Verification (성좌 2차)
  gbifVerifiedBadge: 'GBIF Verified',
  gbifTaxonomyLabel: 'GBIF Taxonomy',
  gbifChecking: 'Checking GBIF taxonomy...',
  gbifFamilyLabel: 'Family',
  gbifGenusLabel: 'Genus',
  gbifAcceptedNameLabel: 'Accepted Name',
  gbifSynonymLabel: 'Synonym',
  gbifUnverifiedLabel: 'Unverified',
  gbifOfflineLabel: 'Offline',

  // Constellation Phase 3: Pl@ntNet + Gemini Dual Cross-Check (성좌 3차)
  crossCheckMismatchTitle: 'Model Mismatch — Do Not Harvest / Expert Check Required',
  crossCheckMismatchSub: 'Gemini and Pl@ntNet proposed different scientific names. Do not consume without expert verification.',
  crossCheckMatchedTitle: 'Dual Cross-Check Matched (Gemini · Pl@ntNet)',
  crossCheckSingleLabel: 'Single-Model Scan (Gemini)',
  crossCheckGeminiLabel: 'Gemini Proposal',
  crossCheckPlantNetLabel: 'Pl@ntNet Proposal',
  drawerPlantNetKeyTitle: 'Pl@ntNet API Key (Optional · 500/day free)',
  drawerPlantNetKeyPlaceholder: 'Enter Pl@ntNet API key',
  drawerPlantNetKeySavedToast: 'Pl@ntNet API key saved locally on this device.',
  drawerPlantNetKeyDeletedToast: 'Saved Pl@ntNet API key removed.',
  drawerPlantNetKeyHint: 'When set, photo scans cross-check Gemini and Pl@ntNet simultaneously.',

  // Constellation Phase 4: Feedback Prompt Injection & External Expert Links (성좌 4차)
  expertVerifyHeading: 'External Expert Verification',
  expertVerifyPriorityHeading: 'Caution — Verify with External Experts',
  expertInatLink: 'iNaturalist Observations & Experts',
  expertGbifLink: 'GBIF Taxonomy & Distribution',
  drawerInjectedRulesLabel: 'Injected Rules',

  // Immortal Phase 1: JSON Backup, Safe Merge Restore & Cache Lifecycle (영속 1차)
  drawerImmortalTitle: 'Immortal Backup & Cache',
  drawerImmortalBackupBtn: 'JSON Backup',
  drawerImmortalRestoreBtn: 'JSON Restore',
  drawerImmortalPruneBtn: 'Prune Stale Cache',
  toastImmortalBackupDone: 'Saved local DB & cache JSON backup. (API keys excluded)',
  toastImmortalBackupFail: 'Failed to create backup file.',
  toastImmortalRestoreInvalidJson: 'Invalid JSON file. Please check the backup file.',
  toastImmortalRestoreInvalidSchema: 'Unsupported backup schema. Required keys (userSpeciesDb/userOverrides/gbifCache) missing.',
  toastImmortalPruneNone: 'No GBIF cache entries older than 90 days to prune.',

  // Immortal Phase 2: Offline Queue Recovery Batch Scan & System Diagnostic Report (영속 2차)
  queueBatchScanBtn: 'Batch Scan',
  queueBatchScanningLabel: 'Batch Scanning',
  queueNoPendingAlert: 'No pending items to scan. All queued items are already analyzed.',
  drawerCopyDiagBtn: 'Copy Diagnostic Report',
  toastDiagCopied: 'System diagnostic report copied to clipboard. (API keys excluded)',
  toastDiagCopyFail: 'Failed to copy diagnostic report.',

  // Immortal Phase 3: Storage Auto-Heal & Field Readiness Summary (영속 3차)
  drawerFieldReadinessTitle: 'Field Readiness',
  fieldReadinessDbReady: 'Offline DB Ready',
  fieldReadinessGuardActive: 'Safety Guard Active',
  fieldReadinessApiKey: 'API Key',
  fieldReadinessSet: 'Set',
  fieldReadinessUnset: 'Not set',
  toastStorageAutoHealed: 'Auto-healed storage quota by pruning old cache and retrying save.',

  // Commercial Phase 1: Firebase Firestore & Identify Mode Status (상용화 1차)
  cloudDbLabel: 'Cloud DB',
  cloudDbConnected: 'Firebase Connected',
  cloudDbUnset: 'Firebase Not set',
  identifyModeLabel: 'Scan Mode',
  identifyModePersonalKey: 'Personal Key',
  identifyModeProxy: 'Proxy',
  identifyModeOffline: 'Offline',

  // Constellation Phase 5: Smart Chosung Filter & Offline Field Notes (성좌 5차)
  filterChipAll: 'All',
  filterChipEdible: 'Edible',
  filterChipCaution: 'Caution',
  filterChipToxic: 'Toxic',
  filterChipMine: 'My Records',
  smartSearchHint: 'Instant offline DB search by name or Korean initials',
  smartFilterEmpty: 'No matching local species found for this filter.',
  fieldNotesTitle: 'Offline Field Notes',
  fieldNotesAddBtn: 'Add Note',
  fieldNotesEmpty: 'No field notes recorded for this species yet.',
  fieldNotesDateLabel: 'Date Found',
  fieldNotesSeasonLabel: 'Season',
  fieldNotesHabitatLabel: 'Habitat',
  fieldNotesMemoLabel: 'Short Memo',
  fieldNotesMemoPlaceholder: 'Patch location, leaf details, or field notes',
  fieldNotesEditBtn: 'Edit',
  fieldNotesDeleteBtn: 'Delete',
  fieldNotesSavedToast: 'Field note saved to offline journal.',
  fieldNotesDeletedToast: 'Field note deleted.',
  seasonSpring: 'Spring',
  seasonSummer: 'Summer',
  seasonAutumn: 'Autumn',
  seasonWinter: 'Winter',
  habitatShade: 'Shade',
  habitatSun: 'Sun',
  habitatValley: 'Valley',
  habitatRidge: 'Ridge',
  offlineNoApiReadiness: 'Offline Guide Active · No-API Mode',

  // Immortal Phase 5: Storage Breakdown, Cache-Only Clear & Offline Emergency Safety Card (영속 5차)
  drawerClearCacheOnlyBtn: 'Clear Cache Only',
  toastClearCacheOnlyDone: 'Temporary caches cleared. Your local DB, edits, and field notes remain safe.',
  drawerEmergencyCardBtn: 'Emergency Safety Card',
  drawerEmergencyCardSub: 'Offline instant guide · Toxic ingestion steps',
  emergencyCardTitle: 'Offline Emergency Safety Card',
  emergencyCardSubtitle: 'Immediate steps for suspected toxic plant/mushroom ingestion',
  emergencyStep1Title: '1. Call Emergency Services (119 / Local ER) Immediately',
  emergencyStep1Desc: 'Do not wait for severe symptoms. Report the exact time of ingestion and approximate amount consumed.',
  emergencyStep2Title: '2. Keep Remaining Sample & Photos',
  emergencyStep2Desc: 'Bring any leftover plant/mushroom specimen, raw photos, or a sample of vomit so clinicians can identify the toxin.',
  emergencyStep3Title: '3. Do Not Force Vomiting',
  emergencyStep3Desc: 'Inducing vomiting can cause airway aspiration or esophageal injury, especially if drowsiness or confusion occurs.',
  emergencyStep4Title: '4. Check Companions & Avoid Home Remedies',
  emergencyStep4Desc: 'Anyone who shared the meal should seek medical evaluation even without symptoms. Avoid salt water or unverified remedies.',
  emergencyCall119Btn: 'Call 119 Emergency',
};

export function t(locale: ResolvedLocale, key: I18nKey): string {
  return (locale === 'en' ? EN_DICT[key] : KO_DICT[key]) || KO_DICT[key];
}

/**
 * Key-preserving label translations for Scan modes, slots, badges, habitat/scale/growth/sensory tags.
 * Underlying state values stay unchanged so switching ko <-> en never resets user selections.
 */
const CAPTURE_LABEL_EN: Record<string, string> = {
  // Capture modes
  '산나물': 'Wild Vegetables',
  '약초': 'Medicinal Herbs',
  '버섯': 'Mushrooms',

  // Slot badges
  '필수 (대표 사진)': 'Required (Main)',
  '권장 (독초 구별)': 'Recommended (Look-alike)',
  '선택 (정밀 판별)': 'Optional (Detail)',

  // Greens slots
  '1. 전체 수형 · 잎 앞면': '1. Overall Form · Leaf Top',
  '개체의 전체 수형과 잎 앞면 형태·톱니': 'Overall shape, leaf upper surface & margin serration',
  '2. 잎 뒷면 맥 · 줄기 단면': '2. Leaf Underside · Stem Cut',
  '잎 뒷면 엽맥·털 유무와 줄기 꺾인 단면': 'Underside veins, hairs & stem cross-section',
  '3. 뿌리 · 어린 순 색감': '3. Root · Young Shoot Color',
  '뿌리 형태와 어린 순·새싹의 색감': 'Root structure & color of young shoots/sprouts',

  // Herbs slots
  '1. 전초 · 꽃 · 열매': '1. Whole Plant · Flower · Fruit',
  '식물 전체(전초)와 꽃·열매의 형태': 'Entire plant structure with flowers or berries',
  '2. 잎 배열 · 줄기 털': '2. Leaf Arrangement · Stem Hairs',
  '잎 배열(마주나기/어긋나기)과 줄기 털·마디': 'Opposite/alternate leaf pattern, stem hairs & nodes',
  '3. 뿌리(뇌두) · 절단면': '3. Root Crown · Cut Surface',
  '뿌리(뇌두) 생김새와 절단면 색·유액 여부': 'Root crown shape, cut color & presence of sap',

  // Mushroom slots
  '1. 갓 윗면 · 군생 환경': '1. Cap Top · Growing Substrate',
  '갓 윗면 색·인편과 자라는 기질(고목·땅·낙엽)': 'Cap color/scales & substrate (deadwood, soil, leaves)',
  '2. 갓 아랫면 주름살 · 턱받이': '2. Gills Underside · Ring',
  '주름살 색·배열과 대의 턱받이(고리) 유무': 'Gill color/spacing & presence of stem ring (annulus)',
  '3. 대 절단면 · 대주머니': '3. Stem Cross-section · Volva',
  '대 절단면 변색 여부와 밑동 대주머니 형태': 'Bruising/discoloration on cut stem & base volva cup',

  // Habitat tags
  '활엽수 아래': 'Under Broadleaf Trees',
  '침엽수 아래': 'Under Conifers',
  '계곡·습지': 'Valley · Wetland',
  '양지·풀밭': 'Sunny Meadow',
  '고사목·썩은 나무': 'Deadwood · Rotting Log',
  '바위틈·이끼': 'Rock Crevice · Moss',

  // Size scale
  '크기 미지정': 'Unspecified',
  '동전 이하(소형)': 'Coin-sized or smaller',
  '손가락 크기': 'Finger-sized',
  '손바닥 크기 이상': 'Palm-sized or larger',

  // Growth stage
  '어린 순': 'Young Shoot',
  '성체·잎 전개': 'Mature · Open Leaves',
  '꽃·열매 있음': 'Flowering / Fruiting',
  '시듦·변색': 'Wilted / Discolored',

  // Sensory: Scent
  '무취': 'Odorless',
  '마늘·파향': 'Garlic / Onion Scent',
  '미나리·풀향': 'Herbal / Grassy',
  '불쾌·역한 향': 'Foul / Pungent',

  // Sensory: Sap
  '진액 없음': 'No Sap',
  '투명': 'Clear',
  '흰색(유액)': 'Milky White',
  '노랑·주황': 'Yellow / Orange',

  // Sensory: Texture
  '매끈함': 'Smooth',
  '털 있음': 'Hairy / Fuzzy',
  '끈적·미끈': 'Sticky / Slimy',
  '거침': 'Rough',
};

export function translateCaptureLabel(locale: ResolvedLocale, koLabel: string): string {
  if (locale !== 'en') return koLabel;
  return CAPTURE_LABEL_EN[koLabel] || koLabel;
}

const ENGLISH_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function formatMonthlyQuickPicksTitle(locale: ResolvedLocale, month: number): string {
  if (locale !== 'en') return `${month}월 빠른 탐색`;
  const monthName = ENGLISH_MONTH_NAMES[(month - 1 + 12) % 12] || `Month ${month}`;
  return `${monthName} Quick Picks`;
}

const SEARCH_CHIP_EN: Record<string, string> = {
  // Popular searches
  '곰취 효능과 손질법': 'Gomchwi benefits & prep',
  '참두릅 데치는 시간': 'Aralia shoot blanching time',
  '능이버섯 특징': 'Sarcodon mushroom traits',
  '동의나물 독성 구분': 'Marsh marigold toxicity check',
  '원추리 독성 및 조리법': 'Daylily toxicity & cooking',
  '인삼 효능과 복용법': 'Ginseng benefits & usage',

  // Monthly quick picks (Jan–Dec)
  '겨우살이': 'Mistletoe',
  '상황버섯': 'Phellinus linteus',
  '영지버섯': 'Reishi mushroom',
  '독버섯 주의': 'Toxic Mushroom Alert',
  '더덕': 'Deodeok root',
  '독미나리 주의': 'Water Hemlock Alert',
  '냉이': "Shepherd's purse",
  '달래': 'Wild chive',
  '복수초 독성': 'Adonis toxicity',
  '쑥': 'Mugwort',
  '동의나물 주의': 'Marsh Marigold Alert',
  '곰취': 'Gomchwi',
  '참두릅': 'Aralia shoot',
  '원추리': 'Daylily shoot',
  '박새 독성': 'False Hellebore toxicity',
  '산마늘(명이나물)': 'Alpine Leek',
  '취나물': 'Aster scaber',
  '고사리': 'Bracken fern',
  '은방울꽃 주의': 'Lily of the Valley Alert',
  '다래순': 'Hardy kiwi shoot',
  '고비': 'Royal fern',
  '산딸기': 'Wild raspberry',
  '자리공 독성': 'Pokeweed toxicity',
  '표고버섯': 'Shiitake mushroom',
  '노루궁뎅이버섯': "Lion's mane mushroom",
  '붉은사슴뿔버섯': 'Poison Fire Coral',
  '싸리버섯': 'Coral mushroom',
  '꾀꼬리버섯': 'Chanterelle',
  '도라지': 'Balloon flower root',
  '독우산광대버섯': 'Destroying Angel',
  '능이버섯': 'Sarcodon mushroom',
  '송이버섯': 'Matsutake mushroom',
  '까치버섯': 'Polyozellus mushroom',
  '화경솔밭버섯': 'Moon Night Mushroom',
  '뽕나무버섯': 'Honey mushroom',
  '산머루': 'Wild grape',
  '노란다발버섯': 'Sulfur tuft',
  '느타리버섯': 'Oyster mushroom',
  '팽이버섯': 'Enoki mushroom',
  '갈황색미치광이버섯': 'Laughing gym',
};

export function translateSearchChip(locale: ResolvedLocale, koText: string): string {
  if (locale !== 'en') return koText;
  return SEARCH_CHIP_EN[koText] || koText;
}

export function translateQualityWarning(locale: ResolvedLocale, warning?: string | null): string | null {
  if (!warning) return null;
  if (locale !== 'en') return warning;
  if (warning.includes('해상도')) {
    return 'Low resolution (under 480px). Fine details may be blurred.';
  }
  if (warning.includes('어둡')) {
    return 'Photo is slightly dark. Leaf veins may be hard to inspect.';
  }
  if (warning.includes('과노출')) {
    return 'Overexposed lighting. Colors and patterns may be washed out.';
  }
  return warning;
}

export function translateDynamicMessage(locale: ResolvedLocale, msg: string): string {
  if (locale !== 'en' || !msg) return msg;
  if (msg.includes('응답 형식을 해석하지 못했습니다')) {
    return 'Unable to parse AI response format. Your photos and tags are preserved—tap Retry or Save to Drafts.';
  }
  if (msg.includes('신호가 불안정합니다')) {
    return 'Weak signal detected. Save to Drafts and analyze later.';
  }
  if (msg.includes('현재 오프라인(통신 음영 지역)')) {
    return 'You are currently offline. Your photos and tags are preserved—save them to Drafts or check the Offline Toxic Guide.';
  }
  if (msg.includes('API 키가 설정되지') || msg.includes('GEMINI_API_KEY is not configured')) {
    return 'Gemini API key is not configured. Please enter your Gemini API key in Settings.';
  }
  if (msg.includes('API 키가 올바르지')) {
    return 'Your Gemini API key is invalid or unauthorized. Please check Settings.';
  }
  if (msg.includes('할당량 초과') || msg.includes('한도 초과')) {
    return 'API quota exceeded (429). Please try again shortly.';
  }
  if (msg.includes('사용자가 몰려')) {
    return 'AI server is currently busy (503). Please try again shortly.';
  }
  if (msg.includes('네트워크 연결에 실패')) {
    return 'Network connection failed. Please check your signal and try again.';
  }
  if (msg.includes('사진 분석에 실패했습니다')) {
    return 'Photo identification failed.';
  }
  if (msg.includes('서버 통신 중 오류가 발생했습니다')) {
    return 'A network or server error occurred.';
  }
  if (msg.includes('검색에 실패했습니다')) {
    return 'Search request failed.';
  }
  return msg;
}
