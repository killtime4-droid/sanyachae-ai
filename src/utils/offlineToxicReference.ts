/**
 * Fully offline static quick-reference table of common Korean toxic plants & mushrooms
 * frequently confused with edible wild greens, herbs, and mushrooms.
 */

export interface OfflineToxicPair {
  toxicName: string;
  edibleLookalike: string;
  keyDistinction: string;
  category: '독초' | '독버섯';
}

export const OFFLINE_TOXIC_REFERENCE_PAIRS: OfflineToxicPair[] = [
  {
    toxicName: '박새',
    edibleLookalike: '산마늘(명이나물)',
    keyDistinction: '잎에 깊은 세로 주름·나란히맥이 뚜렷하고 마늘향이 전혀 없음',
    category: '독초',
  },
  {
    toxicName: '은방울꽃',
    edibleLookalike: '산마늘(명이나물)',
    keyDistinction: '잎이 두껍고 뻣뻣하며 마늘향이 없고 뿌리에 심장 독성 존재',
    category: '독초',
  },
  {
    toxicName: '동의나물',
    edibleLookalike: '곰취',
    keyDistinction: '습지 자생·잎에 광택이 강하고 가장자리 톱니가 둥글며 특유 향 없음',
    category: '독초',
  },
  {
    toxicName: '여로',
    edibleLookalike: '원추리',
    keyDistinction: '잎에 깊은 주름과 잔털이 많으며 줄기 밑동이 붉은빛을 띰',
    category: '독초',
  },
  {
    toxicName: '독미나리',
    edibleLookalike: '미나리',
    keyDistinction: '줄기가 굵고 속이 대나무 마디처럼 칸막이로 나뉘며 불쾌한 냄새',
    category: '독초',
  },
  {
    toxicName: '자리공',
    edibleLookalike: '더덕·도라지',
    keyDistinction: '줄기가 붉은빛이 돌고 뿌리 절단면에 뚜렷한 동심원 고리 무늬',
    category: '독초',
  },
  {
    toxicName: '삿갓나물',
    edibleLookalike: '우산나물',
    keyDistinction: '잎이 줄기 끝에 6~8장 돌려나며 잎 가장자리에 톱니가 없음',
    category: '독초',
  },
  {
    toxicName: '독우산광대버섯',
    edibleLookalike: '흰색 식용 버섯',
    keyDistinction: '대 밑동에 뚜렷한 대주머니와 턱받이가 있는 순백색 맹독 버섯',
    category: '독버섯',
  },
  {
    toxicName: '붉은사슴뿔버섯',
    edibleLookalike: '어린 영지버섯',
    keyDistinction: '선홍색 사슴뿔 모양으로 가늘게 갈라지며 접촉만으로도 피부 독성',
    category: '독버섯',
  },
  {
    toxicName: '화경솔밭버섯',
    edibleLookalike: '느타리·표고버섯',
    keyDistinction: '대를 세로로 가르면 밑동 내부에 검은 반점이 뚜렷하게 보임',
    category: '독버섯',
  },
];

/**
 * Checks whether any of the provided result texts (plant name, similar toxic name/warning, etc.)
 * contains one of the built-in offline toxic reference names, and returns the matched toxicName.
 */
export function findMatchedOfflineToxicName(
  texts: Array<string | null | undefined>
): string | null {
  const combined = texts
    .filter((t): t is string => typeof t === 'string' && t.trim() !== '' && t.trim() !== 'null')
    .join(' ')
    .replace(/\s+/g, '');
  if (!combined) return null;

  for (const pair of OFFLINE_TOXIC_REFERENCE_PAIRS) {
    const normalizedToxic = pair.toxicName.replace(/\s+/g, '');
    if (normalizedToxic && combined.includes(normalizedToxic)) {
      return pair.toxicName;
    }
  }
  return null;
}
