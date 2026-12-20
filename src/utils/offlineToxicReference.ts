/**
 * Fully offline static quick-reference table of common Korean toxic plants & mushrooms
 * frequently confused with edible wild greens, herbs, and mushrooms.
 * Includes full bilingual (Korean + English) fields for 100% offline i18n.
 */

export interface OfflineToxicPair {
  toxicName: string;
  edibleLookalike: string;
  keyDistinction: string;
  category: '독초' | '독버섯';
  toxicitySymptoms: string;
  nameEn: string;
  lookalikeEn: string;
  distinguishEn: string;
  categoryEn: 'Toxic Plant' | 'Toxic Mushroom';
  toxicityEn: string;
}

export const OFFLINE_TOXIC_REFERENCE_PAIRS: OfflineToxicPair[] = [
  {
    toxicName: '박새',
    edibleLookalike: '산마늘(명이나물)',
    keyDistinction: '잎에 깊은 세로 주름·나란히맥이 뚜렷하고 마늘향이 전혀 없음',
    category: '독초',
    toxicitySymptoms: '알칼로이드 독성 · 심한 구토, 복통, 서맥, 저혈압 유발',
    nameEn: 'False Hellebore (Veratrum)',
    lookalikeEn: 'Alpine Leek (Myeongi)',
    distinguishEn: 'Deep longitudinal pleated leaf veins; completely lacks garlic odor',
    categoryEn: 'Toxic Plant',
    toxicityEn: 'Alkaloid toxicity — severe vomiting, abdominal pain, bradycardia, hypotension',
  },
  {
    toxicName: '은방울꽃',
    edibleLookalike: '산마늘(명이나물)',
    keyDistinction: '잎이 두껍고 뻣뻣하며 마늘향이 없고 뿌리에 심장 독성 존재',
    category: '독초',
    toxicitySymptoms: '강심배당체(콘발라톡신) · 부정맥, 현기증, 심장 마비 위험',
    nameEn: 'Lily of the Valley',
    lookalikeEn: 'Alpine Leek (Myeongi)',
    distinguishEn: 'Thick, stiff leaves with no garlic scent; roots contain potent cardiac toxins',
    categoryEn: 'Toxic Plant',
    toxicityEn: 'Cardiac glycosides (convallatoxin) — arrhythmia, dizziness, cardiac arrest risk',
  },
  {
    toxicName: '동의나물',
    edibleLookalike: '곰취',
    keyDistinction: '습지 자생·잎에 광택이 강하고 가장자리 톱니가 둥글며 특유 향 없음',
    category: '독초',
    toxicitySymptoms: '프로토아네모닌 독성 · 구강 작열감, 구토, 설사, 위장염',
    nameEn: 'Marsh Marigold (Caltha)',
    lookalikeEn: 'Ligularia (Gomchwi)',
    distinguishEn: 'Grows in wetlands; glossy leaves with rounded teeth and no herbal aroma',
    categoryEn: 'Toxic Plant',
    toxicityEn: 'Protoanemonin — oral burning, vomiting, diarrhea, gastroenteritis',
  },
  {
    toxicName: '여로',
    edibleLookalike: '원추리',
    keyDistinction: '잎에 깊은 주름과 잔털이 많으며 줄기 밑동이 붉은빛을 띰',
    category: '독초',
    toxicitySymptoms: '베라트린계 알칼로이드 · 구토, 마비, 호흡곤란, 저혈압',
    nameEn: 'Black False Hellebore',
    lookalikeEn: 'Daylily Shoots',
    distinguishEn: 'Heavily pleated leaves with fine hairs; reddish base on lower stem',
    categoryEn: 'Toxic Plant',
    toxicityEn: 'Veratrine alkaloids — vomiting, numbness, respiratory distress, hypotension',
  },
  {
    toxicName: '독미나리',
    edibleLookalike: '미나리',
    keyDistinction: '줄기가 굵고 속이 대나무 마디처럼 칸막이로 나뉘며 불쾌한 냄새',
    category: '독초',
    toxicitySymptoms: '시쿠톡신 맹독 · 경련, 호흡 마비, 의식 소실 등 치명적',
    nameEn: 'Water Hemlock (Cicuta)',
    lookalikeEn: 'Water Dropwort (Minari)',
    distinguishEn: 'Thick hollow stem partitioned like bamboo joints; unpleasant odor',
    categoryEn: 'Toxic Plant',
    toxicityEn: 'Cicutoxin (fatal) — seizures, respiratory paralysis, loss of consciousness',
  },
  {
    toxicName: '자리공',
    edibleLookalike: '더덕·도라지',
    keyDistinction: '줄기가 붉은빛이 돌고 뿌리 절단면에 뚜렷한 동심원 고리 무늬',
    category: '독초',
    toxicitySymptoms: '피토락카톡신 · 격렬한 구토, 설사, 중추신경 마비',
    nameEn: 'Indian Pokeweed',
    lookalikeEn: 'Deodeok · Balloon Flower Root',
    distinguishEn: 'Reddish stem; cut root cross-section shows distinct concentric rings',
    categoryEn: 'Toxic Plant',
    toxicityEn: 'Phytolaccatoxin — violent vomiting, diarrhea, CNS depression',
  },
  {
    toxicName: '삿갓나물',
    edibleLookalike: '우산나물',
    keyDistinction: '잎이 줄기 끝에 6~8장 돌려나며 잎 가장자리에 톱니가 없음',
    category: '독초',
    toxicitySymptoms: '사포닌계 독성 · 복통, 구토, 설사, 두통 및 전신 쇠약',
    nameEn: 'Paris Verticillata',
    lookalikeEn: 'Umbrella Plant (Usannamul)',
    distinguishEn: '6–8 smooth-edged leaves whorled cleanly at the stem apex',
    categoryEn: 'Toxic Plant',
    toxicityEn: 'Saponin toxins — abdominal cramps, vomiting, diarrhea, headache, weakness',
  },
  {
    toxicName: '독우산광대버섯',
    edibleLookalike: '흰색 식용 버섯',
    keyDistinction: '대 밑동에 뚜렷한 대주머니와 턱받이가 있는 순백색 맹독 버섯',
    category: '독버섯',
    toxicitySymptoms: '아마톡신 맹독 · 잠복기 후 급성 간·신장 부전으로 치사율 높음',
    nameEn: 'Destroying Angel (Amanita virosa)',
    lookalikeEn: 'White Edible Mushrooms',
    distinguishEn: 'Pure white cap with distinct skirt ring and cup-like volva at stem base',
    categoryEn: 'Toxic Mushroom',
    toxicityEn: 'Amatoxin (lethal) — delayed acute liver and kidney failure with high fatality',
  },
  {
    toxicName: '붉은사슴뿔버섯',
    edibleLookalike: '어린 영지버섯',
    keyDistinction: '선홍색 사슴뿔 모양으로 가늘게 갈라지며 접촉만으로도 피부 독성',
    category: '독버섯',
    toxicitySymptoms: '트리코테센 맹독 · 소량 섭취에도 장기 손상·피부 괴사 유발',
    nameEn: 'Poison Fire Coral (Podostroma)',
    lookalikeEn: 'Young Reishi Mushroom',
    distinguishEn: 'Bright scarlet antler-like branches; toxic even on skin contact',
    categoryEn: 'Toxic Mushroom',
    toxicityEn: 'Trichothecene mycotoxins — multi-organ failure and skin necrosis even in tiny doses',
  },
  {
    toxicName: '화경솔밭버섯',
    edibleLookalike: '느타리·표고버섯',
    keyDistinction: '대를 세로로 가르면 밑동 내부에 검은 반점이 뚜렷하게 보임',
    category: '독버섯',
    toxicitySymptoms: '일루딘S 독성 · 섭취 30분~3시간 내 심한 구토·설사·탈수',
    nameEn: 'Moon Night Mushroom (Omphalotus)',
    lookalikeEn: 'Oyster · Shiitake Mushroom',
    distinguishEn: 'Splitting the stem lengthwise reveals a distinct dark spot inside the base',
    categoryEn: 'Toxic Mushroom',
    toxicityEn: 'Illudin S — severe vomiting, diarrhea, and dehydration within 0.5–3 hours',
  },
];

/**
 * Checks whether any of the provided result texts (plant name, similar toxic name/warning, etc.)
 * contains one of the built-in offline toxic reference names (KO or EN), and returns the matched toxicName.
 */
export function findMatchedOfflineToxicName(
  texts: Array<string | null | undefined>
): string | null {
  const combinedRaw = texts
    .filter((t): t is string => typeof t === 'string' && t.trim() !== '' && t.trim() !== 'null')
    .join(' ');
  const combinedNoSpace = combinedRaw.replace(/\s+/g, '');
  const combinedLower = combinedRaw.toLowerCase();
  if (!combinedNoSpace) return null;

  for (const pair of OFFLINE_TOXIC_REFERENCE_PAIRS) {
    const normalizedToxic = pair.toxicName.replace(/\s+/g, '');
    const enMain = pair.nameEn.split('(')[0].trim().toLowerCase();
    if (
      (normalizedToxic && combinedNoSpace.includes(normalizedToxic)) ||
      (enMain && enMain.length >= 4 && combinedLower.includes(enMain))
    ) {
      return pair.toxicName;
    }
  }
  return null;
}
