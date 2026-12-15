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
  cue: string;
  instruction: string;
  steps: string[];
  muscles: MuscleGroupKey[];
  focusAreas: string[];
  defaultSec: number;
  poseKey: ExercisePoseKey;
  imageUrl?: string;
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

const VALID_POSE_KEYS = new Set<string>([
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
]);

export function getExerciseImageUrl(poseKey: string): string {
  const clean = String(poseKey || '').trim().toLowerCase();
  if (VALID_POSE_KEYS.has(clean)) {
    return `/assets/exercises/${clean}.jpg`;
  }
  return '/assets/exercises/stretch.jpg';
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
