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
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getExerciseImageUrl,
  MUSCLE_SOMALI_DETAILS,
  type Workout3DModalPayload,
} from './workout3d/types';

interface Workout3DModalProps {
  payload: Workout3DModalPayload;
  onClose: () => void;
  onToggleExerciseDone: (dayNum: number, exIdx: number, totalEx: number) => void;
}

type ModalTab = 'visual' | 'muscle' | 'howto';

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
}: Workout3DModalProps) {
  const [activeIdx, setActiveIdx] = useState<number>(() =>
    Math.max(0, Math.min(payload.exercises.length - 1, payload.activeIndex || 0)),
  );
  const [activeTab, setActiveTab] = useState<ModalTab>('visual');
  const [isZoomed, setIsZoomed] = useState<boolean>(false);
  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [localDoneMap, setLocalDoneMap] = useState<Record<number, boolean>>(
    () => ({ ...payload.exerciseDone }),
  );

  const exercise = payload.exercises[activeIdx] || payload.exercises[0];
  const isCurrentDone = payload.workoutDone || Boolean(localDoneMap[activeIdx]);
  const imageUrl = exercise ? exercise.imageUrl || getExerciseImageUrl(exercise.poseKey) : '';

  const [timerPresetSec, setTimerPresetSec] = useState<number>(exercise?.defaultSec || 30);
  const [timerRemaining, setTimerRemaining] = useState<number>(exercise?.defaultSec || 30);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  // Sync timer defaults & reset zoom/error whenever exercise switches
  useEffect(() => {
    if (!exercise) return;
    setTimerPresetSec(exercise.defaultSec || 30);
    setTimerRemaining(exercise.defaultSec || 30);
    setTimerRunning(false);
    setIsZoomed(false);
    setImgFailed(false);
  }, [activeIdx, exercise?.poseKey, exercise?.defaultSec]);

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
              <span className="text-slate-500 font-medium">{exercise.reps || `${timerPresetSec}s`}</span>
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
          {/* Anatomical Exercise Guide Stage */}
          <div className="rounded-2xl bg-[#EEF2F6] border border-slate-200 overflow-hidden">
            {activeTab === 'visual' && (
              <div className="relative">
                <div
                  className="relative w-full aspect-[4/3] max-h-[300px] bg-[#EEF2F6] flex items-center justify-center overflow-hidden cursor-pointer select-none"
                  onClick={() => setIsZoomed((z) => !z)}
                >
                  {imgFailed ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2 bg-slate-100 text-slate-600">
                      <div className="text-sm font-bold text-[#13202E]">{exercise.title}</div>
                      <p className="text-xs leading-relaxed max-w-xs">{exercise.cue}</p>
                    </div>
                  ) : (
                    <img
                      src={imageUrl}
                      alt={`${exercise.title} — sawirka jimicsiga iyo murqaha shaqaynaya`}
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className={`w-full h-full object-contain transition-transform duration-200 ease-out ${
                        isZoomed ? 'scale-140' : 'scale-100'
                      }`}
                    />
                  )}

                  {!imgFailed && (
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setIsZoomed((z) => !z);
                      }}
                      aria-label={isZoomed ? 'Yaree sawirka' : 'Weynee sawirka'}
                      className="absolute bottom-2.5 right-2.5 min-h-[36px] min-w-[36px] px-2.5 rounded-xl bg-white/95 border border-slate-200 text-xs font-bold text-[#13202E] hover:border-[#0D9488] flex items-center gap-1 shadow-xs transition"
                    >
                      {isZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                      <span className="whitespace-nowrap">{isZoomed ? '1x' : 'Weynee'}</span>
                    </button>
                  )}
                </div>

                {/* Clean Legend Bar below illustration */}
                <div className="px-3.5 py-2.5 bg-white border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="font-semibold text-[#B91C1C]">
                    Midabka guduudan = Murqaha shaqaynaya
                  </span>
                  <span className="text-slate-500">
                    Falaaraha = Jiheynta dhaqdhaqaaqa
                  </span>
                </div>
              </div>
            )}

            {activeTab === 'muscle' && (
              <div className="p-4 sm:p-5 bg-[#F8FAFC] space-y-3.5">
                <div className="flex items-center gap-3.5">
                  <div className="w-24 h-[72px] rounded-xl bg-[#EEF2F6] border border-slate-200 overflow-hidden shrink-0">
                    {!imgFailed && (
                      <img
                        src={imageUrl}
                        alt={exercise.title}
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                        className="w-full h-full object-contain"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#B91C1C]">
                      Murqaha Ugu Muhiimsan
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
                <div className="text-xs font-extrabold text-[#0D9488]">
                  Tallaabooyinka Sida Loo Sameeyo
                </div>
                <ol className="space-y-3 text-sm text-slate-700 leading-relaxed">
                  {exercise.steps.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-[#0D9488] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{st}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {/* Segmented Mode Switcher: Sawirka | Murqaha | Sida Loo Sameeyo */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 border border-slate-200">
            {(
              [
                ['visual', 'Sawirka'],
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

          {/* Instruction & Focus Summary */}
          <div className="space-y-2.5 pt-0.5">
            <div>
              <div className="text-xs font-bold text-slate-500 mb-1">Tilmaanta Jimicsiga</div>
              <p className="text-sm text-slate-700 leading-relaxed">{exercise.instruction}</p>
            </div>

            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 border-t border-slate-100">
              <span className="font-bold text-[#B91C1C]">Murqaha:</span>
              {exercise.focusAreas.map((area, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                  <span className="font-semibold text-[#13202E]">{area}</span>
                </React.Fragment>
              ))}
            </div>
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
