import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  parseDobParts,
  validateAdultDob,
  isLegacyAdultBirthYear,
  calculateAdultMetrics,
  SOMALI_FOOD_COMPOSITION,
  MEAL_RECIPES,
  computeRecipeBreakdown,
  sanitizeWorkoutLineForSafety,
  validateAndNormalizePlanResponse,
  validateAndNormalizeRecalibration,
} from '../src/lib/fitplanClinical';

// ---------------------------------------------------------------------------
// 1. UNIT TESTS: ADULT-ONLY (18+) COMPLETE DOB & CLINICAL SCREENING LOGIC
// ---------------------------------------------------------------------------

describe('Adult-Only (18+) Date of Birth & Screening Metrics', () => {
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

  it('enforces screening disclaimer and never applies deficit during pregnancy or breastfeeding', () => {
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
      barriers: ['heart_condition'],
    });
    assert.equal(heartUser.requiresProfessionalReview, true);
    assert.equal(heartUser.burnGoal, 160);
  });
});

// ---------------------------------------------------------------------------
// 2. UNIT TESTS: EVIDENCE-BASED SOMALI FOOD DATABASE & RECIPE CONSISTENCY
// ---------------------------------------------------------------------------

describe('Somali Food Database & Ingredient-Summed Recipes', () => {
  it('covers all 14 audited Somali food groups with documented sources', () => {
    const requiredGroups = [
      'Canjeero',
      'Rooti',
      'Fuul',
      'Digir',
      'Bariis',
      'Baasto',
      'Hilib',
      'Digaag',
      'Kalluun',
      'Ukun',
      'Caano',
      'Boorash',
      'Khudaar',
      'Miro',
    ];
    const groupsPresent = new Set(Object.values(SOMALI_FOOD_COMPOSITION).map((f) => f.group));
    for (const grp of requiredGroups) {
      assert.ok(groupsPresent.has(grp as any), `Missing required Somali food group: ${grp}`);
    }
    for (const item of Object.values(SOMALI_FOOD_COMPOSITION)) {
      assert.ok(item.source.length > 5, `Missing source for ${item.id}`);
      assert.ok(item.state === 'cooked' || item.state === 'raw');
    }
  });

  it('computes meal calories and macros directly from ingredient sum and matches total weight', () => {
    const targets: Array<[string, 'quraac' | 'qado' | 'casho', number]> = [
      ['canjeero_ukun', 'quraac', 520],
      ['fuul_rooti', 'quraac', 500],
      ['boorash_caano', 'quraac', 480],
      ['bariis_digaag', 'qado', 680],
      ['baasto_hilib', 'qado', 700],
      ['kalluun_digir', 'casho', 550],
      ['casho_digir_miro', 'casho', 490],
    ];
    for (const [id, slot, target] of targets) {
      assert.ok(MEAL_RECIPES[id], `Recipe missing: ${id}`);
      const b = computeRecipeBreakdown(id, slot, target);
      const sumWeight = b.ingredients.reduce((acc, ing) => acc + ing.grams, 0);
      const sumKcal = b.ingredients.reduce((acc, ing) => acc + ing.kcal, 0);
      const sumP = Math.round(b.ingredients.reduce((acc, ing) => acc + ing.proteinG, 0));
      const sumC = Math.round(b.ingredients.reduce((acc, ing) => acc + ing.carbsG, 0));
      const sumF = Math.round(b.ingredients.reduce((acc, ing) => acc + ing.fatG, 0));

      assert.equal(b.totalCookedWeightG, sumWeight);
      assert.equal(b.kcal, Math.round(sumKcal));
      assert.equal(b.proteinG, sumP);
      assert.equal(b.carbsG, sumC);
      assert.equal(b.fatG, sumF);
      assert.ok(b.oilAssumptions.length > 0);
      assert.ok(b.sourceSummary.length > 0);
    }
  });
});

// ---------------------------------------------------------------------------
// 3. UNIT TESTS: WORKOUT SAFETY & DETERMINISTIC AI VALIDATION
// ---------------------------------------------------------------------------

describe('Workout Safety Filters & Deterministic AI Normalization', () => {
  it('filters contraindicated exercises for heart, back, knee, and pregnancy', () => {
    const heart = sanitizeWorkoutLineForSafety('HIIT Sprints & Burpees 20 mins', ['heart_condition'], 'none');
    assert.equal(heart.replaced, true);

    const back = sanitizeWorkoutLineForSafety('Heavy Romanian Deadlift 4x8', ['back_pain'], 'none');
    assert.equal(back.replaced, true);

    const knee = sanitizeWorkoutLineForSafety('Jump Squats & Walking Lunges', ['knee_pain'], 'none');
    assert.equal(knee.replaced, true);

    const preg = sanitizeWorkoutLineForSafety('Weighted Russian Twist & Crunches', [], 'pregnant_t2');
    assert.equal(preg.replaced, true);

    const safeWalk = sanitizeWorkoutLineForSafety('Socod tartiib ah 20 daqiiqo', ['heart_condition'], 'none');
    assert.equal(safeWalk.replaced, false);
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
        targetCalories: 900, // dangerous AI calorie hallucination — must be overridden!
        coachAdviceSomali: '<b>Cun 900 kcal</b>',
        mealPlan: [{ day: 'Isniin', breakfast: 'Fuul', lunch: 'Bariis', dinner: 'Kalluun', calories: 900 }],
        workoutPlan: [
          {
            day: 'Isniin',
            focus: 'Cardio',
            durationMinutes: 90,
            exercises: ['Jump Squats 4x15', 'Russian Twist 3x20'],
          },
        ],
      },
      metrics,
      ['knee_pain'],
      'pregnant_t2',
    );

    assert.equal(normalized.targetCalories, metrics.targetCalories);
    assert.equal(normalized.mealPlan[0].calories, metrics.targetCalories);
    assert.equal(normalized.workoutPlan[0].durationMinutes, 30); // bounded safely
    assert.ok(!normalized.workoutPlan[0].exercises.some((ex) => /jump squat|russian twist/i.test(ex)));
    assert.ok(!normalized.coachAdviceSomali.includes('<b>'));

    const recal = validateAndNormalizeRecalibration(
      {
        updatedDailyCalories: 850,
        workoutAdjustments: ['Heavy Deadlift 5x5', 'Burpees 10 mins'],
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
// 4. INTEGRATION TESTS: EXPRESS SECURITY, PAYMENTS, QR PASSES & PROGRESS SYNC
// ---------------------------------------------------------------------------

describe('FitPlan Server API Security, Payments & Pass Integration', () => {
  let tmpDir: string;
  let server: http.Server;
  let baseUrl: string;
  let adminToken = '';

  before(async () => {
    process.env.FITPLAN_NO_LISTEN = '1';
    process.env.NODE_ENV = 'test';
    delete process.env.ADMIN_PASSCODE; // test initial setup cleanly
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitplan-test-'));
    const { createFitPlanApp } = await import('../server');
    const { app } = await createFitPlanApp({ dataDir: tmpDir, disableExternalAi: true });
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('sets security headers and no-store caching headers on API responses', async () => {
    const res = await fetch(`${baseUrl}/api/public/payment-config`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.ok(String(res.headers.get('cache-control') || '').includes('no-store'));
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(data.merchantName);
    assert.ok(data.plans?.['3m']);
  });

  it('locks admin login after repeated failed passcode attempts and authenticates valid admin', async () => {
    const setupRes = await fetch(`${baseUrl}/api/admin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'StrongPass123!' }),
    });
    assert.equal(setupRes.status, 200);
    const setupJson = await setupRes.json();
    assert.ok(setupJson.token);
    adminToken = setupJson.token;

    // 5 wrong passcode attempts should trigger 429 lockout on the 5th failure
    let lockedStatus = 0;
    for (let i = 0; i < 6; i++) {
      const failRes = await fetch(`${baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'wrong-pin-' + i }),
      });
      if (failRes.status === 429) {
        lockedStatus = failRes.status;
        break;
      }
      assert.equal(failRes.status, 401);
    }
    assert.equal(lockedStatus, 429);
  });

  it('rejects minor (<18) in manual payment & AI plan generation, and handles full verified order-to-pass lifecycle', async () => {
    // Under-18 manual payment rejection
    const minorPay = await fetch(`${baseUrl}/api/payments/manual/submit`, {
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

    // Under-18 AI plan generation rejection
    const minorGen = await fetch(`${baseUrl}/api/generate-plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dob: '2011-05-20',
        gender: 'dumar',
        weight: 55,
        height: 160,
        goal: 'dhimis',
      }),
    });
    assert.equal(minorGen.status, 400);

    // Valid 18+ manual payment submission
    const validPay = await fetch(`${baseUrl}/api/payments/manual/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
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
    assert.equal(payJson.verificationMode, 'manual_admin_verification');
    assert.ok(payJson.referenceId.startsWith('MAN-3M-'));
    assert.ok(payJson.orderToken);
    assert.ok(!String(payJson.senderPhone).includes('0615998877')); // masked!

    // Duplicate within 2 minutes returns duplicate=true with existing reference
    const dupPending = await fetch(`${baseUrl}/api/payments/manual/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: '3m',
        senderPhone: '0615998877',
        profileSnapshot: { dob: '1995-03-10', gender: 'dumar', weightKg: 74, heightCm: 165 },
      }),
    });
    assert.equal(dupPending.status, 200);
    const dupJson = await dupPending.json();
    assert.equal(dupJson.duplicate, true);
    assert.equal(dupJson.referenceId, payJson.referenceId);
    assert.equal(dupJson.orderToken, undefined);

    // Reusing externalTxId on a different order returns 409 Conflict
    const txReuse = await fetch(`${baseUrl}/api/payments/manual/submit`, {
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
    const approveRes = await fetch(`${baseUrl}/api/admin/orders/${payJson.referenceId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(approveRes.status, 200);

    // Public payment status WITHOUT orderToken returns requiresOrderToken=true and NO pass/PII
    const unauthStatus = await fetch(`${baseUrl}/api/payments/status/${payJson.referenceId}`);
    assert.equal(unauthStatus.status, 200);
    const unauthJson = await unauthStatus.json();
    assert.equal(unauthJson.requiresOrderToken, true);
    assert.equal(unauthJson.pass, undefined);
    assert.equal(unauthJson.senderPhone, undefined);

    // Status WITH orderToken returns active pass + strong passCode + passToken
    const authStatus = await fetch(
      `${baseUrl}/api/payments/status/${payJson.referenceId}`,
      { headers: { 'x-order-token': payJson.orderToken } },
    );
    assert.equal(authStatus.status, 200);
    const authJson = await authStatus.json();
    assert.equal(authJson.approved, true);
    assert.ok(authJson.pass?.passCode?.startsWith('FP-'));
    assert.ok(authJson.pass?.passToken);
    assert.ok(!authJson.pass?.senderPhone); // never leaked on pass payload

    const passCode = authJson.pass.passCode as string;
    const passToken = authJson.pass.passToken as string;

    // Public /api/checkin/:code without passToken returns minimal summary & requiresToken=true
    const publicCheckin = await fetch(`${baseUrl}/api/checkin/${passCode}`);
    assert.equal(publicCheckin.status, 200);
    const publicCheckinJson = await publicCheckin.json();
    assert.equal(publicCheckinJson.requiresToken, true);
    assert.equal(publicCheckinJson.profile, undefined);
    assert.equal(publicCheckinJson.history, undefined);

    // Unauthenticated recalibrate & sync-progress are blocked with 401
    const unauthSync = await fetch(`${baseUrl}/api/passes/sync-progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passCode, progress: { '1': { breakfast: true } } }),
    });
    assert.equal(unauthSync.status, 401);

    const unauthRecal = await fetch(`${baseUrl}/api/checkin/${passCode}/recalibrate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentWeightKg: 72 }),
    });
    assert.equal(unauthRecal.status, 401);

    // Manual unlock via last 4 phone digits succeeds and returns passToken
    const unlockBad = await fetch(`${baseUrl}/api/checkin/${passCode}/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proof: '0000' }),
    });
    assert.equal(unlockBad.status, 403);

    const unlockOk = await fetch(`${baseUrl}/api/checkin/${passCode}/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proof: '8877' }),
    });
    assert.equal(unlockOk.status, 200);
    const unlockOkJson = await unlockOk.json();
    assert.equal(unlockOkJson.passToken, passToken);

    // Authenticated progress sync merges safely without clobbering existing completed ticks
    const sync1 = await fetch(`${baseUrl}/api/passes/sync-progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': passToken },
      body: JSON.stringify({
        passCode,
        progress: { '1': { breakfast: true, lunch: false, waterGlasses: 6, exerciseDone: [true, false] } },
      }),
    });
    assert.equal(sync1.status, 200);

    const sync2 = await fetch(`${baseUrl}/api/passes/sync-progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': passToken },
      body: JSON.stringify({
        passCode,
        progress: { '1': { breakfast: false, lunch: true, waterGlasses: 4, exerciseDone: [false, true] } },
      }),
    });
    assert.equal(sync2.status, 200);

    // Authenticated checkin shows merged Day 1 progress (breakfast=true, lunch=true, water=6, exerciseDone=[true,true])
    const fullCheckin = await fetch(`${baseUrl}/api/checkin/${passCode}`, {
      headers: { 'x-pass-token': passToken },
    });
    assert.equal(fullCheckin.status, 200);
    const fullJson = await fullCheckin.json();
    assert.equal(fullJson.requiresToken, false);
    assert.equal(fullJson.progress['1'].breakfast, true);
    assert.equal(fullJson.progress['1'].lunch, true);
    assert.equal(fullJson.progress['1'].waterGlasses, 6);
    assert.deepEqual(fullJson.progress['1'].exerciseDone, [true, true]);

    // Deterministic recalibration without external Gemini key falls back cleanly to safe clinical metrics
    const recalRes = await fetch(`${baseUrl}/api/checkin/${passCode}/recalibrate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pass-token': passToken },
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
  });
});
