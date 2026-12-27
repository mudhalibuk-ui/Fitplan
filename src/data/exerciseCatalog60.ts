import type { AthleteGender, ExercisePoseKey, MuscleGroupKey } from '../components/workout3d/types';

export type ExerciseCategoryKey =
  | 'upper_body'
  | 'lower_body'
  | 'core'
  | 'cardio'
  | 'recovery'
  | 'football';

export type ExerciseDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type ExerciseGoalKey =
  | 'muscle_gain_male'
  | 'muscle_gain_female'
  | 'fat_loss'
  | 'football'
  | 'general_fitness'
  | 'beginner';

export interface CatalogAnimationSlot {
  videoUrl: string;
  poseKey: ExercisePoseKey;
  defaultMode: 'veo_video' | '3d_live';
}

export interface ExerciseCatalogItem {
  id: number;
  name_so: string;
  name_en: string;
  animation_id: string;
  category: ExerciseCategoryKey;
  target_muscles: MuscleGroupKey[];
  equipment: string;
  difficulty: ExerciseDifficulty;
  goals: ExerciseGoalKey[];
  /** Base 24 poseKey used for legacy JPG posters / fallback cues */
  fallback_pose_key: ExercisePoseKey;
  /** True when a pre-generated male Veo MP4 is bundled on the server */
  has_initial_male_veo: boolean;
  male_animation: CatalogAnimationSlot;
  hijab_female_animation: CatalogAnimationSlot;
  instruction_so: string;
}

export const EXERCISE_CATEGORY_META: Array<{
  key: ExerciseCategoryKey;
  labelSo: string;
  labelEn: string;
  count: number;
}> = [
  { key: 'upper_body', labelSo: 'Jirka Sare', labelEn: 'Upper Body', count: 15 },
  { key: 'lower_body', labelSo: 'Jirka Hoose', labelEn: 'Lower Body', count: 15 },
  { key: 'core', labelSo: 'Caloosha & Dhexda', labelEn: 'Core', count: 10 },
  { key: 'cardio', labelSo: 'Cardio & Fat Loss', labelEn: 'Cardio & Fat Loss', count: 8 },
  { key: 'recovery', labelSo: 'Dabacsanaan', labelEn: 'Flexibility & Recovery', count: 5 },
  { key: 'football', labelSo: 'Football & Athletic', labelEn: 'Football & Athletic', count: 7 },
];

export const EXERCISE_GOAL_META: Array<{
  key: ExerciseGoalKey;
  labelSo: string;
  labelEn: string;
  priorityCategories: ExerciseCategoryKey[];
}> = [
  {
    key: 'muscle_gain_male',
    labelSo: 'Rag – Murqo-dhis',
    labelEn: 'Men – Muscle Gain',
    priorityCategories: ['upper_body', 'lower_body', 'core'],
  },
  {
    key: 'muscle_gain_female',
    labelSo: 'Dumar – Murqo-dhis',
    labelEn: 'Women – Muscle Gain',
    priorityCategories: ['upper_body', 'lower_body', 'core'],
  },
  {
    key: 'fat_loss',
    labelSo: 'Miisaan-dhimis',
    labelEn: 'Fat Loss',
    priorityCategories: ['cardio', 'lower_body', 'upper_body', 'core'],
  },
  {
    key: 'football',
    labelSo: 'Football Players',
    labelEn: 'Football Players',
    priorityCategories: ['football', 'lower_body', 'core'],
  },
  {
    key: 'general_fitness',
    labelSo: 'General Fitness',
    labelEn: 'General Fitness',
    priorityCategories: ['upper_body', 'lower_body', 'core', 'cardio', 'recovery', 'football'],
  },
  {
    key: 'beginner',
    labelSo: 'Bilowga',
    labelEn: 'Beginner',
    priorityCategories: ['lower_body', 'upper_body', 'core', 'recovery', 'cardio'],
  },
];

function buildItem(
  id: number,
  name_so: string,
  name_en: string,
  animation_id: string,
  category: ExerciseCategoryKey,
  target_muscles: MuscleGroupKey[],
  equipment: string,
  difficulty: ExerciseDifficulty,
  goals: ExerciseGoalKey[],
  fallback_pose_key: ExercisePoseKey,
  has_initial_male_veo: boolean,
  instruction_so: string,
): ExerciseCatalogItem {
  return {
    id,
    name_so,
    name_en,
    animation_id,
    category,
    target_muscles,
    equipment,
    difficulty,
    goals,
    fallback_pose_key,
    has_initial_male_veo: true,
    male_animation: {
      videoUrl: `/api/exercise-videos/rag/${animation_id}.mp4`,
      poseKey: fallback_pose_key,
      defaultMode: 'veo_video',
    },
    hijab_female_animation: {
      videoUrl: `/api/exercise-videos/dumar/${animation_id}.mp4`,
      poseKey: fallback_pose_key,
      defaultMode: 'veo_video',
    },
    instruction_so,
  };
}

export const EXERCISE_CATALOG_60: ExerciseCatalogItem[] = [
  // =========================================================================
  // 1. JIRKA SARE – UPPER BODY (15)
  // =========================================================================
  buildItem(1, 'Riixista Dhulka', 'Push-up', 'pushup', 'upper_body', ['chest', 'shoulders', 'arms', 'core'], 'Qalab la’aan', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'fat_loss', 'general_fitness', 'beginner'], 'pushup', true, 'Gacmaha dhig garabka hoostiisa, jirka toosi, xabadka tartiib u deji dhulka kadib kor u soo riix.'),
  buildItem(2, 'Riixista Xabadka', 'Chest Press', 'chestpress', 'upper_body', ['chest', 'shoulders', 'arms'], 'Dumbbell / Machine', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness'], 'chestpress', true, 'Xabadka dushiisa miisaanka kor u riix adigoo dhabarka adkaynaya, tartiibna dib ugu soo deji.'),
  buildItem(3, 'Riixista Garbaha', 'Shoulder Press', 'shoulderpress', 'upper_body', ['shoulders', 'arms', 'core'], 'Dumbbell', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'fat_loss', 'general_fitness'], 'shoulderpress', true, 'Dumbbell-yada heerka garbaha ka billow, si siman madaxa korkiisa ugu riix caloosha oo adag.'),
  buildItem(4, 'Dips – Gacmaha Dambe', 'Tricep Dips', 'dip', 'upper_body', ['arms', 'chest', 'shoulders'], 'Kursi / Bar', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness'], 'dip', true, 'Gacmaha ku qabso geeska kursiga ama bar-ka, xusullada gadaal u laab hoosna u deg 90° kadib kor u soo riix.'),
  buildItem(5, 'Jiidista Sare', 'Lat Pulldown', 'pulldown', 'upper_body', ['back', 'arms'], 'Gym Cable / Band', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness', 'beginner'], 'pulldown', true, 'Xargaha ama bar-ka sare qabso, xabadka kor u qaad, xusullada hoos ugu soo jiid feeraha dhinacooda.'),
  buildItem(6, 'Jiidista Dhabarka', 'Bent-Over Row', 'row', 'upper_body', ['back', 'arms', 'shoulders'], 'Dumbbell / Barbell', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'fat_loss', 'general_fitness'], 'row', true, 'Dhabarka toosan hore u foorari, miisaanka xusullada gadaal ugu soo jiid adigoo garbaha isku tuujinaya.'),
  buildItem(7, 'Laabista Gacmaha', 'Bicep Curl', 'curl', 'upper_body', ['arms'], 'Dumbbell / Band', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness', 'beginner'], 'curl', true, 'Xusullada jirka ku dheji, miisaanka tartiib garbaha ugu soo laab adigoo aan dhexda ruxin.'),
  buildItem(8, 'Qaadista Garbaha Dhinac', 'Lateral Raise', 'lateral', 'upper_body', ['shoulders'], 'Dumbbell', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness', 'beginner'], 'lateral', true, 'Gacmaha dhinacyada tartiib kor ugu qaad ilaa heerka garbaha, hakad yar qabo kadib hoos u soo deji.'),
  buildItem(9, 'Riixista Xabadka Jiifka', 'Bench Press', 'benchpress', 'upper_body', ['chest', 'shoulders', 'arms'], 'Barbell / Bench', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness'], 'chestpress', false, 'Dhabarka ku jiifso kursiga, bar-ka tartiib xabadka u soo deji kadib si xakameysan kor ugu riix.'),
  buildItem(10, 'Riixista Xabadka Xagal Sare', 'Incline Press', 'inclinepress', 'upper_body', ['chest', 'shoulders', 'arms'], 'Incline Bench / Dumbbell', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness'], 'chestpress', false, 'Kursiga xagal yar kor u taag, miisaanka xabadka sare ka riix si kor u siman.'),
  buildItem(11, 'Jiidista Jirka Kor', 'Pull-up', 'pullup', 'upper_body', ['back', 'arms', 'core'], 'Pull-up Bar', 'Advanced', ['muscle_gain_male', 'general_fitness'], 'pulldown', false, 'Bar-ka sare si ballaaran u qabso, garka kor u soo jiid ilaa heerka bar-ka kadib tartiib hoos ugu soo deg.'),
  buildItem(12, 'Riixista Gacmaha Sare', 'Tricep Extension', 'tricepextension', 'upper_body', ['arms'], 'Dumbbell / Cable', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness', 'beginner'], 'dip', false, 'Gacmaha madaxa korkiisa ku qabo, xusullada xasili oo miisaanka gadaal u laab kadib kor u toosi.'),
  buildItem(13, 'Jiidista Gacanta Keliya', 'Single Arm Row', 'singlerow', 'upper_body', ['back', 'arms', 'core'], 'Dumbbell / Bench', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'fat_loss', 'general_fitness', 'beginner'], 'row', false, 'Hal gacan kursiga saar, gacanta kale miisaanka dhexda ugu soo jiid adigoo dhabarka toosinaya.'),
  buildItem(14, 'Kala-furista Xabadka', 'Chest Fly', 'chestfly', 'upper_body', ['chest', 'shoulders'], 'Dumbbell / Cable', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness'], 'chestpress', false, 'Xusullo yar oo jilicsan gacmaha dhinacyada u kala fur kadib xabadka dushiisa isugu soo dhowee.'),
  buildItem(15, 'Qaadista Garbaha Hore', 'Front Raise', 'frontraise', 'upper_body', ['shoulders'], 'Dumbbell', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness', 'beginner'], 'lateral', false, 'Labada gacmood (ama mid mid) hore ugu qaad ilaa heerka garbaha, tartiibna dib ugu soo deji.'),

  // =========================================================================
  // 2. JIRKA HOOSE – LOWER BODY (15)
  // =========================================================================
  buildItem(16, 'Fadhi-Kac', 'Bodyweight Squat', 'squat', 'lower_body', ['quads', 'glutes', 'legs', 'core'], 'Qalab la’aan', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'fat_loss', 'football', 'general_fitness', 'beginner'], 'squat', true, 'Cagaha garabka le’ekee, miskaha gadaal u riix oo hoos u fadhiiso adigoo laabta kor u haya.'),
  buildItem(17, 'Riixista Lugaha', 'Leg Press', 'legpress', 'lower_body', ['quads', 'glutes', 'legs'], 'Gym Machine', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness', 'beginner'], 'legpress', true, 'Cagaha saxanka ku tiiri, jilbaha 90° u laab kadib hore u riix adigoon jilbaha si adag u qufulin.'),
  buildItem(18, 'Tallaabo Hoos', 'Alternating Lunge', 'lunge', 'lower_body', ['quads', 'glutes', 'legs', 'core'], 'Qalab la’aan / Dumbbell', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'fat_loss', 'football', 'general_fitness'], 'lunge', true, 'Hal tallaabo gadaal ama hore u qaad, labada jilib ~90° u laab jirka oo toosan, kadib lugta kale.'),
  buildItem(19, 'Foorarsiga Miskaha', 'Hip Hinge / RDL', 'hinge', 'lower_body', ['glutes', 'back', 'legs'], 'Dumbbell / Barbell', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'football', 'general_fitness'], 'hinge', true, 'Dhabarka toosi, jilbaha wax yar jilci, miskaha gadaal u riix ilaa murqaha dambe fidsamaan.'),
  buildItem(20, 'Qaadista Kubka', 'Calf Raise', 'calfraise', 'lower_body', ['calves', 'legs'], 'Qalab la’aan / Dumbbell', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'football', 'general_fitness', 'beginner'], 'calfraise', true, 'Suulasha kor ugu kac ilaa cidhibta dhulka ka fogaato, hakad yar qabo kadib tartiib u deji.'),
  buildItem(21, 'Fadhi-Kac Culays leh', 'Goblet Squat', 'gobletsquat', 'lower_body', ['quads', 'glutes', 'core', 'legs'], 'Dumbbell / Kettlebell', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'fat_loss', 'general_fitness', 'beginner'], 'squat', false, 'Hal dumbbell xabadka hortiisa ku qabo, hoos u fadhiiso laabta oo toosan kadib kor u soo kac.'),
  buildItem(22, 'Qaadista Miskaha Culays leh', 'Hip Thrust', 'hipthrust', 'lower_body', ['glutes', 'legs', 'core'], 'Barbell / Bench', 'Intermediate', ['muscle_gain_female', 'muscle_gain_male', 'football', 'general_fitness'], 'bridge', false, 'Garbaha kursiga ku tiiri, culayska miskaha saar, kor u riix oo miskaha kor ku tuuji.'),
  buildItem(23, 'Foorarsiga Lugaha', 'Leg Curl', 'legcurl', 'lower_body', ['legs', 'glutes'], 'Machine / Band', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'football', 'general_fitness', 'beginner'], 'hinge', false, 'Lugaha gadaal ugu soo laab adigoo murqaha bowdyaha dambe shaqaysiinaya, tartiibna u fidi.'),
  buildItem(24, 'Toosinta Lugaha', 'Leg Extension', 'legextension', 'lower_body', ['quads', 'legs'], 'Gym Machine', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness', 'beginner'], 'legpress', false, 'Kursiga ku fadhiiso oo lugaha hore u toosi ilaa bowdyuhu adkaadaan, tartiibna dib ugu soo laab.'),
  buildItem(25, 'Kala-furista Bowdyaha', 'Hip Abduction', 'hipabduction', 'lower_body', ['glutes', 'legs'], 'Band / Machine', 'Beginner', ['muscle_gain_female', 'football', 'general_fitness', 'beginner'], 'sidelying', false, 'Lugaha banaanka u kala fur adigoo miskaha dibadda ka adkaynaya, tartiibna dib ugu soo celi.'),
  buildItem(26, 'Isku-soo-dhoweynta Bowdyaha', 'Hip Adduction', 'hipadduction', 'lower_body', ['legs', 'glutes'], 'Band / Machine', 'Beginner', ['muscle_gain_female', 'football', 'general_fitness', 'beginner'], 'sidelying', false, 'Bowdyaha gudaha isugu soo dhowee adigoo si tartiib ah oo xakameysan u tuujinaya.'),
  buildItem(27, 'Tallaabo Kursi Kor', 'Step-up', 'stepup', 'lower_body', ['quads', 'glutes', 'legs'], 'Kursi / Box', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'fat_loss', 'football', 'general_fitness', 'beginner'], 'lunge', false, 'Hal cag kursiga saar, cududda lugtaas kor isugu riix kadib si xakameysan hoos ugu soo deg.'),
  buildItem(28, 'Fadhi-Kac Hal Lug ah', 'Split Squat', 'splitsquat', 'lower_body', ['quads', 'glutes', 'core', 'legs'], 'Qalab la’aan / Dumbbell', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'football', 'general_fitness'], 'lunge', false, 'Hal lug hore dhig midda kalena gadaal, toos hoos ugu deg adigoon jilibka hore gudbin suulka.'),
  buildItem(29, 'Buundada Miskaha Hal Lug', 'Single Leg Glute Bridge', 'singlebridge', 'lower_body', ['glutes', 'core', 'legs'], 'Qalab la’aan / Mat', 'Intermediate', ['muscle_gain_female', 'muscle_gain_male', 'football', 'general_fitness'], 'bridge', false, 'Hal lug kor u qaad, midda kale dhulka ku adkee oo miskaha toos kor ugu soo riix.'),
  buildItem(30, 'Foorarsiga Lugaha Toosan', 'Single Leg Romanian Deadlift', 'singlerdl', 'lower_body', ['glutes', 'legs', 'core', 'back'], 'Dumbbell / Qalab la’aan', 'Advanced', ['football', 'muscle_gain_male', 'muscle_gain_female', 'general_fitness'], 'hinge', false, 'Hal lug ku istaag, lugta kale gadaal u fidi adigoo dhabarka toosan hore u foorarinaya.'),

  // =========================================================================
  // 3. CALOOSHA & DHEXDA – CORE (10)
  // =========================================================================
  buildItem(31, 'Plank', 'Forearm Plank', 'plank', 'core', ['core', 'shoulders'], 'Mat / Qalab la’aan', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'fat_loss', 'football', 'general_fitness', 'beginner'], 'plank', true, 'Xusullada dhulka saar, jirka oo dhan hal xariiq ka dhig oo caloosha adkee adigoo neefsanaya.'),
  buildItem(32, 'Qaadista Miskaha', 'Glute Bridge', 'bridge', 'core', ['glutes', 'core', 'back'], 'Mat / Qalab la’aan', 'Beginner', ['muscle_gain_female', 'muscle_gain_male', 'general_fitness', 'beginner'], 'bridge', true, 'Dhabarka u seexo, jilbaha laab, miskaha kor u qaad oo ilbiriqsi ku tuuji.'),
  buildItem(33, 'Bird Dog', 'Bird Dog', 'birddog', 'core', ['core', 'back', 'glutes'], 'Mat / Qalab la’aan', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'football', 'general_fitness', 'beginner'], 'birddog', true, 'Gacmaha iyo jilbaha dhulka saar, isku mar fidi hal gacan iyo lugta lidka ah.'),
  buildItem(34, 'Dead Bug', 'Dead Bug', 'deadbug', 'core', ['core'], 'Mat / Qalab la’aan', 'Beginner', ['muscle_gain_male', 'muscle_gain_female', 'football', 'general_fitness', 'beginner'], 'deadbug', true, 'Dhabarka dhulka ku dheji, isku mar fidi gacan iyo lug iska soo horjeeda adigoon dhabarka qaadin.'),
  buildItem(35, 'Qaadista Lugta Dhinac', 'Side-Lying Leg Lift', 'sidelying', 'core', ['glutes', 'legs', 'core'], 'Mat / Qalab la’aan', 'Beginner', ['muscle_gain_female', 'general_fitness', 'beginner'], 'sidelying', true, 'Dhinaca u seexo, lugta sare si tartiib ah kor ugu qaad adigoo dhexda xasilinaya.'),
  buildItem(36, 'Baaskiilka Caloosha', 'Bicycle Core', 'bike', 'core', ['core', 'quads', 'legs'], 'Mat / Qalab la’aan', 'Intermediate', ['fat_loss', 'football', 'muscle_gain_male', 'muscle_gain_female', 'general_fitness'], 'bike', true, 'Dhabarka ku jiifso, isku soo dhowee xusulkii iyo jilibkii lidka ah adigoo tartiib u beddelaya.'),
  buildItem(37, 'Plank Dhinac', 'Side Plank', 'sideplank', 'core', ['core', 'shoulders'], 'Mat / Qalab la’aan', 'Intermediate', ['football', 'muscle_gain_male', 'muscle_gain_female', 'general_fitness'], 'plank', false, 'Hal xusul dhinaca ku tiiri, miskaha kor u qaad oo jirka dhinac toosan ku hay.'),
  buildItem(38, 'Qaadista Lugaha Jiifka', 'Lying Leg Raise', 'legraise', 'core', ['core'], 'Mat / Qalab la’aan', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'fat_loss', 'general_fitness'], 'deadbug', false, 'Dhabarka u seexo, lugaha oo toosan tartiib kor ugu qaad 90°, si xakameysanna hoos ugu soo deji.'),
  buildItem(39, 'Taabashada Ciribta', 'Heel Touches', 'heeltouches', 'core', ['core'], 'Mat / Qalab la’aan', 'Beginner', ['fat_loss', 'muscle_gain_female', 'general_fitness', 'beginner'], 'deadbug', false, 'Dhabarka u seexo, garbaha yar qaad oo dhinac walba u leexo si aad ciribta u taabato.'),
  buildItem(40, 'Jiidista Xargaha Caloosha', 'Cable Crunch', 'cablecrunch', 'core', ['core'], 'Gym Cable', 'Intermediate', ['muscle_gain_male', 'muscle_gain_female', 'general_fitness'], 'catcow', false, 'Jilbaha dhulka dhig, xadhigga sare qabso oo dhexda caloosha ka laab adigoon qoorta jiidin.'),

  // =========================================================================
  // 4. CARDIO & FAT LOSS (8)
  // =========================================================================
  buildItem(41, 'Socod Degdeg ah', 'Brisk Walk', 'walk', 'cardio', ['legs', 'calves'], 'Qalab la’aan', 'Beginner', ['fat_loss', 'general_fitness', 'beginner'], 'walk', true, 'U soco si firfircoon oo joogto ah, gacmaha rux oo neefsigaaga si dabiici ah u maamul.'),
  buildItem(42, 'Boodista Gacmaha iyo Lugaha', 'Jumping Jacks', 'jumpingjacks', 'cardio', ['legs', 'shoulders', 'core'], 'Qalab la’aan', 'Beginner', ['fat_loss', 'football', 'general_fitness', 'beginner'], 'walk', false, 'Isku mar kala fur lugaha gacmahana kor u qaad, kadib degdeg isugu soo celi.'),
  buildItem(43, 'Orodka Jilbaha Kor', 'High Knees', 'highknees', 'cardio', ['core', 'quads', 'legs'], 'Qalab la’aan', 'Intermediate', ['fat_loss', 'football', 'general_fitness'], 'walk', false, 'Meeshaada ku orod adigoo jilbaha si degdeg ah ugu qaadaya ilaa heerka miskaha.'),
  buildItem(44, 'Fuulista Buurta', 'Mountain Climbers', 'mountainclimbers', 'cardio', ['core', 'shoulders', 'legs'], 'Mat / Qalab la’aan', 'Intermediate', ['fat_loss', 'football', 'general_fitness'], 'plank', false, 'Qaabka push-up-ka gal, jilbaha si degdeg ah xabadka ugu soo qaad mid mid.'),
  buildItem(45, 'Boodista Xadhigga', 'Jump Rope', 'jumprope', 'cardio', ['calves', 'legs', 'shoulders'], 'Xadhig / Qalab la’aan', 'Intermediate', ['fat_loss', 'football', 'general_fitness'], 'calfraise', false, 'Suulasha kor ugu bood bood si khafiif ah adigoo curcurka wareejinaya.'),
  buildItem(46, 'Burpee', 'Burpee', 'burpee', 'cardio', ['legs', 'chest', 'core', 'shoulders'], 'Qalab la’aan', 'Advanced', ['fat_loss', 'football', 'general_fitness'], 'squat', false, 'Hoos u fadhiiso, lugaha gadaal u tuur (plank), soo celi oo kor u bood.'),
  buildItem(47, 'Socodka Jaranjarada', 'Stair Climbing', 'stairclimbing', 'cardio', ['quads', 'glutes', 'calves', 'legs'], 'Jaranjaro / Step', 'Intermediate', ['fat_loss', 'general_fitness'], 'walk', false, 'Si joogto ah oo deggan u fuul uguna soo deg jaranjarada adigoo dhabarka toosinaya.'),
  buildItem(48, 'Orodka Meesha', 'Jogging in Place', 'jogging', 'cardio', ['legs', 'calves'], 'Qalab la’aan', 'Beginner', ['fat_loss', 'general_fitness', 'beginner'], 'walk', false, 'Meeshaada ku orod xawaare dhexdhexaad ah adigoo gacmaha dhinacyada ku ruxaya.'),

  // =========================================================================
  // 5. DABACSANAAN & SOO-KABASHO – FLEXIBILITY & RECOVERY (5)
  // =========================================================================
  buildItem(49, 'Kala-fidin Jirka oo Dhan', 'Full Body Stretch', 'stretch', 'recovery', ['back', 'shoulders', 'core'], 'Mat / Qalab la’aan', 'Beginner', ['general_fitness', 'beginner', 'football', 'fat_loss', 'muscle_gain_male', 'muscle_gain_female'], 'stretch', true, 'Gacmaha kor u fidi, si tartiib ah dhinac walba ugu fidi adigoo neef dheer qaadanaya.'),
  buildItem(50, 'Neefsasho Qoto Dheer', 'Deep Breathing', 'breathing', 'recovery', ['core', 'chest'], 'Qalab la’aan', 'Beginner', ['general_fitness', 'beginner', 'fat_loss'], 'breathing', true, 'Sanka ka qaado neef dheer 4 ilbiriqsi, qabo 2s, tartiibna afka uga soo saar 6 ilbiriqsi.'),
  buildItem(51, 'Cat-Cow – Dhabar Dabcin', 'Cat-Cow Stretch', 'catcow', 'recovery', ['back', 'core'], 'Mat / Qalab la’aan', 'Beginner', ['general_fitness', 'beginner', 'football'], 'catcow', true, 'Gacmaha iyo jilbaha dhulka saar; mar dhabarka kor u qallooci marna hoos u fidi.'),
  buildItem(52, 'Wareejinta Dhexda', 'Torso Twist', 'twist', 'recovery', ['core', 'back'], 'Qalab la’aan', 'Beginner', ['general_fitness', 'beginner', 'football'], 'twist', true, 'Miskaha xasili, jirka sare si tartiib ah mar bidix mar midig ugu wareeji.'),
  buildItem(53, 'Kala-fidinta Muruqa Bowdyaha Dambe', 'Hamstring Stretch', 'hamstringstretch', 'recovery', ['legs', 'back', 'glutes'], 'Mat / Qalab la’aan', 'Beginner', ['football', 'general_fitness', 'beginner'], 'hinge', false, 'Hal lug hore u fidi adigoo jilibka toosanaya, tartiib hore u foorarso ilaa fidin khafiif ah dareento.'),

  // =========================================================================
  // 6. FOOTBALL & ATHLETIC PERFORMANCE (7)
  // =========================================================================
  buildItem(54, 'Orod Xawaare Sare', 'Sprint', 'sprint', 'football', ['quads', 'glutes', 'calves', 'legs'], 'Garoon / Qalab la’aan', 'Advanced', ['football', 'fat_loss'], 'walk', false, 'Xawaare sare hore u orod 15–30 mitir adigoo gacmaha si xoog leh u ruxaya.'),
  buildItem(55, 'Orodka Jiho Beddelka', 'Agility Cone Drill', 'agility', 'football', ['legs', 'core', 'calves'], 'Cones / Qalab la’aan', 'Intermediate', ['football'], 'walk', false, 'Si degdeg ah jihooyinka u beddel adigoo miskaha hoos u haya oo dheellitirka ilaalinaya.'),
  buildItem(56, 'Tallaabo Dhinac-dhinac', 'Lateral Shuffle', 'lateralshuffle', 'football', ['quads', 'glutes', 'legs'], 'Qalab la’aan', 'Intermediate', ['football', 'fat_loss'], 'squat', false, 'Jilbaha wax yar laab, si degdeg ah dhinac u soco bidix iyo midig adigoon cagaha isku dul qaadin.'),
  buildItem(57, 'Boodista Fadhi-Kaca', 'Squat Jump', 'squatjump', 'football', ['quads', 'glutes', 'calves', 'legs'], 'Qalab la’aan', 'Advanced', ['football', 'fat_loss'], 'squat', false, 'Hoos u fadhiiso kadib si xoog leh kor ugu bood oo si jilicsan dhulka ugu soo deg.'),
  buildItem(58, 'Boodista Hal Lug', 'Single Leg Hop', 'singleleghop', 'football', ['calves', 'quads', 'glutes', 'legs'], 'Qalab la’aan', 'Intermediate', ['football'], 'calfraise', false, 'Hal lug ku bood bood si xakameysan, ku deg si deggan kadib lugta kale u beddel.'),
  buildItem(59, 'Orodka Dib-u-noqoshada', 'Shuttle Run', 'shuttlerun', 'football', ['legs', 'calves', 'core'], 'Cones / Garoon', 'Advanced', ['football', 'fat_loss'], 'walk', false, 'Laba calaamad u dhex orod si degdeg ah adigoo taabanaya oo isla markiiba dib u soo noqonaya.'),
  buildItem(60, 'Isu-dheellitirka Hal Lug', 'Single Leg Balance', 'singlelegbalance', 'football', ['core', 'glutes', 'calves', 'legs'], 'Qalab la’aan', 'Beginner', ['football', 'beginner', 'general_fitness'], 'calfraise', false, 'Hal lug ku istaag 20–30 ilbiriqsi adigoo indhaha hore u haya oo canqawga adkaynaya.'),
];

export function getCatalogExerciseByAnimationId(animationId: string): ExerciseCatalogItem | undefined {
  const clean = String(animationId || '').trim().toLowerCase();
  return EXERCISE_CATALOG_60.find((item) => item.animation_id === clean);
}

export function recommendExercisesForGoal(
  goal: ExerciseGoalKey,
  gender: AthleteGender = 'rag',
): ExerciseCatalogItem[] {
  const resolvedGoal: ExerciseGoalKey =
    goal === 'muscle_gain_male' || goal === 'muscle_gain_female'
      ? gender === 'dumar'
        ? 'muscle_gain_female'
        : 'muscle_gain_male'
      : goal;
  const meta = EXERCISE_GOAL_META.find((g) => g.key === resolvedGoal);
  const matching = EXERCISE_CATALOG_60.filter((item) => {
    if (resolvedGoal === 'beginner') return item.difficulty === 'Beginner';
    if (resolvedGoal === 'general_fitness') return true;
    return item.goals.includes(resolvedGoal);
  });
  if (!meta) return matching;
  const order = new Map(meta.priorityCategories.map((cat, idx) => [cat, idx]));
  return [...matching].sort((a, b) => {
    const ca = order.get(a.category) ?? 99;
    const cb = order.get(b.category) ?? 99;
    if (ca !== cb) return ca - cb;
    return a.id - b.id;
  });
}

const VALID_ANIMATION_IDS = new Set<string>(EXERCISE_CATALOG_60.map((e) => e.animation_id));

/**
 * Resolves any legacy poseKey or Somali/English exercise name to the closest exact
 * 60-exercise `animation_id` so all 120 AI videos & 120 3D images match seamlessly.
 */
export function resolveExerciseAnimationId(
  rawPoseKey?: string | null,
  exerciseNameFallback?: string | null,
): string {
  const cleanKey = String(rawPoseKey || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  if (VALID_ANIMATION_IDS.has(cleanKey)) return cleanKey;

  const combined = `${String(rawPoseKey || '')} ${String(exerciseNameFallback || '')}`
    .trim()
    .toLowerCase();

  // Check exact multi-word / Somali-English aliases BEFORE broad substring fallback
  if (/cat[\s_-]*cow|dhabar\s*dabcin|mobility/.test(combined)) return 'catcow';
  if (/hamstring/.test(combined)) return 'hamstringstretch';
  if (/breath|neef/.test(combined)) return 'breathing';
  if (/twist|dhexda|wareejin/.test(combined)) return 'twist';
  if (/stretch|kala[\s_-]*fidi|fidin/.test(combined)) return 'stretch';

  // Check exact animation_id substring match (longest ids first)
  const sortedIds = [...EXERCISE_CATALOG_60].map((e) => e.animation_id).sort((a, b) => b.length - a.length);
  for (const id of sortedIds) {
    if (cleanKey.includes(id)) return id;
  }
  if (/burpee/.test(combined)) return 'burpee';
  if (/jumping\s*jack|boodista\s*gacmaha/.test(combined)) return 'jumpingjacks';
  if (/high\s*knee|jilbaha\s*kor/.test(combined)) return 'highknees';
  if (/mountain\s*climb|buurta/.test(combined)) return 'mountainclimbers';
  if (/jump\s*rope|xadhig/.test(combined)) return 'jumprope';
  if (/stair|jaranjaro/.test(combined)) return 'stairclimbing';
  if (/jog/.test(combined)) return 'jogging';
  if (/sprint|xawaare/.test(combined)) return 'sprint';
  if (/agility|cone|jiho\s*beddel/.test(combined)) return 'agility';
  if (/shuffle/.test(combined)) return 'lateralshuffle';
  if (/squat\s*jump/.test(combined)) return 'squatjump';
  if (/single.*hop|hal\s*lug.*bood/.test(combined)) return 'singleleghop';
  if (/shuttle/.test(combined)) return 'shuttlerun';
  if (/single.*balance|dheellitir/.test(combined)) return 'singlelegbalance';
  if (/hip\s*thrust/.test(combined)) return 'hipthrust';
  if (/goblet/.test(combined)) return 'gobletsquat';
  if (/split\s*squat/.test(combined)) return 'splitsquat';
  if (/step[\s_-]*up|kursi\s*kor/.test(combined)) return 'stepup';
  if (/leg\s*curl/.test(combined)) return 'legcurl';
  if (/leg\s*extension/.test(combined)) return 'legextension';
  if (/abduct/.test(combined)) return 'hipabduction';
  if (/adduct/.test(combined)) return 'hipadduction';
  if (/single.*rdl/.test(combined)) return 'singlerdl';
  if (/single.*bridge/.test(combined)) return 'singlebridge';
  if (/side\s*plank/.test(combined)) return 'sideplank';
  if (/leg\s*raise/.test(combined)) return 'legraise';
  if (/heel\s*touch|ciribta/.test(combined)) return 'heeltouches';
  if (/cable\s*crunch/.test(combined)) return 'cablecrunch';
  if (/bench\s*press/.test(combined)) return 'benchpress';
  if (/incline\s*press/.test(combined)) return 'inclinepress';
  if (/pull[\s_-]*up/.test(combined)) return 'pullup';
  if (/tricep\s*ext/.test(combined)) return 'tricepextension';
  if (/single.*row/.test(combined)) return 'singlerow';
  if (/chest\s*fly|kala[\s_-]*furista\s*xabadka/.test(combined)) return 'chestfly';
  if (/front\s*raise/.test(combined)) return 'frontraise';
  if (/push[\s_-]*up|riixista\s*dhulka/.test(combined)) return 'pushup';
  if (/chest\s*press|riixista\s*xabadka/.test(combined)) return 'chestpress';
  if (/shoulder\s*press|garbaha/.test(combined)) return 'shoulderpress';
  if (/dip/.test(combined)) return 'dip';
  if (/pulldown|jiidista\s*sare/.test(combined)) return 'pulldown';
  if (/row|dhabarka/.test(combined)) return 'row';
  if (/curl|bicep/.test(combined)) return 'curl';
  if (/lateral/.test(combined)) return 'lateral';
  if (/leg\s*press/.test(combined)) return 'legpress';
  if (/lunge|tallaabo/.test(combined)) return 'lunge';
  if (/hinge|rdl|foorarsi/.test(combined)) return 'hinge';
  if (/calf|kubka/.test(combined)) return 'calfraise';
  if (/plank/.test(combined)) return 'plank';
  if (/bridge|buundada|miskaha/.test(combined)) return 'bridge';
  if (/bird\s*dog/.test(combined)) return 'birddog';
  if (/dead\s*bug/.test(combined)) return 'deadbug';
  if (/side[\s_-]*lying/.test(combined)) return 'sidelying';
  if (/bike|baaskiil|bicycle/.test(combined)) return 'bike';
  if (/walk|socod|march/.test(combined)) return 'walk';
  if (/squat|fadhi[\s_-]*kac/.test(combined)) return 'squat';

  return 'squat';
}

export function resolveGenderedExerciseImageUrl(
  rawPoseKey?: string | null,
  gender: AthleteGender = 'rag',
  exerciseNameFallback?: string | null,
): string {
  const animId = resolveExerciseAnimationId(rawPoseKey, exerciseNameFallback);
  const g: AthleteGender = gender === 'dumar' ? 'dumar' : 'rag';
  return `/api/exercise-images/${g}/${animId}.jpg`;
}

export function resolveGenderedExerciseVideoUrl(
  rawPoseKey?: string | null,
  gender: AthleteGender = 'rag',
  exerciseNameFallback?: string | null,
): string {
  const animId = resolveExerciseAnimationId(rawPoseKey, exerciseNameFallback);
  const g: AthleteGender = gender === 'dumar' ? 'dumar' : 'rag';
  return `/api/exercise-videos/${g}/${animId}.mp4`;
}

export interface SmartDailyExerciseDraft {
  id: string;
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  poseKey: string;
  catalogId: number;
  category: ExerciseCategoryKey;
  equipment: string;
  instructionSo: string;
}

/**
 * Generates a balanced, deterministic daily workout from all 60 catalog exercises
 * tailored to the user's goal, gender, and day number.
 */
export function buildSmartDailyWorkoutFrom60(
  goal: ExerciseGoalKey,
  dayNum: number,
  gender: AthleteGender = 'rag',
  count = 6,
): SmartDailyExerciseDraft[] {
  const safeDay = Math.max(1, Math.floor(dayNum || 1));
  const byCategory = (cat: ExerciseCategoryKey) =>
    EXERCISE_CATALOG_60.filter((e) => e.category === cat && (goal !== 'beginner' || e.difficulty === 'Beginner'));

  const pick = (pool: ExerciseCatalogItem[], offset: number, fallbackCat: ExerciseCategoryKey) => {
    const list = pool.length > 0 ? pool : EXERCISE_CATALOG_60.filter((e) => e.category === fallbackCat);
    if (list.length === 0) return EXERCISE_CATALOG_60[0];
    return list[(safeDay * 2 + offset) % list.length];
  };

  let picked: ExerciseCatalogItem[] = [];
  if (goal === 'football') {
    picked = [
      pick(byCategory('football'), 0, 'football'),
      pick(byCategory('football'), 3, 'football'),
      pick(byCategory('lower_body'), 1, 'lower_body'),
      pick(byCategory('lower_body'), 4, 'lower_body'),
      pick(byCategory('core'), 2, 'core'),
      pick(byCategory('recovery'), 0, 'recovery'),
    ];
  } else if (goal === 'fat_loss') {
    picked = [
      pick(byCategory('cardio'), 0, 'cardio'),
      pick(byCategory('lower_body'), 1, 'lower_body'),
      pick(byCategory('upper_body'), 2, 'upper_body'),
      pick(byCategory('cardio'), 4, 'cardio'),
      pick(byCategory('core'), 3, 'core'),
      pick(byCategory('recovery'), 1, 'recovery'),
    ];
  } else if (goal === 'muscle_gain_male' || goal === 'muscle_gain_female') {
    const isFemale = gender === 'dumar' || goal === 'muscle_gain_female';
    const focus = safeDay % 3;
    if (focus === 1) {
      // Upper focus
      picked = [
        pick(byCategory('upper_body'), 0, 'upper_body'),
        pick(byCategory('upper_body'), 3, 'upper_body'),
        pick(byCategory('upper_body'), 6, 'upper_body'),
        pick(byCategory('upper_body'), 9, 'upper_body'),
        pick(byCategory('core'), 1, 'core'),
        pick(byCategory('recovery'), 0, 'recovery'),
      ];
    } else if (focus === 2) {
      // Lower focus
      picked = [
        pick(byCategory('lower_body'), isFemale ? 6 : 0, 'lower_body'),
        pick(byCategory('lower_body'), isFemale ? 9 : 3, 'lower_body'),
        pick(byCategory('lower_body'), 5, 'lower_body'),
        pick(byCategory('lower_body'), 8, 'lower_body'),
        pick(byCategory('core'), 4, 'core'),
        pick(byCategory('recovery'), 2, 'recovery'),
      ];
    } else {
      // Full body + core
      picked = [
        pick(byCategory('lower_body'), 2, 'lower_body'),
        pick(byCategory('upper_body'), 2, 'upper_body'),
        pick(byCategory('lower_body'), 7, 'lower_body'),
        pick(byCategory('upper_body'), 7, 'upper_body'),
        pick(byCategory('core'), 0, 'core'),
        pick(byCategory('core'), 5, 'core'),
      ];
    }
  } else {
    // general_fitness or beginner
    picked = [
      pick(byCategory('lower_body'), 0, 'lower_body'),
      pick(byCategory('upper_body'), 1, 'upper_body'),
      pick(byCategory('core'), 2, 'core'),
      pick(byCategory('cardio'), 1, 'cardio'),
      pick(byCategory('lower_body'), 4, 'lower_body'),
      pick(byCategory('recovery'), 0, 'recovery'),
    ];
  }

  // Deduplicate by animation_id
  const unique: ExerciseCatalogItem[] = [];
  const seen = new Set<string>();
  for (const item of picked) {
    if (!seen.has(item.animation_id)) {
      seen.add(item.animation_id);
      unique.push(item);
    }
  }
  const fallbackPool = recommendExercisesForGoal(goal, gender);
  for (const item of fallbackPool) {
    if (unique.length >= count) break;
    if (!seen.has(item.animation_id)) {
      seen.add(item.animation_id);
      unique.push(item);
    }
  }

  return unique.slice(0, count).map((item, idx) => {
    const sets =
      item.category === 'recovery' ? 2 : goal === 'beginner' ? 2 : item.difficulty === 'Advanced' ? 3 : 3;
    const reps =
      item.category === 'cardio'
        ? '30–45 ilbiriqsi'
        : item.category === 'recovery'
          ? '30 ilbiriqsi'
          : item.animation_id === 'plank' || item.animation_id === 'sideplank' || item.animation_id === 'singlelegbalance'
            ? '25–40 ilbiriqsi'
            : goal === 'fat_loss'
              ? '12–15 reps'
              : '10–12 reps';
    const restSec = item.category === 'recovery' ? 30 : item.category === 'cardio' ? 40 : 60;
    return {
      id: `ai60_${safeDay}_${idx}_${item.animation_id}`,
      name: `${item.name_so} (${item.name_en})`,
      sets,
      reps,
      restSec,
      poseKey: item.animation_id,
      catalogId: item.id,
      category: item.category,
      equipment: item.equipment,
      instructionSo: item.instruction_so,
    };
  });
}
