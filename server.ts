import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, Schema } from '@google/genai';

dotenv.config();

const wildEdibleSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: "Korean common name of the wild edible, plant, mushroom, herb, berry, or tree shoot" },
    scientific_name: { type: Type.STRING, description: "Scientific name in Latin" },
    category: { type: Type.STRING, description: "Category e.g. 산나물, 버섯, 약초, 야생열매, 나무순" },
    status: { type: Type.STRING, description: "EDIBLE (safe to eat), CAUTION (needs careful re-verification or caution), or TOXIC (poisonous / fatal, do not eat)" },
    confidence: { type: Type.NUMBER, description: "Confidence score percentage from 0 to 100" },
    basis: { type: Type.STRING, description: "Detailed morphological or identification rationale" },
    similar_toxic_warning: { type: Type.STRING, description: "Warning about lookalike toxic plants or poisonous mushrooms if any, or null" },
    similar_toxic_name: { type: Type.STRING, description: "Specific Korean common name of the lookalike toxic plant or mushroom if any (e.g. 동의나물, 삿갓나물, 독우산광대버섯), or null" },
    similar_toxic_scientific_name: { type: Type.STRING, description: "Scientific Latin name of the lookalike toxic plant or mushroom if any (e.g. Caltha palustris, Amanita virosa), or null" },
    companion_toxic_warning: { type: Type.STRING, description: "Short Korean warning about toxic plants or mushrooms that commonly co-grow in the same habitat/season and risk being accidentally harvested together (e.g. '같은 계곡 습지에 동의나물과 박새가 함께 자라는 경우가 많아 한 뿌리씩 잎맥을 확인해야 합니다.'), or null if none" },
    quick_diff: {
      type: Type.ARRAY,
      description: "Optional up to 3 concise comparison rows highlighting decisive differences between this plant/mushroom and its lookalike toxic species (e.g. feature: '잎맥/가장자리', '줄기 단면', '향·진액')",
      items: {
        type: Type.OBJECT,
        properties: {
          feature: { type: Type.STRING, description: "Short comparison criterion in Korean (e.g. '잎 가장자리', '줄기 단면', '향·진액')" },
          target: { type: Type.STRING, description: "Concise 1-line trait of the identified plant/mushroom" },
          toxic: { type: Type.STRING, description: "Concise 1-line trait of the lookalike toxic species" }
        },
        required: ["feature", "target", "toxic"]
      }
    },
    detailed_info: {
      type: Type.OBJECT,
      properties: {
        season: { type: Type.STRING, description: "Season when available / harvested" },
        habitat: { type: Type.STRING, description: "Habitat / growing environment in mountains" },
        efficacy: { type: Type.STRING, description: "Health benefits or medicinal properties" },
        side_effects: { type: Type.STRING, description: "Side effects or risks if consumed improperly" },
        storage: { type: Type.STRING, description: "Storage and preservation methods" }
      },
      required: ["season", "habitat", "efficacy", "side_effects", "storage"]
    },
    preparation: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING, description: "Preparation & cleaning summary" },
        boiling_time_seconds: { type: Type.NUMBER, description: "Boiling time in seconds, or 0 if raw/not applicable" },
        soaking_time_minutes: { type: Type.NUMBER, description: "Soaking / detoxifying time in minutes, or 0 if not needed" },
        warnings: { type: Type.STRING, description: "Important preparation warnings e.g. remove harsh taste or toxins" }
      },
      required: ["summary", "boiling_time_seconds", "soaking_time_minutes", "warnings"]
    },
    recipe: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Recipe title (only populated if status is EDIBLE)" },
        difficulty: { type: Type.STRING, description: "Difficulty level e.g. 쉬움, 보통, 어려움" },
        cooking_time_minutes: { type: Type.NUMBER, description: "Cooking time in minutes" },
        ingredients: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of ingredients" },
        steps: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Step by step cooking instructions" }
      }
    },
    donguibogam: {
      type: Type.OBJECT,
      properties: {
        recorded: { type: Type.BOOLEAN, description: "Whether recorded in Donguibogam (true if recorded, false if not directly recorded)" },
        taste_nature: { type: Type.STRING, description: "Nature and taste according to Donguibogam / traditional Korean herbal medicine (e.g. '성질은 따뜻하고(溫), 맛은 달고 약간 쓰다(甘微苦)')" },
        meridian: { type: Type.STRING, description: "Meridian entry / target organs (e.g. '비장(脾), 폐(肺), 심장(心)')" },
        efficacy: { type: Type.STRING, description: "Traditional therapeutic efficacy recorded in Donguibogam" },
        caution: { type: Type.STRING, description: "Cautionary body types or contraindications (e.g. '몸에 열이 많은 사람이나 소양인은 과다 섭취 주의')" }
      },
      required: ["recorded"]
    },
    preservation_guide: {
      type: Type.OBJECT,
      properties: {
        jangajji_ratio: { type: Type.STRING, description: "Jangajji (soy sauce pickle) ratio e.g. '간장:물:설탕:식초 = 1:1:1:1'" },
        drying_method: { type: Type.STRING, description: "Drying method for dried herbs/vegetables e.g. '그늘에서 3~5일간 바짝 말리기'" },
        liquor_method: { type: Type.STRING, description: "Liquor brewing tips e.g. '30도 이상 담금소주, 밀봉 후 서늘한 곳에 3개월 이상 숙성'" },
        freezing_tip: { type: Type.STRING, description: "Freezing or blanching storage tips e.g. '살짝 데쳐서 물기를 꼭 짠 후 냉동 보관'" }
      },
      required: ["jangajji_ratio", "drying_method", "liquor_method", "freezing_tip"]
    },
    additional_photo_request: { type: Type.STRING, description: "Specific photo instructions if identification is uncertain or CAUTION/TOXIC e.g. '잎 뒷면, 줄기 단면, 뿌리 부분을 다시 촬영해주세요', or null" },
    recommended_next_shots: {
      type: Type.ARRAY,
      description: "Up to 3 short Korean phrases recommending specific body parts to photograph next for higher identification accuracy (e.g. '잎 뒷면 잎맥 접사', '줄기 절단면', '뿌리/뇌두 형태', '버섯 갓 아랫면 주름살')",
      items: { type: Type.STRING }
    },
    unverified_features: {
      type: Type.ARRAY,
      description: "Up to 4 critical morphological parts that were NOT clearly visible in the provided photos and therefore could not be verified (e.g. '뿌리(뇌두) 형태', '잎 뒷면 털 유무', '버섯 대주머니'). Do not guess unseen parts; return empty array if all key features were visible.",
      items: { type: Type.STRING }
    },
    prep_tip: {
      type: Type.STRING,
      description: "Concise 1-line Korean preparation tip ONLY when status is EDIBLE (e.g. '끓는 소금물에 1분간 데친 뒤 찬물에 우려내어 섭취하세요.'). MUST be null when status is CAUTION or TOXIC."
    },
    key_traits: {
      type: Type.ARRAY,
      description: "Up to 4 ultra-concise Korean morphological trait keywords for 1-second outdoor visual scan (e.g. '어긋나기 잎', '줄기 속 비어있음', '마늘향 없음')",
      items: { type: Type.STRING }
    },
    season_warning: { type: Type.STRING, description: "Short warning in Korean if the identified plant/mushroom is out of season for the current date and season (e.g. '현재는 겨울철로, 해당 식물의 일반적인 채취 시기(봄철)와 맞지 않아 오식별 가능성이 높습니다.'), or null if it matches the current season" },
    seasonal_mismatch_warning: { type: Type.STRING, description: "Short Korean warning ONLY when the identified species' typical natural appearance season significantly mismatches the current month (e.g. '현재 12월로, 봄나물 자연 출현 시기와 크게 다릅니다.'), or null if consistent with current month" },
    verification_questions: {
      type: Type.ARRAY,
      description: "2 to 3 concise Yes/No cross-verification questions about key physical traits (smell, stem cross-section, sap color, leaf underside, gills, habitat) so the user can double-check on-site and distinguish from toxic lookalikes",
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: "Short unique question ID e.g. q1, q2, q3" },
          question: { type: Type.STRING, description: "Clear Yes/No question for the user on-site" },
          yes_hint: { type: Type.STRING, description: "Short hint of what 'Yes' indicates" },
          no_hint: { type: Type.STRING, description: "Short hint of what 'No' indicates" }
        },
        required: ["id", "question", "yes_hint", "no_hint"]
      }
    },
    candidate_elimination: {
      type: Type.ARRAY,
      description: "Optional 1:1 elimination tournament questions (up to 3) ONLY when top-1 confidence is below 85% and there is a plausible 2nd-place lookalike candidate. Leave empty when confidence >= 85% or no close 2nd candidate exists.",
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING, description: "Concise Yes/No physical comparison question to distinguish between the two candidates on-site" },
          yes_favors: { type: Type.STRING, description: "Candidate name favored when user answers Yes" },
          no_favors: { type: Type.STRING, description: "Candidate name favored when user answers No" }
        },
        required: ["question", "yes_favors", "no_favors"]
      }
    },
    disclaimer: { type: Type.STRING, description: "Safety disclaimer warning that wild foraging carries risks and AI identification must be verified by local experts before consumption" },
    related_candidates: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of related plant or mushroom names for further exploration" }
  },
  required: ["name", "scientific_name", "category", "status", "confidence", "basis", "detailed_info", "preparation", "donguibogam", "preservation_guide", "verification_questions", "disclaimer", "related_candidates"]
};

const reverifySchema: Schema = {
  type: Type.OBJECT,
  properties: {
    status: { type: Type.STRING, description: "Re-evaluated status: EDIBLE, CAUTION, or TOXIC" },
    confidence: { type: Type.NUMBER, description: "Updated confidence score percentage from 0 to 100" },
    reverification_summary: { type: Type.STRING, description: "Concise Korean summary explaining how the user's answers affected the identification and confidence" },
    final_safety_guidance: { type: Type.STRING, description: "Clear, actionable final safety guidance in Korean based on the cross-verification" },
    basis: { type: Type.STRING, description: "Updated identification rationale incorporating the user's on-site observations" },
    similar_toxic_warning: { type: Type.STRING, description: "Updated warning about lookalike toxic plants or mushrooms if any, or null" },
    season_warning: { type: Type.STRING, description: "Updated out-of-season warning if applicable, or null" },
    additional_photo_request: { type: Type.STRING, description: "Specific photo instructions if still uncertain or CAUTION/TOXIC, or null" },
    recommended_next_shots: {
      type: Type.ARRAY,
      description: "Up to 3 short Korean phrases recommending specific body parts to photograph next if still uncertain or CAUTION/TOXIC",
      items: { type: Type.STRING }
    },
    disclaimer: { type: Type.STRING, description: "Updated safety disclaimer in Korean" }
  },
  required: ["status", "confidence", "reverification_summary", "final_safety_guidance", "basis", "disclaimer"]
};

function safeParseAiJson<T = any>(rawText: string): T {
  const trimmed = (rawText || '').replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    const err = new Error('AI 응답 형식을 해석하지 못했습니다. 사진과 태그는 그대로 유지되니 [다시 판별] 또는 [임시 보관함에 저장]을 이용해 주세요.') as Error & { errorCode?: string };
    err.errorCode = 'json_parse';
    throw err;
  }

  const strippedFence = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const candidates: string[] = [];
  const pushUnique = (val: string) => {
    const v = val.trim();
    if (v && !candidates.includes(v)) candidates.push(v);
  };

  pushUnique(strippedFence);

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    pushUnique(fenceMatch[1]);
  }

  const firstBrace = strippedFence.indexOf('{');
  const lastBrace = strippedFence.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    pushUnique(strippedFence.slice(firstBrace, lastBrace + 1));
  }

  const rawFirstBrace = trimmed.indexOf('{');
  const rawLastBrace = trimmed.lastIndexOf('}');
  if (rawFirstBrace !== -1 && rawLastBrace > rawFirstBrace) {
    pushUnique(trimmed.slice(rawFirstBrace, rawLastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as T;
      }
    } catch {
      try {
        const sanitized = candidate.replace(/,\s*([}\]])/g, '$1');
        const parsed = JSON.parse(sanitized);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as T;
        }
      } catch {
        // try next candidate
      }
    }
  }

  const err = new Error(
    'AI 응답 형식을 해석하지 못했습니다. 등록된 사진과 태그는 그대로 유지되니 [다시 판별] 또는 [임시 보관함에 저장]을 이용해 주세요.'
  ) as Error & { errorCode?: string };
  err.errorCode = 'json_parse';
  throw err;
}

function normalizeServerWildEdibleResult(raw: any, isEnglish: boolean): Record<string, any> {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const rawStatus = String(obj.status ?? obj.safetyLevel ?? '').trim().toUpperCase();
  const status = rawStatus === 'EDIBLE' || rawStatus === 'CAUTION' || rawStatus === 'TOXIC' ? rawStatus : 'CAUTION';
  const str = (v: unknown, fb = '') => (typeof v === 'string' && v.trim() ? v.trim() : fb);
  const num = (v: unknown, fb = 0, min = 0, max = 100000) => {
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
  };
  const detail = obj.detailed_info && typeof obj.detailed_info === 'object' ? obj.detailed_info : {};
  const prep = obj.preparation && typeof obj.preparation === 'object' ? obj.preparation : {};
  return {
    ...obj,
    name: str(obj.name, isEnglish ? 'Uncertain' : '판별 유보'),
    scientific_name: str(obj.scientific_name, ''),
    category: str(obj.category, isEnglish ? 'Wild Plant / Mushroom' : '산야채·버섯'),
    status,
    confidence: Math.round(num(obj.confidence, status === 'CAUTION' ? 0 : 50, 0, 100)),
    basis: str(
      obj.basis ?? obj.summary,
      isEnglish
        ? 'Unable to verify all morphological details from the photo. Please re-verify carefully.'
        : '사진만으로 모든 형태 특징을 단정하기 어렵습니다. 실물 특징을 반드시 재확인하세요.'
    ),
    detailed_info: {
      season: str(detail.season, '-'),
      habitat: str(detail.habitat, '-'),
      efficacy: str(detail.efficacy, '-'),
      side_effects: str(detail.side_effects, '-'),
      storage: str(detail.storage, '-'),
    },
    preparation: {
      summary: str(prep.summary, '-'),
      boiling_time_seconds: num(prep.boiling_time_seconds, 0, 0, 7200),
      soaking_time_minutes: num(prep.soaking_time_minutes, 0, 0, 10080),
      warnings: str(prep.warnings, ''),
    },
    verification_questions: Array.isArray(obj.verification_questions) ? obj.verification_questions : [],
    related_candidates: Array.isArray(obj.related_candidates) ? obj.related_candidates : [],
    disclaimer: str(
      obj.disclaimer,
      isEnglish
        ? 'AI identification is for reference only. Verify with a qualified expert before consumption.'
        : 'AI 판별 결과는 참고용이며 섭취 전 반드시 전문가의 확인을 거쳐야 합니다.'
    ),
  };
}

function getCurrentSeasonContext(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === 'year')?.value || now.getFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value || now.getMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value || now.getDate());

  let season = '겨울철';
  if (month >= 3 && month <= 5) season = '봄철';
  else if (month >= 6 && month <= 8) season = '여름철';
  else if (month >= 9 && month <= 11) season = '가을철';

  return `현재 시점은 ${year}년 ${month}월 ${day}일(${season})입니다.`;
}

async function callGeminiWithRetry(ai: GoogleGenAI, generatePayload: (modelName: string) => Promise<any>): Promise<any> {
  const modelsToTry = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  const delays = [2000, 4000, 6000]; // 1st retry 2s, 2nd 4s, 3rd 6s

  let lastError: any = null;

  for (const modelName of modelsToTry) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await generatePayload(modelName);
      } catch (error: any) {
        lastError = error;
        const errStr = String(error?.message || error || '');
        const is503 =
          errStr.includes('503') ||
          errStr.includes('UNAVAILABLE') ||
          errStr.includes('Service Unavailable') ||
          errStr.includes('overloaded') ||
          error?.status === 503 ||
          error?.statusCode === 503 ||
          error?.status === 'UNAVAILABLE';

        const delay = delays[attempt] || 6000;
        if (is503 && attempt < 2) {
          console.warn(`[Model: ${modelName}] 503 UNAVAILABLE (attempt ${attempt + 1}/3). Waiting ${delay}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        } else if (is503 && attempt === 2) {
          console.warn(`[Model: ${modelName}] Exhausted 3 attempts with 503. Switching fallback model if available...`);
          break; // break inner loop to try next model
        } else {
          throw error; // non-503 error
        }
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  const apiKey = process.env.GEMINI_API_KEY;
  const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

  // Lightweight health check (never exposes actual API key value)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      apiKeyConfigured: Boolean(apiKey && apiKey.trim().length > 0),
    });
  });

  // API endpoint for photo identification
  app.post('/api/identify', async (req, res) => {
    try {
      const { image, mimeType, images, habitatTags, sizeScale, growthStage, sensoryNotes, conservativeMode, feedbackRules, currentMonth, language } = req.body;
      const isEnglish = language === 'en';
      
      const imageList: Array<{ data: string; mimeType: string }> = [];
      if (Array.isArray(images) && images.length > 0) {
        for (const item of images) {
          if (item?.data) {
            imageList.push({ data: item.data, mimeType: item.mimeType || 'image/jpeg' });
          }
        }
      } else if (image) {
        imageList.push({ data: image, mimeType: mimeType || 'image/jpeg' });
      }

      if (imageList.length === 0) {
        return res.status(400).json({ error: '최소 1장 이상의 사진 데이터가 필요합니다.' });
      }
      if (!ai) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.', errorCode: 'api_key_missing' });
      }

      const sanitizedHabitats = Array.isArray(habitatTags)
        ? habitatTags
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .map((t) => t.trim())
            .slice(0, 6)
        : [];
      const habitatContextLine =
        sanitizedHabitats.length > 0
          ? `\n[자생 환경 맥락] 사용자가 현장에서 선택한 자생 환경: ${sanitizedHabitats.join(', ')}. 이 서식지 조건(기주 수목·습도·고사목·양지 여부 등)을 버섯·산나물·약초 및 유사 독초 판별에 적극 반영하세요.`
          : '';
      const sanitizedScale =
        typeof sizeScale === 'string' && sizeScale.trim().length > 0 && sizeScale.trim() !== '크기 미지정'
          ? sizeScale.trim()
          : '';
      const scaleContextLine = sanitizedScale
        ? `\n[실측 크기(스케일) 기준] 사용자가 현장에서 관찰한 개체 크기: ${sanitizedScale}. 이 실제 크기 정보를 바탕으로 형태가 유사한 소형 독초·독버섯과 대형 식용 종을 정밀하게 구분하세요.`
        : '';
      const sanitizedGrowthStage =
        typeof growthStage === 'string' && growthStage.trim().length > 0
          ? growthStage.trim()
          : '';
      const growthStageContextLine = sanitizedGrowthStage
        ? `\n[생육 상태(성숙도)] 사용자가 관찰한 생육 단계: ${sanitizedGrowthStage}. 어린 순·성체·개화/결실·시듦 단계별 형태 차이와 독성 농도 변화를 판별에 적극 반영하세요.`
        : '';
      const sensoryParts: string[] = [];
      if (sensoryNotes && typeof sensoryNotes === 'object') {
        if (typeof sensoryNotes.scent === 'string' && sensoryNotes.scent.trim()) {
          sensoryParts.push(`향: ${sensoryNotes.scent.trim()}`);
        }
        if (typeof sensoryNotes.sap === 'string' && sensoryNotes.sap.trim()) {
          sensoryParts.push(`진액: ${sensoryNotes.sap.trim()}`);
        }
        if (typeof sensoryNotes.texture === 'string' && sensoryNotes.texture.trim()) {
          sensoryParts.push(`촉감: ${sensoryNotes.texture.trim()}`);
        }
      }
      const sensoryContextLine =
        sensoryParts.length > 0
          ? `\n[현장 감각 관찰] 사용자가 현장에서 직접 확인한 감각 특징 — ${sensoryParts.join(' / ')}. 사진만으로 구분하기 어려운 유사 독초·독버섯(예: 마늘향 유무, 유액 색, 털·끈적임) 판별에 핵심 근거로 적극 반영하세요.`
          : '';
      const conservativeDirective = Boolean(conservativeMode)
        ? `\n[보수적 2차 교차 검증 모드] 독성·유사 혼동 종 가능성을 최우선으로 의심하고, 사진에서 명확히 확인되지 않는 부위는 절대 추측하지 말고 반드시 unverified_features에 분리하세요. 조금이라도 모호하거나 치명적 독초·독버섯과 혼동될 여지가 있으면 status를 CAUTION 또는 TOXIC으로 보수적으로 판정하고, 일치도(confidence)를 엄격하게 낮춰 평가하세요.`
        : '';
      const sanitizedFeedbackRules =
        typeof feedbackRules === 'string' && feedbackRules.trim().length > 0
          ? `\n${feedbackRules.trim().slice(0, 1200)}`
          : '';

      const seasonContext = getCurrentSeasonContext();
      const resolvedMonth =
        typeof currentMonth === 'number' && Number.isInteger(currentMonth) && currentMonth >= 1 && currentMonth <= 12
          ? currentMonth
          : new Date().getMonth() + 1;
      const englishIdentifyDirective = isEnglish
        ? "IMPORTANT: The user's app language is English (en). Write ALL JSON string values (name, summary, key differences, warnings, edibility notes, look-alikes, culinary/prep notes) strictly in natural English. Do NOT output Korean text."
        : '';
      const prompt = `${englishIdentifyDirective ? `${englishIdentifyDirective}\n\n` : ''}당신은 대한민국 산림 생태학 및 약초·산나물·버섯 전문가입니다.
[현재 계절·시기 컨텍스트] ${seasonContext} (현재 월: ${resolvedMonth}월)${habitatContextLine}${scaleContextLine}${growthStageContextLine}${sensoryContextLine}${conservativeDirective}${sanitizedFeedbackRules}
제공된 ${imageList.length}장의 사진(전체 모습, 잎 앞면/뒷면, 줄기 단면, 뿌리 또는 갓 아랫면/주름살 등 다각도 촬영)을 종합 대조 분석하여 산에서 나는 것(산나물, 버섯, 약초, 야생열매, 나무순 등)을 가장 정밀하게 식별해주세요.
최우선 안전 원칙을 적용하여:
1. 식용 가능(EDIBLE), 주의/재촬영(CAUTION), 독성/식용불가(TOXIC) 중 하나의 status를 정확히 판정하세요.
2. 유사한 독초나 독버섯이 있다면 similar_toxic_warning에 경고를 상세히 적고, similar_toxic_name에 한국어 명칭(예: 동의나물), similar_toxic_scientific_name에 정확한 학명(예: Caltha palustris)을 반드시 적어주세요. 또한 quick_diff 배열(최대 3행, { feature, target, toxic })에 잎맥·줄기 단면·향/진액 등 결정적 1줄 차이를 간결하게 작성하세요. 유사 독초가 없으면 null 또는 빈 배열로 설정하세요.
3. status가 CAUTION 또는 TOXIC이거나 사진이 애매한 경우, 레시피(recipe) 필드는 생략하거나 비워두고, additional_photo_request에 재촬영 부위(잎 뒷면, 줄기 단면 등)를 구체적으로 안내해주세요.
4. status가 EDIBLE일 경우에만 맛있는 전통 레시피(recipe) 정보와 핵심 손질 1줄(prep_tip, 예: "끓는 소금물에 1분간 데친 뒤 찬물에 우려내어 섭취하세요.")을 제공해주세요. status가 CAUTION 또는 TOXIC이면 prep_tip은 반드시 null로 설정하세요.
5. 해당 식물/약초/버섯에 대한 동의보감(성질, 맛, 귀경, 효능, 금기 체질) 내용을 donguibogam 필드에 반드시 포함하되, 직접 기록이 없으면 recorded를 false로 두고 '동의보감 직접 등재 기록은 없으나 민간 및 전통 한방에서 활용됨' 등으로 안내하세요.
6. [계절·시기 자동 교차 검증] 위 현재 날짜/계절과 식별된 식물·버섯의 일반적인 자연 생육/채취 제철을 교차 검증하세요. 제철이 아닌 시기에 식별된 경우 season_warning에 짧은 경고 문구를 작성하고(예: "현재는 겨울철로, 해당 식물의 일반적인 제철(봄철)과 맞지 않습니다. 비닐하우스 재배품이거나 유사 식물 오식별 가능성이 있으니 반드시 재확인하세요."), 제철이 맞으면 null로 설정하세요.
7. [AI 역질문 교차 검증] 현장에서 사용자가 직접 육안·촉감·향기로 확인해 유사 독초와 구별하거나 정확도를 높일 수 있는 핵심 예/아니오 확인 질문 2~3개를 verification_questions 배열(각 항목은 id, question, yes_hint, no_hint 포함)에 반드시 작성하세요.
8. [추가 촬영 부위 가이드] 정확도 향상이나 독초 구별을 위해 추가로 찍으면 좋은 핵심 부위 최대 3개를 recommended_next_shots 문자열 배열(예: "잎 뒷면 잎맥 접사", "줄기 절단면", "뿌리/뇌두 형태")로 작성하세요.
9. [1:1 후보 소거 질문] 1위 일치도(confidence)가 85% 미만이고 혼동 가능한 2위 후보가 있을 때만, 현장에서 예/아니오로 두 후보를 좁혀볼 수 있는 핵심 구분 질문 최대 3개를 candidate_elimination 배열({ question, yes_favors, no_favors })로 작성하세요. 일치도가 85% 이상이거나 혼동할 2위 후보가 없으면 빈 배열([])로 두세요.
10. [동시 자생 혼입 주의] 식용(EDIBLE) 대상과 같은 서식지·시기에 함께 자라 채취 시 섞이기 쉬운 독초·독버섯이 있다면 companion_toxic_warning에 1~2문장으로 간결하게 경고하세요(예: "같은 계곡 습지에 동의나물과 박새가 함께 자라는 경우가 많아 한 뿌리씩 잎맥을 확인해야 합니다."). 해당 사항이 없으면 null로 설정하세요.
11. [미확인 핵심 부위 투명 분리] 제공된 사진에서 보이지 않아 실제로 확인하지 못한 핵심 판별 부위가 있다면 추측하지 말고 최대 4개까지 unverified_features 문자열 배열(예: ["뿌리(뇌두) 형태", "잎 뒷면 털 유무"])로 솔직하게 분리해 적어주세요. 모두 확인 가능하면 빈 배열([])로 두세요.
12. [핵심 형태 키워드] 야외에서 1초 만에 실물과 대조할 수 있도록 결정적 형태·감각 키워드 최대 4개를 key_traits 문자열 배열(예: ["어긋나기 잎", "줄기 속 비어있음", "마늘향 없음"])로 작성하세요.
13. [시기 불일치 검증] 현재 월(${resolvedMonth}월)과 식별된 종의 일반적인 자연 출현 시기가 크게 다를 때만 seasonal_mismatch_warning에 짧은 경고 문구를 작성하고, 시기가 맞으면 null로 설정하세요.
14. ${
        isEnglish
          ? "IMPORTANT: The user's app language is English (en). Write ALL JSON string values (name, category, basis, summary, key differences, warnings, edibility notes, look-alikes, culinary/prep notes, quick_diff, detailed_info, preparation, recipe, donguibogam, verification_questions, recommended_next_shots, key_traits, unverified_features, disclaimer) strictly in natural English. Do NOT output Korean text. Keep the status enum strictly EDIBLE, CAUTION, or TOXIC."
          : '한국어로 정확하고 상세하게 응답하세요.'
      }`;

      const imageParts = imageList.map((img) => ({
        inlineData: {
          data: img.data,
          mimeType: img.mimeType || 'image/jpeg',
        },
      }));

      const response = await callGeminiWithRetry(ai, async (modelName) => {
        return await ai.models.generateContent({
          model: modelName,
          contents: [prompt, ...imageParts],
          config: {
            responseMimeType: 'application/json',
            responseSchema: wildEdibleSchema,
            temperature: 0.2,
          },
        });
      });

      const text = response.text;
      if (!text) {
        throw new Error('AI 응답이 비어있습니다.');
      }

      const data = normalizeServerWildEdibleResult(safeParseAiJson(text), isEnglish);
      res.json(data);
    } catch (error: any) {
      console.error('Identify error:', error);
      const errStr = String(error?.message || error);
      if (error?.errorCode === 'json_parse' || errStr.includes('응답 형식을 해석하지 못했습니다')) {
        return res.status(502).json({ error: errStr, errorCode: 'json_parse' });
      }
      if (errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('Quota exceeded')) {
        return res.status(429).json({ error: '잠시 후 다시 시도해주세요(무료 API 할당량 초과)', errorCode: 'quota_exceeded' });
      }
      if (errStr.includes('API_KEY_INVALID') || errStr.includes('API key not valid') || error?.status === 401 || error?.status === 403) {
        return res.status(401).json({ error: '등록된 Gemini API 키가 올바르지 않습니다.', errorCode: 'api_key_invalid' });
      }
      if (errStr.includes('503') || errStr.includes('UNAVAILABLE') || errStr.includes('Service Unavailable') || errStr.includes('overloaded') || error?.status === 503 || error?.statusCode === 503 || error?.status === 'UNAVAILABLE') {
        return res.status(503).json({ error: '현재 AI 서버에 사용자가 몰려 있습니다. 잠시 후 다시 시도해주세요.', errorCode: 'server_busy' });
      }
      res.status(500).json({ error: '현재 AI 서버에 사용자가 몰려 있습니다. 잠시 후 다시 시도해주세요.', errorCode: 'unknown' });
    }
  });

  // API endpoint for text search
  app.post('/api/search', async (req, res) => {
    try {
      const { query, language } = req.body;
      const isEnglish = language === 'en';
      if (!query) {
        return res.status(400).json({ error: 'Search query is required.' });
      }
      if (!ai) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.', errorCode: 'api_key_missing' });
      }

      const seasonContext = getCurrentSeasonContext();
      const englishSearchDirective = isEnglish
        ? "IMPORTANT: The user's app language is English (en). Write ALL JSON string values (name, summary, key differences, warnings, edibility notes, look-alikes, culinary/prep notes) strictly in natural English. Do NOT output Korean text."
        : '';
      const prompt = `${englishSearchDirective ? `${englishSearchDirective}\n\n` : ''}당신은 대한민국 산림 생태학 및 약초·산나물·버섯 전문가입니다.
[현재 계절·시기 컨텍스트] ${seasonContext}
사용자가 검색한 정확한 명칭("${query}")에 대해서만 철저히 분석하고 답변하세요. 다른 식물이나 버섯과 혼동하지 말고, 오직 "${query}" 자체에 대한 산나물, 버섯, 약초, 야생열매, 나무순 등의 생태, 식용 여부, 효능, 손질법, 레시피 등을 종합적으로 분석해주세요.
최우선 안전 원칙을 엄격히 적용하여:
1. 식용 가능(EDIBLE), 주의/재촬영(CAUTION), 독성/식용불가(TOXIC) 중 하나의 status를 정확히 판정하세요.
2. 유사한 독초나 독버섯이 있다면 similar_toxic_warning에 경고를 상세히 적고, similar_toxic_name에 한국어 명칭(예: 동의나물), similar_toxic_scientific_name에 정확한 학명(예: Caltha palustris)을 반드시 적어주세요. 또한 quick_diff 배열(최대 3행, { feature, target, toxic })에 잎맥·줄기 단면·향/진액 등 결정적 1줄 차이를 간결하게 작성하세요. 유사 독초가 없으면 null 또는 빈 배열로 설정하세요.
3. 독성이나 주의 대상일 경우 레시피(recipe)를 생략하거나 비우세요.
4. 해당 식물/약초/버섯에 대한 동의보감(성질, 맛, 귀경, 효능, 금기 체질) 내용을 donguibogam 필드에 반드시 포함하되, 직접 기록이 없으면 recorded를 false로 두고 '동의보감 직접 등재 기록은 없으나 민간 및 전통 한방에서 활용됨' 등으로 안내하세요.
5. [계절·시기 자동 교차 검증] 위 현재 날짜/계절과 "${query}"의 일반적인 자연 생육/채취 제철을 비교하세요. 현재가 제철이 아닌 경우 season_warning에 짧은 경고 문구를 작성하고(제철이 맞으면 null), 현장 채취 시 오식별 주의 안내를 포함하세요.
6. [AI 역질문 교차 검증] 사용자가 현장에서 "${query}"가 맞는지, 유사 독초가 아닌지 직접 확인할 수 있는 핵심 예/아니오 질문 2~3개를 verification_questions 배열(id, question, yes_hint, no_hint)에 반드시 작성하세요.
7. [추가 촬영 부위 가이드] 현장에서 구별 정확도를 높이기 위해 추가로 촬영하면 좋은 핵심 부위 최대 3개를 recommended_next_shots 문자열 배열로 작성하세요.
8. ${
        isEnglish
          ? "IMPORTANT: The user's app language is English (en). Write ALL JSON string values (name, category, basis, summary, key differences, warnings, edibility notes, look-alikes, culinary/prep notes, quick_diff, detailed_info, preparation, recipe, donguibogam, verification_questions, recommended_next_shots, disclaimer) strictly in natural English. Do NOT output Korean text. Keep status strictly EDIBLE, CAUTION, or TOXIC."
          : '한국어로 정확하고 상세하게 응답하세요.'
      }`;

      const response = await callGeminiWithRetry(ai, async (modelName) => {
        return await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: wildEdibleSchema,
            temperature: 0.2,
          },
        });
      });

      const text = response.text;
      if (!text) {
        throw new Error('AI 응답이 비어있습니다.');
      }

      const data = normalizeServerWildEdibleResult(safeParseAiJson(text), isEnglish);
      res.json(data);
    } catch (error: any) {
      console.error('Search error:', error);
      const errStr = String(error?.message || error);
      if (error?.errorCode === 'json_parse' || errStr.includes('응답 형식을 해석하지 못했습니다')) {
        return res.status(502).json({ error: errStr, errorCode: 'json_parse' });
      }
      if (errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('Quota exceeded')) {
        return res.status(429).json({ error: '잠시 후 다시 시도해주세요(무료 API 할당량 초과)', errorCode: 'quota_exceeded' });
      }
      if (errStr.includes('API_KEY_INVALID') || errStr.includes('API key not valid') || error?.status === 401 || error?.status === 403) {
        return res.status(401).json({ error: '등록된 Gemini API 키가 올바르지 않습니다.', errorCode: 'api_key_invalid' });
      }
      if (errStr.includes('503') || errStr.includes('UNAVAILABLE') || errStr.includes('Service Unavailable') || errStr.includes('overloaded') || error?.status === 503 || error?.statusCode === 503 || error?.status === 'UNAVAILABLE') {
        return res.status(503).json({ error: '현재 AI 서버에 사용자가 몰려 있습니다. 잠시 후 다시 시도해주세요.', errorCode: 'server_busy' });
      }
      res.status(500).json({ error: '현재 AI 서버에 사용자가 몰려 있습니다. 잠시 후 다시 시도해주세요.', errorCode: 'unknown' });
    }
  });

  // API endpoint for text-only interactive cross-verification (no image re-upload)
  app.post('/api/reverify', async (req, res) => {
    try {
      const { previousResult, answers, language } = req.body;
      const isEnglish = language === 'en';
      if (!previousResult || !Array.isArray(answers) || answers.length === 0) {
        return res.status(400).json({ error: '기존 분석 결과와 사용자 답변이 필요합니다.' });
      }
      if (!ai) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.', errorCode: 'api_key_missing' });
      }

      const seasonContext = getCurrentSeasonContext();
      const answerLines = answers
        .map((a: any, idx: number) => {
          const choiceLabel = a.answer === 'yes' ? '예' : a.answer === 'no' ? '아니오' : '모름';
          return `${idx + 1}. 질문: ${a.question}\n   - 예 힌트: ${a.yes_hint || ''}\n   - 아니오 힌트: ${a.no_hint || ''}\n   - 사용자 답변: [${choiceLabel}]`;
        })
        .join('\n');

      const summaryContext = {
        name: previousResult.name,
        scientific_name: previousResult.scientific_name,
        category: previousResult.category,
        status: previousResult.status,
        confidence: previousResult.confidence,
        basis: previousResult.basis,
        similar_toxic_name: previousResult.similar_toxic_name || null,
        similar_toxic_warning: previousResult.similar_toxic_warning || null,
        season_warning: previousResult.season_warning || null,
        season: previousResult.detailed_info?.season || null,
      };

      const prompt = `당신은 대한민국 산림 생태학 및 약초·산나물·버섯 안전 검증 전문가입니다.
[현재 계절·시기 컨텍스트] ${seasonContext}

아래는 1차 AI 식별 결과 요약입니다 (이미지는 재전송하지 않고 텍스트 정보만 교차 검증합니다):
${JSON.stringify(summaryContext, null, 2)}

사용자가 현장에서 직접 확인하여 응답한 [AI 정밀 확인 질문] 답변:
${answerLines}

최우선 안전 원칙에 따라 재판정하세요:
1. 사용자의 답변을 1차 식별 결과 및 유사 독초 특징, 현재 계절과 대조하여 일치도(confidence, 0~100)와 식용 판정(status: EDIBLE / CAUTION / TOXIC)을 재산정하세요.
2. 독초·독버섯 특징에 해당하는 답변이 하나라도 있거나, 핵심 질문에 '모름'으로 답해 불확실성이 크면 절대 식용(EDIBLE)으로 상향하지 말고 보수적으로 CAUTION 또는 TOXIC으로 유지/하향하세요.
3. 기존 판정이 TOXIC이었던 경우, 텍스트 답변만으로 섣불리 EDIBLE로 변경하지 마세요.
4. reverification_summary에는 사용자 답변이 판정에 어떤 영향을 주었는지 핵심만 명확히 적고, final_safety_guidance에는 현장에서 취해야 할 최종 안전 행동 지침을 간결하게 안내하세요.
5. basis, similar_toxic_warning, season_warning, additional_photo_request, disclaimer도 재판정 결과에 맞게 최신화하세요.
6. ${
        isEnglish
          ? "IMPORTANT: The user's app language is English (en). Write ALL JSON string values (reverification_summary, final_safety_guidance, basis, warnings, additional_photo_request, disclaimer) strictly in natural English. Do NOT output Korean text. Keep status strictly EDIBLE, CAUTION, or TOXIC."
          : '한국어로 간결하고 명확하게 응답하세요.'
      }`;

      const response = await callGeminiWithRetry(ai, async (modelName) => {
        return await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: reverifySchema,
            temperature: 0.2,
          },
        });
      });

      const text = response.text;
      if (!text) {
        throw new Error('AI 재판정 응답이 비어있습니다.');
      }

      const data = safeParseAiJson(text);
      res.json(data);
    } catch (error: any) {
      console.error('Reverify error:', error);
      const errStr = String(error?.message || error);
      if (errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('Quota exceeded')) {
        return res.status(429).json({ error: '잠시 후 다시 시도해주세요(무료 API 할당량 초과)' });
      }
      if (errStr.includes('503') || errStr.includes('UNAVAILABLE') || errStr.includes('Service Unavailable') || errStr.includes('overloaded') || error?.status === 503 || error?.statusCode === 503 || error?.status === 'UNAVAILABLE') {
        return res.status(503).json({ error: '현재 AI 서버에 사용자가 몰려 있습니다. 잠시 후 다시 시도해주세요.' });
      }
      res.status(500).json({ error: 'AI 재판정 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.' });
    }
  });

  // API endpoint for contextual follow-up Q&A (text-only, no image re-upload)
  app.post('/api/followup', async (req, res) => {
    try {
      const { resultContext, question, history, language } = req.body;
      const isEnglish = language === 'en';
      if (!resultContext || !question || !String(question).trim()) {
        return res.status(400).json({ error: '질문 내용과 현재 식별 결과 컨텍스트가 필요합니다.' });
      }
      if (!ai) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.', errorCode: 'api_key_missing' });
      }

      const seasonContext = getCurrentSeasonContext();
      const status = String(resultContext.status || 'CAUTION').toUpperCase();
      const confidence = Number(resultContext.confidence ?? 0);
      const isRestrictedSafety = status === 'CAUTION' || status === 'TOXIC' || confidence < 80;

      const contextSummary = {
        name: resultContext.name,
        scientific_name: resultContext.scientific_name,
        category: resultContext.category,
        status,
        confidence,
        basis: resultContext.basis,
        similar_toxic_name: resultContext.similar_toxic_name || null,
        similar_toxic_warning: resultContext.similar_toxic_warning || null,
        season_warning: resultContext.season_warning || null,
        season: resultContext.detailed_info?.season || null,
        habitat: resultContext.detailed_info?.habitat || null,
        side_effects: resultContext.detailed_info?.side_effects || null,
        preparation_summary: isRestrictedSafety ? null : resultContext.preparation?.summary || null,
      };

      const recentHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .map((m: any) => `${m.role === 'user' ? '사용자' : 'AI'}: ${String(m.text || '')}`)
            .join('\n')
        : '';

      const safetyRuleText = isRestrictedSafety
        ? `[최우선 안전 잠금 규칙 - 절대 준수]
현재 식별된 항목은 안전 등급이 "${status}"이거나 일치도가 ${confidence}%로 80% 미만입니다.
사용자가 먹는 법, 섭취 가능 여부, 조리법, 레시피, 데치는 법, 장기 보관/장아찌/담금주 등 섭취·조리·보관 관련 질문을 하더라도 절대 레시피나 먹는 방법, 보관법을 안내하지 마세요.
이 경우 반드시 "현재 주의/독성 판정 또는 일치도 80% 미만 상태이므로 섭취·조리·보관 방법을 안내할 수 없습니다"라는 취지의 안전 주의 안내와 전문가 확인·추가 촬영 권고만 반환하세요.`
        : `[안전 원칙]
식용 가능(EDIBLE) 및 일치도 80% 이상 항목이지만, 유사 독초 혼동 위험이나 과다 섭취 부작용이 있다면 짧게 안전 주의를 덧붙이세요.`;

      const prompt = `당신은 대한민국 산림 생태학 및 산나물·약초·버섯 현장 가이드 AI입니다.
[현재 계절·시기 컨텍스트] ${seasonContext}

[현재 식별된 결과 컨텍스트 (이미지 재전송 없음)]
${JSON.stringify(contextSummary, null, 2)}

${recentHistory ? `[최근 대화 내역]\n${recentHistory}\n` : ''}
${safetyRuleText}

[응답 형식 규칙]
- ${
        isEnglish
          ? "IMPORTANT: The user's app language is English (en). Answer strictly in natural English (3–4 concise, practical sentences). Do NOT output Korean text."
          : '반드시 3~4줄 이내로 간결하고 실용적인 한국어로 답변하세요.'
      }
- 불필요한 인사말이나 장황한 마크다운 제목 없이 현장에서 바로 이해할 수 있게 핵심만 답하세요.

[사용자 질문]
${String(question).trim()}`;

      const response = await callGeminiWithRetry(ai, async (modelName) => {
        return await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            temperature: 0.3,
          },
        });
      });

      const answer = response.text?.trim();
      if (!answer) {
        throw new Error('AI 응답이 비어있습니다.');
      }

      res.json({ answer, safetyRestricted: isRestrictedSafety });
    } catch (error: any) {
      console.error('Follow-up Q&A error:', error);
      const errStr = String(error?.message || error);
      if (errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('Quota exceeded')) {
        return res.status(429).json({ error: '잠시 후 다시 시도해주세요(무료 API 할당량 초과)' });
      }
      if (errStr.includes('503') || errStr.includes('UNAVAILABLE') || errStr.includes('Service Unavailable') || errStr.includes('overloaded') || error?.status === 503 || error?.statusCode === 503 || error?.status === 'UNAVAILABLE') {
        return res.status(503).json({ error: '현재 AI 서버에 사용자가 몰려 있습니다. 잠시 후 다시 시도해주세요.' });
      }
      res.status(500).json({ error: '추가 질문 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.' });
    }
  });

  // API endpoint for automatic English translation fallback of cached/legacy results
  app.post('/api/translate', async (req, res) => {
    try {
      const { result, targetLanguage } = req.body;
      if (!result || typeof result !== 'object') {
        return res.status(400).json({ error: 'Result payload is required.' });
      }
      if (!ai) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.', errorCode: 'api_key_missing' });
      }

      const lang = targetLanguage === 'ko' ? 'Korean (ko)' : 'English (en)';
      const prompt = `IMPORTANT: The user's app language is ${lang}. Translate ALL descriptive JSON string values (name, category, basis, summary, key differences, warnings, edibility notes, look-alikes, culinary/prep notes, quick_diff, detailed_info, preparation, recipe, donguibogam, disclaimer) strictly into natural ${lang}.
Keep all JSON keys, numbers, booleans, nulls, "status" enum (EDIBLE/CAUTION/TOXIC), and "scientific_name" intact. Do NOT leave Korean text when target is English. Output ONLY valid JSON.

${JSON.stringify(result)}`;

      const response = await callGeminiWithRetry(ai, async (modelName) => {
        return await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        });
      });

      const text = response.text;
      if (!text) {
        return res.status(500).json({ error: 'Empty translation response.' });
      }
      const parsed = safeParseAiJson(text);
      res.json(parsed);
    } catch (error: any) {
      console.error('Translate error:', error);
      res.status(500).json({ error: 'Translation failed.' });
    }
  });

  // Vite middleware in dev mode
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });

  app.use(vite.middlewares);

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`산야채 AI server running on http://localhost:${PORT}`);
  });
}

startServer();
