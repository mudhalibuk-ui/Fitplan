import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Dumbbell,
  FileDown,
  Home,
  Settings,
  TrendingUp,
  User,
  Utensils,
  X,
} from 'lucide-react';
import {
  buildSyncedMealPlanFromCatalog,
  toActiveMealPlanningMode,
  toLegacySelectionMode,
  type ActiveMealPlanningMode,
  type EatingFrequency,
  type SyncedCatalogPlanSnapshot,
  type SyncedMealEntry,
} from '../../lib/fitplanDomain';
import {
  adaptDailyWorkoutForCustomer,
  calculateConsumedMealFromPlanned,
  computeCustomerProgressSummary,
  computeWeeklyProgressSummary,
  evaluateDueReminders,
  getCurrentHhmmInTimezone,
  getTodayIsoInTimezone,
  isScheduledWorkoutDayForMonIndex,
  resolveDashboardHeroContext,
  switchMealPlanningModeSafely,
  validateDailyCheckin,
  type AutomaticFeedbackReplacementSuccess,
  type CustomerReminderSettings,
  type DueReminderNotification,
  type ExtendedDayTrackerEntry,
  type MealReplacementRecord,
  type MyFoodChoiceSlotResultSuccess,
  type ReplaceableMealSlot,
} from '../../lib/fitplanSmartExperience';
import {
  clearSentReminderKeysByPrefix,
  computeSubscriptionRemaining,
  computeWeeklyWeightStatus,
  deriveNutritionTargetsFromBook,
  getPrescribedBaseExercises,
  getTodayDayIndex,
  loadAllTrackers,
  loadCustomerPrefs,
  loadLanguagePreference,
  loadMealReplacements,
  loadOrBuildCatalogState,
  loadReminderSettings,
  loadSavedBook,
  loadSentReminderKeys,
  markReminderKeySent,
  saveAllTrackers,
  saveBookActiveMealMode,
  saveCatalogState,
  saveCustomerPrefs,
  saveLanguagePreference,
  saveMealReplacementRecord,
  saveReminderSettings,
  saveThemePreference,
  saveTrainerGenderPreference,
  syncMealModeVersionWithServer,
  syncTrackersWithServer,
  type AppLanguage,
  type AppThemeMode,
  type CustomerAppPreferences,
  type CustomerNavTab,
  type PublicSupportConfig,
  type SavedUnlockedBook,
  type TrainerGenderMode,
} from '../../lib/customerStore';
import type { SavedFoodCatalogState } from '../SomaliFoodCatalogModal';
import type { ExercisePoseKey, Workout3DModalPayload } from '../workout3d/types';
import { DashboardView } from './DashboardView';
import { TodayCheckinView } from './TodayCheckinView';
import { SmartMealPlanView } from './SmartMealPlanView';
import { SmartWorkoutView } from './SmartWorkoutView';
import { ProgressHistoryView } from './ProgressHistoryView';
import { ProfileRemindersView } from './ProfileRemindersView';
import {
  buildDemoBook,
  buildDemoCatalogState,
  buildDemoTrackers,
} from '../../lib/demoMockData';
import {
  dispatchSystemNotification,
  playAlarmChime,
  triggerAlarmVibration,
} from '../../lib/alarmNotifications';
import {
  buildPrescribedWorkoutFromBookDay,
  buildSyncedSnapshotFromBookDay,
  clearAppMealOverrideInMap,
  getOverridesForDay,
  hasBookPlanSnapshot,
  loadAppMealOverrides,
  saveAppMealOverrides,
  setAppMealOverrideInMap,
  type AppMealOverridesMap,
  type BookMealSlotKey,
  type BookPlanSnapshot,
} from '../../lib/bookPlanTypes';

interface CustomerAppShellProps {
  isDemoMode?: boolean;
  onBackToHome?: () => void;
  externalCatalogRevision: number;
  onCatalogStateSaved: (saved: SavedFoodCatalogState) => void;
  onTrackersUpdated: () => void;
  onOpenFoodCatalogModal: (opts: {
    targetCalories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
  }) => void;
  onOpen3DModal: (payload: Workout3DModalPayload) => void;
  onOpenClassicView: (mode: 'home' | 'book' | 'onboarding' | 'pdf') => void;
  onOpenQrCheckin: (passCode?: string, passToken?: string) => void;
  onOpenGoogleSleep?: (opts?: { startIsoDate?: string; endIsoDate?: string }) => void;
  googleSleepConnected?: boolean;
  googleSleepEmail?: string;
  demoGoogleSleepSync?: {
    revision: number;
    sleepByDate: Record<string, number>;
  } | null;
  onOpenAdmin: () => void;
  /** Strictly in-memory frozen Demo Book snapshot forwarded from the read-only Book iframe. */
  demoBookPlanSnapshot?: BookPlanSnapshot | null;
}

const PRIMARY_NAV_ITEMS: Array<{
  id: CustomerNavTab;
  labelSo: string;
  labelEn: string;
  shortSo: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'hoyga', labelSo: 'Bogga Hore', labelEn: 'Home', shortSo: 'Bogga Hore', Icon: Home },
  { id: 'cuntada', labelSo: 'Cuntadayda', labelEn: 'Meals', shortSo: 'Cuntadayda', Icon: Utensils },
  { id: 'jimicsiga', labelSo: 'Jimicsi', labelEn: 'Workout', shortSo: 'Jimicsi', Icon: Dumbbell },
  { id: 'horumarkayga', labelSo: 'Horumarkayga', labelEn: 'Progress', shortSo: 'Horumar', Icon: TrendingUp },
  { id: 'profile', labelSo: 'Profile', labelEn: 'Profile', shortSo: 'Profile', Icon: User },
];

export function CustomerAppShell({
  isDemoMode = false,
  onBackToHome,
  externalCatalogRevision,
  onCatalogStateSaved,
  onTrackersUpdated,
  onOpenFoodCatalogModal,
  onOpen3DModal,
  onOpenClassicView,
  onOpenQrCheckin,
  onOpenGoogleSleep,
  googleSleepConnected = false,
  googleSleepEmail = '',
  demoGoogleSleepSync = null,
  onOpenAdmin,
  demoBookPlanSnapshot = null,
}: CustomerAppShellProps) {
  const [activeTab, setActiveTab] = useState<CustomerNavTab>('hoyga');
  const [focusSectionId, setFocusSectionId] = useState<string | undefined>(undefined);
  const [pendingSwapSlot, setPendingSwapSlot] = useState<ReplaceableMealSlot | null>(null);
  const [focusedMealSlot, setFocusedMealSlot] = useState<ReplaceableMealSlot | null>(null);
  const [lang, setLang] = useState<AppLanguage>(() => (isDemoMode ? 'so' : loadLanguagePreference()));
  const [customerPrefs, setCustomerPrefs] = useState<CustomerAppPreferences>(() => loadCustomerPrefs());
  const [theme, setTheme] = useState<AppThemeMode>(() => loadCustomerPrefs().theme);
  const [book, setBook] = useState<SavedUnlockedBook | null>(() =>
    isDemoMode ? buildDemoBook() : loadSavedBook(),
  );
  const [trainerGender, setTrainerGender] = useState<TrainerGenderMode>(() => {
    const savedPrefs = loadCustomerPrefs();
    if (savedPrefs.trainerGender === 'dumar' || savedPrefs.trainerGender === 'rag') {
      return savedPrefs.trainerGender;
    }
    const initialBook = isDemoMode ? buildDemoBook() : loadSavedBook();
    return initialBook?.profile?.gender === 'dumar' ? 'dumar' : 'rag';
  });
  const [appMealOverrides, setAppMealOverrides] = useState<AppMealOverridesMap>(() =>
    isDemoMode ? {} : loadAppMealOverrides(),
  );
  const [allTrackers, setAllTrackers] = useState<Record<string, ExtendedDayTrackerEntry>>(() =>
    isDemoMode ? buildDemoTrackers() : loadAllTrackers(),
  );
  const [catalogState, setCatalogState] = useState<SavedFoodCatalogState>(() =>
    isDemoMode ? buildDemoCatalogState() : loadOrBuildCatalogState(loadSavedBook()),
  );
  const [recentReplacements, setRecentReplacements] = useState<MealReplacementRecord[]>(() =>
    isDemoMode ? [] : loadMealReplacements(),
  );
  const [reminders, setReminders] = useState<CustomerReminderSettings>(() =>
    loadReminderSettings(
      (isDemoMode ? buildDemoCatalogState() : loadOrBuildCatalogState(loadSavedBook()))
        .resolvedPlanSnapshot,
    ),
  );
  const [supportConfig, setSupportConfig] = useState<PublicSupportConfig | null>(null);
  const [concerningSymptoms, setConcerningSymptoms] = useState(false);
  const [activeNotification, setActiveNotification] = useState<DueReminderNotification | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [hasPendingSync, setHasPendingSync] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Apply Dark / Light mode class to document root
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Refresh catalog state when external SomaliFoodCatalogModal saves (skipped in demo mode)
  useEffect(() => {
    if (isDemoMode) return;
    const freshBook = loadSavedBook();
    setBook(freshBook);
    setCatalogState(loadOrBuildCatalogState(freshBook));
    setAllTrackers(loadAllTrackers());
  }, [externalCatalogRevision, isDemoMode]);

  // Apply real Google Sleep sync in-memory when user tests Google Sleep inside Demo mode
  useEffect(() => {
    if (!isDemoMode || !demoGoogleSleepSync) return;
    const entries = Object.entries(demoGoogleSleepSync.sleepByDate || {}).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    if (entries.length === 0) return;
    const nowIso = new Date().toISOString();
    setAllTrackers((prevAll) => {
      const next = { ...prevAll };
      const startIso = book?.profile?.startDate || '';
      let mapped = false;
      if (startIso && /^\d{4}-\d{2}-\d{2}$/.test(startIso)) {
        const [sy, sm, sd] = startIso.split('-').map(Number);
        const startMs = new Date(sy, (sm || 1) - 1, sd || 1, 12, 0, 0).getTime();
        for (const [dateKey, rawHrs] of entries) {
          const hrs = Number(rawHrs);
          if (!Number.isFinite(hrs) || hrs <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
          const [dy, dm, dd] = dateKey.split('-').map(Number);
          const dateMs = new Date(dy, (dm || 1) - 1, dd || 1, 12, 0, 0).getTime();
          const dayNum = Math.round((dateMs - startMs) / 86400000) + 1;
          if (dayNum < 1 || dayNum > 180) continue;
          const key = String(dayNum);
          const prev = next[key] || {};
          const clampedHrs = Math.min(24, Math.round(hrs * 10) / 10);
          next[key] = {
            ...prev,
            dateIso: dateKey,
            sleep: true,
            sleepHours: clampedHrs,
            sleepSource: 'google_fit',
            dailyCheckin: {
              dateIso: dateKey,
              mealsChecked: prev.dailyCheckin?.mealsChecked ?? Boolean(prev.breakfast || prev.lunch || prev.dinner),
              waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
              waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
              workoutStatus: prev.dailyCheckin?.workoutStatus ?? (prev.workout ? 'completed' : 'pending'),
              energyLevel: prev.dailyCheckin?.energyLevel ?? null,
              fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
              sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
              recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
              sleepHours: clampedHrs,
              sleepQuality: prev.dailyCheckin?.sleepQuality ?? (clampedHrs >= 7 ? 'good' : clampedHrs >= 5.5 ? 'fair' : 'poor'),
              weightKg: prev.dailyCheckin?.weightKg ?? null,
              note: prev.dailyCheckin?.note ?? '',
              updatedAt: nowIso,
            },
            updatedAt: nowIso,
          };
          mapped = true;
        }
      }
      if (!mapped) {
        const latest = entries[entries.length - 1];
        if (latest) {
          const [latestDate, rawHrs] = latest;
          const hrs = Number(rawHrs);
          if (Number.isFinite(hrs) && hrs > 0) {
            const clampedHrs = Math.min(24, Math.round(hrs * 10) / 10);
            const fallbackKey = String(getTodayDayIndex(book?.profile?.startDate, 90));
            const prev = next[fallbackKey] || {};
            next[fallbackKey] = {
              ...prev,
              dateIso: latestDate,
              sleep: true,
              sleepHours: clampedHrs,
              sleepSource: 'google_fit',
              dailyCheckin: {
                dateIso: latestDate,
                mealsChecked: prev.dailyCheckin?.mealsChecked ?? Boolean(prev.breakfast || prev.lunch || prev.dinner),
                waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
                waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
                workoutStatus: prev.dailyCheckin?.workoutStatus ?? (prev.workout ? 'completed' : 'pending'),
                energyLevel: prev.dailyCheckin?.energyLevel ?? null,
                fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
                sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
                recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
                sleepHours: clampedHrs,
                sleepQuality: prev.dailyCheckin?.sleepQuality ?? (clampedHrs >= 7 ? 'good' : clampedHrs >= 5.5 ? 'fair' : 'poor'),
                weightKg: prev.dailyCheckin?.weightKg ?? null,
                note: prev.dailyCheckin?.note ?? '',
                updatedAt: nowIso,
              },
              updatedAt: nowIso,
            };
          }
        }
      }
      return next;
    });
  }, [demoGoogleSleepSync, isDemoMode, book?.profile?.startDate]);

  // Fetch real public support / payment config (never fabricate WhatsApp numbers)
  useEffect(() => {
    let active = true;
    fetch('/api/public/payment-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json) setSupportConfig(json as PublicSupportConfig);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [weekOffset, setWeekOffset] = useState<number>(0);

  const effectiveBook = useMemo<SavedUnlockedBook | null>(() => {
    if (isDemoMode && demoBookPlanSnapshot && book) {
      return { ...book, bookPlanSnapshot: demoBookPlanSnapshot };
    }
    return book;
  }, [isDemoMode, demoBookPlanSnapshot, book]);

  const bookPlanActive = useMemo(() => hasBookPlanSnapshot(effectiveBook), [effectiveBook]);

  const targets = useMemo(() => deriveNutritionTargetsFromBook(effectiveBook), [effectiveBook]);
  const todayDayNum = useMemo(
    () => getTodayDayIndex(effectiveBook?.profile?.startDate, targets.totalDays),
    [effectiveBook?.profile?.startDate, targets.totalDays],
  );
  const todayDateIso = useMemo(
    () => getTodayIsoInTimezone(reminders.timezone),
    [reminders.timezone],
  );
  const todayTracker: ExtendedDayTrackerEntry = allTrackers[String(todayDayNum)] || {};

  const bookDayMealsResolved = useMemo(() => {
    if (!bookPlanActive) return null;
    const dayOverrides = getOverridesForDay(appMealOverrides, todayDayNum);
    return buildSyncedSnapshotFromBookDay(effectiveBook, todayDayNum, dayOverrides, {
      selectionMode: catalogState.selectionMode,
      activeMealPlanningMode:
        catalogState.activeMealPlanningMode || toActiveMealPlanningMode(catalogState.selectionMode),
    });
  }, [
    bookPlanActive,
    effectiveBook,
    todayDayNum,
    appMealOverrides,
    catalogState.selectionMode,
    catalogState.activeMealPlanningMode,
  ]);

  const overriddenSlots = bookDayMealsResolved?.overriddenSlots || {};

  const snapshot: SyncedCatalogPlanSnapshot = useMemo(() => {
    if (bookDayMealsResolved) {
      return bookDayMealsResolved.snapshot;
    }
    if (catalogState.resolvedPlanSnapshot && Array.isArray(catalogState.resolvedPlanSnapshot.daySlots)) {
      return catalogState.resolvedPlanSnapshot;
    }
    return buildSyncedMealPlanFromCatalog(
      {
        selectionMode: catalogState.selectionMode,
        frequency: catalogState.frequency,
        dinnerPreference: catalogState.dinnerPreference,
        allergies: catalogState.allergies,
        otherAllergyText: catalogState.otherAllergyText,
        intolerances: catalogState.intolerances,
        likedIds: catalogState.likedIds,
        dislikedIds: catalogState.dislikedIds,
        unavailableIds: catalogState.unavailableIds,
        selectedItems: catalogState.selectedItems,
      },
      {
        targetCalories: targets.targetCalories,
        proteinGrams: targets.proteinGrams,
        carbsGrams: targets.carbsGrams,
        fatGrams: targets.fatGrams,
      },
    );
  }, [bookDayMealsResolved, catalogState, targets]);

  const bookWorkoutResolved = useMemo(() => {
    if (!bookPlanActive) return null;
    return buildPrescribedWorkoutFromBookDay(effectiveBook, todayDayNum);
  }, [bookPlanActive, effectiveBook, todayDayNum]);

  const baseWorkout = useMemo(() => {
    if (bookWorkoutResolved) return bookWorkoutResolved;
    const fallback = getPrescribedBaseExercises(
      todayDayNum,
      effectiveBook?.profile?.location,
      effectiveBook?.profile?.goal,
    );
    return {
      ...fallback,
      isFridayHoliday: false,
      isRecovery: false,
      timeRangeText: '',
      safetyNote: '',
      source: 'fallback' as const,
    };
  }, [bookWorkoutResolved, todayDayNum, effectiveBook?.profile?.location, effectiveBook?.profile?.goal]);

  const prevDayTracker = allTrackers[String(Math.max(1, todayDayNum - 1))];
  const missedPrevSession =
    todayDayNum > 1 &&
    (prevDayTracker?.workoutLog?.status === 'skipped' ||
      prevDayTracker?.dailyCheckin?.workoutStatus === 'skipped');

  const adaptedWorkout = useMemo(() => {
    const dc = todayTracker.dailyCheckin;
    return adaptDailyWorkoutForCustomer({
      energyLevel: dc?.energyLevel ?? null,
      fatigueLevel: dc?.fatigueLevel ?? null,
      sorenessLevel: dc?.sorenessLevel ?? null,
      recoveryStatus: dc?.recoveryStatus ?? null,
      sleepHours: dc?.sleepHours ?? (todayTracker.sleepHours || null),
      sleepQuality: dc?.sleepQuality ?? null,
      previousDifficulty: prevDayTracker?.workoutLog?.difficulty ?? null,
      missedPreviousSession: missedPrevSession,
      concerningSymptoms,
      hasMissingCriticalHealthInfo: false,
      baseDurationMin: baseWorkout.baseDurationMin,
      baseExercises: baseWorkout.exercises,
    });
  }, [todayTracker, prevDayTracker, missedPrevSession, concerningSymptoms, baseWorkout]);

  const validation = useMemo(
    () =>
      validateDailyCheckin(
        todayTracker.dailyCheckin || {
          dateIso: todayDateIso,
          mealsChecked: Boolean(todayTracker.breakfast || todayTracker.lunch || todayTracker.dinner),
          waterGlasses: todayTracker.waterGlasses || 0,
          waterLogged: (todayTracker.waterGlasses || 0) > 0,
          workoutStatus: todayTracker.workout ? 'completed' : 'pending',
          energyLevel: null,
          fatigueLevel: null,
          sorenessLevel: null,
          recoveryStatus: null,
          sleepHours: todayTracker.sleepHours || null,
          sleepQuality: null,
          updatedAt: todayTracker.updatedAt || new Date().toISOString(),
        },
      ),
    [todayTracker, todayDateIso],
  );

  const progress = useMemo(
    () =>
      computeCustomerProgressSummary({
        startingWeightKg: Number(book?.profile?.weight) || null,
        targetWeightKg: Number(book?.profile?.targetWeight) || null,
        waterTargetGlasses: targets.waterTargetGlasses,
        plannedDailyKcal: snapshot.dailyTotals.kcal || targets.targetCalories,
        plannedDailyProteinG: snapshot.dailyTotals.proteinG || targets.proteinGrams,
        startDateIso: book?.profile?.startDate,
        allTrackers,
      }),
    [book, targets, snapshot, allTrackers],
  );

  const subscriptionCountdown = useMemo(
    () => computeSubscriptionRemaining(effectiveBook, todayDateIso, isDemoMode),
    [effectiveBook, todayDateIso, isDemoMode],
  );

  const weeklyWeightStatus = useMemo(
    () =>
      computeWeeklyWeightStatus(
        progress.weightHistory,
        todayDateIso,
        customerPrefs,
        Number(effectiveBook?.profile?.weight) || null,
      ),
    [progress.weightHistory, todayDateIso, customerPrefs, effectiveBook?.profile?.weight],
  );

  // Determine next scheduled activity
  const nextActivity = useMemo(() => {
    if (!todayTracker.breakfast) {
      return {
        kind: 'meal' as const,
        labelSo: `Quraac: ${snapshot.pools.breakfast[0]?.title || 'Dooro quraacdaada'}`,
        labelEn: `Breakfast: ${snapshot.pools.breakfast[0]?.title || 'Choose breakfast'}`,
        time: reminders.meals[0]?.time || '07:30',
        tab: 'cuntada' as CustomerNavTab,
      };
    }
    if (!todayTracker.lunch && snapshot.pools.lunch.length > 0) {
      return {
        kind: 'meal' as const,
        labelSo: `Qado: ${snapshot.pools.lunch[0].title}`,
        labelEn: `Lunch: ${snapshot.pools.lunch[0].title}`,
        time: reminders.meals.find((m) => m.slotType === 'lunch')?.time || '13:00',
        tab: 'cuntada' as CustomerNavTab,
      };
    }
    if (!todayTracker.workout && todayTracker.workoutLog?.status !== 'skipped') {
      return {
        kind: 'workout' as const,
        labelSo: `Jimicsi: ${baseWorkout.sessionTitleSo} (${adaptedWorkout.adjustedDurationMin} daq)`,
        labelEn: `Workout: ${baseWorkout.sessionTitleEn} (${adaptedWorkout.adjustedDurationMin} min)`,
        time: reminders.workout.time || '16:30',
        tab: 'jimicsiga' as CustomerNavTab,
      };
    }
    if (!todayTracker.dinner && snapshot.pools.dinner.length > 0) {
      return {
        kind: 'meal' as const,
        labelSo: `Casho: ${snapshot.pools.dinner[0].title}`,
        labelEn: `Dinner: ${snapshot.pools.dinner[0].title}`,
        time: reminders.meals.find((m) => m.slotType === 'dinner')?.time || '19:30',
        tab: 'cuntada' as CustomerNavTab,
      };
    }
    return {
      kind: 'checkin' as const,
      labelSo: 'Buuxi Xogta Maanta & Soo Kabashada',
      labelEn: 'Complete Today’s Recovery Check-In',
      time: '20:30',
      tab: 'maanta' as CustomerNavTab,
    };
  }, [todayTracker, snapshot, reminders, baseWorkout, adaptedWorkout]);

  const weeklyWorkoutFreq = Number(book?.profile?.daysPerWeek) || 4;
  const todayMonIndex = useMemo(() => {
    const parts = todayDateIso.split('-').map(Number);
    const utcDow = new Date(Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1)).getUTCDay();
    return (utcDow + 6) % 7;
  }, [todayDateIso]);
  const isRestDayToday = !isScheduledWorkoutDayForMonIndex(todayMonIndex, weeklyWorkoutFreq);

  const heroContext = useMemo(() => {
    const base = resolveDashboardHeroContext({
      todayDateIso,
      timezone: reminders.timezone,
      customerFullName: book?.profile?.fullName || null,
      planStartDateIso: book?.profile?.startDate || null,
      activePlanTotalDays: book ? targets.totalDays : null,
      dayNumberFallback: todayDayNum,
      mealSnapshot: snapshot,
      todayTracker,
      workoutLocation: book?.profile?.location || null,
      isRestDayToday,
      adaptedWorkout,
      nextActivityKind: nextActivity.kind,
    });
    if (!isDemoMode) return base;
    return {
      ...base,
      secondaryActions: base.secondaryActions.map((act) =>
        act.id === 'pdf_book'
          ? { ...act, labelSo: 'Buugga Demo', labelEn: 'Demo Book' }
          : act,
      ),
    };
  }, [
    isDemoMode,
    todayDateIso,
    reminders.timezone,
    book,
    targets.totalDays,
    todayDayNum,
    snapshot,
    todayTracker,
    isRestDayToday,
    adaptedWorkout,
    nextActivity.kind,
  ]);

  const plannedMealsPerDay = Math.max(
    1,
    snapshot.daySlots.filter((s) => !s.isEmpty).length || snapshot.frequency,
  );

  const weeklyProgress = useMemo(
    () =>
      computeWeeklyProgressSummary({
        todayDateIso,
        timezone: reminders.timezone,
        weekOffset,
        planStartDateIso: book?.profile?.startDate || null,
        weeklyWorkoutFrequency: weeklyWorkoutFreq,
        plannedMealsPerDay,
        waterTargetGlasses: targets.waterTargetGlasses,
        plannedDailyKcal: snapshot.dailyTotals.kcal || targets.targetCalories,
        allTrackers,
      }),
    [
      todayDateIso,
      reminders.timezone,
      weekOffset,
      book?.profile?.startDate,
      weeklyWorkoutFreq,
      plannedMealsPerDay,
      targets.waterTargetGlasses,
      targets.targetCalories,
      snapshot.dailyTotals.kcal,
      allTrackers,
    ],
  );

  // Online / Offline listeners + auto-sync without overwriting newer data
  const runServerSync = useCallback(
    async (trackersMap: Record<string, ExtendedDayTrackerEntry>) => {
      if (isDemoMode || !book?.passInfo?.passCode) return;
      setIsSyncing(true);
      const res = await syncTrackersWithServer(book, trackersMap);
      setAllTrackers(res.merged);
      setHasPendingSync(res.hasPending);
      setIsSyncing(false);
    },
    [book, isDemoMode],
  );

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (!isDemoMode) {
        void runServerSync(loadAllTrackers());
      }
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [runServerSync, isDemoMode]);

  // Reminder evaluation loop (uses configured timezone, 15s polling + visibilitychange, SW notifications + sound)
  useEffect(() => {
    if (isDemoMode) return;
    const checkDue = () => {
      const hhmm = getCurrentHhmmInTimezone(reminders.timezone);
      const sentKeys = loadSentReminderKeys();
      const due = evaluateDueReminders(reminders, {
        dateIso: todayDateIso,
        currentHhmm: hhmm,
        waterDoneMl: (todayTracker.waterGlasses || 0) * 250,
        waterTargetMl: targets.waterTargetMl,
        mealsCompleted: {
          breakfast: Boolean(todayTracker.breakfast),
          lunch: Boolean(todayTracker.lunch),
          dinner: Boolean(todayTracker.dinner),
          snack: Boolean(todayTracker.snacks),
        },
        workoutCompleted: Boolean(todayTracker.workout || todayTracker.workoutLog?.status === 'completed'),
        plannedWorkoutMin: adaptedWorkout.adjustedDurationMin,
        sentKeys,
      });

      if (due.length > 0) {
        const first = due[0];
        markReminderKeySent(first.dedupKey);
        setActiveNotification(first);
        if (reminders.soundEnabled !== false) {
          playAlarmChime();
          triggerAlarmVibration();
        }
        if (reminders.browserNotificationsEnabled) {
          void dispatchSystemNotification({
            title: lang === 'so' ? first.titleSo : first.titleEn,
            body: lang === 'so' ? first.bodySo : first.bodyEn,
            tag: first.dedupKey,
          });
        }
      }
    };

    checkDue();
    const timer = window.setInterval(checkDue, 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkDue();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isDemoMode, reminders, todayDateIso, todayTracker, targets.waterTargetMl, adaptedWorkout.adjustedDurationMin, lang]);

  const snoozeTimerRef = React.useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (snoozeTimerRef.current) window.clearTimeout(snoozeTimerRef.current);
    };
  }, []);

  const handleSnoozeNotification = (notif: DueReminderNotification) => {
    setActiveNotification(null);
    if (snoozeTimerRef.current) window.clearTimeout(snoozeTimerRef.current);
    snoozeTimerRef.current = window.setTimeout(() => {
      setActiveNotification(notif);
      if (reminders.soundEnabled !== false) {
        playAlarmChime();
        triggerAlarmVibration();
      }
      if (reminders.browserNotificationsEnabled) {
        void dispatchSystemNotification({
          title: lang === 'so' ? notif.titleSo : notif.titleEn,
          body: lang === 'so' ? notif.bodySo : notif.bodyEn,
          tag: `${notif.dedupKey}:snooze`,
        });
      }
    }, 5 * 60_000);
  };

  const handleTestAlarm = async (): Promise<{ notifStatus: string; soundPlayed: boolean }> => {
    const nowHhmm = getCurrentHhmmInTimezone(reminders.timezone);
    const sample: DueReminderNotification = {
      dedupKey: `test:${Date.now()}`,
      category: 'water',
      titleSo: 'Tijaabada Alarm-ka FitPlan',
      bodySo: `Xusuusintaadu way shaqeynaysaa! Saacadda hadda (${reminders.timezone}): ${nowHhmm}.`,
      titleEn: 'FitPlan Alarm Test',
      bodyEn: `Your reminders are working! Current time (${reminders.timezone}): ${nowHhmm}.`,
      scheduledTime: nowHhmm,
    };
    setActiveNotification(sample);
    const soundPlayed = reminders.soundEnabled !== false ? playAlarmChime() : false;
    if (reminders.soundEnabled !== false) triggerAlarmVibration();
    const notifStatus = await dispatchSystemNotification({
      title: lang === 'so' ? sample.titleSo : sample.titleEn,
      body: lang === 'so' ? sample.bodySo : sample.bodyEn,
      tag: 'fitplan-alarm-test',
    });
    return { notifStatus, soundPlayed };
  };

  const handleUpdateTodayTracker = (
    updater: (prev: ExtendedDayTrackerEntry) => ExtendedDayTrackerEntry,
  ) => {
    const key = String(todayDayNum);
    const nextMap = {
      ...allTrackers,
      [key]: updater(allTrackers[key] || {}),
    };
    setAllTrackers(nextMap);
    if (isDemoMode) return;
    saveAllTrackers(nextMap);
    setHasPendingSync(Boolean(book?.passInfo?.passCode));
    onTrackersUpdated();
    if (isOnline && book?.passInfo?.passCode) {
      void runServerSync(nextMap);
    }
  };

  const handleQuickWaterAdd = () => {
    const nowIso = new Date().toISOString();
    handleUpdateTodayTracker((prev) => {
      const nextGlasses = Math.min(20, (Number(prev.waterGlasses) || 0) + 1);
      return {
        ...prev,
        dateIso: todayDateIso,
        waterGlasses: nextGlasses,
        dailyCheckin: {
          dateIso: todayDateIso,
          mealsChecked: Boolean(prev.breakfast || prev.lunch || prev.dinner || prev.dailyCheckin?.mealsChecked),
          waterGlasses: nextGlasses,
          waterLogged: true,
          workoutStatus: prev.dailyCheckin?.workoutStatus || (prev.workout ? 'completed' : 'pending'),
          energyLevel: prev.dailyCheckin?.energyLevel ?? null,
          fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
          sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
          recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
          sleepHours: prev.dailyCheckin?.sleepHours ?? (prev.sleepHours || null),
          sleepQuality: prev.dailyCheckin?.sleepQuality ?? null,
          updatedAt: nowIso,
        },
        updatedAt: nowIso,
        pendingSync: true,
      };
    });
  };

  const persistNewCatalog = (nextState: SavedFoodCatalogState) => {
    setCatalogState(nextState);
    if (isDemoMode) return;
    saveCatalogState(nextState);
    onCatalogStateSaved(nextState);
  };

  const handleSelectInitialMode = (mode: ActiveMealPlanningMode) => {
    const legacyMode = toLegacySelectionMode(mode);
    const customItems =
      legacyMode === 'my_food_choice' ? catalogState.customSelectedItems || [] : [];
    const nextSnapshot = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: legacyMode,
        frequency: catalogState.frequency,
        dinnerPreference: catalogState.dinnerPreference,
        allergies: catalogState.allergies,
        otherAllergyText: catalogState.otherAllergyText,
        intolerances: catalogState.intolerances,
        likedIds: catalogState.likedIds,
        dislikedIds: catalogState.dislikedIds,
        unavailableIds: catalogState.unavailableIds,
        selectedItems: customItems,
      },
      {
        targetCalories: targets.targetCalories,
        proteinGrams: targets.proteinGrams,
        carbsGrams: targets.carbsGrams,
        fatGrams: targets.fatGrams,
      },
    );
    if (isDemoMode) {
      setBook((prev) =>
        prev
          ? {
              ...prev,
              profile: { ...prev.profile, activeMealPlanningMode: mode },
            }
          : prev,
      );
    } else {
      saveBookActiveMealMode(mode);
      setBook(loadSavedBook());
    }
    persistNewCatalog({
      ...catalogState,
      selectionMode: legacyMode,
      activeMealPlanningMode: mode,
      modeSelectedByCustomer: true,
      selectedItems: customItems,
      updatedAt: new Date().toISOString(),
      totals: nextSnapshot.dailyTotals,
      resolvedPlanSnapshot: nextSnapshot,
    });
    if (!isDemoMode) {
      void syncMealModeVersionWithServer(book, {
        activeMealPlanningMode: mode,
        snapshot: nextSnapshot,
      });
    }
  };

  const handleConfirmSwitchMode = (targetMode: ActiveMealPlanningMode) => {
    const res = switchMealPlanningModeSafely({
      currentMode:
        catalogState.activeMealPlanningMode || toActiveMealPlanningMode(catalogState.selectionMode),
      targetMode,
      confirmed: true,
      currentPlanVersionNum: catalogState.planVersionNum || 1,
      frequency: catalogState.frequency,
      dinnerPreference: catalogState.dinnerPreference,
      allergies: catalogState.allergies,
      otherAllergyText: catalogState.otherAllergyText,
      intolerances: catalogState.intolerances,
      likedIds: catalogState.likedIds,
      dislikedIds: catalogState.dislikedIds,
      unavailableIds: catalogState.unavailableIds,
      customSelectedItems: catalogState.customSelectedItems || [],
      goalSummary: {
        targetCalories: targets.targetCalories,
        proteinGrams: targets.proteinGrams,
        carbsGrams: targets.carbsGrams,
        fatGrams: targets.fatGrams,
      },
      allTrackers,
      todayDayNum,
    });

    if (!res.ok) return;

    if (isDemoMode) {
      setBook((prev) =>
        prev
          ? {
              ...prev,
              profile: { ...prev.profile, activeMealPlanningMode: res.activeMealPlanningMode },
            }
          : prev,
      );
    } else {
      saveBookActiveMealMode(res.activeMealPlanningMode);
      setBook(loadSavedBook());
    }

    const nextHistory = [
      res.versionRecord,
      ...(Array.isArray(catalogState.modeVersionHistory) ? catalogState.modeVersionHistory : []),
    ].slice(0, 20);

    persistNewCatalog({
      ...catalogState,
      selectionMode: res.selectionMode,
      activeMealPlanningMode: res.activeMealPlanningMode,
      modeSelectedByCustomer: true,
      planVersionNum: res.versionRecord.versionNum,
      modeVersionHistory: nextHistory,
      customSelectedItems: res.preservedCustomSelectedItems,
      selectedItems:
        res.selectionMode === 'my_food_choice' ? res.preservedCustomSelectedItems : [],
      updatedAt: res.versionRecord.switchedAt,
      totals: res.updatedSnapshot.dailyTotals,
      resolvedPlanSnapshot: res.updatedSnapshot,
    });

    if (!isDemoMode) {
      void syncMealModeVersionWithServer(book, {
        activeMealPlanningMode: res.activeMealPlanningMode,
        versionRecord: res.versionRecord,
        snapshot: res.updatedSnapshot,
      });
    }
  };

  const persistAppMealOverrides = (next: AppMealOverridesMap) => {
    setAppMealOverrides(next);
    if (!isDemoMode) {
      saveAppMealOverrides(next);
    }
  };

  const handleResetMealSlotToBook = (slot: ReplaceableMealSlot) => {
    const next = clearAppMealOverrideInMap(appMealOverrides, todayDayNum, slot as BookMealSlotKey);
    persistAppMealOverrides(next);
  };

  const handleApplyMyFoodChoiceReplacement = (res: MyFoodChoiceSlotResultSuccess) => {
    if (bookPlanActive) {
      const nextOverrides = setAppMealOverrideInMap(
        appMealOverrides,
        todayDayNum,
        res.record.slot as BookMealSlotKey,
        res.replacedEntry,
      );
      persistAppMealOverrides(nextOverrides);
    }
    const nextState: SavedFoodCatalogState = {
      ...catalogState,
      selectionMode: 'my_food_choice',
      activeMealPlanningMode: 'my_food_choice',
      modeSelectedByCustomer: true,
      selectedItems: res.updatedSelectedItems,
      customSelectedItems: res.updatedSelectedItems,
      updatedAt: new Date().toISOString(),
      totals: res.updatedSnapshot.dailyTotals,
      resolvedPlanSnapshot: res.updatedSnapshot,
    };
    persistNewCatalog(nextState);
    if (isDemoMode) {
      setRecentReplacements((prev) => [res.record, ...prev].slice(0, 20));
    } else {
      setRecentReplacements(saveMealReplacementRecord(res.record));
    }
  };

  const handleClearMyFoodChoiceSlot = (
    updatedSnapshot: SyncedCatalogPlanSnapshot,
    updatedSelectedItems: SavedFoodCatalogState['selectedItems'],
  ) => {
    if (bookPlanActive) {
      const cleared = updatedSnapshot.daySlots.find(
        (ds, i) => ds.isEmpty && !snapshot.daySlots[i]?.isEmpty,
      );
      if (cleared) {
        const nextOverrides = setAppMealOverrideInMap(
          appMealOverrides,
          todayDayNum,
          cleared.slotType as BookMealSlotKey,
          null,
        );
        persistAppMealOverrides(nextOverrides);
      }
    }
    const nextState: SavedFoodCatalogState = {
      ...catalogState,
      selectionMode: 'my_food_choice',
      activeMealPlanningMode: 'my_food_choice',
      modeSelectedByCustomer: true,
      selectedItems: updatedSelectedItems,
      customSelectedItems: updatedSelectedItems,
      updatedAt: new Date().toISOString(),
      totals: updatedSnapshot.dailyTotals,
      resolvedPlanSnapshot: updatedSnapshot,
    };
    persistNewCatalog(nextState);
  };

  const handleApplyAutomaticFeedbackReplacement = (
    res: AutomaticFeedbackReplacementSuccess,
  ) => {
    if (bookPlanActive) {
      const nextOverrides = setAppMealOverrideInMap(
        appMealOverrides,
        todayDayNum,
        res.record.slot as BookMealSlotKey,
        res.replacedEntry,
      );
      persistAppMealOverrides(nextOverrides);
    }
    const nextState: SavedFoodCatalogState = {
      ...catalogState,
      selectionMode: 'automatic',
      activeMealPlanningMode: 'automatic_meal_plan',
      modeSelectedByCustomer: true,
      likedIds: res.updatedLikedIds,
      dislikedIds: res.updatedDislikedIds,
      unavailableIds: res.updatedUnavailableIds,
      updatedAt: new Date().toISOString(),
      totals: res.updatedSnapshot.dailyTotals,
      resolvedPlanSnapshot: res.updatedSnapshot,
    };
    persistNewCatalog(nextState);
    if (isDemoMode) {
      setRecentReplacements((prev) => [res.record, ...prev].slice(0, 20));
    } else {
      setRecentReplacements(saveMealReplacementRecord(res.record));
    }
  };

  const handleToggleMealEaten = (
    slot: ReplaceableMealSlot,
    entry: SyncedMealEntry,
    eaten: boolean,
  ) => {
    const consumedRecord = calculateConsumedMealFromPlanned(
      entry,
      slot,
      eaten ? entry.totalGrams : 0,
    );
    const slotBoolKey = slot === 'snack' ? 'snacks' : slot;
    const nowIso = new Date().toISOString();
    handleUpdateTodayTracker((prev) => ({
      ...prev,
      [slotBoolKey]: eaten,
      consumedMeals: {
        ...(prev.consumedMeals || {}),
        [slot]: consumedRecord,
      },
      dailyCheckin: {
        dateIso: todayDateIso,
        mealsChecked: true,
        waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
        waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
        workoutStatus: prev.dailyCheckin?.workoutStatus || (prev.workout ? 'completed' : 'pending'),
        energyLevel: prev.dailyCheckin?.energyLevel ?? null,
        fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
        sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
        recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
        sleepHours: prev.dailyCheckin?.sleepHours ?? (prev.sleepHours || null),
        sleepQuality: prev.dailyCheckin?.sleepQuality ?? null,
        weightKg: prev.dailyCheckin?.weightKg ?? null,
        note: prev.dailyCheckin?.note ?? '',
        updatedAt: nowIso,
      },
      dateIso: todayDateIso,
      updatedAt: nowIso,
      pendingSync: true,
    }));
  };

  const handleChangeFrequency = (freq: EatingFrequency) => {
    const effectiveSelectedItems =
      catalogState.selectionMode === 'my_food_choice'
        ? catalogState.customSelectedItems || catalogState.selectedItems || []
        : [];
    const nextSnapshot = buildSyncedMealPlanFromCatalog(
      {
        selectionMode: catalogState.selectionMode,
        frequency: freq,
        dinnerPreference: catalogState.dinnerPreference,
        allergies: catalogState.allergies,
        otherAllergyText: catalogState.otherAllergyText,
        intolerances: catalogState.intolerances,
        likedIds: catalogState.likedIds,
        dislikedIds: catalogState.dislikedIds,
        unavailableIds: catalogState.unavailableIds,
        selectedItems: effectiveSelectedItems,
      },
      {
        targetCalories: targets.targetCalories,
        proteinGrams: targets.proteinGrams,
        carbsGrams: targets.carbsGrams,
        fatGrams: targets.fatGrams,
      },
    );
    persistNewCatalog({
      ...catalogState,
      frequency: freq,
      updatedAt: new Date().toISOString(),
      totals: nextSnapshot.dailyTotals,
      resolvedPlanSnapshot: nextSnapshot,
    });
  };

  const handleNavigate = (tab: CustomerNavTab, sectionId?: string) => {
    setActiveTab(tab);
    setFocusSectionId(sectionId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChangeLang = (next: AppLanguage) => {
    setLang(next);
    setCustomerPrefs((p) => ({ ...p, language: next }));
    if (!isDemoMode) saveLanguagePreference(next);
  };

  const handleChangeTheme = (next: AppThemeMode) => {
    setTheme(next);
    setCustomerPrefs((p) => ({ ...p, theme: next }));
    saveThemePreference(next);
  };

  const handleChangeTrainerGender = (next: TrainerGenderMode) => {
    setTrainerGender(next);
    setCustomerPrefs((p) => ({ ...p, trainerGender: next }));
    saveTrainerGenderPreference(next);
  };

  const handleToggleWeeklyWeightReminder = (enabled: boolean) => {
    const updated = saveCustomerPrefs({ weeklyWeightReminderEnabled: enabled });
    setCustomerPrefs(updated);
  };

  const handleSaveWeeklyWeight = (weightKg: number) => {
    const clean = Math.round(weightKg * 10) / 10;
    if (!Number.isFinite(clean) || clean < 25 || clean > 260) return;
    const nowIso = new Date().toISOString();
    handleUpdateTodayTracker((prev) => ({
      ...prev,
      dateIso: todayDateIso,
      dailyCheckin: {
        dateIso: todayDateIso,
        mealsChecked: Boolean(prev.breakfast || prev.lunch || prev.dinner || prev.dailyCheckin?.mealsChecked),
        waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
        waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
        workoutStatus: prev.dailyCheckin?.workoutStatus || (prev.workout ? 'completed' : 'pending'),
        energyLevel: prev.dailyCheckin?.energyLevel ?? null,
        fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
        sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
        recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
        sleepHours: prev.dailyCheckin?.sleepHours ?? (prev.sleepHours || null),
        sleepQuality: prev.dailyCheckin?.sleepQuality ?? null,
        weightKg: clean,
        note: prev.dailyCheckin?.note ?? '',
        updatedAt: nowIso,
      },
      updatedAt: nowIso,
      pendingSync: true,
    }));
    const updated = isDemoMode
      ? { ...customerPrefs, lastWeeklyWeightDateIso: todayDateIso, weeklyWeightDismissedDateIso: undefined }
      : saveCustomerPrefs({
          lastWeeklyWeightDateIso: todayDateIso,
          weeklyWeightDismissedDateIso: undefined,
        });
    setCustomerPrefs(updated);
  };

  const handleDismissWeeklyWeightToday = () => {
    const updated = isDemoMode
      ? { ...customerPrefs, weeklyWeightDismissedDateIso: todayDateIso }
      : saveCustomerPrefs({ weeklyWeightDismissedDateIso: todayDateIso });
    setCustomerPrefs(updated);
  };

  const handleChangeReminders = (next: CustomerReminderSettings) => {
    const prefixesToReset: string[] = [];
    if (!isDemoMode) {
      if (next.timezone !== reminders.timezone) {
        prefixesToReset.push(`${todayDateIso}:`);
      } else {
        for (const m of next.meals) {
          const prev = reminders.meals.find((p) => p.id === m.id);
          if (prev && (prev.time !== m.time || (!prev.enabled && m.enabled))) {
            prefixesToReset.push(`${todayDateIso}:${m.id}`);
          }
        }
        if (
          next.workout.time !== reminders.workout.time ||
          next.workout.leadMinutes !== reminders.workout.leadMinutes ||
          (!reminders.workout.enabled && next.workout.enabled)
        ) {
          prefixesToReset.push(`${todayDateIso}:workout_`);
        }
        if (
          next.water.intervalMinutes !== reminders.water.intervalMinutes ||
          next.water.startTime !== reminders.water.startTime ||
          next.water.endTime !== reminders.water.endTime ||
          (!reminders.water.enabled && next.water.enabled)
        ) {
          prefixesToReset.push(`${todayDateIso}:water_`);
        }
      }
      if (prefixesToReset.length > 0) {
        clearSentReminderKeysByPrefix(prefixesToReset);
      }
      saveReminderSettings(next);
    }
    setReminders(next);
  };

  const so = lang === 'so';
  const customerDisplayName =
    effectiveBook?.profile?.fullName?.trim() || (so ? 'Macmiilka FitPlan' : 'FitPlan Member');
  const subscriptionLabel = isDemoMode
    ? so
      ? 'Xubin Demo (Tusaale)'
      : 'Demo Member'
    : book?.passInfo?.passCode
      ? so
        ? `Xubin Firfircoon · ${book.selectedPlan || '3m'}`
        : `Active Plan · ${book.selectedPlan || '3m'}`
      : so
        ? 'Xisaab Aan La Xirin'
        : 'Unlinked Account';

  return (
    <div className="min-h-screen bg-[#E9EFEA] dark:bg-[#070F0C] flex justify-center transition-colors">
      <div className="w-full max-w-[430px] min-h-screen bg-[#F8FAF8] dark:bg-[#0B1511] text-[#202A25] dark:text-[#ECF4EF] flex flex-col relative shadow-[0_20px_60px_-15px_rgba(18,61,43,0.22)] dark:shadow-none border-x border-[#DCE5DF]/80 dark:border-[#1E332A] transition-colors">
        {/* Demo Mode Top Bar with Back to Home & Demo Book shortcut */}
        {isDemoMode && (
          <div className="bg-[#0E3122] text-white border-b border-[#E8B86D]/30">
            <div className="px-3 min-h-[42px] py-1.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => (onBackToHome ? onBackToHome() : onOpenClassicView('home'))}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{so ? 'Bogga Hore' : 'Home'}</span>
              </button>
              <span className="px-2 py-0.5 rounded bg-[#E8B86D]/20 text-[#E8B86D] font-extrabold uppercase tracking-wider text-[10px]">
                DEMO
              </span>
              <button
                type="button"
                onClick={() => onOpenClassicView('book')}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#16A36A] hover:bg-[#128A59] text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{so ? 'Buugga Demo' : 'Demo Book'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Mobile App Top Header (Always Active) */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0E1C16]/95 backdrop-blur-md border-b border-[#E4EAE6] dark:border-[#1E332A]">
          <div className="px-3.5 h-14 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleNavigate('hoyga')}
              className="flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <span className="w-8 h-8 rounded-xl bg-[#123D2B] text-[#E8B86D] font-extrabold text-sm flex items-center justify-center shadow-xs">
                FP
              </span>
              <div className="text-left leading-tight">
                <div className="text-[15px] font-extrabold tracking-tight text-[#123D2B] dark:text-[#ECF4EF]">
                  FitPlan
                </div>
                <div className="text-[10px] font-medium text-[#5C6B63] dark:text-[#98B2A6]">
                  Somalia
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleNavigate('maanta')}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition ${
                  activeTab === 'maanta'
                    ? 'bg-[#123D2B] border-[#123D2B] text-white'
                    : 'bg-[#F5F4EF] dark:bg-[#172720] border-[#E4EAE6] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] hover:border-[#16A36A]'
                }`}
              >
                <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{so ? 'Maanta' : 'Check-In'}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenClassicView(isDemoMode ? 'book' : 'pdf')}
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition"
              >
                {isDemoMode ? <BookOpen className="w-3.5 h-3.5" /> : <FileDown className="w-3.5 h-3.5" />}
                <span>{isDemoMode ? (so ? 'Buugga' : 'Book') : 'PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate(activeTab === 'settings' ? 'hoyga' : 'settings')}
                aria-label={so ? 'Dejinta (Settings)' : 'Settings'}
                title={so ? 'Dejinta (Settings)' : 'Settings'}
                className={`min-h-[36px] min-w-[36px] rounded-xl border inline-flex items-center justify-center transition ${
                  activeTab === 'settings'
                    ? 'bg-[#123D2B] border-[#123D2B] text-[#E8B86D]'
                    : 'bg-[#F5F4EF] dark:bg-[#172720] border-[#E4EAE6] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] hover:border-[#16A36A]'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* In-App Due Reminder Banner (Deduplicated per day, with 5m Snooze) */}
        {activeNotification && (
          <div className="bg-[#123D2B] text-white border-b-2 border-[#E8B86D]">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs min-w-0">
                <Bell className="w-4 h-4 text-[#E8B86D] shrink-0" />
                <div className="min-w-0">
                  <strong className="mr-1">
                    {so ? activeNotification.titleSo : activeNotification.titleEn}:
                  </strong>
                  <span className="text-[#DCE8E1]">
                    {so ? activeNotification.bodySo : activeNotification.bodyEn}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSnoozeNotification(activeNotification)}
                  className="min-h-[32px] px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold whitespace-nowrap"
                >
                  {so ? '5 daq' : '5m'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNotification(null)}
                  aria-label={so ? 'Xir xusuusinta' : 'Dismiss reminder'}
                  className="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Main Content Workspace */}
        <main className="flex-1 min-w-0 w-full px-3.5 pt-4 pb-24">
          {activeTab === 'hoyga' && (
            <DashboardView
              lang={lang}
              book={effectiveBook}
              customerName={customerDisplayName}
              subscriptionLabel={subscriptionLabel}
              subscriptionActive={Boolean(isDemoMode || book?.passInfo?.passCode)}
              todayDayNum={todayDayNum}
              todayDateIso={todayDateIso}
              todayTracker={todayTracker}
              snapshot={snapshot}
              targets={targets}
              hero={heroContext}
              weeklyProgress={weeklyProgress}
              onChangeWeekOffset={setWeekOffset}
              adaptedWorkout={adaptedWorkout}
              workoutTitleSo={baseWorkout.sessionTitleSo}
              workoutTitleEn={baseWorkout.sessionTitleEn}
              workoutLocation={effectiveBook?.profile?.location || null}
              trainerGender={trainerGender}
              weeklyWeightStatus={weeklyWeightStatus}
              targetWeightKg={Number(effectiveBook?.profile?.targetWeight) || null}
              onSaveWeeklyWeight={handleSaveWeeklyWeight}
              onDismissWeeklyWeight={handleDismissWeeklyWeightToday}
              validation={validation}
              progress={progress}
              nextActivity={nextActivity}
              onNavigate={handleNavigate}
              onOpenMealSlot={(slot) => {
                setFocusedMealSlot(slot);
                handleNavigate('cuntada');
              }}
              onQuickWaterAdd={handleQuickWaterAdd}
              onOpenSupport={() => handleNavigate('profile', 'support-section')}
              onOpenClassicOnboarding={() => onOpenClassicView('onboarding')}
              onExportPdf={() => onOpenClassicView(isDemoMode ? 'book' : 'pdf')}
              onOpenGoogleSleep={
                onOpenGoogleSleep
                  ? () =>
                      onOpenGoogleSleep({
                        startIsoDate: effectiveBook?.profile?.startDate || undefined,
                        endIsoDate: todayDateIso,
                      })
                  : undefined
              }
              googleSleepConnected={googleSleepConnected}
              googleSleepEmail={googleSleepEmail}
            />
          )}

          {activeTab === 'maanta' && (
            <TodayCheckinView
              lang={lang}
              todayDayNum={todayDayNum}
              todayDateIso={todayDateIso}
              todayTracker={todayTracker}
              snapshot={snapshot}
              waterTargetGlasses={targets.waterTargetGlasses}
              waterTargetMl={targets.waterTargetMl}
              validation={validation}
              focusSectionId={focusSectionId}
              onUpdateTracker={handleUpdateTodayTracker}
              onOpenMealReplacement={(slot) => {
                setPendingSwapSlot(slot);
                setFocusedMealSlot(slot);
                handleNavigate('cuntada');
              }}
              onOpenSupport={() => handleNavigate('profile', 'support-section')}
              onOpenGoogleSleep={
                onOpenGoogleSleep
                  ? () =>
                      onOpenGoogleSleep({
                        startIsoDate: effectiveBook?.profile?.startDate || undefined,
                        endIsoDate: todayDateIso,
                      })
                  : undefined
              }
              googleSleepConnected={googleSleepConnected}
              googleSleepEmail={googleSleepEmail}
            />
          )}

          {activeTab === 'cuntada' && (
            <SmartMealPlanView
              lang={lang}
              todayDateIso={todayDateIso}
              todayTracker={todayTracker}
              catalogState={catalogState}
              snapshot={snapshot}
              recentReplacements={recentReplacements}
              initialSwapSlot={pendingSwapSlot}
              initialActiveMealSlot={focusedMealSlot}
              onClearInitialSwapSlot={() => setPendingSwapSlot(null)}
              onSelectInitialMode={handleSelectInitialMode}
              onConfirmSwitchMode={handleConfirmSwitchMode}
              onApplyMyFoodChoiceReplacement={handleApplyMyFoodChoiceReplacement}
              onClearMyFoodChoiceSlot={handleClearMyFoodChoiceSlot}
              onApplyAutomaticFeedbackReplacement={handleApplyAutomaticFeedbackReplacement}
              onToggleMealEaten={handleToggleMealEaten}
              onChangeFrequency={handleChangeFrequency}
              onOpenFullCatalogPrefs={() => {
                if (isDemoMode) {
                  return;
                }
                onOpenFoodCatalogModal({
                  targetCalories: targets.targetCalories,
                  proteinGrams: targets.proteinGrams,
                  carbsGrams: targets.carbsGrams,
                  fatGrams: targets.fatGrams,
                });
              }}
              onExportPdf={() => onOpenClassicView(isDemoMode ? 'book' : 'pdf')}
              onOpenClassicBook={() => onOpenClassicView('book')}
              bookPlanActive={bookPlanActive}
              overriddenSlots={overriddenSlots}
              onResetSlotToBook={handleResetMealSlotToBook}
              userGoal={String(effectiveBook?.profile?.goal || 'fitness')}
              isPregnant={
                effectiveBook?.profile?.gender === 'dumar' &&
                effectiveBook?.profile?.femaleStatus === 'pregnant'
              }
              isBreastfeeding={
                effectiveBook?.profile?.gender === 'dumar' &&
                effectiveBook?.profile?.femaleStatus === 'breastfeeding'
              }
              waterTargetGlasses={targets.waterTargetGlasses}
              waterTargetMl={targets.waterTargetMl}
              onUpdateWaterGlasses={(nextGlasses) =>
                handleUpdateTodayTracker((prev) => ({
                  ...prev,
                  waterGlasses: nextGlasses,
                  dailyCheckin: {
                    ...(prev.dailyCheckin || {
                      dateIso: todayDateIso,
                      mealsChecked: Boolean(prev.breakfast || prev.lunch || prev.dinner),
                      waterGlasses: nextGlasses,
                      waterLogged: true,
                      workoutStatus: prev.workout ? 'completed' : 'pending',
                      energyLevel: null,
                      fatigueLevel: null,
                      sorenessLevel: null,
                      recoveryStatus: null,
                      sleepHours: prev.sleepHours || null,
                      sleepQuality: null,
                      weightKg: null,
                      note: '',
                      updatedAt: new Date().toISOString(),
                    }),
                    waterGlasses: nextGlasses,
                    waterLogged: true,
                    updatedAt: new Date().toISOString(),
                  },
                }))
              }
            />
          )}

          {activeTab === 'jimicsiga' && (
            <SmartWorkoutView
              lang={lang}
              todayDayNum={todayDayNum}
              todayDateIso={todayDateIso}
              workoutLocation={effectiveBook?.profile?.location || null}
              trainerGender={trainerGender}
              onChangeTrainerGender={handleChangeTrainerGender}
              sessionTitleSo={baseWorkout.sessionTitleSo}
              sessionTitleEn={baseWorkout.sessionTitleEn}
              todayTracker={todayTracker}
              adaptedWorkout={adaptedWorkout}
              concerningSymptoms={concerningSymptoms}
              onToggleConcerningSymptoms={setConcerningSymptoms}
              onUpdateTracker={handleUpdateTodayTracker}
              isFromBook={baseWorkout.source === 'book'}
              bookTimeRange={baseWorkout.timeRangeText}
              bookSafetyNote={baseWorkout.safetyNote}
              onOpen3DViewer={(exerciseIdx = 0) => {
                onOpen3DModal({
                  dayNum: todayDayNum,
                  sessionName: so ? baseWorkout.sessionTitleSo : baseWorkout.sessionTitleEn,
                  gender: trainerGender,
                  activeIndex: exerciseIdx,
                  exercises: adaptedWorkout.exercises.map((ex, idx) => ({
                    index: idx,
                    title: ex.name,
                    reps: `${ex.sets} sets × ${ex.reps}`,
                    setsReps: `${ex.sets} × ${ex.reps}`,
                    restPeriod: `${ex.restSec}s`,
                    cue: so
                      ? 'Si tartiib ah u samee adigoo neefsashadaada xakameynaya.'
                      : 'Perform with controlled form and steady breathing.',
                    instruction: so
                      ? `${ex.name}: Samee ${ex.sets} wareeg oo min ${ex.reps} ah, u naso ${ex.restSec} ilbiriqsi.`
                      : `${ex.name}: Complete ${ex.sets} sets of ${ex.reps}, resting ${ex.restSec}s between sets.`,
                    steps: [
                      so ? 'Isu diyaari booska saxda ah ee jirka.' : 'Set your starting posture safely.',
                      so ? `Samee ${ex.reps} si deggan oo aan degdeg lahayn.` : `Perform ${ex.reps} with smooth control.`,
                      so ? `Naso ${ex.restSec} ilbiriqsi ka hor wareegga xiga.` : `Rest ${ex.restSec}s before the next set.`,
                    ],
                    muscles: ['core', 'legs'],
                    focusAreas: [so ? baseWorkout.sessionTitleSo : baseWorkout.sessionTitleEn],
                    defaultSec: Math.max(30, ex.restSec),
                    poseKey: (ex.poseKey || 'squat') as ExercisePoseKey,
                  })),
                  exerciseDone: todayTracker.exerciseDone || {},
                  workoutDone: Boolean(todayTracker.workout),
                });
              }}
            />
          )}

          {activeTab === 'horumarkayga' && (
            <ProgressHistoryView
              lang={lang}
              progress={progress}
              weeklyProgress={weeklyProgress}
              onChangeWeekOffset={setWeekOffset}
              onNavigate={handleNavigate}
              waterTargetGlasses={targets.waterTargetGlasses}
              onOpenGoogleSleep={
                onOpenGoogleSleep
                  ? () =>
                      onOpenGoogleSleep({
                        startIsoDate: effectiveBook?.profile?.startDate || undefined,
                        endIsoDate: todayDateIso,
                      })
                  : undefined
              }
              googleSleepConnected={googleSleepConnected}
              googleSleepEmail={googleSleepEmail}
            />
          )}

          {(activeTab === 'profile' || activeTab === 'settings') && (
            <ProfileRemindersView
              lang={lang}
              onChangeLang={handleChangeLang}
              theme={theme}
              onChangeTheme={handleChangeTheme}
              trainerGender={trainerGender}
              onChangeTrainerGender={handleChangeTrainerGender}
              initialSection={activeTab === 'settings' ? 'settings' : 'profile'}
              subscriptionCountdown={subscriptionCountdown}
              weeklyWeightStatus={weeklyWeightStatus}
              weeklyWeightReminderEnabled={customerPrefs.weeklyWeightReminderEnabled}
              onToggleWeeklyWeightReminder={handleToggleWeeklyWeightReminder}
              onSaveWeeklyWeight={handleSaveWeeklyWeight}
              targetWeightKg={Number(effectiveBook?.profile?.targetWeight) || null}
              book={effectiveBook}
              supportConfig={supportConfig}
              reminders={reminders}
              onChangeReminders={handleChangeReminders}
              isOnline={isOnline}
              hasPendingSync={hasPendingSync}
              isSyncing={isSyncing}
              onSyncNow={() => void runServerSync(allTrackers)}
              onOpenClassicHome={() => onOpenClassicView('home')}
              onOpenClassicOnboarding={() => onOpenClassicView('onboarding')}
              onOpenClassicBook={() => onOpenClassicView('book')}
              onOpenQrCheckin={() =>
                onOpenQrCheckin(book?.passInfo?.passCode, book?.passInfo?.passToken)
              }
              onOpenAdmin={onOpenAdmin}
              onTestAlarm={handleTestAlarm}
              onOpenGoogleSleep={
                onOpenGoogleSleep
                  ? () =>
                      onOpenGoogleSleep({
                        startIsoDate: effectiveBook?.profile?.startDate || undefined,
                        endIsoDate: todayDateIso,
                      })
                  : undefined
              }
              googleSleepConnected={googleSleepConnected}
              googleSleepEmail={googleSleepEmail}
              focusSectionId={focusSectionId}
            />
          )}
        </main>

        {/* Mobile Bottom Navigation Bar — Always Active (5 Primary Tabs) */}
        <nav
          aria-label="Mobile Navigation"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 bg-white/95 dark:bg-[#0E1C16]/95 backdrop-blur-md border-t border-x border-[#E4EAE6] dark:border-[#1E332A] shadow-[0_-4px_20px_rgba(18,61,43,0.08)] dark:shadow-none"
        >
          <div className="grid grid-cols-5 h-[62px]">
            {PRIMARY_NAV_ITEMS.map(({ id, shortSo, labelEn, Icon }) => {
              const active = activeTab === id || (id === 'profile' && activeTab === 'settings');
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNavigate(id)}
                  className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition relative ${
                    active
                      ? 'text-[#123D2B] dark:text-[#ECF4EF] font-extrabold'
                      : 'text-[#5C6B63] dark:text-[#8CA89C] font-medium'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-b-full bg-[#16A36A]"
                    />
                  )}
                  <Icon className={`w-5 h-5 ${active ? 'text-[#16A36A] dark:text-[#22C583]' : ''}`} />
                  <span className="text-[10px] leading-none truncate max-w-[74px]">
                    {so ? shortSo : labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
