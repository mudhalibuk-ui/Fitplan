import type { SyncedMealEntry } from './fitplanDomain';

export type CompoundMealSlot = 'breakfast' | 'lunch' | 'dinner';
export type ClinicalGoalKey = 'loss' | 'lean' | 'fitness' | 'football' | 'gain';

export type CompoundCategory = 'carb' | 'protein' | 'fat' | 'produce' | 'drink';

export interface VerifiedFoodItem {
  id: string;
  nameSo: string;
  nameEn: string;
  category: CompoundCategory;
  /** Meal slots where this item is offered */
  slots: CompoundMealSlot[];
  /** Unit for display & calculation */
  unitType: 'g' | 'piece' | 'ml';
  /** Grams per single piece (e.g., 50g boiled egg, 118g banana) */
  pieceGrams?: number;
  pieceLabelSo?: string;
  /** Verified values per 100g / 100ml (or per 1 piece if unitType === 'piece') */
  kcalPerBase: number;
  proteinPerBase: number;
  carbsPerBase: number;
  fatPerBase: number;
  fiberPerBase: number;
  /** True for liver items (Beer): max 1-2x/week and blocked in pregnancy */
  isLiver?: boolean;
  /** True for high-satiety non-starchy vegetable */
  isVegetable?: boolean;
  /** True for fruit */
  isFruit?: boolean;
  /** True for zero-carb placeholder (e.g. light fat-loss dinner without carbs) */
  isZeroCarbOption?: boolean;
  /** True for drinks that accept goal-controlled sugar or honey */
  acceptsSweetener?: boolean;
  /** True for drinks composed transparently from verified base ingredients (Cappuccino, Smoothie, Gain Shakes) */
  isCompositeDrink?: boolean;
  /** True for high-protein mass-gain shakes targeted at weight/muscle gain */
  isGainShake?: boolean;
  /** Transparent recipe components for composite drinks (zero invented numbers!) */
  compositeIngredients?: Array<{ labelSo: string; gramsOrMl: number; unit: 'g' | 'ml' | 'xabbo'; kcal: number; proteinG: number; carbsG: number; fatG: number; fiberG: number }>;
  noteSo?: string;
}

/**
 * Verified Clinical Food Database
 * Exact values taken directly from FitPlan's verified Somali nutrition sheet,
 * plus single controlled cooking oil (Saliid Saytuun / caadi xaddidan) and natural honey (Malab).
 */
export const VERIFIED_CLINICAL_FOODS: VerifiedFoodItem[] = [
  // ==================== CARBS: QURAAC & CASHO ====================
  {
    id: 'carb_rooti_qamadi',
    nameSo: 'Rooti qamadi',
    nameEn: 'Whole-wheat bread',
    category: 'carb',
    slots: ['breakfast', 'dinner'],
    unitType: 'g',
    kcalPerBase: 247,
    proteinPerBase: 13,
    carbsPerBase: 41,
    fatPerBase: 4.2,
    fiberPerBase: 6.0,
    noteSo: 'Qamadi dhan oo faybar & borotiin fiican leh',
  },
  {
    id: 'carb_rooti_bur',
    nameSo: 'Rooti bur',
    nameEn: 'White bread',
    category: 'carb',
    slots: ['breakfast', 'dinner'],
    unitType: 'g',
    kcalPerBase: 266,
    proteinPerBase: 8.9,
    carbsPerBase: 49,
    fatPerBase: 3.2,
    fiberPerBase: 2.7,
    noteSo: 'Rooti bur cad',
  },
  {
    id: 'carb_canjeero_qamadi',
    nameSo: 'Canjeero qamadi',
    nameEn: 'Whole-wheat canjeero',
    category: 'carb',
    slots: ['breakfast', 'dinner'],
    unitType: 'g',
    pieceGrams: 70,
    pieceLabelSo: 'xabbo',
    kcalPerBase: 230,
    proteinPerBase: 7,
    carbsPerBase: 44,
    fatPerBase: 2.5,
    fiberPerBase: 4.2,
    noteSo: '1 xabbo ≈ 70g',
  },
  {
    id: 'carb_canjeero_bur',
    nameSo: 'Canjeero bur',
    nameEn: 'White flour canjeero',
    category: 'carb',
    slots: ['breakfast', 'dinner'],
    unitType: 'g',
    pieceGrams: 70,
    pieceLabelSo: 'xabbo',
    kcalPerBase: 220,
    proteinPerBase: 6,
    carbsPerBase: 44,
    fatPerBase: 2.0,
    fiberPerBase: 1.8,
    noteSo: '1 xabbo ≈ 70g',
  },
  {
    id: 'carb_oats',
    nameSo: 'Oats (Boorash qalalan)',
    nameEn: 'Dry rolled oats',
    category: 'carb',
    slots: ['breakfast', 'dinner'],
    unitType: 'g',
    kcalPerBase: 389,
    proteinPerBase: 16.9,
    carbsPerBase: 66.3,
    fatPerBase: 6.9,
    fiberPerBase: 10.6,
    noteSo: 'Miisaanka qalalan ka hor karinta biyo/caano',
  },

  // ==================== CARBS: QADO & CASHO ====================
  {
    id: 'carb_bariis',
    nameSo: 'Bariis cad karsan',
    nameEn: 'Cooked white rice',
    category: 'carb',
    slots: ['lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 130,
    proteinPerBase: 2.7,
    carbsPerBase: 28.2,
    fatPerBase: 0.3,
    fiberPerBase: 0.4,
    noteSo: 'Bariis biyo lagu kariyey (saliid la’aan)',
  },
  {
    id: 'carb_baasto',
    nameSo: 'Baasto karsan',
    nameEn: 'Cooked pasta',
    category: 'carb',
    slots: ['lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 157,
    proteinPerBase: 5.8,
    carbsPerBase: 30.9,
    fatPerBase: 0.9,
    fiberPerBase: 1.8,
    noteSo: 'Baasto biyo lagu kariyey (suugo la’aan)',
  },
  {
    id: 'carb_soor',
    nameSo: 'Soor (Galley karsan)',
    nameEn: 'Cooked sorghum / maize soor',
    category: 'carb',
    slots: ['lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 110,
    proteinPerBase: 2.5,
    carbsPerBase: 23,
    fatPerBase: 0.5,
    fiberPerBase: 2.4,
    noteSo: 'Soor galley fudud oo dheefshiidka u roon',
  },
  {
    id: 'carb_bulgur',
    nameSo: 'Qamadi / Bulgur karsan',
    nameEn: 'Cooked bulgur wheat',
    category: 'carb',
    slots: ['lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 83,
    proteinPerBase: 3.1,
    carbsPerBase: 18.6,
    fatPerBase: 0.2,
    fiberPerBase: 4.5,
    noteSo: 'Kaloor yar & faybar sare (miisaan dhimis u fiican)',
  },
  {
    id: 'carb_muufo_qamadi',
    nameSo: 'Muufo qamadi',
    nameEn: 'Whole-wheat muufo',
    category: 'carb',
    slots: ['lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 230,
    proteinPerBase: 7,
    carbsPerBase: 44,
    fatPerBase: 2.5,
    fiberPerBase: 4.0,
    noteSo: 'Muufo qamadi ah',
  },
  {
    id: 'carb_muufo_bur',
    nameSo: 'Muufo bur',
    nameEn: 'White flour muufo',
    category: 'carb',
    slots: ['lunch'],
    unitType: 'g',
    kcalPerBase: 230,
    proteinPerBase: 6,
    carbsPerBase: 46,
    fatPerBase: 2.5,
    fiberPerBase: 1.8,
    noteSo: 'Muufo bur ah',
  },
  {
    id: 'carb_none_dinner',
    nameSo: 'Carbs la’aan (Khudaar & Borotiin kaliya)',
    nameEn: 'Low-carb evening (Protein & Veg only)',
    category: 'carb',
    slots: ['dinner'],
    unitType: 'g',
    kcalPerBase: 0,
    proteinPerBase: 0,
    carbsPerBase: 0,
    fatPerBase: 0,
    fiberPerBase: 0,
    isZeroCarbOption: true,
    noteSo: 'Miisaan dhimis degdeg ah habeenkii',
  },

  // ==================== PROTEINS ====================
  {
    id: 'prot_dooro',
    nameSo: 'Dooro (Digaag)',
    nameEn: 'Chicken breast (skinless)',
    category: 'protein',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 165,
    proteinPerBase: 31,
    carbsPerBase: 0,
    fatPerBase: 3.6,
    fiberPerBase: 0,
    noteSo: 'Borotiin aad u sarreeya, dufan yar',
  },
  {
    id: 'prot_malay',
    nameSo: 'Malay (Kalluun)',
    nameEn: 'Lean cooked fish',
    category: 'protein',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 120,
    proteinPerBase: 22,
    carbsPerBase: 0,
    fatPerBase: 3,
    fiberPerBase: 0,
    noteSo: 'Kalluun caato ah oo fudud',
  },
  {
    id: 'prot_hilib_ari',
    nameSo: 'Hilib ari',
    nameEn: 'Lean goat meat',
    category: 'protein',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 143,
    proteinPerBase: 27,
    carbsPerBase: 0,
    fatPerBase: 3,
    fiberPerBase: 0,
    noteSo: 'Hilib ari caato ah oo borotiin badan',
  },
  {
    id: 'prot_hilib_geel',
    nameSo: 'Hilib geel',
    nameEn: 'Camel meat',
    category: 'protein',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 149,
    proteinPerBase: 19.5,
    carbsPerBase: 0,
    fatPerBase: 7,
    fiberPerBase: 0,
    noteSo: 'Hilib geel',
  },
  {
    id: 'prot_hilib_lo',
    nameSo: 'Hilib lo’',
    nameEn: 'Lean beef',
    category: 'protein',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 170,
    proteinPerBase: 26,
    carbsPerBase: 0,
    fatPerBase: 7,
    fiberPerBase: 0,
    noteSo: 'Hilib lo’ caato ah',
  },
  {
    id: 'prot_ukun_karsan',
    nameSo: 'Ukun la kariyey',
    nameEn: 'Boiled egg',
    category: 'protein',
    slots: ['breakfast', 'dinner'],
    unitType: 'piece',
    pieceGrams: 50,
    pieceLabelSo: 'xabbo',
    kcalPerBase: 78,
    proteinPerBase: 6.3,
    carbsPerBase: 0.6,
    fatPerBase: 5.3,
    fiberPerBase: 0,
    noteSo: '1 xabbo (~50g) = 78 kcal',
  },
  {
    id: 'prot_ukun_dubay',
    nameSo: 'Ukun la dubay',
    nameEn: 'Pan-cooked egg',
    category: 'protein',
    slots: ['breakfast', 'dinner'],
    unitType: 'g',
    pieceGrams: 50,
    pieceLabelSo: 'xabbo',
    kcalPerBase: 155,
    proteinPerBase: 13,
    carbsPerBase: 1.1,
    fatPerBase: 11,
    fiberPerBase: 0,
    noteSo: 'Saliidda karinta gooni ayaa loo xaddidaa',
  },
  {
    id: 'prot_beer_geel',
    nameSo: 'Beer geel',
    nameEn: 'Camel liver',
    category: 'protein',
    slots: ['breakfast'],
    unitType: 'g',
    kcalPerBase: 135,
    proteinPerBase: 20,
    carbsPerBase: 4,
    fatPerBase: 4,
    fiberPerBase: 0,
    isLiver: true,
    noteSo: 'Ugu badnaan 1–2 jeer toddobaadkii (lama oggola uurka)',
  },
  {
    id: 'prot_beer_ari',
    nameSo: 'Beer ari',
    nameEn: 'Goat liver',
    category: 'protein',
    slots: ['breakfast'],
    unitType: 'g',
    kcalPerBase: 140,
    proteinPerBase: 20,
    carbsPerBase: 3.5,
    fatPerBase: 4.5,
    fiberPerBase: 0,
    isLiver: true,
    noteSo: 'Ugu badnaan 1–2 jeer toddobaadkii (lama oggola uurka)',
  },
  {
    id: 'prot_beer_lo',
    nameSo: 'Beer lo’',
    nameEn: 'Beef liver',
    category: 'protein',
    slots: ['breakfast'],
    unitType: 'g',
    kcalPerBase: 135,
    proteinPerBase: 20.4,
    carbsPerBase: 3.9,
    fatPerBase: 3.6,
    fiberPerBase: 0,
    isLiver: true,
    noteSo: 'Ugu badnaan 1–2 jeer toddobaadkii (lama oggola uurka)',
  },

  // ==================== HEALTHY FATS (SINGLE CONTROLLED OIL + AVOCADO + SISIN) ====================
  {
    id: 'fat_oil_controlled',
    nameSo: 'Saliid Saytuun (ama Saliid Caadi ah — xaddidan)',
    nameEn: 'Olive oil (or controlled cooking oil)',
    category: 'fat',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'ml',
    kcalPerBase: 884,
    proteinPerBase: 0,
    carbsPerBase: 0,
    fatPerBase: 100,
    fiberPerBase: 0,
    noteSo: 'Hal nooc oo xaddidan: 1 qaaddo yar = 5ml (44 kcal)',
  },
  {
    id: 'fat_avocado',
    nameSo: 'Avocado',
    nameEn: 'Avocado',
    category: 'fat',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 160,
    proteinPerBase: 2,
    carbsPerBase: 8.5,
    fatPerBase: 14.7,
    fiberPerBase: 6.7,
    noteSo: 'Dufan caafimaad leh + faybar sare',
  },
  {
    id: 'fat_sisin',
    nameSo: 'Sisin',
    nameEn: 'Sesame seeds',
    category: 'fat',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 573,
    proteinPerBase: 17.7,
    carbsPerBase: 23.4,
    fatPerBase: 49.7,
    fiberPerBase: 11.8,
    noteSo: 'Dufan caafimaad leh & kalsiyam sare (10–25g)',
  },

  // ==================== KHUDAAR & MIRO (PRODUCE) ====================
  {
    id: 'prod_saladh_mix',
    nameSo: 'Saladh (Ansalaato, Qajaar, Barbarooni & Basal)',
    nameEn: 'Fresh Somali mixed salad',
    category: 'produce',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 24,
    proteinPerBase: 1.1,
    carbsPerBase: 5.2,
    fatPerBase: 0.2,
    fiberPerBase: 1.8,
    isVegetable: true,
    noteSo: 'Khudaar cusub oo caloosha buuxisa, kaloor aad u yar',
  },
  {
    id: 'prod_khudaar_karooto',
    nameSo: 'Khudaar (Karooto, Barbarooni, Basal & Basbaas)',
    nameEn: 'Carrots, bell pepper & onion mix',
    category: 'produce',
    slots: ['lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 37,
    proteinPerBase: 1.2,
    carbsPerBase: 8.5,
    fatPerBase: 0.2,
    fiberPerBase: 2.4,
    isVegetable: true,
    noteSo: 'Khudaar la kariyey ama ceeriin ah',
  },
  {
    id: 'prod_moos',
    nameSo: 'Moos',
    nameEn: 'Banana',
    category: 'produce',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'piece',
    pieceGrams: 118,
    pieceLabelSo: 'xabbo',
    kcalPerBase: 105,
    proteinPerBase: 1.3,
    carbsPerBase: 27,
    fatPerBase: 0.4,
    fiberPerBase: 3.1,
    isFruit: true,
    noteSo: '1 xabbo (~118g) = 105 kcal',
  },
  {
    id: 'prod_liin_macaan',
    nameSo: 'Liin macaan',
    nameEn: 'Sweet orange',
    category: 'produce',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 47,
    proteinPerBase: 0.9,
    carbsPerBase: 11.8,
    fatPerBase: 0.1,
    fiberPerBase: 2.4,
    isFruit: true,
    noteSo: 'Vitamin C sare & kaloor yar',
  },
  {
    id: 'prod_cambo',
    nameSo: 'Cambo (Mango)',
    nameEn: 'Mango',
    category: 'produce',
    slots: ['breakfast', 'lunch'],
    unitType: 'g',
    kcalPerBase: 60,
    proteinPerBase: 0.8,
    carbsPerBase: 15,
    fatPerBase: 0.4,
    fiberPerBase: 1.6,
    isFruit: true,
    noteSo: 'Miro macaan oo dabiici ah',
  },
  {
    id: 'prod_moos_liin_basbaas',
    nameSo: 'Moos + Jeex liin dhanaan + Basbaas',
    nameEn: 'Banana + fresh lime wedge + chili',
    category: 'produce',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'piece',
    pieceGrams: 143, // 118g Moos + ~15g jeex liin dhanaan + ~10g basbaas
    pieceLabelSo: 'qayb (1 Moos + jeex liin + basbaas)',
    kcalPerBase: 113, // Exact sum: 105 (Moos) + 4.4 (15g liin dhanaan) + 4 (10g basbaas)
    proteinPerBase: 1.7,
    carbsPerBase: 29.4,
    fatPerBase: 0.4,
    fiberPerBase: 3.4,
    isFruit: true,
    noteSo: '1 Moos + jeex liin dhanaan + basbaas (113 kcal)',
  },
  {
    id: 'prod_saladh_liin',
    nameSo: 'Saladh cusub + Jeex liin dhanaan + Basbaas',
    nameEn: 'Fresh salad with lime wedge & chili',
    category: 'produce',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'g',
    kcalPerBase: 26,
    proteinPerBase: 1.2,
    carbsPerBase: 6.0,
    fatPerBase: 0.2,
    fiberPerBase: 2.0,
    isVegetable: true,
    noteSo: 'Ansalaato, qajaar, jeex liin dhanaan iyo basbaas',
  },

  // ==================== CABITAAN (DRINKS & HIGH-PROTEIN SHAKES) ====================
  {
    id: 'drink_biyo',
    nameSo: 'Biyo nadiif ah',
    nameEn: 'Plain water',
    category: 'drink',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'ml',
    kcalPerBase: 0,
    proteinPerBase: 0,
    carbsPerBase: 0,
    fatPerBase: 0,
    fiberPerBase: 0,
    noteSo: 'Cabitaanka ugu caafimaadka badan (0 kcal)',
  },
  {
    id: 'drink_casiir_bambeelmo',
    nameSo: 'Casiir Liin-bambeelmo (Grapefruit)',
    nameEn: 'Fresh grapefruit juice (no added sugar)',
    category: 'drink',
    slots: ['breakfast', 'lunch'],
    unitType: 'ml',
    kcalPerBase: 42,
    proteinPerBase: 0.8,
    carbsPerBase: 10.7,
    fatPerBase: 0.1,
    fiberPerBase: 1.6,
    noteSo: 'Cabitaan miro dabiici ah — sonkor cad ha ku darin',
  },
  {
    id: 'drink_shaah',
    nameSo: 'Shaah',
    nameEn: 'Tea (goal-guided sugar/honey)',
    category: 'drink',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'ml',
    kcalPerBase: 1,
    proteinPerBase: 0,
    carbsPerBase: 0.2,
    fatPerBase: 0,
    fiberPerBase: 0,
    acceptsSweetener: true,
    noteSo: 'Sonkor la’aan ama qaddarka yoolkaagu oggol yahay',
  },
  {
    id: 'drink_qaxwo',
    nameSo: 'Qaxwo / Coffee madow',
    nameEn: 'Black coffee',
    category: 'drink',
    slots: ['breakfast', 'lunch'],
    unitType: 'ml',
    kcalPerBase: 2,
    proteinPerBase: 0.1,
    carbsPerBase: 0,
    fatPerBase: 0,
    fiberPerBase: 0,
    acceptsSweetener: true,
    noteSo: 'Sonkor la’aan ama malab/sonkor xaddidan',
  },
  {
    id: 'drink_cappuccino',
    nameSo: 'Cappuccino (Qaxwo + Caano lo’)',
    nameEn: 'Cappuccino (100ml coffee + 150ml milk)',
    category: 'drink',
    slots: ['breakfast', 'lunch'],
    unitType: 'ml',
    kcalPerBase: 37.4, // (2 + 91.5) / 2.5 = 37.4 per 100ml for 250ml cup
    proteinPerBase: 1.96,
    carbsPerBase: 2.88,
    fatPerBase: 1.98,
    fiberPerBase: 0,
    acceptsSweetener: true,
    isCompositeDrink: true,
    compositeIngredients: [
      { labelSo: 'Qaxwo madow', gramsOrMl: 100, unit: 'ml', kcal: 2, proteinG: 0.1, carbsG: 0, fatG: 0, fiberG: 0 },
      { labelSo: 'Caano lo’', gramsOrMl: 150, unit: 'ml', kcal: 91.5, proteinG: 4.8, carbsG: 7.2, fatG: 5.0, fiberG: 0 },
    ],
    noteSo: 'Laga xisaabiyey 100ml qaxwo + 150ml caano lo’',
  },
  {
    id: 'drink_caano_geel',
    nameSo: 'Caano geel',
    nameEn: 'Camel milk',
    category: 'drink',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'ml',
    kcalPerBase: 60,
    proteinPerBase: 3.1,
    carbsPerBase: 4.5,
    fatPerBase: 3.5,
    fiberPerBase: 0,
    noteSo: '200ml = 120 kcal · 6.2g Borotiin',
  },
  {
    id: 'drink_caano_lo',
    nameSo: 'Caano lo’',
    nameEn: 'Cow milk',
    category: 'drink',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'ml',
    kcalPerBase: 61,
    proteinPerBase: 3.2,
    carbsPerBase: 4.8,
    fatPerBase: 3.3,
    fiberPerBase: 0,
    noteSo: '200ml = 122 kcal · 6.4g Borotiin',
  },
  {
    id: 'drink_caano_ari',
    nameSo: 'Caano ari',
    nameEn: 'Goat milk',
    category: 'drink',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'ml',
    kcalPerBase: 69,
    proteinPerBase: 3.6,
    carbsPerBase: 4.5,
    fatPerBase: 4.1,
    fiberPerBase: 0,
    noteSo: '200ml = 138 kcal · 7.2g Borotiin',
  },
  {
    id: 'drink_smoothie_moos',
    nameSo: 'Fruit la shiiday (Moos + Caano geel)',
    nameEn: 'Banana & Camel Milk Smoothie',
    category: 'drink',
    slots: ['breakfast', 'lunch'],
    unitType: 'ml',
    kcalPerBase: 78, // 105 + 90 = 195 kcal per 250ml serving
    proteinPerBase: 2.38,
    carbsPerBase: 13.5,
    fatPerBase: 2.26,
    fiberPerBase: 1.24,
    isCompositeDrink: true,
    compositeIngredients: [
      { labelSo: 'Moos', gramsOrMl: 1, unit: 'xabbo', kcal: 105, proteinG: 1.3, carbsG: 27, fatG: 0.4, fiberG: 3.1 },
      { labelSo: 'Caano geel', gramsOrMl: 150, unit: 'ml', kcal: 90, proteinG: 4.7, carbsG: 6.8, fatG: 5.3, fiberG: 0 },
    ],
    noteSo: '1 Moos + 150ml Caano geel (sonkor cad la’aan)',
  },

  // ==================== HIGH-PROTEIN MASS-GAIN SHAKES (WEIGHT / MUSCLE GAIN) ====================
  {
    id: 'drink_shake_mass_oats',
    nameSo: 'Protein Shake Miisaan Kordhin (Caano + Oats + Moos + Sisin + Malab)',
    nameEn: 'High-Protein Natural Mass Gainer Shake',
    category: 'drink',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'ml',
    kcalPerBase: 157.5, // Exact sum below = 630 kcal for 400ml serving
    proteinPerBase: 5.33,
    carbsPerBase: 21.8,
    fatPerBase: 5.55,
    fiberPerBase: 2.68,
    isCompositeDrink: true,
    isGainShake: true,
    compositeIngredients: [
      { labelSo: 'Caano geel/lo’', gramsOrMl: 250, unit: 'ml', kcal: 152.5, proteinG: 8.0, carbsG: 12.0, fatG: 8.3, fiberG: 0 },
      { labelSo: 'Oats qalalan', gramsOrMl: 50, unit: 'g', kcal: 194.5, proteinG: 8.5, carbsG: 33.2, fatG: 3.5, fiberG: 5.3 },
      { labelSo: 'Moos', gramsOrMl: 1, unit: 'xabbo', kcal: 105, proteinG: 1.3, carbsG: 27.0, fatG: 0.4, fiberG: 3.1 },
      { labelSo: 'Sisin', gramsOrMl: 20, unit: 'g', kcal: 114.6, proteinG: 3.5, carbsG: 4.7, fatG: 9.9, fiberG: 2.4 },
      { labelSo: 'Malab dabiici ah (1 qaaddo weyn)', gramsOrMl: 21, unit: 'g', kcal: 63.8, proteinG: 0.1, carbsG: 17.3, fatG: 0, fiberG: 0 },
    ],
    noteSo: 'Cabitaan borotiin & kaloor sare leh — si gaar ah ugu fiican miisaan kordhinta (630 kcal · 21g P)',
  },
  {
    id: 'drink_shake_avocado_power',
    nameSo: 'Protein Shake Avocado & Caano Ari (Avocado + Moos + Sisin + Malab)',
    nameEn: 'Avocado & Goat Milk Mass-Gain Shake',
    category: 'drink',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'ml',
    kcalPerBase: 147.8, // Exact sum = 591 kcal for 400ml serving
    proteinPerBase: 3.93,
    carbsPerBase: 15.88,
    fatPerBase: 7.58,
    fiberPerBase: 2.9,
    isCompositeDrink: true,
    isGainShake: true,
    compositeIngredients: [
      { labelSo: 'Caano ari', gramsOrMl: 250, unit: 'ml', kcal: 172.5, proteinG: 9.0, carbsG: 11.3, fatG: 10.3, fiberG: 0 },
      { labelSo: 'Avocado', gramsOrMl: 100, unit: 'g', kcal: 160, proteinG: 2.0, carbsG: 8.5, fatG: 14.7, fiberG: 6.7 },
      { labelSo: 'Moos', gramsOrMl: 1, unit: 'xabbo', kcal: 105, proteinG: 1.3, carbsG: 27.0, fatG: 0.4, fiberG: 3.1 },
      { labelSo: 'Sisin', gramsOrMl: 15, unit: 'g', kcal: 86, proteinG: 2.7, carbsG: 3.5, fatG: 7.5, fiberG: 1.8 },
      { labelSo: 'Malab dabiici ah (1 qaaddo weyn)', gramsOrMl: 21, unit: 'g', kcal: 63.8, proteinG: 0.1, carbsG: 17.3, fatG: 0, fiberG: 0 },
    ],
    noteSo: 'Dufan caafimaad leh & tamar sare oo miisaanka kordhisa (587 kcal · 15g P)',
  },
  {
    id: 'drink_shake_ultra_protein',
    nameSo: 'Ultra Protein Shake (Caano Ari + Oats + Sisin + Moos + Malab)',
    nameEn: 'High-Protein Muscle & Mass Shake',
    category: 'drink',
    slots: ['breakfast', 'lunch', 'dinner'],
    unitType: 'ml',
    kcalPerBase: 173.6, // Exact sum = 781 kcal for 450ml serving
    proteinPerBase: 6.16,
    carbsPerBase: 22.13,
    fatPerBase: 6.89,
    fiberPerBase: 2.89,
    isCompositeDrink: true,
    isGainShake: true,
    compositeIngredients: [
      { labelSo: 'Caano ari', gramsOrMl: 300, unit: 'ml', kcal: 207, proteinG: 10.8, carbsG: 13.5, fatG: 12.3, fiberG: 0 },
      { labelSo: 'Oats qalalan', gramsOrMl: 60, unit: 'g', kcal: 233.4, proteinG: 10.1, carbsG: 39.8, fatG: 4.1, fiberG: 6.4 },
      { labelSo: 'Sisin', gramsOrMl: 30, unit: 'g', kcal: 171.9, proteinG: 5.3, carbsG: 7.0, fatG: 14.9, fiberG: 3.5 },
      { labelSo: 'Moos', gramsOrMl: 1, unit: 'xabbo', kcal: 105, proteinG: 1.3, carbsG: 27.0, fatG: 0.4, fiberG: 3.1 },
      { labelSo: 'Malab dabiici ah (1 qaaddo weyn)', gramsOrMl: 21, unit: 'g', kcal: 63.8, proteinG: 0.1, carbsG: 17.3, fatG: 0, fiberG: 0 },
    ],
    noteSo: 'Shake-ka ugu borotiinka badan dabiiciga (781 kcal · 28g P; +1 scoop Whey haddii aad haysato = +24g P)',
  },
];

/** Verified natural honey (USDA: 304 kcal, 0.3g P, 82.4g C, 0g F per 100g) */
export const HONEY_NUTRITION_PER_100G = {
  kcal: 304,
  proteinG: 0.3,
  carbsG: 82.4,
  fatG: 0,
  fiberG: 0.2,
} as const;

/** Verified white sugar (USDA: 387 kcal, 100g C per 100g -> 1 tsp 4g = 16 kcal) */
export const SUGAR_NUTRITION_PER_TSP = {
  grams: 4,
  kcal: 16,
  carbsG: 4,
} as const;

export interface SugarHoneyRule {
  sugarTeaspoonsPerCup: number;
  sugarGramsPerCup: number;
  sugarKcal: number;
  honeyGramsRecommended: number;
  honeyLabelSo: string;
  honeyKcal: number;
  honeyCarbsG: number;
  drinkInstructionSo: string;
  drinkInstructionEn: string;
  oilCapMlPerMeal: number;
  oilCapLabelSo: string;
}

export function getClinicalSweetenerAndOilRule(
  goal: ClinicalGoalKey | string,
  isPregnant = false,
  isBreastfeeding = false,
): SugarHoneyRule {
  const g = String(goal || 'fitness').toLowerCase();
  const isFatLoss = !isPregnant && !isBreastfeeding && (g === 'loss' || g === 'lean');
  const isGain = !isPregnant && g === 'gain';

  if (isFatLoss) {
    return {
      sugarTeaspoonsPerCup: 0,
      sugarGramsPerCup: 0,
      sugarKcal: 0,
      honeyGramsRecommended: 5, // ~1 small tsp max optional
      honeyLabelSo: '½–1 qaaddo yar malab dabiici ah (5g)',
      honeyKcal: 15,
      honeyCarbsG: 4.1,
      drinkInstructionSo: 'Sonkor la’aan (0g) — haddii aad macaan rabto ku dar ½ qaaddo yar malab dabiici ah oo kaliya',
      drinkInstructionEn: 'No sugar (0g) — optional ½ tsp natural honey only',
      oilCapMlPerMeal: 5,
      oilCapLabelSo: 'Ugu badnaan 1 qaaddo yar (5ml) saxankii',
    };
  }

  if (isGain) {
    return {
      sugarTeaspoonsPerCup: 1.5,
      sugarGramsPerCup: 6,
      sugarKcal: 24,
      honeyGramsRecommended: 15, // ~1 tbsp
      honeyLabelSo: '1 qaaddo weyn malab dabiici ah (15g)',
      honeyKcal: 46,
      honeyCarbsG: 12.4,
      drinkInstructionSo: 'Ku dar 1–2 qaaddo yar sonkor (6–8g) ama 1 qaaddo weyn malab dabiici ah (15g) si kaloorku kuugu kordho',
      drinkInstructionEn: 'Add 1–2 tsp sugar (6–8g) or 1 tbsp natural honey (15g) to support calorie surplus',
      oilCapMlPerMeal: 15,
      oilCapLabelSo: 'Ilaa 2–3 qaaddo yar (10–15ml) saxankii',
    };
  }

  if (isPregnant || isBreastfeeding) {
    return {
      sugarTeaspoonsPerCup: 0.5,
      sugarGramsPerCup: 2,
      sugarKcal: 8,
      honeyGramsRecommended: 7, // 1 tsp
      honeyLabelSo: '1 qaaddo yar malab dabiici ah (7g)',
      honeyKcal: 21,
      honeyCarbsG: 5.8,
      drinkInstructionSo: 'Sonkor la’aan ama ugu badnaan ½ qaaddo yar sonkor (2g) / 1 qaaddo yar malab dabiici ah (7g)',
      drinkInstructionEn: 'Unsweetened or max ½ tsp sugar (2g) / 1 tsp natural honey (7g)',
      oilCapMlPerMeal: 10,
      oilCapLabelSo: '1–2 qaaddo yar (5–10ml) saxankii',
    };
  }

  // Maintenance / Fitness / Football
  return {
    sugarTeaspoonsPerCup: 1,
    sugarGramsPerCup: 4,
    sugarKcal: 16,
    honeyGramsRecommended: 7, // 1 tsp
    honeyLabelSo: '1 qaaddo yar malab dabiici ah (7g)',
    honeyKcal: 21,
    honeyCarbsG: 5.8,
    drinkInstructionSo: 'Sonkor la’aan ama ugu badnaan 1 qaaddo yar sonkor (4g) / 1 qaaddo yar malab dabiici ah (7g)',
    drinkInstructionEn: 'No sugar or max 1 tsp sugar (4g) / 1 tsp natural honey (7g)',
    oilCapMlPerMeal: 10,
    oilCapLabelSo: '1–2 qaaddo yar (5–10ml) saxankii',
  };
}

export function getVerifiedFoodById(id: string): VerifiedFoodItem | undefined {
  return VERIFIED_CLINICAL_FOODS.find((f) => f.id === id);
}

export interface FoodHealthAdvisory {
  foodId: string;
  foodNameSo: string;
  status: 'daily_ok' | 'limited' | 'not_allowed';
  maxPerWeek: number | null;
  shortLabelSo: string;
  shortLabelEn: string;
  reasonSo: string;
  reasonEn: string;
}

/**
 * Clinical doctor-grade advisory explaining whether a food is safe daily,
 * restricted to a small/weekly limit, or NOT allowed for the user's health/goal.
 */
export function getClinicalFoodHealthAdvisory(
  foodId: string,
  options?: {
    slot?: CompoundMealSlot;
    goal?: ClinicalGoalKey | string;
    isPregnant?: boolean;
    isBreastfeeding?: boolean;
    heavyDinnerBlocked?: boolean;
  },
): FoodHealthAdvisory | null {
  const item = getVerifiedFoodById(foodId);
  if (!item) return null;

  const isPregnant = Boolean(options?.isPregnant);
  const isBreastfeeding = Boolean(options?.isBreastfeeding);
  const g = String(options?.goal || 'fitness').toLowerCase();
  const isFatLoss = !isPregnant && !isBreastfeeding && (g === 'loss' || g === 'lean');
  const slot = options?.slot;

  // 1. Liver (Beer): Strictly blocked during pregnancy; max 1-2x/week for others
  if (item.isLiver) {
    if (isPregnant) {
      return {
        foodId: item.id,
        foodNameSo: item.nameSo,
        status: 'not_allowed',
        maxPerWeek: 0,
        shortLabelSo: 'Looma oggola (Uurka)',
        shortLabelEn: 'Not allowed (Pregnancy)',
        reasonSo:
          'Beerka xoolaha waxaa ku badan Vitamin A (retinol) oo waxyeello u geysan kara koritaanka ilmaha caloosha ku jira. Inta uurka lagu jiro waa ka mamnuuc — ku beddelo Dooro, Malay ama Hilib caato ah.',
        reasonEn:
          'Animal liver is very high in Vitamin A (retinol), which can harm fetal development. It is blocked during pregnancy — choose chicken, fish, or lean meat instead.',
      };
    }
    return {
      foodId: item.id,
      foodNameSo: item.nameSo,
      status: 'limited',
      maxPerWeek: 2,
      shortLabelSo: 'Joogto lama cuno · Max 1–2× / todd.',
      shortLabelEn: 'Not daily · Max 1–2× / week',
      reasonSo:
        'Beerku wuxuu qani ku yahay Birta & Vitamin A, laakiin cunista maalinlaha ah waxay kordhisaa Vitamin A & kolestaroolka oo beerka culays ku keeni kara. Jadwalkaagu wuxuu kuugu darayaa ugu badnaan 1–2 maalmood toddobaadkii.',
      reasonEn:
        'Liver is rich in iron and Vitamin A, but daily intake can cause Vitamin A overload and high cholesterol. Your schedule limits it to max 1–2 days per week.',
    };
  }

  // 2. Mass-gain protein shakes on strict fat-loss goals
  if (item.isGainShake && isFatLoss) {
    return {
      foodId: item.id,
      foodNameSo: item.nameSo,
      status: 'not_allowed',
      maxPerWeek: 0,
      shortLabelSo: 'Looma oggola (Miisaan dhimis)',
      shortLabelEn: 'Not allowed (Fat loss)',
      reasonSo:
        'Protein Shake-yada miisaan kordhintu waxay leeyihiin 580–780 kcal hal galaas; waxay kordhiyaan miisaanka mana ku habboona qorshaha miisaan dhimista.',
      reasonEn:
        'Mass-gain shakes pack 580–780 kcal per glass and cause weight gain, so they are blocked on a fat-loss plan.',
    };
  }

  // 3. Heavy refined dinner carbs when light dinner is active
  if (
    slot === 'dinner' &&
    options?.heavyDinnerBlocked &&
    (item.id === 'carb_bariis' || item.id === 'carb_baasto' || item.id === 'carb_muufo_qamadi')
  ) {
    return {
      foodId: item.id,
      foodNameSo: item.nameSo,
      status: 'not_allowed',
      maxPerWeek: 0,
      shortLabelSo: 'Looma oggola (Casho fudud)',
      shortLabelEn: 'Blocked (Light dinner)',
      reasonSo:
        'Cunto culus oo carbs badan habeenkii kahor hurdada waxay yaraysaa gubashada baruurta waxayna culeys ku keentaa dheefshiidka. Cashada ku dooro Soor, Canjeero qamadi yar, ama khudaar iyo borotiin.',
      reasonEn:
        'Heavy high-carb dinners before sleep slow fat loss and digestion. Choose light dinner options instead.',
    };
  }

  // 4. Red meat (Hilib lo', geel, ari): max 2-3x/week recommended
  if (item.id === 'prot_hilib_lo' || item.id === 'prot_hilib_geel' || item.id === 'prot_hilib_ari') {
    return {
      foodId: item.id,
      foodNameSo: item.nameSo,
      status: 'limited',
      maxPerWeek: 3,
      shortLabelSo: 'Xaddi xaddidan · Max 2–3× / todd.',
      shortLabelEn: 'Moderate · Max 2–3× / week',
      reasonSo:
        'Hilibka cas haddii maalin kasta la badiyo wuxuu kordhiyaa dufanka buuxa (saturated fat) iyo culayska wadnaha/dheefshiidka. Jadwalkaagu wuxuu kuugu qorayaa 2–3 maalmood toddobaadkii isagoo kula beddelaya Dooro ama Malay.',
      reasonEn:
        'Eating red meat daily increases saturated fat and cardiovascular load. Your schedule limits it to 2–3 days/week balanced with chicken or fish.',
    };
  }

  // 5. Fried egg (Ukun la dubay): controlled cooking oil
  if (item.id === 'prot_ukun_dubay') {
    return {
      foodId: item.id,
      foodNameSo: item.nameSo,
      status: 'limited',
      maxPerWeek: 4,
      shortLabelSo: 'Saliid yar ku dub (5ml)',
      shortLabelEn: 'Cook with max 5ml oil',
      reasonSo:
        'Ukunta la dubay haddii saliid badan lagu shiilo maalin walba waxay kordhisaa dufanka iyo kaloorka. Ku dub ugu badnaan 1 qaaddo yar (5ml) saliid ah.',
      reasonEn:
        'Frying eggs in excess oil daily adds hidden calories and fat. Limit cooking oil to max 1 tsp (5ml).',
    };
  }

  // 6. Refined white flour carbs (Rooti bur, Canjeero bur, Muufo bur, Baasto)
  if (
    item.id === 'carb_rooti_bur' ||
    item.id === 'carb_canjeero_bur' ||
    item.id === 'carb_muufo_bur' ||
    (item.id === 'carb_baasto' && isFatLoss)
  ) {
    return {
      foodId: item.id,
      foodNameSo: item.nameSo,
      status: 'limited',
      maxPerWeek: isFatLoss ? 2 : 4,
      shortLabelSo: isFatLoss ? 'Xaddi yar · Max 1–2× / todd.' : 'La beddelo Qamadi / Soor',
      shortLabelEn: isFatLoss ? 'Small portion · Max 1–2× / wk' : 'Rotate with whole grains',
      reasonSo: isFatLoss
        ? 'Burka cad iyo baastadu si degdeg ah ayay u kiciyaan sonkorta dhiigga waxayna yareeyaan dheregga, taas oo gaabin karta miisaan dhimista. Xaddi yar (1–2× toddobaadkii) ayaa la oggol yahay; Qamadiga, Bulgurka ama Soortu way ka caafimaad badan yihiin.'
        : 'Burka cad faybarkiisu wuu yar yahay; joogto ha ka dhigin ee la beddelo Qamadi, Oats ama Soor si dheefshiidka iyo tamartu u fiicnaadaan.',
      reasonEn:
        'Refined white flour spikes blood sugar faster and has low fiber. Keep portions small and rotate with whole-wheat, bulgur, oats, or sorghum.',
    };
  }

  // 7. Sweet fruits / juices on strict fat loss
  if (
    isFatLoss &&
    (item.id === 'prod_cambo' || item.id === 'drink_casiir_bambeelmo' || item.id === 'drink_smoothie_moos')
  ) {
    return {
      foodId: item.id,
      foodNameSo: item.nameSo,
      status: 'limited',
      maxPerWeek: 3,
      shortLabelSo: 'Xaddi yar (Miisaan dhimis)',
      shortLabelEn: 'Small portion (Fat loss)',
      reasonSo:
        'Casiirrada iyo miraha macaan sonkortooda dabiiciga ah haddii maalin walba la badiyo waxay gaabisaa gubashada baruurta. Jadwalkaagu wuxuu kuugu qorayaa qaddar yar oo xisaabsan.',
      reasonEn:
        'Higher-sugar fruits and juices can slow fat loss if taken daily in large portions. Keep them to controlled servings.',
    };
  }

  return null;
}

export function getClinicalMealAdvisoriesForSelection(
  foodIds: string[],
  options?: {
    slot?: CompoundMealSlot;
    goal?: ClinicalGoalKey | string;
    isPregnant?: boolean;
    isBreastfeeding?: boolean;
    heavyDinnerBlocked?: boolean;
  },
): FoodHealthAdvisory[] {
  const seen = new Set<string>();
  const out: FoodHealthAdvisory[] = [];
  for (const id of foodIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const adv = getClinicalFoodHealthAdvisory(id, options);
    if (adv) out.push(adv);
  }
  return out;
}

export function getFoodsForSlotAndCategory(
  slot: CompoundMealSlot,
  category: CompoundCategory,
  options?: { goal?: ClinicalGoalKey | string; isPregnant?: boolean; includeRestricted?: boolean },
): VerifiedFoodItem[] {
  const isPregnant = Boolean(options?.isPregnant);
  const isGain = String(options?.goal || '').toLowerCase() === 'gain';
  const includeRestricted = Boolean(options?.includeRestricted);

  return VERIFIED_CLINICAL_FOODS.filter((item) => {
    if (item.category !== category) return false;
    if (!item.slots.includes(slot)) return false;
    if (!includeRestricted && isPregnant && item.isLiver) return false;
    if (!includeRestricted && item.isGainShake && !isGain && (options?.goal === 'loss' || options?.goal === 'lean')) {
      return false;
    }
    return true;
  });
}

export interface CompoundMealInput {
  slot: CompoundMealSlot;
  carbId: string;
  proteinId: string;
  fatId: string;
  produceId: string;
  drinkId: string;
  /** Whether to include natural honey (Malab) in this meal */
  includeHoney?: boolean;
  /** Whether customer wants their tea/coffee unsweetened or with their goal's allowed sweetener */
  drinkSweetenerMode?: 'unsweetened' | 'goal_honey' | 'goal_sugar';
  targetKcal: number;
  targetProteinG: number;
  targetFatG: number;
  goal: ClinicalGoalKey | string;
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
}

export interface SolvedCompoundLine {
  category: CompoundCategory | 'honey';
  foodId: string;
  nameSo: string;
  amountLabelSo: string;
  gramsOrMl: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  noteSo?: string;
}

export interface SolvedCompoundMeal {
  slot: CompoundMealSlot;
  titleSo: string;
  titleEn: string;
  lines: SolvedCompoundLine[];
  breakdownLinesSo: string[];
  totalGrams: number;
  kcalApprox: number;
  pGrams: number;
  cGrams: number;
  fGrams: number;
  fiberGrams: number;
  addedOilMl: number;
  honeyGrams: number;
  drinkSugarInstructionSo: string;
  clinicalNotesSo: string[];
  hasGainShake: boolean;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function roundToStep(n: number, step: number): number {
  return Math.round(n / step) * step;
}

function computeScaledNutrition(item: VerifiedFoodItem, quantity: number) {
  const factor = item.unitType === 'piece' ? quantity : quantity / 100;
  return {
    kcal: round1(item.kcalPerBase * factor),
    proteinG: round1(item.proteinPerBase * factor),
    carbsG: round1(item.carbsPerBase * factor),
    fatG: round1(item.fatPerBase * factor),
    fiberG: round1(item.fiberPerBase * factor),
    weightG: item.unitType === 'piece' ? Math.round(quantity * (item.pieceGrams || 50)) : Math.round(quantity),
  };
}

/**
 * Doctor-Grade Clinical Compound Meal Solver
 *
 * Solves exact grams for a 5-component Somali plate:
 *   Carbs + Protein + Healthy Fat (single controlled oil / avocado / sisin) + Khudaar/Miro + Cabitaan (+ Malab)
 *
 * Clinical ordering:
 *   1. Lock Protein grams first to hit meal protein target (respecting Beer pregnancy safety).
 *   2. Add Khudaar/Miro (high-volume veg for satiety, goal-smart fruit portions).
 *   3. Add Cabitaan + exact goal-based sugar/honey instruction (and full verified mass-gain shake for gainers).
 *   4. Add Healthy Fat adjusted for fat ALREADY inside Protein & Drink (so oil never overflows daily fat budget!).
 *   5. Solve exact Carb grams from remaining meal calories (clamped to realistic plate portions).
 */
export function solveClinicalCompoundMeal(input: CompoundMealInput): SolvedCompoundMeal {
  const isPregnant = Boolean(input.isPregnant);
  const isBreastfeeding = Boolean(input.isBreastfeeding);
  const g = String(input.goal || 'fitness').toLowerCase();
  const isFatLoss = !isPregnant && !isBreastfeeding && (g === 'loss' || g === 'lean');
  const isGain = !isPregnant && g === 'gain';

  const rule = getClinicalSweetenerAndOilRule(g, isPregnant, isBreastfeeding);
  const clinicalNotesSo: string[] = [];

  // Resolve verified items with safe fallbacks
  const carb =
    getVerifiedFoodById(input.carbId) ||
    getFoodsForSlotAndCategory(input.slot, 'carb', { goal: g, isPregnant })[0] ||
    VERIFIED_CLINICAL_FOODS[0];

  let protein =
    getVerifiedFoodById(input.proteinId) ||
    getFoodsForSlotAndCategory(input.slot, 'protein', { goal: g, isPregnant })[0] ||
    VERIFIED_CLINICAL_FOODS.find((x) => x.id === 'prot_dooro')!;

  // Medical safety guard: block liver in pregnancy
  if (isPregnant && protein.isLiver) {
    protein = getVerifiedFoodById('prot_dooro')!;
    clinicalNotesSo.push('Badbaadada Uurka: Beerka (Vitamin A sare) waxaa lagu beddelay Dooro si hooyada iyo ilmuhu u badbaadaan.');
  } else if (protein.isLiver) {
    clinicalNotesSo.push('Talo Dhakhtar: Beerka ku koob 1–2 jeer toddobaadkii (Vitamin A sare dartiis).');
  }

  const fat =
    getVerifiedFoodById(input.fatId) ||
    getVerifiedFoodById('fat_oil_controlled')!;

  const produce =
    getVerifiedFoodById(input.produceId) ||
    getVerifiedFoodById('prod_saladh_mix')!;

  const drink =
    getVerifiedFoodById(input.drinkId) ||
    getVerifiedFoodById('drink_biyo')!;

  const mealTargetKcal = Math.max(260, Math.min(1450, Math.round(input.targetKcal || 550)));
  const mealTargetP = Math.max(18, Math.min(75, Math.round(input.targetProteinG || 32)));
  const mealTargetF = Math.max(8, Math.min(48, Math.round(input.targetFatG || 16)));

  const lines: SolvedCompoundLine[] = [];

  // ------------------------------------------------------------------
  // STEP 1: CABITAAN (Drink + exact sugar/honey or verified Gain Shake)
  // ------------------------------------------------------------------
  let drinkMl = 250;
  let drinkNut = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, weightG: 250 };
  let drinkAmountLabel = '1 koob (250ml)';
  let drinkNote = '';
  let drinkSugarInstructionSo = rule.drinkInstructionSo;

  if (drink.id === 'drink_biyo') {
    drinkMl = 300;
    drinkAmountLabel = '1–2 koob (300ml)';
    drinkSugarInstructionSo = '';
  } else if (drink.id === 'drink_casiir_bambeelmo') {
    drinkMl = isFatLoss ? 180 : 220;
    drinkNut = computeScaledNutrition(drink, drinkMl);
    drinkAmountLabel = `1 koob (${drinkMl}ml) — sonkor cad la’aan`;
    drinkSugarInstructionSo = 'Casiir liin-bambeelmo dabiici ah — sonkor cad ha ku darin';
  } else if (drink.isGainShake && drink.compositeIngredients) {
    drinkMl = drink.id === 'drink_shake_ultra_protein' ? 450 : 400;
    const sum = drink.compositeIngredients.reduce(
      (acc, c) => ({
        kcal: acc.kcal + c.kcal,
        proteinG: acc.proteinG + c.proteinG,
        carbsG: acc.carbsG + c.carbsG,
        fatG: acc.fatG + c.fatG,
        fiberG: acc.fiberG + c.fiberG,
      }),
      { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 },
    );
    drinkNut = {
      kcal: round1(sum.kcal),
      proteinG: round1(sum.proteinG),
      carbsG: round1(sum.carbsG),
      fatG: round1(sum.fatG),
      fiberG: round1(sum.fiberG),
      weightG: drinkMl,
    };
    const ingSummary = drink.compositeIngredients
      .map((i) => `${i.gramsOrMl}${i.unit === 'xabbo' ? ' ' + i.unit : i.unit} ${i.labelSo}`)
      .join(' + ');
    drinkAmountLabel = `1 galaas weyn (~${drinkMl}ml)`;
    drinkNote = `Waxaa ku jira: ${ingSummary}`;
    drinkSugarInstructionSo = 'Macaanka dabiiciga ah (Moos + 1 qaaddo weyn Malab) ayaa ku jira — ha ku darin sonkor cad';
    if (isGain) {
      clinicalNotesSo.push('Cabitaan Borotiin Badan (Mass-Gain Shake): Wuxuu kuu fududeeyaa inaad gaarto kaloorka iyo borotiinka miisaan kordhinta.');
    }
  } else if (drink.isCompositeDrink && drink.compositeIngredients) {
    drinkMl = 250;
    const sum = drink.compositeIngredients.reduce(
      (acc, c) => ({
        kcal: acc.kcal + c.kcal,
        proteinG: acc.proteinG + c.proteinG,
        carbsG: acc.carbsG + c.carbsG,
        fatG: acc.fatG + c.fatG,
        fiberG: acc.fiberG + c.fiberG,
      }),
      { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 },
    );
    drinkNut = {
      kcal: round1(sum.kcal),
      proteinG: round1(sum.proteinG),
      carbsG: round1(sum.carbsG),
      fatG: round1(sum.fatG),
      fiberG: round1(sum.fiberG),
      weightG: drinkMl,
    };
    drinkAmountLabel = `1 koob (${drinkMl}ml)`;
    drinkNote = drink.compositeIngredients
      .map((i) => `${i.gramsOrMl}${i.unit === 'xabbo' ? ' ' + i.unit : i.unit} ${i.labelSo}`)
      .join(' + ');
    if (drink.acceptsSweetener) {
      const swMode = input.drinkSweetenerMode || (isFatLoss ? 'unsweetened' : 'goal_honey');
      if (swMode === 'goal_sugar' && rule.sugarTeaspoonsPerCup > 0) {
        drinkNut.kcal = round1(drinkNut.kcal + rule.sugarKcal);
        drinkNut.carbsG = round1(drinkNut.carbsG + rule.sugarGramsPerCup);
        drinkSugarInstructionSo = `Sonkor xaddidan: ${rule.sugarTeaspoonsPerCup} qaaddo yar (${rule.sugarGramsPerCup}g · +${rule.sugarKcal} kcal)`;
      } else if (swMode === 'unsweetened' || isFatLoss) {
        drinkSugarInstructionSo = 'Sonkor la’aan (0g)';
      } else {
        drinkSugarInstructionSo = rule.drinkInstructionSo;
      }
      drinkNote = `${drinkNote} · ${drinkSugarInstructionSo}`;
    } else {
      drinkSugarInstructionSo = 'Sonkor cad la’aan (macaanka miraha kaliya)';
    }
  } else if (drink.acceptsSweetener) {
    drinkMl = 250;
    drinkNut = computeScaledNutrition(drink, drinkMl);
    const swMode = input.drinkSweetenerMode || (isFatLoss ? 'unsweetened' : 'goal_honey');
    if (swMode === 'goal_sugar' && rule.sugarTeaspoonsPerCup > 0) {
      drinkNut.kcal = round1(drinkNut.kcal + rule.sugarKcal);
      drinkNut.carbsG = round1(drinkNut.carbsG + rule.sugarGramsPerCup);
      drinkSugarInstructionSo = `Sonkor xaddidan: ${rule.sugarTeaspoonsPerCup} qaaddo yar (${rule.sugarGramsPerCup}g)`;
      drinkAmountLabel = `1 koob (${drinkMl}ml) + ${rule.sugarTeaspoonsPerCup} qaaddo yar sonkor`;
    } else if (swMode === 'goal_honey' && !input.includeHoney) {
      // Only add honey inside drink if not already added as separate honey line
      const hG = rule.honeyGramsRecommended;
      const hKcal = round1((HONEY_NUTRITION_PER_100G.kcal * hG) / 100);
      const hC = round1((HONEY_NUTRITION_PER_100G.carbsG * hG) / 100);
      drinkNut.kcal = round1(drinkNut.kcal + hKcal);
      drinkNut.carbsG = round1(drinkNut.carbsG + hC);
      drinkSugarInstructionSo = `Sonkor la’aan — ku dar ${rule.honeyLabelSo}`;
      drinkAmountLabel = `1 koob (${drinkMl}ml) + ${rule.honeyLabelSo}`;
    } else {
      drinkSugarInstructionSo = isFatLoss
        ? 'Sonkor la’aan (0g — yoolka miisaan dhimista)'
        : 'Sonkor la’aan (0g)';
      drinkAmountLabel = `1 koob (${drinkMl}ml) · Sonkor la’aan`;
    }
  } else {
    // Plain milk (camel / cow / goat)
    drinkMl = isGain ? 250 : isFatLoss ? 150 : 200;
    drinkNut = computeScaledNutrition(drink, drinkMl);
    drinkAmountLabel = `${drinkMl}ml (~${drinkMl >= 240 ? '1 koob weyn' : '1 koob'})`;
    drinkSugarInstructionSo = 'Caano nadiif ah — sonkor cad ha ku darin';
  }

  // ------------------------------------------------------------------
  // STEP 2: NATURAL HONEY (Malab dabiici ah — if enabled & not already in Gain Shake)
  // ------------------------------------------------------------------
  let honeyGrams = 0;
  let honeyNut = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };
  if (input.includeHoney && !drink.isGainShake) {
    honeyGrams = rule.honeyGramsRecommended;
    honeyNut = {
      kcal: round1((HONEY_NUTRITION_PER_100G.kcal * honeyGrams) / 100),
      proteinG: round1((HONEY_NUTRITION_PER_100G.proteinG * honeyGrams) / 100),
      carbsG: round1((HONEY_NUTRITION_PER_100G.carbsG * honeyGrams) / 100),
      fatG: 0,
      fiberG: 0,
    };
  }

  // ------------------------------------------------------------------
  // STEP 3: KHUDAAR / MIRO (Produce — fixed clinical portion)
  // ------------------------------------------------------------------
  let produceQty = 120;
  let produceAmountLabel = '120g';
  if (produce.id === 'prod_moos_liin_basbaas') {
    produceQty = isFatLoss && input.slot === 'dinner' ? 0.5 : 1;
    produceAmountLabel =
      produceQty === 0.5
        ? '½ xabbo Moos (~59g) + jeex liin dhanaan + basbaas'
        : '1 xabbo Moos (~118g) + jeex liin dhanaan + basbaas';
  } else if (produce.unitType === 'piece') {
    // Moos: 0.5 piece on fat-loss dinner, 1 full piece otherwise
    produceQty = isFatLoss && input.slot === 'dinner' ? 0.5 : 1;
    produceAmountLabel =
      produceQty === 0.5
        ? `½ xabbo (~${Math.round((produce.pieceGrams || 118) * 0.5)}g)`
        : `1 xabbo (~${produce.pieceGrams || 118}g)`;
  } else if (produce.isVegetable) {
    produceQty = input.slot === 'breakfast' ? 100 : 140;
    produceAmountLabel = `${produceQty}g (~1 saxan yar)`;
  } else {
    // Fruit by weight (Liin macaan, Cambo, Liin-bambeelmo)
    produceQty = isFatLoss ? 100 : isGain ? 150 : 120;
    produceAmountLabel = `${produceQty}g`;
  }
  const produceNut = computeScaledNutrition(produce, produceQty);

  // ------------------------------------------------------------------
  // STEP 4: PROTEIN (Solved first for body recomposition!)
  // Reserve small protein contribution from drink & carb (~6g baseline)
  // ------------------------------------------------------------------
  const expectedCarbP = carb.isZeroCarbOption ? 0 : Math.min(10, carb.proteinPerBase * 1.1);
  const neededFromProtein = Math.max(14, mealTargetP - drinkNut.proteinG - produceNut.proteinG - expectedCarbP);

  let proteinQty: number;
  let proteinAmountLabel: string;
  if (protein.unitType === 'piece') {
    const rawPieces = neededFromProtein / Math.max(4, protein.proteinPerBase);
    proteinQty = Math.max(2, Math.min(isGain ? 4 : 3, Math.round(rawPieces)));
    proteinAmountLabel = `${proteinQty} xabbo (~${proteinQty * (protein.pieceGrams || 50)}g)`;
  } else {
    const rawG = (neededFromProtein / Math.max(10, protein.proteinPerBase)) * 100;
    const minProtG = input.slot === 'breakfast' ? 80 : 100;
    const maxProtG = protein.id === 'prot_ukun_dubay' ? (isGain ? 200 : 150) : isGain ? 240 : 210;
    proteinQty = Math.max(minProtG, Math.min(maxProtG, roundToStep(rawG, 10)));
    if (protein.pieceGrams) {
      const approxPieces = Math.max(1, Math.round(proteinQty / protein.pieceGrams));
      proteinAmountLabel = `${proteinQty}g (~${approxPieces} ${protein.pieceLabelSo || 'xabbo'})`;
    } else {
      proteinAmountLabel = `${proteinQty}g (la kariyey)`;
    }
  }
  const proteinNut = computeScaledNutrition(protein, proteinQty);

  // ------------------------------------------------------------------
  // STEP 5: HEALTHY FAT (Accounts for fat ALREADY inside Protein + Drink!)
  // ------------------------------------------------------------------
  const fatAlreadyPresent = proteinNut.fatG + drinkNut.fatG + produceNut.fatG;
  const remainingFatG = Math.max(0, mealTargetF - fatAlreadyPresent);

  let fatQty = 0;
  let addedOilMl = 0;
  let fatAmountLabel = '';
  let fatNote = '';

  if (fat.id === 'fat_oil_controlled') {
    // Strictly controlled single oil: olive oil or regular cooking oil (capped per goal)
    const rawMl = Math.min(rule.oilCapMlPerMeal, remainingFatG);
    addedOilMl = Math.max(isFatLoss ? 5 : 5, Math.min(rule.oilCapMlPerMeal, roundToStep(rawMl || 5, 5)));
    // If protein/drink already brought heavy fat (e.g. gain shake + eggs), keep cooking oil minimal (5ml)
    if (fatAlreadyPresent >= mealTargetF + 4) {
      addedOilMl = 5;
      fatNote = 'Saliidda waa la yareeyey maadaama borotiinka/cabitaanku dufan leeyahay';
    } else {
      fatNote = rule.oilCapLabelSo;
    }
    fatQty = addedOilMl;
    const tsps = round1(addedOilMl / 5);
    fatAmountLabel = `${tsps} qaaddo yar (${addedOilMl}ml)`;
  } else if (fat.id === 'fat_avocado') {
    const rawG = (Math.max(5, remainingFatG) / fat.fatPerBase) * 100;
    fatQty = Math.max(35, Math.min(isGain ? 100 : 80, roundToStep(rawG, 10)));
    fatAmountLabel = `${fatQty}g (~${fatQty <= 50 ? '¼' : '½'} xabbo)`;
    fatNote = 'Karinta ku koob ugu badnaan ½ qaaddo yar oo saliid ah';
  } else {
    // Sisin (Sesame seeds)
    const rawG = (Math.max(5, remainingFatG) / fat.fatPerBase) * 100;
    fatQty = Math.max(10, Math.min(isGain ? 30 : 20, roundToStep(rawG, 5)));
    fatAmountLabel = `${fatQty}g (~${Math.max(1, Math.round(fatQty / 10))} qaaddo weyn)`;
    fatNote = 'Sisin dabiici ah oo kalsiyam & dufan fiican leh';
  }
  const fatNut = computeScaledNutrition(fat, fatQty);

  // ------------------------------------------------------------------
  // STEP 6: CARBS (Solved precisely from remaining meal calories!)
  // ------------------------------------------------------------------
  const usedKcalBeforeCarb = proteinNut.kcal + fatNut.kcal + produceNut.kcal + drinkNut.kcal + honeyNut.kcal;
  const remainingKcalForCarb = Math.max(0, mealTargetKcal - usedKcalBeforeCarb);

  let carbQty = 0;
  let carbNut = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, weightG: 0 };
  let carbAmountLabel = '0g';

  if (!carb.isZeroCarbOption && carb.kcalPerBase > 0) {
    const rawCarbG = (remainingKcalForCarb / carb.kcalPerBase) * 100;
    const isDryOats = carb.id === 'carb_oats';
    const isBreadOrCanjeero =
      carb.id.includes('rooti') || carb.id.includes('canjeero') || carb.id.includes('muufo');

    const minCarbG = isDryOats ? 35 : isBreadOrCanjeero ? 60 : 100;
    const maxCarbG = isDryOats ? (isGain ? 110 : 80) : isBreadOrCanjeero ? (isGain ? 210 : 160) : (isGain ? 360 : 280);

    carbQty = Math.max(minCarbG, Math.min(maxCarbG, roundToStep(rawCarbG, 10)));
    carbNut = computeScaledNutrition(carb, carbQty);

    if (carb.pieceGrams) {
      const pieces = Math.max(1, Math.round((carbQty / carb.pieceGrams) * 2) / 2);
      carbAmountLabel = `${carbQty}g (~${pieces} ${carb.pieceLabelSo || 'xabbo'})`;
    } else if (isDryOats) {
      carbAmountLabel = `${carbQty}g qalalan (~${Math.max(3, Math.round(carbQty / 10))} qaaddo weyn)`;
    } else {
      carbAmountLabel = `${carbQty}g (la kariyey)`;
    }
  } else {
    carbAmountLabel = 'Carbs la’aan (khudaar & borotiin kaliya)';
  }

  // Assemble ordered clinical plate lines
  if (!carb.isZeroCarbOption) {
    lines.push({
      category: 'carb',
      foodId: carb.id,
      nameSo: carb.nameSo,
      amountLabelSo: carbAmountLabel,
      gramsOrMl: carbNut.weightG,
      kcal: carbNut.kcal,
      proteinG: carbNut.proteinG,
      carbsG: carbNut.carbsG,
      fatG: carbNut.fatG,
      fiberG: carbNut.fiberG,
      noteSo: carb.noteSo,
    });
  }

  lines.push({
    category: 'protein',
    foodId: protein.id,
    nameSo: protein.nameSo,
    amountLabelSo: proteinAmountLabel,
    gramsOrMl: proteinNut.weightG,
    kcal: proteinNut.kcal,
    proteinG: proteinNut.proteinG,
    carbsG: proteinNut.carbsG,
    fatG: proteinNut.fatG,
    fiberG: proteinNut.fiberG,
    noteSo: protein.noteSo,
  });

  lines.push({
    category: 'fat',
    foodId: fat.id,
    nameSo: fat.nameSo,
    amountLabelSo: fatAmountLabel,
    gramsOrMl: fatNut.weightG,
    kcal: fatNut.kcal,
    proteinG: fatNut.proteinG,
    carbsG: fatNut.carbsG,
    fatG: fatNut.fatG,
    fiberG: fatNut.fiberG,
    noteSo: fatNote || fat.noteSo,
  });

  lines.push({
    category: 'produce',
    foodId: produce.id,
    nameSo: produce.nameSo,
    amountLabelSo: produceAmountLabel,
    gramsOrMl: produceNut.weightG,
    kcal: produceNut.kcal,
    proteinG: produceNut.proteinG,
    carbsG: produceNut.carbsG,
    fatG: produceNut.fatG,
    fiberG: produceNut.fiberG,
    noteSo: produce.noteSo,
  });

  if (honeyGrams > 0) {
    const honeyUsageSo = drink.acceptsSweetener
      ? 'ku qas shaahaaga/qaxwadaada beddelka sonkorta cad'
      : carb.id === 'carb_oats' || carb.id.includes('canjeero') || carb.id.includes('rooti')
        ? 'dusha kaga shub oats-ka ama canjeerada si tamar dabiici ah aad u hesho'
        : 'ku qas caanahaaga ama cab subaxdii beddelka sonkorta cad';
    const cleanHoneyAmt = rule.honeyLabelSo.replace(/\s*malab dabiici ah/i, '');
    lines.push({
      category: 'honey',
      foodId: 'malab_dabiici',
      nameSo: 'Malab dabiici ah',
      amountLabelSo: `${cleanHoneyAmt} — ${honeyUsageSo}`,
      gramsOrMl: honeyGrams,
      kcal: honeyNut.kcal,
      proteinG: honeyNut.proteinG,
      carbsG: honeyNut.carbsG,
      fatG: 0,
      fiberG: 0,
      noteSo: honeyUsageSo,
    });
  }

  lines.push({
    category: 'drink',
    foodId: drink.id,
    nameSo: drink.nameSo,
    amountLabelSo: drinkAmountLabel,
    gramsOrMl: drinkMl,
    kcal: drinkNut.kcal,
    proteinG: drinkNut.proteinG,
    carbsG: drinkNut.carbsG,
    fatG: drinkNut.fatG,
    fiberG: drinkNut.fiberG,
    noteSo: drink.id === 'drink_biyo' ? '' : drinkNote || drinkSugarInstructionSo,
  });

  const totals = lines.reduce(
    (acc, ln) => ({
      kcal: acc.kcal + ln.kcal,
      p: acc.p + ln.proteinG,
      c: acc.c + ln.carbsG,
      f: acc.f + ln.fatG,
      fiber: acc.fiber + ln.fiberG,
      grams: acc.grams + (ln.category === 'drink' ? 0 : ln.gramsOrMl),
    }),
    { kcal: 0, p: 0, c: 0, f: 0, fiber: 0, grams: 0 },
  );

  const titleSo = carb.isZeroCarbOption
    ? `${protein.nameSo} + ${produce.nameSo}`
    : `${carb.nameSo} + ${protein.nameSo}`;
  const titleEn = carb.isZeroCarbOption
    ? `${protein.nameEn} + ${produce.nameEn}`
    : `${carb.nameEn} + ${protein.nameEn}`;

  const breakdownLinesSo = lines.map((ln) => {
    if (ln.category === 'carb') {
      return `${ln.nameSo}: ${ln.amountLabelSo}`;
    }
    if (ln.category === 'protein') {
      return `${ln.nameSo}: ${ln.amountLabelSo}`;
    }
    if (ln.category === 'fat') {
      if (ln.foodId === 'fat_oil_controlled') {
        const cookVerb = protein.id === 'prot_ukun_dubay' ? 'Ku dub' : 'Ku kari';
        return `Saliidda karinta: ${cookVerb} ugu badnaan ${ln.amountLabelSo} Saliid Saytuun ama saliid caadi ah`;
      }
      if (ln.foodId === 'fat_sisin') {
        return `Sisin: ${ln.amountLabelSo} — ku rush oats-ka, canjeerada ama saladhka`;
      }
      return `Avocado (dhinaca saxanka): ${ln.amountLabelSo}`;
    }
    if (ln.category === 'produce') {
      if (ln.foodId === 'prod_moos_liin_basbaas') {
        return `Dhinac: ${ln.amountLabelSo}`;
      }
      return `Dhinac: ${ln.nameSo} — ${ln.amountLabelSo}`;
    }
    if (ln.category === 'honey') {
      return `Malab dabiici ah: ${ln.amountLabelSo}`;
    }
    // Drink line — NEVER print "sonkor la'aan" on plain water!
    if (ln.foodId === 'drink_biyo') {
      return `Cabitaan: ${ln.nameSo} — ${ln.amountLabelSo}`;
    }
    const suffix = ln.noteSo && !ln.amountLabelSo.includes(ln.noteSo) ? ` (${ln.noteSo})` : '';
    return `Cabitaan: ${ln.nameSo} — ${ln.amountLabelSo}${suffix}`;
  });

  return {
    slot: input.slot,
    titleSo,
    titleEn,
    lines,
    breakdownLinesSo,
    totalGrams: Math.round(totals.grams),
    kcalApprox: Math.round(totals.kcal),
    pGrams: round1(totals.p),
    cGrams: round1(totals.c),
    fGrams: round1(totals.f),
    fiberGrams: round1(totals.fiber),
    addedOilMl,
    honeyGrams,
    drinkSugarInstructionSo,
    clinicalNotesSo,
    hasGainShake: Boolean(drink.isGainShake),
  };
}

/**
 * Enforce authentic Somali culinary pairings so Book & Auto presets never
 * generate unnatural combinations (e.g., Canjeero + boiled egg, or Oats + salad/liver).
 */
export function normalizeSomaliCulinaryPair(
  slot: CompoundMealSlot,
  carbId: string,
  proteinId: string,
  produceId: string,
): { carbId: string; proteinId: string; produceId: string } {
  let cId = carbId;
  let pId = proteinId;
  let prId = produceId;

  const isCanjeero = cId === 'carb_canjeero_qamadi' || cId === 'carb_canjeero_bur';
  const isOats = cId === 'carb_oats';

  // Canjeero naturally pairs with fried/scrambled eggs (Ukun la dubay), beer, hilib, or dooro — NEVER boiled egg
  if (isCanjeero && pId === 'prot_ukun_karsan') {
    pId = 'prot_ukun_dubay';
  }
  // Oats pairs naturally with fruit (Moos) & eggs/milk — never savory salad, chili, or liver
  if (isOats) {
    if (pId.startsWith('prot_beer_') || pId.startsWith('prot_hilib_') || pId === 'prot_malay') {
      pId = 'prot_ukun_karsan';
    }
    if (
      prId === 'prod_saladh_mix' ||
      prId === 'prod_saladh_liin' ||
      prId === 'prod_khudaar_karooto' ||
      prId === 'prod_moos_liin_basbaas'
    ) {
      prId = 'prod_moos';
    }
  }
  // If Canjeero is paired with eggs, Moos + jeex liin dhanaan + basbaas is the beloved Somali classic
  if (slot === 'breakfast' && isCanjeero && pId === 'prot_ukun_dubay' && prId === 'prod_saladh_mix') {
    prId = 'prod_moos_liin_basbaas';
  }
  // Legacy grapefruit-as-produce fallback -> Moos + jeex liin dhanaan + basbaas
  if (prId === 'prod_liin_bambeelmo') {
    prId = slot === 'breakfast' ? 'prod_moos_liin_basbaas' : 'prod_saladh_liin';
  }

  return { carbId: cId, proteinId: pId, produceId: prId };
}

/**
 * Doctor-recommended automatic compound plate defaults per slot & goal.
 */
export function getRecommendedCompoundDefaults(
  slot: CompoundMealSlot,
  goal: ClinicalGoalKey | string,
  isPregnant = false,
): {
  carbId: string;
  proteinId: string;
  fatId: string;
  produceId: string;
  drinkId: string;
  includeHoney: boolean;
  drinkSweetenerMode: 'unsweetened' | 'goal_honey' | 'goal_sugar';
} {
  const g = String(goal || 'fitness').toLowerCase();
  const isGain = !isPregnant && g === 'gain';
  const isFatLoss = !isPregnant && (g === 'loss' || g === 'lean');

  if (slot === 'breakfast') {
    return {
      carbId: isGain ? 'carb_oats' : 'carb_canjeero_qamadi',
      proteinId: isGain ? 'prot_ukun_karsan' : 'prot_ukun_dubay',
      fatId: isGain ? 'fat_avocado' : 'fat_oil_controlled',
      produceId: isGain ? 'prod_moos' : 'prod_moos_liin_basbaas',
      drinkId: isGain ? 'drink_shake_mass_oats' : 'drink_shaah',
      includeHoney: !isGain, // Used to sweeten morning tea naturally (or drizzle on oats)
      drinkSweetenerMode: isFatLoss ? 'unsweetened' : 'goal_honey',
    };
  }

  if (slot === 'lunch') {
    return {
      carbId: isFatLoss ? 'carb_bulgur' : 'carb_bariis',
      proteinId: 'prot_dooro',
      fatId: isGain ? 'fat_avocado' : 'fat_oil_controlled',
      produceId: isFatLoss ? 'prod_saladh_liin' : 'prod_moos_liin_basbaas',
      drinkId: isGain ? 'drink_caano_geel' : 'drink_biyo',
      includeHoney: false,
      drinkSweetenerMode: 'unsweetened',
    };
  }

  // Dinner
  return {
    carbId: isFatLoss ? 'carb_soor' : 'carb_canjeero_qamadi',
    proteinId: isFatLoss ? 'prot_malay' : 'prot_dooro',
    fatId: 'fat_oil_controlled',
    produceId: isFatLoss ? 'prod_saladh_liin' : 'prod_moos_liin_basbaas',
    drinkId: isGain ? 'drink_shake_avocado_power' : 'drink_biyo',
    includeHoney: false,
    drinkSweetenerMode: 'unsweetened',
  };
}

/**
 * Convert a solved clinical compound meal into a SyncedMealEntry compatible
 * with SmartMealPlanView and TodayCheckinView (so dynamic App swaps work
 * seamlessly while keeping the static Book untouched!).
 */
export function solvedCompoundToSyncedMealEntry(
  solved: SolvedCompoundMeal,
  slotIndex: number,
): SyncedMealEntry {
  const id = `compound_${solved.slot}_${slotIndex}_${Date.now()}`;
  return {
    key: `recipe:${id}`,
    kind: 'recipe',
    id,
    slot: solved.slot,
    plateType: 'clinical_compound_5_part',
    title: solved.titleSo,
    englishName: solved.titleEn,
    dataQualityStatus: 'reference',
    cookedWeightMeasured: false,
    totalGrams: solved.totalGrams,
    addedOilGrams: solved.addedOilMl,
    kcalApprox: solved.kcalApprox,
    pGrams: solved.pGrams,
    cGrams: solved.cGrams,
    fGrams: solved.fGrams,
    fiberGrams: solved.fiberGrams,
    cookingMethod: 'Saxan 5-Qaybood (Clinical Compound)',
    oilAssumption:
      solved.addedOilMl > 0
        ? `Saliid Saytuun/Caadi xaddidan (${solved.addedOilMl}ml)`
        : 'Saliid dheeri ah laguma darin',
    sourceSummary: 'Xog la xaqiijiyey (FitPlan Clinical Compound)',
    ingredientRows: solved.lines.map((line) => ({
      id: line.foodId,
      name: line.nameSo,
      grams: line.gramsOrMl,
      state: 'cooked',
      measureTxt: line.amountLabelSo,
      kcal: line.kcal,
      p: line.proteinG,
      c: line.carbsG,
      f: line.fatG,
      fiber: line.fiberG,
      dataQualityStatus: 'reference',
      sourceRefId: line.foodId,
    })),
    breakdownLines: solved.breakdownLinesSo,
    warnings: solved.clinicalNotesSo,
  };
}
