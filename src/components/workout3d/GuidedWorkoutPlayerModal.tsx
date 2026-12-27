import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Film,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getCatalogExerciseByAnimationId,
  resolveExerciseAnimationId,
  resolveGenderedExerciseImageUrl,
  resolveGenderedExerciseVideoUrl,
} from '../../data/exerciseCatalog60';
import { ProceduralThreeExerciseViewer } from './ProceduralThreeExerciseViewer';
import type { AthleteGender } from './types';

export interface GuidedExerciseItem {
  id: string;
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  poseKey?: string;
}

interface GuidedWorkoutPlayerModalProps {
  lang: 'so' | 'en';
  sessionTitle: string;
  trainerGender: AthleteGender;
  exercises: GuidedExerciseItem[];
  initialIndex?: number;
  onMarkExerciseDone: (idx: number) => void;
  onCompleteWorkout: (elapsedSec: number) => void;
  onClose: () => void;
}

function playSoftChime(enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore autoplay-blocked audio
  }
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function GuidedWorkoutPlayerModal({
  lang,
  sessionTitle,
  trainerGender,
  exercises,
  initialIndex = 0,
  onMarkExerciseDone,
  onCompleteWorkout,
  onClose,
}: GuidedWorkoutPlayerModalProps) {
  const so = lang === 'so';
  const [exIdx, setExIdx] = useState(() =>
    Math.max(0, Math.min(Math.max(0, exercises.length - 1), initialIndex)),
  );
  const [currentSet, setCurrentSet] = useState(1);
  const [gender, setGender] = useState<AthleteGender>(trainerGender);
  const [viewMode, setViewMode] = useState<'video' | '3d'>('video');
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [soundOn, setSoundOn] = useState(true);

  const [isResting, setIsResting] = useState(false);
  const [restRemaining, setRestRemaining] = useState(0);
  const [restPaused, setRestPaused] = useState(false);
  const [restTotal, setRestTotal] = useState(60);

  const [completedSetsByEx, setCompletedSetsByEx] = useState<Record<number, number>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finished, setFinished] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const currentEx = exercises[exIdx];
  const animId = useMemo(
    () => (currentEx ? resolveExerciseAnimationId(currentEx.poseKey, currentEx.name) : 'squat'),
    [currentEx],
  );
  const catalogMeta = useMemo(() => getCatalogExerciseByAnimationId(animId), [animId]);
  const videoUrl = resolveGenderedExerciseVideoUrl(animId, gender);
  const posterUrl = resolveGenderedExerciseImageUrl(animId, gender);

  const totalSetsCount = useMemo(
    () => exercises.reduce((acc, ex) => acc + Math.max(1, ex.sets), 0),
    [exercises],
  );
  const completedSetsTotal = useMemo(
    () => Object.values(completedSetsByEx).reduce((acc, n) => acc + n, 0),
    [completedSetsByEx],
  );
  const overallPct =
    totalSetsCount > 0 ? Math.min(100, Math.round((completedSetsTotal / totalSetsCount) * 100)) : 0;

  // Session elapsed timer
  useEffect(() => {
    if (finished) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [finished]);

  // Rest countdown timer
  useEffect(() => {
    if (!isResting || restPaused || finished) return;
    const id = window.setInterval(() => {
      setRestRemaining((prev) => {
        if (prev <= 1) {
          playSoftChime(soundOn);
          setIsResting(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isResting, restPaused, soundOn, finished]);

  // Keep video playback synced
  useEffect(() => {
    if (viewMode !== 'video') return;
    const v = videoRef.current;
    if (!v) return;
    if (videoPlaying) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [viewMode, videoPlaying, videoUrl]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!currentEx) return null;

  const targetSets = Math.max(1, currentEx.sets);
  const restSecForEx = Math.max(15, currentEx.restSec || 45);
  const nextExercise = exIdx < exercises.length - 1 ? exercises[exIdx + 1] : null;

  const handleCompleteSet = () => {
    setCompletedSetsByEx((prev) => ({
      ...prev,
      [exIdx]: Math.max(prev[exIdx] || 0, currentSet),
    }));

    const isLastSetOfEx = currentSet >= targetSets;
    if (isLastSetOfEx) {
      onMarkExerciseDone(exIdx);
      if (exIdx >= exercises.length - 1) {
        playSoftChime(soundOn);
        setIsResting(false);
        setFinished(true);
        return;
      }
      // Advance to next exercise and start rest
      setExIdx(exIdx + 1);
      setCurrentSet(1);
      setRestTotal(restSecForEx);
      setRestRemaining(restSecForEx);
      setRestPaused(false);
      setIsResting(true);
    } else {
      setCurrentSet(currentSet + 1);
      setRestTotal(restSecForEx);
      setRestRemaining(restSecForEx);
      setRestPaused(false);
      setIsResting(true);
    }
  };

  const handleSkipRest = () => {
    setIsResting(false);
    setRestRemaining(0);
    setRestPaused(false);
  };

  const handleJumpExercise = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(exercises.length - 1, nextIdx));
    setExIdx(clamped);
    setCurrentSet(Math.min(Math.max(1, exercises[clamped].sets), (completedSetsByEx[clamped] || 0) + 1));
    setIsResting(false);
    setRestRemaining(0);
    setRestPaused(false);
  };

  const restPct =
    restTotal > 0 ? Math.max(0, Math.min(100, Math.round(((restTotal - restRemaining) / restTotal) * 100))) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[95vh] bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 bg-[#123D2B] text-white flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#7CE5B5] flex items-center gap-2">
              <span>{so ? `HAGAHA SET-BY-SET` : 'GUIDED WORKOUT'}</span>
              <span>·</span>
              <span className="font-mono-tabular">{formatClock(elapsedSec)}</span>
            </div>
            <div className="text-sm font-extrabold truncate">{sessionTitle}</div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              aria-label={so ? 'Codka digniinta' : 'Toggle sound'}
              className="min-h-[34px] min-w-[34px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              {soundOn ? <Volume2 className="w-4 h-4 text-[#7CE5B5]" /> : <VolumeX className="w-4 h-4 text-white/60" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={so ? 'Xir' : 'Close'}
              className="min-h-[34px] min-w-[34px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="h-1.5 bg-[#E6EFEA] shrink-0">
          <div
            className="h-full bg-[#16A36A] transition-all duration-300"
            style={{ width: `${finished ? 100 : overallPct}%` }}
          />
        </div>

        {finished ? (
          <div className="p-6 text-center space-y-5 overflow-y-auto">
            <div className="w-16 h-16 rounded-2xl bg-[#E6F7EE] text-[#16A36A] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xl font-extrabold text-[#123D2B]">
                {so ? 'Hambalyo! Waad dhammaysay!' : 'Workout Complete!'}
              </h3>
              <p className="text-sm text-[#5C6B63]">
                {so
                  ? `Waxaad dhammaysay ${exercises.length} jimicsi (${totalSetsCount} sets) muddo ${formatClock(elapsedSec)}.`
                  : `You completed ${exercises.length} exercises (${totalSetsCount} sets) in ${formatClock(elapsedSec)}.`}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
              <button
                type="button"
                onClick={() => {
                  onCompleteWorkout(elapsedSec);
                  onClose();
                }}
                className="min-h-[46px] px-6 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-sm font-extrabold transition"
              >
                {so ? 'Kaydi Jimicsiga Maanta' : 'Save Today’s Workout'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] px-5 rounded-xl border border-[#D4DFD8] text-[#123D2B] text-sm font-bold"
              >
                {so ? 'Xir' : 'Close'}
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-y-auto flex-1">
            {/* Media Stage: Live AI Video or 3D 360° */}
            <div className="relative aspect-[16/10] w-full bg-[#EEF2F6] overflow-hidden">
              {viewMode === 'video' ? (
                <video
                  ref={videoRef}
                  key={videoUrl}
                  src={videoUrl}
                  poster={posterUrl}
                  autoPlay={videoPlaying}
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-contain bg-[#EEF2F6]"
                />
              ) : (
                <ProceduralThreeExerciseViewer
                  poseKey={animId}
                  gender={gender}
                  muscles={catalogMeta?.target_muscles || ['legs', 'core']}
                  isPlaying={videoPlaying}
                  speedMultiplier={1}
                  title={currentEx.name}
                  showResetButton
                  className="w-full h-full"
                />
              )}

              {/* Gender + Video/3D Quick Controls */}
              <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-white/92 backdrop-blur-xs border border-[#DCE5DF] p-0.5 gap-0.5 shadow-xs">
                  <button
                    type="button"
                    onClick={() => setGender('rag')}
                    className={`min-h-[28px] px-2.5 rounded-lg text-[10px] font-extrabold ${
                      gender === 'rag' ? 'bg-[#123D2B] text-white' : 'text-[#5C6B63]'
                    }`}
                  >
                    Rag
                  </button>
                  <button
                    type="button"
                    onClick={() => setGender('dumar')}
                    className={`min-h-[28px] px-2.5 rounded-lg text-[10px] font-extrabold ${
                      gender === 'dumar' ? 'bg-[#16A36A] text-white' : 'text-[#5C6B63]'
                    }`}
                  >
                    Dumar
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setViewMode((m) => (m === 'video' ? '3d' : 'video'))}
                    className="min-h-[30px] px-2.5 rounded-xl bg-white/92 border border-[#DCE5DF] text-[10px] font-extrabold text-[#123D2B] inline-flex items-center gap-1 shadow-xs"
                  >
                    {viewMode === 'video' ? <Box className="w-3 h-3 text-[#16A36A]" /> : <Film className="w-3 h-3 text-[#16A36A]" />}
                    <span>{viewMode === 'video' ? '3D' : 'Video'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoPlaying((p) => !p)}
                    aria-label={videoPlaying ? 'Pause' : 'Play'}
                    className="min-h-[30px] min-w-[30px] rounded-xl bg-white/92 border border-[#DCE5DF] text-[#123D2B] flex items-center justify-center shadow-xs"
                  >
                    {videoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Rest Countdown Overlay */}
              {isResting && (
                <div className="absolute inset-0 bg-[#123D2B]/90 backdrop-blur-xs text-white flex flex-col items-center justify-center p-4 text-center gap-3">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#7CE5B5]">
                    <Timer className="w-4 h-4" />
                    <span>{so ? 'NASASHO — NEEFSIGU HA DEGO' : 'REST TIME'}</span>
                  </div>
                  <div className="text-5xl font-extrabold font-mono-tabular tracking-tight">
                    {formatClock(restRemaining)}
                  </div>
                  <div className="w-44 h-1.5 rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full bg-[#7CE5B5] transition-all duration-500"
                      style={{ width: `${restPct}%` }}
                    />
                  </div>
                  <div className="text-xs text-[#DCEAE2]">
                    {so ? 'Xiga:' : 'Up next:'} <strong>{currentEx.name}</strong> · Set {currentSet}/{targetSets}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRestRemaining((s) => s + 15);
                        setRestTotal((t) => t + 15);
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>15s</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRestPaused((p) => !p)}
                      className="min-h-[36px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1"
                    >
                      {restPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      <span>{restPaused ? (so ? 'Sii wad' : 'Resume') : so ? 'Haki' : 'Pause'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSkipRest}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-xs font-extrabold inline-flex items-center gap-1"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>{so ? 'Dhaaf' : 'Skip'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Exercise Details + Set-by-Set Controls */}
            <div className="p-4 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold text-[#16A36A] uppercase tracking-wider">
                    {so ? `Jimicsiga ${exIdx + 1} / ${exercises.length}` : `Exercise ${exIdx + 1} / ${exercises.length}`}
                  </div>
                  <h3 className="text-lg font-extrabold text-[#123D2B] leading-snug">
                    {currentEx.name}
                  </h3>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-[#F2F7F4] border border-[#DCE5DF] text-center shrink-0">
                  <div className="text-[10px] font-bold text-[#5C6B63]">Set</div>
                  <div className="text-base font-extrabold font-mono-tabular text-[#123D2B]">
                    {currentSet} / {targetSets}
                  </div>
                </div>
              </div>

              {/* Set pills indicator */}
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {Array.from({ length: targetSets }).map((_, i) => {
                  const setNumber = i + 1;
                  const doneSet = (completedSetsByEx[exIdx] || 0) >= setNumber;
                  const activeSet = !doneSet && setNumber === currentSet;
                  return (
                    <button
                      key={setNumber}
                      type="button"
                      onClick={() => {
                        setCurrentSet(setNumber);
                        setIsResting(false);
                      }}
                      className={`min-h-[38px] px-2 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1 transition ${
                        doneSet
                          ? 'bg-[#E6F7EE] border-[#16A36A] text-[#0D6B45]'
                          : activeSet
                            ? 'bg-[#123D2B] border-[#123D2B] text-white'
                            : 'bg-[#F8FAF8] border-[#DCE5DF] text-[#5C6B63]'
                      }`}
                    >
                      {doneSet && <Check className="w-3.5 h-3.5" />}
                      <span>Set {setNumber}</span>
                    </button>
                  );
                })}
              </div>

              {/* Target Reps / Rest */}
              <div className="grid grid-cols-2 gap-2.5 text-center font-mono-tabular">
                <div className="rounded-xl bg-[#F8FAF8] border border-[#E4EAE6] py-2.5 px-2">
                  <div className="text-[10px] font-semibold text-[#5C6B63]">
                    {so ? 'Tirada / Waqtiga' : 'Reps / Duration'}
                  </div>
                  <div className="text-sm font-extrabold text-[#123D2B] mt-0.5">{currentEx.reps}</div>
                </div>
                <div className="rounded-xl bg-[#F8FAF8] border border-[#E4EAE6] py-2.5 px-2">
                  <div className="text-[10px] font-semibold text-[#5C6B63]">
                    {so ? 'Nasashada Set-yada' : 'Rest Between Sets'}
                  </div>
                  <div className="text-sm font-extrabold text-[#123D2B] mt-0.5">{restSecForEx}s</div>
                </div>
              </div>

              {catalogMeta?.instruction_so && (
                <p className="text-xs text-[#33443C] leading-relaxed bg-[#F8FAF8] border border-[#E6ECE8] rounded-xl p-3">
                  {catalogMeta.instruction_so}
                </p>
              )}

              {/* Primary CTA */}
              <button
                type="button"
                onClick={isResting ? handleSkipRest : handleCompleteSet}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition"
              >
                {isResting ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>{so ? `Dhaaf Nasashada → Bilow Set ${currentSet}` : `Skip Rest → Start Set ${currentSet}`}</span>
                  </>
                ) : currentSet >= targetSets && !nextExercise ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{so ? 'Dhammee Jimicsigii Ugu Dambeeyay' : 'Finish Final Set'}</span>
                  </>
                ) : currentSet >= targetSets ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{so ? 'Dhammee Set-kan → Jimicsiga Xiga' : 'Complete Set → Next Exercise'}</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{so ? `Dhammee Set ${currentSet} → Naso ${restSecForEx}s` : `Complete Set ${currentSet} → Rest ${restSecForEx}s`}</span>
                  </>
                )}
              </button>

              {/* Prev / Next Exercise Nav */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={exIdx === 0}
                  onClick={() => handleJumpExercise(exIdx - 1)}
                  className="min-h-[38px] px-3 rounded-xl border border-[#DCE5DF] text-xs font-bold text-[#123D2B] inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{so ? 'Kii Hore' : 'Previous'}</span>
                </button>
                <span className="text-[11px] font-bold text-[#5C6B63] truncate">
                  {nextExercise
                    ? `${so ? 'Xiga:' : 'Next:'} ${nextExercise.name}`
                    : so
                      ? 'Jimicsigii ugu dambeeyay'
                      : 'Final exercise'}
                </span>
                <button
                  type="button"
                  disabled={exIdx >= exercises.length - 1}
                  onClick={() => handleJumpExercise(exIdx + 1)}
                  className="min-h-[38px] px-3 rounded-xl border border-[#DCE5DF] text-xs font-bold text-[#123D2B] inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <span>{so ? 'Xiga' : 'Next'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
