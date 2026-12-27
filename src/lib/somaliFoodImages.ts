/**
 * FitPlan Somalia — Semantic Somali Food & Exercise Image Mapping
 *
 * Maps every Somali food, recipe, clinical compound plate, and exercise pose
 * to an authentic, realistic, context-matched photograph — never reusing one
 * generic photo across unrelated meals.
 */

import { resolveGenderedExerciseImageUrl } from '../data/exerciseCatalog60';
import canjeeroEggsImg from '../assets/images/meal_canjeero_eggs_1797265051243.jpg';
import oatsBeansImg from '../assets/images/meal_oats_beans_1797265052025.jpg';
import riceChickenImg from '../assets/images/meal_rice_chicken_1797265051571.jpg';
import lightDinnerImg from '../assets/images/meal_light_dinner_1797265053636.jpg';
import somaliGrilledFishImg from '../assets/images/somali_grilled_fish_1798132987154.jpg';
import somaliLiverRootiImg from '../assets/images/somali_liver_rooti_1798132988114.jpg';
import somaliSoorStewImg from '../assets/images/somali_soor_stew_1798132988674.jpg';
import somaliBulgurChickenImg from '../assets/images/somali_bulgur_chicken_1798132988829.jpg';
import somaliSaladAvocadoImg from '../assets/images/somali_salad_avocado_1798132989253.jpg';
import somaliRootiEggsImg from '../assets/images/somali_rooti_eggs_1798132991215.jpg';
import workoutStrengthImg from '../assets/images/workout_strength_core_1797265053907.jpg';
import workoutCardioImg from '../assets/images/workout_cardio_recovery_1797265054556.jpg';

const SOMALI_PASTA_IMG = '/assets/hero/somali-pasta.jpg';
const SOMALI_MUUFO_IMG = '/assets/hero/somali-muufo.jpg';
const SOMALI_LUNCH_IMG = '/assets/hero/somali-lunch.jpg';

export interface FoodImageInput {
  id?: string;
  title?: string;
  englishName?: string;
  plateType?: string;
  slot?: string;
  ingredientRows?: Array<{ id?: string; name?: string }>;
}

export interface ResolvedFoodImage {
  src: string;
  altSo: string;
  altEn: string;
  categoryKey: string;
}

function matchFoodImageFromText(
  haystack: string,
  entry: FoodImageInput | null | undefined,
): ResolvedFoodImage | null {
  if (!haystack.trim()) return null;

  // 1. Canjeero / Laxoox (must precede 'qamadi' / 'galley' grain keywords)
  if (haystack.includes('canjeero') || haystack.includes('laxoox') || haystack.includes('injera')) {
    return {
      src: canjeeroEggsImg,
      altSo: entry?.title || 'Canjeero Soomaali iyo ukun la dubay',
      altEn: entry?.englishName || 'Somali canjeero and eggs',
      categoryKey: 'canjeero',
    };
  }

  // 2. Liver / Beer (goat, camel, beef liver)
  if (haystack.includes('beer') || haystack.includes('liver')) {
    return {
      src: somaliLiverRootiImg,
      altSo: entry?.title || 'Beer iyo rooti qamadi Soomaali',
      altEn: entry?.englishName || 'Somali sautéed liver with whole-wheat flatbread',
      categoryKey: 'liver',
    };
  }

  // 3. Grilled fish / Kalluun / Malay / Tuna
  if (
    haystack.includes('kalluun') ||
    haystack.includes('malay') ||
    haystack.includes('fish') ||
    haystack.includes('tuna') ||
    haystack.includes('salmoon') ||
    haystack.includes('salmon')
  ) {
    return {
      src: somaliGrilledFishImg,
      altSo: entry?.title || 'Kalluun la dubay, ansalaato iyo liin',
      altEn: entry?.englishName || 'Grilled Somali fish with salad and lime',
      categoryKey: 'fish',
    };
  }

  // 4. Somali Pasta / Baasto / Makarooni
  if (
    haystack.includes('baasto') ||
    haystack.includes('pasta') ||
    haystack.includes('makarooni') ||
    haystack.includes('spaghetti')
  ) {
    return {
      src: SOMALI_PASTA_IMG,
      altSo: entry?.title || 'Baasto Soomaali iyo suugo hilib',
      altEn: entry?.englishName || 'Somali pasta with spiced meat sauce',
      categoryKey: 'pasta',
    };
  }

  // 5. Muufo / Sabaayad
  if (haystack.includes('muufo') || haystack.includes('sabaayad') || haystack.includes('chapati')) {
    return {
      src: SOMALI_MUUFO_IMG,
      altSo: entry?.title || 'Muufo Soomaali oo nafaqo leh',
      altEn: entry?.englishName || 'Traditional Somali muufo meal',
      categoryKey: 'muufo',
    };
  }

  // 6. Soor / Galley / Cornmeal
  if (
    haystack.includes('soor') ||
    haystack.includes('galley') ||
    haystack.includes('cornmeal') ||
    haystack.includes('mishaari')
  ) {
    return {
      src: somaliSoorStewImg,
      altSo: entry?.title || 'Soor Soomaali iyo suqaar khudaar leh',
      altEn: entry?.englishName || 'Traditional Somali soor with lean stew',
      categoryKey: 'soor',
    };
  }

  // 7. Oats / Boorash / Beans / Digir / Fuul / Cambuulo / Lentils
  if (
    haystack.includes('boorash') ||
    haystack.includes('oats') ||
    haystack.includes('oatmeal') ||
    haystack.includes('fuul') ||
    haystack.includes('digir') ||
    haystack.includes('cambuulo') ||
    haystack.includes('garow') ||
    haystack.includes('misir') ||
    haystack.includes('beans') ||
    haystack.includes('lentil')
  ) {
    return {
      src: oatsBeansImg,
      altSo: entry?.title || 'Boorash / Digir nafaqo leh',
      altEn: entry?.englishName || 'Nutritious Somali oats or beans bowl',
      categoryKey: 'oats_beans',
    };
  }

  // 8. Whole-wheat Rooti / Bread + Eggs (must precede 'qamadi' bulgur check)
  if (haystack.includes('rooti') || haystack.includes('bread')) {
    return {
      src: somaliRootiEggsImg,
      altSo: entry?.title || 'Rooti qamadi iyo ukun la dubay',
      altEn: entry?.englishName || 'Somali whole-wheat bread and cooked eggs',
      categoryKey: 'rooti_eggs',
    };
  }

  // 9. Bulgur / Qamadi pilaf
  if (haystack.includes('bulgur') || haystack.includes('qamadi') || haystack.includes('cracked wheat')) {
    return {
      src: somaliBulgurChickenImg,
      altSo: entry?.title || 'Qamadi / Bulgur iyo digaag la dubay',
      altEn: entry?.englishName || 'Somali bulgur pilaf with grilled chicken and salad',
      categoryKey: 'bulgur',
    };
  }

  // 10. Bariis / Rice / Iskukaris / Surbiyaan
  if (
    haystack.includes('bariis') ||
    haystack.includes('rice') ||
    haystack.includes('iskukaris') ||
    haystack.includes('surbiyaan')
  ) {
    if (
      haystack.includes('geel') ||
      haystack.includes('lo') ||
      haystack.includes('ari') ||
      haystack.includes('meat') ||
      haystack.includes('beef') ||
      haystack.includes('goat')
    ) {
      return {
        src: SOMALI_LUNCH_IMG,
        altSo: entry?.title || 'Bariis Soomaali iyo hilib nadiif ah',
        altEn: entry?.englishName || 'Somali spiced rice and tender lean meat',
        categoryKey: 'rice_meat',
      };
    }
    return {
      src: riceChickenImg,
      altSo: entry?.title || 'Bariis iyo digaag la dubay',
      altEn: entry?.englishName || 'Somali rice and grilled chicken',
      categoryKey: 'rice_chicken',
    };
  }

  // 11. Eggs (standalone egg dishes)
  if (haystack.includes('ukun') || haystack.includes('egg')) {
    return {
      src: somaliRootiEggsImg,
      altSo: entry?.title || 'Ukun la dubay iyo rooti qamadi',
      altEn: entry?.englishName || 'Cooked eggs with Somali whole-wheat bread',
      categoryKey: 'rooti_eggs',
    };
  }

  // 12. Salad / Vegetables / Avocado / Ansalaato
  if (
    haystack.includes('ansalaato') ||
    haystack.includes('salad') ||
    haystack.includes('avocado') ||
    haystack.includes('afokaado') ||
    haystack.includes('khudaar') ||
    haystack.includes('qajaar')
  ) {
    return {
      src: somaliSaladAvocadoImg,
      altSo: entry?.title || 'Ansalaato iyo khudaar cusub oo digaag leh',
      altEn: entry?.englishName || 'Fresh Somali vegetable and avocado salad',
      categoryKey: 'salad',
    };
  }

  // 13. Grilled chicken / Suqaar / Soup / Baradho / Light dinner
  if (
    haystack.includes('digaag') ||
    haystack.includes('chicken') ||
    haystack.includes('maraq') ||
    haystack.includes('suqaar') ||
    haystack.includes('baradho') ||
    haystack.includes('potato') ||
    haystack.includes('hilib')
  ) {
    return {
      src: lightDinnerImg,
      altSo: entry?.title || 'Cunto borotiin leh oo khafiif ah',
      altEn: entry?.englishName || 'Lean grilled protein and vegetables',
      categoryKey: 'light_protein',
    };
  }

  return null;
}

/**
 * Matches a Somali meal entry (recipe, single food, or 5-part clinical plate)
 * to its exact corresponding food photograph.
 */
export function resolveSomaliFoodImage(
  entry: FoodImageInput | null | undefined,
  fallbackSlot: 'breakfast' | 'lunch' | 'dinner' | 'snack' = 'lunch',
): ResolvedFoodImage {
  // Pass 1: Match primary meal identity first so sub-ingredients (e.g., corn flour inside Canjeero)
  // never override the main dish photo.
  const primaryHaystack = `${entry?.id || ''} ${entry?.title || ''} ${entry?.englishName || ''} ${entry?.plateType || ''}`.toLowerCase();
  const primaryMatch = matchFoodImageFromText(primaryHaystack, entry);
  if (primaryMatch) return primaryMatch;

  // Pass 2: Fall back to ingredient rows only if the primary title/id has no recognizable dish name.
  const ingHaystack = (entry?.ingredientRows || [])
    .map((r) => `${r.id || ''} ${r.name || ''}`)
    .join(' ')
    .toLowerCase();
  const ingredientMatch = matchFoodImageFromText(ingHaystack, entry);
  if (ingredientMatch) return ingredientMatch;

  // Pass 3: Slot-accurate fallbacks (still authentic Somali food photos)
  const slot = (entry?.slot || fallbackSlot).toLowerCase();
  if (slot === 'breakfast') {
    return {
      src: canjeeroEggsImg,
      altSo: 'Quraac Soomaali caafimaad leh',
      altEn: 'Healthy Somali breakfast',
      categoryKey: 'breakfast_default',
    };
  }
  if (slot === 'dinner') {
    return {
      src: lightDinnerImg,
      altSo: 'Casho khafiif ah oo dheellitiran',
      altEn: 'Balanced light Somali dinner',
      categoryKey: 'dinner_default',
    };
  }
  if (slot === 'snack') {
    return {
      src: somaliSaladAvocadoImg,
      altSo: 'Cunto fudud oo nafaqo leh',
      altEn: 'Nutritious Somali light snack',
      categoryKey: 'snack_default',
    };
  }
  return {
    src: riceChickenImg,
    altSo: 'Qado Soomaali dheellitiran',
    altEn: 'Balanced Somali lunch',
    categoryKey: 'lunch_default',
  };
}

const VALID_EXERCISE_POSES = new Set([
  'bike',
  'birddog',
  'breathing',
  'bridge',
  'calfraise',
  'catcow',
  'chestpress',
  'curl',
  'deadbug',
  'dip',
  'hinge',
  'lateral',
  'legpress',
  'lunge',
  'plank',
  'pulldown',
  'pushup',
  'row',
  'shoulderpress',
  'sidelying',
  'squat',
  'stretch',
  'twist',
  'walk',
]);

/**
 * Returns the authentic gender-matched 3D anatomical illustration for any of the 60 exercises.
 */
export function resolveExercisePoseImage(
  poseKey?: string | null,
  gender: 'rag' | 'dumar' = 'rag',
  exerciseNameFallback?: string | null,
): string {
  const g: 'rag' | 'dumar' = gender === 'dumar' ? 'dumar' : 'rag';
  const raw = String(poseKey || '').toLowerCase().trim();
  if (raw) {
    return resolveGenderedExerciseImageUrl(raw, g, exerciseNameFallback);
  }
  if (VALID_EXERCISE_POSES.has(raw)) {
    return `/api/exercise-images/${g}/${raw}.jpg`;
  }
  return workoutStrengthImg;
}

/**
 * Returns a contextual workout preview photo for the Dashboard and Workout cards.
 */
export function resolveWorkoutPreviewImage(
  workoutLocation?: string | null,
  isRecovery?: boolean,
): string {
  if (isRecovery) return workoutCardioImg;
  const loc = String(workoutLocation || '').toLowerCase();
  if (loc.includes('gym') || loc.includes('xarun')) return '/assets/hero/gym-workout.jpg';
  if (loc.includes('out') || loc.includes('bannaanka') || loc.includes('walk')) {
    return '/assets/hero/outdoor-workout.jpg';
  }
  return workoutStrengthImg;
}
