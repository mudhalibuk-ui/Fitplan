import * as THREE from 'three';
import { createAthleteRig } from './athleteRig';
import {
  applyExerciseAnimation,
  getCameraPresetPosition,
  getExerciseSceneConfig,
} from './exerciseAnimations';
import { createStudioStage, detectSoftwareWebGL } from './studioStage';
import type { AthleteGender, ExercisePoseKey } from './types';

const thumbCache = new Map<string, string>();

/**
 * Renders crisp studio-lit 3D thumbnail PNG data URLs for a list of exercise pose keys
 * using a SINGLE temporary offscreen WebGLRenderer that is immediately disposed after
 * rendering the uncached poses (zero lingering WebGL contexts!).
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
  try {
    const width = 240;
    const height = 160;
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const isSw = detectSoftwareWebGL(renderer);
    renderer.shadowMap.enabled = !isSw;
    if (!isSw) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const stage = createStudioStage(renderer, !isSw);
    const rig = createAthleteRig(gender);
    stage.scene.add(rig.joints.root);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    const camPos = new THREE.Vector3();

    for (const poseKey of missing) {
      const cfg = getExerciseSceneConfig(poseKey);
      stage.setFloorMode(cfg.usesMat);
      applyExerciseAnimation(rig, poseKey, cfg.thumbnailPhase * cfg.cycleSec, cfg.usesMat);

      getCameraPresetPosition(cfg.defaultCamera, cfg.cameraDistance * 0.92, cfg.targetY, camPos);
      camera.position.copy(camPos);
      camera.lookAt(0, cfg.targetY, 0);

      renderer.render(stage.scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/webp', 0.86);
      const cacheKey = `${poseKey}_${gender}`;
      thumbCache.set(cacheKey, dataUrl);
      result[poseKey] = dataUrl;
    }

    rig.dispose();
    stage.dispose();
    renderer.dispose();
    // Explicitly release WebGL context so browser context budget stays free
    const ext = renderer.getContext().getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
  } catch (err) {
    console.warn('3D thumbnail batch render skipped:', err);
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
