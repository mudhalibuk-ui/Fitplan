import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Eye,
  Film,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  SlidersHorizontal,
  Timer,
  UserCheck,
} from 'lucide-react';
import {
  resolveSectionHeroImage,
  type AdaptedDailyWorkoutPlan,
  type DailyCheckinRecord,
  type ExtendedDayTrackerEntry,
  type RecoveryStatusKey,
  type WorkoutDifficultyKey,
} from '../../lib/fitplanSmartExperience';
import { resolveExercisePoseImage } from '../../lib/somaliFoodImages';
import type { AppLanguage } from '../../lib/customerStore';
import {
  resolveExerciseAnimationId,
  resolveGenderedExerciseVideoUrl,
} from '../../data/exerciseCatalog60';
import { ProgressBar, SemanticBanner, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';
import { SpecialMuscleWorkoutSection } from './SpecialMuscleWorkoutSection';
import { GuidedWorkoutPlayerModal } from '../workout3d/GuidedWorkoutPlayerModal';

interface SmartWorkoutViewProps {
  lang: AppLanguage;
  todayDayNum: number;
  todayDateIso: string;
  workoutLocation?: string | null;
  trainerGender?: 'rag' | 'dumar';
  onChangeTrainerGender?: (next: 'rag' | 'dumar') => void;
  sessionTitleSo: string;
  sessionTitleEn: string;
  todayTracker: ExtendedDayTrackerEntry;
  adaptedWorkout: AdaptedDailyWorkoutPlan;
  concerningSymptoms: boolean;
  onToggleConcerningSymptoms: (val: boolean) => void;
  onUpdateTracker: (updater: (prev: ExtendedDayTrackerEntry) => ExtendedDayTrackerEntry) => void;
  onOpen3DViewer: (exerciseIdx?: number) => void;
  isFromBook?: boolean;
  bookTimeRange?: string;
  bookSafetyNote?: string;
}

function targetMusclesForPose(poseKey: string | undefined, so: boolean): string {
  const k = String(poseKey || '').toLowerCase();
  if (k.includes('squat') || k.includes('lunge') || k.includes('legpress') || k.includes('calf')) {
    return so ? 'Lugaha & Bowdyaha' : 'Legs & Glutes';
  }
  if (k.includes('pushup') || k.includes('chest') || k.includes('dip')) {
    return so ? 'Laabta & Gacmaha' : 'Chest & Triceps';
  }
  if (k.includes('row') || k.includes('pulldown') || k.includes('hinge')) {
    return so ? 'Dhabarka & Garbaha' : 'Back & Posterior Chain';
  }
  if (k.includes('shoulder') || k.includes('lateral') || k.includes('curl')) {
    return so ? 'Garbaha & Gacmaha' : 'Shoulders & Arms';
  }
  if (k.includes('plank') || k.includes('deadbug') || k.includes('birddog') || k.includes('twist') || k.includes('bridge')) {
    return so ? 'Caloosha & Dhexdhexaadka' : 'Core & Stability';
  }
  if (k.includes('walk') || k.includes('bike')) {
    return so ? 'Wadnaha & Lugaha (Cardio)' : 'Cardio & Lower Body';
  }
  if (k.includes('stretch') || k.includes('catcow') || k.includes('breathing')) {
    return so ? 'Dabacsanaanta & Nasashada' : 'Mobility & Recovery';
  }
  return so ? 'Jirka Oo Dhan' : 'Full Body';
}

export function SmartWorkoutView({
  lang,
  todayDayNum,
  todayDateIso,
  workoutLocation,
  trainerGender = 'rag',
  onChangeTrainerGender,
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
  const [trackingMode, setTrackingMode] = useState<'simple' | 'detailed'>('simple');
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [actualMinutes, setActualMinutes] = useState<number>(
    todayTracker.workoutLog?.actualDurationMin || adaptedWorkout.adjustedDurationMin || 25,
  );
  const [equipmentWeightKg, setEquipmentWeightKg] = useState<string>('');
  const [difficulty, setDifficulty] = useState<WorkoutDifficultyKey>(
    todayTracker.workoutLog?.difficulty || 'just_right',
  );
  const [savedMsg, setSavedMsg] = useState('');
  const [activeGender, setActiveGender] = useState<'rag' | 'dumar'>(trainerGender);
  const [playingCardId, setPlayingCardId] = useState<string | null>(null);
  const [guidedPlayerOpen, setGuidedPlayerOpen] = useState(false);
  const [guidedStartIdx, setGuidedStartIdx] = useState(0);

  useEffect(() => {
    setActiveGender(trainerGender);
  }, [trainerGender]);

  const handleSelectGender = (g: 'rag' | 'dumar') => {
    setActiveGender(g);
    onChangeTrainerGender?.(g);
  };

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

  // Support both boolean[] and Record<number, boolean> forms of exerciseDone safely
  const isExerciseDone = (idx: number): boolean => {
    const raw = todayTracker.exerciseDone as unknown;
    if (Array.isArray(raw)) return Boolean(raw[idx]);
    if (raw && typeof raw === 'object') return Boolean((raw as Record<number, boolean>)[idx]);
    return false;
  };

  const completedExercisesCount = adaptedWorkout.exercises.filter((_, idx) =>
    isExerciseDone(idx),
  ).length;
  const exerciseProgressPct =
    adaptedWorkout.exercises.length > 0
      ? Math.round((completedExercisesCount / adaptedWorkout.exercises.length) * 100)
      : workoutStatus === 'completed'
        ? 100
        : 0;

  const toggleSingleExerciseDone = (idx: number, forceValue?: boolean) => {
    const nowIso = new Date().toISOString();
    onUpdateTracker((prev) => {
      const nextArr = adaptedWorkout.exercises.map((_, i) => {
        const raw = prev.exerciseDone as unknown;
        const cur = Array.isArray(raw)
          ? Boolean(raw[i])
          : raw && typeof raw === 'object'
            ? Boolean((raw as Record<number, boolean>)[i])
            : false;
        if (i === idx) return typeof forceValue === 'boolean' ? forceValue : !cur;
        return cur;
      });
      const allDone = nextArr.length > 0 && nextArr.every(Boolean);
      return {
        ...prev,
        dateIso: todayDateIso,
        exerciseDone: nextArr,
        workout: allDone ? true : prev.workout,
        updatedAt: nowIso,
        pendingSync: true,
      };
    });
  };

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
        mealsChecked: Boolean(
          prev.breakfast || prev.lunch || prev.dinner || prev.dailyCheckin?.mealsChecked,
        ),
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
        mealsChecked: Boolean(
          prev.breakfast || prev.lunch || prev.dinner || prev.dailyCheckin?.mealsChecked,
        ),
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
        ? so
          ? 'Hambalyo! Jimicsiga maanta waa la diiwaangeliyey.'
          : 'Workout completed and saved!'
        : status === 'skipped'
          ? so
            ? 'Waa la kaydiyey in aad maanta dhaaftay — FitPlan kuma ciqaabayo culeys dheeraad ah.'
            : 'Marked skipped — FitPlan will not punish you with extra intensity.'
          : so
            ? 'Jimicsiga waa la hakiyey.'
            : 'Workout paused.',
    );
    window.setTimeout(() => setSavedMsg(''), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Static Prescribed Workout Hero Banner */}
      <SectionHeroBanner
        lang={lang}
        asset={resolveSectionHeroImage({
          section: 'jimicsiga',
          todayDateIso,
          workoutLocation,
        })}
        eyebrow={so ? 'JIMICSI · FITPLAN' : 'WORKOUT · FITPLAN'}
        amberBadge={
          adaptedWorkout.cycleBadgeSo
            ? `${so ? adaptedWorkout.cycleBadgeSo : adaptedWorkout.cycleBadgeEn} · ${adaptedWorkout.adjustedDurationMin} ${so ? 'daq' : 'min'}`
            : so
              ? `Maalinta ${todayDayNum}aad · ${adaptedWorkout.adjustedDurationMin} daqiiqo`
              : `Day ${todayDayNum} · ${adaptedWorkout.adjustedDurationMin} min`
        }
        title={so ? sessionTitleSo : sessionTitleEn}
        subtitle={
          bookSafetyNote
            ? `${so ? adaptedWorkout.intensityLabelSo : adaptedWorkout.intensityLabelEn} · ${bookSafetyNote}`
            : so
              ? adaptedWorkout.intensityLabelSo
              : adaptedWorkout.intensityLabelEn
        }
        metaLine={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#E8B86D]" />
              <span>
                {isFromBook
                  ? so
                    ? `Jadwal Go’an (Buugga)${bookTimeRange ? ` · ${bookTimeRange}` : ''} — Lama beddeli karo`
                    : `Fixed Book Schedule${bookTimeRange ? ` · ${bookTimeRange}` : ''} — Non-editable`
                  : so
                    ? 'Jadwalka jimicsiga waa go’an — FitPlan ayaa diyaariyey'
                    : 'Static prescribed workout schedule — managed by FitPlan'}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-[#F5E1B9]">
              <UserCheck className="w-3.5 h-3.5 text-[#E8B86D]" />
              <span>
                {activeGender === 'dumar'
                  ? so
                    ? 'Tababare: Dumar Xijaaban'
                    : 'Trainer: Female (Modest)'
                  : so
                    ? 'Tababare: Rag'
                    : 'Trainer: Male'}
              </span>
            </span>
          </span>
        }
        actions={
          adaptedWorkout.exercises.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setGuidedStartIdx(0);
                  setGuidedPlayerOpen(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap transition shadow-sm"
              >
                <Play className="w-4 h-4" />
                <span>{so ? 'Bilow Tababarka (Set-by-Set)' : 'Start Guided Workout'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpen3DViewer(0)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition"
              >
                <Eye className="w-4 h-4" />
                <span>{so ? '3D Muuqaal' : '3D Guide'}</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {/* Adaptation / Safety Explanation Banner */}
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

      {/* TODAY'S EXERCISES — STRICTLY PRESCRIBED BY FITPLAN (LOCKED) */}
      {adaptedWorkout.exercises.length > 0 && (
        <section aria-label={so ? 'Jimicsiyada Maanta' : 'Today’s Exercises'} className="space-y-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
              <div>
                <div className="text-xs font-extrabold tracking-[0.14em] uppercase text-[#16A36A] inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {so ? 'JADWALKA MAANTA (GO’AN)' : 'TODAY’S STATIC SCHEDULE'}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#123D2B] dark:text-[#ECF4EF] mt-0.5">
                  {so ? 'Jimicsiyada FitPlan ee Maanta' : 'FitPlan Prescribed Exercises'}
                </h2>
              </div>

              {/* Global Rag / Dumar Xijaaban Gender Sync Switch */}
              <div className="inline-flex p-1 rounded-xl bg-[#F2F6F3] dark:bg-[#162821] border border-[#DCE5DF] dark:border-[#243B31] self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => handleSelectGender('rag')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-extrabold transition ${
                    activeGender === 'rag'
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white'
                      : 'text-[#5C6B63] dark:text-[#98B2A6] hover:text-[#123D2B] dark:hover:text-white'
                  }`}
                >
                  {so ? 'Rag (60)' : 'Male (60)'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectGender('dumar')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-extrabold transition ${
                    activeGender === 'dumar'
                      ? 'bg-[#16A36A] text-white'
                      : 'text-[#5C6B63] dark:text-[#98B2A6] hover:text-[#123D2B] dark:hover:text-white'
                  }`}
                >
                  {so ? 'Dumar Xijaaban (60)' : 'Modest Female (60)'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-3 text-xs font-mono-tabular">
                <span className="font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                  {completedExercisesCount} / {adaptedWorkout.exercises.length}{' '}
                  {so ? 'la dhammeeyey' : 'completed'}
                </span>
                <span className="text-[#5C6B63] dark:text-[#98B2A6]">·</span>
                <span className="text-[#5C6B63] dark:text-[#98B2A6]">
                  ~{adaptedWorkout.adjustedDurationMin} {so ? 'daqiiqo' : 'min'}
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#5C6B63] dark:text-[#98B2A6]">
                <Lock className="w-3.5 h-3.5 text-[#16A36A]" />
                <span>
                  {so
                    ? 'Lama beddeli karo — keliya jadwalka FitPlan ayaa la sameynayaa'
                    : 'Locked — follow only FitPlan’s prescribed schedule'}
                </span>
              </span>
            </div>
          </div>

          <ProgressBar percent={exerciseProgressPct} tone="green" heightClass="h-2" />

          {/* Modern Athletic Exercise Cards with Direct Gender-Synced Video & 3D Controls */}
          <div className="grid grid-cols-1 gap-4">
            {adaptedWorkout.exercises.map((ex, idx) => {
              const done = isExerciseDone(idx);
              const animId = resolveExerciseAnimationId(ex.poseKey, ex.name);
              const poseImg = resolveExercisePoseImage(animId, activeGender, ex.name);
              const videoUrl = resolveGenderedExerciseVideoUrl(animId, activeGender, ex.name);
              const isVideoActive = playingCardId === ex.id;
              const muscles = targetMusclesForPose(animId, so);
              const estDurationMin = Math.max(
                2,
                Math.round((ex.sets * (40 + ex.restSec)) / 60),
              );
              const stepNum = String(idx + 1).padStart(2, '0');

              return (
                <article
                  key={ex.id}
                  className={`rounded-3xl overflow-hidden border transition-all flex flex-col ${
                    done
                      ? 'bg-[#F4FBF7] dark:bg-[#0E241B] border-[#16A36A] shadow-[0_10px_28px_-16px_rgba(22,163,106,0.45)]'
                      : 'bg-white dark:bg-[#0E1E17] border-[#DCE6DF] dark:border-[#1E352B] shadow-[0_10px_28px_-18px_rgba(11,35,25,0.25)]'
                  }`}
                >
                  {/* Visual Demonstration Stage */}
                  <div className="relative h-56 bg-[#0B1C15] overflow-hidden">
                    {isVideoActive ? (
                      <video
                        key={`${videoUrl}_${activeGender}`}
                        src={videoUrl}
                        poster={poseImg}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-contain bg-[#0B1C15]"
                      />
                    ) : (
                      <img
                        src={poseImg}
                        alt={ex.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center"
                      />
                    )}
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 pointer-events-none ${
                        isVideoActive
                          ? 'bg-gradient-to-t from-[#071A12]/80 via-transparent to-[#071A12]/30'
                          : 'bg-gradient-to-t from-[#071A12]/92 via-[#071A12]/30 to-[#071A12]/25'
                      }`}
                    />

                    {/* Top Controls Row */}
                    <div className="absolute top-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 bg-[#071A12]/80 backdrop-blur-md border border-white/15 px-2.5 py-1 rounded-xl font-mono-tabular">
                        <span className="text-xs font-extrabold text-[#E8B86D]">{stepNum}</span>
                        <span className="text-white/30">·</span>
                        <span className="text-[11px] font-bold text-white/90">
                          {activeGender === 'dumar' ? (so ? 'Dumar' : 'Female') : so ? 'Rag' : 'Male'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPlayingCardId(isVideoActive ? null : ex.id)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-sm transition whitespace-nowrap ${
                            isVideoActive
                              ? 'bg-[#E8B86D] text-[#071A12]'
                              : 'bg-[#16A36A] hover:bg-[#19B878] text-white'
                          }`}
                        >
                          {isVideoActive ? (
                            <>
                              <Pause className="w-3.5 h-3.5" />
                              <span>{so ? 'Haki' : 'Pause'}</span>
                            </>
                          ) : (
                            <>
                              <Film className="w-3.5 h-3.5" />
                              <span>{so ? 'Daawo Video' : 'Play Video'}</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setGuidedStartIdx(idx);
                            setGuidedPlayerOpen(true);
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#071A12]/75 hover:bg-[#071A12]/90 backdrop-blur-md border border-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                        >
                          <Timer className="w-3.5 h-3.5 text-[#34D399]" />
                          <span>{so ? 'Hagaha' : 'Guide'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Bottom Exercise Title & Muscle Group */}
                    <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-2 text-white pointer-events-none">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#34D399] truncate">
                          {muscles}
                        </div>
                        <h3 className="text-base sm:text-lg font-extrabold leading-snug tracking-tight truncate mt-0.5">
                          {ex.name}
                        </h3>
                      </div>
                      {done && (
                        <span className="inline-flex items-center gap-1 bg-[#16A36A] text-white text-[10px] font-extrabold px-2.5 py-1 rounded-lg shrink-0">
                          <Check className="w-3 h-3" />
                          <span>{so ? 'Dhammaaday' : 'Done'}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Sleek Hairline-Divided Stat Bar & Tactile Action Row */}
                  <div className="p-4 space-y-3.5">
                    <div className="grid grid-cols-4 divide-x divide-[#E6EDE8] dark:divide-[#1F372C] text-center font-mono-tabular">
                      <div className="px-1">
                        <div className="text-[10px] font-semibold text-[#5C6B63] dark:text-[#8FB0A1]">
                          Sets
                        </div>
                        <div className="text-base font-extrabold text-[#123D2B] dark:text-[#F0F7F3] mt-0.5">
                          {ex.sets}
                        </div>
                      </div>
                      <div className="px-1">
                        <div className="text-[10px] font-semibold text-[#5C6B63] dark:text-[#8FB0A1]">
                          {so ? 'Tirada' : 'Reps'}
                        </div>
                        <div className="text-sm sm:text-base font-extrabold text-[#123D2B] dark:text-[#F0F7F3] mt-0.5 truncate">
                          {ex.reps}
                        </div>
                      </div>
                      <div className="px-1">
                        <div className="text-[10px] font-semibold text-[#5C6B63] dark:text-[#8FB0A1]">
                          {so ? 'Nasasho' : 'Rest'}
                        </div>
                        <div className="text-base font-extrabold text-[#16A36A] dark:text-[#34D399] mt-0.5">
                          {ex.restSec}s
                        </div>
                      </div>
                      <div className="px-1">
                        <div className="text-[10px] font-semibold text-[#5C6B63] dark:text-[#8FB0A1]">
                          {so ? 'Waqti' : 'Est.'}
                        </div>
                        <div className="text-base font-extrabold text-[#B47A1D] dark:text-[#E8B86D] mt-0.5">
                          ~{estDurationMin}m
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-[#EDF2EE] dark:border-[#1E352B]">
                      <button
                        type="button"
                        onClick={() => toggleSingleExerciseDone(idx)}
                        className={`flex-1 min-h-[44px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all ${
                          done
                            ? 'bg-[#16A36A] hover:bg-[#128A59] text-white shadow-[0_6px_16px_-6px_rgba(22,163,106,0.5)]'
                            : 'bg-[#123D2B] hover:bg-[#16A36A] dark:bg-[#163227] dark:hover:bg-[#16A36A] text-white'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <Check className="w-4 h-4 shrink-0 text-[#E8B86D]" />
                        )}
                        <span>
                          {done
                            ? so
                              ? 'Waan Dhammeeyey'
                              : 'Exercise Completed'
                            : so
                              ? 'Calaamadee Waan Dhammeeyey'
                              : 'Mark Exercise Done'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpen3DViewer(idx)}
                        aria-label={so ? 'Muuqaalka 3D' : '3D View'}
                        className="min-h-[44px] px-3.5 rounded-2xl border border-[#DCE6DF] dark:border-[#243F34] bg-[#F7FAF8] dark:bg-[#14271F] hover:border-[#16A36A] text-[#123D2B] dark:text-[#ECF4EF] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition shrink-0"
                      >
                        <Eye className="w-4 h-4 text-[#16A36A]" />
                        <span>3D</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* WORKOUT ACTIVITY LOGGING — SIMPLE vs DETAILED TRACKING MODES */}
      <WellnessCard className="space-y-5">
        <div className="flex flex-col gap-3 pb-4 border-b border-[#EDF2EE] dark:border-[#20362D]">
          <div>
            <h2 className="text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF] flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-[#16A36A]" />
              <span>{so ? 'Diiwaangelinta Jimicsiga Maanta' : 'Record Today’s Workout Activity'}</span>
            </h2>
            <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6] mt-0.5">
              {so
                ? 'Dooro hab fudud (Completed / Skipped) ama faahfaahsan (saacad, culeys, dareen).'
                : 'Log simply as Completed/Skipped or switch to Detailed tracking mode.'}
            </p>
          </div>

          {/* Simple vs Detailed Segmented Mode Toggle */}
          <div className="inline-flex p-1 rounded-xl bg-[#F5F4EF] dark:bg-[#162821] border border-[#E4EAE6] dark:border-[#243B31] self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setTrackingMode('simple')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                trackingMode === 'simple'
                  ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white'
                  : 'text-[#5C6B63] dark:text-[#98B2A6] hover:text-[#123D2B] dark:hover:text-white'
              }`}
            >
              {so ? 'Fudud' : 'Simple'}
            </button>
            <button
              type="button"
              onClick={() => setTrackingMode('detailed')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                trackingMode === 'detailed'
                  ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white'
                  : 'text-[#5C6B63] dark:text-[#98B2A6] hover:text-[#123D2B] dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{so ? 'Faahfaahsan' : 'Detailed'}</span>
            </button>
          </div>
        </div>

        {trackingMode === 'detailed' && (
          <div className="space-y-5">
            {/* Live Session Stopwatch */}
            <div className="rounded-2xl bg-[#F8FAF8] dark:bg-[#14271F] border border-[#E4EAE6] dark:border-[#223B31] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#123D2B] text-[#E8B86D] flex items-center justify-center">
                  <Timer className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#5C6B63] dark:text-[#98B2A6]">
                    {so ? 'Saacadda Jimicsiga' : 'Live Session Timer'}
                  </div>
                  <div className="text-xl font-extrabold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]">
                    {formatClock(elapsedSec)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition"
                >
                  {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>
                    {timerRunning
                      ? so
                        ? 'Haki'
                        : 'Pause'
                      : elapsedSec > 0
                        ? so
                          ? 'Sii wad'
                          : 'Resume'
                        : so
                          ? 'Bilow'
                          : 'Start'}
                  </span>
                </button>
                {elapsedSec > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setElapsedSec(0);
                    }}
                    aria-label={so ? 'Dib u bilow saacadda' : 'Reset timer'}
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D4DFD8] dark:border-[#243B31] bg-white dark:bg-[#0D1A14] flex items-center justify-center text-[#5C6B63] dark:text-[#98B2A6]"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Duration, Equipment Weight & Perceived Difficulty */}
            <div className="grid grid-cols-1 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="workout-actual-min" className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF] block">
                  {so ? 'Muddada dhabta ah (daqiiqo)' : 'Actual duration (min)'}
                </label>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#16A36A]" />
                  <input
                    id="workout-actual-min"
                    type="number"
                    min={0}
                    max={180}
                    value={actualMinutes}
                    onChange={(e) => setActualMinutes(Math.max(0, Number(e.target.value) || 0))}
                    className="w-28 min-h-[42px] px-3 rounded-xl border border-[#D4DFD8] dark:border-[#243B31] bg-white dark:bg-[#0D1A14] text-sm font-bold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="workout-weight-kg" className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF] block">
                  {so ? 'Culeyska qalabka (kg — ikhtiyaari)' : 'Equipment weight (kg, optional)'}
                </label>
                <input
                  id="workout-weight-kg"
                  type="number"
                  min={0}
                  max={300}
                  step={0.5}
                  value={equipmentWeightKg}
                  placeholder={so ? 'Tusaale: 10' : 'e.g. 10'}
                  onChange={(e) => setEquipmentWeightKg(e.target.value)}
                  className="w-32 min-h-[42px] px-3 rounded-xl border border-[#D4DFD8] dark:border-[#243B31] bg-white dark:bg-[#0D1A14] text-sm font-bold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                  {so ? 'Heerka adkaanta (Difficulty)' : 'Perceived difficulty'}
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
                      className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold transition ${
                        difficulty === d.id
                          ? 'bg-[#123D2B] dark:bg-[#16A36A] border-[#123D2B] dark:border-[#16A36A] text-white'
                          : 'bg-white dark:bg-[#0D1A14] border-[#D4DFD8] dark:border-[#243B31] text-[#202A25] dark:text-[#C5D8CE]'
                      }`}
                    >
                      {so ? d.so : d.en}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Primary Complete / Skip Buttons */}
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => saveWorkoutOutcome('completed')}
            className="flex-1 min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap transition shadow-xs"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {workoutStatus === 'completed'
                ? so
                  ? '✓ Waan Dhammeeyey (Cusboonaysii)'
                  : '✓ Completed (Update)'
                : so
                  ? 'Calaamadee Waan Dhammeeyey'
                  : 'Mark Completed'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => saveWorkoutOutcome('skipped')}
            className="min-h-[46px] px-4 py-2.5 rounded-2xl border border-[#D4DFD8] dark:border-[#243B31] bg-white dark:bg-[#0D1A14] hover:bg-[#F5F4EF] dark:hover:bg-[#14271F] text-[#3D4B44] dark:text-[#C5D8CE] text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap transition"
          >
            <SkipForward className="w-4 h-4" />
            <span>{so ? 'Maanta Dhaaf' : 'Skip Today'}</span>
          </button>
        </div>
      </WellnessCard>

      {/* Pre-Workout Readiness Check-In (Preserved Real-Time Safe Adaptation) */}
      <WellnessCard className="space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
            {so ? 'Hubinta Diyaargarowga (Daily Check-In)' : 'Pre-Workout Readiness Check-In'}
          </h2>
          <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6] mt-0.5">
            {so
              ? 'Jawaabahan waxay FitPlan ka caawiyaan inuu si badbaado leh kuugu habeeyo culeyska maanta.'
              : 'Your answers let FitPlan safely adjust sets, duration, and rest for today.'}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5">
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF]">
              {so ? 'Tamarta (1–5)' : 'Energy (1–5)'}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {([1, 2, 3, 4, 5] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => patchRecoveryInput({ energyLevel: v })}
                  className={`min-h-[42px] rounded-xl border text-xs font-extrabold font-mono-tabular transition ${
                    checkin.energyLevel === v
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] border-[#123D2B] dark:border-[#16A36A] text-white'
                      : 'bg-white dark:bg-[#0D1A14] border-[#D4DFD8] dark:border-[#243B31] text-[#202A25] dark:text-[#C5D8CE]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF]">
              {so ? 'Daalka (1–5)' : 'Fatigue (1–5)'}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {([1, 2, 3, 4, 5] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => patchRecoveryInput({ fatigueLevel: v })}
                  className={`min-h-[42px] rounded-xl border text-xs font-extrabold font-mono-tabular transition ${
                    checkin.fatigueLevel === v
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] border-[#123D2B] dark:border-[#16A36A] text-white'
                      : 'bg-white dark:bg-[#0D1A14] border-[#D4DFD8] dark:border-[#243B31] text-[#202A25] dark:text-[#C5D8CE]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF]">
              {so ? 'Xanuunka Murqaha (1–5)' : 'Soreness (1–5)'}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {([1, 2, 3, 4, 5] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => patchRecoveryInput({ sorenessLevel: v })}
                  className={`min-h-[42px] rounded-xl border text-xs font-extrabold font-mono-tabular transition ${
                    checkin.sorenessLevel === v
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] border-[#123D2B] dark:border-[#16A36A] text-white'
                      : 'bg-white dark:bg-[#0D1A14] border-[#D4DFD8] dark:border-[#243B31] text-[#202A25] dark:text-[#C5D8CE]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF]">
              {so ? 'Soo Kabashada' : 'Recovery'}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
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
                  className={`min-h-[42px] rounded-xl border text-xs font-extrabold transition ${
                    checkin.recoveryStatus === r.id
                      ? 'bg-[#16A36A] border-[#16A36A] text-white'
                      : 'bg-white dark:bg-[#0D1A14] border-[#D4DFD8] dark:border-[#243B31] text-[#202A25] dark:text-[#C5D8CE]'
                  }`}
                >
                  {so ? r.so : r.en}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[#EDF2EE] dark:border-[#20362D]">
          <label className="inline-flex items-center gap-2.5 text-xs text-[#5C6B63] dark:text-[#98B2A6] cursor-pointer">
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

      {/* Special Muscle-Target Bonus Workout (replaces 60-exercise library browser) */}
      <SpecialMuscleWorkoutSection
        lang={lang}
        trainerGender={activeGender}
      />

      {/* Guided Set-by-Set Workout Player Modal */}
      {guidedPlayerOpen && (
        <GuidedWorkoutPlayerModal
          lang={lang}
          sessionTitle={so ? sessionTitleSo : sessionTitleEn}
          trainerGender={activeGender}
          exercises={adaptedWorkout.exercises}
          initialIndex={guidedStartIdx}
          onMarkExerciseDone={(doneIdx) => toggleSingleExerciseDone(doneIdx, true)}
          onCompleteWorkout={(durSec) => {
            setElapsedSec(durSec);
            if (durSec >= 60) {
              setActualMinutes(Math.round(durSec / 60));
            }
            saveWorkoutOutcome('completed');
          }}
          onClose={() => setGuidedPlayerOpen(false)}
        />
      )}
    </div>
  );
}
