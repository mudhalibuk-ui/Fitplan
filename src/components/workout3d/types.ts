export type ExercisePoseKey =
  | 'squat'
  | 'lunge'
  | 'bridge'
  | 'pushup'
  | 'dip'
  | 'row'
  | 'curl'
  | 'hinge'
  | 'birddog'
  | 'deadbug'
  | 'sidelying'
  | 'plank'
  | 'breathing'
  | 'bike'
  | 'walk'
  | 'stretch';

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

export type CameraPresetKey = 'threeQuarter' | 'side' | 'front';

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
