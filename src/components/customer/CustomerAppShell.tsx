import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  Bell,
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Check,
  Dumbbell,
  FileDown,
  Home,
  Lock,
  Moon,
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
  computeActualSleepHoursFromSession,
  computeCustomerProgressSummary,
  computeDailyCheckinStreak,
  computeSleepDurationHours,
  computeWakeTimeHhmm,
  computeWeeklyProgressSummary,
  evaluateDueReminders,
  getCurrentHhmmInTimezone,
  getTodayIsoInTimezone,
  isScheduledWorkoutDayForMonIndex,
  resolveDashboardHeroContext,
  switchMealPlanningModeSafely,
  validateDailyCheckin,
  type ActiveSleepSession,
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
import { CustomerSpotlightTour } from './CustomerSpotlightTour';
import type { CustomDrinkLogPayload } from './CustomDrinkBuilderCard';
import type { ExtraFoodLogPayload } from './ExtraFoodLogCard';
import type { WeeklyCheckinSubmitPayload } from './WeeklyCheckInAutoAdjustCard';
import {
  buildDemoBook,
  buildDemoCatalogState,
  buildDemoTrackers,
  DEFAULT_DEMO_SELECTION,
  getDemoPersonaProfile,
  type DemoGenderKey,
  type DemoGoalKey,
  type DemoLocationKey,
  type DemoPersonaSelection,
} from '../../lib/demoMockData';
import {
  dispatchSystemNotification,
  playAlarmChime,
  sendServerTestPush,
  subscribeAndSyncWebPush,
  triggerAlarmVibration,
  unsubscribeFromWebPush,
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
  const [demoPersonaChosen, setDemoPersonaChosen] = useState<boolean>(false);
  const [demoSelection, setDemoSelection] = useState<DemoPersonaSelection>(DEFAULT_DEMO_SELECTION);
  const [demoBannerDismissed, setDemoBannerDismissed] = useState<boolean>(false);
  const [demoLockFeature, setDemoLockFeature] = useState<string | null>(null);
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null);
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
  const ACTIVE_SLEEP_STORAGE_KEY = 'fitplan_active_sleep_session_v1';
  const [activeSleepSession, setActiveSleepSession] = useState<ActiveSleepSession | null>(() => {
    if (isDemoMode || typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem('fitplan_active_sleep_session_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ActiveSleepSession;
      if (parsed && parsed.bedtimeHhmm && parsed.wakeTimeHhmm && parsed.startedAtIso) {
        const ageHours = (Date.now() - new Date(parsed.startedAtIso).getTime()) / 3_600_000;
        if (Number.isFinite(ageHours) && ageHours >= 0 && ageHours <= 20) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [earlyWakeModalState, setEarlyWakeModalState] = useState<{
    open: boolean;
    bedtimeHhmm: string;
    wakeHhmm: string;
  } | null>(null);
  const [isSpotlightTourOpen, setIsSpotlightTourOpen] = useState(false);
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

  // Auto-launch 5-step spotlight tour once for newly unlocked paying members (never in Demo)
  useEffect(() => {
    if (isDemoMode || typeof window === 'undefined') return;
    const passCode = book?.passInfo?.passCode?.trim();
    if (!passCode) return;
    const seenKey = `fitplan_app_tour_seen_v1:${passCode}`;
    try {
      if (window.localStorage.getItem(seenKey) === '1') return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      setIsSpotlightTourOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [isDemoMode, book?.passInfo?.passCode]);

  const markSpotlightTourSeen = useCallback(() => {
    if (typeof window === 'undefined') return;
    const passCode = book?.passInfo?.passCode?.trim();
    if (!passCode || isDemoMode) return;
    try {
      window.localStorage.setItem(`fitplan_app_tour_seen_v1:${passCode}`, '1');
    } catch {
      // ignore storage failure
    }
  }, [book?.passInfo?.passCode, isDemoMode]);

  const handleCloseSpotlightTour = useCallback(() => {
    markSpotlightTourSeen();
    setIsSpotlightTourOpen(false);
    setActiveTab('hoyga');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [markSpotlightTourSeen]);

  const handleStartSpotlightTour = useCallback(() => {
    setActiveTab('hoyga');
    setFocusSectionId(undefined);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setIsSpotlightTourOpen(true);
  }, []);

  const handlePreviewTourTab = useCallback((tab: CustomerNavTab) => {
    setActiveTab(tab);
    setFocusSectionId(undefined);
  }, []);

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

  const handleApplyDemoPersona = useCallback(
    (nextSel: DemoPersonaSelection) => {
      setDemoSelection(nextSel);
      setBook(buildDemoBook(nextSel));
      setAllTrackers(buildDemoTrackers(nextSel));
      setCatalogState(buildDemoCatalogState(nextSel));
      setTrainerGender(nextSel.gender);
      setAppMealOverrides({});
      setRecentReplacements([]);
      setWeekOffset(0);
      setActiveTab('hoyga');
      setDemoBannerDismissed(false);
      setDemoPersonaChosen(true);
    },
    [],
  );

  const activeDemoPersona = useMemo(
    () => getDemoPersonaProfile(demoSelection),
    [demoSelection],
  );

  const effectiveBook = useMemo<SavedUnlockedBook | null>(() => {
    if (isDemoMode && !demoPersonaChosen && demoBookPlanSnapshot && book) {
      return { ...book, bookPlanSnapshot: demoBookPlanSnapshot };
    }
    return book;
  }, [isDemoMode, demoPersonaChosen, demoBookPlanSnapshot, book]);

  const bookPlanActive = useMemo(() => hasBookPlanSnapshot(effectiveBook), [effectiveBook]);

  const targets = useMemo(() => {
    const base = deriveNutritionTargetsFromBook(effectiveBook);
    const adj = Number(customerPrefs.calorieAdjustmentKcal) || 0;
    if (!adj) return base;
    const minSafeKcal = effectiveBook?.profile?.gender === 'dumar' ? 1300 : 1500;
    const adjustedCalories = Math.max(minSafeKcal, Math.round((base.targetCalories + adj) / 10) * 10);
    return {
      ...base,
      targetCalories: adjustedCalories,
    };
  }, [effectiveBook, customerPrefs.calorieAdjustmentKcal]);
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
      dayNum: todayDayNum,
      daysPerWeek: Number(effectiveBook?.profile?.daysPerWeek) || 5,
      baseDurationMin: baseWorkout.baseDurationMin,
      baseExercises: baseWorkout.exercises,
    });
  }, [todayTracker, prevDayTracker, missedPrevSession, concerningSymptoms, baseWorkout, todayDayNum, effectiveBook?.profile?.daysPerWeek]);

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
        startingWeightKg: Number(effectiveBook?.profile?.weight) || null,
        targetWeightKg: Number(effectiveBook?.profile?.targetWeight) || null,
        waterTargetGlasses: targets.waterTargetGlasses,
        plannedDailyKcal: snapshot.dailyTotals.kcal || targets.targetCalories,
        plannedDailyProteinG: snapshot.dailyTotals.proteinG || targets.proteinGrams,
        startDateIso: effectiveBook?.profile?.startDate,
        allTrackers,
      }),
    [effectiveBook, targets, snapshot, allTrackers],
  );

  const dailyStreak = useMemo(
    () =>
      computeDailyCheckinStreak({
        allTrackers,
        todayDateIso,
        todayDayNum,
        startDateIso: effectiveBook?.profile?.startDate,
      }),
    [allTrackers, todayDateIso, todayDayNum, effectiveBook?.profile?.startDate],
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
    async (
      trackersMap: Record<string, ExtendedDayTrackerEntry>,
      whatsappOptInOverride?: boolean,
    ) => {
      if (isDemoMode || !book?.passInfo?.passCode) return;
      setIsSyncing(true);
      const optIn =
        typeof whatsappOptInOverride === 'boolean'
          ? whatsappOptInOverride
          : Boolean(customerPrefs.whatsappDailyReportOptIn);
      const res = await syncTrackersWithServer(book, trackersMap, {
        whatsappDailyReportOptIn: optIn,
      });
      setAllTrackers(res.merged);
      setHasPendingSync(res.hasPending);
      setIsSyncing(false);
    },
    [book, isDemoMode, customerPrefs.whatsappDailyReportOptIn],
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

  const showReminderFeedback = useCallback((msg: string) => {
    setReminderFeedback(msg);
    window.setTimeout(() => {
      setReminderFeedback((curr) => (curr === msg ? null : curr));
    }, 4200);
  }, []);

  // Helper to persist snoozed reminders so Maya / Snooze re-triggers reliably after 20 min
  const SNOOZE_STORAGE_KEY = 'fitplan_reminder_snooze_v1';
  const schedulePersistentSnooze = useCallback(
    (notif: DueReminderNotification, delayMinutes = 20) => {
      try {
        const raw = window.localStorage.getItem(SNOOZE_STORAGE_KEY);
        const list = raw ? (JSON.parse(raw) as Array<{ dueAt: number; notif: DueReminderNotification }>) : [];
        const filtered = Array.isArray(list)
          ? list.filter((item) => item?.notif?.dedupKey !== notif.dedupKey)
          : [];
        filtered.push({
          dueAt: Date.now() + delayMinutes * 60_000,
          notif,
        });
        window.localStorage.setItem(SNOOZE_STORAGE_KEY, JSON.stringify(filtered.slice(-10)));
      } catch {
        // ignore storage failures
      }
    },
    [],
  );

  // Build OS notification action buttons (Haa / Maya)
  const buildSystemNotifOptions = useCallback(
    (notif: DueReminderNotification) => ({
      title: lang === 'so' ? notif.titleSo : notif.titleEn,
      body: lang === 'so' ? notif.bodySo : notif.bodyEn,
      tag: notif.dedupKey,
      requireInteraction: true,
      data: {
        category: notif.category,
        mealSlot: notif.mealSlot || '',
        dedupKey: notif.dedupKey,
      },
      actions: [
        {
          action: 'yes' as const,
          title:
            lang === 'so'
              ? notif.yesLabelSo || 'Haa'
              : notif.yesLabelEn || 'Yes',
        },
        {
          action: 'no' as const,
          title:
            lang === 'so'
              ? notif.noLabelSo || 'Maya'
              : notif.noLabelEn || 'No',
        },
      ],
    }),
    [lang],
  );

  const persistActiveSleepSession = useCallback(
    (session: ActiveSleepSession | null) => {
      setActiveSleepSession(session);
      if (isDemoMode || typeof window === 'undefined') return;
      try {
        if (session) {
          window.localStorage.setItem(ACTIVE_SLEEP_STORAGE_KEY, JSON.stringify(session));
        } else {
          window.localStorage.removeItem(ACTIVE_SLEEP_STORAGE_KEY);
        }
      } catch {
        // ignore storage errors
      }
    },
    [isDemoMode],
  );

  const handleUpdateSleepSchedule = useCallback(
    (nextSleep: { bedtime: string; targetHours: number; enabled: boolean }) => {
      const wakeTime = computeWakeTimeHhmm(nextSleep.bedtime, nextSleep.targetHours);
      setReminders((prev) => {
        const updated: CustomerReminderSettings = {
          ...prev,
          sleep: {
            enabled: nextSleep.enabled,
            bedtime: nextSleep.bedtime,
            targetHours: nextSleep.targetHours,
            wakeTime,
          },
        };
        if (!isDemoMode) {
          clearSentReminderKeysByPrefix([`${todayDateIso}:sleep`]);
          saveReminderSettings(updated);
        }
        return updated;
      });
    },
    [isDemoMode, todayDateIso],
  );

  const handleStartSleepNow = useCallback(
    (bedtimeHhmm: string, targetHours: number) => {
      if (isDemoMode) {
        setDemoLockFeature(
          lang === 'so' ? 'Alarm-ka & Diiwaangelinta Hurdada' : 'Sleep Alarm & Tracking',
        );
        return;
      }
      const cleanTarget = Math.max(4, Math.min(12, Number(targetHours) || 8));
      const wakeTimeHhmm = computeWakeTimeHhmm(bedtimeHhmm, cleanTarget);
      const session: ActiveSleepSession = {
        bedtimeHhmm,
        targetHours: cleanTarget,
        wakeTimeHhmm,
        startedAtIso: new Date().toISOString(),
        dateIso: todayDateIso,
      };
      persistActiveSleepSession(session);
      handleUpdateSleepSchedule({
        bedtime: bedtimeHhmm,
        targetHours: cleanTarget,
        enabled: true,
      });
      showReminderFeedback(
        lang === 'so'
          ? `Habeen wanaagsan! Alarm-ka “Ma soo kacday?” wuxuu kuu dhacayaa ${wakeTimeHhmm} (${cleanTarget} saac).`
          : `Good night! Your wake-up alarm will ring at ${wakeTimeHhmm} (${cleanTarget}h).`,
      );
    },
    [
      handleUpdateSleepSchedule,
      isDemoMode,
      lang,
      persistActiveSleepSession,
      showReminderFeedback,
      todayDateIso,
    ],
  );

  const handleCompleteSleepWake = useCallback(
    (wakeTimeHhmm: string, computedHours: number, bedtimeHhmm: string) => {
      if (isDemoMode) {
        setDemoLockFeature(
          lang === 'so' ? 'Diiwaangelinta & Kaydinta Hurdada' : 'Sleep Tracking & Saving',
        );
        return;
      }
      const cleanHrs = Math.max(1, Math.min(16, Math.round(computedHours * 10) / 10));
      const nowIso = new Date().toISOString();
      const key = String(todayDayNum);
      persistActiveSleepSession(null);
      setEarlyWakeModalState(null);

      setAllTrackers((prevMap) => {
        const prev = prevMap[key] || {};
        const updated: ExtendedDayTrackerEntry = {
          ...prev,
          dateIso: todayDateIso,
          sleep: true,
          sleepHours: cleanHrs,
          sleepSource: 'manual',
          dailyCheckin: {
            dateIso: todayDateIso,
            mealsChecked: Boolean(
              prev.breakfast || prev.lunch || prev.dinner || prev.dailyCheckin?.mealsChecked,
            ),
            waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
            waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
            workoutStatus:
              prev.dailyCheckin?.workoutStatus || (prev.workout ? 'completed' : 'pending'),
            energyLevel: prev.dailyCheckin?.energyLevel ?? null,
            fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
            sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
            recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
            sleepHours: cleanHrs,
            sleepQuality:
              prev.dailyCheckin?.sleepQuality ??
              (cleanHrs >= 7 ? 'good' : cleanHrs >= 5.5 ? 'fair' : 'poor'),
            weightKg: prev.dailyCheckin?.weightKg ?? null,
            note: prev.dailyCheckin?.note ?? '',
            updatedAt: nowIso,
          },
          updatedAt: nowIso,
          pendingSync: true,
        };
        const nextMap = { ...prevMap, [key]: updated };
        saveAllTrackers(nextMap);
        setHasPendingSync(Boolean(book?.passInfo?.passCode));
        onTrackersUpdated();
        if (isOnline && book?.passInfo?.passCode) {
          void runServerSync(nextMap);
        }
        return nextMap;
      });

      showReminderFeedback(
        lang === 'so'
          ? `Hurdadaada (${cleanHrs} saac · ${bedtimeHhmm} → ${wakeTimeHhmm}) waa laguu diiwaangeliyey!`
          : `Sleep recorded: ${cleanHrs}h (${bedtimeHhmm} → ${wakeTimeHhmm}).`,
      );
    },
    [
      book?.passInfo?.passCode,
      isDemoMode,
      isOnline,
      lang,
      onTrackersUpdated,
      persistActiveSleepSession,
      runServerSync,
      showReminderFeedback,
      todayDateIso,
      todayDayNum,
    ],
  );

  const handleCancelActiveSleep = useCallback(() => {
    persistActiveSleepSession(null);
    showReminderFeedback(
      lang === 'so' ? 'Alarm-kii hurdada waa la joojiyey.' : 'Active sleep alarm cancelled.',
    );
  }, [lang, persistActiveSleepSession, showReminderFeedback]);

  // Handle direct tap on a reminder (Haa / Maya / Open) — works from in-app card, OS tray & SW
  const handleRespondToNotification = useCallback(
    (
      payload: {
        action: 'yes' | 'no' | 'open';
        category?: string;
        mealSlot?: string;
        notif?: DueReminderNotification | null;
      },
    ) => {
      const cat = payload.category || payload.notif?.category || '';
      const slot = (payload.mealSlot || payload.notif?.mealSlot || '') as
        | ''
        | 'breakfast'
        | 'lunch'
        | 'dinner'
        | 'snack';
      const nowIso = new Date().toISOString();

      setActiveNotification(null);

      if (payload.action === 'open') {
        if (cat === 'meal') {
          if (slot) setFocusedMealSlot(slot);
          setActiveTab('cuntada');
        } else if (cat === 'workout') {
          setActiveTab('jimicsiga');
        } else if (cat === 'sleep_wake') {
          setActiveTab('hoyga');
          const bedHhmm =
            payload.notif?.sleepBedtimeHhmm ||
            activeSleepSession?.bedtimeHhmm ||
            reminders.sleep?.bedtime ||
            '22:00';
          setEarlyWakeModalState({
            open: true,
            bedtimeHhmm: bedHhmm,
            wakeHhmm: getCurrentHhmmInTimezone(reminders.timezone),
          });
        } else if (cat === 'sleep') {
          setActiveTab('hoyga');
        } else {
          setActiveTab('maanta');
        }
        return;
      }

      if (payload.action === 'no') {
        if (cat === 'sleep_wake') {
          // User woke up before the scheduled alarm — open early wake-up time picker!
          const bedHhmm =
            payload.notif?.sleepBedtimeHhmm ||
            activeSleepSession?.bedtimeHhmm ||
            reminders.sleep?.bedtime ||
            '22:00';
          setEarlyWakeModalState({
            open: true,
            bedtimeHhmm: bedHhmm,
            wakeHhmm: getCurrentHhmmInTimezone(reminders.timezone),
          });
          return;
        }
        if (payload.notif) {
          schedulePersistentSnooze(payload.notif, 20);
        }
        showReminderFeedback(
          lang === 'so'
            ? 'Waayahay — 20 daqiiqo kadib ayaan mar kale ku xasuusinaynaa.'
            : 'Got it — we will remind you again in 20 minutes.',
        );
        return;
      }

      // action === 'yes' -> immediately record into today's tracker & sync!
      if (isDemoMode) {
        setDemoLockFeature(
          lang === 'so' ? 'Diiwaangelinta & Kaydinta Xogta' : 'Daily Tracking & Saving',
        );
        return;
      }

      // Bedtime prompt ("Ma seexanaysaa?") -> starts active sleep session at the EXACT moment user taps Yes
      if (cat === 'sleep') {
        const bedHhmm = getCurrentHhmmInTimezone(reminders.timezone);
        const targetHrs =
          payload.notif?.sleepTargetHours ||
          Number(reminders.sleep?.targetHours) ||
          8;
        handleStartSleepNow(bedHhmm, targetHrs);
        return;
      }

      // Wake-up alarm ("Ma soo kacday?") -> computes REAL elapsed hours from bedtime to right now (never auto-8/7/6h)
      if (cat === 'sleep_wake') {
        const bedHhmm =
          activeSleepSession?.bedtimeHhmm ||
          payload.notif?.sleepBedtimeHhmm ||
          reminders.sleep?.bedtime ||
          '22:00';
        const nowHhmm = getCurrentHhmmInTimezone(reminders.timezone);
        const actualHours = computeActualSleepHoursFromSession(
          activeSleepSession,
          bedHhmm,
          nowHhmm,
        );
        handleCompleteSleepWake(nowHhmm, actualHours, bedHhmm);
        return;
      }

      const key = String(todayDayNum);
      setAllTrackers((prevMap) => {
        const prev = prevMap[key] || {};
        let updated: ExtendedDayTrackerEntry = prev;

        if (cat === 'water') {
          const nextGlasses = Math.min(20, (Number(prev.waterGlasses) || 0) + 1);
          updated = {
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
              weightKg: prev.dailyCheckin?.weightKg ?? null,
              note: prev.dailyCheckin?.note ?? '',
              updatedAt: nowIso,
            },
            updatedAt: nowIso,
            pendingSync: true,
          };
          showReminderFeedback(
            lang === 'so'
              ? `Mahadsanid! +1 koob oo biyo ah waa laguu qoray (${nextGlasses} koob maanta).`
              : `Logged! +1 glass of water recorded (${nextGlasses} cups today).`,
          );
        } else if (cat === 'meal') {
          const effectiveSlot = slot || 'lunch';
          const slotBoolKey = effectiveSlot === 'snack' ? 'snacks' : effectiveSlot;
          updated = {
            ...prev,
            dateIso: todayDateIso,
            [slotBoolKey]: true,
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
            updatedAt: nowIso,
            pendingSync: true,
          };
          const mealNamesSo: Record<string, string> = {
            breakfast: 'Quraacda',
            lunch: 'Qadada',
            dinner: 'Cashada',
            snack: 'Snack-ga',
          };
          showReminderFeedback(
            lang === 'so'
              ? `Mahadsanid! ${mealNamesSo[effectiveSlot] || 'Cuntada'} waa laguu diiwaangeliyey.`
              : `Logged! ${effectiveSlot} marked as eaten.`,
          );
        } else if (cat === 'workout') {
          updated = {
            ...prev,
            dateIso: todayDateIso,
            workout: true,
            workoutLog: {
              status: 'completed',
              actualDurationMin: prev.workoutLog?.actualDurationMin || adaptedWorkout.adjustedDurationMin,
              difficulty: prev.workoutLog?.difficulty || 'just_right',
              fatigueLevel: prev.workoutLog?.fatigueLevel || 2,
              updatedAt: nowIso,
            },
            dailyCheckin: {
              dateIso: todayDateIso,
              mealsChecked: Boolean(prev.breakfast || prev.lunch || prev.dinner || prev.dailyCheckin?.mealsChecked),
              waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
              waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
              workoutStatus: 'completed',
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
            updatedAt: nowIso,
            pendingSync: true,
          };
          showReminderFeedback(
            lang === 'so'
              ? 'Hambalyo! Jimicsiga maanta waa laguu diiwaangeliyey.'
              : 'Awesome! Today’s workout is marked complete.',
          );
        } else {
          return prevMap;
        }

        const nextMap = { ...prevMap, [key]: updated };
        saveAllTrackers(nextMap);
        setHasPendingSync(Boolean(book?.passInfo?.passCode));
        onTrackersUpdated();
        if (isOnline && book?.passInfo?.passCode) {
          void runServerSync(nextMap);
        }
        return nextMap;
      });
    },
    [
      activeSleepSession,
      adaptedWorkout.adjustedDurationMin,
      book?.passInfo?.passCode,
      handleCompleteSleepWake,
      handleStartSleepNow,
      isDemoMode,
      isOnline,
      lang,
      onTrackersUpdated,
      reminders.sleep?.bedtime,
      reminders.sleep?.targetHours,
      reminders.sleep?.wakeTime,
      reminders.timezone,
      runServerSync,
      schedulePersistentSnooze,
      showReminderFeedback,
      todayDateIso,
      todayDayNum,
    ],
  );

  // Listen for Service Worker notification clicks, desktop Notification clicks & URL action params
  useEffect(() => {
    const onSwMessage = (ev: MessageEvent) => {
      const d = ev.data as
        | { type?: string; action?: 'yes' | 'no' | 'open'; category?: string; mealSlot?: string }
        | undefined;
      if (d?.type === 'FITPLAN_REMINDER_ACTION' && d.action) {
        handleRespondToNotification({
          action: d.action,
          category: d.category,
          mealSlot: d.mealSlot,
        });
      }
    };
    const onCustomNotif = (ev: Event) => {
      const d = (ev as CustomEvent<{ action?: 'yes' | 'no' | 'open'; category?: string; mealSlot?: string }>).detail;
      if (d?.action) {
        handleRespondToNotification({
          action: d.action,
          category: d.category,
          mealSlot: d.mealSlot,
        });
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    window.addEventListener('fitplan-notification-action', onCustomNotif);

    // Handle action passed via query string when OS opened a closed app
    try {
      const sp = new URLSearchParams(window.location.search);
      const urlAction = sp.get('fp_notif_action');
      if (urlAction === 'yes' || urlAction === 'no' || urlAction === 'open') {
        const urlCat = sp.get('fp_notif_cat') || '';
        const urlSlot = sp.get('fp_notif_slot') || '';
        sp.delete('fp_notif_action');
        sp.delete('fp_notif_cat');
        sp.delete('fp_notif_slot');
        sp.delete('fp_notif_key');
        const nextQuery = sp.toString();
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`,
        );
        handleRespondToNotification({
          action: urlAction,
          category: urlCat,
          mealSlot: urlSlot,
        });
      }
    } catch {
      // ignore URL parsing errors
    }

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      window.removeEventListener('fitplan-notification-action', onCustomNotif);
    };
  }, [handleRespondToNotification]);

  // Reminder evaluation loop (15s polling + visibilitychange + focus + persistent snooze queue)
  useEffect(() => {
    if (isDemoMode) return;
    const checkDue = () => {
      // 1. Check any persisted snoozed reminders whose delay has arrived
      try {
        const raw = window.localStorage.getItem(SNOOZE_STORAGE_KEY);
        if (raw) {
          const list = JSON.parse(raw) as Array<{ dueAt: number; notif: DueReminderNotification }>;
          if (Array.isArray(list) && list.length > 0) {
            const nowMs = Date.now();
            const ready = list.filter((x) => x && x.dueAt <= nowMs && x.notif);
            const pending = list.filter((x) => x && x.dueAt > nowMs && x.notif);
            if (ready.length > 0) {
              window.localStorage.setItem(SNOOZE_STORAGE_KEY, JSON.stringify(pending));
              const reNotif = ready[0].notif;
              setActiveNotification(reNotif);
              if (reminders.soundEnabled !== false) {
                playAlarmChime();
                triggerAlarmVibration();
              }
              if (reminders.browserNotificationsEnabled) {
                void dispatchSystemNotification(buildSystemNotifOptions(reNotif));
              }
              return;
            }
          }
        }
      } catch {
        // ignore snooze read error
      }

      // 2. Check scheduled reminders (water, meals, workout, bedtime sleep & wake alarm)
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
        sleepLogged: Boolean(todayTracker.sleep || (todayTracker.sleepHours ?? 0) > 0 || (todayTracker.dailyCheckin?.sleepHours ?? 0) > 0),
        activeSleepSession,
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
          void dispatchSystemNotification(buildSystemNotifOptions(first));
        }
      }
    };

    checkDue();
    const timer = window.setInterval(checkDue, 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkDue();
    };
    const onFocus = () => checkDue();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, [
    isDemoMode,
    reminders,
    todayDateIso,
    todayTracker,
    targets.waterTargetMl,
    adaptedWorkout.adjustedDurationMin,
    activeSleepSession,
    lang,
    buildSystemNotifOptions,
  ]);

  const snoozeTimerRef = React.useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (snoozeTimerRef.current) window.clearTimeout(snoozeTimerRef.current);
    };
  }, []);

  const handleSnoozeNotification = (notif: DueReminderNotification) => {
    setActiveNotification(null);
    schedulePersistentSnooze(notif, 5);
    showReminderFeedback(
      lang === 'so'
        ? 'Xusuusinta 5 daqiiqo kadib ayaan mar kale kuugu soo diraynaa.'
        : 'Snoozed — we will remind you again in 5 minutes.',
    );
  };

  // Sync True Background Web Push (VAPID) subscription whenever reminders/permission change
  useEffect(() => {
    if (isDemoMode) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (reminders.enabled && reminders.browserNotificationsEnabled && Notification.permission === 'granted') {
      void subscribeAndSyncWebPush({
        reminders,
        timezone: reminders.timezone,
        language: lang,
        passCode: book?.passInfo?.passCode || '',
      });
    } else if (!reminders.browserNotificationsEnabled) {
      void unsubscribeFromWebPush();
    }
  }, [isDemoMode, reminders, lang, book?.passInfo?.passCode]);

  const handleTestAlarm = async (): Promise<{ notifStatus: string; soundPlayed: boolean }> => {
    const nowHhmm = getCurrentHhmmInTimezone(reminders.timezone);
    const sample: DueReminderNotification = {
      dedupKey: `test:${Date.now()}`,
      category: 'water',
      titleSo: 'Biyo ma cabtay?',
      bodySo: `Tijaabo (${nowHhmm}): Riix Haa (+1 koob) si toos loogu record gareeyo ama Maya si laguu xasuusiyo 20 daq kadib.`,
      titleEn: 'Did you drink water?',
      bodyEn: `Test (${nowHhmm}): Tap Yes (+1 cup) to record it right away or No to remind in 20 min.`,
      yesLabelSo: 'Haa, +1 koob',
      yesLabelEn: 'Yes, +1 cup',
      noLabelSo: 'Maya, gadaal',
      noLabelEn: 'No, later',
      scheduledTime: nowHhmm,
    };
    setActiveNotification(sample);
    const soundPlayed = reminders.soundEnabled !== false ? playAlarmChime() : false;
    if (reminders.soundEnabled !== false) triggerAlarmVibration();
    const notifStatus = await dispatchSystemNotification(buildSystemNotifOptions(sample));
    if (!isDemoMode && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      void sendServerTestPush(lang);
    }
    return { notifStatus, soundPlayed };
  };

  const requireSubscriptionInDemo = useCallback(
    (featureSo: string, featureEn: string): boolean => {
      if (!isDemoMode) return false;
      setDemoLockFeature(lang === 'so' ? featureSo : featureEn);
      return true;
    },
    [isDemoMode, lang],
  );

  const handleUpdateTodayTracker = (
    updater: (prev: ExtendedDayTrackerEntry) => ExtendedDayTrackerEntry,
  ) => {
    if (requireSubscriptionInDemo('Diiwaangelinta & Kaydinta Xogta', 'Daily Tracking & Saving')) {
      return;
    }
    const key = String(todayDayNum);
    const updatedEntry = updater(allTrackers[key] || {});
    const stampedEntry: ExtendedDayTrackerEntry = {
      ...updatedEntry,
      dateIso: todayDateIso,
      dailyCheckin: updatedEntry.dailyCheckin
        ? { ...updatedEntry.dailyCheckin, dateIso: todayDateIso }
        : updatedEntry.dailyCheckin,
    };
    const nextMap = {
      ...allTrackers,
      [key]: stampedEntry,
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
    if (requireSubscriptionInDemo('Diiwaangelinta Biyaha', 'Water Logging')) return;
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
    if (requireSubscriptionInDemo('Habeynta Qorshaha Cuntada', 'Meal Plan Setup')) return;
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
    if (requireSubscriptionInDemo('Beddelidda Habka Cuntada', 'Switching Meal Mode')) return;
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
    if (requireSubscriptionInDemo('Beddelidda Cuntada', 'Meal Customization')) return;
    const next = clearAppMealOverrideInMap(appMealOverrides, todayDayNum, slot as BookMealSlotKey);
    persistAppMealOverrides(next);
  };

  const handleApplyMyFoodChoiceReplacement = (res: MyFoodChoiceSlotResultSuccess) => {
    if (requireSubscriptionInDemo('Beddelidda Cuntada', 'Meal Swapping')) return;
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
    if (requireSubscriptionInDemo('Beddelidda Cuntada', 'Meal Customization')) return;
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
    if (requireSubscriptionInDemo('Beddelidda Cuntada', 'Meal Swapping')) return;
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
    if (requireSubscriptionInDemo('Calaamadeynta Cuntada', 'Checking Off Meals')) return;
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

  const handleLogCustomDrink = (payload: CustomDrinkLogPayload) => {
    if (requireSubscriptionInDemo('Sameyso Cabitaan & Diiwaangelin', 'Custom Drink Builder')) {
      return;
    }
    const loggedDrinksToday = Number(todayTracker.customDrinksCount) || 0;
    if (loggedDrinksToday >= 1) {
      showReminderFeedback(
        lang === 'so'
          ? 'Xadka maanta (1/1 cabitaan sameys ah) waa buuxsamay — inta hartay cab biyo ama shaah aan sonkor lahayn.'
          : 'Daily homemade drink cap (1/1) reached — stick to water or unsweetened tea for the rest of today.',
      );
      return;
    }
    const nowIso = new Date().toISOString();
    const slotBoolKey = payload.slot === 'snack' ? 'snacks' : payload.slot;
    handleUpdateTodayTracker((prev) => {
      const existingSlot = prev.consumedMeals?.[payload.slot];
      const baseKcal = Number(existingSlot?.consumedKcal) || 0;
      const baseProt = Number(existingSlot?.consumedProteinG) || 0;
      const baseCarb = Number(existingSlot?.consumedCarbsG) || 0;
      const baseFat = Number(existingSlot?.consumedFatG) || 0;
      const baseGrams = Number(existingSlot?.consumedGrams) || 0;
      const nextNote = [prev.dailyCheckin?.note, `${payload.nameSo} (${payload.kcal} kcal)`]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 220);
      return {
        ...prev,
        dateIso: todayDateIso,
        [slotBoolKey]: true,
        customDrinksCount: (Number(prev.customDrinksCount) || 0) + 1,
        consumedMeals: {
          ...(prev.consumedMeals || {}),
          [payload.slot]: {
            slot: payload.slot,
            plannedFoodId: existingSlot?.plannedFoodId || `custom_drink_${Date.now()}`,
            plannedFoodTitle: existingSlot?.plannedFoodTitle
              ? `${existingSlot.plannedFoodTitle} + ${payload.nameSo}`
              : payload.nameSo,
            plannedGrams: baseGrams + payload.totalGrams,
            plannedKcal: Math.round(baseKcal + payload.kcal),
            consumedGrams: baseGrams + payload.totalGrams,
            consumedKcal: Math.round(baseKcal + payload.kcal),
            consumedProteinG: Math.round((baseProt + payload.proteinG) * 10) / 10,
            consumedCarbsG: Math.round((baseCarb + payload.carbsG) * 10) / 10,
            consumedFatG: Math.round((baseFat + payload.fatG) * 10) / 10,
            status: 'completed' as const,
            updatedAt: nowIso,
          },
        },
        dailyCheckin: {
          dateIso: todayDateIso,
          mealsChecked: true,
          waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
          waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
          workoutStatus:
            prev.dailyCheckin?.workoutStatus || (prev.workout ? 'completed' : 'pending'),
          energyLevel: prev.dailyCheckin?.energyLevel ?? null,
          fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
          sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
          recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
          sleepHours: prev.dailyCheckin?.sleepHours ?? (prev.sleepHours || null),
          sleepQuality: prev.dailyCheckin?.sleepQuality ?? null,
          weightKg: prev.dailyCheckin?.weightKg ?? null,
          note: nextNote,
          updatedAt: nowIso,
        },
        updatedAt: nowIso,
        pendingSync: true,
      };
    });
    const slotTitlesSo: Record<CustomDrinkLogPayload['slot'], string> = {
      breakfast: 'Quraacda',
      lunch: 'Qadada',
      dinner: 'Cashada',
      snack: 'Snack-ga',
    };
    const slotTitlesEn: Record<CustomDrinkLogPayload['slot'], string> = {
      breakfast: 'Breakfast',
      lunch: 'Lunch',
      dinner: 'Dinner',
      snack: 'Snack',
    };
    showReminderFeedback(
      lang === 'so'
        ? `Cabitaankaaga (${payload.kcal} kcal · ${payload.proteinG}g borotiin) waxaa lagu daray ${slotTitlesSo[payload.slot]} (1/1 maanta)!`
        : `Custom drink (${payload.kcal} kcal · ${payload.proteinG}g protein) logged to ${slotTitlesEn[payload.slot]} (1/1 today)!`,
    );
  };

  const handleLogExtraFood = (payload: ExtraFoodLogPayload) => {
    if (requireSubscriptionInDemo('Wax Ka Baxsan Jadwalka', 'Off-Plan Food Logging')) {
      return;
    }
    const nowIso = new Date().toISOString();
    handleUpdateTodayTracker((prev) => {
      const existingSnack = prev.consumedMeals?.snack;
      const baseKcal = Number(existingSnack?.consumedKcal) || 0;
      const baseProt = Number(existingSnack?.consumedProteinG) || 0;
      const baseCarb = Number(existingSnack?.consumedCarbsG) || 0;
      const baseFat = Number(existingSnack?.consumedFatG) || 0;
      const baseGrams = Number(existingSnack?.consumedGrams) || 0;
      const nextNote = [prev.dailyCheckin?.note, `[OFF-PLAN] ${payload.nameSo} (+${payload.kcal} kcal)`]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 220);
      return {
        ...prev,
        dateIso: todayDateIso,
        snacks: true,
        offPlanCount: (Number(prev.offPlanCount) || 0) + 1,
        offPlanKcal: (Number(prev.offPlanKcal) || 0) + Math.round(payload.kcal),
        consumedMeals: {
          ...(prev.consumedMeals || {}),
          snack: {
            slot: 'snack',
            plannedFoodId: existingSnack?.plannedFoodId || `extra_food_${Date.now()}`,
            plannedFoodTitle: existingSnack?.plannedFoodTitle
              ? `${existingSnack.plannedFoodTitle} + ${payload.nameSo}`
              : `Off-Plan: ${payload.nameSo}`,
            plannedGrams: baseGrams + 100,
            plannedKcal: Math.round(baseKcal + payload.kcal),
            consumedGrams: baseGrams + 100,
            consumedKcal: Math.round(baseKcal + payload.kcal),
            consumedProteinG: Math.round((baseProt + payload.proteinG) * 10) / 10,
            consumedCarbsG: Math.round((baseCarb + payload.carbsG) * 10) / 10,
            consumedFatG: Math.round((baseFat + payload.fatG) * 10) / 10,
            status: 'completed' as const,
            updatedAt: nowIso,
          },
        },
        dailyCheckin: {
          dateIso: todayDateIso,
          mealsChecked: true,
          waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
          waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
          workoutStatus:
            prev.dailyCheckin?.workoutStatus || (prev.workout ? 'completed' : 'pending'),
          energyLevel: prev.dailyCheckin?.energyLevel ?? null,
          fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
          sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
          recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
          sleepHours: prev.dailyCheckin?.sleepHours ?? (prev.sleepHours || null),
          sleepQuality: prev.dailyCheckin?.sleepQuality ?? null,
          weightKg: prev.dailyCheckin?.weightKg ?? null,
          note: nextNote,
          updatedAt: nowIso,
        },
        updatedAt: nowIso,
        pendingSync: true,
      };
    });
    showReminderFeedback(
      lang === 'so'
        ? `Digniin: "${payload.nameSo}" (+${payload.kcal} kcal) waxaa loo qoray Wax Ka Baxsan Jadwalka.`
        : `Off-plan slip logged: "${payload.nameSo}" (+${payload.kcal} kcal).`,
    );
  };

  const handleSaveWeeklyCheckin = (payload: WeeklyCheckinSubmitPayload) => {
    if (requireSubscriptionInDemo('Qiimeynta Todobaadlaha ah', 'Weekly Check-In')) {
      return;
    }
    const nowIso = new Date().toISOString();
    handleUpdateTodayTracker((prev) => ({
      ...prev,
      dateIso: todayDateIso,
      ...(payload.waistCm !== null ? { waistCm: payload.waistCm } : {}),
      ...(payload.stepsCount !== null ? { stepsCount: payload.stepsCount } : {}),
      dailyCheckin: {
        dateIso: todayDateIso,
        mealsChecked: prev.dailyCheckin?.mealsChecked ?? Boolean(prev.breakfast || prev.lunch || prev.dinner),
        waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
        waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
        workoutStatus: prev.dailyCheckin?.workoutStatus || (prev.workout ? 'completed' : 'pending'),
        energyLevel: prev.dailyCheckin?.energyLevel ?? null,
        fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
        sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
        recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
        sleepHours: prev.dailyCheckin?.sleepHours ?? (prev.sleepHours || null),
        sleepQuality: prev.dailyCheckin?.sleepQuality ?? null,
        weightKg: payload.weightKg,
        note: prev.dailyCheckin?.note || '',
        updatedAt: nowIso,
      },
      updatedAt: nowIso,
      pendingSync: true,
    }));
    const updatedPrefs = saveCustomerPrefs({ lastWeeklyWeightDateIso: todayDateIso });
    setCustomerPrefs(updatedPrefs);
    showReminderFeedback(
      lang === 'so'
        ? `Cabbirka todobaadka waa la kaydiyey (${payload.weightKg} kg${payload.waistCm ? ` · ${payload.waistCm} cm` : ''})!`
        : `Weekly check-in saved (${payload.weightKg} kg${payload.waistCm ? ` · ${payload.waistCm} cm` : ''})!`,
    );
  };

  const handleApplyCalorieAdjustment = (deltaKcal: number) => {
    if (requireSubscriptionInDemo('Dib-u-Hagaajinta Kalooriga', 'Calorie Auto-Adjust')) {
      return;
    }
    const nextAdj = deltaKcal === 0 ? 0 : Math.max(-450, Math.min(450, (Number(customerPrefs.calorieAdjustmentKcal) || 0) + deltaKcal));
    const updated = saveCustomerPrefs({
      calorieAdjustmentKcal: nextAdj,
      lastAutoAdjustDateIso: todayDateIso,
    });
    setCustomerPrefs(updated);
    const nowIso = new Date().toISOString();
    handleUpdateTodayTracker((prev) => ({
      ...prev,
      dateIso: todayDateIso,
      calorieAdjustmentKcal: nextAdj,
      updatedAt: nowIso,
      pendingSync: true,
    }));
    showReminderFeedback(
      lang === 'so'
        ? nextAdj === 0
          ? 'Kalooriga maalinlaha ah waxaa lagu celiyey yoolkii bilowga.'
          : `Auto-Adjust waa la dhaqan-geliyey (${nextAdj > 0 ? '+' : ''}${nextAdj} kcal/maalin)!`
        : nextAdj === 0
          ? 'Daily calorie target restored to baseline.'
          : `Calorie Auto-Adjust applied (${nextAdj > 0 ? '+' : ''}${nextAdj} kcal/day)!`,
    );
  };

  const handleChangeFrequency = (freq: EatingFrequency) => {
    if (requireSubscriptionInDemo('Beddelidda Tirada Cuntooyinka', 'Changing Meal Frequency')) {
      return;
    }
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

  const handleToggleWhatsappDailyReport = (enabled: boolean) => {
    if (requireSubscriptionInDemo('Warbixinta Maalinlaha ee WhatsApp', 'WhatsApp Daily Report')) {
      return;
    }
    const updated = saveCustomerPrefs({ whatsappDailyReportOptIn: enabled });
    setCustomerPrefs(updated);
    if (isOnline && book?.passInfo?.passCode) {
      void runServerSync(allTrackers, enabled);
    }
    showReminderFeedback(
      enabled
        ? lang === 'so'
          ? 'Waad ogolaatay warbixinta maalinlaha ee WhatsApp (target-kaaga maanta).'
          : 'Opted in to daily WhatsApp target reports.'
        : lang === 'so'
          ? 'Warbixinta maalinlaha ee WhatsApp waa la demiyey.'
          : 'Daily WhatsApp target reports turned off.',
    );
  };

  const handleSaveWeeklyWeight = (weightKg: number) => {
    if (requireSubscriptionInDemo('Diiwaangelinta Miisaanka', 'Logging Weight')) return;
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
        if (
          next.sleep?.bedtime !== reminders.sleep?.bedtime ||
          next.sleep?.targetHours !== reminders.sleep?.targetHours ||
          next.sleep?.wakeTime !== reminders.sleep?.wakeTime ||
          (!reminders.sleep?.enabled && next.sleep?.enabled)
        ) {
          prefixesToReset.push(`${todayDateIso}:sleep`);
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
        {/* Demo Mode Top Bar with Back to Home, Demo Book & Instant Buy CTA */}
        {isDemoMode && (
          <div className="bg-[#0E3122] text-white border-b border-[#E8B86D]/35">
            <div className="px-2.5 min-h-[44px] py-1.5 flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => (onBackToHome ? onBackToHome() : onOpenClassicView('home'))}
                className="min-h-[32px] px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{so ? 'Hore' : 'Home'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenClassicView('book')}
                className="min-h-[32px] px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#E8B86D] text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
              >
                <BookOpen className="w-3 h-3" />
                <span>{so ? 'Buugga Demo' : 'Demo Book'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenClassicView('onboarding')}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#E8B86D] hover:bg-[#f0c57e] text-[#0E3122] text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-xs transition"
              >
                <span>{so ? 'Hel Kaaga ($5) →' : 'Get Yours ($5) →'}</span>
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
                data-tour-target="settings"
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

        {/* Interactive Actionable Reminder Card (Haa / Maya + Click to open + 5m Snooze) */}
        {activeNotification && (
          <div className="bg-[#0E3122] text-white border-b-2 border-[#E8B86D] shadow-lg">
            <div className="px-3.5 py-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleRespondToNotification({
                      action: 'open',
                      notif: activeNotification,
                    })
                  }
                  className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#E8B86D]/20 border border-[#E8B86D]/45 text-[#E8B86D] flex items-center justify-center shrink-0 mt-0.5">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-white leading-snug">
                      {so ? activeNotification.titleSo : activeNotification.titleEn}
                    </div>
                    <div className="text-[11px] text-[#DCE8E1] leading-snug mt-0.5">
                      {so ? activeNotification.bodySo : activeNotification.bodyEn}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNotification(null)}
                  aria-label={so ? 'Xir xusuusinta' : 'Dismiss reminder'}
                  className="min-h-[30px] min-w-[30px] rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0 text-white/75"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleRespondToNotification({
                      action: 'yes',
                      notif: activeNotification,
                    })
                  }
                  className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#16A36A] hover:bg-[#19B878] text-white font-extrabold text-xs flex items-center justify-center gap-1 transition shadow"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {so
                      ? activeNotification.yesLabelSo || 'Haa'
                      : activeNotification.yesLabelEn || 'Yes'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleRespondToNotification({
                      action: 'no',
                      notif: activeNotification,
                    })
                  }
                  className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-[#E8B86D]/45 text-[#F6DFB0] font-extrabold text-xs flex items-center justify-center transition"
                >
                  {so
                    ? activeNotification.noLabelSo || 'Maya'
                    : activeNotification.noLabelEn || 'No'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSnoozeNotification(activeNotification)}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-[10px] font-bold text-[#DCE8E1] whitespace-nowrap shrink-0"
                >
                  {so ? '5 daq' : '5m'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Confirmation Toast after Haa / Maya tap */}
        {reminderFeedback && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-24px)] max-w-[390px] rounded-2xl bg-[#123D2B] border border-[#16A36A] text-white px-4 py-2.5 shadow-2xl text-xs font-extrabold text-center">
            {reminderFeedback}
          </div>
        )}

        {/* Mobile Main Content Workspace */}
        <main className={`flex-1 min-w-0 w-full px-3.5 pt-4 ${isDemoMode ? 'pb-36' : 'pb-24'}`}>
          {isDemoMode && !demoPersonaChosen ? (
            <div className="py-2 space-y-4">
              <div className="rounded-3xl bg-gradient-to-br from-[#123D2B] via-[#0F3324] to-[#0A241A] border border-[#E8B86D]/45 p-5 text-white shadow-xl space-y-4">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E8B86D]/20 text-[#E8B86D] text-[10px] font-extrabold uppercase tracking-wider">
                    {so ? 'Demo Shaqsi Ah • 3 Ilbiriqsi' : 'Personalized Demo • 3 Seconds'}
                  </span>
                  <h1 className="text-xl font-extrabold leading-tight mt-2">
                    {so
                      ? 'Noocee natiijo ah ayaad rabtaa inaad aragto?'
                      : 'Which result do you want to preview?'}
                  </h1>
                  <p className="text-xs text-[#DCE8E1] mt-1 leading-relaxed">
                    {so
                      ? 'Dooro yoolkaaga — waxaan kuu tusaynaa tusaale qof adiga kula mid ah oo 21 maalmood FitPlan raacay (cunto, jimicsi & isbeddel).'
                      : 'Pick your goal — we will load a realistic 21-day sample journey tailored to you.'}
                  </p>
                </div>

                {/* 1. Goal */}
                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold text-[#E8B86D] uppercase tracking-wider">
                    {so ? '1. Yoolkaaga (Goal)' : '1. Your Goal'}
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {(
                      [
                        {
                          id: 'loss' as DemoGoalKey,
                          titleSo: 'Miisaan Dhimis',
                          subSo: 'Dux yar · calool deggan · tusaale: −4.6 kg / 21 maalmood',
                          titleEn: 'Weight Loss',
                          subEn: 'Lower fat · steady energy · sample: −4.6 kg / 21 days',
                        },
                        {
                          id: 'gain' as DemoGoalKey,
                          titleSo: 'Miisaan & Murqo Kordhin',
                          subSo: 'Protein shakes + 4 waqti cunto · tusaale: +3.6 kg',
                          titleEn: 'Weight & Muscle Gain',
                          subEn: 'Protein shakes + 4 meals · sample: +3.6 kg',
                        },
                        {
                          id: 'lean' as DemoGoalKey,
                          titleSo: 'Jir Fudud & Toning',
                          subSo: 'Adkayn murqo & dhexda · tusaale: −4cm dhexda',
                          titleEn: 'Lean & Toning',
                          subEn: 'Tighter waist & definition · sample: −4cm waist',
                        },
                      ]
                    ).map((opt) => {
                      const active = demoSelection.goal === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDemoSelection((prev) => ({ ...prev, goal: opt.id }))}
                          className={`w-full p-3 rounded-2xl border-2 text-left transition flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#16A36A]/25 border-[#E8B86D] text-white shadow'
                              : 'bg-white/5 border-white/15 text-white/85 hover:border-white/35'
                          }`}
                        >
                          <div>
                            <div className="text-sm font-extrabold">{so ? opt.titleSo : opt.titleEn}</div>
                            <div className="text-[11px] text-[#DCE8E1]/90 mt-0.5">{so ? opt.subSo : opt.subEn}</div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              active ? 'bg-[#E8B86D] border-[#E8B86D] text-[#0E3122]' : 'border-white/35 text-transparent'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Gender / Trainer */}
                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold text-[#E8B86D] uppercase tracking-wider">
                    {so ? '2. Qaabka Jimicsiga (Video)' : '2. Workout Videos'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'rag' as DemoGenderKey, labelSo: 'Rag', subSo: 'Tababare rag' },
                        { id: 'dumar' as DemoGenderKey, labelSo: 'Dumar', subSo: 'Dumar xijaaban' },
                      ]
                    ).map((g) => {
                      const active = demoSelection.gender === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setDemoSelection((prev) => ({ ...prev, gender: g.id }))}
                          className={`p-3 rounded-2xl border-2 text-left transition ${
                            active
                              ? 'bg-[#16A36A]/25 border-[#E8B86D] text-white'
                              : 'bg-white/5 border-white/15 text-white/85 hover:border-white/35'
                          }`}
                        >
                          <div className="text-sm font-extrabold">{g.labelSo}</div>
                          <div className="text-[10px] text-[#DCE8E1]/85 mt-0.5">{g.subSo}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Location */}
                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold text-[#E8B86D] uppercase tracking-wider">
                    {so ? '3. Meesha Tababarka' : '3. Training Location'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'home' as DemoLocationKey, labelSo: 'Guriga (Qalab la’aan)', labelEn: 'Home' },
                        { id: 'gym' as DemoLocationKey, labelSo: 'Gym (Qalab leh)', labelEn: 'Gym' },
                      ]
                    ).map((loc) => {
                      const active = demoSelection.location === loc.id;
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => setDemoSelection((prev) => ({ ...prev, location: loc.id }))}
                          className={`min-h-[42px] px-3 py-2 rounded-xl border-2 text-xs font-extrabold transition ${
                            active
                              ? 'bg-[#16A36A]/25 border-[#E8B86D] text-white'
                              : 'bg-white/5 border-white/15 text-white/85 hover:border-white/35'
                          }`}
                        >
                          {so ? loc.labelSo : loc.labelEn}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleApplyDemoPersona(demoSelection)}
                  className="w-full min-h-[48px] rounded-2xl bg-[#E8B86D] hover:bg-[#f0c57e] text-[#0E3122] font-extrabold text-sm shadow-lg transition flex items-center justify-center"
                >
                  {so ? 'Arag Tusaalahayga (21 Maalmood) →' : 'View My 21-Day Demo →'}
                </button>
                <div className="text-center text-[10px] text-[#BFD4C8]">
                  {so
                    ? 'Xogtani waa tusaale (Demo) si aad u aragto sida FitPlan kuugu shaqaynayo.'
                    : 'Sample mock journey to preview how FitPlan works for you.'}
                </div>
              </div>
            </div>
          ) : (
            <>
          {isDemoMode && activeTab === 'hoyga' && !demoBannerDismissed && (
            <div className="mb-3.5 rounded-2xl bg-gradient-to-br from-[#123D2B] via-[#0F3324] to-[#0A241A] border border-[#E8B86D]/45 p-4 text-white shadow-lg relative overflow-hidden">
              <button
                type="button"
                onClick={() => setDemoBannerDismissed(true)}
                aria-label={so ? 'Qari fariintan' : 'Dismiss banner'}
                className="absolute top-2.5 right-2.5 w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 flex items-center justify-center transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#E8B86D] pr-8">
                <span className="px-1.5 py-0.5 rounded bg-[#E8B86D]/20">
                  {so ? 'XOG TUSAALE AH' : 'SAMPLE DATA'}
                </span>
                <span>{activeDemoPersona.fullName}</span>
              </div>
              <h2 className="text-[15px] font-extrabold leading-snug mt-1.5 pr-6">
                {so ? activeDemoPersona.headlineSo : activeDemoPersona.headlineEn}
              </h2>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-xl bg-white/10 border border-white/10 px-2 py-2">
                  <div className="text-[11px] font-extrabold text-[#E8B86D] leading-tight">
                    {so ? activeDemoPersona.deltaLabelSo.split(' (')[0] : activeDemoPersona.deltaLabelEn.split(' (')[0]}
                  </div>
                  <div className="text-[9px] text-[#DCE8E1]/85 mt-0.5">
                    {activeDemoPersona.startWeightKg} → {activeDemoPersona.currentWeightKg}kg
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/10 px-2 py-2">
                  <div className="text-[11px] font-extrabold text-[#22C583] leading-tight">
                    {activeDemoPersona.workoutsCompleted}/{activeDemoPersona.totalDaysSample}
                  </div>
                  <div className="text-[9px] text-[#DCE8E1]/85 mt-0.5">
                    {so ? 'Jimicsi' : 'Workouts'}
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/10 px-2 py-2">
                  <div className="text-[11px] font-extrabold text-sky-300 leading-tight">
                    {activeDemoPersona.waterLitersLabel}
                  </div>
                  <div className="text-[9px] text-[#DCE8E1]/85 mt-0.5">
                    {so ? 'Biyo / maalin' : 'Water / day'}
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-[11px] text-[#DCE8E1] leading-relaxed italic">
                “{so ? activeDemoPersona.storyQuoteSo : activeDemoPersona.storyQuoteEn}”
              </p>
              <div className="mt-3 grid grid-cols-5 gap-2">
                <button
                  type="button"
                  onClick={() => onOpenClassicView('onboarding')}
                  className="col-span-3 min-h-[40px] px-2.5 rounded-xl bg-[#E8B86D] hover:bg-[#f0c57e] text-[#0E3122] font-extrabold text-[11px] shadow transition flex items-center justify-center whitespace-nowrap"
                >
                  {so ? 'Samee Kaaga ($5) →' : 'Get Yours ($5) →'}
                </button>
                <button
                  type="button"
                  onClick={() => setDemoPersonaChosen(false)}
                  className="col-span-2 min-h-[40px] px-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-[11px] transition flex items-center justify-center whitespace-nowrap"
                >
                  {so ? 'Beddel Yoolka' : 'Switch Goal'}
                </button>
              </div>
            </div>
          )}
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
                  ? () => {
                      if (requireSubscriptionInDemo('Ku Xiridda Google Sleep', 'Google Sleep Sync')) {
                        return;
                      }
                      onOpenGoogleSleep({
                        startIsoDate: effectiveBook?.profile?.startDate || undefined,
                        endIsoDate: todayDateIso,
                      });
                    }
                  : undefined
              }
              googleSleepConnected={googleSleepConnected}
              googleSleepEmail={googleSleepEmail}
              reminders={reminders}
              activeSleepSession={activeSleepSession}
              onUpdateSleepSchedule={handleUpdateSleepSchedule}
              onStartSleepNow={handleStartSleepNow}
              onCompleteSleepWake={handleCompleteSleepWake}
              onCancelActiveSleep={handleCancelActiveSleep}
              userGoal={String(effectiveBook?.profile?.goal || '')}
              dailyStreak={dailyStreak}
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
                  ? () => {
                      if (requireSubscriptionInDemo('Ku Xiridda Google Sleep', 'Google Sleep Sync')) {
                        return;
                      }
                      onOpenGoogleSleep({
                        startIsoDate: effectiveBook?.profile?.startDate || undefined,
                        endIsoDate: todayDateIso,
                      });
                    }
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
                if (requireSubscriptionInDemo('Doorashada Cuntooyinka Gaarka ah', 'Custom Food Preferences')) {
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
              onLogCustomDrink={handleLogCustomDrink}
              onLogExtraFood={handleLogExtraFood}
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
              onUpdateTracker={(updater) => {
                if (
                  requireSubscriptionInDemo(
                    'Jimicsiga & Calaamadeynta Tababarka',
                    'Workout Tracking & Completion',
                  )
                ) {
                  return;
                }
                handleUpdateTodayTracker(updater);
              }}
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
                  ? () => {
                      if (requireSubscriptionInDemo('Ku Xiridda Google Sleep', 'Google Sleep Sync')) {
                        return;
                      }
                      onOpenGoogleSleep({
                        startIsoDate: effectiveBook?.profile?.startDate || undefined,
                        endIsoDate: todayDateIso,
                      });
                    }
                  : undefined
              }
              googleSleepConnected={googleSleepConnected}
              googleSleepEmail={googleSleepEmail}
              allTrackers={allTrackers}
              todayDayNum={todayDayNum}
              userGoal={String(effectiveBook?.profile?.goal || '')}
              customerName={customerDisplayName}
              targetDailyCalories={targets.targetCalories}
              appliedCalorieAdjustmentKcal={Number(customerPrefs.calorieAdjustmentKcal) || 0}
              onSaveWeeklyCheckin={handleSaveWeeklyCheckin}
              onApplyCalorieAdjustment={handleApplyCalorieAdjustment}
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
                  ? () => {
                      if (requireSubscriptionInDemo('Ku Xiridda Google Sleep', 'Google Sleep Sync')) {
                        return;
                      }
                      onOpenGoogleSleep({
                        startIsoDate: effectiveBook?.profile?.startDate || undefined,
                        endIsoDate: todayDateIso,
                      });
                    }
                  : undefined
              }
              googleSleepConnected={googleSleepConnected}
              googleSleepEmail={googleSleepEmail}
              focusSectionId={focusSectionId}
              onStartAppTour={handleStartSpotlightTour}
              whatsappDailyReportOptIn={Boolean(customerPrefs.whatsappDailyReportOptIn)}
              onToggleWhatsappDailyReport={handleToggleWhatsappDailyReport}
            />
          )}
            </>
          )}
        </main>

        {/* Early Wake-Up Time Modal (triggered from Alarm notification "Hore ayaan u soo kacay") */}
        {earlyWakeModalState?.open && (() => {
          const calcHours = computeSleepDurationHours(
            earlyWakeModalState.bedtimeHhmm,
            earlyWakeModalState.wakeHhmm,
          );
          return (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-[360px] rounded-2xl bg-white dark:bg-[#111F19] border border-[#DCE6DF] dark:border-[#243B31] shadow-2xl overflow-hidden">
                <div className="bg-gradient-to-br from-[#0B2319] to-[#123D2B] px-5 py-4 text-white relative">
                  <button
                    type="button"
                    onClick={() => setEarlyWakeModalState(null)}
                    aria-label={so ? 'Xir' : 'Close'}
                    className="absolute top-3 right-3 w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <div className="flex items-center gap-2 text-[#E8B86D] text-[10px] font-extrabold uppercase tracking-[0.14em]">
                    <AlarmClock className="w-3.5 h-3.5" />
                    <span>{so ? 'WAQTIGA SOO KICIDDA' : 'WAKE-UP TIME'}</span>
                  </div>
                  <h3 className="text-base font-extrabold mt-1 leading-snug pr-6">
                    {so ? 'Goormaad soo kacday?' : 'What time did you wake up?'}
                  </h3>
                  <p className="text-[11px] text-[#DCE8E1]/90 mt-1">
                    {so
                      ? `Waxaad seexatay ${earlyWakeModalState.bedtimeHhmm}. Geli waqtigii aad soo kacday si aan hurdadaada u xisaabinno.`
                      : `Bedtime was ${earlyWakeModalState.bedtimeHhmm}. Enter when you woke up to log exact hours.`}
                  </p>
                </div>

                <div className="p-5 space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="early-wake-modal-input"
                      className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF] block"
                    >
                      {so ? 'Waqtigii aad soo kacday' : 'Time you woke up'}
                    </label>
                    <input
                      id="early-wake-modal-input"
                      type="time"
                      value={earlyWakeModalState.wakeHhmm}
                      onChange={(e) =>
                        setEarlyWakeModalState((prev) =>
                          prev ? { ...prev, wakeHhmm: e.target.value || prev.wakeHhmm } : null,
                        )
                      }
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DCE6DF] dark:border-[#243B31] bg-[#F8FAF8] dark:bg-[#172720] text-[#123D2B] dark:text-[#ECF4EF] text-base font-extrabold tabular-nums focus:outline-none focus:border-[#16A36A]"
                    />
                  </div>

                  <div className="rounded-xl bg-[#F5F8F6] dark:bg-[#172720] border border-[#E4EAE6] dark:border-[#243B31] px-4 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs text-[#5C6B63] dark:text-[#98B2A6]">
                      <Moon className="w-4 h-4 text-[#16A36A]" />
                      <span className="tabular-nums font-semibold">
                        {earlyWakeModalState.bedtimeHhmm} → {earlyWakeModalState.wakeHhmm}
                      </span>
                    </div>
                    <div className="text-base font-extrabold text-[#123D2B] dark:text-[#E8B86D] tabular-nums">
                      {calcHours} {so ? 'saac' : 'hrs'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCompleteSleepWake(
                          earlyWakeModalState.wakeHhmm,
                          calcHours,
                          earlyWakeModalState.bedtimeHhmm,
                        )
                      }
                      className="flex-1 min-h-[44px] rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white font-extrabold text-xs sm:text-sm transition inline-flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {so ? `Diiwaangeli (${calcHours} saac)` : `Log Sleep (${calcHours}h)`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEarlyWakeModalState(null)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#F5F4EF] dark:bg-[#172720] text-[#415349] dark:text-[#C5D8CE] font-bold text-xs transition"
                    >
                      {so ? 'Ka noqo' : 'Cancel'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Demo Read-Only Subscription Lock Modal */}
        {isDemoMode && demoLockFeature && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-[360px] rounded-3xl bg-white border border-[#DCE6DF] shadow-2xl overflow-hidden text-center">
              <div className="bg-gradient-to-br from-[#0E3122] to-[#123D2B] px-5 pt-6 pb-5 text-white relative">
                <button
                  type="button"
                  onClick={() => setDemoLockFeature(null)}
                  aria-label={so ? 'Xir' : 'Close'}
                  className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="mx-auto w-12 h-12 rounded-2xl bg-[#E8B86D]/20 border border-[#E8B86D]/50 text-[#E8B86D] flex items-center justify-center mb-3">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#E8B86D]">
                  {so ? 'XIRMO LAMA HAYO' : 'SUBSCRIPTION REQUIRED'}
                </div>
                <h3 className="text-lg font-extrabold mt-1 leading-snug">
                  {so ? 'Subscription Ma Haysatid' : 'No Active Subscription'}
                </h3>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs sm:text-sm text-[#415349] leading-relaxed">
                  {so ? (
                    <>
                      Qaybta <strong className="text-[#123D2B]">{demoLockFeature}</strong> waxay u
                      furan tahay macaamiisha leh xirmo firfircoon. Demo-ga waad ka daawan kartaa
                      wax walba, laakiin si aad u taabato oo aad xogtaada u kaydiso, samee
                      xirmadaada gaarka ah.
                    </>
                  ) : (
                    <>
                      <strong className="text-[#123D2B]">{demoLockFeature}</strong> requires an
                      active FitPlan subscription. You can freely browse the Demo preview, and
                      unlock full tracking anytime with your own plan.
                    </>
                  )}
                </p>

                <div className="rounded-xl bg-[#EFFAF4] border border-[#CDEBD9] px-3 py-2 text-[11px] font-bold text-[#123D2B]">
                  {so
                    ? 'Hal mar bixi · 1 bil $5 · 3 bil $10 · 6 bil $15'
                    : 'One-time · 1m $5 · 3m $10 · 6m $15'}
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDemoLockFeature(null);
                      onOpenClassicView('onboarding');
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#E8B86D] hover:bg-[#f0c57e] text-[#0E3122] font-extrabold text-sm transition"
                  >
                    {so ? 'Hel Kaaga ($5) →' : 'Get My Plan ($5) →'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoLockFeature(null)}
                    className="w-full min-h-[38px] rounded-xl bg-[#F5F4EF] hover:bg-[#E7ECE9] text-[#415349] font-bold text-xs transition"
                  >
                    {so ? 'Sii Daawashada Demo-ga' : 'Continue Browsing Demo'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Demo Sticky Conversion Bar above Bottom Nav */}
        {isDemoMode && (
          <div className="fixed bottom-[62px] left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 bg-[#0E3122]/97 backdrop-blur-md border-t border-x border-[#E8B86D]/40 px-3 py-2 flex items-center justify-between gap-2 text-white shadow-lg">
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold text-white truncate">
                {so ? 'Ma rabtaa qorshe adiga kuu gaar ah?' : 'Want your own personalized plan?'}
              </div>
              <div className="text-[10px] text-[#BFD4C8] truncate">
                {so ? 'Hal mar bixi · 1 bil $5 · 3 bil $10 · 6 bil $15' : 'One-time · 1m $5 · 3m $10 · 6m $15'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenClassicView('onboarding')}
              className="min-h-[34px] px-3 py-1.5 rounded-xl bg-[#E8B86D] hover:bg-[#f0c57e] text-[#0E3122] font-extrabold text-[11px] whitespace-nowrap shrink-0 transition"
            >
              {so ? 'Bilow ($5) →' : 'Start ($5) →'}
            </button>
          </div>
        )}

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
                  data-tour-target={id}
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

        {/* 5-Step Interactive Spotlight Onboarding Tour */}
        <CustomerSpotlightTour
          open={isSpotlightTourOpen}
          lang={lang}
          onPreviewTab={handlePreviewTourTab}
          onComplete={handleCloseSpotlightTour}
          onSkip={handleCloseSpotlightTour}
        />
      </div>
    </div>
  );
}
