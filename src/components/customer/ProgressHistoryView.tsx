import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  RefreshCw,
  Scale,
  TrendingDown,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import {
  resolveSectionHeroImage,
  type CustomerProgressSummary,
  type ExtendedDayTrackerEntry,
  type WeeklyProgressSummary,
} from '../../lib/fitplanSmartExperience';
import type { AppLanguage, CustomerNavTab } from '../../lib/customerStore';
import { ProgressBar, ProgressRing, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';
import { ProgressCelebrationCard } from './ProgressCelebrationCard';
import { WeeklyProgressSection } from './WeeklyProgressSection';
import {
  WeeklyCheckInAutoAdjustCard,
  type WeeklyCheckinSubmitPayload,
} from './WeeklyCheckInAutoAdjustCard';

interface ProgressHistoryViewProps {
  lang: AppLanguage;
  progress: CustomerProgressSummary;
  weeklyProgress?: WeeklyProgressSummary;
  onChangeWeekOffset?: (nextOffset: number) => void;
  onNavigate?: (tab: CustomerNavTab, sectionId?: string) => void;
  waterTargetGlasses: number;
  onOpenGoogleSleep?: () => void;
  googleSleepConnected?: boolean;
  googleSleepEmail?: string;
  allTrackers?: Record<string, ExtendedDayTrackerEntry>;
  todayDayNum?: number;
  userGoal?: string;
  customerName?: string;
  targetDailyCalories?: number;
  appliedCalorieAdjustmentKcal?: number;
  onSaveWeeklyCheckin?: (payload: WeeklyCheckinSubmitPayload) => void;
  onApplyCalorieAdjustment?: (deltaKcal: number) => void;
}

interface WeekComparisonStats {
  weekNum: number;
  daysLogged: number;
  avgWeightKg: number | null;
  workoutsDone: number;
  avgWaterGlasses: number | null;
  avgSleepHours: number | null;
  mealAdherencePct: number | null;
}

function computeWeekComparisonStats(
  weekNum: number,
  entries: ExtendedDayTrackerEntry[],
): WeekComparisonStats {
  let weightSum = 0;
  let weightCount = 0;
  let workoutsDone = 0;
  let waterSum = 0;
  let waterCount = 0;
  let sleepSum = 0;
  let sleepCount = 0;
  let mealsChecked = 0;
  let mealsPossible = 0;

  for (const entry of entries) {
    const w = entry.dailyCheckin?.weightKg;
    if (typeof w === 'number' && Number.isFinite(w) && w > 20 && w < 300) {
      weightSum += w;
      weightCount += 1;
    }
    if (entry.workout === true || entry.dailyCheckin?.workoutStatus === 'completed') {
      workoutsDone += 1;
    }
    const glasses = entry.waterGlasses ?? entry.dailyCheckin?.waterGlasses ?? 0;
    if (typeof glasses === 'number' && glasses > 0) {
      waterSum += glasses;
      waterCount += 1;
    }
    const sleep = entry.sleepHours ?? entry.dailyCheckin?.sleepHours ?? 0;
    if (typeof sleep === 'number' && sleep > 0 && sleep <= 24) {
      sleepSum += sleep;
      sleepCount += 1;
    }
    const hasMealActivity =
      entry.breakfast !== undefined || entry.lunch !== undefined || entry.dinner !== undefined;
    if (hasMealActivity) {
      mealsPossible += 3;
      if (entry.breakfast) mealsChecked += 1;
      if (entry.lunch) mealsChecked += 1;
      if (entry.dinner) mealsChecked += 1;
    }
  }

  return {
    weekNum,
    daysLogged: entries.length,
    avgWeightKg: weightCount > 0 ? Math.round((weightSum / weightCount) * 10) / 10 : null,
    workoutsDone,
    avgWaterGlasses: waterCount > 0 ? Math.round((waterSum / waterCount) * 10) / 10 : null,
    avgSleepHours: sleepCount > 0 ? Math.round((sleepSum / sleepCount) * 10) / 10 : null,
    mealAdherencePct:
      mealsPossible > 0 ? Math.round((mealsChecked / mealsPossible) * 100) : null,
  };
}

export function ProgressHistoryView({
  lang,
  progress,
  weeklyProgress,
  onChangeWeekOffset,
  onNavigate,
  waterTargetGlasses,
  onOpenGoogleSleep,
  googleSleepConnected = false,
  googleSleepEmail = '',
  allTrackers,
  todayDayNum,
  userGoal,
  customerName,
  targetDailyCalories = 2000,
  appliedCalorieAdjustmentKcal = 0,
  onSaveWeeklyCheckin,
  onApplyCalorieAdjustment,
}: ProgressHistoryViewProps) {
  const so = lang === 'so';
  const [selectedDayNum, setSelectedDayNum] = useState<number | null>(
    progress.historyRows[0]?.dayNum ?? null,
  );

  const [activeWeekSlide, setActiveWeekSlide] = useState<number>(0);
  const weekCarouselRef = useRef<HTMLDivElement | null>(null);

  // Weekly slides (Isbuuca 1aad, Isbuuca 2aad, Isbuuca 3aad...) from real/demo tracker entries
  const weeklySlides = useMemo(() => {
    if (!allTrackers) return [];
    const buckets = new Map<number, ExtendedDayTrackerEntry[]>();
    for (const [dayKey, entry] of Object.entries(allTrackers)) {
      const dayNum = Number(dayKey);
      if (!Number.isFinite(dayNum) || dayNum < 1 || !entry) continue;
      if (typeof todayDayNum === 'number' && todayDayNum > 0 && dayNum > todayDayNum) continue;
      const hasAnyData =
        Boolean(entry.breakfast || entry.lunch || entry.dinner || entry.workout) ||
        (entry.waterGlasses ?? 0) > 0 ||
        (entry.sleepHours ?? 0) > 0 ||
        typeof entry.dailyCheckin?.weightKg === 'number';
      if (!hasAnyData) continue;
      const weekNum = Math.floor((dayNum - 1) / 7) + 1;
      const list = buckets.get(weekNum) || [];
      list.push(entry);
      buckets.set(weekNum, list);
    }
    const sortedWeeks = Array.from(buckets.keys()).sort((a, b) => a - b);
    return sortedWeeks.map((weekNum) => ({
      ...computeWeekComparisonStats(weekNum, buckets.get(weekNum) || []),
      startDay: (weekNum - 1) * 7 + 1,
      endDay: weekNum * 7,
    }));
  }, [allTrackers, todayDayNum]);

  const scrollToWeekSlide = (index: number) => {
    const clamped = Math.max(0, Math.min(weeklySlides.length - 1, index));
    setActiveWeekSlide(clamped);
    const el = weekCarouselRef.current;
    if (el) {
      el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    }
  };

  const selectedRow =
    progress.historyRows.find((r) => r.dayNum === selectedDayNum) || progress.historyRows[0] || null;

  // Clean area + polyline SVG chart strictly from real weight check-ins (>= 2 points)
  const renderWeightChart = () => {
    const pts = progress.weightHistory;
    if (pts.length < 2) {
      return (
        <div className="rounded-2xl bg-[#F8FAF8] border border-[#E4EAE6] p-5 text-xs sm:text-sm text-[#5C6B63]">
          {so
            ? 'Marka aad diiwaangeliso ugu yaraan 2 cabbir oo miisaan ah waqtiyo kala duwan, jaantuska isbeddelka miisaanku halkan ayuu ka soo muuqan doonaa.'
            : 'Once you log at least 2 weight check-ins over time, your real weight trend chart will appear here.'}
        </div>
      );
    }

    const minW = Math.min(...pts.map((p) => p.weightKg)) - 1;
    const maxW = Math.max(...pts.map((p) => p.weightKg)) + 1;
    const span = Math.max(1, maxW - minW);
    const width = 540;
    const height = 170;
    const padX = 32;
    const padY = 24;

    const coords = pts.map((p, idx) => {
      const x = padX + (idx / (pts.length - 1)) * (width - padX * 2);
      const y = height - padY - ((p.weightKg - minW) / span) * (height - padY * 2);
      return { x, y, ...p };
    });

    const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPoints = `${coords[0].x.toFixed(1)},${height - padY} ${polyline} ${coords[coords.length - 1].x.toFixed(1)},${height - padY}`;

    return (
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full max-w-2xl h-44"
          role="img"
          aria-label={so ? 'Jaantuska miisaanka' : 'Weight trend chart'}
        >
          <defs>
            <linearGradient id="fpWeightArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16A36A" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#16A36A" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          <line
            x1={padX}
            y1={height - padY}
            x2={width - padX}
            y2={height - padY}
            stroke="#E4EAE6"
            strokeWidth="1"
          />
          <polygon fill="url(#fpWeightArea)" points={areaPoints} />
          <polyline
            fill="none"
            stroke="#16A36A"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
          {coords.map((c, idx) => {
            const total = coords.length;
            const maxLabels = 5;
            const showLabel =
              total <= maxLabels ||
              idx === 0 ||
              idx === total - 1 ||
              idx % Math.max(1, Math.round((total - 1) / (maxLabels - 1))) === 0;
            const isNearEnd = idx === total - 1 && total > maxLabels;
            const anchor = idx === 0 ? 'start' : isNearEnd ? 'end' : 'middle';
            return (
              <g key={c.dayNum}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={showLabel ? '5' : '3'}
                  fill={showLabel ? '#123D2B' : '#16A36A'}
                  stroke="#FFFFFF"
                  strokeWidth={showLabel ? '2' : '1.5'}
                />
                {showLabel && (
                  <text
                    x={c.x}
                    y={c.y - 11}
                    textAnchor={anchor}
                    className="fill-[#123D2B] text-[10px] font-bold"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {c.weightKg}kg
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Progress Photographic Hero Banner */}
      <SectionHeroBanner
        lang={lang}
        asset={resolveSectionHeroImage({
          section: 'horumarkayga',
          todayDateIso: new Date().toISOString().slice(0, 10),
        })}
        eyebrow={so ? 'HORUMARKAYGA · FITPLAN' : 'PROGRESS · FITPLAN'}
        amberBadge={
          progress.loggedDaysCount > 0
            ? so
              ? `${progress.loggedDaysCount} maalmood la diiwaangeliyey`
              : `${progress.loggedDaysCount} days recorded`
            : so
              ? 'Xog dhab ah oo keliya'
              : 'Real data only'
        }
        title={so ? 'Horumarkayga & Natiijooyinka' : 'My Progress & Analytics'}
        subtitle={
          so
            ? 'Eeg isbeddelka miisaankaaga, raacidda cuntada, kalooriyada celceliska ah, iyo joogteynta jimicsiga — xog dhab ah oo keliya.'
            : 'Track your real weight trend, meal adherence, average nutrition intake, and workout consistency.'
        }
      />

      {/* Progress Encouragement & Achievement Card */}
      <ProgressCelebrationCard
        lang={lang}
        customerName={customerName}
        progress={progress}
        weeklyProgress={weeklyProgress}
        userGoal={userGoal}
      />

      {/* Pillar 5 (Customer): Weekly Check-In (Weight + Waist + Steps) & Scientific Auto-Adjust */}
      {onSaveWeeklyCheckin && onApplyCalorieAdjustment && (
        <WeeklyCheckInAutoAdjustCard
          lang={lang}
          userGoal={userGoal}
          targetDailyCalories={targetDailyCalories}
          appliedCalorieAdjustmentKcal={appliedCalorieAdjustmentKcal}
          allTrackers={allTrackers || {}}
          todayDayNum={todayDayNum || 1}
          currentWeightKg={progress.currentWeightKg}
          onSaveWeeklyCheckin={onSaveWeeklyCheckin}
          onApplyCalorieAdjustment={onApplyCalorieAdjustment}
        />
      )}

      {/* Weight Overview & Smooth Trend Chart */}
      <WellnessCard className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EFFAF4] text-[#16A36A] flex items-center justify-center">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#123D2B]">
                {so ? 'Isbeddelka Miisaanka' : 'Weight Overview'}
              </h2>
              <p className="text-xs text-[#5C6B63]">
                {so ? 'Bilowgii, hadda, isbeddelka iyo yoolka' : 'Starting, current, change, and target'}
              </p>
            </div>
          </div>
          {progress.weightChangeKg !== null && (
            <span className="px-3 py-1.5 rounded-xl bg-[#EFFAF4] border border-[#BCE6D1] text-sm font-extrabold font-mono-tabular text-[#123D2B]">
              {progress.weightChangeKg > 0
                ? `+${progress.weightChangeKg} kg`
                : `${progress.weightChangeKg} kg`}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 font-mono-tabular">
          <div className="rounded-xl bg-[#F8FAF8] border border-[#EDF2EE] p-3.5">
            <div className="text-[11px] font-semibold text-[#5C6B63]">
              {so ? 'Miisaankii Bilowga' : 'Starting Weight'}
            </div>
            <div className="text-lg font-extrabold text-[#123D2B] mt-0.5">
              {progress.startingWeightKg !== null ? `${progress.startingWeightKg} kg` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-[#EFFAF4] border border-[#CDEBD9] p-3.5">
            <div className="text-[11px] font-semibold text-[#5C6B63]">
              {so ? 'Miisaanka Hadda' : 'Current Weight'}
            </div>
            <div className="text-lg font-extrabold text-[#123D2B] mt-0.5">
              {progress.currentWeightKg !== null ? `${progress.currentWeightKg} kg` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-[#FDF8EE] border border-[#EFE0BC] p-3.5">
            <div className="text-[11px] font-semibold text-[#5C6B63]">
              {so ? 'Isbeddelka' : 'Weight Change'}
            </div>
            <div className="text-lg font-extrabold text-[#7C5315] mt-0.5">
              {progress.weightChangeKg !== null
                ? `${progress.weightChangeKg > 0 ? '+' : ''}${progress.weightChangeKg} kg`
                : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-[#F5F4EF] border border-[#E7E5DC] p-3.5">
            <div className="text-[11px] font-semibold text-[#5C6B63]">
              {so ? 'Yoolka' : 'Target Weight'}
            </div>
            <div className="text-lg font-extrabold text-[#123D2B] mt-0.5">
              {progress.targetWeightKg !== null ? `${progress.targetWeightKg} kg` : '—'}
            </div>
          </div>
        </div>

        {renderWeightChart()}

        <p className="text-xs text-[#5C6B63] leading-relaxed">
          {so
            ? 'Xusuusnow: Miisaanka maalinlaha ahi wuu kor u kici karaa ama hoos u dhici karaa biyaha iyo cuntada awgood — fiiri jihada guud ee toddobaadyada.'
            : 'Remember: Daily weight fluctuates naturally due to hydration and food volume — focus on your multi-week direction.'}
        </p>
      </WellnessCard>

      {/* Isbarbardhigga Todobaadkiiba — Swipeable Week 1 · Week 2 · Week 3 Slides */}
      {weeklySlides.length > 0 && (() => {
        const baseline = weeklySlides[0];
        const goalLower = (userGoal || '').toLowerCase();
        const isLossGoal = goalLower.includes('loss') || goalLower.includes('lean') || goalLower.includes('dhim');
        const isGainGoal = goalLower.includes('gain') || goalLower.includes('muscle') || goalLower.includes('kordh');

        const formatDelta = (
          from: number | null,
          to: number | null,
          unit: string,
          mode: 'up_good' | 'weight',
        ) => {
          if (from === null || to === null) {
            return null;
          }
          const diff = Math.round((to - from) * 10) / 10;
          if (diff === 0) return { text: `0${unit}`, tone: 'neutral' as const, dir: 'flat' as const };
          const sign = diff > 0 ? '+' : '';
          const dir = diff > 0 ? ('up' as const) : ('down' as const);
          let tone: 'good' | 'warn' | 'neutral' = 'neutral';
          if (mode === 'up_good') {
            tone = diff > 0 ? 'good' : 'warn';
          } else if (isLossGoal) {
            tone = diff < 0 ? 'good' : 'warn';
          } else if (isGainGoal) {
            tone = diff > 0 ? 'good' : 'warn';
          }
          return { text: `${sign}${diff}${unit}`, tone, dir };
        };

        const renderDeltaBadge = (
          delta: { text: string; tone: 'good' | 'warn' | 'neutral'; dir: 'up' | 'down' | 'flat' } | null,
        ) => {
          if (!delta) return null;
          return (
            <span
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold font-mono-tabular ${
                delta.tone === 'good'
                  ? 'bg-[#EFFAF4] text-[#0E7B4F] border border-[#BCE6D1]'
                  : delta.tone === 'warn'
                    ? 'bg-[#FDF8EE] text-[#8A5A12] border border-[#EFE0BC]'
                    : 'bg-[#F5F4EF] text-[#5C6B63]'
              }`}
            >
              {delta.dir === 'down' && <TrendingDown className="w-2.5 h-2.5" />}
              {delta.dir === 'up' && <TrendingUp className="w-2.5 h-2.5" />}
              <span>{delta.text}</span>
            </span>
          );
        };

        return (
          <WellnessCard className="space-y-3.5 overflow-hidden">
            {/* Header + Arrow Controls */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#123D2B] text-[#E8B86D] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-extrabold text-[#123D2B] leading-snug truncate">
                    {so ? 'Isbeddelka Todobaadkiiba' : 'Weekly Progress Slides'}
                  </h2>
                  <p className="text-[11px] text-[#5C6B63]">
                    {so
                      ? 'U jiid dhinacyada si aad u aragto isbuuc kasta'
                      : 'Swipe across cards to view each week'}
                  </p>
                </div>
              </div>
              {weeklySlides.length > 1 && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => scrollToWeekSlide(activeWeekSlide - 1)}
                    disabled={activeWeekSlide === 0}
                    aria-label={so ? 'Isbuucii hore' : 'Previous week'}
                    className="w-8 h-8 rounded-lg border border-[#D4DFD8] bg-white hover:bg-[#F5F4EF] disabled:opacity-35 flex items-center justify-center text-[#123D2B] transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToWeekSlide(activeWeekSlide + 1)}
                    disabled={activeWeekSlide === weeklySlides.length - 1}
                    aria-label={so ? 'Isbuuca xiga' : 'Next week'}
                    className="w-8 h-8 rounded-lg border border-[#D4DFD8] bg-white hover:bg-[#F5F4EF] disabled:opacity-35 flex items-center justify-center text-[#123D2B] transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Week Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {weeklySlides.map((wk, idx) => {
                const isActive = idx === activeWeekSlide;
                return (
                  <button
                    key={wk.weekNum}
                    type="button"
                    onClick={() => scrollToWeekSlide(idx)}
                    className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition shrink-0 ${
                      isActive
                        ? 'bg-[#123D2B] text-white shadow-sm'
                        : 'bg-[#F5F4EF] text-[#5C6B63] hover:bg-[#E7ECE9]'
                    }`}
                  >
                    {so ? `Isbuuca ${wk.weekNum}aad` : `Week ${wk.weekNum}`}
                  </button>
                );
              })}
            </div>

            {/* Horizontal Snap Carousel of Week Cards */}
            <div
              ref={weekCarouselRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                if (el.clientWidth > 0) {
                  const idx = Math.round(el.scrollLeft / el.clientWidth);
                  if (idx !== activeWeekSlide && idx >= 0 && idx < weeklySlides.length) {
                    setActiveWeekSlide(idx);
                  }
                }
              }}
              className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth -mx-1 px-1 pb-1"
              style={{ scrollbarWidth: 'none' }}
            >
              {weeklySlides.map((wk, idx) => {
                const isFirst = idx === 0;
                const weightDelta = isFirst
                  ? null
                  : formatDelta(baseline.avgWeightKg, wk.avgWeightKg, ' kg', 'weight');
                const workoutDelta = isFirst
                  ? null
                  : formatDelta(baseline.workoutsDone, wk.workoutsDone, '', 'up_good');
                const waterDelta = isFirst
                  ? null
                  : formatDelta(baseline.avgWaterGlasses, wk.avgWaterGlasses, '', 'up_good');
                const sleepDelta = isFirst
                  ? null
                  : formatDelta(baseline.avgSleepHours, wk.avgSleepHours, ' h', 'up_good');
                const mealDelta = isFirst
                  ? null
                  : formatDelta(baseline.mealAdherencePct, wk.mealAdherencePct, '%', 'up_good');

                return (
                  <div
                    key={wk.weekNum}
                    className="w-full min-w-full snap-center shrink-0 pr-1 last:pr-0"
                  >
                    <div className="rounded-2xl border border-[#DCE6DF] bg-[#F8FAF8] p-3.5 space-y-3">
                      {/* Card Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-extrabold text-[#123D2B]">
                              {so ? `Isbuuca ${wk.weekNum}aad` : `Week ${wk.weekNum}`}
                            </span>
                            <span className="text-[10px] font-bold text-[#5C6B63]">
                              ({so ? `Maal. ${wk.startDay}–${wk.endDay}` : `Days ${wk.startDay}–${wk.endDay}`})
                            </span>
                          </div>
                          <div className="text-[10px] text-[#5C6B63]">
                            {isFirst
                              ? so
                                ? 'Bilowga safarkaaga & cabbirka aasaasiga ah'
                                : 'Starting baseline week'
                              : so
                                ? `Isbarbardhigga Isbuuca ${baseline.weekNum}aad → ${wk.weekNum}aad`
                                : `Compared to Week ${baseline.weekNum}`}
                          </div>
                        </div>
                        {isFirst ? (
                          <span className="px-2.5 py-1 rounded-lg bg-[#FDF8EE] border border-[#EFE0BC] text-[10px] font-extrabold text-[#8A5A12] shrink-0">
                            {so ? 'Bilowga' : 'Baseline'}
                          </span>
                        ) : (
                          renderDeltaBadge(weightDelta) || (
                            <span className="px-2 py-0.5 rounded-lg bg-[#EFFAF4] border border-[#BCE6D1] text-[10px] font-extrabold text-[#0E7B4F] shrink-0">
                              {so ? `${wk.daysLogged} maal.` : `${wk.daysLogged} days`}
                            </span>
                          )
                        )}
                      </div>

                      {/* 2×2 Metrics Grid */}
                      <div className="grid grid-cols-2 gap-2 font-mono-tabular">
                        <div className="rounded-xl bg-white border border-[#E4EAE6] p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1 text-[10px] font-sans font-bold text-[#5C6B63]">
                              <Scale className="w-3 h-3 text-[#16A36A]" />
                              {so ? 'Miisaanka' : 'Weight'}
                            </span>
                            {weightDelta && renderDeltaBadge(weightDelta)}
                          </div>
                          <div className="text-base font-extrabold text-[#123D2B]">
                            {wk.avgWeightKg !== null ? `${wk.avgWeightKg} kg` : '—'}
                          </div>
                        </div>

                        <div className="rounded-xl bg-white border border-[#E4EAE6] p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1 text-[10px] font-sans font-bold text-[#5C6B63]">
                              <Dumbbell className="w-3 h-3 text-[#16A36A]" />
                              {so ? 'Jimicsiga' : 'Workouts'}
                            </span>
                            {workoutDelta && renderDeltaBadge(workoutDelta)}
                          </div>
                          <div className="text-base font-extrabold text-[#123D2B]">
                            {wk.workoutsDone} <span className="text-[10px] font-sans font-semibold text-[#5C6B63]">{so ? 'maalmood' : 'days'}</span>
                          </div>
                        </div>

                        <div className="rounded-xl bg-white border border-[#E4EAE6] p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1 text-[10px] font-sans font-bold text-[#5C6B63]">
                              <Droplets className="w-3 h-3 text-[#16A36A]" />
                              {so ? 'Biyaha' : 'Water'}
                            </span>
                            {waterDelta && renderDeltaBadge(waterDelta)}
                          </div>
                          <div className="text-base font-extrabold text-[#123D2B]">
                            {wk.avgWaterGlasses !== null ? `${wk.avgWaterGlasses}` : '—'}{' '}
                            {wk.avgWaterGlasses !== null && (
                              <span className="text-[10px] font-sans font-semibold text-[#5C6B63]">
                                {so ? 'koob/maal.' : 'cups/d'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="rounded-xl bg-white border border-[#E4EAE6] p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1 text-[10px] font-sans font-bold text-[#5C6B63]">
                              <Moon className="w-3 h-3 text-[#123D2B]" />
                              {so ? 'Hurdada' : 'Sleep'}
                            </span>
                            {sleepDelta && renderDeltaBadge(sleepDelta)}
                          </div>
                          <div className="text-base font-extrabold text-[#123D2B]">
                            {wk.avgSleepHours !== null ? `${wk.avgSleepHours} h` : '—'}
                          </div>
                        </div>
                      </div>

                      {/* Meal Adherence Bar */}
                      <div className="rounded-xl bg-white border border-[#E4EAE6] p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#123D2B]">
                            <Utensils className="w-3.5 h-3.5 text-[#D49A45]" />
                            {so ? 'Raacidda Cuntada' : 'Meal Adherence'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {mealDelta && renderDeltaBadge(mealDelta)}
                            <span className="font-mono-tabular font-extrabold text-[#123D2B]">
                              {wk.mealAdherencePct !== null ? `${wk.mealAdherencePct}%` : '—'}
                            </span>
                          </div>
                        </div>
                        <ProgressBar percent={wk.mealAdherencePct ?? 0} tone="green" heightClass="h-2" />
                      </div>

                      {/* Encouraging Takeaway Footer */}
                      <div className="text-[11px] text-[#123D2B] bg-[#EFFAF4] border border-[#CDEBD9] rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                        <span className="leading-snug">
                          {isFirst
                            ? so
                              ? `Tallaabada 1aad: ${wk.workoutsDone} jimicsi & raacidda cuntada ${wk.mealAdherencePct ?? 0}%.`
                              : `Great start: ${wk.workoutsDone} workouts & ${wk.mealAdherencePct ?? 0}% meal adherence.`
                            : so
                              ? `Horumar muuqda oo Isbuuca ${wk.weekNum}aad ah — sii wad joogteynta!`
                              : `Steady progress in Week ${wk.weekNum} — keep the streak going!`}
                        </span>
                        {idx < weeklySlides.length - 1 && (
                          <button
                            type="button"
                            onClick={() => scrollToWeekSlide(idx + 1)}
                            className="inline-flex items-center gap-0.5 font-extrabold text-[#0E7B4F] shrink-0"
                          >
                            <span>{so ? `Isbuuca ${weeklySlides[idx + 1].weekNum}` : `Wk ${weeklySlides[idx + 1].weekNum}`}</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Dots */}
            {weeklySlides.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 pt-0.5">
                {weeklySlides.map((wk, idx) => (
                  <button
                    key={wk.weekNum}
                    type="button"
                    onClick={() => scrollToWeekSlide(idx)}
                    aria-label={so ? `Tag Isbuuca ${wk.weekNum}aad` : `Go to Week ${wk.weekNum}`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === activeWeekSlide ? 'w-6 bg-[#16A36A]' : 'w-1.5 bg-[#CBD5CF]'
                    }`}
                  />
                ))}
              </div>
            )}
          </WellnessCard>
        );
      })()}

      {/* Visual Progress Rings & Summary Metrics Grid */}
      <div className="grid grid-cols-2 gap-3">
        {/* Meal Adherence */}
        <WellnessCard className="p-3.5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] font-bold text-[#123D2B]">
                <Utensils className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
                <span className="truncate">{so ? 'Cuntada' : 'Meals'}</span>
              </div>
              <div className="text-xl font-extrabold font-mono-tabular text-[#123D2B] mt-1">
                {progress.mealAdherencePct !== null ? `${progress.mealAdherencePct}%` : '—'}
              </div>
            </div>
            <ProgressRing
              percent={progress.mealAdherencePct ?? 0}
              size={42}
              strokeWidth={4.5}
              tone="green"
              label={progress.mealAdherencePct !== null ? `${progress.mealAdherencePct}%` : '—'}
            />
          </div>
          <div className="space-y-1.5">
            <ProgressBar percent={progress.mealAdherencePct ?? 0} tone="green" heightClass="h-1.5" />
            <div className="text-[10px] text-[#5C6B63] font-mono-tabular truncate">
              {progress.avgDailyCalories !== null
                ? `${progress.avgDailyCalories} kcal · ${progress.avgDailyProteinG ?? 0}g P`
                : so
                  ? 'Xog lama gelin'
                  : 'No meals yet'}
            </div>
          </div>
        </WellnessCard>

        {/* Average Daily Calories & Protein */}
        <WellnessCard className="p-3.5 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-bold text-[#123D2B]">
              <Flame className="w-3.5 h-3.5 text-[#D49A45] shrink-0" />
              <span className="truncate">{so ? 'Kalooriyo' : 'Avg Kcal'}</span>
            </div>
            <div className="text-xl font-extrabold font-mono-tabular text-[#123D2B]">
              {progress.avgDailyCalories !== null ? `${progress.avgDailyCalories}` : '—'}
              {progress.avgDailyCalories !== null && (
                <span className="text-[10px] font-semibold text-[#5C6B63] ml-1">kcal</span>
              )}
            </div>
          </div>
          <div className="rounded-lg bg-[#F5F4EF] px-2.5 py-1.5 text-[11px] font-mono-tabular flex items-center justify-between gap-1">
            <span className="text-[#5C6B63] truncate">{so ? 'Borotiin:' : 'Protein:'}</span>
            <strong className="text-[#123D2B] shrink-0">
              {progress.avgDailyProteinG !== null ? `${progress.avgDailyProteinG}g` : '—'}
            </strong>
          </div>
        </WellnessCard>

        {/* Workout Completion */}
        <WellnessCard className="p-3.5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] font-bold text-[#123D2B]">
                <Dumbbell className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
                <span className="truncate">{so ? 'Jimicsiga' : 'Workouts'}</span>
              </div>
              <div className="text-xl font-extrabold font-mono-tabular text-[#123D2B] mt-1">
                {progress.workoutConsistencyPct !== null
                  ? `${progress.workoutConsistencyPct}%`
                  : '—'}
              </div>
            </div>
            <ProgressRing
              percent={progress.workoutConsistencyPct ?? 0}
              size={42}
              strokeWidth={4.5}
              tone="deep"
              label={
                progress.workoutConsistencyPct !== null
                  ? `${progress.workoutConsistencyPct}%`
                  : '—'
              }
            />
          </div>
          <div className="space-y-1.5">
            <ProgressBar
              percent={progress.workoutConsistencyPct ?? 0}
              tone="deep"
              heightClass="h-1.5"
            />
            <div className="text-[10px] text-[#5C6B63] truncate">
              {so
                ? `${progress.workoutsCompleted} la dhammeeyey`
                : `${progress.workoutsCompleted} completed`}
            </div>
          </div>
        </WellnessCard>

        {/* Hydration & Sleep */}
        <WellnessCard className="p-3.5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] font-bold text-[#123D2B]">
                <Droplets className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
                <span className="truncate">{so ? 'Biyo & Hurdo' : 'Hydration'}</span>
              </div>
              <div className="text-xl font-extrabold font-mono-tabular text-[#123D2B] mt-1">
                {progress.waterCompletionPct !== null ? `${progress.waterCompletionPct}%` : '—'}
              </div>
            </div>
            <ProgressRing
              percent={progress.waterCompletionPct ?? 0}
              size={42}
              strokeWidth={4.5}
              tone="gold"
              label={progress.waterCompletionPct !== null ? `${progress.waterCompletionPct}%` : '—'}
            />
          </div>
          <div className="text-[11px] text-[#5C6B63] flex items-center justify-between font-mono-tabular">
            <span className="inline-flex items-center gap-1">
              <Moon className="w-3 h-3 text-[#123D2B]" />
              {so ? 'Hurdo:' : 'Sleep:'}
            </span>
            <strong className="text-[#123D2B]">
              {progress.avgSleepHours !== null ? `${progress.avgSleepHours} h` : '—'}
            </strong>
          </div>
        </WellnessCard>
      </div>

      {/* Google Sleep Report Card — Reads & Displays Real Sleep Reports from Google Fit */}
      <WellnessCard id="google-sleep-report" className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#123D2B] text-[#E8B86D] flex items-center justify-center shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#16A36A]">
                {so ? 'GOOGLE SLEEP · WARBIXINTA HURDADA' : 'GOOGLE SLEEP · SLEEP REPORT'}
              </div>
              <h2 className="text-base font-extrabold text-[#123D2B] leading-snug">
                {so ? 'Warbixinta Hurdada' : 'Sleep Reports'}
              </h2>
            </div>
          </div>
          {googleSleepConnected ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EFFAF4] border border-[#BCE6D1] text-[10px] font-extrabold text-[#123D2B] shrink-0">
              <CheckCircle2 className="w-3 h-3 text-[#16A36A]" />
              <span>{so ? 'Ku Xiran' : 'Connected'}</span>
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-lg bg-[#F5F4EF] border border-[#E4EAE6] text-[10px] font-bold text-[#5C6B63] shrink-0">
              {so ? 'Lama Xirin' : 'Not Connected'}
            </span>
          )}
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-3 gap-2 font-mono-tabular">
          <div className="rounded-xl bg-[#F8FAF8] border border-[#EDF2EE] p-2.5">
            <div className="text-[10px] font-semibold text-[#5C6B63] truncate">
              {so ? 'Celcelis' : 'Average'}
            </div>
            <div className="text-base font-extrabold text-[#123D2B] mt-0.5">
              {progress.avgSleepHours !== null ? `${progress.avgSleepHours} h` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-[#EFFAF4] border border-[#CDEBD9] p-2.5">
            <div className="text-[10px] font-semibold text-[#5C6B63] truncate">
              {so ? 'Google Sleep' : 'Google Fit'}
            </div>
            <div className="text-base font-extrabold text-[#123D2B] mt-0.5">
              {progress.googleSleepDaysCount} {so ? 'hab' : 'nts'}
            </div>
          </div>
          <div className="rounded-xl bg-[#F5F4EF] border border-[#E7E5DC] p-2.5">
            <div className="text-[10px] font-semibold text-[#5C6B63] truncate">
              {so ? 'Yoolka' : 'Goal'}
            </div>
            <div className="text-base font-extrabold text-[#123D2B] mt-0.5">8.0 h</div>
          </div>
        </div>

        {/* Connect / Refresh Google Sleep CTA */}
        {onOpenGoogleSleep && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onOpenGoogleSleep}
              className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition ${
                googleSleepConnected
                  ? 'bg-[#123D2B] hover:bg-[#0D2E20] text-white'
                  : 'bg-[#16A36A] hover:bg-[#128A59] text-white'
              }`}
            >
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>
                {googleSleepConnected
                  ? so
                    ? 'Soo Jiid Warbixinta Hurdada (Google Sleep)'
                    : 'Refresh Google Sleep Report'
                  : so
                    ? 'Ku Xir Google Sleep / Fit (Soo Akhri Hurdada)'
                    : 'Connect Google Sleep / Fit'}
              </span>
            </button>
            {googleSleepConnected && googleSleepEmail && (
              <div className="text-[11px] text-[#5C6B63] text-center truncate">
                {so ? 'Koontada ku xiran:' : 'Connected account:'} <strong>{googleSleepEmail}</strong>
              </div>
            )}
          </div>
        )}

        {/* Nightly Sleep Report List (Real recorded nights only — zero fake data) */}
        {progress.sleepHistory.length > 0 ? (
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-bold text-[#5C6B63]">
              {so ? 'Habeennadii Ugu Dambeeyey ee La Diiwaangeliyey' : 'Recent Recorded Nights'}
            </div>
            <div className="space-y-2">
              {progress.sleepHistory.slice(0, 7).map((item) => {
                const pct = Math.min(100, Math.round((item.sleepHours / 8) * 100));
                const isGoogle = item.sleepSource === 'google_fit';
                return (
                  <div
                    key={`${item.dayNum}-${item.dateIso}`}
                    className="rounded-xl bg-[#F8FAF8] border border-[#E4EAE6] p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-tabular font-bold text-[#123D2B]">
                          {item.dateIso}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                            isGoogle
                              ? 'bg-[#EFFAF4] border border-[#BCE6D1] text-[#16A36A]'
                              : 'bg-[#F5F4EF] border border-[#E4EAE6] text-[#5C6B63]'
                          }`}
                        >
                          {isGoogle ? 'Google Sleep' : so ? 'Gacan' : 'Manual'}
                        </span>
                      </div>
                      <span className="font-mono-tabular font-extrabold text-[#123D2B] shrink-0">
                        {item.sleepHours} h
                      </span>
                    </div>
                    <ProgressBar
                      percent={pct}
                      tone={isGoogle ? 'green' : 'deep'}
                      heightClass="h-1.5"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-[#F8FAF8] border border-[#E4EAE6] p-3.5 text-xs text-[#5C6B63] leading-relaxed">
            {so
              ? 'Weli ma jirto warbixin hurdo ah oo laga soo akhriyey Google Sleep. Taabo badhanka kore si aad ugu xirto Google Fit oo saacadaha hurdadaada si otomaatig ah loogu soo bandhigo halkan.'
              : 'No sleep report synced from Google Sleep yet. Tap the button above to connect Google Fit and load your real sleep nights automatically.'}
          </div>
        )}
      </WellnessCard>

      {/* Weekly Progress Breakdown (When available) */}
      {weeklyProgress && onChangeWeekOffset && onNavigate && (
        <WeeklyProgressSection
          lang={lang}
          weekly={weeklyProgress}
          onChangeWeekOffset={onChangeWeekOffset}
          onNavigate={onNavigate}
        />
      )}

      {/* Timeline History Cards */}
      <WellnessCard className="space-y-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[#16A36A]" />
          <h2 className="text-base sm:text-lg font-extrabold text-[#123D2B]">
            {so ? 'Taariikhda Maalmihii Hore' : 'Timeline History'}
          </h2>
        </div>

        {progress.historyRows.length === 0 ? (
          <p className="text-sm text-[#5C6B63]">
            {so
              ? 'Weli ma jiraan maalmo la kaydiyey. Marka aad maanta buuxiso Xogta Maanta, taariikhdaadu halkan ayay ka soo muuqan doontaa.'
              : 'No recorded days yet. Complete today’s check-in to start building your timeline.'}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {progress.historyRows.slice(0, 14).map((row) => (
                <button
                  key={row.dayNum}
                  type="button"
                  onClick={() => setSelectedDayNum(row.dayNum)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-bold font-mono-tabular transition ${
                    selectedRow?.dayNum === row.dayNum
                      ? 'bg-[#123D2B] border-[#123D2B] text-white'
                      : 'bg-white border-[#D4DFD8] text-[#202A25] hover:bg-[#F5F4EF]'
                  }`}
                >
                  {row.dateIso}
                </button>
              ))}
            </div>

            {selectedRow && (
              <div className="rounded-2xl bg-[#F8FAF8] border border-[#E4EAE6] p-3 grid grid-cols-2 gap-2.5 text-xs font-mono-tabular">
                <div className="rounded-xl bg-white border border-[#EDF2EE] p-3">
                  <div className="text-[#5C6B63]">{so ? 'Cuntooyinka' : 'Meals'}</div>
                  <div className="text-sm font-extrabold text-[#123D2B] mt-0.5">
                    {selectedRow.mealsCompletedCount} / 3
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#EDF2EE] p-3">
                  <div className="text-[#5C6B63]">{so ? 'Kalooriyo' : 'Calories'}</div>
                  <div className="text-sm font-extrabold text-[#123D2B] mt-0.5">
                    {selectedRow.caloriesLogged !== null ? `${selectedRow.caloriesLogged} kcal` : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#EDF2EE] p-3">
                  <div className="text-[#5C6B63]">{so ? 'Biyaha' : 'Water'}</div>
                  <div className="text-sm font-extrabold text-[#123D2B] mt-0.5">
                    {selectedRow.waterGlasses} / {waterTargetGlasses} {so ? 'koob' : 'cups'}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#EDF2EE] p-3">
                  <div className="text-[#5C6B63]">{so ? 'Jimicsiga' : 'Workout'}</div>
                  <div className="text-sm font-extrabold text-[#123D2B] mt-0.5">
                    {selectedRow.workoutStatus}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#EDF2EE] p-3">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[#5C6B63]">{so ? 'Hurdada' : 'Sleep'}</span>
                    {selectedRow.sleepSource === 'google_fit' && (
                      <span className="text-[9px] font-extrabold text-[#16A36A] bg-[#EFFAF4] px-1.5 py-0.5 rounded">
                        Google
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-extrabold text-[#123D2B] mt-0.5">
                    {selectedRow.sleepHours !== null ? `${selectedRow.sleepHours} h` : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#EDF2EE] p-3">
                  <div className="text-[#5C6B63]">{so ? 'Miisaanka' : 'Weight'}</div>
                  <div className="text-sm font-extrabold text-[#123D2B] mt-0.5">
                    {selectedRow.weightKg !== null ? `${selectedRow.weightKg} kg` : '—'}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </WellnessCard>
    </div>
  );
}
