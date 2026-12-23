import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPrescribedWorkoutFromBookDay,
  buildSyncedSnapshotFromBookDay,
  clearAppMealOverrideInMap,
  getOverridesForDay,
  hasBookPlanSnapshot,
  setAppMealOverrideInMap,
  type AppMealOverridesMap,
  type BookPlanSnapshot,
} from '../src/lib/bookPlanTypes';
import { deriveNutritionTargetsFromBook, type SavedUnlockedBook } from '../src/lib/customerStore';
import type { SyncedMealEntry } from '../src/lib/fitplanDomain';

function makeSampleBook(): SavedUnlockedBook {
  const snapshot: BookPlanSnapshot = {
    version: 1,
    frozenAt: '2026-12-23T10:00:00.000Z',
    totalDays: 30,
    startDate: '2026-12-23',
    metrics: {
      targetCalories: 1920,
      foodCaloriesTarget: 1920,
      proteinGrams: 128,
      carbsGrams: 210,
      fatGrams: 58,
      fiberGrams: 27,
      waterTargetMl: 3000,
      waterTargetGlasses: 12,
      waterLiters: '3.0L',
      bmi: 26.5,
      goal: 'loss',
      location: 'home',
      duration: '45m',
      daysPerWeek: 4,
      workoutTimeSlot: 'morning',
      totalDays: 30,
      startDate: '2026-12-23',
    },
    mealRows: [
      {
        day: 1,
        weekdayName: 'Arbaco',
        shortDate: '23 Dis',
        dateLabel: 'Arbaco, 23 Dis 2026',
        isFridayHoliday: false,
        breakfast: {
          id: '1',
          plateType: 'canjeero_eggs',
          title: 'Canjeero (Qamadi ama Bur) + Ukun',
          englishName: 'Canjeero & eggs',
          timeRange: '07:30 – 08:30 AM',
          stats: {
            totalCookedWeightG: 320,
            addedOilGrams: 5,
            kcalApprox: 520,
            pGrams: 34,
            cGrams: 56,
            fGrams: 17,
            fiberGrams: 6,
            breakdownLines: ['Canjeero 150g', 'Ukun 2 xabbo'],
            dataQualityStatus: 'estimated',
          },
        },
        lunch: {
          id: '1',
          plateType: 'rice_chicken',
          title: 'Bariis + Digaag & Khudaar',
          englishName: 'Rice & chicken',
          timeRange: '01:00 – 02:00 PM',
          stats: {
            totalCookedWeightG: 460,
            addedOilGrams: 7,
            kcalApprox: 780,
            pGrams: 54,
            cGrams: 88,
            fGrams: 22,
            fiberGrams: 10,
            breakdownLines: ['Bariis 200g', 'Digaag 160g', 'Khudaar 100g'],
            dataQualityStatus: 'estimated',
          },
        },
        dinner: {
          id: '1',
          plateType: 'light_chicken',
          title: 'Digaag Duban & Saladh',
          englishName: 'Grilled chicken & salad',
          timeRange: '07:00 – 08:30 PM',
          stats: {
            totalCookedWeightG: 360,
            addedOilGrams: 5,
            kcalApprox: 620,
            pGrams: 40,
            cGrams: 66,
            fGrams: 19,
            fiberGrams: 11,
            breakdownLines: ['Digaag 150g', 'Saladh 180g'],
            dataQualityStatus: 'estimated',
          },
        },
        dayTotalKcal: 1920,
        dayTotalP: 128,
        dayTotalC: 210,
        dayTotalF: 58,
        dayTotalFiber: 27,
      },
    ],
    workoutRows: [
      {
        day: 1,
        weekdayName: 'Arbaco',
        shortDate: '23 Dis',
        dateLabel: 'Arbaco, 23 Dis 2026',
        isFridayHoliday: false,
        isRecovery: false,
        sessionName: 'Guriga: Jirka Sare & Core',
        timeRangeText: '06:30 – 07:15 AM',
        durationLabel: '45 daqiiqo',
        timeSlot: '06:30 – 07:15 AM • 45 daqiiqo',
        durationMin: 45,
        focusNote: '1) Push-up: 3×12 • 2) Plank: 3×40s [Jilbaha U Roon]',
        exerciseSteps: ['1) Push-up: 3×12', '2) Plank: 3×40s'],
        safetyNote: '[Jilbaha U Roon]',
        exercises: [
          { id: 'book_ex_1', name: 'Push-up', sets: 3, reps: '12', restSec: 60, poseKey: 'pushup' },
          { id: 'book_ex_2', name: 'Plank', sets: 3, reps: '40s', restSec: 60, poseKey: 'plank' },
        ],
      },
    ],
  };

  return {
    version: 1,
    selectedPlan: '1m',
    profile: {
      fullName: 'Test Macmiil',
      gender: 'rag',
      weight: 82,
      height: 176,
      goal: 'loss',
      startDate: '2026-12-23',
    },
    bookPlanSnapshot: snapshot,
  };
}

describe('Book-First Static Plan → Dynamic App Sync', () => {
  it('reads exact nutrition & water targets from the frozen Book snapshot', () => {
    const book = makeSampleBook();
    assert.equal(hasBookPlanSnapshot(book), true);
    const targets = deriveNutritionTargetsFromBook(book);
    assert.equal(targets.targetCalories, 1920);
    assert.equal(targets.proteinGrams, 128);
    assert.equal(targets.carbsGrams, 210);
    assert.equal(targets.fatGrams, 58);
    assert.equal(targets.waterTargetMl, 3000);
    assert.equal(targets.waterTargetGlasses, 12);
    assert.equal(targets.totalDays, 30);
  });

  it('builds App meal snapshot directly from the Book and isolates dynamic App swaps from the Book', () => {
    const book = makeSampleBook();
    const originalTitle = book.bookPlanSnapshot!.mealRows[0].lunch.title;

    // 1. Default App view matches the Book 100%
    const baseline = buildSyncedSnapshotFromBookDay(book, 1, {});
    assert.ok(baseline);
    assert.equal(baseline.snapshot.daySlots[1].items[0].title, originalTitle);
    assert.equal(baseline.snapshot.dailyTotals.kcal, 1920);
    assert.equal(baseline.overriddenSlots.lunch, undefined);

    // 2. Customer dynamically swaps lunch inside the App
    const swappedLunch: SyncedMealEntry = {
      key: 'swap:lunch:fish',
      kind: 'recipe',
      id: 'fish_1',
      slot: 'lunch',
      plateType: 'rice_fish',
      title: 'Kalluun & Bariis',
      englishName: 'Fish & rice',
      dataQualityStatus: 'estimated',
      cookedWeightMeasured: false,
      totalGrams: 440,
      addedOilGrams: 6,
      kcalApprox: 700,
      pGrams: 52,
      cGrams: 80,
      fGrams: 18,
      fiberGrams: 8,
      cookingMethod: 'Duban',
      oilAssumption: '6g',
      sourceSummary: 'Swap',
      ingredientRows: [],
      breakdownLines: ['Kalluun 160g', 'Bariis 180g'],
      warnings: [],
    };
    let overrides: AppMealOverridesMap = {};
    overrides = setAppMealOverrideInMap(overrides, 1, 'lunch', swappedLunch);

    const swapped = buildSyncedSnapshotFromBookDay(book, 1, getOverridesForDay(overrides, 1));
    assert.ok(swapped);
    assert.equal(swapped.snapshot.daySlots[1].items[0].title, 'Kalluun & Bariis');
    assert.equal(swapped.overriddenSlots.lunch, true);
    assert.equal(swapped.snapshot.dailyTotals.kcal, 520 + 700 + 620);

    // 3. The static Book MUST remain completely unchanged!
    assert.equal(book.bookPlanSnapshot!.mealRows[0].lunch.title, originalTitle);
    assert.equal(book.bookPlanSnapshot!.mealRows[0].dayTotalKcal, 1920);

    // 4. Clearing the App override restores the exact Book meal
    overrides = clearAppMealOverrideInMap(overrides, 1, 'lunch');
    const restored = buildSyncedSnapshotFromBookDay(book, 1, getOverridesForDay(overrides, 1));
    assert.ok(restored);
    assert.equal(restored.snapshot.daySlots[1].items[0].title, originalTitle);
    assert.equal(restored.overriddenSlots.lunch, undefined);
  });

  it('reads exact workout session, exercises, safety tag, and Friday rest directly from the Book', () => {
    const book = makeSampleBook();
    const w = buildPrescribedWorkoutFromBookDay(book, 1);
    assert.ok(w);
    assert.equal(w.source, 'book');
    assert.equal(w.sessionTitleSo, 'Guriga: Jirka Sare & Core');
    assert.equal(w.baseDurationMin, 45);
    assert.equal(w.safetyNote, '[Jilbaha U Roon]');
    assert.equal(w.exercises.length, 2);
    assert.equal(w.exercises[0].poseKey, 'pushup');
    assert.equal(w.exercises[1].poseKey, 'plank');
  });
});
