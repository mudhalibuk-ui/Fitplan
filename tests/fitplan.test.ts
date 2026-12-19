import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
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
} from '../src/lib/fitplanDomain';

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
