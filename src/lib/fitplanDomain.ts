// FitPlan Somalia — Unified Domain Logic & Expanded Somali Nutrition Catalog
// Single source of truth for onboarding validation, female pathways, health safety gates,
// allergies/intolerances/preferences, expanded Somali foods & recipes, safe workout split
// generation, meal-frequency distribution, and unconfigured-safe WhatsApp support links.

import {
  COOKED_INGREDIENTS,
  RAW_INGREDIENTS,
  stripHtmlTags,
  type FoodCompositionRecord,
  type FoodState,
} from './fitplanClinical';

// ---------------------------------------------------------------------------
// 1. NUTRITION GOALS, 5 ACTIVITY LEVELS & SEPARATED WORKOUT ONBOARDING
// ---------------------------------------------------------------------------

export type NutritionGoalKey =
  | 'weight_loss'
  | 'weight_gain'
  | 'muscle_gain'
  | 'maintenance_fitness';

export type ActivityLevel5Key =
  | 'sedentary'
  | 'lightly_active'
  | 'moderately_active'
  | 'very_active'
  | 'extra_active';

export const ACTIVITY_MULTIPLIERS_5: Record<
  ActivityLevel5Key,
  { factor: number; labelSo: string; descSo: string }
> = {
  sedentary: {
    factor: 1.2,
    labelSo: 'Fadhi Badan (Sedentary)',
    descSo: 'Shaqo xafiis ama fadhi u badan, jimicsi yar ama ma jiro.',
  },
  lightly_active: {
    factor: 1.375,
    labelSo: 'Dhaqdhaqaaq Fudud (Lightly Active)',
    descSo: 'Socod ama jimicsi fudud 1–3 maalmood usbuucii.',
  },
  moderately_active: {
    factor: 1.55,
    labelSo: 'Dhaqdhaqaaq Dhexdhexaad (Moderately Active)',
    descSo: 'Jimicsi dhexdhexaad ah 3–5 maalmood usbuucii.',
  },
  very_active: {
    factor: 1.725,
    labelSo: 'Dhaqdhaqaaq Badan (Very Active)',
    descSo: 'Jimicsi xooggan 6–7 maalmood ama shaqo jir ahaaneed oo culus.',
  },
  extra_active: {
    factor: 1.9,
    labelSo: 'Dhaqdhaqaaq Aad u Sareeya (Extra Active)',
    descSo: 'Tababar xirfadle ama shaqo culus oo maalinle ah.',
  },
};

export const NUTRITION_GOAL_OPTIONS: Array<{
  key: NutritionGoalKey;
  labelSo: string;
  descSo: string;
  legacyGoal: 'dhimis' | 'kordhin' | 'murqo' | 'ilaalin';
}> = [
  {
    key: 'weight_loss',
    labelSo: 'Miisaan Dhimis',
    descSo: 'Dhimista baruurta si tartiib ah oo ammaan ah.',
    legacyGoal: 'dhimis',
  },
  {
    key: 'weight_gain',
    labelSo: 'Miisaan Kordhin',
    descSo: 'Kordhinta miisaanka si caafimaad qabta oo nafaqo leh.',
    legacyGoal: 'kordhin',
  },
  {
    key: 'muscle_gain',
    labelSo: 'Murqo Dhisid',
    descSo: 'Kordhinta borotiinka iyo awoodda murqaha.',
    legacyGoal: 'murqo',
  },
  {
    key: 'maintenance_fitness',
    labelSo: 'Ilaalinta Miisaanka & Caafimaadka',
    descSo: 'Joogteynta tamarta, caafimaadka iyo miisaanka hadda.',
    legacyGoal: 'ilaalin',
  },
];

export type WorkoutGoalKey =
  | 'weight_loss'
  | 'muscle_gain'
  | 'strength'
  | 'general_fitness'
  | 'maintenance';

export type WorkoutLevelKey = 'beginner' | 'intermediate' | 'advanced';
export type WorkoutEquipmentKey = 'none' | 'basic' | 'full_gym';
export type WorkoutLocationKey = 'home' | 'gym' | 'outdoor';
export type WorkoutDurationMinutes = 15 | 30 | 45 | 60;
export type WorkoutFrequencyDays = 2 | 3 | 4 | 5 | 6 | 7;
export type PreferredWorkoutTimeKey = 'morning' | 'afternoon' | 'evening';

export interface WorkoutOnboardingInput {
  goal: WorkoutGoalKey;
  level: WorkoutLevelKey;
  equipment: WorkoutEquipmentKey;
  location: WorkoutLocationKey;
  durationMinutes: WorkoutDurationMinutes;
  weeklyFrequency: WorkoutFrequencyDays;
  preferredTime: PreferredWorkoutTimeKey;
}

export function normalizeActivityLevel5(raw: unknown): ActivityLevel5Key | null {
  const s = String(raw ?? '').toLowerCase().trim();
  if (!s) return null;
  if (s === 'sedentary') return 'sedentary';
  if (s === 'light' || s === 'lightly_active') return 'lightly_active';
  if (s === 'moderate' || s === 'moderately_active') return 'moderately_active';
  if (s === 'active' || s === 'very_active' || s === 'heavy') return 'very_active';
  if (s === 'extra_active' || s === 'athlete') return 'extra_active';
  return null;
}

export function normalizeNutritionGoal(raw: unknown): NutritionGoalKey | null {
  const s = String(raw ?? '').toLowerCase().trim();
  if (!s) return null;
  if (s === 'weight_loss' || s === 'dhimis' || s === 'loss') return 'weight_loss';
  if (s === 'weight_gain' || s === 'kordhin' || s === 'gain') return 'weight_gain';
  if (s === 'muscle_gain' || s === 'murqo' || s === 'muscle') return 'muscle_gain';
  if (
    s === 'maintenance_fitness' ||
    s === 'maintenance' ||
    s === 'ilaalin' ||
    s === 'caafimaad' ||
    s === 'fitness' ||
    s === 'female_tone'
  ) {
    return 'maintenance_fitness';
  }
  return null;
}

// ---------------------------------------------------------------------------
// 2. FEMALE LIFE-STAGE PATHWAYS & HEALTH SAFETY GATE
// ---------------------------------------------------------------------------

export type FemalePathwayKey =
  | 'pregnant'
  | 'breastfeeding'
  | 'postpartum_not_breastfeeding'
  | 'normal';

export type PregnancyTrimesterKey = '1-3' | '4-6' | '7-9';
export type ChildAgeBandKey = '0-6' | '6+';
export type BirthTypeKey = 'vaginal' | 'csection';

export interface FemalePathwayProfile {
  pathway: FemalePathwayKey;
  trimester?: PregnancyTrimesterKey | null;
  childAgeBand?: ChildAgeBandKey | null;
  monthsSinceBirth?: number | null;
  birthType?: BirthTypeKey | null;
  hasCoreSeparation?: boolean;
  medicalClearanceForExercise?: boolean | null;
  hasPainOrRecoveryConcern?: boolean;
  bodyCompositionGoals?: string[]; // e.g., firmness, tone, stretch-mark support expectations (no medical claims)
}

export function validateFemalePathwayProfile(
  gender: 'rag' | 'dumar',
  profile: FemalePathwayProfile | undefined | null,
  targetWeightKg?: number | null,
): { valid: boolean; errors: string[]; allowTargetWeight: boolean; notices: string[] } {
  if (gender !== 'dumar' || !profile || profile.pathway === 'normal') {
    return { valid: true, errors: [], allowTargetWeight: true, notices: [] };
  }

  const errors: string[] = [];
  const notices: string[] = [];

  if (profile.pathway === 'pregnant') {
    if (!profile.trimester || !['1-3', '4-6', '7-9'].includes(profile.trimester)) {
      errors.push('Fadlan dooro bilaha uurka (1–3, 4–6, ama 7–9).');
    }
    if (targetWeightKg !== undefined && targetWeightKg !== null && Number(targetWeightKg) > 0) {
      errors.push('Xilliga uurka lama oggola miisaan bartilmaameed (target weight) ama miisaan-dhimis.');
    }
    notices.push(
      'Xilliga uurka miisaan-dhimis lama sameeyo. Qorshahaagu wuxuu u baahan yahay dib-u-eegis dhakhtar ama umuliso.',
    );
    return { valid: errors.length === 0, errors, allowTargetWeight: false, notices };
  }

  if (profile.pathway === 'breastfeeding') {
    if (!profile.childAgeBand || !['0-6', '6+'].includes(profile.childAgeBand)) {
      errors.push('Fadlan dooro da’da ilmaha (0–6 bilood ama 6+ bilood).');
    }
    if (!profile.birthType || !['vaginal', 'csection'].includes(profile.birthType)) {
      errors.push('Fadlan dooro nooca dhalmada (caadi ama qalliin C-Section).');
    }
    notices.push(
      'Xilliga naas-nuujinta lama oggola calorie deficit adag. Oggolaanshaha dhakhtarka ayaa muhiim ah jimicsiga ka hor.',
    );
    return { valid: errors.length === 0, errors, allowTargetWeight: false, notices };
  }

  if (profile.pathway === 'postpartum_not_breastfeeding') {
    const months = Number(profile.monthsSinceBirth);
    if (!Number.isFinite(months) || months < 0 || months > 60) {
      errors.push('Fadlan geli inta bilood ee dhalmada ka soo wareegtay (0–60).');
    }
    if (!profile.birthType || !['vaginal', 'csection'].includes(profile.birthType)) {
      errors.push('Fadlan dooro nooca dhalmada (caadi ama qalliin C-Section).');
    }
    notices.push(
      'Dhalmada kadib waxaa mudnaan leh soo-kabasho ammaan ah iyo ilaalinta caloosha/pelvic floor.',
    );
    return { valid: errors.length === 0, errors, allowTargetWeight: months >= 6, notices };
  }

  return { valid: true, errors: [], allowTargetWeight: true, notices: [] };
}

export interface HealthSafetyScreeningInput {
  medicalConditions?: string[];
  newInjuriesOrPain?: string[];
  medicationsSummary?: string;
  pregnantConcern?: boolean;
  postpartumWithoutClearance?: boolean;
  severeSymptoms?: boolean;
  femalePathway?: FemalePathwayProfile | null;
}

export interface HealthSafetyGateResult {
  requiresReview: boolean;
  stopAutomaticGeneration: boolean;
  reasons: string[];
  guidanceMessage: string;
}

const HIGH_RISK_KEYWORDS =
  /\b(heart|wadno|wadnaha|chest\s*pain|xabad\s*xanuun|faint|dawakh|insulin|diabetes\s*type|stroke|blood\s*pressure|dhiig[\s-]*kar|uncontrolled|bleeding|dhiig[\s-]*bax|preeclampsia|asthma\s*severe|neef[\s-]*qabatin|surgery\s*recent|qalliin\s*cusub|fracture|jab|hernia|disc|slipped\s*disc|severe\s*pain|xanuun\s*daran)\b/i;

export function evaluateHealthSafetyGate(input: HealthSafetyScreeningInput): HealthSafetyGateResult {
  const reasons: string[] = [];

  const conds = (input.medicalConditions || [])
    .map((x) => stripHtmlTags(x, 120))
    .filter((x) => x && x.toLowerCase() !== 'none');
  const injuries = (input.newInjuriesOrPain || [])
    .map((x) => stripHtmlTags(x, 120))
    .filter((x) => x && x.toLowerCase() !== 'none');
  const meds = stripHtmlTags(input.medicationsSummary || '', 240);

  if (input.severeSymptoms) {
    reasons.push('Calaamado ama xanuun daran oo u baahan qiimeyn caafimaad.');
  }
  if (input.pregnantConcern || input.femalePathway?.pathway === 'pregnant') {
    reasons.push('Xaaladda uurka: qorshe otomaatig ah lama dhalinayo adigoon dhakhtar la tashan.');
  }
  if (
    input.postpartumWithoutClearance ||
    ((input.femalePathway?.pathway === 'breastfeeding' ||
      input.femalePathway?.pathway === 'postpartum_not_breastfeeding') &&
      (input.femalePathway.medicalClearanceForExercise === false ||
        input.femalePathway.hasPainOrRecoveryConcern ||
        input.femalePathway.hasCoreSeparation))
  ) {
    reasons.push(
      'Soo-kabashada dhalmada kadib / C-section / kala-qaybsanka murqaha caloosha waxay u baahan tahay oggolaansho dhakhtar ka hor.',
    );
  }

  for (const c of conds) {
    if (HIGH_RISK_KEYWORDS.test(c) || c.length > 2) {
      reasons.push(`Xaalad caafimaad oo la sheegay: ${c}`);
    }
  }
  for (const inj of injuries) {
    if (HIGH_RISK_KEYWORDS.test(inj) || inj.length > 2) {
      reasons.push(`Dhaawac ama xanuun cusub: ${inj}`);
    }
  }
  if (meds && HIGH_RISK_KEYWORDS.test(meds)) {
    reasons.push('Daawooyin u baahan la-tashi dhakhtar ka hor isbeddelka cuntada ama jimicsiga.');
  }

  const requiresReview = reasons.length > 0;
  // Stop automatic generation for severe symptoms, pregnancy concerns, un-cleared postpartum/C-section,
  // or high-risk cardiopulmonary/medical/injury flags.
  const stopAutomaticGeneration = Boolean(
    input.severeSymptoms ||
      input.pregnantConcern ||
      input.femalePathway?.pathway === 'pregnant' ||
      input.postpartumWithoutClearance ||
      (input.femalePathway &&
        input.femalePathway.pathway !== 'normal' &&
        (input.femalePathway.medicalClearanceForExercise === false ||
          input.femalePathway.hasPainOrRecoveryConcern)) ||
      conds.some((c) => HIGH_RISK_KEYWORDS.test(c)) ||
      injuries.some((i) => HIGH_RISK_KEYWORDS.test(i)) ||
      HIGH_RISK_KEYWORDS.test(meds),
  );

  return {
    requiresReview,
    stopAutomaticGeneration,
    reasons,
    guidanceMessage: stopAutomaticGeneration
      ? 'Xogta aad soo sheegtay waxay muujinaysaa xaalad u baahan dib-u-eegis xirfadle caafimaad. FitPlan ma samaynayso qorshe otomaatig ah ilaa dhakhtar ama adeegga macaamiisha kuu xaqiijiyo. Tani ma aha ogaansho caafimaad ama daaweyn.'
      : requiresReview
        ? 'Waxaa jira qodobbo taxadar u baahan. Fadlan la tasho dhakhtar haddii xanuun ama isbeddel cusub soo baxo.'
        : '',
  };
}

// ---------------------------------------------------------------------------
// 3. ALLERGIES, INTOLERANCES & PREFERENCES (STRICT SAFETY SEPARATION)
// ---------------------------------------------------------------------------

export type AllergenKey =
  | 'milk_dairy'
  | 'egg'
  | 'fish'
  | 'shellfish'
  | 'peanuts'
  | 'tree_nuts'
  | 'wheat_gluten'
  | 'soy'
  | 'sesame'
  | 'legumes';

export type IntoleranceKey =
  | 'lactose'
  | 'gluten_sensitivity'
  | 'fructose'
  | 'spicy_foods'
  | 'caffeine'
  | 'beans_gas';

export interface DietarySafetyProfile {
  allergies: AllergenKey[];
  otherAllergyText?: string;
  intolerances: IntoleranceKey[];
  likesText?: string;
  dislikesText?: string;
  unavailableText?: string;
  selectionMode: 'automatic' | 'my_food_choice';
}

// ---------------------------------------------------------------------------
// 4. EXPANDED SOMALI FOOD & RECIPE CATALOG (NO MISLABELED FOODS!)
// ---------------------------------------------------------------------------

export type DataQualityStatus = 'reference' | 'estimated' | 'provisional';

export interface DomainFoodItem extends FoodCompositionRecord {
  dataQualityStatus: DataQualityStatus;
  allergens: AllergenKey[];
  intolerances: IntoleranceKey[];
  mealSlots: Array<'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drink' | 'side'>;
  aliases?: string[];
  defaultPortionGrams?: number;
  unitHintSo?: string;
  isAddon?: boolean;
}

function wrapBase(
  rec: FoodCompositionRecord,
  dataQualityStatus: DataQualityStatus,
  allergens: AllergenKey[],
  intolerances: IntoleranceKey[],
  mealSlots: DomainFoodItem['mealSlots'],
): DomainFoodItem {
  return { ...rec, dataQualityStatus, allergens, intolerances, mealSlots };
}

export const EXPANDED_SOMALI_FOODS: Record<string, DomainFoodItem> = {
  // Re-exported authoritative base records
  whole_wheat_flour_raw: wrapBase(RAW_INGREDIENTS.whole_wheat_flour_raw, 'reference', ['wheat_gluten'], ['gluten_sensitivity'], ['breakfast']),
  white_wheat_flour_raw: wrapBase(RAW_INGREDIENTS.white_wheat_flour_raw, 'reference', ['wheat_gluten'], ['gluten_sensitivity'], ['breakfast']),
  ground_maize_raw: wrapBase(RAW_INGREDIENTS.ground_maize_raw, 'reference', [], [], ['breakfast', 'lunch']),
  water_zero_kcal: wrapBase(RAW_INGREDIENTS.water_zero_kcal, 'reference', [], [], ['breakfast', 'lunch', 'dinner', 'drink']),
  saliid_cooking_raw: wrapBase(RAW_INGREDIENTS.saliid_cooking_raw, 'reference', [], [], ['breakfast', 'lunch', 'dinner']),
  saliid_macsaro: {
    id: 'saliid_macsaro',
    somaliName: 'Saliid Macsaro (Sesame Oil)',
    englishName: 'Sesame Oil',
    group: 'Saliid',
    state: 'raw',
    kcalPer100g: 884,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 100,
    fiberPer100g: 0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 171015 (Oil, sesame)',
    preparationMethod: 'Measured drizzle added after cooking (1 tsp ≈ 4.5g)',
    uncertaintyNote: 'Always measure oil separately.',
    dataQualityStatus: 'reference',
    allergens: ['sesame'],
    intolerances: [],
    mealSlots: ['breakfast', 'lunch', 'dinner', 'side'],
  },
  // Breakfast proteins & meats
  hilib_geel_cooked: {
    id: 'hilib_geel_cooked',
    somaliName: 'Hilib Geel (baruur yar, karsan/duban)',
    englishName: 'Lean Camel Meat, cooked (estimate)',
    group: 'Hilib ari',
    state: 'cooked',
    kcalPer100g: 158,
    proteinPer100g: 27.0,
    carbsPer100g: 0,
    fatPer100g: 5.0,
    fiberPer100g: 0,
    dataSource: 'FAO / regional meat composition estimate',
    sourceRefId: 'EST-CAMEL-COOKED',
    preparationMethod: 'Trimmed lean camel meat boiled/braised without extra oil',
    uncertaintyNote: 'Estimated value; varies by camel age, cut, and trim fat. Not lab-verified locally.',
    dataQualityStatus: 'estimated',
    allergens: [],
    intolerances: [],
    mealSlots: ['breakfast', 'lunch', 'dinner'],
  },
  beer_ari_cooked: {
    id: 'beer_ari_cooked',
    somaliName: 'Beer Ari (karsan)',
    englishName: 'Goat/Lamb Liver, cooked (estimate)',
    group: 'Hilib ari',
    state: 'cooked',
    kcalPer100g: 175,
    proteinPer100g: 25.5,
    carbsPer100g: 2.5,
    fatPer100g: 6.5,
    fiberPer100g: 0,
    dataSource: 'USDA FDC liver reference estimate',
    sourceRefId: 'EST-LIVER-GOAT',
    preparationMethod: 'Pan-cooked or boiled without added oil (oil tracked separately)',
    uncertaintyNote: 'Provisional estimate; stir-fry oil adds significant calories.',
    dataQualityStatus: 'provisional',
    allergens: [],
    intolerances: [],
    mealSlots: ['breakfast', 'lunch'],
  },
  beer_lo_cooked: {
    id: 'beer_lo_cooked',
    somaliName: 'Beer Lo’ (karsan)',
    englishName: 'Beef Liver, cooked',
    group: 'Hilib lo’',
    state: 'cooked',
    kcalPer100g: 175,
    proteinPer100g: 26.5,
    carbsPer100g: 3.8,
    fatPer100g: 4.7,
    fiberPer100g: 0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 169451 (Beef, liver, cooked)',
    preparationMethod: 'Braised/pan-cooked without extra oil',
    uncertaintyNote: 'Oil used during frying must be added separately.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: [],
    mealSlots: ['breakfast', 'lunch'],
  },
  beer_geel_cooked: {
    id: 'beer_geel_cooked',
    somaliName: 'Beer Geel (karsan)',
    englishName: 'Camel Liver, cooked (provisional)',
    group: 'Hilib ari',
    state: 'cooked',
    kcalPer100g: 168,
    proteinPer100g: 25.0,
    carbsPer100g: 3.0,
    fatPer100g: 5.5,
    fiberPer100g: 0,
    dataSource: 'Regional liver reference estimate',
    sourceRefId: 'PROV-LIVER-CAMEL',
    preparationMethod: 'Braised/pan-cooked without extra oil',
    uncertaintyNote: 'Provisional — local Somali lab verification pending.',
    dataQualityStatus: 'provisional',
    allergens: [],
    intolerances: [],
    mealSlots: ['breakfast', 'lunch'],
  },
  hilib_ari_cooked: wrapBase(COOKED_INGREDIENTS.hilib_ari_cooked, 'reference', [], [], ['breakfast', 'lunch', 'dinner']),
  hilib_lo_cooked: wrapBase(COOKED_INGREDIENTS.hilib_lo_cooked, 'reference', [], [], ['breakfast', 'lunch', 'dinner']),
  digaag_skinless_cooked: wrapBase(COOKED_INGREDIENTS.digaag_skinless_cooked, 'reference', [], [], ['lunch', 'dinner']),
  ukun_boiled_cooked: wrapBase(COOKED_INGREDIENTS.ukun_boiled_cooked, 'reference', ['egg'], [], ['breakfast', 'dinner', 'snack']),
  // Distinct coastal fish species
  kalluun_tuna_cooked: {
    id: 'kalluun_tuna_cooked',
    somaliName: 'Kalluun Tuna / Yuumbi (duban)',
    englishName: 'Tuna, grilled/cooked dry heat',
    group: 'Kalluun',
    state: 'cooked',
    kcalPer100g: 132,
    proteinPer100g: 29.0,
    carbsPer100g: 0,
    fatPer100g: 1.3,
    fiberPer100g: 0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 173706 (Fish, tuna, fresh, cooked)',
    preparationMethod: 'Grilled or baked without oil',
    uncertaintyNote: 'Deep-frying increases fat significantly.',
    dataQualityStatus: 'reference',
    allergens: ['fish'],
    intolerances: [],
    mealSlots: ['lunch', 'dinner'],
  },
  kalluun_kingfish_cooked: {
    id: 'kalluun_kingfish_cooked',
    somaliName: 'Kalluun Garan / Kingfish (duban)',
    englishName: 'Kingfish / Mackerel-family, grilled',
    group: 'Kalluun',
    state: 'cooked',
    kcalPer100g: 156,
    proteinPer100g: 26.2,
    carbsPer100g: 0,
    fatPer100g: 5.1,
    fiberPer100g: 0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 175120 (Fish, mackerel, king, cooked)',
    preparationMethod: 'Grilled or baked',
    uncertaintyNote: 'Regional coastal catch fat varies seasonally.',
    dataQualityStatus: 'estimated',
    allergens: ['fish'],
    intolerances: [],
    mealSlots: ['lunch', 'dinner'],
  },
  kalluun_tilapia_cooked: {
    id: 'kalluun_tilapia_cooked',
    somaliName: 'Kalluun Tilapia (duban)',
    englishName: 'Tilapia, cooked dry heat',
    group: 'Kalluun',
    state: 'cooked',
    kcalPer100g: 128,
    proteinPer100g: 26.2,
    carbsPer100g: 0,
    fatPer100g: 2.7,
    fiberPer100g: 0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 175177 (Fish, tilapia, cooked)',
    preparationMethod: 'Baked or grilled',
    uncertaintyNote: 'Oil brushing tracked separately.',
    dataQualityStatus: 'reference',
    allergens: ['fish'],
    intolerances: [],
    mealSlots: ['lunch', 'dinner'],
  },
  // Breads & grains
  rooti_wheat_cooked: wrapBase(COOKED_INGREDIENTS.rooti_wheat_cooked, 'reference', ['wheat_gluten'], ['gluten_sensitivity'], ['breakfast', 'dinner']),
  rooti_white_commercial: {
    id: 'rooti_white_commercial',
    somaliName: 'Rooti Cad oo Suuqa (Commercial White Bread)',
    englishName: 'White Bread, commercially baked',
    group: 'Rooti',
    state: 'cooked',
    kcalPer100g: 265,
    proteinPer100g: 9.0,
    carbsPer100g: 49.0,
    fatPer100g: 3.2,
    fiberPer100g: 2.7,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 172687 (Bread, white, commercially prepared)',
    preparationMethod: 'Baked slice/roll',
    uncertaintyNote: 'Local bakery sugar/oil amounts vary.',
    dataQualityStatus: 'reference',
    allergens: ['wheat_gluten'],
    intolerances: ['gluten_sensitivity'],
    mealSlots: ['breakfast', 'dinner'],
  },
  muufo_cooked: {
    id: 'muufo_cooked',
    somaliName: 'Muufo Somali (duban, bilaa saliid)',
    englishName: 'Somali Flatbread (Muufo), baked maize/wheat blend',
    group: 'Rooti',
    state: 'cooked',
    kcalPer100g: 245,
    proteinPer100g: 6.5,
    carbsPer100g: 49.5,
    fatPer100g: 2.0,
    fiberPer100g: 4.1,
    dataSource: 'Calculated composite (maize/wheat flour)',
    sourceRefId: 'EST-MUUFO-BAKED',
    preparationMethod: 'Oven/clay-pot baked',
    uncertaintyNote: 'Estimated until household flour ratio & cooked yield are weighed.',
    dataQualityStatus: 'provisional',
    allergens: ['wheat_gluten'],
    intolerances: ['gluten_sensitivity'],
    mealSlots: ['breakfast', 'lunch', 'dinner'],
  },
  sabaayad_cooked: {
    id: 'sabaayad_cooked',
    somaliName: 'Sabaayad / Kimis (saliid la cabbiray)',
    englishName: 'Somali Layered Flatbread (Sabaayad/Chapati)',
    group: 'Rooti',
    state: 'cooked',
    kcalPer100g: 315,
    proteinPer100g: 8.1,
    carbsPer100g: 48.0,
    fatPer100g: 10.0,
    fiberPer100g: 2.6,
    dataSource: 'Calculated flatbread estimate',
    sourceRefId: 'EST-SABAAYAD',
    preparationMethod: 'Griddle-cooked flatbread with layered oil',
    uncertaintyNote: 'Oil used per piece drastically changes kcal; weigh oil separately if possible.',
    dataQualityStatus: 'provisional',
    allergens: ['wheat_gluten'],
    intolerances: ['gluten_sensitivity'],
    mealSlots: ['breakfast', 'lunch', 'dinner'],
  },
  qamadi_bulgur_cooked: {
    id: 'qamadi_bulgur_cooked',
    somaliName: 'Qamadi Jajaban (Cracked Wheat / Bulgur Karsan)',
    englishName: 'Cracked Wheat / Bulgur, boiled (NOT beans/cambuulo)',
    group: 'Bariis',
    state: 'cooked',
    kcalPer100g: 83,
    proteinPer100g: 3.1,
    carbsPer100g: 18.6,
    fatPer100g: 0.2,
    fiberPer100g: 4.5,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 170287 (Bulgur, cooked)',
    preparationMethod: 'Cracked wheat boiled in water (distinct from cambuulo beans & maize)',
    uncertaintyNote: 'Never substitute cambuulo/beans for qamadi.',
    dataQualityStatus: 'reference',
    allergens: ['wheat_gluten'],
    intolerances: ['gluten_sensitivity'],
    mealSlots: ['lunch', 'dinner'],
  },
  soor_maize_cooked: {
    id: 'soor_maize_cooked',
    somaliName: 'Soor Galley (Maize Porridge/Polenta, biyo lagu kariyey)',
    englishName: 'Somali Cornmeal Soor (boiled in water)',
    group: 'Bariis',
    state: 'cooked',
    kcalPer100g: 70,
    proteinPer100g: 1.6,
    carbsPer100g: 15.2,
    fatPer100g: 0.4,
    fiberPer100g: 1.4,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 170289 (Cornmeal/polenta, cooked with water)',
    preparationMethod: 'Boiled thick maize porridge; milk or broth tracked separately',
    uncertaintyNote: 'Water ratio changes energy density per 100g.',
    dataQualityStatus: 'estimated',
    allergens: [],
    intolerances: [],
    mealSlots: ['lunch', 'dinner'],
  },
  soor_sorghum_cooked: {
    id: 'soor_sorghum_cooked',
    somaliName: 'Soor Masaggo (Sorghum Porridge, biyo lagu kariyey)',
    englishName: 'Somali Sorghum Soor (boiled in water)',
    group: 'Bariis',
    state: 'cooked',
    kcalPer100g: 98,
    proteinPer100g: 3.1,
    carbsPer100g: 21.0,
    fatPer100g: 0.9,
    fiberPer100g: 2.0,
    dataSource: 'FAO-INFOODS / sorghum cooked estimate',
    sourceRefId: 'EST-SORGHUM-COOKED',
    preparationMethod: 'Boiled thick sorghum porridge; milk or broth tracked separately',
    uncertaintyNote: 'Estimated from dry sorghum hydration ratio.',
    dataQualityStatus: 'estimated',
    allergens: [],
    intolerances: [],
    mealSlots: ['lunch', 'dinner'],
  },
  bariis_basmati_cooked: wrapBase(COOKED_INGREDIENTS.bariis_basmati_cooked, 'reference', [], [], ['lunch', 'dinner']),
  bariis_iskukaris_est: {
    id: 'bariis_iskukaris_est',
    somaliName: 'Bariis Isku-karis (saliid yar la cabbiray)',
    englishName: 'Somali Spiced Rice (Isku-karis, oil counted separately)',
    group: 'Bariis',
    state: 'cooked',
    kcalPer100g: 135,
    proteinPer100g: 2.8,
    carbsPer100g: 28.5,
    fatPer100g: 0.6,
    fiberPer100g: 0.8,
    dataSource: 'Calculated spiced rice base (oil tracked separately)',
    sourceRefId: 'EST-ISKUKARIS-BASE',
    preparationMethod: 'Spiced tomato/onion broth rice; cooking oil logged separately',
    uncertaintyNote: 'Restaurant iskukaris often holds hidden oil/ghee.',
    dataQualityStatus: 'estimated',
    allergens: [],
    intolerances: [],
    mealSlots: ['lunch', 'dinner'],
  },
  baasto_spaghetti_cooked: wrapBase(COOKED_INGREDIENTS.baasto_spaghetti_cooked, 'reference', ['wheat_gluten'], ['gluten_sensitivity'], ['lunch', 'dinner']),
  baradho_karsan_cooked: {
    id: 'baradho_karsan_cooked',
    somaliName: 'Baradho Karsan (Boiled Potato)',
    englishName: 'White Potato, boiled without oil',
    group: 'Khudaar',
    state: 'cooked',
    kcalPer100g: 87,
    proteinPer100g: 1.9,
    carbsPer100g: 20.1,
    fatPer100g: 0.1,
    fiberPer100g: 1.8,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 170030 (Potatoes, boiled, cooked)',
    preparationMethod: 'Boiled peeled potato (oil/butter tracked separately)',
    uncertaintyNote: 'Fried potatoes contain far higher fat/calories.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: [],
    mealSlots: ['lunch', 'dinner'],
  },
  boorash_water_cooked: wrapBase(COOKED_INGREDIENTS.boorash_water_cooked, 'reference', [], [], ['breakfast']),
  // Legumes (distinct records!)
  fuul_fava_cooked: wrapBase(COOKED_INGREDIENTS.fuul_fava_cooked, 'reference', ['legumes'], ['beans_gas'], ['breakfast', 'dinner']),
  digir_cad_cowpea_cooked: {
    id: 'digir_cad_cowpea_cooked',
    somaliName: 'Digir Cad (Cowpeas Karsan)',
    englishName: 'Black-Eyed Peas / Cowpeas, boiled',
    group: 'Digir',
    state: 'cooked',
    kcalPer100g: 116,
    proteinPer100g: 7.7,
    carbsPer100g: 20.8,
    fatPer100g: 0.5,
    fiberPer100g: 6.5,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 173757 (Cowpeas, cooked, boiled)',
    preparationMethod: 'Boiled without oil',
    uncertaintyNote: 'Distinct from red kidney beans (digir cas).',
    dataQualityStatus: 'reference',
    allergens: ['legumes'],
    intolerances: ['beans_gas'],
    mealSlots: ['breakfast', 'lunch', 'dinner'],
  },
  digir_kidney_cooked: wrapBase(COOKED_INGREDIENTS.digir_kidney_cooked, 'reference', ['legumes'], ['beans_gas'], ['breakfast', 'lunch', 'dinner']),
  garow_chickpeas_cooked: {
    id: 'garow_chickpeas_cooked',
    somaliName: 'Garow / Xumus (Chickpeas Karsan)',
    englishName: 'Chickpeas / Garbanzo Beans, boiled',
    group: 'Digir',
    state: 'cooked',
    kcalPer100g: 164,
    proteinPer100g: 8.9,
    carbsPer100g: 27.4,
    fatPer100g: 2.6,
    fiberPer100g: 7.6,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 173757/173756 (Chickpeas, boiled)',
    preparationMethod: 'Boiled plain without oil',
    uncertaintyNote: 'Distinct from fava beans and cowpeas.',
    dataQualityStatus: 'reference',
    allergens: ['legumes'],
    intolerances: ['beans_gas'],
    mealSlots: ['breakfast', 'lunch', 'dinner'],
  },
  cambuulo_cooked: wrapBase(COOKED_INGREDIENTS.cambuulo_cooked, 'estimated', ['legumes'], ['beans_gas'], ['dinner']),
  misir_lentils_cooked: wrapBase(COOKED_INGREDIENTS.misir_lentils_cooked, 'reference', ['legumes'], ['beans_gas'], ['lunch', 'dinner']),
  // Dairy & Drinks (distinct records)
  caano_whole_fresh: wrapBase(COOKED_INGREDIENTS.caano_whole_fresh, 'reference', ['milk_dairy'], ['lactose'], ['breakfast', 'snack', 'drink']),
  yoogarti_plain: {
    id: 'yoogarti_plain',
    somaliName: 'Yoogarti Caadi ah (Plain Yogurt, sonkor la’aan)',
    englishName: 'Plain Whole-Milk Yogurt (unsweetened)',
    group: 'Caano',
    state: 'cooked',
    kcalPer100g: 61,
    proteinPer100g: 3.5,
    carbsPer100g: 4.7,
    fatPer100g: 3.3,
    fiberPer100g: 0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 171284 (Yogurt, plain, whole milk)',
    preparationMethod: 'Chilled unsweetened yogurt',
    uncertaintyNote: 'Flavored/sweetened cups contain extra sugar.',
    dataQualityStatus: 'reference',
    allergens: ['milk_dairy'],
    intolerances: ['lactose'],
    mealSlots: ['breakfast', 'snack'],
  },
  shaah_sade_no_sugar: {
    id: 'shaah_sade_no_sugar',
    somaliName: 'Shaah Sade / Bigays (sonkor la’aan)',
    englishName: 'Black Tea brewed (no sugar, no milk)',
    group: 'Water',
    state: 'cooked',
    kcalPer100g: 1,
    proteinPer100g: 0,
    carbsPer100g: 0.3,
    fatPer100g: 0,
    fiberPer100g: 0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 171917 (Tea, black, brewed)',
    preparationMethod: 'Brewed tea with cardamom/cloves; sugar & milk tracked separately',
    uncertaintyNote: '1 tsp sugar adds ~16 kcal; milk adds ~15–60 kcal depending on amount.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: ['caffeine'],
    mealSlots: ['breakfast', 'snack', 'drink'],
  },
  qaxwo_black_no_sugar: {
    id: 'qaxwo_black_no_sugar',
    somaliName: 'Qaxwo / Coffee Madow (sonkor la’aan)',
    englishName: 'Black Coffee brewed (no sugar, no milk)',
    group: 'Water',
    state: 'cooked',
    kcalPer100g: 2,
    proteinPer100g: 0.1,
    carbsPer100g: 0,
    fatPer100g: 0,
    fiberPer100g: 0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 171890 (Coffee, brewed)',
    preparationMethod: 'Brewed coffee; milk/sugar/spices tracked separately',
    uncertaintyNote: 'Contains caffeine; review during pregnancy/anxiety.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: ['caffeine'],
    mealSlots: ['breakfast', 'snack', 'drink'],
  },
  cappuccino_unsweetened: {
    id: 'cappuccino_unsweetened',
    somaliName: 'Cappuccino (caano & espresso, sonkor la’aan)',
    englishName: 'Cappuccino with whole milk (unsweetened)',
    group: 'Caano',
    state: 'cooked',
    kcalPer100g: 42,
    proteinPer100g: 2.2,
    carbsPer100g: 3.3,
    fatPer100g: 2.3,
    fiberPer100g: 0,
    dataSource: 'Calculated espresso + steamed whole milk',
    sourceRefId: 'EST-CAPPUCCINO',
    preparationMethod: 'Espresso + steamed whole milk (~180–240ml cup); syrups/sugar extra',
    uncertaintyNote: 'Café brands and milk fat % vary.',
    dataQualityStatus: 'estimated',
    allergens: ['milk_dairy'],
    intolerances: ['lactose', 'caffeine'],
    mealSlots: ['breakfast', 'snack', 'drink'],
  },
  // Distinct Fruits & Snacks (never generic combined fruit!)
  moos_banana: {
    id: 'moos_banana',
    somaliName: 'Moos (Banana)',
    englishName: 'Banana, fresh peeled',
    group: 'Miro',
    state: 'raw',
    kcalPer100g: 89,
    proteinPer100g: 1.1,
    carbsPer100g: 22.8,
    fatPer100g: 0.3,
    fiberPer100g: 2.6,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 173944 (Bananas, raw)',
    preparationMethod: 'Fresh raw edible flesh',
    uncertaintyNote: 'Medium banana ≈ 115–120g edible.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: ['fructose'],
    mealSlots: ['breakfast', 'lunch', 'snack', 'side'],
  },
  tufaax_apple: {
    id: 'tufaax_apple',
    somaliName: 'Tufaax (Apple)',
    englishName: 'Apple, fresh with skin',
    group: 'Miro',
    state: 'raw',
    kcalPer100g: 52,
    proteinPer100g: 0.3,
    carbsPer100g: 13.8,
    fatPer100g: 0.2,
    fiberPer100g: 2.4,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 171688 (Apples, raw)',
    preparationMethod: 'Fresh washed apple',
    uncertaintyNote: 'Medium apple ≈ 150–180g.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: ['fructose'],
    mealSlots: ['snack'],
  },
  cambe_mango: {
    id: 'cambe_mango',
    somaliName: 'Cambe (Mango)',
    englishName: 'Mango, fresh edible portion',
    group: 'Miro',
    state: 'raw',
    kcalPer100g: 60,
    proteinPer100g: 0.8,
    carbsPer100g: 15.0,
    fatPer100g: 0.4,
    fiberPer100g: 1.6,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 169910 (Mangos, raw)',
    preparationMethod: 'Fresh sliced mango',
    uncertaintyNote: 'Sweetness/variety varies seasonally.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: ['fructose'],
    mealSlots: ['snack'],
  },
  babaay_papaya: {
    id: 'babaay_papaya',
    somaliName: 'Babaay (Papaya)',
    englishName: 'Papaya, fresh edible portion',
    group: 'Miro',
    state: 'raw',
    kcalPer100g: 43,
    proteinPer100g: 0.5,
    carbsPer100g: 10.8,
    fatPer100g: 0.3,
    fiberPer100g: 1.7,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 169926 (Papayas, raw)',
    preparationMethod: 'Fresh cubed papaya',
    uncertaintyNote: 'Low energy density.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: ['fructose'],
    mealSlots: ['snack'],
  },
  timir_dates: {
    id: 'timir_dates',
    somaliName: 'Timir (Dates)',
    englishName: 'Dates, pitted',
    group: 'Miro',
    state: 'raw',
    kcalPer100g: 277,
    proteinPer100g: 1.8,
    carbsPer100g: 75.0,
    fatPer100g: 0.2,
    fiberPer100g: 6.7,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 168191 (Dates, deglet/medjool avg)',
    preparationMethod: 'Dried pitted dates (~2–3 dates ≈ 24–40g)',
    uncertaintyNote: 'High natural sugar density — weigh/count pieces.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: ['fructose'],
    mealSlots: ['breakfast', 'snack'],
  },
  laws_peanuts: {
    id: 'laws_peanuts',
    somaliName: 'Laws / Loos (Roasted Peanuts)',
    englishName: 'Peanuts, dry-roasted unsalted',
    group: 'Saliid',
    state: 'cooked',
    kcalPer100g: 587,
    proteinPer100g: 24.4,
    carbsPer100g: 21.3,
    fatPer100g: 49.7,
    fiberPer100g: 8.4,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 173806 (Peanuts, dry-roasted)',
    preparationMethod: 'Handful (~25–30g) roasted peanuts',
    uncertaintyNote: 'Energy-dense; ALWAYS exclude for peanut allergy.',
    dataQualityStatus: 'reference',
    allergens: ['peanuts', 'legumes'],
    intolerances: [],
    mealSlots: ['snack'],
  },
  buskud_plain: {
    id: 'buskud_plain',
    somaliName: 'Buskud Fudud (Plain Dry Biscuit)',
    englishName: 'Plain Sweet/Tea Biscuit (estimate)',
    group: 'Rooti',
    state: 'cooked',
    kcalPer100g: 435,
    proteinPer100g: 6.8,
    carbsPer100g: 71.0,
    fatPer100g: 13.5,
    fiberPer100g: 2.2,
    dataSource: 'Commercial biscuit average estimate',
    sourceRefId: 'EST-BUSKUD',
    preparationMethod: 'Packaged biscuit — check label for brand sugar/fat',
    uncertaintyNote: 'High variation between brands; label values take priority.',
    dataQualityStatus: 'provisional',
    allergens: ['wheat_gluten', 'milk_dairy'],
    intolerances: ['gluten_sensitivity'],
    mealSlots: ['snack'],
  },
  avocado_raw: {
    id: 'avocado_raw',
    somaliName: 'Avocado',
    englishName: 'Avocado, raw flesh',
    group: 'Khudaar',
    state: 'raw',
    kcalPer100g: 160,
    proteinPer100g: 2.0,
    carbsPer100g: 8.5,
    fatPer100g: 14.7,
    fiberPer100g: 6.7,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 171705 (Avocados, raw)',
    preparationMethod: 'Fresh sliced side',
    uncertaintyNote: 'Healthy fats but energy-dense.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: [],
    mealSlots: ['breakfast', 'lunch', 'dinner', 'side'],
  },
  khudaar_mixed_raw: wrapBase(RAW_INGREDIENTS.khudaar_mixed_raw, 'reference', [], [], ['breakfast', 'lunch', 'dinner', 'side']),
  suugo_tomato_onion_cooked: {
    ...wrapBase(COOKED_INGREDIENTS.suugo_tomato_onion_cooked, 'estimated', [], [], ['breakfast', 'lunch', 'dinner', 'side']),
    aliases: ['suugo', 'sugo', 'tomato sauce', 'salso'],
    defaultPortionGrams: 70,
    unitHintSo: '1 qaaddo weyn ≈ 30g',
    isAddon: true,
  },
  // 12 Missing Individual Somali Foods & Measurable Additions
  rooti_homemade_somali: {
    id: 'rooti_homemade_somali',
    somaliName: 'Rooti Guri lagu Sameeyey (Somali Homemade Rooti)',
    englishName: 'Homemade Somali Bread / Roll (provisional)',
    group: 'Rooti',
    state: 'cooked',
    kcalPer100g: 270,
    proteinPer100g: 8.2,
    carbsPer100g: 50.0,
    fatPer100g: 4.0,
    fiberPer100g: 2.8,
    dataSource: 'Calculated household wheat bread estimate',
    sourceRefId: 'PROV-ROOTI-HOMEMADE',
    preparationMethod: 'Home-baked wheat flour roll; oil/sugar varies by household',
    uncertaintyNote: 'Provisional — local recipe oil, milk, and sugar ratios not lab-measured.',
    dataQualityStatus: 'provisional',
    allergens: ['wheat_gluten'],
    intolerances: ['gluten_sensitivity'],
    mealSlots: ['breakfast', 'dinner', 'side'],
    aliases: ['rooti', 'muufo yar', 'homemade bread', 'bread'],
    defaultPortionGrams: 75,
    unitHintSo: '1 xabbo dhexdhexaad ≈ 75g',
    isAddon: true,
  },
  caano_lowfat: {
    id: 'caano_lowfat',
    somaliName: 'Caano Dufan Yar (Low-Fat Milk)',
    englishName: 'Low-Fat Cow Milk, 1–2% (estimate)',
    group: 'Caano',
    state: 'cooked',
    kcalPer100g: 48,
    proteinPer100g: 3.4,
    carbsPer100g: 4.8,
    fatPer100g: 1.5,
    fiberPer100g: 0,
    dataSource: 'General dairy reference estimate (local fat % unverified)',
    sourceRefId: 'EST-CAANO-LOWFAT',
    preparationMethod: 'Fluid milk measured separately for tea, coffee, or oats',
    uncertaintyNote: 'Estimated value; commercial milk fat percentage varies (1% vs 2%).',
    dataQualityStatus: 'estimated',
    allergens: ['milk_dairy'],
    intolerances: ['lactose'],
    mealSlots: ['breakfast', 'snack', 'drink', 'side'],
    aliases: ['caano', 'milk', 'low fat milk', 'caano khafiif'],
    defaultPortionGrams: 100,
    unitHintSo: '½ koob ≈ 100ml',
    isAddon: true,
  },
  caano_geel_fresh: {
    id: 'caano_geel_fresh',
    somaliName: 'Caano Geel (Fresh Camel Milk)',
    englishName: 'Fresh Camel Milk (provisional)',
    group: 'Caano',
    state: 'raw',
    kcalPer100g: 62,
    proteinPer100g: 3.3,
    carbsPer100g: 4.5,
    fatPer100g: 3.4,
    fiberPer100g: 0,
    dataSource: 'Regional East African literature average',
    sourceRefId: 'PROV-CAANO-GEEL',
    preparationMethod: 'Chilled/fresh camel milk measured separately',
    uncertaintyNote: 'Provisional — camel milk fat/protein varies strongly by season and grazing.',
    dataQualityStatus: 'provisional',
    allergens: ['milk_dairy'],
    intolerances: ['lactose'],
    mealSlots: ['breakfast', 'snack', 'drink', 'side'],
    aliases: ['caano geel', 'camel milk', 'dhaay', 'milk'],
    defaultPortionGrams: 200,
    unitHintSo: '1 koob ≈ 200ml',
    isAddon: true,
  },
  sonkor_white: {
    id: 'sonkor_white',
    somaliName: 'Sonkor Cad (Sugar)',
    englishName: 'White Granulated Sugar',
    group: 'Saliid',
    state: 'raw',
    kcalPer100g: 387,
    proteinPer100g: 0,
    carbsPer100g: 100,
    fatPer100g: 0,
    fiberPer100g: 0,
    dataSource: 'Standard sucrose reference',
    sourceRefId: 'REF-SUGAR-SUCROSE',
    preparationMethod: 'Measured separately for tea, coffee, or porridge (1 tsp ≈ 4g)',
    uncertaintyNote: 'Keep added sugars measured separately from drinks and oats.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: [],
    mealSlots: ['breakfast', 'drink', 'side'],
    aliases: ['sonkor', 'sugar', 'macmacaan'],
    defaultPortionGrams: 4,
    unitHintSo: '1 qaaddo yar (tsp) ≈ 4g (~15 kcal)',
    isAddon: true,
  },
  malab_honey: {
    id: 'malab_honey',
    somaliName: 'Malab (Honey)',
    englishName: 'Pure Honey',
    group: 'Saliid',
    state: 'raw',
    kcalPer100g: 304,
    proteinPer100g: 0.3,
    carbsPer100g: 82.4,
    fatPer100g: 0,
    fiberPer100g: 0.2,
    dataSource: 'Standard honey composition reference',
    sourceRefId: 'REF-HONEY-STD',
    preparationMethod: 'Measured separately for oats, tea, or snacks (1 tsp ≈ 7g)',
    uncertaintyNote: 'Natural sugar source; still counts toward daily energy/carbs.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: ['fructose'],
    mealSlots: ['breakfast', 'snack', 'drink', 'side'],
    aliases: ['malab', 'honey'],
    defaultPortionGrams: 7,
    unitHintSo: '1 qaaddo yar (tsp) ≈ 7g (~21 kcal)',
    isAddon: true,
  },
  bariis_suugo_est: {
    id: 'bariis_suugo_est',
    somaliName: 'Bariis Suugo / Yaanyo (Tomato Rice)',
    englishName: 'Tomato / Sugo Rice, cooked (estimate)',
    group: 'Bariis',
    state: 'cooked',
    kcalPer100g: 132,
    proteinPer100g: 2.7,
    carbsPer100g: 28.0,
    fatPer100g: 0.6,
    fiberPer100g: 0.9,
    dataSource: 'Calculated rice + tomato sauce base (oil tracked separately)',
    sourceRefId: 'EST-BARIIS-SUUGO',
    preparationMethod: 'Boiled rice folded into light tomato-onion sauce; oil tracked separately',
    uncertaintyNote: 'Estimated value; cooking oil in restaurant suugo raises calories significantly.',
    dataQualityStatus: 'estimated',
    allergens: [],
    intolerances: [],
    mealSlots: ['lunch', 'dinner'],
    aliases: ['bariis suugo', 'tomato rice', 'sugo rice', 'bariis yaanyo', 'rice'],
    defaultPortionGrams: 200,
    unitHintSo: '1 koob karsan ≈ 160–180g',
  },
  bariis_surbiyaan_est: {
    id: 'bariis_surbiyaan_est',
    somaliName: 'Bariis Surbiyaan / Zurbian (spiced rice base)',
    englishName: 'Spiced Surbiyaan / Zurbian Rice Base (provisional)',
    group: 'Bariis',
    state: 'cooked',
    kcalPer100g: 148,
    proteinPer100g: 3.1,
    carbsPer100g: 29.0,
    fatPer100g: 1.8,
    fiberPer100g: 1.0,
    dataSource: 'Calculated spiced rice estimate (meat & extra oil tracked separately)',
    sourceRefId: 'PROV-SURBIYAAN',
    preparationMethod: 'Aromatic spiced rice cooked with broth; extra ghee/oil must be logged separately',
    uncertaintyNote: 'Provisional — restaurant surbiyaan often includes hidden ghee, yogurt, and fried onions.',
    dataQualityStatus: 'provisional',
    allergens: [],
    intolerances: [],
    mealSlots: ['lunch', 'dinner'],
    aliases: ['surbiyaan', 'zurbian', 'biryani', 'bariis surbiyaan', 'rice'],
    defaultPortionGrams: 200,
    unitHintSo: '1 koob karsan ≈ 170g',
  },
  baasto_makarooni_cooked: {
    id: 'baasto_makarooni_cooked',
    somaliName: 'Makarooni Karsan (Cooked Macaroni)',
    englishName: 'Macaroni Pasta, cooked',
    group: 'Baasto',
    state: 'cooked',
    kcalPer100g: 158,
    proteinPer100g: 5.8,
    carbsPer100g: 30.9,
    fatPer100g: 0.9,
    fiberPer100g: 1.8,
    dataSource: 'Standard cooked wheat pasta reference',
    sourceRefId: 'REF-PASTA-MAKAROONI',
    preparationMethod: 'Boiled wheat macaroni without sauce or oil',
    uncertaintyNote: 'Sauce (suugo) and cooking oil must be measured separately.',
    dataQualityStatus: 'reference',
    allergens: ['wheat_gluten'],
    intolerances: ['gluten_sensitivity'],
    mealSlots: ['lunch', 'dinner'],
    aliases: ['makarooni', 'macaroni', 'baasto', 'pasta'],
    defaultPortionGrams: 180,
    unitHintSo: '1 koob karsan ≈ 140g',
  },
  coffee_brewed_plain: {
    id: 'coffee_brewed_plain',
    somaliName: 'Coffee Caadi ah (Brewed Coffee, sonkor & caano la’aan)',
    englishName: 'Brewed Filter Coffee, plain (unsweetened)',
    group: 'Water',
    state: 'cooked',
    kcalPer100g: 2,
    proteinPer100g: 0.1,
    carbsPer100g: 0,
    fatPer100g: 0,
    fiberPer100g: 0,
    dataSource: 'Standard brewed coffee reference',
    sourceRefId: 'REF-COFFEE-PLAIN',
    preparationMethod: 'Plain brewed coffee; milk and sugar tracked separately',
    uncertaintyNote: 'Distinct searchable item alongside Somali qaxwo; contains caffeine.',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: ['caffeine'],
    mealSlots: ['breakfast', 'snack', 'drink'],
    aliases: ['coffee', 'kafee', 'espresso', 'americano', 'bun'],
    defaultPortionGrams: 200,
    unitHintSo: '1 koob ≈ 200ml',
  },
  basbaas_green_chili: {
    id: 'basbaas_green_chili',
    somaliName: 'Basbaas / Shigni (Green Chili / Hot Sauce)',
    englishName: 'Green Chili / Light Hot Sauce (estimate)',
    group: 'Khudaar',
    state: 'raw',
    kcalPer100g: 40,
    proteinPer100g: 1.9,
    carbsPer100g: 8.8,
    fatPer100g: 0.4,
    fiberPer100g: 1.5,
    dataSource: 'General fresh chili pepper estimate',
    sourceRefId: 'EST-BASBAAS',
    preparationMethod: 'Fresh chopped chili or blended tomato-chili relish without oil',
    uncertaintyNote: 'Estimated value; commercial hot sauces may add oil or salt.',
    dataQualityStatus: 'estimated',
    allergens: [],
    intolerances: ['spicy_foods'],
    mealSlots: ['lunch', 'dinner', 'side'],
    aliases: ['basbaas', 'chili', 'shigni', 'hot sauce', 'kulul'],
    defaultPortionGrams: 15,
    unitHintSo: '1 qaaddo weyn ≈ 15g',
    isAddon: true,
  },
  liin_dhanaan_raw: {
    id: 'liin_dhanaan_raw',
    somaliName: 'Liin Dhanaan (Lemon Wedge / Juice)',
    englishName: 'Fresh Lemon Juice / Wedge',
    group: 'Miro',
    state: 'raw',
    kcalPer100g: 22,
    proteinPer100g: 0.4,
    carbsPer100g: 6.9,
    fatPer100g: 0.2,
    fiberPer100g: 0.3,
    dataSource: 'Standard citrus juice reference',
    sourceRefId: 'REF-LEMON-JUICE',
    preparationMethod: 'Squeezed fresh over rice, fish, beans, or salad',
    uncertaintyNote: 'Negligible calories per wedge (~10–15g).',
    dataQualityStatus: 'reference',
    allergens: [],
    intolerances: [],
    mealSlots: ['breakfast', 'lunch', 'dinner', 'drink', 'side'],
    aliases: ['liin', 'liin dhanaan', 'lemon', 'lime'],
    defaultPortionGrams: 15,
    unitHintSo: '½ liin la tuujiyey ≈ 15g',
    isAddon: true,
  },
  maraq_light_broth: {
    id: 'maraq_light_broth',
    somaliName: 'Maraq Khafiif ah (Light Broth / Soup Base)',
    englishName: 'Light Meat/Vegetable Broth, skimmed (provisional)',
    group: 'Khudaar',
    state: 'cooked',
    kcalPer100g: 22,
    proteinPer100g: 2.0,
    carbsPer100g: 1.5,
    fatPer100g: 0.8,
    fiberPer100g: 0.3,
    dataSource: 'Calculated skimmed soup/broth estimate',
    sourceRefId: 'PROV-MARAQ-LIGHT',
    preparationMethod: 'Lightly seasoned broth with visible fat skimmed',
    uncertaintyNote: 'Provisional — broth fat content varies sharply if bones/ghee are included.',
    dataQualityStatus: 'provisional',
    allergens: [],
    intolerances: [],
    mealSlots: ['lunch', 'dinner', 'side'],
    aliases: ['maraq', 'broth', 'soup', 'fuud'],
    defaultPortionGrams: 200,
    unitHintSo: '1 baaquli yar ≈ 200ml',
    isAddon: true,
  },
};

export interface DomainRecipeItem {
  id: string;
  somaliName: string;
  englishName?: string;
  slot: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  heavy?: boolean;
  dinnerWeight?: 'light' | 'heavy';
  searchTags?: string[];
  addonsAllowed?: boolean;
  starterNote?: string;
  ingredients: Array<{ foodId: string; grams: number; isOil?: boolean }>;
  cookingMethod: string;
  oilNote: string;
  cookedWeightMeasured: false;
  dataQualityStatus: DataQualityStatus;
}

export const DOMAIN_RECIPES: Record<string, DomainRecipeItem> = {
  // Breakfast
  canjeero_whole_wheat_ukun: {
    id: 'canjeero_whole_wheat_ukun',
    somaliName: 'Canjeero Qamadi Dhan (bilaa saliid birta) + Ukun & Suugo',
    englishName: 'Whole-Wheat Canjeero with Boiled Eggs & Sauce',
    slot: 'breakfast',
    searchTags: ['canjeero', 'whole wheat', 'qamadi dhan', 'ukun', 'egg', 'suugo'],
    addonsAllowed: true,
    starterNote: 'Khamiir galley & biyo kaliya (bur qamadi ma ku jiro; 0g saliid birta ilaa aad adigu ku darto).',
    ingredients: [
      { foodId: 'whole_wheat_flour_raw', grams: 55 },
      { foodId: 'ground_maize_raw', grams: 10 },
      { foodId: 'ukun_boiled_cooked', grams: 100 },
      { foodId: 'suugo_tomato_onion_cooked', grams: 60 },
      { foodId: 'saliid_cooking_raw', grams: 4.5, isOil: true },
    ],
    cookingMethod: '0g saliid birta canjeerada; khamiir galley & biyo (bur qamadi ma ku jiro).',
    oilNote: '4.5g saliid oo suugada lagu kariyey.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'provisional',
  },
  hilib_geel_rooti: {
    id: 'hilib_geel_rooti',
    somaliName: 'Hilib Geel (baruur yar) + Rooti & Khudaar',
    slot: 'breakfast',
    ingredients: [
      { foodId: 'hilib_geel_cooked', grams: 120 },
      { foodId: 'rooti_wheat_cooked', grams: 80 },
      { foodId: 'khudaar_mixed_raw', grams: 100 },
      { foodId: 'saliid_cooking_raw', grams: 5, isOil: true },
    ],
    cookingMethod: 'Hilib geel karsan/suqaar fudud oo saliid yar leh.',
    oilNote: '5g saliid oo karinta lagu cabbiray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  beer_ari_rooti: {
    id: 'beer_ari_rooti',
    somaliName: 'Beer Ari Karsan + Rooti & Basal/Yaanyo',
    slot: 'breakfast',
    ingredients: [
      { foodId: 'beer_ari_cooked', grams: 120 },
      { foodId: 'rooti_wheat_cooked', grams: 80 },
      { foodId: 'khudaar_mixed_raw', grams: 90 },
      { foodId: 'saliid_cooking_raw', grams: 5, isOil: true },
    ],
    cookingMethod: 'Beer ari oo la kariyey laguna daray basal iyo yaanyo.',
    oilNote: '5g saliid oo gooni loo cabbiray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'provisional',
  },
  fuul_digir_cad: {
    id: 'fuul_digir_cad',
    somaliName: 'Digir Cad (Cowpeas) + Saliid Macsaro & Rooti',
    slot: 'breakfast',
    ingredients: [
      { foodId: 'digir_cad_cowpea_cooked', grams: 180 },
      { foodId: 'rooti_wheat_cooked', grams: 75 },
      { foodId: 'khudaar_mixed_raw', grams: 100 },
      { foodId: 'saliid_macsaro', grams: 7, isOil: true },
    ],
    cookingMethod: 'Digir cad karsan oo saliid macsaro lagu dhibciyay.',
    oilNote: '7g saliid macsaro oo gooni loo cabbiray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  garow_rooti: {
    id: 'garow_rooti',
    somaliName: 'Garow / Chickpeas Karsan + Khudaar',
    slot: 'breakfast',
    ingredients: [
      { foodId: 'garow_chickpeas_cooked', grams: 180 },
      { foodId: 'khudaar_mixed_raw', grams: 120 },
      { foodId: 'saliid_cooking_raw', grams: 5, isOil: true },
    ],
    cookingMethod: 'Garow karsan oo liin iyo yaanyo lagu daray.',
    oilNote: '5g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  // Lunch — fixes legacy mismatched recipes!
  potato_chicken: {
    id: 'potato_chicken',
    somaliName: 'Baradho Karsan, Digaag Duban & Khudaar',
    slot: 'lunch',
    heavy: false,
    ingredients: [
      { foodId: 'baradho_karsan_cooked', grams: 220 },
      { foodId: 'digaag_skinless_cooked', grams: 150 },
      { foodId: 'khudaar_mixed_raw', grams: 130 },
      { foodId: 'saliid_cooking_raw', grams: 6, isOil: true },
    ],
    cookingMethod: 'Baradho la kariyey + digaag maqaar la’aan duban (NOT kalluun/digir!).',
    oilNote: '6g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  qamadi_camel: {
    id: 'qamadi_camel',
    somaliName: 'Qamadi Jajaban (Bulgur), Hilib Geel & Khudaar',
    slot: 'lunch',
    heavy: true,
    ingredients: [
      { foodId: 'qamadi_bulgur_cooked', grams: 230 },
      { foodId: 'hilib_geel_cooked', grams: 140 },
      { foodId: 'suugo_tomato_onion_cooked', grams: 70 },
      { foodId: 'khudaar_mixed_raw', grams: 120 },
      { foodId: 'saliid_cooking_raw', grams: 6, isOil: true },
    ],
    cookingMethod: 'Qamadi jajaban/bulgur karsan + hilib geel (NOT cambuulo/beans!).',
    oilNote: '6g saliid suugada lagu daray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  soor_maize_goat: {
    id: 'soor_maize_goat',
    somaliName: 'Soor Galley + Maraq & Hilib Ari',
    slot: 'lunch',
    heavy: true,
    ingredients: [
      { foodId: 'soor_maize_cooked', grams: 260 },
      { foodId: 'hilib_ari_cooked', grams: 140 },
      { foodId: 'suugo_tomato_onion_cooked', grams: 80 },
      { foodId: 'saliid_cooking_raw', grams: 5, isOil: true },
    ],
    cookingMethod: 'Soor galley biyo lagu kariyey + hilib ari & maraq khafiif ah.',
    oilNote: '5g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  soor_sorghum_milk: {
    id: 'soor_sorghum_milk',
    somaliName: 'Soor Masaggo + Caano Fresh',
    slot: 'lunch',
    heavy: false,
    ingredients: [
      { foodId: 'soor_sorghum_cooked', grams: 240 },
      { foodId: 'caano_whole_fresh', grams: 220 },
    ],
    cookingMethod: 'Soor masaggo karsan oo caano lagu daray.',
    oilNote: '0g saliid lagu daray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  federation_digaag: {
    id: 'federation_digaag',
    somaliName: 'Federation (Bariis & Baasto) + Digaag Duban & Khudaar',
    slot: 'lunch',
    heavy: true,
    ingredients: [
      { foodId: 'bariis_basmati_cooked', grams: 100 },
      { foodId: 'baasto_spaghetti_cooked', grams: 100 },
      { foodId: 'digaag_skinless_cooked', grams: 140 },
      { foodId: 'suugo_tomato_onion_cooked', grams: 70 },
      { foodId: 'khudaar_mixed_raw', grams: 120 },
      { foodId: 'saliid_cooking_raw', grams: 7, isOil: true },
    ],
    cookingMethod: 'Isku-dar bariis iyo baasto karsan + digaag duban.',
    oilNote: '7g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  iskukaris_tuna: {
    id: 'iskukaris_tuna',
    somaliName: 'Bariis Isku-karis + Kalluun Tuna Duban & Moos',
    slot: 'lunch',
    heavy: true,
    ingredients: [
      { foodId: 'bariis_iskukaris_est', grams: 200 },
      { foodId: 'kalluun_tuna_cooked', grams: 150 },
      { foodId: 'moos_banana', grams: 60 },
      { foodId: 'khudaar_mixed_raw', grams: 110 },
      { foodId: 'saliid_cooking_raw', grams: 7, isOil: true },
    ],
    cookingMethod: 'Bariis xawaash leh + kalluun tuna duban + nus moos ah.',
    oilNote: '7g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  muufo_maraq_beef: {
    id: 'muufo_maraq_beef',
    somaliName: 'Muufo + Maraq Hilib Lo’ & Khudaar',
    slot: 'dinner',
    heavy: true,
    ingredients: [
      { foodId: 'muufo_cooked', grams: 110 },
      { foodId: 'hilib_lo_cooked', grams: 120 },
      { foodId: 'suugo_tomato_onion_cooked', grams: 100 },
      { foodId: 'khudaar_mixed_raw', grams: 110 },
      { foodId: 'saliid_cooking_raw', grams: 6, isOil: true },
    ],
    cookingMethod: 'Muufo duban oo maraq iyo hilib lo’ baruur yar lagu daray.',
    oilNote: '6g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'provisional',
  },
  // Snacks (distinct options)
  snack_moos_yoogarti: {
    id: 'snack_moos_yoogarti',
    somaliName: 'Moos & Yoogarti Caadi ah',
    slot: 'snack',
    ingredients: [
      { foodId: 'moos_banana', grams: 100 },
      { foodId: 'yoogarti_plain', grams: 150 },
    ],
    cookingMethod: 'Snack fudud oo sonkor lagu darin.',
    oilNote: '0g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  snack_tufaax_laws: {
    id: 'snack_tufaax_laws',
    somaliName: 'Tufaax & Laws (Roasted Peanuts)',
    slot: 'snack',
    ingredients: [
      { foodId: 'tufaax_apple', grams: 150 },
      { foodId: 'laws_peanuts', grams: 25 },
    ],
    cookingMethod: 'Snack qallalan oo energy & fiber leh.',
    oilNote: '0g saliid lagu daray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  snack_timir_caano: {
    id: 'snack_timir_caano',
    somaliName: 'Timir (3 xabbo) & Koob Caano ah',
    englishName: 'Dates (3 pcs) & Whole Milk',
    slot: 'snack',
    searchTags: ['timir', 'dates', 'caano', 'milk'],
    ingredients: [
      { foodId: 'timir_dates', grams: 24 },
      { foodId: 'caano_whole_fresh', grams: 200 },
    ],
    cookingMethod: 'Cunto fudud oo dhaqameed.',
    oilNote: '0g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  // Additional Breakfast Composite Recipes
  canjeero_white_wheat_ukun: {
    id: 'canjeero_white_wheat_ukun',
    somaliName: 'Canjeero Bur Cad (Refined) + Ukun & Suugo',
    englishName: 'White-Flour Canjeero with Eggs & Tomato Sauce',
    slot: 'breakfast',
    searchTags: ['canjeero', 'white flour', 'bur cad', 'ukun', 'egg', 'suugo'],
    addonsAllowed: true,
    starterNote: 'Khamiir galley & biyo kaliya (bur qamadi ma ku jiro; 0g saliid birta ilaa aad adigu ku darto).',
    ingredients: [
      { foodId: 'white_wheat_flour_raw', grams: 55 },
      { foodId: 'ground_maize_raw', grams: 10 },
      { foodId: 'ukun_boiled_cooked', grams: 100 },
      { foodId: 'suugo_tomato_onion_cooked', grams: 60 },
      { foodId: 'saliid_cooking_raw', grams: 4.5, isOil: true },
    ],
    cookingMethod: '0g saliid birta canjeerada; khamiir galley & biyo (dry solids counted once).',
    oilNote: '4.5g saliid oo suugada lagu kariyey.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'provisional',
  },
  canjeero_mixed_wheat_ukun: {
    id: 'canjeero_mixed_wheat_ukun',
    somaliName: 'Canjeero Isku-dhaf (Qamadi Dhan & Bur Cad) + Ukun',
    englishName: 'Mixed-Flour Canjeero with Boiled Eggs & Sauce',
    slot: 'breakfast',
    searchTags: ['canjeero', 'mixed flour', 'isku dhaf', 'ukun', 'egg'],
    addonsAllowed: true,
    starterNote: 'Khamiir galley & biyo kaliya (bur qamadi ma ku jiro; 0g saliid birta ilaa aad ku darto).',
    ingredients: [
      { foodId: 'whole_wheat_flour_raw', grams: 28 },
      { foodId: 'white_wheat_flour_raw', grams: 27 },
      { foodId: 'ground_maize_raw', grams: 10 },
      { foodId: 'ukun_boiled_cooked', grams: 100 },
      { foodId: 'suugo_tomato_onion_cooked', grams: 60 },
      { foodId: 'saliid_cooking_raw', grams: 4.5, isOil: true },
    ],
    cookingMethod: '0g saliid birta; bur isku-dhaf ah + khamiir galley & biyo.',
    oilNote: '4.5g saliid suugada lagu daray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'provisional',
  },
  beer_geel_rooti: {
    id: 'beer_geel_rooti',
    somaliName: 'Beer Geel Karsan + Rooti & Khudaar',
    englishName: 'Camel Liver with Whole-Wheat Rooti & Vegetables',
    slot: 'breakfast',
    searchTags: ['beer geel', 'camel liver', 'rooti', 'bread'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'beer_geel_cooked', grams: 120 },
      { foodId: 'rooti_wheat_cooked', grams: 80 },
      { foodId: 'khudaar_mixed_raw', grams: 90 },
      { foodId: 'saliid_cooking_raw', grams: 5, isOil: true },
    ],
    cookingMethod: 'Beer geel oo karsan/suqaar fudud ah.',
    oilNote: '5g saliid oo gooni loo cabbiray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'provisional',
  },
  beer_lo_rooti: {
    id: 'beer_lo_rooti',
    somaliName: 'Beer Lo’ Karsan + Rooti & Khudaar',
    englishName: 'Beef Liver with Whole-Wheat Rooti & Vegetables',
    slot: 'breakfast',
    searchTags: ['beer lo', 'beef liver', 'rooti', 'bread'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'beer_lo_cooked', grams: 120 },
      { foodId: 'rooti_wheat_cooked', grams: 80 },
      { foodId: 'khudaar_mixed_raw', grams: 90 },
      { foodId: 'saliid_cooking_raw', grams: 5, isOil: true },
    ],
    cookingMethod: 'Beer lo’ oo la kariyey laguna daray basal iyo yaanyo.',
    oilNote: '5g saliid oo gooni loo cabbiray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  fuul_fava_rooti: {
    id: 'fuul_fava_rooti',
    somaliName: 'Fuul (Fava Beans) + Saliid Macsaro & Rooti',
    englishName: 'Fava Beans (Fuul) with Sesame Oil & Rooti',
    slot: 'breakfast',
    searchTags: ['fuul', 'fava beans', 'beans', 'rooti', 'macsaro'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'fuul_fava_cooked', grams: 180 },
      { foodId: 'rooti_wheat_cooked', grams: 75 },
      { foodId: 'khudaar_mixed_raw', grams: 100 },
      { foodId: 'saliid_macsaro', grams: 7, isOil: true },
    ],
    cookingMethod: 'Fuul karsan (distinct from digir cad, digir cas & garow).',
    oilNote: '7g saliid macsaro oo gooni loo cabbiray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  digir_kidney_rooti: {
    id: 'digir_kidney_rooti',
    somaliName: 'Digir Cas (Kidney Beans) + Rooti & Khudaar',
    englishName: 'Red Kidney Beans with Whole-Wheat Rooti & Vegetables',
    slot: 'breakfast',
    searchTags: ['digir cas', 'kidney beans', 'digir', 'beans', 'rooti'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'digir_kidney_cooked', grams: 180 },
      { foodId: 'rooti_wheat_cooked', grams: 75 },
      { foodId: 'khudaar_mixed_raw', grams: 100 },
      { foodId: 'saliid_cooking_raw', grams: 5, isOil: true },
    ],
    cookingMethod: 'Digir cas karsan (distinct from fuul, digir cad & garow).',
    oilNote: '5g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  rooti_homemade_egg: {
    id: 'rooti_homemade_egg',
    somaliName: 'Rooti Guri (Homemade) + Ukun & Khudaar',
    englishName: 'Homemade Somali Rooti with Eggs & Vegetables',
    slot: 'breakfast',
    searchTags: ['rooti', 'homemade rooti', 'ukun', 'egg', 'bread'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'rooti_homemade_somali', grams: 80 },
      { foodId: 'ukun_boiled_cooked', grams: 100 },
      { foodId: 'khudaar_mixed_raw', grams: 90 },
      { foodId: 'saliid_cooking_raw', grams: 4, isOil: true },
    ],
    cookingMethod: 'Rooti guri lagu dubay + ukun karsan.',
    oilNote: '4g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'provisional',
  },
  boorash_moos: {
    id: 'boorash_moos',
    somaliName: 'Boorash (Oats) + Caano & Moos',
    englishName: 'Oatmeal Porridge with Milk & Banana',
    slot: 'breakfast',
    searchTags: ['boorash', 'oats', 'porridge', 'moos', 'banana', 'caano', 'milk'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'boorash_water_cooked', grams: 220 },
      { foodId: 'caano_whole_fresh', grams: 150 },
      { foodId: 'moos_banana', grams: 90 },
    ],
    cookingMethod: 'Boorash biyo lagu kariyey + caano & moos (sonkor/malab gooni u cabbir).',
    oilNote: '0g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  boorash_miro: {
    id: 'boorash_miro',
    somaliName: 'Boorash (Oats) + Caano & Tufaax / Timir',
    englishName: 'Oatmeal Porridge with Milk, Apple & Dates',
    slot: 'breakfast',
    searchTags: ['boorash', 'oats', 'porridge', 'miro', 'fruit', 'tufaax', 'timir'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'boorash_water_cooked', grams: 220 },
      { foodId: 'caano_whole_fresh', grams: 150 },
      { foodId: 'tufaax_apple', grams: 80 },
      { foodId: 'timir_dates', grams: 16 },
    ],
    cookingMethod: 'Boorash karsan + caano & miro (sonkor/malab gooni u cabbir).',
    oilNote: '0g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  // Additional Lunch Composite Recipes
  bariis_suugo_protein: {
    id: 'bariis_suugo_protein',
    somaliName: 'Bariis Suugo (Yaanyo) + Digaag Duban & Khudaar',
    englishName: 'Tomato/Sugo Rice with Grilled Chicken & Salad',
    slot: 'lunch',
    heavy: true,
    searchTags: ['bariis suugo', 'tomato rice', 'sugo', 'digaag', 'chicken', 'rice'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'bariis_suugo_est', grams: 210 },
      { foodId: 'digaag_skinless_cooked', grams: 140 },
      { foodId: 'khudaar_mixed_raw', grams: 120 },
      { foodId: 'saliid_cooking_raw', grams: 6, isOil: true },
    ],
    cookingMethod: 'Bariis suugo yaanyo + digaag maqaar la’aan duban.',
    oilNote: '6g saliid oo gooni loo cabbiray.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  bariis_surbiyaan_meat: {
    id: 'bariis_surbiyaan_meat',
    somaliName: 'Bariis Surbiyaan / Zurbian + Hilib Ari & Khudaar',
    englishName: 'Spiced Surbiyaan Rice with Goat Meat & Salad',
    slot: 'lunch',
    heavy: true,
    searchTags: ['surbiyaan', 'zurbian', 'bariis', 'rice', 'hilib ari', 'goat'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'bariis_surbiyaan_est', grams: 210 },
      { foodId: 'hilib_ari_cooked', grams: 140 },
      { foodId: 'khudaar_mixed_raw', grams: 110 },
      { foodId: 'saliid_cooking_raw', grams: 7, isOil: true },
    ],
    cookingMethod: 'Bariis surbiyaan xawaash leh + hilib ari baruur yar.',
    oilNote: '7g saliid; subagga maqaayadaha gooni u xisaabi.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'provisional',
  },
  baasto_suugo_protein: {
    id: 'baasto_suugo_protein',
    somaliName: 'Baasto Spaghetti + Suugo & Hilib Lo’ / Digaag',
    englishName: 'Spaghetti Pasta with Tomato Sauce & Lean Beef',
    slot: 'lunch',
    heavy: true,
    searchTags: ['baasto', 'spaghetti', 'pasta', 'suugo', 'hilib', 'beef'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'baasto_spaghetti_cooked', grams: 200 },
      { foodId: 'hilib_lo_cooked', grams: 130 },
      { foodId: 'suugo_tomato_onion_cooked', grams: 90 },
      { foodId: 'khudaar_mixed_raw', grams: 100 },
      { foodId: 'saliid_cooking_raw', grams: 6, isOil: true },
    ],
    cookingMethod: 'Baasto karsan + suugo yaanyo & hilib baruur yar.',
    oilNote: '6g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  baasto_makarooni_meat: {
    id: 'baasto_makarooni_meat',
    somaliName: 'Makarooni + Suugo & Digaag / Hilib',
    englishName: 'Macaroni with Tomato Sauce & Grilled Chicken',
    slot: 'lunch',
    heavy: true,
    searchTags: ['makarooni', 'macaroni', 'baasto', 'pasta', 'suugo', 'digaag'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'baasto_makarooni_cooked', grams: 200 },
      { foodId: 'digaag_skinless_cooked', grams: 140 },
      { foodId: 'suugo_tomato_onion_cooked', grams: 80 },
      { foodId: 'khudaar_mixed_raw', grams: 100 },
      { foodId: 'saliid_cooking_raw', grams: 6, isOil: true },
    ],
    cookingMethod: 'Makarooni karsan + digaag duban & suugo.',
    oilNote: '6g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  sabaayad_suqaar: {
    id: 'sabaayad_suqaar',
    somaliName: 'Sabaayad / Kimis + Suqaar Hilib Lo’ & Khudaar',
    englishName: 'Somali Flatbread (Sabaayad) with Beef Suqaar',
    slot: 'lunch',
    heavy: true,
    searchTags: ['sabaayad', 'kimis', 'chapati', 'suqaar', 'hilib'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'sabaayad_cooked', grams: 120 },
      { foodId: 'hilib_lo_cooked', grams: 130 },
      { foodId: 'khudaar_mixed_raw', grams: 110 },
      { foodId: 'saliid_cooking_raw', grams: 5, isOil: true },
    ],
    cookingMethod: 'Sabaayad la cabbiray + suqaar hilib & khudaar.',
    oilNote: '5g saliid suqaarka (sabaayadda saliiddeeda qiyaasta ku jirta).',
    cookedWeightMeasured: false,
    dataQualityStatus: 'provisional',
  },
  suqaar_khudaar_est: {
    id: 'suqaar_khudaar_est',
    somaliName: 'Suqaar Hilib Geel + Baradho & Khudaar',
    englishName: 'Camel Meat Suqaar with Boiled Potato & Vegetables',
    slot: 'lunch',
    heavy: false,
    searchTags: ['suqaar', 'hilib geel', 'camel', 'baradho', 'potato', 'khudaar'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'hilib_geel_cooked', grams: 140 },
      { foodId: 'baradho_karsan_cooked', grams: 160 },
      { foodId: 'khudaar_mixed_raw', grams: 140 },
      { foodId: 'saliid_cooking_raw', grams: 6, isOil: true },
    ],
    cookingMethod: 'Suqaar hilib geel & khudaar oo saliid la cabbiray.',
    oilNote: '6g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  // Dinner — Light Options
  dinner_milk_egg: {
    id: 'dinner_milk_egg',
    somaliName: 'Caano & Ukun Karsan (Casho Fudud)',
    englishName: 'Light Dinner: Warm Milk & Boiled Eggs',
    slot: 'dinner',
    heavy: false,
    dinnerWeight: 'light',
    searchTags: ['caano', 'milk', 'ukun', 'egg', 'light dinner', 'casho fudud'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'caano_whole_fresh', grams: 220 },
      { foodId: 'ukun_boiled_cooked', grams: 100 },
    ],
    cookingMethod: 'Casho aad u fudud oo borotiin leh.',
    oilNote: '0g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  dinner_protein_veg: {
    id: 'dinner_protein_veg',
    somaliName: 'Digaag Duban & Khudaar / Saladh (Casho Fudud)',
    englishName: 'Light Dinner: Grilled Chicken & Salad',
    slot: 'dinner',
    heavy: false,
    dinnerWeight: 'light',
    searchTags: ['digaag', 'chicken', 'khudaar', 'saladh', 'salad', 'light dinner', 'casho fudud'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'digaag_skinless_cooked', grams: 140 },
      { foodId: 'khudaar_mixed_raw', grams: 180 },
      { foodId: 'saliid_cooking_raw', grams: 5, isOil: true },
    ],
    cookingMethod: 'Digaag duban + saladh & khudaar cusub.',
    oilNote: '5g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  dinner_bread_protein_veg: {
    id: 'dinner_bread_protein_veg',
    somaliName: 'Rooti Yar + Ukun / Digaag & Khudaar (Casho Fudud)',
    englishName: 'Light Dinner: Small Rooti, Boiled Eggs & Vegetables',
    slot: 'dinner',
    heavy: false,
    dinnerWeight: 'light',
    searchTags: ['rooti', 'bread', 'ukun', 'egg', 'khudaar', 'light dinner', 'casho fudud'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'rooti_wheat_cooked', grams: 55 },
      { foodId: 'ukun_boiled_cooked', grams: 100 },
      { foodId: 'khudaar_mixed_raw', grams: 130 },
    ],
    cookingMethod: 'Casho khafiif ah oo degdeg loo diyaariyo.',
    oilNote: '0g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  dinner_light_soup: {
    id: 'dinner_light_soup',
    somaliName: 'Maraq Khafiif ah + Hilib / Digaag & Khudaar (Casho Fudud)',
    englishName: 'Light Dinner: Skimmed Broth with Chicken & Vegetables',
    slot: 'dinner',
    heavy: false,
    dinnerWeight: 'light',
    searchTags: ['maraq', 'soup', 'broth', 'digaag', 'khudaar', 'light dinner'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'maraq_light_broth', grams: 250 },
      { foodId: 'digaag_skinless_cooked', grams: 110 },
      { foodId: 'khudaar_mixed_raw', grams: 130 },
    ],
    cookingMethod: 'Maraq khafiif ah oo dufanka laga qaaday.',
    oilNote: '0g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'provisional',
  },
  dinner_grilled_fish_salad: {
    id: 'dinner_grilled_fish_salad',
    somaliName: 'Kalluun Duban (Tuna/Tilapia) & Saladh (Casho Fudud)',
    englishName: 'Light Dinner: Grilled Fish & Fresh Salad',
    slot: 'dinner',
    heavy: false,
    dinnerWeight: 'light',
    searchTags: ['kalluun', 'fish', 'tuna', 'tilapia', 'saladh', 'salad', 'light dinner'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'kalluun_tilapia_cooked', grams: 150 },
      { foodId: 'khudaar_mixed_raw', grams: 180 },
      { foodId: 'liin_dhanaan_raw', grams: 15 },
      { foodId: 'saliid_cooking_raw', grams: 5, isOil: true },
    ],
    cookingMethod: 'Kalluun duban oo liin dhanaan lagu daray.',
    oilNote: '5g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  dinner_oats_milk: {
    id: 'dinner_oats_milk',
    somaliName: 'Boorash (Oats) & Caano (Casho Fudud)',
    englishName: 'Light Dinner: Warm Oatmeal & Milk',
    slot: 'dinner',
    heavy: false,
    dinnerWeight: 'light',
    searchTags: ['boorash', 'oats', 'porridge', 'caano', 'milk', 'light dinner'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'boorash_water_cooked', grams: 200 },
      { foodId: 'caano_whole_fresh', grams: 160 },
    ],
    cookingMethod: 'Boorash fudud oo dheefshiidka habeenkii u roon.',
    oilNote: '0g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  dinner_cambuulo: {
    id: 'dinner_cambuulo',
    somaliName: 'Cambuulo (Digir & Galley Karsan) — Casho Dhaqameed',
    englishName: 'Somali Cambuulo (Cowpeas & Maize, oil measured separately)',
    slot: 'dinner',
    heavy: false,
    dinnerWeight: 'light',
    searchTags: ['cambuulo', 'digir', 'galley', 'beans', 'maize', 'traditional'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'cambuulo_cooked', grams: 220 },
      { foodId: 'saliid_macsaro', grams: 7, isOil: true },
    ],
    cookingMethod: 'Cambuulo karsan (NOT qamadi/bulgur!). Sonkor & saliid gooni u cabbir.',
    oilNote: '7g saliid macsaro.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
  dinner_beans_salad: {
    id: 'dinner_beans_salad',
    somaliName: 'Digir Cad / Misir + Khudaar & Saladh (Casho Fudud)',
    englishName: 'Light Dinner: Boiled Cowpeas/Lentils & Fresh Salad',
    slot: 'dinner',
    heavy: false,
    dinnerWeight: 'light',
    searchTags: ['digir cad', 'misir', 'lentils', 'cowpeas', 'saladh', 'light dinner'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'misir_lentils_cooked', grams: 170 },
      { foodId: 'khudaar_mixed_raw', grams: 160 },
      { foodId: 'liin_dhanaan_raw', grams: 15 },
      { foodId: 'saliid_cooking_raw', grams: 4, isOil: true },
    ],
    cookingMethod: 'Misir/digir karsan oo saladh iyo liin lagu daray.',
    oilNote: '4g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  // Dinner — Heavy Options
  dinner_rice_protein: {
    id: 'dinner_rice_protein',
    somaliName: 'Bariis Basmati + Digaag / Kalluun & Khudaar (Casho Culus)',
    englishName: 'Heavy Dinner: Basmati Rice, Grilled Chicken & Vegetables',
    slot: 'dinner',
    heavy: true,
    dinnerWeight: 'heavy',
    searchTags: ['bariis', 'rice', 'digaag', 'chicken', 'casho culus', 'heavy dinner'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'bariis_basmati_cooked', grams: 190 },
      { foodId: 'digaag_skinless_cooked', grams: 140 },
      { foodId: 'khudaar_mixed_raw', grams: 120 },
      { foodId: 'saliid_cooking_raw', grams: 6, isOil: true },
    ],
    cookingMethod: 'Casho buuxda oo sida qadada oo kale ah.',
    oilNote: '6g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
  },
  dinner_pasta_protein: {
    id: 'dinner_pasta_protein',
    somaliName: 'Baasto / Makarooni + Suugo & Hilib / Digaag (Casho Culus)',
    englishName: 'Heavy Dinner: Pasta, Tomato Sauce & Lean Beef',
    slot: 'dinner',
    heavy: true,
    dinnerWeight: 'heavy',
    searchTags: ['baasto', 'pasta', 'makarooni', 'suugo', 'casho culus', 'heavy dinner'],
    addonsAllowed: true,
    ingredients: [
      { foodId: 'baasto_spaghetti_cooked', grams: 190 },
      { foodId: 'hilib_lo_cooked', grams: 125 },
      { foodId: 'suugo_tomato_onion_cooked', grams: 80 },
      { foodId: 'khudaar_mixed_raw', grams: 100 },
      { foodId: 'saliid_cooking_raw', grams: 6, isOil: true },
    ],
    cookingMethod: 'Baasto karsan + suugo & hilib baruur yar.',
    oilNote: '6g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'estimated',
  },
};

// Filter recipes strictly by allergies (always excluded!) & handle intolerances by mode.
export function filterMealsForSafety(
  recipeIds: string[],
  dietSafety: DietarySafetyProfile,
): {
  allowed: DomainRecipeItem[];
  excluded: Array<{ recipeId: string; somaliName: string; reason: string; kind: 'allergy' | 'intolerance' }>;
  warnings: Array<{ recipeId: string; somaliName: string; warning: string }>;
} {
  const allergySet = new Set(dietSafety.allergies || []);
  const intolSet = new Set(dietSafety.intolerances || []);
  const otherAllergy = String(dietSafety.otherAllergyText || '').toLowerCase().trim();

  const allowed: DomainRecipeItem[] = [];
  const excluded: Array<{ recipeId: string; somaliName: string; reason: string; kind: 'allergy' | 'intolerance' }> = [];
  const warnings: Array<{ recipeId: string; somaliName: string; warning: string }> = [];

  for (const id of recipeIds) {
    const rec = DOMAIN_RECIPES[id];
    if (!rec) continue;

    let hitAllergy: string | null = null;
    const hitIntols = new Set<string>();

    for (const ing of rec.ingredients) {
      const food = EXPANDED_SOMALI_FOODS[ing.foodId];
      if (!food) continue;
      for (const a of food.allergens) {
        if (allergySet.has(a)) hitAllergy = a;
      }
      if (otherAllergy && (food.somaliName.toLowerCase().includes(otherAllergy) || food.englishName.toLowerCase().includes(otherAllergy))) {
        hitAllergy = otherAllergy;
      }
      for (const intol of food.intolerances) {
        if (intolSet.has(intol)) hitIntols.add(intol);
      }
    }

    if (hitAllergy) {
      excluded.push({
        recipeId: rec.id,
        somaliName: rec.somaliName,
        reason: `Waxaa ku jira maaddo aad xasaasiyad (allergy) ku qabto: ${hitAllergy}`,
        kind: 'allergy',
      });
      continue;
    }

    if (hitIntols.size > 0) {
      if (dietSafety.selectionMode === 'automatic') {
        excluded.push({
          recipeId: rec.id,
          somaliName: rec.somaliName,
          reason: `Waxaa ku jira cunto aan ku habboonayn calooshaada (intolerance): ${Array.from(hitIntols).join(', ')}`,
          kind: 'intolerance',
        });
        continue;
      } else {
        warnings.push({
          recipeId: rec.id,
          somaliName: rec.somaliName,
          warning: `Digniin: Cuntadan (${rec.somaliName}) waxay ku jiraan waxyaabo laga yaabo inay ku dhibaan (${Array.from(hitIntols).join(', ')}). Si ikhtiyaari ah ayaad u dooratay.`,
        });
      }
    }

    allowed.push(rec);
  }

  return { allowed, excluded, warnings };
}

// ---------------------------------------------------------------------------
// 5. MEAL FREQUENCY DISTRIBUTION (2–6 EATING OCCASIONS, NO FASTING PROGRAM)
// ---------------------------------------------------------------------------

export type EatingFrequency = 2 | 3 | 4 | 5 | 6;

export interface MealSlotDistribution {
  slotIndex: number;
  labelSo: string;
  periodSo: 'subax' | 'duhur' | 'galab/casir' | 'habeen' | 'cuntooyinka dhexdooda';
  sharePct: number;
  targetKcal: number;
}

export function distributeMealsByFrequency(
  totalDailyKcal: number,
  frequency: EatingFrequency,
): MealSlotDistribution[] {
  const safeKcal = Math.max(1200, Math.round(Number(totalDailyKcal) || 1800));
  const templates: Record<EatingFrequency, Array<Omit<MealSlotDistribution, 'slotIndex' | 'targetKcal'>>> = {
    2: [
      { labelSo: 'Cuntada 1aad (Subax/Barqo)', periodSo: 'subax', sharePct: 45 },
      { labelSo: 'Cuntada 2aad (Duhur/Habeen)', periodSo: 'habeen', sharePct: 55 },
    ],
    3: [
      { labelSo: 'Quraac', periodSo: 'subax', sharePct: 28 },
      { labelSo: 'Qado', periodSo: 'duhur', sharePct: 42 },
      { labelSo: 'Casho', periodSo: 'habeen', sharePct: 30 },
    ],
    4: [
      { labelSo: 'Quraac', periodSo: 'subax', sharePct: 25 },
      { labelSo: 'Qado', periodSo: 'duhur', sharePct: 35 },
      { labelSo: 'Snack / Casir', periodSo: 'galab/casir', sharePct: 14 },
      { labelSo: 'Casho', periodSo: 'habeen', sharePct: 26 },
    ],
    5: [
      { labelSo: 'Quraac', periodSo: 'subax', sharePct: 22 },
      { labelSo: 'Snack Subax', periodSo: 'cuntooyinka dhexdooda', sharePct: 10 },
      { labelSo: 'Qado', periodSo: 'duhur', sharePct: 32 },
      { labelSo: 'Snack Galab', periodSo: 'galab/casir', sharePct: 12 },
      { labelSo: 'Casho', periodSo: 'habeen', sharePct: 24 },
    ],
    6: [
      { labelSo: 'Quraac', periodSo: 'subax', sharePct: 20 },
      { labelSo: 'Snack 1', periodSo: 'cuntooyinka dhexdooda', sharePct: 9 },
      { labelSo: 'Qado', periodSo: 'duhur', sharePct: 28 },
      { labelSo: 'Snack 2', periodSo: 'galab/casir', sharePct: 10 },
      { labelSo: 'Casho', periodSo: 'habeen', sharePct: 24 },
      { labelSo: 'Snack Fudud (Fiid)', periodSo: 'habeen', sharePct: 9 },
    ],
  };

  const rows = templates[frequency] || templates[3];
  return rows.map((row, idx) => ({
    slotIndex: idx + 1,
    ...row,
    targetKcal: Math.round((safeKcal * row.sharePct) / 100),
  }));
}

// ---------------------------------------------------------------------------
// 6. SAFE AI WORKOUT SPLIT GENERATOR (7-DAY RECOVERY RULE, NO USER WEEKDAYS)
// ---------------------------------------------------------------------------

export interface GeneratedWorkoutDay {
  dayIndex: number;
  dayLabel: string;
  sessionType: 'training' | 'active_recovery' | 'rest';
  focus: string;
  muscleGroupTag: string;
  durationMinutes: number;
  warmup: string;
  exercises: Array<{ name: string; setsReps: string; restSec: number; poseKey: string }>;
  cooldown: string;
}

export function generateSafeWorkoutPlan(
  onboarding: WorkoutOnboardingInput,
  barriers: string[] = [],
): GeneratedWorkoutDay[] {
  const days = ['Maalinta 1', 'Maalinta 2', 'Maalinta 3', 'Maalinta 4', 'Maalinta 5', 'Maalinta 6', 'Maalinta 7'];
  const freq = Math.min(7, Math.max(2, onboarding.weeklyFrequency)) as WorkoutFrequencyDays;
  const dur = onboarding.durationMinutes;
  const isKnee = barriers.includes('knee_pain');
  const isBack = barriers.includes('back_pain');
  const isHeart = barriers.includes('heart_condition');

  const upperSets = onboarding.level === 'beginner' ? '2 × 10' : onboarding.level === 'intermediate' ? '3 × 10–12' : '4 × 8–12';
  const restSec = onboarding.level === 'beginner' ? 75 : 60;

  const upperExercises = [
    { name: isHeart ? 'Wall Pushup fudud' : onboarding.equipment === 'full_gym' ? 'Chest Press Machine' : 'Incline / Wall Pushup', setsReps: upperSets, restSec, poseKey: 'pushup' },
    { name: onboarding.equipment === 'full_gym' ? 'Seated Cable Row' : 'Resistance Band / Towel Row', setsReps: upperSets, restSec, poseKey: 'row' },
    { name: 'Shoulder Press fudud (fadhi/taagan)', setsReps: upperSets, restSec, poseKey: 'shoulderpress' },
  ];

  const lowerExercises = [
    { name: isKnee ? 'Glute Bridge (jilbaha aan culays saarayn)' : 'Chair / Bodyweight Squat', setsReps: upperSets, restSec, poseKey: isKnee ? 'bridge' : 'squat' },
    { name: isBack ? 'Side-Lying Leg Lift' : 'Hip Hinge / Glute Bridge', setsReps: upperSets, restSec, poseKey: isBack ? 'sidelying' : 'bridge' },
    { name: 'Calf Raise (taagan)', setsReps: '3 × 12', restSec: 45, poseKey: 'calfraise' },
  ];

  const coreCardio = [
    { name: isHeart ? 'Socod deggan (talk-test)' : 'Brisk Walk / Stationary Bike', setsReps: `${Math.max(10, Math.round(dur * 0.5))} daqiiqo`, restSec: 45, poseKey: onboarding.location === 'gym' ? 'bike' : 'walk' },
    { name: isBack ? 'Neefsasho qoto dheer & Pelvic Tilt' : 'Bird-Dog tartiib ah', setsReps: '2 × 8 dhinac kasta', restSec: 45, poseKey: isBack ? 'breathing' : 'birddog' },
  ];

  const activeRecovery = [
    { name: 'Socod fudud oo soo-kabasho ah', setsReps: '15–20 daqiiqo', restSec: 30, poseKey: 'walk' },
    { name: 'Is-fidin jirka oo dhan (Mobility Stretch)', setsReps: '8–10 daqiiqo', restSec: 15, poseKey: 'stretch' },
    { name: 'Neefsasho qoto dheer (Recovery Breathing)', setsReps: '5 daqiiqo', restSec: 15, poseKey: 'breathing' },
  ];

  // Training schedule patterns avoiding consecutive heavy same-muscle days
  const patterns: Record<WorkoutFrequencyDays, Array<'upper' | 'lower' | 'cardio' | 'recovery' | 'rest'>> = {
    2: ['upper', 'rest', 'rest', 'lower', 'rest', 'rest', 'rest'],
    3: ['upper', 'rest', 'lower', 'rest', 'cardio', 'rest', 'rest'],
    4: ['upper', 'lower', 'rest', 'upper', 'lower', 'rest', 'rest'],
    5: ['upper', 'lower', 'cardio', 'upper', 'lower', 'rest', 'rest'],
    6: ['upper', 'lower', 'cardio', 'upper', 'lower', 'cardio', 'rest'],
    // 7-day rule: MUST include active recovery/light sessions (never 7 heavy days!)
    7: ['upper', 'lower', 'recovery', 'upper', 'lower', 'cardio', 'recovery'],
  };

  const seq = patterns[freq];
  return days.map((dayLabel, idx) => {
    const kind = seq[idx];
    if (kind === 'rest') {
      return {
        dayIndex: idx + 1,
        dayLabel,
        sessionType: 'rest',
        focus: 'Maalin Nasasho (Rest Day)',
        muscleGroupTag: 'rest',
        durationMinutes: 0,
        warmup: '—',
        exercises: [],
        cooldown: 'Hurdo fiican, biyo ku filan, iyo dhaqdhaqaaq maalinle oo fudud.',
      };
    }
    if (kind === 'recovery') {
      return {
        dayIndex: idx + 1,
        dayLabel,
        sessionType: 'active_recovery',
        focus: 'Soo-kabasho Firfircoon (Active Recovery / Light Mobility)',
        muscleGroupTag: 'recovery',
        durationMinutes: Math.min(25, dur),
        warmup: '2 daqiiqo socod tartiib ah.',
        exercises: activeRecovery,
        cooldown: 'Neefsasho qoto dheer & nasasho.',
      };
    }
    const isUpper = kind === 'upper';
    const isLower = kind === 'lower';
    return {
      dayIndex: idx + 1,
      dayLabel,
      sessionType: 'training',
      focus: isUpper ? 'Jirka Sare (Upper Body)' : isLower ? 'Jirka Hoose (Lower Body)' : 'Cardio & Core',
      muscleGroupTag: kind,
      durationMinutes: isHeart ? Math.min(30, dur) : dur,
      warmup: '5 daqiiqo socod fudud & wareejinta kala-goysyada.',
      exercises: isUpper ? upperExercises : isLower ? lowerExercises : coreCardio,
      cooldown: '5 daqiiqo is-fidin tartiib ah & neefsasho.',
    };
  });
}

// ---------------------------------------------------------------------------
// 7. SAFE WHATSAPP SUPPORT LINK BUILDER (UNCONFIGURED BY DEFAULT, ZERO SECRETS)
// ---------------------------------------------------------------------------

export function sanitizeWhatsappNumber(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.length < 8 || digits.length > 15) return '';
  return digits;
}

export function isWhatsappSupportConfigured(raw: unknown): boolean {
  return sanitizeWhatsappNumber(raw).length >= 8;
}

export function buildSafeWhatsAppSupportUrl(
  configuredNumber: unknown,
  context: {
    customerName?: string;
    safeReferenceId?: string;
    reason?: string;
    remainingDays?: number | null;
  },
): string | null {
  const phone = sanitizeWhatsappNumber(configuredNumber);
  if (!phone) return null;

  const cleanName = stripHtmlTags(context.customerName || 'Macmiil', 60);
  // Explicitly strip anything resembling a pass token, JWT, password, or secret
  const cleanRef = stripHtmlTags(context.safeReferenceId || '—', 40).replace(
    /(?:ps_|eyJ|tok_|secret|passToken)[A-Za-z0-9._-]*/gi,
    '[REDACTED]',
  );
  const cleanReason = stripHtmlTags(context.reason || 'Codsi caawimaad qorshaha FitPlan', 160);
  const daysText =
    typeof context.remainingDays === 'number' && Number.isFinite(context.remainingDays)
      ? `${Math.max(0, Math.round(context.remainingDays))} maalin`
      : '—';

  const message = [
    'Salaam Adeegga Macaamiisha FitPlan,',
    `Magaca: ${cleanName}`,
    `Tixraaca: ${cleanRef}`,
    `Maalmaha Haray: ${daysText}`,
    `Sababta: ${cleanReason}`,
    'Fadlan igu caawi dib-u-eegista qorshahayga.',
  ].join('\n');

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

// ---------------------------------------------------------------------------
// 8. SOMALI FOOD CATALOG SEARCH, PORTION CALCULATOR & AUTO MEAL PLANNER
// ---------------------------------------------------------------------------

export type CatalogCategoryKey = 'all' | 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drink' | 'side';

export const FOOD_CATALOG_CATEGORIES: Array<{
  key: CatalogCategoryKey;
  labelSo: string;
  labelEn: string;
}> = [
  { key: 'breakfast', labelSo: 'Quraac', labelEn: 'Breakfast' },
  { key: 'lunch', labelSo: 'Qado', labelEn: 'Lunch' },
  { key: 'dinner', labelSo: 'Casho', labelEn: 'Dinner' },
  { key: 'snack', labelSo: 'Snacks', labelEn: 'Snacks' },
  { key: 'drink', labelSo: 'Cabitaan', labelEn: 'Drinks' },
  { key: 'side', labelSo: 'Ku-daris', labelEn: 'Additions' },
  { key: 'all', labelSo: 'Dhammaan', labelEn: 'All' },
];

export const FOOD_ADDON_IDS: string[] = [
  'ukun_boiled_cooked',
  'rooti_wheat_cooked',
  'rooti_homemade_somali',
  'caano_whole_fresh',
  'caano_lowfat',
  'caano_geel_fresh',
  'khudaar_mixed_raw',
  'sonkor_white',
  'malab_honey',
  'saliid_cooking_raw',
  'saliid_macsaro',
  'suugo_tomato_onion_cooked',
  'liin_dhanaan_raw',
  'basbaas_green_chili',
  'maraq_light_broth',
  'moos_banana',
  'timir_dates',
];

export const DATA_QUALITY_LABELS_SO: Record<DataQualityStatus, string> = {
  reference: 'Xigasho (Reference)',
  estimated: 'Qiyaas (Estimated)',
  provisional: 'Ku-meel-gaar (Provisional)',
};

export const FOOD_STATE_LABELS_SO: Record<FoodState, string> = {
  raw: 'Cayriin',
  cooked: 'Karsan',
  fermented_starter: 'Khamiir',
};

export const ALLERGEN_LABELS_SO: Record<AllergenKey, string> = {
  milk_dairy: 'Caano / Dairy',
  egg: 'Ukun',
  fish: 'Kalluun',
  shellfish: 'Shellfish',
  peanuts: 'Laws (Peanuts)',
  tree_nuts: 'Miraha geedka (Tree nuts)',
  wheat_gluten: 'Qamadi / Gluten',
  soy: 'Soy',
  sesame: 'Saliid Macsaro / Sisinta',
  legumes: 'Digir / Legumes',
};

export const INTOLERANCE_LABELS_SO: Record<IntoleranceKey, string> = {
  lactose: 'Lactose (Caano)',
  gluten_sensitivity: 'Xasaasiyad Gluten fudud',
  fructose: 'Fructose (Miro / Malab)',
  spicy_foods: 'Basbaas / Kulul',
  caffeine: 'Caffeine (Shaah / Qaxwo)',
  beans_gas: 'Digir / Gaas',
};

export interface CalculatedMacroTotals {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  totalGrams: number;
  addedOilGrams: number;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function calculateFoodPortionNutrition(
  foodId: string,
  grams: number,
): (CalculatedMacroTotals & {
  foodId: string;
  somaliName: string;
  englishName: string;
  state: FoodState;
  dataQualityStatus: DataQualityStatus;
  sourceRefId: string;
  uncertaintyNote: string;
}) | null {
  const food = EXPANDED_SOMALI_FOODS[foodId];
  if (!food) return null;
  const safeGrams = Math.max(0, Number.isFinite(Number(grams)) ? Number(grams) : 0);
  const ratio = safeGrams / 100;
  const isOil = foodId === 'saliid_cooking_raw' || foodId === 'saliid_macsaro';
  return {
    foodId: food.id,
    somaliName: food.somaliName,
    englishName: food.englishName,
    state: food.state,
    dataQualityStatus: food.dataQualityStatus,
    sourceRefId: food.sourceRefId,
    uncertaintyNote: food.uncertaintyNote,
    totalGrams: Math.round(safeGrams),
    addedOilGrams: isOil ? round1(safeGrams) : 0,
    kcal: Math.round(food.kcalPer100g * ratio),
    proteinG: round1(food.proteinPer100g * ratio),
    carbsG: round1(food.carbsPer100g * ratio),
    fatG: round1(food.fatPer100g * ratio),
    fiberG: round1((food.fiberPer100g ?? 0) * ratio),
  };
}

export interface RecipeIngredientLine {
  foodId: string;
  somaliName: string;
  englishName: string;
  state: FoodState;
  grams: number;
  isOil: boolean;
  isAddition: boolean;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sourceRefId: string;
  dataQualityStatus: DataQualityStatus;
  allergens: AllergenKey[];
  intolerances: IntoleranceKey[];
}

export function calculateRecipeNutritionFromGrams(
  recipeId: string,
  ingredientOverrides?: Record<string, number>,
  extraAdditions?: Array<{ foodId: string; grams: number }>,
): (CalculatedMacroTotals & {
  recipeId: string;
  somaliName: string;
  englishName: string;
  lines: RecipeIngredientLine[];
  sourceRefs: string[];
  dataQualityStatus: DataQualityStatus;
  starterNote?: string;
  cookingMethod: string;
  oilNote: string;
  cookedWeightMeasured: false;
}) | null {
  const recipe = DOMAIN_RECIPES[recipeId];
  if (!recipe) return null;

  const lines: RecipeIngredientLine[] = [];
  const sourceSet = new Set<string>();
  let totalKcal = 0;
  let totalP = 0;
  let totalC = 0;
  let totalF = 0;
  let totalFiber = 0;
  let totalGrams = 0;
  let addedOilGrams = 0;
  let worstQuality: DataQualityStatus = recipe.dataQualityStatus;

  const pushLine = (foodId: string, rawGrams: number, isOilFlag: boolean, isAddition: boolean) => {
    const food = EXPANDED_SOMALI_FOODS[foodId];
    if (!food) return;
    const g = Math.max(0, Number.isFinite(Number(rawGrams)) ? Number(rawGrams) : 0);
    if (g <= 0 && !isOilFlag) return;
    const ratio = g / 100;
    const isOil = Boolean(isOilFlag || foodId === 'saliid_cooking_raw' || foodId === 'saliid_macsaro');
    const lineKcal = Math.round(food.kcalPer100g * ratio);
    const lineP = round1(food.proteinPer100g * ratio);
    const lineC = round1(food.carbsPer100g * ratio);
    const lineF = round1(food.fatPer100g * ratio);
    const lineFiber = round1((food.fiberPer100g ?? 0) * ratio);
    totalKcal += lineKcal;
    totalP += lineP;
    totalC += lineC;
    totalF += lineF;
    totalFiber += lineFiber;
    totalGrams += g;
    if (isOil) addedOilGrams += g;
    if (food.sourceRefId) sourceSet.add(food.sourceRefId);
    if (food.dataQualityStatus === 'provisional') worstQuality = 'provisional';
    else if (food.dataQualityStatus === 'estimated' && worstQuality === 'reference') worstQuality = 'estimated';
    lines.push({
      foodId,
      somaliName: food.somaliName,
      englishName: food.englishName,
      state: food.state,
      grams: Math.round(g * 10) / 10,
      isOil,
      isAddition,
      kcal: lineKcal,
      proteinG: lineP,
      carbsG: lineC,
      fatG: lineF,
      fiberG: lineFiber,
      sourceRefId: food.sourceRefId,
      dataQualityStatus: food.dataQualityStatus,
      allergens: food.allergens,
      intolerances: food.intolerances,
    });
  };

  for (const ing of recipe.ingredients) {
    const override = ingredientOverrides?.[ing.foodId];
    const g = override !== undefined ? override : ing.grams;
    pushLine(ing.foodId, g, Boolean(ing.isOil), false);
  }

  if (Array.isArray(extraAdditions)) {
    for (const add of extraAdditions) {
      if (!add || !add.foodId || add.grams <= 0) continue;
      pushLine(add.foodId, add.grams, false, true);
    }
  }

  return {
    recipeId: recipe.id,
    somaliName: recipe.somaliName,
    englishName: recipe.englishName || recipe.somaliName,
    lines,
    sourceRefs: Array.from(sourceSet),
    dataQualityStatus: worstQuality,
    starterNote: recipe.starterNote,
    cookingMethod: recipe.cookingMethod,
    oilNote: recipe.oilNote,
    cookedWeightMeasured: false,
    kcal: Math.round(totalKcal),
    proteinG: round1(totalP),
    carbsG: round1(totalC),
    fatG: round1(totalF),
    fiberG: round1(totalFiber),
    totalGrams: Math.round(totalGrams),
    addedOilGrams: round1(addedOilGrams),
  };
}

export interface SelectedCatalogEntry {
  key: string;
  kind: 'recipe' | 'food';
  id: string;
  slot: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drink' | 'side';
  grams?: number;
  ingredientOverrides?: Record<string, number>;
  extraAdditions?: Array<{ foodId: string; grams: number }>;
}

export function calculateDailyFoodSelectionTotals(
  selectedItems: SelectedCatalogEntry[],
): CalculatedMacroTotals {
  let kcal = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  let fiberG = 0;
  let totalGrams = 0;
  let addedOilGrams = 0;

  for (const item of selectedItems) {
    if (item.kind === 'food') {
      const calc = calculateFoodPortionNutrition(
        item.id,
        item.grams ?? EXPANDED_SOMALI_FOODS[item.id]?.defaultPortionGrams ?? 100,
      );
      if (!calc) continue;
      kcal += calc.kcal;
      proteinG += calc.proteinG;
      carbsG += calc.carbsG;
      fatG += calc.fatG;
      fiberG += calc.fiberG;
      totalGrams += calc.totalGrams;
      addedOilGrams += calc.addedOilGrams;
    } else {
      const calc = calculateRecipeNutritionFromGrams(
        item.id,
        item.ingredientOverrides,
        item.extraAdditions,
      );
      if (!calc) continue;
      kcal += calc.kcal;
      proteinG += calc.proteinG;
      carbsG += calc.carbsG;
      fatG += calc.fatG;
      fiberG += calc.fiberG;
      totalGrams += calc.totalGrams;
      addedOilGrams += calc.addedOilGrams;
    }
  }

  return {
    kcal: Math.round(kcal),
    proteinG: round1(proteinG),
    carbsG: round1(carbsG),
    fatG: round1(fatG),
    fiberG: round1(fiberG),
    totalGrams: Math.round(totalGrams),
    addedOilGrams: round1(addedOilGrams),
  };
}

export function evaluateFoodItemSafety(
  foodId: string,
  dietSafety: DietarySafetyProfile,
): { blockedAllergy: string | null; intolHits: string[]; warningSo: string | null } {
  const food = EXPANDED_SOMALI_FOODS[foodId];
  if (!food) return { blockedAllergy: null, intolHits: [], warningSo: null };
  const allergySet = new Set(dietSafety.allergies || []);
  const intolSet = new Set(dietSafety.intolerances || []);
  const other = String(dietSafety.otherAllergyText || '').toLowerCase().trim();

  let blockedAllergy: string | null = null;
  for (const a of food.allergens) {
    if (allergySet.has(a)) blockedAllergy = ALLERGEN_LABELS_SO[a] || a;
  }
  if (
    !blockedAllergy &&
    other &&
    (food.somaliName.toLowerCase().includes(other) ||
      food.englishName.toLowerCase().includes(other) ||
      (food.aliases || []).some((al) => al.toLowerCase().includes(other)))
  ) {
    blockedAllergy = other;
  }

  const intolHits = food.intolerances
    .filter((i) => intolSet.has(i))
    .map((i) => INTOLERANCE_LABELS_SO[i] || i);

  const warningSo =
    intolHits.length > 0
      ? `Digniin: Waxay ka kooban tahay ${intolHits.join(', ')}`
      : null;

  return { blockedAllergy, intolHits, warningSo };
}

export interface CatalogSearchResultItem {
  kind: 'recipe' | 'food';
  id: string;
  somaliName: string;
  englishName: string;
  category: Exclude<CatalogCategoryKey, 'all'>;
  dinnerWeight?: 'light' | 'heavy';
  state?: FoodState;
  dataQualityStatus: DataQualityStatus;
  defaultGrams: number;
  previewKcal: number;
  previewProteinG: number;
  previewCarbsG: number;
  previewFatG: number;
  previewFiberG: number;
  allergens: AllergenKey[];
  intolerances: IntoleranceKey[];
  sourceRefId: string;
  unitHintSo?: string;
}

export function searchSomaliCatalog(
  query: string,
  opts?: {
    category?: CatalogCategoryKey;
    dinnerWeight?: 'all' | 'light' | 'heavy';
    includeRecipes?: boolean;
    includeFoods?: boolean;
  },
): CatalogSearchResultItem[] {
  const q = String(query || '').toLowerCase().trim();
  const category = opts?.category || 'all';
  const dinnerWeight = opts?.dinnerWeight || 'all';
  const includeRecipes = opts?.includeRecipes !== false;
  const includeFoods = opts?.includeFoods !== false;

  const matchesText = (fields: Array<string | undefined>) => {
    if (!q) return true;
    return fields.some((f) => String(f || '').toLowerCase().includes(q));
  };

  const results: CatalogSearchResultItem[] = [];

  if (includeRecipes) {
    for (const rec of Object.values(DOMAIN_RECIPES)) {
      if (category !== 'all' && rec.slot !== category) continue;
      if (category === 'dinner' && dinnerWeight !== 'all') {
        const weight = rec.dinnerWeight || (rec.heavy ? 'heavy' : 'light');
        if (weight !== dinnerWeight) continue;
      }

      const ingNames = rec.ingredients.flatMap((ing) => {
        const f = EXPANDED_SOMALI_FOODS[ing.foodId];
        return f ? [f.somaliName, f.englishName, ...(f.aliases || [])] : [];
      });

      if (!matchesText([rec.id, rec.somaliName, rec.englishName, ...(rec.searchTags || []), ...ingNames])) {
        continue;
      }

      const calc = calculateRecipeNutritionFromGrams(rec.id);
      if (!calc) continue;

      const allergySet = new Set<AllergenKey>();
      const intolSet = new Set<IntoleranceKey>();
      for (const line of calc.lines) {
        line.allergens.forEach((a) => allergySet.add(a));
        line.intolerances.forEach((i) => intolSet.add(i));
      }

      results.push({
        kind: 'recipe',
        id: rec.id,
        somaliName: rec.somaliName,
        englishName: rec.englishName || rec.somaliName,
        category: rec.slot,
        dinnerWeight: rec.slot === 'dinner' ? rec.dinnerWeight || (rec.heavy ? 'heavy' : 'light') : undefined,
        dataQualityStatus: calc.dataQualityStatus,
        defaultGrams: calc.totalGrams,
        previewKcal: calc.kcal,
        previewProteinG: calc.proteinG,
        previewCarbsG: calc.carbsG,
        previewFatG: calc.fatG,
        previewFiberG: calc.fiberG,
        allergens: Array.from(allergySet),
        intolerances: Array.from(intolSet),
        sourceRefId: calc.sourceRefs[0] || 'COMPOSITE',
      });
    }
  }

  if (includeFoods) {
    for (const food of Object.values(EXPANDED_SOMALI_FOODS)) {
      if (food.id === 'water_zero_kcal') continue;
      const matchCategory =
        category === 'all' ||
        food.mealSlots.includes(category as Exclude<CatalogCategoryKey, 'all'>);
      if (!matchCategory) continue;
      if (category === 'dinner' && dinnerWeight === 'heavy') continue;

      if (!matchesText([food.id, food.somaliName, food.englishName, food.group, ...(food.aliases || [])])) {
        continue;
      }

      const defGrams = food.defaultPortionGrams ?? 100;
      const calc = calculateFoodPortionNutrition(food.id, defGrams);
      if (!calc) continue;

      const primaryCat: Exclude<CatalogCategoryKey, 'all'> =
        category !== 'all' && food.mealSlots.includes(category as Exclude<CatalogCategoryKey, 'all'>)
          ? (category as Exclude<CatalogCategoryKey, 'all'>)
          : (food.mealSlots[0] || 'side');

      results.push({
        kind: 'food',
        id: food.id,
        somaliName: food.somaliName,
        englishName: food.englishName,
        category: primaryCat,
        state: food.state,
        dataQualityStatus: food.dataQualityStatus,
        defaultGrams: defGrams,
        previewKcal: calc.kcal,
        previewProteinG: calc.proteinG,
        previewCarbsG: calc.carbsG,
        previewFatG: calc.fatG,
        previewFiberG: calc.fiberG,
        allergens: food.allergens,
        intolerances: food.intolerances,
        sourceRefId: food.sourceRefId,
        unitHintSo: food.unitHintSo,
      });
    }
  }

  return results;
}

export interface AutoMealPlanOptions {
  targetDailyKcal: number;
  frequency: EatingFrequency;
  dinnerPreference: 'light' | 'any';
  dietSafety: DietarySafetyProfile;
  likedIds?: string[];
  dislikedIds?: string[];
  unavailableIds?: string[];
}

export interface AutoMealPlanSlotResult {
  slotIndex: number;
  labelSo: string;
  slotType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  targetKcal: number;
  recipe: DomainRecipeItem | null;
  nutrition: ReturnType<typeof calculateRecipeNutritionFromGrams>;
  unavailableReason?: string;
}

export function buildAutomaticMealPlan(opts: AutoMealPlanOptions): {
  slots: AutoMealPlanSlotResult[];
  totals: CalculatedMacroTotals;
  excludedCount: number;
  notices: string[];
} {
  const likedSet = new Set(opts.likedIds || []);
  const dislikedSet = new Set(opts.dislikedIds || []);
  const unavailableSet = new Set(opts.unavailableIds || []);
  const strictSafety: DietarySafetyProfile = {
    ...opts.dietSafety,
    selectionMode: 'automatic',
  };

  const allRecipeIds = Object.keys(DOMAIN_RECIPES);
  const safety = filterMealsForSafety(allRecipeIds, strictSafety);
  const notices: string[] = [];

  const isRecipeBlockedByPreference = (rec: DomainRecipeItem): boolean => {
    if (dislikedSet.has(rec.id) || unavailableSet.has(rec.id)) return true;
    for (const ing of rec.ingredients) {
      if (dislikedSet.has(ing.foodId) || unavailableSet.has(ing.foodId)) return true;
    }
    return false;
  };

  const scoreRecipe = (rec: DomainRecipeItem): number => {
    let score = 0;
    if (likedSet.has(rec.id)) score += 10;
    for (const ing of rec.ingredients) {
      if (likedSet.has(ing.foodId)) score += 3;
    }
    return score;
  };

  const dist = distributeMealsByFrequency(opts.targetDailyKcal, opts.frequency);
  const usedIds = new Set<string>();
  const slots: AutoMealPlanSlotResult[] = [];
  const selectedEntries: SelectedCatalogEntry[] = [];

  for (const row of dist) {
    let slotType: 'breakfast' | 'lunch' | 'dinner' | 'snack' = 'snack';
    const lbl = row.labelSo.toLowerCase();
    if (lbl.includes('quraac') || lbl.includes('cuntada 1aad')) slotType = 'breakfast';
    else if (lbl.includes('qado')) slotType = 'lunch';
    else if (lbl.includes('casho') || lbl.includes('cuntada 2aad')) slotType = 'dinner';

    const candidates = safety.allowed
      .filter((r) => {
        if (r.slot !== slotType) return false;
        if (slotType === 'dinner' && opts.dinnerPreference === 'light') {
          const w = r.dinnerWeight || (r.heavy ? 'heavy' : 'light');
          if (w !== 'light') return false;
        }
        return !isRecipeBlockedByPreference(r);
      })
      .sort((a, b) => scoreRecipe(b) - scoreRecipe(a));

    const chosen = candidates.find((c) => !usedIds.has(c.id)) || candidates[0] || null;
    if (!chosen) {
      notices.push(
        `Doorasho ammaan ah oo ${row.labelSo} ah laguma helin sababo la xiriira xasaasiyad, waxaadan jeclayn, ama waxyaabaha aan la helin.`,
      );
      slots.push({
        slotIndex: row.slotIndex,
        labelSo: row.labelSo,
        slotType,
        targetKcal: row.targetKcal,
        recipe: null,
        nutrition: null,
        unavailableReason: 'Cunto ku habboon laguma helin shuruudahaaga. Fadlan dib u eeg doorbidyada ama ka dooro Doorashadayda.',
      });
      continue;
    }

    usedIds.add(chosen.id);
    const nutrition = calculateRecipeNutritionFromGrams(chosen.id);
    selectedEntries.push({
      key: `${slotType}:${chosen.id}:${row.slotIndex}`,
      kind: 'recipe',
      id: chosen.id,
      slot: slotType,
    });

    slots.push({
      slotIndex: row.slotIndex,
      labelSo: row.labelSo,
      slotType,
      targetKcal: row.targetKcal,
      recipe: chosen,
      nutrition,
    });
  }

  return {
    slots,
    totals: calculateDailyFoodSelectionTotals(selectedEntries),
    excludedCount: safety.excluded.length,
    notices,
  };
}

// ---------------------------------------------------------------------------
// 9. UNIFIED CATALOG → APP / TRACKER / PDF SYNC SNAPSHOT BUILDER
// ---------------------------------------------------------------------------

export interface SyncedMealIngredientRow {
  id: string;
  name: string;
  grams: number;
  state: FoodState;
  measureTxt: string;
  kcal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  dataQualityStatus: DataQualityStatus;
  sourceRefId: string;
  isAddition?: boolean;
}

export interface SyncedMealEntry {
  key: string;
  kind: 'recipe' | 'food';
  id: string;
  slot: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drink' | 'side';
  plateType: string;
  title: string;
  englishName: string;
  dataQualityStatus: DataQualityStatus;
  cookedWeightMeasured: false;
  totalGrams: number;
  addedOilGrams: number;
  kcalApprox: number;
  pGrams: number;
  cGrams: number;
  fGrams: number;
  fiberGrams: number;
  cookingMethod: string;
  oilAssumption: string;
  starterNote?: string;
  sourceSummary: string;
  ingredientRows: SyncedMealIngredientRow[];
  breakdownLines: string[];
  warnings: string[];
}

export interface SyncedDaySlot {
  slotIndex: number;
  labelSo: string;
  periodSo: MealSlotDistribution['periodSo'];
  slotType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  timeRange: string;
  targetKcal: number;
  isEmpty: boolean;
  items: SyncedMealEntry[];
  kcalApprox: number;
  pGrams: number;
  cGrams: number;
  fGrams: number;
  fiberGrams: number;
  emptyReason?: string;
}

export type ActiveMealPlanningMode = 'automatic_meal_plan' | 'my_food_choice';

export function toActiveMealPlanningMode(
  mode: string | null | undefined,
): ActiveMealPlanningMode {
  if (mode === 'my_food_choice') return 'my_food_choice';
  return 'automatic_meal_plan';
}

export function toLegacySelectionMode(
  mode: string | null | undefined,
): 'automatic' | 'my_food_choice' {
  if (mode === 'my_food_choice') return 'my_food_choice';
  return 'automatic';
}

export interface SyncedCatalogPlanSnapshot {
  version: 1;
  generatedAt: string;
  selectionMode: 'automatic' | 'my_food_choice';
  activeMealPlanningMode?: ActiveMealPlanningMode;
  frequency: EatingFrequency;
  dinnerPreference: 'light' | 'any';
  goalSummary: {
    targetCalories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
  };
  pools: {
    breakfast: SyncedMealEntry[];
    lunch: SyncedMealEntry[];
    dinner: SyncedMealEntry[];
    snacks: SyncedMealEntry[];
    drinks: SyncedMealEntry[];
    sides: SyncedMealEntry[];
  };
  daySlots: SyncedDaySlot[];
  dailyTotals: CalculatedMacroTotals;
  hasEstimatedOrProvisional: boolean;
  warnings: string[];
  notices: string[];
}

export interface CatalogSaveInputForSync {
  selectionMode: 'automatic' | 'my_food_choice';
  frequency: EatingFrequency;
  dinnerPreference: 'light' | 'any';
  allergies: AllergenKey[];
  otherAllergyText?: string;
  intolerances: IntoleranceKey[];
  likedIds?: string[];
  dislikedIds?: string[];
  unavailableIds?: string[];
  selectedItems: SelectedCatalogEntry[];
}

function getTimeRangeForSlot(slotType: SyncedDaySlot['slotType'], labelSo: string): string {
  const lbl = labelSo.toLowerCase();
  if (lbl.includes('cuntada 1aad')) return '09:00 – 10:30 AM';
  if (lbl.includes('cuntada 2aad')) return '05:30 – 07:00 PM';
  if (lbl.includes('snack subax') || lbl.includes('snack 1')) return '10:30 – 11:00 AM';
  if (lbl.includes('snack galab') || lbl.includes('snack 2')) return '04:00 – 04:30 PM';
  if (lbl.includes('fiid')) return '09:00 – 09:30 PM';
  if (slotType === 'breakfast') return '07:30 – 08:30 AM';
  if (slotType === 'lunch') return '01:00 – 02:00 PM';
  if (slotType === 'dinner') return '07:00 – 08:30 PM';
  return '04:00 – 04:30 PM';
}

function inferPlateTypeForPhoto(entryId: string, slot: SyncedMealEntry['slot']): string {
  const low = entryId.toLowerCase();
  if (low.includes('canjeero')) return 'canjeero_eggs';
  if (low.includes('boorash') || low.includes('oats')) return 'oats_bowl';
  if (low.includes('fuul') || low.includes('digir') || low.includes('garow') || low.includes('misir')) return 'beans_bread';
  if (low.includes('cambuulo')) return 'beans_bread';
  if (low.includes('beer_') || low.includes('hilib_geel') || low.includes('rooti')) return 'bread_eggs';
  if (low.includes('qamadi')) return 'qamadi_camel';
  if (low.includes('baradho') || low.includes('potato') || low.includes('suqaar')) return 'potato_chicken';
  if (low.includes('baasto') || low.includes('makarooni') || low.includes('pasta')) return 'pasta_beef';
  if (low.includes('bariis') || low.includes('surbiyaan') || low.includes('federation') || low.includes('iskukaris')) return 'rice_chicken';
  if (low.includes('kalluun') || low.includes('fish') || low.includes('tilapia') || low.includes('tuna')) return 'light_chicken';
  if (low.includes('chicken') || low.includes('digaag') || low.includes('maraq') || low.includes('soup')) return 'light_chicken';
  if (slot === 'breakfast') return 'canjeero_eggs';
  if (slot === 'dinner') return 'light_chicken';
  return 'rice_chicken';
}

function qualityTagSo(status: DataQualityStatus): string {
  if (status === 'provisional') return 'qiyaas ku-meel-gaar';
  if (status === 'estimated') return 'qiyaas';
  return 'xigasho';
}

function resolveSingleSelectedItem(
  entry: SelectedCatalogEntry,
  dietSafety: DietarySafetyProfile,
): SyncedMealEntry | null {
  if (entry.kind === 'food') {
    const food = EXPANDED_SOMALI_FOODS[entry.id];
    if (!food) return null;
    const grams = Math.max(
      0,
      Number.isFinite(Number(entry.grams))
        ? Number(entry.grams)
        : (food.defaultPortionGrams ?? 100),
    );
    const calc = calculateFoodPortionNutrition(entry.id, grams);
    if (!calc) return null;
    const safety = evaluateFoodItemSafety(entry.id, dietSafety);
    const warnings: string[] = [];
    if (safety.blockedAllergy) warnings.push(`Xasaasiyad: ${safety.blockedAllergy}`);
    else if (safety.warningSo) warnings.push(safety.warningSo);

    const stateLabel =
      food.state === 'cooked' ? 'karsan' : food.state === 'fermented_starter' ? 'khamiir' : 'cayriin';
    const qTag = qualityTagSo(food.dataQualityStatus);
    const measureTxt = `${calc.totalGrams}g ${stateLabel} (${qTag})`;

    const ingredientRow: SyncedMealIngredientRow = {
      id: food.id,
      name: food.somaliName,
      grams: calc.totalGrams,
      state: food.state,
      measureTxt,
      kcal: calc.kcal,
      p: calc.proteinG,
      c: calc.carbsG,
      f: calc.fatG,
      fiber: calc.fiberG,
      dataQualityStatus: food.dataQualityStatus,
      sourceRefId: food.sourceRefId,
    };

    const breakdownLines = [
      `${food.somaliName}: ${measureTxt}${food.unitHintSo ? ` · ${food.unitHintSo}` : ''}`,
    ];
    if (food.dataQualityStatus !== 'reference') {
      breakdownLines.push(`Tayada xogta: ${DATA_QUALITY_LABELS_SO[food.dataQualityStatus]} — miisaanka karsan ee gudaha weli lama cabbirin.`);
    }

    return {
      key: entry.key,
      kind: 'food',
      id: food.id,
      slot: entry.slot,
      plateType: inferPlateTypeForPhoto(food.id, entry.slot),
      title: food.somaliName,
      englishName: food.englishName,
      dataQualityStatus: food.dataQualityStatus,
      cookedWeightMeasured: false,
      totalGrams: calc.totalGrams,
      addedOilGrams: calc.addedOilGrams,
      kcalApprox: calc.kcal,
      pGrams: round1(calc.proteinG),
      cGrams: round1(calc.carbsG),
      fGrams: round1(calc.fatG),
      fiberGrams: round1(calc.fiberG),
      cookingMethod: food.preparationMethod,
      oilAssumption: calc.addedOilGrams > 0 ? `${calc.addedOilGrams}g saliid la cabbiray` : '0g saliid lagu daray',
      sourceSummary: food.sourceRefId,
      ingredientRows: [ingredientRow],
      breakdownLines,
      warnings,
    };
  }

  const rec = DOMAIN_RECIPES[entry.id];
  if (!rec) return null;
  const calc = calculateRecipeNutritionFromGrams(
    entry.id,
    entry.ingredientOverrides,
    entry.extraAdditions,
  );
  if (!calc) return null;

  const safetyRes = filterMealsForSafety([rec.id], {
    ...dietSafety,
    selectionMode: 'my_food_choice',
  });
  const warnings: string[] = [];
  if (safetyRes.excluded[0]?.kind === 'allergy') warnings.push(safetyRes.excluded[0].reason);
  if (safetyRes.warnings[0]) warnings.push(safetyRes.warnings[0].warning);

  // Also check any customer-added extra additions for allergens/intolerances
  if (Array.isArray(entry.extraAdditions)) {
    for (const add of entry.extraAdditions) {
      const s = evaluateFoodItemSafety(add.foodId, dietSafety);
      if (s.blockedAllergy) warnings.push(`Ku-daris xasaasiyad leh (${add.foodId}): ${s.blockedAllergy}`);
      else if (s.warningSo) warnings.push(`${s.warningSo} (${EXPANDED_SOMALI_FOODS[add.foodId]?.somaliName || add.foodId})`);
    }
  }

  const ingredientRows: SyncedMealIngredientRow[] = calc.lines.map((ln) => {
    const stateLabel =
      ln.state === 'cooked' ? 'karsan' : ln.state === 'fermented_starter' ? 'khamiir' : 'cayriin';
    const qSuffix = ln.dataQualityStatus !== 'reference' ? ` · ${qualityTagSo(ln.dataQualityStatus)}` : '';
    return {
      id: ln.foodId,
      name: ln.somaliName,
      grams: ln.grams,
      state: ln.state,
      measureTxt: `${ln.grams}g ${stateLabel}${ln.isAddition ? ' [ku-daris]' : ''}${qSuffix}`,
      kcal: ln.kcal,
      p: ln.proteinG,
      c: ln.carbsG,
      f: ln.fatG,
      fiber: ln.fiberG,
      dataQualityStatus: ln.dataQualityStatus,
      sourceRefId: ln.sourceRefId,
      isAddition: ln.isAddition,
    };
  });

  const breakdownLines = ingredientRows.map((row) => `${row.name}: ${row.measureTxt}`);
  if (calc.starterNote) {
    breakdownLines.push(`Khamiirka Canjeerada: ${calc.starterNote}`);
  }
  breakdownLines.push(`Karinta & Saliidda: ${calc.cookingMethod} (${calc.addedOilGrams}g saliid la cabbiray)`);
  if (calc.dataQualityStatus !== 'reference') {
    breakdownLines.push(`Tayada xogta: ${DATA_QUALITY_LABELS_SO[calc.dataQualityStatus]} — miisaanka karsan weli lama cabbirin.`);
  }

  return {
    key: entry.key,
    kind: 'recipe',
    id: rec.id,
    slot: entry.slot,
    plateType: inferPlateTypeForPhoto(rec.id, entry.slot),
    title: rec.somaliName,
    englishName: rec.englishName || rec.somaliName,
    dataQualityStatus: calc.dataQualityStatus,
    cookedWeightMeasured: false,
    totalGrams: calc.totalGrams,
    addedOilGrams: calc.addedOilGrams,
    kcalApprox: calc.kcal,
    pGrams: round1(calc.proteinG),
    cGrams: round1(calc.carbsG),
    fGrams: round1(calc.fatG),
    fiberGrams: round1(calc.fiberG),
    cookingMethod: calc.cookingMethod,
    oilAssumption: `${calc.addedOilGrams}g saliid la cabbiray (${calc.oilNote})`,
    starterNote: calc.starterNote,
    sourceSummary: calc.sourceRefs.join(' | '),
    ingredientRows,
    breakdownLines,
    warnings,
  };
}

export function buildSyncedMealPlanFromCatalog(
  input: CatalogSaveInputForSync,
  goalSummary?: Partial<SyncedCatalogPlanSnapshot['goalSummary']>,
): SyncedCatalogPlanSnapshot {
  const safeTargetKcal = Math.max(1200, Math.round(Number(goalSummary?.targetCalories) || 2000));
  const safeProtein = Math.max(40, Math.round(Number(goalSummary?.proteinGrams) || 120));
  const safeCarbs = Math.max(50, Math.round(Number(goalSummary?.carbsGrams) || 220));
  const safeFat = Math.max(25, Math.round(Number(goalSummary?.fatGrams) || 65));
  const frequency: EatingFrequency = ([2, 3, 4, 5, 6] as const).includes(input.frequency)
    ? input.frequency
    : 3;

  const dietSafety: DietarySafetyProfile = {
    allergies: Array.isArray(input.allergies) ? input.allergies : [],
    otherAllergyText: input.otherAllergyText || '',
    intolerances: Array.isArray(input.intolerances) ? input.intolerances : [],
    selectionMode: input.selectionMode,
  };

  const notices: string[] = [];
  const warningsSet = new Set<string>();
  const resolvedItems: SyncedMealEntry[] = [];

  if (input.selectionMode === 'automatic') {
    const auto = buildAutomaticMealPlan({
      targetDailyKcal: safeTargetKcal,
      frequency,
      dinnerPreference: input.dinnerPreference || 'light',
      dietSafety,
      likedIds: input.likedIds || [],
      dislikedIds: input.dislikedIds || [],
      unavailableIds: input.unavailableIds || [],
    });
    notices.push(...auto.notices);

    // Build effective entries from automatic plan slots, keeping explicit user drinks/sides if added
    const autoEntries: SelectedCatalogEntry[] = [];
    for (const s of auto.slots) {
      if (s.recipe) {
        autoEntries.push({
          key: `recipe:${s.recipe.id}:${s.slotIndex}`,
          kind: 'recipe',
          id: s.recipe.id,
          slot: s.slotType,
        });
      }
    }
    const extraDrinksOrSides = (input.selectedItems || []).filter(
      (x) => x.slot === 'drink' || x.slot === 'side',
    );
    for (const ex of extraDrinksOrSides) {
      // Strictly exclude any drink/side containing an allergy or intolerance in Automatic mode
      if (ex.kind === 'food') {
        const s = evaluateFoodItemSafety(ex.id, dietSafety);
        if (s.blockedAllergy || s.intolHits.length > 0) {
          notices.push(`Cabitaan/ku-daris (${ex.id}) waa laga reebay mode-ka Otomaatiga sababo xasaasiyad/intolerance darteed.`);
          continue;
        }
      }
      autoEntries.push(ex);
    }

    for (const entry of autoEntries) {
      const resolved = resolveSingleSelectedItem(entry, dietSafety);
      if (!resolved) continue;
      resolved.warnings.forEach((w) => warningsSet.add(w));
      resolvedItems.push(resolved);
    }
  } else {
    // MY FOOD CHOICE: preserve EXACT customer selections — NEVER substitute unrelated dishes
    for (const entry of input.selectedItems || []) {
      const resolved = resolveSingleSelectedItem(entry, dietSafety);
      if (!resolved) {
        notices.push(`Cuntada (${entry.id}) laguma helin keydka — laguma beddelin cunto kale.`);
        continue;
      }
      resolved.warnings.forEach((w) => warningsSet.add(w));
      resolvedItems.push(resolved);
    }
  }

  const pools: SyncedCatalogPlanSnapshot['pools'] = {
    breakfast: resolvedItems.filter((i) => i.slot === 'breakfast'),
    lunch: resolvedItems.filter((i) => i.slot === 'lunch'),
    dinner: resolvedItems.filter((i) => i.slot === 'dinner'),
    snacks: resolvedItems.filter((i) => i.slot === 'snack'),
    drinks: resolvedItems.filter((i) => i.slot === 'drink'),
    sides: resolvedItems.filter((i) => i.slot === 'side'),
  };

  // Map distributed meal slots (2–6 eating occasions) to the exact resolved meals
  const dist = distributeMealsByFrequency(safeTargetKcal, frequency);
  const slotCursors = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };

  const daySlots: SyncedDaySlot[] = dist.map((row) => {
    let slotType: SyncedDaySlot['slotType'] = 'snack';
    const lbl = row.labelSo.toLowerCase();
    if (lbl.includes('quraac') || lbl.includes('cuntada 1aad')) slotType = 'breakfast';
    else if (lbl.includes('qado')) slotType = 'lunch';
    else if (lbl.includes('casho') || lbl.includes('cuntada 2aad')) slotType = 'dinner';

    const pool =
      slotType === 'breakfast'
        ? pools.breakfast
        : slotType === 'lunch'
          ? pools.lunch
          : slotType === 'dinner'
            ? pools.dinner
            : pools.snacks;

    const assigned: SyncedMealEntry[] = [];
    if (pool.length > 0) {
      const idx = slotCursors[slotType] % pool.length;
      slotCursors[slotType] += 1;
      assigned.push(pool[idx]);
    }

    const kcalApprox = Math.round(assigned.reduce((s, it) => s + it.kcalApprox, 0));
    const pGrams = round1(assigned.reduce((s, it) => s + it.pGrams, 0));
    const cGrams = round1(assigned.reduce((s, it) => s + it.cGrams, 0));
    const fGrams = round1(assigned.reduce((s, it) => s + it.fGrams, 0));
    const fiberGrams = round1(assigned.reduce((s, it) => s + it.fiberGrams, 0));

    return {
      slotIndex: row.slotIndex,
      labelSo: row.labelSo,
      periodSo: row.periodSo,
      slotType,
      timeRange: getTimeRangeForSlot(slotType, row.labelSo),
      targetKcal: row.targetKcal,
      isEmpty: assigned.length === 0,
      items: assigned,
      kcalApprox,
      pGrams,
      cGrams,
      fGrams,
      fiberGrams,
      emptyReason:
        assigned.length === 0
          ? input.selectionMode === 'my_food_choice'
            ? 'Cunto dooro.'
            : `Cunto ammaan ah oo ${row.labelSo} ah laguma helin shuruudahaaga.`
          : undefined,
    };
  });

  // Compute exact daily totals from unique assigned items + selected drinks & sides
  const dailyAccountedKeys = new Set<string>();
  let totalKcal = 0;
  let totalP = 0;
  let totalC = 0;
  let totalF = 0;
  let totalFiber = 0;
  let totalGrams = 0;
  let addedOilGrams = 0;

  const accumulate = (it: SyncedMealEntry) => {
    totalKcal += it.kcalApprox;
    totalP += it.pGrams;
    totalC += it.cGrams;
    totalF += it.fGrams;
    totalFiber += it.fiberGrams;
    totalGrams += it.totalGrams;
    addedOilGrams += it.addedOilGrams;
  };

  if (input.selectionMode === 'automatic') {
    for (const ds of daySlots) {
      for (const it of ds.items) accumulate(it);
    }
    for (const dr of pools.drinks) accumulate(dr);
    for (const sd of pools.sides) accumulate(sd);
  } else {
    // In My Food Choice mode, sum EVERY exact customer selection once so totals ALWAYS match the catalog modal!
    for (const it of resolvedItems) {
      if (dailyAccountedKeys.has(it.key)) continue;
      dailyAccountedKeys.add(it.key);
      accumulate(it);
    }
  }

  const hasEstimatedOrProvisional = resolvedItems.some(
    (it) => it.dataQualityStatus === 'estimated' || it.dataQualityStatus === 'provisional',
  );

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    selectionMode: input.selectionMode,
    activeMealPlanningMode: toActiveMealPlanningMode(input.selectionMode),
    frequency,
    dinnerPreference: input.dinnerPreference || 'light',
    goalSummary: {
      targetCalories: safeTargetKcal,
      proteinGrams: safeProtein,
      carbsGrams: safeCarbs,
      fatGrams: safeFat,
    },
    pools,
    daySlots,
    dailyTotals: {
      kcal: Math.round(totalKcal),
      proteinG: round1(totalP),
      carbsG: round1(totalC),
      fatG: round1(totalF),
      fiberG: round1(totalFiber),
      totalGrams: Math.round(totalGrams),
      addedOilGrams: round1(addedOilGrams),
    },
    hasEstimatedOrProvisional,
    warnings: Array.from(warningsSet),
    notices,
  };
}

