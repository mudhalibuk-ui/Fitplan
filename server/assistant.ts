import type { GoogleGenAI } from '@google/genai';
import {
  searchSomaliCatalog,
  calculateFoodPortionNutrition,
  calculateRecipeNutritionFromGrams,
} from '../src/lib/fitplanDomain';
import {
  EXERCISE_CATALOG,
  calculateAdultMetrics,
} from '../src/lib/fitplanClinical';

export type AssistantLanguage = 'so' | 'en';
export type AssistantSpecialist = 'nutrition' | 'fitness' | 'support' | 'sales';

export const DEFAULT_ASSISTANT_MODEL = 'gemini-helium';

export interface AssistantPlanTierSummary {
  id: string;
  months: number;
  priceUsd: number;
  totalDays: number;
  label: string;
}

export interface AssistantBusinessConfig {
  receiverNumber: string;
  edahabNumber: string;
  premierWalletNumber: string;
  merchantName: string;
  supportPhone: string;
  supportHours: string;
  evcApiConfigured: boolean;
  evcTestOnly: boolean;
  tiers: Record<string, AssistantPlanTierSummary>;
}

export interface AssistantVerifiedCustomerContext {
  authenticated: boolean;
  customerName?: string;
  passCode?: string;
  planId?: string;
  remainingDays?: number;
  expiresAt?: string;
  goal?: string;
  adultMetrics?: {
    bmr: number;
    tdee: number;
    bmi: number;
    targetCalories: number;
    targetProteinG: number;
    targetCarbsG: number;
    targetFatG: number;
  } | null;
  recentWorkouts?: Array<{
    exerciseName: string;
    setsDone: number;
    repsDone: string;
    status: string;
    createdAt: string;
  }>;
  latestOrder?: {
    referenceId: string;
    planId: string;
    amountUsd: number;
    status: string;
    paymentMethod: string;
  } | null;
}

export interface AssistantSpecialistMetadata {
  id: AssistantSpecialist;
  titleSo: string;
  titleEn: string;
  descriptionSo: string;
  descriptionEn: string;
}

export const ASSISTANT_SPECIALISTS: readonly AssistantSpecialistMetadata[] = Object.freeze([
  {
    id: 'nutrition',
    titleSo: 'Khabiirka Nafaqada',
    titleEn: 'Nutrition Specialist',
    descriptionSo: 'Wuxuu kaa caawinayaa kalooriyada, borotiinka, cuntooyinka Soomaalida iyo qorshaha cuntada.',
    descriptionEn: 'Helps with calories, protein, Somali foods, meal plans, and healthy nutrition.',
  },
  {
    id: 'fitness',
    titleSo: 'Khabiirka Gym-ka & Jimicsiga',
    titleEn: 'Gym & Fitness Specialist',
    descriptionSo: 'Wuxuu kaa caawinayaa jimicsiyada, sets, reps, qorshaha tababarka iyo horumarkaaga.',
    descriptionEn: 'Helps with workouts, exercises, sets, reps, training plans, and progress.',
  },
  {
    id: 'support',
    titleSo: 'Taageerada Macaamiisha',
    titleEn: 'Customer Support Specialist',
    descriptionSo: 'Wuxuu kaa caawinayaa gelitaanka (login), lacag-bixinta, PDF, app-ka offline-ka ah iyo ciladaha.',
    descriptionEn: 'Helps with login, payments, subscriptions, PDF downloads, offline PWA install, and issues.',
  },
  {
    id: 'sales',
    titleSo: 'Khabiirka Iibka & Xirmooyinka',
    titleEn: 'Sales Specialist',
    descriptionSo: 'Wuxuu sharxayaa adeegyada FitPlan, qiimayaasha ($5, $10, $15) iyo sida loo iska diiwaangeliyo.',
    descriptionEn: 'Explains FitPlan services, prices ($5, $10, $15), payment methods, and subscription steps.',
  },
]);

/**
 * Detects language with Somali (`'so'`) strictly as the default unless the caller explicitly
 * selects English or writes a clearly English-dominant message.
 */
export function detectAssistantLanguage(
  message: string,
  explicitLanguage?: unknown,
): AssistantLanguage {
  const exp = String(explicitLanguage ?? '').trim().toLowerCase();
  if (exp === 'en' || exp === 'english') return 'en';
  if (exp === 'so' || exp === 'somali') return 'so';

  const low = ` ${String(message || '').toLowerCase().replace(/[^a-z\s']/g, ' ')} `;
  const englishHits = [
    ' the ', ' what ', ' how ', ' much ', ' price ', ' calories ', ' protein ',
    ' workout ', ' exercise ', ' refund ', ' payment ', ' login ', ' password ',
    ' download ', ' pdf ', ' offline ', ' install ', ' human ', ' support ',
    ' agent ', ' please ', ' help ', ' plan ', ' subscribe ', ' subscription ',
    ' hello ', ' hi ', ' thank ', ' calories ', ' lose weight ', ' build muscle ',
  ].filter((tok) => low.includes(tok)).length;

  const somaliHits = [
    ' waxa ', ' maxaa ', ' sidee ', ' immisa ', ' qiimaha ', ' cunto ', ' bariis ',
    ' canjeero ', ' digir ', ' fuul ', ' hilib ', ' digaag ', ' kalluun ', ' ukun ',
    ' caano ', ' jimicsi ', ' murqo ', ' dhimis ', ' lacag ', ' fadlan ', ' mahadsanid ',
    ' salaan ', ' asc ', ' buugga ', ' xirmo ', ' qorshe ', ' taageero ', ' qof ',
    ' furaha ', ' iiga ', ' ii ', ' aan ', ' ma ', ' ku ', ' waa ', ' tahay ',
  ].filter((tok) => low.includes(tok)).length;

  if (englishHits >= 2 && englishHits > somaliHits) return 'en';
  return 'so';
}

/**
 * Detects explicit requests to escalate to a human FitPlan support agent.
 */
export function detectHumanHandoffRequest(message: string): boolean {
  const low = String(message || '').toLowerCase();
  return /\b(human|agent|representative|real person|staff|manager|admin|operator|talk to someone|speak to someone|live chat|qof bini|bini-?aadam|maamulka|shaqaale|la hadal qof|caawin toos|xiriir toos|waa dhibaato|compl?aint)\b/i.test(
    low,
  );
}

/**
 * Detects urgent medical/clinical red flags requiring immediate professional medical guidance
 * (FitPlan AI never provides medical diagnoses or treatment advice).
 */
export function detectMedicalRedFlag(message: string): boolean {
  const low = String(message || '').toLowerCase();
  return /\b(chest pain|heart attack|can't breathe|difficulty breathing|shortness of breath|faint(ing|ed)?|bleeding|severe pain|pregnant emergency|suicid(e|al)|self-harm|eating disorder|insulin|diabetes medication|blood pressure pill|neef-?tuur|xanuun xabadka|wadno xanuun|dawakhaad daran|dhiig-?bax|is-?dil|dhakhtar degdeg)\b/i.test(
    low,
  );
}

/**
 * Routes a customer message to one of the four FitPlan specialists.
 */
export function routeToSpecialist(
  message: string,
  explicitSpecialist?: unknown,
): AssistantSpecialist {
  const exp = String(explicitSpecialist ?? '').trim().toLowerCase();
  if (exp === 'nutrition' || exp === 'fitness' || exp === 'support' || exp === 'sales') {
    return exp;
  }

  const low = String(message || '').toLowerCase();

  // Check Sales intent (pricing, packages, buying)
  const salesScore = (
    low.match(
      /\b(price|cost|how much|plan|plans|package|tier|subscribe|subscription|buy|purchase|qiime|qiimaha|immisa|xirmo|xirmooyin|iska diiwaangeli|iibso|\$5|\$10|\$15|1 month|3 months|6 months|hal bil|saddex bil|lix bil|discount|qiimo dhimis)\b/g,
    ) || []
  ).length;

  // Check Support intent (login, pending payment, refund, PDF, PWA offline, technical issues)
  const supportScore = (
    low.match(
      /\b(login|log in|password|passcode|qr|pass|code|unlock|pending|approved|refund|reversal|evc|edahab|premier|waafipay|receipt|reference|pdf|download|print|offline|pwa|install|error|bug|problem|issue|not working|gelitaan|furaha|tixraac|xaqiijin|lacag-?celin|dib-?u-?rog|soo deji|cilad|dhibaato|ma shaqayn|sugaya)\b/g,
    ) || []
  ).length;

  // Check Nutrition intent (calories, protein, macros, Somali foods, meals)
  const nutritionScore = (
    low.match(
      /\b(calorie|calories|kcal|protein|carb|carbs|fat|fiber|macro|macros|food|meal|eat|diet|nutrition|breakfast|lunch|dinner|snack|canjeero|bariis|baasto|fuul|digir|cambuulo|hilib|digaag|kalluun|ukun|caano|moos|khudaar|boorash|muufo|sabaayad|suugo|saliid|nafaqo|cunto|quraac|qado|casho|borotiin|kaloori)\b/g,
    ) || []
  ).length;

  // Check Fitness intent (workouts, exercises, sets, reps, gym, strength)
  const fitnessScore = (
    low.match(
      /\b(gym|workout|workouts|exercise|exercises|set|sets|rep|reps|training|muscle|strength|cardio|squat|pushup|walk|bike|row|bridge|stretch|deadbug|birddog|warmup|cooldown|rest|progress|recovery|soreness|jimicsi|tababar|murqo|xoog|socod|baaskiil|celcelis|nasasho|horumar)\b/g,
    ) || []
  ).length;

  const ranked: Array<{ id: AssistantSpecialist; score: number }> = [
    { id: 'support', score: supportScore },
    { id: 'sales', score: salesScore },
    { id: 'nutrition', score: nutritionScore },
    { id: 'fitness', score: fitnessScore },
  ];
  ranked.sort((a, b) => b.score - a.score);

  if (ranked[0].score > 0) {
    return ranked[0].id;
  }
  return 'support';
}

function parseRequestedGrams(message: string): number | null {
  const m = String(message || '').match(/\b(\d{2,4})\s*(?:g|gr|gram|grams|garaam)\b/i);
  if (!m) return null;
  const g = Number(m[1]);
  if (!Number.isFinite(g) || g <= 0 || g > 2000) return null;
  return g;
}

const FOOD_STOP_WORDS = new Set([
  'how', 'many', 'much', 'what', 'is', 'in', 'of', 'the', 'for', 'calories', 'calorie',
  'kcal', 'protein', 'carbs', 'fat', 'fiber', 'grams', 'gram', 'food', 'meal', 'eat',
  'tell', 'me', 'about', 'can', 'i', 'immisa', 'maxaa', 'ku', 'jira', 'quraac', 'qado',
  'casho', 'cunto', 'nafaqo', 'borotiin', 'kaloori', 'waa', 'tahay', 'iyo', 'ama', 'g',
  'gr', 'my', 'plan', 'healthy', 'with', 'please', 'fadlan', 'sheeg', 'ii', 'iiga',
]);

export interface GroundedKnowledgeResult {
  factsText: string;
  sources: string[];
  structuredFacts: Record<string, unknown>;
}

/**
 * Queries FitPlan's verified Somali food catalog (`fitplanDomain.ts`) and nutrition calculation
 * logic. Never invents calorie/macro numbers for unknown foods.
 */
export function buildNutritionGroundedFacts(
  message: string,
  customerCtx?: AssistantVerifiedCustomerContext,
): GroundedKnowledgeResult {
  const requestedGrams = parseRequestedGrams(message);
  const tokens = String(message || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !/^\d+(?:g|gr|gram|grams|kg)?$/.test(t) && !FOOD_STOP_WORDS.has(t));

  const seenIds = new Set<string>();
  const matchedFoods: Array<Record<string, unknown>> = [];
  const matchedRecipes: Array<Record<string, unknown>> = [];
  const sources: string[] = [];

  for (const token of tokens.slice(0, 6)) {
    const foodHits = searchSomaliCatalog(token, { includeFoods: true, includeRecipes: false }).slice(0, 3);
    const recipeHits = searchSomaliCatalog(token, { includeFoods: false, includeRecipes: true }).slice(0, 2);
    for (const hit of [...foodHits, ...recipeHits]) {
      const key = `${hit.kind}:${hit.id}`;
      if (seenIds.has(key)) continue;
      seenIds.add(key);

      if (hit.kind === 'food' && matchedFoods.length < 5) {
        const grams = requestedGrams ?? 100;
        const calc = calculateFoodPortionNutrition(hit.id, grams);
        if (calc) {
          matchedFoods.push({
            id: calc.foodId,
            somaliName: calc.somaliName,
            englishName: calc.englishName,
            state: calc.state,
            grams: calc.totalGrams,
            kcal: calc.kcal,
            proteinG: calc.proteinG,
            carbsG: calc.carbsG,
            fatG: calc.fatG,
            fiberG: calc.fiberG,
            dataQualityStatus: calc.dataQualityStatus,
            sourceRefId: calc.sourceRefId,
          });
          sources.push(`food:${calc.foodId}`);
        }
      } else if (hit.kind === 'recipe' && matchedRecipes.length < 3) {
        const calc = calculateRecipeNutritionFromGrams(hit.id);
        if (calc) {
          matchedRecipes.push({
            id: calc.recipeId,
            somaliName: calc.somaliName,
            englishName: calc.englishName,
            totalGrams: calc.totalGrams,
            kcal: calc.kcal,
            proteinG: calc.proteinG,
            carbsG: calc.carbsG,
            fatG: calc.fatG,
            fiberG: calc.fiberG,
            dataQualityStatus: calc.dataQualityStatus,
            sourceRefs: calc.sourceRefs,
          });
          sources.push(`recipe:${calc.recipeId}`);
        }
      }
    }
  }

  const lines: string[] = [];
  if (matchedFoods.length > 0) {
    lines.push('VERIFIED_FITPLAN_SOMALI_FOODS (exact values from FitPlan food database):');
    for (const f of matchedFoods) {
      lines.push(
        `- ${f.somaliName} / ${f.englishName} (${f.grams}g, ${f.state}): ${f.kcal} kcal, ${f.proteinG}g protein, ${f.carbsG}g carbs, ${f.fatG}g fat, ${f.fiberG}g fiber [quality=${f.dataQualityStatus}, ref=${f.sourceRefId}]`,
      );
    }
  }
  if (matchedRecipes.length > 0) {
    lines.push('VERIFIED_FITPLAN_RECIPES:');
    for (const r of matchedRecipes) {
      lines.push(
        `- ${r.somaliName} / ${r.englishName} (${r.totalGrams}g serving): ${r.kcal} kcal, ${r.proteinG}g protein, ${r.carbsG}g carbs, ${r.fatG}g fat, ${r.fiberG}g fiber [quality=${r.dataQualityStatus}]`,
      );
    }
  }
  if (matchedFoods.length === 0 && matchedRecipes.length === 0) {
    lines.push(
      'VERIFIED_FITPLAN_SOMALI_FOODS: No exact food entry matched the query. DO NOT invent calories or macro numbers — state clearly that this exact item is not in FitPlan verified food records and ask for the Somali/English food name or gram weight.',
    );
  }

  if (customerCtx?.authenticated && customerCtx.adultMetrics) {
    const m = customerCtx.adultMetrics;
    lines.push(
      `VERIFIED_CUSTOMER_METRICS: BMR=${m.bmr} kcal, TDEE=${m.tdee} kcal, BMI=${m.bmi}, Target=${m.targetCalories} kcal (P=${m.targetProteinG}g, C=${m.targetCarbsG}g, F=${m.targetFatG}g).`,
    );
    sources.push('customer:adult_metrics');
  }

  return {
    factsText: lines.join('\n'),
    sources,
    structuredFacts: {
      foods: matchedFoods,
      recipes: matchedRecipes,
      hasCustomerMetrics: Boolean(customerCtx?.authenticated && customerCtx.adultMetrics),
    },
  };
}

/**
 * Queries FitPlan's verified `EXERCISE_CATALOG` and (if authenticated) the customer's recent workout logs.
 */
export function buildFitnessGroundedFacts(
  message: string,
  customerCtx?: AssistantVerifiedCustomerContext,
): GroundedKnowledgeResult {
  const low = String(message || '').toLowerCase();
  const entries = Object.values(EXERCISE_CATALOG);
  const matched = entries.filter((ex) => {
    const hay = `${ex.key} ${ex.name} ${ex.muscles.join(' ')} ${ex.equipment}`.toLowerCase();
    return low
      .split(/\s+/)
      .filter((t) => t.length >= 3)
      .some((tok) => hay.includes(tok));
  });

  const selected = (matched.length > 0 ? matched : entries).slice(0, matched.length > 0 ? 5 : 4);
  const sources = selected.map((ex) => `exercise:${ex.key}`);
  const lines = ['VERIFIED_FITPLAN_EXERCISE_CATALOG:'];
  for (const ex of selected) {
    lines.push(
      `- ${ex.name} | sets/reps: ${ex.setsReps} | rest: ${ex.restPeriod} | equipment: ${ex.equipment} | muscles: ${ex.muscles.join(', ')} | home: ${ex.homeAlt} | gym: ${ex.gymAlt} | safety: ${ex.safetyLimit}`,
    );
  }

  if (customerCtx?.authenticated && customerCtx.recentWorkouts && customerCtx.recentWorkouts.length > 0) {
    lines.push('VERIFIED_CUSTOMER_RECENT_WORKOUT_LOGS:');
    for (const w of customerCtx.recentWorkouts.slice(0, 5)) {
      lines.push(`- ${w.exerciseName}: ${w.status}, ${w.setsDone} sets x ${w.repsDone} (${w.createdAt.slice(0, 10)})`);
    }
    sources.push('customer:workout_logs');
  }

  return {
    factsText: lines.join('\n'),
    sources,
    structuredFacts: {
      exercises: selected.map((e) => ({
        key: e.key,
        name: e.name,
        setsReps: e.setsReps,
        restPeriod: e.restPeriod,
        equipment: e.equipment,
        safetyLimit: e.safetyLimit,
      })),
      recentWorkoutsCount: customerCtx?.recentWorkouts?.length || 0,
    },
  };
}

/**
 * Provides verified Customer Support knowledge (login/pass, payments, PDF, offline PWA).
 * Only includes private order/pass details when caller has verified pass/order ownership.
 */
export function buildSupportGroundedFacts(
  biz: AssistantBusinessConfig,
  customerCtx?: AssistantVerifiedCustomerContext,
): GroundedKnowledgeResult {
  const sources = ['support:faq'];
  const lines = [
    'VERIFIED_FITPLAN_SUPPORT_GUIDE:',
    `- Support phone: ${biz.supportPhone || biz.receiverNumber}`,
    `- Support hours: ${biz.supportHours}`,
    '- Login / QR Pass: Customers open their personal QR Pass link or enter their Pass Code (never ask for or echo raw tokens).',
    '- Payment verification: Manual payments are reviewed by FitPlan Admin after the customer submits their sender phone / reference ID. Automatic EVC Plus (WaafiPay) confirms only after verified gateway APPROVED status. NEVER confirm a payment unless VERIFIED_CUSTOMER_ORDER explicitly says APPROVED.',
    '- PDF Download: Open the FitPlan Book / Pass view and tap the Print / PDF Download button.',
    '- Offline PWA Install: On Android Chrome, tap the browser menu -> "Add to Home Screen / Install App". On iPhone Safari, tap Share -> "Add to Home Screen".',
    '- Human Support: If the customer has a payment dispute, missing order, refund request, or technical problem that cannot be resolved, offer immediate handoff to a FitPlan human agent.',
  ];

  if (customerCtx?.authenticated) {
    if (customerCtx.passCode) {
      lines.push(
        `VERIFIED_CUSTOMER_PASS: passCode=${customerCtx.passCode}, plan=${customerCtx.planId || 'unknown'}, remainingDays=${customerCtx.remainingDays ?? 0}, expiresAt=${customerCtx.expiresAt || 'unknown'}.`,
      );
      sources.push('customer:pass');
    }
    if (customerCtx.latestOrder) {
      const o = customerCtx.latestOrder;
      lines.push(
        `VERIFIED_CUSTOMER_ORDER: ref=${o.referenceId}, plan=${o.planId}, amount=$${o.amountUsd}, method=${o.paymentMethod}, status=${o.status}.`,
      );
      sources.push('customer:order');
    }
  } else {
    lines.push(
      'CUSTOMER_AUTH_STATUS: Unauthenticated. Do NOT disclose or claim any specific customer payment confirmation, refund, or pass status. Explain how they can verify using their order reference or ask for human support.',
    );
  }

  return {
    factsText: lines.join('\n'),
    sources,
    structuredFacts: {
      authenticated: Boolean(customerCtx?.authenticated),
      supportHours: biz.supportHours,
      supportPhone: biz.supportPhone || biz.receiverNumber,
    },
  };
}

/**
 * Provides canonical FitPlan pricing ($5, $10, $15), payment methods, and subscription steps.
 */
export function buildSalesGroundedFacts(biz: AssistantBusinessConfig): GroundedKnowledgeResult {
  const tierList = Object.values(biz.tiers).sort((a, b) => a.priceUsd - b.priceUsd);
  const lines = [
    'VERIFIED_FITPLAN_PRICING_AND_SALES:',
    ...tierList.map(
      (t) => `- ${t.label} (${t.id}): $${t.priceUsd} USD for ${t.totalDays} days (${t.months} month${t.months > 1 ? 's' : ''})`,
    ),
    `- Merchant name: ${biz.merchantName}`,
    `- Manual payment numbers: EVC Plus=${biz.receiverNumber}, eDahab=${biz.edahabNumber}, Premier Wallet=${biz.premierWalletNumber}`,
    `- Automatic EVC Plus (WaafiPay API): ${
      biz.evcApiConfigured
        ? biz.evcTestOnly
          ? 'Temporarily in restricted admin-only testing; customers should use Manual Payment.'
          : 'Enabled for direct EVC Plus prompt checkout.'
        : 'Not currently active; use Manual Payment.'
    }`,
    '- Subscription steps: 1) Complete the 18+ FitPlan questionnaire. 2) Pick a package ($5 / $10 / $15). 3) Pay via EVC Plus, eDahab, or Premier Wallet and submit your sender phone/reference. 4) Once confirmed, your personal FitPlan Book & QR Pass unlock immediately.',
    '- NEVER invent unapproved discounts, promo codes, or free trials.',
  ];
  return {
    factsText: lines.join('\n'),
    sources: ['sales:pricing', 'sales:payment_methods'],
    structuredFacts: {
      tiers: tierList,
      merchantName: biz.merchantName,
      evcApiConfigured: biz.evcApiConfigured,
      evcTestOnly: biz.evcTestOnly,
    },
  };
}

export function buildSpecialistSystemInstruction(input: {
  specialist: AssistantSpecialist;
  language: AssistantLanguage;
  groundedFactsText: string;
  medicalRedFlag: boolean;
}): string {
  const specMeta = ASSISTANT_SPECIALISTS.find((s) => s.id === input.specialist) || ASSISTANT_SPECIALISTS[2];
  const langRule =
    input.language === 'en'
      ? 'Respond clearly and concisely in natural English.'
      : 'Respond clearly and concisely in natural Somali (Af-Soomaali). Somali is the default language.';

  const safetyRule = input.medicalRedFlag
    ? 'URGENT SAFETY NOTICE: The user mentioned a potential medical emergency or clinical condition. Immediately advise seeking care from a qualified healthcare professional or local emergency services, refuse to give medical diagnosis/treatment, and offer to connect them with FitPlan human support.'
    : 'Never diagnose medical conditions, prescribe medication, or invent medical advice. Recommend consulting a licensed healthcare professional for clinical concerns.';

  return [
    `You are FitPlan Somalia's ${specMeta.titleEn} (${specMeta.titleSo}).`,
    langRule,
    'Keep responses concise, practical, and easy to read on mobile/WhatsApp (under 180 words unless asked for detail).',
    'STRICT GROUNDING RULES:',
    '1. Use ONLY the verified FitPlan data provided below for nutrition numbers, exercise sets/reps, prices ($5, $10, $15), payment instructions, and customer records.',
    '2. NEVER invent calories, protein, carbs, fat, food items, discounts, promo codes, or payment confirmations.',
    '3. If a customer asks about a payment status and no VERIFIED_CUSTOMER_ORDER appears below, do NOT claim it is paid or pending — explain how they can verify or offer human support.',
    `4. ${safetyRule}`,
    '',
    input.groundedFactsText,
  ].join('\n');
}

export interface AssistantTurnInput {
  aiClient: GoogleGenAI | null;
  model?: string;
  message: string;
  language?: unknown;
  specialist?: unknown;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  businessConfig: AssistantBusinessConfig;
  customerContext?: AssistantVerifiedCustomerContext;
}

export type AssistantTurnResult =
  | {
      ok: true;
      reply: string;
      language: AssistantLanguage;
      specialist: AssistantSpecialist;
      handoffSuggested: boolean;
      handoffReason: string;
      medicalSafetyNotice: boolean;
      groundedSources: string[];
      verifiedFacts: Record<string, unknown>;
      modelUsed: string;
    }
  | {
      ok: false;
      errorCode: 'ai_not_configured' | 'ai_upstream_error';
      language: AssistantLanguage;
      specialist: AssistantSpecialist;
      handoffSuggested: boolean;
      handoffReason: string;
      medicalSafetyNotice: boolean;
      groundedSources: string[];
      verifiedFacts: Record<string, unknown>;
      message: string;
    };

/**
 * Generates a grounded single-turn or multi-turn response from one of the 4 FitPlan specialists
 * using the modern Gemini Interactions API (`ai.interactions.create`) with `store: false`.
 */
export async function runFitPlanAssistantTurn(
  input: AssistantTurnInput,
): Promise<AssistantTurnResult> {
  const language = detectAssistantLanguage(input.message, input.language);
  const specialist = routeToSpecialist(input.message, input.specialist);
  const medicalRedFlag = detectMedicalRedFlag(input.message);
  const explicitHuman = detectHumanHandoffRequest(input.message);
  const handoffSuggested = explicitHuman || medicalRedFlag;
  const handoffReason = medicalRedFlag
    ? language === 'en'
      ? 'Customer mentioned an urgent medical/clinical concern requiring professional review.'
      : 'Macmiilku wuxuu xusay arrin caafimaad oo degdeg ah oo u baahan hubin xirfadeed.'
    : explicitHuman
      ? language === 'en'
        ? 'Customer requested direct human support.'
        : 'Macmiilku wuxuu codsaday inuu la hadlo qof ka mid ah kooxda FitPlan.'
      : '';

  let grounded: GroundedKnowledgeResult;
  if (specialist === 'nutrition') {
    grounded = buildNutritionGroundedFacts(input.message, input.customerContext);
  } else if (specialist === 'fitness') {
    grounded = buildFitnessGroundedFacts(input.message, input.customerContext);
  } else if (specialist === 'sales') {
    grounded = buildSalesGroundedFacts(input.businessConfig);
  } else {
    grounded = buildSupportGroundedFacts(input.businessConfig, input.customerContext);
  }

  // Always include medical notice first when red flag is raised without risking missing AI response
  if (medicalRedFlag && !input.aiClient) {
    return {
      ok: true,
      reply:
        language === 'en'
          ? 'Please seek immediate guidance from a qualified doctor or local emergency service for any serious medical symptoms. FitPlan cannot provide medical diagnosis or treatment. I have flagged your request for our human support team.'
          : 'Fadlan isla markiiba la tasho dhakhtar ama xarun caafimaad oo kuu dhow haddii aad qabto calaamado caafimaad oo daran. FitPlan ma bixiso baaritaan ama daaweyn caafimaad. Codsigaaga waxaan u gudbinay kooxda taageerada.',
      language,
      specialist: 'support',
      handoffSuggested: true,
      handoffReason,
      medicalSafetyNotice: true,
      groundedSources: ['safety:medical_guard'],
      verifiedFacts: grounded.structuredFacts,
      modelUsed: 'safety-guard',
    };
  }

  if (!input.aiClient) {
    return {
      ok: false,
      errorCode: 'ai_not_configured',
      language,
      specialist,
      handoffSuggested,
      handoffReason,
      medicalSafetyNotice: medicalRedFlag,
      groundedSources: grounded.sources,
      verifiedFacts: grounded.structuredFacts,
      message:
        language === 'en'
          ? 'The AI assistant is currently unavailable because GEMINI_API_KEY is not configured on the server.'
          : 'Kaaliyaha AI hadda ma diyaarsana server-ka. Fadlan la xiriir taageerada tooska ah ee FitPlan.',
    };
  }

  const systemInstruction = buildSpecialistSystemInstruction({
    specialist,
    language,
    groundedFactsText: grounded.factsText,
    medicalRedFlag,
  });

  const model = String(input.model || process.env.AI_ASSISTANT_MODEL || DEFAULT_ASSISTANT_MODEL).trim() || DEFAULT_ASSISTANT_MODEL;
  const recentHistory = Array.isArray(input.history) ? input.history.slice(-8) : [];
  const interactionInput =
    recentHistory.length > 0
      ? [
          ...recentHistory.map((h) => ({
            type: h.role === 'assistant' ? ('model_output' as const) : ('user_input' as const),
            content: [{ type: 'text' as const, text: String(h.text || '').slice(0, 1200) }],
          })),
          {
            type: 'user_input' as const,
            content: [{ type: 'text' as const, text: String(input.message || '').slice(0, 2000) }],
          },
        ]
      : String(input.message || '').slice(0, 2000);

  try {
    const interaction = await input.aiClient.interactions.create({
      model,
      input: interactionInput,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    const text = String(interaction.output_text || '').trim();
    if (!text) {
      return {
        ok: false,
        errorCode: 'ai_upstream_error',
        language,
        specialist,
        handoffSuggested,
        handoffReason,
        medicalSafetyNotice: medicalRedFlag,
        groundedSources: grounded.sources,
        verifiedFacts: grounded.structuredFacts,
        message:
          language === 'en'
            ? 'The AI assistant did not return a text response. Please try again or contact human support.'
            : 'Kaaliyaha AI jawaab ma soo celin. Fadlan mar kale isku day ama la xiriir taageerada.',
      };
    }

    return {
      ok: true,
      reply: text,
      language,
      specialist,
      handoffSuggested,
      handoffReason,
      medicalSafetyNotice: medicalRedFlag,
      groundedSources: grounded.sources,
      verifiedFacts: grounded.structuredFacts,
      modelUsed: model,
    };
  } catch (err: unknown) {
    const rawMsg = String(err instanceof Error ? err.message : err);
    const isCreditsDepleted =
      /\b402\b/i.test(rawMsg) ||
      /prepayment credits are depleted|credits are depleted|billing/i.test(rawMsg);
    if (isCreditsDepleted) {
      console.warn('FitPlan AI assistant paused: AI Studio prepayment credits depleted (402).');
      return {
        ok: false,
        errorCode: 'ai_upstream_error',
        language,
        specialist,
        handoffSuggested: true,
        handoffReason: handoffReason || 'ai_credits_depleted',
        medicalSafetyNotice: medicalRedFlag,
        groundedSources: grounded.sources,
        verifiedFacts: grounded.structuredFacts,
        message:
          language === 'en'
            ? 'The automated assistant is temporarily offline. Please tap "Talk to team" below to reach our FitPlan team directly on WhatsApp.'
            : 'Kaaliyaha AI si ku-meel-gaar ah ayuu u maqan yahay. Fadlan hoosta ka riix "La hadal kooxda" si aad toos ugula xiriirto kooxda FitPlan ee WhatsApp.',
      };
    }
    console.error('FitPlan AI assistant error:', rawMsg.slice(0, 240));
    return {
      ok: false,
      errorCode: 'ai_upstream_error',
      language,
      specialist,
      handoffSuggested,
      handoffReason,
      medicalSafetyNotice: medicalRedFlag,
      groundedSources: grounded.sources,
      verifiedFacts: grounded.structuredFacts,
      message:
        language === 'en'
          ? 'The AI service is temporarily unavailable. Please try again shortly or request human support.'
          : 'Adeegga AI si ku-meel-gaar ah ayuu u maqan yahay. Fadlan mar kale isku day ama codso caawin bini-aadam.',
    };
  }
}

export { calculateAdultMetrics };
