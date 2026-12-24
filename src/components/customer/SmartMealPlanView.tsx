import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Ban,
  BookOpen,
  Check,
  FileDown,
  Lock,
  RefreshCw,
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
  DATA_QUALITY_LABELS_SO,
  searchSomaliCatalog,
  toActiveMealPlanningMode,
  type ActiveMealPlanningMode,
  type CatalogCategoryKey,
  type EatingFrequency,
  type SyncedCatalogPlanSnapshot,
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
import type { SavedFoodCatalogState } from '../SomaliFoodCatalogModal';
import type { AppLanguage } from '../../lib/customerStore';
import { SemanticBanner, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';
import { CompoundMealBuilderModal } from './CompoundMealBuilderModal';
import {
  getClinicalSweetenerAndOilRule,
  solvedCompoundToSyncedMealEntry,
  type CompoundMealSlot,
  type SolvedCompoundMeal,
} from '../../lib/clinicalCompoundMeals';

interface SmartMealPlanViewProps {
  lang: AppLanguage;
  todayDateIso: string;
  todayTracker: ExtendedDayTrackerEntry;
  catalogState: SavedFoodCatalogState;
  snapshot: SyncedCatalogPlanSnapshot;
  recentReplacements: MealReplacementRecord[];
  initialSwapSlot?: ReplaceableMealSlot | null;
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
  /** True when the meal plan baseline is read directly from the static frozen Book. */
  bookPlanActive?: boolean;
  /** Slots the customer dynamically swapped in the App for today (Book remains unchanged). */
  overriddenSlots?: Partial<Record<ReplaceableMealSlot, boolean>>;
  onResetSlotToBook?: (slot: ReplaceableMealSlot) => void;
  /** Customer clinical profile context for sugar/oil/honey & mass-gain shake prescriptions. */
  userGoal?: string;
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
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
}: SmartMealPlanViewProps) {
  const so = lang === 'so';
  const activeMode: ActiveMealPlanningMode = toActiveMealPlanningMode(
    catalogState.activeMealPlanningMode || snapshot.activeMealPlanningMode || snapshot.selectionMode,
  );
  const isAutomatic = activeMode === 'automatic_meal_plan';
  const isMyFoodChoice = activeMode === 'my_food_choice';
  const needsInitialModeChoice = catalogState.modeSelectedByCustomer === false;

  // My Food Choice picker state (NEVER opened in Automatic mode)
  const [pickerTarget, setPickerTarget] = useState<{
    slot: ReplaceableMealSlot;
    slotIndex: number;
  } | null>(null);
  const [swapQuery, setSwapQuery] = useState('');
  const [swapFilterCat, setSwapFilterCat] = useState<CatalogCategoryKey>('all');
  const [myChoiceSuccess, setMyChoiceSuccess] = useState<MyFoodChoiceSlotResultSuccess | null>(null);
  const [myChoiceError, setMyChoiceError] = useState<ReplaceMealFoodFailure | null>(null);

  // Simple 5-part Clinical Compound Plate Builder modal (works cleanly in both modes!)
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

  // Automatic feedback modal state (NEVER opened in My Food Choice mode)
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
  React.useEffect(() => {
    if (!initialSwapSlot) return;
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
  }, [initialSwapSlot, isMyFoodChoice, isAutomatic, needsInitialModeChoice, snapshot.daySlots, onClearInitialSwapSlot]);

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

  // My Food Choice: customer picks ONLY food name; FitPlan calculates & locks grams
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

  // Clinical 5-Part Compound Plate Builder: apply solved doctor-calculated plate dynamically for today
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
        breakfast:
          compoundTarget.slot === 'breakfast' ? [newEntry] : snapshot.pools.breakfast,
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

  // My Food Choice: clear slot back to empty ("Cunto dooro.")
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
    }
  };

  // Automatic Meal Plan: submit "Ma heli karo" or "Ma jecli cuntadan" to FitPlan engine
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

  // 1. INITIAL ONE-TIME MODE CHOICE SCREEN (before a customer picks their mode)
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
          eyebrow={so ? 'CUNTADA · FITPLAN' : 'MEAL PLANNING · FITPLAN'}
          amberBadge={so ? 'Dooro 1 Hab oo Cad' : 'Choose 1 Clear Mode'}
          title={so ? 'Yaa kuu dooranaya cuntadaada?' : 'Who chooses your food?'}
          subtitle={
            so
              ? 'Dooro hal hab oo cad: FitPlan ha kuu doorto cuntada, ama adiga dooro cuntada FitPlan-na gram-ka ha kuu xisaabiyo.'
              : 'Pick one clear experience: let FitPlan select your meals, or choose your own foods while FitPlan calculates the grams.'
          }
        />

        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2438]">
              {so ? 'Yaa kuu dooranaya cuntadaada?' : 'Who is choosing your food?'}
            </h2>
            <p className="text-sm text-[#475569]">
              {so
                ? 'Mar kasta hal hab oo keliya ayaa shaqaynaya — waad beddeli kartaa goor dambe adigoo xaqiijinaya.'
                : 'Only one meal-planning mode is active at a time — you can switch later with confirmation.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {/* Option A: Automatic Meal Plan (FitPlan controls food & portions) */}
            <div className="rounded-2xl bg-[#0F2438] text-white border border-[#1E3A54] p-6 flex flex-col justify-between gap-5 shadow-sm">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/35 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5 text-[#F59E0B]" />
                  </div>
                  <div className="text-xs font-semibold text-amber-300">
                    {so ? 'Habka A · Otomaatig' : 'Option A · Automatic Meal Plan'}
                  </div>
                </div>
                <h3 className="text-xl font-extrabold leading-snug text-white">
                  {so ? 'FitPlan ha ii doorto' : 'Let FitPlan choose for me'}
                </h3>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {so
                    ? 'FitPlan ayaa kuu dooranaya cuntada iyo qadarka kugu habboon.'
                    : 'FitPlan chooses your meals and the exact portion sizes for your goals.'}
                </p>
                <ul className="space-y-2 pt-2 text-xs text-slate-300 border-t border-white/10">
                  <li>· {so ? 'FitPlan ayaa doorta quraacda, qadada, iyo cashada.' : 'FitPlan selects every meal slot for you.'}</li>
                  <li>· {so ? 'Qadarka garaamka & nafaqada si otomaatig ah ayaa loo xisaabiyaa.' : 'Prescribed grams and macros are calculated and locked automatically.'}</li>
                  <li>· {so ? 'Haddii aadan heli karin ama aadan jeclayn, FitPlan ayaa kuu beddelaya.' : 'Tap Not Available or Dislike and FitPlan picks a safe alternative.'}</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onSelectInitialMode('automatic_meal_plan')}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#0F2438] text-sm font-extrabold transition"
              >
                {so ? 'FitPlan ha ii doorto' : 'Choose Automatic Meal Plan'}
              </button>
            </div>

            {/* Option B: My Food Choice (Customer chooses food, FitPlan calculates portions) */}
            <div className="rounded-2xl bg-white text-[#0F2438] border-2 border-[#0F9D6E] p-6 flex flex-col justify-between gap-5 shadow-sm">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center shrink-0">
                    <UtensilsCrossed className="w-5 h-5 text-[#0F9D6E]" />
                  </div>
                  <div className="text-xs font-semibold text-[#0F9D6E]">
                    {so ? 'Habka B · Doorashadayda' : 'Option B · My Food Choice'}
                  </div>
                </div>
                <h3 className="text-xl font-extrabold leading-snug text-[#0F2438]">
                  {so ? 'Aniga ayaa cuntada dooranaya' : 'I choose my own food'}
                </h3>
                <p className="text-sm text-[#334155] leading-relaxed">
                  {so
                    ? 'Adiga ayaa dooranaya cuntada. FitPlan ayaa kuu xisaabinaya gram-ka iyo nafaqada.'
                    : 'You pick your preferred Somali meals. FitPlan calculates the exact grams and nutrition.'}
                </p>
                <ul className="space-y-2 pt-2 text-xs text-[#475569] border-t border-[#E8ECEA]">
                  <li>· {so ? 'Ka baadh liiska Cuntooyinka Soomaaliga waqti kasta.' : 'Browse the Somali Food Catalog for every eating occasion.'}</li>
                  <li>· {so ? 'Waad beddeli kartaa magaca cuntada, FitPlan-na gram-ka ayuu xisaabiyaa.' : 'Change any meal name anytime; FitPlan recalculates and locks grams.'}</li>
                  <li>· {so ? 'Waqtiyada aadan dooran way bannaanaanayaan ("Cunto dooro.").' : 'Unselected slots stay honestly empty until you choose a food.'}</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onSelectInitialMode('my_food_choice')}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-sm font-extrabold transition"
              >
                {so ? 'Aniga ayaa cuntada dooranaya' : 'Choose My Food Choice'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. ACTIVE MEAL-PLANNING EXPERIENCE (Strictly ONE active mode rendered)
  const otherMode: ActiveMealPlanningMode = isAutomatic ? 'my_food_choice' : 'automatic_meal_plan';

  return (
    <div className="space-y-6">
      {/* Dynamic Somali Food Photographic Banner */}
      <SectionHeroBanner
        lang={lang}
        asset={resolveSectionHeroImage({
          section: 'cuntada',
          todayDateIso,
          mealSnapshot: snapshot,
        })}
        eyebrow={so ? 'CUNTADA · FITPLAN' : 'MEAL PLAN · FITPLAN'}
        amberBadge={
          isAutomatic
            ? so
              ? `FitPlan Otomaatig · ${snapshot.frequency} waqti/maalin`
              : `Automatic · ${snapshot.frequency} meals/day`
            : so
              ? `Doorashadayda · ${snapshot.frequency} waqti/maalin`
              : `My Food Choice · ${snapshot.frequency} meals/day`
        }
        title={
          isAutomatic
            ? so
              ? 'Qorshaha Cuntada — FitPlan'
              : 'Automatic Meal Plan'
            : so
              ? 'Qorshaha Cuntada — Doorashadayda'
              : 'My Food Choice Plan'
        }
        subtitle={
          isAutomatic
            ? so
              ? 'FitPlan ayaa kuu dooranaya cuntada iyo qadarka kugu habboon.'
              : 'FitPlan selects your meals and calculates your exact prescribed grams.'
            : so
              ? 'Adiga ayaa dooranaya cuntada. FitPlan ayaa kuu xisaabinaya gram-ka iyo nafaqada.'
              : 'You choose your meals. FitPlan calculates and locks the exact grams and nutrition.'
        }
        actions={
          <>
            <button
              type="button"
              onClick={onExportPdf}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition"
            >
              <FileDown className="w-4 h-4" />
              <span>{so ? 'Soo Degso PDF' : 'Export PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenFullCatalogPrefs}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs whitespace-nowrap transition"
            >
              <SlidersHorizontal className="w-4 h-4 text-emerald-300" />
              <span>
                {isAutomatic
                  ? so
                    ? 'Xasaasiyadaha & Dookha'
                    : 'Allergies & Preferences'
                  : so
                    ? 'Liiska & Xasaasiyadaha'
                    : 'Catalog & Allergies'}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenClassicBook}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs whitespace-nowrap transition"
            >
              <BookOpen className="w-4 h-4 text-emerald-300" />
              <span>{so ? 'Buugga' : 'Book'}</span>
            </button>
          </>
        }
      />

      {/* OBVIOUS ACTIVE MODE HEADER + SINGLE "Beddel habka cuntada" CONTROL */}
      {isAutomatic ? (
        <section
          aria-label="Active Meal Mode: Automatic"
          className="rounded-2xl bg-[#0F2438] text-white border border-[#1E3A54] p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-5 h-5 text-[#F59E0B]" />
              </div>
              <div className="space-y-1 min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  {so ? 'FITPLAN AYAA CUNTADA DOORTAY' : 'FITPLAN CHOSE YOUR MEALS'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {so
                    ? 'FitPlan ayaa kuu xisaabinaya cuntada iyo qadarka.'
                    : 'FitPlan controls your meal selection and calculates every gram.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPendingModeSwitch(otherMode)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
              <span>{so ? 'Beddel habka cuntada' : 'Change meal mode'}</span>
            </button>
          </div>

          {/* Frequency + Daily Totals */}
          <div className="pt-4 border-t border-white/12 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-300">
                {so ? 'Waqtiyada maalintii:' : 'Meals/day:'}
              </span>
              {([2, 3, 4, 5, 6] as EatingFrequency[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onChangeFrequency(f)}
                  className={`min-h-[36px] min-w-[36px] rounded-lg border text-xs font-bold font-mono-tabular transition ${
                    snapshot.frequency === f
                      ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F2438]'
                      : 'bg-white/5 border-white/20 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="text-xs sm:text-sm font-mono-tabular text-slate-100">
              <strong>{so ? 'Wadarta Qorshaha:' : 'Plan Total:'}</strong>{' '}
              {Math.round(snapshot.dailyTotals.kcal)} / {snapshot.goalSummary.targetCalories} kcal · P{' '}
              {snapshot.dailyTotals.proteinG}g · C {snapshot.dailyTotals.carbsG}g · F{' '}
              {snapshot.dailyTotals.fatG}g · Fiber {snapshot.dailyTotals.fiberG}g
            </div>
          </div>
        </section>
      ) : (
        <section
          aria-label="Active Meal Mode: My Food Choice"
          className="rounded-2xl bg-[#ECFDF5] text-[#0F2438] border border-[#A7F3D0] p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#0F9D6E] text-white flex items-center justify-center shrink-0 mt-0.5">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[#0F2438]">
                  {so ? 'ADIGA AYAA CUNTADA DOORTAY' : 'YOU CHOOSE YOUR MEALS'}
                </h2>
                <p className="text-xs sm:text-sm text-[#065F46] leading-relaxed">
                  {so
                    ? 'Adiga ayaa cuntada dooranaya. FitPlan ayaa gram-ka kuu xisaabinaya.'
                    : 'You pick the food names. FitPlan calculates and locks the exact grams.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPendingModeSwitch(otherMode)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#F7F8F5] border border-[#0F9D6E]/40 text-[#0F2438] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#0F9D6E]" />
              <span>{so ? 'Beddel habka cuntada' : 'Change meal mode'}</span>
            </button>
          </div>

          {/* Frequency + Daily Totals */}
          <div className="pt-4 border-t border-[#A7F3D0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#065F46]">
                {so ? 'Waqtiyada maalintii:' : 'Meals/day:'}
              </span>
              {([2, 3, 4, 5, 6] as EatingFrequency[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onChangeFrequency(f)}
                  className={`min-h-[36px] min-w-[36px] rounded-lg border text-xs font-bold font-mono-tabular transition ${
                    snapshot.frequency === f
                      ? 'bg-[#0F9D6E] border-[#0F9D6E] text-white'
                      : 'bg-white border-[#A7F3D0] text-[#0F2438] hover:bg-[#D1FAE5]/50'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="text-xs sm:text-sm font-mono-tabular text-[#0F2438]">
              <strong>{so ? 'Wadarta Doorashadaada:' : 'Selected Total:'}</strong>{' '}
              {Math.round(snapshot.dailyTotals.kcal)} / {snapshot.goalSummary.targetCalories} kcal · P{' '}
              {snapshot.dailyTotals.proteinG}g · C {snapshot.dailyTotals.carbsG}g · F{' '}
              {snapshot.dailyTotals.fatG}g · Fiber {snapshot.dailyTotals.fiberG}g
            </div>
          </div>
        </section>
      )}

      {/* Mode Switch Confirmation Toast */}
      {modeSwitchNotice && (
        <SemanticBanner
          tone="green"
          title={so ? 'Habka cuntada waa la cusboonaysiiyey' : 'Meal-planning mode updated'}
          body={modeSwitchNotice}
        />
      )}

      {/* Automatic Replacement Explanation Banner */}
      {isAutomatic && autoFeedbackResult && (
        <SemanticBanner
          tone="green"
          title={so ? autoFeedbackResult.explanationSo : autoFeedbackResult.explanationEn}
          body={
            so
              ? `${autoFeedbackResult.replacedEntry.title}: ${autoFeedbackResult.replacedEntry.totalGrams} g · ${autoFeedbackResult.replacedEntry.kcalApprox} kcal (P ${autoFeedbackResult.replacedEntry.pGrams}g · C ${autoFeedbackResult.replacedEntry.cGrams}g · F ${autoFeedbackResult.replacedEntry.fGrams}g · Fiber ${autoFeedbackResult.replacedEntry.fiberGrams}g).`
              : `${autoFeedbackResult.replacedEntry.title}: ${autoFeedbackResult.replacedEntry.totalGrams} g · ${autoFeedbackResult.replacedEntry.kcalApprox} kcal (P ${autoFeedbackResult.replacedEntry.pGrams}g · C ${autoFeedbackResult.replacedEntry.cGrams}g · F ${autoFeedbackResult.replacedEntry.fGrams}g · Fiber ${autoFeedbackResult.replacedEntry.fiberGrams}g).`
          }
        />
      )}

      {/* My Food Choice Replacement Confirmation Banner */}
      {isMyFoodChoice && myChoiceSuccess && (
        <SemanticBanner
          tone="green"
          title={so ? myChoiceSuccess.confirmationSo : myChoiceSuccess.confirmationEn}
          body={
            so
              ? `${myChoiceSuccess.replacedEntry.title}: ${myChoiceSuccess.replacedEntry.totalGrams} g · ${myChoiceSuccess.replacedEntry.kcalApprox} kcal (P ${myChoiceSuccess.replacedEntry.pGrams}g · C ${myChoiceSuccess.replacedEntry.cGrams}g · F ${myChoiceSuccess.replacedEntry.fGrams}g · Fiber ${myChoiceSuccess.replacedEntry.fiberGrams}g). Waxaa si dynamic ah loogu kaydiyey App-ka — Buuggaaga asalka ah lama beddelin.`
              : `${myChoiceSuccess.replacedEntry.title}: ${myChoiceSuccess.replacedEntry.totalGrams} g · ${myChoiceSuccess.replacedEntry.kcalApprox} kcal (P ${myChoiceSuccess.replacedEntry.pGrams}g · C ${myChoiceSuccess.replacedEntry.cGrams}g · F ${myChoiceSuccess.replacedEntry.fGrams}g · Fiber ${myChoiceSuccess.replacedEntry.fiberGrams}g). Saved dynamically in your App — your static Book stays unchanged.`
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

      {/* Clinical Daily Oil, Sugar, Honey & Mass-Gain Shake Summary Strip */}
      <WellnessCard className="space-y-2.5 bg-[#F7F8F5] border-[#E2E8F0]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold text-[#0F2438]">
            {so
              ? 'Xadka Saliidda, Sonkorta & Malabka ee Qorshahaaga'
              : 'Your Prescribed Oil, Sugar & Honey Limits'}
          </div>
          <span className="text-[11px] font-bold text-[#0F9D6E]">
            {so ? 'Qorshe Cilmiyeysan' : 'Clinical Guidance'}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-[#334155]">
          <div className="rounded-xl bg-white border border-[#E8ECEA] p-3">
            <div className="text-[11px] font-bold text-[#64748B]">
              {so ? 'Saliidda (Hal Nooc oo Xaddidan)' : 'Cooking Oil (Controlled)'}
            </div>
            <div className="font-bold text-[#0F2438] mt-0.5">{clinicalRule.oilCapLabelSo}</div>
            <div className="text-[11px] text-[#64748B] mt-0.5">
              {so ? 'Saliid Saytuun ama Saliid Caadi ah' : 'Olive oil or regular cooking oil'}
            </div>
          </div>
          <div className="rounded-xl bg-white border border-[#E8ECEA] p-3">
            <div className="text-[11px] font-bold text-[#64748B]">
              {so ? 'Sonkorta Cabitaanka' : 'Drink Sugar'}
            </div>
            <div className="font-bold text-[#0F2438] mt-0.5">
              {clinicalRule.sugarTeaspoonsPerCup === 0
                ? so
                  ? 'Sonkor la’aan (0g)'
                  : 'No sugar (0g)'
                : so
                  ? `Ugu badnaan ${clinicalRule.sugarTeaspoonsPerCup} qaaddo yar (${clinicalRule.sugarGramsPerCup}g)`
                  : `Max ${clinicalRule.sugarTeaspoonsPerCup} tsp (${clinicalRule.sugarGramsPerCup}g)`}
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5">
              {so ? `Malab: ${clinicalRule.honeyLabelSo}` : `Honey: ${clinicalRule.honeyGramsRecommended}g`}
            </div>
          </div>
          <div className="rounded-xl bg-white border border-[#E8ECEA] p-3">
            <div className="text-[11px] font-bold text-[#64748B]">
              {so ? 'Cabitaan Borotiin Badan (Shakes)' : 'High-Protein Shakes'}
            </div>
            <div className="font-bold text-[#0F2438] mt-0.5">
              {String(userGoal).toLowerCase() === 'gain' && !isPregnant
                ? so
                  ? 'Haa — Ku dar 1 Mass-Gain Shake maalin kasta'
                  : 'Yes — Add 1 Mass-Gain Shake daily'
                : so
                  ? 'Biyo / Shaah / Caano (Shake waa miisaan kordhin)'
                  : 'Water / Tea / Milk (Shakes reserved for gain)'}
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5">
              {so
                ? 'Taabo “Dhis Saxanka” si aad u xulato 5-ta qaybood'
                : 'Tap “Build Plate” to customize all 5 parts'}
            </div>
          </div>
        </div>
      </WellnessCard>

      {/* MEAL SLOT CARDS (Strictly Mode-Separated Controls) */}
      <div className="space-y-4">
        {snapshot.daySlots.map((slotObj) => {
          const entry = slotObj.items[0] || null;
          const eaten = isSlotEatenToday(slotObj.slotType);

          return (
            <WellnessCard key={slotObj.slotIndex} className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#64748B]">
                    <span>
                      {slotObj.labelSo} · {slotObj.timeRange} ·{' '}
                      <span className="font-mono-tabular">
                        {so ? 'Qoondeynta:' : 'Allocation:'} ~{slotObj.targetKcal} kcal
                      </span>
                    </span>
                    {bookPlanActive && (
                      overriddenSlots[slotObj.slotType] ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#B45309]">
                          <span>{so ? '· Waa la beddelay (App)' : '· Swapped in App'}</span>
                          {onResetSlotToBook && (
                            <button
                              type="button"
                              onClick={() => onResetSlotToBook(slotObj.slotType)}
                              className="underline hover:text-[#92400E] cursor-pointer"
                            >
                              {so ? 'Ku celi Buugga' : 'Restore Book meal'}
                            </button>
                          )}
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-[#0F9D6E]">
                          {so ? '· Qorshaha Buugga' : '· From Book'}
                        </span>
                      )
                    )}
                  </div>

                  {entry ? (
                    <>
                      <h3 className="text-lg font-extrabold text-[#0F2438]">{entry.title}</h3>
                      {entry.englishName && (
                        <div className="text-xs text-[#64748B]">{entry.englishName}</div>
                      )}
                    </>
                  ) : isMyFoodChoice ? (
                    <div className="space-y-1 pt-1">
                      <h3 className="text-base font-extrabold text-[#0F2438]">
                        {so ? 'Cunto dooro.' : 'Choose a food.'}
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        {so
                          ? 'Waqtigan adiga ayaa cunto u dooranaya — FitPlan si qarsoon kuuma buuxinayo.'
                          : 'This slot stays empty until you choose a meal — FitPlan never auto-fills My Food Choice.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1 pt-1">
                      <h3 className="text-base font-bold text-[#991B1B]">
                        {slotObj.emptyReason ||
                          (so
                            ? 'Cunto ammaan ah oo shuruudahaaga buuxisa laguma helin.'
                            : 'No safe automatic meal found matching all restrictions.')}
                      </h3>
                    </div>
                  )}
                </div>

                {/* MODE-SPECIFIC ACTIONS ONLY */}
                {isMyFoodChoice && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (slotObj.slotType === 'breakfast' || slotObj.slotType === 'lunch' || slotObj.slotType === 'dinner') {
                          setCompoundTarget({
                            slot: slotObj.slotType,
                            slotIndex: slotObj.slotIndex,
                            targetKcal: slotObj.targetKcal,
                          });
                        } else {
                          setPickerTarget({ slot: slotObj.slotType, slotIndex: slotObj.slotIndex });
                          setSwapFilterCat(slotObj.slotType);
                          setSwapQuery('');
                          setMyChoiceError(null);
                        }
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                      <span>
                        {slotObj.slotType === 'breakfast' || slotObj.slotType === 'lunch' || slotObj.slotType === 'dinner'
                          ? so
                            ? 'Dhis Saxanka (5 Qaybood)'
                            : 'Build Plate (5 Parts)'
                          : entry
                            ? so
                              ? 'Beddel Cuntada'
                              : 'Change Food'
                            : so
                              ? 'Dooro Cunto'
                              : 'Choose Food'}
                      </span>
                    </button>
                    {entry && (
                      <>
                        <button
                          type="button"
                          onClick={() => onToggleMealEaten(slotObj.slotType, entry, !eaten)}
                          className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                            eaten
                              ? 'bg-[#0F2438] text-white'
                              : 'border border-[#CBD5E1] bg-white hover:bg-[#F7F8F5] text-[#0F2438]'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                          <span>{so ? 'Waan cunay' : eaten ? 'Eaten' : 'Mark eaten'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleClearSlot(slotObj.slotIndex)}
                          aria-label={so ? 'Ka saar cuntada' : 'Clear meal slot'}
                          title={so ? 'Ka saar cuntada' : 'Clear meal slot'}
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#64748B] hover:text-[#DC2626] flex items-center justify-center transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* FitPlan-Calculated Locked Grams & Macros (BOTH modes lock prescribed grams!) */}
              {entry && (
                <>
                  <div className="rounded-xl bg-[#F7F8F5] border border-[#E8ECEA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F9D6E]">
                        <Lock className="w-3.5 h-3.5" />
                        <span>
                          {so
                            ? 'Qadarka FitPlan Xisaabiyey (Xiran)'
                            : 'FitPlan-Calculated Portion (Locked)'}
                        </span>
                      </div>
                      <div className="text-xl font-extrabold text-[#0F2438] font-mono-tabular mt-0.5">
                        {entry.totalGrams} g · {entry.kcalApprox} kcal
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-3 text-center font-mono-tabular">
                      <div>
                        <div className="text-[11px] text-[#64748B]">Protein</div>
                        <div className="text-sm font-bold text-[#0F2438]">{entry.pGrams}g</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#64748B]">Carbs</div>
                        <div className="text-sm font-bold text-[#0F2438]">{entry.cGrams}g</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#64748B]">Fat</div>
                        <div className="text-sm font-bold text-[#0F2438]">{entry.fGrams}g</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#64748B]">Fiber</div>
                        <div className="text-sm font-bold text-[#0F2438]">{entry.fiberGrams}g</div>
                      </div>
                    </div>
                  </div>

                  {/* Ingredient breakdown + honest quality label (never removed) */}
                  <div className="space-y-1.5 text-xs text-[#475569]">
                    {entry.breakdownLines.map((ln, idx) => (
                      <div key={idx}>· {ln}</div>
                    ))}
                    <div className="text-[11px] text-[#64748B] pt-1">
                      {so ? 'Tayada xogta:' : 'Data status:'}{' '}
                      {DATA_QUALITY_LABELS_SO[entry.dataQualityStatus]} · {entry.sourceSummary}
                    </div>
                  </div>

                  {/* AUTOMATIC MEAL PLAN ONLY: Strictly 3 Main Actions */}
                  {isAutomatic && (
                    <div className="pt-3 border-t border-[#E8ECEA] flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onToggleMealEaten(slotObj.slotType, entry, !eaten)}
                        className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                          eaten
                            ? 'bg-[#0F9D6E] text-white'
                            : 'bg-[#0F2438] hover:bg-[#19354F] text-white'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                        <span>{so ? 'Waan cunay' : eaten ? 'Eaten' : 'I ate this'}</span>
                      </button>

                      {(slotObj.slotType === 'breakfast' || slotObj.slotType === 'lunch' || slotObj.slotType === 'dinner') && (
                        <button
                          type="button"
                          onClick={() =>
                            setCompoundTarget({
                              slot: slotObj.slotType as CompoundMealSlot,
                              slotIndex: slotObj.slotIndex,
                              targetKcal: slotObj.targetKcal,
                            })
                          }
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                        >
                          <ArrowLeftRight className="w-4 h-4" />
                          <span>{so ? 'Dhis Saxanka (5 Qaybood)' : 'Build Plate'}</span>
                        </button>
                      )}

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
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#FFFBEB] hover:border-[#F59E0B] text-[#0F2438] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                      >
                        <Ban className="w-4 h-4 text-[#D97706]" />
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
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#FEF2F2] hover:border-[#FCA5A5] text-[#0F2438] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                      >
                        <ThumbsDown className="w-4 h-4 text-[#DC2626]" />
                        <span>{so ? 'Ma jecli cuntadan' : 'I dislike this meal'}</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </WellnessCard>
          );
        })}
      </div>

      {/* Change History (Preserves previous selections & reasons) */}
      {recentReplacements.length > 0 && (
        <WellnessCard className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0F2438]">
              {so ? 'Taariikhda Beddelka Cuntada' : 'Meal Replacement History'}
            </h3>
            {catalogState.planVersionNum && catalogState.planVersionNum > 1 && (
              <span className="text-xs text-[#64748B] font-mono-tabular">
                {so ? `Nooca qorshaha v${catalogState.planVersionNum}` : `Plan v${catalogState.planVersionNum}`}
              </span>
            )}
          </div>
          <div className="divide-y divide-[#E8ECEA] text-xs">
            {recentReplacements.slice(0, 6).map((r, idx) => (
              <div
                key={`${r.replacedAt}-${idx}`}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="text-[#0F2438] space-y-0.5">
                  <div>
                    <span className="text-[#64748B]">
                      {r.dateIso} · {SLOT_TITLES[r.slot].so}:
                    </span>{' '}
                    <span className="line-through text-[#94A3B8]">{r.previousTitle}</span> →{' '}
                    <strong>{r.newTitle}</strong>
                  </div>
                  {r.reason && (
                    <div className="text-[11px] text-[#64748B]">
                      {so ? 'Sababta:' : 'Reason:'} {r.reason}
                    </div>
                  )}
                </div>
                <div className="font-mono-tabular font-bold text-[#0F9D6E]">
                  {r.prescribedGrams} g · {r.kcalApprox} kcal
                </div>
              </div>
            ))}
          </div>
        </WellnessCard>
      )}

      {/* AUTOMATIC FEEDBACK MODAL ("Ma heli karo" / "Ma jecli cuntadan") — STRICTLY AUTOMATIC ONLY */}
      {isAutomatic && autoFeedbackTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F2438]/65 backdrop-blur-xs sm:p-4"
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
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8F0] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8ECEA] flex items-start justify-between gap-3 bg-[#0F2438] text-white">
              <div className="space-y-1">
                <div className="text-xs font-bold text-amber-300">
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
                      ? `Ma heli kartid ${autoFeedbackTarget.entry.title}? FitPlan ayaa kuu raadinaya cunto kale oo ku habboon.`
                      : `Cannot find ${autoFeedbackTarget.entry.title}? FitPlan will select a safe alternative for you.`
                    : so
                      ? `Ma jeclid ${autoFeedbackTarget.entry.title}? FitPlan ayaa kuu raadinaya cunto kale oo ku habboon.`
                      : `Do not enjoy ${autoFeedbackTarget.entry.title}? FitPlan will choose a better alternative for you.`}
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
                <div className="text-xs font-bold text-[#0F2438]">
                  {so ? 'Sababta (ikhtiyaari — waxay ka caawisaa FitPlan):' : 'Reason (optional — helps FitPlan personalize):'}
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
                            ? 'bg-[#0F2438] border-[#0F2438] text-white'
                            : 'bg-[#F7F8F5] border-[#CBD5E1] text-[#0F2438] hover:border-[#0F2438]'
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
                  placeholder={so ? 'Qor sabab kale (ikhtiyaari)...' : 'Add another reason (optional)...'}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#0F2438] outline-none focus:border-[#0F9D6E]"
                />
              </div>

              <div className="rounded-xl bg-[#F7F8F5] border border-[#E8ECEA] p-3 text-xs text-[#475569] space-y-1">
                <div>
                  ·{' '}
                  {so
                    ? 'FitPlan wuxuu si toos ah u ilaalinayaa xasaasiyadahaaga, u-adkaysi la’aantaada, iyo bartilmaameedkaaga nafaqada.'
                    : 'FitPlan automatically respects your allergies, intolerances, preferences, and nutrition targets.'}
                </div>
                <div>
                  ·{' '}
                  {so
                    ? 'Qadarka garaamka cusub FitPlan ayaa xisaabinaya — taariikhda beddelkana waa la kaydinayaa.'
                    : 'FitPlan calculates the new prescribed grams and preserves this change in your history.'}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAutoFeedbackTarget(null);
                    setAutoFeedbackError(null);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#0F2438] text-xs font-bold"
                >
                  {so ? 'Ka noqo' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleSubmitAutomaticFeedback}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{so ? 'FitPlan ha ii beddelo' : 'Let FitPlan replace it'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MY FOOD CHOICE PICKER MODAL — STRICTLY MY FOOD CHOICE ONLY (Customer picks name, FitPlan locks grams) */}
      {isMyFoodChoice && pickerTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F2438]/60 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={so ? 'Dooro Cunto' : 'Choose Food'}
        >
          <div className="w-full max-h-[90dvh] sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8F0] shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8ECEA] flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#0F9D6E]">
                  {so
                    ? `Doorashadayda — ${SLOT_TITLES[pickerTarget.slot].so}`
                    : `My Food Choice — ${SLOT_TITLES[pickerTarget.slot].en}`}
                </div>
                <h3 className="text-lg font-extrabold text-[#0F2438] mt-0.5">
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
                className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[#475569] hover:text-[#0F2438]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-[#E8ECEA] space-y-3 bg-[#F7F8F5]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={swapQuery}
                  onChange={(e) => setSwapQuery(e.target.value)}
                  placeholder={
                    so
                      ? 'Raadi: Bariis, Baasto, Canjeero, Kalluun, Digir...'
                      : 'Search: Rice, Pasta, Canjeero, Fish, Beans...'
                  }
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#0F2438] outline-none focus:border-[#0F9D6E]"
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
                        ? 'bg-[#0F2438] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#475569]'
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
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#FCA5A5] text-xs font-bold text-[#0F2438] hover:bg-[#ECFDF5] hover:border-[#0F9D6E]"
                          >
                            {alt.somaliName} ({alt.calculatedGrams}g)
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </SemanticBanner>
              )}

              <div className="divide-y divide-[#E8ECEA] rounded-xl border border-[#E2E8F0] overflow-hidden">
                {swapCandidates.slice(0, 50).map((item) => (
                  <button
                    key={`${item.kind}:${item.id}`}
                    type="button"
                    onClick={() => handleSelectMyFoodChoice(item.kind, item.id)}
                    className="w-full text-left px-4 py-3.5 bg-white hover:bg-[#F7F8F5] flex items-center justify-between gap-3 transition min-h-[58px]"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0F2438] truncate">{item.somaliName}</div>
                      <div className="text-xs text-[#64748B] truncate">
                        {item.englishName} · {DATA_QUALITY_LABELS_SO[item.dataQualityStatus]}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#0F9D6E] whitespace-nowrap shrink-0">
                      {so ? 'Dooro →' : 'Select →'}
                    </span>
                  </button>
                ))}
                {swapCandidates.length === 0 && (
                  <div className="p-6 text-center text-sm text-[#64748B]">
                    {so ? 'Cunto la mid ah raadintaada lama helin.' : 'No matching foods found.'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EXPLICIT CONFIRMATION MODAL FOR "Beddel habka cuntada" */}
      {pendingModeSwitch && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F2438]/70 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={so ? 'Xaqiiji Beddelka Habka Cuntada' : 'Confirm Meal Mode Switch'}
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8ECEA] flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#0F2438]">
                    {so ? 'Xaqiiji: Beddel habka cuntada' : 'Confirm: Change meal-planning mode'}
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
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
                className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[#475569]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs sm:text-sm text-[#334155]">
              <div className="rounded-xl bg-[#F7F8F5] border border-[#E8ECEA] p-4 space-y-2">
                <div className="font-bold text-[#0F2438] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0F9D6E]" />
                  <span>{so ? 'Maxaa dhacaya marka aad beddesho?' : 'What happens when you switch?'}</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#475569]">
                  {pendingModeSwitch === 'automatic_meal_plan' ? (
                    <li>
                      ·{' '}
                      {so
                        ? 'FitPlan ayaa kuu samaynaya waqtiyada cuntada ee soo socda iyadoo la raacayo xasaasiyadahaaga, u-adkaysi la’aantaada, iyo dookhyadaada kaydsan.'
                        : 'FitPlan will generate future meal slots using your saved allergies, intolerances, likes, dislikes, and unavailable foods.'}
                    </li>
                  ) : (
                    <li>
                      ·{' '}
                      {so
                        ? 'Waqtiyada mustaqbalka ee aan la dooran way bannaanaanayaan ("Cunto dooro.") ilaa aad adigu cunto doorato — FitPlan si qarsoon kuuma buuxinayo.'
                        : 'Unselected future meal slots will remain empty until you choose foods — FitPlan will never auto-fill them.'}
                    </li>
                  )}
                  <li>
                    ·{' '}
                    {so
                      ? 'Cuntooyinkii aad hore u cuntay (taariikhda & maanta wixii la dhammeeyey) lama tirtirayo mana la beddelayo.'
                      : 'Your past consumed meal records and any completed meals today will NOT be rewritten or deleted.'}
                  </li>
                  <li>
                    ·{' '}
                    {so
                      ? 'Xasaasiyadahaaga, dookhyadaada, iyo nooca qorshaha (plan version) si ammaan ah ayaa loo keydinayaa.'
                      : 'All saved food preferences remain intact and a new plan version is recorded.'}
                  </li>
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingModeSwitch(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#0F2438] text-xs font-bold"
                >
                  {so ? 'Ka noqo' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmModeSwitchNow}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F2438] hover:bg-[#19354F] text-white text-xs sm:text-sm font-extrabold"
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
              (compoundTarget.slot === 'lunch' ? 0.38 : compoundTarget.slot === 'breakfast' ? 0.31 : 0.31),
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
