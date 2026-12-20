/**
 * Multi-Signal Confidence Audit Utility (Local-only)
 * Combines AI confidence (%) with 4 local field signals:
 *  1) Photo quality score (brightness & sharpness)
 *  2) Out-of-season warning presence
 *  3) Input photo count (multi-angle >= 2 bonus vs single photo note)
 *  4) Interactive AI re-verification completion
 */

export type ConfidenceAuditGrade = '높음' | '보통' | '낮음';

export interface ConfidenceAuditInput {
  aiConfidence: number;
  status: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  isSearchTab: boolean;
  photoCount?: number;
  avgPhotoQualityScore?: number | null;
  hasSeasonWarning: boolean;
  isReverified: boolean;
}

export interface ConfidenceAuditResult {
  grade: ConfidenceAuditGrade;
  auditScore: number;
  rationale: string;
}

export function computeConfidenceAudit(input: ConfidenceAuditInput): ConfidenceAuditResult {
  const {
    aiConfidence,
    status,
    isSearchTab,
    photoCount = 0,
    avgPhotoQualityScore = null,
    hasSeasonWarning,
    isReverified,
  } = input;

  let score = Number.isFinite(aiConfidence) ? aiConfidence : 50;
  const notes: string[] = [];

  // Signal 1: Photo quality score (brightness & sharpness)
  if (!isSearchTab && typeof avgPhotoQualityScore === 'number') {
    if (avgPhotoQualityScore >= 72) {
      score += 4;
      notes.push(`사진 품질 양호(${avgPhotoQualityScore}점)`);
    } else if (avgPhotoQualityScore >= 50) {
      notes.push(`사진 품질 보통(${avgPhotoQualityScore}점)`);
    } else {
      score -= 10;
      notes.push(`사진 흐림·저조도 주의(${avgPhotoQualityScore}점)`);
    }
  }

  // Signal 2: Season/timing mismatch warning
  if (hasSeasonWarning) {
    score -= 14;
    notes.push('계절·제철 불일치 경고 감지');
  }

  // Signal 3: Multi-angle photo count
  if (!isSearchTab) {
    if (photoCount >= 2) {
      score += 6;
      notes.push(`다각도 ${photoCount}장 대조 가산`);
    } else if (photoCount === 1) {
      score -= 4;
      notes.push('단일 사진 참고(다각도 추가 촬영 권장)');
    }
  } else {
    notes.push('텍스트 도감 검색 기준');
  }

  // Signal 4: Interactive AI re-verification completed
  if (isReverified) {
    score += 7;
    notes.push('AI 역질문 재판정 반영');
  }

  const clampedScore = Math.round(Math.min(100, Math.max(0, score)));

  // Conservative safety ceiling
  let grade: ConfidenceAuditGrade;
  if (status === 'TOXIC' || clampedScore < 65 || aiConfidence < 65) {
    grade = '낮음';
  } else if (status === 'CAUTION' || hasSeasonWarning || clampedScore < 83) {
    grade = '보통';
  } else {
    grade = '높음';
  }

  const rationale =
    notes.length > 0
      ? notes.slice(0, 3).join(' · ')
      : `AI 일치도 ${aiConfidence}% 기준 종합 검증`;

  return {
    grade,
    auditScore: clampedScore,
    rationale,
  };
}
