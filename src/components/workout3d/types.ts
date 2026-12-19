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

export const ALL_EXERCISE_POSE_KEYS: ExercisePoseKey[] = [
  'pushup',
  'chestpress',
  'shoulderpress',
  'dip',
  'pulldown',
  'row',
  'curl',
  'lateral',
  'squat',
  'legpress',
  'lunge',
  'hinge',
  'calfraise',
  'plank',
  'bridge',
  'birddog',
  'deadbug',
  'sidelying',
  'bike',
  'walk',
  'stretch',
  'breathing',
  'catcow',
  'twist',
];

export type ExerciseMediaType =
  | 'glb'
  | 'gltf'
  | 'fbx'
  | 'video_mp4'
  | 'video_webm'
  | 'placeholder_2frame_jpg';

export type SupportedExternalMediaType = Exclude<ExerciseMediaType, 'placeholder_2frame_jpg'>;

export const SUPPORTED_EXTERNAL_MEDIA_TYPES: ReadonlySet<string> = new Set<SupportedExternalMediaType>([
  'glb',
  'gltf',
  'fbx',
  'video_mp4',
  'video_webm',
]);

export type TrainerModelType = 'male_modest' | 'female_hijab_modest';

export type AssetValidationStatus =
  | 'validated'
  | 'unverified'
  | 'pending_review'
  | 'rejected';

export interface AssetLicenseMetadata {
  source: string;
  licenseType: string;
  ownerOrCreator: string;
  commercialUseAllowed: boolean;
  attributionRequired: boolean;
  verifiedDate?: string;
}

export interface MaleModestySpec {
  modestAthleticClothing: true;
  fullBodySportswear: true;
  anatomicalMuscleOverlayMode: 'clothing_red_highlight';
  noExposedSkinMuscleMesh: true;
}

export interface FemaleModestySpec {
  hijabRequired: true;
  looseLongSleeveTop: true;
  fullLengthTrousers: true;
  anatomicalMuscleOverlayMode: 'clothing_red_highlight';
  noExposedSkinMuscleMesh: true;
}

export const MALE_MODESTY_STANDARD: MaleModestySpec = {
  modestAthleticClothing: true,
  fullBodySportswear: true,
  anatomicalMuscleOverlayMode: 'clothing_red_highlight',
  noExposedSkinMuscleMesh: true,
};

export const FEMALE_MODESTY_STANDARD: FemaleModestySpec = {
  hijabRequired: true,
  looseLongSleeveTop: true,
  fullLengthTrousers: true,
  anatomicalMuscleOverlayMode: 'clothing_red_highlight',
  noExposedSkinMuscleMesh: true,
};

export interface External3DAssetEntry {
  poseKey: ExercisePoseKey;
  trainerType: TrainerModelType;
  mediaType: SupportedExternalMediaType;
  url: string;
  animationClipName?: string;
  posterUrl?: string;
  assetVersion: string;
  targetMuscleGroups: MuscleGroupKey[];
  validationStatus: AssetValidationStatus;
  license: AssetLicenseMetadata;
  rigStandard?: string;
  clothingRedHighlightVerified?: boolean;
  notes?: string;
}

export type ExternalAssetRegistryMap = Partial<
  Record<`${ExercisePoseKey}:${TrainerModelType}`, External3DAssetEntry>
>;

export interface Exercise3DAssetSpec {
  poseKey: ExercisePoseKey;
  trainerType: TrainerModelType;
  mediaType: ExerciseMediaType;
  assetStatus: 'ready' | 'pending_external_asset';
  validationStatus: AssetValidationStatus | 'missing';
  primaryAssetUrl: string;
  secondaryAssetUrl?: string;
  animationClipName?: string;
  posterUrl?: string;
  assetVersion?: string;
  targetMuscleGroups: MuscleGroupKey[];
  license?: AssetLicenseMetadata;
  rigStandard?: string;
  silent: true;
  noNarration: true;
  noEmbeddedText: true;
  muscleOverlayMode: 'clothing_red_highlight';
  maleModestySpec?: MaleModestySpec;
  femaleModestySpec?: FemaleModestySpec;
  validationIssues: string[];
  noticeSo: string;
}

export const POSE_DEFAULT_MUSCLE_GROUPS: Record<ExercisePoseKey, MuscleGroupKey[]> = {
  pushup: ['chest', 'shoulders', 'arms', 'core'],
  chestpress: ['chest', 'shoulders', 'arms'],
  shoulderpress: ['shoulders', 'arms', 'core'],
  dip: ['arms', 'chest', 'shoulders'],
  pulldown: ['back', 'arms'],
  row: ['back', 'arms', 'shoulders'],
  curl: ['arms'],
  lateral: ['shoulders'],
  squat: ['quads', 'glutes', 'legs', 'core'],
  legpress: ['quads', 'glutes', 'legs'],
  lunge: ['quads', 'glutes', 'legs', 'core'],
  hinge: ['glutes', 'back', 'legs'],
  calfraise: ['calves', 'legs'],
  plank: ['core', 'shoulders'],
  bridge: ['glutes', 'back', 'core'],
  birddog: ['core', 'back', 'glutes'],
  deadbug: ['core'],
  sidelying: ['glutes', 'legs'],
  bike: ['quads', 'calves', 'legs'],
  walk: ['legs', 'calves'],
  stretch: ['back', 'legs', 'shoulders'],
  breathing: ['core'],
  catcow: ['back', 'core'],
  twist: ['core', 'back'],
};

// Production registry for genuine, verified 3D/video exercise assets.
// MUST remain empty until real assets are delivered, licensed, modesty-checked, and verified.
export const EXTERNAL_3D_ASSET_REGISTRY: ExternalAssetRegistryMap = {};

export function is3DModelFormat(
  mediaType: ExerciseMediaType,
): mediaType is 'glb' | 'gltf' | 'fbx' {
  return mediaType === 'glb' || mediaType === 'gltf' || mediaType === 'fbx';
}

export function isVideoFormat(
  mediaType: ExerciseMediaType,
): mediaType is 'video_mp4' | 'video_webm' {
  return mediaType === 'video_mp4' || mediaType === 'video_webm';
}

export function validateExternalAssetEntry(
  entry: External3DAssetEntry | undefined | null,
): { isReady: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!entry) {
    return { isReady: false, issues: ['No external asset entry registered.'] };
  }
  if (!SUPPORTED_EXTERNAL_MEDIA_TYPES.has(entry.mediaType)) {
    issues.push(`Unsupported media format: ${String(entry.mediaType)}.`);
  }
  if (!entry.url || !entry.url.trim()) {
    issues.push('Asset URL is missing.');
  }
  if (entry.url && /\.(jpe?g|png|webp|gif)(?:$|\?)/i.test(entry.url.trim())) {
    issues.push('Static image file cannot be registered as a 3D/video asset.');
  }
  if (!entry.assetVersion || !entry.assetVersion.trim()) {
    issues.push('Asset version is required.');
  }
  if (!Array.isArray(entry.targetMuscleGroups) || entry.targetMuscleGroups.length === 0) {
    issues.push('At least one target muscle group must be declared.');
  }
  if (entry.validationStatus !== 'validated') {
    issues.push(`Asset validationStatus is "${entry.validationStatus}" (must be "validated").`);
  }
  if (!entry.license || !entry.license.source.trim() || !entry.license.licenseType.trim() || !entry.license.ownerOrCreator.trim()) {
    issues.push('Complete license/ownership metadata is required.');
  } else if (!entry.license.commercialUseAllowed) {
    issues.push('License does not explicitly allow commercial use.');
  }
  if (is3DModelFormat(entry.mediaType)) {
    if (!entry.animationClipName || !entry.animationClipName.trim()) {
      issues.push('3D model entry must specify an animationClipName.');
    }
    if (entry.clothingRedHighlightVerified !== true) {
      issues.push('Clothing-only red muscle overlay has not been verified.');
    }
  }
  return { isReady: issues.length === 0, issues };
}

export function getExerciseAssetManifest(
  poseKey: string,
  gender: AthleteGender = 'rag',
  registry: ExternalAssetRegistryMap = EXTERNAL_3D_ASSET_REGISTRY,
): Exercise3DAssetSpec {
  const clean = String(poseKey || '').trim().toLowerCase() as ExercisePoseKey;
  const resolvedKey: ExercisePoseKey = EXERCISE_FRAME_SPECS[clean] ? clean : 'stretch';
  const trainerType: TrainerModelType =
    gender === 'dumar' ? 'female_hijab_modest' : 'male_modest';
  const frameSpec = EXERCISE_FRAME_SPECS[resolvedKey];
  const external = registry[`${resolvedKey}:${trainerType}`];
  const validation = validateExternalAssetEntry(external);
  const modestyProps =
    trainerType === 'female_hijab_modest'
      ? { femaleModestySpec: FEMALE_MODESTY_STANDARD }
      : { maleModestySpec: MALE_MODESTY_STANDARD };

  if (external && validation.isReady) {
    return {
      poseKey: resolvedKey,
      trainerType,
      mediaType: external.mediaType,
      assetStatus: 'ready',
      validationStatus: external.validationStatus,
      primaryAssetUrl: external.url.trim(),
      animationClipName: external.animationClipName,
      posterUrl: external.posterUrl || frameSpec.frames[0],
      assetVersion: external.assetVersion,
      targetMuscleGroups: external.targetMuscleGroups,
      license: external.license,
      rigStandard: external.rigStandard,
      silent: true,
      noNarration: true,
      noEmbeddedText: true,
      muscleOverlayMode: 'clothing_red_highlight',
      ...modestyProps,
      validationIssues: [],
      noticeSo:
        trainerType === 'female_hijab_modest'
          ? `Tababare dumar xijaaban — ${external.mediaType.toUpperCase()} la xaqiijiyay (bilaa cod, murqaha dharka dushooda).`
          : `Tababare rag asturan — ${external.mediaType.toUpperCase()} la xaqiijiyay (bilaa cod, murqaha dharka dushooda).`,
    };
  }

  return {
    poseKey: resolvedKey,
    trainerType,
    mediaType: 'placeholder_2frame_jpg',
    assetStatus: 'pending_external_asset',
    validationStatus: external ? external.validationStatus : 'missing',
    primaryAssetUrl: frameSpec.frames[0],
    secondaryAssetUrl: frameSpec.frames[1],
    posterUrl: frameSpec.frames[0],
    targetMuscleGroups: external?.targetMuscleGroups?.length
      ? external.targetMuscleGroups
      : POSE_DEFAULT_MUSCLE_GROUPS[resolvedKey],
    ...(external?.license ? { license: external.license } : {}),
    ...(external?.assetVersion ? { assetVersion: external.assetVersion } : {}),
    ...(external?.rigStandard ? { rigStandard: external.rigStandard } : {}),
    silent: true,
    noNarration: true,
    noEmbeddedText: true,
    muscleOverlayMode: 'clothing_red_highlight',
    ...modestyProps,
    validationIssues: validation.issues,
    noticeSo:
      'Sawirro Ku-Meel-Gaar ah (2-Sawir JPG) — Faylasha 3D dhabta ah (GLB/GLTF/FBX/MP4) weli lama soo gelin ama lama xaqiijin; loop-ka sawirradani ma aha 3D animation.',
  };
}

export function buildComplete24ExerciseManifest(
  registry: ExternalAssetRegistryMap = EXTERNAL_3D_ASSET_REGISTRY,
): {
  totalPoseKeys: number;
  totalSlots: number;
  readyCount: number;
  pendingCount: number;
  maleReadyCount: number;
  femaleReadyCount: number;
  entries: Exercise3DAssetSpec[];
} {
  const entries: Exercise3DAssetSpec[] = [];
  let readyCount = 0;
  let maleReadyCount = 0;
  let femaleReadyCount = 0;

  for (const poseKey of ALL_EXERCISE_POSE_KEYS) {
    for (const gender of ['rag', 'dumar'] as AthleteGender[]) {
      const spec = getExerciseAssetManifest(poseKey, gender, registry);
      entries.push(spec);
      if (spec.assetStatus === 'ready') {
        readyCount += 1;
        if (gender === 'rag') maleReadyCount += 1;
        else femaleReadyCount += 1;
      }
    }
  }

  return {
    totalPoseKeys: ALL_EXERCISE_POSE_KEYS.length,
    totalSlots: entries.length,
    readyCount,
    pendingCount: entries.length - readyCount,
    maleReadyCount,
    femaleReadyCount,
    entries,
  };
}


