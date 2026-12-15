import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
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
import { createAthleteRig, type AthleteRig } from './workout3d/athleteRig';
import {
  applyExerciseAnimation,
  getCameraPresetPosition,
  getExerciseSceneConfig,
} from './workout3d/exerciseAnimations';
import { createStudioStage, detectSoftwareWebGL } from './workout3d/studioStage';
import type {
  CameraPresetKey,
  Workout3DModalPayload,
} from './workout3d/types';

interface Workout3DModalProps {
  payload: Workout3DModalPayload;
  onClose: () => void;
  onToggleExerciseDone: (dayNum: number, exIdx: number, totalEx: number) => void;
}

type ModalTab = '3d' | 'muscle' | 'howto';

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
  const [activeTab, setActiveTab] = useState<ModalTab>('3d');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetKey>('threeQuarter');
  const [speedMultiplier, setSpeedMultiplier] = useState<0.65 | 1>(1);
  const [isAnimPlaying, setIsAnimPlaying] = useState<boolean>(true);
  const [localDoneMap, setLocalDoneMap] = useState<Record<number, boolean>>(
    () => ({ ...payload.exerciseDone }),
  );
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const exercise = payload.exercises[activeIdx] || payload.exercises[0];
  const isCurrentDone = payload.workoutDone || Boolean(localDoneMap[activeIdx]);

  // Workout countdown timer state
  const [timerPresetSec, setTimerPresetSec] = useState<number>(exercise?.defaultSec || 30);
  const [timerRemaining, setTimerRemaining] = useState<number>(exercise?.defaultSec || 30);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  // Sync timer defaults & ideal camera angle whenever the user switches exercises
  useEffect(() => {
    if (!exercise) return;
    const cfg = getExerciseSceneConfig(exercise.poseKey);
    setCameraPreset(cfg.defaultCamera);
    setTimerPresetSec(exercise.defaultSec || 30);
    setTimerRemaining(exercise.defaultSec || 30);
    setTimerRunning(false);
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

  // Refs shared with the single WebGL animation loop (avoids recreating WebGL context on tab/exercise switch)
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const exerciseRef = useRef(exercise);
  const activeTabRef = useRef<ModalTab>(activeTab);
  const speedRef = useRef<number>(speedMultiplier);
  const animPlayingRef = useRef<boolean>(isAnimPlaying);
  const desiredCamPosRef = useRef(new THREE.Vector3(2.2, 1.35, 2.2));
  const desiredTargetRef = useRef(new THREE.Vector3(0, 0.85, 0));
  const needsCameraSnapRef = useRef<boolean>(true);
  const userDraggingRef = useRef<boolean>(false);
  const rigRef = useRef<AthleteRig | null>(null);

  exerciseRef.current = exercise;
  activeTabRef.current = activeTab;
  speedRef.current = speedMultiplier;
  animPlayingRef.current = isAnimPlaying;

  // Update camera preset target whenever preset or exercise changes
  useEffect(() => {
    if (!exercise) return;
    const cfg = getExerciseSceneConfig(exercise.poseKey);
    getCameraPresetPosition(cameraPreset, cfg.cameraDistance, cfg.targetY, desiredCamPosRef.current);
    desiredTargetRef.current.set(0, cfg.targetY, 0);
    needsCameraSnapRef.current = true;
  }, [cameraPreset, exercise?.poseKey]);

  // Apply muscle highlighting mode live on the 3D rig whenever tab or exercise changes
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig || !exercise) return;
    rig.setMuscleHighlightMode(activeTab === 'muscle', exercise.muscles);
  }, [activeTab, exercise]);

  // Main Three.js Scene Lifecycle — single WebGLRenderer for the entire modal session
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          alpha: false,
          failIfMajorPerformanceCaveat: false,
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }
    }

    const isSw = detectSoftwareWebGL(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSw ? 1 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSw;
    if (!isSw) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const initialW = Math.max(280, mount.clientWidth || 440);
    const initialH = Math.max(220, mount.clientHeight || 290);
    renderer.setSize(initialW, initialH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const stage = createStudioStage(renderer, !isSw);
    const rig = createAthleteRig(payload.gender);
    rigRef.current = rig;
    stage.scene.add(rig.joints.root);

    const camera = new THREE.PerspectiveCamera(36, initialW / initialH, 0.1, 40);
    const initCfg = getExerciseSceneConfig(exerciseRef.current.poseKey);
    getCameraPresetPosition(
      initCfg.defaultCamera,
      initCfg.cameraDistance,
      initCfg.targetY,
      desiredCamPosRef.current,
    );
    desiredTargetRef.current.set(0, initCfg.targetY, 0);
    camera.position.copy(desiredCamPosRef.current);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.85;
    controls.maxDistance = 5.2;
    controls.minPolarAngle = 0.32;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.target.copy(desiredTargetRef.current);
    controls.update();

    const onControlStart = () => {
      userDraggingRef.current = true;
      needsCameraSnapRef.current = false;
    };
    const onControlEnd = () => {
      userDraggingRef.current = false;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);

    // Apply initial muscle highlight if needed
    rig.setMuscleHighlightMode(
      activeTabRef.current === 'muscle',
      exerciseRef.current.muscles,
    );

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, Math.floor(entry.contentRect.width));
        const h = Math.max(180, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(mount);

    let disposed = false;
    let rafId = 0;
    let animElapsed = 0;
    let lastTs = performance.now();

    const scheduleNext = (cb: () => void) => {
      if (isSw) {
        // Software-WebGL pacing so the main thread stays crisp & responsive
        rafId = requestAnimationFrame(() => {
          window.setTimeout(() => {
            if (!disposed) cb();
          }, 16);
        });
      } else {
        rafId = requestAnimationFrame(cb);
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const ex = exerciseRef.current;
      const cfg = getExerciseSceneConfig(ex.poseKey);
      stage.setFloorMode(cfg.usesMat);

      if (animPlayingRef.current) {
        animElapsed += rawDt * speedRef.current;
      }

      applyExerciseAnimation(rig, ex.poseKey, animElapsed, cfg.usesMat);

      // Gentle auto-orbit in Murqaha (Muscle Focus) tab so user sees front & back muscles clearly
      controls.autoRotate = activeTabRef.current === 'muscle' && !userDraggingRef.current;
      controls.autoRotateSpeed = 1.65;

      // Smooth damped camera preset transitions when user clicks 3/4, Dhinac, or Hore
      if (needsCameraSnapRef.current && !userDraggingRef.current) {
        const lambda = 6.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPosRef.current.x, lambda, rawDt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPosRef.current.y, lambda, rawDt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPosRef.current.z, lambda, rawDt);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTargetRef.current.x, lambda, rawDt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTargetRef.current.y, lambda, rawDt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTargetRef.current.z, lambda, rawDt);

        if (camera.position.distanceTo(desiredCamPosRef.current) < 0.025) {
          needsCameraSnapRef.current = false;
        }
      }

      controls.update();
      renderer.render(stage.scene, camera);

      scheduleNext(tick);
    };

    scheduleNext(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.dispose();
      rig.dispose();
      stage.dispose();
      renderer.dispose();
      rigRef.current = null;
      if (mount) mount.innerHTML = '';
    };
  }, [payload.gender]);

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
      className="fixed inset-0 z-50 bg-slate-950/65 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white text-[#13202E] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100 shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold text-[#0D9488] uppercase tracking-wider">
              Maalinta {payload.dayNum} · 3D Hagaha Jimicsiga
            </div>
            <h3 className="text-base sm:text-lg font-black text-[#13202E] leading-tight truncate">
              {exercise.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Xir"
            className="min-h-[40px] min-w-[40px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* 3D Interactive Stage Container (kept mounted across 3D & Muscle tabs!) */}
          <div className="relative rounded-2xl bg-[#F3F6FA] border border-slate-200 overflow-hidden">
            <div
              className={
                activeTab === 'howto'
                  ? 'hidden'
                  : 'relative w-full h-[250px] sm:h-[285px] select-none'
              }
            >
              {webglUnavailable ? (
                <div className="w-full h-full flex items-center justify-center p-6 text-center text-sm text-slate-600 font-semibold">
                  Browser-kan ma taageerayo 3D WebGL. Fadlan ka akhriso tallaabooyinka hoose.
                </div>
              ) : (
                <div ref={canvasMountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
              )}

              {/* Subtle Top-Left 3D Interaction Hint & Rep Info */}
              <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200 text-[11px] font-extrabold text-[#13202E] shadow-xs">
                  {activeTab === 'muscle' ? 'Murqaha Shaqaynaya (3D)' : 'Jiid si aad u rogto 360°'}
                </span>
              </div>

              {/* Top-Right Speed & Play/Pause Controls */}
              <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSpeedMultiplier((s) => (s === 1 ? 0.65 : 1))}
                  className="min-h-[32px] px-2.5 rounded-lg bg-white/95 border border-slate-200 text-[11px] font-extrabold text-[#13202E] hover:border-[#0D9488] transition shadow-xs"
                  title="Xawaaraha dhaqdhaqaaqa"
                >
                  {speedMultiplier === 1 ? '1x' : '0.65x Tartiib'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsAnimPlaying((p) => !p)}
                  aria-label={isAnimPlaying ? 'Haki dhaqdhaqaaqa' : 'Sii wad dhaqdhaqaaqa'}
                  className="min-h-[32px] min-w-[32px] rounded-lg bg-white/95 border border-slate-200 text-[#13202E] hover:border-[#0D9488] flex items-center justify-center transition shadow-xs"
                >
                  {isAnimPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Bottom-Center Camera Angle Presets */}
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 p-1 rounded-xl bg-white/95 border border-slate-200 shadow-xs">
                {(
                  [
                    ['threeQuarter', '3/4'],
                    ['side', 'Dhinac'],
                    ['front', 'Hore'],
                  ] as Array<[CameraPresetKey, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCameraPreset(key)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-extrabold transition ${
                      cameraPreset === key
                        ? 'bg-[#13202E] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* How-To Tab Content */}
            {activeTab === 'howto' && (
              <div className="p-4 sm:p-5 space-y-3 min-h-[250px] sm:min-h-[285px] flex flex-col justify-center bg-[#F8FAFC]">
                <div className="text-xs font-extrabold text-[#0D9488] uppercase tracking-wide">
                  Tallaabooyinka Sida Loo Sameeyo
                </div>
                <ol className="space-y-2.5 text-sm text-slate-700 leading-relaxed">
                  {exercise.steps.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-[#0D9488] text-white text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{st}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {/* Segmented Mode Switcher: 3D | Murqaha | Sida Loo Sameeyo */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 border border-slate-200">
            {(
              [
                ['3d', '3D Dhaqdhaqaaq'],
                ['muscle', 'Murqaha'],
                ['howto', 'Sida Loo Sameeyo'],
              ] as Array<[ModalTab, string]>
            ).map(([tabKey, tabLabel]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold transition ${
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
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-slate-500 uppercase tracking-wide">
                Waqtiga &amp; Tirada
              </div>
              <div className="text-xs font-extrabold text-[#0D9488] tabular-nums">
                {exercise.reps || `${timerPresetSec}s`}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAdjustTimer(-10)}
                  aria-label="Yaree 10 ilbiriqsi"
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-slate-200 hover:border-[#0D9488] text-[#13202E] flex items-center justify-center transition"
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
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-slate-200 hover:border-[#0D9488] text-[#13202E] flex items-center justify-center transition"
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
                  className="min-h-[38px] px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-extrabold flex items-center gap-1.5 transition"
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
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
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

          {/* Instruction & Focus Areas */}
          <div className="space-y-3">
            <div>
              <div className="text-xs font-extrabold text-slate-500 uppercase tracking-wide mb-1">
                TILMAAMAHA (INSTRUCTIONS)
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{exercise.instruction}</p>
            </div>

            <div>
              <div className="text-xs font-extrabold text-slate-500 uppercase tracking-wide mb-1.5">
                MURQAHA SHAQAYNAYA (FOCUS AREA)
              </div>
              <div className="flex flex-wrap gap-2">
                {exercise.focusAreas.map((area, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-[#13202E]"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
                    {area}
                  </span>
                ))}
              </div>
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
              className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-35 text-[#13202E] flex items-center justify-center transition"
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
              className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-35 text-[#13202E] flex items-center justify-center transition"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleMarkDone}
            className={`min-h-[44px] flex-1 max-w-[230px] px-4 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition ${
              isCurrentDone
                ? 'bg-[#059669] text-white shadow-sm'
                : 'bg-[#13202E] hover:bg-[#0D9488] text-white'
            }`}
          >
            <Check className="w-4 h-4" />
            {isCurrentDone ? 'Waan Sameeyay' : 'Dhammee Jimicsigan'}
          </button>
        </div>
      </div>
    </div>
  );
}
