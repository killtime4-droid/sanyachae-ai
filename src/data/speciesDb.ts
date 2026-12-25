/**
 * Unified Built-in Local Species Database (100% Offline, Zero API Cost)
 *
 * Includes:
 * - All 10 common Korean toxic plants & mushrooms from the offline toxic reference
 * - Representative Korean wild greens (산나물), medicinal herbs (약초), and mushrooms (버섯)
 *
 * Prioritized as Stage 1 in the 3-stage hybrid lookup:
 *   1. Local DB -> 2. Free Public Wikipedia REST API -> 3. Gemini API fallback
 *
 * Stage 1 also falls back to the offline public plants DB (`public/plants_db.json`,
 * see `offlinePlantsDb.ts`) when this curated list has no match. The curated list
 * below always wins, and only public entries with an explicit safety grade join here.
 */

import { findOfflinePlantExactMatch, findOfflinePlantMatch } from './offlinePlantsDb.ts';

export type SpeciesCategory =
  | '산나물'
  | '약초'
  | '버섯'
  | '독초'
  | '독버섯'
  | '식물'
  | '꽃'
  | '나무'
  | '열매나무'
  | '덩굴식물'
  | '풀';
export type SpeciesSafetyLevel = 'EDIBLE' | 'CAUTION' | 'TOXIC';

export interface LocalSpeciesEntry {
  id: string;
  category: SpeciesCategory;
  nameKo: string;
  nameEn: string;
  scientificName: string;
  safetyLevel: SpeciesSafetyLevel;
  summaryKo: string;
  summaryEn: string;
  distinguishKo: string;
  distinguishEn: string;
  lookalikeKo: string;
  lookalikeEn: string;
  wikiQueryKo: string;
  wikiQueryEn: string;
  imageUrl?: string;
  seasonKo?: string;
  seasonEn?: string;
  habitatKo?: string;
  habitatEn?: string;
  prepKo?: string;
  prepEn?: string;
  aliases?: string[];
  /** Where the entry came from. Omitted for the curated built-in list. */
  source?: 'builtin' | 'plantsDb';
  /** False when a public DB entry had no edibility/toxicity data (shown as CAUTION). */
  safetyVerified?: boolean;
}

export const LOCAL_SPECIES_DB: LocalSpeciesEntry[] = [
  // ============================================================
  // 1. Offline Toxic Plants & Mushrooms (10 core species)
  // ============================================================
  {
    id: 'toxic-veratrum',
    category: '독초',
    nameKo: '박새',
    nameEn: 'False Hellebore (Veratrum)',
    scientificName: 'Veratrum oxysepalum',
    safetyLevel: 'TOXIC',
    summaryKo: '산마늘(명이나물)과 자주 혼동되는 맹독성 식물입니다. 알칼로이드 독성으로 심한 구토·복통·서맥·저혈압을 유발합니다.',
    summaryEn: 'A highly toxic plant frequently confused with alpine leek. Contains alkaloids that cause severe vomiting, abdominal pain, bradycardia, and hypotension.',
    distinguishKo: '잎에 깊은 세로 주름·나란히맥이 뚜렷하고 마늘향이 전혀 없음',
    distinguishEn: 'Deep longitudinal pleated leaf veins; completely lacks garlic odor.',
    lookalikeKo: '산마늘(명이나물)',
    lookalikeEn: 'Alpine Leek (Myeongi)',
    wikiQueryKo: '박새_(식물)',
    wikiQueryEn: 'Veratrum_oxysepalum',
    seasonKo: '4월 ~ 6월 (어린 순 주의)',
    seasonEn: 'April – June (young shoots hazardous)',
    habitatKo: '고산 습지 및 숲속 그늘',
    habitatEn: 'Mountain wetlands and shaded woodland',
    aliases: ['여로과 박새', 'false hellebore', 'veratrum'],
  },
  {
    id: 'toxic-lily-of-the-valley',
    category: '독초',
    nameKo: '은방울꽃',
    nameEn: 'Lily of the Valley',
    scientificName: 'Convallaria keiskei',
    safetyLevel: 'TOXIC',
    summaryKo: '강심배당체(콘발라톡신)를 함유한 맹독초로 부정맥, 현기증, 심장 마비 위험이 있어 절대 섭취해서는 안 됩니다.',
    summaryEn: 'Contains potent cardiac glycosides (convallatoxin) that can trigger arrhythmia, dizziness, and cardiac arrest. Never consume.',
    distinguishKo: '잎이 두껍고 뻣뻣하며 마늘향이 없고 뿌리에 심장 독성 존재',
    distinguishEn: 'Thick, stiff leaves with no garlic scent; roots contain potent cardiac toxins.',
    lookalikeKo: '산마늘(명이나물)',
    lookalikeEn: 'Alpine Leek (Myeongi)',
    wikiQueryKo: '은방울꽃',
    wikiQueryEn: 'Convallaria_majalis',
    seasonKo: '4월 ~ 6월',
    seasonEn: 'April – June',
    habitatKo: '산지 숲속 반그늘',
    habitatEn: 'Part-shaded mountain forests',
    aliases: ['convallaria', 'lily of the valley'],
  },
  {
    id: 'toxic-marsh-marigold',
    category: '독초',
    nameKo: '동의나물',
    nameEn: 'Marsh Marigold (Caltha)',
    scientificName: 'Caltha palustris',
    safetyLevel: 'TOXIC',
    summaryKo: '곰취와 닮아 봄철 오식 사고가 잦은 독초입니다. 프로토아네모닌 독성으로 구강 작열감·구토·설사·위장염을 일으킵니다.',
    summaryEn: 'A toxic plant often mistaken for Gomchwi in spring. Contains protoanemonin causing oral burning, vomiting, diarrhea, and gastroenteritis.',
    distinguishKo: '습지 자생·잎에 광택이 강하고 가장자리 톱니가 둥글며 특유 향 없음',
    distinguishEn: 'Grows in wetlands; glossy leaves with rounded teeth and no herbal aroma.',
    lookalikeKo: '곰취',
    lookalikeEn: 'Ligularia (Gomchwi)',
    wikiQueryKo: '동의나물',
    wikiQueryEn: 'Caltha_palustris',
    seasonKo: '3월 ~ 5월',
    seasonEn: 'March – May',
    habitatKo: '계곡가·습지·물가',
    habitatEn: 'Streamsides, marshes, and wet ground',
    aliases: ['marsh marigold', 'caltha'],
  },
  {
    id: 'toxic-black-veratrum',
    category: '독초',
    nameKo: '여로',
    nameEn: 'Black False Hellebore',
    scientificName: 'Veratrum maackii',
    safetyLevel: 'TOXIC',
    summaryKo: '원추리 어린 순과 혼동되기 쉬운 맹독초로 베라트린계 알칼로이드가 구토, 마비, 호흡곤란, 저혈압을 유발합니다.',
    summaryEn: 'Easily confused with young daylily shoots. Veratrine alkaloids cause vomiting, numbness, respiratory distress, and hypotension.',
    distinguishKo: '잎에 깊은 주름과 잔털이 많으며 줄기 밑동이 붉은빛을 띰',
    distinguishEn: 'Heavily pleated leaves with fine hairs; reddish base on lower stem.',
    lookalikeKo: '원추리',
    lookalikeEn: 'Daylily Shoots',
    wikiQueryKo: '여로',
    wikiQueryEn: 'Veratrum_maackii',
    seasonKo: '4월 ~ 6월',
    seasonEn: 'April – June',
    habitatKo: '산지 초원 및 숲 가장자리',
    habitatEn: 'Mountain meadows and forest edges',
    aliases: ['black false hellebore'],
  },
  {
    id: 'toxic-water-hemlock',
    category: '독초',
    nameKo: '독미나리',
    nameEn: 'Water Hemlock (Cicuta)',
    scientificName: 'Cicuta virosa',
    safetyLevel: 'TOXIC',
    summaryKo: '시쿠톡신 맹독을 지닌 치명적 독초로 경련, 호흡 마비, 의식 소실을 유발합니다. 야생 미나리류 채취 시 각별히 주의해야 합니다.',
    summaryEn: 'Contains lethal cicutoxin causing seizures, respiratory paralysis, and loss of consciousness. Extreme caution around wild dropworts.',
    distinguishKo: '줄기가 굵고 속이 대나무 마디처럼 칸막이로 나뉘며 불쾌한 냄새',
    distinguishEn: 'Thick hollow stem partitioned like bamboo joints; unpleasant odor.',
    lookalikeKo: '미나리',
    lookalikeEn: 'Water Dropwort (Minari)',
    wikiQueryKo: '독미나리',
    wikiQueryEn: 'Cicuta_virosa',
    seasonKo: '4월 ~ 8월',
    seasonEn: 'April – August',
    habitatKo: '습지·저수지·물가',
    habitatEn: 'Wetlands, marshes, and stream banks',
    aliases: ['water hemlock', 'cicuta'],
  },
  {
    id: 'toxic-pokeweed',
    category: '독초',
    nameKo: '자리공',
    nameEn: 'Indian Pokeweed',
    scientificName: 'Phytolacca esculenta',
    safetyLevel: 'TOXIC',
    summaryKo: '뿌리가 더덕·도라지와 비슷해 오식되는 독초입니다. 피토락카톡신으로 격렬한 구토, 설사, 중추신경 마비를 유발합니다.',
    summaryEn: 'Roots resemble Deodeok or balloon flower root. Phytolaccatoxin triggers violent vomiting, diarrhea, and CNS depression.',
    distinguishKo: '줄기가 붉은빛이 돌고 뿌리 절단면에 뚜렷한 동심원 고리 무늬',
    distinguishEn: 'Reddish stem; cut root cross-section shows distinct concentric rings.',
    lookalikeKo: '더덕·도라지',
    lookalikeEn: 'Deodeok · Balloon Flower Root',
    wikiQueryKo: '자리공',
    wikiQueryEn: 'Phytolacca_americana',
    seasonKo: '연중 (뿌리 오식 주의)',
    seasonEn: 'Year-round (root hazard)',
    habitatKo: '인근 야산·밭둑·빈터',
    habitatEn: 'Hillsides, field margins, and disturbed soil',
    aliases: ['미국자리공', 'pokeweed', 'phytolacca'],
  },
  {
    id: 'toxic-paris',
    category: '독초',
    nameKo: '삿갓나물',
    nameEn: 'Paris Verticillata',
    scientificName: 'Paris verticillata',
    safetyLevel: 'TOXIC',
    summaryKo: '우산나물과 혼동되는 독초로 사포닌계 독성이 복통, 구토, 설사, 두통 및 전신 쇠약을 일으킵니다.',
    summaryEn: 'Mistaken for edible umbrella plant. Saponin toxins cause abdominal cramps, vomiting, diarrhea, headache, and weakness.',
    distinguishKo: '잎이 줄기 끝에 6~8장 돌려나며 잎 가장자리에 톱니가 없음',
    distinguishEn: '6–8 smooth-edged leaves whorled cleanly at the stem apex.',
    lookalikeKo: '우산나물',
    lookalikeEn: 'Umbrella Plant (Usannamul)',
    wikiQueryKo: '삿갓나물',
    wikiQueryEn: 'Paris_verticillata',
    seasonKo: '4월 ~ 6월',
    seasonEn: 'April – June',
    habitatKo: '깊은 산 숲속 그늘',
    habitatEn: 'Deep shaded mountain woodland',
    aliases: ['paris verticillata'],
  },
  {
    id: 'toxic-destroying-angel',
    category: '독버섯',
    nameKo: '독우산광대버섯',
    nameEn: 'Destroying Angel (Amanita virosa)',
    scientificName: 'Amanita virosa',
    safetyLevel: 'TOXIC',
    summaryKo: '아마톡신 맹독을 함유한 치사율 높은 독버섯입니다. 잠복기 후 급성 간·신장 부전을 일으키므로 흰색 야생 버섯은 절대 섭취하지 마세요.',
    summaryEn: 'Lethal amatoxin mushroom causing delayed acute liver and kidney failure. Never eat unidentified white wild mushrooms.',
    distinguishKo: '대 밑동에 뚜렷한 대주머니와 턱받이가 있는 순백색 맹독 버섯',
    distinguishEn: 'Pure white cap with distinct skirt ring and cup-like volva at stem base.',
    lookalikeKo: '흰색 식용 버섯',
    lookalikeEn: 'White Edible Mushrooms',
    wikiQueryKo: '독우산광대버섯',
    wikiQueryEn: 'Amanita_virosa',
    seasonKo: '7월 ~ 10월',
    seasonEn: 'July – October',
    habitatKo: '활엽수·침엽수 혼합림 땅 위',
    habitatEn: 'Forest floor in mixed deciduous and conifer woods',
    aliases: ['destroying angel', 'amanita virosa'],
  },
  {
    id: 'toxic-fire-coral',
    category: '독버섯',
    nameKo: '붉은사슴뿔버섯',
    nameEn: 'Poison Fire Coral (Podostroma)',
    scientificName: 'Podostroma cornu-damae',
    safetyLevel: 'TOXIC',
    summaryKo: '어린 영지버섯으로 오인되는 치명적 독버섯입니다. 트리코테센 맹독은 소량 섭취는 물론 피부 접촉만으로도 독성을 일으킵니다.',
    summaryEn: 'Deadly mushroom mistaken for young Reishi. Trichothecene mycotoxins cause multi-organ failure and skin necrosis even on contact.',
    distinguishKo: '선홍색 사슴뿔 모양으로 가늘게 갈라지며 접촉만으로도 피부 독성',
    distinguishEn: 'Bright scarlet antler-like branches; toxic even on skin contact.',
    lookalikeKo: '어린 영지버섯',
    lookalikeEn: 'Young Reishi Mushroom',
    wikiQueryKo: '붉은사슴뿔버섯',
    wikiQueryEn: 'Podostroma_cornu-damae',
    seasonKo: '6월 ~ 10월',
    seasonEn: 'June – October',
    habitatKo: '활엽수림 부식토·썩은 나무 근처',
    habitatEn: 'Humus and decaying wood in deciduous forests',
    aliases: ['poison fire coral', 'podostroma'],
  },
  {
    id: 'toxic-omphalotus',
    category: '독버섯',
    nameKo: '화경솔밭버섯',
    nameEn: 'Moon Night Mushroom (Omphalotus)',
    scientificName: 'Omphalotus japonicus',
    safetyLevel: 'TOXIC',
    summaryKo: '느타리·표고버섯과 닮아 국내 독버섯 중독 사고가 잦은 종입니다. 일루딘S 독성으로 30분~3시간 내 심한 구토·설사를 유발합니다.',
    summaryEn: 'Frequently confused with oyster or shiitake mushrooms. Illudin S causes severe vomiting, diarrhea, and dehydration within 0.5–3 hours.',
    distinguishKo: '대를 세로로 가르면 밑동 내부에 검은 반점이 뚜렷하게 보임',
    distinguishEn: 'Splitting the stem lengthwise reveals a distinct dark spot inside the base.',
    lookalikeKo: '느타리·표고버섯',
    lookalikeEn: 'Oyster · Shiitake Mushroom',
    wikiQueryKo: '화경솔밭버섯',
    wikiQueryEn: 'Omphalotus_japonicus',
    seasonKo: '9월 ~ 11월',
    seasonEn: 'September – November',
    habitatKo: '활엽수(너도밤나무 등) 고사목',
    habitatEn: 'Dead deciduous logs and trunks',
    aliases: ['화경버섯', 'moon night mushroom', 'omphalotus'],
  },

  // ============================================================
  // 2. Representative Korean Wild Greens (산나물)
  // ============================================================
  {
    id: 'edible-gomchwi',
    category: '산나물',
    nameKo: '곰취',
    nameEn: 'Gomchwi (Ligularia fischeri)',
    scientificName: 'Ligularia fischeri',
    safetyLevel: 'EDIBLE',
    summaryKo: '깊은 산 습윤한 곳에 자라는 대표적인 봄 산나물로, 은은하고 향긋한 취나물 향과 부드러운 식감이 특징입니다.',
    summaryEn: 'A prized spring wild green growing in moist mountain valleys, known for its rich herbal aroma and tender heart-shaped leaves.',
    distinguishKo: '잎이 부드럽고 광택이 적으며 가장자리에 뾰족한 톱니, 잎자루에 붉은빛 줄과 특유 향 존재',
    distinguishEn: 'Soft, matte heart-shaped leaves with sharp serrated edges, reddish-streaked petioles, and distinct herbal scent.',
    lookalikeKo: '동의나물 (독초 — 광택 강함·둥근 톱니·향 없음)',
    lookalikeEn: 'Marsh Marigold (Toxic — glossy, rounded teeth, no aroma)',
    wikiQueryKo: '곰취',
    wikiQueryEn: 'Ligularia_fischeri',
    seasonKo: '4월 ~ 5월',
    seasonEn: 'April – May',
    habitatKo: '해발 높은 산지 습윤한 반그늘',
    habitatEn: 'High-altitude moist shaded slopes',
    prepKo: '어린 잎은 생쌈으로 먹거나 끓는 물에 20~30초 데쳐 무침·장아찌로 활용',
    prepEn: 'Eat tender leaves fresh as wraps or blanch 20–30s for seasoned greens and pickles.',
    aliases: ['gomchwi', 'ligularia'],
  },
  {
    id: 'edible-cham-dureup',
    category: '산나물',
    nameKo: '참두릅',
    nameEn: 'Korean Angelica Tree Shoot (Cham-dureup)',
    scientificName: 'Aralia elata',
    safetyLevel: 'EDIBLE',
    summaryKo: '두릅나무 가지 끝에서 돋는 봄철 대표 산나물로, 쌉싸름한 향과 아삭한 식감이 뛰어나며 사포닌이 풍부합니다.',
    summaryEn: 'A classic spring tree shoot harvested from Aralia elata tips, prized for its crisp texture, delicate bitterness, and saponins.',
    distinguishKo: '가지에 날카로운 가시가 있고 새순 밑동에 갈색 비늘잎(포엽)이 감싸고 있음',
    distinguishEn: 'Thorny woody branches with brown papery scales wrapping the base of the emerging shoot.',
    lookalikeKo: '옻나무 순 (피부 알레르기 유발 — 가시 없고 붉은빛 띰)',
    lookalikeEn: 'Lacquer Tree Shoot (Allergenic — thornless, reddish tint)',
    wikiQueryKo: '두릅나무',
    wikiQueryEn: 'Aralia_elata',
    seasonKo: '4월 ~ 5월',
    seasonEn: 'April – May',
    habitatKo: '양지바른 산기슭 및 숲 가장자리',
    habitatEn: 'Sunny mountain slopes and forest edges',
    prepKo: '밑동 목질부와 가시를 제거하고 끓는 소금물에 30~50초 데쳐 찬물에 헹굼',
    prepEn: 'Trim woody base and thorns, blanch in salted boiling water for 30–50s, then rinse cold.',
    aliases: ['두릅', '두릅나무', 'aralia shoot', 'dureup'],
  },
  {
    id: 'edible-chwinamul',
    category: '산나물',
    nameKo: '취나물',
    nameEn: 'Aster Scaber (Chamchwi)',
    scientificName: 'Doellingeria scabra',
    safetyLevel: 'EDIBLE',
    summaryKo: '국내에서 가장 널리 식용하는 참취 기반 산나물로, 쌉싸름하고 구수한 향이 풍부해 나물무침과 묵나물로 사랑받습니다.',
    summaryEn: 'Korea’s most popular wild mountain green (Chamchwi), valued for its savory herbal aroma in fresh or dried dishes.',
    distinguishKo: '잎 표면이 약간 거칠고 심장형이며 가장자리에 불규칙한 톱니와 향긋한 취향 존재',
    distinguishEn: 'Slightly rough heart-shaped leaves with irregular serrations and classic herbal scent.',
    lookalikeKo: '동의나물·투구꽃 어린 순 (독초)',
    lookalikeEn: 'Marsh Marigold · Monkshood young shoots (Toxic)',
    wikiQueryKo: '참취',
    wikiQueryEn: 'Doellingeria_scabra',
    seasonKo: '3월 ~ 5월',
    seasonEn: 'March – May',
    habitatKo: '전국 산지 양지·반그늘',
    habitatEn: 'Sunny to part-shaded mountain slopes nationwide',
    prepKo: '끓는 소금물에 40~60초 데쳐 아린 맛을 빼고 찬물에 10분간 우려낸 뒤 무침',
    prepEn: 'Blanch 40–60s in salted water and soak 10 minutes in cold water before seasoning.',
    aliases: ['참취', 'aster scaber', 'chamchwi'],
  },
  {
    id: 'edible-ssuk',
    category: '산나물',
    nameKo: '쑥',
    nameEn: 'Korean Mugwort (Ssuk)',
    scientificName: 'Artemisia princeps',
    safetyLevel: 'EDIBLE',
    summaryKo: '봄철 들판과 산기슭에서 흔히 자라는 국화과 다년생 초본으로, 특유의 강한 향기와 따뜻한 성질을 지닙니다.',
    summaryEn: 'A widely known perennial herb of fields and hillsides with an unmistakable aromatic scent used in soups and rice cakes.',
    distinguishKo: '잎이 깃털 모양으로 깊게 갈라지고 잎 뒷면에 흰색 솜털이 빽빽하며 강한 쑥향',
    distinguishEn: 'Deeply pinnately lobed leaves with dense white woolly hairs underneath and strong mugwort scent.',
    lookalikeKo: '돼지풀·투구꽃 어린 순 (쑥향 없음)',
    lookalikeEn: 'Ragweed · Monkshood shoots (no mugwort aroma)',
    wikiQueryKo: '쑥',
    wikiQueryEn: 'Artemisia_princeps',
    seasonKo: '3월 ~ 5월',
    seasonEn: 'March – May',
    habitatKo: '양지바른 들판·산기슭·밭둑 (도로변 중금속 오염지 피할 것)',
    habitatEn: 'Sunny fields and hillsides (avoid polluted roadsides)',
    prepKo: '깨끗이 씻어 국·전·떡에 활용하거나 30초 데쳐 냉동 보관',
    prepEn: 'Wash thoroughly for soups, pancakes, or rice cakes; blanch 30s before freezing.',
    aliases: ['참쑥', 'mugwort', 'artemisia'],
  },
  {
    id: 'edible-naengi',
    category: '산나물',
    nameKo: '냉이',
    nameEn: "Shepherd's Purse (Naengi)",
    scientificName: 'Capsella bursa-pastoris',
    safetyLevel: 'EDIBLE',
    summaryKo: '이른 봄 가장 먼저 돋는 대표 봄나물로, 뿌리까지 함께 먹으며 특유의 향긋하고 구수한 풍미가 뛰어납니다.',
    summaryEn: 'One of the earliest spring wild greens; both leaves and aromatic roots are eaten in soups and seasoned side dishes.',
    distinguishKo: '땅에 바짝 붙어 로제트 형태로 자라며 잎이 깃꼴로 갈라지고 흰 뿌리에서 특유 냉이향',
    distinguishEn: 'Low basal rosette with pinnately lobed leaves and slender white roots carrying a nutty aroma.',
    lookalikeKo: '꽃다지·개갓냉이 (향과 잎 결이 다름)',
    lookalikeEn: 'Whitlow grass (different scent and leaf texture)',
    wikiQueryKo: '냉이',
    wikiQueryEn: 'Capsella_bursa-pastoris',
    seasonKo: '2월 ~ 4월',
    seasonEn: 'February – April',
    habitatKo: '들판·밭둑·양지바른 풀밭',
    habitatEn: 'Open fields, farm margins, and sunny grasslands',
    prepKo: '잔뿌리 흙을 꼼꼼히 씻어 된장국에 넣거나 30초 데쳐 무침',
    prepEn: 'Scrub soil from roots thoroughly; simmer in soybean paste soup or blanch 30s.',
    aliases: ["shepherd's purse", 'naengi', 'capsella'],
  },
  {
    id: 'edible-dallae',
    category: '산나물',
    nameKo: '달래',
    nameEn: 'Korean Wild Chive (Dallae)',
    scientificName: 'Allium monanthum',
    safetyLevel: 'EDIBLE',
    summaryKo: '알싸한 마늘·파 향이 살아 있는 봄철 산야초로, 둥근 비늘줄기(알뿌리)와 가느다란 잎을 함께 식용합니다.',
    summaryEn: 'A pungent spring wild chive with a tiny white bulb and slender leaves, prized raw in soy sauces and soups.',
    distinguishKo: '실처럼 가느다란 잎과 하얀 둥근 알뿌리, 꺾었을 때 뚜렷한 파·마늘향',
    distinguishEn: 'Thread-like slender leaves, small round white bulb, and unmistakable chive/garlic aroma.',
    lookalikeKo: '무릇·산자고 어린 순 (파·마늘향 없음)',
    lookalikeEn: 'Barnardia · Amana shoots (no onion/garlic scent)',
    wikiQueryKo: '달래',
    wikiQueryEn: 'Allium_monanthum',
    seasonKo: '3월 ~ 4월',
    seasonEn: 'March – April',
    habitatKo: '산기슭·들판의 양지바른 풀밭',
    habitatEn: 'Sunny hillsides and grassy meadows',
    prepKo: '알뿌리 겉껍질과 검은 돌기를 떼어내고 깨끗이 씻어 생무침·달래장·된장찌개 활용',
    prepEn: 'Peel outer bulb skin, remove dark tip, wash cleanly for raw salads, soy sauce, or stews.',
    aliases: ['wild chive', 'dallae'],
  },
  {
    id: 'edible-deodeok',
    category: '산나물',
    nameKo: '더덕',
    nameEn: 'Deodeok (Codonopsis lanceolata)',
    scientificName: 'Codonopsis lanceolata',
    safetyLevel: 'EDIBLE',
    summaryKo: '향이 진하고 사포닌이 풍부한 덩굴성 다년생 식물로, 뿌리를 구이·무침·장아찌로 널리 식용합니다.',
    summaryEn: 'A fragrant climbing perennial whose aromatic, saponin-rich roots are prized grilled or seasoned.',
    distinguishKo: '잎이 4장씩 모여 나며 줄기·뿌리를 자르면 흰 진액과 강한 특유의 더덕향 발생',
    distinguishEn: 'Leaves arranged in whorls of four; cutting stem or root yields white milky sap and rich aroma.',
    lookalikeKo: '자리공 뿌리 (독초 — 동심원 고리 무늬·흰 진액 없음)',
    lookalikeEn: 'Indian Pokeweed Root (Toxic — concentric rings, no milky sap)',
    wikiQueryKo: '더덕',
    wikiQueryEn: 'Codonopsis_lanceolata',
    seasonKo: '4월 ~ 5월(순) / 10월 ~ 11월(뿌리)',
    seasonEn: 'Apr–May (shoots) / Oct–Nov (roots)',
    habitatKo: '산지 숲속 부식질이 풍부한 반그늘',
    habitatEn: 'Humus-rich part-shaded mountain forests',
    prepKo: '껍질을 벗겨 소금물에 10분 담가 쓴맛을 뺀 뒤 방망이로 두드려 구이·무침',
    prepEn: 'Peel, soak in salted water 10 min to reduce bitterness, pound lightly, and grill or season.',
    aliases: ['deodeok', 'codonopsis'],
  },
  {
    id: 'edible-doraji',
    category: '산나물',
    nameKo: '도라지',
    nameEn: 'Balloon Flower Root (Doraji)',
    scientificName: 'Platycodon grandiflorus',
    safetyLevel: 'EDIBLE',
    summaryKo: '기관지 건강에 도움을 주는 사포닌이 풍부한 다년생 초본으로, 뿌리를 나물·무침·청으로 활용합니다.',
    summaryEn: 'A perennial herb rich in saponins supportive of throat health; roots are eaten sautéed, seasoned, or steeped.',
    distinguishKo: '줄기를 자르면 흰 유액이 나오고 보라색 또는 흰색 별 모양 꽃이 핌',
    distinguishEn: 'Exudes white milky sap when cut; produces star-shaped violet or white bell flowers.',
    lookalikeKo: '자리공 뿌리 (독초 — 붉은 줄기·동심원 절단면)',
    lookalikeEn: 'Indian Pokeweed Root (Toxic — reddish stem, concentric rings)',
    wikiQueryKo: '도라지',
    wikiQueryEn: 'Platycodon_grandiflorus',
    seasonKo: '봄·가을 뿌리 채취',
    seasonEn: 'Spring & autumn root harvest',
    habitatKo: '양지바른 산기슭 풀밭',
    habitatEn: 'Sunny grassy mountain slopes',
    prepKo: '껍질을 벗겨 가늘게 찢은 뒤 굵은소금으로 주물러 아린 맛을 빼고 조리',
    prepEn: 'Peel, shred thinly, rub with coarse salt and rinse to remove bitterness before cooking.',
    aliases: ['balloon flower', 'doraji', 'platycodon'],
  },
  {
    id: 'edible-sanmaneul',
    category: '산나물',
    nameKo: '산마늘(명이나물)',
    nameEn: 'Alpine Leek (Myeongi)',
    scientificName: 'Allium microdictyon',
    safetyLevel: 'EDIBLE',
    summaryKo: '고산지대에 자라는 귀한 산나물로, 잎을 비비면 진한 마늘향이 나며 장아찌와 생쌈으로 인기가 높습니다.',
    summaryEn: 'A prized alpine wild leek emitting a strong garlic aroma when crushed; widely enjoyed pickled or fresh.',
    distinguishKo: '잎이 매끈하고 광택이 약간 있으며 잎을 비비면 뚜렷한 마늘향 (가장 중요한 구별점)',
    distinguishEn: 'Smooth leaves emitting an unmistakable garlic odor when bruised (critical diagnostic trait).',
    lookalikeKo: '박새·은방울꽃 (맹독초 — 마늘향 전혀 없음)',
    lookalikeEn: 'False Hellebore · Lily of the Valley (Lethal — zero garlic odor)',
    wikiQueryKo: '산마늘',
    wikiQueryEn: 'Allium_victorialis',
    seasonKo: '4월 ~ 5월',
    seasonEn: 'April – May',
    habitatKo: '고산 활엽수림 하부 습윤지',
    habitatEn: 'Moist understory of high-altitude deciduous forests',
    prepKo: '반드시 마늘향을 개별 확인한 뒤 생쌈·장아찌로 활용',
    prepEn: 'Verify garlic odor on every leaf individually before eating fresh or pickling.',
    aliases: ['산마늘', '명이나물', 'alpine leek', 'myeongi'],
  },
  {
    id: 'caution-wonchuri',
    category: '산나물',
    nameKo: '원추리',
    nameEn: 'Daylily Shoot (Wonchuri)',
    scientificName: 'Hemerocallis fulva',
    safetyLevel: 'CAUTION',
    summaryKo: '어린 순은 봄나물로 식용하지만 콜히친 성분이 있어 생식은 금지되며, 반드시 충분히 데치고 물에 우려내야 합니다.',
    summaryEn: 'Young spring shoots are edible only after thorough blanching and soaking; raw or mature leaves contain toxic colchicine.',
    distinguishKo: '잎이 매끈하고 잔털이 없으며 밑동이 연두~흰색 (성장할수록 독성 증가)',
    distinguishEn: 'Smooth, hairless V-folded leaves with pale green-white base (toxicity rises as plant matures).',
    lookalikeKo: '여로 (맹독초 — 깊은 주름·잔털·붉은 밑동)',
    lookalikeEn: 'Black False Hellebore (Lethal — pleated hairy leaves, reddish base)',
    wikiQueryKo: '원추리',
    wikiQueryEn: 'Hemerocallis_fulva',
    seasonKo: '3월 ~ 4월 (어린 순 한정)',
    seasonEn: 'March – April (young shoots only)',
    habitatKo: '양지바른 산기슭·풀밭',
    habitatEn: 'Sunny mountain slopes and meadows',
    prepKo: '어린 순만 채취해 끓는 물에 1~2분 충분히 데친 뒤 찬물에 2시간 이상 우려내어 조리',
    prepEn: 'Use young shoots only; boil 1–2 minutes thoroughly and soak in cold water for 2+ hours.',
    aliases: ['넘나물', 'daylily', 'wonchuri', 'hemerocallis'],
  },
  {
    id: 'caution-gosari',
    category: '산나물',
    nameKo: '고사리',
    nameEn: 'Bracken Fern (Gosari)',
    scientificName: 'Pteridium aquilinum',
    safetyLevel: 'CAUTION',
    summaryKo: '한국 대표 나물 재료이지만 생고사리에는 프타퀼로사이드와 티아미나아제 독성이 있어 반드시 삶고 우려내어 식용해야 합니다.',
    summaryEn: 'A staple Korean wild vegetable, but raw bracken contains toxic ptaquiloside and thiaminase; must be boiled and soaked thoroughly.',
    distinguishKo: '어린 순 끝이 주먹처럼 말려 있고 갈색 솜털이 덮여 있음',
    distinguishEn: 'Young fiddleheads coiled tightly with fine brownish fuzz.',
    lookalikeKo: '고비 (식용), 관중류 (독성 양치식물)',
    lookalikeEn: 'Royal fern (edible), toxic wood ferns',
    wikiQueryKo: '고사리',
    wikiQueryEn: 'Pteridium_aquilinum',
    seasonKo: '4월 ~ 5월',
    seasonEn: 'April – May',
    habitatKo: '양지바른 야산·구릉지',
    habitatEn: 'Sunny hills and open woodland',
    prepKo: '끓는 물에 5분 이상 충분히 삶고 12시간 이상 찬물에 갈아주며 우려낸 뒤 조리',
    prepEn: 'Boil thoroughly for 5+ minutes and soak in fresh water for 12+ hours (changing water) before cooking.',
    aliases: ['bracken fern', 'gosari'],
  },

  // ============================================================
  // 3. Representative Medicinal Herbs (약초)
  // ============================================================
  {
    id: 'herb-insam',
    category: '약초',
    nameKo: '인삼',
    nameEn: 'Korean Ginseng (Insam)',
    scientificName: 'Panax ginseng',
    safetyLevel: 'CAUTION',
    summaryKo: '진세노사이드(사포닌)가 풍부한 대표 약용 식물로, 기력 회복과 면역 지원에 쓰이나 열이 많거나 고혈압·항응고제 복용 시 주의가 필요합니다.',
    summaryEn: 'Iconic medicinal root rich in ginsenosides for vitality and immune support. Use caution with fever, hypertension, or blood thinners.',
    distinguishKo: '손바닥 모양 겹잎(5소엽)이 돌려나고 붉은 열매, 뿌리에서 특유의 쌉싸름한 인삼향',
    distinguishEn: 'Palmately compound leaves (5 leaflets), bright red berries, and characteristic earthy ginseng aroma.',
    lookalikeKo: '미국자리공·독초 뿌리 (인삼향 없음)',
    lookalikeEn: 'Pokeweed root (no ginseng aroma)',
    wikiQueryKo: '인삼',
    wikiQueryEn: 'Panax_ginseng',
    seasonKo: '가을 뿌리 수확',
    seasonEn: 'Autumn root harvest',
    habitatKo: '서늘하고 배수가 좋은 반그늘 산림',
    habitatEn: 'Cool, well-drained shaded forest slopes',
    prepKo: '깨끗이 씻어 차·삼계탕·달임액으로 적정량 섭취 (과다 복용 주의)',
    prepEn: 'Wash cleanly and consume moderately as tea, decoction, or culinary broth.',
    aliases: ['산삼', '장뇌삼', 'ginseng', 'panax'],
  },
  {
    id: 'herb-danggwi',
    category: '약초',
    nameKo: '당귀',
    nameEn: 'Korean Angelica (Cham-danggwi)',
    scientificName: 'Angelica gigas',
    safetyLevel: 'EDIBLE',
    summaryKo: '특유의 진한 한약 향이 나는 미나리과 약초로, 어린 잎은 쌈채소로 먹고 뿌리는 보혈·순환 약재로 쓰입니다.',
    summaryEn: 'Aromatic medicinal herb of the carrot family; young leaves are eaten as wraps and roots are used in traditional wellness.',
    distinguishKo: '잎이 깊게 갈라지고 광택이 있으며 잎·줄기를 비비면 강하고 달콤쌉싸름한 당귀향',
    distinguishEn: 'Deeply divided glossy leaves releasing a rich, sweet-herbal angelica fragrance when rubbed.',
    lookalikeKo: '개구릿대·독미나리 (불쾌한 냄새·독성)',
    lookalikeEn: 'Wild angelica look-alikes · Water hemlock (unpleasant odor, toxic)',
    wikiQueryKo: '참당귀',
    wikiQueryEn: 'Angelica_gigas',
    seasonKo: '4월 ~ 6월(잎) / 가을(뿌리)',
    seasonEn: 'Apr–Jun (leaves) / Autumn (roots)',
    habitatKo: '산골짜기 습윤한 반그늘',
    habitatEn: 'Moist shaded mountain valleys',
    prepKo: '어린 잎은 생쌈·장아찌로, 말린 뿌리는 차·한방 육수로 활용',
    prepEn: 'Use tender leaves fresh or pickled; simmer dried roots in herbal teas or broths.',
    aliases: ['참당귀', 'angelica gigas', 'danggwi'],
  },
  {
    id: 'herb-hwanggi',
    category: '약초',
    nameKo: '황기',
    nameEn: 'Astragalus Root (Hwanggi)',
    scientificName: 'Astragalus membranaceus',
    safetyLevel: 'EDIBLE',
    summaryKo: '콩과 다년생 약초로 뿌리를 달여 차나 백숙 육수로 널리 활용하며, 기력 보강과 땀 조절에 전통적으로 쓰입니다.',
    summaryEn: 'A perennial legume root widely simmered in Korean broths and herbal teas for traditional stamina and vitality support.',
    distinguishKo: '작은 타원형 잎이 깃꼴로 마주나며 뿌리 껍질은 연황갈색, 속은 노란빛·단맛',
    distinguishEn: 'Pinnate small oval leaflets; light tan root bark with yellowish sweet-scented interior.',
    lookalikeKo: '야생 콩과 잡초 (뿌리 향과 조직이 다름)',
    lookalikeEn: 'Wild legume weeds (different root scent and texture)',
    wikiQueryKo: '황기',
    wikiQueryEn: 'Astragalus_propinquus',
    seasonKo: '가을 뿌리 채취',
    seasonEn: 'Autumn root harvest',
    habitatKo: '배수 좋은 고산지대 양지',
    habitatEn: 'Well-drained sunny highlands',
    prepKo: '건조 뿌리를 흐르는 물에 씻어 물에 30~60분 달여 차나 육수로 활용',
    prepEn: 'Rinse dried roots and simmer 30–60 minutes for herbal tea or soup stock.',
    aliases: ['astragalus', 'hwanggi'],
  },
  {
    id: 'herb-gyeousari',
    category: '약초',
    nameKo: '겨우살이',
    nameEn: 'Korean Mistletoe (Gyeousari)',
    scientificName: 'Viscum album var. coloratum',
    safetyLevel: 'CAUTION',
    summaryKo: '참나무 등 활엽수 가지에 기생하는 상록 반기생 식물로, 민간에서 차로 달여 마시나 생식 및 과다 복용은 피해야 합니다.',
    summaryEn: 'An evergreen hemiparasitic plant growing on deciduous trees (especially oaks). Traditionally steeped dried, never eat raw or in excess.',
    distinguishKo: '겨울 낙엽진 참나무 가지에 둥근 초록 덩어리로 붙어 자라며 Y자형 가지와 투명 노란 열매',
    distinguishEn: 'Green spherical clusters on bare winter oak branches with forked Y-stems and translucent yellowish berries.',
    lookalikeKo: '유독 기주(밤나무·버드나무 외 독성 수목) 착생 개체 주의',
    lookalikeEn: 'Avoid specimens growing on toxic host trees',
    wikiQueryKo: '겨우살이',
    wikiQueryEn: 'Viscum_album',
    seasonKo: '12월 ~ 2월',
    seasonEn: 'December – February',
    habitatKo: '고산 참나무·물오리나무 가지 위',
    habitatEn: 'High branches of oak and alder trees',
    prepKo: '반드시 건조 후 소량만 약불에 달여 섭취 (열매 생식 금지·임산부 주의)',
    prepEn: 'Dry thoroughly and decoct small amounts gently (never eat raw berries; avoid during pregnancy).',
    aliases: ['참나무 겨우살이', 'mistletoe', 'viscum'],
  },
  {
    id: 'herb-ikmocho',
    category: '약초',
    nameKo: '익모초',
    nameEn: 'Korean Motherwort (Ikmocho)',
    scientificName: 'Leonurus japonicus',
    safetyLevel: 'CAUTION',
    summaryKo: '강한 쓴맛을 지닌 꿀풀과 약초로 전통적으로 여성 건강과 더위 해소에 쓰였으나, 임산부는 복용을 피해야 합니다.',
    summaryEn: 'A sharply bitter mint-family herb traditionally used for circulation and summer fatigue. Strictly avoid during pregnancy.',
    distinguishKo: '네모난 줄기와 깊게 갈라진 마주나는 잎, 여름철 연보라색 층층 꽃',
    distinguishEn: 'Square stem, deeply lobed opposite leaves, and tiered pale-purple summer blooms.',
    lookalikeKo: '쑥·들깨류 (익모초는 줄기가 네모나고 강한 쓴맛)',
    lookalikeEn: 'Mugwort (motherwort has a distinctly square stem and intense bitterness)',
    wikiQueryKo: '익모초',
    wikiQueryEn: 'Leonurus_japonicus',
    seasonKo: '5월 ~ 8월',
    seasonEn: 'May – August',
    habitatKo: '양지바른 들판·산기슭',
    habitatEn: 'Sunny fields and foothills',
    prepKo: '건조 후 소량 달여 차로 활용 (임산부 및 저혈압자 복용 금지)',
    prepEn: 'Dry and steep in small amounts (contraindicated in pregnancy).',
    aliases: ['motherwort', 'leonurus', 'ikmocho'],
  },

  // ============================================================
  // 4. Representative Mushrooms (버섯)
  // ============================================================
  {
    id: 'mushroom-neungi',
    category: '버섯',
    nameKo: '능이버섯',
    nameEn: 'Sarcodon Aspratus (Neungi Mushroom)',
    scientificName: 'Sarcodon aspratus',
    safetyLevel: 'CAUTION',
    summaryKo: '깊은 참나무 숲에서 가을에 나는 귀한 향버섯으로 풍미가 뛰어나지만, 생식 시 위장 장애를 일으켜 반드시 데쳐 익혀 먹어야 합니다.',
    summaryEn: 'A prized aromatic autumn oak-forest mushroom. Never eat raw—must be blanched and cooked thoroughly to avoid stomach upset.',
    distinguishKo: '나팔 모양 흑갈색 갓 위에 거친 비늘, 갓 뒷면이 주름이 아닌 미세한 바늘(침) 구조',
    distinguishEn: 'Funnel-shaped dark brown scaly cap with tiny spines (teeth) underneath instead of gills.',
    lookalikeKo: '쓴능이버섯·노루털버섯 (강한 쓴맛)',
    lookalikeEn: 'Bitter Sarcodon species (strongly bitter taste)',
    wikiQueryKo: '능이버섯',
    wikiQueryEn: 'Sarcodon_aspratus',
    seasonKo: '9월 ~ 10월',
    seasonEn: 'September – October',
    habitatKo: '참나무(활엽수)림 부식토 땅 위',
    habitatEn: 'Forest floor in mature oak woodlands',
    prepKo: '생식 금지 — 끓는 물에 1~2분 데쳐 쓴물을 빼고 백숙·전골·볶음으로 조리',
    prepEn: 'Do not eat raw — blanch 1–2 minutes to remove bitterness, then cook thoroughly.',
    aliases: ['향버섯', 'sarcodon', 'neungi'],
  },
  {
    id: 'mushroom-pyogo',
    category: '버섯',
    nameKo: '표고버섯',
    nameEn: 'Shiitake Mushroom (Pyogo)',
    scientificName: 'Lentinula edodes',
    safetyLevel: 'EDIBLE',
    summaryKo: '참나무 고사목에 자라는 대표 식용 버섯으로 구수한 향과 감칠맛이 뛰어나며, 야생 채취 시 화경솔밭버섯과 반드시 구별해야 합니다.',
    summaryEn: 'A classic savory edible mushroom growing on dead oak logs. In the wild, always distinguish it from the toxic Moon Night Mushroom.',
    distinguishKo: '갈색 갓과 흰 주름살, 대를 세로로 갈랐을 때 내부가 깨끗한 흰색(검은 반점 없음)',
    distinguishEn: 'Brown cap, white gills, and clean white interior when stem is split lengthwise (no black spot).',
    lookalikeKo: '화경솔밭버섯 (독버섯 — 대 밑동 내부에 검은 반점)',
    lookalikeEn: 'Moon Night Mushroom (Toxic — distinct black spot inside stem base)',
    wikiQueryKo: '표고',
    wikiQueryEn: 'Shiitake',
    seasonKo: '봄·가을',
    seasonEn: 'Spring & Autumn',
    habitatKo: '참나무·밤나무 등 활엽수 고사목',
    habitatEn: 'Dead oak, chestnut, and hardwood logs',
    prepKo: '충분히 익혀 구이·볶음·육수로 활용 (덜 익힌 표고는 드물게 피부염 유발 가능)',
    prepEn: 'Cook thoroughly for grilling, stir-fry, or broth (undercooked shiitake can rarely cause dermatitis).',
    aliases: ['표고', 'shiitake', 'lentinula'],
  },
  {
    id: 'mushroom-songi',
    category: '버섯',
    nameKo: '송이버섯',
    nameEn: 'Matsutake Mushroom (Songi)',
    scientificName: 'Tricholoma matsutake',
    safetyLevel: 'EDIBLE',
    summaryKo: '살아있는 적송(소나무) 뿌리와 공생하는 최고급 야생 버섯으로, 특유의 진한 솔향이 뚜렷합니다.',
    summaryEn: 'A highly prized wild autumn mushroom symbiotic with living red pine roots, famous for its intense spicy pine aroma.',
    distinguishKo: '갈색 섬유질 갓과 두꺼운 흰 대, 찢었을 때 쫄깃한 결 및 강한 송이 특유 향기',
    distinguishEn: 'Fibrous brown cap, stout white stem, firm fibrous flesh, and unmistakable piney aroma.',
    lookalikeKo: '광대버섯류·독버섯 (대주머니 존재·송이향 없음)',
    lookalikeEn: 'Amanita species (volva at base, lacks piney aroma)',
    wikiQueryKo: '송이',
    wikiQueryEn: 'Matsutake',
    seasonKo: '9월 ~ 10월',
    seasonEn: 'September – October',
    habitatKo: '배수 좋은 20~60년생 적송림 땅 위',
    habitatEn: 'Well-drained red pine forest floors',
    prepKo: '물에 오래 담그지 말고 겉흙만 젖은 천으로 닦아 구이·솥밥·전골로 조리',
    prepEn: 'Wipe soil gently with a damp cloth without soaking; grill or cook in rice/hotpots.',
    aliases: ['송이', 'matsutake', 'tricholoma'],
  },
  {
    id: 'mushroom-yeongji',
    category: '버섯',
    nameKo: '영지버섯',
    nameEn: 'Reishi Mushroom (Yeongji)',
    scientificName: 'Ganoderma lucidum',
    safetyLevel: 'CAUTION',
    summaryKo: '옻칠한 듯 윤기 나는 갓이 특징인 약용 버섯으로, 단단해 직접 먹지 않고 얇게 썰어 차로 달여 마십니다.',
    summaryEn: 'A glossy, woody medicinal polypore mushroom; too tough to eat directly—sliced and simmered as bitter herbal tea.',
    distinguishKo: '딱딱한 목질에 적갈색~황갈색 광택 갓과 흰색~황색 관공(구멍) 아랫면',
    distinguishEn: 'Hard woody texture with varnished reddish-brown cap and pale porous underside.',
    lookalikeKo: '붉은사슴뿔버섯 (치명적 맹독 — 부드러운 육질·선홍색 사슴뿔 모양)',
    lookalikeEn: 'Poison Fire Coral (Lethal — soft flesh, bright scarlet antler branches)',
    wikiQueryKo: '영지_(버섯)',
    wikiQueryEn: 'Lingzhi_(mushroom)',
    seasonKo: '7월 ~ 10월',
    seasonEn: 'July – October',
    habitatKo: '활엽수(참나무·매실나무) 그루터기',
    habitatEn: 'Hardwood stumps and dead roots',
    prepKo: '건조 후 얇게 썰어 대추·감초 등과 함께 약불에 달여 차로 음용 (어린 붉은 버섯 채취 금지)',
    prepEn: 'Dry, slice thinly, and decoct gently as tea (never harvest soft bright-red young fungi).',
    aliases: ['영지', 'reishi', 'ganoderma', 'lingzhi'],
  },
  {
    id: 'mushroom-sanghwang',
    category: '버섯',
    nameKo: '상황버섯',
    nameEn: 'Phellinus Linteus (Sanghwang)',
    scientificName: 'Sanghuangporus sanghuang',
    safetyLevel: 'CAUTION',
    summaryKo: '뽕나무 등 활엽수 줄기에 다년생으로 자라는 약용 버섯으로, 황금빛 아랫면과 단단한 목질이 특징입니다.',
    summaryEn: 'A perennial woody medicinal polypore growing on mulberry and hardwood trunks, featuring a golden-yellow porous underside.',
    distinguishKo: '윗면은 흑갈색 균열, 가장자리와 아랫면(관공)은 선명한 황갈색·노란빛',
    distinguishEn: 'Dark cracked upper crust with bright golden-yellow margin and porous underside.',
    lookalikeKo: '말굽버섯·잔나비걸상 (색감과 숙주 나무 차이)',
    lookalikeEn: 'Tinder fungus · Artist’s conk (different underside color and host)',
    wikiQueryKo: '상황버섯',
    wikiQueryEn: 'Phellinus_linteus',
    seasonKo: '연중 (다년생)',
    seasonEn: 'Year-round (perennial)',
    habitatKo: '산뽕나무·참나무 등 활엽수 줄기',
    habitatEn: 'Wild mulberry and deciduous tree trunks',
    prepKo: '깨끗이 닦아 20~30g을 물 2L에 약불로 1~2시간 달여 차로 섭취',
    prepEn: 'Clean thoroughly and simmer 20–30g in 2L water on low heat for 1–2 hours as tea.',
    aliases: ['목질진흙버섯', 'phellinus', 'sanghwang'],
  },
  {
    id: 'mushroom-neutari',
    category: '버섯',
    nameKo: '느타리버섯',
    nameEn: 'Oyster Mushroom (Neutari)',
    scientificName: 'Pleurotus ostreatus',
    safetyLevel: 'EDIBLE',
    summaryKo: '활엽수 고사목에 무리 지어 자라는 친숙한 식용 버섯이나, 야생에서는 맹독성 화경솔밭버섯과 반드시 대 밑동을 갈라 구별해야 합니다.',
    summaryEn: 'A familiar clustered edible mushroom on dead hardwoods. In the wild, always split the stem base to rule out toxic Moon Night Mushroom.',
    distinguishKo: '회갈색~청회색 부채꼴 갓, 흰 주름살이 대까지 길게 내려오며 대 내부가 순백색',
    distinguishEn: 'Fan-shaped gray-brown cap, white decurrent gills running down the stem, pure white flesh inside.',
    lookalikeKo: '화경솔밭버섯 (독버섯 — 대 밑동 내부에 검은 반점)',
    lookalikeEn: 'Moon Night Mushroom (Toxic — dark spot inside split stem base)',
    wikiQueryKo: '느타리',
    wikiQueryEn: 'Pleurotus_ostreatus',
    seasonKo: '9월 ~ 11월',
    seasonEn: 'September – November',
    habitatKo: '활엽수 고사목·그루터기',
    habitatEn: 'Dead deciduous trunks and stumps',
    prepKo: '끓는 물에 살짝 데치거나 충분히 볶아 조리',
    prepEn: 'Blanch briefly or sauté thoroughly before eating.',
    aliases: ['느타리', 'oyster mushroom', 'pleurotus'],
  },
  {
    id: 'mushroom-norugungdaengi',
    category: '버섯',
    nameKo: '노루궁뎅이버섯',
    nameEn: "Lion's Mane Mushroom",
    scientificName: 'Hericium erinaceus',
    safetyLevel: 'EDIBLE',
    summaryKo: '하얀 털실 뭉치처럼 긴 바늘 모양 돌기가 드리워진 독특한 식용·약용 버섯으로, 부드러운 식감과 담백한 맛을 지닙니다.',
    summaryEn: 'An unmistakable white shaggy mushroom with cascading icicle-like spines, prized for its tender texture and culinary versatility.',
    distinguishKo: '순백색 둥근 덩어리 전체에 1~3cm 길이의 부드러운 흰 바늘(침)이 아래로 늘어짐',
    distinguishEn: 'Rounded pure-white body covered in soft cascading 1–3 cm icicle-like spines.',
    lookalikeKo: '산호침버섯 (가지형 식용), 변색·부패 개체는 섭취 금지',
    lookalikeEn: 'Coral tooth fungus (branched); avoid discolored or decaying specimens',
    wikiQueryKo: '노루궁뎅이',
    wikiQueryEn: 'Hericium_erinaceus',
    seasonKo: '9월 ~ 11월',
    seasonEn: 'September – November',
    habitatKo: '참나무 등 활엽수 고사목·생목 상처 부위',
    habitatEn: 'Dead or wounded hardwood trunks (especially oak)',
    prepKo: '살짝 헹궈 물기를 짠 뒤 구이·국·볶음·차로 활용',
    prepEn: 'Rinse lightly, squeeze excess water, and grill, sauté, or simmer in soup.',
    aliases: ['노루궁뎅이', "lion's mane", 'hericium'],
  },
];

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function compactQuery(text: string): string {
  return normalizeQuery(text).replace(/\s+/g, '');
}

/**
 * Matches a user search query or scan name against the built-in local species DB.
 * Prioritizes exact match -> startsWith -> strong substring match on Korean name,
 * English name, scientific name, and aliases.
 */
export function findLocalSpeciesMatch(rawQuery: string): LocalSpeciesEntry | null {
  const trimmed = (rawQuery || '').trim();
  if (!trimmed) return null;

  const qNorm = normalizeQuery(trimmed);
  const qCompact = compactQuery(trimmed);
  if (!qCompact) return null;

  // Score candidates to pick the sharpest match
  let bestEntry: LocalSpeciesEntry | null = null;
  let bestScore = 0;

  for (const entry of LOCAL_SPECIES_DB) {
    const names = [
      entry.nameKo,
      entry.nameKo.replace(/\([^)]*\)/g, '').trim(),
      entry.nameEn,
      entry.nameEn.replace(/\([^)]*\)/g, '').trim(),
      entry.scientificName,
      ...(entry.aliases || []),
    ].filter(Boolean);

    let score = 0;
    for (const candidate of names) {
      const cNorm = normalizeQuery(candidate);
      const cCompact = compactQuery(candidate);
      if (!cCompact) continue;

      if (qCompact === cCompact || qNorm === cNorm) {
        score = Math.max(score, 100);
      } else if (cCompact.length >= 2 && qCompact.includes(cCompact)) {
        // e.g. "곰취 효능과 손질법" contains "곰취", "동의나물 독성 구분" contains "동의나물"
        // Prefer longer species name match (e.g. "독미나리" over "미나리", "참두릅" over "두릅")
        score = Math.max(score, 70 + Math.min(20, cCompact.length * 2));
      } else if (qCompact.length >= 2 && cCompact.includes(qCompact)) {
        score = Math.max(score, 60 + Math.min(15, qCompact.length * 2));
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  if (bestScore >= 100) return bestEntry;

  if (bestScore >= 60) {
    // A curated substring hit must not shadow a different species the public DB knows exactly
    // (e.g. "털진달래" contains "달래"). Unverified exact hits return null rather than a wrong species.
    const exactPublic = findOfflinePlantExactMatch(trimmed);
    if (exactPublic && compactQuery(exactPublic.nameKo) !== compactQuery(bestEntry?.nameKo || '')) {
      return exactPublic.safetyVerified === false ? null : exactPublic;
    }
    return bestEntry;
  }

  // Stage 1b: offline public plants DB (only entries whose source stated a safety grade,
  // so unverified data never drives the safety lock or replaces a richer online lookup)
  return findOfflinePlantMatch(trimmed, { knownSafetyOnly: true });
}

export interface LocalToxicCrossMatch {
  /** Exact toxic species name in OFFLINE_TOXIC_REFERENCE_PAIRS (for direct filter navigation) */
  toxicKeyword: string;
  toxicNameKo: string;
  toxicNameEn: string;
  isDirectToxic: boolean;
  toxicScientificName?: string;
  toxicWikiQueryKo?: string;
  toxicWikiQueryEn?: string;
  toxicImageUrl?: string;
  toxicDistinguishKo?: string;
  toxicDistinguishEn?: string;
}

const TOXIC_ENTRIES = LOCAL_SPECIES_DB.filter((e) => e.safetyLevel === 'TOXIC');

/**
 * Cross-matches Gemini scan / search result names or scientific names against
 * LOCAL_SPECIES_DB toxic entries and known toxic look-alike pairs.
 *
 * Returns the exact toxicKeyword suitable for jumping straight to the Look-alikes tab.
 */
export function findLocalToxicCrossMatch(
  texts: Array<string | null | undefined>
): LocalToxicCrossMatch | null {
  const validTexts = texts
    .filter((v): v is string => typeof v === 'string' && v.trim() !== '' && v.trim() !== 'null')
    .map((v) => v.trim());

  if (validTexts.length === 0) return null;

  const combinedNorm = normalizeQuery(validTexts.join(' '));
  const combinedCompact = compactQuery(validTexts.join(' '));
  if (!combinedCompact) return null;

  // 1. Direct match against any TOXIC entry (by KO name, EN name, scientificName, or alias)
  for (const toxic of TOXIC_ENTRIES) {
    const keys = [
      toxic.nameKo,
      toxic.nameEn.replace(/\([^)]*\)/g, '').trim(),
      toxic.scientificName,
      ...(toxic.aliases || []),
    ].filter(Boolean);

    for (const key of keys) {
      const kCompact = compactQuery(key);
      const kNorm = normalizeQuery(key);
      if (
        (kCompact.length >= 2 && combinedCompact.includes(kCompact)) ||
        (kNorm.length >= 4 && combinedNorm.includes(kNorm))
      ) {
        return {
          toxicKeyword: toxic.nameKo,
          toxicNameKo: toxic.nameKo,
          toxicNameEn: toxic.nameEn,
          isDirectToxic: true,
          toxicScientificName: toxic.scientificName,
          toxicWikiQueryKo: toxic.wikiQueryKo,
          toxicWikiQueryEn: toxic.wikiQueryEn,
          toxicImageUrl: toxic.imageUrl,
          toxicDistinguishKo: toxic.distinguishKo,
          toxicDistinguishEn: toxic.distinguishEn,
        };
      }
    }
  }

  // 2. Match returned species (name or scientificName) against LOCAL_SPECIES_DB edible/caution items
  //    and check if its look-alike maps to one of the 10 offline toxic entries.
  for (const text of validTexts) {
    const matched = findLocalSpeciesMatch(text);
    if (!matched) continue;
    if (matched.safetyLevel === 'TOXIC') {
      return {
        toxicKeyword: matched.nameKo,
        toxicNameKo: matched.nameKo,
        toxicNameEn: matched.nameEn,
        isDirectToxic: true,
        toxicScientificName: matched.scientificName,
        toxicWikiQueryKo: matched.wikiQueryKo,
        toxicWikiQueryEn: matched.wikiQueryEn,
        toxicImageUrl: matched.imageUrl,
        toxicDistinguishKo: matched.distinguishKo,
        toxicDistinguishEn: matched.distinguishEn,
      };
    }

    const lookalikeCompact = compactQuery(`${matched.lookalikeKo} ${matched.lookalikeEn}`);
    for (const toxic of TOXIC_ENTRIES) {
      const tKoCompact = compactQuery(toxic.nameKo);
      const tEnCompact = compactQuery(toxic.nameEn.replace(/\([^)]*\)/g, '').trim());
      if (
        (tKoCompact.length >= 2 && lookalikeCompact.includes(tKoCompact)) ||
        (tEnCompact.length >= 4 && lookalikeCompact.includes(tEnCompact))
      ) {
        return {
          toxicKeyword: toxic.nameKo,
          toxicNameKo: toxic.nameKo,
          toxicNameEn: toxic.nameEn,
          isDirectToxic: false,
          toxicScientificName: toxic.scientificName,
          toxicWikiQueryKo: toxic.wikiQueryKo,
          toxicWikiQueryEn: toxic.wikiQueryEn,
          toxicImageUrl: toxic.imageUrl,
          toxicDistinguishKo: toxic.distinguishKo,
          toxicDistinguishEn: toxic.distinguishEn,
        };
      }
    }
  }

  return null;
}
