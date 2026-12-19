import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarCheck,
  Dumbbell,
  FileDown,
  Home,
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
  deriveNutritionTargetsFromBook,
  getPrescribedBaseExercises,
  getTodayDayIndex,
  loadAllTrackers,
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
  saveLanguagePreference,
  saveMealReplacementRecord,
  saveReminderSettings,
  syncMealModeVersionWithServer,
  syncTrackersWithServer,
  type AppLanguage,
  type CustomerNavTab,
  type PublicSupportConfig,
  type SavedUnlockedBook,
} from '../../lib/customerStore';
import type { SavedFoodCatalogState } from '../SomaliFoodCatalogModal';
import type { ExercisePoseKey, Workout3DModalPayload } from '../workout3d/types';
import { DashboardView } from './DashboardView';
import { TodayCheckinView } from './TodayCheckinView';
import { SmartMealPlanView } from './SmartMealPlanView';
import { SmartWorkoutView } from './SmartWorkoutView';
import { ProgressHistoryView } from './ProgressHistoryView';
import { ProfileRemindersView } from './ProfileRemindersView';

interface CustomerAppShellProps {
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
  onOpenAdmin: () => void;
}

const NAV_ITEMS: Array<{
  id: CustomerNavTab;
  labelSo: string;
  labelEn: string;
  shortSo: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'hoyga', labelSo: 'Hoyga', labelEn: 'Home', shortSo: 'Hoyga', Icon: Home },
  { id: 'maanta', labelSo: 'Maanta', labelEn: 'Today', shortSo: 'Maanta', Icon: CalendarCheck },
  { id: 'cuntada', labelSo: 'Cuntada', labelEn: 'Meals', shortSo: 'Cuntada', Icon: Utensils },
  { id: 'jimicsiga', labelSo: 'Jimicsiga', labelEn: 'Workout', shortSo: 'Jimicsi', Icon: Dumbbell },
  { id: 'horumarkayga', labelSo: 'Horumarkayga', labelEn: 'Progress', shortSo: 'Horumar', Icon: TrendingUp },
  { id: 'profile', labelSo: 'Profile', labelEn: 'Profile', shortSo: 'Profile', Icon: User },
];

export function CustomerAppShell({
  externalCatalogRevision,
  onCatalogStateSaved,
  onTrackersUpdated,
  onOpenFoodCatalogModal,
  onOpen3DModal,
  onOpenClassicView,
  onOpenQrCheckin,
  onOpenAdmin,
}: CustomerAppShellProps) {
  const [activeTab, setActiveTab] = useState<CustomerNavTab>('hoyga');
  const [focusSectionId, setFocusSectionId] = useState<string | undefined>(undefined);
  const [pendingSwapSlot, setPendingSwapSlot] = useState<ReplaceableMealSlot | null>(null);
  const [lang, setLang] = useState<AppLanguage>(() => loadLanguagePreference());
  const [book, setBook] = useState<SavedUnlockedBook | null>(() => loadSavedBook());
  const [allTrackers, setAllTrackers] = useState<Record<string, ExtendedDayTrackerEntry>>(() => loadAllTrackers());
  const [catalogState, setCatalogState] = useState<SavedFoodCatalogState>(() =>
    loadOrBuildCatalogState(loadSavedBook()),
  );
  const [recentReplacements, setRecentReplacements] = useState<MealReplacementRecord[]>(() =>
    loadMealReplacements(),
  );
  const [reminders, setReminders] = useState<CustomerReminderSettings>(() =>
    loadReminderSettings(loadOrBuildCatalogState(loadSavedBook()).resolvedPlanSnapshot),
  );
  const [supportConfig, setSupportConfig] = useState<PublicSupportConfig | null>(null);
  const [concerningSymptoms, setConcerningSymptoms] = useState(false);
  const [activeNotification, setActiveNotification] = useState<DueReminderNotification | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [hasPendingSync, setHasPendingSync] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Refresh catalog state when external SomaliFoodCatalogModal saves
  useEffect(() => {
    const freshBook = loadSavedBook();
    setBook(freshBook);
    setCatalogState(loadOrBuildCatalogState(freshBook));
    setAllTrackers(loadAllTrackers());
  }, [externalCatalogRevision]);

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

  const targets = useMemo(() => deriveNutritionTargetsFromBook(book), [book]);
  const todayDayNum = useMemo(
    () => getTodayDayIndex(book?.profile?.startDate, targets.totalDays),
    [book?.profile?.startDate, targets.totalDays],
  );
  const todayDateIso = useMemo(
    () => getTodayIsoInTimezone(reminders.timezone),
    [reminders.timezone],
  );
  const todayTracker: ExtendedDayTrackerEntry = allTrackers[String(todayDayNum)] || {};

  const snapshot: SyncedCatalogPlanSnapshot = useMemo(() => {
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
  }, [catalogState, targets]);

  const baseWorkout = useMemo(
    () => getPrescribedBaseExercises(todayDayNum, book?.profile?.location, book?.profile?.goal),
    [todayDayNum, book?.profile?.location, book?.profile?.goal],
  );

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

  const heroContext = useMemo(
    () =>
      resolveDashboardHeroContext({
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
      }),
    [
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
    ],
  );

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
      if (!book?.passInfo?.passCode) return;
      setIsSyncing(true);
      const res = await syncTrackersWithServer(book, trackersMap);
      setAllTrackers(res.merged);
      setHasPendingSync(res.hasPending);
      setIsSyncing(false);
    },
    [book],
  );

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void runServerSync(loadAllTrackers());
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [runServerSync]);

  // Reminder evaluation loop (deduplicated per date + reminder id across page reloads)
  useEffect(() => {
    const checkDue = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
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
        if (
          reminders.browserNotificationsEnabled &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(lang === 'so' ? first.titleSo : first.titleEn, {
              body: lang === 'so' ? first.bodySo : first.bodyEn,
            });
          } catch {
            // fallback already shown in-app
          }
        }
      }
    };

    checkDue();
    const timer = window.setInterval(checkDue, 60_000);
    return () => window.clearInterval(timer);
  }, [reminders, todayDateIso, todayTracker, targets.waterTargetMl, adaptedWorkout.adjustedDurationMin, lang]);

  const handleUpdateTodayTracker = (
    updater: (prev: ExtendedDayTrackerEntry) => ExtendedDayTrackerEntry,
  ) => {
    const key = String(todayDayNum);
    const nextMap = {
      ...allTrackers,
      [key]: updater(allTrackers[key] || {}),
    };
    setAllTrackers(nextMap);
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
    saveBookActiveMealMode(mode);
    setBook(loadSavedBook());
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
    void syncMealModeVersionWithServer(book, {
      activeMealPlanningMode: mode,
      snapshot: nextSnapshot,
    });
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

    saveBookActiveMealMode(res.activeMealPlanningMode);
    setBook(loadSavedBook());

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

    void syncMealModeVersionWithServer(book, {
      activeMealPlanningMode: res.activeMealPlanningMode,
      versionRecord: res.versionRecord,
      snapshot: res.updatedSnapshot,
    });
  };

  const handleApplyMyFoodChoiceReplacement = (res: MyFoodChoiceSlotResultSuccess) => {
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
    setRecentReplacements(saveMealReplacementRecord(res.record));
  };

  const handleClearMyFoodChoiceSlot = (
    updatedSnapshot: SyncedCatalogPlanSnapshot,
    updatedSelectedItems: SavedFoodCatalogState['selectedItems'],
  ) => {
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
    setRecentReplacements(saveMealReplacementRecord(res.record));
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
    saveLanguagePreference(next);
  };

  const handleChangeReminders = (next: CustomerReminderSettings) => {
    setReminders(next);
    saveReminderSettings(next);
  };

  const so = lang === 'so';

  return (
    <div className="min-h-screen bg-[#F7F8F5] text-[#0F2438] flex flex-col">
      {/* Top Bar (3-zone contract on desktop, compact 52px on mobile) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Clean single-line brand mark */}
          <button
            type="button"
            onClick={() => handleNavigate('hoyga')}
            className="text-lg font-extrabold tracking-tight text-[#0F2438] whitespace-nowrap shrink-0"
          >
            FitPlan
          </button>

          {/* Zone 2: Clean single-line navigation links (desktop) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-6 text-sm font-semibold text-[#475569]"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition border-b-2 ${
                    active
                      ? 'text-[#0F2438] border-[#0F9D6E] font-bold'
                      : 'border-transparent hover:text-[#0F2438]'
                  }`}
                >
                  {so ? item.labelSo : item.labelEn}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <button
            type="button"
            onClick={() => onOpenClassicView('pdf')}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
          >
            <FileDown className="w-4 h-4" />
            <span>{so ? 'Buugga PDF' : 'Offline PDF'}</span>
          </button>
        </div>
      </header>

      {/* In-App Due Reminder Banner (Deduplicated per day) */}
      {activeNotification && (
        <div className="bg-[#0F2438] text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm min-w-0">
              <Bell className="w-4 h-4 text-[#10B981] shrink-0" />
              <div className="truncate">
                <strong className="mr-1.5">
                  {so ? activeNotification.titleSo : activeNotification.titleEn}:
                </strong>
                <span className="text-slate-200">
                  {so ? activeNotification.bodySo : activeNotification.bodyEn}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveNotification(null)}
              aria-label={so ? 'Xir xusuusinta' : 'Dismiss reminder'}
              className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area (padded for fixed mobile bottom tab bar) */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 lg:pb-12">
        {activeTab === 'hoyga' && (
          <DashboardView
            lang={lang}
            book={book}
            todayDayNum={todayDayNum}
            todayDateIso={todayDateIso}
            todayTracker={todayTracker}
            snapshot={snapshot}
            targets={targets}
            hero={heroContext}
            weeklyProgress={weeklyProgress}
            onChangeWeekOffset={setWeekOffset}
            adaptedWorkout={adaptedWorkout}
            validation={validation}
            progress={progress}
            nextActivity={nextActivity}
            onNavigate={handleNavigate}
            onQuickWaterAdd={handleQuickWaterAdd}
            onOpenSupport={() => handleNavigate('profile', 'support-section')}
            onOpenClassicOnboarding={() => onOpenClassicView('onboarding')}
            onExportPdf={() => onOpenClassicView('pdf')}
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
              handleNavigate('cuntada');
            }}
            onOpenSupport={() => handleNavigate('profile', 'support-section')}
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
            onClearInitialSwapSlot={() => setPendingSwapSlot(null)}
            onSelectInitialMode={handleSelectInitialMode}
            onConfirmSwitchMode={handleConfirmSwitchMode}
            onApplyMyFoodChoiceReplacement={handleApplyMyFoodChoiceReplacement}
            onClearMyFoodChoiceSlot={handleClearMyFoodChoiceSlot}
            onApplyAutomaticFeedbackReplacement={handleApplyAutomaticFeedbackReplacement}
            onToggleMealEaten={handleToggleMealEaten}
            onChangeFrequency={handleChangeFrequency}
            onOpenFullCatalogPrefs={() =>
              onOpenFoodCatalogModal({
                targetCalories: targets.targetCalories,
                proteinGrams: targets.proteinGrams,
                carbsGrams: targets.carbsGrams,
                fatGrams: targets.fatGrams,
              })
            }
            onExportPdf={() => onOpenClassicView('pdf')}
            onOpenClassicBook={() => onOpenClassicView('book')}
          />
        )}

        {activeTab === 'jimicsiga' && (
          <SmartWorkoutView
            lang={lang}
            todayDayNum={todayDayNum}
            todayDateIso={todayDateIso}
            workoutLocation={book?.profile?.location || null}
            sessionTitleSo={baseWorkout.sessionTitleSo}
            sessionTitleEn={baseWorkout.sessionTitleEn}
            todayTracker={todayTracker}
            adaptedWorkout={adaptedWorkout}
            concerningSymptoms={concerningSymptoms}
            onToggleConcerningSymptoms={setConcerningSymptoms}
            onUpdateTracker={handleUpdateTodayTracker}
            onOpen3DViewer={() => {
              onOpen3DModal({
                dayNum: todayDayNum,
                sessionName: so ? baseWorkout.sessionTitleSo : baseWorkout.sessionTitleEn,
                gender: book?.profile?.gender === 'dumar' ? 'dumar' : 'rag',
                activeIndex: 0,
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
            waterTargetGlasses={targets.waterTargetGlasses}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileRemindersView
            lang={lang}
            onChangeLang={handleChangeLang}
            book={book}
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
            focusSectionId={focusSectionId}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb-zone navigation, 60px height — aggregate sticky height <= 15% of mobile viewport) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0]"
      >
        <div className="grid grid-cols-6 h-[60px]">
          {NAV_ITEMS.map(({ id, shortSo, labelEn, Icon }) => {
            const active = activeTab === id;
            const showIncomplete = id === 'maanta' && validation.showRedWarning;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition ${
                  active
                    ? 'text-[#0F9D6E] font-bold'
                    : showIncomplete
                      ? 'text-[#DC2626] font-semibold'
                      : 'text-[#64748B]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] leading-none truncate max-w-[58px]">
                  {so ? shortSo : labelEn}{showIncomplete ? ' !' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
