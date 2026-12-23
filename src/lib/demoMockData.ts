/**
 * Strictly in-memory mock/sample customer data used exclusively when visitors
 * preview the FitPlan App & Book in read-only Demo Mode.
 *
 * NEVER persisted to localStorage, cookies, or any backend database.
 */

import {
  buildSyncedMealPlanFromCatalog,
} from './fitplanDomain';
import type { ExtendedDayTrackerEntry } from './fitplanSmartExperience';
import type { SavedUnlockedBook } from './customerStore';
import type { SavedFoodCatalogState } from '../components/SomaliFoodCatalogModal';

function getDaysAgoIsoDate(daysAgo: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildDemoBook(): SavedUnlockedBook {
  return {
    version: 1,
    selectedPlan: '3m',
    txCode: '',
    pendingOrderRef: '',
    orderToken: '',
    passInfo: null,
    profile: {
      fullName: 'Axmed Maxamed (Demo)',
      gender: 'rag',
      femaleStatus: 'none',
      weight: 82,
      targetWeight: 74,
      height: 176,
      dob: '1998-05-12',
      birthYear: 1998,
      dailyActivity: 'moderate',
      sleepHours: '7-8h',
      currentWater: 'medium',
      goal: 'loss',
      location: 'home',
      duration: '45m',
      daysPerWeek: 4,
      workoutTimeSlot: 'morning',
      startDate: getDaysAgoIsoDate(13), // Day 14 of 90
      dinnerPreference: 'light',
      avoid: 'Sonkor cad iyo cabitaannada macaan',
      activeMealPlanningMode: 'automatic_meal_plan',
    },
    savedAt: new Date().toISOString(),
  };
}

export function buildDemoTrackers(): Record<string, ExtendedDayTrackerEntry> {
  const nowIso = new Date().toISOString();
  const weights = [82.0, 81.8, 81.5, 81.1, 80.7, 80.2, 79.9, 79.6];
  const map: Record<string, ExtendedDayTrackerEntry> = {};

  const sampleDays = [7, 8, 9, 10, 11, 12, 13, 14];
  sampleDays.forEach((dayNum, idx) => {
    const daysAgo = 14 - dayNum;
    const dateIso = getDaysAgoIsoDate(daysAgo);
    const isToday = dayNum === 14;
    const waterGlasses = isToday ? 6 : 8 + (idx % 3);
    const sleepHours = isToday ? 7.5 : 7 + (idx % 2) * 0.5;
    const workoutDone = !isToday && idx % 3 !== 2;

    map[String(dayNum)] = {
      dateIso,
      breakfast: true,
      lunch: !isToday || idx % 2 === 0,
      dinner: !isToday,
      snacks: true,
      waterGlasses,
      sleepHours,
      workout: workoutDone,
      exerciseDone: workoutDone
        ? [true, true, true, true]
        : [true, false, false, false],
      dailyCheckin: {
        dateIso,
        mealsChecked: true,
        waterGlasses,
        waterLogged: waterGlasses > 0,
        workoutStatus: isToday ? 'pending' : workoutDone ? 'completed' : 'skipped',
        energyLevel: isToday ? 4 : (idx % 2 === 0 ? 3 : 4),
        fatigueLevel: 2,
        sorenessLevel: 2,
        recoveryStatus: idx % 4 === 2 ? 'moderate' : 'good',
        sleepHours,
        sleepQuality: 'good',
        weightKg: weights[idx] ?? 79.6,
        note: isToday ? '' : 'Maalin wanaagsan — cuntada iyo biyaha waa raacay.',
        updatedAt: nowIso,
      },
      workoutLog: workoutDone
        ? {
            status: 'completed',
            actualDurationMin: 38,
            difficulty: 'just_right',
            fatigueLevel: 2,
            updatedAt: nowIso,
          }
        : undefined,
      updatedAt: nowIso,
      pendingSync: false,
    };
  });

  return map;
}

export function buildDemoCatalogState(): SavedFoodCatalogState {
  const snapshot = buildSyncedMealPlanFromCatalog(
    {
      selectionMode: 'automatic',
      frequency: 3,
      dinnerPreference: 'light',
      allergies: [],
      otherAllergyText: '',
      intolerances: [],
      likedIds: [],
      dislikedIds: [],
      unavailableIds: [],
      selectedItems: [],
    },
    {
      targetCalories: 1950,
      proteinGrams: 132,
      carbsGrams: 220,
      fatGrams: 59,
    },
  );

  return {
    version: 1,
    selectionMode: 'automatic',
    activeMealPlanningMode: 'automatic_meal_plan',
    modeSelectedByCustomer: true,
    planVersionNum: 1,
    modeVersionHistory: [],
    frequency: 3,
    dinnerPreference: 'light',
    allergies: [],
    otherAllergyText: '',
    intolerances: [],
    likedIds: [],
    dislikedIds: [],
    unavailableIds: [],
    selectedItems: [],
    customSelectedItems: [],
    totals: snapshot.dailyTotals,
    resolvedPlanSnapshot: snapshot,
    updatedAt: new Date().toISOString(),
  };
}
