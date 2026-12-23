import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipForward,
} from 'lucide-react';
import {
  resolveSectionHeroImage,
  type AdaptedDailyWorkoutPlan,
  type DailyCheckinRecord,
  type ExtendedDayTrackerEntry,
  type RecoveryStatusKey,
  type WorkoutDifficultyKey,
} from '../../lib/fitplanSmartExperience';
import type { AppLanguage } from '../../lib/customerStore';
import { SemanticBanner, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';

interface SmartWorkoutViewProps {
  lang: AppLanguage;
  todayDayNum: number;
  todayDateIso: string;
  workoutLocation?: string | null;
  sessionTitleSo: string;
  sessionTitleEn: string;
  todayTracker: ExtendedDayTrackerEntry;
  adaptedWorkout: AdaptedDailyWorkoutPlan;
  concerningSymptoms: boolean;
  onToggleConcerningSymptoms: (val: boolean) => void;
  onUpdateTracker: (updater: (prev: ExtendedDayTrackerEntry) => ExtendedDayTrackerEntry) => void;
  onOpen3DViewer: () => void;
  isFromBook?: boolean;
  bookTimeRange?: string;
  bookSafetyNote?: string;
}

export function SmartWorkoutView({
  lang,
  todayDayNum,
  todayDateIso,
  workoutLocation,
  sessionTitleSo,
  sessionTitleEn,
  todayTracker,
  adaptedWorkout,
  concerningSymptoms,
  onToggleConcerningSymptoms,
  onUpdateTracker,
  onOpen3DViewer,
  isFromBook = false,
  bookTimeRange = '',
  bookSafetyNote = '',
}: SmartWorkoutViewProps) {
  const so = lang === 'so';
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [actualMinutes, setActualMinutes] = useState<number>(
    todayTracker.workoutLog?.actualDurationMin || adaptedWorkout.adjustedDurationMin || 25,
  );
  const [difficulty, setDifficulty] = useState<WorkoutDifficultyKey>(
    todayTracker.workoutLog?.difficulty || 'just_right',
  );
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const checkin: Partial<DailyCheckinRecord> = todayTracker.dailyCheckin || {};
  const workoutStatus =
    todayTracker.workoutLog?.status ||
    checkin.workoutStatus ||
    (todayTracker.workout ? 'completed' : 'pending');

  const formatClock = (sec: number) => {
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const patchRecoveryInput = (patch: Partial<DailyCheckinRecord>) => {
    const nowIso = new Date().toISOString();
    onUpdateTracker((prev) => ({
      ...prev,
      dateIso: todayDateIso,
      dailyCheckin: {
        dateIso: todayDateIso,
        mealsChecked: Boolean(prev.breakfast || prev.lunch || prev.dinner || prev.dailyCheckin?.mealsChecked),
        waterGlasses: prev.waterGlasses || 0,
        waterLogged: Boolean(prev.dailyCheckin?.waterLogged || (prev.waterGlasses || 0) > 0),
        workoutStatus: prev.dailyCheckin?.workoutStatus || (prev.workout ? 'completed' : 'pending'),
        energyLevel: prev.dailyCheckin?.energyLevel ?? null,
        fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
        sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
        recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
        sleepHours: prev.dailyCheckin?.sleepHours ?? (prev.sleepHours || null),
        sleepQuality: prev.dailyCheckin?.sleepQuality ?? null,
        ...patch,
        updatedAt: nowIso,
      },
      updatedAt: nowIso,
      pendingSync: true,
    }));
  };

  const saveWorkoutOutcome = (status: 'completed' | 'skipped' | 'paused') => {
    const nowIso = new Date().toISOString();
    if (status === 'completed' || status === 'skipped') {
      setTimerRunning(false);
    }
    const loggedMin = elapsedSec >= 60 ? Math.round(elapsedSec / 60) : actualMinutes;
    onUpdateTracker((prev) => ({
      ...prev,
      dateIso: todayDateIso,
      workout: status === 'completed',
      exerciseDone:
        status === 'completed'
          ? adaptedWorkout.exercises.map(() => true)
          : prev.exerciseDone || [],
      workoutLog: {
        status,
        actualDurationMin: status === 'skipped' ? 0 : loggedMin,
        difficulty,
        fatigueLevel: checkin.fatigueLevel ?? undefined,
        adaptedMode: adaptedWorkout.adaptationMode,
        updatedAt: nowIso,
      },
      dailyCheckin: {
        dateIso: todayDateIso,
        mealsChecked: Boolean(prev.breakfast || prev.lunch || prev.dinner || prev.dailyCheckin?.mealsChecked),
        waterGlasses: prev.waterGlasses || 0,
        waterLogged: Boolean(prev.dailyCheckin?.waterLogged || (prev.waterGlasses || 0) > 0),
        workoutStatus: status === 'paused' ? 'pending' : status,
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
    }));
    setSavedMsg(
      status === 'completed'
        ? so ? 'Hambalyo! Jimicsiga maanta waa la diiwaangeliyey.' : 'Workout completed and saved!'
        : status === 'skipped'
          ? so ? 'Waa la kaydiyey in aad maanta dhaaftay — FitPlan kuma ciqaabayo culeys dheeraad ah.' : 'Marked skipped — FitPlan will not punish you with extra intensity.'
          : so ? 'Jimicsiga waa la hakiyey.' : 'Workout paused.',
    );
    window.setTimeout(() => setSavedMsg(''), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Context-Aware Workout Photographic Banner (Home / Outdoor / Gym) */}
      <SectionHeroBanner
        lang={lang}
        asset={resolveSectionHeroImage({
          section: 'jimicsiga',
          todayDateIso,
          workoutLocation,
        })}
        eyebrow={so ? 'JIMICSIGA · FITPLAN' : 'WORKOUT · FITPLAN'}
        amberBadge={
          so
            ? `Maalinta ${todayDayNum}aad · ${adaptedWorkout.adjustedDurationMin} daqiiqo`
            : `Day ${todayDayNum} · ${adaptedWorkout.adjustedDurationMin} min`
        }
        title={so ? sessionTitleSo : sessionTitleEn}
        subtitle={
          bookSafetyNote
            ? `${so ? adaptedWorkout.intensityLabelSo : adaptedWorkout.intensityLabelEn} · ${bookSafetyNote}`
            : (so ? adaptedWorkout.intensityLabelSo : adaptedWorkout.intensityLabelEn)
        }
        metaLine={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#34D399]" />
            <span>
              {isFromBook
                ? so
                  ? `Qorshaha Buugga${bookTimeRange ? ` · ${bookTimeRange}` : ''} — App-ku wuxuu kuu duubaa horumarkaaga`
                  : `From Book${bookTimeRange ? ` · ${bookTimeRange}` : ''} — App logs your activity dynamically`
                : so
                  ? 'FitPlan ayaa doorta oo habeeya jimicsiyada si badbaado leh'
                  : 'FitPlan controls and adapts your exercises safely'}
            </span>
          </span>
        }
        actions={
          adaptedWorkout.exercises.length > 0 ? (
            <button
              type="button"
              onClick={onOpen3DViewer}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition"
            >
              <Eye className="w-4 h-4" />
              <span>{so ? 'Eeg Qaabka Jimicsiga' : 'View Exercise Guide'}</span>
            </button>
          ) : undefined
        }
      />

      {/* Pre-Workout Daily Check-In (Drives Real-Time Safe Adaptation) */}
      <WellnessCard className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#0F2438]">
            {so ? 'Hubinta Ka Hor Jimicsiga (Daily Check-In)' : 'Pre-Workout Readiness Check-In'}
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            {so
              ? 'Jawaabahan waxay FitPlan ka caawiyaan inuu fududeeyo ama habeeyo jimicsigaaga maanta.'
              : 'Your answers let FitPlan automatically adjust today’s sets, duration, and rest safely.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#0F2438]">{so ? 'Sidee tamartaadu tahay?' : 'Energy (1–5)'}</div>
            <div className="grid grid-cols-5 gap-1">
              {([1, 2, 3, 4, 5] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => patchRecoveryInput({ energyLevel: v })}
                  className={`min-h-[40px] rounded-lg border text-xs font-bold font-mono-tabular ${
                    checkin.energyLevel === v
                      ? 'bg-[#0F2438] border-[#0F2438] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#0F2438]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#0F2438]">{so ? 'Ma dareemaysaa daal?' : 'Fatigue (1–5)'}</div>
            <div className="grid grid-cols-5 gap-1">
              {([1, 2, 3, 4, 5] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => patchRecoveryInput({ fatigueLevel: v })}
                  className={`min-h-[40px] rounded-lg border text-xs font-bold font-mono-tabular ${
                    checkin.fatigueLevel === v
                      ? 'bg-[#0F2438] border-[#0F2438] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#0F2438]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#0F2438]">{so ? 'Murqaha ma ku xanuunayaan?' : 'Soreness (1–5)'}</div>
            <div className="grid grid-cols-5 gap-1">
              {([1, 2, 3, 4, 5] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => patchRecoveryInput({ sorenessLevel: v })}
                  className={`min-h-[40px] rounded-lg border text-xs font-bold font-mono-tabular ${
                    checkin.sorenessLevel === v
                      ? 'bg-[#0F2438] border-[#0F2438] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#0F2438]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#0F2438]">{so ? 'Sidee tahay soo kabashadaadu?' : 'Recovery'}</div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'good', so: 'Fiican', en: 'Good' },
                  { id: 'moderate', so: 'Dhex', en: 'Fair' },
                  { id: 'poor', so: 'Yar', en: 'Poor' },
                ] as Array<{ id: RecoveryStatusKey; so: string; en: string }>
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => patchRecoveryInput({ recoveryStatus: r.id })}
                  className={`min-h-[40px] rounded-lg border text-xs font-bold ${
                    checkin.recoveryStatus === r.id
                      ? 'bg-[#0F9D6E] border-[#0F9D6E] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#0F2438]'
                  }`}
                >
                  {so ? r.so : r.en}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Concerning symptom safety toggle */}
        <div className="pt-3 border-t border-[#E8ECEA] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2.5 text-xs text-[#475569] cursor-pointer">
            <input
              type="checkbox"
              checked={concerningSymptoms}
              onChange={(e) => onToggleConcerningSymptoms(e.target.checked)}
              className="w-4 h-4 accent-[#DC2626]"
            />
            <span>
              {so
                ? 'Waxaan dareemayaa wareer, xabad-xanuun, neef-qabatin, ama dhaawac daran maanta'
                : 'I am experiencing dizziness, chest pain, shortness of breath, or acute injury today'}
            </span>
          </label>
        </div>
      </WellnessCard>

      {/* Adaptation Explanation Banner */}
      <SemanticBanner
        tone={
          adaptedWorkout.adaptationMode === 'safety_stop'
            ? 'red'
            : adaptedWorkout.adaptationMode === 'recovery_day' ||
                adaptedWorkout.adaptationMode === 'reduced_intensity' ||
                adaptedWorkout.adaptationMode === 'conservative_baseline'
              ? 'amber'
              : 'green'
        }
        title={so ? adaptedWorkout.intensityLabelSo : adaptedWorkout.intensityLabelEn}
        body={so ? adaptedWorkout.explanationSo : adaptedWorkout.explanationEn}
      >
        {(adaptedWorkout.safetyGuidanceSo || adaptedWorkout.safetyGuidanceEn) && (
          <p className="text-xs font-semibold pt-1 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{so ? adaptedWorkout.safetyGuidanceSo : adaptedWorkout.safetyGuidanceEn}</span>
          </p>
        )}
      </SemanticBanner>

      {savedMsg && <SemanticBanner tone="green" title={savedMsg} />}

      {/* FitPlan-Controlled Prescribed Exercises List */}
      {adaptedWorkout.exercises.length > 0 && (
        <WellnessCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E8ECEA]">
            <div>
              <h2 className="text-base font-bold text-[#0F2438]">
                {so ? 'Liiska Jimicsiga Maanta (FitPlan)' : 'Today’s Prescribed Exercises'}
              </h2>
              <div className="text-xs text-[#64748B] font-mono-tabular mt-0.5">
                {adaptedWorkout.adjustedDurationMin} {so ? 'daqiiqo' : 'min'} · {adaptedWorkout.exercises.length}{' '}
                {so ? 'jimicsi' : 'exercises'}
              </div>
            </div>

            {/* Live Session Timer Controls */}
            <div className="flex items-center gap-2">
              <div className="px-3 py-2 rounded-xl bg-[#F7F8F5] border border-[#E2E8F0] font-mono-tabular text-sm font-bold text-[#0F2438]">
                {formatClock(elapsedSec)}
              </div>
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{timerRunning ? (so ? 'Haki' : 'Pause') : elapsedSec > 0 ? (so ? 'Sii wad' : 'Resume') : (so ? 'Bilow' : 'Start')}</span>
              </button>
              {elapsedSec > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setElapsedSec(0);
                  }}
                  aria-label={so ? 'Dib u bilow saacadda' : 'Reset timer'}
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-[#CBD5E1] flex items-center justify-center text-[#475569]"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <ol className="divide-y divide-[#E8ECEA]">
            {adaptedWorkout.exercises.map((ex, idx) => (
              <li key={ex.id} className="py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#0F2438]">
                    {idx + 1}. {ex.name}
                  </div>
                  <div className="text-xs text-[#64748B] font-mono-tabular mt-0.5">
                    {ex.sets} sets · {ex.reps} · {so ? 'Nasasho:' : 'Rest:'} {ex.restSec}s
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-[#64748B] whitespace-nowrap">
                  {so ? 'FitPlan' : 'Prescribed'}
                </span>
              </li>
            ))}
          </ol>

          {/* Post-Workout Log (Duration, Difficulty, Complete / Skip) */}
          <div className="pt-4 border-t border-[#E8ECEA] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="workout-actual-min" className="text-xs font-bold text-[#0F2438] block">
                  {so ? 'Muddada dhabta ah (daqiiqo):' : 'Actual duration (minutes):'}
                </label>
                <input
                  id="workout-actual-min"
                  type="number"
                  min={0}
                  max={180}
                  value={actualMinutes}
                  onChange={(e) => setActualMinutes(Math.max(0, Number(e.target.value) || 0))}
                  className="w-32 min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-sm font-bold font-mono-tabular text-[#0F2438]"
                />
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[#0F2438]">
                  {so ? 'Sidee kuugu adkaa jimicsigu?' : 'How difficult was this session?'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'easy', so: 'Fudud', en: 'Easy' },
                      { id: 'just_right', so: 'Ku habboon', en: 'Just right' },
                      { id: 'hard', so: 'Adag', en: 'Hard' },
                      { id: 'too_hard', so: 'Aad u adag', en: 'Too hard' },
                    ] as Array<{ id: WorkoutDifficultyKey; so: string; en: string }>
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDifficulty(d.id)}
                      className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold ${
                        difficulty === d.id
                          ? 'bg-[#0F2438] border-[#0F2438] text-white'
                          : 'bg-white border-[#CBD5E1] text-[#0F2438]'
                      }`}
                    >
                      {so ? d.so : d.en}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => saveWorkoutOutcome('completed')}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {workoutStatus === 'completed'
                    ? so ? '✓ Waan Dhammeeyey (Cusboonaysii)' : '✓ Completed (Update)'
                    : so ? 'Calaamadee Waan Dhammeeyey' : 'Mark Completed'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => saveWorkoutOutcome('skipped')}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F7F8F5] text-[#475569] text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <SkipForward className="w-4 h-4" />
                <span>{so ? 'Maanta Dhaaf' : 'Skip Today'}</span>
              </button>
            </div>
          </div>
        </WellnessCard>
      )}
    </div>
  );
}
