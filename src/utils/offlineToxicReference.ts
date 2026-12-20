/**
 * Fully offline static quick-reference table of common Korean toxic plants & mushrooms
 * frequently confused with edible wild greens, herbs, and mushrooms.
 */

export interface OfflineToxicPair {
  toxicName: string;
  edibleLookalike: string;
  keyDistinction: string;
  category: '독초' | '독버섯';
  toxicitySymptoms: string;
}

export const OFFLINE_TOXIC_REFERENCE_PAIRS: OfflineToxicPair[] = [
  {
    toxicName: '박새',
    edibleLookalike: '산마늘(명이나물)',
    keyDistinction: '잎에 깊은 세로 주름·나란히맥이 뚜렷하고 마늘향이 전혀 없음',
    category: '독초',
    toxicitySymptoms: '알칼로이드 독성 · 심한 구토, 복통, 서맥, 저혈압 유발',
  },
  {
    toxicName: '은방울꽃',
    edibleLookalike: '산마늘(명이나물)',
    keyDistinction: '잎이 두껍고 뻣뻣하며 마늘향이 없고 뿌리에 심장 독성 존재',
    category: '독초',
    toxicitySymptoms: '강심배당체(콘발라톡신) · 부정맥, 현기증, 심장 마비 위험',
  },
  {
    toxicName: '동의나물',
    edibleLookalike: '곰취',
    keyDistinction: '습지 자생·잎에 광택이 강하고 가장자리 톱니가 둥글며 특유 향 없음',
    category: '독초',
    toxicitySymptoms: '프로토아네모닌 독성 · 구강 작열감, 구토, 설사, 위장염',
  },
  {
    toxicName: '여로',
    edibleLookalike: '원추리',
    keyDistinction: '잎에 깊은 주름과 잔털이 많으며 줄기 밑동이 붉은빛을 띰',
    category: '독초',
    toxicitySymptoms: '베라트린계 알칼로이드 · 구토, 마비, 호흡곤란, 저혈압',
  },
  {
    toxicName: '독미나리',
    edibleLookalike: '미나리',
    keyDistinction: '줄기가 굵고 속이 대나무 마디처럼 칸막이로 나뉘며 불쾌한 냄새',
    category: '독초',
    toxicitySymptoms: '시쿠톡신 맹독 · 경련, 호흡 마비, 의식 소실 등 치명적',
  },
  {
    toxicName: '자리공',
    edibleLookalike: '더덕·도라지',
    keyDistinction: '줄기가 붉은빛이 돌고 뿌리 절단면에 뚜렷한 동심원 고리 무늬',
    category: '독초',
    toxicitySymptoms: '피토락카톡신 · 격렬한 구토, 설사, 중추신경 마비',
  },
  {
    toxicName: '삿갓나물',
    edibleLookalike: '우산나물',
    keyDistinction: '잎이 줄기 끝에 6~8장 돌려나며 잎 가장자리에 톱니가 없음',
    category: '독초',
    toxicitySymptoms: '사포닌계 독성 · 복통, 구토, 설사, 두통 및 전신 쇠약',
  },
  {
    toxicName: '독우산광대버섯',
    edibleLookalike: '흰색 식용 버섯',
    keyDistinction: '대 밑동에 뚜렷한 대주머니와 턱받이가 있는 순백색 맹독 버섯',
    category: '독버섯',
    toxicitySymptoms: '아마톡신 맹독 · 잠복기 후 급성 간·신장 부전으로 치사율 높음',
  },
  {
    toxicName: '붉은사슴뿔버섯',
    edibleLookalike: '어린 영지버섯',
    keyDistinction: '선홍색 사슴뿔 모양으로 가늘게 갈라지며 접촉만으로도 피부 독성',
    category: '독버섯',
    toxicitySymptoms: '트리코테센 맹독 · 소량 섭취에도 장기 손상·피부 괴사 유발',
  },
  {
    toxicName: '화경솔밭버섯',
    edibleLookalike: '느타리·표고버섯',
    keyDistinction: '대를 세로로 가르면 밑동 내부에 검은 반점이 뚜렷하게 보임',
    category: '독버섯',
    toxicitySymptoms: '일루딘S 독성 · 섭취 30분~3시간 내 심한 구토·설사·탈수',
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
