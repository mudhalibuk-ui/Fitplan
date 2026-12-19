import React from 'react';
import {
  AlertCircle,
  Bell,
  ChevronRight,
  Clock,
  Droplets,
  Dumbbell,
  LifeBuoy,
  Scale,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import type { SyncedCatalogPlanSnapshot } from '../../lib/fitplanDomain';
import type {
  AdaptedDailyWorkoutPlan,
  CustomerProgressSummary,
  DailyCheckinValidationResult,
  DashboardHeroContext,
  ExtendedDayTrackerEntry,
  WeeklyProgressSummary,
} from '../../lib/fitplanSmartExperience';
import type { AppLanguage, CustomerNavTab, SavedUnlockedBook } from '../../lib/customerStore';
import { ProgressBar, ProgressRing, SemanticBanner, WellnessCard } from './ui';
import { DashboardHeroBanner } from './DashboardHeroBanner';
import { WeeklyProgressSection } from './WeeklyProgressSection';

interface DashboardViewProps {
  lang: AppLanguage;
  book: SavedUnlockedBook | null;
  todayDayNum: number;
  todayDateIso: string;
  todayTracker: ExtendedDayTrackerEntry;
  snapshot: SyncedCatalogPlanSnapshot;
  targets: {
    targetCalories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    waterTargetGlasses: number;
    waterTargetMl: number;
    totalDays: number;
  };
  hero: DashboardHeroContext;
  weeklyProgress: WeeklyProgressSummary;
  onChangeWeekOffset: (nextOffset: number) => void;
  adaptedWorkout: AdaptedDailyWorkoutPlan;
  validation: DailyCheckinValidationResult;
  progress: CustomerProgressSummary;
  nextActivity: { labelSo: string; labelEn: string; time: string; tab: CustomerNavTab };
  onNavigate: (tab: CustomerNavTab, sectionId?: string) => void;
  onQuickWaterAdd: () => void;
  onOpenSupport: () => void;
  onOpenClassicOnboarding: () => void;
  onExportPdf: () => void;
}

export function DashboardView({
  lang,
  book,
  todayTracker,
  snapshot,
  targets,
  hero,
  weeklyProgress,
  onChangeWeekOffset,
  adaptedWorkout,
  validation,
  progress,
  nextActivity,
  onNavigate,
  onQuickWaterAdd,
  onOpenSupport,
  onOpenClassicOnboarding,
  onExportPdf,
}: DashboardViewProps) {
  const so = lang === 'so';
  const noDataText = so ? 'Xog lama hayo' : 'No data recorded';

  const plannedMealsCount = Math.max(
    1,
    snapshot.daySlots.filter((s) => !s.isEmpty).length || snapshot.frequency,
  );
  const completedMealsCount =
    (todayTracker.breakfast ? 1 : 0) +
    (todayTracker.lunch ? 1 : 0) +
    (todayTracker.dinner ? 1 : 0) +
    (todayTracker.snacks ? 1 : 0);
  const remainingMealsCount = Math.max(0, plannedMealsCount - completedMealsCount);
  const mealsPct = Math.min(100, Math.round((completedMealsCount / plannedMealsCount) * 100));

  const waterGlasses = Math.max(0, Number(todayTracker.waterGlasses) || 0);
  const waterDoneMl = waterGlasses * 250;
  const waterRemainingMl = Math.max(0, targets.waterTargetMl - waterDoneMl);
  const waterPct = Math.min(100, Math.round((waterDoneMl / Math.max(250, targets.waterTargetMl)) * 100));

  const workoutStatus =
    todayTracker.workoutLog?.status ||
    todayTracker.dailyCheckin?.workoutStatus ||
    (todayTracker.workout ? 'completed' : 'pending');
  const workoutDone = workoutStatus === 'completed';

  const recoveryRaw = todayTracker.dailyCheckin?.recoveryStatus || null;
  const recoveryText =
    recoveryRaw === 'good'
      ? so ? 'Wanaagsan' : 'Good'
      : recoveryRaw === 'moderate'
        ? so ? 'Dhexdhexaad' : 'Moderate'
        : recoveryRaw === 'poor'
          ? so ? 'Hooseysa — nasasho mudan' : 'Low — rest advised'
          : noDataText;

  const sleepHours = Number(todayTracker.dailyCheckin?.sleepHours ?? todayTracker.sleepHours ?? 0);
  const recentRows = progress.historyRows.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* 2. DYNAMIC FITPLAN HERO BANNER */}
      <DashboardHeroBanner
        lang={lang}
        hero={hero}
        onNavigate={onNavigate}
        onExportPdf={onExportPdf}
      />

      {/* High-visibility compact jump alert when required check-in fields are incomplete */}
      {validation.showRedWarning && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#7F1D1D]">
              <strong className="font-extrabold">
                {so ? validation.headlineSo : validation.headlineEn}
              </strong>{' '}
              <span className="text-[#991B1B]">
                — {so
                  ? `${validation.missingRequiredFields.length} xog oo waajib ah ayaa maanta kaa dhiman.`
                  : `${validation.missingRequiredFields.length} required daily fields are still missing.`}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onNavigate('maanta', validation.missingRequiredFields[0]?.sectionId)
            }
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold whitespace-nowrap self-start sm:self-auto transition"
          >
            {so ? 'Dhammaystir Maanta →' : 'Complete Today →'}
          </button>
        </div>
      )}

      {/* 3. TODAY'S NUTRITION AND WORKOUT SUMMARY */}
      <section aria-label={so ? 'Soo koobidda cuntada iyo jimicsiga maanta' : 'Today’s Nutrition and Workout Summary'} className="space-y-4">
        {/* Compact Daily Target Strip */}
        <WellnessCard className="py-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <div className="text-xs text-[#64748B]">
                {so ? 'Bartilmaameedka Kalooriga' : 'Daily Calorie Target'}
              </div>
              <div className="text-lg sm:text-xl font-bold text-[#0F2438] font-mono-tabular mt-0.5">
                {targets.targetCalories} kcal
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">
                {so ? 'Bartilmaameedka Borotiinka' : 'Daily Protein Target'}
              </div>
              <div className="text-lg sm:text-xl font-bold text-[#0F2438] font-mono-tabular mt-0.5">
                {targets.proteinGrams} g
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">{so ? 'Hurdada Maanta' : 'Sleep Logged'}</div>
              <div className="text-lg sm:text-xl font-bold text-[#0F2438] font-mono-tabular mt-0.5">
                {sleepHours > 0 ? `${sleepHours} h` : noDataText}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">{so ? 'Soo Kabashada' : 'Recovery'}</div>
              <div className="text-base sm:text-lg font-bold text-[#0F2438] mt-0.5 truncate">
                {recoveryText}
              </div>
            </div>
          </div>
        </WellnessCard>

        {/* Four Daily Summary Cards: Cuntada, Biyaha, Jimicsiga, Miisaanka */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Cuntada */}
          <WellnessCard className="flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F2438]">
                  <Utensils className="w-4 h-4 text-[#0F9D6E]" />
                  <span>{so ? 'Cuntada Maanta' : 'Today’s Meals'}</span>
                </div>
                <div className="text-2xl font-extrabold text-[#0F2438] font-mono-tabular">
                  {completedMealsCount} / {plannedMealsCount}
                </div>
                <div className="text-xs text-[#64748B]">
                  {so
                    ? `La qorsheeyey: ${plannedMealsCount} · Dhammaystay: ${completedMealsCount} · Haray: ${remainingMealsCount}`
                    : `Planned: ${plannedMealsCount} · Completed: ${completedMealsCount} · Remaining: ${remainingMealsCount}`}
                </div>
              </div>
              <ProgressRing percent={mealsPct} color="#0F9D6E" />
            </div>
            <div className="space-y-3">
              <ProgressBar percent={mealsPct} tone="green" />
              <div className="flex items-center justify-between gap-2 text-xs text-[#475569]">
                <span className="font-mono-tabular">
                  {Math.round(snapshot.dailyTotals.kcal)} kcal · {snapshot.dailyTotals.proteinG}g P
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('cuntada')}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg text-[#0F9D6E] hover:bg-[#ECFDF5] font-bold transition whitespace-nowrap"
                >
                  {so ? 'Beddel / Arag Cuntada →' : 'View / Swap Meals →'}
                </button>
              </div>
            </div>
          </WellnessCard>

          {/* Biyaha */}
          <WellnessCard className="flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F2438]">
                  <Droplets className="w-4 h-4 text-[#0284C7]" />
                  <span>{so ? 'Biyaha Maanta' : 'Today’s Water'}</span>
                </div>
                <div className="text-2xl font-extrabold text-[#0F2438] font-mono-tabular">
                  {(waterDoneMl / 1000).toFixed(2)} L
                  <span className="text-sm font-medium text-[#64748B]">
                    {' '}/ {(targets.waterTargetMl / 1000).toFixed(1)} L
                  </span>
                </div>
                <div className="text-xs text-[#64748B]">
                  {waterRemainingMl > 0
                    ? so
                      ? `Kuu haray: ${(waterRemainingMl / 1000).toFixed(2)} L (${waterGlasses}/${targets.waterTargetGlasses} koob)`
                      : `Remaining: ${(waterRemainingMl / 1000).toFixed(2)} L (${waterGlasses}/${targets.waterTargetGlasses} cups)`
                    : so
                      ? 'Bartilmaameedka biyaha maanta waad gaartay!'
                      : 'Today’s water target reached!'}
                </div>
              </div>
              <ProgressRing percent={waterPct} color="#0284C7" />
            </div>
            <div className="space-y-3">
              <ProgressBar percent={waterPct} tone={waterPct >= 100 ? 'green' : 'navy'} />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onQuickWaterAdd}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F2438] hover:bg-[#1A3752] text-white text-xs font-bold transition whitespace-nowrap"
                >
                  {so ? '+ Ku dar 1 Koob (250ml)' : '+ Add 1 Cup (250ml)'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('maanta', 'checkin-section-water')}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg text-[#475569] hover:text-[#0F2438] text-xs font-semibold whitespace-nowrap"
                >
                  {so ? 'Faahfaahin →' : 'Details →'}
                </button>
              </div>
            </div>
          </WellnessCard>

          {/* Jimicsiga */}
          <WellnessCard className="flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F2438]">
                  <Dumbbell className="w-4 h-4 text-[#0F9D6E]" />
                  <span>{so ? 'Jimicsiga Maanta' : 'Today’s Workout'}</span>
                </div>
                <span className="text-xs font-semibold text-[#475569]">
                  {workoutDone
                    ? so ? 'La dhammeeyey' : 'Completed'
                    : workoutStatus === 'skipped'
                      ? so ? 'La dhaafay' : 'Skipped'
                      : so ? 'Weli dhiman' : 'Planned'}
                </span>
              </div>
              <div className="text-lg font-bold text-[#0F2438]">
                {so ? adaptedWorkout.intensityLabelSo : adaptedWorkout.intensityLabelEn}
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                {so ? adaptedWorkout.explanationSo : adaptedWorkout.explanationEn}
              </p>
            </div>
            <div className="pt-2 border-t border-[#E8ECEA] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#64748B] font-mono-tabular">
                {adaptedWorkout.adjustedDurationMin} {so ? 'daqiiqo' : 'min'} · {so ? 'Soo kabasho:' : 'Recovery:'} {recoveryText}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('jimicsiga')}
                className="min-h-[40px] px-3 py-1.5 rounded-lg text-[#0F9D6E] hover:bg-[#ECFDF5] font-bold whitespace-nowrap"
              >
                {workoutDone
                  ? so ? 'Eeg Xogta →' : 'View Log →'
                  : so ? 'Bilow Jimicsiga →' : 'Start Workout →'}
              </button>
            </div>
          </WellnessCard>

          {/* Miisaanka */}
          <WellnessCard className="flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F2438]">
                <Scale className="w-4 h-4 text-[#0F2438]" />
                <span>{so ? 'Miisaanka' : 'Weight'}</span>
              </div>
              {progress.currentWeightKg !== null ? (
                <>
                  <div className="flex items-baseline gap-3">
                    <span className="text-2xl font-extrabold text-[#0F2438] font-mono-tabular">
                      {progress.currentWeightKg} kg
                    </span>
                    {progress.weightChangeKg !== null && (
                      <span className="text-xs font-bold text-[#0F9D6E] font-mono-tabular">
                        {progress.weightChangeKg > 0 ? `+${progress.weightChangeKg}` : progress.weightChangeKg} kg
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#64748B] font-mono-tabular">
                    {so ? 'Bilowga:' : 'Start:'} {progress.startingWeightKg ?? '—'} kg
                    {progress.targetWeightKg ? ` · ${so ? 'Yoolka:' : 'Target:'} ${progress.targetWeightKg} kg` : ''}
                  </div>
                </>
              ) : (
                <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
                  {so
                    ? 'Xog lama hayo — miisaankaagu ma aha mid maalin walba khasab ah, waad geli kartaa marka aad diyaar tahay.'
                    : 'No weight recorded yet — daily weigh-ins are optional whenever convenient.'}
                </p>
              )}
            </div>
            <div className="pt-2 border-t border-[#E8ECEA] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#64748B]">
                {progress.loggedDaysCount > 0
                  ? so
                    ? `${progress.loggedDaysCount} maalmood oo la kaydiyey`
                    : `${progress.loggedDaysCount} days recorded`
                  : noDataText}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('horumarkayga')}
                className="min-h-[40px] px-3 py-1.5 rounded-lg text-[#0F9D6E] hover:bg-[#ECFDF5] font-bold whitespace-nowrap"
              >
                {so ? 'Arag Horumarka →' : 'View Progress →'}
              </button>
            </div>
          </WellnessCard>
        </div>
      </section>

      {/* 4. DAILY REMINDERS AND NEXT SCHEDULED ACTIVITY */}
      <WellnessCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] text-[#0F9D6E] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#64748B]">
              {so ? 'Hawlaha xiga & Xusuusinta maanta' : 'Daily reminders & next scheduled activity'} ·{' '}
              <span className="font-mono-tabular font-semibold text-[#0F2438]">{nextActivity.time}</span>
            </div>
            <div className="text-base font-bold text-[#0F2438] mt-0.5 truncate">
              {so ? nextActivity.labelSo : nextActivity.labelEn}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('profile', 'reminders-section')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] text-[#0F2438] hover:bg-[#F7F8F5] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Bell className="w-4 h-4 text-[#475569]" />
            <span>{so ? 'Xusuusinta' : 'Reminders'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate(nextActivity.tab)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F2438] text-white hover:bg-[#19354F] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>{so ? 'Hadda arag' : 'View now'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </WellnessCard>

      {/* 5. WEEKLY PROGRESS (HORUMARKA TODDOBAADKA) */}
      <WeeklyProgressSection
        lang={lang}
        weekly={weeklyProgress}
        onChangeWeekOffset={onChangeWeekOffset}
        onNavigate={onNavigate}
      />

      {/* 6. IMPORTANT CHECK-IN WARNINGS & PROFILE LINKING */}
      <div className="space-y-4">
        {validation.showRedWarning && (
          <SemanticBanner
            tone="red"
            title={so ? validation.headlineSo : validation.headlineEn}
            body={so ? validation.bodySo : validation.bodyEn}
          >
            <ul className="mt-2 space-y-1 text-xs sm:text-sm">
              {validation.missingRequiredFields.map((item) => (
                <li key={item.fieldKey}>· {so ? item.messageSo : item.messageEn}</li>
              ))}
            </ul>
            <div className="pt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onNavigate('maanta', validation.missingRequiredFields[0]?.sectionId)
                }
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-bold transition whitespace-nowrap"
              >
                {so ? 'Dib ugu noqo foomka' : 'Return to check-in form'}
              </button>
              <button
                type="button"
                onClick={onOpenSupport}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#FCA5A5] text-[#991B1B] hover:bg-[#FEF2F2] text-xs sm:text-sm font-bold transition whitespace-nowrap"
              >
                {so ? 'La xiriir FitPlan' : 'Contact FitPlan'}
              </button>
            </div>
          </SemanticBanner>
        )}

        {!book && (
          <SemanticBanner
            tone="amber"
            title={so ? 'Xogtaada shakhsiga ah weli lama diiwaangelin' : 'Your personal profile is not linked yet'}
            body={
              so
                ? 'FitPlan ma sameeyo tirooyin been abuur ah. Bilow qiimeynta 2-daqiiqo ah ama soo celi QR Pass-kaaga si aad u aragto miisaankaaga bilowga, tirada maalmaha qorshahaaga, iyo jadwalkaaga buuxa.'
                : 'FitPlan never invents progress data. Complete your 2-minute setup or restore your QR Pass to sync your starting weight, plan duration, and full schedule.'
            }
          >
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onOpenClassicOnboarding}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F2438] text-white text-xs sm:text-sm font-bold whitespace-nowrap"
              >
                {so ? 'Bilow Qiimeynta / Soo Celi Pass' : 'Start Setup / Restore Pass'}
              </button>
            </div>
          </SemanticBanner>
        )}
      </div>

      {/* 7. RECENT ACTIVITY AND PROGRESS */}
      <WellnessCard className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0F2438]">
            <TrendingUp className="w-4 h-4 text-[#0F9D6E]" />
            <span>{so ? 'Dhaqdhaqaaqii & Horumarkii Ugu Dambeeyey' : 'Recent Activity & Progress'}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('horumarkayga')}
            className="min-h-[38px] px-3 py-1 rounded-lg text-xs font-bold text-[#0F9D6E] hover:bg-[#ECFDF5] whitespace-nowrap"
          >
            {so ? 'Taariikhda Oo Dhan →' : 'Full History →'}
          </button>
        </div>

        {recentRows.length > 0 ? (
          <div className="divide-y divide-[#EEF2F0]">
            {recentRows.map((row) => (
              <div
                key={`recent-${row.dayNum}-${row.dateIso}`}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-bold text-[#0F2438] font-mono-tabular">{row.dateIso}</span>
                  <span className="text-[#64748B] ml-2">
                    {so ? `Maalinta ${row.dayNum}aad` : `Day ${row.dayNum}`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[#475569] font-mono-tabular">
                  <span>
                    {so ? 'Cunto:' : 'Meals:'} {row.mealsCompletedCount}
                  </span>
                  <span>
                    {so ? 'Biyo:' : 'Water:'} {(row.waterGlasses * 0.25).toFixed(1)}L
                  </span>
                  <span>
                    {row.workoutStatus === 'completed'
                      ? so ? 'Jimicsi ✓' : 'Workout ✓'
                      : row.workoutStatus === 'skipped'
                        ? so ? 'La dhaafay' : 'Skipped'
                        : '—'}
                  </span>
                  {row.weightKg !== null && <span>{row.weightKg} kg</span>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs sm:text-sm text-[#64748B]">
            {noDataText} —{' '}
            {so
              ? 'Marka aad diiwaangeliso cuntadaada, biyaha, ama jimicsigaaga, taariikhdaada dhabta ah ayaa halkan ka muuqan doonta.'
              : 'Once you log meals, water, or workouts, your real daily activity history will appear here.'}
          </p>
        )}
      </WellnessCard>

      {/* 8. CUSTOMER SUPPORT ENTRY */}
      <WellnessCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F8FAF9]">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#0F2438] text-white flex items-center justify-center shrink-0">
            <LifeBuoy className="w-5 h-5 text-[#34D399]" />
          </div>
          <div className="space-y-0.5">
            <div className="text-sm font-bold text-[#0F2438]">
              {so ? 'Caawimaad & Taageerada FitPlan' : 'FitPlan Customer Support'}
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              {so
                ? 'Ma qabtaa su’aal ku saabsan qorshahaaga cuntada, jimicsiga, ama QR Pass-kaaga? Kooxda FitPlan way kaa caawin kartaa.'
                : 'Questions about your meal plan, daily workout, or QR Pass? Reach FitPlan support anytime.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSupport}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#0F2438] text-[#0F2438] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
        >
          <span>{so ? 'La xiriir FitPlan' : 'Contact FitPlan'}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </WellnessCard>
    </div>
  );
}
