// Deterministic clinical screening, Somali food composition, workout safety,
// and AI validation module shared between server.ts, UI logic, and tests.

export type AdultGender = 'rag' | 'dumar';
export type GoalType = 'dhimis' | 'murqo' | 'xoog' | 'kordhin' | 'caafimaad' | 'ilaalin';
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
  gender?: string;
  weightKg?: number | string;
  heightCm?: number | string;
  activityLevel?: string;
  goal?: string;
  femaleStatus?: string;
  barriers?: string[];
}

export interface AdultClinicalMetrics {
  dob: string;
  birthYear: number;
  ageYears: number;
  gender: AdultGender;
  weightKg: number;
  heightCm: number;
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

export interface SomaliFoodComposition {
  id: string;
  name: string;
  group:
    | 'Canjeero'
    | 'Rooti'
    | 'Fuul'
    | 'Digir'
    | 'Bariis'
    | 'Baasto'
    | 'Hilib'
    | 'Digaag'
    | 'Kalluun'
    | 'Ukun'
    | 'Caano'
    | 'Boorash'
    | 'Khudaar'
    | 'Miro'
    | 'Saliid'
    | 'Suugo';
  state: 'cooked' | 'raw';
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  source: string;
  householdNote: string;
}

export interface RecipeIngredientSpec {
  foodId: string;
  baseGrams: number;
  cookingMethod: string;
  householdUnitLabel: string;
  gramsPerUnit?: number;
}

export interface MealRecipeDefinition {
  id: string;
  name: string;
  cookingMethod: string;
  ingredients: RecipeIngredientSpec[];
  oilAssumption: string;
}

export interface ComputedIngredientRow {
  foodId: string;
  name: string;
  grams: number;
  state: 'cooked' | 'raw';
  cookingMethod: string;
  householdMeasure: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  source: string;
}

export interface ComputedMealBreakdown {
  mealId: string;
  mealName: string;
  cookingMethod: string;
  totalCookedWeightG: number;
  servingDescription: string;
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

export interface ExerciseSafetyMetadata {
  key: string;
  name: string;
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
  highIntensity?: boolean;
  highImpactKnee?: boolean;
  spinalLoadOrFlexion?: boolean;
  supineLatePregnancy?: boolean;
}

// ---------------------------------------------------------------------------
// 1. STRICT ADULT-ONLY (18+) COMPLETE DATE OF BIRTH VALIDATION
// ---------------------------------------------------------------------------

export function parseDobParts(
  day: number | string | undefined,
  month: number | string | undefined,
  year: number | string | undefined,
): string | null {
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

// ---------------------------------------------------------------------------
// 2. DETERMINISTIC ADULT CLINICAL & METABOLIC CALCULATIONS
// ---------------------------------------------------------------------------

export function normalizeGoal(raw: unknown): GoalType {
  const g = String(raw || '').toLowerCase().trim();
  if (g === 'dhimis' || g === 'murqo' || g === 'xoog' || g === 'kordhin' || g === 'caafimaad' || g === 'ilaalin') {
    return g;
  }
  return 'dhimis';
}

export function normalizeGender(raw: unknown): AdultGender {
  const g = String(raw || '').toLowerCase().trim();
  if (g === 'dumar' || g === 'female' || g === 'f') return 'dumar';
  return 'rag';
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
  return 'none';
}

export function classifyAdultBmiSomali(bmi: number): string {
  if (bmi < 18.5) return 'Miisaan Hooseeya (Underweight — Qiyaas Guud)';
  if (bmi < 25) return 'Miisaan Caadi ah (Healthy Range — Qiyaas Guud)';
  if (bmi < 30) return 'Miisaan Dheeraad ah (Overweight — Qiyaas Guud)';
  return 'Cayil (Obesity Range — Qiyaas Guud)';
}

export function calculateAdultMetrics(input: ClinicalMetricsInput): AdultClinicalMetrics {
  const ageCheck = validateProfileAdultEligibility(input, {
    allowLegacyBirthYear: Boolean(input.allowLegacyBirthYear),
  });
  if (!ageCheck.valid || !ageCheck.ageYears || !ageCheck.birthYear || !ageCheck.dob) {
    throw new Error(ageCheck.reason || '18+ adult date of birth is required.');
  }

  const gender = normalizeGender(input.gender);
  const rawWeight = Number(input.weightKg);
  const rawHeight = Number(input.heightCm);
  const weightKg = Number.isFinite(rawWeight) ? Math.min(250, Math.max(35, rawWeight)) : 75;
  const heightCm = Number.isFinite(rawHeight) ? Math.min(230, Math.max(120, rawHeight)) : 170;

  const actMap: Record<ActivityKey, number> = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    active: 1.725,
  };
  const rawAct = String(input.activityLevel || 'light').toLowerCase().trim() as ActivityKey;
  const multiplier = actMap[rawAct] || 1.375;

  // Mifflin-St Jeor Adult BMR
  const bmr = Math.round(
    10 * weightKg + 6.25 * heightCm - 5 * ageCheck.ageYears + (gender === 'rag' ? 5 : -161),
  );
  const tdee = Math.round(bmr * multiplier);

  const bmiRaw = weightKg / Math.pow(heightCm / 100, 2);
  const bmi = Math.round(bmiRaw * 10) / 10;

  const goal = normalizeGoal(input.goal);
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
    // Evidence-based conservative non-deficit allowances (IOM/ACOG guidance ranges, not diagnostic prescriptions)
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
    // Conservative lactation allowance (typically ~330-400 kcal above pre-pregnancy baseline; no deficit plan)
    const extraLactation = femaleStatus === 'breastfeeding_6_plus' ? 250 : 330;
    targetCalories = Math.max(1800, tdee + extraLactation);
    clinicalNotices.push(
      'Xaaladda Naas-Nuujinta: Barnaamijkan kama jaro kaloori adag hooyada nuujinaysa si caanaha iyo caafimaadka hooyadu u ilaalsanaadaan. Fadlan la tasho dhakhtar ama khabiir nafaqo.',
    );
  } else if (isPostpartum) {
    requiresProfessionalReview = true;
    // Recovery first; no aggressive deficit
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
// 3. EVIDENCE-BASED SOMALI FOOD COMPOSITION & RECIPE BREAKDOWN
// ---------------------------------------------------------------------------

export const SOMALI_FOOD_COMPOSITION: Record<string, SomaliFoodComposition> = {
  canjeero: {
    id: 'canjeero',
    name: 'Canjeero (Sorghum/Wheat Fermented Flatbread)',
    group: 'Canjeero',
    state: 'cooked',
    kcalPer100g: 176,
    proteinPer100g: 5.1,
    carbsPer100g: 35.8,
    fatPer100g: 1.4,
    fiberPer100g: 2.3,
    source: 'FAO-INFOODS / East African FCT sorghum-wheat flatbread estimate',
    householdNote: '1 xabbo oo dhexdhexaad ah ~60–75g; qoysasku way ku kala duwan yihiin saamiga burka iyo hadhuudhka.',
  },
  rooti: {
    id: 'rooti',
    name: 'Rooti (Whole/Mixed Wheat Bread)',
    group: 'Rooti',
    state: 'cooked',
    kcalPer100g: 252,
    proteinPer100g: 9.0,
    carbsPer100g: 46.5,
    fatPer100g: 3.1,
    fiberPer100g: 4.2,
    source: 'USDA FoodData Central (Wheat Bread)',
    householdNote: '1 jeex oo Rooti ah ~35–45g; rootiga cad wuxuu leeyahay fiber ka yar rootiga hadhuudhka/buunshaha.',
  },
  fuul: {
    id: 'fuul',
    name: 'Fuul (Cooked Fava Beans)',
    group: 'Fuul',
    state: 'cooked',
    kcalPer100g: 110,
    proteinPer100g: 7.6,
    carbsPer100g: 19.7,
    fatPer100g: 0.4,
    fiberPer100g: 5.4,
    source: 'USDA FDC (Broadbeans / Fava beans, cooked, boiled)',
    householdNote: '1 koob oo fuul karsan ~170g (saliidda lagu daro waxaa loo xisaabiyay gaar).',
  },
  digir: {
    id: 'digir',
    name: 'Digir (Cooked Red Kidney / Cowpeas)',
    group: 'Digir',
    state: 'cooked',
    kcalPer100g: 127,
    proteinPer100g: 8.7,
    carbsPer100g: 22.8,
    fatPer100g: 0.5,
    fiberPer100g: 6.4,
    source: 'USDA FDC (Kidney/Common Beans, boiled)',
    householdNote: '1 koob oo digir karsan ~175g; cambuulo iyo digirta saliidda badan lagu daro kaloorigu waa kordhaa.',
  },
  bariis: {
    id: 'bariis',
    name: 'Bariis (Cooked White Basmati Rice, plain boiled)',
    group: 'Bariis',
    state: 'cooked',
    kcalPer100g: 130,
    proteinPer100g: 2.7,
    carbsPer100g: 28.2,
    fatPer100g: 0.3,
    fiberPer100g: 0.4,
    source: 'USDA FDC (White Rice, long-grain, cooked)',
    householdNote: 'Bariiska Soomaaliga ee xawaashka & saliidda leh kaloorigiisu wuu ka badan yahay bariiska cad; saliidda waxaa loo daray gaar.',
  },
  baasto: {
    id: 'baasto',
    name: 'Baasto (Cooked Enriched Spaghetti)',
    group: 'Baasto',
    state: 'cooked',
    kcalPer100g: 158,
    proteinPer100g: 5.8,
    carbsPer100g: 30.9,
    fatPer100g: 0.9,
    fiberPer100g: 1.8,
    source: 'USDA FDC (Pasta / Spaghetti, cooked)',
    householdNote: '100g baasto qallalan waxay noqotaa ~220–240g markii la kariyo.',
  },
  hilib: {
    id: 'hilib',
    name: 'Hilib Ari/Lo’ (Cooked Lean Beef/Goat, stewed)',
    group: 'Hilib',
    state: 'cooked',
    kcalPer100g: 215,
    proteinPer100g: 27.5,
    carbsPer100g: 0.0,
    fatPer100g: 11.2,
    fiberPer100g: 0.0,
    source: 'USDA FDC (Lean Beef/Goat, braised/cooked)',
    householdNote: 'Hilibka baruurta leh wuxuu yeelan karaa 260–320 kcal/100g; qiimahan waa hilib aan baruur badnayn.',
  },
  digaag: {
    id: 'digaag',
    name: 'Digaag (Cooked Skinless Chicken Breast/Thigh Mix)',
    group: 'Digaag',
    state: 'cooked',
    kcalPer100g: 165,
    proteinPer100g: 31.0,
    carbsPer100g: 0.0,
    fatPer100g: 3.6,
    fiberPer100g: 0.0,
    source: 'USDA FDC (Chicken breast, roasted, skinless)',
    householdNote: 'Haddii maqaar iyo saliid dheeri ah lagu shiilo, dufanku wuxuu kordhaa ~5–9g/100g.',
  },
  kalluun: {
    id: 'kalluun',
    name: 'Kalluun (Cooked Tuna / Kingfish, grilled/baked)',
    group: 'Kalluun',
    state: 'cooked',
    kcalPer100g: 144,
    proteinPer100g: 28.0,
    carbsPer100g: 0.0,
    fatPer100g: 3.2,
    fiberPer100g: 0.0,
    source: 'USDA FDC / FAO Marine Fish FCT (Grilled lean marine fish)',
    householdNote: 'Kalluunka la shiilo (deep-fried) saliidda uu nuugo awgeed wuu ka kaloori badan yahay kan la dubo.',
  },
  ukun: {
    id: 'ukun',
    name: 'Ukun (Whole Cooked Egg)',
    group: 'Ukun',
    state: 'cooked',
    kcalPer100g: 147,
    proteinPer100g: 12.6,
    carbsPer100g: 1.1,
    fatPer100g: 9.9,
    fiberPer100g: 0.0,
    source: 'USDA FDC (Whole Egg, cooked/boiled)',
    householdNote: '1 xabbo oo ukun ah (miisaanka qolofta la’aan) ~50g (~74 kcal, 6.3g protein).',
  },
  caano: {
    id: 'caano',
    name: 'Caano (Whole Milk / Fresh Milk)',
    group: 'Caano',
    state: 'cooked',
    kcalPer100g: 61,
    proteinPer100g: 3.2,
    carbsPer100g: 4.8,
    fatPer100g: 3.3,
    fiberPer100g: 0.0,
    source: 'USDA FDC (Whole Milk 3.25%)',
    householdNote: '1 koob (240ml) ≈ 244g (~149 kcal); caanaha geela waxay leeyihiin ~50–62 kcal/100g iyadoo ku xiran xilliga.',
  },
  boorash: {
    id: 'boorash',
    name: 'Boorash / Oats (Cooked Oat Porridge in water)',
    group: 'Boorash',
    state: 'cooked',
    kcalPer100g: 71,
    proteinPer100g: 2.5,
    carbsPer100g: 12.0,
    fatPer100g: 1.5,
    fiberPer100g: 1.7,
    source: 'USDA FDC (Oatmeal, cooked with water)',
    householdNote: 'Boorash caano iyo sonkor lagu kariyo kaloorigiisu wuu kordhaa; caanaha iyo saliidda/subagga gaar u xisaabi.',
  },
  khudaar: {
    id: 'khudaar',
    name: 'Khudaar Isku-dhafan (Salad, Tomato, Onion, Spinach)',
    group: 'Khudaar',
    state: 'raw',
    kcalPer100g: 24,
    proteinPer100g: 1.4,
    carbsPer100g: 4.5,
    fatPer100g: 0.2,
    fiberPer100g: 2.1,
    source: 'USDA FDC (Mixed fresh vegetables)',
    householdNote: '1 saxan yar oo ansalaato/khudaar ah ~120–150g.',
  },
  miro: {
    id: 'miro',
    name: 'Miro (Moos/Babaay/Cambe Isku-dhafan)',
    group: 'Miro',
    state: 'raw',
    kcalPer100g: 68,
    proteinPer100g: 0.8,
    carbsPer100g: 17.2,
    fatPer100g: 0.3,
    fiberPer100g: 2.2,
    source: 'USDA FDC (Banana/Papaya/Mango average)',
    householdNote: '1 moos yar ~100g; 1 jeex babaay ah ~140g.',
  },
  saliid: {
    id: 'saliid',
    name: 'Saliid Saytuun/Cunto (Cooking Oil)',
    group: 'Saliid',
    state: 'raw',
    kcalPer100g: 884,
    proteinPer100g: 0.0,
    carbsPer100g: 0.0,
    fatPer100g: 100.0,
    fiberPer100g: 0.0,
    source: 'USDA FDC (Vegetable / Olive Oil)',
    householdNote: '1 qaaddo yar (tsp) ≈ 4.5g (~40 kcal); 1 qaaddo weyn (tbsp) ≈ 13.5g (~119 kcal).',
  },
  suugo: {
    id: 'suugo',
    name: 'Suugo Yaanyo & Basal (Light Tomato-Onion Sauce)',
    group: 'Suugo',
    state: 'cooked',
    kcalPer100g: 48,
    proteinPer100g: 1.5,
    carbsPer100g: 7.4,
    fatPer100g: 1.4,
    fiberPer100g: 1.6,
    source: 'Calculated home recipe (tomatoes, onions, garlic, minimal oil)',
    householdNote: 'Suugada Soomaaliga kaloorigeedu wuxuu ku xiran yahay qiyaasta saliidda lagu shiilo.',
  },
};

export const MEAL_RECIPES: Record<string, MealRecipeDefinition> = {
  canjeero_ukun: {
    id: 'canjeero_ukun',
    name: 'Canjeero & Ukun iyo Suugo Fudud',
    cookingMethod: 'Canjeero bir lagu dubay + ukun iyo suugo yar oo saliid yar lagu kariyay',
    oilAssumption: '1.5 qaaddo yar (7g) saliid cunto oo lagu shiilay ukunta & basasha.',
    ingredients: [
      { foodId: 'canjeero', baseGrams: 130, cookingMethod: 'Dubid (griddle)', householdUnitLabel: 'xabbo', gramsPerUnit: 65 },
      { foodId: 'ukun', baseGrams: 100, cookingMethod: 'Karin/Dubid', householdUnitLabel: 'xabbo', gramsPerUnit: 50 },
      { foodId: 'suugo', baseGrams: 70, cookingMethod: 'Karin fudud', householdUnitLabel: 'malqacad weyn', gramsPerUnit: 25 },
      { foodId: 'khudaar', baseGrams: 80, cookingMethod: 'Qayriin (fresh)', householdUnitLabel: 'koob yar', gramsPerUnit: 80 },
      { foodId: 'saliid', baseGrams: 7, cookingMethod: 'Shiilid yar', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5 },
    ],
  },
  fuul_rooti: {
    id: 'fuul_rooti',
    name: 'Fuul & Rooti iyo Khudaar',
    cookingMethod: 'Fuul karsan oo basasha iyo yaanyada lagu daray + rooti',
    oilAssumption: '1 qaaddo weyn (10g) saliid saytuun ama cunto oo fuulka lagu darsaday.',
    ingredients: [
      { foodId: 'fuul', baseGrams: 180, cookingMethod: 'Karsan (boiled/mashed)', householdUnitLabel: 'koob', gramsPerUnit: 170 },
      { foodId: 'rooti', baseGrams: 80, cookingMethod: 'Duban (baked)', householdUnitLabel: 'jeex', gramsPerUnit: 40 },
      { foodId: 'khudaar', baseGrams: 110, cookingMethod: 'Qayriin (yaanyo/basal)', householdUnitLabel: 'saxan yar', gramsPerUnit: 110 },
      { foodId: 'saliid', baseGrams: 10, cookingMethod: 'Kordhin (drizzle)', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5 },
    ],
  },
  boorash_caano: {
    id: 'boorash_caano',
    name: 'Boorash (Oats), Caano & Miro',
    cookingMethod: 'Boorash biyo lagu kariyay oo caano iyo miro cusub lagu daray',
    oilAssumption: '0g saliid (dufanka waxaa laga helaa caanaha).',
    ingredients: [
      { foodId: 'boorash', baseGrams: 240, cookingMethod: 'Karsan (porridge)', householdUnitLabel: 'koob', gramsPerUnit: 200 },
      { foodId: 'caano', baseGrams: 180, cookingMethod: 'Karsan/Diirran', householdUnitLabel: 'koob', gramsPerUnit: 240 },
      { foodId: 'miro', baseGrams: 110, cookingMethod: 'Cusub (sliced)', householdUnitLabel: 'xabbo/koob', gramsPerUnit: 100 },
      { foodId: 'ukun', baseGrams: 50, cookingMethod: 'Karsan (boiled)', householdUnitLabel: 'xabbo', gramsPerUnit: 50 },
    ],
  },
  bariis_digaag: {
    id: 'bariis_digaag',
    name: 'Bariis, Digaag Duban & Khudaar',
    cookingMethod: 'Digaag duban (maqaar la’aan) + bariis xawaash leh + ansalaato cusub',
    oilAssumption: '1.5 qaaddo yar (7g) saliid oo bariiska iyo digaagga lagu kariyay.',
    ingredients: [
      { foodId: 'digaag', baseGrams: 150, cookingMethod: 'Dubid / Shiilid yar', householdUnitLabel: 'cad', gramsPerUnit: 150 },
      { foodId: 'bariis', baseGrams: 180, cookingMethod: 'Karsan (boiled/steamed)', householdUnitLabel: 'koob', gramsPerUnit: 150 },
      { foodId: 'khudaar', baseGrams: 140, cookingMethod: 'Qayriin (ansalaato)', householdUnitLabel: 'saxan', gramsPerUnit: 120 },
      { foodId: 'saliid', baseGrams: 7, cookingMethod: 'Karinta', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5 },
    ],
  },
  baasto_hilib: {
    id: 'baasto_hilib',
    name: 'Baasto, Hilib Shiilan & Suugo',
    cookingMethod: 'Baasto la kariyay + hilib baruur yar oo suugo yaanyo lagu daray',
    oilAssumption: '1.5 qaaddo yar (7g) saliid oo suugada iyo hilibka lagu kariyay.',
    ingredients: [
      { foodId: 'baasto', baseGrams: 170, cookingMethod: 'Karsan (boiled)', householdUnitLabel: 'koob', gramsPerUnit: 140 },
      { foodId: 'hilib', baseGrams: 130, cookingMethod: 'Karin & shiilid yar', householdUnitLabel: 'saxan yar', gramsPerUnit: 130 },
      { foodId: 'suugo', baseGrams: 80, cookingMethod: 'Karsan', householdUnitLabel: 'malqacad weyn', gramsPerUnit: 25 },
      { foodId: 'khudaar', baseGrams: 120, cookingMethod: 'Qayriin (ansalaato)', householdUnitLabel: 'saxan', gramsPerUnit: 120 },
      { foodId: 'saliid', baseGrams: 7, cookingMethod: 'Karinta suugada', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5 },
    ],
  },
  kalluun_digir: {
    id: 'kalluun_digir',
    name: 'Kalluun Duban, Digir & Khudaar',
    cookingMethod: 'Kalluun foornada ama birta lagu dubay + digir karsan + khudaar',
    oilAssumption: '1.5 qaaddo yar (7g) saliid oo kalluunka iyo digirta lagu daray.',
    ingredients: [
      { foodId: 'kalluun', baseGrams: 160, cookingMethod: 'Dubid (grilled)', householdUnitLabel: 'cad', gramsPerUnit: 160 },
      { foodId: 'digir', baseGrams: 140, cookingMethod: 'Karsan (boiled)', householdUnitLabel: 'koob', gramsPerUnit: 175 },
      { foodId: 'khudaar', baseGrams: 130, cookingMethod: 'Qayriin (fresh)', householdUnitLabel: 'saxan', gramsPerUnit: 120 },
      { foodId: 'saliid', baseGrams: 7, cookingMethod: 'Marinta dubidda', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5 },
    ],
  },
  casho_digir_miro: {
    id: 'casho_digir_miro',
    name: 'Digir Fudud, Rooti & Miro',
    cookingMethod: 'Digir karsan oo saliid yar leh + rooti hadhuudh ah + miro',
    oilAssumption: '1 qaaddo yar (5g) saliid oo digirta lagu daray.',
    ingredients: [
      { foodId: 'digir', baseGrams: 160, cookingMethod: 'Karsan (boiled)', householdUnitLabel: 'koob', gramsPerUnit: 175 },
      { foodId: 'rooti', baseGrams: 60, cookingMethod: 'Duban', householdUnitLabel: 'jeex', gramsPerUnit: 40 },
      { foodId: 'khudaar', baseGrams: 120, cookingMethod: 'Qayriin', householdUnitLabel: 'saxan', gramsPerUnit: 120 },
      { foodId: 'miro', baseGrams: 100, cookingMethod: 'Cusub', householdUnitLabel: 'xabbo', gramsPerUnit: 100 },
      { foodId: 'saliid', baseGrams: 5, cookingMethod: 'Kordhin yar', householdUnitLabel: 'qaaddo yar', gramsPerUnit: 4.5 },
    ],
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

export function matchRecipeIdFromMealText(mealIdOrName: string, mealSlot: 'quraac' | 'qado' | 'casho'): string {
  const s = String(mealIdOrName || '').toLowerCase();
  if (s.includes('fuul') || s.includes('fava')) return 'fuul_rooti';
  if (s.includes('boorash') || s.includes('oat') || s.includes('caano')) return 'boorash_caano';
  if (s.includes('canjeero') || s.includes('ukun') || s.includes('laxoox')) return 'canjeero_ukun';
  if (s.includes('kalluun') || s.includes('fish') || s.includes('jeed')) return 'kalluun_digir';
  if (s.includes('baasto') || s.includes('hilib')) return 'baasto_hilib';
  if (s.includes('bariis') || s.includes('digaag')) return 'bariis_digaag';
  if (s.includes('digir')) return 'casho_digir_miro';
  if (mealSlot === 'quraac') return 'canjeero_ukun';
  if (mealSlot === 'qado') return 'bariis_digaag';
  return 'kalluun_digir';
}

export function computeRecipeBreakdown(
  mealIdOrName: string,
  mealSlot: 'quraac' | 'qado' | 'casho',
  targetKcal: number,
): ComputedMealBreakdown {
  const recipeKey = MEAL_RECIPES[mealIdOrName]
    ? mealIdOrName
    : matchRecipeIdFromMealText(mealIdOrName, mealSlot);
  const recipe = MEAL_RECIPES[recipeKey] || MEAL_RECIPES.bariis_digaag;

  const baseKcal = computeBaselineRecipeKcal(recipe);
  const clampedTarget = Math.min(1150, Math.max(240, Number(targetKcal) || baseKcal));
  // Bound scaling ratio cleanly so household portions stay realistic
  const rawScale = clampedTarget / baseKcal;
  const scale = Math.min(1.65, Math.max(0.65, rawScale));

  let totalKcal = 0;
  let totalP = 0;
  let totalC = 0;
  let totalF = 0;
  let totalFiber = 0;
  let totalCookedWeightG = 0;
  const sources = new Set<string>();

  const ingredients: ComputedIngredientRow[] = recipe.ingredients.map((ing) => {
    const comp = SOMALI_FOOD_COMPOSITION[ing.foodId];
    const scaledGrams = ing.foodId === 'saliid'
      ? Math.max(3, Math.round(ing.baseGrams * Math.min(1.3, scale)))
      : Math.max(15, Math.round((ing.baseGrams * scale) / 5) * 5);

    const factor = scaledGrams / 100;
    const kcal = Math.round(comp.kcalPer100g * factor);
    const proteinG = Math.round(comp.proteinPer100g * factor * 10) / 10;
    const carbsG = Math.round(comp.carbsPer100g * factor * 10) / 10;
    const fatG = Math.round(comp.fatPer100g * factor * 10) / 10;
    const fiberG = Math.round(comp.fiberPer100g * factor * 10) / 10;

    totalKcal += kcal;
    totalP += proteinG;
    totalC += carbsG;
    totalF += fatG;
    totalFiber += fiberG;
    totalCookedWeightG += scaledGrams;
    sources.add(comp.source);

    const units = ing.gramsPerUnit ? Math.round((scaledGrams / ing.gramsPerUnit) * 10) / 10 : 1;
    const householdMeasure = ing.gramsPerUnit
      ? `~${units} ${ing.householdUnitLabel}`
      : ing.householdUnitLabel;

    return {
      foodId: ing.foodId,
      name: comp.name,
      grams: scaledGrams,
      state: comp.state,
      cookingMethod: ing.cookingMethod,
      householdMeasure,
      kcal,
      proteinG,
      carbsG,
      fatG,
      fiberG,
      source: comp.source,
    };
  });

  return {
    mealId: recipe.id,
    mealName: recipe.name,
    cookingMethod: recipe.cookingMethod,
    totalCookedWeightG,
    servingDescription: `1 saxan buuxa (${totalCookedWeightG}g cunto diyaarsan)`,
    oilAssumptions: recipe.oilAssumption,
    kcal: Math.round(totalKcal),
    proteinG: Math.round(totalP),
    carbsG: Math.round(totalC),
    fatG: Math.round(totalF),
    fiberG: Math.round(totalFiber),
    ingredients,
    sourceSummary: Array.from(sources).join(' | '),
    estimationDisclaimer:
      'Qiyaastan waxay ka kooban tahay miisaanka waxyaabaha ku jira (cooked/raw sida ku qoran). Cuntada guryaha lagu kariyo way ku kala duwanaan kartaa saliidda, hilibka baruurta leh, iyo cabbirka koobka.',
  };
}

// ---------------------------------------------------------------------------
// 4. WORKOUT EXERCISE METADATA & BARRIER SAFETY ENGINE
// ---------------------------------------------------------------------------

export const EXERCISE_CATALOG: Record<string, ExerciseSafetyMetadata> = {
  walk: {
    key: 'walk',
    name: 'Socod Dhexdhexaad ah / Gentle Brisk Walk',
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
    safetyLimit: 'Haddii neef-tuur daran, xanuun xabadka ah ama dawakhaad timaaddo isla markiiba jooji.',
  },
  bike: {
    key: 'bike',
    name: 'Baaskiilka Fadhiiga / Stationary Cycling',
    muscles: ['Bowdyaha Hore (Quadriceps)', 'Kubka (Calves)'],
    equipment: 'Baaskiilka Gym-ka (Stationary Bike)',
    setsReps: '15–25 daqiiqo xawaare fudud ilaa dhexdhexaad',
    restPeriod: 'Is-deji daqiiqad kasta 5 daqiiqo kadib',
    warmupNote: '3 daqiiqo wadis fudud adigoon culeys saarin.',
    cooldownNote: '3 daqiiqo tartiib u joojin & fidinta bowdada.',
    beginnerAlt: '10–12 daqiiqo culeys la’aan',
    advancedAlt: '25–30 daqiiqo culeys dhexdhexaad ah',
    homeAlt: 'Socod fadhiga/isku-fidin (haddii baaskiil maqan yahay)',
    gymAlt: 'Recumbent ama Upright Stationary Bike',
    safetyLimit: 'Ka ilaali culeyska sare dadka qaba xanuunka wadnaha; u beddel recumbent bike dhabar xanuunka.',
  },
  squat: {
    key: 'squat',
    name: 'Fadhi-Istaag / Bodyweight or Chair Squat',
    muscles: ['Bowdyaha Hore (Quadriceps)', 'Miskaha (Glutes)'],
    equipment: 'Qalab la’aan ama Kursi (Chair)',
    setsReps: '3 × 10–12 celcelis',
    restPeriod: '60 ilbiriqsi u dhaxaysa set kasta',
    warmupNote: '3 daqiiqo socod & wareejinta miskaha.',
    cooldownNote: 'Fidinta bowdyaha hore & kubka 30 ilbiriqsi.',
    beginnerAlt: 'Kursi ku fadhiiso oo ka kac (Chair Sit-to-Stand)',
    advancedAlt: 'Goblet Squat adigoo haysta dumbbell fudud',
    homeAlt: 'Chair Squat ama Bodyweight Squat',
    gymAlt: 'Box Squat ama Leg Press fudud',
    safetyLimit: 'Ka fogow boodboodka (Jump Squats) haddii aad qabto jilib xanuun ama wadno xanuun.',
    highImpactKnee: true,
  },
  pushup: {
    key: 'pushup',
    name: 'Riixista Gidaarka / Incline or Wall Pushups',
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
    safetyLimit: 'Ha rarin gacmaha haddii garbahaagu xanuunayaan; ka dooro Wall Pushup xilliga uurka.',
  },
  birddog: {
    key: 'birddog',
    name: 'Bird-Dog (Xasilloonida Dhabarka & Caloosha)',
    muscles: ['Dhabarka (Spine Stabilizers)', 'Caloosha & Dhexda (Core)'],
    equipment: 'Salli / Furaash fudud',
    setsReps: '3 × 8 dhinac kasta (tartiib)',
    restPeriod: '45–60 ilbiriqsi',
    warmupNote: 'Cat-Cow tartiib ah 6 jeer.',
    cooldownNote: 'Child’s Pose nasasho 30 ilbiriqsi.',
    beginnerAlt: 'Kaliya hal gacan ama hal lug fidi halkii mar',
    advancedAlt: 'Hayso 3 ilbiriqsi marka gacanta & lugtu siman yihiin',
    homeAlt: 'Salli/Gogol guriga',
    gymAlt: 'Mat area',
    safetyLimit: 'U fiican dhabar xanuunka fudud; jooji haddii xanuun daran kaa qabto jilbaha.',
  },
  deadbug: {
    key: 'deadbug',
    name: 'Dead Bug (Xoojinta Core-ka iyadoo Dhabarku Sugan yahay)',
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
    safetyLimit: 'Ka fogow xilliga uurka bilaha dambe (ka dooro fadhi ama dhinac u jiifid).',
    supineLatePregnancy: true,
  },
  bridge: {
    key: 'bridge',
    name: 'Glute Bridge (Qaadista Miskaha)',
    muscles: ['Miskaha (Glutes)', 'Dhabarka (Lower Back Support)'],
    equipment: 'Salli / Gogol',
    setsReps: '3 × 10–12 celcelis',
    restPeriod: '45–60 ilbiriqsi',
    warmupNote: 'Pelvic Tilts tartiib ah 6 jeer.',
    cooldownNote: 'Neefsasho & nasasho 30 ilbiriqsi.',
    beginnerAlt: 'Qaadis gaaban oo tartiib ah',
    advancedAlt: 'Hayso 2 ilbiriqsi meesha sare adigoo miskaha adkeynaya',
    homeAlt: 'Gogol guriga',
    gymAlt: 'Mat area',
    safetyLimit: 'Ha ku dhabar-jiifan muddo dheer wixii ka dambeeya bisha 4aad ee uurka.',
    supineLatePregnancy: true,
  },
  sidelying: {
    key: 'sidelying',
    name: 'Side-Lying Leg Lift (Qaadista Lugta Dhinac U Jiif)',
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
    safetyLimit: 'Ammaan u ah dhabarka, jilbaha & uurka haddii aan xanuun sinta ah jirin.',
  },
  row: {
    key: 'row',
    name: 'Seated Cable / Resistance Band Row',
    muscles: ['Dhabarka (Lats & Rhomboids)', 'Gacmaha (Biceps)'],
    equipment: 'Cable Machine ama Resistance Band',
    setsReps: '3 × 10–12 celcelis',
    restPeriod: '60 ilbiriqsi',
    warmupNote: 'Garbaha gadaal u wareeji 10 jeer.',
    cooldownNote: 'Fidinta dhabarka sare 30 ilbiriqsi.',
    beginnerAlt: 'Band Pull-Aparts oo fudud',
    advancedAlt: 'Chest-Supported Dumbbell Row',
    homeAlt: 'Resistance Band lugaha ku xiran adigoo fadhiya',
    gymAlt: 'Seated Cable Row (dhabarka toosi)',
    safetyLimit: 'Iska ilaali inaad dhabarka horay u soo qalloociso adigoo culeys jiidaya.',
  },
  breathing: {
    key: 'breathing',
    name: 'Neefsasho Qoto Dheer & Pelvic Floor Alignment',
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
    safetyLimit: 'Ha xirin neefta (ha samayn Valsalva breath-hold) haddii aad leedahay dhiig-kar ama wadno xanuun.',
  },
  stretch: {
    key: 'stretch',
    name: 'Is-Fidin Fudud & Dhaqdhaqaaqa Kala-Goysyada',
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
  },
};

const UNSAFE_PATTERNS_HEART = /\b(sprint(?:s|ing)?|hiit|burpee(?:s)?|jumping\s*jack(?:s)?|stairmaster|thruster(?:s)?|shuttle(?:s)?|box\s*jump(?:s)?|max|heavy\s*deadlift(?:s)?|leg\s*press(?:es)?)\b/i;
const UNSAFE_PATTERNS_BACK = /\b(romanian\s*deadlift(?:s)?|deadlift(?:s)?|russian\s*twist(?:s)?|leg\s*raise(?:s)?|sit[-\s]?up(?:s)?|superman(?:s)?|heavy\s*squat(?:s)?|good\s*morning(?:s)?)\b/i;
const UNSAFE_PATTERNS_KNEE = /\b(jump(?:ing)?\s*squat(?:s)?|lunge(?:s)?|sprint(?:s|ing)?|jumping|stairmaster|box\s*jump(?:s)?|plyo(?:metric(?:s)?)?|step[-\s]?up(?:s)?)\b/i;
const UNSAFE_PATTERNS_PREG = /\b(russian\s*twist(?:s)?|crunch(?:es)?|sit[-\s]?up(?:s)?|leg\s*raise(?:s)?|plank(?:s)?|burpee(?:s)?|jumping|sprint(?:s|ing)?|heavy|deadlift(?:s)?|supine)\b/i;

export function getSafeReplacementExercise(barriers: string[], femaleStatus: string): string {
  const f = normalizeFemaleStatus(femaleStatus);
  const b = new Set((barriers || []).map((x) => x.toLowerCase()));
  if (f !== 'none') {
    return 'Socod Deggan & Neefsasho Fudud (15 daqiiqo — ammaan u ah xaaladdaada)';
  }
  if (b.has('heart_condition')) {
    return 'Socod Dhexdhexaad ah ama Fadhi Is-fidin ah (15–20 daqiiqo — xoog yar, wadnaha ilaalinaya)';
  }
  if (b.has('back_pain')) {
    return 'Bird-Dog & Dead Bug Tartiib ah (3 × 8 — dhabarka ilaalinaya)';
  }
  if (b.has('knee_pain')) {
    return 'Glute Bridge & Seated Row (3 × 10 — jilbaha aan cadaadis saarayn)';
  }
  return 'Socod Fudud & Is-fidin (15 daqiiqo)';
}

export function sanitizeWorkoutLineForSafety(
  line: string,
  barriers: string[],
  femaleStatus: string,
): { text: string; replaced: boolean } {
  const clean = String(line || '').trim();
  if (!clean) return { text: clean, replaced: false };
  const b = new Set((barriers || []).map((x) => x.toLowerCase()));
  const f = normalizeFemaleStatus(femaleStatus);

  if (f !== 'none' && UNSAFE_PATTERNS_PREG.test(clean)) {
    return { text: getSafeReplacementExercise(barriers, femaleStatus), replaced: true };
  }
  if (b.has('heart_condition') && UNSAFE_PATTERNS_HEART.test(clean)) {
    return { text: getSafeReplacementExercise(barriers, femaleStatus), replaced: true };
  }
  if (b.has('back_pain') && UNSAFE_PATTERNS_BACK.test(clean)) {
    return { text: getSafeReplacementExercise(barriers, femaleStatus), replaced: true };
  }
  if (b.has('knee_pain') && UNSAFE_PATTERNS_KNEE.test(clean)) {
    return { text: getSafeReplacementExercise(barriers, femaleStatus), replaced: true };
  }
  return { text: clean, replaced: false };
}

// ---------------------------------------------------------------------------
// 5. AI OUTPUT VALIDATOR & SANITIZER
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
  const aiMeals = Array.isArray(rawAi?.mealPlan) ? rawAi.mealPlan : [];
  const defaultBreakfast = computeRecipeBreakdown('canjeero_ukun', 'quraac', metrics.targetCalories * 0.3).mealName;
  const defaultLunch = computeRecipeBreakdown('bariis_digaag', 'qado', metrics.targetCalories * 0.4).mealName;
  const defaultDinner = computeRecipeBreakdown('kalluun_digir', 'casho', metrics.targetCalories * 0.3).mealName;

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
  const workoutPlan = safeDays.map((dayName, idx) => {
    const src = aiWorkouts[idx] || {};
    const rawExercises = Array.isArray(src.exercises) ? src.exercises : [];
    const safeExercises = (rawExercises.length ? rawExercises : [
      'Socod tartiib ah 5 daqiiqo (Warm-up)',
      getSafeReplacementExercise(barriers, femaleStatus),
      'Is-fidin & neefsasho 5 daqiiqo (Cool-down)',
    ]).map((ex: unknown) => sanitizeWorkoutLineForSafety(stripHtmlTags(ex, 160), barriers, femaleStatus).text);

    const rawDur = Number(src.durationMinutes);
    const maxDur = barriers.includes('heart_condition') || metrics.isPregnancyOrLactationProtected ? 30 : 50;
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
    // Always enforce deterministic server-calculated nutrition/burn targets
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
