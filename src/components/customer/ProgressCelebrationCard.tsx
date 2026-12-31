import React, { useMemo } from 'react';
import { ArrowRight, Award } from 'lucide-react';
import type {
  CustomerProgressSummary,
  WeeklyProgressSummary,
} from '../../lib/fitplanSmartExperience';
import type { AppLanguage, CustomerNavTab } from '../../lib/customerStore';

interface ProgressCelebrationCardProps {
  lang: AppLanguage;
  customerName?: string;
  progress: CustomerProgressSummary;
  weeklyProgress?: WeeklyProgressSummary;
  userGoal?: string;
  compact?: boolean;
  onNavigate?: (tab: CustomerNavTab, sectionId?: string) => void;
}

export function ProgressCelebrationCard({
  lang,
  customerName,
  progress,
  weeklyProgress,
  userGoal = '',
  compact = false,
  onNavigate,
}: ProgressCelebrationCardProps) {
  const so = lang === 'so';

  const summary = useMemo(() => {
    const mealPct = progress.mealAdherencePct ?? 0;
    const workoutPct = progress.workoutConsistencyPct ?? 0;
    const waterPct = progress.waterCompletionPct ?? 0;
    const weeklyMealPct = weeklyProgress?.mealsCard?.avgAdherencePct ?? 0;
    const weeklyWorkoutPct = weeklyProgress?.workoutCard?.consistencyPct ?? 0;
    const weeklySignals = [weeklyMealPct, weeklyWorkoutPct].filter((v) => v > 0);
    const weeklyPct =
      weeklySignals.length > 0
        ? Math.round(weeklySignals.reduce((a, b) => a + b, 0) / weeklySignals.length)
        : 0;
    const loggedDays = progress.loggedDaysCount || 0;
    const workoutsDone = progress.workoutsCompleted || 0;

    // Combine real tracked signals into an honest 0-100 consistency score
    const activeSignals: number[] = [];
    if (weeklyPct > 0) activeSignals.push(weeklyPct);
    if (mealPct > 0) activeSignals.push(mealPct);
    if (workoutPct > 0) activeSignals.push(workoutPct);
    if (waterPct > 0) activeSignals.push(waterPct);
    const overallScore =
      activeSignals.length > 0
        ? Math.min(100, Math.round(activeSignals.reduce((a, b) => a + b, 0) / activeSignals.length))
        : loggedDays > 0
          ? Math.min(60, loggedDays * 15)
          : 0;

    const firstName = String(customerName || '').trim().split(/\s+/)[0] || '';
    const namePrefixSo = firstName ? `${firstName}, ` : '';
    const namePrefixEn = firstName ? `${firstName}, ` : '';

    const isGainGoal = /gain|kordhi|dhis|bulking|murqo/i.test(userGoal);
    const weightDelta = progress.weightChangeKg;
    const weightPositiveDirection =
      weightDelta !== null &&
      weightDelta !== 0 &&
      (isGainGoal ? weightDelta > 0 : weightDelta < 0);

    let tierKickerSo = 'Bilow Wanaagsan';
    let tierKickerEn = 'Great Start';
    let headlineSo = `${namePrefixSo}tallaabo kasta oo maanta ah way kuu tirinaysaa`;
    let headlineEn = `${namePrefixEn}every step you take today counts`;
    let messageSo =
      'Ku bilow cuntadaada, biyahaaga, iyo jimicsigaaga maanta — markaad diiwaangeliso, halkan ayaad ku arki doontaa guulahaaga iyo horumarkaaga.';
    let messageEn =
      'Start with today’s meals, water, and workout — as you check in, your real milestones and consistency will shine right here.';

    if (overallScore >= 75 || (workoutsDone >= 5 && loggedDays >= 7)) {
      tierKickerSo = 'Heer Sare · Joogtayn Xooggan';
      tierKickerEn = 'Top Consistency';
      headlineSo = `${namePrefixSo}shaqo aad u fiican ayaad qabatay!`;
      headlineEn = `${namePrefixEn}you are doing an amazing job!`;
      messageSo = weightPositiveDirection
        ? `Waxaad samaysay horumar muuqda (${weightDelta! > 0 ? `+${weightDelta}` : weightDelta} kg) adigoo joogteeyey cuntada iyo jimicsiga. Sii wad dadaalkan cajiibka ah!`
        : `Waxaad si joogto ah u raacday qorshahaaga (${workoutsDone} jimicsi iyo ${loggedDays} maalmood oo diiwaangashan). Jidhkaagu wuu kuu mahadcelinayaa — ha joojin!`;
      messageEn = weightPositiveDirection
        ? `You achieved visible progress (${weightDelta! > 0 ? `+${weightDelta}` : weightDelta} kg) while staying consistent with your meals and workouts. Keep this momentum going!`
        : `You stayed remarkably consistent (${workoutsDone} workouts across ${loggedDays} logged days). Your body is responding — keep going!`;
    } else if (overallScore >= 40 || loggedDays >= 2 || workoutsDone >= 1) {
      tierKickerSo = 'Horumar Muuqda';
      tierKickerEn = 'Steady Momentum';
      headlineSo = `${namePrefixSo}shaqo fiican — horumar baad samaynaysaa!`;
      headlineEn = `${namePrefixEn}great work — you are making real progress!`;
      messageSo =
        'Maalin kasta oo aad qorshahaaga raacdo waxay kugu dhoweynaysaa hadafkaaga. Joogteynta yar ee maalinlaha ah ayaa natiijada weyn keenta.';
      messageEn =
        'Every day you follow your plan moves you closer to your goal. Small daily consistency creates lasting results.';
    }

    const thirdMetricLabelSo =
      weightDelta !== null
        ? 'Isbeddelka'
        : progress.avgSleepHours !== null
          ? 'Celcelis Hurdo'
          : 'Raacidda Cuntada';
    const thirdMetricLabelEn =
      weightDelta !== null
        ? 'Weight Shift'
        : progress.avgSleepHours !== null
          ? 'Avg Sleep'
          : 'Meal Rate';
    const thirdMetricValue =
      weightDelta !== null
        ? `${weightDelta > 0 ? '+' : ''}${weightDelta} kg`
        : progress.avgSleepHours !== null
          ? `${progress.avgSleepHours} h`
          : `${mealPct}%`;

    return {
      overallScore,
      loggedDays,
      workoutsDone,
      tierKickerSo,
      tierKickerEn,
      headlineSo,
      headlineEn,
      messageSo,
      messageEn,
      thirdMetricLabelSo,
      thirdMetricLabelEn,
      thirdMetricValue,
    };
  }, [customerName, progress, userGoal, weeklyProgress]);

  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.max(6, summary.overallScore) / 100) * circumference;

  return (
    <section
      aria-label={so ? 'Dhiirrigelinta Horumarkaaga' : 'Progress Celebration'}
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B2319] via-[#123D2B] to-[#0D2E20] border border-[#E8B86D]/30 text-[#F4F8F5] shadow-[0_10px_28px_rgba(10,31,22,0.22)]"
    >
      {/* Subtle warm-gold radial light — restrained, never loud */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-12 w-48 h-48 rounded-full bg-[#E8B86D]/12 blur-2xl"
      />

      <div className={`relative ${compact ? 'p-4 sm:p-5 space-y-4' : 'p-5 sm:p-6 space-y-5'}`}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E8B86D] tracking-[0.02em]">
              <Award className="w-4 h-4 shrink-0" />
              <span>{so ? summary.tierKickerSo : summary.tierKickerEn}</span>
            </div>
            <h2
              className={`${compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'} font-extrabold text-white leading-snug tracking-tight`}
              style={{ textWrap: 'balance' }}
            >
              {so ? summary.headlineSo : summary.headlineEn}
            </h2>
            <p className="text-xs sm:text-[13px] text-[#DCEAE3] leading-relaxed">
              {so ? summary.messageSo : summary.messageEn}
            </p>
          </div>

          {/* Real Consistency Score Ring */}
          <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="5"
              />
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                stroke="#E8B86D"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center font-mono-tabular">
              <span className="text-sm font-extrabold text-white leading-none">
                {summary.overallScore}%
              </span>
              <span className="text-[9px] font-semibold text-[#C8DDD2] mt-0.5">
                {so ? 'Heerka' : 'Score'}
              </span>
            </div>
          </div>
        </div>

        {/* Hairline-separated 3-column real achievement strip (no nested bordered boxes) */}
        <div className="pt-3.5 border-t border-white/12 grid grid-cols-3 gap-3 font-mono-tabular">
          <div className="min-w-0">
            <div className="text-[11px] text-[#BFD6CB] truncate">
              {so ? 'Maalmo Firfircoon' : 'Active Days'}
            </div>
            <div className="text-base sm:text-lg font-extrabold text-white mt-0.5 truncate">
              {summary.loggedDays}
              <span className="text-[11px] font-semibold text-[#BFD6CB] ml-1">
                {so ? 'mln' : 'd'}
              </span>
            </div>
          </div>

          <div className="min-w-0 border-l border-white/12 pl-3">
            <div className="text-[11px] text-[#BFD6CB] truncate">
              {so ? 'Jimicsi Dhammaystiran' : 'Workouts Done'}
            </div>
            <div className="text-base sm:text-lg font-extrabold text-[#34D399] mt-0.5 truncate">
              {summary.workoutsDone}
            </div>
          </div>

          <div className="min-w-0 border-l border-white/12 pl-3">
            <div className="text-[11px] text-[#BFD6CB] truncate">
              {so ? summary.thirdMetricLabelSo : summary.thirdMetricLabelEn}
            </div>
            <div className="text-base sm:text-lg font-extrabold text-[#E8B86D] mt-0.5 truncate">
              {summary.thirdMetricValue}
            </div>
          </div>
        </div>

        {compact && onNavigate && (
          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={() => onNavigate('horumarkayga')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E8B86D] hover:bg-[#F0C681] text-[#0B2319] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition"
            >
              <span>{so ? 'Eeg Horumarkayga oo Dhan' : 'View Full Progress'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
