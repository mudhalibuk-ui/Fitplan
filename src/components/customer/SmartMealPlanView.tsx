import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Ban,
  BookOpen,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  Droplets,
  Eye,
  FileDown,
  Flame,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  searchSomaliCatalog,
  toActiveMealPlanningMode,
  type ActiveMealPlanningMode,
  type CatalogCategoryKey,
  type EatingFrequency,
  type SyncedCatalogPlanSnapshot,
  type SyncedDaySlot,
  type SyncedMealEntry,
} from '../../lib/fitplanDomain';
import {
  clearMyFoodChoiceSlot,
  replaceMyFoodChoiceSlotWithLockedGrams,
  requestAutomaticMealFeedbackReplacement,
  resolveSectionHeroImage,
  type AutomaticFeedbackReplacementFailure,
  type AutomaticFeedbackReplacementSuccess,
  type AutomaticMealFeedbackType,
  type ExtendedDayTrackerEntry,
  type MealReplacementRecord,
  type MyFoodChoiceSlotResultSuccess,
  type ReplaceMealFoodFailure,
  type ReplaceableMealSlot,
} from '../../lib/fitplanSmartExperience';
import { resolveSomaliFoodImage } from '../../lib/somaliFoodImages';
import type { SavedFoodCatalogState } from '../SomaliFoodCatalogModal';
import type { AppLanguage } from '../../lib/customerStore';
import { FoodPhotoFrame, SemanticBanner, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';
import { CompoundMealBuilderModal } from './CompoundMealBuilderModal';
import {
  getClinicalSweetenerAndOilRule,
  getFoodsForSlotAndCategory,
  solvedCompoundToSyncedMealEntry,
  type CompoundMealSlot,
  type SolvedCompoundMeal,
  type VerifiedFoodItem,
} from '../../lib/clinicalCompoundMeals';
import { CustomDrinkBuilderCard, type CustomDrinkLogPayload } from './CustomDrinkBuilderCard';
import { ExtraFoodLogCard, type ExtraFoodLogPayload } from './ExtraFoodLogCard';

interface SmartMealPlanViewProps {
  lang: AppLanguage;
  todayDateIso: string;
  todayTracker: ExtendedDayTrackerEntry;
  catalogState: SavedFoodCatalogState;
  snapshot: SyncedCatalogPlanSnapshot;
  recentReplacements: MealReplacementRecord[];
  initialSwapSlot?: ReplaceableMealSlot | null;
  initialActiveMealSlot?: ReplaceableMealSlot | null;
  onClearInitialSwapSlot: () => void;
  onSelectInitialMode: (mode: ActiveMealPlanningMode) => void;
  onConfirmSwitchMode: (targetMode: ActiveMealPlanningMode) => void;
  onApplyMyFoodChoiceReplacement: (result: MyFoodChoiceSlotResultSuccess) => void;
  onClearMyFoodChoiceSlot: (
    updatedSnapshot: SyncedCatalogPlanSnapshot,
    updatedSelectedItems: SavedFoodCatalogState['selectedItems'],
  ) => void;
  onApplyAutomaticFeedbackReplacement: (result: AutomaticFeedbackReplacementSuccess) => void;
  onToggleMealEaten: (slot: ReplaceableMealSlot, entry: SyncedMealEntry, eaten: boolean) => void;
  onChangeFrequency: (freq: EatingFrequency) => void;
  onOpenFullCatalogPrefs: () => void;
  onExportPdf: () => void;
  onOpenClassicBook: () => void;
  bookPlanActive?: boolean;
  overriddenSlots?: Partial<Record<ReplaceableMealSlot, boolean>>;
  onResetSlotToBook?: (slot: ReplaceableMealSlot) => void;
  userGoal?: string;
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  waterTargetGlasses?: number;
  waterTargetMl?: number;
  onUpdateWaterGlasses?: (nextGlasses: number) => void;
  onLogCustomDrink?: (payload: CustomDrinkLogPayload) => void;
  onLogExtraFood?: (payload: ExtraFoodLogPayload) => void;
}

const SLOT_TITLES: Record<ReplaceableMealSlot, { so: string; en: string }> = {
  breakfast: { so: 'Quraac', en: 'Breakfast' },
  lunch: { so: 'Qado', en: 'Lunch' },
  dinner: { so: 'Casho', en: 'Dinner' },
  snack: { so: 'Snack', en: 'Snack' },
};

const FEEDBACK_QUICK_REASONS: Record<
  AutomaticMealFeedbackType,
  Array<{ so: string; en: string }>
> = {
  unavailable: [
    { so: 'Suuqa ama guriga kama helin', en: 'Not available at home or market' },
    { so: 'Qiimaha ama diyaarinta ayaa adag', en: 'Too costly or hard to prepare' },
    { so: 'Safar ama shaqo ayaan ku jiraa', en: 'Traveling or at work' },
  ],
  disliked: [
    { so: 'Ma jecli dhadhanka cuntadan', en: 'I do not enjoy the taste' },
    { so: 'Caloosha ayay igu culaysisaa', en: 'Feels heavy on my stomach' },
    { so: 'Waan ka daalay cuntadan', en: 'Tired of eating this meal' },
  ],
};

export function SmartMealPlanView({
  lang,
  todayDateIso,
  todayTracker,
  catalogState,
  snapshot,
  recentReplacements,
  initialSwapSlot,
  initialActiveMealSlot,
  onClearInitialSwapSlot,
  onSelectInitialMode,
  onConfirmSwitchMode,
  onApplyMyFoodChoiceReplacement,
  onClearMyFoodChoiceSlot,
  onApplyAutomaticFeedbackReplacement,
  onToggleMealEaten,
  onChangeFrequency,
  onOpenFullCatalogPrefs,
  onExportPdf,
  onOpenClassicBook,
  bookPlanActive = false,
  overriddenSlots = {},
  onResetSlotToBook,
  userGoal = 'fitness',
  isPregnant = false,
  isBreastfeeding = false,
  waterTargetGlasses = 8,
  waterTargetMl = 2000,
  onUpdateWaterGlasses,
  onLogCustomDrink,
  onLogExtraFood,
}: SmartMealPlanViewProps) {
  const so = lang === 'so';
  const activeMode: ActiveMealPlanningMode = toActiveMealPlanningMode(
    catalogState.activeMealPlanningMode || snapshot.activeMealPlanningMode || snapshot.selectionMode,
  );
  const isAutomatic = activeMode === 'automatic_meal_plan';
  const isMyFoodChoice = activeMode === 'my_food_choice';
  const needsInitialModeChoice = catalogState.modeSelectedByCustomer === false;

  // Unified single menu tab bar: QURAAC | QADO | CASHO | SNACKS | CABITAAN
  type MenuTabId = ReplaceableMealSlot | 'drinks';
  const [selectedMenuTab, setSelectedMenuTab] = useState<MenuTabId>(
    initialActiveMealSlot || 'breakfast',
  );

  useEffect(() => {
    if (initialActiveMealSlot) {
      setSelectedMenuTab(initialActiveMealSlot);
    }
  }, [initialActiveMealSlot]);

  // Detailed Meal View Modal state
  const [detailSlot, setDetailSlot] = useState<SyncedDaySlot | null>(null);

  // My Food Choice picker state (NEVER opened in Automatic mode)
  const [pickerTarget, setPickerTarget] = useState<{
    slot: ReplaceableMealSlot;
    slotIndex: number;
  } | null>(null);
  const [swapQuery, setSwapQuery] = useState('');
  const [swapFilterCat, setSwapFilterCat] = useState<CatalogCategoryKey>('all');
  const [myChoiceSuccess, setMyChoiceSuccess] = useState<MyFoodChoiceSlotResultSuccess | null>(null);
  const [myChoiceError, setMyChoiceError] = useState<ReplaceMealFoodFailure | null>(null);

  // Simple 5-part Clinical Compound Plate Builder modal
  const [compoundTarget, setCompoundTarget] = useState<{
    slot: CompoundMealSlot;
    slotIndex: number;
    targetKcal: number;
  } | null>(null);
  const [compoundToast, setCompoundToast] = useState<string>('');
  const clinicalRule = useMemo(
    () => getClinicalSweetenerAndOilRule(userGoal, isPregnant, isBreastfeeding),
    [userGoal, isPregnant, isBreastfeeding],
  );

  // Automatic feedback modal state
  const [autoFeedbackTarget, setAutoFeedbackTarget] = useState<{
    slot: ReplaceableMealSlot;
    slotIndex: number;
    entry: SyncedMealEntry;
    feedbackType: AutomaticMealFeedbackType;
  } | null>(null);
  const [autoFeedbackReason, setAutoFeedbackReason] = useState('');
  const [autoFeedbackResult, setAutoFeedbackResult] =
    useState<AutomaticFeedbackReplacementSuccess | null>(null);
  const [autoFeedbackError, setAutoFeedbackError] =
    useState<AutomaticFeedbackReplacementFailure | null>(null);

  // Explicit change-mode confirmation modal
  const [pendingModeSwitch, setPendingModeSwitch] = useState<ActiveMealPlanningMode | null>(null);
  const [modeSwitchNotice, setModeSwitchNotice] = useState<string>('');

  // Respond to navigation from Today view strictly according to active mode
  useEffect(() => {
    if (!initialSwapSlot) return;
    setSelectedMenuTab(initialSwapSlot);
    if (isMyFoodChoice && !needsInitialModeChoice) {
      const targetDs = snapshot.daySlots.find((d) => d.slotType === initialSwapSlot);
      if (targetDs) {
        setPickerTarget({ slot: targetDs.slotType, slotIndex: targetDs.slotIndex });
        setSwapFilterCat(targetDs.slotType);
        setSwapQuery('');
        setMyChoiceError(null);
      }
    } else if (isAutomatic && !needsInitialModeChoice) {
      const targetDs = snapshot.daySlots.find((d) => d.slotType === initialSwapSlot);
      const entry = targetDs?.items[0];
      if (targetDs && entry) {
        setAutoFeedbackTarget({
          slot: targetDs.slotType,
          slotIndex: targetDs.slotIndex,
          entry,
          feedbackType: 'unavailable',
        });
        setAutoFeedbackReason('');
        setAutoFeedbackError(null);
      }
    }
    onClearInitialSwapSlot();
  }, [
    initialSwapSlot,
    isMyFoodChoice,
    isAutomatic,
    needsInitialModeChoice,
    snapshot.daySlots,
    onClearInitialSwapSlot,
  ]);

  const swapCandidates = useMemo(() => {
    if (!pickerTarget || !isMyFoodChoice) return [];
    const cat: CatalogCategoryKey = swapQuery.trim()
      ? 'all'
      : swapFilterCat === 'all'
        ? 'all'
        : swapFilterCat;
    return searchSomaliCatalog(swapQuery, {
      category: cat,
      includeRecipes: true,
      includeFoods: true,
    }).filter((item) => item.category !== 'drink' && item.category !== 'side');
  }, [pickerTarget, isMyFoodChoice, swapQuery, swapFilterCat]);

  const isSlotEatenToday = (slot: ReplaceableMealSlot): boolean => {
    const k = slot === 'snack' ? 'snacks' : slot;
    return Boolean(todayTracker[k]);
  };

  // Unified 5-tab bar in the exact clean order: Quraac -> Qado -> Casho -> Snacks -> Cabitaan
  const hasSnackSlot = snapshot.daySlots.some((s) => s.slotType === 'snack');
  const menuTabs: Array<{ id: MenuTabId; labelSo: string; labelEn: string }> = [
    { id: 'breakfast', labelSo: 'Quraac', labelEn: 'Breakfast' },
    { id: 'lunch', labelSo: 'Qado', labelEn: 'Lunch' },
    { id: 'dinner', labelSo: 'Casho', labelEn: 'Dinner' },
    { id: 'snack', labelSo: 'Snacks', labelEn: 'Snacks' },
    { id: 'drinks', labelSo: 'Cabitaan', labelEn: 'Drinks' },
  ];

  // Unified deduplicated drinks list for the single clean Cabitaan tab
  const unifiedDrinks = useMemo(() => {
    const map = new Map<string, VerifiedFoodItem>();
    for (const s of ['breakfast', 'lunch', 'dinner'] as CompoundMealSlot[]) {
      const list = getFoodsForSlotAndCategory(s, 'drink', {
        goal: userGoal,
        isPregnant,
        includeRestricted: false,
      });
      for (const item of list) {
        if (!map.has(item.id)) map.set(item.id, item);
      }
    }
    const all = Array.from(map.values());
    return {
      regular: all.filter((d) => !d.isGainShake),
      shakes: all.filter((d) => d.isGainShake),
    };
  }, [userGoal, isPregnant]);

  const sweetenerRule = useMemo(
    () => getClinicalSweetenerAndOilRule(userGoal, isBreastfeeding),
    [userGoal, isBreastfeeding],
  );

  // Slots matching the selected Quraac / Qado / Casho / Snacks tab
  const visibleSlots = useMemo(() => {
    if (selectedMenuTab === 'drinks') return [];
    const matching = snapshot.daySlots.filter((s) => s.slotType === selectedMenuTab);
    return matching;
  }, [snapshot.daySlots, selectedMenuTab]);

  // Keep detail modal synced if the underlying slot updates after a swap/compound plate
  const liveDetailSlot = useMemo(() => {
    if (!detailSlot) return null;
    return snapshot.daySlots.find((s) => s.slotIndex === detailSlot.slotIndex) || detailSlot;
  }, [detailSlot, snapshot.daySlots]);

  const handleSelectMyFoodChoice = (kind: 'recipe' | 'food', id: string) => {
    if (!pickerTarget || !isMyFoodChoice) return;
    const res = replaceMyFoodChoiceSlotWithLockedGrams({
      snapshot,
      slot: pickerTarget.slot,
      slotIndex: pickerTarget.slotIndex,
      itemIndex: 0,
      replacement: { kind, id },
      dietSafety: {
        allergies: catalogState.allergies || [],
        otherAllergyText: catalogState.otherAllergyText || '',
        intolerances: catalogState.intolerances || [],
        selectionMode: 'my_food_choice',
      },
      dislikedIds: catalogState.dislikedIds || [],
      unavailableIds: catalogState.unavailableIds || [],
      existingSelectedItems: catalogState.customSelectedItems || catalogState.selectedItems || [],
      dateIso: todayDateIso,
    });

    if (res.ok) {
      onApplyMyFoodChoiceReplacement(res);
      setMyChoiceSuccess(res);
      setMyChoiceError(null);
      setPickerTarget(null);
      setSwapQuery('');
    } else {
      setMyChoiceError(res);
    }
  };

  const handleApplyCompoundMeal = (solved: SolvedCompoundMeal) => {
    if (!compoundTarget) return;
    const newEntry = solvedCompoundToSyncedMealEntry(solved, compoundTarget.slotIndex);
    const prevSlot = snapshot.daySlots.find((ds) => ds.slotIndex === compoundTarget.slotIndex);
    const prevEntry = prevSlot?.items[0] || null;

    const updatedDaySlots = snapshot.daySlots.map((ds) =>
      ds.slotIndex === compoundTarget.slotIndex
        ? {
            ...ds,
            items: [newEntry],
            isEmpty: false,
            emptyReason: undefined,
          }
        : ds,
    );

    const allMealEntries = updatedDaySlots.flatMap((ds) => ds.items);
    const dailyTotals = {
      kcal: Math.round(allMealEntries.reduce((s, e) => s + (e.kcalApprox || 0), 0)),
      proteinG: Math.round(allMealEntries.reduce((s, e) => s + (e.pGrams || 0), 0) * 10) / 10,
      carbsG: Math.round(allMealEntries.reduce((s, e) => s + (e.cGrams || 0), 0) * 10) / 10,
      fatG: Math.round(allMealEntries.reduce((s, e) => s + (e.fGrams || 0), 0) * 10) / 10,
      fiberG: Math.round(allMealEntries.reduce((s, e) => s + (e.fiberGrams || 0), 0) * 10) / 10,
      totalGrams: Math.round(allMealEntries.reduce((s, e) => s + (e.totalGrams || 0), 0)),
      addedOilGrams: Math.round(allMealEntries.reduce((s, e) => s + (e.addedOilGrams || 0), 0)),
    };

    const updatedSnapshot: SyncedCatalogPlanSnapshot = {
      ...snapshot,
      daySlots: updatedDaySlots,
      dailyTotals,
      pools: {
        ...snapshot.pools,
        breakfast: compoundTarget.slot === 'breakfast' ? [newEntry] : snapshot.pools.breakfast,
        lunch: compoundTarget.slot === 'lunch' ? [newEntry] : snapshot.pools.lunch,
        dinner: compoundTarget.slot === 'dinner' ? [newEntry] : snapshot.pools.dinner,
      },
    };

    const record: MealReplacementRecord = {
      dateIso: todayDateIso,
      slot: compoundTarget.slot,
      slotIndex: compoundTarget.slotIndex,
      mode: activeMode,
      feedbackType: 'manual_choice',
      reason: 'Dhis Saxanka (5 Qaybood)',
      previousTitle: prevEntry?.title || SLOT_TITLES[compoundTarget.slot].so,
      newTitle: newEntry.title,
      newId: newEntry.id,
      newKind: newEntry.kind,
      prescribedGrams: newEntry.totalGrams,
      kcalApprox: newEntry.kcalApprox,
      replacedAt: new Date().toISOString(),
    };

    const res: MyFoodChoiceSlotResultSuccess = {
      ok: true,
      prescribedGramsLocked: true,
      replacedEntry: newEntry,
      previousEntry: prevEntry,
      targetSlotKcal: compoundTarget.targetKcal,
      remainingDailyKcal: Math.max(0, snapshot.goalSummary.targetCalories - dailyTotals.kcal),
      updatedSnapshot,
      updatedSelectedItems: catalogState.customSelectedItems || catalogState.selectedItems || [],
      record,
      confirmationSo: `Saxankaaga cusub (${newEntry.title}) waa la kaydiyey.`,
      confirmationEn: `Your new clinical plate (${newEntry.title}) has been saved.`,
      warnings: newEntry.warnings,
    };

    onApplyMyFoodChoiceReplacement(res);
    setCompoundToast(
      so
        ? `${newEntry.title}: ${newEntry.kcalApprox} kcal · P ${newEntry.pGrams}g · C ${newEntry.cGrams}g · F ${newEntry.fGrams}g. Waxaa si dynamic ah loogu kaydiyey App-ka — Buuggaaga asalka ah lama beddelin.`
        : `${newEntry.title}: ${newEntry.kcalApprox} kcal · P ${newEntry.pGrams}g · C ${newEntry.cGrams}g · F ${newEntry.fGrams}g. Saved dynamically in your App — your static Book remains unchanged.`,
    );
    setCompoundTarget(null);
  };

  const handleClearSlot = (slotIndex: number) => {
    if (!isMyFoodChoice) return;
    const cleared = clearMyFoodChoiceSlot({
      snapshot,
      slotIndex,
      existingSelectedItems: catalogState.customSelectedItems || catalogState.selectedItems || [],
    });
    if (cleared.ok) {
      onClearMyFoodChoiceSlot(cleared.updatedSnapshot, cleared.updatedSelectedItems);
      setMyChoiceSuccess(null);
      if (detailSlot?.slotIndex === slotIndex) {
        setDetailSlot(null);
      }
    }
  };

  const handleSubmitAutomaticFeedback = () => {
    if (!autoFeedbackTarget || !isAutomatic) return;
    const res = requestAutomaticMealFeedbackReplacement({
      snapshot,
      slot: autoFeedbackTarget.slot,
      slotIndex: autoFeedbackTarget.slotIndex,
      feedbackType: autoFeedbackTarget.feedbackType,
      reason: autoFeedbackReason,
      dietSafety: {
        allergies: catalogState.allergies || [],
        otherAllergyText: catalogState.otherAllergyText || '',
        intolerances: catalogState.intolerances || [],
        selectionMode: 'automatic',
      },
      likedIds: catalogState.likedIds || [],
      dislikedIds: catalogState.dislikedIds || [],
      unavailableIds: catalogState.unavailableIds || [],
      dinnerPreference: catalogState.dinnerPreference || 'light',
      dateIso: todayDateIso,
      isCurrentSlotAlreadyConsumed: isSlotEatenToday(autoFeedbackTarget.slot),
    });

    if (res.ok) {
      onApplyAutomaticFeedbackReplacement(res);
      setAutoFeedbackResult(res);
      setAutoFeedbackError(null);
      setAutoFeedbackTarget(null);
      setAutoFeedbackReason('');
    } else {
      setAutoFeedbackError(res);
    }
  };

  const handleConfirmModeSwitchNow = () => {
    if (!pendingModeSwitch) return;
    const target = pendingModeSwitch;
    onConfirmSwitchMode(target);
    setPendingModeSwitch(null);
    setMyChoiceSuccess(null);
    setAutoFeedbackResult(null);
    setPickerTarget(null);
    setAutoFeedbackTarget(null);
    setModeSwitchNotice(
      target === 'automatic_meal_plan'
        ? so
          ? 'Habka cuntada waxaa loo beddelay: FitPlan ayaa cuntada dooranaya (Otomaatig). Taariikhda cuntadii la cunay waa la ilaaliyey.'
          : 'Switched to Automatic Meal Plan (FitPlan selects meals & grams). Past meal logs were preserved.'
        : so
          ? 'Habka cuntada waxaa loo beddelay: Adiga ayaa cuntada dooranaya (My Food Choice). Waqtiyada aan la dooran way bannaanaanayaan ilaa aad doorato.'
          : 'Switched to My Food Choice. Unselected future slots remain empty until you choose foods.',
    );
  };

  // 1. INITIAL ONE-TIME MODE CHOICE SCREEN
  if (needsInitialModeChoice) {
    return (
      <div className="space-y-6">
        <SectionHeroBanner
          lang={lang}
          asset={resolveSectionHeroImage({
            section: 'cuntada',
            todayDateIso,
            mealSnapshot: snapshot,
          })}
          eyebrow={so ? 'CUNTADAYDA · FITPLAN' : 'MEAL PLANNING · FITPLAN'}
          amberBadge={so ? 'Dooro 1 Hab oo Cad' : 'Choose 1 Clear Mode'}
          title={so ? 'Yaa kuu dooranaya cuntadaada?' : 'Who chooses your food?'}
          subtitle={
            so
              ? 'Dooro hal hab oo cad: FitPlan ha kuu doorto cuntada, ama adiga dooro cuntada FitPlan-na gram-ka ha kuu xisaabiyo.'
              : 'Pick one clear experience: let FitPlan select your meals, or choose your own foods while FitPlan calculates the grams.'
          }
        />

        <div className="grid grid-cols-1 gap-4 items-stretch">
          {/* Option A: Automatic */}
          <div className="rounded-2xl bg-[#123D2B] text-white border border-[#1E5840] p-6 flex flex-col justify-between gap-5 shadow-sm">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#E8B86D]/18 border border-[#E8B86D]/40 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-[#E8B86D]" />
                </div>
                <div className="text-xs font-bold text-[#E8B86D]">
                  {so ? 'Habka A · Otomaatig' : 'Option A · Automatic Meal Plan'}
                </div>
              </div>
              <h3 className="text-xl font-extrabold leading-snug text-white">
                {so ? 'FitPlan ha ii doorto' : 'Let FitPlan choose for me'}
              </h3>
              <p className="text-sm text-[#DCE8E1] leading-relaxed">
                {so
                  ? 'FitPlan ayaa kuu dooranaya quraacda, qadada iyo cashada iyo qadarka garaamka kugu habboon.'
                  : 'FitPlan chooses your breakfast, lunch, and dinner and calculates exact gram portions.'}
              </p>
              <ul className="space-y-2 pt-2 text-xs text-[#C6DCD0] border-t border-white/12">
                <li>· {so ? 'FitPlan ayaa doorta Quraac, Qado iyo Casho.' : 'FitPlan selects every meal slot for you.'}</li>
                <li>· {so ? 'Qadarka garaamka & nafaqada si otomaatig ah ayaa loo xisaabiyaa.' : 'Prescribed grams and macros are calculated automatically.'}</li>
                <li>· {so ? 'Haddii aadan heli karin ama aadan jeclayn, FitPlan ayaa kuu beddelaya.' : 'Tap Not Available or Dislike and FitPlan picks a safe alternative.'}</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onSelectInitialMode('automatic_meal_plan')}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#E8B86D] hover:bg-[#DDA854] text-[#123D2B] text-sm font-extrabold transition"
            >
              {so ? 'FitPlan ha ii doorto' : 'Choose Automatic Meal Plan'}
            </button>
          </div>

          {/* Option B: My Food Choice */}
          <div className="rounded-2xl bg-white text-[#202A25] border-2 border-[#16A36A] p-6 flex flex-col justify-between gap-5 shadow-sm">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#EFFAF4] border border-[#BCE6D1] flex items-center justify-center shrink-0">
                  <UtensilsCrossed className="w-5 h-5 text-[#16A36A]" />
                </div>
                <div className="text-xs font-bold text-[#16A36A]">
                  {so ? 'Habka B · Doorashadayda' : 'Option B · My Food Choice'}
                </div>
              </div>
              <h3 className="text-xl font-extrabold leading-snug text-[#123D2B]">
                {so ? 'Aniga ayaa cuntada dooranaya' : 'I choose my own food'}
              </h3>
              <p className="text-sm text-[#5C6B63] leading-relaxed">
                {so
                  ? 'Adiga ayaa dooranaya cuntada Soomaaliga ah. FitPlan ayaa kuu xisaabinaya gram-ka iyo nafaqada.'
                  : 'You pick your preferred Somali meals. FitPlan calculates the exact grams and nutrition.'}
              </p>
              <ul className="space-y-2 pt-2 text-xs text-[#5C6B63] border-t border-[#E4EAE6]">
                <li>· {so ? 'Ka dooro liiska Cuntooyinka Soomaaliga waqti kasta.' : 'Browse the Somali Food Catalog for every eating occasion.'}</li>
                <li>· {so ? 'Waad beddeli kartaa magaca cuntada, FitPlan-na gram-ka ayuu xisaabiyaa.' : 'Change any meal name anytime; FitPlan recalculates and locks grams.'}</li>
                <li>· {so ? 'Waqtiyada aadan dooran way bannaanaanayaan ("Cunto dooro.").' : 'Unselected slots stay honestly empty until you choose a food.'}</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onSelectInitialMode('my_food_choice')}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-sm font-extrabold transition"
            >
              {so ? 'Aniga ayaa cuntada dooranaya' : 'Choose My Food Choice'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const otherMode: ActiveMealPlanningMode = isAutomatic ? 'my_food_choice' : 'automatic_meal_plan';

  return (
    <div className="space-y-6">
      {/* Dynamic Somali Food Photographic Header */}
      <SectionHeroBanner
        lang={lang}
        asset={resolveSectionHeroImage({
          section: 'cuntada',
          todayDateIso,
          mealSnapshot: snapshot,
        })}
        eyebrow={so ? 'CUNTADAYDA · FITPLAN' : 'MY MEAL PLAN · FITPLAN'}
        amberBadge={
          isAutomatic
            ? so
              ? `FitPlan Otomaatig · ${snapshot.frequency} waqti/maalin`
              : `Automatic · ${snapshot.frequency} meals/day`
            : so
              ? `Doorashadayda · ${snapshot.frequency} waqti/maalin`
              : `My Food Choice · ${snapshot.frequency} meals/day`
        }
        title={so ? 'Qorshaha Cuntada Maanta' : 'Today’s Somali Meal Plan'}
        subtitle={
          isAutomatic
            ? so
              ? 'Quraac, Qado iyo Casho si cilmiyeysan loo cabbiray. Taabo cunto kasta si aad u aragto maaddooyinka iyo garaamka.'
              : 'Precision-calculated Breakfast, Lunch, and Dinner. Tap any meal to inspect ingredients and exact grams.'
            : so
              ? 'Adiga ayaa dooranaya cuntada. FitPlan ayaa kuu xisaabinaya gram-ka iyo nafaqada saxda ah.'
              : 'You choose your meals. FitPlan calculates and locks the exact grams and nutrition.'
        }
        actions={
          <>
            <button
              type="button"
              onClick={onExportPdf}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition"
            >
              <FileDown className="w-4 h-4" />
              <span>{so ? 'Soo Degso PDF' : 'Export PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenFullCatalogPrefs}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs whitespace-nowrap transition"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#E8B86D]" />
              <span>{so ? 'Xasaasiyadaha & Dookha' : 'Allergies & Preferences'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenClassicBook}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs whitespace-nowrap transition"
            >
              <BookOpen className="w-4 h-4 text-[#E8B86D]" />
              <span>{so ? 'Buugga' : 'Book'}</span>
            </button>
          </>
        }
      />

      {/* UNIFIED 5-TAB MEAL & DRINKS BAR: Quraac | Qado | Casho | Snacks | Cabitaan */}
      <section aria-label={so ? 'Doorashada waqtiga cuntada' : 'Meal Menu Navigation'} className="space-y-4">
        <div className="rounded-2xl bg-white dark:bg-[#11221B] border border-[#E4EAE6] dark:border-[#243B31] p-1.5 shadow-[0_2px_10px_rgba(18,61,43,0.04)]">
          <div
            role="tablist"
            aria-label={so ? 'Quraac, Qado, Casho, Snacks, Cabitaan' : 'Breakfast, Lunch, Dinner, Snacks, Drinks'}
            className="grid grid-cols-5 gap-1"
          >
            {menuTabs.map((tab) => {
              const active = selectedMenuTab === tab.id;
              const isDrinksTab = tab.id === 'drinks';
              const tabSlot = !isDrinksTab
                ? snapshot.daySlots.find((s) => s.slotType === tab.id)
                : undefined;
              const tabEntry = tabSlot?.items?.[0];
              const tabEaten = !isDrinksTab ? isSlotEatenToday(tab.id as ReplaceableMealSlot) : false;

              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setSelectedMenuTab(tab.id)}
                  className={`min-h-[52px] px-1.5 py-2 rounded-xl flex flex-col items-center justify-center gap-0.5 transition text-center ${
                    active
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white shadow-xs'
                      : 'bg-transparent text-[#3D4B44] dark:text-[#C5D6CE] hover:bg-[#F5F4EF] dark:hover:bg-[#172C24]'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold tracking-tight leading-none">
                    <span className="truncate">{so ? tab.labelSo : tab.labelEn}</span>
                    {tabEaten && (
                      <CheckCircle2
                        className={`w-3 h-3 shrink-0 ${active ? 'text-[#E8B86D]' : 'text-[#16A36A]'}`}
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-mono-tabular leading-none mt-0.5 ${
                      active ? 'text-[#DCF5E7]' : 'text-[#5C6B63] dark:text-[#8BA398]'
                    }`}
                  >
                    {isDrinksTab
                      ? `${todayTracker.waterGlasses || 0}/${waterTargetGlasses}`
                      : tabEntry
                        ? `${tabEntry.kcalApprox}`
                        : tab.id === 'snack' && !hasSnackSlot
                          ? '—'
                          : so
                            ? 'Dooro'
                            : 'Pick'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Notifications & Feedback Banners */}
        {modeSwitchNotice && (
          <SemanticBanner
            tone="green"
            title={so ? 'Habka cuntada waa la cusboonaysiiyey' : 'Meal-planning mode updated'}
            body={modeSwitchNotice}
          />
        )}

        {isAutomatic && autoFeedbackResult && (
          <SemanticBanner
            tone="green"
            title={so ? autoFeedbackResult.explanationSo : autoFeedbackResult.explanationEn}
            body={`${autoFeedbackResult.replacedEntry.title}: ${autoFeedbackResult.replacedEntry.totalGrams} g · ${autoFeedbackResult.replacedEntry.kcalApprox} kcal (P ${autoFeedbackResult.replacedEntry.pGrams}g · C ${autoFeedbackResult.replacedEntry.cGrams}g · F ${autoFeedbackResult.replacedEntry.fGrams}g).`}
          />
        )}

        {isMyFoodChoice && myChoiceSuccess && (
          <SemanticBanner
            tone="green"
            title={so ? myChoiceSuccess.confirmationSo : myChoiceSuccess.confirmationEn}
            body={
              so
                ? `${myChoiceSuccess.replacedEntry.title}: ${myChoiceSuccess.replacedEntry.totalGrams} g · ${myChoiceSuccess.replacedEntry.kcalApprox} kcal. Waxaa si dynamic ah loogu kaydiyey App-ka — Buuggaaga asalka ah lama beddelin.`
                : `${myChoiceSuccess.replacedEntry.title}: ${myChoiceSuccess.replacedEntry.totalGrams} g · ${myChoiceSuccess.replacedEntry.kcalApprox} kcal. Saved dynamically in your App — your static Book stays unchanged.`
            }
          />
        )}

        {compoundToast && (
          <SemanticBanner
            tone="green"
            title={so ? 'Saxankaaga 5-ta Qaybood Waa La Kaydiyey' : 'Clinical 5-Part Plate Applied'}
            body={compoundToast}
          />
        )}

        {/* UNIFIED CABITAAN (DRINKS & WATER) TAB */}
        {selectedMenuTab === 'drinks' && (
          <div className="space-y-4">
            {/* Water Target Card */}
            <WellnessCard className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] dark:bg-[#0E2B3D] text-[#0284C7] flex items-center justify-center shrink-0">
                    <Droplets className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                      {so ? 'Biyaha Maanta' : 'Today’s Water'}
                    </h3>
                    <p className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] font-mono-tabular">
                      {so
                        ? `Bartilmaameedka: ${(waterTargetMl / 1000).toFixed(1)} L (${waterTargetGlasses} koob)`
                        : `Target: ${(waterTargetMl / 1000).toFixed(1)} L (${waterTargetGlasses} cups)`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!onUpdateWaterGlasses}
                    onClick={() => onUpdateWaterGlasses?.(Math.max(0, (todayTracker.waterGlasses || 0) - 1))}
                    aria-label={so ? 'Ka jar 1 koob' : 'Remove 1 cup'}
                    className="min-h-[40px] min-w-[40px] rounded-xl border border-[#DCE5DF] dark:border-[#243B31] bg-white dark:bg-[#172C24] text-[#123D2B] dark:text-[#ECF4EF] flex items-center justify-center disabled:opacity-40"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <div className="text-center min-w-[54px] font-mono-tabular">
                    <div className="text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                      {todayTracker.waterGlasses || 0}
                    </div>
                    <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6]">
                      {so ? 'koob' : 'cups'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!onUpdateWaterGlasses}
                    onClick={() => onUpdateWaterGlasses?.(Math.min(20, (todayTracker.waterGlasses || 0) + 1))}
                    aria-label={so ? 'Ku dar 1 koob' : 'Add 1 cup'}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white flex items-center justify-center disabled:opacity-40"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-[#E8F1F6] dark:bg-[#132936] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0284C7] transition-all"
                  style={{
                    width: `${Math.min(100, Math.round(((todayTracker.waterGlasses || 0) / Math.max(1, waterTargetGlasses)) * 100))}%`,
                  }}
                />
              </div>
            </WellnessCard>

            {/* Clear Single Sugar Rule */}
            <div className="rounded-2xl bg-[#FFFBEB] dark:bg-[#2A2110] border border-[#F3DFA8] dark:border-[#4B3A18] px-4 py-3 text-xs text-[#6B4B12] dark:text-[#F6D58E] leading-relaxed">
              <strong className="block text-[11px] uppercase tracking-wider mb-0.5">
                {so ? 'Xeerka Sonkorta ee Cabitaanada' : 'Drink Sugar Guidance'}
              </strong>
              <span>{so ? sweetenerRule.drinkInstructionSo : sweetenerRule.drinkInstructionEn}</span>
            </div>

            {/* Sameyso Cabitaan — Interactive Custom Fruit/Veg/Shake Builder */}
            {onLogCustomDrink && (
              <CustomDrinkBuilderCard
                lang={lang}
                userGoal={userGoal}
                targetDailyCalories={snapshot.goalSummary.targetCalories}
                consumedCaloriesToday={Object.values(todayTracker.consumedMeals || {}).reduce(
                  (sum, item) => sum + (Number(item?.consumedKcal) || 0),
                  0,
                )}
                customDrinksLoggedToday={Number(todayTracker.customDrinksCount) || 0}
                onLogCustomDrink={onLogCustomDrink}
              />
            )}

            {/* Clean Unified List of Daily Drinks (including Homemade Natural Juices & Shakes) */}
            <WellnessCard className="p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Coffee className="w-4 h-4 text-[#16A36A]" />
                  <h3 className="text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                    {so ? 'Cabitaanada La Oggol Yahay (Sameys & Caadi)' : 'Approved Homemade & Daily Drinks'}
                  </h3>
                </div>
                <span className="text-[10px] font-extrabold font-mono-tabular text-[#16A36A] dark:text-[#34D399]">
                  {so
                    ? `Xadka Sameyska: ${Number(todayTracker.customDrinksCount) || 0}/1 maanta`
                    : `Homemade Cap: ${Number(todayTracker.customDrinksCount) || 0}/1 today`}
                </span>
              </div>

              {/* Recommended Homemade Natural Juices & Shakes */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold text-[#123D2B] dark:text-[#E8B86D]">
                  {so ? 'Cabitaanada Sameyska Dabiiciga ah (Ugu badnaan 1 koob/maalin)' : 'Approved Homemade Natural Juices & Shakes (Max 1/day)'}
                </div>
                <div className="divide-y divide-[#E8ECEA] dark:divide-[#243B31]">
                  {[
                    {
                      id: 'hm_seytuun',
                      nameSo: 'Seytuun Fresh (Guava)',
                      nameEn: 'Fresh Guava Juice',
                      noteSo: 'Vitamin C aad u sareeya (difaac & maqaar) · Quraac / Qado / Snack · 250ml',
                      noteEn: 'High Vitamin C for immunity & skin · Breakfast / Lunch / Snack · 250ml',
                      kcal: 95,
                      p: 3.5,
                      c: 20,
                      f: 1.2,
                      grams: 250,
                      slot: 'snack' as const,
                    },
                    {
                      id: 'hm_liin_macaan',
                      nameSo: 'Liin Macaan / Bambelmo Fresh',
                      nameEn: 'Fresh Orange / Grapefruit Juice',
                      noteSo: 'Difaac & firfircooni dabiici ah (sonkor la’aan) · Quraac / Qado · 250ml',
                      noteEn: 'Natural immunity & vitality (no added sugar) · Breakfast / Lunch · 250ml',
                      kcal: 105,
                      p: 1.8,
                      c: 24,
                      f: 0.4,
                      grams: 250,
                      slot: 'lunch' as const,
                    },
                    {
                      id: 'hm_liin_dhanaan',
                      nameSo: 'Liin Dhanaan + Biyo (+ Nacnaac)',
                      nameEn: 'Fresh Lemon Water (+ Mint)',
                      noteSo: 'Aad u fudud — ku fiican Casho, Qado & miisaan dhimis · 300ml',
                      noteEn: 'Ultra-light — ideal for Dinner, Lunch & weight loss · 300ml',
                      kcal: 15,
                      p: 0.3,
                      c: 4.5,
                      f: 0,
                      grams: 300,
                      slot: 'dinner' as const,
                    },
                    {
                      id: 'hm_karooto_tufaax',
                      nameSo: 'Karooto + Tufaax Fresh',
                      nameEn: 'Fresh Carrot + Apple Blend',
                      noteSo: 'Iftiinka maqaarka, aragga & nadiifinta jirka · Qado / Snack · 250ml',
                      noteEn: 'Skin glow, vision & antioxidants · Lunch / Snack · 250ml',
                      kcal: 120,
                      p: 1.5,
                      c: 28,
                      f: 0.5,
                      grams: 250,
                      slot: 'snack' as const,
                    },
                    {
                      id: 'hm_ananaas_sinjibiil',
                      nameSo: 'Ananaas + Sinjibiil Fresh',
                      nameEn: 'Pineapple + Ginger Blend',
                      noteSo: 'Dheefshiidka, difaaca & barar-yaraynta · Qado / Snack · 250ml',
                      noteEn: 'Digestion, immunity & anti-inflammatory · Lunch / Snack · 250ml',
                      kcal: 110,
                      p: 1.2,
                      c: 27,
                      f: 0.3,
                      grams: 250,
                      slot: 'lunch' as const,
                    },
                    {
                      id: 'hm_qare_nacnaac',
                      nameSo: 'Qare + Nacnaac / Qajaar',
                      nameEn: 'Watermelon + Mint / Cucumber',
                      noteSo: 'Fuuq-celin degdeg ah & kulaylka · Qado / Casho / Jimicsi kadib · 300ml',
                      noteEn: 'Instant hydration · Lunch / Dinner / Post-workout · 300ml',
                      kcal: 70,
                      p: 1.5,
                      c: 17,
                      f: 0.3,
                      grams: 300,
                      slot: 'dinner' as const,
                    },
                    {
                      id: 'hm_cambo_caano',
                      nameSo: 'Cambo + Caano (Mango Shake)',
                      nameEn: 'Mango + Milk Shake',
                      noteSo: 'Tamar dabiici ah & borotiin · Quraac / Snack · 320ml',
                      noteEn: 'Natural energy & protein · Breakfast / Snack · 320ml',
                      kcal: 245,
                      p: 8.5,
                      c: 41,
                      f: 5.0,
                      grams: 320,
                      slot: 'breakfast' as const,
                    },
                    {
                      id: 'hm_power_shake',
                      nameSo: 'Caano + Moos + Timir + Buskud + Lows',
                      nameEn: 'Milk + Banana + Dates + Biscuit + Peanuts Shake',
                      noteSo: 'Shake culus oo tamar & miisaan/murqo kordhin ah · Quraac / Jimicsi kadib · 400ml',
                      noteEn: 'Calorie & protein-rich shake for muscle/weight gain · Breakfast / Post-workout · 400ml',
                      kcal: 465,
                      p: 15.5,
                      c: 64,
                      f: 16.5,
                      grams: 400,
                      slot: 'breakfast' as const,
                    },
                  ].map((hm) => {
                    const isFatLossGoal = /loss|dhim|yar|cut|baruur/i.test(userGoal || '');
                    const blockedForFatLoss = isFatLossGoal && hm.kcal >= 240;
                    const capReached = (Number(todayTracker.customDrinksCount) || 0) >= 1;
                    const isDisabled = blockedForFatLoss || capReached;
                    return (
                      <div key={hm.id} className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                              {so ? hm.nameSo : hm.nameEn}
                            </span>
                            {blockedForFatLoss && (
                              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#FEF2F2] dark:bg-[#3A1616] text-[#B91C1C] dark:text-[#FCA5A5]">
                                {so ? 'Miisaan Dhimis Uma Fiicna' : 'Gain Only'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] mt-0.5 leading-snug">
                            {so ? hm.noteSo : hm.noteEn}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right font-mono-tabular">
                            <div className={`text-xs font-extrabold ${blockedForFatLoss ? 'text-[#B91C1C] dark:text-[#FCA5A5]' : 'text-[#16A36A]'}`}>
                              {hm.kcal} kcal
                            </div>
                            <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6]">
                              {hm.p}g P · {hm.c}g C
                            </div>
                          </div>
                          {onLogCustomDrink && (
                            <button
                              type="button"
                              disabled={isDisabled}
                              onClick={() => {
                                if (isDisabled) return;
                                onLogCustomDrink({
                                  slot: hm.slot,
                                  nameSo: hm.nameSo,
                                  nameEn: hm.nameEn,
                                  totalGrams: hm.grams,
                                  kcal: hm.kcal,
                                  proteinG: hm.p,
                                  carbsG: hm.c,
                                  fatG: hm.f,
                                  ingredientsSummarySo: hm.noteSo,
                                });
                              }}
                              aria-label={so ? `Diiwaangeli ${hm.nameSo}` : `Log ${hm.nameEn}`}
                              className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1 transition whitespace-nowrap ${
                                isDisabled
                                  ? 'bg-[#F1F5F9] dark:bg-[#192822] text-[#94A3B8] dark:text-[#5B7569] border-[#E2E8F0] dark:border-[#243B31] cursor-not-allowed'
                                  : 'bg-[#EFFAF4] dark:bg-[#143025] hover:bg-[#16A36A] text-[#123D2B] dark:text-[#A7F3D0] hover:text-white border-[#BCE6D1] dark:border-[#1E523B]'
                              }`}
                            >
                              {isDisabled ? <Lock className="w-3 h-3" /> : <Plus className="w-3.5 h-3.5" />}
                              <span>
                                {blockedForFatLoss
                                  ? so
                                    ? 'Xiran'
                                    : 'Locked'
                                  : capReached
                                    ? '1/1'
                                    : so
                                      ? 'Cab'
                                      : 'Log'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Everyday Regular Drinks */}
              <div className="pt-3 border-t border-[#E8ECEA] dark:border-[#243B31] space-y-1.5">
                <div className="text-[11px] font-extrabold text-[#5C6B63] dark:text-[#98B2A6]">
                  {so ? 'Cabitaanada Caadiga ah (Shaah, Caano, Biyo)' : 'Everyday Drinks'}
                </div>
                <div className="divide-y divide-[#E8ECEA] dark:divide-[#243B31]">
                  {unifiedDrinks.regular.map((drink) => {
                    const servingMl = drink.id === 'drink_biyo' ? 250 : 200;
                    const kcal = Math.round((drink.kcalPerBase * servingMl) / 100);
                    const prot = Number(((drink.proteinPerBase * servingMl) / 100).toFixed(1));
                    const carb = Number(((drink.carbsPerBase * servingMl) / 100).toFixed(1));
                    return (
                      <div key={drink.id} className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                            {so ? drink.nameSo : drink.nameEn}
                          </div>
                          <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] mt-0.5">
                            {drink.noteSo}
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono-tabular">
                          <div className="text-xs font-extrabold text-[#16A36A]">{kcal} kcal</div>
                          <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6]">
                            {servingMl}ml · {prot}g P · {carb}g C
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </WellnessCard>

            {unifiedDrinks.shakes.length > 0 && (
              <WellnessCard className="p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[#E8B86D]" />
                  <h3 className="text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                    {so ? 'Protein Shakes (Miisaan Kordhin)' : 'High-Protein Shakes (Weight Gain)'}
                  </h3>
                </div>
                <div className="divide-y divide-[#E8ECEA] dark:divide-[#243B31]">
                  {unifiedDrinks.shakes.map((shake) => (
                    <div key={shake.id} className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                          {so ? shake.nameSo : shake.nameEn}
                        </div>
                        <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] mt-0.5">
                          {shake.noteSo}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono-tabular">
                        <div className="text-xs font-extrabold text-[#C28629] dark:text-[#F6C46D]">
                          {Math.round(shake.kcalPerBase)} kcal
                        </div>
                        <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6]">
                          {shake.proteinPerBase.toFixed(0)}g P
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </WellnessCard>
            )}
          </div>
        )}

        {/* Calm empty-state when user clicks Snacks tab on a 2–3 meal/day plan */}
        {selectedMenuTab === 'snack' && visibleSlots.length === 0 && (
          <WellnessCard className="p-5 text-center space-y-3">
            <h3 className="text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
              {so ? 'Jadwalkaagu hadda ma laha Snack gaar ah' : 'Your plan currently has no separate Snack slot'}
            </h3>
            <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6] max-w-sm mx-auto leading-relaxed">
              {so
                ? 'Haddii aad rabto in Snack laguu daro maalin walba, beddel waqtiyada cuntada oo ka dhig 4 waqti maalintii.'
                : 'Switch your schedule to 4 meals per day to automatically include a measured Snack slot.'}
            </p>
            <button
              type="button"
              onClick={() => onChangeFrequency(4)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-extrabold"
            >
              {so ? 'Ku dar Snack (4 Waqti)' : 'Add Snack (4 Meals/Day)'}
            </button>
          </WellnessCard>
        )}

        {/* SELECTED MEAL MENU CARDS (Large Authentic Food Photography + Portion/Macros + Open Detail) */}
        <div className="space-y-5">
          {visibleSlots.map((slotObj) => {
            const entry = slotObj.items[0] || null;
            const eaten = isSlotEatenToday(slotObj.slotType);
            const photo = resolveSomaliFoodImage(entry, slotObj.slotType);

            return (
              <article
                key={slotObj.slotIndex}
                className="rounded-3xl bg-white border border-[#E4EAE6] shadow-[0_4px_18px_rgba(18,61,43,0.06)] overflow-hidden"
              >
                <div className="flex flex-col">
                  {/* Top: Authentic Realistic Somali Food Photograph */}
                  <div className="relative h-56 w-full overflow-hidden">
                    <FoodPhotoFrame
                      src={photo.src}
                      alt={so ? photo.altSo : photo.altEn}
                      className="w-full h-full absolute inset-0"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#123D2B]/80 via-[#123D2B]/15 to-transparent"
                    />

                    {/* Meal Time & Completion Overlay */}
                    <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#123D2B]/85 text-[#F5F4EF] text-xs font-bold backdrop-blur-xs">
                        <Clock className="w-3.5 h-3.5 text-[#E8B86D]" />
                        <span>{slotObj.timeRange}</span>
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
                          eaten
                            ? 'bg-[#16A36A] text-white'
                            : 'bg-white/92 text-[#123D2B]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {eaten
                            ? so
                              ? 'La cunay'
                              : 'Completed'
                            : so
                              ? 'Weli lama cunin'
                              : 'Pending'}
                        </span>
                      </span>
                    </div>

                    {/* Bottom Portion Weight Callout on Photo */}
                    {entry && (
                      <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-2 text-white">
                        <div>
                          <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#E8B86D]">
                            {slotObj.labelSo}
                          </div>
                          <div className="text-xl sm:text-2xl font-extrabold font-mono-tabular leading-tight">
                            {entry.totalGrams} g · {entry.kcalApprox} kcal
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDetailSlot(slotObj)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/18 hover:bg-white/30 border border-white/30 text-white text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-xs transition whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{so ? 'Faahfaahin' : 'Details'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Bottom: Nutrition, Ingredients Preview & Tracking Controls */}
                  <div className="p-4 flex flex-col justify-between gap-4">
                    <div className="space-y-4">
                      {/* Title + Static Book Indicator */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#5C6B63]">
                          <span className="inline-flex items-center gap-1.5 text-[#16A36A] font-bold">
                            <Lock className="w-3.5 h-3.5" />
                            <span>
                              {so
                                ? `Qadarka FitPlan Xisaabiyey (~${slotObj.targetKcal} kcal)`
                                : `Prescribed Portion (~${slotObj.targetKcal} kcal)`}
                            </span>
                          </span>
                          {bookPlanActive &&
                            (overriddenSlots[slotObj.slotType] ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#9A6316]">
                                <span>{so ? 'App beddel (Buugga static)' : 'Swapped in App'}</span>
                                {onResetSlotToBook && (
                                  <button
                                    type="button"
                                    onClick={() => onResetSlotToBook(slotObj.slotType)}
                                    className="underline hover:text-[#123D2B] cursor-pointer"
                                  >
                                    {so ? 'Ku celi Buugga' : 'Restore Book'}
                                  </button>
                                )}
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold text-[#123D2B]">
                                {so ? 'Qorshaha Buugga' : 'From Book'}
                              </span>
                            ))}
                        </div>

                        {entry ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setDetailSlot(slotObj)}
                              className="text-left group"
                            >
                              <h2 className="text-xl sm:text-2xl font-extrabold text-[#123D2B] group-hover:text-[#16A36A] transition leading-snug">
                                {entry.title}
                              </h2>
                            </button>
                            {entry.englishName && (
                              <div className="text-xs text-[#5C6B63]">{entry.englishName}</div>
                            )}
                          </>
                        ) : isMyFoodChoice ? (
                          <div className="space-y-1 pt-1">
                            <h2 className="text-lg font-extrabold text-[#123D2B]">
                              {so ? 'Cunto dooro.' : 'Choose a food.'}
                            </h2>
                            <p className="text-xs text-[#5C6B63]">
                              {so
                                ? 'Waqtigan adiga ayaa cunto u dooranaya — FitPlan si qarsoon kuuma buuxinayo.'
                                : 'This slot stays empty until you choose a meal — FitPlan never auto-fills My Food Choice.'}
                            </p>
                          </div>
                        ) : (
                          <h2 className="text-base font-bold text-[#991B1B]">
                            {slotObj.emptyReason ||
                              (so
                                ? 'Cunto ammaan ah oo shuruudahaaga buuxisa laguma helin.'
                                : 'No safe automatic meal found matching all restrictions.')}
                          </h2>
                        )}
                      </div>

                      {/* 4 Clear Nutrition Indicators: Kalooriyo, Borotiin, Karbohaydrayt, Dufan */}
                      {entry && (
                        <div className="grid grid-cols-2 gap-2 font-mono-tabular">
                          <div className="rounded-xl bg-[#EFFAF4] border border-[#CDEBD9] p-3">
                            <div className="text-[11px] font-semibold text-[#5C6B63]">
                              {so ? 'Kalooriyo' : 'Calories'}
                            </div>
                            <div className="text-base font-extrabold text-[#123D2B] mt-0.5">
                              {entry.kcalApprox} <span className="text-xs font-semibold">kcal</span>
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#F8FAF8] border border-[#E4EAE6] p-3">
                            <div className="text-[11px] font-semibold text-[#5C6B63]">
                              {so ? 'Borotiin' : 'Protein'}
                            </div>
                            <div className="text-base font-extrabold text-[#123D2B] mt-0.5">
                              {entry.pGrams}g
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#F5F4EF] border border-[#E7E5DC] p-3">
                            <div className="text-[11px] font-semibold text-[#5C6B63]">
                              {so ? 'Karbohaydrayt' : 'Carbs'}
                            </div>
                            <div className="text-base font-extrabold text-[#123D2B] mt-0.5">
                              {entry.cGrams}g
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#FDF8EE] border border-[#EFE0BC] p-3">
                            <div className="text-[11px] font-semibold text-[#5C6B63]">
                              {so ? 'Dufan' : 'Fat'}
                            </div>
                            <div className="text-base font-extrabold text-[#7C5315] mt-0.5">
                              {entry.fGrams}g
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Scientific Carb & Energy Timing Callout */}
                      {entry && (
                        <div className="rounded-xl bg-[#F4F9F6] dark:bg-[#13251D] border border-[#DCE8E1] dark:border-[#243B31] px-3 py-2 text-[11px] text-[#1E4735] dark:text-[#B9D8CA] leading-snug">
                          <strong className="font-extrabold text-[#123D2B] dark:text-[#E8B86D]">
                            {so ? 'Cilmiga Tamarta & Waqtiga: ' : 'Energy & Carb Timing: '}
                          </strong>
                          <span>
                            {slotObj.slotType === 'breakfast'
                              ? so
                                ? 'Burootiin + karb nadiif ah — waxay xasiliyaan sonkorta dhiigga waxayna ku siiyaan firfircooni subaxnimo oo aan daal lahayn.'
                                : 'Protein + clean carbs stabilize blood sugar for steady morning energy without crashes.'
                              : slotObj.slotType === 'lunch'
                                ? so
                                  ? 'Shidaalka jimicsiga & shaqada — karbohaydraytka iyo burootiinku waxay murqaha ku shubaan tamar nadiif ah.'
                                  : 'Primary workout & afternoon fuel — complex carbs + protein power muscles and focus.'
                                : slotObj.slotType === 'dinner'
                                  ? so
                                    ? 'Casho fudud oo burootiin & khudaar u badan — waxay fududaysaa hurdo qoto dheer (7–8h) iyo soo kabashada habeenkii.'
                                    : 'Lighter protein-and-veggie dinner supports deep restorative sleep and overnight recovery.'
                                  : so
                                    ? 'Cunto yar oo qiyaasan — waxay ka hortagtaa gaajada daran waxayna ilaalisaa tamarta maalinta.'
                                    : 'Measured snack prevents afternoon energy dips and protects against overeating.'}
                          </span>
                        </div>
                      )}

                      {/* Ingredient Grams Preview (Clean, scannable) */}
                      {entry && (
                        <div className="rounded-2xl bg-[#F8FAF8] border border-[#EDF2EE] p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[#123D2B] inline-flex items-center gap-1.5">
                              <Scale className="w-3.5 h-3.5 text-[#16A36A]" />
                              <span>{so ? 'Qiyaasta Maaddooyinka' : 'Prescribed Ingredients'}</span>
                            </span>
                            <span className="text-xs font-bold font-mono-tabular text-[#5C6B63]">
                              {so ? 'Wadarta:' : 'Total:'} {entry.totalGrams}g
                            </span>
                          </div>
                          {entry.ingredientRows && entry.ingredientRows.length > 0 ? (
                            <ul className="grid grid-cols-1 gap-1.5 text-xs text-[#3D4B44]">
                              {entry.ingredientRows.slice(0, 6).map((row, idx) => (
                                <li
                                  key={`${row.id}-${idx}`}
                                  className="flex items-center justify-between gap-2 bg-white rounded-lg px-2.5 py-1.5 border border-[#EDF2EE]"
                                >
                                  <span className="font-semibold text-[#202A25] truncate">
                                    {row.name}
                                  </span>
                                  <span className="font-mono-tabular font-bold text-[#16A36A] shrink-0">
                                    {row.grams}g
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <ul className="space-y-1 text-xs text-[#3D4B44]">
                              {entry.breakdownLines.slice(0, 4).map((ln, idx) => (
                                <li key={idx}>· {ln}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Controls (Strictly preserving Automatic vs My Food Choice rules!) */}
                    <div className="pt-3 border-t border-[#EDF2EE] flex flex-wrap items-center gap-2.5">
                      {entry && (
                        <button
                          type="button"
                          onClick={() => onToggleMealEaten(slotObj.slotType, entry, !eaten)}
                          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                            eaten
                              ? 'bg-[#16A36A] text-white'
                              : 'bg-[#123D2B] hover:bg-[#0D2E20] text-white'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                          <span>
                            {eaten
                              ? so
                                ? 'Waan cunay'
                                : 'Eaten'
                              : so
                                ? 'Calaamadee Waan Cunay'
                                : 'Mark as Eaten'}
                          </span>
                        </button>
                      )}

                      {entry && (
                        <button
                          type="button"
                          onClick={() => setDetailSlot(slotObj)}
                          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4DFD8] bg-[#F8FAF8] hover:bg-[#F5F4EF] text-[#123D2B] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                        >
                          <Eye className="w-4 h-4 text-[#16A36A]" />
                          <span>{so ? 'Eeg Faahfaahinta' : 'Meal Details'}</span>
                        </button>
                      )}

                      {(slotObj.slotType === 'breakfast' ||
                        slotObj.slotType === 'lunch' ||
                        slotObj.slotType === 'dinner') && (
                        <button
                          type="button"
                          onClick={() =>
                            setCompoundTarget({
                              slot: slotObj.slotType as CompoundMealSlot,
                              slotIndex: slotObj.slotIndex,
                              targetKcal: slotObj.targetKcal,
                            })
                          }
                          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#16A36A] bg-[#EFFAF4] hover:bg-[#DCF4E7] text-[#123D2B] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                        >
                          <ArrowLeftRight className="w-4 h-4 text-[#16A36A]" />
                          <span>{so ? 'Dhis Saxanka (5 Qaybood)' : 'Build Plate'}</span>
                        </button>
                      )}

                      {isMyFoodChoice && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setPickerTarget({
                                slot: slotObj.slotType,
                                slotIndex: slotObj.slotIndex,
                              });
                              setSwapFilterCat(slotObj.slotType);
                              setSwapQuery('');
                              setMyChoiceError(null);
                            }}
                            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4DFD8] bg-white hover:bg-[#F5F4EF] text-[#123D2B] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                          >
                            <UtensilsCrossed className="w-4 h-4 text-[#16A36A]" />
                            <span>
                              {entry
                                ? so
                                  ? 'Beddel Cuntada'
                                  : 'Change Food'
                                : so
                                  ? 'Dooro Cunto'
                                  : 'Choose Food'}
                            </span>
                          </button>
                          {entry && (
                            <button
                              type="button"
                              onClick={() => handleClearSlot(slotObj.slotIndex)}
                              aria-label={so ? 'Ka saar cuntada' : 'Clear meal slot'}
                              className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E4EAE6] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#5C6B63] hover:text-[#DC2626] flex items-center justify-center transition"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}

                      {isAutomatic && entry && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setAutoFeedbackTarget({
                                slot: slotObj.slotType,
                                slotIndex: slotObj.slotIndex,
                                entry,
                                feedbackType: 'unavailable',
                              });
                              setAutoFeedbackReason('');
                              setAutoFeedbackError(null);
                            }}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E4EAE6] bg-white hover:bg-[#FDF8EE] hover:border-[#E8B86D] text-[#202A25] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                          >
                            <Ban className="w-4 h-4 text-[#C28629]" />
                            <span>{so ? 'Ma heli karo' : 'Not available'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAutoFeedbackTarget({
                                slot: slotObj.slotType,
                                slotIndex: slotObj.slotIndex,
                                entry,
                                feedbackType: 'disliked',
                              });
                              setAutoFeedbackReason('');
                              setAutoFeedbackError(null);
                            }}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E4EAE6] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#202A25] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                          >
                            <ThumbsDown className="w-4 h-4 text-[#DC2626]" />
                            <span>{so ? 'Ma jecli' : 'Dislike'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Quick-access CTA to Sameyso Cabitaan from any meal tab */}
        {selectedMenuTab !== 'drinks' && onLogCustomDrink && (
          <button
            type="button"
            onClick={() => setSelectedMenuTab('drinks')}
            className="w-full text-left rounded-2xl border border-[#DCE6DF] dark:border-[#243B31] bg-gradient-to-r from-[#EFFAF4] via-[#F7FBF8] to-[#FDF8EE] dark:from-[#12261E] dark:via-[#142820] dark:to-[#1F251A] px-4 py-3.5 flex items-center justify-between gap-3 hover:border-[#16A36A] transition"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#123D2B] text-[#E8B86D] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                  {so
                    ? 'Sameyso Cabitaan / Shake Dabiici ah (23 Qudaar & Khudaar)'
                    : 'Build a Natural Drink or Shake (23 Fruits & Add-ins)'}
                </div>
                <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] mt-0.5">
                  {so
                    ? 'Isku dar cambo, caano, timir, seytuun, karooto ama tufaax — qiyaasta & calories-ka toos u xisaabi.'
                    : 'Mix mango, milk, dates, guava, carrot or apple — portions & calories auto-scaled to your goal.'}
                </div>
              </div>
            </div>
            <span className="text-xs font-extrabold text-[#16A36A] dark:text-[#34D399] whitespace-nowrap shrink-0">
              {so ? 'Fur →' : 'Open →'}
            </span>
          </button>
        )}

        {/* Strict Off-Plan Food Accountability Log */}
        {onLogExtraFood && (
          <ExtraFoodLogCard
            lang={lang}
            targetDailyCalories={snapshot.goalSummary.targetCalories}
            consumedCaloriesToday={Object.values(todayTracker.consumedMeals || {}).reduce(
              (sum, item) => sum + (Number(item?.consumedKcal) || 0),
              0,
            )}
            offPlanCountToday={Number(todayTracker.offPlanCount) || 0}
            offPlanKcalToday={Number(todayTracker.offPlanKcal) || 0}
            onLogExtraFood={onLogExtraFood}
          />
        )}
      </section>

      {/* Daily Totals, Active Mode Switcher & Frequency Controls */}
      <WellnessCard className="space-y-4">
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#123D2B] text-[#E8B86D] flex items-center justify-center shrink-0">
              {isAutomatic ? <Sparkles className="w-5 h-5" /> : <UtensilsCrossed className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-[#123D2B]">
                {isAutomatic
                  ? so
                    ? 'FITPLAN AYAA CUNTADA DOORTAY'
                    : 'FITPLAN CHOSE YOUR MEALS'
                  : so
                    ? 'ADIGA AYAA CUNTADA DOORTAY'
                    : 'YOU CHOOSE YOUR MEALS'}
              </h3>
              <p className="text-xs text-[#5C6B63] mt-0.5">
                {so
                  ? `Wadarta Maanta: ${Math.round(snapshot.dailyTotals.kcal)} / ${snapshot.goalSummary.targetCalories} kcal · Borotiin ${snapshot.dailyTotals.proteinG}g · Karb ${snapshot.dailyTotals.carbsG}g · Dufan ${snapshot.dailyTotals.fatG}g`
                  : `Daily Plan Total: ${Math.round(snapshot.dailyTotals.kcal)} / ${snapshot.goalSummary.targetCalories} kcal · P ${snapshot.dailyTotals.proteinG}g · C ${snapshot.dailyTotals.carbsG}g · F ${snapshot.dailyTotals.fatG}g`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPendingModeSwitch(otherMode)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F5F4EF] hover:bg-[#EAE8DF] border border-[#E4EAE6] text-[#123D2B] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#16A36A]" />
            <span>{so ? 'Beddel habka cuntada' : 'Change meal mode'}</span>
          </button>
        </div>

        {/* Eating Frequency Selector */}
        <div className="pt-3 border-t border-[#EDF2EE] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#5C6B63]">
              {so ? 'Waqtiyada maalintii:' : 'Meals per day:'}
            </span>
            {([2, 3, 4, 5, 6] as EatingFrequency[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onChangeFrequency(f)}
                className={`min-h-[36px] min-w-[36px] rounded-lg border text-xs font-bold font-mono-tabular transition ${
                  snapshot.frequency === f
                    ? 'bg-[#123D2B] border-[#123D2B] text-white'
                    : 'bg-white border-[#D4DFD8] text-[#202A25] hover:bg-[#F5F4EF]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="text-xs text-[#5C6B63]">
            {so ? 'Saliidda:' : 'Oil:'}{' '}
            <strong className="text-[#123D2B]">{clinicalRule.oilCapLabelSo}</strong> ·{' '}
            {so ? 'Sonkor:' : 'Sugar:'}{' '}
            <strong className="text-[#123D2B]">
              {clinicalRule.sugarTeaspoonsPerCup === 0
                ? so
                  ? '0g'
                  : '0g'
                : `${clinicalRule.sugarGramsPerCup}g`}
            </strong>{' '}
            · {so ? 'Malab:' : 'Honey:'}{' '}
            <strong className="text-[#123D2B]">{clinicalRule.honeyLabelSo}</strong>
          </div>
        </div>
      </WellnessCard>

      {/* Meal Replacement History */}
      {recentReplacements.length > 0 && (
        <WellnessCard className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#123D2B]">
              {so ? 'Taariikhda Beddelka Cuntada' : 'Meal Replacement History'}
            </h3>
            {catalogState.planVersionNum && catalogState.planVersionNum > 1 && (
              <span className="text-xs text-[#5C6B63] font-mono-tabular">
                v{catalogState.planVersionNum}
              </span>
            )}
          </div>
          <div className="divide-y divide-[#EDF2EE] text-xs">
            {recentReplacements.slice(0, 6).map((r, idx) => (
              <div
                key={`${r.replacedAt}-${idx}`}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="text-[#202A25] space-y-0.5">
                  <div>
                    <span className="text-[#5C6B63]">
                      {r.dateIso} · {SLOT_TITLES[r.slot].so}:
                    </span>{' '}
                    <span className="line-through text-[#94A3B8]">{r.previousTitle}</span> →{' '}
                    <strong>{r.newTitle}</strong>
                  </div>
                  {r.reason && (
                    <div className="text-[11px] text-[#5C6B63]">
                      {so ? 'Sababta:' : 'Reason:'} {r.reason}
                    </div>
                  )}
                </div>
                <div className="font-mono-tabular font-bold text-[#16A36A]">
                  {r.prescribedGrams} g · {r.kcalApprox} kcal
                </div>
              </div>
            ))}
          </div>
        </WellnessCard>
      )}

      {/* MEAL DETAIL MODAL — Full Photo, Ingredient Grams, Total Weight, Macros & Instructions */}
      {liveDetailSlot && liveDetailSlot.items[0] && (() => {
        const entry = liveDetailSlot.items[0];
        const eaten = isSlotEatenToday(liveDetailSlot.slotType);
        const photo = resolveSomaliFoodImage(entry, liveDetailSlot.slotType);

        return (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#123D2B]/65 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label={entry.title}
          >
            <div className="w-full max-w-[430px] max-h-[90dvh] rounded-t-3xl bg-white border-t border-x border-[#E4EAE6] shadow-2xl flex flex-col overflow-hidden">
              {/* Large Header Photo */}
              <div className="relative h-52 shrink-0">
                <FoodPhotoFrame
                  src={photo.src}
                  alt={so ? photo.altSo : photo.altEn}
                  className="w-full h-full"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#123D2B]/90 via-[#123D2B]/25 to-transparent"
                />
                <button
                  type="button"
                  onClick={() => setDetailSlot(null)}
                  aria-label={so ? 'Xir' : 'Close'}
                  className="absolute top-4 right-4 min-h-[42px] min-w-[42px] rounded-xl bg-[#123D2B]/80 hover:bg-[#123D2B] text-white flex items-center justify-center backdrop-blur-xs transition"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="absolute bottom-4 left-5 right-5 text-white space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#E8B86D]">
                    <span>{liveDetailSlot.labelSo}</span>
                    <span>·</span>
                    <span className="font-mono-tabular text-[#F5F4EF]">
                      {liveDetailSlot.timeRange}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-extrabold leading-tight">
                    {entry.title}
                  </h3>
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                {/* Total Weight & Full Macros */}
                <div className="grid grid-cols-2 gap-2 font-mono-tabular">
                  <div className="col-span-2 rounded-xl bg-[#123D2B] text-white px-3.5 py-2.5 flex items-center justify-between">
                    <div className="text-xs text-[#C6DCD0]">
                      {so ? 'Miisaanka Guud' : 'Total Weight'}
                    </div>
                    <div className="text-base font-extrabold">{entry.totalGrams} g</div>
                  </div>
                  <div className="rounded-xl bg-[#EFFAF4] border border-[#CDEBD9] p-3">
                    <div className="text-[11px] text-[#5C6B63]">
                      {so ? 'Kalooriyo' : 'Calories'}
                    </div>
                    <div className="text-base font-extrabold text-[#123D2B] mt-0.5">
                      {entry.kcalApprox}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAF8] border border-[#E4EAE6] p-3">
                    <div className="text-[11px] text-[#5C6B63]">
                      {so ? 'Borotiin' : 'Protein'}
                    </div>
                    <div className="text-base font-extrabold text-[#123D2B] mt-0.5">
                      {entry.pGrams}g
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F5F4EF] border border-[#E7E5DC] p-3">
                    <div className="text-[11px] text-[#5C6B63]">
                      {so ? 'Karbohaydrayt' : 'Carbs'}
                    </div>
                    <div className="text-base font-extrabold text-[#123D2B] mt-0.5">
                      {entry.cGrams}g
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FDF8EE] border border-[#EFE0BC] p-3">
                    <div className="text-[11px] text-[#5C6B63]">{so ? 'Dufan' : 'Fat'}</div>
                    <div className="text-base font-extrabold text-[#7C5315] mt-0.5">
                      {entry.fGrams}g
                    </div>
                  </div>
                </div>

                {/* Complete Ingredient List with Individual Grams */}
                <div className="space-y-2.5">
                  <h4 className="text-sm font-extrabold text-[#123D2B] flex items-center gap-2">
                    <Scale className="w-4 h-4 text-[#16A36A]" />
                    <span>
                      {so ? 'Liiska Maaddooyinka & Garaamka' : 'Ingredient List & Individual Grams'}
                    </span>
                  </h4>
                  {entry.ingredientRows && entry.ingredientRows.length > 0 ? (
                    <div className="divide-y divide-[#EDF2EE] rounded-2xl border border-[#E4EAE6] overflow-hidden">
                      {entry.ingredientRows.map((row, idx) => (
                        <div
                          key={`${row.id}-${idx}`}
                          className="px-4 py-3 bg-white flex items-center justify-between gap-3 text-xs sm:text-sm"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#202A25]">{row.name}</div>
                            <div className="text-[11px] text-[#5C6B63] font-mono-tabular">
                              {row.kcal} kcal · P {row.p}g · C {row.c}g · F {row.f}g
                            </div>
                          </div>
                          <span className="font-mono-tabular font-extrabold text-[#123D2B] bg-[#EFFAF4] px-2.5 py-1 rounded-lg shrink-0">
                            {row.grams} g
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-[#F8FAF8] border border-[#E4EAE6] p-4 space-y-1.5 text-xs sm:text-sm text-[#3D4B44]">
                      {entry.breakdownLines.map((ln, idx) => (
                        <div key={idx}>· {ln}</div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Preparation & Oil Instructions (if available) */}
                {(entry.cookingMethod || entry.oilAssumption || (entry.warnings && entry.warnings.length > 0)) && (
                  <div className="rounded-2xl bg-[#F5F4EF] border border-[#E4EAE6] p-4 space-y-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#123D2B] flex items-center gap-1.5">
                      <ChefHat className="w-4 h-4 text-[#16A36A]" />
                      <span>{so ? 'Tilmaamaha Diyaarinta' : 'Meal Instructions & Notes'}</span>
                    </h4>
                    {entry.cookingMethod && (
                      <p className="text-xs sm:text-sm text-[#3D4B44]">
                        <strong>{so ? 'Habka karinta:' : 'Preparation:'}</strong> {entry.cookingMethod}
                      </p>
                    )}
                    {entry.oilAssumption && (
                      <p className="text-xs sm:text-sm text-[#3D4B44]">
                        <strong>{so ? 'Saliidda:' : 'Oil:'}</strong> {entry.oilAssumption}
                      </p>
                    )}
                    {entry.warnings && entry.warnings.length > 0 && (
                      <ul className="space-y-1 text-xs text-[#7C5315] pt-1">
                        {entry.warnings.map((w, i) => (
                          <li key={i}>· {w}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Modal Footer: Existing Tracking Controls */}
              <div className="px-5 py-4 border-t border-[#E4EAE6] bg-[#FAFBF9] flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleMealEaten(liveDetailSlot.slotType, entry, !eaten)}
                  className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition ${
                    eaten
                      ? 'bg-[#16A36A] text-white'
                      : 'bg-[#123D2B] hover:bg-[#0D2E20] text-white'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {eaten
                      ? so
                        ? 'Waan cunay (Ka noqo)'
                        : 'Completed (Undo)'
                      : so
                        ? 'Calaamadee Waan Cunay'
                        : 'Mark Meal Completed'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setDetailSlot(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4DFD8] bg-white hover:bg-[#F5F4EF] text-[#123D2B] text-xs font-bold"
                >
                  {so ? 'Xir' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* AUTOMATIC FEEDBACK MODAL */}
      {isAutomatic && autoFeedbackTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#123D2B]/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={
            autoFeedbackTarget.feedbackType === 'unavailable'
              ? so
                ? 'Ma heli karo'
                : 'Not available'
              : so
                ? 'Ma jecli cuntadan'
                : 'I dislike this meal'
          }
        >
          <div className="w-full max-w-[430px] rounded-t-3xl bg-white border-t border-x border-[#E4EAE6] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4EAE6] flex items-start justify-between gap-3 bg-[#123D2B] text-white">
              <div className="space-y-1">
                <div className="text-xs font-bold text-[#E8B86D]">
                  {autoFeedbackTarget.feedbackType === 'unavailable'
                    ? so
                      ? 'Ma heli karo · FitPlan Beddel Otomaatig ah'
                      : 'Not Available · FitPlan Auto Replacement'
                    : so
                      ? 'Ma jecli cuntadan · FitPlan Beddel Otomaatig ah'
                      : 'Disliked Meal · FitPlan Auto Replacement'}
                </div>
                <h3 className="text-base sm:text-lg font-extrabold leading-snug">
                  {autoFeedbackTarget.feedbackType === 'unavailable'
                    ? so
                      ? `Ma heli kartid ${autoFeedbackTarget.entry.title}? FitPlan ayaa kuu raadinaya cunto kale.`
                      : `Cannot find ${autoFeedbackTarget.entry.title}? FitPlan will select a safe alternative.`
                    : so
                      ? `Ma jeclid ${autoFeedbackTarget.entry.title}? FitPlan ayaa kuu raadinaya cunto kale.`
                      : `Do not enjoy ${autoFeedbackTarget.entry.title}? FitPlan will choose a better alternative.`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAutoFeedbackTarget(null);
                  setAutoFeedbackError(null);
                }}
                aria-label={so ? 'Xir' : 'Close'}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {autoFeedbackError && (
                <SemanticBanner
                  tone="red"
                  title={so ? 'Beddel lama helin' : 'No replacement available'}
                  body={so ? autoFeedbackError.messageSo : autoFeedbackError.messageEn}
                />
              )}

              <div className="space-y-2">
                <div className="text-xs font-bold text-[#123D2B]">
                  {so ? 'Sababta (ikhtiyaari):' : 'Reason (optional):'}
                </div>
                <div className="flex flex-wrap gap-2">
                  {FEEDBACK_QUICK_REASONS[autoFeedbackTarget.feedbackType].map((r, idx) => {
                    const label = so ? r.so : r.en;
                    const active = autoFeedbackReason === label;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setAutoFeedbackReason(active ? '' : label)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                          active
                            ? 'bg-[#123D2B] border-[#123D2B] text-white'
                            : 'bg-[#F8FAF8] border-[#D4DFD8] text-[#202A25] hover:border-[#123D2B]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={autoFeedbackReason}
                  onChange={(e) => setAutoFeedbackReason(e.target.value)}
                  placeholder={so ? 'Qor sabab kale (ikhtiyaari)...' : 'Add another reason...'}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D4DFD8] bg-white text-sm text-[#202A25] outline-none focus:border-[#16A36A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAutoFeedbackTarget(null);
                    setAutoFeedbackError(null);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4DFD8] bg-white text-[#123D2B] text-xs font-bold"
                >
                  {so ? 'Ka noqo' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleSubmitAutomaticFeedback}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{so ? 'FitPlan ha ii beddelo' : 'Let FitPlan replace it'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MY FOOD CHOICE PICKER MODAL */}
      {isMyFoodChoice && pickerTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#123D2B]/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={so ? 'Dooro Cunto' : 'Choose Food'}
        >
          <div className="w-full max-w-[430px] max-h-[88dvh] rounded-t-3xl bg-white border-t border-x border-[#E4EAE6] shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4EAE6] flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#16A36A]">
                  {so
                    ? `Doorashadayda — ${SLOT_TITLES[pickerTarget.slot].so}`
                    : `My Food Choice — ${SLOT_TITLES[pickerTarget.slot].en}`}
                </div>
                <h3 className="text-lg font-extrabold text-[#123D2B] mt-0.5">
                  {so
                    ? 'Dooro Cuntada (FitPlan ayaa xisaabiya garaamka)'
                    : 'Choose Your Food (FitPlan Calculates Grams)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPickerTarget(null);
                  setMyChoiceError(null);
                }}
                aria-label={so ? 'Xir' : 'Close'}
                className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E4EAE6] flex items-center justify-center text-[#5C6B63] hover:text-[#123D2B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-[#E4EAE6] space-y-3 bg-[#F8FAF8]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#5C6B63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={swapQuery}
                  onChange={(e) => setSwapQuery(e.target.value)}
                  placeholder={
                    so
                      ? 'Raadi: Bariis, Baasto, Canjeero, Kalluun, Beer, Soor...'
                      : 'Search: Rice, Pasta, Canjeero, Fish, Liver, Soor...'
                  }
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#D4DFD8] bg-white text-sm text-[#202A25] outline-none focus:border-[#16A36A]"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', so: 'Dhammaan', en: 'All' },
                    { id: 'breakfast', so: 'Quraac', en: 'Breakfast' },
                    { id: 'lunch', so: 'Qado', en: 'Lunch' },
                    { id: 'dinner', so: 'Casho', en: 'Dinner' },
                    { id: 'snack', so: 'Snacks', en: 'Snacks' },
                  ] as Array<{ id: CatalogCategoryKey; so: string; en: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSwapFilterCat(tab.id)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition ${
                      swapFilterCat === tab.id
                        ? 'bg-[#123D2B] text-white'
                        : 'bg-white border border-[#E4EAE6] text-[#5C6B63]'
                    }`}
                  >
                    {so ? tab.so : tab.en}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {myChoiceError && (
                <SemanticBanner
                  tone="red"
                  title={so ? 'Cuntadan lama dooran karo' : 'This food cannot be selected'}
                  body={so ? myChoiceError.messageSo : myChoiceError.messageEn}
                >
                  {myChoiceError.alternatives.length > 0 && (
                    <div className="pt-2 space-y-2">
                      <div className="text-xs font-bold text-[#991B1B]">
                        {so
                          ? 'Beddelo ammaan ah oo FitPlan kuu soo jeediyey:'
                          : 'Safe alternatives recommended by FitPlan:'}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {myChoiceError.alternatives.map((alt) => (
                          <button
                            key={`${alt.kind}:${alt.id}`}
                            type="button"
                            onClick={() => handleSelectMyFoodChoice(alt.kind, alt.id)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#FCA5A5] text-xs font-bold text-[#123D2B] hover:bg-[#EFFAF4] hover:border-[#16A36A]"
                          >
                            {alt.somaliName} ({alt.calculatedGrams}g)
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </SemanticBanner>
              )}

              <div className="divide-y divide-[#EDF2EE] rounded-2xl border border-[#E4EAE6] overflow-hidden">
                {swapCandidates.slice(0, 50).map((item) => {
                  const thumb = resolveSomaliFoodImage(
                    { id: item.id, title: item.somaliName, englishName: item.englishName },
                    pickerTarget.slot,
                  );
                  return (
                    <button
                      key={`${item.kind}:${item.id}`}
                      type="button"
                      onClick={() => handleSelectMyFoodChoice(item.kind, item.id)}
                      className="w-full text-left px-3.5 py-3 bg-white hover:bg-[#F8FAF8] flex items-center justify-between gap-3 transition min-h-[64px]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FoodPhotoFrame
                          src={thumb.src}
                          alt={item.somaliName}
                          className="w-12 h-12 rounded-xl shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#123D2B] truncate">
                            {item.somaliName}
                          </div>
                          <div className="text-xs text-[#5C6B63] truncate">{item.englishName}</div>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#16A36A] whitespace-nowrap shrink-0">
                        {so ? 'Dooro →' : 'Select →'}
                      </span>
                    </button>
                  );
                })}
                {swapCandidates.length === 0 && (
                  <div className="p-6 text-center text-sm text-[#5C6B63]">
                    {so ? 'Cunto la mid ah raadintaada lama helin.' : 'No matching foods found.'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE SWITCH CONFIRMATION MODAL */}
      {pendingModeSwitch && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#123D2B]/70 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={so ? 'Xaqiiji Beddelka Habka Cuntada' : 'Confirm Meal Mode Switch'}
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-[#E4EAE6] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4EAE6] flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-[#C28629] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#123D2B]">
                    {so ? 'Xaqiiji: Beddel habka cuntada' : 'Confirm: Change meal-planning mode'}
                  </h3>
                  <p className="text-xs text-[#5C6B63] mt-0.5">
                    {pendingModeSwitch === 'automatic_meal_plan'
                      ? so
                        ? 'Waxaad u wareegaysaa: FitPlan ha ii doorto (Otomaatig)'
                        : 'Switching to: Automatic Meal Plan (FitPlan chooses)'
                      : so
                        ? 'Waxaad u wareegaysaa: Aniga ayaa cuntada dooranaya (My Food Choice)'
                        : 'Switching to: My Food Choice (You choose food)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingModeSwitch(null)}
                aria-label={so ? 'Xir' : 'Close'}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E4EAE6] flex items-center justify-center text-[#5C6B63]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs sm:text-sm text-[#3D4B44]">
              <div className="rounded-xl bg-[#F8FAF8] border border-[#E4EAE6] p-4 space-y-2">
                <div className="font-bold text-[#123D2B] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#16A36A]" />
                  <span>{so ? 'Maxaa dhacaya marka aad beddesho?' : 'What happens when you switch?'}</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#5C6B63]">
                  <li>
                    ·{' '}
                    {pendingModeSwitch === 'automatic_meal_plan'
                      ? so
                        ? 'FitPlan ayaa kuu samaynaya waqtiyada cuntada iyadoo la raacayo xasaasiyadahaaga iyo dookhyadaada.'
                        : 'FitPlan will generate future meal slots respecting your allergies and preferences.'
                      : so
                        ? 'Waqtiyada aadan dooran way bannaanaanayaan ("Cunto dooro.") ilaa aad adigu doorato.'
                        : 'Unselected future meal slots remain empty until you choose foods.'}
                  </li>
                  <li>
                    ·{' '}
                    {so
                      ? 'Taariikhda cuntadii la cunay iyo Buuggaaga asalka ah lama tirtirayo.'
                      : 'Your past consumed meal records and static Book will NOT be modified.'}
                  </li>
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingModeSwitch(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4DFD8] bg-white text-[#123D2B] text-xs font-bold"
                >
                  {so ? 'Ka noqo' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmModeSwitchNow}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#123D2B] hover:bg-[#0D2E20] text-white text-xs sm:text-sm font-extrabold"
                >
                  {so ? 'Haa, beddel habka cuntada' : 'Yes, switch meal mode'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SIMPLE 5-PART CLINICAL COMPOUND PLATE BUILDER */}
      {compoundTarget && (
        <CompoundMealBuilderModal
          lang={lang}
          slot={compoundTarget.slot}
          targetKcal={compoundTarget.targetKcal}
          targetProteinG={Math.round(
            (snapshot.goalSummary.proteinGrams || 110) *
              (compoundTarget.slot === 'lunch' ? 0.38 : 0.31),
          )}
          targetFatG={Math.round(
            (snapshot.goalSummary.fatGrams || 55) *
              (compoundTarget.slot === 'lunch' ? 0.36 : 0.32),
          )}
          goal={userGoal}
          isPregnant={isPregnant}
          isBreastfeeding={isBreastfeeding}
          onClose={() => setCompoundTarget(null)}
          onApply={handleApplyCompoundMeal}
          onSwitchToFullCatalog={
            isMyFoodChoice
              ? () => {
                  const t = compoundTarget;
                  setCompoundTarget(null);
                  setPickerTarget({ slot: t.slot, slotIndex: t.slotIndex });
                  setSwapFilterCat(t.slot);
                  setSwapQuery('');
                  setMyChoiceError(null);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
