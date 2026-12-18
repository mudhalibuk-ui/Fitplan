// Deterministic clinical screening, separated Somali food composition & recipe
// database (including fermented maize-water starter Canjeero batch accounting),
// workout safety filters, and AI output validation shared across server.ts, UI, and tests.

export type AdultGender = 'rag' | 'dumar';
export type GoalType =
  | 'dhimis'
  | 'murqo'
  | 'xoog'
  | 'kordhin'
  | 'caafimaad'
  | 'ilaalin';
export type ActivityKey = 'sedentary' | 'light' | 'moderate' | 'active';
export type FemaleStatusKey =
  | 'none'
  | 'pregnant'
  | 'pregnant_t1'
  | 'pregnant_t2'
  | 'pregnant_t3'
  | 'breastfeeding'
  | 'breastfeeding_0_6'
  | 'breastfeeding_6_plus'
  | 'postpartum'
  | 'csection';

export type FoodState = 'raw' | 'cooked' | 'fermented_starter';

export type RecipeStatus =
  | 'verified_household_recipe'
  | 'database_based_estimate'
  | 'provisional_measurements_required';

export type CanjeeroVariant = 'whole_wheat' | 'white_wheat' | 'mixed_wheat';

export interface AdultDobValidation {
  valid: boolean;
  reason?: string;
  dob?: string;
  birthYear?: number;
  ageYears?: number;
}

export interface ClinicalMetricsInput {
  dob?: string;
  dobDay?: number | string;
  dobMonth?: number | string;
  dobYear?: number | string;
  birthYear?: number | string;
  allowLegacyBirthYear?: boolean;
  gender?: string | null;
  weightKg?: number | string | null;
  heightCm?: number | string | null;
  activityLevel?: string | null;
  goal?: string | null;
  femaleStatus?: string | null;
  barriers?: string[];
}

export interface AdultClinicalMetrics {
  dob: string;
  birthYear: number;
  ageYears: number;
  gender: AdultGender;
  weightKg: number;
  heightCm: number;
  activityLevel: ActivityKey;
  goal: GoalType;
  bmi: number;
  bmiCategorySomali: string;
  bmr: number;
  tdee: number;
  targetCalories: number;
  proteinGrams: number;
  carbGrams: number;
  fatGrams: number;
  fiberGrams: number;
  waterLiters: number;
  burnGoal: number;
  sugarLimitGrams: number;
  oilLimitGrams: number;
  isPregnancyOrLactationProtected: boolean;
  requiresProfessionalReview: boolean;
  clinicalNotices: string[];
  screeningDisclaimer: string;
}

export interface FoodCompositionRecord {
  id: string;
  somaliName: string;
  englishName: string;
  group:
    | 'Canjeero'
    | 'Flour'
    | 'Starter'
    | 'Water'
    | 'Rooti'
    | 'Fuul'
    | 'Digir'
    | 'Cambuulo'
    | 'Misir'
    | 'Bariis'
    | 'Baasto'
    | 'Hilib ari'
    | 'Hilib lo’'
    | 'Digaag'
    | 'Kalluun'
    | 'Ukun'
    | 'Caano'
    | 'Boorash'
    | 'Khudaar'
    | 'Miro'
    | 'Saliid'
    | 'Suugo';
  state: FoodState;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number | null;
  dataSource: string;
  sourceRefId: string;
  preparationMethod: string;
  uncertaintyNote: string;
}

export interface FermentedStarterRecord {
  id: 'maize_water_starter';
  somaliName: string;
  englishName: string;
  dryIngredientId: 'ground_maize_raw';
  liquidIngredientId: 'water_zero_kcal';
  containsWheatFlour: false;
  fermentationMethod: string;
  dryMatterNote: string;
  uncertaintyNote: string;
}

export interface RecipeIngredientSpec {
  foodId: string;
  baseGrams: number;
  cookingMethod: string;
  householdUnitLabel: string;
  gramsPerUnit?: number;
  isAddedOil?: boolean;
}

export interface MealRecipeDefinition {
  id: string;
  somaliName: string;
  englishName: string;
  mealSlot: 'quraac' | 'qado' | 'casho' | 'any';
  status: RecipeStatus;
  cookingMethod: string;
  oilAssumption: string;
  cookedYieldMeasured: boolean;
  estimatedCookedYieldFactor?: number;
  ingredients: RecipeIngredientSpec[];
  notes: string;
}

export interface ComputedIngredientRow {
  foodId: string;
  somaliName: string;
  englishName: string;
  grams: number;
  state: FoodState;
  cookingMethod: string;
  householdMeasure: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  isAddedOil: boolean;
  source: string;
  sourceRefId: string;
}

export interface ComputedMealBreakdown {
  found: boolean;
  mealId: string;
  mealName: string;
  status: RecipeStatus | 'unavailable';
  cookingMethod: string;
  totalEstimatedIngredientWeightG: number;
  totalCookedWeightG: number;
  cookedWeightLabel: string;
  cookedWeightMeasured: boolean;
  servingDescription: string;
  addedOilGrams: number;
  oilAssumptions: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  ingredients: ComputedIngredientRow[];
  sourceSummary: string;
  estimationDisclaimer: string;
}

export interface UnavailableMealBreakdown {
  found: false;
  mealId: string;
  status: 'unavailable';
  message: string;
}

export interface CanjeeroBatchInput {
  variant: CanjeeroVariant;
  wholeWheatFlourGrams?: number | null;
  refinedWheatFlourGrams?: number | null;
  starterDryMaizeGrams?: number | null;
  wetStarterGrams?: number | null;
  batterWaterGrams?: number | null;
  oilAddedGrams?: number | null;
  pieceCount?: number | null;
  finalCookedBatchWeightG?: number | null;
  individualPieceWeightG?: number | null;
  notes?: string;
}

export interface CanjeeroBatchResult {
  recipeId: string;
  variant: CanjeeroVariant;
  status: RecipeStatus;
  griddleOilGrams: number;
  starterIncluded: boolean;
  starterContainsWheat: false;
  starterDryMaizeGrams: number | null;
  starterWaterGrams: number | null;
  batterWaterGrams: number;
  totalFlourGrams: number;
  totalRawSolidsGrams: number;
  totalWaterGrams: number;
  totalBatchKcal: number;
  totalBatchProteinG: number;
  totalBatchCarbsG: number;
  totalBatchFatG: number;
  totalBatchFiberG: number;
  finalCookedBatchWeightG: number | null;
  pieceCount: number | null;
  perCookedGram: {
    kcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  } | null;
  perPiece: {
    basis: 'equal_pieces' | 'measured_individual_weight';
    pieceWeightG: number | null;
    kcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  } | null;
  ingredients: Array<{
    foodId: string;
    somaliName: string;
    grams: number;
    state: FoodState;
    kcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    note: string;
  }>;
  assumptions: string[];
  validationErrors: string[];
}

export interface ExerciseSafetyMetadata {
  key: string;
  name: string;
  instructions: string;
  muscles: string[];
  equipment: string;
  setsReps: string;
  restPeriod: string;
  warmupNote: string;
  cooldownNote: string;
  beginnerAlt: string;
  advancedAlt: string;
  homeAlt: string;
  gymAlt: string;
  safetyLimit: string;
  requiresClinicalClearanceFor: Array<'heart_condition' | 'back_pain' | 'knee_pain' | 'pregnancy' | 'postpartum'>;
  highIntensity?: boolean;
  highImpactKnee?: boolean;
  spinalLoadOrFlexion?: boolean;
  supineLatePregnancy?: boolean;
  postpartumCoreStrain?: boolean;
}

// ---------------------------------------------------------------------------
// 1. STRICT ADULT-ONLY (18+) DOB & REQUIRED PROFILE FIELD VALIDATION
// ---------------------------------------------------------------------------

export function parseDobParts(
  day: number | string | undefined | null,
  month: number | string | undefined | null,
  year: number | string | undefined | null,
): string | null {
  if (day === '' || day === null || day === undefined) return null;
  if (month === '' || month === null || month === undefined) return null;
  if (year === '' || year === null || year === undefined) return null;
  const dNum = Number(day);
  const mNum = Number(month);
  const yNum = Number(year);
  if (!Number.isInteger(dNum) || !Number.isInteger(mNum) || !Number.isInteger(yNum)) {
    return null;
  }
  if (yNum < 1920 || yNum > 2100 || mNum < 1 || mNum > 12 || dNum < 1 || dNum > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(yNum, mNum - 1, dNum));
  if (
    dt.getUTCFullYear() !== yNum ||
    dt.getUTCMonth() !== mNum - 1 ||
    dt.getUTCDate() !== dNum
  ) {
    return null;
  }
  return `${String(yNum).padStart(4, '0')}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
}

export function validateAdultDob(
  dobStr: string | undefined | null,
  referenceDate: Date = new Date(),
): AdultDobValidation {
  const raw = String(dobStr || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) {
    return {
      valid: false,
      reason: 'Fadlan geli taariikhda dhalashada oo dhammaystiran (Maalin, Bil, Sano).',
    };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const normalized = parseDobParts(day, month, year);
  if (!normalized) {
    return {
      valid: false,
      reason: 'Taariikhda dhalashadu sax ma aha (tusaale: Febraayo ma laha 30 maalmood).',
    };
  }

  const refYear = referenceDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth() + 1;
  const refDay = referenceDate.getUTCDate();

  const birthUtc = Date.UTC(year, month - 1, day);
  const todayUtc = Date.UTC(refYear, refMonth - 1, refDay);
  if (birthUtc > todayUtc) {
    return {
      valid: false,
      reason: 'Taariikhda dhalashadu ma noqon karto mustaqbalka.',
    };
  }

  let ageYears = refYear - year;
  if (refMonth < month || (refMonth === month && refDay < day)) {
    ageYears -= 1;
  }

  if (ageYears < 18) {
    return {
      valid: false,
      ageYears,
      dob: normalized,
      birthYear: year,
      reason:
        'FitPlan waxaa loo qorsheeyay dadka waaweyn ee da’doodu tahay 18 sano iyo ka weyn oo keliya. Dadka ka yar 18 sano fadlan ha u adeegsanina qorsheyaasha cunto-dhimista; la tashada dhakhtar.',
    };
  }

  if (ageYears > 105) {
    return {
      valid: false,
      reason: 'Fadlan hubi sanadka dhalashada (da’du waa inay u dhaxaysaa 18 ilaa 105 sano).',
    };
  }

  return {
    valid: true,
    dob: normalized,
    birthYear: year,
    ageYears,
  };
}

export function isLegacyAdultBirthYear(
  birthYear: number | string | undefined | null,
  referenceDate: Date = new Date(),
): { valid: boolean; ageYears?: number; birthYear?: number } {
  if (birthYear === '' || birthYear === null || birthYear === undefined) return { valid: false };
  const y = Number(birthYear);
  const refYear = referenceDate.getUTCFullYear();
  if (!Number.isInteger(y) || y < 1920 || y > refYear - 19) {
    return { valid: false };
  }
  return { valid: true, ageYears: refYear - y, birthYear: y };
}

export function validateProfileAdultEligibility(
  profile: {
    dob?: string;
    dobDay?: number | string;
    dobMonth?: number | string;
    dobYear?: number | string;
    birthYear?: number | string;
  } | null | undefined,
  opts: { allowLegacyBirthYear?: boolean; referenceDate?: Date } = {},
): AdultDobValidation {
  if (!profile || typeof profile !== 'object') {
    return {
      valid: false,
      reason: 'Xogta taariikhda dhalashada (18+) waa waajib.',
    };
  }
  const refDate = opts.referenceDate || new Date();
  let candidateDob = typeof profile.dob === 'string' ? profile.dob.trim() : '';
  if (!candidateDob && (profile.dobYear || profile.dobMonth || profile.dobDay)) {
    const built = parseDobParts(profile.dobDay, profile.dobMonth, profile.dobYear);
    if (!built) {
      return {
        valid: false,
        reason: 'Taariikhda dhalashadu (Maalin, Bil, Sano) sax ma aha.',
      };
    }
    candidateDob = built;
  }

  if (candidateDob) {
    return validateAdultDob(candidateDob, refDate);
  }

  if (opts.allowLegacyBirthYear && profile.birthYear !== undefined && profile.birthYear !== null) {
    const legacy = isLegacyAdultBirthYear(profile.birthYear, refDate);
    if (legacy.valid && legacy.birthYear && legacy.ageYears) {
      return {
        valid: true,
        dob: `${legacy.birthYear}-01-01`,
        birthYear: legacy.birthYear,
        ageYears: legacy.ageYears,
      };
    }
  }

  return {
    valid: false,
    reason: 'Fadlan geli taariikhdaada dhalashada oo buuxda (Maalin, Bil, Sano — 18+ oo keliya).',
  };
}

// Strict parsers: return null on missing, empty, or unrecognized inputs (NO silent defaults)
export function normalizeGoal(raw: unknown): GoalType | null {
  const g = String(raw ?? '').toLowerCase().trim();
  if (!g) return null;
  if (g === 'dhimis' || g === 'loss' || g === 'weight_loss') return 'dhimis';
  if (g === 'murqo' || g === 'muscle') return 'murqo';
  if (g === 'kordhin' || g === 'gain' || g === 'weight_gain') return 'kordhin';
  if (g === 'xoog' || g === 'lean' || g === 'football' || g === 'footballer') return 'xoog';
  if (g === 'caafimaad' || g === 'fitness' || g === 'female_tone') return 'caafimaad';
  if (g === 'ilaalin' || g === 'maintain' || g === 'maintenance') return 'ilaalin';
  return null;
}

export function normalizeGender(raw: unknown): AdultGender | null {
  const g = String(raw ?? '').toLowerCase().trim();
  if (!g) return null;
  if (g === 'dumar' || g === 'female' || g === 'f') return 'dumar';
  if (g === 'rag' || g === 'male' || g === 'm') return 'rag';
  return null;
}

export function normalizeActivityLevel(raw: unknown): ActivityKey | null {
  const a = String(raw ?? '').toLowerCase().trim();
  if (!a) return null;
  if (a === 'sedentary') return 'sedentary';
  if (a === 'light') return 'light';
  if (a === 'moderate') return 'moderate';
  if (a === 'active' || a === 'heavy' || a === 'very_active') return 'active';
  return null;
}

export function parseStrictPositiveNumber(
  raw: unknown,
  minVal: number,
  maxVal: number,
  fieldLabel: string,
): number {
  if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean') {
    throw new Error(`${fieldLabel} waa waajib — fadlan geli qiime sax ah (${minVal}–${maxVal}).`);
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0 || num < minVal || num > maxVal) {
    throw new Error(`${fieldLabel} ma saxna — waa inuu u dhaxeeyaa ${minVal} ilaa ${maxVal}.`);
  }
  return num;
}

export function normalizeFemaleStatus(raw: unknown): FemaleStatusKey {
  const fs = String(raw || 'none').toLowerCase().trim();
  if (
    fs === 'pregnant' ||
    fs === 'pregnant_t1' ||
    fs === 'pregnant_t2' ||
    fs === 'pregnant_t3' ||
    fs === 'breastfeeding' ||
    fs === 'breastfeeding_0_6' ||
    fs === 'breastfeeding_6_plus' ||
    fs === 'postpartum' ||
    fs === 'csection'
  ) {
    return fs;
  }
  if (fs.startsWith('csection') || fs.startsWith('c-section') || fs.startsWith('c_section')) {
    return 'csection';
  }
  if (fs.startsWith('postpartum')) {
    return 'postpartum';
  }
  return 'none';
}

export function classifyAdultBmiSomali(bmi: number): string {
  if (bmi < 18.5) return 'Miisaan Hooseeya (Underweight — Qiyaas Guud)';
  if (bmi < 25) return 'Miisaan Caadi ah (Healthy Range — Qiyaas Guud)';
  if (bmi < 30) return 'Miisaan Dheeraad ah (Overweight — Qiyaas Guud)';
  return 'Cayil (Obesity Range — Qiyaas Guud)';
}

// ---------------------------------------------------------------------------
// 2. DETERMINISTIC ADULT CLINICAL & METABOLIC CALCULATIONS (NO SILENT DEFAULTS)
// ---------------------------------------------------------------------------

export function calculateAdultMetrics(input: ClinicalMetricsInput): AdultClinicalMetrics {
  const ageCheck = validateProfileAdultEligibility(input, {
    allowLegacyBirthYear: Boolean(input.allowLegacyBirthYear),
  });
  if (!ageCheck.valid || !ageCheck.ageYears || !ageCheck.birthYear || !ageCheck.dob) {
    throw new Error(ageCheck.reason || '18+ adult date of birth is required.');
  }

  const gender = normalizeGender(input.gender);
  if (!gender) {
    throw new Error('Jinsiga (rag ama dumar) waa waajib si loogu xisaabiyo Mifflin-St Jeor BMR.');
  }

  const weightKg = parseStrictPositiveNumber(input.weightKg, 35, 250, 'Miisaanka (kg)');
  const heightCm = parseStrictPositiveNumber(input.heightCm, 120, 230, 'Dhererka (cm)');

  const activityLevel = normalizeActivityLevel(input.activityLevel);
  if (!activityLevel) {
    throw new Error(
      'Heerka dhaqdhaqaaqa (sedentary, light, moderate, ama active) waa waajib in si cad loo doorto.',
    );
  }

  const goal = normalizeGoal(input.goal);
  if (!goal) {
    throw new Error(
      'Yoolka (dhimis, murqo, xoog, kordhin, caafimaad, ama ilaalin) waa waajib in si cad loo doorto.',
    );
  }

  const actMap: Record<ActivityKey, number> = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    active: 1.725,
  };
  const multiplier = actMap[activityLevel];

  // Mifflin-St Jeor Adult BMR (planning estimate only)
  const bmr = Math.round(
    10 * weightKg + 6.25 * heightCm - 5 * ageCheck.ageYears + (gender === 'rag' ? 5 : -161),
  );
  const tdee = Math.round(bmr * multiplier);

  const bmiRaw = weightKg / Math.pow(heightCm / 100, 2);
  const bmi = Math.round(bmiRaw * 10) / 10;

  const femaleStatus = gender === 'dumar' ? normalizeFemaleStatus(input.femaleStatus) : 'none';
  const barriers = Array.isArray(input.barriers) ? input.barriers.map((b) => String(b).toLowerCase()) : [];

  const isPregnant =
    femaleStatus === 'pregnant' ||
    femaleStatus === 'pregnant_t1' ||
    femaleStatus === 'pregnant_t2' ||
    femaleStatus === 'pregnant_t3';
  const isBreastfeeding =
    femaleStatus === 'breastfeeding' ||
    femaleStatus === 'breastfeeding_0_6' ||
    femaleStatus === 'breastfeeding_6_plus';
  const isPostpartum = femaleStatus === 'postpartum' || femaleStatus === 'csection';

  const clinicalNotices: string[] = [];
  let requiresProfessionalReview = false;
  let targetCalories = tdee;

  if (isPregnant) {
    requiresProfessionalReview = true;
    // Conservative non-deficit maternal estimate (never automatic weight-loss deficit)
    const extraKcal =
      femaleStatus === 'pregnant_t1'
        ? 0
        : femaleStatus === 'pregnant_t2'
          ? 340
          : femaleStatus === 'pregnant_t3'
            ? 450
            : 150;
    targetCalories = Math.max(1650, tdee + extraKcal);
    clinicalNotices.push(
      'Xaaladda Uurka: Miisaan-dhimis iyo calorie deficit lama oggola xilliga uurka. Kalooriyadan waa qiyaas ilaalin ah oo guud; fadlan la tasho dhakhtarkaaga ama umulisada.',
    );
  } else if (isBreastfeeding) {
    requiresProfessionalReview = true;
    const extraLactation = femaleStatus === 'breastfeeding_6_plus' ? 250 : 330;
    targetCalories = Math.max(1800, tdee + extraLactation);
    clinicalNotices.push(
      'Xaaladda Naas-Nuujinta: Barnaamijkan kama jaro kaloori adag hooyada nuujinaysa si caanaha iyo caafimaadka hooyadu u ilaalsanaadaan. Fadlan la tasho dhakhtar ama khabiir nafaqo.',
    );
  } else if (isPostpartum) {
    requiresProfessionalReview = true;
    targetCalories = Math.max(1650, goal === 'dhimis' ? tdee - 200 : tdee);
    clinicalNotices.push(
      'Dhalmada Kadib / Qalliinka C-Section: Ujeeddadu waa soo-kabasho tartiib ah; jimicsiga iyo cuntada ha noqon kuwo adag iyadoo aan dhakhtar lagala tashan.',
    );
  } else {
    const floorKcal = gender === 'rag' ? 1500 : 1250;
    if (goal === 'dhimis') {
      targetCalories = Math.max(floorKcal, tdee - 500);
    } else if (goal === 'murqo') {
      targetCalories = tdee + 250;
    } else if (goal === 'kordhin') {
      targetCalories = tdee + 450;
    } else if (goal === 'xoog') {
      targetCalories = Math.max(floorKcal, tdee - 150);
    } else {
      targetCalories = tdee;
    }
  }

  if (barriers.includes('heart_condition') || barriers.includes('diabetes')) {
    requiresProfessionalReview = true;
    clinicalNotices.push(
      'Xaalad Caafimaad (Wadnaha / Sonkorta): Qiyaasahan waa hagitaan guud oo keliya. Ha beddelin daawadaada adigoon la tashan dhakhtar.',
    );
  }

  if (barriers.includes('back_pain') || barriers.includes('knee_pain')) {
    requiresProfessionalReview = true;
    clinicalNotices.push(
      'Xanuunka Dhabarka ama Jilbaha: Haddii xanuunku daran yahay ama socdo, fadlan la tasho dhakhtar ama physiotherapist ka hor intaadan jimicsi bilaabin.',
    );
  }

  const proteinFactor =
    isPregnant || isBreastfeeding ? 1.45 : goal === 'murqo' ? 1.85 : goal === 'dhimis' ? 1.65 : 1.5;
  const proteinGrams = Math.round(Math.min(200, Math.max(60, weightKg * proteinFactor)));

  const fatFactor = isPregnant || isBreastfeeding ? 0.9 : 0.8;
  const fatGrams = Math.round(Math.min(115, Math.max(42, weightKg * fatFactor)));

  const remainingKcal = Math.max(440, targetCalories - proteinGrams * 4 - fatGrams * 9);
  const carbGrams = Math.round(remainingKcal / 4);
  const fiberGrams = Math.round(Math.min(38, Math.max(25, (targetCalories / 1000) * 14)));

  const baseWater = (weightKg * 33) / 1000 + (isBreastfeeding ? 0.5 : isPregnant ? 0.3 : 0);
  const waterLiters = Math.round(Math.min(4.2, Math.max(1.8, baseWater)) * 10) / 10;

  let burnGoal = isPregnant || isBreastfeeding || isPostpartum ? 180 : goal === 'dhimis' ? 350 : 250;
  if (barriers.includes('heart_condition')) {
    burnGoal = 160;
  }

  const sugarLimitGrams =
    barriers.includes('diabetes') ? 20 : Math.min(36, Math.round((targetCalories * 0.05) / 4));
  const oilLimitGrams = Math.min(35, Math.round(fatGrams * 0.35));

  return {
    dob: ageCheck.dob,
    birthYear: ageCheck.birthYear,
    ageYears: ageCheck.ageYears,
    gender,
    weightKg,
    heightCm,
    activityLevel,
    goal,
    bmi,
    bmiCategorySomali: classifyAdultBmiSomali(bmi),
    bmr,
    tdee,
    targetCalories,
    proteinGrams,
    carbGrams,
    fatGrams,
    fiberGrams,
    waterLiters,
    burnGoal,
    sugarLimitGrams,
    oilLimitGrams,
    isPregnancyOrLactationProtected: isPregnant || isBreastfeeding,
    requiresProfessionalReview,
    clinicalNotices,
    screeningDisclaimer:
      'BMI-ga iyo kalooriyadu waa qiyaaso qorshayn ah (screening estimates) — ma aha ogaansho caafimaad ama daaweyn.',
  };
}

// ---------------------------------------------------------------------------
// 3. SEPARATED SOMALI FOOD COMPOSITION: RAW, COOKED, STARTER & RECIPES
// ---------------------------------------------------------------------------

export const RAW_INGREDIENTS: Record<string, FoodCompositionRecord> = {
  whole_wheat_flour_raw: {
    id: 'whole_wheat_flour_raw',
    somaliName: 'Bur Qamadi Dhan (Whole-Wheat, cayriin)',
    englishName: 'Whole-Wheat Flour, dry/raw',
    group: 'Flour',
    state: 'raw',
    kcalPer100g: 340,
    proteinPer100g: 13.2,
    carbsPer100g: 72.0,
    fatPer100g: 2.5,
    fiberPer100g: 10.7,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 169720 (Wheat flour, whole-grain)',
    preparationMethod: 'Dry raw flour before mixing with water and starter',
    uncertaintyNote: 'Moisture & milling extraction vary across Somali local mills.',
  },
  white_wheat_flour_raw: {
    id: 'white_wheat_flour_raw',
    somaliName: 'Bur Cad (Refined Wheat Flour, cayriin)',
    englishName: 'All-Purpose White Wheat Flour, dry/raw',
    group: 'Flour',
    state: 'raw',
    kcalPer100g: 364,
    proteinPer100g: 10.3,
    carbsPer100g: 76.3,
    fatPer100g: 1.0,
    fiberPer100g: 2.7,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 169761 (Wheat flour, white, all-purpose)',
    preparationMethod: 'Dry raw refined flour before batter mixing',
    uncertaintyNote: 'Enrichment varies by brand; values represent unenriched/standard flour.',
  },
  ground_maize_raw: {
    id: 'ground_maize_raw',
    somaliName: 'Galley La Shiiday (Ground Maize Flour, cayriin)',
    englishName: 'Whole-Grain Cornmeal / Ground Maize, dry/raw',
    group: 'Starter',
    state: 'raw',
    kcalPer100g: 362,
    proteinPer100g: 8.1,
    carbsPer100g: 76.9,
    fatPer100g: 3.6,
    fiberPer100g: 7.3,
    dataSource: 'USDA FoodData Central / FAO-INFOODS',
    sourceRefId: 'FDC 170288 (Cornmeal, whole-grain, yellow)',
    preparationMethod: 'Machine-ground maize used dry-equivalent in fermented maize-water starter',
    uncertaintyNote: 'White vs yellow maize varieties and sifting alter fibre slightly.',
  },
  water_zero_kcal: {
    id: 'water_zero_kcal',
    somaliName: 'Biyo Nadiif Ah',
    englishName: 'Water (starter & batter hydration)',
    group: 'Water',
    state: 'raw',
    kcalPer100g: 0,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    fiberPer100g: 0,
    dataSource: 'Standard composition',
    sourceRefId: 'WATER-0',
    preparationMethod: 'Used in fermented starter and batter hydration',
    uncertaintyNote: 'Water contributes zero calories and zero macronutrients.',
  },
  saliid_cooking_raw: {
    id: 'saliid_cooking_raw',
    somaliName: 'Saliid Cunto / Saytuun',
    englishName: 'Vegetable / Olive Cooking Oil',
    group: 'Saliid',
    state: 'raw',
    kcalPer100g: 884,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 100.0,
    fiberPer100g: 0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 171413 (Oil, olive/vegetable)',
    preparationMethod: 'Measured separately and added during cooking (0g on owner Canjeero griddle)',
    uncertaintyNote: '1 tsp ≈ 4.5g (~40 kcal); 1 tbsp ≈ 13.5g (~119 kcal).',
  },
  khudaar_mixed_raw: {
    id: 'khudaar_mixed_raw',
    somaliName: 'Khudaar Cusub (Yaanyo, Basal, Ansalaato)',
    englishName: 'Mixed Fresh Salad Vegetables, raw',
    group: 'Khudaar',
    state: 'raw',
    kcalPer100g: 24,
    proteinPer100g: 1.4,
    carbsPer100g: 4.5,
    fatPer100g: 0.2,
    fiberPer100g: 2.1,
    dataSource: 'USDA FoodData Central (composite)',
    sourceRefId: 'FDC composite: tomato/onion/lettuce',
    preparationMethod: 'Washed and sliced fresh/raw side salad',
    uncertaintyNote: 'Exact macro mix depends on proportion of tomato, onion, cabbage, cucumber.',
  },
  miro_mixed_raw: {
    id: 'miro_mixed_raw',
    somaliName: 'Miro (Moos / Babaay / Cambe)',
    englishName: 'Fresh Tropical Fruit Composite (raw)',
    group: 'Miro',
    state: 'raw',
    kcalPer100g: 68,
    proteinPer100g: 0.8,
    carbsPer100g: 17.2,
    fatPer100g: 0.3,
    fiberPer100g: 2.2,
    dataSource: 'USDA FoodData Central (composite)',
    sourceRefId: 'FDC composite: banana/papaya/mango',
    preparationMethod: 'Fresh edible portion without peel',
    uncertaintyNote: 'Banana (~89 kcal/100g) is denser than papaya (~43 kcal/100g).',
  },
};

export const COOKED_INGREDIENTS: Record<string, FoodCompositionRecord> = {
  rooti_wheat_cooked: {
    id: 'rooti_wheat_cooked',
    somaliName: 'Rooti Qamadi (duban)',
    englishName: 'Wheat Bread, baked',
    group: 'Rooti',
    state: 'cooked',
    kcalPer100g: 252,
    proteinPer100g: 9.0,
    carbsPer100g: 46.5,
    fatPer100g: 3.1,
    fiberPer100g: 4.2,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 172686 (Bread, wheat)',
    preparationMethod: 'Baked loaf/roll',
    uncertaintyNote: 'Local bakery oil/sugar recipes vary; white bread has less fibre (~2.7g/100g).',
  },
  fuul_fava_cooked: {
    id: 'fuul_fava_cooked',
    somaliName: 'Fuul Karsan (saliid la’aan)',
    englishName: 'Fava / Broad Beans, boiled',
    group: 'Fuul',
    state: 'cooked',
    kcalPer100g: 110,
    proteinPer100g: 7.6,
    carbsPer100g: 19.7,
    fatPer100g: 0.4,
    fiberPer100g: 5.4,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 175199 (Broadbeans, mature, cooked, boiled)',
    preparationMethod: 'Boiled without added oil (oil tracked separately)',
    uncertaintyNote: 'Household mash thickness & water content affect weight per cup.',
  },
  digir_kidney_cooked: {
    id: 'digir_kidney_cooked',
    somaliName: 'Digir Cas Karsan (saliid la’aan)',
    englishName: 'Red Kidney / Common Beans, boiled',
    group: 'Digir',
    state: 'cooked',
    kcalPer100g: 127,
    proteinPer100g: 8.7,
    carbsPer100g: 22.8,
    fatPer100g: 0.5,
    fiberPer100g: 6.4,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 173740 (Beans, kidney, red, boiled)',
    preparationMethod: 'Boiled plain without oil',
    uncertaintyNote: 'Cowpeas (digir cad) differ slightly (~116 kcal/100g cooked).',
  },
  cambuulo_cooked: {
    id: 'cambuulo_cooked',
    somaliName: 'Cambuulo (Digir & Galley Karsan, saliid/sonkor la’aan)',
    englishName: 'Cooked Beans & Whole Maize Mix (Cambuulo base)',
    group: 'Cambuulo',
    state: 'cooked',
    kcalPer100g: 118,
    proteinPer100g: 5.6,
    carbsPer100g: 22.4,
    fatPer100g: 0.9,
    fiberPer100g: 5.1,
    dataSource: 'Calculated composite (USDA FDC kidney beans + boiled maize kernels)',
    sourceRefId: 'CALC-CAMBUULO-50-50',
    preparationMethod: 'Plain boiled ~50% beans / ~50% maize kernels (oil & sugar counted separately)',
    uncertaintyNote: 'Traditional serving often adds ghee/sesame oil and sugar, increasing kcal sharply.',
  },
  misir_lentils_cooked: {
    id: 'misir_lentils_cooked',
    somaliName: 'Misir Karsan (Lentils, saliid la’aan)',
    englishName: 'Brown/Red Lentils, boiled',
    group: 'Misir',
    state: 'cooked',
    kcalPer100g: 116,
    proteinPer100g: 9.0,
    carbsPer100g: 20.1,
    fatPer100g: 0.4,
    fiberPer100g: 7.9,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 172421 (Lentils, mature seeds, cooked, boiled)',
    preparationMethod: 'Boiled without added oil',
    uncertaintyNote: 'Soup consistency varies by water ratio; oil is logged separately.',
  },
  bariis_basmati_cooked: {
    id: 'bariis_basmati_cooked',
    somaliName: 'Bariis Basmati Cad Karsan (saliid la’aan)',
    englishName: 'White Long-Grain / Basmati Rice, boiled',
    group: 'Bariis',
    state: 'cooked',
    kcalPer100g: 130,
    proteinPer100g: 2.7,
    carbsPer100g: 28.2,
    fatPer100g: 0.3,
    fiberPer100g: 0.4,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 168878 (Rice, white, long-grain, cooked)',
    preparationMethod: 'Plain steamed/boiled (spices negligible; oil tracked separately)',
    uncertaintyNote: 'Somali Bariis Iskukaris cooked in oil/fat has significantly higher calories per 100g.',
  },
  baasto_spaghetti_cooked: {
    id: 'baasto_spaghetti_cooked',
    somaliName: 'Baasto / Spaghetti Karsan (saliid la’aan)',
    englishName: 'Spaghetti / Pasta, cooked',
    group: 'Baasto',
    state: 'cooked',
    kcalPer100g: 158,
    proteinPer100g: 5.8,
    carbsPer100g: 30.9,
    fatPer100g: 0.9,
    fiberPer100g: 1.8,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 169737 (Pasta, cooked, unenriched)',
    preparationMethod: 'Boiled in water (100g dry ≈ 220–240g cooked)',
    uncertaintyNote: 'Sauce and frying oil must be accounted for separately.',
  },
  hilib_ari_cooked: {
    id: 'hilib_ari_cooked',
    somaliName: 'Hilib Ari (baruur yar, karsan)',
    englishName: 'Goat Meat, cooked/roasted/braised',
    group: 'Hilib ari',
    state: 'cooked',
    kcalPer100g: 143,
    proteinPer100g: 27.1,
    carbsPer100g: 0.0,
    fatPer100g: 3.0,
    fiberPer100g: 0.0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 173869 (Game meat, goat, cooked, roasted)',
    preparationMethod: 'Trimmed lean goat meat, braised or roasted without extra oil',
    uncertaintyNote: 'Untrimmed goat cuts or fried Somali suqaar contain more fat/oil.',
  },
  hilib_lo_cooked: {
    id: 'hilib_lo_cooked',
    somaliName: 'Hilib Lo’ (baruur yar, karsan)',
    englishName: 'Lean Beef, braised/cooked',
    group: 'Hilib lo’',
    state: 'cooked',
    kcalPer100g: 215,
    proteinPer100g: 27.5,
    carbsPer100g: 0.0,
    fatPer100g: 11.2,
    fiberPer100g: 0.0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 174036 (Beef, lean, braised/cooked avg)',
    preparationMethod: 'Stewed/braised beef (distinct from leaner goat meat)',
    uncertaintyNote: 'Fatty cuts can reach 260–320 kcal/100g cooked.',
  },
  digaag_skinless_cooked: {
    id: 'digaag_skinless_cooked',
    somaliName: 'Digaag (maqaar la’aan, duban)',
    englishName: 'Chicken Breast, roasted, skinless',
    group: 'Digaag',
    state: 'cooked',
    kcalPer100g: 165,
    proteinPer100g: 31.0,
    carbsPer100g: 0.0,
    fatPer100g: 3.6,
    fiberPer100g: 0.0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 171477 (Chicken, breast, meat only, roasted)',
    preparationMethod: 'Roasted/grilled without skin (oil tracked separately)',
    uncertaintyNote: 'Skin-on thighs or fried chicken have higher fat and energy density.',
  },
  kalluun_grilled_cooked: {
    id: 'kalluun_grilled_cooked',
    somaliName: 'Kalluun Duban (baruur yar)',
    englishName: 'Marine Fish / Tuna / Kingfish, grilled/baked',
    group: 'Kalluun',
    state: 'cooked',
    kcalPer100g: 144,
    proteinPer100g: 28.0,
    carbsPer100g: 0.0,
    fatPer100g: 3.2,
    fiberPer100g: 0.0,
    dataSource: 'USDA FoodData Central / FAO Marine FCT',
    sourceRefId: 'FDC 175159 / FAO Fish avg',
    preparationMethod: 'Grilled or oven-baked edible flesh (deep-frying adds absorbed oil)',
    uncertaintyNote: 'Species varies across Somali coastal catch (kingfish, tuna, grouper).',
  },
  ukun_boiled_cooked: {
    id: 'ukun_boiled_cooked',
    somaliName: 'Ukun La Kariyey (qolofta la’aan)',
    englishName: 'Whole Chicken Egg, boiled/cooked',
    group: 'Ukun',
    state: 'cooked',
    kcalPer100g: 147,
    proteinPer100g: 12.6,
    carbsPer100g: 1.1,
    fatPer100g: 9.9,
    fiberPer100g: 0.0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 173424 (Egg, whole, cooked, hard-boiled)',
    preparationMethod: 'Boiled edible egg (~50g per medium egg)',
    uncertaintyNote: 'Pan-frying adds oil calories which must be tracked separately.',
  },
  caano_whole_fresh: {
    id: 'caano_whole_fresh',
    somaliName: 'Caano Lo’ / Caano Cusub (3.25% dufan)',
    englishName: 'Whole Milk (fluid)',
    group: 'Caano',
    state: 'cooked',
    kcalPer100g: 61,
    proteinPer100g: 3.2,
    carbsPer100g: 4.8,
    fatPer100g: 3.3,
    fiberPer100g: 0.0,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 171265 (Milk, whole, 3.25% milkfat)',
    preparationMethod: 'Pasteurized/boiled liquid milk (1 cup 240ml ≈ 244g)',
    uncertaintyNote: 'Camel milk ranges ~50–62 kcal/100g seasonally.',
  },
  boorash_water_cooked: {
    id: 'boorash_water_cooked',
    somaliName: 'Boorash / Oats Biyo Lagu Kariyey',
    englishName: 'Oatmeal Porridge, cooked with water',
    group: 'Boorash',
    state: 'cooked',
    kcalPer100g: 71,
    proteinPer100g: 2.5,
    carbsPer100g: 12.0,
    fatPer100g: 1.5,
    fiberPer100g: 1.7,
    dataSource: 'USDA FoodData Central',
    sourceRefId: 'FDC 173905 (Oats, regular/quick, cooked with water)',
    preparationMethod: 'Simmered in water without sugar or milk (milk tracked separately)',
    uncertaintyNote: 'Porridge cooked with milk/sugar/ghee has higher calories.',
  },
  suugo_tomato_onion_cooked: {
    id: 'suugo_tomato_onion_cooked',
    somaliName: 'Suugo Yaanyo & Basal (saliid la’aan/yar)',
    englishName: 'Light Tomato-Onion Sauce base',
    group: 'Suugo',
    state: 'cooked',
    kcalPer100g: 36,
    proteinPer100g: 1.3,
    carbsPer100g: 7.4,
    fatPer100g: 0.2,
    fiberPer100g: 1.6,
    dataSource: 'Calculated base recipe (tomato, onion, garlic; oil tracked separately)',
    sourceRefId: 'CALC-SUUGO-BASE',
    preparationMethod: 'Simmered tomatoes, onions, garlic, herbs (cooking oil NOT hidden here)',
    uncertaintyNote: 'Adding 1 tbsp cooking oil increases sauce energy by ~119 kcal.',
  },
};

export const FERMENTED_STARTERS: Record<'maize_water_starter', FermentedStarterRecord> = {
  maize_water_starter: {
    id: 'maize_water_starter',
    somaliName: 'Khamiirka Galley & Biyo (Starter)',
    englishName: 'Fermented Ground-Maize & Water Starter (No Wheat)',
    dryIngredientId: 'ground_maize_raw',
    liquidIngredientId: 'water_zero_kcal',
    containsWheatFlour: false,
    fermentationMethod:
      'Machine-ground maize (galley la shiiday) mixed with water only and left to ferment as starter; NO wheat flour is added to the starter.',
    dryMatterNote:
      'Nutrition counts dry ground-maize solids EXACTLY ONCE; starter water adds 0 kcal. Do not double-count starter maize as fresh flour.',
    uncertaintyNote:
      'Minor fermentation losses (CO2/organic acids) are not lab-measured; values assume negligible calorie loss vs dry maize input.',
  },
};

// Unified flat map keyed by canonical IDs (plus backward-compatible aliases for non-generic foods)
export const SOMALI_FOOD_COMPOSITION: Record<string, FoodCompositionRecord> = {
  ...RAW_INGREDIENTS,
  ...COOKED_INGREDIENTS,
  // Backward-compatible aliases pointing to distinct records (no generic canjeero substitution!)
  rooti: COOKED_INGREDIENTS.rooti_wheat_cooked,
  fuul: COOKED_INGREDIENTS.fuul_fava_cooked,
  digir: COOKED_INGREDIENTS.digir_kidney_cooked,
  bariis: COOKED_INGREDIENTS.bariis_basmati_cooked,
  baasto: COOKED_INGREDIENTS.baasto_spaghetti_cooked,
  hilib_ari: COOKED_INGREDIENTS.hilib_ari_cooked,
  hilib_lo: COOKED_INGREDIENTS.hilib_lo_cooked,
  hilib: COOKED_INGREDIENTS.hilib_lo_cooked,
  digaag: COOKED_INGREDIENTS.digaag_skinless_cooked,
  kalluun: COOKED_INGREDIENTS.kalluun_grilled_cooked,
  ukun: COOKED_INGREDIENTS.ukun_boiled_cooked,
  caano: COOKED_INGREDIENTS.caano_whole_fresh,
  boorash: COOKED_INGREDIENTS.boorash_water_cooked,
  khudaar: RAW_INGREDIENTS.khudaar_mixed_raw,
  miro: RAW_INGREDIENTS.miro_mixed_raw,
  saliid: RAW_INGREDIENTS.saliid_cooking_raw,
  suugo: COOKED_INGREDIENTS.suugo_tomato_onion_cooked,
};

// ---------------------------------------------------------------------------
// 4. DEDICATED SOMALI CANJEERO BATCH & SERVING CALCULATOR (NO GRIDDLE OIL)
// ---------------------------------------------------------------------------

export function calculateCanjeeroBatch(input: CanjeeroBatchInput): CanjeeroBatchResult {
  const errors: string[] = [];
  const assumptions: string[] = [];

  const wwG = Number(input.wholeWheatFlourGrams ?? 0);
  const rfG = Number(input.refinedWheatFlourGrams ?? 0);
  const oilG = Number(input.oilAddedGrams ?? 0);
  const batterWaterG = Number(input.batterWaterGrams ?? 0);

  if (!Number.isFinite(wwG) || wwG < 0) errors.push('Whole-wheat flour grams cannot be negative.');
  if (!Number.isFinite(rfG) || rfG < 0) errors.push('Refined white-wheat flour grams cannot be negative.');
  if (!Number.isFinite(oilG) || oilG < 0) errors.push('Added oil grams cannot be negative.');
  if (!Number.isFinite(batterWaterG) || batterWaterG < 0) errors.push('Batter water grams cannot be negative.');

  const totalFlourGrams = Math.max(0, wwG) + Math.max(0, rfG);
  if (totalFlourGrams <= 0) {
    errors.push('Fadlan geli miisaanka burka (whole-wheat iyo/ama bur cad).');
  }

  // Starter dry-matter accounting (NEVER double-count maize, NEVER add water kcal, NEVER invent missing dry eq.)
  const hasWetStarter =
    input.wetStarterGrams !== undefined && input.wetStarterGrams !== null && Number(input.wetStarterGrams) > 0;
  const hasDryMaize =
    input.starterDryMaizeGrams !== undefined &&
    input.starterDryMaizeGrams !== null &&
    Number(input.starterDryMaizeGrams) >= 0;

  let starterDryMaizeGrams: number | null = null;
  let starterWaterGrams: number | null = null;
  let isProvisional = false;

  if (hasWetStarter && !hasDryMaize) {
    isProvisional = true;
    assumptions.push(
      'Khamiirka qoyan (wet starter) waa la qoray laakiin miisaanka galleyga qallalan (dry ground-maize equivalent) lama cabbirin — cunto-karintani waa provisional.',
    );
  } else if (hasDryMaize) {
    const dryM = Number(input.starterDryMaizeGrams);
    if (!Number.isFinite(dryM) || dryM < 0) {
      errors.push('Starter dry maize grams cannot be negative.');
    } else if (hasWetStarter) {
      const wetS = Number(input.wetStarterGrams);
      if (wetS < dryM) {
        errors.push('Miisaanka khamiirka qoyan (wet starter) kama yaraan karo galleyga qallalan ee ku jira.');
      } else {
        starterDryMaizeGrams = dryM;
        starterWaterGrams = Math.round((wetS - dryM) * 10) / 10;
      }
    } else {
      starterDryMaizeGrams = dryM;
      starterWaterGrams = 0;
    }
  }

  const ingredients: CanjeeroBatchResult['ingredients'] = [];
  let totalKcal = 0;
  let totalP = 0;
  let totalC = 0;
  let totalF = 0;
  let totalFib = 0;

  const pushIng = (rec: FoodCompositionRecord, grams: number, note: string) => {
    if (grams <= 0) return;
    const factor = grams / 100;
    const kcal = Math.round(rec.kcalPer100g * factor * 10) / 10;
    const p = Math.round(rec.proteinPer100g * factor * 10) / 10;
    const c = Math.round(rec.carbsPer100g * factor * 10) / 10;
    const f = Math.round(rec.fatPer100g * factor * 10) / 10;
    const fib = Math.round((rec.fiberPer100g ?? 0) * factor * 10) / 10;
    totalKcal += kcal;
    totalP += p;
    totalC += c;
    totalF += f;
    totalFib += fib;
    ingredients.push({
      foodId: rec.id,
      somaliName: rec.somaliName,
      grams: Math.round(grams * 10) / 10,
      state: rec.state,
      kcal,
      proteinG: p,
      carbsG: c,
      fatG: f,
      fiberG: fib,
      note,
    });
  };

  if (wwG > 0) pushIng(RAW_INGREDIENTS.whole_wheat_flour_raw, wwG, 'Fresh batter flour (counted once)');
  if (rfG > 0) pushIng(RAW_INGREDIENTS.white_wheat_flour_raw, rfG, 'Fresh batter flour (counted once)');
  if (starterDryMaizeGrams !== null && starterDryMaizeGrams > 0) {
    pushIng(
      RAW_INGREDIENTS.ground_maize_raw,
      starterDryMaizeGrams,
      'Dry ground-maize equivalent from fermented maize-water starter (NO wheat in starter; counted once)',
    );
  }
  if (starterWaterGrams !== null && starterWaterGrams > 0) {
    pushIng(RAW_INGREDIENTS.water_zero_kcal, starterWaterGrams, 'Starter water (0 kcal)');
  }
  if (batterWaterG > 0) {
    pushIng(RAW_INGREDIENTS.water_zero_kcal, batterWaterG, 'Batter hydration water (0 kcal)');
  }
  if (oilG > 0) {
    pushIng(RAW_INGREDIENTS.saliid_cooking_raw, oilG, 'Oil explicitly added to batch');
  } else {
    assumptions.push('0g saliid birta lagu shubo (owner method: bilaa saliid).');
  }

  const totalRawSolidsGrams =
    Math.max(0, wwG) + Math.max(0, rfG) + (starterDryMaizeGrams || 0) + Math.max(0, oilG);
  const totalWaterGrams = (starterWaterGrams || 0) + Math.max(0, batterWaterG);

  const pieceCount =
    input.pieceCount !== undefined && input.pieceCount !== null && Number(input.pieceCount) > 0
      ? Math.round(Number(input.pieceCount))
      : null;
  const finalCookedBatchWeightG =
    input.finalCookedBatchWeightG !== undefined &&
    input.finalCookedBatchWeightG !== null &&
    Number(input.finalCookedBatchWeightG) > 0
      ? Number(input.finalCookedBatchWeightG)
      : null;
  const individualPieceWeightG =
    input.individualPieceWeightG !== undefined &&
    input.individualPieceWeightG !== null &&
    Number(input.individualPieceWeightG) > 0
      ? Number(input.individualPieceWeightG)
      : null;

  if (!pieceCount && !finalCookedBatchWeightG) {
    isProvisional = true;
    assumptions.push(
      'Tirada xabbadaha canjeerada ama miisaanka guud ee bislaaday (cooked yield) lama cabbirin — qiimaha xabbadkiiba lama sheegi karo ilaa la cabbiro.',
    );
  }

  const status: RecipeStatus = isProvisional
    ? 'provisional_measurements_required'
    : 'verified_household_recipe';

  let perCookedGram: CanjeeroBatchResult['perCookedGram'] = null;
  if (finalCookedBatchWeightG) {
    perCookedGram = {
      kcal: Math.round((totalKcal / finalCookedBatchWeightG) * 100) / 100,
      proteinG: Math.round((totalP / finalCookedBatchWeightG) * 1000) / 1000,
      carbsG: Math.round((totalC / finalCookedBatchWeightG) * 1000) / 1000,
      fatG: Math.round((totalF / finalCookedBatchWeightG) * 1000) / 1000,
      fiberG: Math.round((totalFib / finalCookedBatchWeightG) * 1000) / 1000,
    };
  }

  let perPiece: CanjeeroBatchResult['perPiece'] = null;
  if (individualPieceWeightG && perCookedGram) {
    perPiece = {
      basis: 'measured_individual_weight',
      pieceWeightG: individualPieceWeightG,
      kcal: Math.round(perCookedGram.kcal * individualPieceWeightG * 10) / 10,
      proteinG: Math.round(perCookedGram.proteinG * individualPieceWeightG * 10) / 10,
      carbsG: Math.round(perCookedGram.carbsG * individualPieceWeightG * 10) / 10,
      fatG: Math.round(perCookedGram.fatG * individualPieceWeightG * 10) / 10,
      fiberG: Math.round(perCookedGram.fiberG * individualPieceWeightG * 10) / 10,
    };
  } else if (pieceCount) {
    perPiece = {
      basis: 'equal_pieces',
      pieceWeightG: finalCookedBatchWeightG ? Math.round((finalCookedBatchWeightG / pieceCount) * 10) / 10 : null,
      kcal: Math.round((totalKcal / pieceCount) * 10) / 10,
      proteinG: Math.round((totalP / pieceCount) * 10) / 10,
      carbsG: Math.round((totalC / pieceCount) * 10) / 10,
      fatG: Math.round((totalF / pieceCount) * 10) / 10,
      fiberG: Math.round((totalFib / pieceCount) * 10) / 10,
    };
  }

  if (starterDryMaizeGrams !== null) {
    assumptions.push(
      'Maize starter solids counted once; fermentation CO2/acid losses assumed minor (not lab-tested).',
    );
  }
  if (input.notes) assumptions.push(stripHtmlTags(input.notes, 180));

  return {
    recipeId: `canjeero_${input.variant}`,
    variant: input.variant,
    status,
    griddleOilGrams: Math.max(0, oilG),
    starterIncluded: Boolean(hasWetStarter || (starterDryMaizeGrams !== null && starterDryMaizeGrams > 0)),
    starterContainsWheat: false,
    starterDryMaizeGrams,
    starterWaterGrams,
    batterWaterGrams: Math.max(0, batterWaterG),
    totalFlourGrams: Math.round(totalFlourGrams * 10) / 10,
    totalRawSolidsGrams: Math.round(totalRawSolidsGrams * 10) / 10,
    totalWaterGrams: Math.round(totalWaterGrams * 10) / 10,
    totalBatchKcal: Math.round(totalKcal * 10) / 10,
    totalBatchProteinG: Math.round(totalP * 10) / 10,
    totalBatchCarbsG: Math.round(totalC * 10) / 10,
    totalBatchFatG: Math.round(totalF * 10) / 10,
    totalBatchFiberG: Math.round(totalFib * 10) / 10,
    finalCookedBatchWeightG,
    pieceCount,
    perCookedGram,
    perPiece,
    ingredients,
    assumptions,
    validationErrors: errors,
  };
}

// ---------------------------------------------------------------------------
// 5. EXPLICIT MEAL RECIPES (NO GENERIC CANJEERO FALLBACK, NO SILENT MAPPING)
// ---------------------------------------------------------------------------

export const MEAL_RECIPES: Record<string, MealRecipeDefinition> = {
  canjeero_whole_wheat_ukun: {
    id: 'canjeero_whole_wheat_ukun',
    somaliName: 'Canjeero Qamadi Dhan (bilaa saliid birta) + Ukun & Suugo',
    englishName: 'Whole-Wheat Somali Canjeero (maize-water starter, no griddle oil) + Egg & Light Sauce',
    mealSlot: 'quraac',
    status: 'provisional_measurements_required',
    cookingMethod: 'Canjeero bir lagu dubay bilaa saliid + ukun la kariyey/suugo khafiif ah',
    oilAssumption: '0g saliid birta canjeerada; 4.5g (1 qaaddo yar) saliid oo suugada lagu kariyey.',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'whole_wheat_flour_raw', baseGrams: 55, cookingMethod: 'Raw dry flour in batter', householdUnitLabel: 'qoob/miisaan qallalan', gramsPerUnit: 55 },
      { foodId: 'ground_maize_raw', baseGrams: 10, cookingMethod: 'Dry maize eq. in fermented starter (no wheat)', householdUnitLabel: 'qayb khamiir qallalan', gramsPerUnit: 10 },
      { foodId: 'ukun_boiled_cooked', baseGrams: 100, cookingMethod: 'Karin (boiled)', householdUnitLabel: 'xabbo', gramsPerUnit: 50 },
      { foodId: 'suugo_tomato_onion_cooked', baseGrams: 60, cookingMethod: 'Karin fudud', householdUnitLabel: 'malqacad weyn', gramsPerUnit: 30 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 80, cookingMethod: 'Qayriin', householdUnitLabel: 'koob yar', gramsPerUnit: 80 },
      { foodId: 'saliid_cooking_raw', baseGrams: 4.5, cookingMethod: 'Karinta suugada oo keliya', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: 'Provisional household portion until customer measures exact starter dry-maize ratio & batch piece yield.',
  },
  canjeero_white_wheat_ukun: {
    id: 'canjeero_white_wheat_ukun',
    somaliName: 'Canjeero Bur Cad (bilaa saliid birta) + Ukun & Suugo',
    englishName: 'Refined White-Wheat Somali Canjeero (maize-water starter, no griddle oil) + Egg & Light Sauce',
    mealSlot: 'quraac',
    status: 'provisional_measurements_required',
    cookingMethod: 'Canjeero bir lagu dubay bilaa saliid + ukun & suugo yar',
    oilAssumption: '0g saliid birta canjeerada; 4.5g (1 qaaddo yar) saliid oo suugada lagu kariyey.',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'white_wheat_flour_raw', baseGrams: 55, cookingMethod: 'Raw dry refined flour in batter', householdUnitLabel: 'qoob/miisaan qallalan', gramsPerUnit: 55 },
      { foodId: 'ground_maize_raw', baseGrams: 10, cookingMethod: 'Dry maize eq. in fermented starter (no wheat)', householdUnitLabel: 'qayb khamiir qallalan', gramsPerUnit: 10 },
      { foodId: 'ukun_boiled_cooked', baseGrams: 100, cookingMethod: 'Karin (boiled)', householdUnitLabel: 'xabbo', gramsPerUnit: 50 },
      { foodId: 'suugo_tomato_onion_cooked', baseGrams: 60, cookingMethod: 'Karin fudud', householdUnitLabel: 'malqacad weyn', gramsPerUnit: 30 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 80, cookingMethod: 'Qayriin', householdUnitLabel: 'koob yar', gramsPerUnit: 80 },
      { foodId: 'saliid_cooking_raw', baseGrams: 4.5, cookingMethod: 'Karinta suugada oo keliya', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: 'Refined flour variant chosen by user preference — not restricted by weight goal.',
  },
  canjeero_mixed_wheat_ukun: {
    id: 'canjeero_mixed_wheat_ukun',
    somaliName: 'Canjeero Isku-dhafan (Qamadi Dhan + Bur Cad, bilaa saliid birta) + Ukun',
    englishName: 'Mixed Whole/White-Wheat Somali Canjeero (maize-water starter, no griddle oil) + Egg',
    mealSlot: 'quraac',
    status: 'provisional_measurements_required',
    cookingMethod: 'Canjeero bir lagu dubay bilaa saliid + ukun & suugo',
    oilAssumption: '0g saliid birta canjeerada; 4.5g (1 qaaddo yar) saliid suugada.',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'whole_wheat_flour_raw', baseGrams: 27.5, cookingMethod: 'Raw dry flour (50% mix)', householdUnitLabel: 'miisaan qallalan', gramsPerUnit: 27.5 },
      { foodId: 'white_wheat_flour_raw', baseGrams: 27.5, cookingMethod: 'Raw dry flour (50% mix)', householdUnitLabel: 'miisaan qallalan', gramsPerUnit: 27.5 },
      { foodId: 'ground_maize_raw', baseGrams: 10, cookingMethod: 'Dry maize eq. in fermented starter (no wheat)', householdUnitLabel: 'qayb khamiir qallalan', gramsPerUnit: 10 },
      { foodId: 'ukun_boiled_cooked', baseGrams: 100, cookingMethod: 'Karin (boiled)', householdUnitLabel: 'xabbo', gramsPerUnit: 50 },
      { foodId: 'suugo_tomato_onion_cooked', baseGrams: 60, cookingMethod: 'Karin fudud', householdUnitLabel: 'malqacad weyn', gramsPerUnit: 30 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 80, cookingMethod: 'Qayriin', householdUnitLabel: 'koob yar', gramsPerUnit: 80 },
      { foodId: 'saliid_cooking_raw', baseGrams: 4.5, cookingMethod: 'Karinta suugada', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: '50/50 blend assumption; adjust with calculateCanjeeroBatch() for exact household flour ratios.',
  },
  fuul_rooti: {
    id: 'fuul_rooti',
    somaliName: 'Fuul & Rooti iyo Khudaar',
    englishName: 'Cooked Fava Beans with Wheat Bread & Fresh Salad',
    mealSlot: 'quraac',
    status: 'database_based_estimate',
    cookingMethod: 'Fuul karsan oo basasha iyo yaanyada lagu daray + rooti',
    oilAssumption: '9g (~2 qaaddo yar) saliid saytuun ama cunto oo fuulka lagu darsaday.',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'fuul_fava_cooked', baseGrams: 180, cookingMethod: 'Karsan (boiled)', householdUnitLabel: 'koob', gramsPerUnit: 170 },
      { foodId: 'rooti_wheat_cooked', baseGrams: 80, cookingMethod: 'Duban (baked)', householdUnitLabel: 'jeex', gramsPerUnit: 40 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 110, cookingMethod: 'Qayriin', householdUnitLabel: 'saxan yar', gramsPerUnit: 110 },
      { foodId: 'saliid_cooking_raw', baseGrams: 9, cookingMethod: 'Kordhin (drizzle)', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: 'Oil tracked separately from plain boiled fava beans.',
  },
  boorash_caano: {
    id: 'boorash_caano',
    somaliName: 'Boorash (Oats), Caano & Miro',
    englishName: 'Oatmeal Porridge with Whole Milk, Fruit & Boiled Egg',
    mealSlot: 'quraac',
    status: 'database_based_estimate',
    cookingMethod: 'Boorash biyo lagu kariyay + caano + miro cusub',
    oilAssumption: '0g saliid (dufanka waxaa laga helaa caanaha iyo ukunta).',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'boorash_water_cooked', baseGrams: 240, cookingMethod: 'Karsan (porridge)', householdUnitLabel: 'koob', gramsPerUnit: 200 },
      { foodId: 'caano_whole_fresh', baseGrams: 180, cookingMethod: 'Diirran/Fresh', householdUnitLabel: 'koob', gramsPerUnit: 240 },
      { foodId: 'miro_mixed_raw', baseGrams: 110, cookingMethod: 'Cusub', householdUnitLabel: 'xabbo/koob', gramsPerUnit: 100 },
      { foodId: 'ukun_boiled_cooked', baseGrams: 50, cookingMethod: 'Karsan (boiled)', householdUnitLabel: 'xabbo', gramsPerUnit: 50 },
    ],
    notes: 'No added sugar included; track honey/sugar separately if used.',
  },
  bariis_digaag: {
    id: 'bariis_digaag',
    somaliName: 'Bariis, Digaag Duban & Khudaar',
    englishName: 'Boiled Basmati Rice, Grilled Skinless Chicken, Sauce & Salad',
    mealSlot: 'qado',
    status: 'database_based_estimate',
    cookingMethod: 'Digaag duban (maqaar la’aan) + bariis xawaash leh + ansalaato & suugo',
    oilAssumption: '7g (~1.5 qaaddo yar) saliid oo bariiska iyo suugada lagu kariyay.',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'digaag_skinless_cooked', baseGrams: 150, cookingMethod: 'Dubid', householdUnitLabel: 'cad', gramsPerUnit: 150 },
      { foodId: 'bariis_basmati_cooked', baseGrams: 180, cookingMethod: 'Karsan', householdUnitLabel: 'koob', gramsPerUnit: 150 },
      { foodId: 'suugo_tomato_onion_cooked', baseGrams: 60, cookingMethod: 'Karsan', householdUnitLabel: 'malqacad weyn', gramsPerUnit: 30 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 130, cookingMethod: 'Qayriin', householdUnitLabel: 'saxan', gramsPerUnit: 120 },
      { foodId: 'saliid_cooking_raw', baseGrams: 7, cookingMethod: 'Karinta', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: 'Separate oil entry reflects light household preparation.',
  },
  baasto_hilib_lo: {
    id: 'baasto_hilib_lo',
    somaliName: 'Baasto, Hilib Lo’ & Suugo',
    englishName: 'Cooked Spaghetti with Lean Beef, Tomato-Onion Sauce & Salad',
    mealSlot: 'qado',
    status: 'database_based_estimate',
    cookingMethod: 'Baasto la kariyay + hilib lo’ baruur yar + suugo yaanyo',
    oilAssumption: '7g (~1.5 qaaddo yar) saliid oo suugada iyo hilibka lagu kariyay.',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'baasto_spaghetti_cooked', baseGrams: 170, cookingMethod: 'Karsan', householdUnitLabel: 'koob', gramsPerUnit: 140 },
      { foodId: 'hilib_lo_cooked', baseGrams: 130, cookingMethod: 'Karin/shiilid yar', householdUnitLabel: 'saxan yar', gramsPerUnit: 130 },
      { foodId: 'suugo_tomato_onion_cooked', baseGrams: 80, cookingMethod: 'Karsan', householdUnitLabel: 'malqacad weyn', gramsPerUnit: 30 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 120, cookingMethod: 'Qayriin', householdUnitLabel: 'saxan', gramsPerUnit: 120 },
      { foodId: 'saliid_cooking_raw', baseGrams: 7, cookingMethod: 'Karinta suugada', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: 'Uses beef record specifically; use hilib_ari_bariis for goat meat.',
  },
  hilib_ari_bariis: {
    id: 'hilib_ari_bariis',
    somaliName: 'Hilib Ari Duban, Bariis & Khudaar',
    englishName: 'Lean Roasted Goat Meat with Boiled Rice, Sauce & Salad',
    mealSlot: 'qado',
    status: 'database_based_estimate',
    cookingMethod: 'Hilib ari duban + bariis karsan + suugo khafiif ah',
    oilAssumption: '7g (~1.5 qaaddo yar) saliid karinta suugada & bariiska.',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'hilib_ari_cooked', baseGrams: 150, cookingMethod: 'Dubid/karin', householdUnitLabel: 'saxan yar', gramsPerUnit: 150 },
      { foodId: 'bariis_basmati_cooked', baseGrams: 180, cookingMethod: 'Karsan', householdUnitLabel: 'koob', gramsPerUnit: 150 },
      { foodId: 'suugo_tomato_onion_cooked', baseGrams: 60, cookingMethod: 'Karsan', householdUnitLabel: 'malqacad weyn', gramsPerUnit: 30 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 130, cookingMethod: 'Qayriin', householdUnitLabel: 'saxan', gramsPerUnit: 120 },
      { foodId: 'saliid_cooking_raw', baseGrams: 7, cookingMethod: 'Karinta', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: 'Distinct leaner goat meat profile (hilib_ari_cooked), separate from beef.',
  },
  cambuulo_digir: {
    id: 'cambuulo_digir',
    somaliName: 'Cambuulo (Digir & Galley), Khudaar & Saliid Yar',
    englishName: 'Somali Cambuulo (Beans & Maize Base) with Measured Oil & Salad',
    mealSlot: 'casho',
    status: 'database_based_estimate',
    cookingMethod: 'Digir iyo galley la kariyay (sonkor la’aan) + saliid yar',
    oilAssumption: '9g (~2 qaaddo yar) saliid macsaro/cunto (subag ama sonkor lama darin).',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'cambuulo_cooked', baseGrams: 260, cookingMethod: 'Karsan (boiled mix)', householdUnitLabel: 'koob', gramsPerUnit: 180 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 110, cookingMethod: 'Qayriin', householdUnitLabel: 'saxan yar', gramsPerUnit: 110 },
      { foodId: 'saliid_cooking_raw', baseGrams: 9, cookingMethod: 'Kordhin', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: 'If sugar or extra sesame oil/ghee is added at home, add those grams separately.',
  },
  misir_rooti: {
    id: 'misir_rooti',
    somaliName: 'Misir Karsan, Rooti & Khudaar',
    englishName: 'Boiled Lentil Stew with Wheat Bread & Fresh Salad',
    mealSlot: 'casho',
    status: 'database_based_estimate',
    cookingMethod: 'Misir karsan oo suugo yaanyo leh + rooti',
    oilAssumption: '6g saliid karinta suugada.',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'misir_lentils_cooked', baseGrams: 200, cookingMethod: 'Karsan', householdUnitLabel: 'koob', gramsPerUnit: 180 },
      { foodId: 'suugo_tomato_onion_cooked', baseGrams: 60, cookingMethod: 'Karsan', householdUnitLabel: 'malqacad weyn', gramsPerUnit: 30 },
      { foodId: 'rooti_wheat_cooked', baseGrams: 60, cookingMethod: 'Duban', householdUnitLabel: 'jeex', gramsPerUnit: 40 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 120, cookingMethod: 'Qayriin', householdUnitLabel: 'saxan', gramsPerUnit: 120 },
      { foodId: 'saliid_cooking_raw', baseGrams: 6, cookingMethod: 'Karinta suugada', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: 'Separate lentil nutrition record — not merged with kidney beans.',
  },
  kalluun_digir: {
    id: 'kalluun_digir',
    somaliName: 'Kalluun Duban, Digir & Khudaar',
    englishName: 'Grilled Marine Fish with Boiled Kidney Beans & Salad',
    mealSlot: 'casho',
    status: 'database_based_estimate',
    cookingMethod: 'Kalluun foornada ama birta lagu dubay + digir karsan + khudaar',
    oilAssumption: '7g (~1.5 qaaddo yar) saliid oo kalluunka iyo digirta lagu daray.',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'kalluun_grilled_cooked', baseGrams: 160, cookingMethod: 'Dubid', householdUnitLabel: 'cad', gramsPerUnit: 160 },
      { foodId: 'digir_kidney_cooked', baseGrams: 140, cookingMethod: 'Karsan', householdUnitLabel: 'koob', gramsPerUnit: 175 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 130, cookingMethod: 'Qayriin', householdUnitLabel: 'saxan', gramsPerUnit: 120 },
      { foodId: 'saliid_cooking_raw', baseGrams: 7, cookingMethod: 'Marinta dubidda', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: 'Grilled/baked basis; deep-frying requires adding absorbed oil separately.',
  },
  casho_digir_miro: {
    id: 'casho_digir_miro',
    somaliName: 'Digir Fudud, Rooti & Miro',
    englishName: 'Boiled Kidney Beans with Wheat Bread, Salad & Fruit',
    mealSlot: 'casho',
    status: 'database_based_estimate',
    cookingMethod: 'Digir karsan oo saliid yar leh + rooti + miro',
    oilAssumption: '5g saliid oo digirta lagu daray.',
    cookedYieldMeasured: false,
    ingredients: [
      { foodId: 'digir_kidney_cooked', baseGrams: 160, cookingMethod: 'Karsan', householdUnitLabel: 'koob', gramsPerUnit: 175 },
      { foodId: 'rooti_wheat_cooked', baseGrams: 60, cookingMethod: 'Duban', householdUnitLabel: 'jeex', gramsPerUnit: 40 },
      { foodId: 'khudaar_mixed_raw', baseGrams: 120, cookingMethod: 'Qayriin', householdUnitLabel: 'saxan', gramsPerUnit: 120 },
      { foodId: 'miro_mixed_raw', baseGrams: 100, cookingMethod: 'Cusub', householdUnitLabel: 'xabbo', gramsPerUnit: 100 },
      { foodId: 'saliid_cooking_raw', baseGrams: 5, cookingMethod: 'Kordhin yar', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5, isAddedOil: true },
    ],
    notes: 'Uses red kidney beans record specifically.',
  },
};

function computeBaselineRecipeKcal(recipe: MealRecipeDefinition): number {
  let sum = 0;
  for (const ing of recipe.ingredients) {
    const comp = SOMALI_FOOD_COMPOSITION[ing.foodId];
    if (!comp) continue;
    sum += (comp.kcalPer100g * ing.baseGrams) / 100;
  }
  return Math.max(100, sum);
}

// Explicit matching ONLY — NEVER silently map an unrecognized dish to chicken, fish, or rice!
export function matchRecipeIdFromMealText(mealIdOrName: string): string | null {
  const s = String(mealIdOrName || '').toLowerCase().trim();
  if (!s) return null;
  if (MEAL_RECIPES[s]) return s;
  if (s.includes('canjeero') && (s.includes('whole') || s.includes('qamadi dhan') || s.includes('bun'))) {
    return 'canjeero_whole_wheat_ukun';
  }
  if (s.includes('canjeero') && (s.includes('white') || s.includes('bur cad') || s.includes('refined'))) {
    return 'canjeero_white_wheat_ukun';
  }
  if (s.includes('canjeero') && (s.includes('mixed') || s.includes('isku-dhaf') || s.includes('iskudhaw'))) {
    return 'canjeero_mixed_wheat_ukun';
  }
  if (s.includes('cambuulo')) return 'cambuulo_digir';
  if (s.includes('misir') || s.includes('lentil')) return 'misir_rooti';
  if (s.includes('hilib ari') || s.includes('goat')) return 'hilib_ari_bariis';
  if (s.includes('fuul') || s.includes('fava')) return 'fuul_rooti';
  if (s.includes('boorash') || s.includes('oat')) return 'boorash_caano';
  if (s.includes('kalluun') || s.includes('fish')) return 'kalluun_digir';
  if (s.includes('baasto') || s.includes('spaghetti') || s.includes('hilib lo')) return 'baasto_hilib_lo';
  if (s.includes('bariis') || s.includes('digaag')) return 'bariis_digaag';
  if (s.includes('digir')) return 'casho_digir_miro';
  return null;
}

export function computeRecipeBreakdown(
  mealIdOrName: string,
  _mealSlot: 'quraac' | 'qado' | 'casho',
  targetKcal: number,
): ComputedMealBreakdown | UnavailableMealBreakdown {
  const recipeKey = matchRecipeIdFromMealText(mealIdOrName);
  if (!recipeKey || !MEAL_RECIPES[recipeKey]) {
    return {
      found: false,
      mealId: String(mealIdOrName || '').trim(),
      status: 'unavailable',
      message:
        `Cuntada "${stripHtmlTags(mealIdOrName, 80)}" kuma jirto liiska cuntooyinka la xaqiijiyey. Fadlan dooro recipe ID sax ah (lama beddelayo cunto kale si qaldan).`,
    };
  }
  const recipe = MEAL_RECIPES[recipeKey];

  const baseKcal = computeBaselineRecipeKcal(recipe);
  const clampedTarget = Math.min(1150, Math.max(240, Number(targetKcal) || baseKcal));
  const rawScale = clampedTarget / baseKcal;
  const scale = Math.min(1.65, Math.max(0.65, rawScale));

  let totalKcal = 0;
  let totalP = 0;
  let totalC = 0;
  let totalF = 0;
  let totalFiber = 0;
  let totalIngredientWeightG = 0;
  let addedOilGrams = 0;
  const sources = new Set<string>();

  const ingredients: ComputedIngredientRow[] = recipe.ingredients.map((ing) => {
    const comp = SOMALI_FOOD_COMPOSITION[ing.foodId];
    const scaledGrams = ing.isAddedOil
      ? Math.max(2, Math.round(ing.baseGrams * Math.min(1.3, scale) * 10) / 10)
      : comp.state === 'raw' && comp.group === 'Flour'
        ? Math.max(10, Math.round((ing.baseGrams * scale) / 5) * 5)
        : comp.group === 'Starter'
          ? Math.max(5, Math.round(ing.baseGrams * scale))
          : Math.max(15, Math.round((ing.baseGrams * scale) / 5) * 5);

    const factor = scaledGrams / 100;
    const kcal = Math.round(comp.kcalPer100g * factor);
    const proteinG = Math.round(comp.proteinPer100g * factor * 10) / 10;
    const carbsG = Math.round(comp.carbsPer100g * factor * 10) / 10;
    const fatG = Math.round(comp.fatPer100g * factor * 10) / 10;
    const fiberG = comp.fiberPer100g !== null ? Math.round(comp.fiberPer100g * factor * 10) / 10 : null;

    totalKcal += kcal;
    totalP += proteinG;
    totalC += carbsG;
    totalF += fatG;
    totalFiber += fiberG ?? 0;
    totalIngredientWeightG += scaledGrams;
    if (ing.isAddedOil) addedOilGrams += scaledGrams;
    sources.add(`${comp.dataSource} (${comp.sourceRefId})`);

    const units = ing.gramsPerUnit ? Math.round((scaledGrams / ing.gramsPerUnit) * 10) / 10 : 1;
    const householdMeasure = ing.gramsPerUnit
      ? `~${units} ${ing.householdUnitLabel}`
      : ing.householdUnitLabel;

    return {
      foodId: ing.foodId,
      somaliName: comp.somaliName,
      englishName: comp.englishName,
      grams: scaledGrams,
      state: comp.state,
      cookingMethod: ing.cookingMethod,
      householdMeasure,
      kcal,
      proteinG,
      carbsG,
      fatG,
      fiberG,
      isAddedOil: Boolean(ing.isAddedOil),
      source: comp.dataSource,
      sourceRefId: comp.sourceRefId,
    };
  });

  const roundedIngredientWeight = Math.round(totalIngredientWeightG * 10) / 10;
  return {
    found: true,
    mealId: recipe.id,
    mealName: recipe.somaliName,
    status: recipe.status,
    cookingMethod: recipe.cookingMethod,
    totalEstimatedIngredientWeightG: roundedIngredientWeight,
    totalCookedWeightG: roundedIngredientWeight,
    cookedWeightLabel: recipe.cookedYieldMeasured
      ? `${roundedIngredientWeight}g (miisaan karsan oo la cabbiray)`
      : `~${roundedIngredientWeight}g (wadarta miisaanka waxyaabaha ku jira — ma aha yield bislaaday oo shaybaar lagu cabbiray)`,
    cookedWeightMeasured: recipe.cookedYieldMeasured,
    servingDescription: `1 saxan (${recipe.cookedYieldMeasured ? 'la cabbiray' : 'qiyaas waxyaabaha ku jira'}: ~${roundedIngredientWeight}g)`,
    addedOilGrams: Math.round(addedOilGrams * 10) / 10,
    oilAssumptions: recipe.oilAssumption,
    kcal: Math.round(totalKcal),
    proteinG: Math.round(totalP),
    carbsG: Math.round(totalC),
    fatG: Math.round(totalF),
    fiberG: Math.round(totalFiber),
    ingredients,
    sourceSummary: Array.from(sources).join(' | '),
    estimationDisclaimer:
      recipe.notes +
      ' Cuntada guryaha lagu kariyo way ku kala duwanaan kartaa saliidda, hilibka baruurta leh, iyo cabbirka koobka.',
  };
}

// ---------------------------------------------------------------------------
// 6. WORKOUT EXERCISE METADATA & EXPANDED BARRIER SAFETY ENGINE
// ---------------------------------------------------------------------------

export const EXERCISE_CATALOG: Record<string, ExerciseSafetyMetadata> = {
  walk: {
    key: 'walk',
    name: 'Socod Dhexdhexaad ah / Gentle Brisk Walk',
    instructions: 'Dhabarka toosi, garbaha deji, oo ku soco xawaare aad ku hadli karto (talk-test).',
    muscles: ['Lugaha oo Dhan (Lower Body)', 'Kubka (Calves)'],
    equipment: 'Qalab la’aan (Kabaha socodka)',
    setsReps: '15–30 daqiiqo joogto ah',
    restPeriod: 'Naso 1–2 daqiiqo markaad u baahato',
    warmupNote: '3 daqiiqo socod tartiib ah & wareejinta canqawga.',
    cooldownNote: '3 daqiiqo socod gaaban & neefsasho qoto dheer.',
    beginnerAlt: '10–15 daqiiqo socod deggan gudaha ama dibadda',
    advancedAlt: '30–40 daqiiqo socod degdeg ah oo meel yar kor u kac leh',
    homeAlt: 'Socod meel bannaanka ah ama dhex socod qolka',
    gymAlt: 'Treadmill xawaare deggan (0–2% incline)',
    safetyLimit:
      'Haddii neef-tuur daran, xanuun xabadka ah ama dawakhaad timaaddo isla markiiba jooji oo la tasho dhakhtar.',
    requiresClinicalClearanceFor: ['heart_condition'],
  },
  bike: {
    key: 'bike',
    name: 'Baaskiilka Fadhiiga / Stationary Cycling',
    instructions: 'Kuraasta ku hagaaji si jilibku u yara dabacsan yahay markay lugtu hoos u degto.',
    muscles: ['Bowdyaha Hore (Quadriceps)', 'Kubka (Calves)'],
    equipment: 'Baaskiilka Gym-ka (Stationary Bike)',
    setsReps: '15–25 daqiiqo xawaare fudud ilaa dhexdhexaad',
    restPeriod: 'Is-deji daqiiqad kasta 5 daqiiqo kadib',
    warmupNote: '3 daqiiqo wadis fudud adigoon culeys saarin.',
    cooldownNote: '3 daqiiqo tartiib u joojin & fidinta bowdada.',
    beginnerAlt: '10–12 daqiiqo culeys la’aan',
    advancedAlt: '25–30 daqiiqo culeys dhexdhexaad ah',
    homeAlt: 'Socod deggan (haddii baaskiil maqan yahay)',
    gymAlt: 'Recumbent ama Upright Stationary Bike',
    safetyLimit:
      'La tasho dhakhtar haddii aad qabto xanuunka wadnaha; recumbent bike ayaa loo doorbidaa dhabar xanuunka.',
    requiresClinicalClearanceFor: ['heart_condition'],
  },
  squat: {
    key: 'squat',
    name: 'Fadhi-Istaag / Bodyweight or Chair Squat',
    instructions: 'Lugaha garabkaaga la mid dhig, miskaha gadaal u riix sidii adigoo kursi ku fadhiisanaya.',
    muscles: ['Bowdyaha Hore (Quadriceps)', 'Miskaha (Glutes)'],
    equipment: 'Qalab la’aan ama Kursi (Chair)',
    setsReps: '3 × 10–12 celcelis',
    restPeriod: '60 ilbiriqsi u dhaxaysa set kasta',
    warmupNote: '3 daqiiqo socod & wareejinta miskaha.',
    cooldownNote: 'Fidinta bowdyaha hore & kubka 30 ilbiriqsi.',
    beginnerAlt: 'Kursi ku fadhiiso oo ka kac (Chair Sit-to-Stand)',
    advancedAlt: 'Goblet Squat adigoo haysta dumbbell fudud',
    homeAlt: 'Chair Squat ama Bodyweight Squat',
    gymAlt: 'Box Squat (bilaa boodbood)',
    safetyLimit:
      'Ka fogow boodboodka (Jump Squats) iyo foorarsi xanuun keena haddii aad qabto jilib xanuun ama wadno xanuun.',
    requiresClinicalClearanceFor: ['knee_pain', 'heart_condition'],
    highImpactKnee: true,
  },
  pushup: {
    key: 'pushup',
    name: 'Riixista Gidaarka / Incline or Wall Pushups',
    instructions: 'Gacmaha xabadka la siman gidaarka saar, jirka toosi, tartiib u soo dhowee oo dib u riix.',
    muscles: ['Xabadka (Pectorals)', 'Garbaha (Deltoids)', 'Gacmaha (Triceps)'],
    equipment: 'Gidaar ama Miis adag',
    setsReps: '3 × 8–12 celcelis',
    restPeriod: '60 ilbiriqsi u dhaxaysa set kasta',
    warmupNote: 'Wareejinta garbaha & fidinta curcurka 2 daqiiqo.',
    cooldownNote: 'Fidinta xabadka albaabka agtiisa 30 ilbiriqsi.',
    beginnerAlt: 'Wall Pushup (gidaarka iska riix adigoo taagan)',
    advancedAlt: 'Standard Floor Pushup',
    homeAlt: 'Wall Pushup ama Miiska jikada (Incline)',
    gymAlt: 'Incline Bench Pushup ama Chest Press Machine',
    safetyLimit:
      'Ha rarin gacmaha haddii garbahaagu xanuunayaan; neefta ha xirin markaad riixayso.',
    requiresClinicalClearanceFor: [],
  },
  birddog: {
    key: 'birddog',
    name: 'Bird-Dog (Xasilloonida Dhabarka & Caloosha)',
    instructions: 'Gacmaha iyo jilbaha ku istaag; hal gacan iyo lugta ka soo horjeeda tartiib u fidi.',
    muscles: ['Dhabarka (Spine Stabilizers)', 'Caloosha & Dhexda (Core)'],
    equipment: 'Salli / Furaash fudud',
    setsReps: '3 × 8 dhinac kasta (tartiib)',
    restPeriod: '45–60 ilbiriqsi',
    warmupNote: 'Cat-Cow tartiib ah 6 jeer.',
    cooldownNote: 'Nasasho gaaban 30 ilbiriqsi.',
    beginnerAlt: 'Kaliya hal gacan ama hal lug fidi halkii mar',
    advancedAlt: 'Hayso 3 ilbiriqsi marka gacanta & lugtu siman yihiin',
    homeAlt: 'Salli/Gogol guriga',
    gymAlt: 'Mat area',
    safetyLimit:
      'Jooji haddii dhabar xanuun ama jilib xanuun sii kordho; ma aha daaweyn caafimaad.',
    requiresClinicalClearanceFor: ['back_pain', 'knee_pain'],
  },
  deadbug: {
    key: 'deadbug',
    name: 'Dead Bug (Xoojinta Core-ka)',
    instructions: 'Dhabarka u seexo adigoo dhabarka hoose dhulka ku adkeynaya, gacan & lug is-dhaaf ah deji.',
    muscles: ['Caloosha & Dhexda (Core)'],
    equipment: 'Salli / Furaash',
    setsReps: '3 × 8 dhinac kasta',
    restPeriod: '45 ilbiriqsi',
    warmupNote: 'Neefsasho qoto dheer adigoo dhabarka dhulka ku haya.',
    cooldownNote: 'Jilbaha laab oo naso 30 ilbiriqsi.',
    beginnerAlt: 'Heel Slides (ciribta dhulka ku dul jiid)',
    advancedAlt: 'Gacan iyo lug is-dhaaf ah tartiib u deji',
    homeAlt: 'Gogol/Salli guriga',
    gymAlt: 'Mat area',
    safetyLimit:
      'Ka fogow xilliga uurka bilaha dambe ama dhalmada kadib haddii diastasis recti / C-section aan dhakhtar u fasaxin.',
    requiresClinicalClearanceFor: ['pregnancy', 'postpartum'],
    supineLatePregnancy: true,
    postpartumCoreStrain: true,
  },
  bridge: {
    key: 'bridge',
    name: 'Glute Bridge (Qaadista Miskaha)',
    instructions: 'Dhabarka u seexo, jilbaha laab, miskaha kor u qaad adigoo sinta adkeynaya.',
    muscles: ['Miskaha (Glutes)', 'Dhabarka (Lower Back Support)'],
    equipment: 'Salli / Gogol',
    setsReps: '3 × 10–12 celcelis',
    restPeriod: '45–60 ilbiriqsi',
    warmupNote: 'Pelvic Tilts tartiib ah 6 jeer.',
    cooldownNote: 'Neefsasho & nasasho 30 ilbiriqsi.',
    beginnerAlt: 'Qaadis gaaban oo tartiib ah',
    advancedAlt: 'Hayso 2 ilbiriqsi meesha sare',
    homeAlt: 'Gogol guriga',
    gymAlt: 'Mat area',
    safetyLimit:
      'Ha ku dhabar-jiifan muddo dheer wixii ka dambeeya bisha 4aad ee uurka.',
    requiresClinicalClearanceFor: ['pregnancy'],
    supineLatePregnancy: true,
  },
  sidelying: {
    key: 'sidelying',
    name: 'Side-Lying Leg Lift (Qaadista Lugta Dhinac U Jiif)',
    instructions: 'Dhinac u seexo, lugta sare toosan kor u qaad tartiib adigoon miskaha leexin.',
    muscles: ['Miskaha (Glutes)', 'Bowdyaha'],
    equipment: 'Salli / Gogol',
    setsReps: '3 × 12 dhinac kasta',
    restPeriod: '45 ilbiriqsi',
    warmupNote: 'Wareejinta miskaha adigoo taagan.',
    cooldownNote: 'Fidinta miskaha 30 ilbiriqsi.',
    beginnerAlt: 'Clamshells (jilbaha oo laaban)',
    advancedAlt: 'Lugta toosan kor u qaad tartiib',
    homeAlt: 'Salli guriga',
    gymAlt: 'Mat area',
    safetyLimit:
      'Jooji haddii xanuun sinta ama miskaha timaaddo; qof walba xaaladdiisa ha la qiimeeyo.',
    requiresClinicalClearanceFor: [],
  },
  row: {
    key: 'row',
    name: 'Seated Cable / Resistance Band Row',
    instructions: 'Fadhi toosan, garbaha hoos u deji, xadhigga/band-ka xabadka dhiniciisa u soo jiid.',
    muscles: ['Dhabarka (Lats & Rhomboids)', 'Gacmaha (Biceps)'],
    equipment: 'Cable Machine ama Resistance Band',
    setsReps: '3 × 10–12 celcelis',
    restPeriod: '60 ilbiriqsi',
    warmupNote: 'Garbaha gadaal u wareeji 10 jeer.',
    cooldownNote: 'Fidinta dhabarka sare 30 ilbiriqsi.',
    beginnerAlt: 'Band Pull-Aparts oo fudud',
    advancedAlt: 'Chest-Supported Dumbbell Row',
    homeAlt: 'Resistance Band lugaha ku xiran adigoo fadhiya',
    gymAlt: 'Seated Cable Row',
    safetyLimit:
      'Iska ilaali inaad dhabarka horay u soo qalloociso adigoo culeys jiidaya.',
    requiresClinicalClearanceFor: ['back_pain'],
  },
  breathing: {
    key: 'breathing',
    name: 'Neefsasho Qoto Dheer & Pelvic Floor Alignment',
    instructions: 'Sanka si tartiib ah uga neefso, afkana uga sii daa adigoon neefta xirin.',
    muscles: ['Caloosha & Dhexda (Deep Core)'],
    equipment: 'Qalab la’aan',
    setsReps: '3 × 6–8 neef qoto dheer',
    restPeriod: 'Naso sidaad u baahato',
    warmupNote: 'Fadhi toosan ama dhinac u jiif raaxo leh.',
    cooldownNote: 'Is-dejin buuxda 1 daqiiqo.',
    beginnerAlt: '5 daqiiqo neefsasho sanka & afka tartiib ah',
    advancedAlt: 'Ku dar Pelvic Tilts adigoo fadhiya',
    homeAlt: 'Guriga meel deggan',
    gymAlt: 'Mat corner',
    safetyLimit:
      'Ha xirin neefta (Valsalva) haddii aad leedahay dhiig-kar ama xaalad wadnaha ah.',
    requiresClinicalClearanceFor: [],
  },
  stretch: {
    key: 'stretch',
    name: 'Is-Fidin Fudud & Dhaqdhaqaaqa Kala-Goysyada',
    instructions: 'Meel kasta si tartiib ah u fidi adigoon xoogin ama xanuun is-gaarsiin.',
    muscles: ['Dhabarka (Spine)', 'Garbaha (Deltoids)', 'Lugaha oo Dhan'],
    equipment: 'Qalab la’aan',
    setsReps: '10 daqiiqo (30s meel kasta)',
    restPeriod: '15 ilbiriqsi u dhaxaysa',
    warmupNote: 'Socod fudud 2 daqiiqo ka hor.',
    cooldownNote: 'Neefsasho tartiib ah.',
    beginnerAlt: 'Fidin adigoo kursi ku fadhiya',
    advancedAlt: 'Fidin jirka oo dhan',
    homeAlt: 'Guriga',
    gymAlt: 'Stretching Mat',
    safetyLimit: 'Ha ku khasbin kala-goysyada meel xanuun keenaysa.',
    requiresClinicalClearanceFor: [],
  },
};

const UNSAFE_PATTERNS_HEART =
  /\b(sprint(?:s|ing)?|hiit|tabata|burpee(?:s)?|jumping\s*jack(?:s)?|mountain\s*climber(?:s)?|stairmaster|thruster(?:s)?|shuttle(?:s)?|box\s*jump(?:s)?|kettlebell\s*swing(?:s)?|max(?:imum)?\s*effort|heavy\s*deadlift(?:s)?|leg\s*press(?:es)?|high\s*intensity|crossfit|running|jogging)\b/i;
const UNSAFE_PATTERNS_BACK =
  /\b(romanian\s*deadlift(?:s)?|rdl(?:s)?|deadlift(?:s)?|russian\s*twist(?:s)?|leg\s*raise(?:s)?|sit[-\s]?up(?:s)?|crunch(?:es)?|superman(?:s)?|heavy\s*squat(?:s)?|barbell\s*squat(?:s)?|good\s*morning(?:s)?|bent[-\s]?over\s*row(?:s)?|back\s*extension(?:s)?|hyperextension(?:s)?)\b/i;
const UNSAFE_PATTERNS_KNEE =
  /\b(jump(?:ing)?\s*squat(?:s)?|bulgarian\s*split|lunge(?:s)?|sprint(?:s|ing)?|jumping\s*jack(?:s)?|jumping|stairmaster|box\s*jump(?:s)?|plyo(?:metric(?:s)?)?|step[-\s]?up(?:s)?|burpee(?:s)?|deep\s*squat(?:s)?|run(?:ning)?)\b/i;
const UNSAFE_PATTERNS_PREG =
  /\b(russian\s*twist(?:s)?|crunch(?:es)?|sit[-\s]?up(?:s)?|leg\s*raise(?:s)?|plank(?:s)?|burpee(?:s)?|jumping|sprint(?:s|ing)?|hiit|heavy|deadlift(?:s)?|supine|abdominal\s*twist(?:s)?|contact\s*sport)\b/i;
const UNSAFE_PATTERNS_POSTPARTUM =
  /\b(crunch(?:es)?|sit[-\s]?up(?:s)?|russian\s*twist(?:s)?|double\s*leg\s*raise(?:s)?|heavy\s*deadlift(?:s)?|heavy\s*squat(?:s)?|box\s*jump(?:s)?|jump(?:ing)?\s*squat(?:s)?|burpee(?:s)?|hiit|sprint(?:s|ing)?|full\s*plank(?:s)?|v[-\s]?up(?:s)?)\b/i;

export function getSafeReplacementExercise(barriers: string[], femaleStatus: string): string {
  const f = normalizeFemaleStatus(femaleStatus);
  const b = new Set((barriers || []).map((x) => x.toLowerCase()));
  if (f === 'pregnant' || f === 'pregnant_t1' || f === 'pregnant_t2' || f === 'pregnant_t3') {
    return 'Neefsasho Qoto Dheer & Socod Fudud (15 daqiiqo — u baahan oggolaansho dhakhtar xilliga uurka)';
  }
  if (f === 'postpartum' || f === 'csection') {
    return 'Neefsashada Pelvic Floor & Socod Tartiib Ah (10–15 daqiiqo — u baahan oggolaanshaha dhakhtarka dhalmada kadib)';
  }
  if (f === 'breastfeeding' || f === 'breastfeeding_0_6' || f === 'breastfeeding_6_plus') {
    return 'Socod Dhexdhexaad ah & Wall Pushups fudud (15–20 daqiiqo — jooji haddii daal ama xanuun timaaddo)';
  }
  if (b.has('heart_condition')) {
    return 'Socod Fudud / Fadhi Is-fidin ah (10–15 daqiiqo — u baahan qiimeyn dhakhtar ka hor)';
  }
  if (b.has('back_pain') && b.has('knee_pain')) {
    return 'Neefsasho & Fadhi Garab/Gacan Dhaqaajin Fudud (10–15 daqiiqo — la tasho physiotherapist)';
  }
  if (b.has('back_pain')) {
    return 'Socod Siman & Fidin Fudud oo Kursi ah (15 daqiiqo — iska ilaali foorarsiga iyo culeyska)';
  }
  if (b.has('knee_pain')) {
    return 'Glute Bridge & Seated Resistance Row (3 × 10 — cadaadiska jilbaha ka ilaali)';
  }
  return 'Socod Fudud & Is-fidin (15 daqiiqo)';
}

export function sanitizeWorkoutLineForSafety(
  line: string,
  barriers: string[],
  femaleStatus: string,
): { text: string; replaced: boolean; reason?: string } {
  const clean = String(line || '').trim();
  if (!clean) return { text: clean, replaced: false };
  const b = new Set((barriers || []).map((x) => x.toLowerCase()));
  const f = normalizeFemaleStatus(femaleStatus);

  const isPreg =
    f === 'pregnant' || f === 'pregnant_t1' || f === 'pregnant_t2' || f === 'pregnant_t3';
  const isPostpartum = f === 'postpartum' || f === 'csection';

  if (isPreg && UNSAFE_PATTERNS_PREG.test(clean)) {
    return {
      text: getSafeReplacementExercise(barriers, femaleStatus),
      replaced: true,
      reason: 'pregnancy_restriction',
    };
  }
  if (isPostpartum && UNSAFE_PATTERNS_POSTPARTUM.test(clean)) {
    return {
      text: getSafeReplacementExercise(barriers, femaleStatus),
      replaced: true,
      reason: 'postpartum_restriction',
    };
  }
  if (b.has('heart_condition') && UNSAFE_PATTERNS_HEART.test(clean)) {
    return {
      text: getSafeReplacementExercise(barriers, femaleStatus),
      replaced: true,
      reason: 'heart_condition_restriction',
    };
  }
  if (b.has('back_pain') && UNSAFE_PATTERNS_BACK.test(clean)) {
    return {
      text: getSafeReplacementExercise(barriers, femaleStatus),
      replaced: true,
      reason: 'back_pain_restriction',
    };
  }
  if (b.has('knee_pain') && UNSAFE_PATTERNS_KNEE.test(clean)) {
    return {
      text: getSafeReplacementExercise(barriers, femaleStatus),
      replaced: true,
      reason: 'knee_pain_restriction',
    };
  }
  return { text: clean, replaced: false };
}

// ---------------------------------------------------------------------------
// 7. AI OUTPUT VALIDATOR & SANITIZER
// ---------------------------------------------------------------------------

export function stripHtmlTags(str: unknown, maxLen = 400): string {
  return String(str || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export interface ValidatedMealPlanOutput {
  bmr: number;
  tdee: number;
  targetCalories: number;
  proteinGrams: number;
  carbGrams: number;
  fatGrams: number;
  fiberGrams: number;
  waterLiters: number;
  bmi: number;
  bmiCategorySomali: string;
  requiresProfessionalReview: boolean;
  clinicalNotices: string[];
  screeningDisclaimer: string;
  coachAdviceSomali: string;
  mealPlan: Array<{
    day: string;
    breakfast: string;
    lunch: string;
    dinner: string;
    snack: string;
    calories: number;
  }>;
  workoutPlan: Array<{
    day: string;
    focus: string;
    durationMinutes: number;
    exercises: string[];
  }>;
  weeklyGoals: string[];
  warnings: string[];
}

export function validateAndNormalizePlanResponse(
  rawAi: any,
  metrics: AdultClinicalMetrics,
  barriers: string[] = [],
  femaleStatus: string = 'none',
): ValidatedMealPlanOutput {
  const safeDays = ['Isniin', 'Talaado', 'Arbaco', 'Khamiis', 'Jimco', 'Sabti', 'Axad'];
  const bRec = computeRecipeBreakdown('fuul_rooti', 'quraac', metrics.targetCalories * 0.3);
  const lRec = computeRecipeBreakdown('bariis_digaag', 'qado', metrics.targetCalories * 0.4);
  const dRec = computeRecipeBreakdown('kalluun_digir', 'casho', metrics.targetCalories * 0.3);
  const defaultBreakfast = bRec.found ? bRec.mealName : 'Fuul & Rooti iyo Khudaar';
  const defaultLunch = lRec.found ? lRec.mealName : 'Bariis, Digaag Duban & Khudaar';
  const defaultDinner = dRec.found ? dRec.mealName : 'Kalluun Duban, Digir & Khudaar';

  const aiMeals = Array.isArray(rawAi?.mealPlan) ? rawAi.mealPlan : [];
  const mealPlan = safeDays.map((dayName, idx) => {
    const src = aiMeals[idx] || {};
    return {
      day: stripHtmlTags(src.day, 32) || dayName,
      breakfast: stripHtmlTags(src.breakfast, 180) || defaultBreakfast,
      lunch: stripHtmlTags(src.lunch, 180) || defaultLunch,
      dinner: stripHtmlTags(src.dinner, 180) || defaultDinner,
      snack: stripHtmlTags(src.snack, 120) || '1 koob shaah cagaar ah & 1 xabbo oo miro ah',
      calories: metrics.targetCalories,
    };
  });

  const aiWorkouts = Array.isArray(rawAi?.workoutPlan) ? rawAi.workoutPlan : [];
  const isPostpartum = normalizeFemaleStatus(femaleStatus) === 'postpartum' || normalizeFemaleStatus(femaleStatus) === 'csection';
  const workoutPlan = safeDays.map((dayName, idx) => {
    const src = aiWorkouts[idx] || {};
    const rawExercises = Array.isArray(src.exercises) ? src.exercises : [];
    const safeExercises = (rawExercises.length ? rawExercises : [
      'Socod tartiib ah 5 daqiiqo (Warm-up)',
      getSafeReplacementExercise(barriers, femaleStatus),
      'Is-fidin & neefsasho 5 daqiiqo (Cool-down)',
    ]).map((ex: unknown) => sanitizeWorkoutLineForSafety(stripHtmlTags(ex, 160), barriers, femaleStatus).text);

    const rawDur = Number(src.durationMinutes);
    const maxDur =
      barriers.includes('heart_condition') || metrics.isPregnancyOrLactationProtected || isPostpartum ? 30 : 50;
    const durationMinutes = Number.isFinite(rawDur)
      ? Math.min(maxDur, Math.max(15, Math.round(rawDur)))
      : Math.min(maxDur, 25);

    return {
      day: stripHtmlTags(src.day, 32) || dayName,
      focus: stripHtmlTags(src.focus, 100) || (idx % 2 === 0 ? 'Dhaqdhaqaaq & Xoojin Fudud' : 'Socod & Nasasho Firfircoon'),
      durationMinutes,
      exercises: safeExercises,
    };
  });

  const coachAdviceSomali =
    stripHtmlTags(rawAi?.coachAdviceSomali, 320) ||
    'Ku soco qorshahan si tartiib ah oo joogto ah, cab biyo kugu filan, kana taxadar calaamadaha jirkaaga.';

  const rawGoals = Array.isArray(rawAi?.weeklyGoals) ? rawAi.weeklyGoals : [];
  const weeklyGoals = (rawGoals.length ? rawGoals : [
    `Joogtee ${metrics.waterLiters}L biyo maalintii`,
    'Cun khudaar quraacda iyo qadada labadaba',
    'Iska ilaali jimicsiga keena xanuunka kala-goysyada ama neef-qabatinka',
  ]).map((g: unknown) => stripHtmlTags(g, 160)).slice(0, 5);

  const warnings = [...metrics.clinicalNotices, metrics.screeningDisclaimer];

  return {
    bmr: metrics.bmr,
    tdee: metrics.tdee,
    targetCalories: metrics.targetCalories,
    proteinGrams: metrics.proteinGrams,
    carbGrams: metrics.carbGrams,
    fatGrams: metrics.fatGrams,
    fiberGrams: metrics.fiberGrams,
    waterLiters: metrics.waterLiters,
    bmi: metrics.bmi,
    bmiCategorySomali: metrics.bmiCategorySomali,
    requiresProfessionalReview: metrics.requiresProfessionalReview,
    clinicalNotices: metrics.clinicalNotices,
    screeningDisclaimer: metrics.screeningDisclaimer,
    coachAdviceSomali,
    mealPlan,
    workoutPlan,
    weeklyGoals,
    warnings,
  };
}

export interface ValidatedRecalibrationOutput {
  headlineSomali: string;
  diagnosisSomali: string;
  nextChunkTitle: string;
  updatedDailyCalories: number;
  updatedProteinGrams: number;
  updatedCarbGrams: number;
  updatedFatGrams: number;
  updatedWaterLiters: number;
  updatedBurnGoal: number;
  actionSteps: string[];
  mealAdjustments: string[];
  workoutAdjustments: string[];
  coachMessageSomali: string;
  clinicalWarnings: string[];
}

export function validateAndNormalizeRecalibration(
  rawAi: any,
  metrics: AdultClinicalMetrics,
  remainingDays: number,
  barriers: string[] = [],
  femaleStatus: string = 'none',
): ValidatedRecalibrationOutput {
  const safeWorkoutAdj = (Array.isArray(rawAi?.workoutAdjustments) ? rawAi.workoutAdjustments : [])
    .map((line: unknown) => sanitizeWorkoutLineForSafety(stripHtmlTags(line, 180), barriers, femaleStatus).text)
    .filter(Boolean)
    .slice(0, 4);

  if (safeWorkoutAdj.length === 0) {
    safeWorkoutAdj.push(
      `Ku bilow 5 daqiiqo warm-up, samee ${getSafeReplacementExercise(barriers, femaleStatus)}, ku xir 5 daqiiqo is-fidin.`,
    );
  }

  const safeMeals = (Array.isArray(rawAi?.mealAdjustments) ? rawAi.mealAdjustments : [])
    .map((line: unknown) => stripHtmlTags(line, 180))
    .filter(Boolean)
    .slice(0, 4);

  if (safeMeals.length === 0) {
    safeMeals.push(
      `Ku soco ${metrics.targetCalories} kcal maalintii (~${metrics.proteinGrams}g protein, ~${metrics.fiberGrams}g fiber) adigoo cabbiraya saliidda cuntada.`,
    );
  }

  const safeActions = (Array.isArray(rawAi?.actionSteps) ? rawAi.actionSteps : [])
    .map((line: unknown) => stripHtmlTags(line, 180))
    .filter(Boolean)
    .slice(0, 4);

  if (safeActions.length === 0) {
    safeActions.push(
      `Ilaali cabitaanka biyaha (${metrics.waterLiters}L/maalintii) iyo hurdo ku filan`,
      'Haddii xanuun ama daal aan caadi ahayn dareento, jooji jimicsiga oo la tasho dhakhtar.',
    );
  }

  return {
    headlineSomali:
      stripHtmlTags(rawAi?.headlineSomali, 120) ||
      `Cusboonaysiinta ${Math.max(1, remainingDays)}ta Maalmood ee Socota`,
    diagnosisSomali:
      stripHtmlTags(rawAi?.diagnosisSomali, 450) ||
      'Qorshahaaga waxaa lagu cabbiray xogtaada cusub iyadoo la ilaalinayo ammaanka iyo joogteynta cuntooyinka Soomaaliga ah.',
    nextChunkTitle:
      stripHtmlTags(rawAi?.nextChunkTitle, 80) ||
      `Qorshaha Cusub (${Math.max(1, remainingDays)} Maalmood)`,
    updatedDailyCalories: metrics.targetCalories,
    updatedProteinGrams: metrics.proteinGrams,
    updatedCarbGrams: metrics.carbGrams,
    updatedFatGrams: metrics.fatGrams,
    updatedWaterLiters: metrics.waterLiters,
    updatedBurnGoal: metrics.burnGoal,
    actionSteps: safeActions,
    mealAdjustments: safeMeals,
    workoutAdjustments: safeWorkoutAdj,
    coachMessageSomali:
      stripHtmlTags(rawAi?.coachMessageSomali, 320) ||
      'Horumarkaagu wuxuu ku xiran yahay joogteyn degan. Qorshahani waa hagitaan guud oo caafimaad.',
    clinicalWarnings: [...metrics.clinicalNotices, metrics.screeningDisclaimer],
  };
}
