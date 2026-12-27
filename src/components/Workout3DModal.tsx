import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  getExerciseAssetManifest,
  getExerciseFrameSpec,
  is3DModelFormat,
  MUSCLE_SOMALI_DETAILS,
  type AthleteGender,
  type Workout3DModalPayload,
} from './workout3d/types';
import { ExerciseMediaStage } from './workout3d/ExerciseMediaStage';
import { useExerciseVeoVideos } from './workout3d/useExerciseVeoVideos';

export interface DetailedWorkoutLogInput {
  dayNum: number;
  sessionName: string;
  exerciseName: string;
  status: 'completed' | 'skipped';
  durationSec: number;
  setsDone?: number | null;
  repsDone?: string;
  weightKg?: number | null;
  difficulty: 'easy' | 'moderate' | 'hard';
  notes?: string;
}

interface Workout3DModalProps {
  payload: Workout3DModalPayload;
  onClose: () => void;
  onToggleExerciseDone: (dayNum: number, exIdx: number, totalEx: number) => void;
  onSaveDetailedLog?: (log: DetailedWorkoutLogInput) => void | Promise<void>;
}

type ModalTab = 'motion' | 'muscle' | 'howto';
type SpeedKey = 'slow' | 'normal' | 'fast';

const SPEED_CONFIG: Record<
  SpeedKey,
  { ms: number; multiplier: number; label: string; next: SpeedKey }
> = {
  slow: { ms: 1650, multiplier: 0.6, label: 'Tartiib', next: 'normal' },
  normal: { ms: 1050, multiplier: 1.0, label: 'Caadi', next: 'fast' },
  fast: { ms: 720, multiplier: 1.5, label: 'Degdeg', next: 'slow' },
};

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function Workout3DModal({
  payload,
  onClose,
  onToggleExerciseDone,
  onSaveDetailedLog,
}: Workout3DModalProps) {
  const [activeIdx, setActiveIdx] = useState<number>(() =>
    Math.max(0, Math.min(payload.exercises.length - 1, payload.activeIndex || 0)),
  );
  const [activeTab, setActiveTab] = useState<ModalTab>('motion');
  const [trainerGender, setTrainerGender] = useState<AthleteGender>(payload.gender || 'rag');
  const [activeFrame, setActiveFrame] = useState<0 | 1>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [speedKey, setSpeedKey] = useState<SpeedKey>('normal');
  const [isZoomed, setIsZoomed] = useState<boolean>(false);
  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [localDoneMap, setLocalDoneMap] = useState<Record<number, boolean>>(
    () => ({ ...payload.exerciseDone }),
  );
  const [showLogForm, setShowLogForm] = useState<boolean>(false);
  const [logStatus, setLogStatus] = useState<'completed' | 'skipped'>('completed');
  const [logSets, setLogSets] = useState<string>('3');
  const [logReps, setLogReps] = useState<string>('10');
  const [logWeightKg, setLogWeightKg] = useState<string>('');
  const [logDifficulty, setLogDifficulty] = useState<'easy' | 'moderate' | 'hard'>('moderate');
  const [logNotes, setLogNotes] = useState<string>('');
  const [logSavedNotice, setLogSavedNotice] = useState<string>('');

  const exercise = payload.exercises[activeIdx] || payload.exercises[0];
  const isCurrentDone = payload.workoutDone || Boolean(localDoneMap[activeIdx]);
  const frameSpec = getExerciseFrameSpec(exercise?.poseKey || 'stretch');
  const assetSpec = getExerciseAssetManifest(exercise?.poseKey || 'stretch', trainerGender);
  const { getVideo } = useExerciseVeoVideos();
  const hasVeoVideo = Boolean(getVideo(assetSpec.poseKey, trainerGender));
  const frameB = frameSpec.frames[1];

  const [timerPresetSec, setTimerPresetSec] = useState<number>(exercise?.defaultSec || 30);
  const [timerRemaining, setTimerRemaining] = useState<number>(exercise?.defaultSec || 30);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  // Sync defaults whenever the user switches exercises
  useEffect(() => {
    if (!exercise) return;
    setTimerPresetSec(exercise.defaultSec || 30);
    setTimerRemaining(exercise.defaultSec || 30);
    setTimerRunning(false);
    setActiveFrame(0);
    setIsZoomed(false);
    setImgFailed(false);
  }, [activeIdx, exercise?.poseKey, exercise?.defaultSec]);

  // Smooth 2-stage placeholder loop interval (only when real 3D/video asset is not active)
  useEffect(() => {
    if (!isPlaying || activeTab !== 'motion' || assetSpec.assetStatus === 'ready') return;
    const ms = SPEED_CONFIG[speedKey].ms;
    const id = window.setInterval(() => {
      setActiveFrame((f) => (f === 0 ? 1 : 0));
    }, ms);
    return () => window.clearInterval(id);
  }, [isPlaying, speedKey, activeTab, activeIdx, assetSpec.assetStatus]);

  // Countdown timer interval
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemaining((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Escape key closes modal
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!exercise) return null;

  const timerProgressPct =
    timerPresetSec > 0
      ? Math.max(0, Math.min(100, Math.round(((timerPresetSec - timerRemaining) / timerPresetSec) * 100)))
      : 0;

  const handleAdjustTimer = (delta: number) => {
    const next = Math.max(15, Math.min(180, timerPresetSec + delta));
    setTimerPresetSec(next);
    setTimerRemaining(next);
    setTimerRunning(false);
  };

  const handleMarkDone = () => {
    const nextState = !isCurrentDone;
    setLocalDoneMap((prev) => ({ ...prev, [activeIdx]: nextState }));
    onToggleExerciseDone(payload.dayNum, activeIdx, payload.exercises.length);
  };

  const handleSelectPhase = (frameIdx: 0 | 1) => {
    setIsPlaying(false);
    setActiveFrame(frameIdx);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white text-[#13202E] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-200" />
        </div>

        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-3 sm:pt-4 pb-3 border-b border-slate-100 shrink-0">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#0D9488] flex items-center gap-1.5 truncate">
              <span>Maalinta {payload.dayNum}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500 font-medium">{exercise.setsReps || exercise.reps || `${timerPresetSec}s`}</span>
              <span aria-hidden="true">·</span>
              <span className={hasVeoVideo ? 'text-[#0D9488] font-bold' : assetSpec.assetStatus === 'pending_external_asset' ? 'text-amber-700 font-semibold' : 'text-[#0D9488] font-semibold'}>
                {hasVeoVideo
                  ? 'Veo AI Video'
                  : assetSpec.assetStatus === 'pending_external_asset'
                    ? 'Sawir → Veo AI'
                    : is3DModelFormat(assetSpec.mediaType)
                      ? `3D (${assetSpec.mediaType.toUpperCase()})`
                      : 'Video'}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#13202E] leading-snug truncate">
              {exercise.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Xir"
            className="min-h-[44px] min-w-[44px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Trainer Modesty Selector (Ready for Male / Hijab Female 3D Assets) */}
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-600">Nooca Tababaraha (3D Slot):</span>
            <div className="inline-flex rounded-xl bg-slate-100 border border-slate-200 p-0.5 gap-0.5">
              <button
                type="button"
                onClick={() => setTrainerGender('rag')}
                className={`px-2.5 py-1 rounded-lg font-bold transition ${
                  trainerGender === 'rag' ? 'bg-[#13202E] text-white' : 'text-slate-600 hover:text-[#13202E]'
                }`}
              >
                Rag Asturan
              </button>
              <button
                type="button"
                onClick={() => setTrainerGender('dumar')}
                className={`px-2.5 py-1 rounded-lg font-bold transition ${
                  trainerGender === 'dumar' ? 'bg-[#0D9488] text-white' : 'text-slate-600 hover:text-[#13202E]'
                }`}
              >
                Dumar Xijaaban
              </button>
            </div>
          </div>

          {/* Interactive Media Stage (GLB/GLTF/FBX/Video Ready + Honest 2-JPG Fallback) */}
          <div className="rounded-2xl bg-[#EEF2F6] border border-slate-200 overflow-hidden">
            {activeTab === 'motion' && (
              <ExerciseMediaStage
                asset={assetSpec}
                title={exercise.title}
                cue={exercise.cue}
                phaseLabels={frameSpec.phases}
                activeFrame={activeFrame}
                isPlaying={isPlaying}
                speedLabel={SPEED_CONFIG[speedKey].label}
                speedMultiplier={SPEED_CONFIG[speedKey].multiplier}
                isZoomed={isZoomed}
                imgFailed={imgFailed}
                onImgError={() => setImgFailed(true)}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onCycleSpeed={() => setSpeedKey((s) => SPEED_CONFIG[s].next)}
                onToggleZoom={() => setIsZoomed((z) => !z)}
                onSelectPhase={handleSelectPhase}
              />
            )}

            {activeTab === 'muscle' && (
              <div className="p-4 sm:p-5 bg-[#F8FAFC] space-y-3.5">
                <div className="flex items-center gap-3.5">
                  <div className="w-24 h-[72px] rounded-xl bg-[#EEF2F6] border border-slate-200 overflow-hidden shrink-0">
                    {!imgFailed && (
                      <img
                        src={frameB}
                        alt={exercise.title}
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                        className="w-full h-full object-contain"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#B91C1C]">
                      Murqaha Guduudan ee Shaqaynaya
                    </div>
                    <div className="text-sm font-extrabold text-[#13202E] leading-snug mt-0.5">
                      {exercise.focusAreas.join(' · ')}
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-slate-200/80 border-t border-slate-200/80">
                  {exercise.muscles.map((mKey) => {
                    const info = MUSCLE_SOMALI_DETAILS[mKey];
                    if (!info) return null;
                    return (
                      <div key={mKey} className="py-2.5 first:pt-3 last:pb-0">
                        <div className="text-xs font-extrabold text-[#13202E]">{info.name}</div>
                        <p className="text-xs text-slate-600 leading-relaxed mt-0.5">{info.role}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'howto' && (
              <div className="p-4 sm:p-5 space-y-3 bg-[#F8FAFC]">
                {exercise.warmupNote && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-950">
                    <span className="font-extrabold">Diyaarin (Warm-up): </span>
                    <span>{exercise.warmupNote}</span>
                  </div>
                )}
                <div className="text-xs font-extrabold text-[#0D9488]">
                  Tallaabooyinka Sida Loo Sameeyo
                </div>
                <ol className="space-y-2.5 text-sm text-slate-700 leading-relaxed">
                  {exercise.steps.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-[#0D9488] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{st}</span>
                    </li>
                  ))}
                </ol>
                {exercise.cooldownNote && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-950">
                    <span className="font-extrabold">Dejin (Cool-down): </span>
                    <span>{exercise.cooldownNote}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Segmented Mode Switcher: Dhaqdhaqaaqa | Murqaha | Sida Loo Sameeyo */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 border border-slate-200">
            {(
              [
                ['motion', 'Dhaqdhaqaaqa'],
                ['muscle', 'Murqaha'],
                ['howto', 'Sida Loo Sameeyo'],
              ] as Array<[ModalTab, string]>
            ).map(([tabKey, tabLabel]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`min-h-[40px] px-2 rounded-xl text-xs font-extrabold whitespace-nowrap truncate transition ${
                  activeTab === tabKey
                    ? 'bg-white text-[#0D9488] shadow-xs'
                    : 'text-slate-600 hover:text-[#13202E]'
                }`}
              >
                {tabLabel}
              </button>
            ))}
          </div>

          {/* Interactive Duration Timer */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-600">Saacadda Jimicsiga</span>
              <span className="font-extrabold text-[#0D9488] tabular-nums">
                {exercise.reps || `${timerPresetSec}s`}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAdjustTimer(-10)}
                  aria-label="Yaree 10 ilbiriqsi"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-slate-200 hover:border-[#0D9488] text-[#13202E] flex items-center justify-center transition"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="min-w-[68px] text-center text-xl font-black text-[#13202E] tabular-nums">
                  {formatSeconds(timerRemaining)}
                </div>
                <button
                  type="button"
                  onClick={() => handleAdjustTimer(10)}
                  aria-label="Kordhi 10 ilbiriqsi"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-slate-200 hover:border-[#0D9488] text-[#13202E] flex items-center justify-center transition"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (timerRemaining === 0) {
                      setTimerRemaining(timerPresetSec);
                    }
                    setTimerRunning((r) => !r);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap transition"
                >
                  {timerRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Hakad
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" /> Bilow
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerRemaining(timerPresetSec);
                  }}
                  aria-label="Dib u celi"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#0D9488] transition-all duration-300"
                style={{ width: `${timerProgressPct}%` }}
              />
            </div>
          </div>

          {/* Instruction, Equipment, Rest, Alternatives & Safety */}
          <div className="space-y-2.5 pt-0.5">
            <div>
              <div className="text-xs font-bold text-slate-500 mb-1">Tilmaanta Jimicsiga</div>
              <p className="text-sm text-slate-700 leading-relaxed">{exercise.instruction}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                <div className="font-bold text-slate-500">Qalabka &amp; Nasashada</div>
                <div className="font-semibold text-[#13202E] mt-0.5">
                  {exercise.equipment || 'Qalab la’aan'} · Naso: {exercise.restPeriod || '45–60 ilbiriqsi'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                <div className="font-bold text-slate-500">Beddelka (Bilow / Sare · Guri / Gym)</div>
                <div className="font-semibold text-[#13202E] mt-0.5 leading-snug">
                  {exercise.beginnerAlt || 'Qab fudud'} · {exercise.homeAlt || 'Guriga'} / {exercise.gymAlt || 'Gym'}
                </div>
              </div>
            </div>

            {exercise.safetyLimit && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-xs text-red-900 leading-relaxed">
                <span className="font-extrabold">Digniinta Ammaanka: </span>
                <span>{exercise.safetyLimit}</span>
              </div>
            )}

            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 border-t border-slate-100">
              <span className="font-bold text-[#B91C1C]">Murqaha:</span>
              {exercise.focusAreas.map((area, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                  <span className="font-semibold text-[#13202E]">{area}</span>
                </React.Fragment>
              ))}
            </div>

            {/* Optional Detailed Workout Log (only saves when explicitly clicked by user) */}
            {onSaveDetailedLog && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowLogForm((v) => !v)}
                  className="text-xs font-extrabold text-[#0D9488] hover:underline"
                >
                  {showLogForm ? 'Qari diiwaanka faahfaahsan' : '+ Diiwaangeli sets / reps / miisaan / dhib'}
                </button>
                {showLogForm && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={logStatus}
                        onChange={(e) => setLogStatus(e.target.value as 'completed' | 'skipped')}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-semibold text-[#13202E]"
                      >
                        <option value="completed">La Dhammeeyay (Completed)</option>
                        <option value="skipped">La Dhaafay (Skipped)</option>
                      </select>
                      <select
                        value={logDifficulty}
                        onChange={(e) => setLogDifficulty(e.target.value as 'easy' | 'moderate' | 'hard')}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-semibold text-[#13202E]"
                      >
                        <option value="easy">Fudud (Easy)</option>
                        <option value="moderate">Dhexdhexaad (Moderate)</option>
                        <option value="hard">Adag (Hard)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={logSets}
                        onChange={(e) => setLogSets(e.target.value)}
                        placeholder="Sets"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[#13202E]"
                      />
                      <input
                        type="text"
                        value={logReps}
                        onChange={(e) => setLogReps(e.target.value)}
                        placeholder="Reps (t. 10)"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[#13202E]"
                      />
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={500}
                        value={logWeightKg}
                        onChange={(e) => setLogWeightKg(e.target.value)}
                        placeholder="kg (ikht.)"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[#13202E]"
                      />
                    </div>
                    <input
                      type="text"
                      value={logNotes}
                      onChange={(e) => setLogNotes(e.target.value)}
                      placeholder="Qoraal gaaban (ikhtiyaari)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[#13202E]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const elapsed = Math.max(0, timerPresetSec - timerRemaining);
                        await onSaveDetailedLog({
                          dayNum: payload.dayNum,
                          sessionName: payload.sessionName,
                          exerciseName: exercise.title,
                          status: logStatus,
                          durationSec: elapsed > 0 ? elapsed : timerPresetSec,
                          setsDone: logSets ? Number(logSets) : null,
                          repsDone: logReps.trim(),
                          weightKg: logWeightKg ? Number(logWeightKg) : null,
                          difficulty: logDifficulty,
                          notes: logNotes.trim(),
                        });
                        setLogSavedNotice('Diiwaankaaga jimicsiga waa la kaydiyay.');
                        setLogNotes('');
                      }}
                      className="w-full py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-extrabold transition"
                    >
                      Kaydi Diiwaanka Jimicsiga
                    </button>
                    {logSavedNotice && (
                      <div className="text-emerald-700 font-bold">{logSavedNotice}</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Exercise Stepper & Complete Button */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={activeIdx <= 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              aria-label="Jimicsigii hore"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-35 text-[#13202E] flex items-center justify-center transition"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-xs sm:text-sm font-black text-slate-600 tabular-nums min-w-[46px] text-center">
              {activeIdx + 1} / {payload.exercises.length}
            </span>
            <button
              type="button"
              disabled={activeIdx >= payload.exercises.length - 1}
              onClick={() => setActiveIdx((i) => Math.min(payload.exercises.length - 1, i + 1))}
              aria-label="Jimicsiga xiga"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-35 text-[#13202E] flex items-center justify-center transition"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleMarkDone}
            className={`min-h-[46px] flex-1 max-w-[230px] px-4 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              isCurrentDone
                ? 'bg-[#059669] text-white shadow-sm'
                : 'bg-[#13202E] hover:bg-[#0D9488] text-white'
            }`}
          >
            <Check className="w-4 h-4 shrink-0" />
            {isCurrentDone ? 'Waan Sameeyay' : 'Dhammee Jimicsigan'}
          </button>
        </div>
      </div>
    </div>
  );
}
