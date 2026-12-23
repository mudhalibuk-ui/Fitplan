/**
 * Single-source-of-truth contract connecting the immutable/static FitPlan Book
 * (`bookPlanSnapshot` inside `fitplan_unlocked_book_v1`) to the dynamic FitPlan App.
 *
 * Rules:
 *  - The Book prepares and freezes `mealRows[]` and `workoutRows[]` ONCE.
 *  - The Book never changes when the customer swaps meals or logs workouts in the App.
 *  - The App reads today's exact prescribed meals & workouts from `bookPlanSnapshot`.
 *  - Dynamic App meal swaps live strictly inside `fitplan_app_meal_overrides_v1`
 *    (separate from `fitplan_unlocked_book_v1`), so the Book stays 100% static.
 */

import type {
  ActiveMealPlanningMode,
  DataQualityStatus,
  EatingFrequency,
  SyncedCatalogPlanSnapshot,
  SyncedDaySlot,
  SyncedMealEntry,
  SyncedMealIngredientRow,
} from './fitplanDomain';
import type { PrescribedExerciseItem } from './fitplanSmartExperience';

export const APP_MEAL_OVERRIDES_STORAGE_KEY = 'fitplan_app_meal_overrides_v1';

export type BookMealSlotKey = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface BookPlanMetrics {
  targetCalories: number;
  foodCaloriesTarget: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fiberGrams: number;
  waterTargetMl: number;
  waterTargetGlasses: number;
  waterLiters: string;
  bmi: number;
  goal: string;
  location: string;
  duration: string;
  daysPerWeek: number;
  workoutTimeSlot: string;
  totalDays: number;
  startDate: string;
  hasSnacks?: boolean;
  suppCalories?: number;
  suppTotalGrams?: number;
}

export interface BookPlanMealStats {
  found?: boolean;
  status?: string;
  dataQualityStatus?: DataQualityStatus;
  cookedWeightMeasured?: boolean;
  mainGrams?: number;
  totalCookedWeightG?: number;
  totalEstimatedIngredientWeightG?: number;
  addedOilGrams?: number;
  pGrams: number;
  cGrams: number;
  fGrams: number;
  fiberGrams: number;
  kcalApprox: number;
  portionGuide?: string;
  cookingMethod?: string;
  oilAssumption?: string;
  sourceSummary?: string;
  ingredientRows?: SyncedMealIngredientRow[];
  breakdownLines?: string[];
}

export interface BookPlanMealSlotItem {
  id: string;
  plateType: string;
  title: string;
  englishName?: string;
  desc?: string;
  timeRange: string;
  stats: BookPlanMealStats;
}

export interface BookPlanExtraItem {
  id: string;
  plateType?: string;
  title: string;
  englishName?: string;
  kcalApprox?: number;
  pGrams?: number;
  cGrams?: number;
  fGrams?: number;
  fiberGrams?: number;
}

export interface BookPlanMealRow {
  day: number;
  weekdayName: string;
  shortDate: string;
  dateLabel: string;
  isFridayHoliday: boolean;
  breakfast: BookPlanMealSlotItem;
  lunch: BookPlanMealSlotItem;
  dinner: BookPlanMealSlotItem;
  snacks?: BookPlanExtraItem[];
  drinks?: BookPlanExtraItem[];
  sides?: BookPlanExtraItem[];
  dayTotalKcal: number;
  dayTotalP: number;
  dayTotalC: number;
  dayTotalF: number;
  dayTotalFiber: number;
}

export interface BookPlanWorkoutExercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  poseKey: string;
}

export interface BookPlanWorkoutRow {
  day: number;
  weekdayName: string;
  shortDate: string;
  dateLabel: string;
  isFridayHoliday: boolean;
  isRecovery: boolean;
  sessionName: string;
  timeRangeText: string;
  durationLabel: string;
  timeSlot: string;
  durationMin: number;
  focusNote: string;
  exerciseSteps: string[];
  safetyNote: string;
  photoKey?: string;
  exercises?: BookPlanWorkoutExercise[];
}

export interface BookPlanSnapshot {
  version: 1;
  frozenAt: string;
  totalDays: number;
  startDate: string;
  metrics: BookPlanMetrics;
  mealRows: BookPlanMealRow[];
  workoutRows: BookPlanWorkoutRow[];
}

export type AppMealOverridesMap = Record<string, SyncedMealEntry | null>;

function makeOverrideKey(dayNum: number, slot: BookMealSlotKey): string {
  return `${Math.max(1, Math.floor(dayNum))}:${slot}`;
}

export function loadAppMealOverrides(): AppMealOverridesMap {
  try {
    const raw = localStorage.getItem(APP_MEAL_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as AppMealOverridesMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAppMealOverrides(map: AppMealOverridesMap): void {
  try {
    localStorage.setItem(APP_MEAL_OVERRIDES_STORAGE_KEY, JSON.stringify(map || {}));
  } catch {
    // ignore storage quota errors
  }
}

export function setAppMealOverrideInMap(
  prev: AppMealOverridesMap,
  dayNum: number,
  slot: BookMealSlotKey,
  entry: SyncedMealEntry | null,
): AppMealOverridesMap {
  return {
    ...prev,
    [makeOverrideKey(dayNum, slot)]: entry,
  };
}

export function clearAppMealOverrideInMap(
  prev: AppMealOverridesMap,
  dayNum: number,
  slot: BookMealSlotKey,
): AppMealOverridesMap {
  const next = { ...prev };
  delete next[makeOverrideKey(dayNum, slot)];
  return next;
}

export function getOverridesForDay(
  overrides: AppMealOverridesMap,
  dayNum: number,
): Partial<Record<BookMealSlotKey, SyncedMealEntry | null>> {
  const out: Partial<Record<BookMealSlotKey, SyncedMealEntry | null>> = {};
  const slots: BookMealSlotKey[] = ['breakfast', 'lunch', 'dinner', 'snack'];
  for (const s of slots) {
    const k = makeOverrideKey(dayNum, s);
    if (Object.prototype.hasOwnProperty.call(overrides, k)) {
      out[s] = overrides[k];
    }
  }
  return out;
}

export function hasBookPlanSnapshot(
  book: { bookPlanSnapshot?: BookPlanSnapshot | null } | null | undefined,
): book is { bookPlanSnapshot: BookPlanSnapshot } {
  const snap = book?.bookPlanSnapshot;
  return Boolean(
    snap &&
      Array.isArray(snap.mealRows) &&
      snap.mealRows.length > 0 &&
      Array.isArray(snap.workoutRows) &&
      snap.workoutRows.length > 0,
  );
}

export function getBookPlanMealRow(
  book: { bookPlanSnapshot?: BookPlanSnapshot | null } | null | undefined,
  dayNum: number,
): BookPlanMealRow | null {
  if (!hasBookPlanSnapshot(book)) return null;
  const rows = book.bookPlanSnapshot.mealRows;
  const idx = Math.max(0, Math.min(rows.length - 1, Math.floor(dayNum) - 1));
  return rows.find((r) => r.day === dayNum) || rows[idx] || rows[0] || null;
}

export function getBookPlanWorkoutRow(
  book: { bookPlanSnapshot?: BookPlanSnapshot | null } | null | undefined,
  dayNum: number,
): BookPlanWorkoutRow | null {
  if (!hasBookPlanSnapshot(book)) return null;
  const rows = book.bookPlanSnapshot.workoutRows;
  const idx = Math.max(0, Math.min(rows.length - 1, Math.floor(dayNum) - 1));
  return rows.find((r) => r.day === dayNum) || rows[idx] || rows[0] || null;
}

function normalizeDataQuality(raw?: string): DataQualityStatus {
  if (raw === 'reference' || raw === 'estimated' || raw === 'provisional') return raw;
  if (raw === 'estimated_reference') return 'estimated';
  if (raw === 'provisional_measurements_required') return 'provisional';
  return 'estimated';
}

function bookMealItemToSyncedEntry(
  item: BookPlanMealSlotItem,
  slot: BookMealSlotKey,
): SyncedMealEntry {
  const st = item.stats || {
    pGrams: 0,
    cGrams: 0,
    fGrams: 0,
    fiberGrams: 0,
    kcalApprox: 0,
  };
  const totalGrams = Math.round(
    Number(st.totalCookedWeightG || st.totalEstimatedIngredientWeightG || st.mainGrams || 0),
  );
  return {
    key: `book:${slot}:${item.id || 'meal'}`,
    kind: 'recipe',
    id: String(item.id || `book_${slot}`),
    slot,
    plateType: item.plateType || 'rice_chicken',
    title: item.title || 'Cuntada Buugga',
    englishName: item.englishName || item.desc || '',
    dataQualityStatus: normalizeDataQuality(st.dataQualityStatus || st.status),
    cookedWeightMeasured: false,
    totalGrams,
    addedOilGrams: Math.round((Number(st.addedOilGrams) || 0) * 10) / 10,
    kcalApprox: Math.round(Number(st.kcalApprox) || 0),
    pGrams: Math.round((Number(st.pGrams) || 0) * 10) / 10,
    cGrams: Math.round((Number(st.cGrams) || 0) * 10) / 10,
    fGrams: Math.round((Number(st.fGrams) || 0) * 10) / 10,
    fiberGrams: Math.round((Number(st.fiberGrams) || 0) * 10) / 10,
    cookingMethod: st.cookingMethod || 'Qorshaha rasmiga ah ee Buugga FitPlan',
    oilAssumption: st.oilAssumption || 'Saliid xaddidan oo ku xusan buugga',
    sourceSummary: st.sourceSummary || 'FitPlan Book (Static Baseline)',
    ingredientRows: Array.isArray(st.ingredientRows) ? st.ingredientRows : [],
    breakdownLines: Array.isArray(st.breakdownLines) ? st.breakdownLines : [],
    warnings: [],
  };
}

function bookExtraSnackToSyncedEntry(extra: BookPlanExtraItem, idx: number): SyncedMealEntry {
  return {
    key: `book:snack:${extra.id || idx}`,
    kind: 'food',
    id: String(extra.id || `book_snack_${idx}`),
    slot: 'snack',
    plateType: extra.plateType || 'snack',
    title: extra.title,
    englishName: extra.englishName || '',
    dataQualityStatus: 'estimated',
    cookedWeightMeasured: false,
    totalGrams: 100,
    addedOilGrams: 0,
    kcalApprox: Math.round(Number(extra.kcalApprox) || 0),
    pGrams: Math.round((Number(extra.pGrams) || 0) * 10) / 10,
    cGrams: Math.round((Number(extra.cGrams) || 0) * 10) / 10,
    fGrams: Math.round((Number(extra.fGrams) || 0) * 10) / 10,
    fiberGrams: Math.round((Number(extra.fiberGrams) || 0) * 10) / 10,
    cookingMethod: 'Qorshaha rasmiga ah ee Buugga FitPlan',
    oilAssumption: '0g saliid lagu daray',
    sourceSummary: 'FitPlan Book (Static Baseline)',
    ingredientRows: [],
    breakdownLines: [extra.title],
    warnings: [],
  };
}

function sumEntries(entries: SyncedMealEntry[]) {
  return entries.reduce(
    (acc, e) => ({
      kcal: acc.kcal + (Number(e.kcalApprox) || 0),
      proteinG: Math.round((acc.proteinG + (Number(e.pGrams) || 0)) * 10) / 10,
      carbsG: Math.round((acc.carbsG + (Number(e.cGrams) || 0)) * 10) / 10,
      fatG: Math.round((acc.fatG + (Number(e.fGrams) || 0)) * 10) / 10,
      fiberG: Math.round((acc.fiberG + (Number(e.fiberGrams) || 0)) * 10) / 10,
      totalGrams: Math.round(acc.totalGrams + (Number(e.totalGrams) || 0)),
      addedOilGrams: Math.round((acc.addedOilGrams + (Number(e.addedOilGrams) || 0)) * 10) / 10,
    }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, totalGrams: 0, addedOilGrams: 0 },
  );
}

/**
 * Builds today's App `SyncedCatalogPlanSnapshot` directly from the Book's static
 * `bookPlanSnapshot.mealRows[dayNum - 1]`, overlaying any dynamic App meal swaps
 * made ONLY inside the App without mutating the Book.
 */
export function buildSyncedSnapshotFromBookDay(
  book: { bookPlanSnapshot?: BookPlanSnapshot | null } | null | undefined,
  dayNum: number,
  overridesForDay: Partial<Record<BookMealSlotKey, SyncedMealEntry | null>> = {},
  options?: {
    selectionMode?: 'automatic' | 'my_food_choice';
    activeMealPlanningMode?: ActiveMealPlanningMode;
  },
): { snapshot: SyncedCatalogPlanSnapshot; overriddenSlots: Partial<Record<BookMealSlotKey, boolean>> } | null {
  const row = getBookPlanMealRow(book, dayNum);
  if (!row || !hasBookPlanSnapshot(book)) return null;
  const metrics = book.bookPlanSnapshot.metrics;

  const baseBreakfast = bookMealItemToSyncedEntry(row.breakfast, 'breakfast');
  const baseLunch = bookMealItemToSyncedEntry(row.lunch, 'lunch');
  const baseDinner = bookMealItemToSyncedEntry(row.dinner, 'dinner');
  const baseSnacks = Array.isArray(row.snacks)
    ? row.snacks.map((s, i) => bookExtraSnackToSyncedEntry(s, i))
    : [];

  const resolveSlot = (
    slot: BookMealSlotKey,
    baseItem: SyncedMealEntry | null,
  ): { item: SyncedMealEntry | null; overridden: boolean } => {
    if (Object.prototype.hasOwnProperty.call(overridesForDay, slot)) {
      return { item: overridesForDay[slot] ?? null, overridden: true };
    }
    return { item: baseItem, overridden: false };
  };

  const bRes = resolveSlot('breakfast', baseBreakfast);
  const lRes = resolveSlot('lunch', baseLunch);
  const dRes = resolveSlot('dinner', baseDinner);
  const sRes = resolveSlot('snack', baseSnacks[0] || null);

  const overriddenSlots: Partial<Record<BookMealSlotKey, boolean>> = {
    ...(bRes.overridden ? { breakfast: true } : {}),
    ...(lRes.overridden ? { lunch: true } : {}),
    ...(dRes.overridden ? { dinner: true } : {}),
    ...(sRes.overridden ? { snack: true } : {}),
  };

  const daySlots: SyncedDaySlot[] = [
    {
      slotIndex: 0,
      labelSo: 'Quraac',
      periodSo: 'subax',
      slotType: 'breakfast',
      timeRange: row.breakfast.timeRange || '07:30 – 08:30 AM',
      targetKcal: Math.round(row.breakfast.stats?.kcalApprox || metrics.targetCalories * 0.25),
      isEmpty: !bRes.item,
      items: bRes.item ? [bRes.item] : [],
      kcalApprox: bRes.item?.kcalApprox ?? 0,
      pGrams: bRes.item?.pGrams ?? 0,
      cGrams: bRes.item?.cGrams ?? 0,
      fGrams: bRes.item?.fGrams ?? 0,
      fiberGrams: bRes.item?.fiberGrams ?? 0,
    },
    {
      slotIndex: 1,
      labelSo: 'Qado',
      periodSo: 'duhur',
      slotType: 'lunch',
      timeRange: row.lunch.timeRange || '01:00 – 02:00 PM',
      targetKcal: Math.round(row.lunch.stats?.kcalApprox || metrics.targetCalories * 0.4),
      isEmpty: !lRes.item,
      items: lRes.item ? [lRes.item] : [],
      kcalApprox: lRes.item?.kcalApprox ?? 0,
      pGrams: lRes.item?.pGrams ?? 0,
      cGrams: lRes.item?.cGrams ?? 0,
      fGrams: lRes.item?.fGrams ?? 0,
      fiberGrams: lRes.item?.fiberGrams ?? 0,
    },
    {
      slotIndex: 2,
      labelSo: 'Casho',
      periodSo: 'habeen',
      slotType: 'dinner',
      timeRange: row.dinner.timeRange || '07:00 – 08:30 PM',
      targetKcal: Math.round(row.dinner.stats?.kcalApprox || metrics.targetCalories * 0.35),
      isEmpty: !dRes.item,
      items: dRes.item ? [dRes.item] : [],
      kcalApprox: dRes.item?.kcalApprox ?? 0,
      pGrams: dRes.item?.pGrams ?? 0,
      cGrams: dRes.item?.cGrams ?? 0,
      fGrams: dRes.item?.fGrams ?? 0,
      fiberGrams: dRes.item?.fiberGrams ?? 0,
    },
  ];

  if (sRes.item || baseSnacks.length > 0 || sRes.overridden) {
    daySlots.push({
      slotIndex: 3,
      labelSo: 'Snack',
      periodSo: 'galab/casir',
      slotType: 'snack',
      timeRange: '04:00 – 04:30 PM',
      targetKcal: Math.round(baseSnacks[0]?.kcalApprox || metrics.targetCalories * 0.12),
      isEmpty: !sRes.item,
      items: sRes.item ? [sRes.item] : [],
      kcalApprox: sRes.item?.kcalApprox ?? 0,
      pGrams: sRes.item?.pGrams ?? 0,
      cGrams: sRes.item?.cGrams ?? 0,
      fGrams: sRes.item?.fGrams ?? 0,
      fiberGrams: sRes.item?.fiberGrams ?? 0,
    });
  }

  const allActiveItems = daySlots.flatMap((s) => s.items);
  const totals = sumEntries(allActiveItems);
  const freq = Math.max(2, Math.min(6, daySlots.length)) as EatingFrequency;

  const snapshot: SyncedCatalogPlanSnapshot = {
    version: 1,
    generatedAt: book.bookPlanSnapshot.frozenAt,
    selectionMode: options?.selectionMode || 'automatic',
    activeMealPlanningMode: options?.activeMealPlanningMode || 'automatic_meal_plan',
    frequency: freq,
    dinnerPreference: 'light',
    goalSummary: {
      targetCalories: Math.round(metrics.targetCalories),
      proteinGrams: Math.round(metrics.proteinGrams),
      carbsGrams: Math.round(metrics.carbsGrams),
      fatGrams: Math.round(metrics.fatGrams),
    },
    daySlots,
    pools: {
      breakfast: bRes.item ? [bRes.item] : [],
      lunch: lRes.item ? [lRes.item] : [],
      dinner: dRes.item ? [dRes.item] : [],
      snacks: sRes.item ? [sRes.item] : [],
      drinks: [],
      sides: [],
    },
    dailyTotals: {
      kcal: Math.round(totals.kcal),
      proteinG: totals.proteinG,
      carbsG: totals.carbsG,
      fatG: totals.fatG,
      fiberG: totals.fiberG,
      totalGrams: totals.totalGrams,
      addedOilGrams: totals.addedOilGrams,
    },
    warnings: [],
    notices: [],
    hasEstimatedOrProvisional: allActiveItems.some((i) => i.dataQualityStatus !== 'reference'),
  };

  return { snapshot, overriddenSlots };
}

export function derivePoseKeyFromStepText(stepText: string): string {
  const low = String(stepText || '').toLowerCase();
  if (low.includes('leg press')) return 'legpress';
  if (low.includes('deadlift') || low.includes('hinge') || low.includes('rdl')) return 'hinge';
  if (low.includes('squat') || low.includes('fariisi')) return 'squat';
  if (low.includes('lunge')) return 'lunge';
  if (low.includes('chest press') || low.includes('bench press')) return 'chestpress';
  if (low.includes('push-up') || low.includes('pushup') || low.includes('dhiig') || low.includes('riix')) return 'pushup';
  if (low.includes('row') || low.includes('jiid')) return 'row';
  if (low.includes('plank')) return 'plank';
  if (low.includes('bridge') || low.includes('glute')) return 'bridge';
  if (low.includes('bird-dog') || low.includes('bird dog')) return 'birddog';
  if (low.includes('dead bug')) return 'deadbug';
  if (low.includes('cat-cow') || low.includes('stretch') || low.includes('kala-bixin')) return 'catcow';
  if (low.includes('bike') || low.includes('baaskiil')) return 'bike';
  if (low.includes('walk') || low.includes('socod') || low.includes('treadmill') || low.includes('orod')) return 'walk';
  if (low.includes('twist')) return 'twist';
  return 'squat';
}

export interface PrescribedWorkoutFromBook {
  sessionTitleSo: string;
  sessionTitleEn: string;
  baseDurationMin: number;
  exercises: PrescribedExerciseItem[];
  isFridayHoliday: boolean;
  isRecovery: boolean;
  timeRangeText: string;
  safetyNote: string;
  source: 'book';
}

/**
 * Parses a Book workout step like `"1) Bodyweight Squat: 3×12"` into a structured
 * `PrescribedExerciseItem` so SmartWorkoutView and the 3D Exercise Viewer match the Book.
 */
function parseStepToPrescribedExercise(stepRaw: string, idx: number): PrescribedExerciseItem {
  const cleaned = String(stepRaw || '').replace(/^\d+\)\s*/, '').trim();
  const colonIdx = cleaned.indexOf(':');
  const name = colonIdx > 0 ? cleaned.slice(0, colonIdx).trim() : cleaned;
  const details = colonIdx > 0 ? cleaned.slice(colonIdx + 1).trim() : '1×';

  const setsRepsMatch = details.match(/^(\d+)\s*[×xX]\s*(.+)$/);
  const sets = setsRepsMatch ? Math.max(1, Math.min(8, Number(setsRepsMatch[1]) || 3)) : 1;
  const reps = setsRepsMatch ? setsRepsMatch[2].trim() : details;

  return {
    id: `book_ex_${idx + 1}`,
    name: name || cleaned,
    sets,
    reps: reps || '10–12',
    restSec: sets > 1 ? 60 : 30,
    poseKey: derivePoseKeyFromStepText(cleaned),
  };
}

export function buildPrescribedWorkoutFromBookDay(
  book: { bookPlanSnapshot?: BookPlanSnapshot | null } | null | undefined,
  dayNum: number,
): PrescribedWorkoutFromBook | null {
  const wRow = getBookPlanWorkoutRow(book, dayNum);
  if (!wRow) return null;

  const rawExercises: PrescribedExerciseItem[] =
    Array.isArray(wRow.exercises) && wRow.exercises.length > 0
      ? wRow.exercises.map((ex, idx) => ({
          id: ex.id || `book_ex_${idx + 1}`,
          name: ex.name,
          sets: Math.max(1, Number(ex.sets) || 1),
          reps: String(ex.reps || '10–12'),
          restSec: Math.max(15, Number(ex.restSec) || 45),
          poseKey: ex.poseKey || derivePoseKeyFromStepText(ex.name),
        }))
      : wRow.isFridayHoliday
        ? []
        : (wRow.exerciseSteps || []).map((step, idx) => parseStepToPrescribedExercise(step, idx));

  return {
    sessionTitleSo: wRow.sessionName || `Jimicsiga Maalinta ${wRow.day}`,
    sessionTitleEn: wRow.sessionName || `Day ${wRow.day} Workout`,
    baseDurationMin: wRow.isFridayHoliday ? 0 : Math.max(10, Number(wRow.durationMin) || 30),
    exercises: rawExercises,
    isFridayHoliday: Boolean(wRow.isFridayHoliday),
    isRecovery: Boolean(wRow.isRecovery),
    timeRangeText: wRow.timeRangeText || wRow.timeSlot || '',
    safetyNote: wRow.safetyNote || '',
    source: 'book',
  };
}
