import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

export const VEO_VIDEO_MODEL = 'gemini-omni-1.2-flash';
export const IMAGE_GEN_MODEL = 'gemini-3.1-flash-lite-image';

export type TrainerGenderKey = 'rag' | 'dumar';

export const ORIGINAL_24_POSES = [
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
] as const;

export const ALLOWED_EXERCISE_POSES = [
  // 1. Upper Body (15)
  'pushup',
  'chestpress',
  'shoulderpress',
  'dip',
  'pulldown',
  'row',
  'curl',
  'lateral',
  'benchpress',
  'inclinepress',
  'pullup',
  'tricepextension',
  'singlerow',
  'chestfly',
  'frontraise',
  // 2. Lower Body (15)
  'squat',
  'legpress',
  'lunge',
  'hinge',
  'calfraise',
  'gobletsquat',
  'hipthrust',
  'legcurl',
  'legextension',
  'hipabduction',
  'hipadduction',
  'stepup',
  'splitsquat',
  'singlebridge',
  'singlerdl',
  // 3. Core (10)
  'plank',
  'bridge',
  'birddog',
  'deadbug',
  'sidelying',
  'bike',
  'sideplank',
  'legraise',
  'heeltouches',
  'cablecrunch',
  // 4. Cardio & Fat Loss (8)
  'walk',
  'jumpingjacks',
  'highknees',
  'mountainclimbers',
  'jumprope',
  'burpee',
  'stairclimbing',
  'jogging',
  // 5. Flexibility & Recovery (5)
  'stretch',
  'breathing',
  'catcow',
  'twist',
  'hamstringstretch',
  // 6. Football & Athletic Performance (7)
  'sprint',
  'agility',
  'lateralshuffle',
  'squatjump',
  'singleleghop',
  'shuttlerun',
  'singlelegbalance',
] as const;

export type AllowedPoseKey = (typeof ALLOWED_EXERCISE_POSES)[number];

const ALLOWED_POSE_SET = new Set<string>(ALLOWED_EXERCISE_POSES);

const POSE_MOTION_PROMPTS: Record<AllowedPoseKey, string> = {
  // 1. Upper Body (15)
  pushup:
    'smoothly performs two strict, controlled push-ups: lowers the chest straight down toward the floor with body in a straight line, then presses cleanly back up to the exact starting plank position',
  chestpress:
    'smoothly performs two controlled chest presses: presses hands/weights upward evenly above the chest, pauses briefly, then lowers slowly back toward the starting position',
  shoulderpress:
    'smoothly performs two controlled overhead shoulder presses: presses both arms straight up overhead, pauses briefly at the top with straight torso, then lowers smoothly back to shoulder height',
  dip:
    'smoothly performs two controlled tricep dips: bends elbows backward to lower the body cleanly, then pushes straight back up to the starting position',
  pulldown:
    'smoothly performs two controlled lat pulldowns: pulls elbows down toward the ribs with upright posture and chest proud, then slowly extends arms overhead to the starting position',
  row:
    'smoothly performs two controlled rows: pulls elbows back past the ribs squeezing the upper back while keeping the torso steady, then extends arms forward back to the starting pose',
  curl:
    'smoothly performs two controlled bicep curls: keeps elbows tucked at the sides while curling forearms upward toward the shoulders, then lowers slowly back to the starting position',
  lateral:
    'smoothly performs two controlled lateral shoulder raises: raises both arms smoothly out to the sides to shoulder height with soft elbows, pauses briefly, then lowers slowly back to the sides',
  benchpress:
    'smoothly performs two controlled barbell bench presses while lying flat on the bench: lowers the barbell smoothly down to mid-chest with elbows tucked at 45 degrees, then presses straight back up to arm extension',
  inclinepress:
    'smoothly performs two controlled incline dumbbell chest presses on an angled bench: lowers both dumbbells down to upper-chest level with control, then presses them smoothly upward above the upper chest',
  pullup:
    'smoothly performs two controlled pull-ups on the overhead bar: pulls the body straight upward until chin reaches bar level with elbows driving down, pauses briefly, then lowers cleanly back to a controlled hang',
  tricepextension:
    'smoothly performs two controlled overhead tricep extensions: keeping upper arms steady near the head, bends elbows to lower the dumbbell behind the head, then extends forearms straight back overhead',
  singlerow:
    'smoothly performs two controlled single-arm dumbbell rows with one hand braced on the bench: pulls the working elbow back toward the hip squeezing the upper back, then lowers the dumbbell smoothly down with a flat spine',
  chestfly:
    'smoothly performs two controlled dumbbell chest flies while lying on the bench: opens both softly bent arms wide out to the sides until a gentle chest stretch, then smoothly brings the dumbbells back together above the chest',
  frontraise:
    'smoothly performs two controlled front dumbbell raises: standing tall, raises both straight arms smoothly forward to shoulder height, pauses briefly, then lowers them slowly back down to the thighs',

  // 2. Lower Body (15)
  squat:
    'smoothly performs two slow, controlled bodyweight squats: lowers hips back and down until thighs are parallel to the floor while keeping the chest lifted and knees tracking over toes, then presses back up to the exact upright starting stance',
  legpress:
    'smoothly performs two controlled leg press repetitions: extends legs forward smoothly without locking knees, pauses briefly, then bends knees cleanly back to 90 degrees',
  lunge:
    'smoothly performs controlled alternating lunges: steps back, bends both knees to about 90 degrees with torso upright, pauses briefly, then returns smoothly to the exact starting stance',
  hinge:
    'smoothly performs two controlled hip hinges (Romanian deadlift motion): pushes hips straight back with a flat neutral spine and soft knees, then drives hips forward back to standing upright',
  calfraise:
    'smoothly performs two controlled calf raises: rises high onto the balls of both feet with straight legs, holds a brief pause at the top, then lowers heels smoothly back down to the floor',
  gobletsquat:
    'smoothly performs two controlled goblet squats while holding one dumbbell vertically against the chest: lowers hips deep with upright chest and knees tracking cleanly over toes, then stands straight back up',
  hipthrust:
    'smoothly performs two controlled hip thrusts with upper back braced against the bench: drives hips upward until torso and thighs form a level tabletop squeezing glutes at the top, then lowers hips smoothly back down',
  legcurl:
    'smoothly performs two controlled prone hamstring leg curls: keeping hips steady on the bench/mat, curls both heels smoothly toward the glutes, pauses briefly, then extends legs back down with control',
  legextension:
    'smoothly performs two controlled seated leg extensions: sitting tall on the machine/bench, extends both lower legs smoothly forward until straight, pauses briefly flexing the quads, then lowers feet slowly back down',
  hipabduction:
    'smoothly performs two controlled standing hip abductions: keeping torso upright and core tight, lifts one straight leg smoothly out to the side against light resistance, pauses briefly, then returns it slowly to center',
  hipadduction:
    'smoothly performs two controlled seated/standing hip adductions: smoothly draws the legs inward squeezing the inner thighs together with upright posture, pauses briefly, then releases slowly back to starting width',
  stepup:
    'smoothly performs two controlled box step-ups: places one foot firmly on the sturdy box, drives through the heel to stand tall on top, then steps back down cleanly to the floor with control',
  splitsquat:
    'smoothly performs two controlled split squats in a staggered stance: lowers straight down until both knees reach 90 degrees with torso upright, then presses straight back up through the front heel',
  singlebridge:
    'smoothly performs two controlled single-leg glute bridges on the mat: with one leg extended straight at knee height, drives through the planted heel to lift hips high, pauses briefly, then lowers smoothly back down',
  singlerdl:
    'smoothly performs two controlled single-leg Romanian deadlifts: balancing on one softly bent leg, hinges smoothly forward at the hips while extending the opposite leg straight behind in a flat line, then returns cleanly upright',

  // 3. Core (10)
  plank:
    'holds a rock-steady forearm plank with subtle realistic breathing, micro-engagement through the core and shoulders, and zero drifting or camera movement',
  bridge:
    'smoothly performs two controlled glute bridges: lifts hips straight up to form a diagonal line from shoulders to knees, pauses briefly squeezing the glutes, then lowers hips gently back to the starting position on the mat',
  birddog:
    'smoothly performs controlled bird-dog movement: from hands and knees extends opposite arm and leg straight out in a level line keeping hips square, holds briefly, then returns smoothly to the starting tabletop pose',
  deadbug:
    'smoothly performs controlled dead-bug core movement: while lying flat on back keeps lower back pressed gently into the mat and slowly extends one leg and opposite arm out, then returns smoothly to the starting position',
  sidelying:
    'smoothly performs two controlled side-lying leg lifts: raises the top leg smoothly upward keeping hips stacked and torso steady, pauses briefly, then lowers it slowly back down',
  bike:
    'smoothly performs slow, steady controlled bicycle core / leg cycling motion with consistent rhythm and engaged core',
  sideplank:
    'holds a rock-steady forearm side plank with hips lifted high in a clean diagonal line, subtle steady breathing, and engaged oblique core',
  legraise:
    'smoothly performs two controlled lying leg raises on the mat: keeping lower back pressed down, raises both straight legs together up to 90 degrees, pauses briefly, then lowers them slowly just above the mat',
  heeltouches:
    'smoothly performs alternating supine heel touches on the mat: with shoulders slightly lifted and knees bent, reaches the right hand gently toward the right heel, returns center, then reaches left hand toward left heel',
  cablecrunch:
    'smoothly performs two controlled kneeling cable rope crunches: holding the overhead rope near the forehead, curls the upper torso smoothly downward flexing the abs with hips stationary, then rises smoothly back up',

  // 4. Cardio & Fat Loss (8)
  walk:
    'performs smooth, natural brisk walking / marching in place with alternating knees and relaxed swinging arms',
  jumpingjacks:
    'smoothly performs crisp, rhythmic jumping jacks: jumps feet out wide while sweeping both arms cleanly overhead, then jumps smoothly back together with arms returning to the sides',
  highknees:
    'smoothly performs rhythmic high-knees running in place: drives knees briskly up to hip height one after another while pumping opposite arms with upright athletic posture',
  mountainclimbers:
    'smoothly performs crisp mountain climbers from a high plank position: keeps hands planted under shoulders and hips level while alternating driving knees briskly toward the chest',
  jumprope:
    'smoothly performs light, rhythmic jump-rope skips in place: bounces softly on the balls of both feet while turning wrists in small circles swinging a slim jump rope cleanly',
  burpee:
    'smoothly performs one full controlled burpee cycle: squats down placing hands on the floor, steps/jumps feet back to a clean plank, brings feet smoothly back under hips, and rises into a controlled vertical jump',
  stairclimbing:
    'smoothly performs steady, rhythmic stair-step climbing on a compact aerobic step/stairs: steps up right-left with upright posture and swinging arms, then steps cleanly back down in continuous rhythm',
  jogging:
    'performs light, steady jogging in place with smooth alternating foot strikes, relaxed shoulders, and rhythmic arm swing',

  // 5. Flexibility & Recovery (5)
  stretch:
    'performs a gentle, slow, calming full-body side stretch reaching smoothly with deep relaxed breathing, returning gracefully to the center starting pose',
  breathing:
    'stands calm and upright performing one deep, slow diaphragmatic breath: shoulders relax downward, chest expands gently as inhaling, then exhales slowly back to the resting starting posture',
  catcow:
    'smoothly performs one slow cat-cow spinal mobility cycle on hands and knees: gently arches back upward rounding the spine, then smoothly dips belly and lifts chest forward',
  twist:
    'smoothly performs a gentle, controlled standing torso twist from center to left, back through center, to right, and smoothly back to center with relaxed breathing',
  hamstringstretch:
    'performs a slow, controlled seated/standing hamstring stretch: with one leg extended straight forward and toes pointing up, hinges gently forward with a flat back until feeling a smooth stretch, holds calmly, and breathes',

  // 6. Football & Athletic Performance (7)
  sprint:
    'performs powerful, high-cadence athletic sprint mechanics in place: leans slightly forward with strong explosive knee drive, rapid pumping arms, and crisp forefoot strikes',
  agility:
    'performs crisp, fast football agility cone footwork around two small floor cones: stays low in an athletic stance taking quick light lateral and diagonal steps cleanly around the cones',
  lateralshuffle:
    'performs crisp athletic lateral shuffles left and right in an athletic half-squat stance: stays low with chest up, pushing off the outside foot cleanly without crossing feet',
  squatjump:
    'smoothly performs two explosive athletic squat jumps: lowers into an athletic half-squat swinging arms back, explodes straight upward lifting feet cleanly off the floor, and lands softly absorbing back into the squat',
  singleleghop:
    'performs controlled athletic single-leg hops in place: balances on one foot, springs lightly upward using calf and quad power, and lands softly with knee aligned and steady posture',
  shuttlerun:
    'performs crisp athletic shuttle-run acceleration and quick directional turn between two nearby floor markers: accelerates two quick strides, plants low to touch near the marker, and bursts smoothly back the other way',
  singlelegbalance:
    'performs calm, rock-steady single-leg athletic balance: stands upright on one planted leg with opposite knee slightly raised, subtle realistic ankle stabilization and steady breathing',
};

const POSE_MUSCLE_ZONE_NOTES: Record<AllowedPoseKey, string> = {
  // 1. Upper Body
  pushup: 'chest, shoulders, and upper arms',
  chestpress: 'chest, shoulders, and arms',
  shoulderpress: 'shoulders and upper arms',
  dip: 'back of upper arms (triceps), chest, and shoulders',
  pulldown: 'back (lats) and upper arms',
  row: 'upper back and upper arms',
  curl: 'front upper arms (biceps)',
  lateral: 'outer shoulders (deltoids)',
  benchpress: 'chest (pectorals), front shoulders, and back of upper arms (triceps)',
  inclinepress: 'upper chest (pectorals), shoulders, and triceps',
  pullup: 'upper back (lats), rear shoulders, and biceps',
  tricepextension: 'back of upper arms (triceps)',
  singlerow: 'upper back (lats and rhomboids) and working arm',
  chestfly: 'chest (pectorals) and front shoulders',
  frontraise: 'front shoulders (anterior deltoids)',
  // 2. Lower Body
  squat: 'front thighs (quadriceps) and glutes/hips',
  legpress: 'front thighs (quadriceps) and glutes',
  lunge: 'front thighs (quadriceps) and glutes/hips',
  hinge: 'glutes, back of thighs (hamstrings), and lower back',
  calfraise: 'lower legs (calves)',
  gobletsquat: 'front thighs (quadriceps), glutes, and core',
  hipthrust: 'glutes/hips and back of thighs (hamstrings)',
  legcurl: 'back of thighs (hamstrings)',
  legextension: 'front thighs (quadriceps)',
  hipabduction: 'outer hips/glutes (gluteus medius)',
  hipadduction: 'inner thighs (adductors)',
  stepup: 'front thighs (quadriceps) and glutes',
  splitsquat: 'front thighs (quadriceps) and glutes',
  singlebridge: 'glutes/hips, hamstrings, and core',
  singlerdl: 'glutes, back of thighs (hamstrings), and lower back',
  // 3. Core
  plank: 'abdomen/core and shoulders',
  bridge: 'glutes/hips, lower back, and back of thighs',
  birddog: 'core, lower back, and glutes',
  deadbug: 'abdomen/core',
  sidelying: 'outer hips/glutes and outer thigh',
  bike: 'abdomen/core and front thighs',
  sideplank: 'side core (obliques) and shoulders',
  legraise: 'lower abdomen/core',
  heeltouches: 'side core (obliques) and abdomen',
  cablecrunch: 'abdomen/core (rectus abdominis)',
  // 4. Cardio
  walk: 'legs and calves',
  jumpingjacks: 'shoulders, legs, and calves',
  highknees: 'front thighs (quadriceps), hip flexors, and core',
  mountainclimbers: 'abdomen/core, shoulders, and front thighs',
  jumprope: 'calves, legs, and shoulders',
  burpee: 'front thighs, chest, shoulders, and core',
  stairclimbing: 'front thighs (quadriceps), glutes, and calves',
  jogging: 'legs and calves',
  // 5. Recovery
  stretch: 'sides of back, core, and shoulders',
  breathing: 'chest and core',
  catcow: 'spine/back and core',
  twist: 'obliques/core and back',
  hamstringstretch: 'back of thighs (hamstrings) and lower back',
  // 6. Football & Athletic
  sprint: 'front thighs (quadriceps), glutes, and calves',
  agility: 'legs, calves, and core',
  lateralshuffle: 'front thighs (quadriceps), outer hips/glutes, and calves',
  squatjump: 'front thighs (quadriceps), glutes, and calves',
  singleleghop: 'calves, front thighs (quadriceps), and glutes',
  shuttlerun: 'legs, glutes, and calves',
  singlelegbalance: 'core, glutes, and standing leg/calf',
};

const POSE_MALE_STARTING_SCENE: Partial<Record<AllowedPoseKey, string>> = {
  benchpress:
    '3/4 side-front studio view of the male figure lying flat on his back on a sleek matte dark-grey weight bench, feet planted on the floor, holding a clean matte charcoal barbell evenly above his chest with straight arms',
  inclinepress:
    '3/4 front-side studio view of the male figure lying back on a 30-degree incline matte dark-grey bench, holding two matte dark-grey dumbbells at upper-chest height ready to press upward',
  pullup:
    'front-3/4 studio view of the male figure hanging cleanly with an overhand wide grip from a minimal matte dark-charcoal overhead pull-up bar frame, body straight and core braced',
  tricepextension:
    '3/4 side studio view of the male figure standing tall holding a single matte dark-grey dumbbell with both hands straight overhead, elbows pointing forward ready for overhead tricep extension',
  singlerow:
    '3/4 side studio view of the male figure bracing one hand and same-side knee on a sleek matte dark-grey flat bench with flat neutral back, other foot planted on the floor holding a matte dark-grey dumbbell down at arm length',
  chestfly:
    '3/4 side-front studio view of the male figure lying flat on a matte dark-grey weight bench holding two matte dark-grey dumbbells directly above his chest with palms facing each other and slightly soft elbows',
  frontraise:
    '3/4 front studio view of the male figure standing upright with feet shoulder-width apart, holding two matte dark-grey dumbbells resting in front of his thighs ready for front shoulder raises',
  gobletsquat:
    '3/4 front studio view of the male figure standing with feet shoulder-width apart holding one matte dark-grey dumbbell vertically close to his chest with both hands ready for a goblet squat',
  hipthrust:
    'side-3/4 studio view of the male figure with upper back resting against a low matte dark-grey workout bench, knees bent and feet planted on the floor, light matte barbell resting across hips',
  legcurl:
    'side-3/4 studio view of the male figure lying face down on a matte dark-grey padded leg-curl bench with padded roller resting behind his ankles, legs extended straight ready to curl heels upward',
  legextension:
    '3/4 side studio view of the male figure seated upright on a clean minimal matte dark-grey leg extension bench with lower-leg pad resting in front of his shins, knees bent at 90 degrees',
  hipabduction:
    'front-3/4 studio view of the male figure standing tall and steady with one hand lightly touching a sleek vertical support bar for balance, legs together ready to lift the outer straight leg smoothly to the side',
  hipadduction:
    'front-3/4 studio view of the male figure seated upright on a minimal matte dark-grey hip adduction bench/stool with knees open wide to the sides ready to squeeze inner thighs smoothly together',
  stepup:
    '3/4 side studio view of the male figure standing tall facing a sturdy low matte dark-grey plyometric step box, one foot planted flat on top of the box and back foot on the floor ready to step up',
  splitsquat:
    '3/4 side studio view of the male figure standing tall in a staggered split-squat stance (front foot forward, rear heel lifted behind, hands on hips or at sides) with upright torso',
  singlebridge:
    'side-3/4 studio view of the male figure lying on his back on a slim matte dark-grey exercise mat, one knee bent with foot planted flat, the other leg extended straight out at knee height',
  singlerdl:
    '3/4 side studio view of the male figure standing upright on one leg holding a matte dark-grey dumbbell in front of the thigh, opposite foot lightly poised behind ready to hinge into a single-leg Romanian deadlift',
  sideplank:
    'front-3/4 studio view of the male figure holding a clean forearm side plank on a slim matte dark-grey exercise mat, body straight from head to stacked feet, top hand resting on hip',
  legraise:
    'side-3/4 studio view of the male figure lying flat on his back on a slim matte dark-grey exercise mat, hands flat beside hips, both straight legs held slightly lifted together off the floor',
  heeltouches:
    '3/4 overhead-front studio view of the male figure lying on his back on a slim matte dark-grey exercise mat, knees bent and feet flat, shoulders slightly curled off the mat with arms reaching straight along sides',
  cablecrunch:
    '3/4 side studio view of the male figure kneeling upright on a slim matte dark-grey mat in front of a minimal vertical cable column, holding a matte dark-grey rope attachment near the sides of his head',
  jumpingjacks:
    'front studio view of the male figure standing upright with feet together and arms down at his sides in an athletic ready stance for jumping jacks',
  highknees:
    '3/4 front studio view of the male figure in an upright athletic running stance with one knee driven high to hip height and opposite arm bent forward for high knees',
  mountainclimbers:
    '3/4 side studio view of the male figure in a crisp high push-up plank on a slim matte dark-grey mat with hands directly under shoulders, body straight, ready to drive knees alternately toward chest',
  jumprope:
    'front-3/4 studio view of the male figure standing lightly on the balls of his feet holding minimal matte dark-grey jump rope handles at hip height with a thin dark jump rope looping cleanly behind his heels',
  burpee:
    '3/4 side studio view of the male figure standing tall in a clean athletic squat-ready stance on a slim matte dark-grey mat with generous headroom above for a burpee',
  stairclimbing:
    '3/4 side studio view of the male figure standing tall facing a clean two-step matte dark-grey aerobic step platform, one foot raised onto the first step ready to climb',
  jogging:
    '3/4 front studio view of the male figure in a relaxed light jogging-in-place stride with elbows bent at 90 degrees and upright athletic posture',
  hamstringstretch:
    'side-3/4 studio view of the male figure seated upright on a slim matte dark-grey mat with one leg extended straight forward and toes pointing up, other foot tucked against inner thigh, spine tall ready to lean gently forward',
  sprint:
    '3/4 side-front studio view of the male figure in an explosive forward-leaning sprinter mid-stride stance with strong knee drive and bent pumping arms',
  agility:
    '3/4 front studio view of the male figure in a low athletic football readiness stance positioned beside two small matte dark-grey agility floor cones',
  lateralshuffle:
    'front-3/4 studio view of the male figure in a low athletic half-squat defensive stance with feet wider than shoulders and hands poised in front ready to shuffle sideways',
  squatjump:
    '3/4 front studio view of the male figure standing in an athletic shoulder-width squat-jump stance with arms poised and generous studio space above the head',
  singleleghop:
    '3/4 front studio view of the male figure poised lightly on one athletic planted foot with opposite knee bent up slightly and arms balanced for single-leg hops',
  shuttlerun:
    '3/4 side-front studio view of the male figure in a low athletic start stance between two small matte dark-grey floor cones spaced cleanly apart',
  singlelegbalance:
    'front-3/4 studio view of the male figure standing calmly and tall balanced on one straight planted leg, opposite knee gently raised forward and hands resting on hips or slightly out for balance',
};

export interface ExerciseVideoRecord {
  poseKey: AllowedPoseKey;
  gender: TrainerGenderKey;
  url: string;
  sizeBytes: number;
  updatedAt: string;
}

const EXERCISES_DIR = path.resolve(process.cwd(), 'public', 'assets', 'exercises');
const MALE60_IMAGES_DIR = path.resolve(EXERCISES_DIR, 'male60');
const FEMALE_IMAGES_DIR = path.resolve(EXERCISES_DIR, 'female');
const VIDEOS_DIR = path.resolve(EXERCISES_DIR, 'videos');
const FEMALE_VIDEOS_DIR = path.resolve(VIDEOS_DIR, 'female');

let mediaBetaAiClient: GoogleGenAI | null = null;
function getMediaBetaAi(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!mediaBetaAiClient) {
    mediaBetaAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 300_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return mediaBetaAiClient;
}

let imageAiClient: GoogleGenAI | null = null;
function getImageAi(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!imageAiClient) {
    imageAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 120_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return imageAiClient;
}

export function isVeoConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function normalizePoseKey(raw: unknown): AllowedPoseKey | null {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase();
  if (!ALLOWED_POSE_SET.has(cleaned)) return null;
  return cleaned as AllowedPoseKey;
}

export function normalizeTrainerGender(raw: unknown): TrainerGenderKey {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase();
  return cleaned === 'dumar' || cleaned === 'female' ? 'dumar' : 'rag';
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function getVideoFilePath(poseKey: AllowedPoseKey, gender: TrainerGenderKey = 'rag'): string {
  return gender === 'dumar'
    ? path.join(FEMALE_VIDEOS_DIR, `${poseKey}.mp4`)
    : path.join(VIDEOS_DIR, `${poseKey}.mp4`);
}

export function getFemaleSourceImagePath(poseKey: AllowedPoseKey): string {
  return path.join(FEMALE_IMAGES_DIR, `${poseKey}.jpg`);
}

export function getGeneratedMaleSourceImagePath(poseKey: AllowedPoseKey): string {
  return path.join(MALE60_IMAGES_DIR, `${poseKey}.jpg`);
}

export function getMaleSourceImagePath(poseKey: AllowedPoseKey): string | null {
  const startCandidates: Record<string, string[]> = {
    pushup: ['pushup_b.jpg', 'pushup.jpg'],
    chestpress: ['chestpress_b.jpg', 'chestpress.jpg'],
    shoulderpress: ['shoulderpress_b.jpg', 'shoulderpress.jpg'],
    dip: ['dip_b.jpg', 'dip.jpg'],
    row: ['row_b.jpg', 'row.jpg'],
    bridge: ['bridge_b.jpg', 'bridge.jpg'],
    birddog: ['birddog_b.jpg', 'birddog.jpg'],
    deadbug: ['deadbug_b.jpg', 'deadbug.jpg'],
    sidelying: ['sidelying_b.jpg', 'sidelying.jpg'],
  };
  const candidates = startCandidates[poseKey] || [`${poseKey}.jpg`, `${poseKey}_b.jpg`];
  for (const name of candidates) {
    const fullPath = path.join(EXERCISES_DIR, name);
    if (fs.existsSync(fullPath)) return fullPath;
  }
  const genMalePath = getGeneratedMaleSourceImagePath(poseKey);
  if (fs.existsSync(genMalePath)) {
    try {
      const stat = fs.statSync(genMalePath);
      if (stat.size > 2048) return genMalePath;
    } catch {
      // ignore
    }
  }
  return null;
}

function buildPublicVideoUrl(poseKey: AllowedPoseKey, gender: TrainerGenderKey, mtimeMs: number): string {
  const v = Math.floor(mtimeMs);
  return gender === 'dumar'
    ? `/api/exercise-videos/dumar/${poseKey}.mp4?v=${v}`
    : `/api/exercise-videos/rag/${poseKey}.mp4?v=${v}`;
}

export function listGeneratedExerciseVideosByGender(): {
  rag: Record<string, ExerciseVideoRecord>;
  dumar: Record<string, ExerciseVideoRecord>;
  counts: { rag: number; dumar: number; totalReady: number; totalSlots: number };
} {
  const rag: Record<string, ExerciseVideoRecord> = {};
  const dumar: Record<string, ExerciseVideoRecord> = {};

  for (const gender of ['rag', 'dumar'] as TrainerGenderKey[]) {
    const targetMap = gender === 'dumar' ? dumar : rag;
    for (const poseKey of ALLOWED_EXERCISE_POSES) {
      const filePath = getVideoFilePath(poseKey, gender);
      if (!fs.existsSync(filePath)) continue;
      try {
        const stat = fs.statSync(filePath);
        if (stat.isFile() && stat.size > 1024) {
          targetMap[poseKey] = {
            poseKey,
            gender,
            url: buildPublicVideoUrl(poseKey, gender, stat.mtimeMs),
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
          };
        }
      } catch {
        // Ignore transient stat error
      }
    }
  }

  const ragCount = Object.keys(rag).length;
  const dumarCount = Object.keys(dumar).length;
  return {
    rag,
    dumar,
    counts: {
      rag: ragCount,
      dumar: dumarCount,
      totalReady: ragCount + dumarCount,
      totalSlots: ALLOWED_EXERCISE_POSES.length * 2,
    },
  };
}

export function listGeneratedExerciseVideos(): Record<string, ExerciseVideoRecord> {
  return listGeneratedExerciseVideosByGender().rag;
}

/**
 * Generates a matching 3D monochrome silver-grey/white anatomical male studio
 * reference image for any of the 36 new catalog exercises (using original male squat.jpg
 * as the strict visual style anchor). Original 24 poses return their existing JPG directly.
 */
export async function generateMaleStudioImage(
  poseKey: AllowedPoseKey,
  options?: { force?: boolean },
): Promise<{ poseKey: AllowedPoseKey; filePath: string; sizeBytes: number; cached: boolean }> {
  const existing = getMaleSourceImagePath(poseKey);
  if (existing && !options?.force) {
    const stat = fs.statSync(existing);
    if (stat.size > 2048) {
      return { poseKey, filePath: existing, sizeBytes: stat.size, cached: true };
    }
  }

  ensureDir(MALE60_IMAGES_DIR);
  const outPath = getGeneratedMaleSourceImagePath(poseKey);
  const ai = getImageAi();
  if (!ai) {
    throw new Error('GEMINI_API_KEY lama helin — sawirka raga lama samayn karo.');
  }

  const styleAnchorPath = path.join(EXERCISES_DIR, 'squat.jpg');
  const styleRefBase64 = fs.existsSync(styleAnchorPath)
    ? fs.readFileSync(styleAnchorPath).toString('base64')
    : null;

  const sceneDesc =
    POSE_MALE_STARTING_SCENE[poseKey] ||
    `3/4 studio view of the athletic male 3D anatomical figure positioned cleanly in the starting pose for ${poseKey}`;
  const muscleZones = POSE_MUSCLE_ZONE_NOTES[poseKey];

  const prompt = [
    'Create a clean 3D monochrome silver-grey/white anatomical fitness illustration matching the EXACT visual style, studio lighting, smooth matte grey sculptural finish, dark-charcoal athletic shorts, and plain light grey-blue studio background (#EEF2F6) of the reference style image.',
    `Exercise Pose & Scene: ${sceneDesc}.`,
    `- Athletic male 3D sculpted anatomical mannequin/figure with SMOOTH matte light-grey sculpted face (NO facial muscle striations, calm neutral expression), short matte dark-charcoal hair, wearing simple matte dark-charcoal athletic shorts.`,
    `- Highlight ONLY the active working muscle groups (${muscleZones}) in vivid anatomical striated red (#C83226) seamlessly integrated on the monochrome silver-grey/white anatomical body.`,
    '- Neutral monochrome greyscale palette (#D8DEE6, #9BA5B0, #23272C) with vivid anatomical red ONLY on active muscles. NO real human skin color, NO cartoon lines, NO clutter.',
    '- Centered full body with generous space around head, hands, feet, and equipment. ZERO text, ZERO labels, ZERO logos, ZERO watermarks.',
  ].join('\n');

  const inputParts: Array<
    { type: 'image'; data: string; mime_type: string } | { type: 'text'; text: string }
  > = [];
  if (styleRefBase64) {
    inputParts.push({ type: 'image', data: styleRefBase64, mime_type: 'image/jpeg' });
  }
  inputParts.push({ type: 'text', text: prompt });

  const interaction = await ai.interactions.create({
    model: IMAGE_GEN_MODEL,
    input: inputParts,
    response_format: {
      type: 'image',
      aspect_ratio: '16:9',
    },
    store: false,
  });

  const img = interaction.output_image;
  if (!img?.data) {
    throw new Error(`No male studio image returned for '${poseKey}'.`);
  }

  const imgBuffer = Buffer.from(img.data, 'base64');
  const tmpPath = `${outPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, imgBuffer);
  fs.renameSync(tmpPath, outPath);

  return { poseKey, filePath: outPath, sizeBytes: imgBuffer.length, cached: false };
}

/**
 * Generates a matching modest hijabi 3D monochrome anatomical female studio reference image
 * from the exact male pose JPG (preserving identical pose, angle, background,
 * equipment, and vivid anatomical red active muscle highlight zones).
 */
export async function generateFemaleModestStudioImage(
  poseKey: AllowedPoseKey,
  options?: { force?: boolean },
): Promise<{ poseKey: AllowedPoseKey; filePath: string; sizeBytes: number; cached: boolean }> {
  ensureDir(FEMALE_IMAGES_DIR);
  const outPath = getFemaleSourceImagePath(poseKey);
  if (!options?.force && fs.existsSync(outPath)) {
    const stat = fs.statSync(outPath);
    if (stat.size > 2048) {
      return { poseKey, filePath: outPath, sizeBytes: stat.size, cached: true };
    }
  }

  const ai = getImageAi();
  if (!ai) {
    throw new Error('GEMINI_API_KEY lama helin — sawirka dumarka lama samayn karo.');
  }

  let maleRefPath = getMaleSourceImagePath(poseKey);
  if (!maleRefPath) {
    const generatedMale = await generateMaleStudioImage(poseKey);
    maleRefPath = generatedMale.filePath;
  }

  const refBase64 = fs.readFileSync(maleRefPath).toString('base64');
  const muscleZones = POSE_MUSCLE_ZONE_NOTES[poseKey];

  const prompt = [
    'Keep the EXACT same 3D monochrome silver-grey/white anatomical fitness illustration style, exact lighting, exact camera angle, body pose, mat/equipment placement, and exact plain light grey-blue studio background (#EEF2F6) from this reference male illustration.',
    'Replace the male figure with a respectful, modest female 3D anatomical fitness model matching the exact same visual family:',
    '- SMOOTH matte light-grey sculpted face (NO facial muscle striations, calm neutral sculpted face matching the male reference image).',
    '- Sleek matte dark-charcoal sports hijab neatly covering hair, ears, and neck.',
    '- Loose modest monochrome matte grey long-sleeve athletic tunic top reaching past the hips.',
    '- Loose full-length monochrome matte light-grey/white joggers reaching the ankles, barefoot or sleek sculpted grey-white feet matching the reference.',
    `- Preserve the EXACT same vivid anatomical red striated muscle fiber highlights (#C83226) visible cleanly ONLY on the active working muscle groups (${muscleZones}) directly integrated over the matte grey anatomical attire.`,
    '- Neutral monochrome greyscale palette (#D8DEE6, #9BA5B0, #23272C) with vivid anatomical red ONLY on active muscles. NO green clothing, NO real human skin color, NO cartoon look.',
    '- Centered full body with generous space around head, hands, and feet. ZERO text, ZERO labels, ZERO logos, ZERO watermarks.',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: IMAGE_GEN_MODEL,
    input: [
      { type: 'image', data: refBase64, mime_type: 'image/jpeg' },
      { type: 'text', text: prompt },
    ],
    response_format: {
      type: 'image',
      aspect_ratio: '16:9',
    },
    store: false,
  });

  const img = interaction.output_image;
  if (!img?.data) {
    throw new Error(`No image returned for female '${poseKey}'.`);
  }

  const imgBuffer = Buffer.from(img.data, 'base64');
  const tmpPath = `${outPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, imgBuffer);
  fs.renameSync(tmpPath, outPath);

  return { poseKey, filePath: outPath, sizeBytes: imgBuffer.length, cached: false };
}

// Process-level deduplication keyed by gender:poseKey
const inFlightJobs = new Map<string, Promise<ExerciseVideoRecord & { cached: boolean }>>();

export async function generateExerciseVideoFromOriginalPhoto(
  poseKey: AllowedPoseKey,
  options?: {
    force?: boolean;
    gender?: TrainerGenderKey;
    duration?: '3s' | '4s' | '5s';
    resolution?: '360p' | '720p';
  },
): Promise<ExerciseVideoRecord & { cached: boolean }> {
  const gender: TrainerGenderKey = options?.gender === 'dumar' ? 'dumar' : 'rag';
  const duration = options?.duration || '4s';
  const resolution = options?.resolution || '360p';
  ensureDir(gender === 'dumar' ? FEMALE_VIDEOS_DIR : VIDEOS_DIR);
  const targetPath = getVideoFilePath(poseKey, gender);

  if (!options?.force && fs.existsSync(targetPath)) {
    const stat = fs.statSync(targetPath);
    if (stat.size > 1024) {
      return {
        poseKey,
        gender,
        url: buildPublicVideoUrl(poseKey, gender, stat.mtimeMs),
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
        cached: true,
      };
    }
  }

  const jobKey = `${gender}:${poseKey}`;
  const existingJob = inFlightJobs.get(jobKey);
  if (existingJob) return existingJob;

  const job = (async () => {
    const ai = getMediaBetaAi();
    if (!ai) {
      throw new Error('GEMINI_API_KEY lama helin server-ka — Veo AI lama wici karo.');
    }

    let srcImagePath: string | null = null;
    if (gender === 'dumar') {
      const femalePath = getFemaleSourceImagePath(poseKey);
      if (!fs.existsSync(femalePath)) {
        await generateFemaleModestStudioImage(poseKey);
      }
      srcImagePath = femalePath;
    } else {
      srcImagePath = getMaleSourceImagePath(poseKey);
      if (!srcImagePath) {
        const genMale = await generateMaleStudioImage(poseKey);
        srcImagePath = genMale.filePath;
      }
    }

    if (!srcImagePath || !fs.existsSync(srcImagePath)) {
      throw new Error(`Sawirkii asalka ahaa ee '${poseKey}' (${gender}) lama helin.`);
    }

    const imgBytes = fs.readFileSync(srcImagePath);
    const imgBase64 = imgBytes.toString('base64');
    const motionDescription = POSE_MOTION_PROMPTS[poseKey];
    const modestyRule =
      gender === 'dumar'
        ? '- Keep the EXACT same 3D monochrome silver-grey/white anatomical female figure, smooth grey sculpted face, matte dark-charcoal sports hijab securely covering head/neck, loose modest grey long-sleeve tunic top, loose full-length light-grey pants, vivid red anatomical muscle fiber highlights ONLY on active muscles, mat/equipment, studio lighting, and plain #EEF2F6 studio background.'
        : '- Keep the EXACT same 3D monochrome silver-grey/white anatomical male figure, smooth grey face, body proportions, dark-charcoal shorts, vivid red anatomical muscle highlights ONLY on active muscles, mat/equipment, studio lighting, and exact plain #EEF2F6 studio background from the source image.';

    const prompt = [
      'Animate THIS exact image directly into a clean, realistic, seamless fitness demonstration loop.',
      'CRITICAL RULES:',
      modestyRule,
      '- Keep the camera 100% locked and stationary (no zoom, no pan, no cuts, no camera shake).',
      `- Movement: The figure ${motionDescription}.`,
      '- Natural, realistic human biomechanics and smooth steady tempo.',
      '- NO text, NO captions, NO watermarks, NO logos, NO overlays, NO extra objects.',
    ].join('\n');

    const interaction = await ai.interactions.create(
      {
        model: VEO_VIDEO_MODEL,
        input: [
          {
            type: 'image',
            mime_type: 'image/jpeg',
            data: imgBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: '16:9',
          duration,
          resolution,
        },
      },
      { timeout: 300_000 },
    );

    const videoPart = interaction.output_video;
    let videoBuffer: Buffer;
    if (videoPart?.data) {
      videoBuffer = Buffer.from(videoPart.data, 'base64');
    } else if (videoPart?.uri) {
      const parsedUri = new URL(videoPart.uri);
      if (
        parsedUri.protocol !== 'https:' ||
        parsedUri.hostname !== 'generativelanguage.googleapis.com'
      ) {
        throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
      }
      const upstream = await fetch(parsedUri, {
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
      });
      if (!upstream.ok) {
        throw new Error(`Video download failed: HTTP ${upstream.status}`);
      }
      videoBuffer = Buffer.from(await upstream.arrayBuffer());
    } else {
      throw new Error(
        `Veo AI ma soo celin fiidiyow (status: ${interaction.status ?? 'unknown'}).`,
      );
    }

    if (videoBuffer.length < 1024) {
      throw new Error('Faylka fiidiyowga ee Veo AI soo celiyay wuu madhan yahay.');
    }

    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, videoBuffer);
    fs.renameSync(tmpPath, targetPath);

    const stat = fs.statSync(targetPath);
    return {
      poseKey,
      gender,
      url: buildPublicVideoUrl(poseKey, gender, stat.mtimeMs),
      sizeBytes: stat.size,
      updatedAt: stat.mtime.toISOString(),
      cached: false,
    };
  })();

  inFlightJobs.set(jobKey, job);
  try {
    return await job;
  } finally {
    inFlightJobs.delete(jobKey);
  }
}
