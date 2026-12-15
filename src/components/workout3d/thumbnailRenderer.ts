import * as THREE from 'three';
import { createAthleteRig, type AthleteRig } from './athleteRig';
import {
  applyExerciseAnimation,
  getCameraPresetPosition,
  getExerciseSceneConfig,
} from './exerciseAnimations';
import { createStudioStage } from './studioStage';
import type { AthleteGender, ExercisePoseKey } from './types';

const thumbCache = new Map<string, string>();

const THUMB_W = 240;
const THUMB_H = 160;

/**
 * Software 2D-canvas fallback that projects the exact 3D joints of AthleteRig
 * through a real Three.js PerspectiveCamera if WebGL is unavailable on a device.
 */
function renderProjected3DFallbackPng(
  rig: AthleteRig,
  camera: THREE.PerspectiveCamera,
  gender: AthleteGender,
  usesMat: boolean,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = THUMB_W;
  canvas.height = THUMB_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Clean bright studio gradient background
  const bg = ctx.createLinearGradient(0, 0, 0, THUMB_H);
  bg.addColorStop(0, '#F8FAFC');
  bg.addColorStop(1, '#E9EFF6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);

  camera.updateMatrixWorld(true);
  rig.joints.root.updateMatrixWorld(true);

  const v = new THREE.Vector3();
  const project = (obj: THREE.Object3D, offsetY = 0) => {
    v.set(0, offsetY, 0);
    obj.localToWorld(v);
    v.project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * THUMB_W,
      y: (-v.y * 0.5 + 0.5) * THUMB_H,
      z: v.z,
    };
  };

  // Floor shadow / aqua yoga mat
  const groundPt = new THREE.Vector3(0, 0.01, 0).project(camera);
  const gx = (groundPt.x * 0.5 + 0.5) * THUMB_W;
  const gy = (-groundPt.y * 0.5 + 0.5) * THUMB_H;

  if (usesMat) {
    ctx.fillStyle = '#2DD4BF';
    ctx.beginPath();
    ctx.ellipse(gx, gy + 4, 82, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  ctx.ellipse(gx, gy + 3, usesMat ? 60 : 42, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const j = rig.joints;
  const pPelvis = project(j.pelvis);
  const pChest = project(j.chest, 0.15);
  const pHead = project(j.head, 0.11);
  const pShL = project(j.shoulderL);
  const pElL = project(j.elbowL);
  const pWrL = project(j.wristL);
  const pShR = project(j.shoulderR);
  const pElR = project(j.elbowR);
  const pWrR = project(j.wristR);
  const pHipL = project(j.hipL);
  const pKnL = project(j.kneeL);
  const pAnL = project(j.ankleL);
  const pHipR = project(j.hipR);
  const pKnR = project(j.kneeR);
  const pAnR = project(j.ankleR);

  const isFemale = gender === 'dumar';
  const skin = isFemale ? '#C48660' : '#BD7E58';
  const top = isFemale ? '#0F766E' : '#2B3B4E';
  const shorts = '#1E293B';

  const drawLimb = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    width: number,
    color: string,
  ) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };

  // Painter's order by depth
  const parts: Array<{ z: number; draw: () => void }> = [
    { z: (pHipR.z + pKnR.z) * 0.5, draw: () => drawLimb(pHipR, pKnR, 13, shorts) },
    { z: (pKnR.z + pAnR.z) * 0.5, draw: () => drawLimb(pKnR, pAnR, 10, isFemale ? shorts : skin) },
    { z: (pShR.z + pElR.z) * 0.5, draw: () => drawLimb(pShR, pElR, 10, skin) },
    { z: (pElR.z + pWrR.z) * 0.5, draw: () => drawLimb(pElR, pWrR, 8, skin) },
    { z: (pPelvis.z + pChest.z) * 0.5, draw: () => drawLimb(pPelvis, pChest, 21, top) },
    { z: (pHipL.z + pKnL.z) * 0.5, draw: () => drawLimb(pHipL, pKnL, 13, shorts) },
    { z: (pKnL.z + pAnL.z) * 0.5, draw: () => drawLimb(pKnL, pAnL, 10, isFemale ? shorts : skin) },
    { z: (pShL.z + pElL.z) * 0.5, draw: () => drawLimb(pShL, pElL, 10, skin) },
    { z: (pElL.z + pWrL.z) * 0.5, draw: () => drawLimb(pElL, pWrL, 8, skin) },
    {
      z: pHead.z,
      draw: () => {
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(pHead.x, pHead.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.arc(pHead.x, pHead.y - 3, 10.5, Math.PI * 1.05, Math.PI * 1.95);
        ctx.fill();
      },
    },
  ];

  parts.sort((a, b) => b.z - a.z);
  for (const part of parts) part.draw();

  return canvas.toDataURL('image/png');
}

/**
 * Renders crisp studio-lit 3D thumbnail PNG data URLs for a list of exercise pose keys.
 * Uses a mobile-safe lightweight Three.js WebGL stage (no PMREM/shadow FBOs, no loseContext)
 * and falls back cleanly to a 3D-projected canvas render if WebGL is unavailable.
 */
export function renderExerciseThumbnails3D(
  poseKeys: ExercisePoseKey[],
  gender: AthleteGender,
): Record<string, string> {
  const result: Record<string, string> = {};
  const missing: ExercisePoseKey[] = [];

  for (const key of poseKeys) {
    const cacheKey = `${key}_${gender}`;
    const cached = thumbCache.get(cacheKey);
    if (cached) {
      result[key] = cached;
    } else if (!missing.includes(key)) {
      missing.push(key);
    }
  }

  if (missing.length === 0) {
    return result;
  }

  let renderer: THREE.WebGLRenderer | null = null;
  let stage: ReturnType<typeof createStudioStage> | null = null;
  const rig = createAthleteRig(gender);
  const camera = new THREE.PerspectiveCamera(34, THUMB_W / THUMB_H, 0.1, 30);
  const camPos = new THREE.Vector3();

  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      failIfMajorPerformanceCaveat: false,
    });
    renderer.setPixelRatio(1);
    renderer.setSize(THUMB_W, THUMB_H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = false;

    // Lightweight 3-point lighting stage without PMREM/shadow FBOs for 100% mobile reliability
    stage = createStudioStage(renderer, false, false);
    stage.scene.add(rig.joints.root);

    for (const poseKey of missing) {
      const cfg = getExerciseSceneConfig(poseKey);
      stage.setFloorMode(cfg.usesMat);
      applyExerciseAnimation(rig, poseKey, cfg.thumbnailPhase * cfg.cycleSec, cfg.usesMat);

      const distScale = cfg.usesMat ? 0.86 : 0.90;
      getCameraPresetPosition(cfg.defaultCamera, cfg.cameraDistance * distScale, cfg.targetY, camPos);
      camera.position.copy(camPos);
      camera.lookAt(0, cfg.targetY, 0);

      renderer.render(stage.scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');
      const finalUrl =
        dataUrl && dataUrl.length > 500
          ? dataUrl
          : renderProjected3DFallbackPng(rig, camera, gender, cfg.usesMat);

      if (finalUrl) {
        thumbCache.set(`${poseKey}_${gender}`, finalUrl);
        result[poseKey] = finalUrl;
      }
    }
  } catch (err) {
    console.warn('WebGL thumbnail render fell back to 3D projection:', err);
    // Guarantee every requested pose still gets a crisp 3D-posed image even without WebGL
    for (const poseKey of missing) {
      if (result[poseKey]) continue;
      const cfg = getExerciseSceneConfig(poseKey);
      applyExerciseAnimation(rig, poseKey, cfg.thumbnailPhase * cfg.cycleSec, cfg.usesMat);
      const distScale = cfg.usesMat ? 0.86 : 0.90;
      getCameraPresetPosition(cfg.defaultCamera, cfg.cameraDistance * distScale, cfg.targetY, camPos);
      camera.position.copy(camPos);
      camera.lookAt(0, cfg.targetY, 0);
      const fallbackUrl = renderProjected3DFallbackPng(rig, camera, gender, cfg.usesMat);
      if (fallbackUrl) {
        thumbCache.set(`${poseKey}_${gender}`, fallbackUrl);
        result[poseKey] = fallbackUrl;
      }
    }
  } finally {
    rig.dispose();
    if (stage) stage.dispose();
    if (renderer) {
      try {
        renderer.dispose();
      } catch {
        // ignore cleanup error
      }
    }
  }

  return result;
}
