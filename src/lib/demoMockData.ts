/**
 * Strictly in-memory mock/sample customer data used exclusively when visitors
 * preview the FitPlan App & Book in read-only Demo Mode.
 *
 * Visitors can pick their preferred goal (weight loss, weight gain, lean/toning),
 * gender/trainer style (men or hijab-friendly women), and workout location (home/gym)
 * to inspect a realistic 21-day sample journey tailored to them.
 *
 * NEVER persisted to localStorage, cookies, or any backend database.
 */

import {
  buildSyncedMealPlanFromCatalog,
  type EatingFrequency,
} from './fitplanDomain';
import type { ExtendedDayTrackerEntry } from './fitplanSmartExperience';
import type { SavedUnlockedBook } from './customerStore';
import type { SavedFoodCatalogState } from '../components/SomaliFoodCatalogModal';

export type DemoGoalKey = 'loss' | 'gain' | 'lean';
export type DemoGenderKey = 'rag' | 'dumar';
export type DemoLocationKey = 'home' | 'gym';

export interface DemoPersonaSelection {
  goal: DemoGoalKey;
  gender: DemoGenderKey;
  location: DemoLocationKey;
}

export const DEFAULT_DEMO_SELECTION: DemoPersonaSelection = {
  goal: 'loss',
  gender: 'rag',
  location: 'home',
};

export interface DemoPersonaProfile {
  fullName: string;
  gender: DemoGenderKey;
  goal: DemoGoalKey;
  startWeightKg: number;
  currentWeightKg: number;
  targetWeightKg: number;
  heightCm: number;
  dob: string;
  birthYear: number;
  targetCalories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  frequency: EatingFrequency;
  dinnerPreference: 'light' | 'any';
  avoid: string;
  headlineSo: string;
  headlineEn: string;
  deltaLabelSo: string;
  deltaLabelEn: string;
  storyQuoteSo: string;
  storyQuoteEn: string;
  waterLitersLabel: string;
  workoutsCompleted: number;
  totalDaysSample: number;
  dailyNotesSo: string[];
  dailyNotesEn: string[];
  weightCurve: number[];
}

const DEMO_PERSONAS: Record<`${DemoGoalKey}_${DemoGenderKey}`, DemoPersonaProfile> = {
  loss_rag: {
    fullName: 'Axmed Maxamed',
    gender: 'rag',
    goal: 'loss',
    startWeightKg: 88.0,
    currentWeightKg: 83.4,
    targetWeightKg: 76.0,
    heightCm: 177,
    dob: '1997-04-14',
    birthYear: 1997,
    targetCalories: 1850,
    proteinGrams: 138,
    carbsGrams: 195,
    fatGrams: 57,
    frequency: 3,
    dinnerPreference: 'light',
    avoid: 'Sonkor cad iyo cabitaannada gaaska leh',
    headlineSo: '21 maalmood oo Miisaan Dhimis deggan ah',
    headlineEn: '21 days of steady weight loss',
    deltaLabelSo: '−4.6 kg (88.0 → 83.4 kg)',
    deltaLabelEn: '−4.6 kg (88.0 → 83.4 kg)',
    storyQuoteSo: 'Waxaan joojiyey sonkorta shaaha, waxaanna raacay qiyaasta bariiska, digaagga, iyo 4 jimicsi toddobaadkii. Caloosha ayaa si fiican u degtay.',
    storyQuoteEn: 'I cut added sugar, followed the exact rice & chicken portions, and trained 4 days a week. Energy feels much lighter.',
    waterLitersLabel: '2.8L',
    workoutsCompleted: 12,
    totalDaysSample: 21,
    dailyNotesSo: [
      'Canjeero & ukun quraac — subax tamar leh.',
      'Qado bariis qiyaasan + digaag + salad.',
      'Biyaha maanta 10 koob — gaajo ma dareemin.',
      'Jimicsiga caloosha & lugaha waa dhammeeyey.',
      'Casho fudud (maraq & digaag) — hurdo fiican.',
      'Todobaadka 3aad: dharkii ayaa ii waasac noqday!',
    ],
    dailyNotesEn: [
      'Canjeero & eggs for breakfast — steady energy.',
      'Portioned rice + chicken + fresh salad.',
      'Hit 10 glasses of water — cravings stayed low.',
      'Completed core & leg session smoothly.',
      'Light soup & chicken dinner — great sleep.',
      'Week 3: clothes already fit noticeably looser!',
    ],
    weightCurve: [
      88.0, 87.9, 87.7, 87.5, 87.3, 87.1, 86.9,
      86.6, 86.4, 86.2, 85.9, 85.7, 85.5, 85.2,
      84.9, 84.7, 84.4, 84.2, 83.9, 83.6, 83.4,
    ],
  },
  loss_dumar: {
    fullName: 'Hodan Cali',
    gender: 'dumar',
    goal: 'loss',
    startWeightKg: 78.0,
    currentWeightKg: 73.8,
    targetWeightKg: 65.0,
    heightCm: 164,
    dob: '1995-08-22',
    birthYear: 1995,
    targetCalories: 1520,
    proteinGrams: 112,
    carbsGrams: 158,
    fatGrams: 49,
    frequency: 3,
    dinnerPreference: 'light',
    avoid: 'Cuntooyinka shiilan & sonkor badan',
    headlineSo: '21 maalmood oo Miisaan Dhimis caafimaad leh',
    headlineEn: '21 days of healthy weight loss',
    deltaLabelSo: '−4.2 kg (78.0 → 73.8 kg)',
    deltaLabelEn: '−4.2 kg (78.0 → 73.8 kg)',
    storyQuoteSo: 'Video-yada dumarka xijaaban ayaa guriga iigu fududeeyey jimicsiga. Cuntada reerka ayaan cunayey oo kaliya garaamka ayaa la saxay.',
    storyQuoteEn: 'Hijab-friendly home videos made staying consistent easy, using everyday family food with balanced portions.',
    waterLitersLabel: '2.4L',
    workoutsCompleted: 13,
    totalDaysSample: 21,
    dailyNotesSo: [
      'Oats & moos subaxdii — dhereg dheer.',
      'Tababarka guriga (dumar xijaaban) 30 daqiiqo.',
      'Shaah cagaaran sonkor la’aan & biyo badan.',
      'Qado kalluun & khudaar — fudeyd fiican.',
      'Casho fudud kahor 8:00 PM.',
      'Isbuuca 3aad: −4.2 kg & firfircooni badan!',
    ],
    dailyNotesEn: [
      'Oats & banana breakfast — long satiety.',
      '30-min hijab-friendly home workout complete.',
      'Unsweetened green tea & hit water target.',
      'Fish & veggie lunch — felt super light.',
      'Early light dinner before 8:00 PM.',
      'Week 3: −4.2 kg and higher daily energy!',
    ],
    weightCurve: [
      78.0, 77.9, 77.7, 77.5, 77.3, 77.1, 76.9,
      76.7, 76.4, 76.2, 76.0, 75.8, 75.6, 75.3,
      75.1, 74.9, 74.6, 74.4, 74.2, 74.0, 73.8,
    ],
  },
  gain_rag: {
    fullName: 'Maxamed Xasan',
    gender: 'rag',
    goal: 'gain',
    startWeightKg: 61.0,
    currentWeightKg: 64.6,
    targetWeightKg: 72.0,
    heightCm: 179,
    dob: '2000-02-09',
    birthYear: 2000,
    targetCalories: 2780,
    proteinGrams: 146,
    carbsGrams: 355,
    fatGrams: 84,
    frequency: 4,
    dinnerPreference: 'any',
    avoid: 'Cunto la’aan & hurdo yari',
    headlineSo: '21 maalmood oo Miisaan & Murqo Kordhin ah',
    headlineEn: '21 days of lean mass gain',
    deltaLabelSo: '+3.6 kg (61.0 → 64.6 kg)',
    deltaLabelEn: '+3.6 kg (61.0 → 64.6 kg)',
    storyQuoteSo: 'Protein Shake-ga (moos, oats, caano & sisin) iyo 4 waqti cunto ayaa i caawiyey inaan si deggan miisaanka iyo xoogga ugu daro.',
    storyQuoteEn: 'The Somali-friendly oats & banana shake plus 4 structured meals helped me gain strength and size steadily.',
    waterLitersLabel: '3.0L',
    workoutsCompleted: 14,
    totalDaysSample: 21,
    dailyNotesSo: [
      '4 ukun + rooti qamadi + caano — tamar sare.',
      'Protein Shake (oats + moos + sisin) jimicsiga ka dib.',
      'Tababarka xoogga (xabad & garbo) waa la dhammeeyey.',
      'Qado bariis & hilib ari + avocado.',
      'Hurdo 8 saacadood — murqaha way soo kabsadeen.',
      'Isbuuca 3aad: +3.6 kg oo murqo nadiif ah!',
    ],
    dailyNotesEn: [
      '4 eggs + whole wheat bread + milk breakfast.',
      'Oats, banana & sesame shake post-workout.',
      'Chest & shoulders strength session done.',
      'Rice, goat meat & avocado lunch.',
      '8 hours sleep — great muscle recovery.',
      'Week 3: +3.6 kg clean weight gain!',
    ],
    weightCurve: [
      61.0, 61.1, 61.3, 61.5, 61.6, 61.8, 62.0,
      62.2, 62.3, 62.5, 62.7, 62.9, 63.1, 63.3,
      63.5, 63.7, 63.9, 64.1, 64.3, 64.4, 64.6,
    ],
  },
  gain_dumar: {
    fullName: 'Fadumo Cabdi',
    gender: 'dumar',
    goal: 'gain',
    startWeightKg: 49.0,
    currentWeightKg: 52.1,
    targetWeightKg: 57.0,
    heightCm: 162,
    dob: '2001-06-18',
    birthYear: 2001,
    targetCalories: 2220,
    proteinGrams: 112,
    carbsGrams: 280,
    fatGrams: 72,
    frequency: 4,
    dinnerPreference: 'any',
    avoid: 'Cabitaannada aashitada leh & cunto dib u dhigid',
    headlineSo: '21 maalmood oo Miisaan Kordhin & Tamar ah',
    headlineEn: '21 days of healthy weight gain',
    deltaLabelSo: '+3.1 kg (49.0 → 52.1 kg)',
    deltaLabelEn: '+3.1 kg (49.0 → 52.1 kg)',
    storyQuoteSo: 'Waligay ma cunin jirin qiyaas igu filan; jadwalka 4-ta waqti iyo smoothies-ka ayaa ii sahlanaaday oo jirkayga si fiican u dhisay.',
    storyQuoteEn: 'I used to struggle eating enough — the 4-meal plan and smoothies made hitting calories simple and comfortable.',
    waterLitersLabel: '2.3L',
    workoutsCompleted: 12,
    totalDaysSample: 21,
    dailyNotesSo: [
      'Quraac canjeero, ukun & caano diiran.',
      'Smoothie avocado + moos — dhadhan macaan!',
      'Tababarka lugaha & miskaha (dumar xijaaban).',
      'Snack: lows & timir galabnimadii.',
      'Casho buuxda & hurdo deggan.',
      'Isbuuca 3aad: +3.1 kg & tamar aad u fiican!',
    ],
    dailyNotesEn: [
      'Canjeero, eggs & warm milk breakfast.',
      'Avocado & banana smoothie — super tasty!',
      'Lower-body strength (hijab-friendly video).',
      'Afternoon snack: peanuts & dates.',
      'Full dinner & restful sleep.',
      'Week 3: +3.1 kg and strong daily energy!',
    ],
    weightCurve: [
      49.0, 49.1, 49.2, 49.4, 49.5, 49.7, 49.8,
      50.0, 50.1, 50.3, 50.5, 50.6, 50.8, 50.9,
      51.1, 51.3, 51.5, 51.6, 51.8, 51.9, 52.1,
    ],
  },
  lean_rag: {
    fullName: 'Cabdi Nuur',
    gender: 'rag',
    goal: 'lean',
    startWeightKg: 76.0,
    currentWeightKg: 74.1,
    targetWeightKg: 73.0,
    heightCm: 178,
    dob: '1996-11-03',
    birthYear: 1996,
    targetCalories: 2150,
    proteinGrams: 150,
    carbsGrams: 245,
    fatGrams: 64,
    frequency: 3,
    dinnerPreference: 'light',
    avoid: 'Sonkor badan & daahida hurdada',
    headlineSo: '21 maalmood oo Jir Fudud & Murqo Adkayn ah',
    headlineEn: '21 days of leaning out & toning',
    deltaLabelSo: '−1.9 kg dux · dhexda −4cm',
    deltaLabelEn: '−1.9 kg fat · −4cm waist',
    storyQuoteSo: 'Miisaankaygu isma badalin badan laakiin duxda caloosha ayaa baxday, murqaha iyo adkaysiguna way kor u kaceen.',
    storyQuoteEn: 'The scale moved gradually while belly fat dropped and muscle definition and stamina noticeably improved.',
    waterLitersLabel: '2.9L',
    workoutsCompleted: 14,
    totalDaysSample: 21,
    dailyNotesSo: [
      'Borotiin sare quraacda — tamar joogto ah.',
      'Tababarka HIIT + xoogga waa dhammeeyey.',
      'Biyaha & hurdada labaduba waa buuxaan.',
      'Kalluun, salad & soor qadada.',
      'Dhexda & jirka aad bay u adkaadeen.',
      'Isbuuca 3aad: dux yar, murqo adag!',
    ],
    dailyNotesEn: [
      'High-protein breakfast — steady energy.',
      'Finished HIIT + strength session.',
      'Hit both water & sleep targets.',
      'Fish, salad & sorghum lunch.',
      'Core feels tighter & stronger.',
      'Week 3: leaner waist, stronger muscles!',
    ],
    weightCurve: [
      76.0, 75.9, 75.8, 75.7, 75.6, 75.5, 75.4,
      75.3, 75.2, 75.1, 75.0, 74.9, 74.8, 74.7,
      74.6, 74.5, 74.4, 74.3, 74.2, 74.2, 74.1,
    ],
  },
  lean_dumar: {
    fullName: 'Aamina Yuusuf',
    gender: 'dumar',
    goal: 'lean',
    startWeightKg: 65.0,
    currentWeightKg: 63.2,
    targetWeightKg: 61.0,
    heightCm: 165,
    dob: '1998-03-27',
    birthYear: 1998,
    targetCalories: 1740,
    proteinGrams: 118,
    carbsGrams: 192,
    fatGrams: 54,
    frequency: 3,
    dinnerPreference: 'light',
    avoid: 'Cunto culus habeenkii',
    headlineSo: '21 maalmood oo Adkayn Jir & Caafimaad ah',
    headlineEn: '21 days of toning & fitness',
    deltaLabelSo: '−1.8 kg dux · dhexda −5cm',
    deltaLabelEn: '−1.8 kg fat · −5cm waist',
    storyQuoteSo: 'Qaabka nafaqada iyo jimicsiga dumarka xijaaban ayaa jirkayga adkeeyey oo iga dhigay mid firfircoon maalin kasta.',
    storyQuoteEn: 'Balanced nutrition plus hijab-friendly toning sessions reshaped my energy and confidence.',
    waterLitersLabel: '2.5L',
    workoutsCompleted: 13,
    totalDaysSample: 21,
    dailyNotesSo: [
      'Ukun, canjeero yar & shaah sonkor la’aan.',
      'Tababarka adkaynta (dumar xijaaban) 35 daq.',
      'Biyaha maanta: 9 koob oo nadiif ah.',
      'Qado digaag, yaanyo & khudaar cagaaran.',
      'Hurdo fiican & firfircooni subaxdii.',
      'Isbuuca 3aad: dhexdu way soo degtay!',
    ],
    dailyNotesEn: [
      'Eggs, light canjeero & unsweetened tea.',
      '35-min hijab-friendly toning workout.',
      'Logged 9 glasses of water today.',
      'Chicken, tomato & greens lunch.',
      'Great sleep & morning freshness.',
      'Week 3: waist feels visibly toned!',
    ],
    weightCurve: [
      65.0, 64.9, 64.8, 64.7, 64.6, 64.5, 64.4,
      64.4, 64.3, 64.2, 64.1, 64.0, 63.9, 63.8,
      63.7, 63.6, 63.5, 63.4, 63.3, 63.3, 63.2,
    ],
  },
};

export function getDemoPersonaProfile(
  selection: DemoPersonaSelection = DEFAULT_DEMO_SELECTION,
): DemoPersonaProfile {
  const key = `${selection.goal}_${selection.gender}` as `${DemoGoalKey}_${DemoGenderKey}`;
  return DEMO_PERSONAS[key] || DEMO_PERSONAS.loss_rag;
}

function getDaysAgoIsoDate(daysAgo: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildDemoBook(
  selection: DemoPersonaSelection = DEFAULT_DEMO_SELECTION,
): SavedUnlockedBook {
  const persona = getDemoPersonaProfile(selection);
  return {
    version: 1,
    selectedPlan: '3m',
    txCode: '',
    pendingOrderRef: '',
    orderToken: '',
    passInfo: null,
    profile: {
      fullName: `${persona.fullName} (Tusaale)`,
      gender: persona.gender,
      femaleStatus: 'none',
      weight: persona.startWeightKg,
      targetWeight: persona.targetWeightKg,
      height: persona.heightCm,
      dob: persona.dob,
      birthYear: persona.birthYear,
      dailyActivity: 'moderate',
      sleepHours: '7-8h',
      currentWater: persona.goal === 'gain' ? 'high' : 'medium',
      goal: persona.goal,
      location: selection.location,
      duration: '45m',
      daysPerWeek: persona.goal === 'loss' ? 4 : 5,
      workoutTimeSlot: persona.gender === 'dumar' ? 'morning' : 'afternoon',
      startDate: getDaysAgoIsoDate(20), // Day 21 of 90 (realistic 3-week transformation!)
      dinnerPreference: persona.dinnerPreference,
      avoid: persona.avoid,
      activeMealPlanningMode: 'automatic_meal_plan',
    },
    savedAt: new Date().toISOString(),
  };
}

export function buildDemoTrackers(
  selection: DemoPersonaSelection = DEFAULT_DEMO_SELECTION,
): Record<string, ExtendedDayTrackerEntry> {
  const persona = getDemoPersonaProfile(selection);
  const nowIso = new Date().toISOString();
  const map: Record<string, ExtendedDayTrackerEntry> = {};

  for (let dayNum = 1; dayNum <= 21; dayNum++) {
    const idx = dayNum - 1;
    const daysAgo = 21 - dayNum;
    const dateIso = getDaysAgoIsoDate(daysAgo);
    const isToday = dayNum === 21;
    const waterGlasses = isToday ? 7 : 8 + (idx % 3);
    const sleepHours = isToday ? 7.5 : 7 + (idx % 3) * 0.5;
    // Realistic 4-5 workout days/week pattern
    const workoutDone = !isToday && (dayNum % 7 === 1 || dayNum % 7 === 2 || dayNum % 7 === 4 || dayNum % 7 === 5 || (persona.goal === 'gain' && dayNum % 7 === 6));
    const weightKg = persona.weightCurve[idx] ?? persona.currentWeightKg;
    const noteSo = isToday ? '' : persona.dailyNotesSo[idx % persona.dailyNotesSo.length];

    map[String(dayNum)] = {
      dateIso,
      breakfast: true,
      lunch: !isToday || true,
      dinner: !isToday,
      snacks: persona.frequency >= 4 || !isToday,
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
        energyLevel: isToday ? 4 : (idx % 3 === 0 ? 3 : 4),
        fatigueLevel: workoutDone ? 2 : 1,
        sorenessLevel: workoutDone ? 2 : 1,
        recoveryStatus: idx % 5 === 2 ? 'moderate' : 'good',
        sleepHours,
        sleepQuality: 'good',
        weightKg,
        note: noteSo,
        updatedAt: nowIso,
      },
      workoutLog: workoutDone
        ? {
            status: 'completed',
            actualDurationMin: selection.location === 'gym' ? 42 : 34,
            difficulty: 'just_right',
            fatigueLevel: 2,
            updatedAt: nowIso,
          }
        : undefined,
      updatedAt: nowIso,
      pendingSync: false,
    };
  }

  return map;
}

export function buildDemoCatalogState(
  selection: DemoPersonaSelection = DEFAULT_DEMO_SELECTION,
): SavedFoodCatalogState {
  const persona = getDemoPersonaProfile(selection);
  const snapshot = buildSyncedMealPlanFromCatalog(
    {
      selectionMode: 'automatic',
      frequency: persona.frequency,
      dinnerPreference: persona.dinnerPreference,
      allergies: [],
      otherAllergyText: '',
      intolerances: [],
      likedIds: [],
      dislikedIds: [],
      unavailableIds: [],
      selectedItems: [],
    },
    {
      targetCalories: persona.targetCalories,
      proteinGrams: persona.proteinGrams,
      carbsGrams: persona.carbsGrams,
      fatGrams: persona.fatGrams,
    },
  );

  return {
    version: 1,
    selectionMode: 'automatic',
    activeMealPlanningMode: 'automatic_meal_plan',
    modeSelectedByCustomer: true,
    planVersionNum: 1,
    modeVersionHistory: [],
    frequency: persona.frequency,
    dinnerPreference: persona.dinnerPreference,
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
