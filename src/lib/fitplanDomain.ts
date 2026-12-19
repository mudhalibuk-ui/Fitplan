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
  suugo_tomato_onion_cooked: wrapBase(COOKED_INGREDIENTS.suugo_tomato_onion_cooked, 'estimated', [], [], ['breakfast', 'lunch', 'dinner', 'side']),
};

export interface DomainRecipeItem {
  id: string;
  somaliName: string;
  slot: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  heavy?: boolean;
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
    slot: 'breakfast',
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
    slot: 'snack',
    ingredients: [
      { foodId: 'timir_dates', grams: 24 },
      { foodId: 'caano_whole_fresh', grams: 200 },
    ],
    cookingMethod: 'Cunto fudud oo dhaqameed.',
    oilNote: '0g saliid.',
    cookedWeightMeasured: false,
    dataQualityStatus: 'reference',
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
