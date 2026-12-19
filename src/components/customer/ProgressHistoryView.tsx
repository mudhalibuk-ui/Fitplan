import React, { useState } from 'react';
import { Calendar, Droplets, Dumbbell, Moon, Scale, Utensils } from 'lucide-react';
import {
  resolveSectionHeroImage,
  type CustomerProgressSummary,
} from '../../lib/fitplanSmartExperience';
import type { AppLanguage } from '../../lib/customerStore';
import { ProgressBar, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';

interface ProgressHistoryViewProps {
  lang: AppLanguage;
  progress: CustomerProgressSummary;
  waterTargetGlasses: number;
}

export function ProgressHistoryView({
  lang,
  progress,
  waterTargetGlasses,
}: ProgressHistoryViewProps) {
  const so = lang === 'so';
  const [selectedDayNum, setSelectedDayNum] = useState<number | null>(
    progress.historyRows[0]?.dayNum ?? null,
  );

  const selectedRow =
    progress.historyRows.find((r) => r.dayNum === selectedDayNum) || progress.historyRows[0] || null;

  // Simple clean SVG polyline for real weight history (>= 2 points)
  const renderWeightChart = () => {
    const pts = progress.weightHistory;
    if (pts.length < 2) {
      return (
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E8ECEA] p-4 text-xs sm:text-sm text-[#64748B]">
          {so
            ? 'Marka aad diiwaangeliso ugu yaraan 2 cabbir oo miisaan ah waqtiyo kala duwan, jaantuska isbeddelka miisaanku halkan ayuu ka soo muuqan doonaa.'
            : 'Once you log at least 2 weight check-ins over time, your weight trend chart will appear here.'}
        </div>
      );
    }

    const minW = Math.min(...pts.map((p) => p.weightKg)) - 1;
    const maxW = Math.max(...pts.map((p) => p.weightKg)) + 1;
    const span = Math.max(1, maxW - minW);
    const width = 460;
    const height = 140;
    const padX = 24;
    const padY = 18;

    const coords = pts.map((p, idx) => {
      const x = padX + (idx / (pts.length - 1)) * (width - padX * 2);
      const y = height - padY - ((p.weightKg - minW) / span) * (height - padY * 2);
      return { x, y, ...p };
    });

    const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

    return (
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-xl h-36" role="img" aria-label="Weight trend">
          <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="#E2E8F0" strokeWidth="1" />
          <polyline
            fill="none"
            stroke="#0F9D6E"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
          {coords.map((c) => (
            <g key={c.dayNum}>
              <circle cx={c.x} cy={c.y} r="4" fill="#0F2438" />
              <text
                x={c.x}
                y={c.y - 9}
                textAnchor="middle"
                className="fill-[#0F2438] text-[10px] font-bold"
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
      {/* Photographic Progress Banner */}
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
              ? `${progress.loggedDaysCount} maalmood la kaydiyey`
              : `${progress.loggedDaysCount} days recorded`
            : so
              ? 'Xog dhab ah oo keliya'
              : 'Real data only'
        }
        title={so ? 'Horumarkayga & Taariikhda' : 'My Progress & History'}
        subtitle={
          so
            ? 'Horumarku waa safar joogto ah. Tallaabo kasta oo yar way xisaabtantaa — FitPlan wuxuu ku tusaa kaliya xogtaada dhabta ah.'
            : 'Progress is built step by step. FitPlan displays only your real logged records with zero fabricated metrics.'
        }
      />

      {/* Weight Trend Card */}
      <WellnessCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-[#0F9D6E]" />
            <h2 className="text-base sm:text-lg font-bold text-[#0F2438]">
              {so ? 'Isbeddelka Miisaanka' : 'Weight Overview'}
            </h2>
          </div>
          {progress.weightChangeKg !== null && (
            <span className="text-sm font-bold font-mono-tabular text-[#0F9D6E]">
              {progress.weightChangeKg > 0 ? `+${progress.weightChangeKg}` : progress.weightChangeKg} kg
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 font-mono-tabular">
          <div className="rounded-xl bg-[#F7F8F5] p-3">
            <div className="text-[11px] text-[#64748B]">{so ? 'Bilowgii' : 'Starting'}</div>
            <div className="text-base sm:text-lg font-extrabold text-[#0F2438] mt-0.5">
              {progress.startingWeightKg !== null ? `${progress.startingWeightKg} kg` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-[#F7F8F5] p-3">
            <div className="text-[11px] text-[#64748B]">{so ? 'Hadda' : 'Current'}</div>
            <div className="text-base sm:text-lg font-extrabold text-[#0F2438] mt-0.5">
              {progress.currentWeightKg !== null ? `${progress.currentWeightKg} kg` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-[#F7F8F5] p-3">
            <div className="text-[11px] text-[#64748B]">{so ? 'Yoolka' : 'Target'}</div>
            <div className="text-base sm:text-lg font-extrabold text-[#0F2438] mt-0.5">
              {progress.targetWeightKg !== null ? `${progress.targetWeightKg} kg` : '—'}
            </div>
          </div>
        </div>

        {renderWeightChart()}

        <p className="text-xs text-[#64748B] leading-relaxed">
          {so
            ? 'Xusuusnow: Miisaanka maalinlaha ahi wuu kor u kici karaa ama hoos u dhici karaa biyaha iyo cuntada awgood. Isbeddelka maalinlaha ahi ma aha caddayn dufan kordhay ama lumay — fiiri jihada guud ee toddobaadyada.'
            : 'Remember: Daily weight naturally fluctuates due to hydration and food volume. A single day’s change is not proof of fat gain or loss — focus on your multi-week trend.'}
        </p>
      </WellnessCard>

      {/* Adherence Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <WellnessCard className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F2438]">
            <Utensils className="w-4 h-4 text-[#0F9D6E]" />
            <span>{so ? 'Raacidda Cuntada' : 'Meal Adherence'}</span>
          </div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#0F2438]">
            {progress.mealAdherencePct !== null ? `${progress.mealAdherencePct}%` : '—'}
          </div>
          {progress.mealAdherencePct !== null && <ProgressBar percent={progress.mealAdherencePct} tone="green" />}
          <div className="text-xs text-[#64748B] font-mono-tabular">
            {progress.avgDailyCalories !== null
              ? `${so ? 'Celcelis:' : 'Avg:'} ${progress.avgDailyCalories} kcal · ${progress.avgDailyProteinG ?? 0}g P`
              : so ? 'Xog cunto lama gelin weli' : 'No meals logged yet'}
          </div>
        </WellnessCard>

        <WellnessCard className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F2438]">
            <Droplets className="w-4 h-4 text-[#0284C7]" />
            <span>{so ? 'Dhammaystirka Biyaha' : 'Water Completion'}</span>
          </div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#0F2438]">
            {progress.waterCompletionPct !== null ? `${progress.waterCompletionPct}%` : '—'}
          </div>
          {progress.waterCompletionPct !== null && <ProgressBar percent={progress.waterCompletionPct} tone="navy" />}
          <div className="text-xs text-[#64748B]">
            {progress.waterDaysMet > 0
              ? so
                ? `${progress.waterDaysMet} maalmood ayaad gaartay bartilmaameedka`
                : `Target met on ${progress.waterDaysMet} days`
              : so ? 'Xog biyo lama gelin weli' : 'No water logged yet'}
          </div>
        </WellnessCard>

        <WellnessCard className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F2438]">
            <Dumbbell className="w-4 h-4 text-[#0F9D6E]" />
            <span>{so ? 'Joogteynta Jimicsiga' : 'Workout Consistency'}</span>
          </div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#0F2438]">
            {progress.workoutConsistencyPct !== null ? `${progress.workoutConsistencyPct}%` : '—'}
          </div>
          {progress.workoutConsistencyPct !== null && (
            <ProgressBar percent={progress.workoutConsistencyPct} tone="green" />
          )}
          <div className="text-xs text-[#64748B]">
            {so
              ? `${progress.workoutsCompleted} jimicsi oo la dhammeeyey`
              : `${progress.workoutsCompleted} workouts completed`}
          </div>
        </WellnessCard>

        <WellnessCard className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F2438]">
            <Moon className="w-4 h-4 text-[#0F2438]" />
            <span>{so ? 'Hurdo & Soo Kabasho' : 'Sleep & Recovery'}</span>
          </div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#0F2438]">
            {progress.avgSleepHours !== null ? `${progress.avgSleepHours} h` : '—'}
          </div>
          <div className="text-xs text-[#64748B] leading-relaxed">
            {progress.recoverySummary.hasSufficientData
              ? so
                ? `Fiican: ${progress.recoverySummary.goodDays} · Dhex: ${progress.recoverySummary.moderateDays} · Yar: ${progress.recoverySummary.poorDays}`
                : `Good: ${progress.recoverySummary.goodDays} · Moderate: ${progress.recoverySummary.moderateDays} · Poor: ${progress.recoverySummary.poorDays}`
              : so
                ? 'Xog ku filan weli lama helin (ugu yaraan 2 maalmood)'
                : 'Log at least 2 recovery days to see trends'}
          </div>
        </WellnessCard>
      </div>

      {/* Previous Dates Activity Review */}
      <WellnessCard className="space-y-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[#0F2438]" />
          <h2 className="text-base sm:text-lg font-bold text-[#0F2438]">
            {so ? 'Taariikhda Maalmihii Hore' : 'Previous Days History'}
          </h2>
        </div>

        {progress.historyRows.length === 0 ? (
          <p className="text-sm text-[#64748B]">
            {so
              ? 'Weli ma jiraan maalmo la kaydiyey. Marka aad maanta buuxiso bogga Maanta, taariikhdaadu halkan ayay ku keydsanaan doontaa.'
              : 'No recorded days yet. Complete today’s check-in to start building your history.'}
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
                      ? 'bg-[#0F2438] border-[#0F2438] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#0F2438] hover:bg-[#F7F8F5]'
                  }`}
                >
                  {row.dateIso}
                </button>
              ))}
            </div>

            {selectedRow && (
              <div className="rounded-xl bg-[#F7F8F5] border border-[#E8ECEA] p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono-tabular">
                <div>
                  <div className="text-[#64748B]">{so ? 'Cuntooyinka' : 'Meals'}</div>
                  <div className="text-sm font-bold text-[#0F2438] mt-0.5">{selectedRow.mealsCompletedCount} / 3</div>
                </div>
                <div>
                  <div className="text-[#64748B]">{so ? 'Kalooriga' : 'Calories'}</div>
                  <div className="text-sm font-bold text-[#0F2438] mt-0.5">
                    {selectedRow.caloriesLogged !== null ? `${selectedRow.caloriesLogged} kcal` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">{so ? 'Biyaha' : 'Water'}</div>
                  <div className="text-sm font-bold text-[#0F2438] mt-0.5">
                    {selectedRow.waterGlasses} / {waterTargetGlasses} {so ? 'koob' : 'cups'}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">{so ? 'Jimicsiga' : 'Workout'}</div>
                  <div className="text-sm font-bold text-[#0F2438] mt-0.5">{selectedRow.workoutStatus}</div>
                </div>
                <div>
                  <div className="text-[#64748B]">{so ? 'Hurdada' : 'Sleep'}</div>
                  <div className="text-sm font-bold text-[#0F2438] mt-0.5">
                    {selectedRow.sleepHours !== null ? `${selectedRow.sleepHours} h` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">{so ? 'Miisaanka' : 'Weight'}</div>
                  <div className="text-sm font-bold text-[#0F2438] mt-0.5">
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
