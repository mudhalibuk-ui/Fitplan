import React, { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  RefreshCw,
  Scale,
  Utensils,
} from 'lucide-react';
import {
  resolveSectionHeroImage,
  type CustomerProgressSummary,
  type WeeklyProgressSummary,
} from '../../lib/fitplanSmartExperience';
import type { AppLanguage, CustomerNavTab } from '../../lib/customerStore';
import { ProgressBar, ProgressRing, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';
import { WeeklyProgressSection } from './WeeklyProgressSection';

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
}: ProgressHistoryViewProps) {
  const so = lang === 'so';
  const [selectedDayNum, setSelectedDayNum] = useState<number | null>(
    progress.historyRows[0]?.dayNum ?? null,
  );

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
          {coords.map((c) => (
            <g key={c.dayNum}>
              <circle cx={c.x} cy={c.y} r="5" fill="#123D2B" stroke="#FFFFFF" strokeWidth="2" />
              <text
                x={c.x}
                y={c.y - 11}
                textAnchor="middle"
                className="fill-[#123D2B] text-[10px] font-bold"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {c.weightKg}kg
              </text>
            </g>
          ))}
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
