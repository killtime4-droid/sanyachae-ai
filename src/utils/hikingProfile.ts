/**
 * Local-only Personal Hiking AI Profile Utility
 * Analyzes saved Encyclopedia items locally (zero external API calls).
 */

export interface ProfileSourceItem {
  category: string;
  status: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  timestamp: number;
  fieldMemo?: string;
  fullData?: {
    field_memo?: string;
  };
}

export interface HikingAIProfile {
  totalCount: number;
  topCategory: string;
  topCategoryCount: number;
  recentRiskCount: number;
  recentSampleSize: number;
  topMemoKeywords: string[];
  insightSentence: string;
}

const KOREAN_STOPWORDS = new Set([
  '그리고', '하지만', '그러나', '또는', '매우', '아주', '조금', '약간', '정도',
  '있는', '없는', '있음', '없음', '발견', '근처', '주변', '오늘', '어제', '확인',
  '부분', '모습', '특징', '비슷', '보임', '같음', '함께', '많이', '자람', '나옴',
]);

function extractMemoKeywords(items: ProfileSourceItem[], limit = 3): string[] {
  const freq = new Map<string, number>();

  for (const item of items) {
    const memo = (item.fieldMemo || item.fullData?.field_memo || '').trim();
    if (!memo) continue;

    const tokens = memo
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 && !/^\d+$/.test(t) && !KOREAN_STOPWORDS.has(t));

    for (const token of tokens) {
      freq.set(token, (freq.get(token) || 0) + 1);
    }
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word]) => word);
}

export function buildLocalHikingProfile(items: ProfileSourceItem[]): HikingAIProfile | null {
  if (!items || items.length === 0) return null;

  const sorted = [...items].sort((a, b) => b.timestamp - a.timestamp);
  const totalCount = sorted.length;

  // 1. Most frequent category
  const categoryCountMap = new Map<string, number>();
  for (const item of sorted) {
    const cat = (item.category || '기타').trim() || '기타';
    categoryCountMap.set(cat, (categoryCountMap.get(cat) || 0) + 1);
  }
  let topCategory = '기타';
  let topCategoryCount = 0;
  for (const [cat, cnt] of categoryCountMap.entries()) {
    if (cnt > topCategoryCount) {
      topCategory = cat;
      topCategoryCount = cnt;
    }
  }

  // 2. Recent caution/toxic frequency (latest 10 records)
  const recentWindow = sorted.slice(0, 10);
  const recentRiskCount = recentWindow.filter(
    (i) => i.status === 'CAUTION' || i.status === 'TOXIC'
  ).length;

  // 3. Frequent field memo keywords
  const topMemoKeywords = extractMemoKeywords(recentWindow, 3);

  // 4. Concise 1-line insight sentence
  const categoryLabel = topCategory.endsWith('류') ? topCategory : `${topCategory}류`;
  const riskPart =
    recentRiskCount > 0
      ? `주의·독성 항목이 ${recentRiskCount}건 포함되어 있어 현장 교차 확인이 중요합니다.`
      : `최근 주의·독성 항목은 없으나 채취 전 안전 확인을 유지하세요.`;
  const memoPart =
    topMemoKeywords.length > 0
      ? ` 자주 기록한 메모 키워드: ${topMemoKeywords.map((w) => `#${w}`).join(' ')}`
      : '';

  const insightSentence = `최근 ${categoryLabel} 기록(${topCategoryCount}건)이 가장 많으며, ${riskPart}${memoPart}`;

  return {
    totalCount,
    topCategory,
    topCategoryCount,
    recentRiskCount,
    recentSampleSize: recentWindow.length,
    topMemoKeywords,
    insightSentence,
  };
}
