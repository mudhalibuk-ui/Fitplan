import type { ExercisePoseKey, MuscleGroupKey } from './types';

export interface RigPose {
  // Pelvis position & rotation in world space (meters & radians)
  pelvisX: number;
  pelvisY: number;
  pelvisZ: number;
  pelvisRotX: number;
  pelvisRotY: number;
  pelvisRotZ: number;
  // Spine & torso bends
  spineRotX: number;
  spineRotY: number;
  spineRotZ: number;
  chestRotX: number;
  chestRotY: number;
  chestScale: number; // subtle breathing expansion
  // Head & neck
  neckRotX: number;
  neckRotY: number;
  // Left & Right shoulders (X = pitch forward/back, Z = abduct out, Y = twist)
  shoulderLX: number;
  shoulderLY: number;
  shoulderLZ: number;
  elbowLX: number; // negative = bend forward
  shoulderRX: number;
  shoulderRY: number;
  shoulderRZ: number;
  elbowRX: number;
  // Left & Right hips & knees (X = pitch forward/back, Z = abduct)
  hipLX: number;
  hipLZ: number;
  kneeLX: number; // positive = bend backward
  ankleLX: number;
  hipRX: number;
  hipRZ: number;
  kneeRX: number;
  ankleRX: number;
  // Props & context
  showMat: boolean;
  showDumbbells: boolean;
  // Intensity 0..1 of current contraction phase for muscle highlight pulsing
  effort: number;
}

export interface ExercisePresetMeta {
  poseKey: ExercisePoseKey | string;
  labelSo: string;
  labelEn: string;
  muscles: MuscleGroupKey[];
  cycleSeconds: number;
  cameraAzimuthRad: number;
  cameraTargetY: number;
  cameraDistance: number;
}

export const DEFAULT_HIP_HEIGHT = 0.96;

export function createNeutralPose(): RigPose {
  return {
    pelvisX: 0,
    pelvisY: DEFAULT_HIP_HEIGHT,
    pelvisZ: 0,
    pelvisRotX: 0,
    pelvisRotY: 0,
    pelvisRotZ: 0,
    spineRotX: 0,
    spineRotY: 0,
    spineRotZ: 0,
    chestRotX: 0,
    chestRotY: 0,
    chestScale: 1,
    neckRotX: 0,
    neckRotY: 0,
    shoulderLX: 0,
    shoulderLY: 0,
    shoulderLZ: 0.14,
    elbowLX: -0.14,
    shoulderRX: 0,
    shoulderRY: 0,
    shoulderRZ: -0.14,
    elbowRX: -0.14,
    hipLX: 0,
    hipLZ: 0.04,
    kneeLX: 0.04,
    ankleLX: 0,
    hipRX: 0,
    hipRZ: -0.04,
    kneeRX: 0.04,
    ankleRX: 0,
    showMat: false,
    showDumbbells: false,
    effort: 0.25,
  };
}

/**
 * Smooth ease-in-out oscillation 0 -> 1 -> 0 over phase t in [0, 1).
 */
function smoothWave(t: number): number {
  return 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
}

/**
 * Alternating left/right smooth oscillation -1 -> 1 -> -1.
 */
function signedWave(t: number): number {
  return Math.sin(t * Math.PI * 2);
}

export function getPresetMetaForPose(poseKey: string): ExercisePresetMeta {
  const k = String(poseKey || 'squat').toLowerCase();
  switch (k) {
    case 'pushup':
      return {
        poseKey: 'pushup',
        labelSo: 'Push-up',
        labelEn: 'Push-up',
        muscles: ['chest', 'arms', 'core'],
        cycleSeconds: 2.8,
        cameraAzimuthRad: 1.05,
        cameraTargetY: 0.42,
        cameraDistance: 3.1,
      };
    case 'plank':
      return {
        poseKey: 'plank',
        labelSo: 'Plank',
        labelEn: 'Plank',
        muscles: ['core', 'shoulders'],
        cycleSeconds: 3.6,
        cameraAzimuthRad: 1.15,
        cameraTargetY: 0.4,
        cameraDistance: 3.0,
      };
    case 'lunge':
      return {
        poseKey: 'lunge',
        labelSo: 'Lunge',
        labelEn: 'Lunge',
        muscles: ['quads', 'glutes', 'legs'],
        cycleSeconds: 3.4,
        cameraAzimuthRad: 1.0,
        cameraTargetY: 0.88,
        cameraDistance: 3.3,
      };
    case 'bridge':
      return {
        poseKey: 'bridge',
        labelSo: 'Glute Bridge',
        labelEn: 'Glute Bridge',
        muscles: ['glutes', 'core', 'legs'],
        cycleSeconds: 3.0,
        cameraAzimuthRad: 1.15,
        cameraTargetY: 0.35,
        cameraDistance: 3.0,
      };
    case 'shoulderpress':
      return {
        poseKey: 'shoulderpress',
        labelSo: 'Shoulder Press',
        labelEn: 'Shoulder Press',
        muscles: ['shoulders', 'arms'],
        cycleSeconds: 2.8,
        cameraAzimuthRad: 0.45,
        cameraTargetY: 1.15,
        cameraDistance: 3.4,
      };
    case 'row':
      return {
        poseKey: 'row',
        labelSo: 'Row (Dhabar)',
        labelEn: 'Bent-Over Row',
        muscles: ['back', 'arms'],
        cycleSeconds: 2.8,
        cameraAzimuthRad: 1.05,
        cameraTargetY: 0.9,
        cameraDistance: 3.2,
      };
    case 'curl':
      return {
        poseKey: 'curl',
        labelSo: 'Bicep Curl',
        labelEn: 'Bicep Curl',
        muscles: ['arms'],
        cycleSeconds: 2.6,
        cameraAzimuthRad: 0.5,
        cameraTargetY: 1.0,
        cameraDistance: 3.2,
      };
    case 'lateral':
      return {
        poseKey: 'lateral',
        labelSo: 'Lateral Raise',
        labelEn: 'Lateral Raise',
        muscles: ['shoulders'],
        cycleSeconds: 2.8,
        cameraAzimuthRad: 0.35,
        cameraTargetY: 1.05,
        cameraDistance: 3.3,
      };
    case 'pulldown':
      return {
        poseKey: 'pulldown',
        labelSo: 'Pulldown',
        labelEn: 'Lat Pulldown',
        muscles: ['back', 'arms'],
        cycleSeconds: 2.8,
        cameraAzimuthRad: 0.4,
        cameraTargetY: 1.12,
        cameraDistance: 3.4,
      };
    case 'chestpress':
      return {
        poseKey: 'chestpress',
        labelSo: 'Chest Press',
        labelEn: 'Chest Press',
        muscles: ['chest', 'arms', 'shoulders'],
        cycleSeconds: 2.8,
        cameraAzimuthRad: 0.95,
        cameraTargetY: 0.48,
        cameraDistance: 3.0,
      };
    case 'dip':
      return {
        poseKey: 'dip',
        labelSo: 'Dips',
        labelEn: 'Tricep Dips',
        muscles: ['arms', 'chest', 'shoulders'],
        cycleSeconds: 2.6,
        cameraAzimuthRad: 1.05,
        cameraTargetY: 0.72,
        cameraDistance: 3.1,
      };
    case 'hinge':
      return {
        poseKey: 'hinge',
        labelSo: 'Hip Hinge',
        labelEn: 'Hip Hinge / RDL',
        muscles: ['glutes', 'back', 'legs'],
        cycleSeconds: 3.2,
        cameraAzimuthRad: 1.15,
        cameraTargetY: 0.88,
        cameraDistance: 3.3,
      };
    case 'calfraise':
      return {
        poseKey: 'calfraise',
        labelSo: 'Calf Raise',
        labelEn: 'Calf Raise',
        muscles: ['calves', 'legs'],
        cycleSeconds: 2.4,
        cameraAzimuthRad: 0.85,
        cameraTargetY: 0.82,
        cameraDistance: 3.2,
      };
    case 'birddog':
      return {
        poseKey: 'birddog',
        labelSo: 'Bird Dog',
        labelEn: 'Bird Dog',
        muscles: ['core', 'back', 'glutes'],
        cycleSeconds: 3.6,
        cameraAzimuthRad: 1.05,
        cameraTargetY: 0.45,
        cameraDistance: 3.1,
      };
    case 'deadbug':
      return {
        poseKey: 'deadbug',
        labelSo: 'Dead Bug',
        labelEn: 'Dead Bug',
        muscles: ['core'],
        cycleSeconds: 3.4,
        cameraAzimuthRad: 1.1,
        cameraTargetY: 0.35,
        cameraDistance: 3.0,
      };
    case 'sidelying':
      return {
        poseKey: 'sidelying',
        labelSo: 'Side Leg Lift',
        labelEn: 'Side Leg Lift',
        muscles: ['glutes', 'legs'],
        cycleSeconds: 2.8,
        cameraAzimuthRad: 0.35,
        cameraTargetY: 0.38,
        cameraDistance: 3.0,
      };
    case 'catcow':
      return {
        poseKey: 'catcow',
        labelSo: 'Cat-Cow',
        labelEn: 'Cat-Cow Stretch',
        muscles: ['back', 'core'],
        cycleSeconds: 3.8,
        cameraAzimuthRad: 1.15,
        cameraTargetY: 0.45,
        cameraDistance: 3.0,
      };
    case 'twist':
      return {
        poseKey: 'twist',
        labelSo: 'Torso Twist',
        labelEn: 'Torso Twist',
        muscles: ['core', 'back'],
        cycleSeconds: 3.2,
        cameraAzimuthRad: 0.45,
        cameraTargetY: 0.98,
        cameraDistance: 3.2,
      };
    case 'walk':
      return {
        poseKey: 'walk',
        labelSo: 'Socod / March',
        labelEn: 'Brisk Walk',
        muscles: ['quads', 'calves', 'legs'],
        cycleSeconds: 1.8,
        cameraAzimuthRad: 0.95,
        cameraTargetY: 0.92,
        cameraDistance: 3.3,
      };
    case 'bike':
      return {
        poseKey: 'bike',
        labelSo: 'Bicycle Core',
        labelEn: 'Bicycle Motion',
        muscles: ['core', 'quads', 'legs'],
        cycleSeconds: 2.0,
        cameraAzimuthRad: 1.05,
        cameraTargetY: 0.4,
        cameraDistance: 3.1,
      };
    case 'breathing':
      return {
        poseKey: 'breathing',
        labelSo: 'Neefsasho',
        labelEn: 'Deep Breathing',
        muscles: ['core', 'chest'],
        cycleSeconds: 4.4,
        cameraAzimuthRad: 0.3,
        cameraTargetY: 1.05,
        cameraDistance: 3.1,
      };
    case 'stretch':
      return {
        poseKey: 'stretch',
        labelSo: 'Kala-fidin',
        labelEn: 'Full Stretch',
        muscles: ['back', 'shoulders', 'core'],
        cycleSeconds: 4.0,
        cameraAzimuthRad: 0.3,
        cameraTargetY: 1.05,
        cameraDistance: 3.4,
      };
    case 'legpress':
      return {
        poseKey: 'legpress',
        labelSo: 'Leg Press',
        labelEn: 'Leg Press',
        muscles: ['quads', 'glutes', 'legs'],
        cycleSeconds: 3.0,
        cameraAzimuthRad: 1.05,
        cameraTargetY: 0.72,
        cameraDistance: 3.2,
      };
    case 'benchpress':
      return { poseKey: 'benchpress', labelSo: 'Bench Press', labelEn: 'Bench Press', muscles: ['chest', 'shoulders', 'arms'], cycleSeconds: 2.8, cameraAzimuthRad: 0.95, cameraTargetY: 0.48, cameraDistance: 3.0 };
    case 'inclinepress':
      return { poseKey: 'inclinepress', labelSo: 'Incline Press', labelEn: 'Incline Press', muscles: ['chest', 'shoulders', 'arms'], cycleSeconds: 2.8, cameraAzimuthRad: 0.85, cameraTargetY: 0.62, cameraDistance: 3.1 };
    case 'pullup':
      return { poseKey: 'pullup', labelSo: 'Pull-up', labelEn: 'Pull-up', muscles: ['back', 'arms', 'core'], cycleSeconds: 3.0, cameraAzimuthRad: 0.45, cameraTargetY: 1.15, cameraDistance: 3.4 };
    case 'tricepextension':
      return { poseKey: 'tricepextension', labelSo: 'Tricep Extension', labelEn: 'Tricep Extension', muscles: ['arms'], cycleSeconds: 2.6, cameraAzimuthRad: 0.85, cameraTargetY: 1.12, cameraDistance: 3.2 };
    case 'singlerow':
      return { poseKey: 'singlerow', labelSo: 'Single Arm Row', labelEn: 'Single Arm Row', muscles: ['back', 'arms', 'core'], cycleSeconds: 2.8, cameraAzimuthRad: 1.1, cameraTargetY: 0.88, cameraDistance: 3.2 };
    case 'chestfly':
      return { poseKey: 'chestfly', labelSo: 'Chest Fly', labelEn: 'Chest Fly', muscles: ['chest', 'shoulders'], cycleSeconds: 3.0, cameraAzimuthRad: 0.55, cameraTargetY: 0.65, cameraDistance: 3.1 };
    case 'frontraise':
      return { poseKey: 'frontraise', labelSo: 'Front Raise', labelEn: 'Front Raise', muscles: ['shoulders'], cycleSeconds: 2.8, cameraAzimuthRad: 0.9, cameraTargetY: 1.05, cameraDistance: 3.3 };
    case 'gobletsquat':
      return { poseKey: 'gobletsquat', labelSo: 'Goblet Squat', labelEn: 'Goblet Squat', muscles: ['quads', 'glutes', 'core', 'legs'], cycleSeconds: 3.0, cameraAzimuthRad: 0.95, cameraTargetY: 0.85, cameraDistance: 3.3 };
    case 'hipthrust':
      return { poseKey: 'hipthrust', labelSo: 'Hip Thrust', labelEn: 'Hip Thrust', muscles: ['glutes', 'legs', 'core'], cycleSeconds: 2.8, cameraAzimuthRad: 1.15, cameraTargetY: 0.42, cameraDistance: 3.1 };
    case 'legcurl':
      return { poseKey: 'legcurl', labelSo: 'Leg Curl', labelEn: 'Leg Curl', muscles: ['legs', 'glutes'], cycleSeconds: 2.8, cameraAzimuthRad: 1.15, cameraTargetY: 0.68, cameraDistance: 3.2 };
    case 'legextension':
      return { poseKey: 'legextension', labelSo: 'Leg Extension', labelEn: 'Leg Extension', muscles: ['quads', 'legs'], cycleSeconds: 2.8, cameraAzimuthRad: 1.05, cameraTargetY: 0.72, cameraDistance: 3.2 };
    case 'hipabduction':
      return { poseKey: 'hipabduction', labelSo: 'Hip Abduction', labelEn: 'Hip Abduction', muscles: ['glutes', 'legs'], cycleSeconds: 2.8, cameraAzimuthRad: 0.35, cameraTargetY: 0.88, cameraDistance: 3.3 };
    case 'hipadduction':
      return { poseKey: 'hipadduction', labelSo: 'Hip Adduction', labelEn: 'Hip Adduction', muscles: ['legs', 'glutes'], cycleSeconds: 2.8, cameraAzimuthRad: 0.35, cameraTargetY: 0.88, cameraDistance: 3.3 };
    case 'stepup':
      return { poseKey: 'stepup', labelSo: 'Step-up', labelEn: 'Step-up', muscles: ['quads', 'glutes', 'legs'], cycleSeconds: 2.8, cameraAzimuthRad: 1.0, cameraTargetY: 0.92, cameraDistance: 3.3 };
    case 'splitsquat':
      return { poseKey: 'splitsquat', labelSo: 'Split Squat', labelEn: 'Split Squat', muscles: ['quads', 'glutes', 'core', 'legs'], cycleSeconds: 3.0, cameraAzimuthRad: 1.05, cameraTargetY: 0.84, cameraDistance: 3.3 };
    case 'singlebridge':
      return { poseKey: 'singlebridge', labelSo: 'Single Leg Bridge', labelEn: 'Single Leg Glute Bridge', muscles: ['glutes', 'core', 'legs'], cycleSeconds: 3.0, cameraAzimuthRad: 1.15, cameraTargetY: 0.38, cameraDistance: 3.1 };
    case 'singlerdl':
      return { poseKey: 'singlerdl', labelSo: 'Single Leg RDL', labelEn: 'Single Leg RDL', muscles: ['glutes', 'legs', 'core', 'back'], cycleSeconds: 3.4, cameraAzimuthRad: 1.15, cameraTargetY: 0.86, cameraDistance: 3.3 };
    case 'sideplank':
      return { poseKey: 'sideplank', labelSo: 'Side Plank', labelEn: 'Side Plank', muscles: ['core', 'shoulders'], cycleSeconds: 3.6, cameraAzimuthRad: 0.4, cameraTargetY: 0.42, cameraDistance: 3.0 };
    case 'legraise':
      return { poseKey: 'legraise', labelSo: 'Lying Leg Raise', labelEn: 'Lying Leg Raise', muscles: ['core'], cycleSeconds: 3.0, cameraAzimuthRad: 1.15, cameraTargetY: 0.42, cameraDistance: 3.1 };
    case 'heeltouches':
      return { poseKey: 'heeltouches', labelSo: 'Heel Touches', labelEn: 'Heel Touches', muscles: ['core'], cycleSeconds: 2.4, cameraAzimuthRad: 0.65, cameraTargetY: 0.35, cameraDistance: 3.0 };
    case 'cablecrunch':
      return { poseKey: 'cablecrunch', labelSo: 'Cable Crunch', labelEn: 'Cable Crunch', muscles: ['core'], cycleSeconds: 2.8, cameraAzimuthRad: 1.0, cameraTargetY: 0.62, cameraDistance: 3.1 };
    case 'jumpingjacks':
      return { poseKey: 'jumpingjacks', labelSo: 'Jumping Jacks', labelEn: 'Jumping Jacks', muscles: ['legs', 'shoulders', 'core'], cycleSeconds: 1.3, cameraAzimuthRad: 0.25, cameraTargetY: 1.0, cameraDistance: 3.45 };
    case 'highknees':
      return { poseKey: 'highknees', labelSo: 'High Knees', labelEn: 'High Knees', muscles: ['core', 'quads', 'legs'], cycleSeconds: 1.1, cameraAzimuthRad: 0.95, cameraTargetY: 0.92, cameraDistance: 3.3 };
    case 'mountainclimbers':
      return { poseKey: 'mountainclimbers', labelSo: 'Mountain Climbers', labelEn: 'Mountain Climbers', muscles: ['core', 'shoulders', 'legs'], cycleSeconds: 1.2, cameraAzimuthRad: 1.15, cameraTargetY: 0.42, cameraDistance: 3.1 };
    case 'jumprope':
      return { poseKey: 'jumprope', labelSo: 'Jump Rope', labelEn: 'Jump Rope', muscles: ['calves', 'legs', 'shoulders'], cycleSeconds: 0.95, cameraAzimuthRad: 0.45, cameraTargetY: 0.95, cameraDistance: 3.3 };
    case 'burpee':
      return { poseKey: 'burpee', labelSo: 'Burpee', labelEn: 'Burpee', muscles: ['legs', 'chest', 'core', 'shoulders'], cycleSeconds: 2.8, cameraAzimuthRad: 1.05, cameraTargetY: 0.78, cameraDistance: 3.4 };
    case 'stairclimbing':
      return { poseKey: 'stairclimbing', labelSo: 'Stair Climbing', labelEn: 'Stair Climbing', muscles: ['quads', 'glutes', 'calves', 'legs'], cycleSeconds: 1.6, cameraAzimuthRad: 1.0, cameraTargetY: 0.92, cameraDistance: 3.3 };
    case 'jogging':
      return { poseKey: 'jogging', labelSo: 'Jogging in Place', labelEn: 'Jogging in Place', muscles: ['legs', 'calves'], cycleSeconds: 1.2, cameraAzimuthRad: 0.95, cameraTargetY: 0.92, cameraDistance: 3.3 };
    case 'hamstringstretch':
      return { poseKey: 'hamstringstretch', labelSo: 'Hamstring Stretch', labelEn: 'Hamstring Stretch', muscles: ['legs', 'back', 'glutes'], cycleSeconds: 3.8, cameraAzimuthRad: 1.15, cameraTargetY: 0.82, cameraDistance: 3.25 };
    case 'sprint':
      return { poseKey: 'sprint', labelSo: 'Sprint', labelEn: 'Sprint', muscles: ['quads', 'glutes', 'calves', 'legs'], cycleSeconds: 0.9, cameraAzimuthRad: 1.1, cameraTargetY: 0.92, cameraDistance: 3.3 };
    case 'agility':
      return { poseKey: 'agility', labelSo: 'Agility Cone Drill', labelEn: 'Agility Cone Drill', muscles: ['legs', 'core', 'calves'], cycleSeconds: 1.6, cameraAzimuthRad: 0.45, cameraTargetY: 0.88, cameraDistance: 3.4 };
    case 'lateralshuffle':
      return { poseKey: 'lateralshuffle', labelSo: 'Lateral Shuffle', labelEn: 'Lateral Shuffle', muscles: ['quads', 'glutes', 'legs'], cycleSeconds: 1.6, cameraAzimuthRad: 0.25, cameraTargetY: 0.85, cameraDistance: 3.5 };
    case 'squatjump':
      return { poseKey: 'squatjump', labelSo: 'Squat Jump', labelEn: 'Squat Jump', muscles: ['quads', 'glutes', 'calves', 'legs'], cycleSeconds: 2.0, cameraAzimuthRad: 0.95, cameraTargetY: 0.92, cameraDistance: 3.5 };
    case 'singleleghop':
      return { poseKey: 'singleleghop', labelSo: 'Single Leg Hop', labelEn: 'Single Leg Hop', muscles: ['calves', 'quads', 'glutes', 'legs'], cycleSeconds: 1.2, cameraAzimuthRad: 0.85, cameraTargetY: 0.9, cameraDistance: 3.35 };
    case 'shuttlerun':
      return { poseKey: 'shuttlerun', labelSo: 'Shuttle Run', labelEn: 'Shuttle Run', muscles: ['legs', 'calves', 'core'], cycleSeconds: 1.8, cameraAzimuthRad: 0.55, cameraTargetY: 0.9, cameraDistance: 3.5 };
    case 'singlelegbalance':
      return { poseKey: 'singlelegbalance', labelSo: 'Single Leg Balance', labelEn: 'Single Leg Balance', muscles: ['core', 'glutes', 'calves', 'legs'], cycleSeconds: 3.4, cameraAzimuthRad: 0.45, cameraTargetY: 0.92, cameraDistance: 3.25 };
    case 'squat':
    default:
      return {
        poseKey: 'squat',
        labelSo: 'Squat',
        labelEn: 'Bodyweight Squat',
        muscles: ['quads', 'glutes', 'legs'],
        cycleSeconds: 3.0,
        cameraAzimuthRad: 0.95,
        cameraTargetY: 0.85,
        cameraDistance: 3.35,
      };
  }
}

export const QUICK_SHOWCASE_POSES: ExercisePresetMeta[] = [
  getPresetMetaForPose('squat'),
  getPresetMetaForPose('pushup'),
  getPresetMetaForPose('lunge'),
  getPresetMetaForPose('plank'),
  getPresetMetaForPose('bridge'),
  getPresetMetaForPose('shoulderpress'),
];

/**
 * Computes continuous 60fps anatomical joint angles for any ExercisePoseKey.
 * Phase `t` is normalized in [0, 1).
 */
export function evaluateExercisePose(poseKey: string, t: number): RigPose {
  const p = createNeutralPose();
  const k = String(poseKey || 'squat').toLowerCase();
  const w = smoothWave(t); // 0 -> 1 -> 0
  const s = signedWave(t); // -1 -> 1 -> -1

  switch (k) {
    case 'squat': {
      // Smooth athletic bodyweight squat: hips push back, knees bend ~90 deg, arms counter-balance forward
      p.pelvisY = DEFAULT_HIP_HEIGHT - w * 0.38;
      p.pelvisZ = -w * 0.14;
      p.spineRotX = w * 0.34;
      p.chestRotX = w * 0.08;
      p.neckRotX = -w * 0.32;
      p.hipLX = -w * 1.48;
      p.hipRX = -w * 1.48;
      p.hipLZ = 0.09 + w * 0.06;
      p.hipRZ = -0.09 - w * 0.06;
      p.kneeLX = 0.04 + w * 1.56;
      p.kneeRX = 0.04 + w * 1.56;
      p.ankleLX = -w * 0.12;
      p.ankleRX = -w * 0.12;
      // Arms raise smoothly out straight forward for balance
      p.shoulderLX = -0.1 - w * 1.42;
      p.shoulderRX = -0.1 - w * 1.42;
      p.shoulderLZ = 0.12;
      p.shoulderRZ = -0.12;
      p.elbowLX = -0.12;
      p.elbowRX = -0.12;
      p.chestScale = 1 + (1 - w) * 0.025;
      p.effort = w;
      return p;
    }

    case 'lunge': {
      // Alternating reverse/split lunge with straight upright torso
      const side = Math.sin(t * Math.PI * 2);
      const depth = Math.abs(side);
      const frontIsLeft = side >= 0;
      p.pelvisY = DEFAULT_HIP_HEIGHT - depth * 0.28;
      p.spineRotX = depth * 0.1;
      p.neckRotX = -depth * 0.08;
      if (frontIsLeft) {
        p.hipLX = -depth * 1.15;
        p.kneeLX = depth * 1.25;
        p.hipRX = depth * 0.72;
        p.kneeRX = depth * 1.32;
      } else {
        p.hipRX = -depth * 1.15;
        p.kneeRX = depth * 1.25;
        p.hipLX = depth * 0.72;
        p.kneeLX = depth * 1.32;
      }
      p.shoulderLX = -depth * 0.7;
      p.shoulderRX = -depth * 0.7;
      p.elbowLX = -0.55 - depth * 0.45;
      p.elbowRX = -0.55 - depth * 0.45;
      p.effort = depth;
      return p;
    }

    case 'pushup': {
      // Strict plank body lowering smoothly toward mat and pressing back up
      p.showMat = true;
      p.pelvisY = 0.56 - w * 0.26;
      p.pelvisZ = 0.08;
      p.pelvisRotX = Math.PI * 0.42; // body nearly horizontal facing floor
      p.spineRotX = 0.02;
      p.neckRotX = -0.62;
      p.hipLX = -0.04;
      p.hipRX = -0.04;
      p.kneeLX = 0.05;
      p.kneeRX = 0.05;
      p.ankleLX = -0.4;
      p.ankleRX = -0.4;
      // Arms bend outward slightly at bottom
      p.shoulderLX = -1.25 - w * 0.35;
      p.shoulderRX = -1.25 - w * 0.35;
      p.shoulderLZ = 0.24 + w * 0.42;
      p.shoulderRZ = -0.24 - w * 0.42;
      p.elbowLX = -0.18 - w * 1.45;
      p.elbowRX = -0.18 - w * 1.45;
      p.effort = w;
      return p;
    }

    case 'plank': {
      // Solid forearm plank with subtle breathing & micro-core engagement
      p.showMat = true;
      p.pelvisY = 0.42 + w * 0.015;
      p.pelvisZ = 0.06;
      p.pelvisRotX = Math.PI * 0.46;
      p.neckRotX = -0.7;
      p.shoulderLX = -1.45;
      p.shoulderRX = -1.45;
      p.shoulderLZ = 0.14;
      p.shoulderRZ = -0.14;
      p.elbowLX = -1.5;
      p.elbowRX = -1.5;
      p.ankleLX = -0.35;
      p.ankleRX = -0.35;
      p.chestScale = 1 + w * 0.035;
      p.effort = 0.45 + w * 0.55;
      return p;
    }

    case 'bridge': {
      // Lying on back, knees bent, lifting hips cleanly into glute bridge
      p.showMat = true;
      p.pelvisY = 0.16 + w * 0.26;
      p.pelvisZ = -0.05;
      p.pelvisRotX = -Math.PI * 0.48 + w * 0.32;
      p.spineRotX = w * 0.14;
      p.neckRotX = 0.35;
      p.hipLX = -1.1 - w * 0.18;
      p.hipRX = -1.1 - w * 0.18;
      p.kneeLX = 1.65 - w * 0.1;
      p.kneeRX = 1.65 - w * 0.1;
      p.shoulderLX = 0.12;
      p.shoulderRX = 0.12;
      p.shoulderLZ = 0.28;
      p.shoulderRZ = -0.28;
      p.elbowLX = -0.1;
      p.elbowRX = -0.1;
      p.effort = w;
      return p;
    }

    case 'shoulderpress': {
      // Standing overhead dumbbell press
      p.showDumbbells = true;
      p.pelvisY = DEFAULT_HIP_HEIGHT;
      p.spineRotX = -w * 0.04;
      p.shoulderLX = -1.55 - w * 1.45;
      p.shoulderRX = -1.55 - w * 1.45;
      p.shoulderLZ = 0.52 - w * 0.28;
      p.shoulderRZ = -0.52 + w * 0.28;
      p.elbowLX = -1.55 + w * 1.42;
      p.elbowRX = -1.55 + w * 1.42;
      p.chestScale = 1 + w * 0.025;
      p.effort = w;
      return p;
    }

    case 'row': {
      // Bent-over dumbbell row pulling elbows back
      p.showDumbbells = true;
      p.pelvisY = DEFAULT_HIP_HEIGHT - 0.14;
      p.spineRotX = 0.72;
      p.neckRotX = -0.45;
      p.hipLX = -0.55;
      p.hipRX = -0.55;
      p.kneeLX = 0.5;
      p.kneeRX = 0.5;
      p.shoulderLX = -0.55 + w * 1.05;
      p.shoulderRX = -0.55 + w * 1.05;
      p.elbowLX = -0.2 - w * 1.35;
      p.elbowRX = -0.2 - w * 1.35;
      p.effort = w;
      return p;
    }

    case 'pulldown': {
      // Smooth lat pulldown overhead pull
      p.pelvisY = DEFAULT_HIP_HEIGHT - 0.08;
      p.kneeLX = 0.25;
      p.kneeRX = 0.25;
      p.hipLX = -0.22;
      p.hipRX = -0.22;
      p.spineRotX = -w * 0.12;
      p.shoulderLX = -2.8 + w * 1.3;
      p.shoulderRX = -2.8 + w * 1.3;
      p.shoulderLZ = 0.35 + w * 0.35;
      p.shoulderRZ = -0.35 - w * 0.35;
      p.elbowLX = -0.2 - w * 1.5;
      p.elbowRX = -0.2 - w * 1.5;
      p.effort = w;
      return p;
    }

    case 'curl': {
      // Alternating or dual smooth bicep curl
      p.showDumbbells = true;
      p.pelvisY = DEFAULT_HIP_HEIGHT;
      p.shoulderLX = -0.06;
      p.shoulderRX = -0.06;
      p.shoulderLZ = 0.18;
      p.shoulderRZ = -0.18;
      p.elbowLX = -0.2 - w * 2.05;
      p.elbowRX = -0.2 - w * 2.05;
      p.effort = w;
      return p;
    }

    case 'lateral': {
      // Lateral dumbbell shoulder raise
      p.showDumbbells = true;
      p.pelvisY = DEFAULT_HIP_HEIGHT;
      p.shoulderLZ = 0.14 + w * 1.38;
      p.shoulderRZ = -0.14 - w * 1.38;
      p.elbowLX = -0.2;
      p.elbowRX = -0.2;
      p.effort = w;
      return p;
    }

    case 'hinge': {
      // Romanian deadlift / hip hinge
      p.showDumbbells = true;
      p.pelvisY = DEFAULT_HIP_HEIGHT - w * 0.12;
      p.pelvisZ = -w * 0.14;
      p.spineRotX = w * 1.08;
      p.neckRotX = -w * 0.65;
      p.hipLX = -w * 0.95;
      p.hipRX = -w * 0.95;
      p.kneeLX = 0.1 + w * 0.25;
      p.kneeRX = 0.1 + w * 0.25;
      p.shoulderLX = -w * 0.95;
      p.shoulderRX = -w * 0.95;
      p.effort = w;
      return p;
    }

    case 'calfraise': {
      p.pelvisY = DEFAULT_HIP_HEIGHT + w * 0.09;
      p.ankleLX = w * 0.45;
      p.ankleRX = w * 0.45;
      p.shoulderLZ = 0.16;
      p.shoulderRZ = -0.16;
      p.elbowLX = -0.2;
      p.elbowRX = -0.2;
      p.effort = w;
      return p;
    }

    case 'chestpress': {
      p.showMat = true;
      p.showDumbbells = true;
      p.pelvisY = 0.18;
      p.pelvisRotX = -Math.PI * 0.48;
      p.hipLX = -1.05;
      p.hipRX = -1.05;
      p.kneeLX = 1.65;
      p.kneeRX = 1.65;
      p.shoulderLX = -1.5 + w * 0.0;
      p.shoulderRX = -1.5;
      p.shoulderLZ = 0.48 - w * 0.34;
      p.shoulderRZ = -0.48 + w * 0.34;
      p.elbowLX = -1.55 + w * 1.45;
      p.elbowRX = -1.55 + w * 1.45;
      p.effort = w;
      return p;
    }

    case 'dip': {
      p.pelvisY = 0.72 - w * 0.24;
      p.spineRotX = 0.16 + w * 0.12;
      p.hipLX = -1.25;
      p.hipRX = -1.25;
      p.kneeLX = 1.25;
      p.kneeRX = 1.25;
      p.shoulderLX = 0.38 + w * 0.45;
      p.shoulderRX = 0.38 + w * 0.45;
      p.elbowLX = -0.2 - w * 1.35;
      p.elbowRX = -0.2 - w * 1.35;
      p.effort = w;
      return p;
    }

    case 'birddog': {
      p.showMat = true;
      const rightSide = s >= 0;
      const ext = Math.abs(s);
      p.pelvisY = 0.56;
      p.pelvisRotX = Math.PI * 0.46;
      p.neckRotX = -0.6;
      p.shoulderLX = rightSide ? -1.5 - ext * 1.4 : -1.5;
      p.shoulderRX = !rightSide ? -1.5 - ext * 1.4 : -1.5;
      p.hipLX = !rightSide ? ext * 1.25 : -1.52;
      p.kneeLX = !rightSide ? (1 - ext) * 1.55 : 1.55;
      p.hipRX = rightSide ? ext * 1.25 : -1.52;
      p.kneeRX = rightSide ? (1 - ext) * 1.55 : 1.55;
      p.effort = ext;
      return p;
    }

    case 'deadbug': {
      p.showMat = true;
      const ext = Math.abs(s);
      const leftExtend = s >= 0;
      p.pelvisY = 0.16;
      p.pelvisRotX = -Math.PI * 0.48;
      p.neckRotX = 0.35;
      p.shoulderLX = leftExtend ? -1.5 - ext * 1.2 : -1.55;
      p.shoulderRX = !leftExtend ? -1.5 - ext * 1.2 : -1.55;
      p.hipLX = !leftExtend ? -1.4 + ext * 1.15 : -1.48;
      p.kneeLX = !leftExtend ? 1.5 - ext * 1.25 : 1.55;
      p.hipRX = leftExtend ? -1.4 + ext * 1.15 : -1.48;
      p.kneeRX = leftExtend ? 1.5 - ext * 1.25 : 1.55;
      p.effort = ext;
      return p;
    }

    case 'sidelying': {
      p.showMat = true;
      p.pelvisY = 0.22;
      p.pelvisRotZ = Math.PI * 0.48;
      p.shoulderRZ = -0.35;
      p.hipLZ = 0.05 + w * 0.85;
      p.kneeLX = 0.04;
      p.kneeRX = 0.04;
      p.effort = w;
      return p;
    }

    case 'catcow': {
      p.showMat = true;
      p.pelvisY = 0.56;
      p.pelvisRotX = Math.PI * 0.45 + s * 0.14;
      p.spineRotX = -s * 0.42;
      p.neckRotX = -0.5 + s * 0.35;
      p.shoulderLX = -1.55;
      p.shoulderRX = -1.55;
      p.hipLX = -1.5;
      p.hipRX = -1.5;
      p.kneeLX = 1.55;
      p.kneeRX = 1.55;
      p.effort = Math.abs(s);
      return p;
    }

    case 'twist': {
      p.pelvisY = DEFAULT_HIP_HEIGHT;
      p.spineRotY = s * 0.65;
      p.chestRotY = s * 0.25;
      p.neckRotY = s * 0.35;
      p.shoulderLX = -1.25;
      p.shoulderRX = -1.25;
      p.shoulderLZ = 0.32;
      p.shoulderRZ = -0.32;
      p.elbowLX = -1.35;
      p.elbowRX = -1.35;
      p.effort = Math.abs(s);
      return p;
    }

    case 'walk': {
      p.pelvisY = DEFAULT_HIP_HEIGHT - 0.02 + Math.abs(s) * 0.035;
      p.hipLX = s * 0.52;
      p.kneeLX = Math.max(0.05, -s * 0.55 + 0.22);
      p.hipRX = -s * 0.52;
      p.kneeRX = Math.max(0.05, s * 0.55 + 0.22);
      p.shoulderLX = -s * 0.48;
      p.shoulderRX = s * 0.48;
      p.elbowLX = -0.65;
      p.elbowRX = -0.65;
      p.effort = 0.4 + Math.abs(s) * 0.4;
      return p;
    }

    case 'bike': {
      p.showMat = true;
      p.pelvisY = 0.16;
      p.pelvisRotX = -Math.PI * 0.46;
      p.spineRotY = s * 0.42;
      p.neckRotX = 0.48;
      p.hipLX = -1.1 + s * 0.55;
      p.kneeLX = 0.8 + Math.max(0, s) * 0.8;
      p.hipRX = -1.1 - s * 0.55;
      p.kneeRX = 0.8 + Math.max(0, -s) * 0.8;
      p.shoulderLX = -1.1;
      p.shoulderRX = -1.1;
      p.elbowLX = -2.0;
      p.elbowRX = -2.0;
      p.effort = 0.5 + Math.abs(s) * 0.5;
      return p;
    }

    case 'legpress': {
      p.showMat = true;
      p.pelvisY = 0.28;
      p.pelvisRotX = -Math.PI * 0.42;
      p.spineRotX = 0.35;
      p.hipLX = -1.55 + w * 0.45;
      p.hipRX = -1.55 + w * 0.45;
      p.kneeLX = 1.65 - w * 1.45;
      p.kneeRX = 1.65 - w * 1.45;
      p.effort = 1 - w;
      return p;
    }

    case 'breathing': {
      p.pelvisY = DEFAULT_HIP_HEIGHT + w * 0.01;
      p.chestScale = 1 + w * 0.065;
      p.shoulderLZ = 0.22 + w * 0.25;
      p.shoulderRZ = -0.22 - w * 0.25;
      p.shoulderLX = -w * 0.22;
      p.shoulderRX = -w * 0.22;
      p.effort = w;
      return p;
    }

    case 'benchpress':
      p.showMat = true;
      p.showDumbbells = true;
      p.pelvisY = 0.2;
      p.pelvisRotX = -Math.PI * 0.48;
      p.hipLX = -1.0; p.hipRX = -1.0; p.kneeLX = 1.65; p.kneeRX = 1.65;
      p.shoulderLX = -1.52; p.shoulderRX = -1.52;
      p.shoulderLZ = 0.55 - w * 0.36; p.shoulderRZ = -0.55 + w * 0.36;
      p.elbowLX = -1.6 + w * 1.5; p.elbowRX = -1.6 + w * 1.5;
      p.effort = w; return p;

    case 'inclinepress':
      p.showMat = true;
      p.showDumbbells = true;
      p.pelvisY = 0.34;
      p.pelvisRotX = -Math.PI * 0.32;
      p.hipLX = -0.9; p.hipRX = -0.9; p.kneeLX = 1.25; p.kneeRX = 1.25;
      p.shoulderLX = -1.85; p.shoulderRX = -1.85;
      p.shoulderLZ = 0.5 - w * 0.32; p.shoulderRZ = -0.5 + w * 0.32;
      p.elbowLX = -1.55 + w * 1.45; p.elbowRX = -1.55 + w * 1.45;
      p.effort = w; return p;

    case 'pullup':
      p.pelvisY = DEFAULT_HIP_HEIGHT + w * 0.28;
      p.kneeLX = 0.55; p.kneeRX = 0.55; p.hipLX = -0.18; p.hipRX = -0.18;
      p.shoulderLX = -2.9 + w * 1.25; p.shoulderRX = -2.9 + w * 1.25;
      p.shoulderLZ = 0.48 + w * 0.26; p.shoulderRZ = -0.48 - w * 0.26;
      p.elbowLX = -0.15 - w * 1.6; p.elbowRX = -0.15 - w * 1.6;
      p.effort = w; return p;

    case 'tricepextension':
      p.showDumbbells = true;
      p.pelvisY = DEFAULT_HIP_HEIGHT;
      p.shoulderLX = -2.9; p.shoulderRX = -2.9;
      p.shoulderLZ = 0.16; p.shoulderRZ = -0.16;
      p.elbowLX = -1.8 + w * 1.65; p.elbowRX = -1.8 + w * 1.65;
      p.effort = w; return p;

    case 'singlerow':
      p.showDumbbells = true;
      p.pelvisY = DEFAULT_HIP_HEIGHT - 0.16;
      p.spineRotX = 0.72; p.neckRotX = -0.48;
      p.hipLX = -0.55; p.hipRX = -0.55; p.kneeLX = 0.5; p.kneeRX = 0.5;
      p.shoulderLX = -0.65; p.elbowLX = -0.2;
      p.shoulderRX = -0.55 + w * 1.15; p.elbowRX = -0.2 - w * 1.4;
      p.effort = w; return p;

    case 'chestfly':
      p.showMat = true;
      p.showDumbbells = true;
      p.pelvisY = 0.2; p.pelvisRotX = -Math.PI * 0.48;
      p.hipLX = -1.05; p.hipRX = -1.05; p.kneeLX = 1.65; p.kneeRX = 1.65;
      p.shoulderLX = -1.48; p.shoulderRX = -1.48;
      p.shoulderLZ = 1.35 - w * 1.15; p.shoulderRZ = -1.35 + w * 1.15;
      p.elbowLX = -0.35; p.elbowRX = -0.35;
      p.effort = w; return p;

    case 'frontraise':
      p.showDumbbells = true;
      p.pelvisY = DEFAULT_HIP_HEIGHT;
      p.shoulderLX = -0.1 - w * 1.45; p.shoulderRX = -0.1 - w * 1.45;
      p.elbowLX = -0.15; p.elbowRX = -0.15;
      p.effort = w; return p;

    case 'gobletsquat':
      p.showDumbbells = true;
      p.pelvisY = DEFAULT_HIP_HEIGHT - w * 0.39;
      p.pelvisZ = -w * 0.14; p.spineRotX = w * 0.3; p.neckRotX = -w * 0.28;
      p.hipLX = -w * 1.5; p.hipRX = -w * 1.5; p.hipLZ = 0.12; p.hipRZ = -0.12;
      p.kneeLX = 0.04 + w * 1.58; p.kneeRX = 0.04 + w * 1.58;
      p.shoulderLX = -0.95; p.shoulderRX = -0.95;
      p.elbowLX = -1.35; p.elbowRX = -1.35;
      p.effort = w; return p;

    case 'hipthrust':
      p.showMat = true;
      p.pelvisY = 0.22 + w * 0.3;
      p.pelvisRotX = -Math.PI * 0.42 + w * 0.38;
      p.spineRotX = w * 0.12; p.neckRotX = 0.38;
      p.hipLX = -1.15 - w * 0.18; p.hipRX = -1.15 - w * 0.18;
      p.kneeLX = 1.65; p.kneeRX = 1.65;
      p.shoulderLX = 0.25; p.shoulderRX = 0.25; p.shoulderLZ = 0.35; p.shoulderRZ = -0.35;
      p.effort = w; return p;

    case 'legcurl':
      p.pelvisY = DEFAULT_HIP_HEIGHT - 0.06;
      p.spineRotX = 0.22;
      p.hipLX = -0.15; p.hipRX = -0.15;
      p.kneeLX = 0.1 + w * 1.45; p.kneeRX = 0.06;
      p.effort = w; return p;

    case 'legextension':
      p.showMat = true;
      p.pelvisY = 0.35; p.pelvisRotX = -0.18;
      p.hipLX = -1.45; p.hipRX = -1.45;
      p.kneeLX = 1.5 - w * 1.38; p.kneeRX = 1.5 - w * 1.38;
      p.effort = w; return p;

    case 'hipabduction':
      p.pelvisY = DEFAULT_HIP_HEIGHT;
      p.hipLZ = 0.05 + w * 0.72; p.hipRZ = -0.05;
      p.shoulderLZ = 0.28; p.shoulderRZ = -0.28;
      p.effort = w; return p;

    case 'hipadduction':
      p.pelvisY = DEFAULT_HIP_HEIGHT;
      p.hipLZ = 0.52 - w * 0.48; p.hipRZ = -0.05;
      p.shoulderLZ = 0.28; p.shoulderRZ = -0.28;
      p.effort = w; return p;

    case 'stepup': {
      const up = w;
      p.pelvisY = DEFAULT_HIP_HEIGHT + up * 0.22;
      p.hipLX = -0.95 * (1 - up) - 0.1 * up;
      p.kneeLX = 1.05 * (1 - up) + 0.06 * up;
      p.hipRX = 0.18 * (1 - up) - 0.55 * up;
      p.kneeRX = 0.1 + 0.65 * up;
      p.shoulderLX = -0.35 + up * 0.2; p.shoulderRX = -0.1 - up * 0.4;
      p.elbowLX = -0.7; p.elbowRX = -0.7;
      p.effort = up; return p;
    }

    case 'splitsquat':
      p.pelvisY = DEFAULT_HIP_HEIGHT - 0.12 - w * 0.26;
      p.hipLX = -0.65 - w * 0.55; p.kneeLX = 0.65 + w * 0.65;
      p.hipRX = 0.55 + w * 0.2; p.kneeRX = 0.65 + w * 0.75;
      p.spineRotX = 0.08;
      p.shoulderLX = -0.35; p.shoulderRX = -0.35; p.elbowLX = -0.8; p.elbowRX = -0.8;
      p.effort = w; return p;

    case 'singlebridge':
      p.showMat = true;
      p.pelvisY = 0.16 + w * 0.27;
      p.pelvisRotX = -Math.PI * 0.48 + w * 0.32;
      p.hipLX = -1.15; p.kneeLX = 1.65;
      p.hipRX = -1.55; p.kneeRX = 0.12;
      p.shoulderLZ = 0.28; p.shoulderRZ = -0.28;
      p.effort = w; return p;

    case 'singlerdl':
      p.showDumbbells = true;
      p.pelvisY = DEFAULT_HIP_HEIGHT - w * 0.08;
      p.spineRotX = w * 1.1; p.neckRotX = -w * 0.62;
      p.hipLX = -w * 0.95; p.kneeLX = 0.14;
      p.hipRX = w * 1.05; p.kneeRX = 0.08;
      p.shoulderLX = -w * 0.95; p.shoulderRX = -w * 0.95;
      p.effort = w; return p;

    case 'sideplank':
      p.showMat = true;
      p.pelvisY = 0.44 + w * 0.02;
      p.pelvisRotZ = Math.PI * 0.46;
      p.shoulderRZ = -1.35; p.elbowRX = -1.2;
      p.shoulderLZ = 0.35;
      p.chestScale = 1 + w * 0.03;
      p.effort = 0.55 + w * 0.45; return p;

    case 'legraise':
      p.showMat = true;
      p.pelvisY = 0.15; p.pelvisRotX = -Math.PI * 0.48;
      p.hipLX = -0.15 - w * 1.32; p.hipRX = -0.15 - w * 1.32;
      p.kneeLX = 0.06; p.kneeRX = 0.06;
      p.shoulderLZ = 0.25; p.shoulderRZ = -0.25;
      p.effort = w; return p;

    case 'heeltouches':
      p.showMat = true;
      p.pelvisY = 0.16; p.pelvisRotX = -Math.PI * 0.46;
      p.spineRotX = 0.38; p.spineRotZ = s * 0.32;
      p.hipLX = -1.05; p.hipRX = -1.05; p.kneeLX = 1.6; p.kneeRX = 1.6;
      p.shoulderLX = -0.4; p.shoulderRX = -0.4;
      p.effort = Math.abs(s); return p;

    case 'cablecrunch':
      p.showMat = true;
      p.pelvisY = 0.52; p.kneeLX = 1.58; p.kneeRX = 1.58;
      p.hipLX = -0.12 - w * 0.55; p.hipRX = -0.12 - w * 0.55;
      p.spineRotX = 0.1 + w * 0.82; p.neckRotX = 0.2;
      p.shoulderLX = -1.85; p.shoulderRX = -1.85;
      p.elbowLX = -1.5; p.elbowRX = -1.5;
      p.effort = w; return p;

    case 'jumpingjacks':
      p.pelvisY = DEFAULT_HIP_HEIGHT + w * 0.12;
      p.hipLZ = 0.06 + w * 0.44; p.hipRZ = -0.06 - w * 0.44;
      p.shoulderLZ = 0.16 + w * 2.5; p.shoulderRZ = -0.16 - w * 2.5;
      p.elbowLX = -0.18; p.elbowRX = -0.18;
      p.effort = w; return p;

    case 'highknees':
      p.pelvisY = DEFAULT_HIP_HEIGHT + Math.abs(s) * 0.06;
      p.hipLX = -Math.max(0, s) * 1.45; p.kneeLX = Math.max(0, s) * 1.55;
      p.hipRX = -Math.max(0, -s) * 1.45; p.kneeRX = Math.max(0, -s) * 1.55;
      p.shoulderLX = s * 0.72; p.shoulderRX = -s * 0.72;
      p.elbowLX = -1.35; p.elbowRX = -1.35;
      p.effort = 0.45 + Math.abs(s) * 0.55; return p;

    case 'mountainclimbers':
      p.showMat = true;
      p.pelvisY = 0.54; p.pelvisRotX = Math.PI * 0.43; p.neckRotX = -0.6;
      p.shoulderLX = -1.35; p.shoulderRX = -1.35;
      p.hipLX = -Math.max(0, s) * 1.38; p.kneeLX = Math.max(0, s) * 1.5;
      p.hipRX = -Math.max(0, -s) * 1.38; p.kneeRX = Math.max(0, -s) * 1.5;
      p.effort = 0.5 + Math.abs(s) * 0.5; return p;

    case 'jumprope':
      p.pelvisY = DEFAULT_HIP_HEIGHT + w * 0.14;
      p.kneeLX = 0.08 + (1 - w) * 0.15; p.kneeRX = 0.08 + (1 - w) * 0.15;
      p.ankleLX = w * 0.35; p.ankleRX = w * 0.35;
      p.shoulderLZ = 0.25; p.shoulderRZ = -0.25;
      p.elbowLX = -1.1 + s * 0.3; p.elbowRX = -1.1 + s * 0.3;
      p.effort = w; return p;

    case 'burpee':
      if (t < 0.35) {
        const d = t / 0.35;
        p.pelvisY = DEFAULT_HIP_HEIGHT - d * 0.48;
        p.pelvisRotX = d * Math.PI * 0.42;
        p.hipLX = -d * 0.3; p.hipRX = -d * 0.3;
        p.shoulderLX = -d * 1.3; p.shoulderRX = -d * 1.3;
        p.effort = 0.7;
      } else if (t < 0.65) {
        const d = (t - 0.35) / 0.3;
        p.pelvisY = 0.48 + d * 0.48;
        p.pelvisRotX = (1 - d) * Math.PI * 0.42;
        p.shoulderLX = -(1 - d) * 1.3; p.shoulderRX = -(1 - d) * 1.3;
        p.effort = 0.9;
      } else {
        const j = Math.sin(((t - 0.65) / 0.35) * Math.PI);
        p.pelvisY = DEFAULT_HIP_HEIGHT + j * 0.26;
        p.shoulderLX = -j * 2.6; p.shoulderRX = -j * 2.6;
        p.effort = 1.0;
      }
      return p;

    case 'stairclimbing':
      p.pelvisY = DEFAULT_HIP_HEIGHT + Math.abs(s) * 0.08;
      p.spineRotX = 0.14;
      p.hipLX = -Math.max(0, s) * 1.1; p.kneeLX = Math.max(0, s) * 1.25;
      p.hipRX = -Math.max(0, -s) * 1.1; p.kneeRX = Math.max(0, -s) * 1.25;
      p.shoulderLX = s * 0.6; p.shoulderRX = -s * 0.6;
      p.elbowLX = -1.1; p.elbowRX = -1.1;
      p.effort = 0.5 + Math.abs(s) * 0.45; return p;

    case 'jogging':
      p.pelvisY = DEFAULT_HIP_HEIGHT + Math.abs(s) * 0.07;
      p.spineRotX = 0.08;
      p.hipLX = s * 0.72; p.kneeLX = Math.max(0.15, -s * 0.75 + 0.45);
      p.hipRX = -s * 0.72; p.kneeRX = Math.max(0.15, s * 0.75 + 0.45);
      p.shoulderLX = -s * 0.68; p.shoulderRX = s * 0.68;
      p.elbowLX = -1.25; p.elbowRX = -1.25;
      p.effort = 0.45 + Math.abs(s) * 0.45; return p;

    case 'hamstringstretch':
      p.pelvisY = DEFAULT_HIP_HEIGHT - 0.06;
      p.spineRotX = 0.25 + w * 0.78; p.neckRotX = -0.35;
      p.hipLX = -0.45; p.kneeLX = 0.04; p.ankleLX = -0.32;
      p.hipRX = 0.05; p.kneeRX = 0.22;
      p.shoulderLX = -0.75 - w * 0.35; p.shoulderRX = -0.75 - w * 0.35;
      p.effort = w; return p;

    case 'sprint':
      p.pelvisY = DEFAULT_HIP_HEIGHT + Math.abs(s) * 0.09;
      p.spineRotX = 0.24;
      p.hipLX = s * 1.05; p.kneeLX = Math.max(0.15, -s * 0.9 + 0.55);
      p.hipRX = -s * 1.05; p.kneeRX = Math.max(0.15, s * 0.9 + 0.55);
      p.shoulderLX = -s * 1.05; p.shoulderRX = s * 1.05;
      p.elbowLX = -1.45; p.elbowRX = -1.45;
      p.effort = 0.7 + Math.abs(s) * 0.3; return p;

    case 'agility':
      p.pelvisX = s * 0.36;
      p.pelvisY = DEFAULT_HIP_HEIGHT - 0.14 + Math.abs(Math.sin(t * Math.PI * 4)) * 0.05;
      p.spineRotX = 0.18; p.spineRotZ = -s * 0.12;
      p.hipLX = -0.42; p.hipRX = -0.42; p.kneeLX = 0.45; p.kneeRX = 0.45;
      p.shoulderLX = -0.5; p.shoulderRX = -0.5; p.elbowLX = -1.2; p.elbowRX = -1.2;
      p.effort = 0.6 + Math.abs(s) * 0.4; return p;

    case 'lateralshuffle':
      p.pelvisX = s * 0.48;
      p.pelvisY = DEFAULT_HIP_HEIGHT - 0.22 + w * 0.04;
      p.spineRotX = 0.22;
      p.hipLX = -0.65; p.hipRX = -0.65;
      p.hipLZ = 0.18 + Math.abs(s) * 0.24; p.hipRZ = -0.18 - Math.abs(s) * 0.24;
      p.kneeLX = 0.72; p.kneeRX = 0.72;
      p.shoulderLX = -0.65; p.shoulderRX = -0.65; p.elbowLX = -1.2; p.elbowRX = -1.2;
      p.effort = 0.55 + Math.abs(s) * 0.45; return p;

    case 'squatjump': {
      if (t < 0.5) {
        const d = Math.sin((t / 0.5) * Math.PI);
        p.pelvisY = DEFAULT_HIP_HEIGHT - d * 0.36;
        p.spineRotX = d * 0.3;
        p.hipLX = -d * 1.4; p.hipRX = -d * 1.4;
        p.kneeLX = d * 1.5; p.kneeRX = d * 1.5;
        p.shoulderLX = 0.35 * d; p.shoulderRX = 0.35 * d;
        p.effort = 0.75 * d;
      } else {
        const j = Math.sin(((t - 0.5) / 0.5) * Math.PI);
        p.pelvisY = DEFAULT_HIP_HEIGHT + j * 0.34;
        p.ankleLX = j * 0.42; p.ankleRX = j * 0.42;
        p.shoulderLX = -j * 2.5; p.shoulderRX = -j * 2.5;
        p.effort = 1.0;
      }
      return p;
    }

    case 'singleleghop':
      p.pelvisY = DEFAULT_HIP_HEIGHT + w * 0.22;
      p.hipRX = -0.65; p.kneeRX = 1.15;
      p.ankleLX = w * 0.42; p.kneeLX = 0.1 + (1 - w) * 0.2;
      p.shoulderLX = -0.45; p.shoulderRX = -0.45; p.elbowLX = -1.0; p.elbowRX = -1.0;
      p.effort = w; return p;

    case 'shuttlerun':
      p.pelvisX = s * 0.58;
      p.pelvisY = DEFAULT_HIP_HEIGHT - 0.08 + Math.abs(Math.sin(t * Math.PI * 6)) * 0.06;
      p.pelvisRotY = Math.cos(t * Math.PI * 2) >= 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
      p.spineRotX = 0.22;
      p.hipLX = Math.sin(t * Math.PI * 6) * 0.65; p.hipRX = -Math.sin(t * Math.PI * 6) * 0.65;
      p.shoulderLX = -Math.sin(t * Math.PI * 6) * 0.7; p.shoulderRX = Math.sin(t * Math.PI * 6) * 0.7;
      p.elbowLX = -1.2; p.elbowRX = -1.2;
      p.effort = 0.65 + Math.abs(s) * 0.35; return p;

    case 'singlelegbalance':
      p.pelvisY = DEFAULT_HIP_HEIGHT;
      p.spineRotZ = s * 0.05;
      p.hipRX = -0.78; p.kneeRX = 1.25;
      p.shoulderLZ = 0.85 + s * 0.12; p.shoulderRZ = -0.85 + s * 0.12;
      p.effort = 0.45 + Math.abs(s) * 0.25; return p;

    case 'stretch':
    default: {
      p.pelvisY = DEFAULT_HIP_HEIGHT;
      p.spineRotZ = s * 0.24;
      p.shoulderLX = -2.55;
      p.shoulderRX = -2.55;
      p.shoulderLZ = 0.25 + s * 0.22;
      p.shoulderRZ = -0.25 + s * 0.22;
      p.elbowLX = -0.18;
      p.elbowRX = -0.18;
      p.effort = Math.abs(s);
      return p;
    }
  }
}
