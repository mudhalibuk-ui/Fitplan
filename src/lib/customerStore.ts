/**
 * Shared customer data synchronization layer between the redesigned FitPlan
 * Customer App, the legacy Book/Onboarding/Offline PDF iframe, and FitPlan APIs.
 *
 * Uses existing localStorage keys:
 *  - fitplan_unlocked_book_v1
 *  - fitplan_daily_tracker_v1
 *  - fitplan_food_catalog_v1
 * Plus additive settings keys:
 *  - fitplan_reminders_v1
 *  - fitplan_reminder_sent_v1
 *  - fitplan_customer_prefs_v1
 */

import {
  buildSyncedMealPlanFromCatalog,
  toActiveMealPlanningMode,
  toLegacySelectionMode,
  type ActiveMealPlanningMode,
  type AllergenKey,
  type EatingFrequency,
  type IntoleranceKey,
  type SyncedCatalogPlanSnapshot,
} from './fitplanDomain';
import {
  buildDefaultReminderSettings,
  mergeDayTrackersSafely,
  type CustomerReminderSettings,
  type ExtendedDayTrackerEntry,
  type MealModePlanVersionRecord,
  type MealReplacementRecord,
  type PrescribedExerciseItem,
} from './fitplanSmartExperience';
import {
  FOOD_CATALOG_STORAGE_KEY,
  type SavedFoodCatalogState,
} from '../components/SomaliFoodCatalogModal';
import {
  hasBookPlanSnapshot,
  type BookPlanSnapshot,
} from './bookPlanTypes';

export const BOOK_STORAGE_KEY = 'fitplan_unlocked_book_v1';
export const TRACKER_STORAGE_KEY = 'fitplan_daily_tracker_v1';
export const REMINDERS_STORAGE_KEY = 'fitplan_reminders_v1';
export const REMINDER_SENT_STORAGE_KEY = 'fitplan_reminder_sent_v1';
export const CUSTOMER_PREFS_STORAGE_KEY = 'fitplan_customer_prefs_v1';
export const MEAL_REPLACEMENTS_STORAGE_KEY = 'fitplan_meal_replacements_v1';

export type AppLanguage = 'so' | 'en';
export type AppThemeMode = 'light' | 'dark';
export type TrainerGenderMode = 'rag' | 'dumar';
export type CustomerNavTab =
  | 'hoyga'
  | 'maanta'
  | 'cuntada'
  | 'jimicsiga'
  | 'horumarkayga'
  | 'profile'
  | 'settings';

export interface CustomerAppPreferences {
  language: AppLanguage;
  theme: AppThemeMode;
  trainerGender?: TrainerGenderMode;
  weeklyWeightReminderEnabled: boolean;
  whatsappDailyReportOptIn?: boolean;
  lastWeeklyWeightDateIso?: string;
  weeklyWeightDismissedDateIso?: string;
  calorieAdjustmentKcal?: number;
  lastAutoAdjustDateIso?: string;
}

export interface SubscriptionCountdownInfo {
  planId: '1m' | '3m' | '6m' | 'demo' | 'none';
  planLabelSo: string;
  planLabelEn: string;
  totalDays: number;
  daysElapsed: number;
  daysRemaining: number;
  startDateIso: string | null;
  expiryDateIso: string | null;
  percentRemaining: number;
  status: 'active' | 'expiring_soon' | 'expired' | 'unlinked';
}

export interface WeeklyWeightStatusInfo {
  isDue: boolean;
  daysSinceLast: number | null;
  daysUntilNext: number;
  lastWeightKg: number | null;
  lastDateIso: string | null;
  previousWeightKg: number | null;
}

export interface SavedBookProfile {
  fullName?: string;
  gender?: 'rag' | 'dumar';
  femaleStatus?: string;
  weight?: string | number;
  targetWeight?: string | number;
  height?: string | number;
  dob?: string;
  birthYear?: string | number;
  dailyActivity?: string;
  sleepHours?: string;
  currentWater?: string;
  goal?: string;
  location?: string;
  duration?: string;
  daysPerWeek?: string | number;
  workoutTimeSlot?: string;
  startDate?: string;
  dinnerPreference?: 'light' | 'any';
  avoid?: string;
  activeMealPlanningMode?: ActiveMealPlanningMode;
}

export interface SavedUnlockedBook {
  version?: number;
  selectedPlan?: '1m' | '3m' | '6m';
  txCode?: string;
  pendingOrderRef?: string;
  orderToken?: string;
  passInfo?: {
    passCode?: string;
    passToken?: string;
    orderReferenceId?: string;
    planId?: '1m' | '3m' | '6m';
    expiresAt?: string;
  } | null;
  profile?: SavedBookProfile;
  /** Immutable, static meal & workout plan prepared FIRST by the Book. */
  bookPlanSnapshot?: BookPlanSnapshot;
  savedAt?: string;
}

export interface PublicSupportConfig {
  supportPhone?: string;
  supportWhatsappNumber?: string;
  supportWhatsappConfigured?: boolean;
  supportHours?: string;
  plans?: Record<string, { id: string; months: number; priceUsd: number; totalDays: number; label: string }>;
}

export function loadSavedBook(): SavedUnlockedBook | null {
  try {
    const raw = localStorage.getItem(BOOK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedUnlockedBook;
    if (!parsed || typeof parsed !== 'object' || !parsed.profile) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Persists the customer's active meal-planning mode inside their existing
 * unlocked book/profile record without modifying any other customer fields.
 */
export function saveBookActiveMealMode(mode: ActiveMealPlanningMode): void {
  try {
    const existing = loadSavedBook();
    if (!existing) return;
    const next: SavedUnlockedBook = {
      ...existing,
      profile: {
        ...(existing.profile || {}),
        activeMealPlanningMode: mode,
      },
    };
    localStorage.setItem(BOOK_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function loadAllTrackers(): Record<string, ExtendedDayTrackerEntry> {
  try {
    const raw = localStorage.getItem(TRACKER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ExtendedDayTrackerEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAllTrackers(map: Record<string, ExtendedDayTrackerEntry>): void {
  try {
    localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(map || {}));
  } catch {
    // ignore quota errors
  }
}

export function deriveNutritionTargetsFromBook(book: SavedUnlockedBook | null): {
  targetCalories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  waterTargetGlasses: number;
  waterTargetMl: number;
  totalDays: number;
} {
  // Single source of truth: when the Book has prepared & frozen its static plan,
  // read the exact nutrition & water targets directly from the Book.
  if (hasBookPlanSnapshot(book) && book.bookPlanSnapshot.metrics?.targetCalories > 0) {
    const bm = book.bookPlanSnapshot.metrics;
    const totalDays = Math.max(1, Number(bm.totalDays || book.bookPlanSnapshot.totalDays) || 90);
    const waterTargetMl = Math.max(1500, Number(bm.waterTargetMl) || 2500);
    const waterTargetGlasses = Math.max(6, Number(bm.waterTargetGlasses) || Math.round(waterTargetMl / 250));
    return {
      targetCalories: Math.round(Number(bm.targetCalories) || 2000),
      proteinGrams: Math.round(Number(bm.proteinGrams) || 120),
      carbsGrams: Math.round(Number(bm.carbsGrams) || 200),
      fatGrams: Math.round(Number(bm.fatGrams) || 60),
      waterTargetGlasses,
      waterTargetMl,
      totalDays,
    };
  }

  const p = book?.profile;
  const planId = book?.passInfo?.planId || book?.selectedPlan || '3m';
  const totalDays = planId === '1m' ? 30 : planId === '6m' ? 180 : 90;

  const weightKg = Number(p?.weight) || 0;
  const heightCm = Number(p?.height) || 0;
  const goal = String(p?.goal || 'maintain').toLowerCase();
  const gender = p?.gender === 'dumar' ? 'dumar' : 'rag';

  let targetCalories = 2000;
  if (weightKg >= 35 && heightCm >= 120) {
    // Conservative Mifflin-St Jeor estimate for synced targets
    const age = 28;
    const bmr =
      gender === 'dumar'
        ? 10 * weightKg + 6.25 * heightCm - 5 * age - 161
        : 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
    const mult =
      p?.dailyActivity === 'very_active'
        ? 1.65
        : p?.dailyActivity === 'active'
          ? 1.5
          : p?.dailyActivity === 'light'
            ? 1.32
            : 1.42;
    let tdee = bmr * mult;
    if (goal.includes('lose') || goal.includes('loss') || goal.includes('dhim')) {
      // Scientific safe 15-18% deficit (320-450 kcal) — prevents metabolic slowdown & energy crash
      const safeDeficit = Math.max(320, Math.min(450, Math.round(tdee * 0.16)));
      tdee -= safeDeficit;
    } else if (goal.includes('gain') || goal.includes('kordh') || goal.includes('murq')) {
      tdee += 300;
    }
    const minKcal = gender === 'dumar' ? 1400 : 1600;
    targetCalories = Math.max(minKcal, Math.round(tdee / 25) * 25);
  }

  const proteinPerKg = goal.includes('gain') || goal.includes('murq') ? 1.8 : 1.65;
  const proteinGrams =
    weightKg >= 35
      ? Math.round(Math.max(75, Math.min(210, weightKg * proteinPerKg)))
      : Math.round((targetCalories * 0.27) / 4);
  const fatGrams = Math.round((targetCalories * 0.26) / 9);
  const carbsGrams = Math.max(100, Math.round((targetCalories - proteinGrams * 4 - fatGrams * 9) / 4));

  const waterTargetMl =
    weightKg >= 35
      ? Math.max(2000, Math.min(4000, Math.round((weightKg * 35) / 250) * 250))
      : 2500;
  const waterTargetGlasses = Math.round(waterTargetMl / 250);

  return {
    targetCalories,
    proteinGrams,
    carbsGrams,
    fatGrams,
    waterTargetGlasses,
    waterTargetMl,
    totalDays,
  };
}

export function loadOrBuildCatalogState(book: SavedUnlockedBook | null): SavedFoodCatalogState {
  const targets = deriveNutritionTargetsFromBook(book);
  try {
    const raw = localStorage.getItem(FOOD_CATALOG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedFoodCatalogState;
      if (parsed && typeof parsed === 'object') {
        const resolvedLegacyMode = toLegacySelectionMode(
          parsed.activeMealPlanningMode || parsed.selectionMode || book?.profile?.activeMealPlanningMode,
        );
        const resolvedActiveMode = toActiveMealPlanningMode(resolvedLegacyMode);
        const snapshot: SyncedCatalogPlanSnapshot =
          parsed.resolvedPlanSnapshot && Array.isArray(parsed.resolvedPlanSnapshot.daySlots)
            ? {
                ...parsed.resolvedPlanSnapshot,
                selectionMode: resolvedLegacyMode,
                activeMealPlanningMode: resolvedActiveMode,
              }
            : buildSyncedMealPlanFromCatalog(
                {
                  selectionMode: resolvedLegacyMode,
                  frequency: (parsed.frequency || 3) as EatingFrequency,
                  dinnerPreference: parsed.dinnerPreference || 'light',
                  allergies: (Array.isArray(parsed.allergies) ? parsed.allergies : []) as AllergenKey[],
                  otherAllergyText: parsed.otherAllergyText || '',
                  intolerances: (Array.isArray(parsed.intolerances) ? parsed.intolerances : []) as IntoleranceKey[],
                  likedIds: Array.isArray(parsed.likedIds) ? parsed.likedIds : [],
                  dislikedIds: Array.isArray(parsed.dislikedIds) ? parsed.dislikedIds : [],
                  unavailableIds: Array.isArray(parsed.unavailableIds) ? parsed.unavailableIds : [],
                  selectedItems: Array.isArray(parsed.selectedItems) ? parsed.selectedItems : [],
                },
                {
                  targetCalories: targets.targetCalories,
                  proteinGrams: targets.proteinGrams,
                  carbsGrams: targets.carbsGrams,
                  fatGrams: targets.fatGrams,
                },
              );
        return {
          ...parsed,
          selectionMode: resolvedLegacyMode,
          activeMealPlanningMode: resolvedActiveMode,
          // Existing legacy saved records stay active immediately (backward compatible)
          modeSelectedByCustomer: parsed.modeSelectedByCustomer ?? true,
          planVersionNum: Math.max(1, Number(parsed.planVersionNum) || 1),
          modeVersionHistory: Array.isArray(parsed.modeVersionHistory) ? parsed.modeVersionHistory : [],
          customSelectedItems: Array.isArray(parsed.customSelectedItems)
            ? parsed.customSelectedItems
            : resolvedLegacyMode === 'my_food_choice' && Array.isArray(parsed.selectedItems)
              ? parsed.selectedItems
              : [],
          totals: snapshot.dailyTotals,
          resolvedPlanSnapshot: snapshot,
        };
      }
    }
  } catch {
    // fall through to clean default plan
  }

  const profileSavedMode = book?.profile?.activeMealPlanningMode;
  const initialLegacyMode = toLegacySelectionMode(profileSavedMode);
  const initialActiveMode = toActiveMealPlanningMode(profileSavedMode);
  const defaultSnapshot = buildSyncedMealPlanFromCatalog(
    {
      selectionMode: initialLegacyMode,
      frequency: 3,
      dinnerPreference: book?.profile?.dinnerPreference === 'any' ? 'any' : 'light',
      allergies: [],
      otherAllergyText: book?.profile?.avoid || '',
      intolerances: [],
      likedIds: [],
      dislikedIds: [],
      unavailableIds: [],
      selectedItems: [],
    },
    {
      targetCalories: targets.targetCalories,
      proteinGrams: targets.proteinGrams,
      carbsGrams: targets.carbsGrams,
      fatGrams: targets.fatGrams,
    },
  );

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    selectionMode: initialLegacyMode,
    activeMealPlanningMode: initialActiveMode,
    modeSelectedByCustomer: Boolean(profileSavedMode),
    planVersionNum: 1,
    modeVersionHistory: [],
    customSelectedItems: [],
    frequency: 3,
    dinnerPreference: book?.profile?.dinnerPreference === 'any' ? 'any' : 'light',
    allergies: [],
    otherAllergyText: book?.profile?.avoid || '',
    intolerances: [],
    likedIds: [],
    dislikedIds: [],
    unavailableIds: [],
    selectedItems: [],
    totals: defaultSnapshot.dailyTotals,
    resolvedPlanSnapshot: defaultSnapshot,
  };
}

export function saveCatalogState(next: SavedFoodCatalogState): void {
  try {
    localStorage.setItem(FOOD_CATALOG_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function loadReminderSettings(
  snapshot?: SyncedCatalogPlanSnapshot | null,
  workoutTimeSlot?: string,
): CustomerReminderSettings {
  try {
    const raw = localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CustomerReminderSettings;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.meals)) {
        return parsed;
      }
    }
  } catch {
    // fallback to default
  }
  return buildDefaultReminderSettings(snapshot, workoutTimeSlot);
}

export function saveReminderSettings(settings: CustomerReminderSettings): void {
  try {
    localStorage.setItem(
      REMINDERS_STORAGE_KEY,
      JSON.stringify({ ...settings, updatedAt: new Date().toISOString() }),
    );
  } catch {
    // ignore
  }
}

export function loadSentReminderKeys(): Record<string, string> {
  try {
    const raw = localStorage.getItem(REMINDER_SENT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function markReminderKeySent(key: string): Record<string, string> {
  const cur = loadSentReminderKeys();
  const next = { ...cur, [key]: new Date().toISOString() };
  try {
    localStorage.setItem(REMINDER_SENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearSentReminderKeysByPrefix(prefixes: string[]): Record<string, string> {
  const cur = loadSentReminderKeys();
  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries(cur)) {
    const shouldDrop = prefixes.some((p) => p && k.startsWith(p));
    if (!shouldDrop) next[k] = v;
  }
  try {
    localStorage.setItem(REMINDER_SENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadMealReplacements(): MealReplacementRecord[] {
  try {
    const raw = localStorage.getItem(MEAL_REPLACEMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MealReplacementRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMealReplacementRecord(rec: MealReplacementRecord): MealReplacementRecord[] {
  const prev = loadMealReplacements();
  const next = [rec, ...prev].slice(0, 50);
  try {
    localStorage.setItem(MEAL_REPLACEMENTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadCustomerPrefs(): CustomerAppPreferences {
  try {
    const raw = localStorage.getItem(CUSTOMER_PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CustomerAppPreferences>;
      return {
        language: parsed.language === 'en' ? 'en' : 'so',
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        trainerGender:
          parsed.trainerGender === 'dumar' || parsed.trainerGender === 'rag'
            ? parsed.trainerGender
            : undefined,
        weeklyWeightReminderEnabled: parsed.weeklyWeightReminderEnabled !== false,
        whatsappDailyReportOptIn: parsed.whatsappDailyReportOptIn === true,
        lastWeeklyWeightDateIso:
          typeof parsed.lastWeeklyWeightDateIso === 'string'
            ? parsed.lastWeeklyWeightDateIso
            : undefined,
        weeklyWeightDismissedDateIso:
          typeof parsed.weeklyWeightDismissedDateIso === 'string'
            ? parsed.weeklyWeightDismissedDateIso
            : undefined,
        calorieAdjustmentKcal:
          typeof parsed.calorieAdjustmentKcal === 'number' &&
          Number.isFinite(parsed.calorieAdjustmentKcal)
            ? Math.max(-450, Math.min(450, Math.round(parsed.calorieAdjustmentKcal)))
            : 0,
        lastAutoAdjustDateIso:
          typeof parsed.lastAutoAdjustDateIso === 'string'
            ? parsed.lastAutoAdjustDateIso
            : undefined,
      };
    }
  } catch {
    // default Somali-first light theme
  }
  return {
    language: 'so',
    theme: 'light',
    weeklyWeightReminderEnabled: true,
    whatsappDailyReportOptIn: false,
  };
}

export function saveCustomerPrefs(patch: Partial<CustomerAppPreferences>): CustomerAppPreferences {
  const next: CustomerAppPreferences = {
    ...loadCustomerPrefs(),
    ...patch,
  };
  try {
    localStorage.setItem(CUSTOMER_PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadLanguagePreference(): AppLanguage {
  return loadCustomerPrefs().language;
}

export function saveLanguagePreference(language: AppLanguage): void {
  saveCustomerPrefs({ language });
}

export function loadThemePreference(): AppThemeMode {
  return loadCustomerPrefs().theme;
}

export function saveThemePreference(theme: AppThemeMode): void {
  saveCustomerPrefs({ theme });
}

export function loadTrainerGenderPreference(fallback: TrainerGenderMode = 'rag'): TrainerGenderMode {
  return loadCustomerPrefs().trainerGender || fallback;
}

export function saveTrainerGenderPreference(trainerGender: TrainerGenderMode): void {
  saveCustomerPrefs({ trainerGender });
}

function parseIsoDayMiddayMs(iso?: string | null): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return Date.UTC(y, m - 1, d, 12, 0, 0);
}

function formatUtcIsoDate(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeSubscriptionRemaining(
  book: SavedUnlockedBook | null,
  todayDateIso: string,
  isDemoMode = false,
): SubscriptionCountdownInfo {
  const todayMs = parseIsoDayMiddayMs(todayDateIso) ?? Date.now();

  if (!book && !isDemoMode) {
    return {
      planId: 'none',
      planLabelSo: 'Xisaab Aan La Xirin',
      planLabelEn: 'No Active Plan',
      totalDays: 0,
      daysElapsed: 0,
      daysRemaining: 0,
      startDateIso: null,
      expiryDateIso: null,
      percentRemaining: 0,
      status: 'unlinked',
    };
  }

  const rawPlan = book?.passInfo?.planId || book?.selectedPlan || '3m';
  const planId: '1m' | '3m' | '6m' | 'demo' = isDemoMode
    ? 'demo'
    : rawPlan === '1m' || rawPlan === '6m'
      ? rawPlan
      : '3m';
  const totalDays =
    rawPlan === '1m' ? 30 : rawPlan === '6m' ? 180 : 90;
  const planLabelSo = isDemoMode
    ? 'Xubin Demo (Tusaale · 90 Maalmood)'
    : rawPlan === '1m'
      ? 'Xirmada 1 Bil (30 Maalmood)'
      : rawPlan === '6m'
        ? 'Xirmada 6 Bilood (180 Maalmood)'
        : 'Xirmada 3 Bilood (90 Maalmood)';
  const planLabelEn = isDemoMode
    ? 'Demo Plan (90 Days)'
    : rawPlan === '1m'
      ? '1-Month Plan (30 Days)'
      : rawPlan === '6m'
        ? '6-Month Plan (180 Days)'
        : '3-Month Plan (90 Days)';

  const startDateIso = book?.profile?.startDate || book?.savedAt?.slice(0, 10) || todayDateIso;
  const startMs = parseIsoDayMiddayMs(startDateIso) ?? todayMs;

  const explicitExpiryMs = parseIsoDayMiddayMs(book?.passInfo?.expiresAt);
  const expiryMs = explicitExpiryMs ?? startMs + totalDays * 86400000;
  const expiryDateIso = formatUtcIsoDate(expiryMs);

  const daysRemaining = Math.max(0, Math.ceil((expiryMs - todayMs) / 86400000));
  const daysElapsed = Math.max(0, Math.min(totalDays, totalDays - daysRemaining));
  const percentRemaining = totalDays > 0 ? Math.max(0, Math.min(100, Math.round((daysRemaining / totalDays) * 100))) : 0;

  const status: SubscriptionCountdownInfo['status'] =
    daysRemaining <= 0
      ? 'expired'
      : daysRemaining <= 7
        ? 'expiring_soon'
        : 'active';

  return {
    planId,
    planLabelSo,
    planLabelEn,
    totalDays,
    daysElapsed,
    daysRemaining,
    startDateIso: startDateIso.slice(0, 10),
    expiryDateIso,
    percentRemaining,
    status,
  };
}

export function computeWeeklyWeightStatus(
  weightHistory: Array<{ dayNum: number; dateIso: string; weightKg: number }>,
  todayDateIso: string,
  prefs: CustomerAppPreferences,
  startingWeightKg?: number | null,
): WeeklyWeightStatusInfo {
  const sorted = [...weightHistory].sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  const latestEntry = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const previousEntry = sorted.length > 1 ? sorted[sorted.length - 2] : null;

  const latestHistoryDate = latestEntry?.dateIso || null;
  const prefDate = prefs.lastWeeklyWeightDateIso || null;

  let lastDateIso: string | null = latestHistoryDate;
  if (prefDate && (!lastDateIso || prefDate > lastDateIso)) {
    lastDateIso = prefDate;
  }

  const lastWeightKg =
    latestEntry?.weightKg ??
    (typeof startingWeightKg === 'number' && Number.isFinite(startingWeightKg) && startingWeightKg > 25
      ? startingWeightKg
      : null);
  const previousWeightKg =
    previousEntry?.weightKg ??
    (latestEntry && typeof startingWeightKg === 'number' && startingWeightKg > 25
      ? startingWeightKg
      : null);

  const todayMs = parseIsoDayMiddayMs(todayDateIso) ?? Date.now();
  const lastMs = parseIsoDayMiddayMs(lastDateIso);
  const daysSinceLast =
    lastMs !== null ? Math.max(0, Math.floor((todayMs - lastMs) / 86400000)) : null;

  const dismissedToday = prefs.weeklyWeightDismissedDateIso === todayDateIso;
  const enabled = prefs.weeklyWeightReminderEnabled !== false;
  const dueBySchedule = daysSinceLast === null || daysSinceLast >= 7;
  const isDue = enabled && dueBySchedule && !dismissedToday;
  const daysUntilNext = daysSinceLast === null ? 0 : Math.max(0, 7 - daysSinceLast);

  return {
    isDue,
    daysSinceLast,
    daysUntilNext,
    lastWeightKg,
    lastDateIso,
    previousWeightKg,
  };
}

export function getTodayDayIndex(startDateIso?: string, totalDays = 90): number {
  const raw = startDateIso || new Date().toISOString().slice(0, 10);
  const parts = raw.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return 1;
  const start = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.floor((today.getTime() - start.getTime()) / 86400000) + 1;
  return Math.max(1, Math.min(totalDays, diff));
}

export function getPrescribedBaseExercises(
  dayNum: number,
  location?: string,
  goal?: string,
): { sessionTitleSo: string; sessionTitleEn: string; baseDurationMin: number; exercises: PrescribedExerciseItem[] } {
  const isGym = String(location || '').toLowerCase().includes('gym');
  const mod = ((dayNum - 1) % 4);
  if (mod === 0) {
    return {
      sessionTitleSo: isGym ? 'Xoogga Jirka Sare & Core (Gym)' : 'Tababarka Jirka oo Dhan (Guri)',
      sessionTitleEn: isGym ? 'Upper Body & Core (Gym)' : 'Full Body Strength (Home)',
      baseDurationMin: 30,
      exercises: [
        { id: 'ex_warmup', name: 'Isku-kululeyn & Socod joogto ah', sets: 1, reps: '5 daqiiqo', restSec: 30, poseKey: 'walk' },
        { id: 'ex_squat', name: 'Bodyweight Squat (Fariisi-kac)', sets: 3, reps: '12–15 jeer', restSec: 60, poseKey: 'squat' },
        { id: 'ex_pushup', name: isGym ? 'Chest Press / Push-up' : 'Push-up (Jilbaha ama caadi)', sets: 3, reps: '10–12 jeer', restSec: 60, poseKey: isGym ? 'chestpress' : 'pushup' },
        { id: 'ex_plank', name: 'Plank (Xoojinta caloosha)', sets: 3, reps: '30–40 ilbiriqsi', restSec: 45, poseKey: 'plank' },
      ],
    };
  }
  if (mod === 1) {
    return {
      sessionTitleSo: 'Lugaha, Miskaha & Xasilloonida',
      sessionTitleEn: 'Lower Body & Stability',
      baseDurationMin: 30,
      exercises: [
        { id: 'ex_glute', name: 'Glute Bridge (Kor-u-qaadidda miskaha)', sets: 3, reps: '15 jeer', restSec: 45, poseKey: 'bridge' },
        { id: 'ex_lunge', name: 'Reverse Lunge (Tallaabo dib u noqosho)', sets: 3, reps: '10 dhinac walba', restSec: 60, poseKey: 'lunge' },
        { id: 'ex_hinge', name: 'Hip Hinge / Calf Raise', sets: 3, reps: '12–15 jeer', restSec: 50, poseKey: 'hinge' },
        { id: 'ex_bird_dog', name: 'Bird Dog (Dheellitirka dhabarka)', sets: 3, reps: '10 dhinac walba', restSec: 45, poseKey: 'birddog' },
      ],
    };
  }
  if (mod === 2) {
    return {
      sessionTitleSo: goal === 'lose' ? 'Cardio Dhexdhexaad & Gubashada Tamarta' : 'Adkaysiga & Dhaqdhaqaaqa (Cardio)',
      sessionTitleEn: 'Moderate Cardio & Endurance',
      baseDurationMin: 25,
      exercises: [
        { id: 'ex_march', name: 'Socod degdeg ah (Brisk Walk)', sets: 3, reps: '5 daqiiqo', restSec: 45, poseKey: 'walk' },
        { id: 'ex_bike', name: 'Baaskiil / Dhaqdhaqaaq joogto ah', sets: 3, reps: '4 daqiiqo', restSec: 45, poseKey: 'bike' },
        { id: 'ex_twist', name: 'Torso Twist & Core Control', sets: 3, reps: '30 ilbiriqsi', restSec: 45, poseKey: 'twist' },
        { id: 'ex_stretch', name: 'Kala-bixin & Neefsasho', sets: 2, reps: '30 ilbiriqsi', restSec: 30, poseKey: 'catcow' },
      ],
    };
  }
  return {
    sessionTitleSo: 'Dhabarka, Garbaha & Xoojinta Core',
    sessionTitleEn: 'Back, Shoulders & Core',
    baseDurationMin: 30,
    exercises: [
      { id: 'ex_row', name: 'Row (Xoojinta dhabarka sare)', sets: 3, reps: '12 jeer', restSec: 45, poseKey: 'row' },
      { id: 'ex_incline', name: 'Incline Push-up (Gidaar ama kursi)', sets: 3, reps: '12 jeer', restSec: 50, poseKey: 'pushup' },
      { id: 'ex_deadbug', name: 'Dead Bug (Xoojinta caloosha)', sets: 3, reps: '10 dhinac walba', restSec: 45, poseKey: 'deadbug' },
      { id: 'ex_plank2', name: 'Forearm Plank & Neefsasho', sets: 2, reps: '30 ilbiriqsi', restSec: 45, poseKey: 'plank' },
    ],
  };
}

/**
 * Syncs local trackers to the backend pass progress endpoint when online & pass exists,
 * using mergeDayTrackersSafely so older offline snapshots never overwrite newer server data.
 */
export async function syncTrackersWithServer(
  book: SavedUnlockedBook | null,
  localTrackers: Record<string, ExtendedDayTrackerEntry>,
  opts?: { whatsappDailyReportOptIn?: boolean },
): Promise<{ synced: boolean; merged: Record<string, ExtendedDayTrackerEntry>; hasPending: boolean }> {
  const passCode = String(book?.passInfo?.passCode || '').trim();
  if (!passCode) {
    return { synced: false, merged: localTrackers, hasPending: false };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: false, merged: localTrackers, hasPending: true };
  }
  try {
    const passToken = String(book?.passInfo?.passToken || '').trim();
    const orderReferenceId = String(
      book?.passInfo?.orderReferenceId || book?.pendingOrderRef || book?.txCode || '',
    ).trim();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (passToken) headers['x-pass-token'] = passToken;

    const payloadProgress: Record<string, Record<string, unknown>> = {};
    for (const [dayKey, entry] of Object.entries(localTrackers)) {
      let calTotal = 0;
      let protTotal = 0;
      if (entry.consumedMeals && typeof entry.consumedMeals === 'object') {
        for (const rec of Object.values(entry.consumedMeals)) {
          if (rec && Number(rec.consumedKcal) > 0) calTotal += Number(rec.consumedKcal);
          if (rec && Number(rec.consumedProteinG) > 0) protTotal += Number(rec.consumedProteinG);
        }
      }
      const weightVal =
        typeof entry.dailyCheckin?.weightKg === 'number' && entry.dailyCheckin.weightKg > 0
          ? entry.dailyCheckin.weightKg
          : undefined;
      payloadProgress[dayKey] = {
        ...entry,
        dateIso: entry.dateIso || entry.dailyCheckin?.dateIso || '',
        sleepHours: Number(entry.sleepHours ?? entry.dailyCheckin?.sleepHours ?? 0) || 0,
        weightKg: weightVal,
        waistCm:
          typeof entry.waistCm === 'number' && entry.waistCm >= 40 && entry.waistCm <= 200
            ? Math.round(entry.waistCm * 10) / 10
            : undefined,
        stepsCount:
          typeof entry.stepsCount === 'number' && entry.stepsCount > 0
            ? Math.round(entry.stepsCount)
            : undefined,
        offPlanCount: Math.max(0, Math.round(Number(entry.offPlanCount) || 0)),
        offPlanKcal: Math.max(0, Math.round(Number(entry.offPlanKcal) || 0)),
        customDrinksCount: Math.max(0, Math.round(Number(entry.customDrinksCount) || 0)),
        calorieAdjustmentKcal:
          typeof entry.calorieAdjustmentKcal === 'number' && Number.isFinite(entry.calorieAdjustmentKcal)
            ? Math.max(-450, Math.min(450, Math.round(entry.calorieAdjustmentKcal)))
            : undefined,
        caloriesLogged: Math.round(calTotal),
        proteinLogged: Math.round(protTotal),
        note: typeof entry.dailyCheckin?.note === 'string' ? entry.dailyCheckin.note.slice(0, 240) : '',
        updatedAt: entry.updatedAt || entry.dailyCheckin?.updatedAt || '',
      };
    }

    const bodyPayload: Record<string, unknown> = {
      passCode,
      passToken,
      orderReferenceId,
      progress: payloadProgress,
    };
    if (typeof opts?.whatsappDailyReportOptIn === 'boolean') {
      bodyPayload.whatsappDailyReportOptIn = opts.whatsappDailyReportOptIn;
    }

    const resp = await fetch('/api/passes/sync-progress', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify(bodyPayload),
    });
    if (!resp.ok) {
      return { synced: false, merged: localTrackers, hasPending: true };
    }
    const json = (await resp.json().catch(() => ({}))) as {
      progress?: Record<string, ExtendedDayTrackerEntry>;
    };
    const clearedLocal: Record<string, ExtendedDayTrackerEntry> = {};
    for (const [k, v] of Object.entries(localTrackers)) {
      clearedLocal[k] = { ...v, pendingSync: false };
    }
    const { merged, hasPendingLocalChanges } = json.progress
      ? mergeDayTrackersSafely(clearedLocal, json.progress)
      : { merged: clearedLocal, hasPendingLocalChanges: false };
    saveAllTrackers(merged);
    return { synced: true, merged, hasPending: hasPendingLocalChanges };
  } catch {
    return { synced: false, merged: localTrackers, hasPending: true };
  }
}

/**
 * Syncs a confirmed meal-planning mode switch to the existing server `plan_versions`
 * table (preserving past versions as ARCHIVED) when the customer has an active pass.
 */
export async function syncMealModeVersionWithServer(
  book: SavedUnlockedBook | null,
  payload: {
    activeMealPlanningMode: ActiveMealPlanningMode;
    versionRecord?: MealModePlanVersionRecord;
    snapshot: SyncedCatalogPlanSnapshot;
  },
): Promise<{ synced: boolean; serverVersionNum?: number }> {
  const passCode = String(book?.passInfo?.passCode || '').trim();
  const passToken = String(book?.passInfo?.passToken || '').trim();
  if (!passCode || !passToken) return { synced: false };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: false };
  }
  try {
    const resp = await fetch('/api/passes/meal-mode-version', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'x-pass-token': passToken,
      },
      body: JSON.stringify({
        passCode,
        passToken,
        activeMealPlanningMode: payload.activeMealPlanningMode,
        versionRecord: payload.versionRecord || null,
        snapshot: payload.snapshot,
      }),
    });
    if (!resp.ok) return { synced: false };
    const json = (await resp.json().catch(() => ({}))) as {
      success?: boolean;
      versionNum?: number;
    };
    return { synced: Boolean(json.success), serverVersionNum: json.versionNum };
  } catch {
    return { synced: false };
  }
}

export type ClassicViewMode = 'none' | 'home' | 'onboarding' | 'book' | 'pdf';

export interface EntryLocationParams {
  pass: string;
  passToken: string;
  start: boolean;
  quiz: boolean;
  home: boolean;
  classic: boolean;
  app: boolean;
  ref: string;
}

/**
 * Resolves which top-level customer surface should open first:
 * - Explicit `?app=1` opens the Smart Daily App (`'none'`).
 * - Explicit `?pass=...` or `?classic=1` opens the untouched classic Book (`'book'`).
 * - Explicit `?start=1` / `?onboard=1` / `?quiz=1` opens the original Onboarding questions (`'onboarding'`).
 * - Explicit `?home=1` opens the original FitPlan Home landing page (`'home'`).
 * - Returning customers who already have an unlocked book (`fitplan_unlocked_book_v1`) open the Smart Daily App (`'none'`).
 * - New visitors without an unlocked book land directly on the original Home page (`'home'`) so Home and Onboarding questions work exactly as before.
 */
export function resolveInitialClassicMode(
  params: EntryLocationParams,
  hasUnlockedBook: boolean,
): ClassicViewMode {
  if (params.app) return 'none';
  if (params.pass) return 'book';
  if (params.start || params.quiz) return 'onboarding';
  if (params.home) return 'home';
  if (params.classic) return 'book';
  return hasUnlockedBook ? 'none' : 'home';
}

/**
 * Builds the legacy FitPlan iframe URL strictly from the active `classicMode`
 * so original Home (`?home=1`), Onboarding questions (`?start=1` / `?quiz=1`),
 * and the untouched Book design (`?pass=...` or saved-book restore) never collide.
 */
export function buildClassicIframeSrc(
  mode: Exclude<ClassicViewMode, 'none'>,
  params: Partial<EntryLocationParams>,
): string {
  const iframeQuery = new URLSearchParams();
  if (mode === 'home') {
    iframeQuery.set('home', '1');
  } else if (mode === 'onboarding') {
    if (params.quiz) {
      iframeQuery.set('quiz', '1');
    } else {
      iframeQuery.set('start', '1');
    }
  } else if (params.pass) {
    iframeQuery.set('pass', params.pass);
  }
  if (params.ref) {
    iframeQuery.set('ref', params.ref);
  }
  const qs = iframeQuery.toString();
  const passToken = String(params.passToken || '').trim();
  const includeHashToken = (mode === 'book' || mode === 'pdf') && Boolean(passToken);
  const hashSuffix = includeHashToken ? `#t=${encodeURIComponent(passToken)}` : '';
  return qs
    ? `/assets/aistudio/gemini-code-1796374329003_5455ff16.html?${qs}${hashSuffix}`
    : `/assets/aistudio/gemini-code-1796374329003_5455ff16.html${hashSuffix}`;
}

