import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CupSoda,
  HeartPulse,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AppLanguage } from '../../lib/customerStore';

export type CustomDrinkSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface CustomDrinkLogPayload {
  slot: CustomDrinkSlot;
  nameSo: string;
  nameEn: string;
  totalGrams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  ingredientsSummarySo: string;
}

interface DrinkIngredientSpec {
  id: string;
  nameSo: string;
  nameEn: string;
  category: 'immunity' | 'skin' | 'energy';
  unit: 'g' | 'ml';
  /** Nutrition per 100g / 100ml */
  kcal100: number;
  p100: number;
  c100: number;
  f100: number;
  /** Default portions by user goal */
  portionLoss: number;
  portionLean: number;
  portionGain: number;
  measureHintSo: (qty: number) => string;
  measureHintEn: (qty: number) => string;
  benefitSo: string;
  benefitEn: string;
  heavyCalorie?: boolean;
}

const DRINK_INGREDIENTS: DrinkIngredientSpec[] = [
  // 1. Difaaca Jirka (Immunity)
  {
    id: 'seytuun',
    nameSo: 'Seytuun',
    nameEn: 'Guava',
    category: 'immunity',
    unit: 'g',
    kcal100: 68,
    p100: 2.6,
    c100: 14.3,
    f100: 1.0,
    portionLoss: 110,
    portionLean: 130,
    portionGain: 150,
    measureHintSo: (q) => `${q}g (~${q >= 130 ? '2' : '1.5'} xabo)`,
    measureHintEn: (q) => `${q}g (~${q >= 130 ? '2' : '1.5'} pcs)`,
    benefitSo: 'Vitamin C aad u sareeya (difaac)',
    benefitEn: 'High Vitamin C immunity',
  },
  {
    id: 'orange',
    nameSo: 'Liin Macaan',
    nameEn: 'Orange',
    category: 'immunity',
    unit: 'g',
    kcal100: 47,
    p100: 0.9,
    c100: 11.8,
    f100: 0.1,
    portionLoss: 120,
    portionLean: 150,
    portionGain: 180,
    measureHintSo: (q) => `${q}g (~${q >= 160 ? '1.5' : '1'} xabo)`,
    measureHintEn: (q) => `${q}g (~${q >= 160 ? '1.5' : '1'} pc)`,
    benefitSo: 'Difaac & qaboojin',
    benefitEn: 'Immunity & hydration',
  },
  {
    id: 'bambelmo',
    nameSo: 'Bambelmo',
    nameEn: 'Grapefruit',
    category: 'immunity',
    unit: 'g',
    kcal100: 42,
    p100: 0.8,
    c100: 10.7,
    f100: 0.1,
    portionLoss: 140,
    portionLean: 150,
    portionGain: 150,
    measureHintSo: (q) => `${q}g (½ xabo weyn)`,
    measureHintEn: (q) => `${q}g (½ large)`,
    benefitSo: 'Kalooriyo yar & difaac',
    benefitEn: 'Low-cal immunity',
  },
  {
    id: 'liin_dhanaan',
    nameSo: 'Liin Dhanaan',
    nameEn: 'Lemon / Lime',
    category: 'immunity',
    unit: 'ml',
    kcal100: 25,
    p100: 0.4,
    c100: 8.0,
    f100: 0.2,
    portionLoss: 30,
    portionLean: 30,
    portionGain: 30,
    measureHintSo: (q) => `${q}ml (1 xabo casiirkeed)`,
    measureHintEn: (q) => `${q}ml (1 lemon)`,
    benefitSo: 'Nadiifin & miisaan dhimis',
    benefitEn: 'Light & refreshing',
  },
  {
    id: 'ananaas',
    nameSo: 'Ananaas',
    nameEn: 'Pineapple',
    category: 'immunity',
    unit: 'g',
    kcal100: 50,
    p100: 0.5,
    c100: 13.1,
    f100: 0.1,
    portionLoss: 100,
    portionLean: 120,
    portionGain: 150,
    measureHintSo: (q) => `${q}g (~1 koob jarjaran)`,
    measureHintEn: (q) => `${q}g (~1 cup diced)`,
    benefitSo: 'Dheefshiid & soo kabasho',
    benefitEn: 'Digestion & recovery',
  },
  {
    id: 'sinjibiil',
    nameSo: 'Sinjibiil',
    nameEn: 'Ginger',
    category: 'immunity',
    unit: 'g',
    kcal100: 80,
    p100: 1.8,
    c100: 17.8,
    f100: 0.8,
    portionLoss: 8,
    portionLean: 8,
    portionGain: 10,
    measureHintSo: (q) => `${q}g (cad yar)`,
    measureHintEn: (q) => `${q}g (small thumb)`,
    benefitSo: 'Difaac & caabuq-yareyn',
    benefitEn: 'Anti-inflammatory',
  },

  // 2. Maqaarka & Fuuqbaxa (Skin & Glow)
  {
    id: 'karooto',
    nameSo: 'Karooto',
    nameEn: 'Carrot',
    category: 'skin',
    unit: 'g',
    kcal100: 41,
    p100: 0.9,
    c100: 9.6,
    f100: 0.2,
    portionLoss: 100,
    portionLean: 120,
    portionGain: 130,
    measureHintSo: (q) => `${q}g (~${q >= 120 ? '2' : '1.5'} xabo)`,
    measureHintEn: (q) => `${q}g (~${q >= 120 ? '2' : '1.5'} carrots)`,
    benefitSo: 'Vitamin A · iftiinka maqaarka',
    benefitEn: 'Vitamin A skin glow',
  },
  {
    id: 'tufaax',
    nameSo: 'Tufaax',
    nameEn: 'Apple',
    category: 'skin',
    unit: 'g',
    kcal100: 52,
    p100: 0.3,
    c100: 13.8,
    f100: 0.2,
    portionLoss: 120,
    portionLean: 140,
    portionGain: 160,
    measureHintSo: (q) => `${q}g (1 xabo)`,
    measureHintEn: (q) => `${q}g (1 medium)`,
    benefitSo: 'Fiber & maqaar nadiif ah',
    benefitEn: 'Fiber & clear skin',
  },
  {
    id: 'babaay',
    nameSo: 'Babaay',
    nameEn: 'Papaya',
    category: 'skin',
    unit: 'g',
    kcal100: 43,
    p100: 0.5,
    c100: 10.8,
    f100: 0.3,
    portionLoss: 120,
    portionLean: 150,
    portionGain: 180,
    measureHintSo: (q) => `${q}g (~1 koob)`,
    measureHintEn: (q) => `${q}g (~1 cup)`,
    benefitSo: 'Maqaar jilicsan & dheefshiid',
    benefitEn: 'Skin glow & digestion',
  },
  {
    id: 'qare',
    nameSo: 'Qare',
    nameEn: 'Watermelon',
    category: 'skin',
    unit: 'g',
    kcal100: 30,
    p100: 0.6,
    c100: 7.6,
    f100: 0.2,
    portionLoss: 180,
    portionLean: 200,
    portionGain: 220,
    measureHintSo: (q) => `${q}g (~1.5 koob)`,
    measureHintEn: (q) => `${q}g (~1.5 cups)`,
    benefitSo: '92% biyo · fuuqbax-celin',
    benefitEn: 'Deep hydration',
  },
  {
    id: 'avocado',
    nameSo: 'Avocado',
    nameEn: 'Avocado',
    category: 'skin',
    unit: 'g',
    kcal100: 160,
    p100: 2.0,
    c100: 8.5,
    f100: 14.7,
    portionLoss: 45,
    portionLean: 65,
    portionGain: 90,
    measureHintSo: (q) => `${q}g (${q >= 80 ? '½ xabo' : '⅓ xabo'})`,
    measureHintEn: (q) => `${q}g (${q >= 80 ? '½ pc' : '⅓ pc'})`,
    benefitSo: 'Vitamin E & dufan fiican',
    benefitEn: 'Vitamin E healthy fats',
    heavyCalorie: true,
  },
  {
    id: 'qajaar',
    nameSo: 'Qajaar',
    nameEn: 'Cucumber',
    category: 'skin',
    unit: 'g',
    kcal100: 15,
    p100: 0.7,
    c100: 3.6,
    f100: 0.1,
    portionLoss: 100,
    portionLean: 100,
    portionGain: 100,
    measureHintSo: (q) => `${q}g (½ xabo)`,
    measureHintEn: (q) => `${q}g (½ cucumber)`,
    benefitSo: 'Qaboojin & kalooriyo yar',
    benefitEn: 'Cooling & ultra-light',
  },
  {
    id: 'nacnaac',
    nameSo: 'Nacnaac',
    nameEn: 'Mint',
    category: 'skin',
    unit: 'g',
    kcal100: 44,
    p100: 3.3,
    c100: 8.4,
    f100: 0.7,
    portionLoss: 6,
    portionLean: 6,
    portionGain: 6,
    measureHintSo: (q) => `${q}g (6–8 caleen)`,
    measureHintEn: (q) => `${q}g (6–8 leaves)`,
    benefitSo: 'Calool deggan & udgoon',
    benefitEn: 'Fresh digestion',
  },
  {
    id: 'dabacase',
    nameSo: 'Dabacase',
    nameEn: 'Beetroot',
    category: 'skin',
    unit: 'g',
    kcal100: 43,
    p100: 1.6,
    c100: 9.6,
    f100: 0.2,
    portionLoss: 75,
    portionLean: 90,
    portionGain: 110,
    measureHintSo: (q) => `${q}g (½ xabo)`,
    measureHintEn: (q) => `${q}g (½ beet)`,
    benefitSo: 'Wareegga dhiigga & stamina',
    benefitEn: 'Blood flow & stamina',
  },

  // 3. Tamarta, Quraacda & Shakes
  {
    id: 'cambo',
    nameSo: 'Cambo',
    nameEn: 'Mango',
    category: 'energy',
    unit: 'g',
    kcal100: 60,
    p100: 0.8,
    c100: 15.0,
    f100: 0.4,
    portionLoss: 100,
    portionLean: 130,
    portionGain: 170,
    measureHintSo: (q) => `${q}g (~${q >= 150 ? '1 xabo' : '½ xabo'})`,
    measureHintEn: (q) => `${q}g (~${q >= 150 ? '1 pc' : '½ pc'})`,
    benefitSo: 'Tamar & Vitamin A/C',
    benefitEn: 'Energy & Vitamin A/C',
  },
  {
    id: 'moos',
    nameSo: 'Moos',
    nameEn: 'Banana',
    category: 'energy',
    unit: 'g',
    kcal100: 89,
    p100: 1.1,
    c100: 22.8,
    f100: 0.3,
    portionLoss: 70,
    portionLean: 100,
    portionGain: 120,
    measureHintSo: (q) => `${q}g (${q >= 100 ? '1 xabo' : '½ xabo'})`,
    measureHintEn: (q) => `${q}g (${q >= 100 ? '1 pc' : '½ pc'})`,
    benefitSo: 'Potassium & tamar jimicsi',
    benefitEn: 'Workout energy',
  },
  {
    id: 'caano',
    nameSo: 'Caano',
    nameEn: 'Milk',
    category: 'energy',
    unit: 'ml',
    kcal100: 54,
    p100: 3.4,
    c100: 4.9,
    f100: 2.2,
    portionLoss: 160,
    portionLean: 220,
    portionGain: 300,
    measureHintSo: (q) => `${q}ml (${q >= 260 ? '1.2 koob' : q >= 200 ? '1 koob' : '⅔ koob'})`,
    measureHintEn: (q) => `${q}ml`,
    benefitSo: 'Borotiin & Calcium',
    benefitEn: 'Protein & Calcium',
  },
  {
    id: 'caano_garoor',
    nameSo: 'Caano Garoor',
    nameEn: 'Yogurt',
    category: 'energy',
    unit: 'ml',
    kcal100: 61,
    p100: 3.5,
    c100: 4.7,
    f100: 3.2,
    portionLoss: 120,
    portionLean: 150,
    portionGain: 200,
    measureHintSo: (q) => `${q}ml`,
    measureHintEn: (q) => `${q}ml`,
    benefitSo: 'Borotiin & calool caafimaad leh',
    benefitEn: 'Protein & gut health',
  },
  {
    id: 'timir',
    nameSo: 'Timir',
    nameEn: 'Dates',
    category: 'energy',
    unit: 'g',
    kcal100: 277,
    p100: 1.8,
    c100: 75.0,
    f100: 0.2,
    portionLoss: 14,
    portionLean: 21,
    portionGain: 35,
    measureHintSo: (q) => `${q}g (${Math.max(1, Math.round(q / 7))} xabo)`,
    measureHintEn: (q) => `${q}g (${Math.max(1, Math.round(q / 7))} dates)`,
    benefitSo: 'Macaan dabiici ah (sonkor la’aan)',
    benefitEn: 'Natural sweetener & iron',
    heavyCalorie: true,
  },
  {
    id: 'buskud',
    nameSo: 'Buskud',
    nameEn: 'Biscuits',
    category: 'energy',
    unit: 'g',
    kcal100: 445,
    p100: 7.0,
    c100: 71.0,
    f100: 14.5,
    portionLoss: 14,
    portionLean: 21,
    portionGain: 35,
    measureHintSo: (q) => `${q}g (${Math.max(1, Math.round(q / 10))} xabo)`,
    measureHintEn: (q) => `${q}g (${Math.max(1, Math.round(q / 10))} pcs)`,
    benefitSo: 'Tamar quraac / kordhin',
    benefitEn: 'Quick shake texture',
    heavyCalorie: true,
  },
  {
    id: 'lows',
    nameSo: 'Lows',
    nameEn: 'Peanuts',
    category: 'energy',
    unit: 'g',
    kcal100: 567,
    p100: 25.8,
    c100: 16.1,
    f100: 49.2,
    portionLoss: 12,
    portionLean: 18,
    portionGain: 30,
    measureHintSo: (q) => `${q}g (${q >= 25 ? '2 qaaddo' : '1 qaaddo'})`,
    measureHintEn: (q) => `${q}g (${q >= 25 ? '2 tbsp' : '1 tbsp'})`,
    benefitSo: 'Borotiin & dufan tamar leh',
    benefitEn: 'Protein & healthy calories',
    heavyCalorie: true,
  },
  {
    id: 'oats',
    nameSo: 'Oats',
    nameEn: 'Oats',
    category: 'energy',
    unit: 'g',
    kcal100: 389,
    p100: 16.9,
    c100: 66.3,
    f100: 6.9,
    portionLoss: 20,
    portionLean: 30,
    portionGain: 45,
    measureHintSo: (q) => `${q}g (${Math.max(2, Math.round(q / 10))} qaaddo)`,
    measureHintEn: (q) => `${q}g`,
    benefitSo: 'Dhereg dheer & murqo',
    benefitEn: 'Slow energy & fullness',
    heavyCalorie: true,
  },
  {
    id: 'malab',
    nameSo: 'Malab',
    nameEn: 'Honey',
    category: 'energy',
    unit: 'g',
    kcal100: 304,
    p100: 0.3,
    c100: 82.4,
    f100: 0.0,
    portionLoss: 6,
    portionLean: 10,
    portionGain: 15,
    measureHintSo: (q) => `${q}g (${q >= 14 ? '1 qaaddo weyn' : q >= 9 ? '1 qaaddo yar' : '½ qaaddo yar'})`,
    measureHintEn: (q) => `${q}g`,
    benefitSo: 'Macaan dabiici ah',
    benefitEn: 'Natural honey',
    heavyCalorie: true,
  },
];

interface DrinkPreset {
  id: string;
  labelSo: string;
  labelEn: string;
  defaultSlot: 'breakfast' | 'snack';
  ingredientIds: string[];
}

const DRINK_PRESETS: DrinkPreset[] = [
  {
    id: 'immunity',
    labelSo: 'Difaaca Jirka',
    labelEn: 'Immunity Boost',
    defaultSlot: 'snack',
    ingredientIds: ['karooto', 'orange', 'ananaas', 'sinjibiil'],
  },
  {
    id: 'skin',
    labelSo: 'Maqaarka & Nuurka',
    labelEn: 'Skin Glow',
    defaultSlot: 'snack',
    ingredientIds: ['tufaax', 'karooto', 'babaay'],
  },
  {
    id: 'light',
    labelSo: 'Fudud (Dhimis)',
    labelEn: 'Light Detox',
    defaultSlot: 'snack',
    ingredientIds: ['seytuun', 'liin_dhanaan', 'nacnaac'],
  },
  {
    id: 'mango_shake',
    labelSo: 'Mango Shake',
    labelEn: 'Mango Shake',
    defaultSlot: 'snack',
    ingredientIds: ['cambo', 'caano', 'timir'],
  },
  {
    id: 'breakfast_shake',
    labelSo: 'Quraac Shake',
    labelEn: 'Breakfast Shake',
    defaultSlot: 'breakfast',
    ingredientIds: ['caano', 'timir', 'buskud'],
  },
  {
    id: 'power_shake',
    labelSo: 'Power Shake',
    labelEn: 'Power Shake',
    defaultSlot: 'breakfast',
    ingredientIds: ['caano', 'moos', 'timir', 'buskud', 'lows'],
  },
];

interface CustomDrinkBuilderCardProps {
  lang: AppLanguage;
  userGoal?: string;
  targetDailyCalories: number;
  consumedCaloriesToday: number;
  customDrinksLoggedToday?: number;
  onLogCustomDrink: (payload: CustomDrinkLogPayload) => void;
}

const MAX_DAILY_HOMEMADE_DRINKS = 1;

export function CustomDrinkBuilderCard({
  lang,
  userGoal = 'fitness',
  targetDailyCalories,
  consumedCaloriesToday,
  customDrinksLoggedToday = 0,
  onLogCustomDrink,
}: CustomDrinkBuilderCardProps) {
  const so = lang === 'so';
  const goalMode: 'loss' | 'gain' | 'lean' = /loss|dhim|yar|cut|baruur/i.test(userGoal)
    ? 'loss'
    : /gain|kordhi|dhis|bulk|murqo/i.test(userGoal)
      ? 'gain'
      : 'lean';
  const dailyDrinkCapReached = customDrinksLoggedToday >= MAX_DAILY_HOMEMADE_DRINKS;

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    goalMode === 'gain'
      ? ['caano', 'moos', 'timir', 'buskud', 'lows']
      : goalMode === 'loss'
        ? ['seytuun', 'liin_dhanaan', 'nacnaac']
        : ['cambo', 'caano', 'timir'],
  );
  const [activeCategory, setActiveCategory] = useState<'immunity' | 'skin' | 'energy'>('immunity');
  const [targetSlot, setTargetSlot] = useState<CustomDrinkSlot>('snack');
  const [lightScale, setLightScale] = useState<boolean>(false);
  const [loggedToast, setLoggedToast] = useState<string>('');

  const toggleIngredient = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 6) return prev; // Keep blend practical (max 6 ingredients)
      return [...prev, id];
    });
    setLightScale(false);
  };

  const applyPreset = (preset: DrinkPreset) => {
    setSelectedIds(preset.ingredientIds);
    setTargetSlot(preset.defaultSlot);
    setLightScale(false);
  };

  // Compute exact target-aligned portions for each chosen ingredient
  const recipe = useMemo(() => {
    const items = selectedIds
      .map((id) => DRINK_INGREDIENTS.find((ing) => ing.id === id))
      .filter(Boolean) as DrinkIngredientSpec[];

    // Budget for this drink slot based on user's daily target & goal
    const slotBudgetKcal =
      targetSlot === 'breakfast'
        ? Math.round(targetDailyCalories * (goalMode === 'gain' ? 0.24 : 0.20))
        : targetSlot === 'lunch'
          ? Math.round(targetDailyCalories * (goalMode === 'gain' ? 0.20 : 0.14))
          : targetSlot === 'dinner'
            ? Math.round(targetDailyCalories * (goalMode === 'gain' ? 0.16 : 0.10))
            : Math.round(targetDailyCalories * (goalMode === 'gain' ? 0.16 : goalMode === 'loss' ? 0.10 : 0.13));

    // Scale gently down when user mixes many ingredients or clicks "Fududee"
    const countFactor = items.length >= 5 ? 0.82 : items.length === 4 ? 0.9 : 1.0;
    const scaleFactor = countFactor * (lightScale ? 0.72 : 1.0);

    const rows = items.map((ing) => {
      const baseQty =
        goalMode === 'loss'
          ? ing.portionLoss
          : goalMode === 'gain'
            ? ing.portionGain
            : ing.portionLean;
      const qty = Math.max(4, Math.round((baseQty * scaleFactor) / 2) * 2);
      const ratio = qty / 100;
      const kcal = Math.round(ing.kcal100 * ratio);
      const proteinG = Math.round(ing.p100 * ratio * 10) / 10;
      const carbsG = Math.round(ing.c100 * ratio * 10) / 10;
      const fatG = Math.round(ing.f100 * ratio * 10) / 10;
      return {
        ...ing,
        qty,
        kcal,
        proteinG,
        carbsG,
        fatG,
      };
    });

    const totalGrams = rows.reduce((s, r) => s + r.qty, 0);
    const totalKcal = rows.reduce((s, r) => s + r.kcal, 0);
    const totalP = Math.round(rows.reduce((s, r) => s + r.proteinG, 0) * 10) / 10;
    const totalC = Math.round(rows.reduce((s, r) => s + r.carbsG, 0) * 10) / 10;
    const totalF = Math.round(rows.reduce((s, r) => s + r.fatG, 0) * 10) / 10;

    const heavyCount = rows.filter((r) => r.heavyCalorie).length;
    const exceedsSlotBudget = totalKcal > slotBudgetKcal + 45;
    const remainingAfterDrink = Math.max(0, Math.round(targetDailyCalories - consumedCaloriesToday - totalKcal));

    const benefitTags: string[] = [];
    if (rows.some((r) => r.category === 'immunity')) benefitTags.push(so ? 'Difaaca Jirka' : 'Immunity');
    if (rows.some((r) => r.category === 'skin')) benefitTags.push(so ? 'Maqaarka & Fuuqbaxa' : 'Skin & Hydration');
    if (rows.some((r) => r.category === 'energy')) benefitTags.push(so ? 'Tamar & Soo Kabasho' : 'Energy & Recovery');

    return {
      rows,
      totalGrams,
      totalKcal,
      totalP,
      totalC,
      totalF,
      slotBudgetKcal,
      heavyCount,
      exceedsSlotBudget,
      remainingAfterDrink,
      benefitTags,
    };
  }, [selectedIds, targetSlot, targetDailyCalories, goalMode, lightScale, consumedCaloriesToday, so]);

  const visibleIngredients = DRINK_INGREDIENTS.filter((i) => i.category === activeCategory);

  const slotNameSo = (slot: CustomDrinkSlot) =>
    slot === 'breakfast'
      ? 'Quraac'
      : slot === 'lunch'
        ? 'Qado'
        : slot === 'dinner'
          ? 'Casho'
          : 'Snack';
  const slotNameEn = (slot: CustomDrinkSlot) =>
    slot === 'breakfast'
      ? 'Breakfast'
      : slot === 'lunch'
        ? 'Lunch'
        : slot === 'dinner'
          ? 'Dinner'
          : 'Snack';

  const isFatLossHeavyBlocked =
    goalMode === 'loss' && (recipe.totalKcal >= 240 || recipe.heavyCount >= 3);

  const handleLog = () => {
    if (recipe.rows.length === 0 || dailyDrinkCapReached || isFatLossHeavyBlocked) return;
    const namesSo = recipe.rows.map((r) => r.nameSo).join(' + ');
    const namesEn = recipe.rows.map((r) => r.nameEn).join(' + ');
    const ingredientsSummarySo = recipe.rows
      .map((r) => `${r.nameSo} (${r.qty}${r.unit})`)
      .join(', ');

    onLogCustomDrink({
      slot: targetSlot,
      nameSo: `Cabitaan: ${namesSo}`,
      nameEn: `Drink: ${namesEn}`,
      totalGrams: recipe.totalGrams,
      kcal: recipe.totalKcal,
      proteinG: recipe.totalP,
      carbsG: recipe.totalC,
      fatG: recipe.totalF,
      ingredientsSummarySo,
    });

    const msg = so
      ? `Waa laguu diiwaangeliyey (${recipe.totalKcal} kcal) → ${slotNameSo(targetSlot)} maanta!`
      : `Logged (${recipe.totalKcal} kcal) into today’s ${slotNameEn(targetSlot)}!`;
    setLoggedToast(msg);
    window.setTimeout(() => setLoggedToast(''), 4200);
  };

  return (
    <section
      aria-label={so ? 'Sameyso Cabitaan Dabiici ah' : 'Custom Natural Drink Builder'}
      className="rounded-2xl bg-white dark:bg-[#111F19] border border-[#E4EAE6] dark:border-[#243B31] shadow-[0_10px_28px_-18px_rgba(18,61,43,0.2)] overflow-hidden"
    >
      {/* Header */}
      <div className="bg-gradient-to-br from-[#0B2319] via-[#103224] to-[#123D2B] px-4 py-4 text-white">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E8B86D]/18 border border-[#E8B86D]/45 text-[#E8B86D] flex items-center justify-center shrink-0">
              <CupSoda className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#E8B86D]">
                {so ? 'Sameyso Cabitaan · Target-kaaga Raacaya' : 'Custom Drink Builder · Goal-Aligned'}
              </div>
              <h3 className="text-base font-extrabold leading-snug text-white mt-0.5">
                {so ? 'Cabitaanno Dabiici ah & Shakes' : 'Natural Juices & Somali Shakes'}
              </h3>
            </div>
          </div>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              aria-label={so ? 'Nadiifi doorashada' : 'Clear selection'}
              className="min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-[11px] font-bold text-[#DCE8E1] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{so ? 'Nadiifi' : 'Clear'}</span>
            </button>
          )}
        </div>

        {/* Anti-Factory Drink Protection + 1-Drink Daily Cap */}
        <div className="mt-3 pt-2.5 border-t border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#D7E6DF] leading-relaxed">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
            <span>
              {so
                ? 'Xadka maalinlaha ah: ugu badnaan 1 cabitaan sameys ah maalintii (0% sonkor warshadaysan).'
                : 'Daily limit: max 1 homemade natural drink per day (zero factory sugar).'}
            </span>
          </div>
          <span
            className={`font-mono-tabular font-extrabold px-2.5 py-0.5 rounded-lg whitespace-nowrap shrink-0 self-start sm:self-center ${
              dailyDrinkCapReached
                ? 'bg-amber-400/20 text-[#FDE68A]'
                : 'bg-emerald-400/20 text-[#A7F3D0]'
            }`}
          >
            {so
              ? `Maanta: ${customDrinksLoggedToday}/${MAX_DAILY_HOMEMADE_DRINKS}`
              : `Today: ${customDrinksLoggedToday}/${MAX_DAILY_HOMEMADE_DRINKS}`}
          </span>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Ready Presets */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-[#5C6B63] dark:text-[#98B2A6]">
            {so ? 'Isku-darro Diyaarsan (Hal Taabasho):' : 'Ready Blends (1 Tap):'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DRINK_PRESETS.map((preset) => {
              const active =
                preset.ingredientIds.length === selectedIds.length &&
                preset.ingredientIds.every((id) => selectedIds.includes(id));
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-bold border transition whitespace-nowrap ${
                    active
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] border-[#123D2B] dark:border-[#16A36A] text-white'
                      : 'bg-[#F6F8F7] dark:bg-[#172820] border-[#DCE5DF] dark:border-[#243B31] text-[#123D2B] dark:text-[#DCE8E1] hover:border-[#16A36A]'
                  }`}
                >
                  {so ? preset.labelSo : preset.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Filter Tabs (Immunity / Skin / Energy & Shakes) */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F2F6F3] dark:bg-[#162821]">
            {(
              [
                { id: 'immunity', labelSo: 'Difaaca Jirka', labelEn: 'Immunity' },
                { id: 'skin', labelSo: 'Maqaarka', labelEn: 'Skin & Glow' },
                { id: 'energy', labelSo: 'Tamar & Shake', labelEn: 'Energy & Shake' },
              ] as const
            ).map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`min-h-[38px] px-2 rounded-lg text-[11px] font-extrabold transition whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-[#123D2B] text-[#123D2B] dark:text-[#E8B86D] shadow-xs'
                      : 'text-[#5C6B63] dark:text-[#98B2A6] hover:text-[#123D2B]'
                  }`}
                >
                  {so ? tab.labelSo : tab.labelEn}
                </button>
              );
            })}
          </div>

          {/* Ingredient Multi-Select Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {visibleIngredients.map((ing) => {
              const picked = selectedIds.includes(ing.id);
              const disabled = !picked && selectedIds.length >= 6;
              return (
                <button
                  key={ing.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleIngredient(ing.id)}
                  className={`min-h-[54px] px-3 py-2 rounded-xl border text-left transition flex flex-col justify-center ${
                    picked
                      ? 'bg-[#EFFAF4] dark:bg-[#143326] border-[#16A36A] text-[#123D2B] dark:text-[#ECF4EF]'
                      : disabled
                        ? 'bg-[#F8FAF8] dark:bg-[#0D1A14] border-[#E8ECEA] dark:border-[#1E332A] text-[#9BA9A1] opacity-55 cursor-not-allowed'
                        : 'bg-white dark:bg-[#14231C] border-[#E4EAE6] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] hover:border-[#16A36A]/65'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-extrabold truncate">
                      {so ? ing.nameSo : ing.nameEn}
                    </span>
                    {picked && <Check className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />}
                  </div>
                  <span className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6] truncate mt-0.5">
                    {so ? ing.benefitSo : ing.benefitEn}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6] flex items-center justify-between">
            <span>
              {so
                ? `La doortay: ${selectedIds.length} / 6 maaddo`
                : `Selected: ${selectedIds.length} / 6 ingredients`}
            </span>
            <span className="font-semibold text-[#123D2B] dark:text-[#C5D8CE]">
              {goalMode === 'loss'
                ? so
                  ? 'Qiyaasta: Miisaan Dhimis'
                  : 'Portions: Weight Loss'
                : goalMode === 'gain'
                  ? so
                    ? 'Qiyaasta: Miisaan & Murqo Kordhin'
                    : 'Portions: Weight Gain'
                  : so
                    ? 'Qiyaasta: Jir Fudud & Dheellitiran'
                    : 'Portions: Balanced'}
            </span>
          </div>
        </div>

        {/* Exact Computed Recipe + Target-Aligned Portions */}
        {recipe.rows.length > 0 ? (
          <div className="rounded-xl bg-[#F7FAF8] dark:bg-[#0D1A14] border border-[#DCE6DF] dark:border-[#243B31] p-3.5 space-y-3">
            {/* Slot selector (Quraac · Qado · Casho · Snack) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#E8B86D]" />
                  <span>{so ? 'Waqtiga aad cabayso dooro' : 'Choose when you will drink it'}</span>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#E9EFEA] dark:bg-[#172820]">
                {(
                  [
                    { id: 'breakfast', so: 'Quraac', en: 'Breakfast' },
                    { id: 'lunch', so: 'Qado', en: 'Lunch' },
                    { id: 'dinner', so: 'Casho', en: 'Dinner' },
                    { id: 'snack', so: 'Snack', en: 'Snack' },
                  ] as Array<{ id: CustomDrinkSlot; so: string; en: string }>
                ).map((slotBtn) => (
                  <button
                    key={slotBtn.id}
                    type="button"
                    onClick={() => setTargetSlot(slotBtn.id)}
                    className={`min-h-[36px] px-2 rounded-lg text-[11px] font-extrabold transition whitespace-nowrap ${
                      targetSlot === slotBtn.id
                        ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white shadow-xs'
                        : 'text-[#5C6B63] dark:text-[#98B2A6] hover:text-[#123D2B] dark:hover:text-white'
                    }`}
                  >
                    {so ? slotBtn.so : slotBtn.en}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] leading-snug">
                {targetSlot === 'breakfast'
                  ? so
                    ? 'Quraacda: Shakes culus (caano + moos + timir + oats) ama cabitaan qudaar cusub.'
                    : 'Breakfast: Ideal for nourishing shakes or fresh morning juice.'
                  : targetSlot === 'lunch'
                    ? so
                      ? 'Qadada: Ku fiican cabitaanka qudaarta fudud (seytuun, liin macaan, ananaas, qare) ee qadada weheliya.'
                      : 'Lunch: Great with fresh light fruit juices alongside your meal.'
                    : targetSlot === 'dinner'
                      ? so
                        ? 'Cashada: Habeenkii dooro cabitaan fudud oo aan sonkor lahayn (liin dhanaan, qajaar + nacnaac, karooto) si hurdada iyo caloosha u fiicnaadaan.'
                        : 'Dinner: Best with light low-sugar drinks (lemon, cucumber+mint, carrot) for comfortable sleep.'
                      : so
                        ? 'Snack: Cabitaan ama shake fudud oo u dhexeeya cuntooyinka.'
                        : 'Snack: Refreshing drink or shake between main meals.'}
              </div>
            </div>

            {/* Ingredient list with exact portions */}
            <div className="divide-y divide-[#E4EAE6] dark:divide-[#1E332A]">
              {recipe.rows.map((r) => (
                <div
                  key={r.id}
                  className="py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                      {so ? r.nameSo : r.nameEn}
                    </span>
                    <span className="text-[#5C6B63] dark:text-[#98B2A6] ml-1.5 text-[11px] tabular-nums">
                      — {so ? r.measureHintSo(r.qty) : r.measureHintEn(r.qty)}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono-tabular font-bold text-[#123D2B] dark:text-[#A7F3D0] whitespace-nowrap shrink-0">
                    {r.kcal} kcal
                  </div>
                </div>
              ))}
            </div>

            {/* Total Calories & Macros bar */}
            <div className="pt-2.5 border-t border-[#DCE6DF] dark:border-[#243B31] grid grid-cols-4 gap-2 text-center">
              <div>
                <div className="text-sm font-extrabold text-[#123D2B] dark:text-[#E8B86D] tabular-nums">
                  {recipe.totalKcal}
                </div>
                <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6]">kcal</div>
              </div>
              <div>
                <div className="text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF] tabular-nums">
                  {recipe.totalP}g
                </div>
                <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6]">
                  {so ? 'Borotiin' : 'Protein'}
                </div>
              </div>
              <div>
                <div className="text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF] tabular-nums">
                  {recipe.totalC}g
                </div>
                <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6]">
                  {so ? 'Karb' : 'Carbs'}
                </div>
              </div>
              <div>
                <div className="text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF] tabular-nums">
                  {recipe.totalF}g
                </div>
                <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6]">
                  {so ? 'Dufan' : 'Fat'}
                </div>
              </div>
            </div>

            {/* Health benefits + Budget fit */}
            <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-[#5C6B63] dark:text-[#98B2A6]">
              <div className="inline-flex items-center gap-1.5 font-semibold text-[#16A36A] dark:text-[#34D399]">
                <HeartPulse className="w-3.5 h-3.5 shrink-0" />
                <span>{recipe.benefitTags.join(' · ')}</span>
              </div>
              <span className="tabular-nums">
                {so
                  ? `Miisaaniyadda: ~${recipe.slotBudgetKcal} kcal`
                  : `Slot budget: ~${recipe.slotBudgetKcal} kcal`}
              </span>
            </div>

            {/* Strict Fat-Loss Heavy-Shake Lock Warning */}
            {isFatLossHeavyBlocked && (
              <div className="rounded-xl bg-[#FEF2F2] dark:bg-[#2F1515] border border-[#FECACA] dark:border-[#7F1D1D] px-3 py-2.5 space-y-2">
                <div className="flex items-start gap-2 text-[11px] text-[#991B1B] dark:text-[#FECACA] leading-snug">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-extrabold">
                      {so ? 'Miisaan Dhimis Uma Fiicna (Xiran): ' : 'Blocked for Fat Loss: '}
                    </strong>
                    {so
                      ? `Cabitaankani (${recipe.totalKcal} kcal) wuxuu ku habboon yahay miisaan kordhin oo keliya. Fududee qiyaasta (−28%) ama ka saar timirta/buskudka/lowska si uu uga hooseeyo 240 kcal.`
                      : `This blend (${recipe.totalKcal} kcal) is for weight gain only. Lighten portions (−28%) or remove dates/biscuits/peanuts to keep it under 240 kcal.`}
                  </span>
                </div>
                {!lightScale && (
                  <button
                    type="button"
                    onClick={() => setLightScale(true)}
                    className="min-h-[34px] px-3 rounded-lg bg-[#123D2B] text-white text-[11px] font-bold"
                  >
                    {so ? 'Fududee Qiyaasta (−28%)' : 'Lighten Portions (−28%)'}
                  </button>
                )}
              </div>
            )}

            {/* Gentle Dinner heavy-shake tip */}
            {!isFatLossHeavyBlocked && targetSlot === 'dinner' && recipe.totalKcal >= 260 && (
              <div className="rounded-xl bg-[#FDF8EE] dark:bg-[#2A2213] border border-[#E8B86D]/55 px-3 py-2.5 text-[11px] text-[#7C5315] dark:text-[#F5D08A] leading-snug">
                {so
                  ? `Talo Casho: Cabitaankani (${recipe.totalKcal} kcal) wuu ku culus yahay habeenkii. Haddii aadan miisaan kordhinayn, ku cab Quraacda/Qadada ama habeenkii dooro Liin Dhanaan / Qajaar + Nacnaac.`
                  : `Dinner tip: This drink (${recipe.totalKcal} kcal) is quite rich for night time. Consider having it at Breakfast/Lunch or a lighter blend at Dinner.`}
              </div>
            )}

            {/* Daily 1-Drink Cap Reached Notice */}
            {dailyDrinkCapReached && (
              <div className="rounded-xl bg-[#FDF8EE] dark:bg-[#2A2213] border border-[#E8B86D]/60 px-3 py-2.5 text-[11px] text-[#7C5315] dark:text-[#F5D08A] flex items-start gap-2 leading-snug">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {so
                    ? 'Xadka maanta waa buuxsamay (1/1 cabitaan sameys ah). Si sonkorta miraha uusan u badan oo natiijadaadu u soo baxdo, inta maalinta ka hartay cab biyo ama shaah aan sonkor lahayn.'
                    : 'Daily limit reached (1/1 homemade drink today). Stick to water or unsweetened tea for the rest of today to protect your results.'}
                </span>
              </div>
            )}

            {/* Primary 1-Tap Log Button */}
            <button
              type="button"
              disabled={dailyDrinkCapReached || isFatLossHeavyBlocked}
              onClick={handleLog}
              className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition shadow-xs ${
                dailyDrinkCapReached || isFatLossHeavyBlocked
                  ? 'bg-[#CBD5E1] dark:bg-[#243B31] text-[#475569] dark:text-[#86A396] cursor-not-allowed'
                  : 'bg-[#16A36A] hover:bg-[#128A59] text-white'
              }`}
            >
              {dailyDrinkCapReached || isFatLossHeavyBlocked ? (
                <Lock className="w-4 h-4 shrink-0" />
              ) : (
                <Check className="w-4 h-4 shrink-0" />
              )}
              <span>
                {dailyDrinkCapReached
                  ? so
                    ? 'Xadka Maanta Buuxsamay (1/1 Cabitaan)'
                    : 'Daily Cap Reached (1/1 Drink Today)'
                  : isFatLossHeavyBlocked
                    ? so
                      ? 'Ka Xiran Miisaan Dhimista (≥240 kcal)'
                      : 'Locked for Fat Loss (≥240 kcal)'
                    : so
                      ? `Diiwaangeli Cabitaankan (${recipe.totalKcal} kcal · ${slotNameSo(targetSlot)})`
                      : `Log This Drink (${recipe.totalKcal} kcal · ${slotNameEn(targetSlot)})`}
              </span>
            </button>

            {loggedToast && (
              <div className="text-center text-xs font-bold text-[#16A36A] dark:text-[#34D399]">
                {loggedToast}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#243B31] p-4 text-center text-xs text-[#5C6B63] dark:text-[#98B2A6]">
            {so
              ? 'Dooro 1 ilaa 6 maaddo kore si FitPlan kuugu xisaabiyo qiyaasta saxda ah ee cabitaankaaga.'
              : 'Pick 1 to 6 ingredients above to calculate exact goal-aligned portions.'}
          </div>
        )}
      </div>
    </section>
  );
}
