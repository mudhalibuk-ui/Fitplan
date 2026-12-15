import * as THREE from 'three';
import type { AthleteRig } from './athleteRig';
import type { CameraPresetKey, ExercisePoseKey } from './types';

export interface ExerciseSceneConfig {
  usesMat: boolean;
  usesDumbbells: boolean;
  defaultCamera: CameraPresetKey;
  targetY: number;
  cameraDistance: number;
  /** Rep cycle duration in seconds for smooth natural tempo */
  cycleSec: number;
  /** Ideal normalized phase [0..1] for crisp 3D thumbnail snapshot */
  thumbnailPhase: number;
}

const EXERCISE_CONFIGS: Record<ExercisePoseKey, ExerciseSceneConfig> = {
  squat: { usesMat: false, usesDumbbells: false, defaultCamera: 'threeQuarter', targetY: 0.85, cameraDistance: 3.1, cycleSec: 2.8, thumbnailPhase: 0.5 },
  lunge: { usesMat: false, usesDumbbells: false, defaultCamera: 'threeQuarter', targetY: 0.82, cameraDistance: 3.2, cycleSec: 3.2, thumbnailPhase: 0.25 },
  pushup: { usesMat: true, usesDumbbells: false, defaultCamera: 'threeQuarter', targetY: 0.34, cameraDistance: 2.75, cycleSec: 2.4, thumbnailPhase: 0.45 },
  plank: { usesMat: true, usesDumbbells: false, defaultCamera: 'threeQuarter', targetY: 0.30, cameraDistance: 2.75, cycleSec: 3.0, thumbnailPhase: 0.3 },
  bridge: { usesMat: true, usesDumbbells: false, defaultCamera: 'threeQuarter', targetY: 0.32, cameraDistance: 2.75, cycleSec: 2.8, thumbnailPhase: 0.5 },
  birddog: { usesMat: true, usesDumbbells: false, defaultCamera: 'threeQuarter', targetY: 0.44, cameraDistance: 2.85, cycleSec: 3.4, thumbnailPhase: 0.25 },
  deadbug: { usesMat: true, usesDumbbells: false, defaultCamera: 'threeQuarter', targetY: 0.36, cameraDistance: 2.8, cycleSec: 3.2, thumbnailPhase: 0.25 },
  sidelying: { usesMat: true, usesDumbbells: false, defaultCamera: 'front', targetY: 0.34, cameraDistance: 2.75, cycleSec: 2.5, thumbnailPhase: 0.5 },
  dip: { usesMat: false, usesDumbbells: true, defaultCamera: 'threeQuarter', targetY: 0.98, cameraDistance: 3.1, cycleSec: 2.4, thumbnailPhase: 0.5 },
  row: { usesMat: false, usesDumbbells: true, defaultCamera: 'threeQuarter', targetY: 0.85, cameraDistance: 3.0, cycleSec: 2.4, thumbnailPhase: 0.5 },
  curl: { usesMat: false, usesDumbbells: true, defaultCamera: 'threeQuarter', targetY: 0.96, cameraDistance: 2.95, cycleSec: 2.5, thumbnailPhase: 0.5 },
  hinge: { usesMat: false, usesDumbbells: true, defaultCamera: 'side', targetY: 0.86, cameraDistance: 3.1, cycleSec: 2.9, thumbnailPhase: 0.5 },
  breathing: { usesMat: true, usesDumbbells: false, defaultCamera: 'threeQuarter', targetY: 0.56, cameraDistance: 2.6, cycleSec: 4.0, thumbnailPhase: 0.5 },
  bike: { usesMat: false, usesDumbbells: false, defaultCamera: 'threeQuarter', targetY: 0.86, cameraDistance: 3.1, cycleSec: 1.4, thumbnailPhase: 0.2 },
  walk: { usesMat: false, usesDumbbells: false, defaultCamera: 'threeQuarter', targetY: 0.92, cameraDistance: 3.1, cycleSec: 1.25, thumbnailPhase: 0.25 },
  stretch: { usesMat: false, usesDumbbells: false, defaultCamera: 'front', targetY: 0.98, cameraDistance: 3.2, cycleSec: 3.6, thumbnailPhase: 0.25 },
};

export function getExerciseSceneConfig(poseKey: ExercisePoseKey): ExerciseSceneConfig {
  return EXERCISE_CONFIGS[poseKey] || EXERCISE_CONFIGS.stretch;
}

export function getCameraPresetPosition(
  preset: CameraPresetKey,
  distance: number,
  targetY: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  if (preset === 'side') {
    out.set(distance * 0.98, targetY + 0.38, distance * 0.16);
  } else if (preset === 'front') {
    out.set(0.18, targetY + 0.36, distance * 0.98);
  } else {
    // Classic 3/4 fitness coach camera — maximizes 3D depth perception
    out.set(distance * 0.72, targetY + 0.52, distance * 0.72);
  }
  return out;
}

/** Smooth 0 -> 1 -> 0 rep wave with gentle pause at peak contraction */
function smoothRepWave(phase: number): number {
  const s = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
  // Subtle S-curve easing for crisp muscular control
  return s * s * (3 - 2 * s);
}

/** Smooth alternating side wave: 0..1 on left side (first half), 0..1 on right side (second half) */
function alternatingWaves(phase: number): [number, number] {
  const p = ((phase % 1) + 1) % 1;
  if (p < 0.5) {
    const sub = p * 2;
    const w = 0.5 - 0.5 * Math.cos(sub * Math.PI * 2);
    return [w * w * (3 - 2 * w), 0];
  }
  const sub = (p - 0.5) * 2;
  const w = 0.5 - 0.5 * Math.cos(sub * Math.PI * 2);
  return [0, w * w * (3 - 2 * w)];
}

// Pre-allocated scratch vector for zero-GC grounding
const _groundProbe = new THREE.Vector3();

/**
 * Computes the exact lowest Y contact point on the athlete and grounds them
 * flush against floorY (e.g., 0.015 on top of yoga mat, 0.0 on studio floor).
 */
function groundRig(rig: AthleteRig, floorY: number) {
  rig.joints.root.updateMatrixWorld(true);
  let minY = Infinity;
  const markers = rig.contactMarkers;
  for (let i = 0; i < markers.length; i++) {
    markers[i].getWorldPosition(_groundProbe);
    if (_groundProbe.y < minY) {
      minY = _groundProbe.y;
    }
  }
  if (Number.isFinite(minY)) {
    rig.joints.root.position.y += floorY - minY;
    rig.joints.root.updateMatrixWorld(true);
  }
}

/**
 * Applies smooth continuous biomechanical kinematics for the requested exercise
 * at normalized time `elapsedSec`. Zero allocations inside the animation loop.
 */
export function applyExerciseAnimation(
  rig: AthleteRig,
  poseKey: ExercisePoseKey,
  elapsedSec: number,
  usesMat: boolean,
): void {
  const cfg = getExerciseSceneConfig(poseKey);
  const phase = (elapsedSec / cfg.cycleSec) % 1;
  const wave = smoothRepWave(phase);
  const j = rig.joints;

  rig.resetPose();
  rig.setDumbbellsVisible(cfg.usesDumbbells);

  switch (poseKey) {
    case 'squat': {
      // Deep athletic bodyweight squat
      const hipFlex = 1.62 * wave;
      const kneeFlex = 1.82 * wave;
      const torsoLean = 0.42 * wave;
      const ankleDorsi = 0.24 * wave;

      j.pelvis.rotation.x = torsoLean * 0.45;
      j.spine.rotation.x = torsoLean * 0.35;
      j.chest.rotation.x = torsoLean * 0.2;
      j.neck.rotation.x = -torsoLean * 0.65;

      // Legs stance slightly wider than shoulders
      j.hipL.rotation.set(-hipFlex, 0.14, 0.12);
      j.hipR.rotation.set(-hipFlex, -0.14, -0.12);
      j.kneeL.rotation.x = kneeFlex;
      j.kneeR.rotation.x = kneeFlex;
      j.ankleL.rotation.x = -ankleDorsi;
      j.ankleR.rotation.x = -ankleDorsi;

      // Arms counterbalance forward as athlete squats down
      j.shoulderL.rotation.set(-1.38 * wave - 0.12, 0, 0.12 - 0.05 * wave);
      j.shoulderR.rotation.set(-1.38 * wave - 0.12, 0, -0.12 + 0.05 * wave);
      j.elbowL.rotation.x = -0.35 * wave - 0.12;
      j.elbowR.rotation.x = -0.35 * wave - 0.12;
      break;
    }

    case 'lunge': {
      // Smooth alternating forward/split lunge
      const [wL, wR] = alternatingWaves(phase);
      const isLeftFront = wL >= wR;
      const w = Math.max(wL, wR);

      const frontHip = isLeftFront ? j.hipL : j.hipR;
      const frontKnee = isLeftFront ? j.kneeL : j.kneeR;
      const frontAnkle = isLeftFront ? j.ankleL : j.ankleR;

      const backHip = isLeftFront ? j.hipR : j.hipL;
      const backKnee = isLeftFront ? j.kneeR : j.kneeL;
      const backAnkle = isLeftFront ? j.ankleR : j.ankleL;

      j.pelvis.rotation.x = 0.12 * w;
      j.spine.rotation.x = 0.06 * w;
      j.neck.rotation.x = -0.12 * w;

      // Front leg steps forward & bends to 90 degrees
      frontHip.rotation.x = -1.35 * w;
      frontKnee.rotation.x = 1.42 * w;
      frontAnkle.rotation.x = -0.14 * w;

      // Back leg drops knee smoothly near floor
      backHip.rotation.x = 0.58 * w;
      backKnee.rotation.x = 1.48 * w;
      backAnkle.rotation.x = -0.58 * w;

      // Athletic hands on hips / counter-balance
      j.shoulderL.rotation.set(isLeftFront ? 0.25 * w : -0.45 * w, 0, 0.24);
      j.shoulderR.rotation.set(isLeftFront ? -0.45 * w : 0.25 * w, 0, -0.24);
      j.elbowL.rotation.x = -0.85 * w - 0.25;
      j.elbowR.rotation.x = -0.85 * w - 0.25;
      break;
    }

    case 'pushup': {
      // Prone push-up along mat (aligned on X/Z diagonal facing +Z)
      const bodyPitch = 1.38 + 0.18 * wave; // lowers chest toward mat
      j.root.rotation.y = Math.PI * 0.5;
      j.pelvis.rotation.x = bodyPitch;
      j.spine.rotation.x = -0.04;
      j.chest.rotation.x = -0.04;
      j.neck.rotation.x = -0.55;

      // Rigid straight legs with toes braced on mat
      j.hipL.rotation.set(0.05, 0, 0.04);
      j.hipR.rotation.set(0.05, 0, -0.04);
      j.kneeL.rotation.x = 0.04;
      j.kneeR.rotation.x = 0.04;
      j.ankleL.rotation.x = -1.15;
      j.ankleR.rotation.x = -1.15;

      // Arms press cleanly from extended to 90-deg bent elbows
      const elbowBend = 1.45 * wave + 0.12;
      j.shoulderL.rotation.set(-1.38 + 0.65 * wave, 0.25 * wave, 0.18 + 0.42 * wave);
      j.shoulderR.rotation.set(-1.38 + 0.65 * wave, -0.25 * wave, -0.18 - 0.42 * wave);
      j.elbowL.rotation.x = -elbowBend;
      j.elbowR.rotation.x = -elbowBend;
      j.wristL.rotation.x = 1.1 - 0.35 * wave;
      j.wristR.rotation.x = 1.1 - 0.35 * wave;
      break;
    }

    case 'plank': {
      // Forearm plank with controlled core breathing & isometric bracing
      const breath = Math.sin(phase * Math.PI * 2);
      j.root.rotation.y = Math.PI * 0.5;
      j.pelvis.rotation.x = 1.48 + 0.02 * breath;
      j.spine.rotation.x = -0.03 + 0.015 * breath;
      j.chest.rotation.x = -0.02 + 0.02 * breath;
      j.neck.rotation.x = -0.42;

      j.hipL.rotation.set(0.02, 0, 0.05);
      j.hipR.rotation.set(0.02, 0, -0.05);
      j.kneeL.rotation.x = 0.04;
      j.kneeR.rotation.x = 0.04;
      j.ankleL.rotation.x = -1.2;
      j.ankleR.rotation.x = -1.2;

      // Upper arms vertical under shoulders, forearms flat forward
      j.shoulderL.rotation.set(-1.46, 0, 0.12);
      j.shoulderR.rotation.set(-1.46, 0, -0.12);
      j.elbowL.rotation.set(-1.55, 0, -0.22);
      j.elbowR.rotation.set(-1.55, 0, 0.22);
      break;
    }

    case 'bridge': {
      // Supine glute bridge on yoga mat
      j.root.rotation.y = Math.PI * 0.5;
      // Rotate onto back (-PI/2 around X) and pivot torso upward as hips lift
      const hipLiftAngle = 0.44 * wave;
      j.pelvis.rotation.x = -Math.PI * 0.5 + hipLiftAngle;
      j.spine.rotation.x = -0.18 * wave;
      j.chest.rotation.x = -0.22 * wave;
      j.neck.rotation.x = 0.25 + 0.15 * wave;

      // Knees bent ~105 deg, feet planted firmly on mat
      j.hipL.rotation.set(-0.98 + 0.82 * wave, 0, 0.08);
      j.hipR.rotation.set(-0.98 + 0.82 * wave, 0, -0.08);
      j.kneeL.rotation.x = 1.98 - 0.42 * wave;
      j.kneeR.rotation.x = 1.98 - 0.42 * wave;
      j.ankleL.rotation.x = -0.35;
      j.ankleR.rotation.x = -0.35;

      // Arms flat alongside torso stabilizing on the mat
      j.shoulderL.rotation.set(0.18 + 0.28 * wave, 0, 0.22);
      j.shoulderR.rotation.set(0.18 + 0.28 * wave, 0, -0.22);
      j.elbowL.rotation.x = -0.12;
      j.elbowR.rotation.x = -0.12;
      break;
    }

    case 'birddog': {
      // Tabletop quadruped with alternating opposite arm & leg full extension
      const [wL, wR] = alternatingWaves(phase);
      j.root.rotation.y = Math.PI * 0.5;
      j.pelvis.rotation.x = Math.PI * 0.49;
      j.spine.rotation.x = 0.02;
      j.chest.rotation.x = 0.02;
      j.neck.rotation.x = -0.62;

      // Base tabletop: hips bent 90 deg, knees bent 90 deg, arms straight down
      // When wL > 0: Left arm reaches forward, Right leg extends straight back
      // When wR > 0: Right arm reaches forward, Left leg extends straight back
      j.hipL.rotation.set(-1.55 + 1.52 * wR, 0, 0.05);
      j.kneeL.rotation.x = 1.56 * (1 - wR);
      j.ankleL.rotation.x = -0.65 * (1 - wR);

      j.hipR.rotation.set(-1.55 + 1.52 * wL, 0, -0.05);
      j.kneeR.rotation.x = 1.56 * (1 - wL);
      j.ankleR.rotation.x = -0.65 * (1 - wL);

      j.shoulderL.rotation.set(-1.54 - 1.48 * wL, 0, 0.08);
      j.elbowL.rotation.x = -0.06;

      j.shoulderR.rotation.set(-1.54 - 1.48 * wR, 0, -0.08);
      j.elbowR.rotation.x = -0.06;
      break;
    }

    case 'deadbug': {
      // Supine core dead-bug: knees at 90 deg, alternating opposite leg & arm lowering
      const [wL, wR] = alternatingWaves(phase);
      j.root.rotation.y = Math.PI * 0.5;
      j.pelvis.rotation.x = -Math.PI * 0.5;
      j.spine.rotation.x = 0.04;
      j.chest.rotation.x = 0.06;
      j.neck.rotation.x = 0.25;

      // Arms point straight up (-PI/2), extending overhead (-2.85) on active side
      j.shoulderL.rotation.set(-1.55 - 1.25 * wL, 0, 0.08);
      j.elbowL.rotation.x = -0.1;
      j.shoulderR.rotation.set(-1.55 - 1.25 * wR, 0, -0.08);
      j.elbowR.rotation.x = -0.1;

      // Opposite leg extends smoothly down toward floor
      j.hipR.rotation.set(-1.55 + 1.22 * wL, 0, -0.08);
      j.kneeR.rotation.x = 1.52 * (1 - 0.85 * wL);

      j.hipL.rotation.set(-1.55 + 1.22 * wR, 0, 0.08);
      j.kneeL.rotation.x = 1.52 * (1 - 0.85 * wR);
      break;
    }

    case 'sidelying': {
      // Side-lying hip abduction (leg raise) on mat
      j.root.rotation.y = 0.15;
      j.pelvis.rotation.z = Math.PI * 0.5; // Lying on right side
      j.spine.rotation.z = -0.08;
      j.chest.rotation.z = -0.12;
      j.neck.rotation.z = -0.25;

      // Lower arm tucked under head for support
      j.shoulderR.rotation.set(-0.35, 0, -2.55);
      j.elbowR.rotation.x = -1.35;
      // Top arm rests calmly on mat in front of chest
      j.shoulderL.rotation.set(-0.78, 0, 0.15);
      j.elbowL.rotation.x = -0.85;

      // Bottom leg slightly bent for stability
      j.hipR.rotation.set(-0.22, 0, -0.02);
      j.kneeR.rotation.x = 0.42;

      // Top leg smoothly abducts upward to 48 degrees and lowers with control
      j.hipL.rotation.set(0.0, 0, 0.06 + 0.78 * wave);
      j.kneeL.rotation.x = 0.06;
      j.ankleL.rotation.x = -0.12;
      break;
    }

    case 'dip': {
      // Standing Dumbbell Shoulder / Overhead Press & Triceps Drive
      j.hipL.rotation.set(-0.06, 0.08, 0.08);
      j.hipR.rotation.set(-0.06, -0.08, -0.08);
      j.kneeL.rotation.x = 0.12;
      j.kneeR.rotation.x = 0.12;
      j.spine.rotation.x = -0.04 * wave;

      // Arms press cleanly from goal-post shoulder level to full overhead lockout
      j.shoulderL.rotation.set(-0.25, 0, 1.35 + 1.48 * wave);
      j.shoulderR.rotation.set(-0.25, 0, -1.35 - 1.48 * wave);
      j.elbowL.rotation.set(-1.45 * (1 - wave) - 0.1, 0, -0.35 * (1 - wave));
      j.elbowR.rotation.set(-1.45 * (1 - wave) - 0.1, 0, 0.35 * (1 - wave));
      break;
    }

    case 'row': {
      // Bent-Over Athletic Dumbbell Row
      const hinge = 0.68;
      j.pelvis.rotation.x = hinge * 0.65;
      j.spine.rotation.x = hinge * 0.25;
      j.chest.rotation.x = hinge * 0.10 - 0.05 * wave;
      j.neck.rotation.x = -0.45;

      j.hipL.rotation.set(-0.56, 0.06, 0.09);
      j.hipR.rotation.set(-0.56, -0.06, -0.09);
      j.kneeL.rotation.x = 0.36;
      j.kneeR.rotation.x = 0.36;
      j.ankleL.rotation.x = -0.18;
      j.ankleR.rotation.x = -0.18;

      // Arms hang vertically down (-0.68) and pull elbows high past ribs (+0.52)
      j.shoulderL.rotation.set(-0.75 + 1.25 * wave, 0, 0.14 + 0.12 * wave);
      j.shoulderR.rotation.set(-0.75 + 1.25 * wave, 0, -0.14 - 0.12 * wave);
      j.elbowL.rotation.x = -0.15 - 1.55 * wave;
      j.elbowR.rotation.x = -0.15 - 1.55 * wave;
      break;
    }

    case 'curl': {
      // Controlled Standing Biceps Dumbbell Curl
      j.hipL.rotation.set(-0.04, 0.06, 0.07);
      j.hipR.rotation.set(-0.04, -0.06, -0.07);
      j.kneeL.rotation.x = 0.08;
      j.kneeR.rotation.x = 0.08;
      j.chest.rotation.x = -0.03 * wave;

      // Elbows pinned smoothly beside ribcage
      j.shoulderL.rotation.set(-0.06 - 0.12 * wave, 0, 0.12);
      j.shoulderR.rotation.set(-0.06 - 0.12 * wave, 0, -0.12);
      j.elbowL.rotation.x = -0.16 - 2.08 * wave;
      j.elbowR.rotation.x = -0.16 - 2.08 * wave;
      break;
    }

    case 'hinge': {
      // Romanian Deadlift / Hip Hinge with Dumbbells
      const h = wave;
      j.pelvis.rotation.x = 0.92 * h;
      j.spine.rotation.x = 0.16 * h;
      j.chest.rotation.x = 0.06 * h;
      j.neck.rotation.x = -0.62 * h;

      // Soft athletic knees while hips push back
      j.hipL.rotation.set(-1.12 * h, 0.04, 0.07);
      j.hipR.rotation.set(-1.12 * h, -0.04, -0.07);
      j.kneeL.rotation.x = 0.34 * h + 0.06;
      j.kneeR.rotation.x = 0.34 * h + 0.06;
      j.ankleL.rotation.x = -0.12 * h;
      j.ankleR.rotation.x = -0.12 * h;

      // Arms stay vertical under gravity tracking along shins
      j.shoulderL.rotation.set(-1.05 * h - 0.06, 0, 0.08);
      j.shoulderR.rotation.set(-1.05 * h - 0.06, 0, -0.08);
      j.elbowL.rotation.x = -0.08;
      j.elbowR.rotation.x = -0.08;
      break;
    }

    case 'breathing': {
      // Seated Mindful Core & Pelvic Floor Breathing on Mat
      j.pelvis.rotation.x = -0.05;
      j.spine.rotation.x = -0.04 * wave;
      j.chest.rotation.x = -0.08 * wave;
      j.neck.rotation.x = 0.06 * (1 - wave);

      // Cross-legged seated pose
      j.hipL.rotation.set(-1.38, -0.45, 0.68);
      j.kneeL.rotation.x = 2.02;
      j.hipR.rotation.set(-1.38, 0.45, -0.68);
      j.kneeR.rotation.x = 2.02;

      // Graceful slow inhale arm lift & exhale lower
      j.shoulderL.rotation.set(-0.35 - 0.25 * wave, 0, 0.28 + 0.45 * wave);
      j.shoulderR.rotation.set(-0.35 - 0.25 * wave, 0, -0.28 - 0.45 * wave);
      j.elbowL.rotation.x = -0.78 + 0.22 * wave;
      j.elbowR.rotation.x = -0.78 + 0.22 * wave;
      break;
    }

    case 'bike': {
      // Continuous 360-degree athletic cycling pedal motion
      const theta = phase * Math.PI * 2;
      const pedalL = Math.sin(theta);
      const pedalR = Math.sin(theta + Math.PI);
      const fwdL = Math.cos(theta);
      const fwdR = Math.cos(theta + Math.PI);

      j.pelvis.rotation.x = 0.36;
      j.spine.rotation.x = 0.18;
      j.chest.rotation.x = 0.14;
      j.neck.rotation.x = -0.42;

      // Hands gripping bike handlebars forward
      j.shoulderL.rotation.set(-1.08, 0, 0.14);
      j.shoulderR.rotation.set(-1.08, 0, -0.14);
      j.elbowL.rotation.x = -0.35;
      j.elbowR.rotation.x = -0.35;

      // Smooth opposing circular pedal kinematics
      j.hipL.rotation.set(-1.02 - 0.48 * pedalL, 0, 0.06);
      j.kneeL.rotation.x = 1.15 + 0.56 * pedalL + 0.18 * fwdL;
      j.ankleL.rotation.x = -0.2 + 0.25 * fwdL;

      j.hipR.rotation.set(-1.02 - 0.48 * pedalR, 0, -0.06);
      j.kneeR.rotation.x = 1.15 + 0.56 * pedalR + 0.18 * fwdR;
      j.ankleR.rotation.x = -0.2 + 0.25 * fwdR;
      break;
    }

    case 'walk': {
      // Energetic athletic brisk walk / light jog gait cycle
      const theta = phase * Math.PI * 2;
      const strideL = Math.sin(theta);
      const strideR = Math.sin(theta + Math.PI);
      const liftL = Math.max(0, Math.cos(theta));
      const liftR = Math.max(0, Math.cos(theta + Math.PI));

      // Slight athletic forward lean + subtle torso counter-rotation
      j.pelvis.rotation.set(0.08, 0.10 * strideL, 0.04 * strideL);
      j.spine.rotation.y = -0.12 * strideL;
      j.chest.rotation.y = -0.14 * strideL;

      // Natural leg swing & knee drive
      j.hipL.rotation.set(-0.56 * strideL - 0.24 * liftL, 0, 0.04);
      j.kneeL.rotation.x = 0.22 + 0.85 * liftL;
      j.ankleL.rotation.x = -0.18 * strideL;

      j.hipR.rotation.set(-0.56 * strideR - 0.24 * liftR, 0, -0.04);
      j.kneeR.rotation.x = 0.22 + 0.85 * liftR;
      j.ankleR.rotation.x = -0.18 * strideR;

      // Opposite energetic arm swing
      j.shoulderL.rotation.set(0.68 * strideL, 0, 0.12);
      j.elbowL.rotation.x = -0.95 - 0.25 * Math.max(0, -strideL);

      j.shoulderR.rotation.set(0.68 * strideR, 0, -0.12);
      j.elbowR.rotation.x = -0.95 - 0.25 * Math.max(0, -strideR);
      break;
    }

    case 'stretch':
    default: {
      // Smooth full-body overhead & side mobility stretch
      const sway = Math.sin(phase * Math.PI * 2);
      const reach = 0.5 + 0.5 * Math.cos(phase * Math.PI * 2);

      j.hipL.rotation.set(-0.04, 0.08, 0.12);
      j.hipR.rotation.set(-0.04, -0.08, -0.12);
      j.kneeL.rotation.x = 0.08;
      j.kneeR.rotation.x = 0.08;

      j.spine.rotation.z = 0.26 * sway;
      j.chest.rotation.z = 0.24 * sway;
      j.neck.rotation.z = 0.12 * sway;

      // Arms arc gracefully overhead during side stretch
      j.shoulderL.rotation.set(-0.12, 0, 2.55 + 0.22 * reach + 0.25 * sway);
      j.shoulderR.rotation.set(-0.12, 0, -2.55 - 0.22 * reach + 0.25 * sway);
      j.elbowL.rotation.x = -0.25;
      j.elbowR.rotation.x = -0.25;
      break;
    }
  }

  // Ground athlete flush on top of studio mat (0.018) or studio floor (0.0)
  groundRig(rig, usesMat ? 0.018 : 0.0);
}
