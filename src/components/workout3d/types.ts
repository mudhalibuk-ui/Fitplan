export type ExercisePoseKey =
  | 'pushup'
  | 'chestpress'
  | 'shoulderpress'
  | 'dip'
  | 'pulldown'
  | 'row'
  | 'curl'
  | 'lateral'
  | 'squat'
  | 'legpress'
  | 'lunge'
  | 'hinge'
  | 'calfraise'
  | 'plank'
  | 'bridge'
  | 'birddog'
  | 'deadbug'
  | 'sidelying'
  | 'bike'
  | 'walk'
  | 'stretch'
  | 'breathing'
  | 'catcow'
  | 'twist';

export type MuscleGroupKey =
  | 'quads'
  | 'glutes'
  | 'calves'
  | 'core'
  | 'chest'
  | 'arms'
  | 'shoulders'
  | 'back'
  | 'legs';

export type AthleteGender = 'rag' | 'dumar';

export interface WorkoutExerciseItem {
  index: number;
  title: string;
  reps: string;
  setsReps?: string;
  restPeriod?: string;
  equipment?: string;
  warmupNote?: string;
  cooldownNote?: string;
  beginnerAlt?: string;
  advancedAlt?: string;
  homeAlt?: string;
  gymAlt?: string;
  safetyLimit?: string;
  cue: string;
  instruction: string;
  steps: string[];
  muscles: MuscleGroupKey[];
  focusAreas: string[];
  defaultSec: number;
  poseKey: ExercisePoseKey;
  imageUrl?: string;
  imageUrlB?: string;
}

export interface Workout3DModalPayload {
  dayNum: number;
  sessionName: string;
  gender: AthleteGender;
  activeIndex: number;
  exercises: WorkoutExerciseItem[];
  exerciseDone: Record<number, boolean>;
  workoutDone: boolean;
}

interface ExerciseFrameSpec {
  frames: [string, string];
  phases: [string, string];
}

const EXERCISE_FRAME_SPECS: Record<ExercisePoseKey, ExerciseFrameSpec> = {
  pushup: {
    frames: ['/assets/exercises/pushup_b.jpg', '/assets/exercises/pushup.jpg'],
    phases: ['1. Bilowga (Gacmaha Toosan)', '2. Xabadka Hoos u Deji'],
  },
  chestpress: {
    frames: ['/assets/exercises/chestpress_b.jpg', '/assets/exercises/chestpress.jpg'],
    phases: ['1. Xabadka u Soo Deji', '2. Kor u Riix'],
  },
  shoulderpress: {
    frames: ['/assets/exercises/shoulderpress_b.jpg', '/assets/exercises/shoulderpress.jpg'],
    phases: ['1. Heerka Garbaha', '2. Madaxa Korkiisa u Riix'],
  },
  dip: {
    frames: ['/assets/exercises/dip_b.jpg', '/assets/exercises/dip.jpg'],
    phases: ['1. Gacmaha Toosan', '2. Hoos u Deg (90°)'],
  },
  pulldown: {
    frames: ['/assets/exercises/pulldown.jpg', '/assets/exercises/pulldown_b.jpg'],
    phases: ['1. Gacmaha Kor u Fidi', '2. Xabadka u Soo Jiid'],
  },
  row: {
    frames: ['/assets/exercises/row_b.jpg', '/assets/exercises/row.jpg'],
    phases: ['1. Hore u Fidi', '2. Gadaal u Soo Jiid'],
  },
  curl: {
    frames: ['/assets/exercises/curl.jpg', '/assets/exercises/curl_b.jpg'],
    phases: ['1. Gacmaha Hoos', '2. Kor u Soo Laab'],
  },
  lateral: {
    frames: ['/assets/exercises/lateral.jpg', '/assets/exercises/lateral_b.jpg'],
    phases: ['1. Dhinacyada Hoos', '2. Heerka Garbaha u Qaad'],
  },
  squat: {
    frames: ['/assets/exercises/squat.jpg', '/assets/exercises/squat_b.jpg'],
    phases: ['1. Istaag Toosan', '2. Hoos u Fadhiiso'],
  },
  legpress: {
    frames: ['/assets/exercises/legpress.jpg', '/assets/exercises/legpress_b.jpg'],
    phases: ['1. Jilbaha Laab (90°)', '2. Hore u Riix'],
  },
  lunge: {
    frames: ['/assets/exercises/lunge.jpg', '/assets/exercises/lunge_b.jpg'],
    phases: ['1. Istaag Toosan', '2. Tallaabo & Hoos u Deg'],
  },
  hinge: {
    frames: ['/assets/exercises/hinge.jpg', '/assets/exercises/hinge_b.jpg'],
    phases: ['1. Istaag Toosan', '2. Miskaha Gadaal u Foorari'],
  },
  calfraise: {
    frames: ['/assets/exercises/calfraise.jpg', '/assets/exercises/calfraise_b.jpg'],
    phases: ['1. Cidhibta Dhulka', '2. Suulasha Kor ugu Kac'],
  },
  plank: {
    frames: ['/assets/exercises/plank.jpg', '/assets/exercises/plank_b.jpg'],
    phases: ['1. Plank Xusullada', '2. Jirka Toosan Adkee'],
  },
  bridge: {
    frames: ['/assets/exercises/bridge_b.jpg', '/assets/exercises/bridge.jpg'],
    phases: ['1. Miskaha Hoos', '2. Miskaha Kor u Qaad'],
  },
  birddog: {
    frames: ['/assets/exercises/birddog_b.jpg', '/assets/exercises/birddog.jpg'],
    phases: ['1. Diyaar-Garow (Miiska)', '2. Gacan & Lug Fidi'],
  },
  deadbug: {
    frames: ['/assets/exercises/deadbug_b.jpg', '/assets/exercises/deadbug.jpg'],
    phases: ['1. Labada Jilib 90°', '2. Hal Lug Hoos u Deji'],
  },
  sidelying: {
    frames: ['/assets/exercises/sidelying_b.jpg', '/assets/exercises/sidelying.jpg'],
    phases: ['1. Lugaha Is Dul Saaran', '2. Lugta Sare Kor u Qaad'],
  },
  bike: {
    frames: ['/assets/exercises/bike.jpg', '/assets/exercises/bike_b.jpg'],
    phases: ['1. Wareegga Midig', '2. Wareegga Bidix'],
  },
  walk: {
    frames: ['/assets/exercises/walk.jpg', '/assets/exercises/walk_b.jpg'],
    phases: ['1. Tallaabada Midig', '2. Tallaabada Bidix'],
  },
  stretch: {
    frames: ['/assets/exercises/stretch.jpg', '/assets/exercises/stretch_b.jpg'],
    phases: ['1. Dhinaca Midig u Fidi', '2. Dhinaca Bidix u Fidi'],
  },
  breathing: {
    frames: ['/assets/exercises/breathing.jpg', '/assets/exercises/breathing_b.jpg'],
    phases: ['1. Neef Dheer Qaado', '2. Tartiib u Soo Saar'],
  },
  catcow: {
    frames: ['/assets/exercises/catcow.jpg', '/assets/exercises/catcow_b.jpg'],
    phases: ['1. Dhabarka Kor u Qallooci', '2. Xabadka Hore u Fur'],
  },
  twist: {
    frames: ['/assets/exercises/twist.jpg', '/assets/exercises/twist_b.jpg'],
    phases: ['1. Dhinaca Bidix u Wareeji', '2. Dhinaca Midig u Wareeji'],
  },
};

export function getExerciseFrameSpec(poseKey: string): ExerciseFrameSpec {
  const clean = String(poseKey || '').trim().toLowerCase() as ExercisePoseKey;
  return EXERCISE_FRAME_SPECS[clean] || EXERCISE_FRAME_SPECS.stretch;
}

export function getExerciseImageUrl(poseKey: string): string {
  return getExerciseFrameSpec(poseKey).frames[0];
}

export const MUSCLE_SOMALI_DETAILS: Record<
  MuscleGroupKey,
  { name: string; role: string }
> = {
  chest: {
    name: 'Xabadka (Pectorals)',
    role: 'Waxay xoog siiyaan riixista hore iyo xasilloonida jirka sare.',
  },
  back: {
    name: 'Dhabarka (Lats & Spine)',
    role: 'Waxay hagaajiyaan toosnaanta dhabarka iyo awoodda jiidista.',
  },
  shoulders: {
    name: 'Garbaha (Deltoids)',
    role: 'Waxay xakameeyaan qaadista gacmaha iyo xasilloonida garbaha.',
  },
  arms: {
    name: 'Gacmaha (Biceps & Triceps)',
    role: 'Waxay caawiyaan laabista iyo fidinta gacmaha iyagoo xoojinaya murqaha.',
  },
  core: {
    name: 'Caloosha & Dhexda (Core / Abs)',
    role: 'Waxay ilaaliyaan dhabarka hoose iyo dheelli-tirka jirka oo dhan.',
  },
  quads: {
    name: 'Bowdyaha Hore (Quadriceps)',
    role: 'Waxay qaadaan culayska lugaha ee fadhiga, istaagga iyo socodka.',
  },
  glutes: {
    name: 'Miskaha (Glutes)',
    role: 'Waxay xoojiyaan dhaqdhaqaaqa miskaha waxayna yareeyaan xanuunka dhabarka.',
  },
  calves: {
    name: 'Kubka (Calves)',
    role: 'Waxay taageeraan canqawga, socodka iyo adkeysiga lugaha.',
  },
  legs: {
    name: 'Lugaha oo Dhan (Lower Body)',
    role: 'Waxay kordhiyaan gubashada kalooriga iyo awoodda socodka maalinlaha ah.',
  },
};

// ---------------------------------------------------------------------------
// 3D & Video Exercise Asset Integration Architecture
// (Current repository contains temporary 2-frame JPG placeholders only — no
// genuine GLB/GLTF/FBX/MP4/WEBM assets are bundled yet.)
// ---------------------------------------------------------------------------

export type ExerciseMediaType =
  | 'glb'
  | 'gltf'
  | 'fbx'
  | 'video_mp4'
  | 'video_webm'
  | 'placeholder_2frame_jpg';

export type TrainerModelType = 'male_modest' | 'female_hijab_modest';

export interface FemaleModestySpec {
  hijabRequired: true;
  looseLongSleeveTop: true;
  fullLengthTrousers: true;
  anatomicalMuscleOverlayMode: 'clothing_red_highlight';
  noExposedSkinMuscleMesh: true;
}

export interface Exercise3DAssetSpec {
  poseKey: ExercisePoseKey;
  trainerType: TrainerModelType;
  mediaType: ExerciseMediaType;
  assetStatus: 'ready' | 'pending_external_asset';
  primaryAssetUrl: string;
  secondaryAssetUrl?: string;
  posterUrl?: string;
  silent: true;
  noNarration: true;
  noEmbeddedText: true;
  muscleOverlayMode: 'clothing_red_highlight';
  femaleModestySpec?: FemaleModestySpec;
  noticeSo: string;
}

export const FEMALE_MODESTY_STANDARD: FemaleModestySpec = {
  hijabRequired: true,
  looseLongSleeveTop: true,
  fullLengthTrousers: true,
  anatomicalMuscleOverlayMode: 'clothing_red_highlight',
  noExposedSkinMuscleMesh: true,
};

// Registry for future real 3D/video assets (empty until genuine assets are delivered & verified)
const EXTERNAL_3D_ASSET_REGISTRY: Partial<
  Record<
    `${ExercisePoseKey}:${TrainerModelType}`,
    {
      mediaType: Exclude<ExerciseMediaType, 'placeholder_2frame_jpg'>;
      url: string;
      posterUrl?: string;
    }
  >
> = {};

export function getExerciseAssetManifest(
  poseKey: string,
  gender: AthleteGender = 'rag',
): Exercise3DAssetSpec {
  const clean = String(poseKey || '').trim().toLowerCase() as ExercisePoseKey;
  const resolvedKey: ExercisePoseKey = EXERCISE_FRAME_SPECS[clean] ? clean : 'stretch';
  const trainerType: TrainerModelType =
    gender === 'dumar' ? 'female_hijab_modest' : 'male_modest';
  const frameSpec = EXERCISE_FRAME_SPECS[resolvedKey];
  const external = EXTERNAL_3D_ASSET_REGISTRY[`${resolvedKey}:${trainerType}`];

  if (external) {
    return {
      poseKey: resolvedKey,
      trainerType,
      mediaType: external.mediaType,
      assetStatus: 'ready',
      primaryAssetUrl: external.url,
      posterUrl: external.posterUrl || frameSpec.frames[0],
      silent: true,
      noNarration: true,
      noEmbeddedText: true,
      muscleOverlayMode: 'clothing_red_highlight',
      ...(trainerType === 'female_hijab_modest' ? { femaleModestySpec: FEMALE_MODESTY_STANDARD } : {}),
      noticeSo:
        trainerType === 'female_hijab_modest'
          ? 'Tababare dumar xijaaban oo dharka dushooda murqaha laga iftiiminayo (aamusnaan / bilaa cod).'
          : 'Tababare rag asturan oo dharka dushooda murqaha laga iftiiminayo (aamusnaan / bilaa cod).',
    };
  }

  return {
    poseKey: resolvedKey,
    trainerType,
    mediaType: 'placeholder_2frame_jpg',
    assetStatus: 'pending_external_asset',
    primaryAssetUrl: frameSpec.frames[0],
    secondaryAssetUrl: frameSpec.frames[1],
    posterUrl: frameSpec.frames[0],
    silent: true,
    noNarration: true,
    noEmbeddedText: true,
    muscleOverlayMode: 'clothing_red_highlight',
    ...(trainerType === 'female_hijab_modest' ? { femaleModestySpec: FEMALE_MODESTY_STANDARD } : {}),
    noticeSo:
      'Sawirro Ku-Meel-Gaar ah (2-Sawir JPG) — Faylasha 3D dhabta ah (GLB/GLTF/FBX/MP4) weli lama soo gelin; loop-ka sawirradani ma aha 3D animation.',
  };
}

