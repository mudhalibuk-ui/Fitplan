import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  HelpCircle,
  Lock,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  Scale,
  Utensils,
  X,
} from 'lucide-react';
import type { SyncedCatalogPlanSnapshot, SyncedMealEntry } from '../../lib/fitplanDomain';
import type {
  ActiveSleepSession,
  AdaptedDailyWorkoutPlan,
  CustomerProgressSummary,
  CustomerReminderSettings,
  DailyCheckinStreakSummary,
  DailyCheckinValidationResult,
  DashboardHeroContext,
  ExtendedDayTrackerEntry,
  ReplaceableMealSlot,
  WeeklyProgressSummary,
} from '../../lib/fitplanSmartExperience';
import type {
  AppLanguage,
  CustomerNavTab,
  SavedUnlockedBook,
  WeeklyWeightStatusInfo,
} from '../../lib/customerStore';
import { deriveNutritionTargetsFromBook } from '../../lib/customerStore';
import {
  resolveExercisePoseImage,
  resolveSomaliFoodImage,
  resolveWorkoutPreviewImage,
} from '../../lib/somaliFoodImages';
import { FoodPhotoFrame, ProgressBar, ProgressRing, SemanticBanner, WellnessCard } from './ui';
import { DashboardHeroBanner } from './DashboardHeroBanner';
import { DailyStreakBadge } from './DailyStreakBadge';
import { MotivationalQuoteCard } from './MotivationalQuoteCard';
import { ProgressCelebrationCard } from './ProgressCelebrationCard';
import { SmartSleepAlarmCard } from './SmartSleepAlarmCard';
import { WeeklyProgressSection } from './WeeklyProgressSection';
import { EnergyRecoveryCard } from './EnergyRecoveryCard';

type DerivedNutritionTargets = ReturnType<typeof deriveNutritionTargetsFromBook>;

interface DashboardViewProps {
  lang: AppLanguage;
  book: SavedUnlockedBook | null;
  customerName?: string;
  subscriptionLabel?: string;
  subscriptionActive?: boolean;
  todayDayNum: number;
  todayDateIso: string;
  todayTracker: ExtendedDayTrackerEntry;
  snapshot: SyncedCatalogPlanSnapshot;
  targets: DerivedNutritionTargets;
  hero: DashboardHeroContext;
  weeklyProgress: WeeklyProgressSummary;
  onChangeWeekOffset: (nextOffset: number) => void;
  adaptedWorkout: AdaptedDailyWorkoutPlan;
  workoutTitleSo?: string;
  workoutTitleEn?: string;
  workoutLocation?: string | null;
  trainerGender?: 'rag' | 'dumar';
  weeklyWeightStatus?: WeeklyWeightStatusInfo;
  targetWeightKg?: number | null;
  onSaveWeeklyWeight?: (weightKg: number) => void;
  onDismissWeeklyWeight?: () => void;
  validation: DailyCheckinValidationResult;
  progress: CustomerProgressSummary;
  nextActivity: { labelSo: string; labelEn: string; time: string } | null;
  onNavigate: (tab: CustomerNavTab, sectionId?: string) => void;
  onOpenMealSlot: (slot: ReplaceableMealSlot) => void;
  onQuickWaterAdd: () => void;
  onOpenSupport: () => void;
  onOpenClassicOnboarding: () => void;
  onExportPdf: () => void;
  onOpenGoogleSleep?: () => void;
  googleSleepConnected?: boolean;
  googleSleepEmail?: string;
  reminders?: CustomerReminderSettings;
  activeSleepSession?: ActiveSleepSession | null;
  onUpdateSleepSchedule?: (next: { bedtime: string; targetHours: number; enabled: boolean }) => void;
  onStartSleepNow?: (bedtimeHhmm: string, targetHours: number) => void;
  onCompleteSleepWake?: (wakeTimeHhmm: string, computedHours: number, bedtimeHhmm: string) => void;
  onCancelActiveSleep?: () => void;
  userGoal?: string;
  dailyStreak?: DailyCheckinStreakSummary;
}

const MEAL_PREVIEW_SLOTS: Array<{
  slot: ReplaceableMealSlot;
  labelSo: string;
  labelEn: string;
  defaultTime: string;
}> = [
  { slot: 'breakfast', labelSo: 'Quraac', labelEn: 'Breakfast', defaultTime: '07:30 – 08:30 AM' },
  { slot: 'lunch', labelSo: 'Qado', labelEn: 'Lunch', defaultTime: '01:00 – 02:00 PM' },
  { slot: 'dinner', labelSo: 'Casho', labelEn: 'Dinner', defaultTime: '07:00 – 08:30 PM' },
];

export function DashboardView({
  lang,
  book,
  customerName,
  subscriptionLabel,
  subscriptionActive = true,
  todayDateIso,
  todayTracker,
  snapshot,
  targets,
  hero,
  weeklyProgress,
  onChangeWeekOffset,
  adaptedWorkout,
  workoutTitleSo,
  workoutTitleEn,
  workoutLocation,
  trainerGender = 'rag',
  weeklyWeightStatus,
  targetWeightKg = null,
  onSaveWeeklyWeight,
  onDismissWeeklyWeight,
  validation,
  progress,
  onNavigate,
  onOpenMealSlot,
  onQuickWaterAdd,
  onOpenSupport,
  onOpenClassicOnboarding,
  onExportPdf,
  onOpenGoogleSleep,
  googleSleepConnected = false,
  googleSleepEmail = '',
  reminders,
  activeSleepSession = null,
  onUpdateSleepSchedule,
  onStartSleepNow,
  onCompleteSleepWake,
  onCancelActiveSleep,
  userGoal = '',
  dailyStreak,
}: DashboardViewProps) {
  const so = lang === 'so';
  const [weeklyWeightInput, setWeeklyWeightInput] = useState<string>(() =>
    weeklyWeightStatus?.lastWeightKg ? String(weeklyWeightStatus.lastWeightKg) : '',
  );
  const [weeklyWeightSavedToast, setWeeklyWeightSavedToast] = useState('');

  const handleStepWeeklyWeight = (delta: number) => {
    const base = Number(weeklyWeightInput) || weeklyWeightStatus?.lastWeightKg || 75;
    const next = Math.max(30, Math.min(250, Math.round((base + delta) * 10) / 10));
    setWeeklyWeightInput(String(next));
  };

  const handleWeeklyWeightFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(weeklyWeightInput);
    if (!Number.isFinite(num) || num < 25 || num > 260) return;
    onSaveWeeklyWeight?.(num);
    setWeeklyWeightSavedToast(
      so
        ? `Mahadsanid! Miisaankaaga (${num.toFixed(1)} kg) waa la kaydiyey — mar kale 7 maalmood ka dib ayaa lagaa weydiin doonaa.`
        : `Saved ${num.toFixed(1)} kg! We will check in again next week.`,
    );
    window.setTimeout(() => setWeeklyWeightSavedToast(''), 4200);
  };

  // Build real meal slot previews (Quraac, Qado, Casho) from existing snapshot
  const mealPreviews = useMemo(() => {
    return MEAL_PREVIEW_SLOTS.map((meta) => {
      const ds = snapshot.daySlots?.find((s) => s.slotType === meta.slot);
      const fallbackPool =
        meta.slot === 'breakfast'
          ? snapshot.pools.breakfast[0]
          : meta.slot === 'lunch'
            ? snapshot.pools.lunch[0]
            : snapshot.pools.dinner[0];
      const entry: SyncedMealEntry | null = ds?.items?.[0] || fallbackPool || null;
      const doneKey = meta.slot === 'snack' ? 'snacks' : meta.slot;
      const eaten = Boolean(todayTracker[doneKey]);
      const consumedRecord = todayTracker.consumedMeals?.[meta.slot];
      const img = resolveSomaliFoodImage(entry, meta.slot);

      return {
        ...meta,
        timeRange: ds?.timeRange || meta.defaultTime,
        entry,
        eaten,
        consumedRecord,
        img,
      };
    });
  }, [snapshot, todayTracker]);

  // Compute REAL daily consumed Calories, Protein, Carbs, and Fat from existing tracker + snapshot
  const consumedSummary = useMemo(() => {
    let kcal = 0;
    let protein = 0;
    let carbs = 0;
    let fat = 0;

    const slotsToCheck: ReplaceableMealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
    for (const slot of slotsToCheck) {
      const rec = todayTracker.consumedMeals?.[slot];
      if (rec && rec.consumedGrams > 0) {
        kcal += rec.consumedKcal || 0;
        protein += rec.consumedProteinG || 0;
        carbs += rec.consumedCarbsG || 0;
        fat += rec.consumedFatG || 0;
        continue;
      }
      const doneKey = slot === 'snack' ? 'snacks' : slot;
      if (todayTracker[doneKey]) {
        const ds = snapshot.daySlots?.find((s) => s.slotType === slot);
        const entry =
          ds?.items?.[0] ||
          (slot === 'breakfast'
            ? snapshot.pools.breakfast[0]
            : slot === 'lunch'
              ? snapshot.pools.lunch[0]
              : slot === 'dinner'
                ? snapshot.pools.dinner[0]
                : snapshot.pools.snacks[0]);
        if (entry) {
          kcal += entry.kcalApprox || 0;
          protein += entry.pGrams || 0;
          carbs += entry.cGrams || 0;
          fat += entry.fGrams || 0;
        }
      }
    }

    return {
      kcal: Math.round(kcal),
      protein: Math.round(protein),
      carbs: Math.round(carbs),
      fat: Math.round(fat),
    };
  }, [snapshot, todayTracker]);

  const nutritionCards = [
    {
      id: 'calories',
      labelSo: 'Kalooriyo',
      labelEn: 'Daily Calories',
      unit: 'kcal',
      target: Math.max(1, Math.round(targets.targetCalories)),
      consumed: consumedSummary.kcal,
      tone: 'green' as const,
      accentBg: 'bg-[#EFFAF4] dark:bg-[#143025]',
      accentText: 'text-[#123D2B] dark:text-[#A7F3D0]',
    },
    {
      id: 'protein',
      labelSo: 'Borotiin',
      labelEn: 'Protein',
      unit: 'g',
      target: Math.max(1, Math.round(targets.proteinGrams)),
      consumed: consumedSummary.protein,
      tone: 'deep' as const,
      accentBg: 'bg-[#F5F4EF] dark:bg-[#182B23]',
      accentText: 'text-[#123D2B] dark:text-[#ECF4EF]',
    },
    {
      id: 'carbs',
      labelSo: 'Karbohaydrayt',
      labelEn: 'Carbohydrates',
      unit: 'g',
      target: Math.max(1, Math.round(targets.carbsGrams)),
      consumed: consumedSummary.carbs,
      tone: 'gold' as const,
      accentBg: 'bg-[#FDF8EE] dark:bg-[#2A2213]',
      accentText: 'text-[#7C5315] dark:text-[#F5D08A]',
    },
    {
      id: 'fat',
      labelSo: 'Dufan',
      labelEn: 'Fat',
      unit: 'g',
      target: Math.max(1, Math.round(targets.fatGrams)),
      consumed: consumedSummary.fat,
      tone: 'green' as const,
      accentBg: 'bg-[#EFFAF4] dark:bg-[#143025]',
      accentText: 'text-[#123D2B] dark:text-[#A7F3D0]',
    },
  ];

  // Daily habits real values
  const mealsDoneCount = [todayTracker.breakfast, todayTracker.lunch, todayTracker.dinner].filter(
    Boolean,
  ).length;
  const waterGlasses = todayTracker.waterGlasses || 0;
  const waterMl = waterGlasses * 250;
  const waterPct =
    targets.waterTargetGlasses > 0
      ? Math.min(100, Math.round((waterGlasses / targets.waterTargetGlasses) * 100))
      : 0;
  const sleepHours = todayTracker.dailyCheckin?.sleepHours ?? todayTracker.sleepHours ?? 0;
  const sleepPct = sleepHours > 0 ? Math.min(100, Math.round((sleepHours / 8) * 100)) : 0;

  const workoutStatus =
    todayTracker.workoutLog?.status ||
    todayTracker.dailyCheckin?.workoutStatus ||
    (todayTracker.workout ? 'completed' : 'pending');
  const workoutCompleted = workoutStatus === 'completed';
  const workoutSkipped = workoutStatus === 'skipped';
  const workoutRest =
    workoutStatus === 'rest_day' || adaptedWorkout.adaptationMode === 'recovery_day';
  const firstScheduledEx = adaptedWorkout.exercises[0];
  const workoutPreviewImg = firstScheduledEx
    ? resolveExercisePoseImage(firstScheduledEx.poseKey, trainerGender, firstScheduledEx.name)
    : resolveWorkoutPreviewImage(workoutLocation, workoutRest);
  const activityPct = Math.round(
    (validation.completedCount / Math.max(1, validation.requiredCount)) * 100,
  );

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* A. WELCOME SECTION (Customer name, Somali greeting, date, avatar, subscription status) */}
      <DashboardHeroBanner
        lang={lang}
        hero={hero}
        customerName={customerName}
        subscriptionLabel={subscriptionLabel}
        subscriptionActive={subscriptionActive}
        onNavigate={onNavigate}
        onExportPdf={onExportPdf}
      />

      {/* Daily Check-In Streak Counter Badge (Consecutive Workouts + Meal Logging) */}
      {dailyStreak && (
        <DailyStreakBadge
          lang={lang}
          streak={dailyStreak}
          onNavigate={onNavigate}
        />
      )}

      {/* Rotating Somali Fitness & Nutrition Motivational Quote */}
      <MotivationalQuoteCard lang={lang} todayDateIso={todayDateIso} />

      {/* Progress Encouragement & Celebration Card */}
      <ProgressCelebrationCard
        lang={lang}
        customerName={customerName}
        progress={progress}
        weeklyProgress={weeklyProgress}
        userGoal={userGoal}
        compact
        onNavigate={onNavigate}
      />

      {/* Smart Sleep Bedtime + Wake-Up Alarm (works on all phones without Google Fit) */}
      {reminders &&
        onUpdateSleepSchedule &&
        onStartSleepNow &&
        onCompleteSleepWake &&
        onCancelActiveSleep && (
          <SmartSleepAlarmCard
            lang={lang}
            reminders={reminders}
            activeSleepSession={activeSleepSession}
            loggedSleepHours={sleepHours}
            onUpdateSleepSchedule={onUpdateSleepSchedule}
            onStartSleepNow={onStartSleepNow}
            onCompleteSleepWake={onCompleteSleepWake}
            onCancelActiveSleep={onCancelActiveSleep}
          />
        )}

      {/* Weekly Weight Check-In Prompt (Once every 7 days) */}
      {weeklyWeightSavedToast && <SemanticBanner tone="green" title={weeklyWeightSavedToast} />}

      {weeklyWeightStatus?.isDue && onSaveWeeklyWeight && (
        <WellnessCard className="space-y-3.5 border-[#16A36A]/45 bg-[#F5FBF7] dark:bg-[#11261D]">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#123D2B] dark:bg-[#16A36A] text-[#E8B86D] dark:text-white flex items-center justify-center shrink-0">
                <Scale className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11px] font-extrabold text-[#16A36A] dark:text-[#34D399]">
                  {so ? 'Cabbirka Miisaanka · Isbuucii Mar' : 'Weekly Weight Check-In'}
                </div>
                <h2 className="text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF] leading-snug">
                  {so ? 'Meeqo ayuu miisaankaagu marayaa?' : 'What is your weight this week?'}
                </h2>
                <p className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] mt-0.5">
                  {weeklyWeightStatus.lastWeightKg !== null
                    ? so
                      ? `Cabbirkii hore: ${weeklyWeightStatus.lastWeightKg} kg${targetWeightKg ? ` · Hadaf: ${targetWeightKg} kg` : ''}`
                      : `Previous: ${weeklyWeightStatus.lastWeightKg} kg${targetWeightKg ? ` · Goal: ${targetWeightKg} kg` : ''}`
                    : so
                      ? 'Geli miisaankaaga toddobaadkan si horumarkaagu u muuqdo.'
                      : 'Log your weekly weight so FitPlan tracks your progress.'}
                </p>
              </div>
            </div>
            {onDismissWeeklyWeight && (
              <button
                type="button"
                onClick={onDismissWeeklyWeight}
                aria-label={so ? 'Dib u dhig' : 'Later'}
                className="min-h-[36px] min-w-[36px] rounded-xl text-[#5C6B63] dark:text-[#98B2A6] hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <form onSubmit={handleWeeklyWeightFormSubmit} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleStepWeeklyWeight(-0.5)}
              aria-label={so ? 'Ka jar 0.5 kg' : 'Decrease 0.5 kg'}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#172C24] border border-[#DCE5DF] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] flex items-center justify-center shrink-0"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="relative flex-1">
              <input
                type="number"
                step="0.1"
                min={25}
                max={260}
                value={weeklyWeightInput}
                onChange={(e) => setWeeklyWeightInput(e.target.value)}
                placeholder={so ? 'Tusaale: 78.5' : 'e.g. 78.5'}
                className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] text-sm font-extrabold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#5C6B63] dark:text-[#98B2A6]">
                kg
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleStepWeeklyWeight(0.5)}
              aria-label={so ? 'Ku dar 0.5 kg' : 'Increase 0.5 kg'}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#172C24] border border-[#DCE5DF] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] flex items-center justify-center shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
            >
              <Check className="w-4 h-4" />
              <span>{so ? 'Kaydi' : 'Save'}</span>
            </button>
          </form>
        </WellnessCard>
      )}

      {/* Unlinked Profile Banner (Preserves onboarding & pricing access without blocking app) */}
      {!book && (
        <WellnessCard className="bg-[#F5F4EF] border-[#E4EAE6] p-4">
          <div className="flex flex-col gap-3">
            <div className="space-y-1">
              <div className="text-sm font-bold text-[#123D2B]">
                {so ? 'Xisaabtaada weli lama xirin qorshe shakhsi ah' : 'No personal plan linked yet'}
              </div>
              <p className="text-xs text-[#5C6B63]">
                {so
                  ? 'Buuxi su’aalaha onboarding-ka si FitPlan kuugu sameeyo qorshahaaga gaarka ah ($5 · $10 · $15).'
                  : 'Complete onboarding to unlock your personalized plan and QR Pass ($5 · $10 · $15).'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenClassicOnboarding}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#123D2B] hover:bg-[#0D2E20] text-white text-xs sm:text-sm font-bold whitespace-nowrap transition"
            >
              {so ? 'Bilow Onboarding' : 'Start Onboarding'}
            </button>
          </div>
        </WellnessCard>
      )}

      {/* B. DAILY NUTRITION SUMMARY — 4 Attractive Macro Cards (Target / Consumed / Remaining) */}
      <section aria-label={so ? 'Soo koobidda nafaqada maanta' : 'Daily Nutrition Summary'} className="space-y-3.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xs font-extrabold tracking-[0.14em] uppercase text-[#16A36A]">
              {so ? 'NAFAQADA MAANTA' : 'DAILY NUTRITION SUMMARY'}
            </h2>
            <p className="text-base sm:text-lg font-extrabold text-[#123D2B] dark:text-[#ECF4EF] mt-0.5">
              {so ? 'Kalooriyo & Nafaqada Maalinlaha ah' : 'Calories & Macronutrients'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cuntada')}
            className="text-xs font-bold text-[#16A36A] dark:text-[#34D399] hover:text-[#123D2B] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>{so ? 'Eeg Cuntada' : 'Open Meal Plan'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {nutritionCards.map((card) => {
            const pct = Math.min(100, Math.round((card.consumed / card.target) * 100));
            const remaining = Math.max(0, card.target - card.consumed);
            return (
              <WellnessCard key={card.id} className="flex flex-col justify-between gap-3 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#5C6B63] dark:text-[#98B2A6] truncate">
                      {so ? card.labelSo : card.labelEn}
                    </div>
                    <div className="mt-1 flex items-baseline gap-1 font-mono-tabular">
                      <span className="text-xl font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                        {card.consumed}
                      </span>
                      <span className="text-[10px] font-semibold text-[#5C6B63] dark:text-[#98B2A6] truncate">
                        / {card.target}
                      </span>
                    </div>
                  </div>
                  <ProgressRing percent={pct} size={44} strokeWidth={4.5} tone={card.tone} />
                </div>

                <div className="space-y-2">
                  <ProgressBar percent={pct} tone={card.tone} heightClass="h-1.5" />
                  <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-tabular">
                    <div className="rounded-lg bg-[#F8FAF8] dark:bg-[#162821] px-2 py-1.5 min-w-0">
                      <div className="text-[#5C6B63] dark:text-[#98B2A6] truncate">{so ? 'Yoolka' : 'Target'}</div>
                      <div className="font-bold text-[#202A25] dark:text-[#ECF4EF] truncate">
                        {card.target} {card.unit}
                      </div>
                    </div>
                    <div className={`rounded-lg ${card.accentBg} px-2 py-1.5 min-w-0`}>
                      <div className="text-[#5C6B63] dark:text-[#98B2A6] truncate">{so ? 'Hadhay' : 'Left'}</div>
                      <div className={`font-bold ${card.accentText} truncate`}>
                        {remaining} {card.unit}
                      </div>
                    </div>
                  </div>
                </div>
              </WellnessCard>
            );
          })}
        </div>
      </section>

      {/* E. TODAY'S MEALS PREVIEW — 3 Visually Distinct Meal Cards (Quraac, Qado, Casho) */}
      <section aria-label={so ? 'Cuntooyinka Maanta' : 'Today’s Meals'} className="space-y-3.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xs font-extrabold tracking-[0.14em] uppercase text-[#16A36A] dark:text-[#34D399]">
              {so ? 'CUNTOOYINKA MAANTA' : 'TODAY’S MEALS'}
            </h2>
            <p className="text-base sm:text-lg font-extrabold text-[#123D2B] dark:text-[#ECF4EF] mt-0.5">
              {so ? 'Quraac, Qado iyo Casho' : 'Breakfast, Lunch & Dinner'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cuntada')}
            className="text-xs font-bold text-[#16A36A] dark:text-[#34D399] hover:text-[#123D2B] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>{so ? 'Dhammaan Cuntooyinka' : 'Full Meal Menu'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5">
          {mealPreviews.map(({ slot, labelSo, labelEn, timeRange, entry, eaten, img }) => (
            <article
              key={slot}
              className="rounded-2xl bg-white dark:bg-[#11201A] border border-[#E4EAE6] dark:border-[#20362D] shadow-[0_2px_12px_rgba(18,61,43,0.05)] dark:shadow-none overflow-hidden flex flex-col group transition hover:border-[#16A36A]/45"
            >
              {/* Authentic Somali Meal Photo */}
              <div className="relative aspect-[16/10] w-full overflow-hidden">
                <FoodPhotoFrame
                  src={img.src}
                  alt={so ? img.altSo : img.altEn}
                  className="w-full h-full"
                  imgClassName="transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#123D2B]/75 via-transparent to-transparent"
                />
                <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2 text-white">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#E8B86D]">
                      {so ? labelSo : labelEn}
                    </div>
                    <div className="text-[11px] text-white/90 font-mono-tabular">{timeRange}</div>
                  </div>
                  {eaten && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#16A36A] text-white px-2.5 py-1 rounded-lg">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{so ? 'La cunay' : 'Done'}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Card Body */}
              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <h3 className="text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF] leading-snug line-clamp-2">
                    {entry ? entry.title : so ? 'Cunto dooro' : 'Choose a meal'}
                  </h3>
                  {entry ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-tabular text-[#5C6B63] dark:text-[#98B2A6]">
                      <span className="font-bold text-[#202A25] dark:text-[#ECF4EF]">{entry.totalGrams} g</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-bold text-[#16A36A] dark:text-[#34D399]">
                        <Flame className="w-3.5 h-3.5" />
                        {entry.kcalApprox} kcal
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6]">
                      {so
                        ? 'Taabo si aad uga doorato liiska cuntooyinka Soomaaliga.'
                        : 'Tap to choose from the Somali food catalog.'}
                    </p>
                  )}
                </div>

                {entry && (
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F8FAF8] dark:bg-[#162821] border border-[#EDF2EE] dark:border-[#243B31] p-2 text-center font-mono-tabular text-[11px]">
                    <div>
                      <div className="text-[#5C6B63] dark:text-[#98B2A6]">{so ? 'Borotiin' : 'Protein'}</div>
                      <div className="font-bold text-[#123D2B] dark:text-[#ECF4EF]">{entry.pGrams}g</div>
                    </div>
                    <div>
                      <div className="text-[#5C6B63] dark:text-[#98B2A6]">{so ? 'Karb' : 'Carbs'}</div>
                      <div className="font-bold text-[#123D2B] dark:text-[#ECF4EF]">{entry.cGrams}g</div>
                    </div>
                    <div>
                      <div className="text-[#5C6B63] dark:text-[#98B2A6]">{so ? 'Dufan' : 'Fat'}</div>
                      <div className="font-bold text-[#123D2B] dark:text-[#ECF4EF]">{entry.fGrams}g</div>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onOpenMealSlot(slot)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F5F4EF] dark:bg-[#172C24] hover:bg-[#123D2B] text-[#123D2B] dark:text-[#ECF4EF] hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <span>
                    {entry
                      ? so
                        ? `Fur ${labelSo}`
                        : `Open ${labelEn}`
                      : so
                        ? `Dooro ${labelSo}`
                        : `Choose ${labelEn}`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* B2. Energy & Recovery Science Card (Sleep + Water + Protein + 4-Week Cycle) */}
      <EnergyRecoveryCard
        lang={lang}
        sleepHours={sleepHours}
        waterGlasses={waterGlasses}
        waterTargetGlasses={targets.waterTargetGlasses}
        consumedKcal={consumedSummary.kcal}
        targetKcal={Math.round(targets.targetCalories)}
        consumedProteinG={consumedSummary.protein}
        targetProteinG={Math.round(targets.proteinGrams)}
        adaptedWorkout={adaptedWorkout}
      />

      {/* C & D. DAILY HABITS + TODAY'S STATIC WORKOUT (Stacked Mobile Cards) */}
      <div className="space-y-5">
        {/* C. Daily Habits (Water, Sleep, Daily Activity, Meal Completion) */}
        <WellnessCard className="space-y-4 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[11px] font-extrabold tracking-[0.12em] uppercase text-[#16A36A] dark:text-[#34D399]">
                {so ? 'CAADOOYINKA MAANTA' : 'DAILY HABITS'}
              </h2>
              <p className="text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF] mt-0.5">
                {so ? 'Biyo, Hurdo & Cunto' : 'Hydration, Sleep & Meals'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('maanta')}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F5F4EF] dark:bg-[#172C24] hover:bg-[#EAE8DF] text-[#123D2B] dark:text-[#ECF4EF] text-xs font-bold whitespace-nowrap transition"
            >
              {so ? 'Cusboonaysii' : 'Log Today'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Water */}
            <div className="rounded-xl bg-[#F8FAF8] dark:bg-[#162821] border border-[#E4EAE6] dark:border-[#243B31] p-3 flex flex-col justify-between gap-2.5 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#123D2B] dark:text-[#ECF4EF] min-w-0">
                  <Droplets className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
                  <span className="truncate">{so ? 'Biyo' : 'Water'}</span>
                </div>
                <button
                  type="button"
                  onClick={onQuickWaterAdd}
                  className="min-h-[28px] px-2 py-0.5 rounded-lg bg-[#16A36A] hover:bg-[#128A59] text-white text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0 transition"
                >
                  <Plus className="w-3 h-3" />
                  <span>250ml</span>
                </button>
              </div>
              <div className="font-mono-tabular">
                <div className="text-lg font-extrabold text-[#123D2B] dark:text-[#ECF4EF] leading-tight">
                  {(waterMl / 1000).toFixed(2)} L
                </div>
                <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6] truncate">
                  / {(targets.waterTargetMl / 1000).toFixed(1)} L · {waterGlasses} {so ? 'koob' : 'cups'}
                </div>
              </div>
              <ProgressBar percent={waterPct} tone="green" heightClass="h-1.5" />
            </div>

            {/* Sleep */}
            <div className="rounded-xl bg-[#F8FAF8] dark:bg-[#162821] border border-[#E4EAE6] dark:border-[#243B31] p-3 flex flex-col justify-between gap-2.5 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#123D2B] dark:text-[#ECF4EF] min-w-0">
                  <Moon className="w-3.5 h-3.5 text-[#123D2B] dark:text-[#E8B86D] shrink-0" />
                  <span className="truncate">{so ? 'Hurdo' : 'Sleep'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('maanta', 'checkin-section-sleep')}
                  className="text-[10px] font-bold text-[#16A36A] dark:text-[#34D399] hover:underline shrink-0"
                >
                  {so ? 'Geli' : 'Edit'}
                </button>
              </div>
              <div className="font-mono-tabular">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-lg font-extrabold text-[#123D2B] dark:text-[#ECF4EF] leading-tight">
                    {sleepHours > 0 ? `${sleepHours} h` : '—'}
                  </span>
                  {todayTracker.sleepSource === 'google_fit' && (
                    <span className="text-[9px] font-extrabold text-[#16A36A] dark:text-[#34D399] bg-[#EFFAF4] dark:bg-[#143025] border border-[#BCE6D1] dark:border-[#1E523B] px-1.5 py-0.5 rounded-md truncate">
                      Google Sleep
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6] truncate">
                  {sleepHours > 0
                    ? so
                      ? '/ 8 saac yool'
                      : '/ 8 hrs goal'
                    : so
                      ? 'Weli lama gelin'
                      : 'Not logged'}
                </div>
              </div>
              <ProgressBar percent={sleepPct} tone="deep" heightClass="h-1.5" />
            </div>

            {/* Meal Completion */}
            <div className="rounded-xl bg-[#F8FAF8] dark:bg-[#162821] border border-[#E4EAE6] dark:border-[#243B31] p-3 flex flex-col justify-between gap-2.5 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#123D2B] dark:text-[#ECF4EF] min-w-0">
                  <Utensils className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
                  <span className="truncate">{so ? 'Cuntada' : 'Meals'}</span>
                </div>
                <span className="text-[11px] font-bold font-mono-tabular text-[#16A36A] dark:text-[#34D399] shrink-0">
                  {mealsDoneCount}/3
                </span>
              </div>
              <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] leading-snug">
                {mealsDoneCount === 3
                  ? so
                    ? '3-da waqti waa la dhammeeyey.'
                    : 'All 3 meals done.'
                  : so
                    ? `${3 - mealsDoneCount} waqti ayaa haray.`
                    : `${3 - mealsDoneCount} meal(s) left.`}
              </div>
              <ProgressBar percent={(mealsDoneCount / 3) * 100} tone="green" heightClass="h-1.5" />
            </div>

            {/* Daily Activity / Check-in Progress */}
            <div className="rounded-xl bg-[#F8FAF8] dark:bg-[#162821] border border-[#E4EAE6] dark:border-[#243B31] p-3 flex flex-col justify-between gap-2.5 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#123D2B] dark:text-[#ECF4EF] min-w-0">
                  <Activity className="w-3.5 h-3.5 text-[#D49A45] shrink-0" />
                  <span className="truncate">{so ? 'Xogta Maanta' : 'Activity'}</span>
                </div>
                <span className="text-[11px] font-bold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF] shrink-0">
                  {validation.completedCount}/{validation.requiredCount}
                </span>
              </div>
              <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] leading-snug">
                {validation.isComplete
                  ? so
                    ? 'Xogta maanta way dhammaystiran tahay.'
                    : 'Daily check-in complete.'
                  : so
                    ? 'Buuxi xogta dhiman maanta.'
                    : 'Complete daily check-in.'}
              </div>
              <ProgressBar percent={activityPct} tone="gold" heightClass="h-1.5" />
            </div>
          </div>

          {/* Direct Google Sleep Connect & Sync Strip */}
          {onOpenGoogleSleep && (
            <div className="rounded-xl bg-[#F5F4EF] dark:bg-[#162821] border border-[#E4EAE6] dark:border-[#243B31] p-3 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#123D2B] text-[#E8B86D] flex items-center justify-center shrink-0">
                  <Moon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF] truncate">
                    {googleSleepConnected
                      ? so
                        ? 'Google Sleep waa ku xiran yahay'
                        : 'Google Sleep Connected'
                      : so
                        ? 'Google Sleep · Hurdo Otomaatig'
                        : 'Google Sleep · Auto Sync'}
                  </div>
                  <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6] truncate">
                    {googleSleepConnected && googleSleepEmail
                      ? googleSleepEmail
                      : so
                        ? 'Ka soo akhri warbixinta hurdada Google Fit'
                        : 'Read sleep reports from Google Fit'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenGoogleSleep}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0 transition ${
                  googleSleepConnected
                    ? 'bg-[#EFFAF4] dark:bg-[#143025] border border-[#16A36A] text-[#123D2B] dark:text-[#ECF4EF]'
                    : 'bg-[#16A36A] hover:bg-[#128A59] text-white'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {googleSleepConnected
                    ? so
                      ? 'Soo Jiid'
                      : 'Sync'
                    : so
                      ? 'Ku Xir Google'
                      : 'Connect'}
                </span>
              </button>
            </div>
          )}
        </WellnessCard>

        {/* D. Today's Prescribed Workout — Modern Athletic Showcase Card */}
        <article className="rounded-3xl bg-gradient-to-br from-[#071A12] via-[#0D2B1F] to-[#123D2B] border border-[#1E4A37] shadow-[0_14px_34px_-16px_rgba(7,26,18,0.65)] overflow-hidden flex flex-col text-white">
          {/* Seamless Full-Bleed Visual Stage */}
          <div className="relative h-48 w-full overflow-hidden bg-[#071A12]">
            <img
              src={workoutPreviewImg}
              alt={so ? workoutTitleSo || 'Jimicsiga Maanta' : workoutTitleEn || 'Today’s Workout'}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-90"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#071A12] via-[#071A12]/45 to-[#071A12]/25"
            />

            {/* Top Clean Metadata Row */}
            <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#E8B86D] tracking-wide">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{so ? 'Jadwal Go’an · FitPlan' : 'Prescribed · FitPlan'}</span>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1 rounded-lg backdrop-blur-md ${
                  workoutCompleted
                    ? 'bg-[#16A36A] text-white'
                    : workoutSkipped
                      ? 'bg-[#D97706] text-white'
                      : 'bg-white/15 border border-white/20 text-white'
                }`}
              >
                {workoutCompleted && <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>
                  {workoutCompleted
                    ? so
                      ? 'La dhammeeyey'
                      : 'Completed'
                    : workoutSkipped
                      ? so
                        ? 'La dhaafay'
                        : 'Skipped'
                      : workoutRest
                        ? so
                          ? 'Nasasho'
                          : 'Recovery'
                        : so
                          ? 'Diyaar Maanta'
                          : 'Ready Today'}
                </span>
              </span>
            </div>

            {/* Bottom Anchored Workout Headline */}
            <div className="absolute bottom-3 left-4 right-4">
              <div className="text-[11px] font-bold text-[#34D399]">
                {so ? 'Jimicsiga Maanta' : 'Today’s Workout'}
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold leading-tight tracking-tight text-white text-balance mt-0.5">
                {so
                  ? workoutTitleSo || adaptedWorkout.intensityLabelSo
                  : workoutTitleEn || adaptedWorkout.intensityLabelEn}
              </h3>
            </div>
          </div>

          {/* Sleek Athletic Body & Hairline-Divided Metrics */}
          <div className="p-4 sm:p-5 pt-3 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              {/* Hairline-divided 3-metric athletic bar */}
              <div className="grid grid-cols-3 divide-x divide-white/12 border-y border-white/12 py-2.5 font-mono-tabular">
                <div className="pr-2">
                  <div className="text-[10px] text-[#9BC0AE]">{so ? 'Muddada' : 'Duration'}</div>
                  <div className="text-sm font-extrabold text-white mt-0.5 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                    <span>
                      {adaptedWorkout.adjustedDurationMin} {so ? 'daq' : 'min'}
                    </span>
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-[10px] text-[#9BC0AE]">{so ? 'Jimicsi' : 'Exercises'}</div>
                  <div className="text-sm font-extrabold text-white mt-0.5 flex items-center gap-1">
                    <Dumbbell className="w-3.5 h-3.5 text-[#E8B86D] shrink-0" />
                    <span>{adaptedWorkout.exercises.length}</span>
                  </div>
                </div>
                <div className="pl-3">
                  <div className="text-[10px] text-[#9BC0AE]">{so ? 'Xaaladda' : 'Intensity'}</div>
                  <div className="text-xs font-extrabold text-[#E8B86D] mt-1 truncate">
                    {workoutCompleted
                      ? so
                        ? '100% Guul'
                        : '100% Done'
                      : workoutRest
                        ? so
                          ? 'Fudud'
                          : 'Light'
                        : so
                          ? 'Firfircoon'
                          : 'Active'}
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#C7DDD2] leading-relaxed">
                {so ? adaptedWorkout.explanationSo : adaptedWorkout.explanationEn}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('jimicsiga')}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#16A36A] hover:bg-[#19B878] active:scale-[0.98] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_8px_22px_-6px_rgba(22,163,106,0.55)] transition-all"
            >
              <span>
                {workoutCompleted
                  ? so
                    ? 'Eeg Faahfaahinta Jimicsiga'
                    : 'View Completed Workout'
                  : so
                    ? 'Bilow Jimicsiga Maanta'
                    : 'Start Today’s Workout'}
              </span>
              <ArrowRight className="w-4 h-4 text-[#FDE68A]" />
            </button>
          </div>
        </article>
      </div>

      {/* Weekly Progress Overview (Preserves existing Mon–Sun real-data strip & chart) */}
      <WeeklyProgressSection
        lang={lang}
        weekly={weeklyProgress}
        onChangeWeekOffset={onChangeWeekOffset}
        onNavigate={onNavigate}
      />

      {/* Quiet Support Entry Point */}
      <div className="flex items-center justify-between pt-1 text-xs text-[#5C6B63] dark:text-[#98B2A6]">
        <span>FitPlan Somalia</span>
        <button
          type="button"
          onClick={onOpenSupport}
          className="inline-flex items-center gap-1.5 font-bold text-[#123D2B] dark:text-[#ECF4EF] hover:text-[#16A36A] min-h-[40px] px-2 transition"
        >
          <HelpCircle className="w-4 h-4" />
          <span>{so ? 'Caawimaad / La xiriir FitPlan' : 'Help / Contact FitPlan'}</span>
        </button>
      </div>
    </div>
  );
}
