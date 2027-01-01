/**
 * FitPlan Somalia — Smart Daily Experience Domain Layer
 *
 * Implements:
 * - Stage B: Customer Food Replacement with FitPlan-Locked Prescribed Grams
 *   + Planned vs. Consumed Gram Tracking (never mutating prescribed plan grams)
 * - Stage C: Safe Dynamic Daily Workout Adaptation (FitPlan controls exercises)
 * - Stage D: Reminder & Notification Engine (quiet hours, Africa/Mogadishu default, dedup)
 * - Stage E: Daily Check-In Validation & Red Warning System (required vs optional)
 * - Offline-Safe Timestamped Sync Merge + Honest Customer Progress Aggregation
 *
 * Preserves all existing food IDs, recipe IDs, subscription prices ($5/$10/$15),
 * and clinical/allergy safety rules.
 */

import {
  ALLERGEN_LABELS_SO,
  DATA_QUALITY_LABELS_SO,
  DOMAIN_RECIPES,
  EXPANDED_SOMALI_FOODS,
  INTOLERANCE_LABELS_SO,
  buildSyncedMealPlanFromCatalog,
  calculateFoodPortionNutrition,
  calculateRecipeNutritionFromGrams,
  distributeMealsByFrequency,
  evaluateFoodItemSafety,
  filterMealsForSafety,
  searchSomaliCatalog,
  toActiveMealPlanningMode,
  toLegacySelectionMode,
  type ActiveMealPlanningMode,
  type AllergenKey,
  type CalculatedMacroTotals,
  type DataQualityStatus,
  type DietarySafetyProfile,
  type EatingFrequency,
  type IntoleranceKey,
  type SelectedCatalogEntry,
  type SyncedCatalogPlanSnapshot,
  type SyncedDaySlot,
  type SyncedMealEntry,
  type SyncedMealIngredientRow,
} from './fitplanDomain';

function round1(n: number): number {
  return Math.round((Number(n) || 0) * 10) / 10;
}

function roundToNearest5g(g: number): number {
  return Math.max(5, Math.round(g / 5) * 5);
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function inferPlateType(entryId: string, slot: SyncedMealEntry['slot']): string {
  const low = entryId.toLowerCase();
  if (low.includes('canjeero')) return 'canjeero_eggs';
  if (low.includes('boorash') || low.includes('oats')) return 'oats_bowl';
  if (low.includes('fuul') || low.includes('digir') || low.includes('garow') || low.includes('cambuulo')) return 'beans_bread';
  if (low.includes('beer_') || low.includes('hilib_geel') || low.includes('rooti')) return 'bread_eggs';
  if (low.includes('qamadi')) return 'qamadi_camel';
  if (low.includes('baradho') || low.includes('potato') || low.includes('suqaar')) return 'potato_chicken';
  if (low.includes('baasto') || low.includes('makarooni') || low.includes('pasta')) return 'pasta_beef';
  if (low.includes('bariis') || low.includes('surbiyaan') || low.includes('iskukaris')) return 'rice_chicken';
  if (low.includes('kalluun') || low.includes('fish') || low.includes('digaag') || low.includes('chicken') || low.includes('maraq')) return 'light_chicken';
  if (slot === 'breakfast') return 'canjeero_eggs';
  if (slot === 'dinner') return 'light_chicken';
  return 'rice_chicken';
}

function qualityTagSo(status: DataQualityStatus): string {
  if (status === 'provisional') return 'qiyaas ku-meel-gaar';
  if (status === 'estimated') return 'qiyaas';
  return 'xigasho';
}

// ---------------------------------------------------------------------------
// STAGE B: SMART MEAL REPLACEMENT (CUSTOMER CHANGES FOOD, FITPLAN LOCKS GRAMS)
// ---------------------------------------------------------------------------

export type ReplaceableMealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface SafeFoodAlternative {
  kind: 'recipe' | 'food';
  id: string;
  somaliName: string;
  englishName: string;
  calculatedGrams: number;
  kcalApprox: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface MealReplacementRecord {
  dateIso: string;
  slot: ReplaceableMealSlot;
  slotIndex?: number;
  mode?: ActiveMealPlanningMode;
  feedbackType?: 'unavailable' | 'disliked' | 'manual_choice';
  reason?: string;
  appliesToFutureOnly?: boolean;
  previousTitle: string;
  newTitle: string;
  newId: string;
  newKind: 'recipe' | 'food';
  prescribedGrams: number;
  kcalApprox: number;
  replacedAt: string;
}

export interface ReplaceMealFoodParams {
  snapshot: SyncedCatalogPlanSnapshot;
  slot: ReplaceableMealSlot;
  slotIndex?: number;
  itemIndex?: number;
  actor?: 'customer_manual' | 'fitplan_auto';
  replacement: { kind: 'recipe' | 'food'; id: string };
  dietSafety: DietarySafetyProfile;
  dislikedIds?: string[];
  unavailableIds?: string[];
  dateIso?: string;
}

export interface ReplaceMealFoodSuccess {
  ok: true;
  prescribedGramsLocked: true;
  updatedSnapshot: SyncedCatalogPlanSnapshot;
  replacedEntry: SyncedMealEntry;
  previousEntry: SyncedMealEntry | null;
  targetSlotKcal: number;
  remainingDailyKcal: number;
  record: MealReplacementRecord;
  confirmationSo: string;
  confirmationEn: string;
  warnings: string[];
}

export interface ReplaceMealFoodFailure {
  ok: false;
  reasonCode:
    | 'not_found'
    | 'allergy_blocked'
    | 'intolerance_blocked'
    | 'unavailable'
    | 'zero_calorie_unsuitable'
    | 'manual_replacement_forbidden_in_automatic';
  messageSo: string;
  messageEn: string;
  alternatives: SafeFoodAlternative[];
}

export type ReplaceMealFoodResult = ReplaceMealFoodSuccess | ReplaceMealFoodFailure;

function computeLockedMealEntryForTargetKcal(
  kind: 'recipe' | 'food',
  id: string,
  slot: ReplaceableMealSlot,
  targetSlotKcal: number,
  warnings: string[],
): SyncedMealEntry | null {
  const safeTargetKcal = clamp(Math.round(targetSlotKcal || 450), 120, 1200);

  if (kind === 'food') {
    const food = EXPANDED_SOMALI_FOODS[id];
    if (!food || food.kcalPer100g <= 0) return null;

    const rawNeededG = (safeTargetKcal / food.kcalPer100g) * 100;
    const isLiquidOrDrink =
      food.mealSlots.includes('drink') ||
      String(food.group || '').toLowerCase().includes('caano') ||
      String(food.group || '').toLowerCase().includes('cabitaan');
    const minG = isLiquidOrDrink ? 100 : 35;
    const maxG = isLiquidOrDrink ? 450 : 480;
    const lockedGrams = roundToNearest5g(clamp(rawNeededG, minG, maxG));
    const calc = calculateFoodPortionNutrition(id, lockedGrams);
    if (!calc) return null;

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
      `${food.somaliName}: ${calc.totalGrams}g — Qadarka qorshaha FitPlan`,
    ];

    return {
      key: `food:${food.id}`,
      kind: 'food',
      id: food.id,
      slot,
      plateType: inferPlateType(food.id, slot),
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

  const recipe = DOMAIN_RECIPES[id];
  if (!recipe) return null;
  const baseCalc = calculateRecipeNutritionFromGrams(id);
  if (!baseCalc || baseCalc.kcal <= 0) return null;

  const scale = clamp(safeTargetKcal / baseCalc.kcal, 0.55, 1.65);
  const overrides: Record<string, number> = {};
  for (const ing of recipe.ingredients) {
    if (ing.isOil) {
      // Keep oil strictly within base safety cap (never inflate cooking oil)
      overrides[ing.foodId] = Math.min(ing.grams, Math.max(0, round1(ing.grams * Math.min(1, scale))));
    } else {
      overrides[ing.foodId] = roundToNearest5g(ing.grams * scale);
    }
  }

  const scaledCalc = calculateRecipeNutritionFromGrams(id, overrides);
  if (!scaledCalc) return null;

  const ingredientRows: SyncedMealIngredientRow[] = scaledCalc.lines.map((ln) => {
    const stateLabel =
      ln.state === 'cooked' ? 'karsan' : ln.state === 'fermented_starter' ? 'khamiir' : 'cayriin';
    const qTag = qualityTagSo(ln.dataQualityStatus);
    return {
      id: ln.foodId,
      name: ln.somaliName,
      grams: ln.grams,
      state: ln.state,
      measureTxt: `${ln.grams}g ${stateLabel} (${qTag})`,
      kcal: ln.kcal,
      p: ln.proteinG,
      c: ln.carbsG,
      f: ln.fatG,
      fiber: ln.fiberG,
      dataQualityStatus: ln.dataQualityStatus,
      sourceRefId: ln.sourceRefId,
    };
  });

  const breakdownLines = ingredientRows
    .filter((row) => row.id !== 'ground_maize_raw')
    .map((row) => `${row.name}: ${row.grams}g`);
  if (scaledCalc.addedOilGrams > 0) {
    breakdownLines.push(`Saliidda karinta: ${scaledCalc.addedOilGrams}g (Saliid Saytuun ama saliid caadi ah)`);
  }

  return {
    key: `recipe:${recipe.id}`,
    kind: 'recipe',
    id: recipe.id,
    slot,
    plateType: inferPlateType(recipe.id, slot),
    title: recipe.somaliName,
    englishName: recipe.englishName || recipe.somaliName,
    dataQualityStatus: scaledCalc.dataQualityStatus,
    cookedWeightMeasured: false,
    totalGrams: scaledCalc.totalGrams,
    addedOilGrams: scaledCalc.addedOilGrams,
    kcalApprox: scaledCalc.kcal,
    pGrams: round1(scaledCalc.proteinG),
    cGrams: round1(scaledCalc.carbsG),
    fGrams: round1(scaledCalc.fatG),
    fiberGrams: round1(scaledCalc.fiberG),
    cookingMethod: recipe.cookingMethod,
    oilAssumption:
      scaledCalc.addedOilGrams > 0
        ? `${scaledCalc.addedOilGrams}g saliid la cabbiray`
        : '0g saliid lagu daray',
    starterNote: scaledCalc.starterNote,
    sourceSummary: Array.from(new Set(scaledCalc.lines.map((l) => l.sourceRefId))).slice(0, 3).join('; '),
    ingredientRows,
    breakdownLines,
    warnings,
  };
}

function buildSafeAlternativesForSlot(
  slot: ReplaceableMealSlot,
  targetSlotKcal: number,
  dietSafety: DietarySafetyProfile,
  unavailableSet: Set<string>,
  dislikedSet: Set<string>,
  excludeId: string,
): SafeFoodAlternative[] {
  const candidates = searchSomaliCatalog('', {
    category: slot,
    includeRecipes: true,
    includeFoods: true,
  });

  const out: SafeFoodAlternative[] = [];
  for (const item of candidates) {
    if (item.id === excludeId || unavailableSet.has(item.id) || dislikedSet.has(item.id)) continue;
    if (item.kind === 'food') {
      const f = EXPANDED_SOMALI_FOODS[item.id];
      if (!f || f.kcalPer100g <= 0) continue;
      const safety = evaluateFoodItemSafety(item.id, dietSafety);
      if (safety.blockedAllergy) continue;
      if (dietSafety.selectionMode === 'automatic' && safety.intolHits.length > 0) continue;
    } else {
      const rec = DOMAIN_RECIPES[item.id];
      if (!rec) continue;
      const res = filterMealsForSafety([rec.id], dietSafety);
      if (res.allowed.length === 0) continue;
    }

    const entry = computeLockedMealEntryForTargetKcal(item.kind, item.id, slot, targetSlotKcal, []);
    if (!entry) continue;
    out.push({
      kind: item.kind,
      id: item.id,
      somaliName: entry.title,
      englishName: entry.englishName,
      calculatedGrams: entry.totalGrams,
      kcalApprox: entry.kcalApprox,
      proteinG: entry.pGrams,
      carbsG: entry.cGrams,
      fatG: entry.fGrams,
    });
    if (out.length >= 4) break;
  }
  return out;
}

function recomputeSnapshotTotals(snapshot: SyncedCatalogPlanSnapshot): {
  dailyTotals: CalculatedMacroTotals;
  hasEstimatedOrProvisional: boolean;
} {
  const allEntries: SyncedMealEntry[] = [
    ...snapshot.pools.breakfast,
    ...snapshot.pools.lunch,
    ...snapshot.pools.dinner,
    ...snapshot.pools.snacks,
    ...snapshot.pools.drinks,
    ...snapshot.pools.sides,
  ];
  let kcal = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  let fiberG = 0;
  let totalGrams = 0;
  let addedOilGrams = 0;
  let hasEst = false;

  for (const e of allEntries) {
    kcal += e.kcalApprox;
    proteinG += e.pGrams;
    carbsG += e.cGrams;
    fatG += e.fGrams;
    fiberG += e.fiberGrams;
    totalGrams += e.totalGrams;
    addedOilGrams += e.addedOilGrams;
    if (e.dataQualityStatus !== 'reference') hasEst = true;
  }

  return {
    dailyTotals: {
      kcal: Math.round(kcal),
      proteinG: round1(proteinG),
      carbsG: round1(carbsG),
      fatG: round1(fatG),
      fiberG: round1(fiberG),
      totalGrams: Math.round(totalGrams),
      addedOilGrams: round1(addedOilGrams),
    },
    hasEstimatedOrProvisional: hasEst,
  };
}

/**
 * Replaces a meal slot's food with an approved catalog food or recipe.
 * Customer chooses ONLY the food name/item; FitPlan calculates and locks the prescribed grams.
 * Strictly respects allergies, intolerances, availability, and Automatic vs My Food Choice separation.
 */
export function replaceMealFoodWithLockedGrams(params: ReplaceMealFoodParams): ReplaceMealFoodResult {
  const {
    snapshot,
    slot,
    slotIndex,
    itemIndex = 0,
    actor,
    replacement,
    dietSafety,
    dislikedIds = [],
    unavailableIds = [],
    dateIso = new Date().toISOString().slice(0, 10),
  } = params;

  // Enforce strict separation: customers CANNOT manually replace foods in Automatic Meal Plan
  if (actor === 'customer_manual' && snapshot.selectionMode === 'automatic') {
    return {
      ok: false,
      reasonCode: 'manual_replacement_forbidden_in_automatic',
      messageSo:
        'Habka Otomaatigga (FitPlan) kuma oggola inaad gacan ahaan u beddesho cuntada. Fadlan taabo "Ma heli karo" ama "Ma jecli cuntadan" si FitPlan kuu doorto beddel ammaan ah.',
      messageEn:
        'Automatic Meal Plan does not allow manual food replacement. Use "Not available" or "I dislike this meal" so FitPlan selects a safe replacement.',
      alternatives: [],
    };
  }

  const unavailableSet = new Set(unavailableIds);
  const dislikedSet = new Set(dislikedIds);
  const poolKey = slot === 'snack' ? 'snacks' : slot;
  const currentPool = [...snapshot.pools[poolKey]];
  const targetDaySlot =
    typeof slotIndex === 'number'
      ? snapshot.daySlots.find((ds) => ds.slotIndex === slotIndex)
      : snapshot.daySlots.find((ds) => ds.slotType === slot);
  const previousEntry = targetDaySlot?.items[itemIndex] || currentPool[itemIndex] || null;

  const slotDist = distributeMealsByFrequency(
    snapshot.goalSummary.targetCalories || 2000,
    snapshot.frequency,
  );
  const slotPeriodMap: Record<ReplaceableMealSlot, string[]> = {
    breakfast: ['subax'],
    lunch: ['duhur'],
    dinner: ['habeen'],
    snack: ['galab/casir', 'cuntooyinka dhexdooda'],
  };
  const matchingSlotDist =
    (typeof slotIndex === 'number' ? slotDist.find((s) => s.slotIndex === slotIndex) : null) ||
    slotDist.find((s) => slotPeriodMap[slot].includes(s.periodSo)) ||
    slotDist[0];
  const targetSlotKcal =
    previousEntry && previousEntry.kcalApprox > 0
      ? previousEntry.kcalApprox
      : targetDaySlot && targetDaySlot.targetKcal > 0
        ? targetDaySlot.targetKcal
        : (matchingSlotDist?.targetKcal || 450);

  // Enforce mode alignment with snapshot
  const effectiveSafety: DietarySafetyProfile = {
    ...dietSafety,
    selectionMode: snapshot.selectionMode,
  };

  // 1. Validate availability
  if (unavailableSet.has(replacement.id)) {
    return {
      ok: false,
      reasonCode: 'unavailable',
      messageSo: 'Cuntadan waxay ku jirtaa liiska cuntooyinka aan kuu diyaarka ahayn. Fadlan dooro beddel kale.',
      messageEn: 'This food is marked unavailable in your preferences. Please choose an available alternative.',
      alternatives: buildSafeAlternativesForSlot(slot, targetSlotKcal, effectiveSafety, unavailableSet, dislikedSet, replacement.id),
    };
  }

  // 2. Validate existence + allergy / intolerance safety
  const warnings: string[] = [];
  if (replacement.kind === 'food') {
    const food = EXPANDED_SOMALI_FOODS[replacement.id];
    if (!food) {
      return {
        ok: false,
        reasonCode: 'not_found',
        messageSo: 'Cuntada la doortay laguma helin kaydka FitPlan.',
        messageEn: 'Selected food was not found in the FitPlan catalog.',
        alternatives: buildSafeAlternativesForSlot(slot, targetSlotKcal, effectiveSafety, unavailableSet, dislikedSet, replacement.id),
      };
    }
    if (food.kcalPer100g <= 0) {
      return {
        ok: false,
        reasonCode: 'zero_calorie_unsuitable',
        messageSo: `${food.somaliName} ma leh tamar ku filan (0 kcal) oo lagu beddeli karo waqtigan cuntada.`,
        messageEn: `${food.englishName} has 0 kcal and cannot replace a planned meal slot.`,
        alternatives: buildSafeAlternativesForSlot(slot, targetSlotKcal, effectiveSafety, unavailableSet, dislikedSet, replacement.id),
      };
    }
    const safety = evaluateFoodItemSafety(food.id, effectiveSafety);
    if (safety.blockedAllergy) {
      return {
        ok: false,
        reasonCode: 'allergy_blocked',
        messageSo: `${food.somaliName} lama dooran karo sababtoo ah waxay leedahay xasaasiyad (${safety.blockedAllergy}).`,
        messageEn: `${food.englishName} is blocked due to your allergy (${safety.blockedAllergy}).`,
        alternatives: buildSafeAlternativesForSlot(slot, targetSlotKcal, effectiveSafety, unavailableSet, dislikedSet, replacement.id),
      };
    }
    if (effectiveSafety.selectionMode === 'automatic' && safety.intolHits.length > 0) {
      const intolNames = safety.intolHits.join(', ');
      return {
        ok: false,
        reasonCode: 'intolerance_blocked',
        messageSo: `${food.somaliName} kuma habboona qorshaha Otomaatigga sababtoo ah u-adkaysi la'aan (${intolNames}).`,
        messageEn: `${food.englishName} is excluded in Automatic mode due to intolerance (${intolNames}).`,
        alternatives: buildSafeAlternativesForSlot(slot, targetSlotKcal, effectiveSafety, unavailableSet, dislikedSet, replacement.id),
      };
    }
    if (safety.warningSo) warnings.push(safety.warningSo);
  } else {
    const recipe = DOMAIN_RECIPES[replacement.id];
    if (!recipe) {
      return {
        ok: false,
        reasonCode: 'not_found',
        messageSo: 'Saxanka la doortay laguma helin kaydka FitPlan.',
        messageEn: 'Selected recipe was not found in the FitPlan catalog.',
        alternatives: buildSafeAlternativesForSlot(slot, targetSlotKcal, effectiveSafety, unavailableSet, dislikedSet, replacement.id),
      };
    }
    const filtered = filterMealsForSafety([recipe.id], effectiveSafety);
    if (filtered.allowed.length === 0) {
      const isAllergy = recipe.ingredients.some((ing) => {
        const f = EXPANDED_SOMALI_FOODS[ing.foodId];
        return f && f.allergens.some((a) => effectiveSafety.allergies.includes(a));
      });
      return {
        ok: false,
        reasonCode: isAllergy ? 'allergy_blocked' : 'intolerance_blocked',
        messageSo: isAllergy
          ? `${recipe.somaliName} lama dooran karo sababtoo ah waxaa ku jira maaddo aad xasaasiyad ku leedahay.`
          : `${recipe.somaliName} waxaa ku jira maaddo kugu keeni karta u-adkaysi la'aan qorshaha Otomaatigga.`,
        messageEn: isAllergy
          ? `${recipe.englishName || recipe.somaliName} is blocked due to your saved allergy restrictions.`
          : `${recipe.englishName || recipe.somaliName} is excluded in Automatic mode due to your intolerance preferences.`,
        alternatives: buildSafeAlternativesForSlot(slot, targetSlotKcal, effectiveSafety, unavailableSet, dislikedSet, replacement.id),
      };
    }
    const recipeWarn = filtered.warnings.find((w) => w.recipeId === recipe.id);
    if (recipeWarn) {
      warnings.push(recipeWarn.warning);
    }
  }

  // 3. Calculate FitPlan-locked gram quantity for target slot kcal
  const newEntry = computeLockedMealEntryForTargetKcal(
    replacement.kind,
    replacement.id,
    slot,
    targetSlotKcal,
    warnings,
  );
  if (!newEntry) {
    return {
      ok: false,
      reasonCode: 'zero_calorie_unsuitable',
      messageSo: 'FitPlan ma xisaabin karin qadar ku habboon cuntadan. Fadlan dooro mid kale.',
      messageEn: 'FitPlan could not calculate a safe portion for this item. Please pick another option.',
      alternatives: buildSafeAlternativesForSlot(slot, targetSlotKcal, effectiveSafety, unavailableSet, dislikedSet, replacement.id),
    };
  }

  // 4. Update ONLY the requested slot without touching other empty slots (preserves My Food Choice honesty)
  const matchingPoolIdx =
    previousEntry
      ? currentPool.findIndex((p) => p.key === previousEntry.key)
      : -1;
  if (matchingPoolIdx >= 0) {
    currentPool[matchingPoolIdx] = newEntry;
  } else if (itemIndex >= 0 && itemIndex < currentPool.length && typeof slotIndex !== 'number') {
    currentPool[itemIndex] = newEntry;
  } else {
    currentPool.push(newEntry);
  }

  const updatedPools = {
    ...snapshot.pools,
    [poolKey]: currentPool,
  };

  // Update matching daySlot (by exact slotIndex if provided, else first matching slotType) without filling unrelated empty slots
  let replacedInDaySlot = false;
  const updatedDaySlots: SyncedDaySlot[] = snapshot.daySlots.map((ds) => {
    const isMatch =
      typeof slotIndex === 'number'
        ? ds.slotIndex === slotIndex
        : ds.slotType === slot && !replacedInDaySlot;
    if (!isMatch) return ds;
    replacedInDaySlot = true;
    const nextItems = ds.items.length > 0
      ? ds.items.map((it, idx) => (idx === itemIndex ? newEntry : it))
      : [newEntry];
    return {
      ...ds,
      isEmpty: nextItems.length === 0,
      emptyReason: undefined,
      items: nextItems,
      kcalApprox: Math.round(nextItems.reduce((s, x) => s + x.kcalApprox, 0)),
      pGrams: round1(nextItems.reduce((s, x) => s + x.pGrams, 0)),
      cGrams: round1(nextItems.reduce((s, x) => s + x.cGrams, 0)),
      fGrams: round1(nextItems.reduce((s, x) => s + x.fGrams, 0)),
      fiberGrams: round1(nextItems.reduce((s, x) => s + x.fiberGrams, 0)),
    };
  });

  const draftSnapshot: SyncedCatalogPlanSnapshot = {
    ...snapshot,
    activeMealPlanningMode: toActiveMealPlanningMode(snapshot.selectionMode),
    generatedAt: new Date().toISOString(),
    pools: updatedPools,
    daySlots: updatedDaySlots,
  };

  const { dailyTotals, hasEstimatedOrProvisional } = recomputeSnapshotTotals(draftSnapshot);
  const updatedSnapshot: SyncedCatalogPlanSnapshot = {
    ...draftSnapshot,
    dailyTotals,
    hasEstimatedOrProvisional,
    warnings: Array.from(new Set([...snapshot.warnings, ...warnings])),
  };

  const remainingDailyKcal = Math.max(
    0,
    Math.round((updatedSnapshot.goalSummary.targetCalories || 2000) - dailyTotals.kcal),
  );

  const record: MealReplacementRecord = {
    dateIso,
    slot,
    slotIndex,
    mode: toActiveMealPlanningMode(snapshot.selectionMode),
    feedbackType: actor === 'fitplan_auto' ? undefined : 'manual_choice',
    previousTitle: previousEntry?.title || 'Lama dooran',
    newTitle: newEntry.title,
    newId: newEntry.id,
    newKind: newEntry.kind,
    prescribedGrams: newEntry.totalGrams,
    kcalApprox: newEntry.kcalApprox,
    replacedAt: new Date().toISOString(),
  };

  return {
    ok: true,
    prescribedGramsLocked: true,
    updatedSnapshot,
    replacedEntry: newEntry,
    previousEntry,
    targetSlotKcal,
    remainingDailyKcal,
    record,
    confirmationSo: 'Cuntada waa la beddelay. FitPlan wuxuu kuu xisaabiyey qadarka cusub.',
    confirmationEn: 'Meal replaced. FitPlan calculated your new prescribed portion.',
    warnings,
  };
}

// ---------------------------------------------------------------------------
// STRICT SEPARATION ENGINES: AUTOMATIC FEEDBACK, MY FOOD CHOICE & MODE SWITCH
// ---------------------------------------------------------------------------

/**
 * Derives synchronized SelectedCatalogEntry[] from a My Food Choice snapshot
 * so SomaliFoodCatalogModal, localStorage, Book, and Offline PDF stay 100% consistent.
 */
export function extractSelectedEntriesFromSnapshot(
  snapshot: SyncedCatalogPlanSnapshot,
  existingSelectedItems: SelectedCatalogEntry[] = [],
): SelectedCatalogEntry[] {
  const out: SelectedCatalogEntry[] = [];
  const seen = new Set<string>();
  for (const ds of snapshot.daySlots) {
    for (const item of ds.items) {
      const k = `${item.kind}:${item.id}:${ds.slotIndex}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({
        key: `${item.kind}:${item.id}`,
        kind: item.kind,
        id: item.id,
        slot: ds.slotType,
        grams: item.kind === 'food' ? item.totalGrams : undefined,
        ingredientOverrides:
          item.kind === 'recipe'
            ? Object.fromEntries(item.ingredientRows.map((r) => [r.id, r.grams]))
            : undefined,
      });
    }
  }
  for (const extra of existingSelectedItems) {
    if (extra.slot === 'drink' || extra.slot === 'side') {
      out.push(extra);
    }
  }
  return out;
}

export interface MyFoodChoiceSlotResultSuccess extends ReplaceMealFoodSuccess {
  updatedSelectedItems: SelectedCatalogEntry[];
}

export type MyFoodChoiceSlotResult = MyFoodChoiceSlotResultSuccess | ReplaceMealFoodFailure;

/**
 * Strictly for `my_food_choice`: customer chooses or changes ONLY the food name.
 * FitPlan calculates & locks grams and recalculates all nutrition & daily totals.
 */
export function replaceMyFoodChoiceSlotWithLockedGrams(
  params: Omit<ReplaceMealFoodParams, 'actor'> & {
    existingSelectedItems?: SelectedCatalogEntry[];
  },
): MyFoodChoiceSlotResult {
  const res = replaceMealFoodWithLockedGrams({
    ...params,
    actor: 'customer_manual',
  });
  if (!res.ok) return res;
  return {
    ...res,
    updatedSelectedItems: extractSelectedEntriesFromSnapshot(
      res.updatedSnapshot,
      params.existingSelectedItems || [],
    ),
  };
}

/**
 * Clears a My Food Choice meal slot back to empty ("Cunto dooro.") without ever
 * automatically substituting a FitPlan-selected meal.
 */
export function clearMyFoodChoiceSlot(params: {
  snapshot: SyncedCatalogPlanSnapshot;
  slotIndex: number;
  existingSelectedItems?: SelectedCatalogEntry[];
}): {
  ok: boolean;
  updatedSnapshot: SyncedCatalogPlanSnapshot;
  updatedSelectedItems: SelectedCatalogEntry[];
} {
  if (params.snapshot.selectionMode !== 'my_food_choice') {
    return {
      ok: false,
      updatedSnapshot: params.snapshot,
      updatedSelectedItems: params.existingSelectedItems || [],
    };
  }

  const targetDs = params.snapshot.daySlots.find((ds) => ds.slotIndex === params.slotIndex);
  if (!targetDs) {
    return {
      ok: false,
      updatedSnapshot: params.snapshot,
      updatedSelectedItems: params.existingSelectedItems || [],
    };
  }

  const updatedDaySlots: SyncedDaySlot[] = params.snapshot.daySlots.map((ds) => {
    if (ds.slotIndex !== params.slotIndex) return ds;
    return {
      ...ds,
      isEmpty: true,
      emptyReason: 'Cunto dooro.',
      items: [],
      kcalApprox: 0,
      pGrams: 0,
      cGrams: 0,
      fGrams: 0,
      fiberGrams: 0,
    };
  });

  const pools: SyncedCatalogPlanSnapshot['pools'] = {
    breakfast: [],
    lunch: [],
    dinner: [],
    snacks: [],
    drinks: params.snapshot.pools.drinks,
    sides: params.snapshot.pools.sides,
  };
  for (const ds of updatedDaySlots) {
    const pk = ds.slotType === 'snack' ? 'snacks' : ds.slotType;
    pools[pk].push(...ds.items);
  }

  const draft: SyncedCatalogPlanSnapshot = {
    ...params.snapshot,
    activeMealPlanningMode: 'my_food_choice',
    generatedAt: new Date().toISOString(),
    pools,
    daySlots: updatedDaySlots,
  };
  const { dailyTotals, hasEstimatedOrProvisional } = recomputeSnapshotTotals(draft);
  const updatedSnapshot: SyncedCatalogPlanSnapshot = {
    ...draft,
    dailyTotals,
    hasEstimatedOrProvisional,
  };
  return {
    ok: true,
    updatedSnapshot,
    updatedSelectedItems: extractSelectedEntriesFromSnapshot(
      updatedSnapshot,
      params.existingSelectedItems || [],
    ),
  };
}

export type AutomaticMealFeedbackType = 'unavailable' | 'disliked';

export interface AutomaticFeedbackReplacementParams {
  snapshot: SyncedCatalogPlanSnapshot;
  slot: ReplaceableMealSlot;
  slotIndex?: number;
  feedbackType: AutomaticMealFeedbackType;
  reason?: string;
  dietSafety: DietarySafetyProfile;
  likedIds?: string[];
  dislikedIds?: string[];
  unavailableIds?: string[];
  dinnerPreference?: 'light' | 'any';
  dateIso?: string;
  isCurrentSlotAlreadyConsumed?: boolean;
}

export interface AutomaticFeedbackReplacementSuccess {
  ok: true;
  prescribedGramsLocked: true;
  feedbackType: AutomaticMealFeedbackType;
  reason: string;
  appliesToFutureOnly: boolean;
  updatedSnapshot: SyncedCatalogPlanSnapshot;
  replacedEntry: SyncedMealEntry;
  previousEntry: SyncedMealEntry;
  updatedLikedIds: string[];
  updatedDislikedIds: string[];
  updatedUnavailableIds: string[];
  record: MealReplacementRecord;
  findingMessageSo: string;
  explanationSo: string;
  explanationEn: string;
}

export interface AutomaticFeedbackReplacementFailure {
  ok: false;
  reasonCode: 'not_automatic_mode' | 'slot_empty' | 'no_safe_alternative';
  messageSo: string;
  messageEn: string;
  updatedLikedIds: string[];
  updatedDislikedIds: string[];
  updatedUnavailableIds: string[];
}

export type AutomaticFeedbackReplacementResult =
  | AutomaticFeedbackReplacementSuccess
  | AutomaticFeedbackReplacementFailure;

/**
 * Strictly for `automatic_meal_plan`: customer reports "Ma heli karo" (`unavailable`)
 * or "Ma jecli cuntadan" (`disliked`) with optional reason. FitPlan records the
 * preference, selects an allowed alternative respecting allergies, intolerances,
 * likes/dislikes, unavailable foods, and nutrition targets, locks grams, updates
 * the future meal slot, and stores change history without silently substituting.
 */
export function requestAutomaticMealFeedbackReplacement(
  params: AutomaticFeedbackReplacementParams,
): AutomaticFeedbackReplacementResult {
  const {
    snapshot,
    slot,
    slotIndex,
    feedbackType,
    reason = '',
    dietSafety,
    likedIds = [],
    dislikedIds = [],
    unavailableIds = [],
    dinnerPreference = snapshot.dinnerPreference || 'light',
    dateIso = new Date().toISOString().slice(0, 10),
    isCurrentSlotAlreadyConsumed = false,
  } = params;

  if (snapshot.selectionMode !== 'automatic') {
    return {
      ok: false,
      reasonCode: 'not_automatic_mode',
      messageSo:
        'Beddelka otomaatigga ah wuxuu ka shaqeeyaa oo keliya habka FitPlan (Automatic Meal Plan).',
      messageEn:
        'Automatic feedback replacement is only available in Automatic Meal Plan mode.',
      updatedLikedIds: [...likedIds],
      updatedDislikedIds: [...dislikedIds],
      updatedUnavailableIds: [...unavailableIds],
    };
  }

  const targetDaySlot =
    typeof slotIndex === 'number'
      ? snapshot.daySlots.find((ds) => ds.slotIndex === slotIndex)
      : snapshot.daySlots.find((ds) => ds.slotType === slot);
  const previousEntry = targetDaySlot?.items[0] || null;
  if (!targetDaySlot || !previousEntry) {
    return {
      ok: false,
      reasonCode: 'slot_empty',
      messageSo: 'Waqtigan cunto ku jirta oo la beddelo lama helin.',
      messageEn: 'No meal found in this slot to replace.',
      updatedLikedIds: [...likedIds],
      updatedDislikedIds: [...dislikedIds],
      updatedUnavailableIds: [...unavailableIds],
    };
  }

  const nextLiked = likedIds.filter((id) => id !== previousEntry.id);
  const nextDisliked =
    feedbackType === 'disliked'
      ? Array.from(new Set([...dislikedIds, previousEntry.id]))
      : [...dislikedIds];
  const nextUnavailable =
    feedbackType === 'unavailable'
      ? Array.from(new Set([...unavailableIds, previousEntry.id]))
      : [...unavailableIds];

  const effectiveSafety: DietarySafetyProfile = {
    ...dietSafety,
    selectionMode: 'automatic',
  };
  const likedSet = new Set(nextLiked);
  const dislikedSet = new Set(nextDisliked);
  const unavailableSet = new Set(nextUnavailable);
  const activeDayIds = new Set(
    snapshot.daySlots.flatMap((ds) => ds.items.map((it) => it.id)),
  );

  // Rank allowed recipes first (matching FitPlan's automatic meal catalog), then safe whole foods
  const slotRecipes = Object.values(DOMAIN_RECIPES).filter((r) => {
    if (r.id === previousEntry.id) return false;
    if (dislikedSet.has(r.id) || unavailableSet.has(r.id)) return false;
    if (slot === 'dinner' && dinnerPreference === 'light' && r.heavy) {
      return false;
    }
    return r.slot === slot || (slot === 'lunch' && r.slot === 'dinner');
  });

  const safeRecipeFilter = filterMealsForSafety(
    slotRecipes.map((r) => r.id),
    effectiveSafety,
  );
  const safeRecipes = [...safeRecipeFilter.allowed].sort((ra, rb) => {
    const score = (r: typeof ra) => {
      let s = 0;
      if (likedSet.has(r.id)) s += 50;
      if (r.slot === slot) s += 20;
      if (!activeDayIds.has(r.id)) s += 15;
      if (slot === 'dinner' && dinnerPreference === 'light' && !r.heavy) s += 10;
      return s;
    };
    return score(rb) - score(ra);
  });

  let chosenReplacement: { kind: 'recipe' | 'food'; id: string } | null =
    safeRecipes.length > 0 ? { kind: 'recipe', id: safeRecipes[0].id } : null;

  if (!chosenReplacement) {
    const safeAlts = buildSafeAlternativesForSlot(
      slot,
      targetDaySlot.targetKcal || previousEntry.kcalApprox || 450,
      effectiveSafety,
      unavailableSet,
      dislikedSet,
      previousEntry.id,
    );
    if (safeAlts.length > 0) {
      chosenReplacement = { kind: safeAlts[0].kind, id: safeAlts[0].id };
    }
  }

  if (!chosenReplacement) {
    return {
      ok: false,
      reasonCode: 'no_safe_alternative',
      messageSo:
        'FitPlan ma helin cunto kale oo buuxisa xasaasiyadahaaga, u-adkaysi la’aantaada, iyo cuntooyinka la diiday. Fadlan dib u eeg liiska xasaasiyadaha ama cuntooyinka aan la helin.',
      messageEn:
        'FitPlan could not find another safe alternative matching all your allergies, intolerances, and exclusions. Please review your food restrictions.',
      updatedLikedIds: nextLiked,
      updatedDislikedIds: nextDisliked,
      updatedUnavailableIds: nextUnavailable,
    };
  }

  const replaceRes = replaceMealFoodWithLockedGrams({
    snapshot,
    slot,
    slotIndex: targetDaySlot.slotIndex,
    itemIndex: 0,
    actor: 'fitplan_auto',
    replacement: chosenReplacement,
    dietSafety: effectiveSafety,
    dislikedIds: nextDisliked,
    unavailableIds: nextUnavailable,
    dateIso,
  });

  if (!replaceRes.ok) {
    return {
      ok: false,
      reasonCode: 'no_safe_alternative',
      messageSo: replaceRes.messageSo,
      messageEn: replaceRes.messageEn,
      updatedLikedIds: nextLiked,
      updatedDislikedIds: nextDisliked,
      updatedUnavailableIds: nextUnavailable,
    };
  }

  const cleanReason = String(reason || '').trim();
  const findingMessageSo =
    feedbackType === 'unavailable'
      ? `Ma heli kartid ${previousEntry.title}? FitPlan ayaa kuu raadinaya cunto kale oo ku habboon.`
      : `Ma jeclid ${previousEntry.title}? FitPlan ayaa kuu raadinaya cunto kale oo ku habboon.`;

  const futureNoteSo = isCurrentSlotAlreadyConsumed
    ? ' Diiwaanka cuntada aad maanta hore u cuntay lama beddelin; beddelkan wuxuu khuseeyaa waqtiyada soo socda.'
    : '';
  const futureNoteEn = isCurrentSlotAlreadyConsumed
    ? ' Your completed meal record for today was preserved; this replacement applies to upcoming meal slots.'
    : '';

  const explanationSo = `FitPlan wuxuu kuu beddelay ${previousEntry.title} (${replaceRes.replacedEntry.title}). Qadarka cusub waa ${replaceRes.replacedEntry.totalGrams} g.${futureNoteSo}`;
  const explanationEn = `FitPlan replaced ${previousEntry.title} with ${replaceRes.replacedEntry.title}. New prescribed portion: ${replaceRes.replacedEntry.totalGrams} g.${futureNoteEn}`;

  const record: MealReplacementRecord = {
    ...replaceRes.record,
    slotIndex: targetDaySlot.slotIndex,
    mode: 'automatic_meal_plan',
    feedbackType,
    reason: cleanReason || (feedbackType === 'unavailable' ? 'Ma heli karo' : 'Ma jecli cuntadan'),
    appliesToFutureOnly: isCurrentSlotAlreadyConsumed,
  };

  return {
    ok: true,
    prescribedGramsLocked: true,
    feedbackType,
    reason: record.reason || '',
    appliesToFutureOnly: isCurrentSlotAlreadyConsumed,
    updatedSnapshot: replaceRes.updatedSnapshot,
    replacedEntry: replaceRes.replacedEntry,
    previousEntry,
    updatedLikedIds: nextLiked,
    updatedDislikedIds: nextDisliked,
    updatedUnavailableIds: nextUnavailable,
    record,
    findingMessageSo,
    explanationSo,
    explanationEn,
  };
}

export interface MealModePlanVersionRecord {
  versionNum: number;
  fromMode: ActiveMealPlanningMode;
  toMode: ActiveMealPlanningMode;
  switchedAt: string;
  preservedHistoricalDaysCount: number;
  todayCompletedMealsPreserved: boolean;
  noteSo: string;
  noteEn: string;
}

export interface SwitchMealPlanningModeParams {
  currentMode: 'automatic' | 'my_food_choice' | ActiveMealPlanningMode;
  targetMode: 'automatic' | 'my_food_choice' | ActiveMealPlanningMode;
  confirmed: boolean;
  currentPlanVersionNum?: number;
  frequency: EatingFrequency;
  dinnerPreference: 'light' | 'any';
  allergies: AllergenKey[];
  otherAllergyText?: string;
  intolerances: IntoleranceKey[];
  likedIds: string[];
  dislikedIds: string[];
  unavailableIds: string[];
  /** Explicit customer-chosen items for My Food Choice only (never auto-generated dishes) */
  customSelectedItems: SelectedCatalogEntry[];
  goalSummary: {
    targetCalories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
  };
  /** Read-only snapshot of existing tracker records so we verify historical logs are never modified */
  allTrackers?: Record<string, ExtendedDayTrackerEntry>;
  todayDayNum?: number;
}

export interface SwitchMealPlanningModeSuccess {
  ok: true;
  activeMealPlanningMode: ActiveMealPlanningMode;
  selectionMode: 'automatic' | 'my_food_choice';
  updatedSnapshot: SyncedCatalogPlanSnapshot;
  preservedPreferences: {
    allergies: AllergenKey[];
    otherAllergyText: string;
    intolerances: IntoleranceKey[];
    likedIds: string[];
    dislikedIds: string[];
    unavailableIds: string[];
    dinnerPreference: 'light' | 'any';
    frequency: EatingFrequency;
  };
  preservedCustomSelectedItems: SelectedCatalogEntry[];
  versionRecord: MealModePlanVersionRecord;
  messageSo: string;
  messageEn: string;
}

export interface SwitchMealPlanningModeFailure {
  ok: false;
  reasonCode: 'confirmation_required' | 'same_mode';
  messageSo: string;
  messageEn: string;
}

export type MealModeSwitchResult = SwitchMealPlanningModeSuccess | SwitchMealPlanningModeFailure;

/**
 * Switches the customer's active meal-planning mode ONLY after explicit confirmation.
 * - Never mutates historical consumed meals or completed meals for today.
 * - Preserves all allergies, intolerances, likes, dislikes, and unavailable foods.
 * - Switching to Automatic generates future meal slots via FitPlan's safety engine.
 * - Switching to My Food Choice leaves unselected future slots honestly empty ("Cunto dooro.").
 * - Produces a new incremented plan version record for versioning & server sync.
 */
export function switchMealPlanningModeSafely(
  params: SwitchMealPlanningModeParams,
): MealModeSwitchResult {
  const fromMode = toActiveMealPlanningMode(params.currentMode);
  const toMode = toActiveMealPlanningMode(params.targetMode);

  if (fromMode === toMode) {
    return {
      ok: false,
      reasonCode: 'same_mode',
      messageSo: 'Habkan cuntada ayaad hadda ku jirtaa.',
      messageEn: 'This meal-planning mode is already active.',
    };
  }

  if (params.confirmed !== true) {
    return {
      ok: false,
      reasonCode: 'confirmation_required',
      messageSo: 'Fadlan xaqiiji beddelka habka cuntada ka hor inta aan la hirgelin.',
      messageEn: 'Explicit confirmation is required before switching meal-planning modes.',
    };
  }

  const nextSelectionMode = toLegacySelectionMode(toMode);
  // Keep explicit custom items separate — never leak FitPlan's automatic dishes into My Food Choice
  const safeCustomItems = Array.isArray(params.customSelectedItems)
    ? [...params.customSelectedItems]
    : [];

  const updatedSnapshot = buildSyncedMealPlanFromCatalog(
    {
      selectionMode: nextSelectionMode,
      frequency: params.frequency,
      dinnerPreference: params.dinnerPreference,
      allergies: [...params.allergies],
      otherAllergyText: params.otherAllergyText || '',
      intolerances: [...params.intolerances],
      likedIds: [...params.likedIds],
      dislikedIds: [...params.dislikedIds],
      unavailableIds: [...params.unavailableIds],
      selectedItems: nextSelectionMode === 'my_food_choice' ? safeCustomItems : [],
    },
    params.goalSummary,
  );

  // Recalculate locked FitPlan grams for any preserved My Food Choice items so customer never has stale grams
  let finalSnapshot = updatedSnapshot;
  if (nextSelectionMode === 'my_food_choice' && safeCustomItems.length > 0) {
    for (const ds of updatedSnapshot.daySlots) {
      const first = ds.items[0];
      if (!first) continue;
      const locked = computeLockedMealEntryForTargetKcal(
        first.kind,
        first.id,
        ds.slotType,
        ds.targetKcal,
        first.warnings,
      );
      if (locked) {
        const res = replaceMealFoodWithLockedGrams({
          snapshot: finalSnapshot,
          slot: ds.slotType,
          slotIndex: ds.slotIndex,
          itemIndex: 0,
          actor: 'customer_manual',
          replacement: { kind: first.kind, id: first.id },
          dietSafety: {
            allergies: params.allergies,
            otherAllergyText: params.otherAllergyText || '',
            intolerances: params.intolerances,
            selectionMode: 'my_food_choice',
          },
          dislikedIds: params.dislikedIds,
          unavailableIds: params.unavailableIds,
        });
        if (res.ok) {
          finalSnapshot = res.updatedSnapshot;
        }
      }
    }
  }

  const trackers = params.allTrackers || {};
  const historicalCount = Object.values(trackers).filter(
    (t) => Boolean(t?.breakfast || t?.lunch || t?.dinner || t?.snacks || (t?.consumedMeals && Object.keys(t.consumedMeals).length > 0)),
  ).length;
  const todayRec = params.todayDayNum ? trackers[String(params.todayDayNum)] : undefined;
  const todayCompletedMealsPreserved = Boolean(
    todayRec && (todayRec.breakfast || todayRec.lunch || todayRec.dinner || todayRec.snacks),
  );

  const nextVersionNum = Math.max(1, Math.round(Number(params.currentPlanVersionNum) || 1)) + 1;
  const switchedAt = new Date().toISOString();
  const noteSo =
    toMode === 'automatic_meal_plan'
      ? 'Waxaa loo beddelay: FitPlan ayaa cuntada dooranaya (Otomaatig). Taariikhda cuntadii la cunay iyo dookhyadaada waa la ilaaliyey.'
      : 'Waxaa loo beddelay: Adiga ayaa cuntada dooranaya (My Food Choice). Waqtiyada aan la dooran way bannaanaanayaan ilaa aad cunto doorato.';
  const noteEn =
    toMode === 'automatic_meal_plan'
      ? 'Switched to Automatic Meal Plan (FitPlan selects meals & grams). Past consumed records and preferences were preserved.'
      : 'Switched to My Food Choice (you pick meals, FitPlan calculates grams). Unselected future slots remain empty until you choose foods.';

  return {
    ok: true,
    activeMealPlanningMode: toMode,
    selectionMode: nextSelectionMode,
    updatedSnapshot: {
      ...finalSnapshot,
      activeMealPlanningMode: toMode,
    },
    preservedPreferences: {
      allergies: [...params.allergies],
      otherAllergyText: params.otherAllergyText || '',
      intolerances: [...params.intolerances],
      likedIds: [...params.likedIds],
      dislikedIds: [...params.dislikedIds],
      unavailableIds: [...params.unavailableIds],
      dinnerPreference: params.dinnerPreference,
      frequency: params.frequency,
    },
    preservedCustomSelectedItems: safeCustomItems,
    versionRecord: {
      versionNum: nextVersionNum,
      fromMode,
      toMode,
      switchedAt,
      preservedHistoricalDaysCount: historicalCount,
      todayCompletedMealsPreserved,
      noteSo,
      noteEn,
    },
    messageSo: noteSo,
    messageEn: noteEn,
  };
}

// ---------------------------------------------------------------------------
// PLANNED GRAMS (LOCKED) VS. CONSUMED GRAMS (CUSTOMER TRACKING)
// ---------------------------------------------------------------------------

export interface ConsumedMealTrackingEntry {
  slot: ReplaceableMealSlot;
  plannedFoodId: string;
  plannedFoodTitle: string;
  plannedGrams: number;
  plannedKcal: number;
  consumedGrams: number;
  consumedKcal: number;
  consumedProteinG: number;
  consumedCarbsG: number;
  consumedFatG: number;
  status: 'completed' | 'partial' | 'skipped';
  updatedAt: string;
}

/**
 * Calculates actual consumed nutrition from what the customer reports eating,
 * without ever altering the locked FitPlan prescribed portion (`plannedEntry.totalGrams`).
 */
export function calculateConsumedMealFromPlanned(
  plannedEntry: Pick<SyncedMealEntry, 'id' | 'title' | 'totalGrams' | 'kcalApprox' | 'pGrams' | 'cGrams' | 'fGrams'>,
  slot: ReplaceableMealSlot,
  consumedGramsRaw: number,
): ConsumedMealTrackingEntry {
  const safeConsumedG = Math.max(0, Math.round(Number(consumedGramsRaw) || 0));
  const plannedG = Math.max(0, Math.round(Number(plannedEntry.totalGrams) || 0));
  const ratio = plannedG > 0 ? safeConsumedG / plannedG : 0;

  const status: ConsumedMealTrackingEntry['status'] =
    safeConsumedG === 0
      ? 'skipped'
      : plannedG > 0 && Math.abs(safeConsumedG - plannedG) <= Math.max(10, plannedG * 0.1)
        ? 'completed'
        : 'partial';

  return {
    slot,
    plannedFoodId: plannedEntry.id,
    plannedFoodTitle: plannedEntry.title,
    plannedGrams: plannedG,
    plannedKcal: Math.round(plannedEntry.kcalApprox),
    consumedGrams: safeConsumedG,
    consumedKcal: Math.round(plannedEntry.kcalApprox * ratio),
    consumedProteinG: round1(plannedEntry.pGrams * ratio),
    consumedCarbsG: round1(plannedEntry.cGrams * ratio),
    consumedFatG: round1(plannedEntry.fGrams * ratio),
    status,
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// STAGE C: SMART DAILY WORKOUT ADAPTATION (FITPLAN CONTROLS EXERCISES)
// ---------------------------------------------------------------------------

export type RecoveryStatusKey = 'good' | 'moderate' | 'poor';
export type SleepQualityKey = 'good' | 'fair' | 'poor';
export type WorkoutDifficultyKey = 'easy' | 'just_right' | 'hard' | 'too_hard';

export interface PrescribedExerciseItem {
  id: string;
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  poseKey?: string;
}

export interface DailyWorkoutCheckinInput {
  energyLevel: 1 | 2 | 3 | 4 | 5 | null;
  fatigueLevel: 1 | 2 | 3 | 4 | 5 | null;
  sorenessLevel: 1 | 2 | 3 | 4 | 5 | null;
  recoveryStatus: RecoveryStatusKey | null;
  sleepHours: number | null;
  sleepQuality?: SleepQualityKey | null;
  previousDifficulty?: WorkoutDifficultyKey | null;
  missedPreviousSession?: boolean;
  concerningSymptoms?: boolean;
  hasMissingCriticalHealthInfo?: boolean;
  location?: 'home' | 'gym' | 'outdoor';
  dayNum?: number;
  daysPerWeek?: number;
  baseDurationMin?: number;
  baseExercises: PrescribedExerciseItem[];
}

export type TrainingCyclePhase = 'foundation' | 'overload_1' | 'overload_2' | 'deload' | 'active_recovery';

export interface AdaptedDailyWorkoutPlan {
  fitplanControlled: true;
  customerCanEditExercises: false;
  adaptationMode: 'safety_stop' | 'recovery_day' | 'reduced_intensity' | 'conservative_baseline' | 'standard';
  weekNum?: number;
  cycleWeek?: 1 | 2 | 3 | 4;
  cyclePhase?: TrainingCyclePhase;
  cycleBadgeSo?: string;
  cycleBadgeEn?: string;
  intensityLabelSo: string;
  intensityLabelEn: string;
  adjustedDurationMin: number;
  volumeMultiplier: number;
  restMultiplier: number;
  explanationSo: string;
  explanationEn: string;
  safetyGuidanceSo: string | null;
  safetyGuidanceEn: string | null;
  exercises: PrescribedExerciseItem[];
}

function bumpRepsSafely(repsText: string, addReps: number): string {
  if (!addReps || /daqiiqo|min|ilbiriqsi|sec|s\b/i.test(repsText)) return repsText;
  const rangeMatch = repsText.match(/^(\d+)\s*[–-]\s*(\d+)(.*)$/);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]) + addReps;
    const b = Number(rangeMatch[2]) + addReps;
    return `${a}–${b}${rangeMatch[3]}`;
  }
  const singleMatch = repsText.match(/^(\d+)(\s*.*)$/);
  if (singleMatch) {
    return `${Number(singleMatch[1]) + addReps}${singleMatch[2]}`;
  }
  return repsText;
}

const GENTLE_RECOVERY_EXERCISES: PrescribedExerciseItem[] = [
  { id: 'rec_walk', name: 'Socod deggan (Active Recovery Walk)', sets: 1, reps: '20–30 daqiiqo', restSec: 30, poseKey: 'walking_in_place' },
  { id: 'rec_catcow', name: 'Kala-bixinta dhabarka & garbaha (Mobility)', sets: 2, reps: '8–10 dhaqdhaqaaq', restSec: 45, poseKey: 'cat_cow_stretch' },
  { id: 'rec_hip', name: 'Fududeynta miskaha & lugaha (Gentle Stretch)', sets: 2, reps: '30 ilbiriqsi dhinac walba', restSec: 30, poseKey: 'standing_quad_stretch' },
];

/**
 * Adapts today's prescribed workout safely based on recovery, fatigue, soreness, sleep,
 * 4-week scientific progression/deload cycles, active recovery rest days, and health flags.
 * FitPlan strictly controls exercise selection and NEVER increases intensity because a
 * previous session was missed.
 */
export function adaptDailyWorkoutForCustomer(input: DailyWorkoutCheckinInput): AdaptedDailyWorkoutPlan {
  const baseDur = clamp(Math.round(input.baseDurationMin || 30), 10, 75);
  const safeBase = input.baseExercises.length > 0 ? input.baseExercises : GENTLE_RECOVERY_EXERCISES;
  const safeDayNum = Math.max(1, Math.round(Number(input.dayNum) || 1));
  const weekNum = Math.floor((safeDayNum - 1) / 7) + 1;
  const cycleWeek = (((weekNum - 1) % 4) + 1) as 1 | 2 | 3 | 4;
  const dayInWeek = ((safeDayNum - 1) % 7) + 1; // 1..7
  const plannedDaysPerWeek = clamp(Math.round(Number(input.daysPerWeek) || 5), 3, 6);

  // Scheduled Active Recovery rest days (prevents overtraining & restores energy)
  const scheduledActiveRecoveryDay =
    (plannedDaysPerWeek <= 3 && (dayInWeek === 2 || dayInWeek === 4 || dayInWeek === 6 || dayInWeek === 7)) ||
    (plannedDaysPerWeek === 4 && (dayInWeek === 3 || dayInWeek === 6 || dayInWeek === 7)) ||
    (plannedDaysPerWeek === 5 && (dayInWeek === 4 || dayInWeek === 7)) ||
    (plannedDaysPerWeek >= 6 && dayInWeek === 7);

  // 1. Clinical / safety stop for concerning symptoms
  if (input.concerningSymptoms) {
    return {
      fitplanControlled: true,
      customerCanEditExercises: false,
      adaptationMode: 'safety_stop',
      weekNum,
      cycleWeek,
      cyclePhase: 'active_recovery',
      intensityLabelSo: 'Nasasho & La-tashi Caafimaad',
      intensityLabelEn: 'Rest & Medical Guidance',
      adjustedDurationMin: 0,
      volumeMultiplier: 0,
      restMultiplier: 1,
      explanationSo:
        'Waxaan joojinay jimicsiga maanta sababtoo ah waxaad sheegtay calaamado u baahan taxaddar caafimaad. Naso oo la tasho dhakhtar haddii xanuunku sii socdo.',
      explanationEn:
        'Today’s workout is paused due to concerning symptoms. Please rest and consult a healthcare professional.',
      safetyGuidanceSo:
        'Ha sameyn jimicsi culus haddii aad dareemayso xabad-xanuun, wareer, neef-qabatin, ama dhaawac daran.',
      safetyGuidanceEn:
        'Do not perform strenuous exercise if experiencing chest pain, dizziness, shortness of breath, or acute injury.',
      exercises: [],
    };
  }

  // 2. Missing critical health information — never assume readiness for intense exercise
  if (input.hasMissingCriticalHealthInfo) {
    const conservativeEx = safeBase.slice(0, Math.min(4, safeBase.length)).map((ex) => ({
      ...ex,
      sets: Math.max(1, Math.min(2, ex.sets)),
      restSec: Math.round(ex.restSec * 1.25),
    }));
    return {
      fitplanControlled: true,
      customerCanEditExercises: false,
      adaptationMode: 'conservative_baseline',
      weekNum,
      cycleWeek,
      cyclePhase: 'foundation',
      intensityLabelSo: 'Heer Fudud (Xog Caafimaad Dhiman)',
      intensityLabelEn: 'Gentle Baseline (Health Info Needed)',
      adjustedDurationMin: Math.min(20, baseDur),
      volumeMultiplier: 0.65,
      restMultiplier: 1.25,
      explanationSo:
        'Maadaama xogtaada caafimaad ama soo kabashada qaar aysan buuxsamin, FitPlan wuxuu kuu qoray jimicsi fudud oo badbaado leh maanta.',
      explanationEn:
        'Because some health or recovery details are missing, FitPlan kept today’s session light and safe.',
      safetyGuidanceSo: 'Fadlan buuxi xogtaada soo kabashada si FitPlan si sax ah kuugu habeeyo jimicsiga.',
      safetyGuidanceEn: 'Complete your recovery check-in so FitPlan can tailor your workout accurately.',
      exercises: conservativeEx,
    };
  }

  // 3. Poor recovery, severe fatigue, severe soreness, or very short sleep -> Recovery day
  const severeFatigue = (input.fatigueLevel ?? 0) >= 4;
  const severeSoreness = (input.sorenessLevel ?? 0) >= 4;
  const veryLowEnergy = input.energyLevel !== null && input.energyLevel <= 1;
  const veryShortSleep = input.sleepHours !== null && input.sleepHours > 0 && input.sleepHours < 5;

  if (
    input.recoveryStatus === 'poor' ||
    severeFatigue ||
    severeSoreness ||
    veryLowEnergy ||
    veryShortSleep
  ) {
    return {
      fitplanControlled: true,
      customerCanEditExercises: false,
      adaptationMode: 'recovery_day',
      weekNum,
      cycleWeek,
      cyclePhase: 'active_recovery',
      cycleBadgeSo: 'Auto-Regulation · Soo Kabasho',
      cycleBadgeEn: 'Auto-Regulation · Recovery',
      intensityLabelSo: 'Maalin Soo Kabasho & Kala-bixin',
      intensityLabelEn: 'Active Recovery Day',
      adjustedDurationMin: 20,
      volumeMultiplier: 0.45,
      restMultiplier: 1.5,
      explanationSo:
        'Maanta jimicsiga waan kuu fududeynay sababtoo ah hurdo yari ama daal sare (Auto-Regulation). Socod deggan iyo kala-bixin ayaa Cortisol-ka dejiya tamartaadana soo celiya.',
      explanationEn:
        'We switched today to Active Recovery because you reported high fatigue or short sleep — gentle walking & stretching lowers cortisol and restores energy.',
      safetyGuidanceSo:
        'Muruqu wuxuu dhismaa marka la nasto — cab biyo ku filan, cun burootiin, oo hel 7–8 saac oo hurdo ah.',
      safetyGuidanceEn:
        'Muscles grow during recovery — hydrate well, eat protein, and prioritize 7–8 hours of sleep.',
      exercises: GENTLE_RECOVERY_EXERCISES,
    };
  }

  // 3b. Scheduled Active Recovery rest day (2 days/week science rule to prevent overtraining)
  if (scheduledActiveRecoveryDay) {
    return {
      fitplanControlled: true,
      customerCanEditExercises: false,
      adaptationMode: 'recovery_day',
      weekNum,
      cycleWeek,
      cyclePhase: 'active_recovery',
      cycleBadgeSo: `Isbuuca ${weekNum}aad · Nasiino Firfircoon`,
      cycleBadgeEn: `Week ${weekNum} · Active Recovery`,
      intensityLabelSo: 'Maalinta Nasiinada Firfircoon (Active Recovery)',
      intensityLabelEn: 'Scheduled Active Recovery Day',
      adjustedDurationMin: 25,
      volumeMultiplier: 0.5,
      restMultiplier: 1.2,
      explanationSo:
        'Cilmi ahaan murqahaagu waxay dhismaan maalmaha nasiinada! Maanta waa nasiino firfircoon: samee 20–30 daqiiqo oo socod deggan ah iyo kala-bixin fudud si tamartaadu u kacdo.',
      explanationEn:
        'Scientifically, muscles rebuild on recovery days! Today is Active Recovery: do a 20–30 min brisk walk plus light stretching to boost energy and blood flow.',
      safetyGuidanceSo: null,
      safetyGuidanceEn: null,
      exercises: GENTLE_RECOVERY_EXERCISES,
    };
  }

  // 4. Moderate fatigue, moderate soreness, moderate recovery, or previous workout too hard -> Reduce volume/intensity
  const moderateFatigue = (input.fatigueLevel ?? 0) === 3;
  const moderateSoreness = (input.sorenessLevel ?? 0) === 3;
  const lowEnergy = input.energyLevel === 2;
  const shortSleep = input.sleepHours !== null && input.sleepHours > 0 && input.sleepHours < 6.5;

  if (
    input.recoveryStatus === 'moderate' ||
    moderateFatigue ||
    moderateSoreness ||
    lowEnergy ||
    shortSleep ||
    input.previousDifficulty === 'too_hard'
  ) {
    const reducedEx = safeBase.map((ex) => ({
      ...ex,
      sets: Math.max(2, Math.round(ex.sets * 0.72)),
      restSec: Math.round(ex.restSec * 1.25),
    }));
    return {
      fitplanControlled: true,
      customerCanEditExercises: false,
      adaptationMode: 'reduced_intensity',
      weekNum,
      cycleWeek,
      cyclePhase: 'deload',
      cycleBadgeSo: 'Auto-Regulation · −25% Culeys',
      cycleBadgeEn: 'Auto-Regulation · −25% Load',
      intensityLabelSo: 'Jimicsi La Fududeeyey (Ilaalinta Tamarta)',
      intensityLabelEn: 'Adjusted Lighter Session (Energy Protected)',
      adjustedDurationMin: Math.max(15, Math.round(baseDur * 0.8)),
      volumeMultiplier: 0.75,
      restMultiplier: 1.25,
      explanationSo:
        'Maanta jimicsiga waan kuu yareynay wareegyada (−25%) sababtoo ah hurdo ka yar 6.5h ama daal dhexdhexaad ah — sidaas ayaad isbeddel u helaysaa adigoon daalin.',
      explanationEn:
        'We reduced today’s sets (−25%) and extended rest to protect your energy after short sleep or moderate fatigue.',
      safetyGuidanceSo: null,
      safetyGuidanceEn: null,
      exercises: reducedEx,
    };
  }

  // 5. Standard training day with Scientific 4-Week Progression & Week-4 Deload Cycle
  // Never increase intensity if user missed previous session!
  if (cycleWeek === 4) {
    const deloadEx = safeBase.map((ex) => ({
      ...ex,
      sets: Math.max(2, ex.sets - 1),
      restSec: Math.round(ex.restSec * 1.15),
    }));
    return {
      fitplanControlled: true,
      customerCanEditExercises: false,
      adaptationMode: 'reduced_intensity',
      weekNum,
      cycleWeek,
      cyclePhase: 'deload',
      cycleBadgeSo: `Isbuuca ${weekNum}aad · Deload (Soo Kabasho)`,
      cycleBadgeEn: `Week ${weekNum} · Deload Week`,
      intensityLabelSo: 'Todobaadka Soo Kabashada (Deload Week)',
      intensityLabelEn: 'Scientific Deload & Recharge Week',
      adjustedDurationMin: Math.max(20, Math.round(baseDur * 0.82)),
      volumeMultiplier: 0.8,
      restMultiplier: 1.15,
      explanationSo:
        'Isbuuca 4aad waa Deload cilmiyeed: waxaan yareynay 1 wareeg (set) jimicsi walba si murqaha iyo neerfuhu u cusboonaadaan — isbuuca xiga xoog cusub ayaad ku soo laabanaysaa!',
      explanationEn:
        'Week 4 is a scientific Deload: volume is reduced by 1 set per exercise so your muscles & nervous system recharge for stronger progress next cycle.',
      safetyGuidanceSo: null,
      safetyGuidanceEn: null,
      exercises: deloadEx,
    };
  }

  const applyOverload = !input.missedPreviousSession && (cycleWeek === 2 || cycleWeek === 3);
  const overloadExercises = safeBase.map((ex, idx) => {
    if (!applyOverload) return { ...ex };
    if (cycleWeek === 2) {
      return {
        ...ex,
        reps: bumpRepsSafely(ex.reps, 2),
      };
    }
    // Week 3: +2 reps + 1 extra set on the first 2 primary movements
    return {
      ...ex,
      sets: idx < 2 ? Math.min(5, ex.sets + 1) : ex.sets,
      reps: bumpRepsSafely(ex.reps, 2),
    };
  });

  const cyclePhase: TrainingCyclePhase = !applyOverload
    ? 'foundation'
    : cycleWeek === 2
      ? 'overload_1'
      : 'overload_2';

  const cycleBadgeSo = !applyOverload
    ? `Isbuuca ${weekNum}aad · Aasaaska`
    : cycleWeek === 2
      ? `Isbuuca ${weekNum}aad · Progressive Overload (+2 reps)`
      : `Isbuuca ${weekNum}aad · Xoojinta (+2 reps · +1 set)`;
  const cycleBadgeEn = !applyOverload
    ? `Week ${weekNum} · Foundation`
    : cycleWeek === 2
      ? `Week ${weekNum} · Progressive Overload (+2 reps)`
      : `Week ${weekNum} · Peak Progression (+2 reps · +1 set)`;

  const standardNoteSo = input.missedPreviousSession
    ? 'Waxaad seegtay jimicsigii hore, laakiin FitPlan kuma kordhinayo culeyska — si deggan ugu soco qorshahaaga maanta.'
    : cycleWeek === 2
      ? 'Progressive Overload (Isbuuca 2aad): waxaan ku darnay +2 reps si murqahaagu u koraan baruurtuna u gubato.'
      : cycleWeek === 3
        ? 'Xoojinta (Isbuuca 3aad): +2 reps iyo +1 set jimicsiyada ugu muhiimsan — kadibna isbuuca 4aad waa nasiino Deload ah.'
        : 'Soo kabashadaadu way wanaagsan tahay maanta. Ku soco qorshahaaga caadiga ah si deggan oo sax ah.';
  const standardNoteEn = input.missedPreviousSession
    ? 'You missed a previous session, so FitPlan keeps today steady without increasing intensity.'
    : cycleWeek === 2
      ? 'Progressive Overload (Week 2): +2 reps added automatically so your body keeps adapting.'
      : cycleWeek === 3
        ? 'Peak Progression (Week 3): +2 reps & +1 set on primary moves ahead of your Week 4 deload.'
        : 'Your recovery looks good today. Follow your planned workout with steady form.';

  return {
    fitplanControlled: true,
    customerCanEditExercises: false,
    adaptationMode: 'standard',
    weekNum,
    cycleWeek,
    cyclePhase,
    cycleBadgeSo,
    cycleBadgeEn,
    intensityLabelSo: applyOverload ? `Qorshaha Maanta · ${cycleBadgeSo}` : 'Qorshaha Caadiga Ah',
    intensityLabelEn: applyOverload ? `Today’s Plan · ${cycleBadgeEn}` : 'Planned Session',
    adjustedDurationMin: cycleWeek === 3 && applyOverload ? Math.min(60, baseDur + 5) : baseDur,
    volumeMultiplier: cycleWeek === 3 && applyOverload ? 1.12 : cycleWeek === 2 && applyOverload ? 1.06 : 1,
    restMultiplier: 1,
    explanationSo: standardNoteSo,
    explanationEn: standardNoteEn,
    safetyGuidanceSo: null,
    safetyGuidanceEn: null,
    exercises: overloadExercises,
  };
}

// ---------------------------------------------------------------------------
// STAGE D: REMINDER & NOTIFICATION SYSTEM (QUIET HOURS + NO DUPLICATES)
// ---------------------------------------------------------------------------

export interface MealReminderConfig {
  id: string;
  slotType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  labelSo: string;
  labelEn: string;
  time: string; // HH:MM (24h)
  enabled: boolean;
}

export interface CustomerReminderSettings {
  version: 1;
  timezone: string; // Defaults to Africa/Mogadishu
  enabled: boolean;
  browserNotificationsEnabled: boolean;
  soundEnabled?: boolean;
  quietHours: {
    enabled: boolean;
    start: string; // HH:MM
    end: string; // HH:MM
  };
  meals: MealReminderConfig[];
  water: {
    enabled: boolean;
    intervalMinutes: number; // e.g. 120
    startTime: string;
    endTime: string;
  };
  workout: {
    enabled: boolean;
    time: string;
    leadMinutes: number;
    followUpIfIncomplete: boolean;
  };
  sleep?: {
    enabled: boolean;
    bedtime: string; // HH:MM
    targetHours?: number; // e.g. 6..10, default 8
    wakeTime?: string; // computed HH:MM
  };
  updatedAt: string;
}

export interface ActiveSleepSession {
  bedtimeHhmm: string;
  targetHours: number;
  wakeTimeHhmm: string;
  startedAtIso: string;
  dateIso: string;
}

export interface DueReminderNotification {
  dedupKey: string;
  category: 'meal' | 'water' | 'workout' | 'sleep' | 'sleep_wake';
  mealSlot?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  titleSo: string;
  bodySo: string;
  titleEn: string;
  bodyEn: string;
  yesLabelSo?: string;
  yesLabelEn?: string;
  noLabelSo?: string;
  noLabelEn?: string;
  scheduledTime: string;
  sleepTargetHours?: number;
  sleepBedtimeHhmm?: string;
}

export const DEFAULT_SOMALIA_TIMEZONE = 'Africa/Mogadishu';

export function resolveCustomerTimezone(preferred?: string): string {
  const clean = String(preferred || '').trim();
  if (clean) return clean;
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // Default Somalia customers to Africa/Mogadishu when unset or UTC
    if (!detected || detected === 'UTC' || detected === 'Etc/UTC') {
      return DEFAULT_SOMALIA_TIMEZONE;
    }
    return detected;
  } catch {
    return DEFAULT_SOMALIA_TIMEZONE;
  }
}

export function getCurrentHhmmInTimezone(timezone?: string, now: Date = new Date()): string {
  const tz = resolveCustomerTimezone(timezone);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const rawH = parts.find((p) => p.type === 'hour')?.value || '00';
    const rawM = parts.find((p) => p.type === 'minute')?.value || '00';
    const h = rawH === '24' ? '00' : rawH.padStart(2, '0');
    const m = rawM.padStart(2, '0');
    return `${h}:${m}`;
  } catch {
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }
}

export function buildDefaultReminderSettings(
  snapshot?: SyncedCatalogPlanSnapshot | null,
  workoutTimeSlot?: string,
  timezone?: string,
): CustomerReminderSettings {
  const meals: MealReminderConfig[] = [];
  if (snapshot && snapshot.daySlots.length > 0) {
    snapshot.daySlots.forEach((slot, idx) => {
      const defaultTime =
        slot.slotType === 'breakfast'
          ? '07:30'
          : slot.slotType === 'lunch'
            ? '13:00'
            : slot.slotType === 'dinner'
              ? '19:30'
              : idx <= 1
                ? '10:30'
                : idx >= 4
                  ? '21:00'
                  : '16:00';
      meals.push({
        id: `meal_${slot.slotIndex}_${slot.slotType}`,
        slotType: slot.slotType,
        labelSo: slot.labelSo,
        labelEn:
          slot.slotType === 'breakfast'
            ? 'Breakfast'
            : slot.slotType === 'lunch'
              ? 'Lunch'
              : slot.slotType === 'dinner'
                ? 'Dinner'
                : `Snack ${idx + 1}`,
        time: defaultTime,
        enabled: true,
      });
    });
  } else {
    meals.push(
      { id: 'meal_1_breakfast', slotType: 'breakfast', labelSo: 'Quraac', labelEn: 'Breakfast', time: '07:30', enabled: true },
      { id: 'meal_2_lunch', slotType: 'lunch', labelSo: 'Qado', labelEn: 'Lunch', time: '13:00', enabled: true },
      { id: 'meal_3_dinner', slotType: 'dinner', labelSo: 'Casho', labelEn: 'Dinner', time: '19:30', enabled: true },
    );
  }

  const workoutTime =
    workoutTimeSlot === 'evening' ? '18:00' : workoutTimeSlot === 'afternoon' ? '16:30' : '06:30';

  return {
    version: 1,
    timezone: resolveCustomerTimezone(timezone || DEFAULT_SOMALIA_TIMEZONE),
    enabled: true,
    browserNotificationsEnabled: false,
    soundEnabled: true,
    quietHours: {
      enabled: true,
      start: '22:00',
      end: '06:00',
    },
    meals,
    water: {
      enabled: true,
      intervalMinutes: 120,
      startTime: '08:00',
      endTime: '20:00',
    },
    workout: {
      enabled: true,
      time: workoutTime,
      leadMinutes: 15,
      followUpIfIncomplete: true,
    },
    sleep: {
      enabled: true,
      bedtime: '22:00',
      targetHours: 8,
      wakeTime: '06:00',
    },
    updatedAt: new Date().toISOString(),
  };
}

function parseHhmmToMinutes(hhmm: string): number {
  const [hStr, mStr] = String(hhmm || '00:00').split(':');
  const h = clamp(Number(hStr) || 0, 0, 23);
  const m = clamp(Number(mStr) || 0, 0, 59);
  return h * 60 + m;
}

export function computeWakeTimeHhmm(bedtimeHhmm: string, targetHours: number): string {
  const bedMin = parseHhmmToMinutes(bedtimeHhmm || '22:00');
  const safeHours = clamp(Number(targetHours) || 8, 4, 12);
  const totalMin = (bedMin + Math.round(safeHours * 60)) % (24 * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeSleepDurationHours(bedtimeHhmm: string, wakeHhmm: string): number {
  const bedMin = parseHhmmToMinutes(bedtimeHhmm || '22:00');
  const wakeMin = parseHhmmToMinutes(wakeHhmm || '06:00');
  let diffMin = wakeMin - bedMin;
  if (diffMin <= 0) diffMin += 24 * 60;
  // Cap reasonable human sleep log between 0.5h and 16h
  const hours = clamp(diffMin / 60, 0.5, 16);
  return Math.round(hours * 10) / 10;
}

/**
 * Computes REAL elapsed sleep duration from when the customer actually went to sleep
 * (`session.startedAtIso` or `bedtimeHhmm`) to the exact moment they tap "Haa, soo kacay" (`nowHhmm` / `nowMs`).
 */
export function computeActualSleepHoursFromSession(
  session: ActiveSleepSession | null | undefined,
  fallbackBedtimeHhmm: string,
  nowHhmm: string,
  nowMs: number = Date.now(),
): number {
  if (session?.startedAtIso) {
    const startMs = Date.parse(session.startedAtIso);
    if (Number.isFinite(startMs) && nowMs > startMs) {
      const elapsedHours = (nowMs - startMs) / 3_600_000;
      if (elapsedHours >= 0.05 && elapsedHours <= 18) {
        return Math.round(clamp(elapsedHours, 0.1, 16) * 10) / 10;
      }
    }
  }
  const bedHhmm = session?.bedtimeHhmm || fallbackBedtimeHhmm || '22:00';
  return computeSleepDurationHours(bedHhmm, nowHhmm);
}

export function isTimeWithinQuietHours(
  currentHhmm: string,
  quietHours: CustomerReminderSettings['quietHours'],
): boolean {
  if (!quietHours.enabled) return false;
  const cur = parseHhmmToMinutes(currentHhmm);
  const start = parseHhmmToMinutes(quietHours.start);
  const end = parseHhmmToMinutes(quietHours.end);
  if (start === end) return false;
  if (start < end) {
    return cur >= start && cur < end;
  }
  // Overnight quiet hours (e.g. 22:00 -> 06:00)
  return cur >= start || cur < end;
}

export function evaluateDueReminders(
  settings: CustomerReminderSettings,
  ctx: {
    dateIso: string;
    currentHhmm: string;
    waterDoneMl: number;
    waterTargetMl: number;
    mealsCompleted: Partial<Record<'breakfast' | 'lunch' | 'dinner' | 'snack', boolean>>;
    workoutCompleted: boolean;
    plannedWorkoutMin: number;
    sleepLogged?: boolean;
    activeSleepSession?: ActiveSleepSession | null;
    sentKeys: Record<string, string>;
  },
): DueReminderNotification[] {
  if (!settings.enabled) return [];
  const nowMin = parseHhmmToMinutes(ctx.currentHhmm);
  const due: DueReminderNotification[] = [];

  const sleepCfg = settings.sleep ?? { enabled: true, bedtime: '22:00', targetHours: 8 };
  const targetHours = clamp(Number(sleepCfg.targetHours) || 8, 4, 12);
  const bedtime = sleepCfg.bedtime || '22:00';
  const wakeTime = sleepCfg.wakeTime || computeWakeTimeHhmm(bedtime, targetHours);

  // 0A. Morning Wake-Up Alarm (fires even during quiet hours when wake-up time arrives!)
  if (sleepCfg.enabled && !ctx.sleepLogged) {
    const activeWakeHhmm = ctx.activeSleepSession?.wakeTimeHhmm || wakeTime;
    const activeBedHhmm = ctx.activeSleepSession?.bedtimeHhmm || bedtime;
    const activeHours = ctx.activeSleepSession?.targetHours || targetHours;
    const wakeMin = parseHhmmToMinutes(activeWakeHhmm);
    const wakeDiff = nowMin - wakeMin;
    const wakeKey = `${ctx.dateIso}:sleep_wake:${activeWakeHhmm}`;
    if (wakeDiff >= 0 && wakeDiff <= 45 && !ctx.sentKeys[wakeKey]) {
      const elapsedNowHours = computeActualSleepHoursFromSession(
        ctx.activeSleepSession,
        activeBedHhmm,
        ctx.currentHhmm,
      );
      due.push({
        dedupKey: wakeKey,
        category: 'sleep_wake',
        titleSo: 'Alarm-kii Hurdada — Ma Soo Kacday?',
        bodySo: `Subax wanaagsan! Waxaad seexatay ${activeBedHhmm}, haddana waa ${ctx.currentHhmm} (${elapsedNowHours} saac). Riix Haa si waqtigaas dhabta ah laguu diiwaangeliyo, ama dooro "Hore ayaan u soo kacay" si aad waqtigaaga u sheegto.`,
        titleEn: 'Sleep Alarm — Are You Awake?',
        bodyEn: `Good morning! You slept at ${activeBedHhmm} and it is now ${ctx.currentHhmm} (${elapsedNowHours}h). Tap Yes to log actual sleep, or choose "Woke up earlier" to enter your exact wake time.`,
        yesLabelSo: `Haa, hadda soo kacay (${elapsedNowHours}h)`,
        yesLabelEn: `Yes, awake now (${elapsedNowHours}h)`,
        noLabelSo: 'Hore ayaan u soo kacay',
        noLabelEn: 'Woke up earlier',
        scheduledTime: activeWakeHhmm,
        sleepTargetHours: activeHours,
        sleepBedtimeHhmm: activeBedHhmm,
      });
    }
  }

  // 0B. Bedtime reminder (asks if customer is going to sleep now, then sets wake-up alarm)
  if (sleepCfg.enabled && !ctx.sleepLogged && !ctx.activeSleepSession) {
    const bedMin = parseHhmmToMinutes(bedtime);
    const diff = nowMin - bedMin;
    const sleepKey = `${ctx.dateIso}:sleep_bedtime:${bedtime}`;
    if (diff >= 0 && diff <= 45 && !ctx.sentKeys[sleepKey]) {
      due.push({
        dedupKey: sleepKey,
        category: 'sleep',
        titleSo: 'Waa Waqtiga Hurdada — Ma Seexanaysaa?',
        bodySo: `Waa ${bedtime}. Haddii aad hadda seexato, Alarm-ka “Ma soo kacday?” wuxuu kuu dhacayaa ${wakeTime} (${targetHours} saac kadib).`,
        titleEn: 'Bedtime — Going to Sleep Now?',
        bodyEn: `It is ${bedtime}. If you sleep now, your wake-up alarm will ring at ${wakeTime} (${targetHours}h later).`,
        yesLabelSo: 'Haa, waan seexanayaa',
        yesLabelEn: 'Yes, going to sleep',
        noLabelSo: 'Maya, 20 daq kadib',
        noLabelEn: 'No, in 20 min',
        scheduledTime: bedtime,
        sleepTargetHours: targetHours,
        sleepBedtimeHhmm: bedtime,
      });
    }
  }

  if (isTimeWithinQuietHours(ctx.currentHhmm, settings.quietHours)) return due;

  // 1. Meal reminders (asks direct Yes/No so customer can log with 1 tap)
  for (const meal of settings.meals) {
    if (!meal.enabled) continue;
    if (ctx.mealsCompleted[meal.slotType]) continue;
    const schedMin = parseHhmmToMinutes(meal.time);
    const diff = nowMin - schedMin;
    const dedupKey = `${ctx.dateIso}:${meal.id}`;
    if (diff >= 0 && diff <= 45 && !ctx.sentKeys[dedupKey]) {
      due.push({
        dedupKey,
        category: 'meal',
        mealSlot: meal.slotType,
        titleSo: `${meal.labelSo} ma cuntay?`,
        bodySo: `Waa waqtigii ${meal.labelSo} (${meal.time}). Riix Haa si toos loogu diiwaangeliyo ama Maya si laguu xasuusiyo gadaal.`,
        titleEn: `Did you have ${meal.labelEn}?`,
        bodyEn: `It is time for ${meal.labelEn} (${meal.time}). Tap Yes to log it right away or No to remind later.`,
        yesLabelSo: 'Haa, waan cunay',
        yesLabelEn: 'Yes, ate it',
        noLabelSo: 'Maya, gadaal',
        noLabelEn: 'No, later',
        scheduledTime: meal.time,
      });
    }
  }

  // 2. Water reminder (asks "Biyo ma cabtay?" with +1 cup instant recording)
  const remainingWaterMl = Math.max(0, Math.round(ctx.waterTargetMl - ctx.waterDoneMl));
  if (settings.water.enabled && remainingWaterMl > 0) {
    const startMin = parseHhmmToMinutes(settings.water.startTime);
    const endMin = parseHhmmToMinutes(settings.water.endTime);
    const interval = Math.max(45, settings.water.intervalMinutes || 120);
    if (nowMin >= startMin && nowMin <= endMin) {
      const slotIdx = Math.floor((nowMin - startMin) / interval);
      const slotTimeMin = startMin + slotIdx * interval;
      const diff = nowMin - slotTimeMin;
      const dedupKey = `${ctx.dateIso}:water_slot_${slotIdx}`;
      if (diff >= 0 && diff <= 30 && !ctx.sentKeys[dedupKey]) {
        const litersLeft = (remainingWaterMl / 1000).toFixed(1);
        due.push({
          dedupKey,
          category: 'water',
          titleSo: 'Biyo ma cabtay?',
          bodySo: `Waxaa kuu haray ${litersLeft}L maanta. Riix Haa (+1 koob) si laguu record gareeyo ama Maya.`,
          titleEn: 'Did you drink water?',
          bodyEn: `You have ${litersLeft}L remaining today. Tap Yes (+1 cup) to record it or No to snooze.`,
          yesLabelSo: 'Haa, +1 koob',
          yesLabelEn: 'Yes, +1 cup',
          noLabelSo: 'Maya, gadaal',
          noLabelEn: 'No, later',
          scheduledTime: ctx.currentHhmm,
        });
      }
    }
  }

  // 3. Workout reminder (direct Yes/No tracking)
  if (settings.workout.enabled && !ctx.workoutCompleted && ctx.plannedWorkoutMin > 0) {
    const workoutMin = parseHhmmToMinutes(settings.workout.time);
    const leadStart = Math.max(0, workoutMin - (settings.workout.leadMinutes || 15));
    const preKey = `${ctx.dateIso}:workout_pre`;
    if (nowMin >= leadStart && nowMin <= workoutMin + 30 && !ctx.sentKeys[preKey]) {
      due.push({
        dedupKey: preKey,
        category: 'workout',
        titleSo: 'Jimicsigaaga ma dhammaysay?',
        bodySo: `Jimicsiga maanta (${ctx.plannedWorkoutMin} daq) wuxuu ku beegan yahay ${settings.workout.time}.`,
        titleEn: 'Workout Check-in',
        bodyEn: `Your ${ctx.plannedWorkoutMin}-minute workout is scheduled for ${settings.workout.time}.`,
        yesLabelSo: 'Haa, dhammeeyey',
        yesLabelEn: 'Yes, done',
        noLabelSo: 'Maya, gadaal',
        noLabelEn: 'No, later',
        scheduledTime: settings.workout.time,
      });
    } else if (settings.workout.followUpIfIncomplete) {
      const followUpMin = workoutMin + 120;
      const followKey = `${ctx.dateIso}:workout_followup`;
      if (nowMin >= followUpMin && nowMin <= followUpMin + 45 && !ctx.sentKeys[followKey]) {
        due.push({
          dedupKey: followKey,
          category: 'workout',
          titleSo: 'Jimicsiga maanta weli ma dhammaan',
          bodySo: `Haddii aad dhammaysay jimicsiga ${ctx.plannedWorkoutMin} daqiiqo ah, riix Haa si laguu diiwaangeliyo.`,
          titleEn: 'Workout Still Open Today',
          bodyEn: `If you finished your ${ctx.plannedWorkoutMin}-minute session, tap Yes to record it.`,
          yesLabelSo: 'Haa, dhammeeyey',
          yesLabelEn: 'Yes, done',
          noLabelSo: 'Maya, gadaal',
          noLabelEn: 'No, later',
          scheduledTime: ctx.currentHhmm,
        });
      }
    }
  }

  return due;
}

// ---------------------------------------------------------------------------
// STAGE E: DAILY CHECK-IN VALIDATION & RED WARNING SYSTEM
// ---------------------------------------------------------------------------

export interface DailyCheckinRecord {
  dateIso: string;
  mealsChecked: boolean; // Customer reviewed/logged today's meals
  waterGlasses: number; // Required > 0 or explicitly logged
  waterLogged: boolean;
  workoutStatus: 'pending' | 'completed' | 'skipped' | 'rest_day';
  energyLevel: 1 | 2 | 3 | 4 | 5 | null;
  fatigueLevel: 1 | 2 | 3 | 4 | 5 | null;
  sorenessLevel: 1 | 2 | 3 | 4 | 5 | null;
  recoveryStatus: RecoveryStatusKey | null;
  sleepHours: number | null;
  sleepQuality: SleepQualityKey | null;
  // Optional fields — NEVER trigger red missing-required error!
  weightKg?: number | null;
  note?: string;
  submittedAt?: string;
  updatedAt: string;
}

export interface MissingFieldDetail {
  fieldKey: 'meals' | 'water' | 'workout' | 'fatigue' | 'recovery' | 'sleep';
  sectionId: string;
  labelSo: string;
  labelEn: string;
  messageSo: string;
  messageEn: string;
}

export interface DailyCheckinValidationResult {
  isComplete: boolean;
  severity: 'complete' | 'missing_required';
  showRedWarning: boolean;
  missingRequiredFields: MissingFieldDetail[];
  headlineSo: string;
  headlineEn: string;
  bodySo: string;
  bodyEn: string;
  completedCount: number;
  requiredCount: number;
}

export function validateDailyCheckin(record: DailyCheckinRecord | null | undefined): DailyCheckinValidationResult {
  const missing: MissingFieldDetail[] = [];

  if (!record || !record.mealsChecked) {
    missing.push({
      fieldKey: 'meals',
      sectionId: 'checkin-section-meals',
      labelSo: 'Xogta cuntada',
      labelEn: 'Meal tracking',
      messageSo: 'Waxaad weli xaqiijin weyday xogta cuntada maanta.',
      messageEn: 'You have not logged today’s meal completion yet.',
    });
  }

  if (!record || (!record.waterLogged && (record.waterGlasses ?? 0) <= 0)) {
    missing.push({
      fieldKey: 'water',
      sectionId: 'checkin-section-water',
      labelSo: 'Xogta biyaha',
      labelEn: 'Water intake',
      messageSo: 'Waxaad weli buuxin weyday xogta biyaha aad maanta cabtay.',
      messageEn: 'You have not recorded today’s water intake yet.',
    });
  }

  if (!record || record.workoutStatus === 'pending') {
    missing.push({
      fieldKey: 'workout',
      sectionId: 'checkin-section-workout',
      labelSo: 'Xaaladda jimicsiga',
      labelEn: 'Workout status',
      messageSo: 'Waxaad weli dooran weyday in aad dhammaysay ama dhaaftay jimicsiga maanta.',
      messageEn: 'Please mark today’s workout as completed, skipped, or rest day.',
    });
  }

  if (!record || record.fatigueLevel === null) {
    missing.push({
      fieldKey: 'fatigue',
      sectionId: 'checkin-section-recovery',
      labelSo: 'Heerka daalka',
      labelEn: 'Fatigue level',
      messageSo: 'Waxaad weli buuxin weyday heerka daalkaaga maanta.',
      messageEn: 'You have not entered your fatigue level today.',
    });
  }

  if (!record || record.recoveryStatus === null) {
    missing.push({
      fieldKey: 'recovery',
      sectionId: 'checkin-section-recovery',
      labelSo: 'Xogta soo kabashada',
      labelEn: 'Recovery status',
      messageSo: 'Waxaad weli buuxin weyday xogta soo kabashada.',
      messageEn: 'You have not completed your recovery status.',
    });
  }

  if (!record || record.sleepHours === null || record.sleepHours <= 0) {
    missing.push({
      fieldKey: 'sleep',
      sectionId: 'checkin-section-sleep',
      labelSo: 'Xogta hurdada',
      labelEn: 'Sleep hours',
      messageSo: 'Waxaad weli gelin weyday saacadaha hurdadaada.',
      messageEn: 'You have not recorded your sleep hours yet.',
    });
  }

  const requiredCount = 6;
  const completedCount = requiredCount - missing.length;
  const isComplete = missing.length === 0;

  return {
    isComplete,
    severity: isComplete ? 'complete' : 'missing_required',
    showRedWarning: !isComplete,
    missingRequiredFields: missing,
    headlineSo: isComplete
      ? 'XOGTAADA MAANTA WAY DHAMMAYSTIRAN TAHAY'
      : 'JADWALKAAGA MAANTA MA DHAMMAYSTIRNA',
    headlineEn: isComplete
      ? 'TODAY’S CHECK-IN IS COMPLETE'
      : 'YOUR DAILY CHECK-IN IS INCOMPLETE',
    bodySo: isComplete
      ? 'Mahadsanid! FitPlan wuxuu si sax ah u kaydiyey cuntadaada, biyahaaga, jimicsigaaga, iyo soo kabashadaada.'
      : 'Xog muhiim ah ayaa kaa dhiman. FitPlan si sax ah uma qiimeyn karo cuntadaada, jimicsigaaga iyo soo kabashadaada ilaa aad buuxiso xogta maqan.',
    bodyEn: isComplete
      ? 'Great job! FitPlan saved your meals, water, workout, and recovery data accurately.'
      : 'Important information is missing. FitPlan cannot accurately evaluate your nutrition, workout, and recovery until you complete the missing fields.',
    completedCount,
    requiredCount,
  };
}

// ---------------------------------------------------------------------------
// OFFLINE-SAFE MERGE & CUSTOMER PROGRESS AGGREGATION
// ---------------------------------------------------------------------------

export interface ExtendedDayTrackerEntry {
  breakfast?: boolean;
  lunch?: boolean;
  dinner?: boolean;
  snacks?: boolean;
  workout?: boolean;
  sleep?: boolean;
  sleepHours?: number;
  sleepSource?: 'manual' | 'google_fit';
  waterGlasses?: number;
  exerciseDone?: boolean[];
  // Accountability, daily drink cap & scientific weekly check-in fields
  offPlanCount?: number;
  offPlanKcal?: number;
  customDrinksCount?: number;
  waistCm?: number;
  stepsCount?: number;
  calorieAdjustmentKcal?: number;
  // Extended smart customer fields (backward compatible with legacy tracker!)
  dateIso?: string;
  updatedAt?: string;
  pendingSync?: boolean;
  consumedMeals?: Partial<Record<ReplaceableMealSlot, ConsumedMealTrackingEntry>>;
  dailyCheckin?: DailyCheckinRecord;
  workoutLog?: {
    status: 'completed' | 'skipped' | 'paused' | 'rest_day';
    actualDurationMin?: number;
    difficulty?: WorkoutDifficultyKey;
    fatigueLevel?: 1 | 2 | 3 | 4 | 5;
    adaptedMode?: AdaptedDailyWorkoutPlan['adaptationMode'];
    updatedAt: string;
  };
}

/**
 * Merges local and remote per-day tracker maps without ever letting an older
 * offline snapshot overwrite newer customer data.
 */
export function mergeDayTrackersSafely(
  localMap: Record<string, ExtendedDayTrackerEntry>,
  remoteMap: Record<string, ExtendedDayTrackerEntry>,
): { merged: Record<string, ExtendedDayTrackerEntry>; hasPendingLocalChanges: boolean } {
  const allKeys = new Set([...Object.keys(localMap || {}), ...Object.keys(remoteMap || {})]);
  const merged: Record<string, ExtendedDayTrackerEntry> = {};
  let hasPendingLocalChanges = false;

  for (const key of allKeys) {
    const loc = localMap?.[key];
    const rem = remoteMap?.[key];
    if (loc && !rem) {
      merged[key] = { ...loc };
      if (loc.pendingSync) hasPendingLocalChanges = true;
      continue;
    }
    if (!loc && rem) {
      merged[key] = { ...rem, pendingSync: false };
      continue;
    }
    if (!loc || !rem) continue;

    const locTs = loc.updatedAt ? Date.parse(loc.updatedAt) : 0;
    const remTs = rem.updatedAt ? Date.parse(rem.updatedAt) : 0;

    if (Number.isFinite(locTs) && Number.isFinite(remTs) && locTs > remTs) {
      // Local is newer — preserve local fields and mark for sync
      merged[key] = { ...rem, ...loc, pendingSync: loc.pendingSync ?? true };
      if (merged[key].pendingSync) hasPendingLocalChanges = true;
    } else if (Number.isFinite(remTs) && remTs > locTs) {
      // Remote is newer — never overwrite with stale offline snapshot
      merged[key] = { ...loc, ...rem, pendingSync: false };
    } else {
      // Equal or missing timestamps — prefer preserving recorded progress flags
      merged[key] = {
        ...rem,
        ...loc,
        breakfast: Boolean(loc.breakfast || rem.breakfast),
        lunch: Boolean(loc.lunch || rem.lunch),
        dinner: Boolean(loc.dinner || rem.dinner),
        snacks: Boolean(loc.snacks || rem.snacks),
        workout: Boolean(loc.workout || rem.workout),
        sleep: Boolean(loc.sleep || rem.sleep),
        waterGlasses: Math.max(Number(loc.waterGlasses) || 0, Number(rem.waterGlasses) || 0),
        sleepHours: Math.max(Number(loc.sleepHours) || 0, Number(rem.sleepHours) || 0),
        pendingSync: Boolean(loc.pendingSync),
      };
      if (merged[key].pendingSync) hasPendingLocalChanges = true;
    }
  }

  return { merged, hasPendingLocalChanges };
}

export interface CustomerProgressSummary {
  loggedDaysCount: number;
  startingWeightKg: number | null;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  weightChangeKg: number | null;
  weightHistory: Array<{ dayNum: number; dateIso: string; weightKg: number }>;
  mealAdherencePct: number | null;
  avgDailyCalories: number | null;
  avgDailyProteinG: number | null;
  waterCompletionPct: number | null;
  waterDaysMet: number;
  workoutsCompleted: number;
  workoutConsistencyPct: number | null;
  avgSleepHours: number | null;
  googleSleepDaysCount: number;
  sleepHistory: Array<{
    dayNum: number;
    dateIso: string;
    sleepHours: number;
    sleepSource: 'google_fit' | 'manual';
    sleepQuality: SleepQualityKey | null;
  }>;
  recoverySummary: {
    goodDays: number;
    moderateDays: number;
    poorDays: number;
    hasSufficientData: boolean;
  };
  historyRows: Array<{
    dayNum: number;
    dateIso: string;
    mealsCompletedCount: number;
    waterGlasses: number;
    workoutStatus: string;
    sleepHours: number | null;
    sleepSource: 'google_fit' | 'manual' | null;
    recoveryStatus: RecoveryStatusKey | null;
    weightKg: number | null;
    caloriesLogged: number | null;
  }>;
}

/**
 * Computes honest customer progress from real saved profile and tracker entries only.
 * Never fabricates values when records are absent.
 */
export function computeCustomerProgressSummary(params: {
  startingWeightKg?: number | null;
  targetWeightKg?: number | null;
  waterTargetGlasses: number;
  plannedDailyKcal: number;
  plannedDailyProteinG: number;
  startDateIso?: string;
  allTrackers: Record<string, ExtendedDayTrackerEntry>;
}): CustomerProgressSummary {
  const startW = Number.isFinite(Number(params.startingWeightKg)) && Number(params.startingWeightKg) > 25
    ? round1(Number(params.startingWeightKg))
    : null;
  const targetW = Number.isFinite(Number(params.targetWeightKg)) && Number(params.targetWeightKg) > 25
    ? round1(Number(params.targetWeightKg))
    : null;
  const waterTarget = Math.max(4, Math.round(params.waterTargetGlasses || 10));

  const dayEntries = Object.entries(params.allTrackers || {})
    .map(([k, v]) => ({ dayNum: Number(k), entry: v }))
    .filter((x) => Number.isFinite(x.dayNum) && x.dayNum >= 1 && x.entry && typeof x.entry === 'object')
    .sort((a, b) => a.dayNum - b.dayNum);

  const weightHistory: CustomerProgressSummary['weightHistory'] = [];
  const sleepHistory: CustomerProgressSummary['sleepHistory'] = [];
  const historyRows: CustomerProgressSummary['historyRows'] = [];

  let mealSlotsTotal = 0;
  let mealSlotsDone = 0;
  let calSum = 0;
  let calDays = 0;
  let protSum = 0;
  let protDays = 0;
  let waterPctSum = 0;
  let waterDaysLogged = 0;
  let waterDaysMet = 0;
  let workoutsCompleted = 0;
  let workoutDaysTracked = 0;
  let sleepSum = 0;
  let sleepDays = 0;
  let googleSleepDaysCount = 0;
  let goodDays = 0;
  let moderateDays = 0;
  let poorDays = 0;

  const baseDate = params.startDateIso ? new Date(`${params.startDateIso}T00:00:00`) : new Date();

  for (const { dayNum, entry } of dayEntries) {
    const computedDate = entry.dateIso || (() => {
      const d = new Date(baseDate.getTime() + (dayNum - 1) * 86400000);
      return Number.isNaN(d.getTime()) ? `Maalin ${dayNum}` : d.toISOString().slice(0, 10);
    })();

    const mealsDone =
      (entry.breakfast ? 1 : 0) +
      (entry.lunch ? 1 : 0) +
      (entry.dinner ? 1 : 0);
    const hasMealActivity = mealsDone > 0 || Boolean(entry.consumedMeals && Object.keys(entry.consumedMeals).length > 0);
    if (hasMealActivity) {
      mealSlotsTotal += 3;
      mealSlotsDone += mealsDone;
    }

    // Calories & protein from consumedMeals if recorded, else proportional to meals checked
    let dayKcal: number | null = null;
    let dayProt: number | null = null;
    if (entry.consumedMeals && Object.keys(entry.consumedMeals).length > 0) {
      const vals = Object.values(entry.consumedMeals).filter(Boolean) as ConsumedMealTrackingEntry[];
      dayKcal = Math.round(vals.reduce((s, x) => s + x.consumedKcal, 0));
      dayProt = round1(vals.reduce((s, x) => s + x.consumedProteinG, 0));
    } else if (mealsDone > 0 && params.plannedDailyKcal > 0) {
      dayKcal = Math.round((params.plannedDailyKcal / 3) * mealsDone);
      dayProt = round1((params.plannedDailyProteinG / 3) * mealsDone);
    }
    if (dayKcal !== null) {
      calSum += dayKcal;
      calDays++;
    }
    if (dayProt !== null) {
      protSum += dayProt;
      protDays++;
    }

    const glasses = Math.max(0, Number(entry.waterGlasses) || 0);
    if (glasses > 0 || entry.dailyCheckin?.waterLogged) {
      waterDaysLogged++;
      waterPctSum += Math.min(100, Math.round((glasses / waterTarget) * 100));
      if (glasses >= waterTarget) waterDaysMet++;
    }

    const wStatus = entry.workoutLog?.status || entry.dailyCheckin?.workoutStatus || (entry.workout ? 'completed' : 'pending');
    if (wStatus !== 'pending') {
      workoutDaysTracked++;
      if (wStatus === 'completed' || entry.workout) workoutsCompleted++;
    }

    const sHours = Number(entry.dailyCheckin?.sleepHours ?? entry.sleepHours ?? 0);
    const validSleepHours = Number.isFinite(sHours) && sHours > 0 ? round1(sHours) : null;
    const sleepSource: 'google_fit' | 'manual' | null =
      validSleepHours !== null
        ? entry.sleepSource === 'google_fit'
          ? 'google_fit'
          : 'manual'
        : null;
    if (validSleepHours !== null) {
      sleepSum += validSleepHours;
      sleepDays++;
      if (sleepSource === 'google_fit') {
        googleSleepDaysCount++;
      }
      sleepHistory.push({
        dayNum,
        dateIso: computedDate,
        sleepHours: validSleepHours,
        sleepSource: sleepSource || 'manual',
        sleepQuality: entry.dailyCheckin?.sleepQuality ?? null,
      });
    }

    const rec = entry.dailyCheckin?.recoveryStatus || null;
    if (rec === 'good') goodDays++;
    else if (rec === 'moderate') moderateDays++;
    else if (rec === 'poor') poorDays++;

    const wKg = Number(entry.dailyCheckin?.weightKg);
    const validWeight = Number.isFinite(wKg) && wKg > 25 ? round1(wKg) : null;
    if (validWeight !== null) {
      weightHistory.push({ dayNum, dateIso: computedDate, weightKg: validWeight });
    }

    historyRows.push({
      dayNum,
      dateIso: computedDate,
      mealsCompletedCount: mealsDone,
      waterGlasses: glasses,
      workoutStatus: wStatus,
      sleepHours: validSleepHours,
      sleepSource,
      recoveryStatus: rec,
      weightKg: validWeight,
      caloriesLogged: dayKcal,
    });
  }

  const currentWeightKg =
    weightHistory.length > 0 ? weightHistory[weightHistory.length - 1].weightKg : startW;
  const weightChangeKg =
    startW !== null && currentWeightKg !== null ? round1(currentWeightKg - startW) : null;

  const totalRecoveryDays = goodDays + moderateDays + poorDays;

  return {
    loggedDaysCount: dayEntries.length,
    startingWeightKg: startW,
    currentWeightKg,
    targetWeightKg: targetW,
    weightChangeKg,
    weightHistory,
    mealAdherencePct: mealSlotsTotal > 0 ? Math.round((mealSlotsDone / mealSlotsTotal) * 100) : null,
    avgDailyCalories: calDays > 0 ? Math.round(calSum / calDays) : null,
    avgDailyProteinG: protDays > 0 ? round1(protSum / protDays) : null,
    waterCompletionPct: waterDaysLogged > 0 ? Math.round(waterPctSum / waterDaysLogged) : null,
    waterDaysMet,
    workoutsCompleted,
    workoutConsistencyPct: workoutDaysTracked > 0 ? Math.round((workoutsCompleted / workoutDaysTracked) * 100) : null,
    avgSleepHours: sleepDays > 0 ? round1(sleepSum / sleepDays) : null,
    googleSleepDaysCount,
    sleepHistory: sleepHistory.reverse(),
    recoverySummary: {
      goodDays,
      moderateDays,
      poorDays,
      hasSufficientData: totalRecoveryDays >= 2,
    },
    historyRows: historyRows.reverse(),
  };
}

export interface DailyStreakDayNode {
  dateIso: string;
  dayShortSo: string;
  dayShortEn: string;
  workoutDone: boolean;
  mealLogged: boolean;
  qualified: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface DailyCheckinStreakSummary {
  currentStreakDays: number;
  bestStreakDays: number;
  todayWorkoutDone: boolean;
  todayMealLogged: boolean;
  todayQualified: boolean;
  needsTodayToContinue: boolean;
  totalQualifiedDays: number;
  last7Days: DailyStreakDayNode[];
}

function shiftIsoDateDays(dateIso: string, deltaDays: number): string {
  const parts = dateIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateIso;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function getIsoWeekdayIndex(dateIso: string): number {
  const parts = dateIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 0;
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay();
}

const STREAK_WEEKDAY_SO = ['Ax', 'Is', 'Ta', 'Ar', 'Kh', 'Ji', 'Sa'];
const STREAK_WEEKDAY_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Computes consecutive check-in streak from real tracker entries where BOTH
 * workout completion and meal logging are recorded on the same day.
 * Displays the current Monday -> Sunday week so today's exact weekday (e.g. Jimco)
 * is unmistakably highlighted and future weekdays are never falsely marked.
 */
export function computeDailyCheckinStreak(params: {
  allTrackers: Record<string, ExtendedDayTrackerEntry>;
  todayDateIso: string;
  todayDayNum: number;
  startDateIso?: string;
}): DailyCheckinStreakSummary {
  const { allTrackers, todayDateIso, todayDayNum } = params;
  const byDate = new Map<string, { workoutDone: boolean; mealLogged: boolean }>();

  for (const [key, entry] of Object.entries(allTrackers || {})) {
    if (!entry || typeof entry !== 'object') continue;
    const dayNum = Number(key);
    let resolvedDate = '';
    if (Number.isFinite(dayNum) && dayNum === todayDayNum) {
      // Today's active day slot must always map to todayDateIso (never drift to another weekday)
      resolvedDate = todayDateIso;
    } else if (typeof entry.dateIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.dateIso)) {
      resolvedDate = entry.dateIso;
    } else if (Number.isFinite(dayNum) && dayNum >= 1 && Number.isFinite(todayDayNum) && todayDayNum >= 1) {
      resolvedDate = shiftIsoDateDays(todayDateIso, dayNum - todayDayNum);
    }
    if (!resolvedDate || resolvedDate > todayDateIso) continue;

    const workoutDone = Boolean(
      entry.workout ||
        entry.workoutLog?.status === 'completed' ||
        entry.dailyCheckin?.workoutStatus === 'completed',
    );
    const mealLogged = Boolean(
      entry.breakfast ||
        entry.lunch ||
        entry.dinner ||
        entry.snacks ||
        entry.dailyCheckin?.mealsChecked ||
        (entry.consumedMeals && Object.keys(entry.consumedMeals).length > 0),
    );

    const prev = byDate.get(resolvedDate);
    byDate.set(resolvedDate, {
      workoutDone: Boolean(prev?.workoutDone || workoutDone),
      mealLogged: Boolean(prev?.mealLogged || mealLogged),
    });
  }

  const isDayQualified = (dateIso: string): boolean => {
    const rec = byDate.get(dateIso);
    return Boolean(rec && rec.workoutDone && rec.mealLogged);
  };

  const todayRec = byDate.get(todayDateIso);
  const todayWorkoutDone = Boolean(todayRec?.workoutDone);
  const todayMealLogged = Boolean(todayRec?.mealLogged);
  const todayQualified = todayWorkoutDone && todayMealLogged;

  // Count consecutive qualifying days ending today (or yesterday if today is still in progress)
  let currentStreakDays = 0;
  let cursorOffset = todayQualified ? 0 : -1;
  while (cursorOffset >= -365) {
    const iso = shiftIsoDateDays(todayDateIso, cursorOffset);
    if (isDayQualified(iso)) {
      currentStreakDays++;
      cursorOffset--;
    } else {
      break;
    }
  }

  // Compute all-time best consecutive streak from sorted qualifying dates
  const qualifiedDates = Array.from(byDate.entries())
    .filter(([iso, rec]) => iso <= todayDateIso && rec.workoutDone && rec.mealLogged)
    .map(([iso]) => iso)
    .sort((a, b) => a.localeCompare(b));

  let bestStreakDays = 0;
  let run = 0;
  let prevIso: string | null = null;
  for (const iso of qualifiedDates) {
    if (prevIso && shiftIsoDateDays(prevIso, 1) === iso) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreakDays) bestStreakDays = run;
    prevIso = iso;
  }

  // Build current Monday -> Sunday calendar week (matching WeeklyProgressSection)
  const todayDow = getIsoWeekdayIndex(todayDateIso); // 0=Sun..6=Sat
  const daysSinceMonday = (todayDow + 6) % 7; // Mon=0, Tue=1, ..., Fri=4, Sat=5, Sun=6
  const weekMondayIso = shiftIsoDateDays(todayDateIso, -daysSinceMonday);

  const last7Days: DailyStreakDayNode[] = [];
  for (let i = 0; i < 7; i++) {
    const iso = shiftIsoDateDays(weekMondayIso, i);
    const isFuture = iso > todayDateIso;
    const rec = isFuture ? undefined : byDate.get(iso);
    const dow = getIsoWeekdayIndex(iso);
    const wDone = Boolean(rec?.workoutDone);
    const mDone = Boolean(rec?.mealLogged);
    last7Days.push({
      dateIso: iso,
      dayShortSo: STREAK_WEEKDAY_SO[dow] || 'Ma',
      dayShortEn: STREAK_WEEKDAY_EN[dow] || 'D',
      workoutDone: wDone,
      mealLogged: mDone,
      qualified: !isFuture && wDone && mDone,
      isToday: iso === todayDateIso,
      isFuture,
    });
  }

  return {
    currentStreakDays,
    bestStreakDays: Math.max(bestStreakDays, currentStreakDays),
    todayWorkoutDone,
    todayMealLogged,
    todayQualified,
    needsTodayToContinue: currentStreakDays > 0 && !todayQualified,
    totalQualifiedDays: qualifiedDates.length,
    last7Days,
  };
}

// ============================================================================
// 7. DYNAMIC FITPLAN HERO BANNER CONTEXT & ASSET RESOLVER
// ============================================================================

export type HeroBannerFocus = 'food' | 'workout' | 'combined';

export type HeroBannerImageId =
  | 'somali-breakfast'
  | 'somali-lunch'
  | 'somali-pasta'
  | 'somali-muufo'
  | 'home-workout'
  | 'gym-workout'
  | 'outdoor-workout'
  | 'daily-wellness'
  | 'profile-wellness'
  | 'progress-journey'
  | 'gradient-fallback';

export interface HeroBannerAssetSpec {
  id: Exclude<HeroBannerImageId, 'gradient-fallback'>;
  url: string;
  focus: HeroBannerFocus;
  altSo: string;
  altEn: string;
  flipX?: boolean;
}

export const HERO_BANNER_ASSETS: Record<
  Exclude<HeroBannerImageId, 'gradient-fallback'>,
  HeroBannerAssetSpec
> = {
  'somali-breakfast': {
    id: 'somali-breakfast',
    url: '/assets/hero/somali-breakfast.jpg',
    focus: 'food',
    altSo: 'Quraac caafimaad leh oo Soomaali ah: canjeero, ukun iyo miro cusub',
    altEn: 'Healthy Somali breakfast with canjeero, eggs, and fresh mango',
  },
  'somali-lunch': {
    id: 'somali-lunch',
    url: '/assets/hero/somali-lunch.jpg',
    focus: 'food',
    altSo: 'Qado caafimaad leh: bariis iskukaris, hilib la dubay iyo ansalaato',
    altEn: 'Healthy Somali lunch with spiced bariis, grilled lean meat, and fresh salad',
  },
  'somali-pasta': {
    id: 'somali-pasta',
    url: '/assets/hero/somali-pasta.jpg',
    focus: 'food',
    altSo: 'Baasto Soomaali ah oo leh suugo iyo ansalaato cusub',
    altEn: 'Somali spaghetti with lean suugo sauce, lime, and fresh salad',
  },
  'somali-muufo': {
    id: 'somali-muufo',
    url: '/assets/hero/somali-muufo.jpg',
    focus: 'food',
    altSo: 'Muufo iyo maraq khudaar iyo hilib leh',
    altEn: 'Somali grilled muufo with vegetable and lean meat maraq stew',
  },
  'home-workout': {
    id: 'home-workout',
    url: '/assets/hero/home-workout.jpg',
    focus: 'workout',
    altSo: 'Jimicsi guri oo ammaan ah oo miisaanka jirka lagu sameynayo',
    altEn: 'Safe bodyweight home workout on an exercise mat',
  },
  'gym-workout': {
    id: 'gym-workout',
    url: '/assets/hero/gym-workout.jpg',
    focus: 'workout',
    altSo: 'Jimicsi gym oo ammaan ah oo la hagayo',
    altEn: 'Safe guided gym strength workout',
  },
  'outdoor-workout': {
    id: 'outdoor-workout',
    url: '/assets/hero/outdoor-workout.jpg',
    focus: 'workout',
    altSo: 'Socod degdeg ah oo caafimaad leh oo bannaanka lagu sameynayo',
    altEn: 'Invigorating outdoor brisk walk at sunrise',
    flipX: true,
  },
  'daily-wellness': {
    id: 'daily-wellness',
    url: '/assets/hero/daily-wellness.jpg',
    focus: 'combined',
    altSo: 'Cunto dheellitiran, biyo nadiif ah iyo qalabka jimicsiga maalinlaha ah',
    altEn: 'Balanced Somali meal bowl, fresh water, and daily fitness mat',
  },
  'profile-wellness': {
    id: 'profile-wellness',
    url: '/assets/hero/profile-wellness.jpg',
    focus: 'combined',
    altSo: 'Miis deggen oo caafimaad leh: dhalo biyo, buug-qorshe iyo shaah diiran',
    altEn: 'Calm wellness desk with insulated water bottle, journal, and warm tea',
  },
  'progress-journey': {
    id: 'progress-journey',
    url: '/assets/hero/progress-journey.jpg',
    focus: 'combined',
    altSo: 'Miisaanka caafimaadka, timir cusub, biyo liin leh iyo cabbirka horumarka',
    altEn: 'Wellness scale, fresh dates, lemon water, and measuring tape for tracking progress',
  },
};

export interface DashboardHeroAction {
  id: 'today_plan' | 'start_workout' | 'view_workout' | 'pdf_book';
  labelSo: string;
  labelEn: string;
  target: 'maanta' | 'jimicsiga' | 'pdf';
}

export interface DashboardHeroContext {
  focus: HeroBannerFocus;
  imageId: HeroBannerImageId;
  imageUrl: string | null;
  imageAltSo: string;
  imageAltEn: string;
  imageFlipX: boolean;
  fallbackGradientClass: string;
  dayNumber: number;
  planTotalDays: number | null;
  dayCounterLabelSo: string;
  dayCounterLabelEn: string;
  formattedDateSo: string;
  formattedDateEn: string;
  firstName: string | null;
  greetingSo: string;
  greetingEn: string;
  motivationalMessageSo: string;
  motivationalMessageEn: string;
  focusBadgeSo: string;
  focusBadgeEn: string;
  primaryAction: DashboardHeroAction;
  secondaryActions: DashboardHeroAction[];
}

export interface ResolveDashboardHeroParams {
  todayDateIso: string;
  timezone?: string;
  customerFullName?: string | null;
  planStartDateIso?: string | null;
  activePlanTotalDays?: number | null;
  dayNumberFallback?: number;
  mealSnapshot: SyncedCatalogPlanSnapshot;
  todayTracker: ExtendedDayTrackerEntry;
  workoutLocation?: string | null;
  isRestDayToday?: boolean;
  adaptedWorkout: AdaptedDailyWorkoutPlan;
  nextActivityKind?: 'meal' | 'workout' | 'water' | 'checkin';
  explicitContextFocus?: HeroBannerFocus;
  /** Optional list of available asset IDs (used to verify graceful gradient fallback when missing). */
  availableAssetIds?: string[];
}

const SOMALI_WEEKDAYS = ['Axad', 'Isniin', 'Talaado', 'Arbaco', 'Khamiis', 'Jimco', 'Sabti'];
const SOMALI_WEEKDAYS_SHORT = ['Axa', 'Isn', 'Tal', 'Arb', 'Kha', 'Jim', 'Sab'];
const ENGLISH_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ENGLISH_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SOMALI_MONTHS = ['Jan', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Seb', 'Okt', 'Nof', 'Dis'];
const ENGLISH_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseIsoCalendarDate(dateIso: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateIso || '').trim());
  if (m) {
    return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  }
  const now = new Date();
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() };
}

function calendarDateToUtcMs(dateIso: string): number {
  const { year, month, day } = parseIsoCalendarDate(dateIso);
  return Date.UTC(year, month - 1, day);
}

function utcMsToIsoDate(utcMs: number): string {
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTodayIsoInTimezone(timezone?: string, now: Date = new Date()): string {
  const tz = resolveCustomerTimezone(timezone);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback to UTC date
  }
  return now.toISOString().slice(0, 10);
}

export function formatIsoDateFriendly(dateIso: string): {
  so: string;
  en: string;
  weekdayIndex: number;
} {
  const { year, month, day } = parseIsoCalendarDate(dateIso);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const weekdayIndex = utc.getUTCDay(); // 0=Sun..6=Sat
  const so = `${SOMALI_WEEKDAYS[weekdayIndex]}, ${day} ${SOMALI_MONTHS[month - 1]} ${year}`;
  const en = `${ENGLISH_WEEKDAYS[weekdayIndex]}, ${ENGLISH_MONTHS[month - 1]} ${day}, ${year}`;
  return { so, en, weekdayIndex };
}

function stableDateHash(dateIso: string): number {
  let h = 0;
  for (let i = 0; i < dateIso.length; i++) {
    h = (h * 31 + dateIso.charCodeAt(i)) >>> 0;
  }
  return h;
}

function extractFirstName(fullName?: string | null): string | null {
  const cleaned = String(fullName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  const first = cleaned.split(' ')[0];
  return first && first.length >= 2 ? first : null;
}

function selectFoodHeroImageId(
  mealSnapshot: SyncedCatalogPlanSnapshot,
  todayDateIso: string,
  nextActivityKind?: string,
): Exclude<HeroBannerImageId, 'gradient-fallback'> {
  const allMealText = [
    ...mealSnapshot.pools.breakfast,
    ...mealSnapshot.pools.lunch,
    ...mealSnapshot.pools.dinner,
  ]
    .map((m) => `${m.id} ${m.title}`.toLowerCase())
    .join(' ');

  const breakfastText = mealSnapshot.pools.breakfast
    .map((m) => `${m.id} ${m.title}`.toLowerCase())
    .join(' ');
  const lunchText = mealSnapshot.pools.lunch
    .map((m) => `${m.id} ${m.title}`.toLowerCase())
    .join(' ');
  const dinnerText = mealSnapshot.pools.dinner
    .map((m) => `${m.id} ${m.title}`.toLowerCase())
    .join(' ');

  const candidates: Array<Exclude<HeroBannerImageId, 'gradient-fallback'>> = [];
  if (breakfastText.includes('canjeero') || breakfastText.includes('ukun') || breakfastText.includes('rooti')) {
    candidates.push('somali-breakfast');
  }
  if (lunchText.includes('baasto') || lunchText.includes('makarooni') || allMealText.includes('baasto')) {
    candidates.push('somali-pasta');
  }
  if (lunchText.includes('bariis') || allMealText.includes('bariis') || allMealText.includes('iskukaris')) {
    candidates.push('somali-lunch');
  }
  if (dinnerText.includes('muufo') || dinnerText.includes('maraq') || allMealText.includes('muufo')) {
    candidates.push('somali-muufo');
  }

  if (candidates.length === 0) {
    const defaults: Array<Exclude<HeroBannerImageId, 'gradient-fallback'>> = [
      'somali-lunch',
      'somali-breakfast',
      'somali-pasta',
      'somali-muufo',
    ];
    return defaults[stableDateHash(todayDateIso) % defaults.length];
  }

  if (nextActivityKind === 'meal' && candidates.length === 1) {
    return candidates[0];
  }
  // Stable deterministic selection for the entire calendar day
  return candidates[stableDateHash(todayDateIso) % candidates.length];
}

function selectWorkoutHeroImageId(
  workoutLocation?: string | null,
): Exclude<HeroBannerImageId, 'gradient-fallback'> {
  const loc = String(workoutLocation || '').toLowerCase();
  if (loc.includes('gym') || loc.includes('goobta jimicsiga') || loc.includes('club')) {
    return 'gym-workout';
  }
  if (
    loc.includes('outdoor') ||
    loc.includes('dibad') ||
    loc.includes('socod') ||
    loc.includes('walk') ||
    loc.includes('park')
  ) {
    return 'outdoor-workout';
  }
  // Default / home-based customers NEVER see an unrelated gym photograph
  return 'home-workout';
}

/**
 * Resolves the dynamic, day-stable FitPlan Hero Banner context using actual customer
 * plan duration, meal schedule, workout setting, fatigue/recovery, and timezone date.
 */
export function resolveDashboardHeroContext(
  params: ResolveDashboardHeroParams,
): DashboardHeroContext {
  const {
    todayDateIso,
    customerFullName,
    planStartDateIso,
    activePlanTotalDays,
    dayNumberFallback = 1,
    mealSnapshot,
    todayTracker,
    workoutLocation,
    isRestDayToday = false,
    adaptedWorkout,
    nextActivityKind,
    explicitContextFocus,
    availableAssetIds,
  } = params;

  const validTotalDays =
    typeof activePlanTotalDays === 'number' &&
    Number.isFinite(activePlanTotalDays) &&
    activePlanTotalDays >= 7
      ? Math.round(activePlanTotalDays)
      : null;

  let dayNumber = Math.max(1, Math.round(dayNumberFallback || 1));
  if (planStartDateIso && /^\d{4}-\d{2}-\d{2}$/.test(planStartDateIso)) {
    const diffDays =
      Math.floor((calendarDateToUtcMs(todayDateIso) - calendarDateToUtcMs(planStartDateIso)) / 86400000) + 1;
    dayNumber = validTotalDays ? clamp(diffDays, 1, validTotalDays) : Math.max(1, diffDays);
  } else if (validTotalDays) {
    dayNumber = clamp(dayNumber, 1, validTotalDays);
  }

  const dayCounterLabelSo = validTotalDays
    ? `Maalinta ${dayNumber} / ${validTotalDays}`
    : `Maalinta ${dayNumber}aad`;
  const dayCounterLabelEn = validTotalDays
    ? `Day ${dayNumber} / ${validTotalDays}`
    : `Day ${dayNumber}`;

  const dateFmt = formatIsoDateFriendly(todayDateIso);
  const firstName = extractFirstName(customerFullName);

  // Determine today's real completion context
  const plannedMeals = Math.max(
    1,
    mealSnapshot.daySlots.filter((s) => !s.isEmpty).length || mealSnapshot.frequency,
  );
  const completedMeals =
    (todayTracker.breakfast ? 1 : 0) +
    (todayTracker.lunch ? 1 : 0) +
    (todayTracker.dinner ? 1 : 0) +
    (todayTracker.snacks ? 1 : 0);
  const workoutStatus =
    todayTracker.workoutLog?.status ||
    todayTracker.dailyCheckin?.workoutStatus ||
    (todayTracker.workout ? 'completed' : 'pending');
  const workoutPending =
    !isRestDayToday &&
    workoutStatus === 'pending' &&
    adaptedWorkout.adaptationMode !== 'safety_stop';

  // Determine daily focus stably
  let focus: HeroBannerFocus;
  if (explicitContextFocus) {
    focus = explicitContextFocus;
  } else if (
    isRestDayToday ||
    adaptedWorkout.adaptationMode === 'recovery_day' ||
    adaptedWorkout.adaptationMode === 'safety_stop'
  ) {
    focus = 'food';
  } else if (workoutPending && (nextActivityKind === 'workout' || completedMeals >= plannedMeals)) {
    focus = 'workout';
  } else if (!workoutPending && completedMeals < plannedMeals) {
    focus = 'food';
  } else if (workoutPending && nextActivityKind === 'meal') {
    focus = 'food';
  } else {
    focus = 'combined';
  }

  // Pick stable image ID for the day based on focus + actual plan data
  let desiredAssetId: Exclude<HeroBannerImageId, 'gradient-fallback'>;
  if (focus === 'workout') {
    desiredAssetId = selectWorkoutHeroImageId(workoutLocation);
  } else if (focus === 'food') {
    desiredAssetId = selectFoodHeroImageId(mealSnapshot, todayDateIso, nextActivityKind);
  } else {
    desiredAssetId = 'daily-wellness';
  }

  const assetAvailable = !availableAssetIds || availableAssetIds.includes(desiredAssetId);
  const asset = assetAvailable ? HERO_BANNER_ASSETS[desiredAssetId] : null;

  const fallbackGradientClass =
    focus === 'workout'
      ? 'bg-gradient-to-br from-[#0B1C2E] via-[#12314A] to-[#0E4A3E]'
      : focus === 'food'
        ? 'bg-gradient-to-br from-[#0C1E30] via-[#133246] to-[#1A3B34]'
        : 'bg-gradient-to-br from-[#0B1D2F] via-[#113347] to-[#0D5241]';

  // Dynamic daily greetings (never identical static string every day)
  const hash = stableDateHash(todayDateIso);
  const greetingTemplatesSo = firstName
    ? [
        `Ku soo dhowow, ${firstName}`,
        `Maalin wanaagsan, ${firstName}`,
        `Nabad iyo caafimaad, ${firstName}`,
        `Sii wad guushaada, ${firstName}`,
        `Tamar iyo horumar, ${firstName}`,
      ]
    : [
        'Ku soo dhowow FitPlan',
        'Maalin wanaagsan, Macmiil',
        'Nabad iyo caafimaad maanta',
        'Maalintaada caafimaadka',
        'Tamar iyo horumar maanta',
      ];
  const greetingTemplatesEn = firstName
    ? [
        `Welcome back, ${firstName}`,
        `Good day, ${firstName}`,
        `Stay steady today, ${firstName}`,
        `Keep building momentum, ${firstName}`,
        `Your health focus today, ${firstName}`,
      ]
    : [
        'Welcome back to FitPlan',
        'Your daily health plan',
        'Stay steady today',
        'Your wellness focus today',
        'Keep building healthy habits',
      ];

  const greetingSo = greetingTemplatesSo[hash % greetingTemplatesSo.length];
  const greetingEn = greetingTemplatesEn[hash % greetingTemplatesEn.length];

  // Context-aware Somali motivational message
  const fatigue = Number(todayTracker.dailyCheckin?.fatigueLevel ?? 0);
  const recovery = todayTracker.dailyCheckin?.recoveryStatus ?? null;
  let motivationalMessageSo: string;
  let motivationalMessageEn: string;

  if (
    adaptedWorkout.adaptationMode === 'safety_stop' ||
    adaptedWorkout.adaptationMode === 'recovery_day' ||
    fatigue >= 4 ||
    recovery === 'poor'
  ) {
    motivationalMessageSo = 'Haddii aad daalan tahay, maanta si deggan u soco.';
    motivationalMessageEn = 'If you feel tired today, take it gently and prioritize recovery.';
  } else if (isRestDayToday) {
    motivationalMessageSo = 'Maanta waa maalin nasasho — xoogga saar cuntadaada iyo biyaha.';
    motivationalMessageEn = 'Today is a rest day — focus on your planned meals and hydration.';
  } else if (workoutStatus === 'completed' && completedMeals >= plannedMeals) {
    motivationalMessageSo = 'Shaqo wacan! Qorshahaaga maanta si fiican ayaad u waddaa.';
    motivationalMessageEn = 'Great work! You are staying right on track with today’s plan.';
  } else if (focus === 'workout') {
    const workoutMsgsSo = [
      'Jimicsigaaga maanta wuu diyaar yahay — hal tallaabo oo deggan bilow.',
      'Raac jadwalkaaga, FitPlan ayaana kula socda.',
      'Maanta waa maalintaada caafimaadka.',
    ];
    const workoutMsgsEn = [
      'Your workout is ready today — start calmly and stay consistent.',
      'Follow your schedule, and FitPlan will guide every step.',
      'Today is your day for steady strength and health.',
    ];
    motivationalMessageSo = workoutMsgsSo[hash % workoutMsgsSo.length];
    motivationalMessageEn = workoutMsgsEn[hash % workoutMsgsEn.length];
  } else {
    const foodMsgsSo = [
      'Maanta waa maalintaada caafimaadka.',
      'Raac jadwalkaaga, FitPlan ayaana kula socda.',
      'Cunto dheellitiran iyo biyo ku filan ayaa ku siinaya tamar maanta.',
      'Tallaabo yar oo joogto ah ayaa keenta isbeddel waara.',
    ];
    const foodMsgsEn = [
      'Today is your day for health and consistency.',
      'Follow your schedule, and FitPlan is right beside you.',
      'Balanced Somali meals and steady hydration fuel your day.',
      'Small consistent steps build lasting results.',
    ];
    motivationalMessageSo = foodMsgsSo[hash % foodMsgsSo.length];
    motivationalMessageEn = foodMsgsEn[hash % foodMsgsEn.length];
  }

  const focusBadgeSo =
    focus === 'workout'
      ? 'Diiradda Maanta: Jimicsi'
      : focus === 'food'
        ? isRestDayToday
          ? 'Maalin Nasasho & Cunto'
          : 'Diiradda Maanta: Cunto'
        : 'Qorshaha Maanta: Cunto & Jimicsi';
  const focusBadgeEn =
    focus === 'workout'
      ? 'Today’s Focus: Workout'
      : focus === 'food'
        ? isRestDayToday
          ? 'Rest Day & Nutrition'
          : 'Today’s Focus: Nutrition'
        : 'Daily Plan: Nutrition & Fitness';

  // Prominent primary action + uncluttered secondary actions
  const primaryAction: DashboardHeroAction =
    focus === 'workout'
      ? {
          id: 'start_workout',
          labelSo: 'Bilow Jimicsiga',
          labelEn: 'Start Workout',
          target: 'jimicsiga',
        }
      : {
          id: 'today_plan',
          labelSo: 'Fur Qorshaha Maanta',
          labelEn: 'Open Today’s Plan',
          target: 'maanta',
        };

  const secondaryActions: DashboardHeroAction[] =
    focus === 'workout'
      ? [
          {
            id: 'today_plan',
            labelSo: 'Fur Qorshaha Maanta',
            labelEn: 'Today’s Plan',
            target: 'maanta',
          },
          {
            id: 'pdf_book',
            labelSo: 'Buugga PDF',
            labelEn: 'PDF Book',
            target: 'pdf',
          },
        ]
      : [
          {
            id: 'view_workout',
            labelSo: 'Fiiri Jimicsiga',
            labelEn: 'View Workout',
            target: 'jimicsiga',
          },
          {
            id: 'pdf_book',
            labelSo: 'Buugga PDF',
            labelEn: 'PDF Book',
            target: 'pdf',
          },
        ];

  return {
    focus,
    imageId: asset ? asset.id : 'gradient-fallback',
    imageUrl: asset ? asset.url : null,
    imageAltSo: asset ? asset.altSo : 'FitPlan Somalia qorshaha caafimaadka maalinlaha ah',
    imageAltEn: asset ? asset.altEn : 'FitPlan Somalia daily wellness plan',
    imageFlipX: Boolean(asset?.flipX),
    fallbackGradientClass,
    dayNumber,
    planTotalDays: validTotalDays,
    dayCounterLabelSo,
    dayCounterLabelEn,
    formattedDateSo: dateFmt.so,
    formattedDateEn: dateFmt.en,
    firstName,
    greetingSo,
    greetingEn,
    motivationalMessageSo,
    motivationalMessageEn,
    focusBadgeSo,
    focusBadgeEn,
    primaryAction,
    secondaryActions,
  };
}

export type AppSectionBannerKey = 'maanta' | 'cuntada' | 'jimicsiga' | 'horumarkayga' | 'profile';

/**
 * Resolves a stable, context-accurate photograph for each main FitPlan tab banner:
 * - maanta: balanced daily wellness (Somali food + water + exercise mat)
 * - cuntada: customer's actual Somali meal photo for the day
 * - jimicsiga: home / outdoor / gym workout photo matching customer setting
 * - horumarkayga: minimalist wellness progress photo
 * - profile: calm FitPlan wellness desk photo
 */
export function resolveSectionHeroImage(params: {
  section: AppSectionBannerKey;
  todayDateIso: string;
  mealSnapshot?: SyncedCatalogPlanSnapshot;
  workoutLocation?: string | null;
}): HeroBannerAssetSpec {
  const { section, todayDateIso, mealSnapshot, workoutLocation } = params;
  if (section === 'cuntada' && mealSnapshot) {
    const id = selectFoodHeroImageId(mealSnapshot, todayDateIso, 'meal');
    return HERO_BANNER_ASSETS[id];
  }
  if (section === 'jimicsiga') {
    const id = selectWorkoutHeroImageId(workoutLocation);
    return HERO_BANNER_ASSETS[id];
  }
  if (section === 'horumarkayga') {
    return HERO_BANNER_ASSETS['progress-journey'];
  }
  if (section === 'profile') {
    return HERO_BANNER_ASSETS['profile-wellness'];
  }
  return HERO_BANNER_ASSETS['daily-wellness'];
}

// ============================================================================
// 8. MONDAY–SUNDAY WEEKLY PROGRESS ENGINE (REAL DATA ONLY, ZERO FABRICATION)
// ============================================================================

export type WeeklyIndicatorState =
  | 'completed'   // Green
  | 'partial'     // Amber
  | 'incomplete'  // Red (only for genuinely missing required data on active/today entries)
  | 'no_data'     // Grey (unrecorded day — NEVER classified as a failure)
  | 'rest'        // Slate/Grey (scheduled rest day — NEVER counted as missed workout)
  | 'future';     // Light Grey (future day — NEVER counted as incomplete)

export interface WeeklyDayDetail {
  dateIso: string;
  dayOfWeekMonIndex: number; // 0=Mon .. 6=Sun
  shortLabelSo: string;
  shortLabelEn: string;
  fullLabelSo: string;
  fullLabelEn: string;
  dayOfMonth: number;
  isToday: boolean;
  isFuture: boolean;
  isRestDay: boolean;
  hasAnyRecordedData: boolean;
  indicators: {
    meals: WeeklyIndicatorState;
    water: WeeklyIndicatorState;
    workout: WeeklyIndicatorState;
    checkin: WeeklyIndicatorState;
  };
  /** 0..100 adherence score ONLY when real data exists; null for future or unrecorded days. */
  chartScorePct: number | null;
  mealsPlanned: number;
  mealsCompleted: number;
  caloriesRecorded: number | null;
  waterGlasses: number | null;
  waterMl: number | null;
  waterTargetMl: number;
  workoutStatus: 'completed' | 'skipped' | 'rest' | 'pending' | 'future' | 'no_data';
  sleepHours: number | null;
  recoveryStatus: RecoveryStatusKey | null;
  fatigueLevel: number | null;
  weightKg: number | null;
  missingInfoSo: string[];
  missingInfoEn: string[];
}

export interface WeeklyProgressSummary {
  weekOffset: number;
  weekStartIso: string; // Monday YYYY-MM-DD
  weekEndIso: string;   // Sunday YYYY-MM-DD
  rangeLabelSo: string;
  rangeLabelEn: string;
  canGoPrevWeek: boolean;
  canGoNextWeek: boolean;
  hasAnyWeekData: boolean;
  recordedDaysCount: number;
  summarySentenceSo: string;
  summarySentenceEn: string;
  days: WeeklyDayDetail[];
  mealsCard: {
    avgAdherencePct: number | null;
    mealsPlanned: number;
    mealsCompleted: number;
    avgDailyCalories: number | null;
    recordedDays: number;
  };
  waterCard: {
    avgDailyMl: number | null;
    avgDailyLiters: number | null;
    daysGoalMet: number;
    recordedDays: number;
  };
  workoutCard: {
    plannedSessions: number;
    completedSessions: number;
    skippedSessions: number;
    restDays: number;
    consistencyPct: number | null;
  };
  weightCard: {
    startingWeightKg: number | null;
    latestWeightKg: number | null;
    changeKg: number | null;
    validRecordsCount: number;
  };
  recoveryCard: {
    goodDays: number;
    moderateDays: number;
    poorDays: number;
    avgFatigueLevel: number | null;
    poorRecoveryDays: Array<{ dateIso: string; labelSo: string; labelEn: string }>;
    recordedDays: number;
  };
}

export interface ComputeWeeklyProgressParams {
  todayDateIso: string;
  timezone?: string;
  weekOffset?: number; // 0 = current Mon-Sun week, -1 = previous week, etc.
  planStartDateIso?: string | null;
  weeklyWorkoutFrequency?: number | null;
  plannedMealsPerDay: number;
  waterTargetGlasses: number;
  plannedDailyKcal: number;
  allTrackers: Record<string, ExtendedDayTrackerEntry>;
}

// Training day schedule indexed 0=Monday .. 6=Sunday matching FitPlan's safe weekly split
const WEEKLY_TRAINING_MASK: Record<number, boolean[]> = {
  2: [true, false, false, true, false, false, false],
  3: [true, false, true, false, true, false, false],
  4: [true, true, false, true, true, false, false],
  5: [true, true, true, true, true, false, false],
  6: [true, true, true, true, true, true, false],
  // 7-day schedules include 2 active-recovery sessions rather than 7 heavy sessions
  7: [true, true, false, true, true, true, false],
};

export function isScheduledWorkoutDayForMonIndex(
  monIndex: number,
  weeklyWorkoutFrequency?: number | null,
): boolean {
  const freq = clamp(Math.round(Number(weeklyWorkoutFrequency) || 4), 2, 7);
  const mask = WEEKLY_TRAINING_MASK[freq] || WEEKLY_TRAINING_MASK[4];
  return Boolean(mask[monIndex]);
}

function getMondayUtcMsForDate(dateIso: string): number {
  const utcMs = calendarDateToUtcMs(dateIso);
  const dow = new Date(utcMs).getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const daysSinceMonday = (dow + 6) % 7;
  return utcMs - daysSinceMonday * 86400000;
}

function hasTrackerActivity(entry: ExtendedDayTrackerEntry | undefined): boolean {
  if (!entry) return false;
  if (entry.breakfast || entry.lunch || entry.dinner || entry.snacks) return true;
  if ((Number(entry.waterGlasses) || 0) > 0) return true;
  if (entry.workout) return true;
  if (entry.workoutLog && Boolean(entry.workoutLog.status)) return true;
  if ((Number(entry.sleepHours) || 0) > 0) return true;
  if (entry.consumedMeals && Object.keys(entry.consumedMeals).length > 0) return true;
  const dc = entry.dailyCheckin;
  if (dc) {
    if (
      dc.mealsChecked ||
      dc.waterLogged ||
      (Number(dc.waterGlasses) || 0) > 0 ||
      dc.workoutStatus !== 'pending' ||
      dc.fatigueLevel !== null ||
      dc.energyLevel !== null ||
      dc.sorenessLevel !== null ||
      dc.recoveryStatus !== null ||
      (dc.sleepHours !== null && dc.sleepHours > 0) ||
      (typeof dc.weightKg === 'number' && dc.weightKg > 25)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Computes a complete, honest Monday-to-Sunday weekly progress summary using ONLY
 * real saved customer tracker records. Never fabricates values, never counts rest
 * days as missed workouts, and never marks future or unrecorded days as failures.
 */
export function computeWeeklyProgressSummary(
  params: ComputeWeeklyProgressParams,
): WeeklyProgressSummary {
  const safeOffset = Math.min(0, Math.round(params.weekOffset || 0));
  const todayUtcMs = calendarDateToUtcMs(params.todayDateIso);
  const currentWeekMondayMs = getMondayUtcMsForDate(params.todayDateIso);
  const targetMondayMs = currentWeekMondayMs + safeOffset * 7 * 86400000;
  const targetSundayMs = targetMondayMs + 6 * 86400000;

  const weekStartIso = utcMsToIsoDate(targetMondayMs);
  const weekEndIso = utcMsToIsoDate(targetSundayMs);

  const waterTargetGlasses = Math.max(4, Math.round(params.waterTargetGlasses || 10));
  const waterTargetMl = waterTargetGlasses * 250;
  const plannedMealsPerDay = clamp(Math.round(params.plannedMealsPerDay || 3), 1, 6);

  // Build exact dateIso -> tracker lookup from existing saved trackers (no duplicate DB)
  const trackerByDate = new Map<string, ExtendedDayTrackerEntry>();
  const allDatesRecorded: string[] = [];

  const planStartMs =
    params.planStartDateIso && /^\d{4}-\d{2}-\d{2}$/.test(params.planStartDateIso)
      ? calendarDateToUtcMs(params.planStartDateIso)
      : null;

  for (const [dayKey, entry] of Object.entries(params.allTrackers || {})) {
    if (!entry || typeof entry !== 'object') continue;
    let resolvedIso =
      entry.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(entry.dateIso)
        ? entry.dateIso
        : entry.dailyCheckin?.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(entry.dailyCheckin.dateIso)
          ? entry.dailyCheckin.dateIso
          : null;

    if (!resolvedIso && planStartMs !== null) {
      const dayNum = Number(dayKey);
      if (Number.isFinite(dayNum) && dayNum >= 1) {
        resolvedIso = utcMsToIsoDate(planStartMs + (dayNum - 1) * 86400000);
      }
    }
    if (!resolvedIso) continue;
    if (hasTrackerActivity(entry)) {
      allDatesRecorded.push(resolvedIso);
    }
    // If two entries ever map to the same date, prefer the more recently updated one
    const prev = trackerByDate.get(resolvedIso);
    if (!prev || String(entry.updatedAt || '') >= String(prev.updatedAt || '')) {
      trackerByDate.set(resolvedIso, entry);
    }
  }

  const hasEarlierTracker = allDatesRecorded.some((d) => d < weekStartIso);
  const hasEarlierPlanStart = Boolean(
    params.planStartDateIso &&
      /^\d{4}-\d{2}-\d{2}$/.test(params.planStartDateIso) &&
      params.planStartDateIso < weekStartIso,
  );
  const canGoPrevWeek = hasEarlierTracker || hasEarlierPlanStart;
  const canGoNextWeek = safeOffset < 0;

  const days: WeeklyDayDetail[] = [];

  // Weekly card accumulators (strictly from real data)
  let mealsPlannedSum = 0;
  let mealsCompletedSum = 0;
  let mealRecordedDays = 0;
  let mealAdherencePctSum = 0;
  let calSum = 0;
  let calRecordedDays = 0;

  let waterMlSum = 0;
  let waterRecordedDays = 0;
  let waterDaysGoalMet = 0;

  let plannedWorkoutSessions = 0;
  let completedWorkoutSessions = 0;
  let skippedWorkoutSessions = 0;
  let restDaysCount = 0;

  const weekWeights: number[] = [];

  let goodDays = 0;
  let moderateDays = 0;
  let poorDays = 0;
  let fatigueSum = 0;
  let fatigueCount = 0;
  const poorRecoveryDays: Array<{ dateIso: string; labelSo: string; labelEn: string }> = [];

  for (let monIdx = 0; monIdx < 7; monIdx++) {
    const dayUtcMs = targetMondayMs + monIdx * 86400000;
    const dateIso = utcMsToIsoDate(dayUtcMs);
    const { day: dayOfMonth } = parseIsoCalendarDate(dateIso);
    const jsDow = new Date(dayUtcMs).getUTCDay(); // 0=Sun..6=Sat
    const isToday = dayUtcMs === todayUtcMs;
    const isFuture = dayUtcMs > todayUtcMs;
    const isScheduledWorkout = isScheduledWorkoutDayForMonIndex(
      monIdx,
      params.weeklyWorkoutFrequency,
    );
    const isRestDay = !isScheduledWorkout;

    const entry = trackerByDate.get(dateIso);
    const hasData = !isFuture && hasTrackerActivity(entry);

    if (isFuture) {
      days.push({
        dateIso,
        dayOfWeekMonIndex: monIdx,
        shortLabelSo: SOMALI_WEEKDAYS_SHORT[jsDow],
        shortLabelEn: ENGLISH_WEEKDAYS_SHORT[jsDow],
        fullLabelSo: SOMALI_WEEKDAYS[jsDow],
        fullLabelEn: ENGLISH_WEEKDAYS[jsDow],
        dayOfMonth,
        isToday: false,
        isFuture: true,
        isRestDay,
        hasAnyRecordedData: false,
        indicators: {
          meals: 'future',
          water: 'future',
          workout: isRestDay ? 'rest' : 'future',
          checkin: 'future',
        },
        chartScorePct: null,
        mealsPlanned: plannedMealsPerDay,
        mealsCompleted: 0,
        caloriesRecorded: null,
        waterGlasses: null,
        waterMl: null,
        waterTargetMl,
        workoutStatus: isRestDay ? 'rest' : 'future',
        sleepHours: null,
        recoveryStatus: null,
        fatigueLevel: null,
        weightKg: null,
        missingInfoSo: [],
        missingInfoEn: [],
      });
      continue;
    }

    if (isRestDay) {
      restDaysCount++;
    } else {
      plannedWorkoutSessions++;
    }

    if (!hasData) {
      // Unrecorded past day (or untouched today): NEVER classify an unrecorded past day as a failure!
      // For TODAY only, if check-in hasn't been done yet, surface missing info honestly on tap.
      const missingToday = isToday
        ? validateDailyCheckin({
            dateIso,
            mealsChecked: false,
            waterGlasses: 0,
            waterLogged: false,
            workoutStatus: isRestDay ? 'completed' : 'pending',
            energyLevel: null,
            fatigueLevel: null,
            sorenessLevel: null,
            recoveryStatus: null,
            sleepHours: null,
            sleepQuality: null,
            updatedAt: new Date(todayUtcMs).toISOString(),
          })
        : null;

      days.push({
        dateIso,
        dayOfWeekMonIndex: monIdx,
        shortLabelSo: SOMALI_WEEKDAYS_SHORT[jsDow],
        shortLabelEn: ENGLISH_WEEKDAYS_SHORT[jsDow],
        fullLabelSo: SOMALI_WEEKDAYS[jsDow],
        fullLabelEn: ENGLISH_WEEKDAYS[jsDow],
        dayOfMonth,
        isToday,
        isFuture: false,
        isRestDay,
        hasAnyRecordedData: false,
        indicators: {
          meals: 'no_data',
          water: 'no_data',
          workout: isRestDay ? 'rest' : 'no_data',
          checkin: isToday ? 'incomplete' : 'no_data',
        },
        chartScorePct: null,
        mealsPlanned: plannedMealsPerDay,
        mealsCompleted: 0,
        caloriesRecorded: null,
        waterGlasses: null,
        waterMl: null,
        waterTargetMl,
        workoutStatus: isRestDay ? 'rest' : 'no_data',
        sleepHours: null,
        recoveryStatus: null,
        fatigueLevel: null,
        weightKg: null,
        missingInfoSo: missingToday
          ? missingToday.missingRequiredFields.map((f) => f.messageSo)
          : ['Xog lama diiwaangelin maalintan.'],
        missingInfoEn: missingToday
          ? missingToday.missingRequiredFields.map((f) => f.messageEn)
          : ['No information was recorded on this day.'],
      });
      continue;
    }

    // Real recorded data exists for this day
    const e = entry!;
    const dc = e.dailyCheckin;

    // 1. Meals
    const consumedEntries = e.consumedMeals
      ? (Object.values(e.consumedMeals).filter(Boolean) as ConsumedMealTrackingEntry[])
      : [];
    const mealsCheckedFlags =
      (e.breakfast ? 1 : 0) + (e.lunch ? 1 : 0) + (e.dinner ? 1 : 0) + (e.snacks ? 1 : 0);
    const mealsDone = Math.min(
      plannedMealsPerDay,
      Math.max(mealsCheckedFlags, consumedEntries.filter((c) => c.consumedGrams > 0).length),
    );
    const hasMealRecord = mealsDone > 0 || consumedEntries.length > 0 || Boolean(dc?.mealsChecked);

    let mealState: WeeklyIndicatorState = 'no_data';
    if (hasMealRecord) {
      mealRecordedDays++;
      mealsPlannedSum += plannedMealsPerDay;
      mealsCompletedSum += mealsDone;
      const pct = Math.min(100, Math.round((mealsDone / plannedMealsPerDay) * 100));
      mealAdherencePctSum += pct;
      mealState = mealsDone >= plannedMealsPerDay ? 'completed' : mealsDone > 0 ? 'partial' : 'incomplete';
    }

    let dayKcal: number | null = null;
    if (consumedEntries.length > 0) {
      dayKcal = Math.round(consumedEntries.reduce((s, x) => s + x.consumedKcal, 0));
    } else if (mealsDone > 0 && params.plannedDailyKcal > 0) {
      dayKcal = Math.round((params.plannedDailyKcal / plannedMealsPerDay) * mealsDone);
    }
    if (dayKcal !== null && dayKcal > 0) {
      calSum += dayKcal;
      calRecordedDays++;
    }

    // 2. Water
    const glasses = Math.max(0, Number(dc?.waterGlasses ?? e.waterGlasses ?? 0));
    const hasWaterRecord = glasses > 0 || Boolean(dc?.waterLogged);
    const dayWaterMl = hasWaterRecord ? glasses * 250 : null;
    let waterState: WeeklyIndicatorState = 'no_data';
    if (hasWaterRecord && dayWaterMl !== null) {
      waterRecordedDays++;
      waterMlSum += dayWaterMl;
      if (glasses >= waterTargetGlasses) {
        waterDaysGoalMet++;
        waterState = 'completed';
      } else if (glasses > 0) {
        waterState = 'partial';
      } else {
        waterState = 'incomplete';
      }
    }

    // 3. Workout (respecting rest days — NEVER counting rest day as missed!)
    const rawWStatus = e.workoutLog?.status || dc?.workoutStatus || (e.workout ? 'completed' : 'pending');
    let workoutState: WeeklyIndicatorState;
    let dayWorkoutStatus: WeeklyDayDetail['workoutStatus'];

    if (isRestDay) {
      if (rawWStatus === 'completed' || e.workout) {
        workoutState = 'completed';
        dayWorkoutStatus = 'completed';
      } else {
        workoutState = 'rest';
        dayWorkoutStatus = 'rest';
      }
    } else if (rawWStatus === 'completed' || e.workout) {
      workoutState = 'completed';
      dayWorkoutStatus = 'completed';
      completedWorkoutSessions++;
    } else if (rawWStatus === 'skipped') {
      workoutState = 'partial';
      dayWorkoutStatus = 'skipped';
      skippedWorkoutSessions++;
    } else {
      workoutState = isToday ? 'incomplete' : 'no_data';
      dayWorkoutStatus = 'pending';
    }

    // 4. Daily Check-in validation
    const normalizedCheckin: DailyCheckinRecord = dc || {
      dateIso,
      mealsChecked: mealsDone > 0,
      waterGlasses: glasses,
      waterLogged: hasWaterRecord,
      workoutStatus:
        rawWStatus === 'completed' || isRestDay
          ? 'completed'
          : rawWStatus === 'skipped'
            ? 'skipped'
            : 'pending',
      energyLevel: null,
      fatigueLevel: null,
      sorenessLevel: null,
      recoveryStatus: null,
      sleepHours: (Number(e.sleepHours) || 0) > 0 ? Number(e.sleepHours) : null,
      sleepQuality: null,
      updatedAt: e.updatedAt || new Date(dayUtcMs).toISOString(),
    };
    // On a scheduled rest day, do not require a workout completion to pass daily check-in
    const checkinToValidate: DailyCheckinRecord = isRestDay
      ? { ...normalizedCheckin, workoutStatus: 'completed' }
      : normalizedCheckin;
    const val = validateDailyCheckin(checkinToValidate);

    const checkinCompleted = Math.max(0, val.requiredCount - val.missingRequiredFields.length);
    const checkinState: WeeklyIndicatorState = val.isComplete
      ? 'completed'
      : checkinCompleted > 0 && !isToday && val.missingRequiredFields.length <= 2
        ? 'partial'
        : 'incomplete';

    // 5. Sleep, recovery, fatigue, weight
    const sleepVal = Number(dc?.sleepHours ?? e.sleepHours ?? 0);
    const sleepHours = Number.isFinite(sleepVal) && sleepVal > 0 ? round1(sleepVal) : null;
    const recoveryStatus = dc?.recoveryStatus ?? null;
    if (recoveryStatus === 'good') goodDays++;
    else if (recoveryStatus === 'moderate') moderateDays++;
    else if (recoveryStatus === 'poor') {
      poorDays++;
      poorRecoveryDays.push({
        dateIso,
        labelSo: SOMALI_WEEKDAYS[jsDow],
        labelEn: ENGLISH_WEEKDAYS[jsDow],
      });
    }

    const fatVal = Number(dc?.fatigueLevel);
    const fatigueLevel = Number.isFinite(fatVal) && fatVal >= 1 && fatVal <= 5 ? fatVal : null;
    if (fatigueLevel !== null) {
      fatigueSum += fatigueLevel;
      fatigueCount++;
    }

    const wVal = Number(dc?.weightKg);
    const weightKg = Number.isFinite(wVal) && wVal > 25 ? round1(wVal) : null;
    if (weightKg !== null) {
      weekWeights.push(weightKg);
    }

    // Honest day chart score (average of available pillars for that day)
    const pillarScores: number[] = [];
    if (hasMealRecord) pillarScores.push(Math.min(100, Math.round((mealsDone / plannedMealsPerDay) * 100)));
    if (hasWaterRecord) pillarScores.push(Math.min(100, Math.round((glasses / waterTargetGlasses) * 100)));
    if (!isRestDay) {
      pillarScores.push(dayWorkoutStatus === 'completed' ? 100 : dayWorkoutStatus === 'skipped' ? 35 : 0);
    }
    pillarScores.push(Math.round((checkinCompleted / Math.max(1, val.requiredCount)) * 100));
    const chartScorePct =
      pillarScores.length > 0
        ? Math.round(pillarScores.reduce((s, n) => s + n, 0) / pillarScores.length)
        : null;

    days.push({
      dateIso,
      dayOfWeekMonIndex: monIdx,
      shortLabelSo: SOMALI_WEEKDAYS_SHORT[jsDow],
      shortLabelEn: ENGLISH_WEEKDAYS_SHORT[jsDow],
      fullLabelSo: SOMALI_WEEKDAYS[jsDow],
      fullLabelEn: ENGLISH_WEEKDAYS[jsDow],
      dayOfMonth,
      isToday,
      isFuture: false,
      isRestDay,
      hasAnyRecordedData: true,
      indicators: {
        meals: mealState,
        water: waterState,
        workout: workoutState,
        checkin: checkinState,
      },
      chartScorePct,
      mealsPlanned: plannedMealsPerDay,
      mealsCompleted: mealsDone,
      caloriesRecorded: dayKcal,
      waterGlasses: hasWaterRecord ? glasses : null,
      waterMl: dayWaterMl,
      waterTargetMl,
      workoutStatus: dayWorkoutStatus,
      sleepHours,
      recoveryStatus,
      fatigueLevel,
      weightKg,
      missingInfoSo: val.missingRequiredFields.map((f) => f.messageSo),
      missingInfoEn: val.missingRequiredFields.map((f) => f.messageEn),
    });
  }

  const recordedDaysCount = days.filter((d) => d.hasAnyRecordedData).length;
  const hasAnyWeekData = recordedDaysCount > 0;

  // Weight card: only compute change when >= 2 valid weight records exist in the period
  const startingWeightKg = weekWeights.length > 0 ? weekWeights[0] : null;
  const latestWeightKg = weekWeights.length > 0 ? weekWeights[weekWeights.length - 1] : null;
  const changeKg =
    weekWeights.length >= 2 && startingWeightKg !== null && latestWeightKg !== null
      ? round1(latestWeightKg - startingWeightKg)
      : null;

  const avgAdherencePct =
    mealRecordedDays > 0 ? Math.round(mealAdherencePctSum / mealRecordedDays) : null;
  const avgDailyCalories = calRecordedDays > 0 ? Math.round(calSum / calRecordedDays) : null;
  const avgDailyMl = waterRecordedDays > 0 ? Math.round(waterMlSum / waterRecordedDays) : null;
  const avgDailyLiters = avgDailyMl !== null ? round1(avgDailyMl / 1000) : null;

  const workoutConsistencyPct =
    plannedWorkoutSessions > 0 && hasAnyWeekData
      ? Math.min(100, Math.round((completedWorkoutSessions / plannedWorkoutSessions) * 100))
      : null;

  const recoveryRecordedDays = goodDays + moderateDays + poorDays;
  const avgFatigueLevel = fatigueCount > 0 ? round1(fatigueSum / fatigueCount) : null;

  // Honest weekly summary sentence generated strictly from actual saved data
  let summarySentenceSo: string;
  let summarySentenceEn: string;
  if (!hasAnyWeekData) {
    summarySentenceSo =
      'Toddobaadkan weli xog lama diiwaangelin. Bilow diiwaangelinta maanta si horumarkaagu halkan uga muuqdo.';
    summarySentenceEn =
      'No data recorded for this week yet. Log today’s check-in to see your real weekly progress here.';
  } else if (plannedWorkoutSessions > 0 && completedWorkoutSessions > 0) {
    summarySentenceSo = `Toddobaadkan waxaad dhammaystirtay ${completedWorkoutSessions} ka mid ah ${plannedWorkoutSessions} jimicsi oo laguu qorsheeyey.`;
    summarySentenceEn = `This week you completed ${completedWorkoutSessions} of ${plannedWorkoutSessions} planned workout sessions.`;
  } else if (avgAdherencePct !== null) {
    summarySentenceSo = `Toddobaadkan waxaad diiwaangelisay ${recordedDaysCount} maalmood oo xog ah, iyadoo raacidda cuntadu tahay ${avgAdherencePct}%.`;
    summarySentenceEn = `This week you recorded ${recordedDaysCount} active days with ${avgAdherencePct}% meal plan adherence.`;
  } else {
    summarySentenceSo = `Toddobaadkan waxaad diiwaangelisay ${recordedDaysCount} maalmood oo xog ah — sii wad joogteynta.`;
    summarySentenceEn = `This week you logged ${recordedDaysCount} days of activity — keep building consistency.`;
  }

  const startParts = parseIsoCalendarDate(weekStartIso);
  const endParts = parseIsoCalendarDate(weekEndIso);
  const rangeLabelSo = `${startParts.day} ${SOMALI_MONTHS[startParts.month - 1]} – ${endParts.day} ${SOMALI_MONTHS[endParts.month - 1]} ${endParts.year}`;
  const rangeLabelEn = `${ENGLISH_MONTHS[startParts.month - 1]} ${startParts.day} – ${ENGLISH_MONTHS[endParts.month - 1]} ${endParts.day}, ${endParts.year}`;

  return {
    weekOffset: safeOffset,
    weekStartIso,
    weekEndIso,
    rangeLabelSo,
    rangeLabelEn,
    canGoPrevWeek,
    canGoNextWeek,
    hasAnyWeekData,
    recordedDaysCount,
    summarySentenceSo,
    summarySentenceEn,
    days,
    mealsCard: {
      avgAdherencePct,
      mealsPlanned: mealsPlannedSum,
      mealsCompleted: mealsCompletedSum,
      avgDailyCalories,
      recordedDays: mealRecordedDays,
    },
    waterCard: {
      avgDailyMl,
      avgDailyLiters,
      daysGoalMet: waterDaysGoalMet,
      recordedDays: waterRecordedDays,
    },
    workoutCard: {
      plannedSessions: plannedWorkoutSessions,
      completedSessions: completedWorkoutSessions,
      skippedSessions: skippedWorkoutSessions,
      restDays: restDaysCount,
      consistencyPct: workoutConsistencyPct,
    },
    weightCard: {
      startingWeightKg,
      latestWeightKg,
      changeKg,
      validRecordsCount: weekWeights.length,
    },
    recoveryCard: {
      goodDays,
      moderateDays,
      poorDays,
      avgFatigueLevel,
      poorRecoveryDays,
      recordedDays: recoveryRecordedDays,
    },
  };
}

