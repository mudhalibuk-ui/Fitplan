import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import vm from 'node:vm';
import type { AddressInfo } from 'node:net';

import {
  parseDobParts,
  validateAdultDob,
  isLegacyAdultBirthYear,
  normalizeGoal,
  normalizeGender,
  normalizeActivityLevel,
  calculateAdultMetrics,
  SOMALI_FOOD_COMPOSITION,
  RAW_INGREDIENTS,
  COOKED_INGREDIENTS,
  FERMENTED_STARTERS,
  MEAL_RECIPES,
  calculateCanjeeroBatch,
  matchRecipeIdFromMealText,
  computeRecipeBreakdown,
  sanitizeWorkoutLineForSafety,
  validateAndNormalizePlanResponse,
  validateAndNormalizeRecalibration,
} from '../src/lib/fitplanClinical';
import {
  ACTIVITY_MULTIPLIERS_5,
  NUTRITION_GOAL_OPTIONS,
  normalizeActivityLevel5,
  normalizeNutritionGoal,
  validateFemalePathwayProfile,
  evaluateHealthSafetyGate,
  EXPANDED_SOMALI_FOODS,
  DOMAIN_RECIPES,
  filterMealsForSafety,
  distributeMealsByFrequency,
  generateSafeWorkoutPlan,
  sanitizeWhatsappNumber,
  isWhatsappSupportConfigured,
  buildSafeWhatsAppSupportUrl,
  FOOD_ADDON_IDS,
  FOOD_CATALOG_CATEGORIES,
  searchSomaliCatalog,
  calculateFoodPortionNutrition,
  calculateRecipeNutritionFromGrams,
  calculateDailyFoodSelectionTotals,
  evaluateFoodItemSafety,
  buildAutomaticMealPlan,
  buildSyncedMealPlanFromCatalog,
  toActiveMealPlanningMode,
  toLegacySelectionMode,
} from '../src/lib/fitplanDomain';
import {
  ALL_EXERCISE_POSE_KEYS,
  EXTERNAL_3D_ASSET_REGISTRY,
  FEMALE_MODESTY_STANDARD,
  MALE_MODESTY_STANDARD,
  buildComplete24ExerciseManifest,
  getExerciseAssetManifest,
  validateExternalAssetEntry,
  type External3DAssetEntry,
  type ExternalAssetRegistryMap,
} from '../src/components/workout3d/types';
import {
  DEFAULT_SOMALIA_TIMEZONE,
  HERO_BANNER_ASSETS,
  adaptDailyWorkoutForCustomer,
  buildDefaultReminderSettings,
  calculateConsumedMealFromPlanned,
  clearMyFoodChoiceSlot,
  computeCustomerProgressSummary,
  computeWeeklyProgressSummary,
  evaluateDueReminders,
  extractSelectedEntriesFromSnapshot,
  isTimeWithinQuietHours,
  mergeDayTrackersSafely,
  replaceMealFoodWithLockedGrams,
  replaceMyFoodChoiceSlotWithLockedGrams,
  requestAutomaticMealFeedbackReplacement,
  resolveDashboardHeroContext,
  resolveSectionHeroImage,
  switchMealPlanningModeSafely,
  validateDailyCheckin,
  type DailyCheckinRecord,
  type ExtendedDayTrackerEntry,
} from '../src/lib/fitplanSmartExperience';
import {
  buildClassicIframeSrc,
  resolveInitialClassicMode,
  type EntryLocationParams,
} from '../src/lib/customerStore';
import {
  createFitPlanDb,
  WAAFIPAY_PAYMENT_ORDER_COLUMNS,
  WAAFIPAY_WEBHOOK_EVENTS_TABLE,
  WAAFIPAY_IDEMPOTENCY_INDEX_NAME,
  WAAFIPAY_WEBHOOK_REF_INDEX_NAME,
  WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME,
  buildWaafiPayMigrationPlan,
  buildWaafiPayOrderColumnSql,
  buildWaafiPayWebhookEventsTableSql,
  runWaafiPayDatabaseMigration,
  insertPaymentWebhookEventIfAbsent,
  type DbRunner,
} from '../db';

// ---------------------------------------------------------------------------
// 1. UNIT TESTS: ADULT-ONLY (18+) STRICT VALIDATION & CLINICAL SCREENING
// ---------------------------------------------------------------------------

describe('Adult-Only (18+) Date of Birth & Strict Calculator Validation', () => {
  const refDate = new Date(Date.UTC(2026, 5, 15)); // 2026-06-15

  it('rejects missing, malformed, leap-day invalid, or future DOBs', () => {
    assert.equal(parseDobParts(30, 2, 2000), null);
    assert.equal(parseDobParts(29, 2, 2001), null);
    assert.equal(parseDobParts(29, 2, 2000), '2000-02-29');

    assert.equal(validateAdultDob('', refDate).valid, false);
    assert.equal(validateAdultDob('2000-02-30', refDate).valid, false);
    assert.equal(validateAdultDob('2028-01-01', refDate).valid, false);
  });

  it('accepts exact 18th birthday and rejects 17y 364d under-18', () => {
    const exact18 = validateAdultDob('2008-06-15', refDate);
    assert.equal(exact18.valid, true);
    assert.equal(exact18.ageYears, 18);

    const minorByOneDay = validateAdultDob('2008-06-16', refDate);
    assert.equal(minorByOneDay.valid, false);
    assert.equal(minorByOneDay.ageYears, 17);

    const minor15 = validateAdultDob('2011-01-10', refDate);
    assert.equal(minor15.valid, false);
  });

  it('validates legacy birthYear conservatively for existing passes only', () => {
    assert.equal(isLegacyAdultBirthYear(2010, refDate).valid, false);
    assert.equal(isLegacyAdultBirthYear(2007, refDate).valid, true);
  });

  it('returns null instead of silent defaults for empty/invalid gender, goal, and activityLevel', () => {
    assert.equal(normalizeGender(''), null);
    assert.equal(normalizeGender(undefined), null);
    assert.equal(normalizeGender('unknown'), null);
    assert.equal(normalizeGender('dumar'), 'dumar');
    assert.equal(normalizeGender('male'), 'rag');

    assert.equal(normalizeGoal(''), null);
    assert.equal(normalizeGoal(null), null);
    assert.equal(normalizeGoal('magic'), null);
    assert.equal(normalizeGoal('dhimis'), 'dhimis');

    assert.equal(normalizeActivityLevel(''), null);
    assert.equal(normalizeActivityLevel(undefined), null);
    assert.equal(normalizeActivityLevel('invalid'), null);
    assert.equal(normalizeActivityLevel('light'), 'light');
  });

  it('throws on missing, empty, zero, negative, or implausible profile fields (no silent 75kg/170cm/male defaults)', () => {
    const validBase = {
      dob: '1994-05-10',
      gender: 'dumar',
      weightKg: 68,
      heightCm: 164,
      activityLevel: 'light',
      goal: 'dhimis',
    };

    // Valid baseline works
    const ok = calculateAdultMetrics(validBase);
    assert.equal(ok.weightKg, 68);
    assert.equal(ok.heightCm, 164);

    // Missing/invalid DOB
    assert.throws(() => calculateAdultMetrics({ ...validBase, dob: '' }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, dob: '2012-01-01' }));

    // Missing/invalid weight
    assert.throws(() => calculateAdultMetrics({ ...validBase, weightKg: undefined as any }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, weightKg: 0 }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, weightKg: -5 }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, weightKg: 10 }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, weightKg: 400 }));

    // Missing/invalid height
    assert.throws(() => calculateAdultMetrics({ ...validBase, heightCm: undefined as any }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, heightCm: 0 }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, heightCm: -165 }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, heightCm: 80 }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, heightCm: 280 }));

    // Missing/invalid gender
    assert.throws(() => calculateAdultMetrics({ ...validBase, gender: '' }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, gender: 'other' }));

    // Missing/invalid activityLevel
    assert.throws(() => calculateAdultMetrics({ ...validBase, activityLevel: '' }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, activityLevel: 'super_active' }));

    // Missing/invalid goal
    assert.throws(() => calculateAdultMetrics({ ...validBase, goal: '' }));
    assert.throws(() => calculateAdultMetrics({ ...validBase, goal: 'unknown_goal' }));
  });

  it('enforces screening disclaimer, non-deficit pregnancy/lactation, and clinical notices', () => {
    const pregnant = calculateAdultMetrics({
      dob: '1996-05-10',
      gender: 'dumar',
      weightKg: 72,
      heightCm: 165,
      activityLevel: 'light',
      goal: 'dhimis',
      femaleStatus: 'pregnant_t2',
    });
    assert.equal(pregnant.isPregnancyOrLactationProtected, true);
    assert.equal(pregnant.requiresProfessionalReview, true);
    assert.ok(pregnant.targetCalories >= pregnant.tdee + 340);
    assert.ok(pregnant.screeningDisclaimer.toLowerCase().includes('screening'));

    const breastfeeding = calculateAdultMetrics({
      dob: '1994-03-22',
      gender: 'dumar',
      weightKg: 68,
      heightCm: 164,
      activityLevel: 'moderate',
      goal: 'dhimis',
      femaleStatus: 'breastfeeding_0_6',
    });
    assert.equal(breastfeeding.isPregnancyOrLactationProtected, true);
    assert.ok(breastfeeding.targetCalories >= breastfeeding.tdee + 330);
    assert.ok(breastfeeding.clinicalNotices.length >= 1);

    const heartUser = calculateAdultMetrics({
      dob: '1980-08-04',
      gender: 'rag',
      weightKg: 86,
      heightCm: 176,
      activityLevel: 'light',
      goal: 'dhimis',
      barriers: ['heart_condition', 'diabetes', 'back_pain', 'knee_pain'],
    });
    assert.equal(heartUser.requiresProfessionalReview, true);
    assert.equal(heartUser.burnGoal, 160);
    assert.ok(heartUser.clinicalNotices.length >= 1);
  });
});

// ---------------------------------------------------------------------------
// 2. UNIT TESTS: SEPARATED SOMALI FOOD DB & CANJEERO STARTER BATCH SYSTEM
// ---------------------------------------------------------------------------

describe('Somali Food Database, Canjeero Starter Accounting & Unavailable Fallback Safety', () => {
  it('separates raw, cooked, and fermented starter entries and distinguishes goat/beef & beans/lentils', () => {
    assert.ok(RAW_INGREDIENTS.whole_wheat_flour_raw);
    assert.ok(RAW_INGREDIENTS.white_wheat_flour_raw);
    assert.ok(RAW_INGREDIENTS.ground_maize_raw);
    assert.ok(RAW_INGREDIENTS.water_zero_kcal);
    assert.equal(RAW_INGREDIENTS.water_zero_kcal.kcalPer100g, 0);

    assert.equal(FERMENTED_STARTERS.maize_water_starter.containsWheatFlour, false);
    assert.ok(COOKED_INGREDIENTS.hilib_ari_cooked);
    assert.ok(COOKED_INGREDIENTS.hilib_lo_cooked);
    assert.notEqual(
      COOKED_INGREDIENTS.hilib_ari_cooked.kcalPer100g,
      COOKED_INGREDIENTS.hilib_lo_cooked.kcalPer100g,
    );
    assert.ok(COOKED_INGREDIENTS.digir_kidney_cooked);
    assert.ok(COOKED_INGREDIENTS.misir_lentils_cooked);
    assert.ok(COOKED_INGREDIENTS.cambuulo_cooked);

    const groupsPresent = new Set(Object.values(SOMALI_FOOD_COMPOSITION).map((f) => f.group));
    for (const grp of ['Rooti', 'Fuul', 'Digir', 'Cambuulo', 'Misir', 'Bariis', 'Baasto', 'Hilib ari', 'Hilib lo’', 'Digaag', 'Kalluun', 'Ukun', 'Caano', 'Boorash', 'Khudaar', 'Miro']) {
      assert.ok(groupsPresent.has(grp as any), `Missing group: ${grp}`);
    }
    for (const item of Object.values(SOMALI_FOOD_COMPOSITION)) {
      assert.ok(item.dataSource.length > 5, `Missing dataSource for ${item.id}`);
      assert.ok(item.state === 'raw' || item.state === 'cooked' || item.state === 'fermented_starter');
    }
  });

  it('calculates Canjeero whole/white/mixed wheat batches with 0g griddle oil and no double-counting of starter maize', () => {
    const wholeMeasured = calculateCanjeeroBatch({
      variant: 'whole_wheat',
      wholeWheatFlourGrams: 500,
      starterDryMaizeGrams: 80,
      wetStarterGrams: 320,
      batterWaterGrams: 700,
      oilAddedGrams: 0,
      pieceCount: 14,
      finalCookedBatchWeightG: 980,
    });
    assert.equal(wholeMeasured.griddleOilGrams, 0);
    assert.equal(wholeMeasured.starterContainsWheat, false);
    assert.equal(wholeMeasured.starterDryMaizeGrams, 80);
    assert.equal(wholeMeasured.starterWaterGrams, 240); // 320 wet - 80 dry maize
    assert.equal(wholeMeasured.validationErrors.length, 0);
    assert.ok(wholeMeasured.perCookedGram !== null);
    assert.ok(wholeMeasured.perPiece !== null);
    // Dry maize solids counted ONCE: 500 + 80 = 580g raw solids
    assert.equal(wholeMeasured.totalRawSolidsGrams, 580);
    assert.equal(wholeMeasured.totalWaterGrams, 940); // 240 starter water + 700 batter water
    assert.equal(Math.round(wholeMeasured.totalBatchKcal), Math.round(
      (500 / 100) * RAW_INGREDIENTS.whole_wheat_flour_raw.kcalPer100g +
      (80 / 100) * RAW_INGREDIENTS.ground_maize_raw.kcalPer100g,
    ));

    // White wheat variant has lower fiber than whole wheat
    const whiteBatch = calculateCanjeeroBatch({
      variant: 'white_wheat',
      refinedWheatFlourGrams: 500,
      starterDryMaizeGrams: 80,
      wetStarterGrams: 320,
      batterWaterGrams: 700,
      pieceCount: 14,
      finalCookedBatchWeightG: 980,
    });
    assert.ok(whiteBatch.totalBatchFiberG < wholeMeasured.totalBatchFiberG);

    // Mixed wheat variant falls between whole and white wheat fiber
    const mixedBatch = calculateCanjeeroBatch({
      variant: 'mixed_wheat',
      wholeWheatFlourGrams: 250,
      refinedWheatFlourGrams: 250,
      starterDryMaizeGrams: 80,
      wetStarterGrams: 320,
      batterWaterGrams: 700,
      pieceCount: 14,
      finalCookedBatchWeightG: 980,
    });
    assert.ok(mixedBatch.totalBatchFiberG > whiteBatch.totalBatchFiberG);
    assert.ok(mixedBatch.totalBatchFiberG < wholeMeasured.totalBatchFiberG);

    // Provisional when dry maize equivalent or final yield missing
    const unmeasured = calculateCanjeeroBatch({
      variant: 'mixed_wheat',
      wholeWheatFlourGrams: 250,
      refinedWheatFlourGrams: 250,
      wetStarterGrams: 300,
      batterWaterGrams: 600,
    });
    assert.equal(unmeasured.status, 'provisional_measurements_required');
    assert.equal(unmeasured.perCookedGram, null);
    assert.equal(unmeasured.perPiece, null);

    // Validation error if wetStarter < dryMaize
    const invalidStarter = calculateCanjeeroBatch({
      variant: 'whole_wheat',
      wholeWheatFlourGrams: 500,
      starterDryMaizeGrams: 200,
      wetStarterGrams: 100,
    });
    assert.ok(invalidStarter.validationErrors.length > 0);
  });

  it('reconciles recipe ingredients & oil separately and never silently substitutes unknown dishes', () => {
    const known = ['canjeero_whole_wheat_ukun', 'canjeero_white_wheat_ukun', 'canjeero_mixed_wheat_ukun', 'fuul_rooti', 'boorash_caano', 'bariis_digaag', 'baasto_hilib_lo', 'hilib_ari_bariis', 'cambuulo_digir', 'misir_rooti', 'kalluun_digir', 'casho_digir_miro'];
    for (const id of known) {
      assert.ok(MEAL_RECIPES[id], `Recipe missing: ${id}`);
      const b = computeRecipeBreakdown(id, 'qado', 600);
      assert.equal(b.found, true);
      if (b.found) {
        const sumWeight = b.ingredients.reduce((acc, ing) => acc + ing.grams, 0);
        const sumKcal = b.ingredients.reduce((acc, ing) => acc + ing.kcal, 0);
        const sumP = Math.round(b.ingredients.reduce((acc, ing) => acc + ing.proteinG, 0));
        const sumC = Math.round(b.ingredients.reduce((acc, ing) => acc + ing.carbsG, 0));
        const sumF = Math.round(b.ingredients.reduce((acc, ing) => acc + ing.fatG, 0));

        assert.equal(b.totalEstimatedIngredientWeightG, sumWeight);
        assert.equal(b.totalCookedWeightG, sumWeight);
        assert.equal(b.cookedWeightMeasured, false);
        assert.equal(b.kcal, Math.round(sumKcal));
        assert.equal(b.proteinG, sumP);
        assert.equal(b.carbsG, sumC);
        assert.equal(b.fatG, sumF);
        assert.ok(typeof b.addedOilGrams === 'number');
        assert.ok(b.oilAssumptions.length > 0);
        assert.ok(b.sourceSummary.length > 0);
      }
    }

    // Unknown dish returns null match & unavailable result instead of chicken/rice fallback
    assert.equal(matchRecipeIdFromMealText('Cunto La Yaab Leh XYZ 999'), null);
    const unknown = computeRecipeBreakdown('Cunto La Yaab Leh XYZ 999', 'qado', 600);
    assert.equal(unknown.found, false);
    assert.equal(unknown.status, 'unavailable');
  });
});

// ---------------------------------------------------------------------------
// 3. UNIT TESTS: WORKOUT SAFETY (PLURALS, POSTPARTUM, AI OVERRIDE)
// ---------------------------------------------------------------------------

describe('Workout Safety Filters & Deterministic AI Normalization', () => {
  it('filters contraindicated exercises including plurals, heart, back, knee, pregnancy, and postpartum', () => {
    assert.equal(sanitizeWorkoutLineForSafety('HIIT Sprints & Burpees 20 mins', ['heart_condition'], 'none').replaced, true);
    assert.equal(sanitizeWorkoutLineForSafety('Heavy Romanian Deadlifts (RDLs) 4x8', ['back_pain'], 'none').replaced, true);
    assert.equal(sanitizeWorkoutLineForSafety('Jump Squats & Walking Lunges', ['knee_pain'], 'none').replaced, true);
    assert.equal(sanitizeWorkoutLineForSafety('Weighted Russian Twists & Crunches', [], 'pregnant_t2').replaced, true);
    // Separate postpartum check
    assert.equal(sanitizeWorkoutLineForSafety('Sit-ups & Crunches 3x20', [], 'postpartum_0_6').replaced, true);
    assert.equal(sanitizeWorkoutLineForSafety('High-impact Jump Squats', [], 'postpartum_0_6').replaced, true);
    assert.equal(sanitizeWorkoutLineForSafety('Socod tartiib ah 20 daqiiqo', ['heart_condition'], 'none').replaced, false);
  });

  it('overrides AI-invented calories and replaces unsafe AI exercises deterministically', () => {
    const metrics = calculateAdultMetrics({
      dob: '1992-04-12',
      gender: 'dumar',
      weightKg: 70,
      heightCm: 165,
      activityLevel: 'light',
      goal: 'dhimis',
      femaleStatus: 'pregnant_t2',
      barriers: ['knee_pain'],
    });

    const normalized = validateAndNormalizePlanResponse(
      {
        targetCalories: 900,
        coachAdviceSomali: '<b>Cun 900 kcal</b>',
        mealPlan: [{ day: 'Isniin', breakfast: 'Fuul', lunch: 'Bariis', dinner: 'Kalluun', calories: 900 }],
        workoutPlan: [
          {
            day: 'Isniin',
            focus: 'Cardio',
            durationMinutes: 90,
            exercises: ['Jump Squats 4x15', 'Russian Twists 3x20'],
          },
        ],
      },
      metrics,
      ['knee_pain'],
      'pregnant_t2',
    );

    assert.equal(normalized.targetCalories, metrics.targetCalories);
    assert.equal(normalized.mealPlan[0].calories, metrics.targetCalories);
    assert.equal(normalized.workoutPlan[0].durationMinutes, 30);
    assert.ok(!normalized.workoutPlan[0].exercises.some((ex) => /jump squat|russian twist/i.test(ex)));
    assert.ok(!normalized.coachAdviceSomali.includes('<b>'));

    const recal = validateAndNormalizeRecalibration(
      {
        updatedDailyCalories: 850,
        workoutAdjustments: ['Heavy Deadlifts 5x5', 'Burpees 10 mins'],
      },
      metrics,
      20,
      ['heart_condition', 'back_pain'],
      'pregnant_t2',
    );
    assert.equal(recal.updatedDailyCalories, metrics.targetCalories);
    assert.ok(!recal.workoutAdjustments.some((ex) => /deadlift|burpee/i.test(ex)));
  });
});

// ---------------------------------------------------------------------------
// 4. INTEGRATION TESTS: PROXY TRUST, DB RATE LIMITS, TOKENS, PAYMENTS & PASSES
// ---------------------------------------------------------------------------

describe('FitPlan Server API Security, Proxy Trust, Payments & Pass Integration', () => {
  let tmpDir: string;
  let serverA: http.Server;
  let serverB: http.Server;
  let baseUrlA: string;
  let baseUrlB: string;
  let adminToken = '';
  const testSecret = crypto.randomBytes(32).toString('hex');

  before(async () => {
    process.env.FITPLAN_NO_LISTEN = '1';
    process.env.NODE_ENV = 'test';
    delete process.env.ADMIN_PASSCODE;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitplan-test-'));
    const { createFitPlanApp } = await import('../server');
    const appA = await createFitPlanApp({
      dataDir: tmpDir,
      disableExternalAi: true,
      tokenSecret: testSecret,
      trustProxy: false,
    });
    const appB = await createFitPlanApp({
      dataDir: tmpDir,
      disableExternalAi: true,
      tokenSecret: testSecret,
      trustProxy: 1,
    });
    serverA = http.createServer(appA.app);
    serverB = http.createServer(appB.app);
    await new Promise<void>((resolve) => serverA.listen(0, '127.0.0.1', () => resolve()));
    await new Promise<void>((resolve) => serverB.listen(0, '127.0.0.1', () => resolve()));
    baseUrlA = `http://127.0.0.1:${(serverA.address() as AddressInfo).port}`;
    baseUrlB = `http://127.0.0.1:${(serverB.address() as AddressInfo).port}`;
  });

  after(async () => {
    if (serverA) await new Promise<void>((resolve) => serverA.close(() => resolve()));
    if (serverB) await new Promise<void>((resolve) => serverB.close(() => resolve()));
    if (tmpDir && fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('fails safely in production when FITPLAN_TOKEN_SECRET is missing or too short', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.FITPLAN_TOKEN_SECRET;
    const prodTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fitplan-prod-check-'));
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.FITPLAN_TOKEN_SECRET;
      const { createFitPlanApp } = await import('../server');
      const prodApp = await createFitPlanApp({ dataDir: prodTmp, disableExternalAi: true });
      const prodServer = http.createServer(prodApp.app);
      await new Promise<void>((resolve) => prodServer.listen(0, '127.0.0.1', () => resolve()));
      const prodUrl = `http://127.0.0.1:${(prodServer.address() as AddressInfo).port}`;
      try {
        const payRes = await fetch(`${prodUrl}/api/payments/manual/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            planId: '3m',
            senderPhone: '0615001122',
            profileSnapshot: { dob: '1992-01-01', gender: 'rag', weightKg: 74, heightCm: 175, activityLevel: 'light', goal: 'dhimis' },
          }),
        });
        assert.equal(payRes.status, 500);
      } finally {
        await new Promise<void>((resolve) => prodServer.close(() => resolve()));
      }
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevSecret !== undefined) process.env.FITPLAN_TOKEN_SECRET = prevSecret;
      else delete process.env.FITPLAN_TOKEN_SECRET;
      fs.rmSync(prodTmp, { recursive: true, force: true });
    }
  });

  it('sets security headers and no-store caching headers on API responses', async () => {
    const res = await fetch(`${baseUrlA}/api/public/payment-config`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.ok(String(res.headers.get('cache-control') || '').includes('no-store'));
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(data.merchantName);
    assert.ok(data.plans?.['3m']);
    assert.equal(data.supportWhatsappNumber, '');
    assert.equal(data.supportWhatsappConfigured, false);
  });

  it('ignores spoofed X-Forwarded-For when trustProxy=false and persists admin lockout across two server instances', async () => {
    const setupRes = await fetch(`${baseUrlA}/api/admin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'StrongPass123!' }),
    });
    assert.equal(setupRes.status, 200);
    const setupJson = await setupRes.json();
    assert.ok(setupJson.token);
    adminToken = setupJson.token;

    // 5 failed attempts rotating spoofed X-Forwarded-For headers must still lock out on serverA (trustProxy: false)
    let lockedStatus = 0;
    for (let i = 0; i < 6; i++) {
      const failRes = await fetch(`${baseUrlA}/api/admin/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `198.51.100.${i + 1}`,
        },
        body: JSON.stringify({ passcode: 'wrong-pin-' + i }),
      });
      if (failRes.status === 429) {
        lockedStatus = failRes.status;
        break;
      }
      assert.equal(failRes.status, 401);
    }
    assert.equal(lockedStatus, 429);

    // ServerB (sharing the same SQLite DB) sees the SAME persistent lockout for 127.0.0.1
    const crossInstanceRes = await fetch(`${baseUrlB}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'StrongPass123!' }),
    });
    assert.equal(crossInstanceRes.status, 429);

    // ServerB with trustProxy=1 resolves a distinct forwarded hop IP and allows valid admin login
    const proxiedRes = await fetch(`${baseUrlB}/api/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.77',
      },
      body: JSON.stringify({ passcode: 'StrongPass123!' }),
    });
    assert.equal(proxiedRes.status, 200);
  });

  it('handles adult validation, payment idempotency recovery, fragment #t= QR, /exchange session, unlock lockout, and token rotation/revocation', async () => {
    // Under-18 manual payment rejection
    const minorPay = await fetch(`${baseUrlA}/api/payments/manual/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: '3m',
        senderPhone: '0615112233',
        customerName: 'Test Minor',
        profileSnapshot: { dob: '2012-01-15', gender: 'rag', weightKg: 60, heightCm: 168 },
      }),
    });
    assert.equal(minorPay.status, 400);
    const minorJson = await minorPay.json();
    assert.equal(minorJson.adultOnlyError, true);

    // Missing required fields in /api/generate-plan rejected cleanly
    const incompleteGen = await fetch(`${baseUrlA}/api/generate-plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dob: '1994-05-10',
        gender: 'dumar',
        // missing weight, height, activityLevel, goal
      }),
    });
    assert.equal(incompleteGen.status, 400);

    // Valid 18+ manual payment submission with idempotencyKey
    const idemKey = 'idk_test_' + crypto.randomBytes(12).toString('hex');
    const validPay = await fetch(`${baseUrlA}/api/payments/manual/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-idempotency-key': idemKey,
      },
      body: JSON.stringify({
        idempotencyKey: idemKey,
        planId: '3m',
        senderPhone: '0615998877',
        customerName: 'Aamina Cali',
        externalTxId: 'TX-MANUAL-001',
        profileSnapshot: {
          dob: '1995-03-10',
          gender: 'dumar',
          weightKg: 74,
          heightCm: 165,
          activityLevel: 'light',
          goal: 'dhimis',
          femaleStatus: 'none',
          barriers: ['knee_pain'],
        },
      }),
    });
    assert.equal(validPay.status, 200);
    const payJson = await validPay.json();
    assert.equal(payJson.pending, true);
    assert.equal(payJson.approved, false);
    assert.ok(payJson.referenceId.startsWith('MAN-3M-'));
    assert.ok(payJson.orderToken);
    assert.ok(!String(payJson.senderPhone).includes('0615998877'));

    // Authorized duplicate retry WITH matching idempotencyKey recovers original orderToken
    const dupAuth = await fetch(`${baseUrlA}/api/payments/manual/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-idempotency-key': idemKey,
      },
      body: JSON.stringify({
        idempotencyKey: idemKey,
        planId: '3m',
        senderPhone: '0615998877',
        profileSnapshot: { dob: '1995-03-10', gender: 'dumar', weightKg: 74, heightCm: 165 },
      }),
    });
    assert.equal(dupAuth.status, 200);
    const dupAuthJson = await dupAuth.json();
    assert.equal(dupAuthJson.duplicate, true);
    assert.equal(dupAuthJson.referenceId, payJson.referenceId);
    assert.equal(dupAuthJson.orderToken, payJson.orderToken);

    // Unauthorized duplicate retry WITHOUT idempotencyKey hides orderToken and sets requiresOrderRecovery
    const dupUnauth = await fetch(`${baseUrlA}/api/payments/manual/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: '3m',
        senderPhone: '0615998877',
        profileSnapshot: { dob: '1995-03-10', gender: 'dumar', weightKg: 74, heightCm: 165 },
      }),
    });
    assert.equal(dupUnauth.status, 200);
    const dupUnauthJson = await dupUnauth.json();
    assert.equal(dupUnauthJson.duplicate, true);
    assert.equal(dupUnauthJson.orderToken, undefined);
    assert.equal(dupUnauthJson.requiresOrderRecovery, true);

    // Order recovery succeeds with full referenceId + full senderPhone
    const recoverRes = await fetch(`${baseUrlA}/api/payments/recover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ referenceId: payJson.referenceId, senderPhone: '0615998877' }),
    });
    assert.equal(recoverRes.status, 200);
    const recoverJson = await recoverRes.json();
    assert.equal(recoverJson.orderToken, payJson.orderToken);

    // Reusing externalTxId on a different order returns 409 Conflict
    const txReuse = await fetch(`${baseUrlA}/api/payments/manual/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: '1m',
        senderPhone: '0615445566',
        externalTxId: 'TX-MANUAL-001',
        profileSnapshot: { dob: '1995-03-10', gender: 'dumar', weightKg: 74, heightCm: 165 },
      }),
    });
    assert.equal(txReuse.status, 409);

    // Admin approves order
    const approveRes = await fetch(`${baseUrlA}/api/admin/orders/${payJson.referenceId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(approveRes.status, 200);

    // Unauthorized status check omits pass & senderPhone
    const unauthStatus = await fetch(`${baseUrlA}/api/payments/status/${payJson.referenceId}`);
    assert.equal(unauthStatus.status, 200);
    const unauthJson = await unauthStatus.json();
    assert.equal(unauthJson.requiresOrderToken, true);
    assert.equal(unauthJson.pass, undefined);
    assert.equal(unauthJson.senderPhone, undefined);

    // Authorized status returns pass with #t= fragment QR checkinUrl (never ?t=)
    const authStatus = await fetch(
      `${baseUrlA}/api/payments/status/${payJson.referenceId}`,
      { headers: { 'x-order-token': payJson.orderToken } },
    );
    assert.equal(authStatus.status, 200);
    const authJson = await authStatus.json();
    assert.equal(authJson.approved, true);
    const passCode = authJson.pass.passCode as string;
    const passToken = authJson.pass.passToken as string;
    assert.ok(passCode.startsWith('FP-'));
    assert.ok(authJson.pass.checkinUrl.includes('#t='));
    assert.ok(!authJson.pass.checkinUrl.includes('?t='));

    // Public check-in hides profile/history
    const publicCheckin = await fetch(`${baseUrlA}/api/checkin/${passCode}`);
    assert.equal(publicCheckin.status, 200);
    const publicCheckinJson = await publicCheckin.json();
    assert.equal(publicCheckinJson.requiresToken, true);
    assert.equal(publicCheckinJson.profile, undefined);
    assert.equal(publicCheckinJson.history, undefined);

    // Exchange fragment bootstrap token for revocable ps_ sessionToken + HttpOnly cookie
    const exRes = await fetch(`${baseUrlA}/api/checkin/${passCode}/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': passToken },
      body: JSON.stringify({ passToken }),
    });
    assert.equal(exRes.status, 200);
    const exJson = await exRes.json();
    assert.ok(exJson.sessionToken.startsWith('ps_'));
    const sessionToken = exJson.sessionToken as string;
    assert.ok(String(exRes.headers.get('set-cookie') || '').toLowerCase().includes('httponly'));

    // Session token works for sync-progress (merges safely) and checkin read
    const sync1 = await fetch(`${baseUrlA}/api/passes/sync-progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
      body: JSON.stringify({
        passCode,
        progress: { '1': { breakfast: true, lunch: false, waterGlasses: 6, exerciseDone: [true, false] } },
      }),
    });
    assert.equal(sync1.status, 200);

    const sync2 = await fetch(`${baseUrlA}/api/passes/sync-progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
      body: JSON.stringify({
        passCode,
        progress: { '1': { breakfast: false, lunch: true, waterGlasses: 4, exerciseDone: [false, true] } },
      }),
    });
    assert.equal(sync2.status, 200);

    const fullCheckin = await fetch(`${baseUrlA}/api/checkin/${passCode}`, {
      headers: { 'x-pass-token': sessionToken },
    });
    assert.equal(fullCheckin.status, 200);
    const fullJson = await fullCheckin.json();
    assert.equal(fullJson.requiresToken, false);
    assert.equal(fullJson.progress['1'].breakfast, true);
    assert.equal(fullJson.progress['1'].lunch, true);
    assert.equal(fullJson.progress['1'].waterGlasses, 6);
    assert.deepEqual(fullJson.progress['1'].exerciseDone, [true, true]);

    // Legacy bare orderReferenceId WITHOUT token cannot attach profile
    const bareAttach = await fetch(`${baseUrlA}/api/passes/attach-profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passCode, referenceId: payJson.referenceId, profileSnapshot: { weightKg: 80 } }),
    });
    assert.equal(bareAttach.status, 401);

    // 4-digit phone suffix unlock is REJECTED (403)
    const shortUnlock = await fetch(`${baseUrlA}/api/checkin/${passCode}/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proof: '8877' }),
    });
    assert.equal(shortUnlock.status, 403);

    // Full phone unlock works and returns a ps_ sessionToken
    const fullUnlock = await fetch(`${baseUrlA}/api/checkin/${passCode}/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proof: '0615998877' }),
    });
    assert.equal(fullUnlock.status, 200);
    const fullUnlockJson = await fullUnlock.json();
    assert.ok(fullUnlockJson.sessionToken.startsWith('ps_'));

    // Deterministic recalibration succeeds with clinicalWarnings
    const recalRes = await fetch(`${baseUrlA}/api/checkin/${passCode}/recalibrate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
      body: JSON.stringify({
        currentWeightKg: 72,
        adherenceLevel: 'medium',
        mainStruggle: 'energy_low',
        energySleep: 'moderate',
      }),
    });
    assert.equal(recalRes.status, 200);
    const recalJson = await recalRes.json();
    assert.equal(recalJson.success, true);
    assert.ok(recalJson.recalibration.diagnosis.updatedMetrics.targetCalories >= 1250);
    assert.ok(Array.isArray(recalJson.recalibration.diagnosis.clinicalWarnings));

    // Admin rotate-token invalidates BOTH old bootstrap token and old ps_ session token
    const rotateRes = await fetch(`${baseUrlA}/api/admin/passes/${passCode}/rotate-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(rotateRes.status, 200);
    const rotateJson = await rotateRes.json();
    assert.ok(rotateJson.passToken && rotateJson.passToken !== passToken);

    const oldSessionAfterRotate = await fetch(`${baseUrlA}/api/checkin/${passCode}`, {
      headers: { 'x-pass-token': sessionToken },
    });
    assert.equal((await oldSessionAfterRotate.json()).requiresToken, true);

    const newTokenWorks = await fetch(`${baseUrlA}/api/checkin/${passCode}`, {
      headers: { 'x-pass-token': rotateJson.passToken },
    });
    assert.equal((await newTokenWorks.json()).requiresToken, false);

    // Admin revoke-token blocks even the rotated token
    const revokeRes = await fetch(`${baseUrlA}/api/admin/passes/${passCode}/revoke-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(revokeRes.status, 200);
    const revokedCheck = await fetch(`${baseUrlA}/api/checkin/${passCode}`, {
      headers: { 'x-pass-token': rotateJson.passToken },
    });
    assert.equal((await revokedCheck.json()).requiresToken, true);

    // Per-pass persistent unlock lockout triggers 429 after repeated wrong proofs (even across rotating spoofed IPs)
    let passLocked = 0;
    for (let i = 0; i < 6; i++) {
      const bad = await fetch(`${baseUrlA}/api/checkin/${passCode}/unlock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `192.0.2.${i + 10}`,
        },
        body: JSON.stringify({ proof: `wrong-proof-${i}` }),
      });
      if (bad.status === 429) {
        passLocked = bad.status;
        break;
      }
      assert.equal(bad.status, 403);
    }
    assert.equal(passLocked, 429);
  });

  it('supports Flow B QR check-in drafts (max 3 regens, approve increments once, preserves expiry), safety stop, workout logs, Customer 360, and service requests', async () => {
    // Invalid short WhatsApp number is rejected (400)
    const badWa = await fetch(`${baseUrlB}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        'X-Forwarded-For': '203.0.113.88',
      },
      body: JSON.stringify({
        receiverNumber: '0615000000',
        merchantName: 'FitPlan Somalia',
        supportWhatsappNumber: '123',
      }),
    });
    assert.equal(badWa.status, 400);

    // Admin updates WhatsApp support number -> validate save & clear
    const saveWa = await fetch(`${baseUrlB}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        'X-Forwarded-For': '203.0.113.88',
      },
      body: JSON.stringify({
        receiverNumber: '0615000000',
        merchantName: 'FitPlan Somalia',
        supportWhatsappNumber: '+252 61 000 1234',
      }),
    });
    assert.equal(saveWa.status, 200);
    const saveWaJson = await saveWa.json();
    assert.equal(saveWaJson.settings.supportWhatsappNumber, '252610001234');
    assert.equal(saveWaJson.settings.supportWhatsappConfigured, true);

    const cfgAfterSave = await (await fetch(`${baseUrlA}/api/public/payment-config`)).json();
    assert.equal(cfgAfterSave.supportWhatsappConfigured, true);
    assert.equal(cfgAfterSave.supportWhatsappNumber, '252610001234');

    // Clear WhatsApp number back to unconfigured default
    const clearWa = await fetch(`${baseUrlB}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        'X-Forwarded-For': '203.0.113.88',
      },
      body: JSON.stringify({
        receiverNumber: '0615000000',
        merchantName: 'FitPlan Somalia',
        supportWhatsappNumber: '',
      }),
    });
    assert.equal(clearWa.status, 200);
    const cfgAfterClear = await (await fetch(`${baseUrlA}/api/public/payment-config`)).json();
    assert.equal(cfgAfterClear.supportWhatsappConfigured, false);
    assert.equal(cfgAfterClear.supportWhatsappNumber, '');

    // Submit & approve a fresh adult order for Flow B tests
    const payRes = await fetch(`${baseUrlA}/api/payments/manual/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: '3m',
        senderPhone: '0615778899',
        customerName: 'Hodan Warsame',
        externalTxId: 'TX-FLOWB-001',
        profileSnapshot: {
          dob: '1993-07-20',
          gender: 'dumar',
          weightKg: 70,
          heightCm: 162,
          activityLevel: 'moderate',
          goal: 'dhimis',
          femaleStatus: 'none',
          barriers: [],
        },
      }),
    });
    assert.equal(payRes.status, 200);
    const payJson = await payRes.json();

    const appRes = await fetch(`${baseUrlA}/api/admin/orders/${payJson.referenceId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(appRes.status, 200);

    const statusJson = await (
      await fetch(`${baseUrlA}/api/payments/status/${payJson.referenceId}`, {
        headers: { 'x-order-token': payJson.orderToken },
      })
    ).json();
    const passCode = statusJson.pass.passCode as string;
    const passToken = statusJson.pass.passToken as string;
    const originalExpiresAt = statusJson.pass.expiresAt as string;

    const exJson = await (
      await fetch(`${baseUrlA}/api/checkin/${passCode}/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-pass-token': passToken },
        body: JSON.stringify({ passToken }),
      })
    ).json();
    const sessionToken = exJson.sessionToken as string;

    // Customer GET /api/checkin/:code omits archived history and exposes activePlan/activeDraft & support flags
    const initialCheckin = await (
      await fetch(`${baseUrlA}/api/checkin/${passCode}`, {
        headers: { 'x-pass-token': sessionToken },
      })
    ).json();
    assert.equal(initialCheckin.history, undefined);
    assert.equal(initialCheckin.supportWhatsappConfigured, false);
    assert.equal(initialCheckin.supportWhatsappNumber, '');
    assert.equal(initialCheckin.pass.recalibrationsUsed, 0);

    // 1. Draft creation does NOT increment recalibrations_used
    const draftRes = await fetch(`${baseUrlA}/api/checkin/${passCode}/draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
      body: JSON.stringify({
        currentWeightKg: 68.5,
        adherenceLevel: 'medium',
        mainStruggle: 'portion_control',
        energySleep: 'good',
        waterIntake: 'medium',
      }),
    });
    assert.equal(draftRes.status, 200);
    const draftJson = await draftRes.json();
    assert.equal(draftJson.needsReview, false);
    assert.equal(draftJson.draft.status, 'DRAFT');
    assert.equal(draftJson.draft.regenCount, 0);
    assert.equal(draftJson.draft.maxRegens, 3);

    // 2. Regenerate allowed exactly 3 times; invalid reason rejected; 4th returns 429 supportRequired
    const badReason = await fetch(`${baseUrlA}/api/checkin/${passCode}/draft/regenerate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
      body: JSON.stringify({ reason: 'not_a_valid_reason' }),
    });
    assert.equal(badReason.status, 400);

    for (let i = 1; i <= 3; i++) {
      const r = await fetch(`${baseUrlA}/api/checkin/${passCode}/draft/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
        body: JSON.stringify({ reason: 'unsuitable_food', notes: `Attempt ${i}` }),
      });
      assert.equal(r.status, 200);
      const rj = await r.json();
      assert.equal(rj.draft.regenCount, i);
    }
    const fourth = await fetch(`${baseUrlA}/api/checkin/${passCode}/draft/regenerate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
      body: JSON.stringify({ reason: 'portion_size' }),
    });
    assert.equal(fourth.status, 429);
    assert.equal((await fourth.json()).supportRequired, true);

    // Still ZERO recalibrations used before explicit approval
    const preApprove = await (
      await fetch(`${baseUrlA}/api/checkin/${passCode}`, {
        headers: { 'x-pass-token': sessionToken },
      })
    ).json();
    assert.equal(preApprove.pass.recalibrationsUsed, 0);

    // 3. Approve draft increments recalibrations_used by EXACTLY 1 and preserves expiresAt
    const approveDraft = await fetch(`${baseUrlA}/api/checkin/${passCode}/draft/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
    });
    assert.equal(approveDraft.status, 200);
    const approveDraftJson = await approveDraft.json();
    assert.equal(approveDraftJson.success, true);
    assert.equal(approveDraftJson.pass.recalibrationsUsed, 1);
    assert.equal(approveDraftJson.pass.expiresAt, originalExpiresAt);

    // Re-approving the already-approved draft fails cleanly
    const reApprove = await fetch(`${baseUrlA}/api/checkin/${passCode}/draft/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
    });
    assert.ok(reApprove.status >= 400);

    // 4. Severe symptoms / safety gate stops auto-generation and marks NEEDS_REVIEW
    const safetyDraft = await fetch(`${baseUrlA}/api/checkin/${passCode}/draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
      body: JSON.stringify({
        currentWeightKg: 68,
        adherenceLevel: 'medium',
        mainStruggle: 'energy_low',
        energySleep: 'poor',
        severeSymptoms: true,
        medicalChanges: ['chest pain'],
      }),
    });
    assert.equal(safetyDraft.status, 200);
    const safetyJson = await safetyDraft.json();
    assert.equal(safetyJson.needsReview, true);
    assert.equal(safetyJson.draft.status, 'NEEDS_REVIEW');

    // 5. Support request creates NEW row and returns whatsappUrl: null while unconfigured
    const supportRes = await fetch(`${baseUrlA}/api/checkin/${passCode}/support-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
      body: JSON.stringify({ reason: 'U baahan dib-u-eegis badbaado', launchWhatsapp: true }),
    });
    assert.equal(supportRes.status, 200);
    const supportJson = await supportRes.json();
    assert.equal(supportJson.whatsappUrl, null);
    assert.equal(supportJson.whatsappConfigured, false);
    assert.ok(supportJson.requestId);

    // 6. Workout logs POST + GET
    const wlPost = await fetch(`${baseUrlA}/api/passes/workout-logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': sessionToken },
      body: JSON.stringify({
        passCode,
        dayNum: 1,
        sessionName: 'Jirka Sare',
        exerciseName: 'Wall Pushup',
        status: 'completed',
        durationSec: 180,
        setsDone: 3,
        repsDone: '10',
        weightKg: 0,
        difficulty: 'moderate',
        notes: 'Si fiican u dhammaaday',
      }),
    });
    assert.equal(wlPost.status, 200);

    const wlGet = await (
      await fetch(`${baseUrlA}/api/passes/workout-logs/${passCode}`, {
        headers: { 'x-pass-token': sessionToken },
      })
    ).json();
    assert.equal(wlGet.success, true);
    assert.equal(wlGet.logs.length, 1);
    assert.equal(wlGet.logs[0].exercise_name, 'Wall Pushup');

    // 7. Admin Customer 360 exposes history & logs with ZERO QR/pass tokens
    const c360Res = await fetch(`${baseUrlA}/api/admin/customers/${passCode}/360`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(c360Res.status, 200);
    const c360Raw = await c360Res.text();
    assert.ok(!c360Raw.includes(passToken), 'Customer 360 must never expose passToken');
    assert.ok(!c360Raw.includes(sessionToken), 'Customer 360 must never expose sessionToken');
    const c360 = JSON.parse(c360Raw).customer360;
    assert.equal(c360.subscription.passCode, passCode);
    assert.ok(c360.planVersions.length >= 1);
    assert.ok(c360.workoutLogs.length === 1);
    assert.ok(c360.serviceRequests.length === 1);

    // 8. Admin service requests workflow NEW -> IN_PROGRESS -> RESOLVED sets resolved_at
    const srList = await (
      await fetch(`${baseUrlA}/api/admin/service-requests?status=NEW`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).json();
    assert.ok(srList.requests.some((r: any) => r.id === supportJson.requestId));

    const patchInProg = await (
      await fetch(`${baseUrlA}/api/admin/service-requests/${supportJson.requestId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'IN_PROGRESS', assignedAdmin: 'Admin1', internalNotes: 'Waa la baarayaa' }),
      })
    ).json();
    assert.equal(patchInProg.request.status, 'IN_PROGRESS');
    assert.equal(patchInProg.request.resolved_at, '');

    const patchResolved = await (
      await fetch(`${baseUrlA}/api/admin/service-requests/${supportJson.requestId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'RESOLVED', resolutionNotes: 'La xalliyay' }),
      })
    ).json();
    assert.equal(patchResolved.request.status, 'RESOLVED');
    assert.ok(patchResolved.request.resolved_at);
  });
});

// ---------------------------------------------------------------------------
// 5. UNIT TESTS: DOMAIN LAYER (PHASES 2-6)
// ---------------------------------------------------------------------------

describe('FitPlan Domain Layer: Goals, Female Pathways, Safety Gate, Somali Foods & WhatsApp', () => {
  it('exposes 5 activity levels and 4 nutrition goals', () => {
    assert.equal(Object.keys(ACTIVITY_MULTIPLIERS_5).length, 5);
    assert.equal(NUTRITION_GOAL_OPTIONS.length, 4);
    assert.equal(normalizeActivityLevel5('extra_active'), 'extra_active');
    assert.equal(normalizeActivityLevel5('invalid'), null);
    assert.equal(normalizeNutritionGoal('muscle_gain'), 'muscle_gain');
    assert.equal(normalizeNutritionGoal('bad_goal'), null);
  });

  it('validates female pathways and forbids target weight during pregnancy', () => {
    const pregWithTarget = validateFemalePathwayProfile(
      'dumar',
      { pathway: 'pregnant', trimester: '4-6' },
      62,
    );
    assert.equal(pregWithTarget.valid, false);
    assert.equal(pregWithTarget.allowTargetWeight, false);

    const pregNoTarget = validateFemalePathwayProfile(
      'dumar',
      { pathway: 'pregnant', trimester: '4-6' },
      null,
    );
    assert.equal(pregNoTarget.valid, true);
    assert.equal(pregNoTarget.allowTargetWeight, false);

    const bf = validateFemalePathwayProfile('dumar', {
      pathway: 'breastfeeding',
      childAgeBand: '0-6',
      birthType: 'csection',
    });
    assert.equal(bf.valid, true);
    assert.equal(bf.allowTargetWeight, false);

    const ppLate = validateFemalePathwayProfile('dumar', {
      pathway: 'postpartum_not_breastfeeding',
      monthsSinceBirth: 8,
      birthType: 'vaginal',
    });
    assert.equal(ppLate.valid, true);
    assert.equal(ppLate.allowTargetWeight, true);
  });

  it('stops automatic generation in evaluateHealthSafetyGate on severe symptoms or high-risk conditions', () => {
    assert.equal(evaluateHealthSafetyGate({ severeSymptoms: true }).stopAutomaticGeneration, true);
    assert.equal(evaluateHealthSafetyGate({ medicalConditions: ['heart disease'] }).stopAutomaticGeneration, true);
    assert.equal(evaluateHealthSafetyGate({ femalePathway: { pathway: 'pregnant', trimester: '1-3' } }).requiresReview, true);
    assert.equal(evaluateHealthSafetyGate({}).stopAutomaticGeneration, false);
  });

  it('fixes Somali food mappings (qamadi_camel & potato_chicken) and enforces allergy vs intolerance safety', () => {
    assert.ok(EXPANDED_SOMALI_FOODS.qamadi_bulgur_cooked);
    assert.ok(EXPANDED_SOMALI_FOODS.hilib_geel_cooked);
    assert.ok(EXPANDED_SOMALI_FOODS.baradho_karsan_cooked);

    const qamadiCamel = DOMAIN_RECIPES.qamadi_camel;
    assert.ok(qamadiCamel);
    assert.ok(qamadiCamel.ingredients.some((i) => i.foodId === 'qamadi_bulgur_cooked'));
    assert.ok(!qamadiCamel.ingredients.some((i) => i.foodId === 'cambuulo_cooked'));
    assert.ok(qamadiCamel.ingredients.some((i) => i.foodId === 'hilib_geel_cooked'));

    const potatoChicken = DOMAIN_RECIPES.potato_chicken;
    assert.ok(potatoChicken);
    assert.ok(potatoChicken.ingredients.some((i) => i.foodId === 'baradho_karsan_cooked'));
    assert.ok(potatoChicken.ingredients.some((i) => i.foodId === 'digaag_skinless_cooked'));

    const allergyCheck = filterMealsForSafety(Object.keys(DOMAIN_RECIPES), {
      selectionMode: 'my_food_choice',
      allergies: ['fish'],
      intolerances: [],
    });
    assert.ok(allergyCheck.excluded.some((e) => e.kind === 'allergy'));

    const intolAuto = filterMealsForSafety(Object.keys(DOMAIN_RECIPES), {
      selectionMode: 'automatic',
      allergies: [],
      intolerances: ['lactose'],
    });
    const intolChoice = filterMealsForSafety(Object.keys(DOMAIN_RECIPES), {
      selectionMode: 'my_food_choice',
      allergies: [],
      intolerances: ['lactose'],
    });
    assert.ok(intolAuto.excluded.some((e) => e.kind === 'intolerance'));
    assert.ok(intolChoice.warnings.length > 0);
  });

  it('distributes meals for 2-6 occasions and includes active_recovery on 7-day workout split', () => {
    for (const freq of [2, 3, 4, 5, 6] as const) {
      const slots = distributeMealsByFrequency(2000, freq);
      assert.equal(slots.length, freq);
      const pctSum = slots.reduce((s, x) => s + x.sharePct, 0);
      assert.equal(pctSum, 100);
    }
    const split7 = generateSafeWorkoutPlan({
      goal: 'general_fitness',
      level: 'beginner',
      equipment: 'none',
      location: 'home',
      durationMinutes: 30,
      weeklyFrequency: 7,
      preferredTime: 'morning',
    });
    assert.equal(split7.length, 7);
    assert.ok(split7.some((d) => d.sessionType === 'active_recovery'));
  });

  it('returns null WhatsApp URL when unconfigured and redacts token-like substrings', () => {
    assert.equal(sanitizeWhatsappNumber(''), '');
    assert.equal(sanitizeWhatsappNumber('123'), '');
    assert.equal(isWhatsappSupportConfigured(''), false);
    assert.equal(
      buildSafeWhatsAppSupportUrl('', { customerName: 'Test', safeReferenceId: 'FP-123' }),
      null,
    );
    const url = buildSafeWhatsAppSupportUrl('+252 61 234 5678', {
      customerName: 'Aamina',
      safeReferenceId: 'ps_superSecretToken123',
      reason: 'Dib u eegis',
      remainingDays: 20,
    });
    assert.ok(url && url.startsWith('https://wa.me/252612345678?text='));
    assert.ok(!url.includes('ps_superSecretToken123'));
  });
});

// ---------------------------------------------------------------------------
// 6. UNIT TESTS: 3D EXERCISE ASSET MANIFEST, VALIDATION & FALLBACK CONTRACT
// ---------------------------------------------------------------------------

describe('3D Exercise Asset Registry, 24-Pose Manifest & Strict Validation', () => {
  const expectedPoseKeys = [
    'pushup',
    'chestpress',
    'shoulderpress',
    'dip',
    'pulldown',
    'row',
    'curl',
    'lateral',
    'squat',
    'legpress',
    'lunge',
    'hinge',
    'calfraise',
    'plank',
    'bridge',
    'birddog',
    'deadbug',
    'sidelying',
    'bike',
    'walk',
    'stretch',
    'breathing',
    'catcow',
    'twist',
  ];

  const validBaseLicense = {
    source: 'Test Studio Contract #001',
    licenseType: 'Commercial Exclusive',
    ownerOrCreator: 'FitPlan Test Suite',
    commercialUseAllowed: true,
    attributionRequired: false,
    verifiedDate: '2026-12-19',
  };

  it('preserves all 24 pose keys, generates 48 slots, and keeps production registry honestly empty', () => {
    assert.deepEqual(ALL_EXERCISE_POSE_KEYS, expectedPoseKeys);
    assert.equal(Object.keys(EXTERNAL_3D_ASSET_REGISTRY).length, 0);

    const manifest = buildComplete24ExerciseManifest();
    assert.equal(manifest.totalPoseKeys, 24);
    assert.equal(manifest.totalSlots, 48);
    assert.equal(manifest.readyCount, 0);
    assert.equal(manifest.pendingCount, 48);
    assert.equal(manifest.maleReadyCount, 0);
    assert.equal(manifest.femaleReadyCount, 0);

    for (const entry of manifest.entries) {
      assert.equal(entry.assetStatus, 'pending_external_asset');
      assert.equal(entry.mediaType, 'placeholder_2frame_jpg');
      assert.equal(entry.validationStatus, 'missing');
      assert.equal(entry.silent, true);
      assert.equal(entry.noNarration, true);
      assert.equal(entry.noEmbeddedText, true);
      assert.equal(entry.muscleOverlayMode, 'clothing_red_highlight');
      assert.ok(entry.targetMuscleGroups.length > 0);
      assert.ok(entry.primaryAssetUrl.endsWith('.jpg'));
      assert.ok(entry.secondaryAssetUrl && entry.secondaryAssetUrl.endsWith('.jpg'));
      if (entry.trainerType === 'female_hijab_modest') {
        assert.deepEqual(entry.femaleModestySpec, FEMALE_MODESTY_STANDARD);
      } else {
        assert.deepEqual(entry.maleModestySpec, MALE_MODESTY_STANDARD);
      }
    }
  });

  it('rejects unverified, unsupported, static-image, unlicensed, or incomplete 3D/video entries', () => {
    const baseValid: External3DAssetEntry = {
      poseKey: 'squat',
      trainerType: 'female_hijab_modest',
      mediaType: 'glb',
      url: '/assets/3d/female_hijab_modest/squat.glb',
      animationClipName: 'squat_loop',
      assetVersion: '1.0.0',
      targetMuscleGroups: ['quads', 'glutes', 'legs'],
      validationStatus: 'validated',
      clothingRedHighlightVerified: true,
      license: validBaseLicense,
    };

    assert.equal(validateExternalAssetEntry(undefined).isReady, false);
    assert.equal(validateExternalAssetEntry({ ...baseValid, url: '' }).isReady, false);
    assert.equal(validateExternalAssetEntry({ ...baseValid, url: '/assets/exercises/squat.jpg' }).isReady, false);
    assert.equal(
      validateExternalAssetEntry({ ...baseValid, mediaType: 'obj' as any }).isReady,
      false,
    );
    assert.equal(validateExternalAssetEntry({ ...baseValid, validationStatus: 'unverified' }).isReady, false);
    assert.equal(validateExternalAssetEntry({ ...baseValid, validationStatus: 'pending_review' }).isReady, false);
    assert.equal(validateExternalAssetEntry({ ...baseValid, validationStatus: 'rejected' }).isReady, false);
    assert.equal(validateExternalAssetEntry({ ...baseValid, assetVersion: '' }).isReady, false);
    assert.equal(validateExternalAssetEntry({ ...baseValid, targetMuscleGroups: [] }).isReady, false);
    assert.equal(validateExternalAssetEntry({ ...baseValid, animationClipName: '' }).isReady, false);
    assert.equal(validateExternalAssetEntry({ ...baseValid, clothingRedHighlightVerified: false }).isReady, false);
    assert.equal(
      validateExternalAssetEntry({
        ...baseValid,
        license: { ...validBaseLicense, commercialUseAllowed: false },
      }).isReady,
      false,
    );
    assert.equal(
      validateExternalAssetEntry({
        ...baseValid,
        license: { ...validBaseLicense, ownerOrCreator: '' },
      }).isReady,
      false,
    );

    // Ensure an invalid entry placed in a test registry falls back to placeholder_2frame_jpg
    const badRegistry: ExternalAssetRegistryMap = {
      'squat:female_hijab_modest': { ...baseValid, validationStatus: 'pending_review' },
    };
    const fallbackSpec = getExerciseAssetManifest('squat', 'dumar', badRegistry);
    assert.equal(fallbackSpec.assetStatus, 'pending_external_asset');
    assert.equal(fallbackSpec.mediaType, 'placeholder_2frame_jpg');
    assert.ok(fallbackSpec.validationIssues.length > 0);
  });

  it('marks valid GLB/GLTF/FBX/MP4/WebM entries ready via injected test registry without altering production registry', () => {
    const testRegistry: ExternalAssetRegistryMap = {
      'squat:male_modest': {
        poseKey: 'squat',
        trainerType: 'male_modest',
        mediaType: 'glb',
        url: '/assets/3d/male_modest/squat.glb',
        animationClipName: 'squat_loop',
        assetVersion: '1.0.0',
        targetMuscleGroups: ['quads', 'glutes'],
        validationStatus: 'validated',
        clothingRedHighlightVerified: true,
        rigStandard: 'fitplan-humanoid-v1',
        license: validBaseLicense,
      },
      'squat:female_hijab_modest': {
        poseKey: 'squat',
        trainerType: 'female_hijab_modest',
        mediaType: 'gltf',
        url: '/assets/3d/female_hijab_modest/squat.gltf',
        animationClipName: 'squat_loop',
        assetVersion: '1.0.0',
        targetMuscleGroups: ['quads', 'glutes'],
        validationStatus: 'validated',
        clothingRedHighlightVerified: true,
        license: validBaseLicense,
      },
      'pushup:male_modest': {
        poseKey: 'pushup',
        trainerType: 'male_modest',
        mediaType: 'fbx',
        url: '/assets/3d/male_modest/pushup.fbx',
        animationClipName: 'pushup_loop',
        assetVersion: '1.0.0',
        targetMuscleGroups: ['chest', 'arms'],
        validationStatus: 'validated',
        clothingRedHighlightVerified: true,
        license: validBaseLicense,
      },
      'walk:female_hijab_modest': {
        poseKey: 'walk',
        trainerType: 'female_hijab_modest',
        mediaType: 'video_mp4',
        url: '/assets/3d/female_hijab_modest/walk.mp4',
        assetVersion: '1.0.0',
        targetMuscleGroups: ['legs', 'calves'],
        validationStatus: 'validated',
        license: validBaseLicense,
      },
      'bike:male_modest': {
        poseKey: 'bike',
        trainerType: 'male_modest',
        mediaType: 'video_webm',
        url: '/assets/3d/male_modest/bike.webm',
        assetVersion: '1.0.0',
        targetMuscleGroups: ['quads', 'calves'],
        validationStatus: 'validated',
        license: validBaseLicense,
      },
    };

    const maleSquat = getExerciseAssetManifest('squat', 'rag', testRegistry);
    assert.equal(maleSquat.assetStatus, 'ready');
    assert.equal(maleSquat.mediaType, 'glb');
    assert.deepEqual(maleSquat.maleModestySpec, MALE_MODESTY_STANDARD);

    const femaleSquat = getExerciseAssetManifest('squat', 'dumar', testRegistry);
    assert.equal(femaleSquat.assetStatus, 'ready');
    assert.equal(femaleSquat.mediaType, 'gltf');
    assert.deepEqual(femaleSquat.femaleModestySpec, FEMALE_MODESTY_STANDARD);

    const malePushup = getExerciseAssetManifest('pushup', 'rag', testRegistry);
    assert.equal(malePushup.assetStatus, 'ready');
    assert.equal(malePushup.mediaType, 'fbx');

    const femaleWalk = getExerciseAssetManifest('walk', 'dumar', testRegistry);
    assert.equal(femaleWalk.assetStatus, 'ready');
    assert.equal(femaleWalk.mediaType, 'video_mp4');

    const maleBike = getExerciseAssetManifest('bike', 'rag', testRegistry);
    assert.equal(maleBike.assetStatus, 'ready');
    assert.equal(maleBike.mediaType, 'video_webm');

    const summary = buildComplete24ExerciseManifest(testRegistry);
    assert.equal(summary.readyCount, 5);
    assert.equal(summary.pendingCount, 43);
    assert.equal(summary.maleReadyCount, 3);
    assert.equal(summary.femaleReadyCount, 2);

    // Production registry remains untouched and empty
    assert.equal(Object.keys(EXTERNAL_3D_ASSET_REGISTRY).length, 0);
  });
});

// ---------------------------------------------------------------------------
// 7. UNIT TESTS: NUTRITION METADATA, DATA-QUALITY LABELS & BACKWARD COMPAT
// ---------------------------------------------------------------------------

describe('Nutrition Source Metadata, Data-Quality Labels & Legacy ID Backward Compatibility', () => {
  it('ensures every food record has sourceRefId, dataSource, uncertaintyNote, and valid dataQualityStatus', () => {
    for (const item of Object.values(SOMALI_FOOD_COMPOSITION)) {
      assert.ok(item.dataSource && item.dataSource.trim().length > 0, `Missing dataSource for ${item.id}`);
      assert.ok(item.sourceRefId && item.sourceRefId.trim().length > 0, `Missing sourceRefId for ${item.id}`);
      assert.ok(item.uncertaintyNote && item.uncertaintyNote.trim().length > 0, `Missing uncertaintyNote for ${item.id}`);
    }

    const validStatuses = new Set(['reference', 'estimated', 'provisional']);
    for (const item of Object.values(EXPANDED_SOMALI_FOODS)) {
      assert.ok(validStatuses.has(item.dataQualityStatus), `Invalid dataQualityStatus for ${item.id}`);
      assert.ok(item.sourceRefId && item.sourceRefId.trim().length > 0, `Missing sourceRefId for ${item.id}`);
    }

    // Confirm estimated/provisional Somali foods are NOT falsely tagged as reference
    assert.equal(EXPANDED_SOMALI_FOODS.hilib_geel_cooked.dataQualityStatus, 'estimated');
    assert.equal(EXPANDED_SOMALI_FOODS.beer_ari_cooked.dataQualityStatus, 'provisional');
    assert.equal(EXPANDED_SOMALI_FOODS.beer_geel_cooked.dataQualityStatus, 'provisional');
    assert.equal(EXPANDED_SOMALI_FOODS.muufo_cooked.dataQualityStatus, 'provisional');
    assert.equal(EXPANDED_SOMALI_FOODS.sabaayad_cooked.dataQualityStatus, 'provisional');
    assert.equal(EXPANDED_SOMALI_FOODS.cambuulo_cooked.dataQualityStatus, 'estimated');
    assert.equal(EXPANDED_SOMALI_FOODS.suugo_tomato_onion_cooked.dataQualityStatus, 'estimated');
  });

  it('keeps all legacy food aliases and recipe IDs intact for old customer plans', () => {
    const legacyFoodIds = [
      'rooti',
      'fuul',
      'digir',
      'bariis',
      'baasto',
      'hilib_ari',
      'hilib_lo',
      'hilib',
      'digaag',
      'kalluun',
      'ukun',
      'caano',
      'boorash',
      'khudaar',
      'miro',
      'saliid',
      'suugo',
    ];
    for (const id of legacyFoodIds) {
      assert.ok(SOMALI_FOOD_COMPOSITION[id], `Legacy food ID missing: ${id}`);
    }

    const legacyMealRecipes = [
      'canjeero_whole_wheat_ukun',
      'canjeero_white_wheat_ukun',
      'canjeero_mixed_wheat_ukun',
      'fuul_rooti',
      'boorash_caano',
      'bariis_digaag',
      'baasto_hilib_lo',
      'hilib_ari_bariis',
      'cambuulo_digir',
      'misir_rooti',
      'kalluun_digir',
      'casho_digir_miro',
    ];
    for (const id of legacyMealRecipes) {
      assert.ok(MEAL_RECIPES[id], `Legacy MEAL_RECIPES ID missing: ${id}`);
      assert.equal(MEAL_RECIPES[id].cookedYieldMeasured, false);
    }

    for (const [id, rec] of Object.entries(DOMAIN_RECIPES)) {
      assert.equal(rec.cookedWeightMeasured, false, `DOMAIN_RECIPES.${id} should be unmeasured`);
      for (const ing of rec.ingredients) {
        assert.ok(EXPANDED_SOMALI_FOODS[ing.foodId], `Unknown ingredient ${ing.foodId} in ${id}`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 7. EXPANDED SOMALI FOOD CATALOG, SEARCH, PORTION MATH & AUTO/CHOICE MODES
// ---------------------------------------------------------------------------

describe('Expanded Somali Food Catalog, Search, Portion Math & Planner Modes', () => {
  it('includes all 12 new individual foods with honest quality labels and source notes', () => {
    const expectedFoods: Array<[string, 'reference' | 'estimated' | 'provisional']> = [
      ['rooti_homemade_somali', 'provisional'],
      ['caano_lowfat', 'estimated'],
      ['caano_geel_fresh', 'provisional'],
      ['sonkor_white', 'reference'],
      ['malab_honey', 'reference'],
      ['bariis_suugo_est', 'estimated'],
      ['bariis_surbiyaan_est', 'provisional'],
      ['baasto_makarooni_cooked', 'reference'],
      ['coffee_brewed_plain', 'reference'],
      ['basbaas_green_chili', 'estimated'],
      ['liin_dhanaan_raw', 'reference'],
      ['maraq_light_broth', 'provisional'],
    ];

    for (const [id, status] of expectedFoods) {
      const f = EXPANDED_SOMALI_FOODS[id];
      assert.ok(f, `Missing food: ${id}`);
      assert.equal(f.dataQualityStatus, status, `Wrong quality status for ${id}`);
      assert.ok(f.sourceRefId.length >= 5, `Missing sourceRefId for ${id}`);
      assert.ok(f.uncertaintyNote.length >= 10, `Missing uncertaintyNote for ${id}`);
    }

    assert.ok(FOOD_CATALOG_CATEGORIES.length >= 6);
    assert.ok(FOOD_ADDON_IDS.includes('caano_geel_fresh'));
    assert.ok(FOOD_ADDON_IDS.includes('sonkor_white'));
    assert.ok(FOOD_ADDON_IDS.includes('malab_honey'));
    assert.ok(FOOD_ADDON_IDS.includes('saliid_macsaro'));
    assert.ok(FOOD_ADDON_IDS.includes('liin_dhanaan_raw'));
    assert.ok(FOOD_ADDON_IDS.includes('basbaas_green_chili'));
    assert.ok(FOOD_ADDON_IDS.includes('maraq_light_broth'));
  });

  it('keeps qamadi, cambuulo, fuul, digir cad, digir cas, and garow strictly distinct', () => {
    const qamadi = DOMAIN_RECIPES.qamadi_camel;
    assert.ok(qamadi.ingredients.some((i) => i.foodId === 'qamadi_bulgur_cooked'));
    assert.ok(!qamadi.ingredients.some((i) => i.foodId === 'cambuulo_cooked'));

    const cambuulo = DOMAIN_RECIPES.dinner_cambuulo;
    assert.ok(cambuulo.ingredients.some((i) => i.foodId === 'cambuulo_cooked'));
    assert.ok(!cambuulo.ingredients.some((i) => i.foodId === 'qamadi_bulgur_cooked'));

    assert.ok(DOMAIN_RECIPES.fuul_fava_rooti.ingredients.some((i) => i.foodId === 'fuul_fava_cooked'));
    assert.ok(DOMAIN_RECIPES.fuul_digir_cad.ingredients.some((i) => i.foodId === 'digir_cad_cowpea_cooked'));
    assert.ok(DOMAIN_RECIPES.digir_kidney_rooti.ingredients.some((i) => i.foodId === 'digir_kidney_cooked'));
    assert.ok(DOMAIN_RECIPES.garow_rooti.ingredients.some((i) => i.foodId === 'garow_chickpeas_cooked'));
  });

  it('searches Somali and English terms across all categories and dinner light/heavy filters', () => {
    const canjeero = searchSomaliCatalog('canjeero', { category: 'breakfast' });
    assert.ok(canjeero.some((r) => r.id === 'canjeero_whole_wheat_ukun'));
    assert.ok(canjeero.some((r) => r.id === 'canjeero_white_wheat_ukun'));
    assert.ok(canjeero.some((r) => r.id === 'canjeero_mixed_wheat_ukun'));

    const liverEn = searchSomaliCatalog('liver', { category: 'breakfast' });
    assert.ok(liverEn.some((r) => r.id === 'beer_ari_rooti'));
    assert.ok(liverEn.some((r) => r.id === 'beer_geel_rooti'));
    assert.ok(liverEn.some((r) => r.id === 'beer_lo_rooti'));

    const oats = searchSomaliCatalog('oats', { category: 'breakfast' });
    assert.ok(oats.some((r) => r.id === 'boorash_moos'));
    assert.ok(oats.some((r) => r.id === 'boorash_miro'));

    const surbiyaan = searchSomaliCatalog('surbiyaan', { category: 'lunch' });
    assert.ok(surbiyaan.some((r) => r.id === 'bariis_surbiyaan_meat'));

    const coffee = searchSomaliCatalog('coffee', { category: 'drink' });
    assert.ok(coffee.some((r) => r.id === 'coffee_brewed_plain'));
    assert.ok(coffee.some((r) => r.id === 'qaxwo_black_no_sugar'));

    const lightDinners = searchSomaliCatalog('', { category: 'dinner', dinnerWeight: 'light', includeFoods: false });
    const heavyDinners = searchSomaliCatalog('', { category: 'dinner', dinnerWeight: 'heavy', includeFoods: false });
    assert.ok(lightDinners.length >= 8);
    assert.ok(heavyDinners.length >= 3);
    assert.ok(lightDinners.every((d) => d.dinnerWeight === 'light'));
    assert.ok(heavyDinners.every((d) => d.dinnerWeight === 'heavy'));
  });

  it('scales food portions and calculates recipe edits + separate sugar/honey/milk/oil additions accurately', () => {
    const sugar4g = calculateFoodPortionNutrition('sonkor_white', 4);
    assert.ok(sugar4g);
    assert.equal(sugar4g.kcal, 15);
    assert.equal(sugar4g.carbsG, 4);

    const honey7g = calculateFoodPortionNutrition('malab_honey', 7);
    assert.ok(honey7g);
    assert.equal(honey7g.kcal, 21);

    const baseCanjeero = calculateRecipeNutritionFromGrams('canjeero_whole_wheat_ukun');
    assert.ok(baseCanjeero);
    assert.equal(baseCanjeero.cookedWeightMeasured, false);
    assert.ok(baseCanjeero.starterNote && baseCanjeero.starterNote.includes('galley'));

    const modified = calculateRecipeNutritionFromGrams(
      'canjeero_whole_wheat_ukun',
      { whole_wheat_flour_raw: 80, saliid_cooking_raw: 0 },
      [
        { foodId: 'caano_geel_fresh', grams: 100 },
        { foodId: 'malab_honey', grams: 7 },
      ],
    );
    assert.ok(modified);
    assert.equal(modified.addedOilGrams, 0);
    assert.ok(modified.kcal > baseCanjeero.kcal);

    const totals = calculateDailyFoodSelectionTotals([
      { key: 'recipe:boorash_moos', kind: 'recipe', id: 'boorash_moos', slot: 'breakfast' },
      { key: 'food:sonkor_white', kind: 'food', id: 'sonkor_white', slot: 'side', grams: 8 },
    ]);
    assert.ok(totals.kcal > 0);
    assert.ok(totals.totalGrams > 0);
  });

  it('enforces allergies strictly, warns intolerances in My Food Choice, and respects likes/dislikes/unavailable + 2-6 meals in Automatic mode', () => {
    const peanutSafety = evaluateFoodItemSafety('laws_peanuts', {
      allergies: ['peanuts'],
      intolerances: [],
      selectionMode: 'my_food_choice',
    });
    assert.ok(peanutSafety.blockedAllergy);

    const lactoseWarn = evaluateFoodItemSafety('caano_whole_fresh', {
      allergies: [],
      intolerances: ['lactose'],
      selectionMode: 'my_food_choice',
    });
    assert.equal(lactoseWarn.blockedAllergy, null);
    assert.ok(lactoseWarn.warningSo);

    for (const freq of [2, 3, 4, 5, 6] as const) {
      const plan = buildAutomaticMealPlan({
        targetDailyKcal: 2100,
        frequency: freq,
        dinnerPreference: 'light',
        dietSafety: {
          allergies: ['fish', 'peanuts'],
          intolerances: ['lactose'],
          selectionMode: 'automatic',
        },
        likedIds: ['hilib_geel_rooti', 'boorash_moos'],
        dislikedIds: ['beer_ari_rooti'],
        unavailableIds: ['bariis_surbiyaan_meat'],
      });
      assert.equal(plan.slots.length, freq);
      for (const s of plan.slots) {
        if (!s.recipe) continue;
        assert.notEqual(s.recipe.id, 'beer_ari_rooti');
        assert.notEqual(s.recipe.id, 'bariis_surbiyaan_meat');
        // No fish, peanuts, or lactose-containing milk in automatic mode
        for (const ing of s.recipe.ingredients) {
          const f = EXPANDED_SOMALI_FOODS[ing.foodId];
          assert.ok(!f.allergens.includes('fish'));
          assert.ok(!f.allergens.includes('peanuts'));
          assert.ok(!f.intolerances.includes('lactose'));
        }
        if (s.slotType === 'dinner') {
          const w = s.recipe.dinnerWeight || (s.recipe.heavy ? 'heavy' : 'light');
          assert.equal(w, 'light');
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 11. INTEGRATION TESTS: CATALOG → APP / TRACKER / OFFLINE PDF SYNCHRONIZATION
// ---------------------------------------------------------------------------

describe('Catalog-to-App, Daily Tracker & Offline PDF Synchronization', () => {
  const LEGACY_HTML_PATH = path.resolve(
    process.cwd(),
    'public/assets/aistudio/gemini-code-1796374329003_5455ff16.html',
  );

  function extractJsFunction(source: string, fnName: string): string {
    const start = source.indexOf(`function ${fnName}(`);
    assert.ok(start >= 0, `Could not find function ${fnName} in legacy HTML`);
    const braceOpen = source.indexOf('{', start);
    assert.ok(braceOpen >= 0, `Missing opening brace for ${fnName}`);
    let depth = 0;
    let inSingle = false;
    let inDouble = false;
    let inTemplate = false;
    let inLineComment = false;
    let inBlockComment = false;
    for (let i = braceOpen; i < source.length; i++) {
      const ch = source[i];
      const next = source[i + 1];
      const prev = source[i - 1];
      if (inLineComment) {
        if (ch === '\n') inLineComment = false;
        continue;
      }
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (inSingle) {
        if (ch === "'" && prev !== '\\') inSingle = false;
        continue;
      }
      if (inDouble) {
        if (ch === '"' && prev !== '\\') inDouble = false;
        continue;
      }
      if (inTemplate) {
        if (ch === '`' && prev !== '\\') inTemplate = false;
        continue;
      }
      if (ch === '/' && next === '/') {
        inLineComment = true;
        i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === "'") { inSingle = true; continue; }
      if (ch === '"') { inDouble = true; continue; }
      if (ch === '`') { inTemplate = true; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) return source.slice(start, i + 1);
      }
    }
    throw new Error(`Unclosed function body for ${fnName}`);
  }

  function createLegacySandbox(savedCatalogState: unknown) {
    const html = fs.readFileSync(LEGACY_HTML_PATH, 'utf8');
    const storageMap = new Map<string, string>();
    if (savedCatalogState != null) {
      storageMap.set('fitplan_food_catalog_v1', JSON.stringify(savedCatalogState));
    }
    const helperNames = [
      'getSavedFoodCatalogState',
      'getActiveSyncedCatalogSnapshot',
      'buildLegacyMealStatsFromCatalogEntry',
      'mapCatalogEntryToLegacyMeal',
      'buildEmptyCatalogMealPlaceholder',
      'formatCatalogQualitySuffix',
      'formatMacroLine',
      'getMealGramBreakdown',
      'getSelectedMeals',
      'renderDailyInfoSummaryHtml',
      'buildStandaloneBookHtml',
    ];
    const extracted = helperNames.map((fn) => extractJsFunction(html, fn)).join('\n\n');

    let contextRef: vm.Context;
    const sandbox: Record<string, unknown> = {
      state: {
        fullName: 'Aamina Maxamed',
        goal: 'lose',
        foodCatalogPlan: null,
        mealsPerDay: 3,
        hormuudConfig: { supportPhone: '', merchantCode: '' },
      },
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => { storageMap.set(k, String(v)); },
      },
      mealDatabase: {
        breakfast: [{ id: 'legacy_b0', title: 'LEGACY_DEFAULT_BREAKFAST', plateType: 'canjeero_eggs', desc: '' }],
        lunch: [{ id: 'legacy_l0', title: 'LEGACY_DEFAULT_LUNCH', plateType: 'rice_chicken', desc: '' }],
        dinner: [{ id: 'legacy_d0', title: 'LEGACY_DEFAULT_DINNER', plateType: 'light_chicken', desc: '' }],
        snacks: [{ id: 'legacy_s0', title: 'LEGACY_DEFAULT_SNACK' }],
        drinks: [{ id: 'legacy_dr0', title: 'LEGACY_DEFAULT_DRINK' }],
      },
      REAL_FOOD_PHOTOS: {
        food_header: 'data:image/png;base64,header',
        gym_header: 'data:image/png;base64,gym',
      },
      escapeHtmlText: (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
      escapeAttr: (s: unknown) => String(s ?? '').replace(/"/g, '&quot;'),
      getGoalDisplayTitle: () => 'Miisaan Dhimis',
      getSelectedPlanInfo: () => ({ id: 'monthly', label: '1 Bil', totalDays: 1, priceUsd: 5 }),
      getMealPhotoUrl: () => 'data:image/png;base64,meal',
      getWorkoutPhotoUrl: () => 'data:image/png;base64,workout',
      getPrimaryDrinkShortLabel: () => 'Biyo',
      getTargetSleepHours: () => '7–8 saac',
      formatPassExpiryDate: () => '18 Jan 2027',
      computeDailyTrackerSummaryStats: undefined,
      buildChunkScheduleData: (
        _chunkNum: number,
        _chunkSize: number,
        _m: Record<string, number>,
        _w: unknown[],
        bPool: Array<Record<string, unknown>>,
        lPool: Array<Record<string, unknown>>,
        dPool: Array<Record<string, unknown>>,
      ) => {
        const snap = vm.runInContext('getActiveSyncedCatalogSnapshot()', contextRef) as {
          selectionMode: string;
          frequency: number;
          pools: { snacks: Array<Record<string, unknown>>; drinks: Array<Record<string, unknown>>; sides: Array<Record<string, unknown>> };
          dailyTotals: { kcal: number; proteinG: number; carbsG: number; fatG: number; fiberG: number };
        } | null;
        const b = bPool[0];
        const l = lPool[0];
        const d = dPool[0];
        const getStats = (item: Record<string, unknown>, slot: string) => {
          (contextRef as Record<string, unknown>).__tmpMeal = item;
          (contextRef as Record<string, unknown>).__tmpSlot = slot;
          return vm.runInContext('getMealGramBreakdown(__tmpMeal, {}, __tmpSlot)', contextRef) as {
            kcalApprox: number;
            pGrams: number;
            cGrams: number;
            fGrams: number;
            breakdownLines: string[];
          };
        };
        const bStats = getStats(b, 'breakfast');
        const lStats = getStats(l, 'lunch');
        const dStats = getStats(d, 'dinner');
        const toLegacyExtra = (arr: Array<Record<string, unknown>>) =>
          arr.map((e) => ({
            title: e.title,
            catalogStats: {
              totalCookedWeightG: e.totalGrams,
              kcalApprox: e.kcalApprox,
              pGrams: e.pGrams,
              cGrams: e.cGrams,
              fGrams: e.fGrams,
              dataQualityStatus: e.dataQualityStatus,
            },
          }));
        return {
          startDay: 1,
          endDay: 1,
          dateRangeShort: '19 Dec – 19 Dec',
          mealRows: [
            {
              weekdayName: 'Sabti',
              shortDate: '19 Dec',
              isFridayHoliday: false,
              breakfastMeal: b,
              lunchMeal: l,
              dinnerMeal: d,
              breakfastPhoto: 'data:image/png;base64,b',
              lunchPhoto: 'data:image/png;base64,l',
              dinnerPhoto: 'data:image/png;base64,d',
              breakfastStats: bStats,
              lunchStats: lStats,
              dinnerStats: dStats,
              extraSnacks: snap ? toLegacyExtra(snap.pools.snacks) : [],
              extraDrinks: snap ? toLegacyExtra(snap.pools.drinks) : [],
              extraSides: snap ? toLegacyExtra(snap.pools.sides) : [],
              dayTotalKcal: snap ? Math.round(snap.dailyTotals.kcal) : (bStats.kcalApprox + lStats.kcalApprox + dStats.kcalApprox),
              dayTotalP: snap ? snap.dailyTotals.proteinG : (bStats.pGrams + lStats.pGrams + dStats.pGrams),
              dayTotalC: snap ? snap.dailyTotals.carbsG : (bStats.cGrams + lStats.cGrams + dStats.cGrams),
              dayTotalF: snap ? snap.dailyTotals.fatG : (bStats.fGrams + lStats.fGrams + dStats.fGrams),
            },
          ],
          workoutRows: [],
        };
      },
      window: { innerWidth: 1200 },
      Math,
      Number,
      String,
      Array,
      Object,
      JSON,
    };
    const context = vm.createContext(sandbox);
    contextRef = context;
    vm.runInContext(extracted, context);
    return { context, html };
  }

  it('preserves exact My Food Choice selections, recalculates portions, and never substitutes empty slots', () => {
    const baseSnapshot = buildSyncedMealPlanFromCatalog({
      selectionMode: 'my_food_choice',
      frequency: 2,
      dinnerPreference: 'light',
      allergies: [],
      intolerances: [],
      selectedItems: [
        {
          key: 'recipe:canjeero_whole_wheat_ukun',
          kind: 'recipe',
          id: 'canjeero_whole_wheat_ukun',
          slot: 'breakfast',
          ingredientOverrides: { whole_wheat_flour_raw: 55, saliid_cooking_raw: 0 },
          extraAdditions: [{ foodId: 'malab_honey', grams: 7 }],
        },
        {
          key: 'recipe:dinner_grilled_fish_salad',
          kind: 'recipe',
          id: 'dinner_grilled_fish_salad',
          slot: 'dinner',
        },
        { key: 'food:caano_geel_fresh', kind: 'food', id: 'caano_geel_fresh', slot: 'drink', grams: 200 },
        { key: 'food:sonkor_white', kind: 'food', id: 'sonkor_white', slot: 'side', grams: 4 },
      ],
    });

    const increasedSnapshot = buildSyncedMealPlanFromCatalog({
      selectionMode: 'my_food_choice',
      frequency: 2,
      dinnerPreference: 'light',
      allergies: [],
      intolerances: [],
      selectedItems: [
        {
          key: 'recipe:canjeero_whole_wheat_ukun',
          kind: 'recipe',
          id: 'canjeero_whole_wheat_ukun',
          slot: 'breakfast',
          ingredientOverrides: { whole_wheat_flour_raw: 90, saliid_cooking_raw: 0 },
          extraAdditions: [{ foodId: 'malab_honey', grams: 7 }],
        },
        {
          key: 'recipe:dinner_grilled_fish_salad',
          kind: 'recipe',
          id: 'dinner_grilled_fish_salad',
          slot: 'dinner',
        },
        { key: 'food:caano_geel_fresh', kind: 'food', id: 'caano_geel_fresh', slot: 'drink', grams: 200 },
        { key: 'food:sonkor_white', kind: 'food', id: 'sonkor_white', slot: 'side', grams: 4 },
      ],
    });

    // Lunch intentionally omitted — must stay honestly empty, never substituted
    assert.equal(baseSnapshot.pools.lunch.length, 0);
    assert.equal(baseSnapshot.pools.breakfast[0].addedOilGrams, 0);
    assert.equal(baseSnapshot.pools.breakfast[0].cookedWeightMeasured, false);
    assert.equal(baseSnapshot.hasEstimatedOrProvisional, true);
    assert.equal(baseSnapshot.pools.drinks[0].totalGrams, 200);
    assert.equal(baseSnapshot.pools.sides[0].totalGrams, 4);

    // Portion edit recalculates both meal and daily totals
    assert.ok(increasedSnapshot.pools.breakfast[0].kcalApprox > baseSnapshot.pools.breakfast[0].kcalApprox);
    assert.ok(increasedSnapshot.pools.breakfast[0].cGrams > baseSnapshot.pools.breakfast[0].cGrams);
    assert.ok(increasedSnapshot.dailyTotals.kcal > baseSnapshot.dailyTotals.kcal);
    assert.ok(Math.abs(
      increasedSnapshot.dailyTotals.kcal - (
        increasedSnapshot.pools.breakfast[0].kcalApprox
        + increasedSnapshot.pools.dinner[0].kcalApprox
        + increasedSnapshot.pools.drinks[0].kcalApprox
        + increasedSnapshot.pools.sides[0].kcalApprox
      ),
    ) <= 2);

    // 3-meal My Food Choice with omitted lunch must explicitly mark lunch slot empty
    const threeMealOmittedLunch = buildSyncedMealPlanFromCatalog({
      selectionMode: 'my_food_choice',
      frequency: 3,
      dinnerPreference: 'light',
      allergies: [],
      intolerances: [],
      selectedItems: [
        { key: 'recipe:canjeero_whole_wheat_ukun', kind: 'recipe', id: 'canjeero_whole_wheat_ukun', slot: 'breakfast' },
        { key: 'recipe:dinner_grilled_fish_salad', kind: 'recipe', id: 'dinner_grilled_fish_salad', slot: 'dinner' },
      ],
    });
    const lunchSlot = threeMealOmittedLunch.daySlots.find((s) => s.slotType === 'lunch');
    assert.ok(lunchSlot);
    assert.equal(lunchSlot.isEmpty, true);
    assert.equal(lunchSlot.kcalApprox, 0);
    assert.ok(lunchSlot.emptyReason && lunchSlot.emptyReason.length > 0);
  });

  it('builds Automatic mode synced snapshots cleanly for all frequencies 2 through 6', () => {
    for (const freq of [2, 3, 4, 5, 6] as const) {
      const snap = buildSyncedMealPlanFromCatalog(
        {
          selectionMode: 'automatic',
          frequency: freq,
          dinnerPreference: 'light',
          allergies: ['fish', 'peanuts'],
          intolerances: ['lactose'],
          likedIds: ['hilib_geel_rooti', 'boorash_moos'],
          dislikedIds: ['beer_ari_rooti'],
          unavailableIds: ['bariis_surbiyaan_meat'],
          selectedItems: [
            // Extra drink with lactose must be filtered out in automatic mode
            { key: 'food:caano_whole_fresh', kind: 'food', id: 'caano_whole_fresh', slot: 'drink', grams: 200 },
            // Safe side honey stays
            { key: 'food:malab_honey', kind: 'food', id: 'malab_honey', slot: 'side', grams: 7 },
          ],
        },
        { targetCalories: 2100, proteinGrams: 130, carbsGrams: 220, fatGrams: 65 },
      );

      assert.equal(snap.selectionMode, 'automatic');
      assert.equal(snap.frequency, freq);
      assert.equal(snap.daySlots.length, freq);
      assert.ok(snap.dailyTotals.kcal > 0);
      assert.equal(snap.pools.drinks.length, 0, `Lactose drink must be excluded in automatic mode (freq=${freq})`);
      assert.equal(snap.pools.sides.length, 1);
      for (const slot of snap.daySlots) {
        for (const item of slot.items) {
          assert.notEqual(item.id, 'beer_ari_rooti');
          assert.notEqual(item.id, 'bariis_surbiyaan_meat');
          assert.equal(item.cookedWeightMeasured, false);
        }
      }
    }
  });

  it('parses all legacy iframe scripts cleanly and renders custom catalog meals into the standalone PDF HTML', () => {
    const html = fs.readFileSync(LEGACY_HTML_PATH, 'utf8');
    const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
    assert.ok(scripts.length >= 3);
    scripts.forEach((m, i) => {
      if (!m[1].trim()) return;
      assert.doesNotThrow(() => new vm.Script(m[1], { filename: `inline-script-${i}.js` }));
    });

    // Verify all required sync hooks exist in the legacy app
    for (const marker of [
      'FITPLAN_FOOD_CATALOG_SAVED',
      'FITPLAN_FOOD_CATALOG_HYDRATED',
      'getActiveSyncedCatalogSnapshot',
      'buildLegacyMealStatsFromCatalogEntry',
      'buildEmptyCatalogMealPlaceholder',
      'formatMacroLine',
      'dayTotalKcal',
      'consumedCarbs',
      'consumedFat',
    ]) {
      assert.ok(html.includes(marker), `Legacy HTML missing sync marker: ${marker}`);
    }

    // Build real custom selection snapshot (My Food Choice, omitted lunch, custom 80g flour + 7g honey)
    const customSnapshot = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'my_food_choice',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: [],
        intolerances: [],
        selectedItems: [
          {
            key: 'recipe:canjeero_whole_wheat_ukun',
            kind: 'recipe',
            id: 'canjeero_whole_wheat_ukun',
            slot: 'breakfast',
            ingredientOverrides: { whole_wheat_flour_raw: 80, saliid_cooking_raw: 0 },
            extraAdditions: [{ foodId: 'malab_honey', grams: 7 }],
          },
          {
            key: 'recipe:dinner_grilled_fish_salad',
            kind: 'recipe',
            id: 'dinner_grilled_fish_salad',
            slot: 'dinner',
          },
          { key: 'food:caano_geel_fresh', kind: 'food', id: 'caano_geel_fresh', slot: 'drink', grams: 200 },
          { key: 'food:sonkor_white', kind: 'food', id: 'sonkor_white', slot: 'side', grams: 4 },
        ],
      },
      { targetCalories: 1900, proteinGrams: 120, carbsGrams: 210, fatGrams: 60 },
    );

    const { context } = createLegacySandbox({
      version: 1,
      selectionMode: 'my_food_choice',
      frequency: 3,
      totals: customSnapshot.dailyTotals,
      resolvedPlanSnapshot: customSnapshot,
    });

    const bPool = vm.runInContext('getSelectedMeals("breakfast")', context) as Array<Record<string, unknown>>;
    const lPool = vm.runInContext('getSelectedMeals("lunch")', context) as Array<Record<string, unknown>>;
    const dPool = vm.runInContext('getSelectedMeals("dinner")', context) as Array<Record<string, unknown>>;

    assert.equal(bPool[0].isCustomCatalog, true);
    assert.notEqual(bPool[0].title, 'LEGACY_DEFAULT_BREAKFAST');
    assert.equal(lPool[0].isEmptySlot, true);
    assert.ok(String(lPool[0].title).includes('Lama dooran'));
    assert.equal(dPool[0].isCustomCatalog, true);

    const bStats = vm.runInContext('getMealGramBreakdown(bPool[0], {}, "breakfast")', Object.assign(context, { bPool })) as {
      kcalApprox: number;
      pGrams: number;
      cGrams: number;
      fGrams: number;
      addedOilGrams: number;
      cookedWeightMeasured: boolean;
      breakdownLines: string[];
    };
    assert.equal(bStats.kcalApprox, customSnapshot.pools.breakfast[0].kcalApprox);
    assert.equal(bStats.addedOilGrams, 0);
    assert.equal(bStats.cookedWeightMeasured, false);
    assert.ok(bStats.breakdownLines.some((ln) => ln.includes('80g')));
    assert.ok(bStats.breakdownLines.some((ln) => ln.includes('7g')));

    const macroText = vm.runInContext('formatMacroLine(bStats)', Object.assign(context, { bStats })) as string;
    assert.ok(macroText.includes(`${bStats.pGrams}g P`));
    assert.ok(macroText.includes(`${bStats.cGrams}g C`));
    assert.ok(macroText.includes(`${bStats.fGrams}g F`));
    assert.ok(macroText.includes(`${bStats.kcalApprox} kcal`));

    const pdfHtml = vm.runInContext(
      `buildStandaloneBookHtml(
        { weightKg: 75, targetWeightKg: 68, weightDiffKg: -7, isPregnant: false, hasSupplements: false, snackDrinkCalories: 0, suppTotalGrams: 0, suppCalories: 0, suppProteinGrams: 0, selectedSupplements: [] },
        getSelectedMeals('breakfast'),
        getSelectedMeals('lunch'),
        getSelectedMeals('dinner'),
        [],
        '',
        'Dumar',
        '',
        [],
        'Guri',
        '30 Daqiiqo',
        4,
        { shortDate: '19 Dec' },
        { shortDateWithYear: '18 Jan 2027' },
        'Subax (07:00 AM)',
        { id: 'monthly', label: '1 Bil', totalDays: 1, priceUsd: 5 },
        'a4'
      )`,
      context,
    ) as string;

    assert.ok(pdfHtml.includes('Doorashadayda (My Food Choice)'));
    assert.ok(pdfHtml.includes(customSnapshot.pools.breakfast[0].title.replace(/&/g, '&amp;')));
    assert.ok(!pdfHtml.includes('LEGACY_DEFAULT_BREAKFAST'));
    assert.ok(!pdfHtml.includes('LEGACY_DEFAULT_LUNCH'));
    assert.ok(pdfHtml.includes('Lama dooran'));
    assert.ok(pdfHtml.includes('80g'));
    assert.ok(pdfHtml.includes('7g'));
    assert.ok(pdfHtml.includes('Cabitaan:'));
    assert.ok(pdfHtml.includes('Ku-daris:'));
    assert.ok(!pdfHtml.includes('border-top:1px dashed #CBD5E1; font-size:8px; color:#334155;">\n                        &nbsp;•&nbsp;'));
    assert.ok(pdfHtml.includes(`${Math.round(customSnapshot.dailyTotals.kcal)} kcal`));
    assert.ok(pdfHtml.includes('Wadarta Maalinta:'));
    assert.ok(pdfHtml.includes('qiyaas / ku-meel-gaar'));
    assert.ok(pdfHtml.includes('Doorashadayda') && pdfHtml.includes('Plan Total'));

    // Also verify Automatic mode renders its own distinct banner in PDF
    const autoSnapshot = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'automatic',
        frequency: 4,
        dinnerPreference: 'light',
        allergies: [],
        intolerances: [],
        selectedItems: [],
      },
      { targetCalories: 2000, proteinGrams: 120, carbsGrams: 220, fatGrams: 60 },
    );
    const { context: autoCtx } = createLegacySandbox({
      version: 1,
      selectionMode: 'automatic',
      frequency: 4,
      totals: autoSnapshot.dailyTotals,
      resolvedPlanSnapshot: autoSnapshot,
    });
    const autoPdfHtml = vm.runInContext(
      `buildStandaloneBookHtml(
        { weightKg: 75, targetWeightKg: 68, weightDiffKg: -7, isPregnant: false, hasSupplements: false, snackDrinkCalories: 0, suppTotalGrams: 0, suppCalories: 0, suppProteinGrams: 0, selectedSupplements: [] },
        getSelectedMeals('breakfast'),
        getSelectedMeals('lunch'),
        getSelectedMeals('dinner'),
        [],
        '',
        'Dumar',
        '',
        [],
        'Guri',
        '30 Daqiiqo',
        4,
        { shortDate: '19 Dec' },
        { shortDateWithYear: '18 Jan 2027' },
        'Subax (07:00 AM)',
        { id: 'monthly', label: '1 Bil', totalDays: 1, priceUsd: 5 },
        'a4'
      )`,
      autoCtx,
    ) as string;
    assert.ok(autoPdfHtml.includes('Otomaatig (Automatic)'));
    assert.ok(autoPdfHtml.includes('4 waqti/maalin'));
    assert.ok(autoPdfHtml.includes(`${Math.round(autoSnapshot.dailyTotals.kcal)} kcal`));
  });
});

// ---------------------------------------------------------------------------
// 12. SMART DAILY EXPERIENCE: LOCKED-GRAM SWAP, WORKOUT ADAPTATION, REMINDERS,
//     RED WARNING SYSTEM, OFFLINE SYNC & HONEST PROGRESS
// ---------------------------------------------------------------------------

describe('FitPlan Smart Daily Customer Experience (Stages A-E)', () => {
  it('replaces pasta with rice via nutrition math, locks prescribed grams, enforces allergies/intolerances, and preserves empty slots', () => {
    // 1. Start with a My Food Choice plan containing 250g cooked pasta at lunch and an intentionally empty dinner
    const initialSnapshot = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'my_food_choice',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: ['peanuts'],
        intolerances: ['lactose'],
        selectedItems: [
          { key: 'recipe:canjeero_whole_wheat_ukun', kind: 'recipe', id: 'canjeero_whole_wheat_ukun', slot: 'breakfast' },
          { key: 'food:baasto_spaghetti_cooked', kind: 'food', id: 'baasto_spaghetti_cooked', slot: 'lunch', grams: 250 },
        ],
      },
      { targetCalories: 2000, proteinGrams: 130, carbsGrams: 220, fatGrams: 60 },
    );

    const pastaEntry = initialSnapshot.pools.lunch[0];
    assert.equal(pastaEntry.id, 'baasto_spaghetti_cooked');
    assert.equal(pastaEntry.totalGrams, 250);
    assert.equal(initialSnapshot.pools.dinner.length, 0);

    // 2. Replace Pasta (250g) with Rice (bariis_basmati_cooked) -> FitPlan computes new grams from nutrition table
    const swapRes = replaceMealFoodWithLockedGrams({
      snapshot: initialSnapshot,
      slot: 'lunch',
      itemIndex: 0,
      replacement: { kind: 'food', id: 'bariis_basmati_cooked' },
      dietSafety: { allergies: ['peanuts'], intolerances: ['lactose'], selectionMode: 'my_food_choice' },
      dateIso: '2026-12-19',
    });

    assert.equal(swapRes.ok, true);
    if (!swapRes.ok) throw new Error('Expected rice replacement to succeed');
    assert.equal(swapRes.prescribedGramsLocked, true);
    assert.equal(swapRes.replacedEntry.id, 'bariis_basmati_cooked');
    // Verify calculated dynamically from EXPANDED_SOMALI_FOODS (not a hardcoded constant)
    const ricePer100 = EXPANDED_SOMALI_FOODS.bariis_basmati_cooked.kcalPer100g;
    const expectedGrams = Math.max(5, Math.round(((pastaEntry.kcalApprox / ricePer100) * 100) / 5) * 5);
    assert.equal(swapRes.replacedEntry.totalGrams, expectedGrams);
    assert.equal(
      swapRes.confirmationSo,
      'Cuntada waa la beddelay. FitPlan wuxuu kuu xisaabiyey qadarka cusub.',
    );
    // Strict mode separation & empty slot honesty preserved!
    assert.equal(swapRes.updatedSnapshot.selectionMode, 'my_food_choice');
    assert.equal(swapRes.updatedSnapshot.pools.dinner.length, 0);
    const dinnerSlot = swapRes.updatedSnapshot.daySlots.find((s) => s.slotType === 'dinner');
    assert.ok(dinnerSlot && dinnerSlot.isEmpty);

    // 3. Replace with higher-calorie food (bariis_iskukaris_est) -> produces a genuinely different gram quantity!
    const swapIskukaris = replaceMealFoodWithLockedGrams({
      snapshot: initialSnapshot,
      slot: 'lunch',
      itemIndex: 0,
      replacement: { kind: 'food', id: 'bariis_iskukaris_est' },
      dietSafety: { allergies: ['peanuts'], intolerances: ['lactose'], selectionMode: 'my_food_choice' },
      dateIso: '2026-12-19',
    });
    assert.equal(swapIskukaris.ok, true);
    if (swapIskukaris.ok) {
      assert.notEqual(swapIskukaris.replacedEntry.totalGrams, swapRes.replacedEntry.totalGrams);
    }

    // 4. Allergy restriction MUST block peanuts with clear reason & safe alternatives (never silently substitute)
    const blockedAllergy = replaceMealFoodWithLockedGrams({
      snapshot: initialSnapshot,
      slot: 'lunch',
      itemIndex: 0,
      replacement: { kind: 'food', id: 'laws_peanuts' },
      dietSafety: { allergies: ['peanuts'], intolerances: ['lactose'], selectionMode: 'my_food_choice' },
    });
    assert.equal(blockedAllergy.ok, false);
    if (!blockedAllergy.ok) {
      assert.equal(blockedAllergy.reasonCode, 'allergy_blocked');
      assert.ok(blockedAllergy.alternatives.length >= 1);
    }

    // 5. Intolerance in Automatic mode is excluded with safe alternatives, while Automatic stays separate from My Food Choice
    const autoSnap = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'automatic',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: ['fish'],
        intolerances: ['lactose'],
        selectedItems: [],
      },
      { targetCalories: 2000, proteinGrams: 130, carbsGrams: 220, fatGrams: 60 },
    );
    const blockedIntol = replaceMealFoodWithLockedGrams({
      snapshot: autoSnap,
      slot: 'breakfast',
      itemIndex: 0,
      replacement: { kind: 'food', id: 'caano_whole_fresh' },
      dietSafety: { allergies: ['fish'], intolerances: ['lactose'], selectionMode: 'automatic' },
    });
    assert.equal(blockedIntol.ok, false);
    if (!blockedIntol.ok) {
      assert.equal(blockedIntol.reasonCode, 'intolerance_blocked');
      assert.ok(blockedIntol.alternatives.length >= 1);
    }

    // 6. Verify SomaliFoodCatalogModal defaults to locking prescribed grams
    const catalogModalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/SomaliFoodCatalogModal.tsx'),
      'utf8',
    );
    assert.ok(catalogModalSrc.includes('const lockPrescribedGrams = payload?.lockPrescribedGrams !== false'));
  });

  it('distinguishes locked planned grams from actual consumed grams without mutating the meal plan', () => {
    const snap = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'my_food_choice',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: [],
        intolerances: [],
        selectedItems: [{ key: 'food:bariis_basmati_cooked', kind: 'food', id: 'bariis_basmati_cooked', slot: 'lunch', grams: 240 }],
      },
      { targetCalories: 2000, proteinGrams: 120, carbsGrams: 220, fatGrams: 60 },
    );
    const planned = snap.pools.lunch[0];
    const originalGrams = planned.totalGrams;
    const originalKcal = planned.kcalApprox;

    // Customer actually ate half (120g) of the 240g FitPlan-prescribed portion
    const consumed = calculateConsumedMealFromPlanned(planned, 'lunch', 120);
    assert.equal(consumed.plannedGrams, 240);
    assert.equal(consumed.consumedGrams, 120);
    assert.equal(consumed.status, 'partial');
    assert.ok(Math.abs(consumed.consumedKcal - Math.round(originalKcal / 2)) <= 2);

    // Prescribed meal plan remains completely untouched
    assert.equal(planned.totalGrams, originalGrams);
    assert.equal(planned.kcalApprox, originalKcal);
  });

  it('adapts daily workouts safely based on fatigue, recovery, symptoms, and never increases intensity for missed sessions', () => {
    const baseExercises = [
      { id: 'sq', name: 'Squat', sets: 4, reps: '12', restSec: 60, poseKey: 'bodyweight_squat' },
      { id: 'pu', name: 'Push-up', sets: 4, reps: '10', restSec: 60, poseKey: 'push_up' },
      { id: 'pl', name: 'Plank', sets: 3, reps: '40s', restSec: 45, poseKey: 'plank_hold' },
    ];

    // Good recovery + missed previous session -> MUST NOT increase intensity/volume!
    const missedPrev = adaptDailyWorkoutForCustomer({
      energyLevel: 4,
      fatigueLevel: 1,
      sorenessLevel: 1,
      recoveryStatus: 'good',
      sleepHours: 8,
      missedPreviousSession: true,
      baseDurationMin: 30,
      baseExercises,
    });
    assert.equal(missedPrev.fitplanControlled, true);
    assert.equal(missedPrev.customerCanEditExercises, false);
    assert.equal(missedPrev.adaptationMode, 'standard');
    assert.equal(missedPrev.volumeMultiplier, 1);
    assert.equal(missedPrev.exercises[0].sets, 4);

    // Moderate fatigue -> reduces sets and extends rest
    const modFatigue = adaptDailyWorkoutForCustomer({
      energyLevel: 3,
      fatigueLevel: 3,
      sorenessLevel: 2,
      recoveryStatus: 'moderate',
      sleepHours: 6.5,
      baseDurationMin: 30,
      baseExercises,
    });
    assert.equal(modFatigue.adaptationMode, 'reduced_intensity');
    assert.ok(modFatigue.exercises[0].sets < baseExercises[0].sets);
    assert.ok(modFatigue.exercises[0].restSec > baseExercises[0].restSec);
    assert.ok(modFatigue.adjustedDurationMin < 30);

    // Poor recovery -> switches to safe recovery day with clear Somali explanation
    const poorRec = adaptDailyWorkoutForCustomer({
      energyLevel: 2,
      fatigueLevel: 4,
      sorenessLevel: 4,
      recoveryStatus: 'poor',
      sleepHours: 5,
      baseDurationMin: 30,
      baseExercises,
    });
    assert.equal(poorRec.adaptationMode, 'recovery_day');
    assert.equal(
      poorRec.explanationSo,
      'Maanta jimicsiga waan kuu fududeynay sababtoo ah waxaad sheegtay daal iyo soo kabasho yari.',
    );
    assert.ok(poorRec.adjustedDurationMin <= 15);

    // Missing critical health info -> conservative baseline (never intense)
    const missingHealth = adaptDailyWorkoutForCustomer({
      energyLevel: 5,
      fatigueLevel: 1,
      sorenessLevel: 1,
      recoveryStatus: 'good',
      sleepHours: 8,
      hasMissingCriticalHealthInfo: true,
      baseDurationMin: 40,
      baseExercises,
    });
    assert.equal(missingHealth.adaptationMode, 'conservative_baseline');
    assert.ok(missingHealth.adjustedDurationMin <= 20);
    assert.ok(missingHealth.exercises.every((e) => e.sets <= 2));

    // Concerning symptoms -> clinical safety stop
    const safetyStop = adaptDailyWorkoutForCustomer({
      energyLevel: 3,
      fatigueLevel: 2,
      sorenessLevel: 2,
      recoveryStatus: 'good',
      sleepHours: 7,
      concerningSymptoms: true,
      baseDurationMin: 30,
      baseExercises,
    });
    assert.equal(safetyStop.adaptationMode, 'safety_stop');
    assert.equal(safetyStop.exercises.length, 0);
    assert.equal(safetyStop.adjustedDurationMin, 0);

    // Verify SmartWorkoutView does not allow customer exercise deletion/redesign
    const workoutViewSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/customer/SmartWorkoutView.tsx'),
      'utf8',
    );
    assert.ok(!workoutViewSrc.includes('removeExercise') && !workoutViewSrc.includes('replaceExercise'));
  });

  it('triggers red warning only for missing required daily check-in fields and clears automatically upon completion', () => {
    // Missing recovery & sleep only
    const partialRecord: DailyCheckinRecord = {
      dateIso: '2026-12-19',
      mealsChecked: true,
      waterGlasses: 6,
      waterLogged: true,
      workoutStatus: 'completed',
      energyLevel: 4,
      fatigueLevel: 2,
      sorenessLevel: 2,
      recoveryStatus: null,
      sleepHours: null,
      sleepQuality: null,
      weightKg: null, // Optional!
      updatedAt: '2026-12-19T12:00:00Z',
    };
    const warn = validateDailyCheckin(partialRecord);
    assert.equal(warn.showRedWarning, true);
    assert.equal(warn.isComplete, false);
    assert.equal(warn.headlineSo, 'JADWALKAAGA MAANTA MA DHAMMAYSTIRNA');
    assert.ok(warn.missingRequiredFields.some((f) => f.messageSo === 'Waxaad weli buuxin weyday xogta soo kabashada.'));
    assert.ok(warn.missingRequiredFields.some((f) => f.fieldKey === 'sleep'));
    // Optional weight must NEVER be listed as missing required
    assert.equal(warn.missingRequiredFields.length, 2);

    // Complete recovery & sleep (still leaving optional weightKg null!) -> red warning disappears automatically
    const completeRecord: DailyCheckinRecord = {
      ...partialRecord,
      recoveryStatus: 'good',
      sleepHours: 7.5,
      weightKg: null,
    };
    const cleared = validateDailyCheckin(completeRecord);
    assert.equal(cleared.isComplete, true);
    assert.equal(cleared.showRedWarning, false);
    assert.equal(cleared.missingRequiredFields.length, 0);
  });

  it('evaluates meal/water/workout reminders with Africa/Mogadishu defaults, quiet hours, and strict deduplication', () => {
    const settings = buildDefaultReminderSettings(null, 'evening');
    assert.equal(settings.timezone, DEFAULT_SOMALIA_TIMEZONE);
    assert.equal(settings.meals.length, 3);
    assert.equal(settings.workout.time, '18:00');

    // Quiet hours (22:00 - 06:00) suppress notifications overnight
    assert.equal(isTimeWithinQuietHours('23:15', settings.quietHours), true);
    assert.equal(isTimeWithinQuietHours('04:30', settings.quietHours), true);
    assert.equal(isTimeWithinQuietHours('08:00', settings.quietHours), false);

    const suppressed = evaluateDueReminders(settings, {
      dateIso: '2026-12-19',
      currentHhmm: '23:00',
      waterDoneMl: 500,
      waterTargetMl: 2500,
      mealsCompleted: {},
      workoutCompleted: false,
      plannedWorkoutMin: 30,
      sentKeys: {},
    });
    assert.equal(suppressed.length, 0);

    // At 07:35 breakfast reminder fires once; second check with sentKeys prevents duplicates across reloads
    const firstCheck = evaluateDueReminders(settings, {
      dateIso: '2026-12-19',
      currentHhmm: '07:35',
      waterDoneMl: 0,
      waterTargetMl: 2500,
      mealsCompleted: { breakfast: false },
      workoutCompleted: false,
      plannedWorkoutMin: 30,
      sentKeys: {},
    });
    assert.equal(firstCheck.length, 1);
    assert.equal(firstCheck[0].category, 'meal');

    const sentKeys = { [firstCheck[0].dedupKey]: '2026-12-19T07:35:00Z' };
    const secondCheckAfterReload = evaluateDueReminders(settings, {
      dateIso: '2026-12-19',
      currentHhmm: '07:40',
      waterDoneMl: 0,
      waterTargetMl: 2500,
      mealsCompleted: { breakfast: false },
      workoutCompleted: false,
      plannedWorkoutMin: 30,
      sentKeys,
    });
    assert.equal(secondCheckAfterReload.length, 0);
  });

  it('merges offline/online trackers without overwriting newer data and aggregates honest customer progress', () => {
    // Newer remote entry on Day 1 must NOT be overwritten by older offline local entry;
    // Newer local entry on Day 2 MUST win over older remote entry!
    const localMap = {
      '1': { waterGlasses: 4, breakfast: true, updatedAt: '2026-12-19T08:00:00Z', pendingSync: true },
      '2': { waterGlasses: 9, breakfast: true, lunch: true, workout: true, updatedAt: '2026-12-20T18:00:00Z', pendingSync: true },
    };
    const remoteMap = {
      '1': { waterGlasses: 8, breakfast: true, lunch: true, updatedAt: '2026-12-19T15:00:00Z' },
      '2': { waterGlasses: 3, breakfast: true, updatedAt: '2026-12-20T09:00:00Z' },
    };

    const { merged, hasPendingLocalChanges } = mergeDayTrackersSafely(localMap, remoteMap);
    assert.equal(merged['1'].waterGlasses, 8);
    assert.equal(merged['1'].lunch, true);
    assert.equal(merged['2'].waterGlasses, 9);
    assert.equal(merged['2'].workout, true);
    assert.equal(hasPendingLocalChanges, true);

    // Honest progress summary: empty trackers produce null percentages (no invented progress!)
    const emptyProgress = computeCustomerProgressSummary({
      startingWeightKg: null,
      targetWeightKg: null,
      waterTargetGlasses: 10,
      plannedDailyKcal: 2000,
      plannedDailyProteinG: 120,
      allTrackers: {},
    });
    assert.equal(emptyProgress.loggedDaysCount, 0);
    assert.equal(emptyProgress.mealAdherencePct, null);
    assert.equal(emptyProgress.waterCompletionPct, null);
    assert.equal(emptyProgress.workoutConsistencyPct, null);
    assert.equal(emptyProgress.recoverySummary.hasSufficientData, false);

    // Real recorded days produce accurate summary
    const realProgress = computeCustomerProgressSummary({
      startingWeightKg: 82,
      targetWeightKg: 75,
      waterTargetGlasses: 8,
      plannedDailyKcal: 2000,
      plannedDailyProteinG: 130,
      startDateIso: '2026-12-18',
      allTrackers: {
        '1': {
          breakfast: true,
          lunch: true,
          dinner: true,
          waterGlasses: 8,
          workout: true,
          sleepHours: 7.5,
          dailyCheckin: {
            dateIso: '2026-12-18',
            mealsChecked: true,
            waterGlasses: 8,
            waterLogged: true,
            workoutStatus: 'completed',
            energyLevel: 4,
            fatigueLevel: 2,
            sorenessLevel: 2,
            recoveryStatus: 'good',
            sleepHours: 7.5,
            sleepQuality: 'good',
            weightKg: 81.6,
            updatedAt: '2026-12-18T20:00:00Z',
          },
        },
        '2': {
          breakfast: true,
          lunch: true,
          dinner: false,
          waterGlasses: 6,
          workout: false,
          sleepHours: 7,
          dailyCheckin: {
            dateIso: '2026-12-19',
            mealsChecked: true,
            waterGlasses: 6,
            waterLogged: true,
            workoutStatus: 'rest_day',
            energyLevel: 3,
            fatigueLevel: 3,
            sorenessLevel: 2,
            recoveryStatus: 'moderate',
            sleepHours: 7,
            sleepQuality: 'fair',
            weightKg: 81.2,
            updatedAt: '2026-12-19T20:00:00Z',
          },
        },
      },
    });
    assert.equal(realProgress.loggedDaysCount, 2);
    assert.equal(realProgress.startingWeightKg, 82);
    assert.equal(realProgress.currentWeightKg, 81.2);
    assert.equal(realProgress.weightChangeKg, -0.8);
    assert.equal(realProgress.waterDaysMet, 1);
    assert.equal(realProgress.workoutsCompleted, 1);
    assert.equal(realProgress.recoverySummary.hasSufficientData, true);
  });
});

// ---------------------------------------------------------------------------
// 13. DASHBOARD HERO BANNER & MONDAY-SUNDAY WEEKLY PROGRESS VERIFICATION
// ---------------------------------------------------------------------------

describe('Dashboard Dynamic Hero Banner & Weekly Progress (Real Data Only)', () => {
  const sampleMealSnapshot = buildSyncedMealPlanFromCatalog(
    {
      selectionMode: 'my_food_choice',
      frequency: 3,
      dinnerPreference: 'light',
      allergies: [],
      intolerances: [],
      selectedItems: [
        { key: 'recipe:canjeero_whole_wheat_ukun', kind: 'recipe', id: 'canjeero_whole_wheat_ukun', slot: 'breakfast' },
        { key: 'food:bariis_basmati_cooked', kind: 'food', id: 'bariis_basmati_cooked', slot: 'lunch', grams: 220 },
      ],
    },
    { targetCalories: 2000, proteinGrams: 130, carbsGrams: 220, fatGrams: 60 },
  );

  const sampleAdaptedWorkout = adaptDailyWorkoutForCustomer({
    energyLevel: 4,
    fatigueLevel: 2,
    sorenessLevel: 2,
    recoveryStatus: 'good',
    sleepHours: 7.5,
    sleepQuality: 'good',
    previousDifficulty: 'just_right',
    missedPreviousSession: false,
    concerningSymptoms: false,
    hasMissingCriticalHealthInfo: false,
    baseDurationMin: 30,
    baseExercises: [
      { id: 'sq', name: 'Squat', sets: 3, reps: '12', restSec: 60, poseKey: 'squat' },
    ],
  });

  it('selects context-accurate, day-stable hero photography, respects home/outdoor vs gym, and falls back gracefully when assets are missing', () => {
    // 1. Verify all 8 hero photographs exist physically in public/assets/hero/
    for (const asset of Object.values(HERO_BANNER_ASSETS)) {
      const diskPath = path.resolve(process.cwd(), 'public', asset.url.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Expected hero photo asset to exist on disk: ${diskPath}`);
    }

    // 2. Food-focused day selects Somali food photo, prioritizes "Fur Qorshaha Maanta", and is deterministic on refresh
    const foodRun1 = resolveDashboardHeroContext({
      todayDateIso: '2026-12-19',
      customerFullName: 'Axmed Nuur',
      planStartDateIso: '2026-12-06',
      activePlanTotalDays: 90,
      mealSnapshot: sampleMealSnapshot,
      todayTracker: {},
      workoutLocation: 'home',
      isRestDayToday: true,
      adaptedWorkout: sampleAdaptedWorkout,
      nextActivityKind: 'meal',
    });
    const foodRun2 = resolveDashboardHeroContext({
      todayDateIso: '2026-12-19',
      customerFullName: 'Axmed Nuur',
      planStartDateIso: '2026-12-06',
      activePlanTotalDays: 90,
      mealSnapshot: sampleMealSnapshot,
      todayTracker: {},
      workoutLocation: 'home',
      isRestDayToday: true,
      adaptedWorkout: sampleAdaptedWorkout,
      nextActivityKind: 'meal',
    });

    assert.equal(foodRun1.focus, 'food');
    assert.equal(foodRun1.imageId, foodRun2.imageId);
    assert.equal(foodRun1.imageUrl, foodRun2.imageUrl);
    assert.ok(foodRun1.imageId.startsWith('somali-'));
    assert.equal(foodRun1.primaryAction.labelSo, 'Fur Qorshaha Maanta');
    assert.equal(foodRun1.firstName, 'Axmed');
    assert.equal(foodRun1.dayNumber, 14);
    assert.equal(foodRun1.dayCounterLabelSo, 'Maalinta 14 / 90');

    // 3. Home-based customer on workout focus NEVER gets gym photo
    const homeWorkoutHero = resolveDashboardHeroContext({
      todayDateIso: '2026-12-19',
      customerFullName: 'Fartuun Cali',
      planStartDateIso: '2026-12-10',
      activePlanTotalDays: 30,
      mealSnapshot: sampleMealSnapshot,
      todayTracker: { breakfast: true, lunch: true },
      workoutLocation: 'guri (home)',
      isRestDayToday: false,
      adaptedWorkout: sampleAdaptedWorkout,
      nextActivityKind: 'workout',
    });
    assert.equal(homeWorkoutHero.focus, 'workout');
    assert.equal(homeWorkoutHero.imageId, 'home-workout');
    assert.equal(homeWorkoutHero.primaryAction.labelSo, 'Bilow Jimicsiga');
    // Respects actual 30-day plan instead of assuming 90 days!
    assert.equal(homeWorkoutHero.dayCounterLabelSo, 'Maalinta 10 / 30');

    // 4. Outdoor-based customer gets outdoor photo, Gym customer gets gym photo
    const outdoorHero = resolveDashboardHeroContext({
      todayDateIso: '2026-12-19',
      mealSnapshot: sampleMealSnapshot,
      todayTracker: { breakfast: true, lunch: true },
      workoutLocation: 'outdoor walking',
      isRestDayToday: false,
      adaptedWorkout: sampleAdaptedWorkout,
      nextActivityKind: 'workout',
    });
    assert.equal(outdoorHero.imageId, 'outdoor-workout');

    const gymHero = resolveDashboardHeroContext({
      todayDateIso: '2026-12-19',
      mealSnapshot: sampleMealSnapshot,
      todayTracker: { breakfast: true, lunch: true },
      workoutLocation: 'gym',
      isRestDayToday: false,
      adaptedWorkout: sampleAdaptedWorkout,
      nextActivityKind: 'workout',
    });
    assert.equal(gymHero.imageId, 'gym-workout');

    // 5. Unlinked user without active plan duration NEVER shows "/ 90"
    const unlinkedHero = resolveDashboardHeroContext({
      todayDateIso: '2026-12-19',
      activePlanTotalDays: null,
      mealSnapshot: sampleMealSnapshot,
      todayTracker: {},
      adaptedWorkout: sampleAdaptedWorkout,
    });
    assert.equal(unlinkedHero.planTotalDays, null);
    assert.ok(!unlinkedHero.dayCounterLabelSo.includes('/ 90'));

    // 6. Missing asset triggers graceful gradient fallback instead of broken URL
    const missingAssetHero = resolveDashboardHeroContext({
      todayDateIso: '2026-12-19',
      mealSnapshot: sampleMealSnapshot,
      todayTracker: {},
      adaptedWorkout: sampleAdaptedWorkout,
      availableAssetIds: [],
    });
    assert.equal(missingAssetHero.imageId, 'gradient-fallback');
    assert.equal(missingAssetHero.imageUrl, null);
    assert.ok(missingAssetHero.fallbackGradientClass.includes('bg-gradient-to-br'));

    // 7. High fatigue triggers gentle Somali message & greeting varies across days
    const tiredHero = resolveDashboardHeroContext({
      todayDateIso: '2026-12-20',
      customerFullName: 'Axmed Nuur',
      mealSnapshot: sampleMealSnapshot,
      todayTracker: {
        dailyCheckin: {
          dateIso: '2026-12-20',
          mealsChecked: true,
          waterGlasses: 4,
          waterLogged: true,
          workoutStatus: 'pending',
          energyLevel: 2,
          fatigueLevel: 5,
          sorenessLevel: 4,
          recoveryStatus: 'poor',
          sleepHours: 5,
          sleepQuality: 'poor',
          updatedAt: '2026-12-20T08:00:00Z',
        },
      },
      adaptedWorkout: sampleAdaptedWorkout,
    });
    assert.equal(tiredHero.motivationalMessageSo, 'Haddii aad daalan tahay, maanta si deggan u soco.');
    assert.notEqual(tiredHero.greetingSo, foodRun1.greetingSo);

    // 8. Section banners resolve tailored photos for Maanta, Cuntada, Jimicsiga, Horumarkayga & Profile
    assert.equal(
      resolveSectionHeroImage({ section: 'maanta', todayDateIso: '2026-12-19' }).id,
      'daily-wellness',
    );
    assert.ok(
      resolveSectionHeroImage({ section: 'cuntada', todayDateIso: '2026-12-19', mealSnapshot: sampleMealSnapshot }).id.startsWith('somali-'),
    );
    assert.equal(
      resolveSectionHeroImage({ section: 'jimicsiga', todayDateIso: '2026-12-19', workoutLocation: 'home' }).id,
      'home-workout',
    );
    assert.equal(
      resolveSectionHeroImage({ section: 'jimicsiga', todayDateIso: '2026-12-19', workoutLocation: 'gym' }).id,
      'gym-workout',
    );
    assert.equal(
      resolveSectionHeroImage({ section: 'horumarkayga', todayDateIso: '2026-12-19' }).id,
      'progress-journey',
    );
    assert.equal(
      resolveSectionHeroImage({ section: 'profile', todayDateIso: '2026-12-19' }).id,
      'profile-wellness',
    );
  });

  it('computes accurate Monday-to-Sunday weekly progress using only real saved data, excludes rest days & future days from misses, and supports previous week navigation', () => {
    // Today is Saturday 2026-12-19 -> Monday is 2026-12-14, Sunday (future) is 2026-12-20
    const emptyWeek = computeWeeklyProgressSummary({
      todayDateIso: '2026-12-19',
      weekOffset: 0,
      weeklyWorkoutFrequency: 4, // Mon, Tue, Thu, Fri training; Wed, Sat, Sun rest
      plannedMealsPerDay: 3,
      waterTargetGlasses: 8,
      plannedDailyKcal: 2000,
      allTrackers: {},
    });

    assert.equal(emptyWeek.weekStartIso, '2026-12-14');
    assert.equal(emptyWeek.weekEndIso, '2026-12-20');
    assert.equal(emptyWeek.days.length, 7);
    assert.equal(emptyWeek.days[0].fullLabelSo, 'Isniin');
    assert.equal(emptyWeek.days[6].fullLabelSo, 'Axad');
    assert.equal(emptyWeek.hasAnyWeekData, false);
    assert.equal(emptyWeek.mealsCard.avgAdherencePct, null);
    assert.equal(emptyWeek.waterCard.avgDailyMl, null);
    assert.equal(emptyWeek.weightCard.latestWeightKg, null);
    assert.equal(emptyWeek.weightCard.changeKg, null);
    // Unrecorded past Monday MUST be 'no_data' (grey), NOT 'incomplete' (red failure)
    assert.equal(emptyWeek.days[0].indicators.meals, 'no_data');
    assert.equal(emptyWeek.days[0].indicators.checkin, 'no_data');
    // Future Sunday MUST be 'future', NOT failed
    assert.equal(emptyWeek.days[6].isFuture, true);
    assert.equal(emptyWeek.days[6].indicators.meals, 'future');
    assert.equal(emptyWeek.days[6].chartScorePct, null);
    // Rest day Wednesday (index 2) MUST be 'rest'
    assert.equal(emptyWeek.days[2].isRestDay, true);
    assert.equal(emptyWeek.days[2].workoutStatus, 'rest');

    // Now test with real saved records across current week AND previous week
    const trackers: Record<string, any> = {
      '1': {
        dateIso: '2026-12-10', // Previous week Thursday
        breakfast: true,
        lunch: true,
        dinner: true,
        waterGlasses: 8,
        workout: true,
        sleepHours: 7.5,
      },
      '5': {
        dateIso: '2026-12-14', // Mon (planned workout -> completed)
        breakfast: true,
        lunch: true,
        dinner: true,
        waterGlasses: 8,
        workout: true,
        sleepHours: 8,
        dailyCheckin: {
          dateIso: '2026-12-14',
          mealsChecked: true,
          waterGlasses: 8,
          waterLogged: true,
          workoutStatus: 'completed',
          energyLevel: 4,
          fatigueLevel: 2,
          sorenessLevel: 2,
          recoveryStatus: 'good',
          sleepHours: 8,
          sleepQuality: 'good',
          weightKg: 82.0,
          updatedAt: '2026-12-14T20:00:00Z',
        },
      },
      '6': {
        dateIso: '2026-12-15', // Tue (planned workout -> completed, poor recovery)
        breakfast: true,
        lunch: true,
        dinner: false,
        waterGlasses: 6,
        workout: true,
        sleepHours: 5.5,
        dailyCheckin: {
          dateIso: '2026-12-15',
          mealsChecked: true,
          waterGlasses: 6,
          waterLogged: true,
          workoutStatus: 'completed',
          energyLevel: 2,
          fatigueLevel: 4,
          sorenessLevel: 4,
          recoveryStatus: 'poor',
          sleepHours: 5.5,
          sleepQuality: 'poor',
          weightKg: 81.4,
          updatedAt: '2026-12-15T20:00:00Z',
        },
      },
      '7': {
        dateIso: '2026-12-16', // Wed (scheduled REST day!)
        breakfast: true,
        lunch: true,
        dinner: true,
        waterGlasses: 9,
        workout: false,
        sleepHours: 7.5,
        dailyCheckin: {
          dateIso: '2026-12-16',
          mealsChecked: true,
          waterGlasses: 9,
          waterLogged: true,
          workoutStatus: 'rest_day',
          energyLevel: 4,
          fatigueLevel: 2,
          sorenessLevel: 1,
          recoveryStatus: 'good',
          sleepHours: 7.5,
          sleepQuality: 'good',
          updatedAt: '2026-12-16T20:00:00Z',
        },
      },
      '8': {
        dateIso: '2026-12-17', // Thu (planned workout -> completed)
        breakfast: true,
        lunch: true,
        dinner: true,
        waterGlasses: 8,
        workout: true,
        sleepHours: 7,
        dailyCheckin: {
          dateIso: '2026-12-17',
          mealsChecked: true,
          waterGlasses: 8,
          waterLogged: true,
          workoutStatus: 'completed',
          energyLevel: 4,
          fatigueLevel: 2,
          sorenessLevel: 2,
          recoveryStatus: 'good',
          sleepHours: 7,
          sleepQuality: 'good',
          updatedAt: '2026-12-17T20:00:00Z',
        },
      },
    };

    const currentWeek = computeWeeklyProgressSummary({
      todayDateIso: '2026-12-19',
      weekOffset: 0,
      planStartDateIso: '2026-12-10',
      weeklyWorkoutFrequency: 4, // Mon, Tue, Thu, Fri = 4 planned sessions; Wed & Sat = rest; Sun = future
      plannedMealsPerDay: 3,
      waterTargetGlasses: 8,
      plannedDailyKcal: 2000,
      allTrackers: trackers,
    });

    assert.equal(currentWeek.hasAnyWeekData, true);
    assert.equal(currentWeek.recordedDaysCount, 4);
    assert.equal(currentWeek.canGoPrevWeek, true);
    assert.equal(currentWeek.canGoNextWeek, false);
    // 4 planned workouts (Mon, Tue, Thu, Fri) — Wed & Sat rest days NOT counted as missed!
    assert.equal(currentWeek.workoutCard.plannedSessions, 4);
    assert.equal(currentWeek.workoutCard.completedSessions, 3);
    assert.equal(currentWeek.workoutCard.restDays, 2);
    assert.equal(currentWeek.workoutCard.consistencyPct, 75);
    assert.equal(
      currentWeek.summarySentenceSo,
      'Toddobaadkan waxaad dhammaystirtay 3 ka mid ah 4 jimicsi oo laguu qorsheeyey.',
    );

    // Weight card computes actual change from real 2 records (82.0 -> 81.4 = -0.6)
    assert.equal(currentWeek.weightCard.startingWeightKg, 82.0);
    assert.equal(currentWeek.weightCard.latestWeightKg, 81.4);
    assert.equal(currentWeek.weightCard.changeKg, -0.6);

    // Recovery highlights Tuesday's poor recovery honestly
    assert.equal(currentWeek.recoveryCard.goodDays, 3);
    assert.equal(currentWeek.recoveryCard.poorDays, 1);
    assert.equal(currentWeek.recoveryCard.poorRecoveryDays.length, 1);
    assert.equal(currentWeek.recoveryCard.poorRecoveryDays[0].dateIso, '2026-12-15');

    // Tapping a day (e.g., Wed 2026-12-16) returns exact day data & marks check-in complete on rest day
    const wed = currentWeek.days[2];
    assert.equal(wed.dateIso, '2026-12-16');
    assert.equal(wed.workoutStatus, 'rest');
    assert.equal(wed.indicators.checkin, 'completed');
    assert.equal(wed.waterGlasses, 9);

    // Navigating to previous week resolves Mon 2026-12-07 .. Sun 2026-12-13 and picks up 2026-12-10
    const prevWeek = computeWeeklyProgressSummary({
      todayDateIso: '2026-12-19',
      weekOffset: -1,
      planStartDateIso: '2026-12-10',
      weeklyWorkoutFrequency: 4,
      plannedMealsPerDay: 3,
      waterTargetGlasses: 8,
      plannedDailyKcal: 2000,
      allTrackers: trackers,
    });
    assert.equal(prevWeek.weekStartIso, '2026-12-07');
    assert.equal(prevWeek.weekEndIso, '2026-12-13');
    assert.equal(prevWeek.canGoNextWeek, true);
    assert.equal(prevWeek.recordedDaysCount, 1);
    assert.equal(prevWeek.days[3].dateIso, '2026-12-10');
    assert.equal(prevWeek.days[3].workoutStatus, 'completed');
  });

  it('preserves original Home landing page, Onboarding questions, and untouched Book routing while keeping Smart Daily App accessible', () => {
    const empty: EntryLocationParams = {
      pass: '',
      passToken: '',
      start: false,
      quiz: false,
      home: false,
      classic: false,
      app: false,
      ref: '',
    };

    // 1. New visitor without an unlocked book lands directly on the original Home page
    assert.equal(resolveInitialClassicMode(empty, false), 'home');
    assert.equal(
      buildClassicIframeSrc('home', empty),
      '/assets/aistudio/gemini-code-1796374329003_5455ff16.html?home=1',
    );

    // 2. Explicit ?home=1 ALWAYS opens Home (never hijacked to ?start=1)
    assert.equal(resolveInitialClassicMode({ ...empty, home: true }, true), 'home');
    assert.equal(
      buildClassicIframeSrc('home', { ...empty, home: true }),
      '/assets/aistudio/gemini-code-1796374329003_5455ff16.html?home=1',
    );

    // 3. Explicit ?start=1 and ?quiz=1 open the original Onboarding / Quiz questions
    assert.equal(resolveInitialClassicMode({ ...empty, start: true }, true), 'onboarding');
    assert.equal(
      buildClassicIframeSrc('onboarding', { ...empty, start: true }),
      '/assets/aistudio/gemini-code-1796374329003_5455ff16.html?start=1',
    );
    assert.equal(resolveInitialClassicMode({ ...empty, quiz: true }, false), 'onboarding');
    assert.equal(
      buildClassicIframeSrc('onboarding', { ...empty, quiz: true }),
      '/assets/aistudio/gemini-code-1796374329003_5455ff16.html?quiz=1',
    );

    // 4. Returning customer with an unlocked book lands in the Smart Daily App; explicit ?app=1 opens Smart Daily App
    assert.equal(resolveInitialClassicMode(empty, true), 'none');
    assert.equal(resolveInitialClassicMode({ ...empty, app: true }, false), 'none');

    // 5. Opening the classic Book preserves the untouched Book HTML & pass token without leaking home=1/start=1
    assert.equal(resolveInitialClassicMode({ ...empty, pass: 'FP-TEST-123' }, true), 'book');
    assert.equal(
      buildClassicIframeSrc('book', { pass: 'FP-TEST-123', passToken: 'tok123', quiz: true, ref: 'ali' }),
      '/assets/aistudio/gemini-code-1796374329003_5455ff16.html?pass=FP-TEST-123&ref=ali#t=tok123',
    );
    assert.equal(
      buildClassicIframeSrc('book', { pass: '', passToken: '', quiz: false, ref: '' }),
      '/assets/aistudio/gemini-code-1796374329003_5455ff16.html',
    );
  });
});

// ---------------------------------------------------------------------------
// 9. STRICT SEPARATION: AUTOMATIC MEAL PLAN VS MY FOOD CHOICE
// ---------------------------------------------------------------------------

describe('Strict Separation: Automatic Meal Plan vs My Food Choice', () => {
  const goalTargets = { targetCalories: 2100, proteinGrams: 135, carbsGrams: 230, fatGrams: 65 };

  it('1) enforces one active meal-planning mode per customer with canonical mapping and unambiguous UI copy', () => {
    assert.equal(toActiveMealPlanningMode('automatic'), 'automatic_meal_plan');
    assert.equal(toActiveMealPlanningMode('automatic_meal_plan'), 'automatic_meal_plan');
    assert.equal(toActiveMealPlanningMode('my_food_choice'), 'my_food_choice');
    assert.equal(toLegacySelectionMode('automatic_meal_plan'), 'automatic');
    assert.equal(toLegacySelectionMode('my_food_choice'), 'my_food_choice');

    const autoSnap = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'automatic',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: [],
        intolerances: [],
        selectedItems: [],
      },
      goalTargets,
    );
    assert.equal(autoSnap.selectionMode, 'automatic');
    assert.equal(autoSnap.activeMealPlanningMode, 'automatic_meal_plan');

    const customSnap = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'my_food_choice',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: [],
        intolerances: [],
        selectedItems: [],
      },
      goalTargets,
    );
    assert.equal(customSnap.selectionMode, 'my_food_choice');
    assert.equal(customSnap.activeMealPlanningMode, 'my_food_choice');

    // Verify SmartMealPlanView displays the exact required onboarding question, mode banners, and separated labels
    const mealViewSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/customer/SmartMealPlanView.tsx'),
      'utf8',
    );
    assert.ok(mealViewSrc.includes('Yaa kuu dooranaya cuntadaada?'));
    assert.ok(mealViewSrc.includes('FitPlan ha ii doorto'));
    assert.ok(mealViewSrc.includes('FitPlan ayaa kuu dooranaya cuntada iyo qadarka kugu habboon.'));
    assert.ok(mealViewSrc.includes('Aniga ayaa cuntada dooranaya'));
    assert.ok(mealViewSrc.includes('Adiga ayaa dooranaya cuntada. FitPlan ayaa kuu xisaabinaya gram-ka iyo nafaqada.'));
    assert.ok(mealViewSrc.includes('FITPLAN AYAA CUNTADA DOORTAY'));
    assert.ok(mealViewSrc.includes('ADIGA AYAA CUNTADA DOORTAY'));
    assert.ok(mealViewSrc.includes('Beddel habka cuntada'));
    assert.ok(mealViewSrc.includes('Waan cunay'));
    assert.ok(mealViewSrc.includes('Ma heli karo'));
    assert.ok(mealViewSrc.includes('Ma jecli cuntadan'));
  });

  it('2) Automatic mode strictly rejects manual meal replacement and never exposes manual replacement controls', () => {
    const autoSnap = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'automatic',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: [],
        intolerances: [],
        selectedItems: [],
      },
      goalTargets,
    );

    const forbiddenManual = replaceMyFoodChoiceSlotWithLockedGrams({
      snapshot: autoSnap,
      slot: 'lunch',
      slotIndex: 1,
      itemIndex: 0,
      replacement: { kind: 'food', id: 'bariis_basmati_cooked' },
      dietSafety: { allergies: [], intolerances: [], selectionMode: 'automatic' },
    });
    assert.equal(forbiddenManual.ok, false);
    if (!forbiddenManual.ok) {
      assert.equal(forbiddenManual.reasonCode, 'manual_replacement_forbidden_in_automatic');
    }

    // Clear slot is also rejected in Automatic mode
    const forbiddenClear = clearMyFoodChoiceSlot({ snapshot: autoSnap, slotIndex: 1 });
    assert.equal(forbiddenClear.ok, false);

    // SomaliFoodCatalogModal must not show instant unconfirmed mode switch or automatic-mode "+ Ku dar" / "Isticmaal Qorshahan"
    const catalogModalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/SomaliFoodCatalogModal.tsx'),
      'utf8',
    );
    assert.ok(catalogModalSrc.includes('FITPLAN AYAA CUNTADA DOORTAY'));
    assert.ok(catalogModalSrc.includes('ADIGA AYAA CUNTADA DOORTAY'));
    assert.ok(!catalogModalSrc.includes('Isticmaal Qorshahan'));
  });

  it('3) Automatic mode handles unavailable ("Ma heli karo") & disliked ("Ma jecli cuntadan") feedback safely with Somali explanations and history', () => {
    const autoSnap = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'automatic',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: ['peanuts'],
        intolerances: ['lactose'],
        selectedItems: [],
      },
      goalTargets,
    );
    const lunchSlot = autoSnap.daySlots.find((s) => s.slotType === 'lunch');
    const originalLunch = lunchSlot?.items[0];
    assert.ok(lunchSlot && originalLunch, 'Automatic plan must assign a lunch meal');

    // A) Unavailable feedback ("Ma heli karo") with optional reason
    const unavailRes = requestAutomaticMealFeedbackReplacement({
      snapshot: autoSnap,
      slot: 'lunch',
      slotIndex: lunchSlot.slotIndex,
      feedbackType: 'unavailable',
      reason: 'Suuqa maanta ma yaallo',
      dietSafety: { allergies: ['peanuts'], intolerances: ['lactose'], selectionMode: 'automatic' },
      likedIds: [],
      dislikedIds: [],
      unavailableIds: [],
      dinnerPreference: 'light',
      dateIso: '2026-12-19',
      isCurrentSlotAlreadyConsumed: false,
    });
    assert.equal(unavailRes.ok, true);
    if (!unavailRes.ok) return;

    assert.equal(unavailRes.prescribedGramsLocked, true);
    assert.notEqual(unavailRes.replacedEntry.id, originalLunch.id);
    assert.ok(unavailRes.updatedUnavailableIds.includes(originalLunch.id));
    assert.equal(unavailRes.record.feedbackType, 'unavailable');
    assert.equal(unavailRes.record.reason, 'Suuqa maanta ma yaallo');
    assert.equal(unavailRes.record.mode, 'automatic_meal_plan');
    assert.ok(unavailRes.findingMessageSo.includes('FitPlan ayaa kuu raadinaya cunto kale oo ku habboon.'));
    assert.ok(unavailRes.explanationSo.includes('FitPlan wuxuu kuu beddelay'));
    assert.ok(unavailRes.replacedEntry.totalGrams > 0);
    assert.ok(unavailRes.replacedEntry.kcalApprox > 0);

    // B) Disliked feedback ("Ma jecli cuntadan") on the newly assigned lunch
    const dislikedRes = requestAutomaticMealFeedbackReplacement({
      snapshot: unavailRes.updatedSnapshot,
      slot: 'lunch',
      slotIndex: lunchSlot.slotIndex,
      feedbackType: 'disliked',
      reason: 'Dhadhankiisa ma jecli',
      dietSafety: { allergies: ['peanuts'], intolerances: ['lactose'], selectionMode: 'automatic' },
      likedIds: unavailRes.updatedLikedIds,
      dislikedIds: unavailRes.updatedDislikedIds,
      unavailableIds: unavailRes.updatedUnavailableIds,
      dinnerPreference: 'light',
      dateIso: '2026-12-19',
      isCurrentSlotAlreadyConsumed: true,
    });
    assert.equal(dislikedRes.ok, true);
    if (!dislikedRes.ok) return;

    assert.notEqual(dislikedRes.replacedEntry.id, unavailRes.replacedEntry.id);
    assert.notEqual(dislikedRes.replacedEntry.id, originalLunch.id);
    assert.ok(dislikedRes.updatedDislikedIds.includes(unavailRes.replacedEntry.id));
    assert.ok(dislikedRes.updatedUnavailableIds.includes(originalLunch.id));
    assert.equal(dislikedRes.appliesToFutureOnly, true);
    assert.equal(dislikedRes.record.appliesToFutureOnly, true);
    assert.ok(dislikedRes.explanationSo.includes('lama beddelin'));

    // Feedback engine MUST reject if called on a My Food Choice snapshot
    const customSnap = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'my_food_choice',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: [],
        intolerances: [],
        selectedItems: [{ key: 'food:bariis_basmati_cooked', kind: 'food', id: 'bariis_basmati_cooked', slot: 'lunch', grams: 220 }],
      },
      goalTargets,
    );
    const wrongModeFeedback = requestAutomaticMealFeedbackReplacement({
      snapshot: customSnap,
      slot: 'lunch',
      slotIndex: 1,
      feedbackType: 'unavailable',
      dietSafety: { allergies: [], intolerances: [], selectionMode: 'my_food_choice' },
    });
    assert.equal(wrongModeFeedback.ok, false);
    if (!wrongModeFeedback.ok) {
      assert.equal(wrongModeFeedback.reasonCode, 'not_automatic_mode');
    }
  });

  it('4, 5, 6, 7) My Food Choice lets customer pick/replace/clear meals, locks FitPlan grams & recalculates macros, and keeps empty slots honestly empty ("Cunto dooro.")', () => {
    // Empty initial My Food Choice snapshot -> all slots MUST be empty with "Cunto dooro." (never auto-filled!)
    const emptyCustom = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'my_food_choice',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: [],
        intolerances: [],
        selectedItems: [],
      },
      goalTargets,
    );
    assert.equal(emptyCustom.daySlots.length, 3);
    for (const slot of emptyCustom.daySlots) {
      assert.equal(slot.isEmpty, true);
      assert.equal(slot.items.length, 0);
      assert.equal(slot.emptyReason, 'Cunto dooro.');
    }
    assert.equal(emptyCustom.dailyTotals.kcal, 0);

    // Customer selects ONLY breakfast food name -> FitPlan calculates & locks grams, lunch & dinner stay empty!
    const breakfastSlotIdx = emptyCustom.daySlots[0].slotIndex;
    const pickBreakfast = replaceMyFoodChoiceSlotWithLockedGrams({
      snapshot: emptyCustom,
      slot: 'breakfast',
      slotIndex: breakfastSlotIdx,
      itemIndex: 0,
      replacement: { kind: 'recipe', id: 'canjeero_whole_wheat_ukun' },
      dietSafety: { allergies: [], intolerances: [], selectionMode: 'my_food_choice' },
    });
    assert.equal(pickBreakfast.ok, true);
    if (!pickBreakfast.ok) return;

    assert.equal(pickBreakfast.prescribedGramsLocked, true);
    assert.ok(pickBreakfast.replacedEntry.totalGrams > 0);
    assert.ok(pickBreakfast.replacedEntry.kcalApprox > 0);
    assert.equal(pickBreakfast.updatedSnapshot.daySlots[0].isEmpty, false);
    assert.equal(pickBreakfast.updatedSnapshot.daySlots[1].isEmpty, true);
    assert.equal(pickBreakfast.updatedSnapshot.daySlots[1].emptyReason, 'Cunto dooro.');
    assert.equal(pickBreakfast.updatedSnapshot.daySlots[2].isEmpty, true);
    assert.equal(pickBreakfast.updatedSnapshot.daySlots[2].emptyReason, 'Cunto dooro.');
    assert.equal(pickBreakfast.updatedSelectedItems.length, 1);

    // Customer replaces breakfast with a different meal -> FitPlan recalculates grams & daily totals
    const swapBreakfast = replaceMyFoodChoiceSlotWithLockedGrams({
      snapshot: pickBreakfast.updatedSnapshot,
      slot: 'breakfast',
      slotIndex: breakfastSlotIdx,
      itemIndex: 0,
      replacement: { kind: 'recipe', id: 'boorash_miro' },
      dietSafety: { allergies: [], intolerances: [], selectionMode: 'my_food_choice' },
      existingSelectedItems: pickBreakfast.updatedSelectedItems,
    });
    assert.equal(swapBreakfast.ok, true);
    if (!swapBreakfast.ok) return;
    assert.equal(swapBreakfast.prescribedGramsLocked, true);
    assert.equal(swapBreakfast.replacedEntry.id, 'boorash_miro');
    assert.equal(swapBreakfast.updatedSnapshot.dailyTotals.kcal, swapBreakfast.replacedEntry.kcalApprox);

    // Customer clears breakfast slot -> returns honestly to empty ("Cunto dooro.") with zero kcal
    const cleared = clearMyFoodChoiceSlot({
      snapshot: swapBreakfast.updatedSnapshot,
      slotIndex: breakfastSlotIdx,
      existingSelectedItems: swapBreakfast.updatedSelectedItems,
    });
    assert.equal(cleared.ok, true);
    assert.equal(cleared.updatedSnapshot.daySlots[0].isEmpty, true);
    assert.equal(cleared.updatedSnapshot.daySlots[0].emptyReason, 'Cunto dooro.');
    assert.equal(cleared.updatedSnapshot.dailyTotals.kcal, 0);
    assert.equal(cleared.updatedSelectedItems.length, 0);

    // Neither SmartMealPlanView nor SomaliFoodCatalogModal allows customer editing of prescribed grams
    const mealViewSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/customer/SmartMealPlanView.tsx'),
      'utf8',
    );
    assert.ok(!mealViewSrc.includes('updateGrams') && !mealViewSrc.includes('setPrescribedGrams'));
    const catalogModalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/SomaliFoodCatalogModal.tsx'),
      'utf8',
    );
    assert.ok(catalogModalSrc.includes('const lockPrescribedGrams = payload?.lockPrescribedGrams !== false'));
  });

  it('8) enforces allergy hard blocks and intolerance rules in both Automatic and My Food Choice modes', () => {
    const customSnap = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'my_food_choice',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: ['fish', 'peanuts'],
        intolerances: ['lactose'],
        selectedItems: [],
      },
      goalTargets,
    );

    // Hard allergy block in My Food Choice (fish recipe)
    const fishBlocked = replaceMyFoodChoiceSlotWithLockedGrams({
      snapshot: customSnap,
      slot: 'dinner',
      slotIndex: 2,
      itemIndex: 0,
      replacement: { kind: 'recipe', id: 'dinner_grilled_fish_salad' },
      dietSafety: { allergies: ['fish', 'peanuts'], intolerances: ['lactose'], selectionMode: 'my_food_choice' },
    });
    assert.equal(fishBlocked.ok, false);
    if (!fishBlocked.ok) {
      assert.equal(fishBlocked.reasonCode, 'allergy_blocked');
      assert.ok(fishBlocked.alternatives.length >= 1);
    }

    // Automatic plan & feedback replacement must NEVER select fish, peanuts, or lactose-containing meals
    const autoSnap = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'automatic',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: ['fish', 'peanuts'],
        intolerances: ['lactose'],
        selectedItems: [],
      },
      goalTargets,
    );
    const dinnerSlotIdx = autoSnap.daySlots.find((s) => s.slotType === 'dinner')?.slotIndex;
    const feedbackSwap = requestAutomaticMealFeedbackReplacement({
      snapshot: autoSnap,
      slot: 'dinner',
      slotIndex: dinnerSlotIdx,
      feedbackType: 'unavailable',
      dietSafety: { allergies: ['fish', 'peanuts'], intolerances: ['lactose'], selectionMode: 'automatic' },
      dinnerPreference: 'light',
    });
    assert.equal(feedbackSwap.ok, true);
    if (feedbackSwap.ok) {
      if (feedbackSwap.replacedEntry.kind === 'recipe') {
        const res = filterMealsForSafety([feedbackSwap.replacedEntry.id], {
          allergies: ['fish', 'peanuts'],
          intolerances: ['lactose'],
          selectionMode: 'automatic',
        });
        assert.equal(res.allowed.length, 1);
      } else {
        const safetyCheck = evaluateFoodItemSafety(feedbackSwap.replacedEntry.id, {
          allergies: ['fish', 'peanuts'],
          intolerances: ['lactose'],
          selectionMode: 'automatic',
        });
        assert.equal(safetyCheck.blockedAllergy, null);
        assert.equal(safetyCheck.intolHits.length, 0);
      }
    }
  });

  it('9 & 10) mode switching requires confirmation, preserves historical consumed records & preferences, keeps unselected My Food Choice slots empty, and bumps plan version', () => {
    const existingTrackers: Record<string, ExtendedDayTrackerEntry> = {
      '1': {
        dateIso: '2026-12-17',
        breakfast: true,
        lunch: true,
        dinner: true,
        waterGlasses: 8,
        workout: true,
        consumedMeals: {
          breakfast: {
            slot: 'breakfast',
            plannedFoodId: 'canjeero_whole_wheat_ukun',
            plannedFoodTitle: 'Canjeero & Ukun',
            plannedGrams: 260,
            consumedGrams: 260,
            plannedKcal: 520,
            consumedKcal: 520,
            consumedProteinG: 26,
            consumedCarbsG: 64,
            consumedFatG: 16,
            status: 'completed',
            updatedAt: '2026-12-17T08:00:00Z',
          },
        },
      },
      '3': {
        dateIso: '2026-12-19',
        breakfast: true, // Today's breakfast already eaten!
        lunch: false,
        dinner: false,
        waterGlasses: 4,
        workout: false,
      },
    };
    const trackersBeforeJson = JSON.stringify(existingTrackers);

    // Unconfirmed switch MUST be rejected
    const unconfirmed = switchMealPlanningModeSafely({
      currentMode: 'automatic_meal_plan',
      targetMode: 'my_food_choice',
      confirmed: false,
      currentPlanVersionNum: 2,
      frequency: 3,
      dinnerPreference: 'light',
      allergies: ['peanuts'],
      otherAllergyText: '',
      intolerances: ['lactose'],
      likedIds: ['bariis_hilib_ari'],
      dislikedIds: ['baasto_suugo'],
      unavailableIds: ['kalluun_grilled'],
      customSelectedItems: [],
      goalSummary: goalTargets,
      allTrackers: existingTrackers,
      todayDayNum: 3,
    });
    assert.equal(unconfirmed.ok, false);
    if (!unconfirmed.ok) {
      assert.equal(unconfirmed.reasonCode, 'confirmation_required');
    }

    // Confirmed switch Automatic -> My Food Choice
    const toCustom = switchMealPlanningModeSafely({
      currentMode: 'automatic_meal_plan',
      targetMode: 'my_food_choice',
      confirmed: true,
      currentPlanVersionNum: 2,
      frequency: 3,
      dinnerPreference: 'light',
      allergies: ['peanuts'],
      otherAllergyText: '',
      intolerances: ['lactose'],
      likedIds: ['bariis_hilib_ari'],
      dislikedIds: ['baasto_suugo'],
      unavailableIds: ['kalluun_grilled'],
      customSelectedItems: [],
      goalSummary: goalTargets,
      allTrackers: existingTrackers,
      todayDayNum: 3,
    });
    assert.equal(toCustom.ok, true);
    if (!toCustom.ok) return;

    assert.equal(toCustom.activeMealPlanningMode, 'my_food_choice');
    assert.equal(toCustom.selectionMode, 'my_food_choice');
    assert.equal(toCustom.versionRecord.versionNum, 3);
    assert.equal(toCustom.versionRecord.fromMode, 'automatic_meal_plan');
    assert.equal(toCustom.versionRecord.toMode, 'my_food_choice');
    assert.equal(toCustom.versionRecord.preservedHistoricalDaysCount, 2);
    assert.equal(toCustom.versionRecord.todayCompletedMealsPreserved, true);
    // Preferences fully preserved
    assert.deepEqual(toCustom.preservedPreferences.allergies, ['peanuts']);
    assert.deepEqual(toCustom.preservedPreferences.intolerances, ['lactose']);
    assert.deepEqual(toCustom.preservedPreferences.likedIds, ['bariis_hilib_ari']);
    assert.deepEqual(toCustom.preservedPreferences.dislikedIds, ['baasto_suugo']);
    assert.deepEqual(toCustom.preservedPreferences.unavailableIds, ['kalluun_grilled']);
    // Unselected My Food Choice slots remain honestly empty ("Cunto dooro.") — NEVER leaked from Automatic!
    assert.ok(toCustom.updatedSnapshot.daySlots.every((ds) => ds.isEmpty && ds.emptyReason === 'Cunto dooro.'));
    // Past & today's tracker records untouched
    assert.equal(JSON.stringify(existingTrackers), trackersBeforeJson);

    // Confirmed switch back My Food Choice -> Automatic generates fresh safe meals & bumps version to 4
    const backToAuto = switchMealPlanningModeSafely({
      currentMode: 'my_food_choice',
      targetMode: 'automatic_meal_plan',
      confirmed: true,
      currentPlanVersionNum: toCustom.versionRecord.versionNum,
      frequency: 3,
      dinnerPreference: 'light',
      allergies: toCustom.preservedPreferences.allergies,
      otherAllergyText: toCustom.preservedPreferences.otherAllergyText,
      intolerances: toCustom.preservedPreferences.intolerances,
      likedIds: toCustom.preservedPreferences.likedIds,
      dislikedIds: toCustom.preservedPreferences.dislikedIds,
      unavailableIds: toCustom.preservedPreferences.unavailableIds,
      customSelectedItems: [
        { key: 'food:bariis_basmati_cooked', kind: 'food', id: 'bariis_basmati_cooked', slot: 'lunch', grams: 240 },
      ],
      goalSummary: goalTargets,
      allTrackers: existingTrackers,
      todayDayNum: 3,
    });
    assert.equal(backToAuto.ok, true);
    if (!backToAuto.ok) return;

    assert.equal(backToAuto.activeMealPlanningMode, 'automatic_meal_plan');
    assert.equal(backToAuto.versionRecord.versionNum, 4);
    assert.ok(backToAuto.updatedSnapshot.daySlots.every((ds) => !ds.isEmpty && ds.items.length >= 1));
    assert.equal(backToAuto.preservedCustomSelectedItems.length, 1);
    assert.equal(JSON.stringify(existingTrackers), trackersBeforeJson);
  });

  it('11) keeps Maanta, Buugga, tracking, and Offline PDF synchronized across Automatic and My Food Choice snapshots', () => {
    // Verify Book HTML remains wired to resolvedPlanSnapshot for both modes
    const bookHtml = fs.readFileSync(
      path.resolve(process.cwd(), 'public/assets/aistudio/gemini-code-1796374329003_5455ff16.html'),
      'utf8',
    );
    assert.ok(bookHtml.includes('FITPLAN_FOOD_CATALOG_SAVED'));
    assert.ok(bookHtml.includes('FITPLAN_FOOD_CATALOG_HYDRATED'));
    assert.ok(bookHtml.includes('resolvedPlanSnapshot'));

    // Build a My Food Choice plan with breakfast selected & lunch empty, then extractSelectedEntriesFromSnapshot
    const startSnap = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'my_food_choice',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: [],
        intolerances: [],
        selectedItems: [],
      },
      goalTargets,
    );
    const chosen = replaceMyFoodChoiceSlotWithLockedGrams({
      snapshot: startSnap,
      slot: 'breakfast',
      slotIndex: startSnap.daySlots[0].slotIndex,
      itemIndex: 0,
      replacement: { kind: 'recipe', id: 'canjeero_whole_wheat_ukun' },
      dietSafety: { allergies: [], intolerances: [], selectionMode: 'my_food_choice' },
    });
    assert.equal(chosen.ok, true);
    if (!chosen.ok) return;

    const extracted = extractSelectedEntriesFromSnapshot(chosen.updatedSnapshot);
    assert.equal(extracted.length, 1);
    assert.equal(extracted[0].id, 'canjeero_whole_wheat_ukun');
    assert.equal(extracted[0].slot, 'breakfast');
    // Rebuilding snapshot from extracted entries keeps identical meal IDs and honest empty slots
    const rebuilt = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: 'my_food_choice',
        frequency: 3,
        dinnerPreference: 'light',
        allergies: [],
        intolerances: [],
        selectedItems: extracted,
      },
      goalTargets,
    );
    assert.equal(rebuilt.pools.breakfast[0].id, chosen.updatedSnapshot.pools.breakfast[0].id);
    assert.equal(rebuilt.pools.lunch.length, 0);
    assert.equal(rebuilt.daySlots[1].emptyReason, 'Cunto dooro.');
    // Provisional / estimated quality label preservation
    assert.equal(rebuilt.hasEstimatedOrProvisional, chosen.updatedSnapshot.hasEstimatedOrProvisional);
  });

  it('12) preserves legacy customer compatibility and versions meal mode switches in plan_versions via POST /api/passes/meal-mode-version', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitplan-mealmode-api-'));
    const prevSecret = process.env.FITPLAN_TOKEN_SECRET;
    process.env.FITPLAN_TOKEN_SECRET = 'test_meal_mode_secret_key_for_fitplan_2026_!@#';
    let server: http.Server | null = null;
    try {
      const { createFitPlanApp } = await import('../server');
      const created = await createFitPlanApp({ dataDir: tmpDir, disableExternalAi: true });
      server = http.createServer(created.app);
      await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
      const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

      // 1. Setup admin, submit manual payment, and approve pass to obtain real passCode + passToken
      const setupRes = await fetch(`${baseUrl}/api/admin/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'MealModePass123!' }),
      });
      assert.equal(setupRes.status, 200);
      const { token: adminToken } = await setupRes.json();

      const payRes = await fetch(`${baseUrl}/api/payments/manual/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: '3m',
          senderPhone: '0615445566',
          customerName: 'Amina Cali',
          profileSnapshot: {
            dob: '1995-04-12',
            gender: 'dumar',
            weightKg: 68,
            heightCm: 164,
            activityLevel: 'moderate',
            goal: 'dhimis',
          },
        }),
      });
      assert.equal(payRes.status, 200);
      const payJson = await payRes.json();
      assert.ok(payJson.referenceId && payJson.orderToken);

      const approveRes = await fetch(`${baseUrl}/api/admin/orders/${encodeURIComponent(payJson.referenceId)}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({}),
      });
      assert.equal(approveRes.status, 200);

      const statusRes = await fetch(`${baseUrl}/api/payments/status/${encodeURIComponent(payJson.referenceId)}`, {
        headers: { 'x-order-token': payJson.orderToken },
      });
      assert.equal(statusRes.status, 200);
      const statusJson = await statusRes.json();
      const passCode: string = statusJson.pass?.passCode;
      const accessToken: string = statusJson.pass?.passToken;
      assert.ok(passCode && accessToken);

      // 2. Unauthorized request MUST fail with 401
      const unauthRes = await fetch(`${baseUrl}/api/passes/meal-mode-version`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-pass-token': 'invalid-token' },
        body: JSON.stringify({
          passCode,
          passToken: 'invalid-token',
          activeMealPlanningMode: 'my_food_choice',
        }),
      });
      assert.equal(unauthRes.status, 401);

      // 3. Invalid mode MUST fail with 400
      const badModeRes = await fetch(`${baseUrl}/api/passes/meal-mode-version`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-pass-token': accessToken },
        body: JSON.stringify({
          passCode,
          passToken: accessToken,
          activeMealPlanningMode: 'mixed_invalid_mode',
        }),
      });
      assert.equal(badModeRes.status, 400);

      // 4. First valid mode version switch -> inserts ACTIVE version_num = 1
      const switch1Res = await fetch(`${baseUrl}/api/passes/meal-mode-version`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-pass-token': accessToken },
        body: JSON.stringify({
          passCode,
          passToken: accessToken,
          activeMealPlanningMode: 'automatic_meal_plan',
          previousMode: 'my_food_choice',
          note: 'Initial switch to Automatic',
          snapshotSummary: { frequency: 3, dailyKcal: 1850 },
        }),
      });
      assert.equal(switch1Res.status, 200);
      const switch1Json = await switch1Res.json();
      assert.equal(switch1Json.success, true);
      assert.equal(switch1Json.activeMealPlanningMode, 'automatic_meal_plan');
      assert.equal(switch1Json.versionNum, 1);

      // 5. Second valid mode version switch -> archives v1 and inserts ACTIVE version_num = 2
      const switch2Res = await fetch(`${baseUrl}/api/passes/meal-mode-version`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-pass-token': accessToken },
        body: JSON.stringify({
          passCode,
          passToken: accessToken,
          activeMealPlanningMode: 'my_food_choice',
          previousMode: 'automatic_meal_plan',
          note: 'Confirmed switch to My Food Choice',
          snapshotSummary: { frequency: 3, dailyKcal: 0 },
        }),
      });
      assert.equal(switch2Res.status, 200);
      const switch2Json = await switch2Res.json();
      assert.equal(switch2Json.success, true);
      assert.equal(switch2Json.activeMealPlanningMode, 'my_food_choice');
      assert.equal(switch2Json.versionNum, 2);

      // 6. Verify DB rows directly: v1 is ARCHIVED, v2 is ACTIVE, and pass profile stores activeMealPlanningMode
      const versions = await created.db.all<{ version_num: number; status: string; source: string }>(
        'SELECT version_num, status, source FROM plan_versions WHERE pass_code = ? ORDER BY version_num ASC',
        [passCode],
      );
      assert.equal(versions.length, 2);
      assert.equal(versions[0].version_num, 1);
      assert.equal(versions[0].status, 'ARCHIVED');
      assert.equal(versions[0].source, 'meal_mode_switch');
      assert.equal(versions[1].version_num, 2);
      assert.equal(versions[1].status, 'ACTIVE');
      assert.equal(versions[1].source, 'meal_mode_switch');

      const passRow = await created.db.get<{ profile_json: string }>(
        'SELECT profile_json FROM plan_passes WHERE pass_code = ?',
        [passCode],
      );
      const savedProfile = JSON.parse(passRow?.profile_json || '{}');
      assert.equal(savedProfile.activeMealPlanningMode, 'my_food_choice');
      assert.equal(savedProfile.mealModeVersionNum, 2);
    } finally {
      if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
      if (prevSecret !== undefined) process.env.FITPLAN_TOKEN_SECRET = prevSecret;
      else delete process.env.FITPLAN_TOKEN_SECRET;
      if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

// ---------------------------------------------------------------------------
// WAAFIPAY STEP 2: GUARDED, ADDITIVE DATABASE MIGRATION PREPARATION TESTS
// ---------------------------------------------------------------------------

describe('WaafiPay Step 2 — Guarded Additive Database Migration', () => {
  const EXPECTED_COLUMN_NAMES = [
    'gateway_env',
    'gateway_state',
    'gateway_response_code',
    'gateway_error_code',
    'issuer_transaction_id',
    'idempotency_key_hash',
    'webhook_event_id',
    'reconciled_at',
  ];

  async function withTempSqliteDb(
    fn: (ctx: { db: Awaited<ReturnType<typeof createFitPlanDb>>; tmpDir: string }) => Promise<void>,
  ) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitplan-waafipay-step2-'));
    const prevDbClient = process.env.DB_CLIENT;
    const prevDbHost = process.env.DB_HOST;
    const prevMysqlHost = process.env.MYSQL_HOST;
    const prevDataDir = process.env.FITPLAN_DATA_DIR;
    process.env.DB_CLIENT = 'sqlite';
    process.env.FITPLAN_DATA_DIR = tmpDir;
    delete process.env.DB_HOST;
    delete process.env.MYSQL_HOST;
    try {
      const db = await createFitPlanDb(tmpDir);
      await fn({ db, tmpDir });
    } finally {
      if (prevDbClient !== undefined) process.env.DB_CLIENT = prevDbClient;
      else delete process.env.DB_CLIENT;
      if (prevDbHost !== undefined) process.env.DB_HOST = prevDbHost;
      else delete process.env.DB_HOST;
      if (prevMysqlHost !== undefined) process.env.MYSQL_HOST = prevMysqlHost;
      else delete process.env.MYSQL_HOST;
      if (prevDataDir !== undefined) process.env.FITPLAN_DATA_DIR = prevDataDir;
      else delete process.env.FITPLAN_DATA_DIR;
      if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  function insertSampleHistoricalOrder(
    overrides: Partial<{
      id: string;
      reference_id: string;
      plan_id: string;
      amount_usd: number;
      payment_method: string;
      status: string;
      external_tx_id: string | null;
      customer_note: string;
    }> = {},
  ) {
    const now = '2026-12-01T10:00:00.000Z';
    return {
      id: overrides.id ?? 'ord_hist_1',
      reference_id: overrides.reference_id ?? 'FP-HIST-001',
      plan_id: overrides.plan_id ?? '3_months',
      amount_usd: overrides.amount_usd ?? 10,
      payment_method: overrides.payment_method ?? 'manual',
      customer_name: 'Amina Hassan',
      sender_phone: '0615000111',
      receiver_number: '0615999000',
      customer_note: overrides.customer_note ?? 'Historical manual transfer',
      goal: 'fat_loss',
      external_tx_id: overrides.external_tx_id ?? 'MAN-TX-1001',
      status: overrides.status ?? 'PENDING_VERIFICATION',
      rejection_reason: '',
      verified_by: '',
      profile_snapshot: JSON.stringify({ name: 'Amina Hassan' }),
      referral_code: 'REF10',
      created_at: now,
      updated_at: now,
    };
  }

  it('1. generates additive MySQL migration SQL without destructive statements', () => {
    const plan = buildWaafiPayMigrationPlan({
      dialect: 'mysql',
      existingOrderColumns: ['id', 'reference_id', 'plan_id', 'amount_usd', 'payment_method', 'status'],
      existingOrderIndexes: ['PRIMARY', 'idx_payment_orders_status', 'idx_payment_orders_created_at'],
      webhookTableExists: false,
      existingWebhookIndexes: [],
    });

    assert.equal(plan.dialect, 'mysql');
    assert.deepEqual(
      plan.columnsToAdd.map((c) => c.name),
      EXPECTED_COLUMN_NAMES,
    );
    assert.equal(plan.createWebhookEventsTable, true);
    assert.equal(plan.skippedColumns.length, 0);

    for (const col of WAAFIPAY_PAYMENT_ORDER_COLUMNS) {
      const colSql = buildWaafiPayOrderColumnSql('mysql', col);
      assert.match(colSql, new RegExp(`^ALTER TABLE payment_orders ADD COLUMN ${col.name} VARCHAR\\(\\d+\\) NULL$`));
      assert.ok(plan.statements.includes(colSql));
    }

    const tableSql = buildWaafiPayWebhookEventsTableSql('mysql');
    assert.match(tableSql, /CREATE TABLE IF NOT EXISTS payment_webhook_events/i);
    assert.match(tableSql, /UNIQUE KEY uq_payment_webhook_events_event_id \(event_id\)/i);
    assert.match(tableSql, new RegExp(`INDEX ${WAAFIPAY_WEBHOOK_REF_INDEX_NAME} \\(reference_id\\)`, 'i'));
    assert.match(tableSql, new RegExp(`INDEX ${WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME} \\(processing_status\\)`, 'i'));
    assert.match(tableSql, /ENGINE=InnoDB/i);
    assert.match(tableSql, /utf8mb4/i);

    assert.ok(
      plan.statements.some((s) =>
        s.includes(`CREATE UNIQUE INDEX ${WAAFIPAY_IDEMPOTENCY_INDEX_NAME} ON payment_orders (idempotency_key_hash)`),
      ),
    );

    const joined = plan.statements.join('\n').toUpperCase();
    assert.doesNotMatch(joined, /\bDROP\b|\bTRUNCATE\b|\bDELETE\b|\bUPDATE\b/);
  });

  it('2. generates additive SQLite migration SQL with inline UNIQUE event_id and partial unique index', () => {
    const plan = buildWaafiPayMigrationPlan({
      dialect: 'sqlite',
      existingOrderColumns: ['id', 'reference_id', 'plan_id', 'amount_usd', 'payment_method', 'status'],
      existingOrderIndexes: ['idx_payment_orders_status', 'idx_payment_orders_created_at'],
      webhookTableExists: false,
      existingWebhookIndexes: [],
    });

    assert.equal(plan.dialect, 'sqlite');
    assert.deepEqual(
      plan.columnsToAdd.map((c) => c.name),
      EXPECTED_COLUMN_NAMES,
    );
    assert.equal(plan.createWebhookEventsTable, true);

    for (const col of WAAFIPAY_PAYMENT_ORDER_COLUMNS) {
      const colSql = buildWaafiPayOrderColumnSql('sqlite', col);
      assert.equal(colSql, `ALTER TABLE payment_orders ADD COLUMN ${col.name} TEXT NULL`);
      assert.ok(plan.statements.includes(colSql));
    }

    const tableSql = buildWaafiPayWebhookEventsTableSql('sqlite');
    assert.match(tableSql, /CREATE TABLE IF NOT EXISTS payment_webhook_events/i);
    assert.match(tableSql, /event_id TEXT UNIQUE NOT NULL/i);

    assert.ok(
      plan.statements.includes(
        `CREATE INDEX IF NOT EXISTS ${WAAFIPAY_WEBHOOK_REF_INDEX_NAME} ON ${WAAFIPAY_WEBHOOK_EVENTS_TABLE}(reference_id)`,
      ),
    );
    assert.ok(
      plan.statements.includes(
        `CREATE INDEX IF NOT EXISTS ${WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME} ON ${WAAFIPAY_WEBHOOK_EVENTS_TABLE}(processing_status)`,
      ),
    );
    assert.ok(
      plan.statements.includes(
        `CREATE UNIQUE INDEX IF NOT EXISTS ${WAAFIPAY_IDEMPOTENCY_INDEX_NAME} ON payment_orders(idempotency_key_hash) WHERE idempotency_key_hash IS NOT NULL AND idempotency_key_hash <> ''`,
      ),
    );

    const joined = plan.statements.join('\n').toUpperCase();
    assert.doesNotMatch(joined, /\bDROP\b|\bTRUNCATE\b|\bDELETE\b|\bUPDATE\b/);
  });

  it('3. preserves existing payment_orders records unchanged and sets new columns to NULL', async () => {
    await withTempSqliteDb(async ({ db }) => {
      const manual = insertSampleHistoricalOrder({
        id: 'ord_man_1',
        reference_id: 'FP-MAN-1',
        plan_id: '1_month',
        amount_usd: 5,
        payment_method: 'manual',
        status: 'APPROVED',
        external_tx_id: 'MAN-001',
      });
      const evc = insertSampleHistoricalOrder({
        id: 'ord_evc_1',
        reference_id: 'FP-EVC-1',
        plan_id: '6_months',
        amount_usd: 15,
        payment_method: 'evc_api',
        status: 'PENDING_VERIFICATION',
        external_tx_id: 'EVC-001',
      });

      const insertSql = `INSERT INTO payment_orders (
        id, reference_id, plan_id, amount_usd, payment_method, customer_name,
        sender_phone, receiver_number, customer_note, goal, external_tx_id,
        status, rejection_reason, verified_by, profile_snapshot, referral_code,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

      for (const rec of [manual, evc]) {
        await db.run(insertSql, [
          rec.id,
          rec.reference_id,
          rec.plan_id,
          rec.amount_usd,
          rec.payment_method,
          rec.customer_name,
          rec.sender_phone,
          rec.receiver_number,
          rec.customer_note,
          rec.goal,
          rec.external_tx_id,
          rec.status,
          rec.rejection_reason,
          rec.verified_by,
          rec.profile_snapshot,
          rec.referral_code,
          rec.created_at,
          rec.updated_at,
        ]);
      }

      const result = await runWaafiPayDatabaseMigration(db, {
        authorized: true,
        targetLabel: 'test-sqlite-preserve',
      });
      assert.equal(result.applied, true);
      assert.equal(result.createdWebhookEventsTable, true);
      assert.deepEqual(result.addedColumns, EXPECTED_COLUMN_NAMES);

      const rows = await db.all<Record<string, unknown>>(
        'SELECT * FROM payment_orders ORDER BY id ASC',
      );
      assert.equal(rows.length, 2);

      const evcAfter = rows.find((r) => r.id === 'ord_evc_1')!;
      const manAfter = rows.find((r) => r.id === 'ord_man_1')!;

      assert.equal(manAfter.reference_id, 'FP-MAN-1');
      assert.equal(manAfter.plan_id, '1_month');
      assert.equal(manAfter.amount_usd, 5);
      assert.equal(manAfter.payment_method, 'manual');
      assert.equal(manAfter.status, 'APPROVED');
      assert.equal(manAfter.external_tx_id, 'MAN-001');

      assert.equal(evcAfter.reference_id, 'FP-EVC-1');
      assert.equal(evcAfter.plan_id, '6_months');
      assert.equal(evcAfter.amount_usd, 15);
      assert.equal(evcAfter.payment_method, 'evc_api');
      assert.equal(evcAfter.status, 'PENDING_VERIFICATION');
      assert.equal(evcAfter.external_tx_id, 'EVC-001');

      for (const col of EXPECTED_COLUMN_NAMES) {
        assert.equal(manAfter[col], null, `expected ${col} to be null on existing manual record`);
        assert.equal(evcAfter[col], null, `expected ${col} to be null on existing evc record`);
      }
    });
  });

  it('4. does not add columns that already exist on payment_orders', async () => {
    const plan = buildWaafiPayMigrationPlan({
      dialect: 'mysql',
      existingOrderColumns: ['id', 'reference_id', 'gateway_env', 'gateway_state', 'reconciled_at'],
      existingOrderIndexes: [],
      webhookTableExists: false,
      existingWebhookIndexes: [],
    });
    assert.deepEqual(plan.skippedColumns, ['gateway_env', 'gateway_state', 'reconciled_at']);
    assert.deepEqual(
      plan.columnsToAdd.map((c) => c.name),
      [
        'gateway_response_code',
        'gateway_error_code',
        'issuer_transaction_id',
        'idempotency_key_hash',
        'webhook_event_id',
      ],
    );

    await withTempSqliteDb(async ({ db }) => {
      await db.run('ALTER TABLE payment_orders ADD COLUMN gateway_env TEXT NULL');
      await db.run('ALTER TABLE payment_orders ADD COLUMN issuer_transaction_id TEXT NULL');

      const res = await runWaafiPayDatabaseMigration(db, { authorized: true });
      assert.equal(res.applied, true);
      assert.deepEqual(res.skippedColumns, ['gateway_env', 'issuer_transaction_id']);
      assert.equal(res.addedColumns.includes('gateway_env'), false);
      assert.equal(res.addedColumns.includes('issuer_transaction_id'), false);
      assert.equal(res.addedColumns.length, 6);
    });
  });

  it('5. is idempotent when called multiple times', async () => {
    await withTempSqliteDb(async ({ db }) => {
      const first = await runWaafiPayDatabaseMigration(db, { authorized: true });
      assert.equal(first.applied, true);
      assert.equal(first.addedColumns.length, 8);
      assert.equal(first.createdWebhookEventsTable, true);

      const second = await runWaafiPayDatabaseMigration(db, { authorized: true });
      assert.equal(second.applied, false);
      assert.deepEqual(second.addedColumns, []);
      assert.deepEqual(second.skippedColumns, EXPECTED_COLUMN_NAMES);
      assert.equal(second.createdWebhookEventsTable, false);
      assert.deepEqual(second.createdIndexes, []);
      assert.deepEqual(second.plannedStatements, []);
    });
  });

  it('6. enforces unique event_id constraint on payment_webhook_events', async () => {
    await withTempSqliteDb(async ({ db }) => {
      await runWaafiPayDatabaseMigration(db, { authorized: true });
      const now = '2026-12-20T10:00:00.000Z';
      const sql = `INSERT INTO ${WAAFIPAY_WEBHOOK_EVENTS_TABLE} (
        id, event_id, gateway_env, reference_id, event_type, payload_hash,
        processing_status, received_at, processed_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

      await db.run(sql, ['wh_1', 'evt_unique_100', 'sandbox', 'FP-100', 'payment_update', 'hash_a', 'RECEIVED', now, null, now]);

      await assert.rejects(
        () =>
          db.run(sql, ['wh_2', 'evt_unique_100', 'sandbox', 'FP-100', 'payment_update', 'hash_a', 'RECEIVED', now, null, now]),
        /UNIQUE constraint failed/i,
      );
    });
  });

  it('7. handles duplicate webhook event insertion safely via insertPaymentWebhookEventIfAbsent', async () => {
    await withTempSqliteDb(async ({ db }) => {
      await runWaafiPayDatabaseMigration(db, { authorized: true });
      const now = '2026-12-20T11:00:00.000Z';

      const first = await insertPaymentWebhookEventIfAbsent(db, {
        id: 'wh_row_1',
        event_id: 'evt_dedup_1',
        gateway_env: 'sandbox',
        reference_id: 'FP-DEDUP-1',
        event_type: 'purchase_notification',
        payload_hash: 'sha256:abc',
        received_at: now,
        created_at: now,
      });
      assert.deepEqual(first, { inserted: true });

      const second = await insertPaymentWebhookEventIfAbsent(db, {
        id: 'wh_row_2',
        event_id: 'evt_dedup_1',
        gateway_env: 'sandbox',
        reference_id: 'FP-DEDUP-1',
        event_type: 'purchase_notification',
        payload_hash: 'sha256:abc',
        received_at: now,
        created_at: now,
      });
      assert.deepEqual(second, { inserted: false });

      const countRow = await db.get<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM ${WAAFIPAY_WEBHOOK_EVENTS_TABLE} WHERE event_id = ?`,
        ['evt_dedup_1'],
      );
      assert.equal(countRow?.cnt, 1);
    });

    // Also verify MySQL dialect uses INSERT IGNORE with parameterized values
    const mysqlCalls: Array<{ sql: string; params: unknown[] }> = [];
    const mockMysqlRunner: DbRunner = {
      dialect: 'mysql',
      async get() { return undefined; },
      async all() { return []; },
      async run(sql, params = []) {
        mysqlCalls.push({ sql, params });
        return { changes: mysqlCalls.length === 1 ? 1 : 0 };
      },
    };

    const m1 = await insertPaymentWebhookEventIfAbsent(mockMysqlRunner, {
      id: 'wh_m1',
      event_id: 'evt_mysql_1',
      received_at: '2026-12-20T12:00:00.000Z',
      created_at: '2026-12-20T12:00:00.000Z',
    });
    const m2 = await insertPaymentWebhookEventIfAbsent(mockMysqlRunner, {
      id: 'wh_m2',
      event_id: 'evt_mysql_1',
      received_at: '2026-12-20T12:00:00.000Z',
      created_at: '2026-12-20T12:00:00.000Z',
    });
    assert.deepEqual(m1, { inserted: true });
    assert.deepEqual(m2, { inserted: false });
    assert.match(mysqlCalls[0].sql, /^INSERT IGNORE INTO payment_webhook_events/i);
  });

  it('8. keeps existing manual payment records readable after migration', async () => {
    await withTempSqliteDb(async ({ db }) => {
      const manual = insertSampleHistoricalOrder({
        id: 'ord_read_manual',
        reference_id: 'FP-READ-MAN',
        plan_id: '3_months',
        amount_usd: 10,
        payment_method: 'manual',
        status: 'PENDING_VERIFICATION',
        customer_note: 'Paid via agent',
      });
      await db.run(
        `INSERT INTO payment_orders (
          id, reference_id, plan_id, amount_usd, payment_method, customer_name,
          sender_phone, receiver_number, customer_note, goal, external_tx_id,
          status, rejection_reason, verified_by, profile_snapshot, referral_code,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          manual.id,
          manual.reference_id,
          manual.plan_id,
          manual.amount_usd,
          manual.payment_method,
          manual.customer_name,
          manual.sender_phone,
          manual.receiver_number,
          manual.customer_note,
          manual.goal,
          manual.external_tx_id,
          manual.status,
          manual.rejection_reason,
          manual.verified_by,
          manual.profile_snapshot,
          manual.referral_code,
          manual.created_at,
          manual.updated_at,
        ],
      );

      await runWaafiPayDatabaseMigration(db, { authorized: true });

      const readable = await db.get<{
        reference_id: string;
        payment_method: string;
        status: string;
        amount_usd: number;
        customer_note: string;
        gateway_env: string | null;
      }>(
        'SELECT reference_id, payment_method, status, amount_usd, customer_note, gateway_env FROM payment_orders WHERE reference_id = ?',
        ['FP-READ-MAN'],
      );
      assert.deepEqual(
        { ...readable },
        {
          reference_id: 'FP-READ-MAN',
          payment_method: 'manual',
          status: 'PENDING_VERIFICATION',
          amount_usd: 10,
          customer_note: 'Paid via agent',
          gateway_env: null,
        },
      );
    });
  });

  it('9. enforces authorization guard, dryRun mode, duplicate key skip, and MySQL advisory lock', async () => {
    await withTempSqliteDb(async ({ db }) => {
      // Un-authorized run must throw and leave schema untouched
      await assert.rejects(
        () => runWaafiPayDatabaseMigration(db, { authorized: false }),
        /explicit \{ authorized: true \}/i,
      );
      const colsAfterRefusal = await db.all<{ name: string }>('PRAGMA table_info(payment_orders)');
      assert.equal(colsAfterRefusal.some((c) => c.name === 'gateway_env'), false);

      // Dry run must report planned statements without mutating schema
      const dry = await runWaafiPayDatabaseMigration(db, {
        authorized: true,
        dryRun: true,
        targetLabel: 'dry-run-check',
      });
      assert.equal(dry.dryRun, true);
      assert.equal(dry.applied, false);
      assert.ok(dry.plannedStatements.length >= 10);
      const colsAfterDry = await db.all<{ name: string }>('PRAGMA table_info(payment_orders)');
      assert.equal(colsAfterDry.some((c) => c.name === 'gateway_env'), false);
      const tblAfterDry = await db.get<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
        [WAAFIPAY_WEBHOOK_EVENTS_TABLE],
      );
      assert.equal(tblAfterDry, undefined);

      // Duplicate non-empty idempotency_key_hash skips unique index creation safely
      await db.run('ALTER TABLE payment_orders ADD COLUMN idempotency_key_hash TEXT NULL');
      const now = '2026-12-20T12:00:00.000Z';
      for (const id of ['dup_1', 'dup_2']) {
        await db.run(
          `INSERT INTO payment_orders (
            id, reference_id, plan_id, amount_usd, payment_method, customer_name,
            sender_phone, receiver_number, customer_note, goal, external_tx_id,
            status, rejection_reason, verified_by, profile_snapshot, referral_code,
            created_at, updated_at, idempotency_key_hash
          ) VALUES (?, ?, '1_month', 5, 'evc_api', 'Test', '0615000000', '', '', 'fat_loss', '', 'PENDING', '', '', '{}', '', ?, ?, 'dup_hash_xyz')`,
          [id, `FP-${id}`, now, now],
        );
      }

      const dupRes = await runWaafiPayDatabaseMigration(db, { authorized: true });
      assert.equal(dupRes.duplicateIdempotencyHashesDetected, 1);
      assert.ok(dupRes.skippedIndexes.includes(WAAFIPAY_IDEMPOTENCY_INDEX_NAME));
      assert.equal(dupRes.createdIndexes.includes(WAAFIPAY_IDEMPOTENCY_INDEX_NAME), false);
      assert.ok(dupRes.notes.some((n) => n.includes(WAAFIPAY_IDEMPOTENCY_INDEX_NAME)));
    });

    // Mocked MySQL runner verifies GET_LOCK, INFORMATION_SCHEMA inspection, DDL execution, and RELEASE_LOCK
    const executedSql: string[] = [];
    let released = false;
    const mockMysqlDb = {
      dialect: 'mysql' as const,
      async get<T>(sql: string) {
        executedSql.push(sql);
        if (sql.includes('GET_LOCK')) return { acquired: 1 } as T;
        if (sql.includes('RELEASE_LOCK')) {
          released = true;
          return { released: 1 } as T;
        }
        if (sql.includes('INFORMATION_SCHEMA.TABLES')) return { cnt: 0 } as T;
        if (sql.includes('dup_groups')) return { dup_groups: 0 } as T;
        return undefined;
      },
      async all<T>(sql: string) {
        executedSql.push(sql);
        if (sql.includes('INFORMATION_SCHEMA.COLUMNS')) {
          return [{ COLUMN_NAME: 'id' }, { COLUMN_NAME: 'reference_id' }, { COLUMN_NAME: 'status' }] as T[];
        }
        if (sql.includes('INFORMATION_SCHEMA.STATISTICS')) {
          return [{ INDEX_NAME: 'PRIMARY' }] as T[];
        }
        return [] as T[];
      },
      async run(sql: string) {
        executedSql.push(sql);
        return { changes: 0 };
      },
      async transaction<T>(fn: (tx: DbRunner) => Promise<T>) {
        return fn(mockMysqlDb);
      },
    };

    const mysqlRes = await runWaafiPayDatabaseMigration(mockMysqlDb, {
      authorized: true,
      targetLabel: 'mock-mysql',
    });
    assert.equal(mysqlRes.applied, true);
    assert.equal(released, true);
    assert.ok(executedSql.some((s) => s.includes('GET_LOCK')));
    assert.ok(executedSql.some((s) => s.includes('RELEASE_LOCK')));
    assert.ok(executedSql.some((s) => s.includes('INFORMATION_SCHEMA.COLUMNS')));
    assert.ok(executedSql.some((s) => s.includes('INFORMATION_SCHEMA.TABLES')));
    assert.ok(executedSql.some((s) => s.includes('INFORMATION_SCHEMA.STATISTICS')));
  });

  it('10. never executes WaafiPay migrations automatically at startup', async () => {
    await withTempSqliteDb(async ({ db }) => {
      const cols = await db.all<{ name: string }>('PRAGMA table_info(payment_orders)');
      const colNames = cols.map((c) => c.name);
      for (const expected of EXPECTED_COLUMN_NAMES) {
        assert.equal(
          colNames.includes(expected),
          false,
          `startup must NOT auto-add WaafiPay column ${expected}`,
        );
      }

      const webhookTbl = await db.get<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
        [WAAFIPAY_WEBHOOK_EVENTS_TABLE],
      );
      assert.equal(webhookTbl, undefined, 'startup must NOT auto-create payment_webhook_events');
    });
  });
});

// ---------------------------------------------------------------------------
// WAAFIPAY STEP 3: SECURE BACKEND EVC PLUS PAYMENT INTEGRATION TESTS
// ---------------------------------------------------------------------------

describe('WaafiPay Step 3 — Secure Backend EVC Plus Payment Integration', () => {
  const TEST_MERCHANT_UID = 'M_TEST_UID_998877';
  const TEST_API_USER_ID = 'API_TEST_USER_554433';
  const TEST_API_KEY = 'API_TEST_SECRET_KEY_XYZZY_123456';
  const TEST_ADULT_PROFILE = {
    name: 'Cabdi Cali',
    dob: '1993-05-15',
    gender: 'male',
    weightKg: 78,
    heightCm: 176,
    activityLevel: 'moderate',
    goal: 'fat_loss',
  };

  interface MockCapture {
    url: string;
    init?: RequestInit;
    body: Record<string, any> | null;
  }

  async function withWaafiServer(
    opts: {
      migrateTempDb: boolean;
      configuredEnv?: boolean;
      mockFetch: (url: string, init?: RequestInit) => Promise<Response>;
    },
    fn: (ctx: {
      baseUrl: string;
      db: Awaited<ReturnType<typeof createFitPlanDb>>;
      captures: MockCapture[];
    }) => Promise<void>,
  ) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitplan-waafipay-step3-'));
    const envKeys = [
      'DB_CLIENT',
      'DB_HOST',
      'MYSQL_HOST',
      'FITPLAN_DATA_DIR',
      'FITPLAN_TOKEN_SECRET',
      'WAAFIPAY_ENV',
      'WAAFIPAY_MERCHANT_UID',
      'WAAFIPAY_API_USER_ID',
      'WAAFIPAY_API_KEY',
      'WAAFIPAY_TIMEOUT_MS',
      'WAAFIPAY_TEST_ONLY',
      'WAAFIPAY_TEST_PHONE',
    ] as const;
    const saved: Record<string, string | undefined> = {};
    for (const k of envKeys) saved[k] = process.env[k];

    process.env.DB_CLIENT = 'sqlite';
    process.env.FITPLAN_DATA_DIR = tmpDir;
    delete process.env.DB_HOST;
    delete process.env.MYSQL_HOST;
    delete process.env.WAAFIPAY_TEST_ONLY;
    delete process.env.WAAFIPAY_TEST_PHONE;
    process.env.FITPLAN_TOKEN_SECRET = 'step3-test-token-secret-at-least-32-chars!!';

    if (opts.configuredEnv !== false) {
      process.env.WAAFIPAY_ENV = 'sandbox';
      process.env.WAAFIPAY_MERCHANT_UID = TEST_MERCHANT_UID;
      process.env.WAAFIPAY_API_USER_ID = TEST_API_USER_ID;
      process.env.WAAFIPAY_API_KEY = TEST_API_KEY;
      process.env.WAAFIPAY_TIMEOUT_MS = '10000';
    } else {
      delete process.env.WAAFIPAY_ENV;
      delete process.env.WAAFIPAY_MERCHANT_UID;
      delete process.env.WAAFIPAY_API_USER_ID;
      delete process.env.WAAFIPAY_API_KEY;
    }

    const captures: MockCapture[] = [];
    const wrappedFetch: typeof globalThis.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      let parsed: Record<string, any> | null = null;
      if (typeof init?.body === 'string') {
        try {
          parsed = JSON.parse(init.body);
        } catch {
          parsed = null;
        }
      }
      captures.push({ url, init, body: parsed });
      return opts.mockFetch(url, init);
    };

    const { createFitPlanApp } = await import('../server');
    let server: http.Server | null = null;
    try {
      const db = await createFitPlanDb(tmpDir);
      if (opts.migrateTempDb) {
        await runWaafiPayDatabaseMigration(db, { authorized: true, targetLabel: 'step3-temp-sqlite' });
      }
      const created = await createFitPlanApp({
        dataDir: tmpDir,
        disableExternalAi: true,
        tokenSecret: 'step3-test-token-secret-at-least-32-chars!!',
        trustProxy: false,
        waafiPayFetchImpl: wrappedFetch,
      });
      server = http.createServer(created.app);
      await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
      const { port } = server.address() as AddressInfo;
      await fn({ baseUrl: `http://127.0.0.1:${port}`, db: created.db, captures });
    } finally {
      if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
      for (const k of envKeys) {
        if (saved[k] !== undefined) process.env[k] = saved[k];
        else delete process.env[k];
      }
      if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  function approvedGatewayBody(refId: string, amount = '10.00', currency = 'USD', txId = 'WAAFI-TX-9001') {
    return {
      schemaVersion: '1.0',
      timestamp: '2026-12-20T10:00:00.000Z',
      responseCode: '2001',
      errorCode: '0',
      responseMsg: 'RCS_SUCCESS',
      params: {
        state: 'APPROVED',
        referenceId: refId,
        transactionId: txId,
        issuerTransactionId: 'ISS-778899',
        txAmount: amount,
        currency,
        accountNo: '252615123456',
      },
    };
  }

  it('1 & 14. blocks WaafiPay when Step 2 schema is unavailable (0 gateway calls) while keeping manual payment working', async () => {
    await withWaafiServer(
      {
        migrateTempDb: false,
        mockFetch: async () => jsonResponse({}),
      },
      async ({ baseUrl, db, captures }) => {
        const res = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'idem-schema-check-0001' },
          body: JSON.stringify({
            phone: '0615123456',
            planId: '3m',
            customerName: 'Test User',
            profileSnapshot: TEST_ADULT_PROFILE,
          }),
        });
        assert.equal(res.status, 503);
        const data = await res.json();
        assert.equal(data.success, false);
        assert.equal(data.temporarilyUnavailable, true);
        assert.equal(data.reasonCode, 'schema_not_ready');
        assert.equal(captures.length, 0);

        const ordersCount = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM payment_orders');
        assert.equal(ordersCount?.cnt, 0);

        // Public config reflects schema not ready safely without leaking secrets
        const cfg = await (await fetch(`${baseUrl}/api/public/payment-config`)).json();
        assert.equal(cfg.evcApiConfigured, false);
        assert.equal(cfg.waafipaySchemaReady, false);

        // Manual payment still works normally even when WaafiPay schema is not ready
        const manualRes = await fetch(`${baseUrl}/api/payments/manual/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            planId: '1m',
            senderPhone: '0615123456',
            customerName: 'Manual Customer',
            externalTxId: 'MAN-SAFE-001',
            profileSnapshot: TEST_ADULT_PROFILE,
          }),
        });
        assert.equal(manualRes.status, 200);
        const manualJson = await manualRes.json();
        assert.equal(manualJson.success, true);
        assert.equal(manualJson.pending, true);
        assert.equal(manualJson.amountUsd, 5);
        assert.ok(manualJson.orderToken);
      },
    );
  });

  it('2, 3, 5 & 12. enforces create-first idempotency, server pricing, phone normalization, and single pass on duplicate approvals', async () => {
    await withWaafiServer(
      {
        migrateTempDb: true,
        mockFetch: async (_url, init) => {
          const reqBody = JSON.parse(String(init?.body || '{}'));
          const refId = reqBody?.serviceParams?.transactionInfo?.referenceId || '';
          const amt = reqBody?.serviceParams?.transactionInfo?.amount || '';
          return jsonResponse(approvedGatewayBody(refId, amt, 'USD', 'WAAFI-TX-OK-1'));
        },
      },
      async ({ baseUrl, db, captures }) => {
        const idemKey = 'idem-valid-6m-charge-0001';
        const res1 = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-idempotency-key': idemKey },
          body: JSON.stringify({
            phone: '0615 123 456',
            planId: '6m',
            // Attempted client tampering — MUST be ignored
            amount: 0.01,
            amountUsd: 0.01,
            price: 1,
            currency: 'EUR',
            customerName: 'Amina Cali',
            goal: 'fat_loss',
            profileSnapshot: TEST_ADULT_PROFILE,
          }),
        });
        assert.equal(res1.status, 200);
        const j1 = await res1.json();
        assert.equal(j1.success, true);
        assert.equal(j1.approved, true);
        assert.equal(j1.status, 'APPROVED');
        assert.equal(j1.amountUsd, 15);
        assert.ok(j1.orderToken);
        assert.ok(j1.pass?.passCode);
        assert.ok(String(j1.pass?.checkinUrl || '').includes('#t='));

        // Verify exact request sent to WaafiPay sandbox
        assert.equal(captures.length, 1);
        assert.equal(captures[0].url, 'https://sandbox.waafipay.com/asm');
        const sentHeaders = captures[0].init?.headers as Record<string, string>;
        assert.equal(sentHeaders['x-api-key'], undefined);
        const sentPayload = captures[0].body!;
        assert.equal(sentPayload.serviceName, 'API_PURCHASE');
        assert.equal(sentPayload.serviceParams.paymentMethod, 'MWALLET_ACCOUNT');
        assert.equal(sentPayload.serviceParams.payerInfo.accountNo, '252615123456');
        assert.equal(sentPayload.serviceParams.transactionInfo.amount, '15.00');
        assert.equal(sentPayload.serviceParams.transactionInfo.currency, 'USD');
        assert.equal(
          sentPayload.serviceParams.transactionInfo.invoiceId,
          sentPayload.serviceParams.transactionInfo.referenceId,
        );
        assert.equal(sentPayload.serviceParams.transactionInfo.referenceId, j1.referenceId);

        // Replay with exact same idempotency key — MUST NOT charge WaafiPay again
        const res2 = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-idempotency-key': idemKey },
          body: JSON.stringify({
            phone: '0615 123 456',
            planId: '6m',
            customerName: 'Amina Cali',
            profileSnapshot: TEST_ADULT_PROFILE,
          }),
        });
        assert.equal(res2.status, 200);
        const j2 = await res2.json();
        assert.equal(j2.duplicate, true);
        assert.equal(j2.approved, true);
        assert.equal(j2.referenceId, j1.referenceId);
        assert.equal(j2.pass?.passCode, j1.pass.passCode);
        assert.equal(captures.length, 1);

        // Re-check status & verify endpoints also yield only the single pass
        const stRes = await fetch(`${baseUrl}/api/payments/status/${encodeURIComponent(j1.referenceId)}`, {
          headers: { 'x-order-token': j1.orderToken },
        });
        const stJson = await stRes.json();
        assert.equal(stJson.approved, true);
        assert.equal(stJson.pass?.passCode, j1.pass.passCode);

        const verRes = await fetch(`${baseUrl}/api/payments/hormuud/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-order-token': j1.orderToken },
          body: JSON.stringify({ txCode: j1.referenceId, planId: '6m' }),
        });
        const verJson = await verRes.json();
        assert.equal(verJson.approved, true);
        assert.equal(verJson.pass?.passCode, j1.pass.passCode);

        const orderCount = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM payment_orders');
        const passCount = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM plan_passes');
        assert.equal(orderCount?.cnt, 1);
        assert.equal(passCount?.cnt, 1);
      },
    );
  });

  it('4. rejects invalid Somali EVC phone numbers and missing idempotency key without calling WaafiPay', async () => {
    await withWaafiServer(
      {
        migrateTempDb: true,
        mockFetch: async () => jsonResponse({}),
      },
      async ({ baseUrl, captures }) => {
        const badPhone = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'idem-bad-phone-test-0001' },
          body: JSON.stringify({
            phone: '0635123456',
            planId: '1m',
            profileSnapshot: TEST_ADULT_PROFILE,
          }),
        });
        assert.equal(badPhone.status, 400);
        assert.equal(captures.length, 0);

        const missingIdem = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: '0615123456',
            planId: '1m',
            profileSnapshot: TEST_ADULT_PROFILE,
          }),
        });
        assert.equal(missingIdem.status, 400);
        const missingJson = await missingIdem.json();
        assert.equal(missingJson.reasonCode, 'invalid_idempotency_key');
        assert.equal(captures.length, 0);
      },
    );
  });

  it('6, 7, 8 & 9. rejects responseCode 2001 without APPROVED, wrong amount, wrong currency, and missing transactionId', async () => {
    const cases: Array<{
      name: string;
      phone: string;
      idem: string;
      body: (refId: string) => unknown;
      expectedState: string;
    }> = [
      {
        name: '2001 without state',
        phone: '0615100001',
        idem: 'idem-case-2001-nostate-01',
        body: (refId) => ({
          responseCode: '2001',
          errorCode: '0',
          responseMsg: 'SUCCESS',
          params: { referenceId: refId, txAmount: '5.00', currency: 'USD', transactionId: 'TX-1' },
        }),
        expectedState: 'PENDING',
      },
      {
        name: 'APPROVED with wrong amount',
        phone: '0615100002',
        idem: 'idem-case-wrong-amount-02',
        body: (refId) => approvedGatewayBody(refId, '1.00', 'USD', 'TX-2'),
        expectedState: 'AMOUNT_MISMATCH',
      },
      {
        name: 'APPROVED with wrong currency',
        phone: '0615100003',
        idem: 'idem-case-wrong-curr-0003',
        body: (refId) => approvedGatewayBody(refId, '5.00', 'SOS', 'TX-3'),
        expectedState: 'AMOUNT_MISMATCH',
      },
      {
        name: 'APPROVED without transactionId',
        phone: '0615100004',
        idem: 'idem-case-missing-txid-04',
        body: (refId) => approvedGatewayBody(refId, '5.00', 'USD', ''),
        expectedState: 'MALFORMED',
      },
    ];

    for (const c of cases) {
      await withWaafiServer(
        {
          migrateTempDb: true,
          mockFetch: async (_url, init) => {
            const reqBody = JSON.parse(String(init?.body || '{}'));
            const refId = reqBody?.serviceParams?.transactionInfo?.referenceId || '';
            return jsonResponse(c.body(refId));
          },
        },
        async ({ baseUrl, db }) => {
          const res = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-idempotency-key': c.idem },
            body: JSON.stringify({
              phone: c.phone,
              planId: '1m',
              profileSnapshot: TEST_ADULT_PROFILE,
            }),
          });
          assert.equal(res.status, 202, `${c.name}: expected HTTP 202 pending`);
          const data = await res.json();
          assert.equal(data.approved, false, `${c.name}: must NOT approve`);
          assert.equal(data.pending, true, `${c.name}: must stay pending`);
          assert.equal(data.status, 'PENDING_VERIFICATION');
          assert.equal(data.gatewayState, c.expectedState);
          assert.equal(data.pass, null);

          const passCnt = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM plan_passes');
          assert.equal(passCnt?.cnt, 0, `${c.name}: must NOT create plan_passes`);
        },
      );
    }
  });

  it('10 & 11. keeps order PENDING_VERIFICATION on timeout and network error with zero automatic retries', async () => {
    for (const mode of ['timeout', 'network'] as const) {
      await withWaafiServer(
        {
          migrateTempDb: true,
          mockFetch: async () => {
            if (mode === 'timeout') {
              const err = new Error(`Request timed out with apiKey=${TEST_API_KEY}`);
              err.name = 'TimeoutError';
              throw err;
            }
            throw new Error(`ECONNRESET contacting gateway merchantUid=${TEST_MERCHANT_UID}`);
          },
        },
        async ({ baseUrl, db, captures }) => {
          const res = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-idempotency-key': `idem-${mode}-check-00001` },
            body: JSON.stringify({
              phone: '0615222333',
              planId: '3m',
              profileSnapshot: TEST_ADULT_PROFILE,
            }),
          });
          assert.equal(res.status, 202);
          const data = await res.json();
          assert.equal(data.approved, false);
          assert.equal(data.pending, true);
          assert.equal(data.status, 'PENDING_VERIFICATION');
          assert.equal(data.gatewayState, mode === 'timeout' ? 'TIMEOUT' : 'NETWORK_ERROR');
          assert.match(String(data.message), /ha bixin mar kale/i);
          assert.equal(captures.length, 1, `${mode}: must NOT automatically retry`);

          const row = await db.get<{ status: string; gateway_state: string }>(
            'SELECT status, gateway_state FROM payment_orders WHERE reference_id = ?',
            [data.referenceId],
          );
          assert.equal(row?.status, 'PENDING_VERIFICATION');
          assert.equal(row?.gateway_state, mode === 'timeout' ? 'TIMEOUT' : 'NETWORK_ERROR');

          const passCnt = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM plan_passes');
          assert.equal(passCnt?.cnt, 0);
        },
      );
    }
  });

  it('13 & 15. preserves legacy payment compatibility, handles DECLINED/CANCELLED, and never leaks secrets in public config or logs', async () => {
    const capturedLogs: string[] = [];
    const origInfo = console.info;
    const origWarn = console.warn;
    const origError = console.error;
    console.info = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));
    console.warn = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));
    console.error = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));

    try {
      await withWaafiServer(
        {
          migrateTempDb: true,
          mockFetch: async (_url, init) => {
            const reqBody = JSON.parse(String(init?.body || '{}'));
            const refId = reqBody?.serviceParams?.transactionInfo?.referenceId || '';
            return jsonResponse({
              responseCode: '5206',
              errorCode: '5206',
              responseMsg: `RCS_USER_REJECTED apiKey=${TEST_API_KEY}`,
              params: { state: 'DECLINED', referenceId: refId },
            });
          },
        },
        async ({ baseUrl, db }) => {
          // 15. Public payment config exposes only non-secret status
          const pubCfgRes = await fetch(`${baseUrl}/api/public/payment-config`);
          const pubCfgText = await pubCfgRes.text();
          assert.equal(pubCfgText.includes(TEST_API_KEY), false);
          assert.equal(pubCfgText.includes(TEST_API_USER_ID), false);
          assert.equal(pubCfgText.includes(TEST_MERCHANT_UID), false);
          assert.equal(pubCfgText.includes('sandbox.waafipay.com'), false);
          const pubCfg = JSON.parse(pubCfgText);
          assert.equal(pubCfg.waafipayEnv, 'sandbox');
          assert.equal(pubCfg.waafipayConfigured, true);
          assert.equal(pubCfg.waafipaySchemaReady, true);
          assert.equal(pubCfg.evcApiConfigured, true);

          // DECLINED maps cleanly to REJECTED
          const decRes = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'idem-declined-test-00001' },
            body: JSON.stringify({
              phone: '0615444555',
              planId: '1m',
              profileSnapshot: TEST_ADULT_PROFILE,
            }),
          });
          assert.equal(decRes.status, 200);
          const decJson = await decRes.json();
          assert.equal(decJson.approved, false);
          assert.equal(decJson.rejected, true);
          assert.equal(decJson.status, 'REJECTED');
          assert.equal(decJson.gatewayState, 'DECLINED');
          assert.equal(JSON.stringify(decJson).includes(TEST_API_KEY), false);

          // 13. Insert a legacy manual APPROVED order (WaafiPay columns NULL) and verify status + verify endpoints work
          const now = '2026-12-01T00:00:00.000Z';
          await db.run(
            `INSERT INTO payment_orders (
              id, reference_id, plan_id, amount_usd, payment_method, customer_name,
              sender_phone, receiver_number, customer_note, goal, external_tx_id,
              status, rejection_reason, verified_by, profile_snapshot, referral_code,
              created_at, updated_at
            ) VALUES ('leg_1', 'MAN-LEGACY-1', '3m', 10, 'manual', 'Legacy User', '0615888999', '0615000101', 'Legacy transfer', 'fat_loss', 'LEG-TX-1', 'APPROVED', '', 'Admin', ?, '', ?, ?)`,
            [JSON.stringify(TEST_ADULT_PROFILE), now, now],
          );

          const recoverRes = await fetch(`${baseUrl}/api/payments/recover`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ referenceId: 'MAN-LEGACY-1', senderPhone: '0615888999' }),
          });
          assert.equal(recoverRes.status, 200);
          const recJson = await recoverRes.json();
          assert.ok(recJson.orderToken);

          const legacySt = await fetch(`${baseUrl}/api/payments/status/MAN-LEGACY-1`, {
            headers: { 'x-order-token': recJson.orderToken },
          });
          const legacyStJson = await legacySt.json();
          assert.equal(legacyStJson.approved, true);
          assert.equal(legacyStJson.paymentMethod, 'manual');
          assert.ok(legacyStJson.pass?.passCode);

          const allLogs = capturedLogs.join('\n');
          assert.equal(allLogs.includes(TEST_API_KEY), false, 'logs must not contain API key');
          assert.equal(allLogs.includes(TEST_API_USER_ID), false, 'logs must not contain API user ID');
          assert.equal(allLogs.includes(TEST_MERCHANT_UID), false, 'logs must not contain merchant UID');
          assert.equal(allLogs.includes('252615444555'), false, 'logs must not contain full phone number');
        },
      );
    } finally {
      console.info = origInfo;
      console.warn = origWarn;
      console.error = origError;
    }
  });
});

// ---------------------------------------------------------------------------
// WAAFIPAY PRODUCTION ADMIN-AUTHENTICATED TEST MODE SAFETY TESTS
// ---------------------------------------------------------------------------

describe('WaafiPay Production Admin-Authenticated Test Mode', () => {
  const PROD_MERCHANT_UID = 'M_PROD_MOCK_UID_112233';
  const PROD_API_USER_ID = 'API_PROD_MOCK_USER_445566';
  const PROD_API_KEY = 'API_PROD_MOCK_SECRET_778899_XYZ';
  const ADMIN_TEST_PASSCODE = 'admin-prod-test-pass-2026!';
  const ALLOWED_TEST_PHONE_CANONICAL = '252615777888';
  const ALLOWED_TEST_PHONE_LOCAL = '0615777888';
  const OTHER_CUSTOMER_PHONE = '0615000999';
  const TEST_ADULT_PROFILE = {
    name: 'Faarax Axmed',
    dob: '1992-08-10',
    gender: 'male',
    weightKg: 76,
    heightCm: 175,
    activityLevel: 'moderate',
    goal: 'fat_loss',
  };

  interface MockCapture {
    url: string;
    init?: RequestInit;
    body: Record<string, any> | null;
  }

  function jsonResp(payload: unknown, status = 200): Response {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  function approvedProdBody(refId: string, amount = '5.00', txId = 'WAAFI-PROD-MOCK-1001') {
    return {
      schemaVersion: '1.0',
      responseCode: '2001',
      errorCode: '0',
      responseMsg: 'RCS_SUCCESS',
      params: {
        state: 'APPROVED',
        referenceId: refId,
        transactionId: txId,
        issuerTransactionId: `ISS-${txId}`,
        txAmount: amount,
        currency: 'USD',
      },
    };
  }

  async function loginAsAdmin(baseUrl: string): Promise<string> {
    const loginRes = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: ADMIN_TEST_PASSCODE }),
    });
    assert.equal(loginRes.status, 200, 'Admin login must succeed');
    const loginData = await loginRes.json();
    assert.equal(loginData.success, true);
    assert.ok(typeof loginData.token === 'string' && loginData.token.length >= 32);
    return loginData.token;
  }

  async function withProdTestModeServer(
    opts: {
      env?: string;
      testOnly?: string;
      testPhone?: string;
      mockFetch?: (url: string, init?: RequestInit) => Promise<Response>;
    },
    fn: (ctx: {
      baseUrl: string;
      db: Awaited<ReturnType<typeof createFitPlanDb>>;
      captures: MockCapture[];
    }) => Promise<void>,
  ) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitplan-waafipay-testmode-'));
    const envKeys = [
      'DB_CLIENT',
      'DB_HOST',
      'MYSQL_HOST',
      'FITPLAN_DATA_DIR',
      'FITPLAN_TOKEN_SECRET',
      'ADMIN_PASSCODE',
      'WAAFIPAY_ENV',
      'WAAFIPAY_MERCHANT_UID',
      'WAAFIPAY_API_USER_ID',
      'WAAFIPAY_API_KEY',
      'WAAFIPAY_TIMEOUT_MS',
      'WAAFIPAY_TEST_ONLY',
      'WAAFIPAY_TEST_PHONE',
    ] as const;
    const saved: Record<string, string | undefined> = {};
    for (const k of envKeys) saved[k] = process.env[k];

    process.env.DB_CLIENT = 'sqlite';
    process.env.FITPLAN_DATA_DIR = tmpDir;
    delete process.env.DB_HOST;
    delete process.env.MYSQL_HOST;
    process.env.FITPLAN_TOKEN_SECRET = 'prod-test-mode-token-secret-at-least-32-chars!!';
    process.env.ADMIN_PASSCODE = ADMIN_TEST_PASSCODE;
    process.env.WAAFIPAY_ENV = opts.env ?? 'production';
    process.env.WAAFIPAY_MERCHANT_UID = PROD_MERCHANT_UID;
    process.env.WAAFIPAY_API_USER_ID = PROD_API_USER_ID;
    process.env.WAAFIPAY_API_KEY = PROD_API_KEY;
    process.env.WAAFIPAY_TIMEOUT_MS = '10000';

    if (opts.testOnly !== undefined) process.env.WAAFIPAY_TEST_ONLY = opts.testOnly;
    else delete process.env.WAAFIPAY_TEST_ONLY;

    if (opts.testPhone !== undefined) process.env.WAAFIPAY_TEST_PHONE = opts.testPhone;
    else delete process.env.WAAFIPAY_TEST_PHONE;

    const captures: MockCapture[] = [];
    const wrappedFetch: typeof globalThis.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      let parsed: Record<string, any> | null = null;
      if (typeof init?.body === 'string') {
        try {
          parsed = JSON.parse(init.body);
        } catch {
          parsed = null;
        }
      }
      captures.push({ url, init, body: parsed });
      if (opts.mockFetch) {
        return opts.mockFetch(url, init);
      }
      const refId = parsed?.serviceParams?.transactionInfo?.referenceId || '';
      const amt = String(parsed?.serviceParams?.transactionInfo?.amount || '5.00');
      return jsonResp(approvedProdBody(refId, amt));
    };

    const { createFitPlanApp } = await import('../server');
    let server: http.Server | null = null;
    try {
      const db = await createFitPlanDb(tmpDir);
      await runWaafiPayDatabaseMigration(db, { authorized: true, targetLabel: 'prod-testmode-temp-sqlite' });
      const created = await createFitPlanApp({
        dataDir: tmpDir,
        disableExternalAi: true,
        tokenSecret: 'prod-test-mode-token-secret-at-least-32-chars!!',
        trustProxy: false,
        waafiPayFetchImpl: wrappedFetch,
      });
      server = http.createServer(created.app);
      await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
      const { port } = server.address() as AddressInfo;
      await fn({ baseUrl: `http://127.0.0.1:${port}`, db: created.db, captures });
    } finally {
      if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
      for (const k of envKeys) {
        if (saved[k] !== undefined) process.env[k] = saved[k];
        else delete process.env[k];
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  it('1. blocks unauthenticated callers on BOTH admin test endpoint (401) and public EVC checkout (403) during WAAFIPAY_TEST_ONLY=true', async () => {
    await withProdTestModeServer(
      { testOnly: 'true', testPhone: ALLOWED_TEST_PHONE_CANONICAL },
      async ({ baseUrl, db, captures }) => {
        // Public payment config must advertise waafipayTestOnly=true and disable public EVC API checkout
        const pubRes = await fetch(`${baseUrl}/api/public/payment-config`);
        assert.equal(pubRes.status, 200);
        const pubJson = await pubRes.json();
        assert.equal(pubJson.waafipayEnv, 'production');
        assert.equal(pubJson.waafipayTestOnly, true);
        assert.equal(pubJson.evcApiConfigured, false);

        // Unauthenticated POST to admin test endpoint -> 401
        const unauthAdmin = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'idem-unauth-admin-0001' },
          body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
        });
        assert.equal(unauthAdmin.status, 401);

        // Invalid Bearer token to admin test endpoint -> 401
        const badTokenAdmin = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer invalid-token-00000000000000000000000000000000',
            'x-idempotency-key': 'idem-badtoken-admin-0002',
          },
          body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
        });
        assert.equal(badTokenAdmin.status, 401);

        // Public checkout route MUST reject ALL public calls — EVEN with the exact test phone & client bypass flags
        for (const phone of [ALLOWED_TEST_PHONE_CANONICAL, ALLOWED_TEST_PHONE_LOCAL, OTHER_CUSTOMER_PHONE]) {
          const pubPay = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-idempotency-key': `idem-pub-blocked-${phone.replace(/\D/g, '')}`,
            },
            body: JSON.stringify({
              phone,
              planId: '1m',
              acceptedTestOnlyGate: true,
              authorizedTester: true,
              testOnly: false,
              bypassTestMode: true,
              profileSnapshot: TEST_ADULT_PROFILE,
            }),
          });
          assert.equal(pubPay.status, 403, `Public EVC checkout must return 403 for ${phone}`);
          const pubPayJson = await pubPay.json();
          assert.equal(pubPayJson.success, false);
          assert.equal(pubPayJson.approved, false);
          assert.equal(pubPayJson.restrictedTestMode, true);
          assert.equal(pubPayJson.reasonCode, 'restricted_test_mode');
          assert.match(String(pubPayJson.message), /tijaabo xaddidan/i);
          assert.match(String(pubPayJson.message), /Manual Payment/i);
        }

        // Verify client-side checkbox was completely removed from public checkout HTML
        const checkoutHtml = fs.readFileSync(
          path.resolve(process.cwd(), 'public/assets/aistudio/gemini-code-1796374329003_5455ff16.html'),
          'utf8',
        );
        assert.equal(checkoutHtml.includes('testOnlyGateCheckbox'), false, 'Client-side checkbox must be removed');
        assert.equal(checkoutHtml.includes('acceptedTestOnlyGate'), false, 'Client-side gate flag must be removed');
        assert.ok(checkoutHtml.includes('Admin-Only Testing'));

        assert.equal(captures.length, 0, 'Zero gateway calls allowed for unauthenticated/public requests');
        const orderCnt = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM payment_orders');
        assert.equal(orderCnt?.cnt, 0, 'Zero payment_orders rows should be created');
      },
    );
  });

  it('2. allows authenticated administrator to initiate restricted $5 (1m) production test using server env WAAFIPAY_TEST_PHONE', async () => {
    const envPhoneVariants = [ALLOWED_TEST_PHONE_CANONICAL, ALLOWED_TEST_PHONE_LOCAL, '+252 61 577 7888', '615-777-888'];
    for (let i = 0; i < envPhoneVariants.length; i++) {
      await withProdTestModeServer(
        { testOnly: 'true', testPhone: envPhoneVariants[i] },
        async ({ baseUrl, db, captures }) => {
          const adminToken = await loginAsAdmin(baseUrl);

          const res = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
              'x-idempotency-key': `idem-admin-test-ok-000${i}`,
            },
            body: JSON.stringify({
              planId: '1m',
              customerName: 'FitPlan Admin Test',
              profileSnapshot: TEST_ADULT_PROFILE,
            }),
          });
          assert.equal(res.status, 200, `Expected 200 for env phone format ${envPhoneVariants[i]}`);
          const data = await res.json();
          assert.equal(data.success, true);
          assert.equal(data.adminTest, true);
          assert.equal(data.approved, true);
          assert.equal(data.mode, 'production');
          assert.equal(data.planId, '1m');
          assert.equal(data.amountUsd, 5);
          assert.equal(data.status, 'APPROVED');
          assert.equal(data.gatewayState, 'APPROVED');
          assert.ok(data.referenceId);
          assert.ok(data.transactionId);
          assert.ok(data.passCode);

          assert.equal(captures.length, 1);
          assert.equal(captures[0].url, 'https://api.waafipay.net/asm');
          assert.equal(captures[0].body?.serviceParams?.payerInfo?.accountNo, ALLOWED_TEST_PHONE_CANONICAL);
          assert.equal(captures[0].body?.serviceParams?.transactionInfo?.amount, '5.00');

          const order = await db.get<{ status: string; gateway_env: string; amount_usd: number; sender_phone: string }>(
            'SELECT status, gateway_env, amount_usd, sender_phone FROM payment_orders WHERE reference_id = ?',
            [data.referenceId],
          );
          assert.equal(order?.status, 'APPROVED');
          assert.equal(order?.gateway_env, 'production');
          assert.equal(Number(order?.amount_usd), 5);
          assert.equal(order?.sender_phone, 'ADMIN_TEST_PHONE', 'Must not store raw test phone in payment_orders');
        },
      );
    }
  });

  it('3. rejects client-supplied replacement phones, non-1m plans, tampered amounts, and underage DOB on admin test route', async () => {
    await withProdTestModeServer(
      { testOnly: 'true', testPhone: ALLOWED_TEST_PHONE_CANONICAL },
      async ({ baseUrl, db, captures }) => {
        const adminToken = await loginAsAdmin(baseUrl);

        // Reject ANY client-supplied phone field (even if matching the test phone)
        const phonePayloads: Array<Record<string, unknown>> = [
          { phone: OTHER_CUSTOMER_PHONE },
          { testPhone: OTHER_CUSTOMER_PHONE },
          { customerPhone: ALLOWED_TEST_PHONE_CANONICAL },
          { senderPhone: ALLOWED_TEST_PHONE_LOCAL },
          { accountNo: ALLOWED_TEST_PHONE_CANONICAL },
        ];
        for (let i = 0; i < phonePayloads.length; i++) {
          const r = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
              'x-idempotency-key': `idem-admin-phone-reject-00${i}`,
            },
            body: JSON.stringify({
              planId: '1m',
              profileSnapshot: TEST_ADULT_PROFILE,
              ...phonePayloads[i],
            }),
          });
          assert.equal(r.status, 400);
          const j = await r.json();
          assert.equal(j.reasonCode, 'client_phone_not_allowed');
        }

        // Reject non-1m plans (3m, 6m, unknown)
        for (const badPlan of ['3m', '6m', 'custom']) {
          const r = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
              'x-idempotency-key': `idem-admin-plan-reject-${badPlan}`,
            },
            body: JSON.stringify({ planId: badPlan, profileSnapshot: TEST_ADULT_PROFILE }),
          });
          assert.equal(r.status, 400, `Plan ${badPlan} must be rejected`);
          const j = await r.json();
          assert.equal(j.reasonCode, 'restricted_test_plan_only');
        }

        // Reject tampered amounts
        for (const amtPayload of [{ amountUsd: 1 }, { amount: 10 }, { priceUsd: 15 }]) {
          const r = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
              'x-idempotency-key': `idem-admin-amt-reject-${Object.keys(amtPayload)[0]}`,
            },
            body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE, ...amtPayload }),
          });
          assert.equal(r.status, 400);
          const j = await r.json();
          assert.equal(j.reasonCode, 'invalid_test_amount');
        }

        // Reject underage DOB (adult 18+ rule preserved)
        const minorRes = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
            'x-idempotency-key': 'idem-admin-underage-0001',
          },
          body: JSON.stringify({
            planId: '1m',
            profileSnapshot: { ...TEST_ADULT_PROFILE, dob: '2012-06-15' },
          }),
        });
        assert.equal(minorRes.status, 400);
        const minorJson = await minorRes.json();
        assert.equal(minorJson.adultOnlyError, true);

        assert.equal(captures.length, 0, 'Zero gateway calls allowed for rejected admin test inputs');
        const orderCnt = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM payment_orders');
        assert.equal(orderCnt?.cnt, 0);
      },
    );
  });

  it('4. fails closed (HTTP 503, zero gateway calls) when WAAFIPAY_TEST_PHONE is missing/invalid or WAAFIPAY_TEST_ONLY is malformed', async () => {
    const misconfigs: Array<{ label: string; testOnly: string; testPhone?: string }> = [
      { label: 'missing test phone', testOnly: 'true', testPhone: undefined },
      { label: 'blank test phone', testOnly: 'true', testPhone: '   ' },
      { label: 'non-Hormuud prefix (063)', testOnly: 'true', testPhone: '0635123456' },
      { label: 'garbage test phone', testOnly: 'true', testPhone: 'not-a-phone' },
      { label: 'malformed WAAFIPAY_TEST_ONLY', testOnly: 'tru', testPhone: ALLOWED_TEST_PHONE_CANONICAL },
    ];

    for (let i = 0; i < misconfigs.length; i++) {
      const cfg = misconfigs[i];
      await withProdTestModeServer(
        { testOnly: cfg.testOnly, testPhone: cfg.testPhone },
        async ({ baseUrl, db, captures }) => {
          const adminToken = await loginAsAdmin(baseUrl);

          const pubJson = await (await fetch(`${baseUrl}/api/public/payment-config`)).json();
          assert.equal(pubJson.waafipayTestOnly, true, `${cfg.label}: waafipayTestOnly must stay true`);
          assert.equal(pubJson.evcApiConfigured, false, `${cfg.label}: evcApiConfigured must fail closed`);

          const overviewJson = await (
            await fetch(`${baseUrl}/api/admin/overview`, {
              headers: { Authorization: `Bearer ${adminToken}` },
            })
          ).json();
          assert.equal(overviewJson.settings?.waafipayTestOnly, true);
          assert.equal(overviewJson.settings?.waafipayTestReady, false);

          // Public checkout fails closed with 503
          const pubPay = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-idempotency-key': `idem-failclosed-pub-${i}` },
            body: JSON.stringify({
              phone: ALLOWED_TEST_PHONE_CANONICAL,
              planId: '1m',
              profileSnapshot: TEST_ADULT_PROFILE,
            }),
          });
          assert.equal(pubPay.status, 503, `${cfg.label}: public route must fail closed 503`);

          // Admin test endpoint also fails closed with 503
          const adminPay = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
              'x-idempotency-key': `idem-failclosed-adm-${i}`,
            },
            body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
          });
          assert.equal(adminPay.status, 503, `${cfg.label}: admin test route must fail closed 503`);
          const adminPayJson = await adminPay.json();
          assert.equal(adminPayJson.reasonCode, 'test_mode_not_configured');
          assert.equal(captures.length, 0);

          const orderCnt = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM payment_orders');
          assert.equal(orderCnt?.cnt, 0);
        },
      );
    }
  });

  it('5. keeps Manual Payment fully operational for any customer phone during production test mode', async () => {
    await withProdTestModeServer(
      { testOnly: 'true', testPhone: ALLOWED_TEST_PHONE_CANONICAL },
      async ({ baseUrl, db, captures }) => {
        const res = await fetch(`${baseUrl}/api/payments/manual/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'idem-manual-during-test-01' },
          body: JSON.stringify({
            planId: '1m',
            senderPhone: OTHER_CUSTOMER_PHONE,
            customerName: 'Macmiil Manual',
            customerNote: 'Manual EVC transfer',
            profileSnapshot: TEST_ADULT_PROFILE,
          }),
        });
        assert.equal(res.status, 200);
        const data = await res.json();
        assert.equal(data.success, true);
        assert.equal(data.status, 'PENDING_VERIFICATION');
        assert.equal(data.amountUsd, 5);
        assert.ok(data.referenceId);
        assert.ok(data.orderToken);
        assert.equal(captures.length, 0);

        const row = await db.get<{ payment_method: string; status: string; amount_usd: number }>(
          'SELECT payment_method, status, amount_usd FROM payment_orders WHERE reference_id = ?',
          [data.referenceId],
        );
        assert.equal(row?.payment_method, 'manual');
        assert.equal(row?.status, 'PENDING_VERIFICATION');
        assert.equal(Number(row?.amount_usd), 5);
      },
    );
  });

  it('6. prevents duplicate payments/passes via idempotency, never auto-retries on timeout, and enforces strict test rate limits', async () => {
    // 6A. Idempotency replay -> 1 gateway call, 1 payment_order, 1 plan_pass
    await withProdTestModeServer(
      { testOnly: 'true', testPhone: ALLOWED_TEST_PHONE_CANONICAL },
      async ({ baseUrl, db, captures }) => {
        const adminToken = await loginAsAdmin(baseUrl);
        const idemKey = 'idem-admin-dedup-00001';

        const r1 = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
            'x-idempotency-key': idemKey,
          },
          body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
        });
        assert.equal(r1.status, 200);
        const d1 = await r1.json();
        assert.equal(d1.approved, true);

        const r2 = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
            'x-idempotency-key': idemKey,
          },
          body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
        });
        assert.equal(r2.status, 200);
        const d2 = await r2.json();
        assert.equal(d2.duplicate, true);
        assert.equal(d2.referenceId, d1.referenceId);
        assert.equal(d2.passCode, d1.passCode);

        assert.equal(captures.length, 1, 'Idempotent replay must NOT trigger a second gateway charge');
        const orderCnt = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM payment_orders');
        const passCnt = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM plan_passes');
        assert.equal(orderCnt?.cnt, 1);
        assert.equal(passCnt?.cnt, 1);
      },
    );

    // 6B. Timeout / uncertain response -> HTTP 202 PENDING_VERIFICATION, 0 auto-retries, 0 passes
    await withProdTestModeServer(
      {
        testOnly: 'true',
        testPhone: ALLOWED_TEST_PHONE_CANONICAL,
        mockFetch: async () => {
          throw new Error('AbortError: simulated gateway timeout');
        },
      },
      async ({ baseUrl, db, captures }) => {
        const adminToken = await loginAsAdmin(baseUrl);
        const r = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
            'x-idempotency-key': 'idem-admin-timeout-00001',
          },
          body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
        });
        assert.equal(r.status, 202);
        const d = await r.json();
        assert.equal(d.pending, true);
        assert.equal(d.approved, false);
        assert.equal(d.status, 'PENDING_VERIFICATION');
        assert.equal(d.passCode, null);
        assert.equal(captures.length, 1, 'Must NOT auto-retry on timeout/ambiguous response');
        const passCnt = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM plan_passes');
        assert.equal(passCnt?.cnt, 0);
      },
    );

    // 6C. Dedicated test-mode rate limit: max 3 attempts per 15 min on test phone, 4th returns HTTP 429
    await withProdTestModeServer(
      { testOnly: 'true', testPhone: ALLOWED_TEST_PHONE_CANONICAL },
      async ({ baseUrl, captures }) => {
        const adminToken = await loginAsAdmin(baseUrl);
        for (let i = 0; i < 3; i++) {
          const r = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
              'x-idempotency-key': `idem-admin-rl-ok-000${i}`,
            },
            body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
          });
          assert.equal(r.status, 200, `Attempt ${i + 1} should succeed`);
        }
        assert.equal(captures.length, 3);

        const fourth = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
            'x-idempotency-key': 'idem-admin-rl-4th-0004',
          },
          body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
        });
        assert.equal(fourth.status, 429);
        const fourthJson = await fourth.json();
        assert.equal(fourthJson.reasonCode, 'test_mode_rate_limited');
        assert.ok(fourth.headers.get('retry-after'));
        assert.equal(captures.length, 3, 'Rate-limited 4th attempt must NOT contact WaafiPay');
      },
    );
  });

  it('7. never exposes WAAFIPAY_TEST_PHONE or API credentials in Admin Panel responses, public config, checkout HTML, or server logs', async () => {
    const capturedLogs: string[] = [];
    const origInfo = console.info;
    const origWarn = console.warn;
    const origError = console.error;
    console.info = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));
    console.warn = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));
    console.error = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));

    let callIdx = 0;
    try {
      await withProdTestModeServer(
        {
          testOnly: 'true',
          testPhone: ALLOWED_TEST_PHONE_CANONICAL,
          mockFetch: async (_url, init) => {
            callIdx += 1;
            const reqBody = JSON.parse(String(init?.body || '{}'));
            const refId = reqBody?.serviceParams?.transactionInfo?.referenceId || '';
            if (callIdx === 2) {
              throw new Error(
                `Simulated gateway timeout leaking ${ALLOWED_TEST_PHONE_CANONICAL} / ${ALLOWED_TEST_PHONE_LOCAL} / ${PROD_API_KEY}`,
              );
            }
            return jsonResp(approvedProdBody(refId, '5.00'));
          },
        },
        async ({ baseUrl }) => {
          const adminToken = await loginAsAdmin(baseUrl);

          const pubText = await (await fetch(`${baseUrl}/api/public/payment-config`)).text();

          const okRes = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
              'x-idempotency-key': 'idem-noleak-admin-ok-01',
            },
            body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
          });
          assert.equal(okRes.status, 200);
          const okText = await okRes.text();

          const errRes = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
              'x-idempotency-key': 'idem-noleak-admin-err-02',
            },
            body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
          });
          assert.equal(errRes.status, 202);
          const errText = await errRes.text();

          const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
            headers: { Authorization: `Bearer ${adminToken}` },
          });
          assert.equal(overviewRes.status, 200);
          const overviewText = await overviewRes.text();
          const overviewJson = JSON.parse(overviewText);
          assert.equal(overviewJson.settings?.waafipayTestOnly, true);
          assert.equal(overviewJson.settings?.waafipayTestReady, true);

          const blockedRes = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'idem-noleak-pub-blk-03' },
            body: JSON.stringify({
              phone: OTHER_CUSTOMER_PHONE,
              planId: '1m',
              profileSnapshot: TEST_ADULT_PROFILE,
            }),
          });
          assert.equal(blockedRes.status, 403);
          const blockedText = await blockedRes.text();

          const checkoutHtml = fs.readFileSync(
            path.resolve(process.cwd(), 'public/assets/aistudio/gemini-code-1796374329003_5455ff16.html'),
            'utf8',
          );
          const adminPanelTsx = fs.readFileSync(
            path.resolve(process.cwd(), 'src/components/AdminPanel.tsx'),
            'utf8',
          );

          const sensitiveFragments = [
            ALLOWED_TEST_PHONE_CANONICAL,
            ALLOWED_TEST_PHONE_LOCAL,
            '615777888',
            '777888',
            '25261****888',
            PROD_API_KEY,
            PROD_API_USER_ID,
            PROD_MERCHANT_UID,
          ];
          const combinedLogs = capturedLogs.join('\n');
          for (const secret of sensitiveFragments) {
            assert.equal(pubText.includes(secret), false, `public config leaked ${secret}`);
            assert.equal(okText.includes(secret), false, `admin test success response leaked ${secret}`);
            assert.equal(errText.includes(secret), false, `admin test error response leaked ${secret}`);
            assert.equal(overviewText.includes(secret), false, `admin overview leaked ${secret}`);
            assert.equal(blockedText.includes(secret), false, `public 403 response leaked ${secret}`);
            assert.equal(checkoutHtml.includes(secret), false, `checkout HTML leaked ${secret}`);
            assert.equal(adminPanelTsx.includes(secret), false, `AdminPanel.tsx leaked ${secret}`);
            assert.equal(combinedLogs.includes(secret), false, `server logs leaked ${secret}`);
          }
        },
      );
    } finally {
      console.info = origInfo;
      console.warn = origWarn;
      console.error = origError;
    }
  });

  it('8. keeps production subscription prices at $5/$10/$15 and cleanly disables admin test mode when WAAFIPAY_TEST_ONLY=false', async () => {
    await withProdTestModeServer(
      { testOnly: 'false', testPhone: ALLOWED_TEST_PHONE_CANONICAL },
      async ({ baseUrl, captures }) => {
        const adminToken = await loginAsAdmin(baseUrl);

        // Admin test route must refuse when WAAFIPAY_TEST_ONLY=false
        const adminDisabledRes = await fetch(`${baseUrl}/api/admin/waafipay/test-purchase`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
            'x-idempotency-key': 'idem-admin-disabled-0001',
          },
          body: JSON.stringify({ planId: '1m', profileSnapshot: TEST_ADULT_PROFILE }),
        });
        assert.equal(adminDisabledRes.status, 403);
        const adminDisabledJson = await adminDisabledRes.json();
        assert.equal(adminDisabledJson.reasonCode, 'test_mode_not_active');
        assert.equal(captures.length, 0);

        // Public payment config re-enables general customer EVC checkout at $5 / $10 / $15
        const cfgRes = await fetch(`${baseUrl}/api/public/payment-config`);
        const cfg = await cfgRes.json();
        assert.equal(cfg.waafipayEnv, 'production');
        assert.equal(cfg.waafipayTestOnly, false);
        assert.equal(cfg.evcApiConfigured, true);
        assert.equal(cfg.plans['1m'].priceUsd, 5);
        assert.equal(cfg.plans['3m'].priceUsd, 10);
        assert.equal(cfg.plans['6m'].priceUsd, 15);

        // Normal customer phones succeed across all 3 canonical tiers ($5 / $10 / $15)
        const expectedTiers: Array<{ id: '1m' | '3m' | '6m'; expectedStr: string; phone: string }> = [
          { id: '1m', expectedStr: '5.00', phone: '0615000991' },
          { id: '3m', expectedStr: '10.00', phone: '0615000992' },
          { id: '6m', expectedStr: '15.00', phone: '0615000993' },
        ];
        for (const t of expectedTiers) {
          const res = await fetch(`${baseUrl}/api/payments/hormuud/evc-pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-idempotency-key': `idem-prod-open-${t.id}-00001` },
            body: JSON.stringify({
              phone: t.phone,
              planId: t.id,
              amountUsd: 1, // ignored server-side
              profileSnapshot: TEST_ADULT_PROFILE,
            }),
          });
          assert.equal(res.status, 200);
          const data = await res.json();
          assert.equal(data.approved, true);
          assert.equal(data.amountUsd, Number(t.expectedStr));
        }

        assert.equal(captures.length, 3);
        assert.deepEqual(
          captures.map((c) => c.body?.serviceParams?.transactionInfo?.amount),
          ['5.00', '10.00', '15.00'],
        );
      },
    );
  });
});

// ---------------------------------------------------------------------------
// ADMIN-ONLY AUTOMATED WAAFIPAY MYSQL MIGRATION TESTS
// ---------------------------------------------------------------------------

describe('Admin-Only Automated WaafiPay MySQL Migration', () => {
  const ADMIN_PASSCODE = 'admin-migration-pass-2026!';
  const CONFIRM_PHRASE = 'APPLY WAAFIPAY MYSQL MIGRATION';
  const ORIGINAL_18_COLUMNS = [
    'id',
    'reference_id',
    'plan_id',
    'amount_usd',
    'payment_method',
    'customer_name',
    'sender_phone',
    'receiver_number',
    'customer_note',
    'goal',
    'external_tx_id',
    'status',
    'rejection_reason',
    'verified_by',
    'profile_snapshot',
    'created_at',
    'updated_at',
    'referral_code',
  ];

  interface StatefulMockMysqlOptions {
    initialOrderColumns?: string[];
    initialOrderIndexes?: string[];
    initialWebhookTableExists?: boolean;
    initialWebhookIndexes?: string[];
    duplicateIdemGroups?: number;
    emptyIdemRows?: number;
    duplicateWebhookEventGroups?: number;
    failDdlMessage?: string;
  }

  function createStatefulMockMysqlDb(opts: StatefulMockMysqlOptions = {}) {
    const orderColumns = new Set<string>(opts.initialOrderColumns ?? ORIGINAL_18_COLUMNS);
    const orderIndexes = new Set<string>(
      opts.initialOrderIndexes ?? ['PRIMARY', 'reference_id', 'idx_payment_orders_status', 'idx_payment_orders_created_at'],
    );
    let webhookTableExists = Boolean(opts.initialWebhookTableExists);
    const webhookIndexes = new Set<string>(opts.initialWebhookIndexes ?? []);

    const adminSessions = new Map<string, { token_hash: string; expires_at: number; created_at: string }>();
    const rateLimits = new Map<string, { bucket_key: string; count: number; reset_at: number; locked_until: number }>();
    const settings = new Map<string, string>([
      ['evc_number', '0615000101'],
      ['edahab_number', '0650000101'],
      ['premier_wallet_number', '0630000101'],
      ['manual_merchant_name', 'FitPlan Somalia'],
    ]);

    const executedDdl: string[] = [];
    const sessionOps: Array<{ sessionId: number; sql: string }> = [];
    let nextSessionId = 1;
    let dedicatedConnectionUsed = false;
    let lockHeldSessionId: number | null = null;
    let lockReleasedOnSameSession = false;

    let duplicateIdemGroups = opts.duplicateIdemGroups ?? 0;
    let emptyIdemRows = opts.emptyIdemRows ?? 0;
    let duplicateWebhookEventGroups = opts.duplicateWebhookEventGroups ?? 0;

    function makeRunner(sessionId: number): DbRunner {
      return {
        dialect: 'mysql',
        async get<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
          sessionOps.push({ sessionId, sql });
          if (sql.includes('SELECT GET_LOCK')) {
            if (lockHeldSessionId !== null) return { acquired: 0 } as T;
            lockHeldSessionId = sessionId;
            return { acquired: 1 } as T;
          }
          if (sql.includes('SELECT RELEASE_LOCK')) {
            if (lockHeldSessionId === sessionId) {
              lockReleasedOnSameSession = true;
              lockHeldSessionId = null;
              return { released: 1 } as T;
            }
            return { released: 0 } as T;
          }
          if (sql.includes('INFORMATION_SCHEMA.TABLES')) {
            const tbl = String(params[0] || '');
            if (tbl === WAAFIPAY_WEBHOOK_EVENTS_TABLE) {
              return { cnt: webhookTableExists ? 1 : 0 } as T;
            }
            return { cnt: tbl === 'payment_orders' ? 1 : 0 } as T;
          }
          if (sql.includes('AS dup_groups')) {
            if (sql.includes('payment_orders')) return { dup_groups: duplicateIdemGroups } as T;
            if (sql.includes(WAAFIPAY_WEBHOOK_EVENTS_TABLE)) return { dup_groups: duplicateWebhookEventGroups } as T;
            return { dup_groups: 0 } as T;
          }
          if (sql.includes('AS empty_cnt')) {
            return { empty_cnt: emptyIdemRows } as T;
          }
          if (sql.includes('FROM admin_sessions WHERE token_hash = ?')) {
            const rec = adminSessions.get(String(params[0] || ''));
            return rec as unknown as T | undefined;
          }
          if (sql.includes('FROM rate_limits WHERE bucket_key = ?')) {
            return rateLimits.get(String(params[0] || '')) as unknown as T | undefined;
          }
          if (sql.includes('FROM app_settings WHERE')) {
            const val = settings.get(String(params[0] || ''));
            return val !== undefined ? ({ value: val } as unknown as T) : undefined;
          }
          return undefined;
        },
        async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
          sessionOps.push({ sessionId, sql });
          if (sql.includes('INFORMATION_SCHEMA.COLUMNS')) {
            const tbl = String(params[0] || (sql.includes("'payment_orders'") ? 'payment_orders' : ''));
            if (tbl === 'payment_orders') {
              return Array.from(orderColumns).map((c) => ({ COLUMN_NAME: c })) as unknown as T[];
            }
            return [];
          }
          if (sql.includes('INFORMATION_SCHEMA.STATISTICS')) {
            const tbl = String(params[0] || '');
            if (tbl === 'payment_orders') {
              return Array.from(orderIndexes).map((i) => ({ INDEX_NAME: i })) as unknown as T[];
            }
            if (tbl === WAAFIPAY_WEBHOOK_EVENTS_TABLE) {
              return Array.from(webhookIndexes).map((i) => ({ INDEX_NAME: i })) as unknown as T[];
            }
            return [];
          }
          return [];
        },
        async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
          sessionOps.push({ sessionId, sql });
          if (sql.includes('INTO admin_sessions')) {
            const [token_hash, expires_at, created_at] = params as [string, number, string];
            adminSessions.set(token_hash, { token_hash, expires_at, created_at });
            return { changes: 1 };
          }
          if (sql.includes('DELETE FROM admin_sessions')) {
            return { changes: 0 };
          }
          if (sql.includes('INTO rate_limits')) {
            if (params.length === 2) {
              const [bucket_key, reset_at] = params as [string, number];
              rateLimits.set(bucket_key, { bucket_key, count: 1, reset_at, locked_until: 0 });
            } else {
              const [bucket_key, count, reset_at, locked_until] = params as [string, number, number, number];
              rateLimits.set(bucket_key, { bucket_key, count, reset_at, locked_until: locked_until ?? 0 });
            }
            return { changes: 1 };
          }
          if (sql.includes('UPDATE rate_limits')) {
            const [nextCount, bucket_key] = params as [number, string];
            const existing = rateLimits.get(String(bucket_key || ''));
            if (existing) {
              existing.count = Number(nextCount) || existing.count + 1;
            }
            return { changes: 1 };
          }

          // DDL execution simulation
          if (/^\s*(ALTER TABLE|CREATE TABLE|CREATE UNIQUE INDEX|CREATE INDEX)/i.test(sql)) {
            if (opts.failDdlMessage) {
              throw new Error(opts.failDdlMessage);
            }
            executedDdl.push(sql);
            const alterMatch = sql.match(/^ALTER TABLE payment_orders ADD COLUMN (\w+)\s/i);
            if (alterMatch) {
              orderColumns.add(alterMatch[1]);
              return { changes: 0 };
            }
            if (/^CREATE TABLE IF NOT EXISTS payment_webhook_events/i.test(sql)) {
              webhookTableExists = true;
              webhookIndexes.add('PRIMARY');
              webhookIndexes.add('uq_payment_webhook_events_event_id');
              webhookIndexes.add(WAAFIPAY_WEBHOOK_REF_INDEX_NAME);
              webhookIndexes.add(WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME);
              return { changes: 0 };
            }
            const uniqueIdxMatch = sql.match(/^CREATE UNIQUE INDEX (\w+) ON payment_orders/i);
            if (uniqueIdxMatch) {
              orderIndexes.add(uniqueIdxMatch[1]);
              return { changes: 0 };
            }
            const whIdxMatch = sql.match(/^CREATE INDEX (\w+) ON payment_webhook_events/i);
            if (whIdxMatch) {
              webhookIndexes.add(whIdxMatch[1]);
              return { changes: 0 };
            }
          }
          return { changes: 0 };
        },
      };
    }

    const rootRunner = makeRunner(0);
    const db = {
      ...rootRunner,
      async transaction<T>(fn: (tx: DbRunner) => Promise<T>): Promise<T> {
        return fn(makeRunner(nextSessionId++));
      },
      async withDedicatedConnection<T>(fn: (runner: DbRunner) => Promise<T>): Promise<T> {
        dedicatedConnectionUsed = true;
        return fn(makeRunner(nextSessionId++));
      },
      async upsertSetting(key: string, value: string) {
        settings.set(key, value);
      },
      async upsertOrder() {},
      async upsertPass() {},
      async upsertRecalibration() {},
      async upsertVisitorSession() {},
      async upsertReferralPartner() {},
      async upsertPlanVersion() {},
      async upsertRecalibrationDraft() {},
      async upsertServiceRequest() {},
      async insertWorkoutLog() {},
    };

    return {
      db,
      executedDdl,
      orderColumns,
      orderIndexes,
      webhookIndexes,
      isWebhookTableCreated: () => webhookTableExists,
      wasDedicatedConnectionUsed: () => dedicatedConnectionUsed,
      wasLockReleasedOnSameSession: () => lockReleasedOnSameSession,
      mutateExternalAddColumn: (col: string) => orderColumns.add(col),
      setDuplicates: (idem: number, emptyIdem: number, webhookEvts: number) => {
        duplicateIdemGroups = idem;
        emptyIdemRows = emptyIdem;
        duplicateWebhookEventGroups = webhookEvts;
      },
    };
  }

  async function withMigrationServer(
    opts: { dbOverride?: any; envExtra?: Record<string, string | undefined> },
    fn: (ctx: { baseUrl: string; adminToken: string; waafiCalls: number }) => Promise<void>,
  ) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitplan-mysql-migration-'));
    const envKeys = [
      'FITPLAN_DATA_DIR',
      'FITPLAN_TOKEN_SECRET',
      'ADMIN_PASSCODE',
      'DB_HOST',
      'DB_NAME',
      'DB_USER',
      'DB_PASSWORD',
      'WAAFIPAY_ENV',
      'WAAFIPAY_MERCHANT_UID',
      'WAAFIPAY_API_USER_ID',
      'WAAFIPAY_API_KEY',
      'WAAFIPAY_TEST_ONLY',
      'WAAFIPAY_TEST_PHONE',
    ] as const;
    const saved: Record<string, string | undefined> = {};
    for (const k of envKeys) saved[k] = process.env[k];

    process.env.FITPLAN_DATA_DIR = tmpDir;
    process.env.FITPLAN_TOKEN_SECRET = 'migration-suite-token-secret-at-least-32-chars!!';
    process.env.ADMIN_PASSCODE = ADMIN_PASSCODE;
    delete process.env.DB_HOST;
    delete process.env.DB_NAME;
    delete process.env.DB_USER;
    delete process.env.DB_PASSWORD;
    if (opts.envExtra) {
      for (const [k, v] of Object.entries(opts.envExtra)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }

    let waafiCalls = 0;
    const { createFitPlanApp } = await import('../server');
    let server: http.Server | null = null;
    try {
      const created = await createFitPlanApp({
        dataDir: tmpDir,
        disableExternalAi: true,
        tokenSecret: 'migration-suite-token-secret-at-least-32-chars!!',
        trustProxy: false,
        dbOverride: opts.dbOverride,
        waafiPayFetchImpl: async () => {
          waafiCalls += 1;
          return new Response('{}', { status: 200 });
        },
      });
      server = http.createServer(created.app);
      await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
      const { port } = server.address() as AddressInfo;
      const baseUrl = `http://127.0.0.1:${port}`;

      const loginRes = await fetch(`${baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: ADMIN_PASSCODE }),
      });
      assert.equal(loginRes.status, 200);
      const { token: adminToken } = await loginRes.json();

      await fn({ baseUrl, adminToken, waafiCalls });
      assert.equal(waafiCalls, 0, 'Migration endpoints must NEVER contact WaafiPay');
    } finally {
      if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
      for (const k of envKeys) {
        if (saved[k] !== undefined) process.env[k] = saved[k];
        else delete process.env[k];
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  it('1. requires requireAdmin authentication on status, dry-run, and apply endpoints (HTTP 401)', async () => {
    const mock = createStatefulMockMysqlDb();
    await withMigrationServer({ dbOverride: mock.db }, async ({ baseUrl }) => {
      const r1 = await fetch(`${baseUrl}/api/admin/waafipay/migration/status`);
      assert.equal(r1.status, 401);

      const r2 = await fetch(`${baseUrl}/api/admin/waafipay/migration/dry-run`, { method: 'POST' });
      assert.equal(r2.status, 401);

      const r3 = await fetch(`${baseUrl}/api/admin/waafipay/migration/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmBackup: true, confirmationPhrase: CONFIRM_PHRASE, planHash: 'abc' }),
      });
      assert.equal(r3.status, 401);
      assert.equal(mock.executedDdl.length, 0);
    });
  });

  it('2. refuses to apply migration on SQLite / AI Studio Preview (HTTP 409 mysql_required) while reporting dialect status cleanly', async () => {
    await withMigrationServer({}, async ({ baseUrl, adminToken }) => {
      const statusRes = await fetch(`${baseUrl}/api/admin/waafipay/migration/status`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(statusRes.status, 200);
      const statusJson = await statusRes.json();
      assert.equal(statusJson.dialect, 'sqlite');
      assert.equal(statusJson.mysqlEligible, false);
      assert.equal(statusJson.readinessStatus, 'UNSUPPORTED_DIALECT');

      const dryRes = await fetch(`${baseUrl}/api/admin/waafipay/migration/dry-run`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(dryRes.status, 200);
      const dryJson = await dryRes.json();
      assert.equal(dryJson.dryRun, true);
      assert.equal(dryJson.applied, false);
      assert.equal(dryJson.mysqlEligible, false);
      assert.equal(dryJson.canApply, false);

      const applyRes = await fetch(`${baseUrl}/api/admin/waafipay/migration/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          planHash: dryJson.planHash,
          confirmBackup: true,
          confirmationPhrase: CONFIRM_PHRASE,
        }),
      });
      assert.equal(applyRes.status, 409);
      const applyJson = await applyRes.json();
      assert.equal(applyJson.applied, false);
      assert.equal(applyJson.reasonCode, 'mysql_required');
    });
  });

  it('3. detects partial MySQL migration via INFORMATION_SCHEMA, enforces Dry Run + confirmation, applies only missing objects on a pinned MySQL session, and is idempotent', async () => {
    // Simulate a previous manual SQL import that failed partway after adding 3 of the 8 columns
    const mock = createStatefulMockMysqlDb({
      initialOrderColumns: [...ORIGINAL_18_COLUMNS, 'gateway_env', 'gateway_state', 'gateway_response_code'],
      initialWebhookTableExists: false,
    });

    await withMigrationServer(
      {
        dbOverride: mock.db,
        envExtra: { DB_HOST: 'mysql-prod.godaddy.internal', DB_NAME: 'fitplan_prod_db' },
      },
      async ({ baseUrl, adminToken }) => {
        // Apply BEFORE any dry run -> rejected 400 dry_run_required
        const noDryRes = await fetch(`${baseUrl}/api/admin/waafipay/migration/apply`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            planHash: 'nonexistent-plan-hash',
            confirmBackup: true,
            confirmationPhrase: CONFIRM_PHRASE,
          }),
        });
        assert.equal(noDryRes.status, 400);
        assert.equal((await noDryRes.json()).reasonCode, 'dry_run_required');
        assert.equal(mock.executedDdl.length, 0);

        // Step A: DRY RUN detects partial migration without executing DDL
        const dryRes = await fetch(`${baseUrl}/api/admin/waafipay/migration/dry-run`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        assert.equal(dryRes.status, 200);
        const dryJson = await dryRes.json();
        assert.equal(dryJson.dialect, 'mysql');
        assert.equal(dryJson.mysqlEligible, true);
        assert.equal(dryJson.partiallyMigrated, true);
        assert.equal(dryJson.readinessStatus, 'PARTIAL_MIGRATION_READY');
        assert.deepEqual(dryJson.existingRequiredColumns, ['gateway_env', 'gateway_state', 'gateway_response_code']);
        assert.deepEqual(dryJson.missingRequiredColumns, [
          'gateway_error_code',
          'issuer_transaction_id',
          'idempotency_key_hash',
          'webhook_event_id',
          'reconciled_at',
        ]);
        assert.equal(dryJson.webhookTableExists, false);
        assert.equal(dryJson.canApply, true);
        assert.equal(dryJson.plannedStatements.length, 7); // 5 ALTERs + 1 CREATE TABLE + 1 CREATE UNIQUE INDEX
        assert.ok(typeof dryJson.planHash === 'string' && dryJson.planHash.length === 64);
        assert.equal(mock.executedDdl.length, 0, 'Dry Run must NEVER execute DDL');

        // Apply with wrong confirmation phrase -> rejected 400 confirmation_required
        const badPhraseRes = await fetch(`${baseUrl}/api/admin/waafipay/migration/apply`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            planHash: dryJson.planHash,
            confirmBackup: true,
            confirmationPhrase: 'WRONG PHRASE',
          }),
        });
        assert.equal(badPhraseRes.status, 400);
        assert.equal((await badPhraseRes.json()).reasonCode, 'confirmation_required');
        assert.equal(mock.executedDdl.length, 0);

        // Step B: APPLY MIGRATION with matching planHash + confirmation
        const applyRes = await fetch(`${baseUrl}/api/admin/waafipay/migration/apply`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            planHash: dryJson.planHash,
            confirmBackup: true,
            confirmationPhrase: CONFIRM_PHRASE,
          }),
        });
        assert.equal(applyRes.status, 200);
        const applyJson = await applyRes.json();
        assert.equal(applyJson.applied, true);
        assert.equal(applyJson.schemaReady, true);
        assert.equal(applyJson.readinessStatus, 'ALREADY_MIGRATED');
        assert.equal(applyJson.existingRequiredColumns.length, 8);
        assert.deepEqual(applyJson.missingRequiredColumns, []);
        assert.equal(applyJson.webhookTableExists, true);
        assert.equal(applyJson.createdWebhookEventsTable, true);
        assert.equal(mock.executedDdl.length, 7);
        assert.equal(mock.wasDedicatedConnectionUsed(), true, 'Must use a dedicated single MySQL session for GET_LOCK');
        assert.equal(mock.wasLockReleasedOnSameSession(), true, 'Must release GET_LOCK on the same MySQL session');

        // Verify all 18 original columns are preserved
        for (const origCol of ORIGINAL_18_COLUMNS) {
          assert.ok(mock.orderColumns.has(origCol), `Original column ${origCol} must remain intact`);
        }

        // Subsequent Dry Run confirms idempotency (0 statements, ALREADY_MIGRATED)
        const secondDry = await (
          await fetch(`${baseUrl}/api/admin/waafipay/migration/dry-run`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${adminToken}` },
          })
        ).json();
        assert.equal(secondDry.readinessStatus, 'ALREADY_MIGRATED');
        assert.equal(secondDry.plannedStatements.length, 0);
        assert.equal(secondDry.canApply, false);

        // Public payment config still preserves canonical $5 / $10 / $15 pricing
        const pubCfg = await (await fetch(`${baseUrl}/api/public/payment-config`)).json();
        assert.equal(pubCfg.plans['1m'].priceUsd, 5);
        assert.equal(pubCfg.plans['3m'].priceUsd, 10);
        assert.equal(pubCfg.plans['6m'].priceUsd, 15);
      },
    );
  });

  it('4. blocks apply when duplicates are detected or schema drifts since Dry Run, and never exposes DB or WaafiPay credentials', async () => {
    const DB_SECRET_PASS = 'SuperSecretGoDaddyDbPass_998877!';
    const DB_SECRET_USER = 'fitplan_secret_mysql_user';
    const WAAFI_SECRET_KEY = 'WAAFI_SECRET_KEY_XYZ_445566';
    const WAAFI_SECRET_UID = 'M_SECRET_UID_778899';
    const WAAFI_SECRET_USER = 'API_SECRET_USER_112233';
    const TEST_PHONE_SECRET = '252615777999';

    const capturedLogs: string[] = [];
    const origInfo = console.info;
    const origWarn = console.warn;
    const origError = console.error;
    console.info = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));
    console.warn = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));
    console.error = (...args: unknown[]) => capturedLogs.push(args.map(String).join(' '));

    try {
      // 4A. Duplicate idempotency hashes block migration
      const dupMock = createStatefulMockMysqlDb({
        initialOrderColumns: [...ORIGINAL_18_COLUMNS, 'idempotency_key_hash'],
        duplicateIdemGroups: 2,
      });

      await withMigrationServer(
        {
          dbOverride: dupMock.db,
          envExtra: {
            DB_HOST: 'mysql-prod.godaddy.internal',
            DB_NAME: 'fitplan_prod_db',
            DB_USER: DB_SECRET_USER,
            DB_PASSWORD: DB_SECRET_PASS,
            WAAFIPAY_ENV: 'production',
            WAAFIPAY_MERCHANT_UID: WAAFI_SECRET_UID,
            WAAFIPAY_API_USER_ID: WAAFI_SECRET_USER,
            WAAFIPAY_API_KEY: WAAFI_SECRET_KEY,
            WAAFIPAY_TEST_ONLY: 'true',
            WAAFIPAY_TEST_PHONE: TEST_PHONE_SECRET,
          },
        },
        async ({ baseUrl, adminToken }) => {
          const dryRes = await fetch(`${baseUrl}/api/admin/waafipay/migration/dry-run`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${adminToken}` },
          });
          const dryText = await dryRes.text();
          const dryJson = JSON.parse(dryText);
          assert.equal(dryJson.readinessStatus, 'BLOCKED_DUPLICATES');
          assert.equal(dryJson.duplicateIdempotencyHashesDetected, 2);
          assert.equal(dryJson.canApply, false);

          const applyRes = await fetch(`${baseUrl}/api/admin/waafipay/migration/apply`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({
              planHash: dryJson.planHash,
              confirmBackup: true,
              confirmationPhrase: CONFIRM_PHRASE,
            }),
          });
          assert.equal(applyRes.status, 409);
          const applyText = await applyRes.text();
          assert.equal(JSON.parse(applyText).reasonCode, 'duplicates_detected');
          assert.equal(dupMock.executedDdl.length, 0);

          const secrets = [
            DB_SECRET_PASS,
            DB_SECRET_USER,
            WAAFI_SECRET_KEY,
            WAAFI_SECRET_UID,
            WAAFI_SECRET_USER,
            TEST_PHONE_SECRET,
          ];
          const logsJoined = capturedLogs.join('\n');
          for (const secret of secrets) {
            assert.equal(dryText.includes(secret), false, `Dry run leaked secret ${secret}`);
            assert.equal(applyText.includes(secret), false, `Apply response leaked secret ${secret}`);
            assert.equal(logsJoined.includes(secret), false, `Logs leaked secret ${secret}`);
          }
        },
      );

      // 4B. Stale dry run rejected with HTTP 409 dry_run_stale if schema changes before apply
      const staleMock = createStatefulMockMysqlDb();
      await withMigrationServer({ dbOverride: staleMock.db }, async ({ baseUrl, adminToken }) => {
        const dryJson = await (
          await fetch(`${baseUrl}/api/admin/waafipay/migration/dry-run`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${adminToken}` },
          })
        ).json();
        assert.equal(dryJson.canApply, true);

        // External schema drift occurs between Dry Run and Apply
        staleMock.mutateExternalAddColumn('gateway_env');

        const staleApplyRes = await fetch(`${baseUrl}/api/admin/waafipay/migration/apply`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            planHash: dryJson.planHash,
            confirmBackup: true,
            confirmationPhrase: CONFIRM_PHRASE,
          }),
        });
        assert.equal(staleApplyRes.status, 409);
        assert.equal((await staleApplyRes.json()).reasonCode, 'dry_run_stale');
        assert.equal(staleMock.executedDdl.length, 0);
      });
    } finally {
      console.info = origInfo;
      console.warn = origWarn;
      console.error = origError;
    }
  });
});

describe('Suite 17: WaafiPay Webhooks, Reconciliation, Activation Safeguards & Refund/Reversal', () => {
  async function withPaymentReliabilityServer<T>(
    options: {
      envExtra?: Record<string, string | undefined>;
      waafiPayFetchImpl?: typeof globalThis.fetch;
    },
    run: (ctx: { baseUrl: string; adminToken: string; db: import('../db').FitPlanDb }) => Promise<T>,
  ): Promise<T> {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitplan-pay-rel-'));
    const savedEnv: Record<string, string | undefined> = {};
    const envKeys = [
      'WAAFIPAY_ENV',
      'WAAFIPAY_MERCHANT_UID',
      'WAAFIPAY_API_USER_ID',
      'WAAFIPAY_API_KEY',
      'WAAFIPAY_WEBHOOK_SECRET',
      'WAAFIPAY_WEBHOOK_MAX_SKEW_SEC',
      'WAAFIPAY_TEST_ONLY',
      'WAAFIPAY_TEST_PHONE',
      'DB_HOST',
      'DB_NAME',
      'DB_USER',
      'DB_PASSWORD',
      ...(options.envExtra ? Object.keys(options.envExtra) : []),
    ];
    for (const k of envKeys) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
    if (options.envExtra) {
      for (const [k, v] of Object.entries(options.envExtra)) {
        if (v !== undefined) process.env[k] = v;
      }
    }

    const { createFitPlanApp } = await import('../server');
    const { runWaafiPayDatabaseMigration } = await import('../db');
    const { app, db } = await createFitPlanApp({
      dataDir: tmpDir,
      disableExternalAi: true,
      tokenSecret: 'test-token-secret-suite17-reliability-32bytes',
      waafiPayFetchImpl: options.waafiPayFetchImpl,
    });
    await runWaafiPayDatabaseMigration(db, { authorized: true, dryRun: false });
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as import('node:net').AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const setupRes = await fetch(`${baseUrl}/api/admin/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'FitPlanTest!17' }),
      });
      const setupJson = await setupRes.json();
      assert.ok(setupJson.token, 'Expected admin token from setup');
      return await run({ baseUrl, adminToken: setupJson.token, db });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      fs.rmSync(tmpDir, { recursive: true, force: true });
      for (const [k, v] of Object.entries(savedEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  }

  function signPayload(secret: string, bodyStr: string): string {
    return crypto.createHmac('sha256', secret).update(Buffer.from(bodyStr, 'utf8')).digest('hex');
  }

  it('verifies webhook HMAC, deduplicates replays, enforces amount integrity, and revokes pass on refund webhook', async () => {
    const WEBHOOK_SECRET = 'suite17-webhook-secret-0123456789abcdef';
    await withPaymentReliabilityServer(
      {
        envExtra: {
          WAAFIPAY_ENV: 'sandbox',
          WAAFIPAY_MERCHANT_UID: 'M_S17',
          WAAFIPAY_API_USER_ID: 'U_S17',
          WAAFIPAY_API_KEY: 'K_S17_SECRET',
          WAAFIPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
        },
      },
      async ({ baseUrl, adminToken, db }) => {
        // Seed two pending evc_api orders
        const now = new Date().toISOString();
        await db.run(
          `INSERT INTO payment_orders (
             id, reference_id, plan_id, amount_usd, payment_method, customer_name,
             sender_phone, receiver_number, customer_note, goal, external_tx_id,
             status, rejection_reason, verified_by, gateway_env, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            'ord_s17_1',
            'EVC-1M-S17OK',
            '1m',
            5,
            'evc_api',
            'Ahmed Test',
            '252615111222',
            '0615000101',
            '',
            'loss',
            '',
            'PENDING_VERIFICATION',
            '',
            '',
            'sandbox',
            now,
            now,
          ],
        );

        // 1. Invalid HMAC rejected with 401
        const badBody = JSON.stringify({ eventId: 'evt_bad', params: { state: 'APPROVED', referenceId: 'EVC-1M-S17OK', transactionId: 'TX1', txAmount: 5, currency: 'USD' } });
        const badRes = await fetch(`${baseUrl}/api/payments/waafipay/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-waafipay-signature': 'deadbeef'.repeat(8) },
          body: badBody,
        });
        assert.equal(badRes.status, 401);

        // 2. Underpaid APPROVED webhook rejected safely (no pass issued)
        const mismatchBody = JSON.stringify({
          eventId: 'evt_amt_bad',
          responseCode: '2001',
          errorCode: '0',
          env: 'sandbox',
          params: { state: 'APPROVED', referenceId: 'EVC-1M-S17OK', transactionId: 'TX-BAD', txAmount: '1.00', currency: 'USD' },
        });
        const mismatchRes = await fetch(`${baseUrl}/api/payments/waafipay/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-waafipay-signature': signPayload(WEBHOOK_SECRET, mismatchBody) },
          body: mismatchBody,
        });
        assert.equal(mismatchRes.status, 200);
        assert.equal((await mismatchRes.json()).status, 'REJECTED_AMOUNT_MISMATCH');
        assert.equal(await db.get('SELECT * FROM plan_passes WHERE order_reference_id = ?', ['EVC-1M-S17OK']), undefined);

        // 3. Valid APPROVED webhook activates order and pass
        const approveBody = JSON.stringify({
          eventId: 'evt_ok_1',
          responseCode: '2001',
          errorCode: '0',
          env: 'sandbox',
          params: { state: 'APPROVED', referenceId: 'EVC-1M-S17OK', transactionId: 'TX-OK-1', txAmount: '5.00', currency: 'USD' },
        });
        const approveRes = await fetch(`${baseUrl}/api/payments/waafipay/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-waafipay-signature': signPayload(WEBHOOK_SECRET, approveBody) },
          body: approveBody,
        });
        assert.equal(approveRes.status, 200);
        assert.equal((await approveRes.json()).status, 'PROCESSED_APPROVED');

        const passAfterApprove = await db.get<{ pass_code: string }>(
          'SELECT pass_code FROM plan_passes WHERE order_reference_id = ?',
          ['EVC-1M-S17OK'],
        );
        assert.ok(passAfterApprove?.pass_code, 'Pass should be created on valid webhook approval');

        // 4. Duplicate webhook replay returns duplicate:true without creating a second pass
        const replayRes = await fetch(`${baseUrl}/api/payments/waafipay/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-waafipay-signature': signPayload(WEBHOOK_SECRET, approveBody) },
          body: approveBody,
        });
        assert.equal(replayRes.status, 200);
        assert.equal((await replayRes.json()).duplicate, true);

        // 5. Declined webhook never downgrades already-APPROVED order
        const declinedBody = JSON.stringify({
          eventId: 'evt_decl_after_ok',
          env: 'sandbox',
          params: { state: 'DECLINED', referenceId: 'EVC-1M-S17OK' },
        });
        const declRes = await fetch(`${baseUrl}/api/payments/waafipay/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-waafipay-signature': signPayload(WEBHOOK_SECRET, declinedBody) },
          body: declinedBody,
        });
        assert.equal(declRes.status, 200);
        assert.equal((await declRes.json()).status, 'IGNORED_NO_DOWNGRADE');

        // 6. REVERSED webhook transitions order to REVERSED and immediately revokes pass token
        const revBody = JSON.stringify({
          eventId: 'evt_rev_1',
          env: 'sandbox',
          params: { state: 'REVERSED', referenceId: 'EVC-1M-S17OK', transactionId: 'TX-OK-1' },
        });
        const revRes = await fetch(`${baseUrl}/api/payments/waafipay/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-waafipay-signature': signPayload(WEBHOOK_SECRET, revBody) },
          body: revBody,
        });
        assert.equal(revRes.status, 200);
        assert.equal((await revRes.json()).status, 'PROCESSED_REVERSED');

        const revOrder = await db.get<{ status: string }>('SELECT status FROM payment_orders WHERE reference_id = ?', ['EVC-1M-S17OK']);
        assert.equal(revOrder?.status, 'REVERSED');

        const revokedFlag = await db.get<{ value: string }>(
          'SELECT `value` FROM app_settings WHERE `key` = ?',
          [`pass_token_revoked:${passAfterApprove!.pass_code.toUpperCase()}`],
        );
        assert.equal(revokedFlag?.value, '1');

        // 7. Re-approving REVERSED order via Admin /approve is blocked with 409
        const reApproveRes = await fetch(`${baseUrl}/api/admin/orders/EVC-1M-S17OK/approve`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        assert.equal(reApproveRes.status, 409);

        // 8. Admin webhook list returns redacted history
        const whListRes = await fetch(`${baseUrl}/api/admin/waafipay/webhooks`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        assert.equal(whListRes.status, 200);
        const whListJson = await whListRes.json();
        assert.ok(Array.isArray(whListJson.events) && whListJson.events.length >= 4);
      },
    );
  });

  it('reconciles pending EVC orders, enforces activation safeguards, and handles admin refund/reversal', async () => {
    let fetchCalls = 0;
    const mockFetch: typeof globalThis.fetch = async (_url, init) => {
      fetchCalls += 1;
      const body = JSON.parse(String(init?.body || '{}'));
      if (body.serviceName === 'API_GET_TRANSACTION_INFO') {
        if (body.serviceParams?.referenceId === 'EVC-1M-REC1') {
          return new Response(
            JSON.stringify({
              responseCode: '2001',
              errorCode: '0',
              params: {
                state: 'APPROVED',
                referenceId: 'EVC-1M-REC1',
                transactionId: 'TX-REC-1',
                txAmount: '5.00',
                currency: 'USD',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({ responseCode: '2001', errorCode: '0', params: { state: 'PENDING' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (body.serviceName === 'API_REVERSAL') {
        return new Response(
          JSON.stringify({
            responseCode: '2001',
            errorCode: '0',
            params: { state: 'REVERSED', transactionId: body.serviceParams?.transactionId },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 400 });
    };

    await withPaymentReliabilityServer(
      {
        envExtra: {
          WAAFIPAY_ENV: 'sandbox',
          WAAFIPAY_MERCHANT_UID: 'M_S17',
          WAAFIPAY_API_USER_ID: 'U_S17',
          WAAFIPAY_API_KEY: 'K_S17_SECRET',
        },
        waafiPayFetchImpl: mockFetch,
      },
      async ({ baseUrl, adminToken, db }) => {
        const now = new Date().toISOString();
        await db.run(
          `INSERT INTO payment_orders (
             id, reference_id, plan_id, amount_usd, payment_method, customer_name,
             sender_phone, receiver_number, customer_note, goal, external_tx_id,
             status, rejection_reason, verified_by, gateway_env, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            'ord_rec_1',
            'EVC-1M-REC1',
            '1m',
            5,
            'evc_api',
            'Halima Test',
            '252615222333',
            '0615000101',
            '',
            'gain',
            '',
            'PENDING_VERIFICATION',
            '',
            '',
            'sandbox',
            now,
            now,
          ],
        );
        // Tampered amount order (should be blocked from admin approve!)
        await db.run(
          `INSERT INTO payment_orders (
             id, reference_id, plan_id, amount_usd, payment_method, customer_name,
             sender_phone, receiver_number, customer_note, goal, external_tx_id,
             status, rejection_reason, verified_by, gateway_env, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            'ord_tamper_1',
            'MAN-3M-BADAMT',
            '3m',
            1, // Canonical 3m price is $10
            'manual',
            'Tamper Test',
            '0615999000',
            '0615000101',
            '',
            'loss',
            '',
            'PENDING_VERIFICATION',
            '',
            '',
            null,
            now,
            now,
          ],
        );

        // Unauthorized reconciliation denied
        assert.equal(
          (await fetch(`${baseUrl}/api/admin/orders/EVC-1M-REC1/reconcile`, { method: 'POST' })).status,
          401,
        );

        // Tampered amount order blocked from approval (409)
        const tamperRes = await fetch(`${baseUrl}/api/admin/orders/MAN-3M-BADAMT/approve`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        assert.equal(tamperRes.status, 409);

        // Reconcile pending EVC order approves it & creates pass
        const recRes = await fetch(`${baseUrl}/api/admin/orders/EVC-1M-REC1/reconcile`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        assert.equal(recRes.status, 200);
        const recJson = await recRes.json();
        assert.equal(recJson.status, 'APPROVED');
        assert.ok(recJson.passCode);

        // Direct reject & delete on APPROVED order are blocked (409)
        assert.equal(
          (
            await fetch(`${baseUrl}/api/admin/orders/EVC-1M-REC1/reject`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
              body: JSON.stringify({ reason: 'test' }),
            })
          ).status,
          409,
        );
        assert.equal(
          (
            await fetch(`${baseUrl}/api/admin/orders/EVC-1M-REC1`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${adminToken}` },
            })
          ).status,
          409,
        );

        // Admin reversal with gateway API_REVERSAL marks order REVERSED & revokes pass
        const refundRes = await fetch(`${baseUrl}/api/admin/orders/EVC-1M-REC1/refund`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            mode: 'reversal',
            reason: 'Customer requested reversal',
            executeGatewayReversal: true,
          }),
        });
        assert.equal(refundRes.status, 200);
        const refundJson = await refundRes.json();
        assert.equal(refundJson.status, 'REVERSED');
        assert.equal(refundJson.gatewayReversed, true);
        assert.equal(refundJson.passRevoked, true);

        // Admin overview reports accurate net vs refunded revenue
        const ovRes = await fetch(`${baseUrl}/api/admin/overview`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const ovJson = await ovRes.json();
        assert.equal(ovJson.stats.reversedCount, 1);
        assert.equal(ovJson.stats.refundedRevenueUsd, 5);
        assert.equal(ovJson.stats.netRevenueUsd, 0);
        assert.ok(fetchCalls >= 2);
      },
    );
  });
});

