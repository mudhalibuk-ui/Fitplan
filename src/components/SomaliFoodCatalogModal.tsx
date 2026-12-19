import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Heart,
  Minus,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALLERGEN_LABELS_SO,
  DATA_QUALITY_LABELS_SO,
  DOMAIN_RECIPES,
  EXPANDED_SOMALI_FOODS,
  FOOD_ADDON_IDS,
  FOOD_CATALOG_CATEGORIES,
  FOOD_STATE_LABELS_SO,
  INTOLERANCE_LABELS_SO,
  buildAutomaticMealPlan,
  buildSyncedMealPlanFromCatalog,
  calculateDailyFoodSelectionTotals,
  calculateFoodPortionNutrition,
  calculateRecipeNutritionFromGrams,
  distributeMealsByFrequency,
  evaluateFoodItemSafety,
  filterMealsForSafety,
  searchSomaliCatalog,
  toActiveMealPlanningMode,
  toLegacySelectionMode,
  type ActiveMealPlanningMode,
  type AllergenKey,
  type CatalogCategoryKey,
  type CatalogSearchResultItem,
  type DietarySafetyProfile,
  type EatingFrequency,
  type IntoleranceKey,
  type SelectedCatalogEntry,
  type SyncedCatalogPlanSnapshot,
} from '../lib/fitplanDomain';
import {
  replaceMyFoodChoiceSlotWithLockedGrams,
  type MealModePlanVersionRecord,
} from '../lib/fitplanSmartExperience';

export const FOOD_CATALOG_STORAGE_KEY = 'fitplan_food_catalog_v1';

export interface FoodCatalogInitialPayload {
  targetCalories?: number;
  proteinGrams?: number;
  carbsGrams?: number;
  fatGrams?: number;
  initialCategory?: CatalogCategoryKey;
  dinnerPreference?: 'light' | 'any';
  avoidText?: string;
  lockPrescribedGrams?: boolean;
}

export interface SavedFoodCatalogState {
  version: 1;
  updatedAt: string;
  selectionMode: 'automatic' | 'my_food_choice';
  activeMealPlanningMode?: ActiveMealPlanningMode;
  modeSelectedByCustomer?: boolean;
  planVersionNum?: number;
  modeVersionHistory?: MealModePlanVersionRecord[];
  customSelectedItems?: SelectedCatalogEntry[];
  frequency: EatingFrequency;
  dinnerPreference: 'light' | 'any';
  allergies: AllergenKey[];
  otherAllergyText: string;
  intolerances: IntoleranceKey[];
  likedIds: string[];
  dislikedIds: string[];
  unavailableIds: string[];
  selectedItems: SelectedCatalogEntry[];
  totals: {
    kcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    totalGrams: number;
    addedOilGrams: number;
  };
  resolvedPlanSnapshot?: SyncedCatalogPlanSnapshot;
}

interface SomaliFoodCatalogModalProps {
  payload?: FoodCatalogInitialPayload | null;
  onClose: () => void;
  onSave?: (saved: SavedFoodCatalogState) => void;
}

const ALL_ALLERGENS: AllergenKey[] = [
  'milk_dairy',
  'egg',
  'fish',
  'peanuts',
  'wheat_gluten',
  'sesame',
  'legumes',
];

const ALL_INTOLERANCES: IntoleranceKey[] = [
  'lactose',
  'gluten_sensitivity',
  'fructose',
  'spicy_foods',
  'caffeine',
  'beans_gas',
];

const FREQUENCIES: EatingFrequency[] = [2, 3, 4, 5, 6];

function loadSavedState(payload?: FoodCatalogInitialPayload | null): Partial<SavedFoodCatalogState> {
  try {
    const raw = localStorage.getItem(FOOD_CATALOG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<SavedFoodCatalogState>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {
      otherAllergyText: payload?.avoidText || '',
    };
  }
}

export function SomaliFoodCatalogModal({
  payload,
  onClose,
  onSave,
}: SomaliFoodCatalogModalProps) {
  const initialSaved = useMemo(() => loadSavedState(payload), [payload]);

  const targetKcal = Math.max(1200, Math.round(Number(payload?.targetCalories) || 2000));
  const lockPrescribedGrams = payload?.lockPrescribedGrams !== false;
  const targetProtein = Math.max(40, Math.round(Number(payload?.proteinGrams) || 120));
  const targetCarbs = Math.max(50, Math.round(Number(payload?.carbsGrams) || 220));
  const targetFat = Math.max(25, Math.round(Number(payload?.fatGrams) || 65));

  const selectionMode: 'automatic' | 'my_food_choice' = toLegacySelectionMode(
    initialSaved.activeMealPlanningMode || initialSaved.selectionMode,
  );
  const activeMealPlanningMode: ActiveMealPlanningMode = toActiveMealPlanningMode(selectionMode);
  const [frequency, setFrequency] = useState<EatingFrequency>(
    FREQUENCIES.includes(initialSaved.frequency as EatingFrequency)
      ? (initialSaved.frequency as EatingFrequency)
      : 3,
  );
  const [dinnerPreference, setDinnerPreference] = useState<'light' | 'any'>(
    initialSaved.dinnerPreference || payload?.dinnerPreference || 'light',
  );
  const [category, setCategory] = useState<CatalogCategoryKey>(
    payload?.initialCategory || 'breakfast',
  );
  const [dinnerWeightFilter, setDinnerWeightFilter] = useState<'all' | 'light' | 'heavy'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [contentKindFilter, setContentKindFilter] = useState<'all' | 'recipes' | 'foods'>('all');

  const [showSafetyPanel, setShowSafetyPanel] = useState(false);
  const [allergies, setAllergies] = useState<AllergenKey[]>(
    Array.isArray(initialSaved.allergies) ? initialSaved.allergies : [],
  );
  const [otherAllergyText, setOtherAllergyText] = useState<string>(
    initialSaved.otherAllergyText ?? payload?.avoidText ?? '',
  );
  const [intolerances, setIntolerances] = useState<IntoleranceKey[]>(
    Array.isArray(initialSaved.intolerances) ? initialSaved.intolerances : [],
  );

  const [likedIds, setLikedIds] = useState<string[]>(
    Array.isArray(initialSaved.likedIds) ? initialSaved.likedIds : [],
  );
  const [dislikedIds, setDislikedIds] = useState<string[]>(
    Array.isArray(initialSaved.dislikedIds) ? initialSaved.dislikedIds : [],
  );
  const [unavailableIds, setUnavailableIds] = useState<string[]>(
    Array.isArray(initialSaved.unavailableIds) ? initialSaved.unavailableIds : [],
  );

  const [selectedItems, setSelectedItems] = useState<SelectedCatalogEntry[]>(
    Array.isArray(initialSaved.selectedItems) ? initialSaved.selectedItems : [],
  );

  const [activeDetail, setActiveDetail] = useState<{ kind: 'recipe' | 'food'; id: string } | null>(
    null,
  );
  const [draftGrams, setDraftGrams] = useState<number>(100);
  const [draftIngOverrides, setDraftIngOverrides] = useState<Record<string, number>>({});
  const [draftAdditions, setDraftAdditions] = useState<Array<{ foodId: string; grams: number }>>([]);
  const [viewMode, setViewMode] = useState<'browse' | 'selected'>('browse');
  const [toastMsg, setToastMsg] = useState<string>('');

  const dietSafety: DietarySafetyProfile = useMemo(
    () => ({
      allergies,
      otherAllergyText,
      intolerances,
      selectionMode,
    }),
    [allergies, otherAllergyText, intolerances, selectionMode],
  );

  const mealDistribution = useMemo(
    () => distributeMealsByFrequency(targetKcal, frequency),
    [targetKcal, frequency],
  );

  const searchResults = useMemo(() => {
    const activeCat = searchQuery.trim().length > 0 && category !== 'all' ? category : category;
    return searchSomaliCatalog(searchQuery, {
      category: activeCat,
      dinnerWeight: category === 'dinner' ? dinnerWeightFilter : 'all',
      includeRecipes: contentKindFilter !== 'foods',
      includeFoods: contentKindFilter !== 'recipes',
    });
  }, [searchQuery, category, dinnerWeightFilter, contentKindFilter]);

  const dailyTotals = useMemo(
    () => calculateDailyFoodSelectionTotals(selectedItems),
    [selectedItems],
  );

  const autoPlanPreview = useMemo(() => {
    if (selectionMode !== 'automatic') return null;
    return buildAutomaticMealPlan({
      targetDailyKcal: targetKcal,
      frequency,
      dinnerPreference,
      dietSafety,
      likedIds,
      dislikedIds,
      unavailableIds,
    });
  }, [
    selectionMode,
    targetKcal,
    frequency,
    dinnerPreference,
    dietSafety,
    likedIds,
    dislikedIds,
    unavailableIds,
  ]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(''), 3000);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const showToast = (msg: string) => setToastMsg(msg);

  const toggleAllergen = (a: AllergenKey) => {
    setAllergies((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const toggleIntolerance = (i: IntoleranceKey) => {
    setIntolerances((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));
  };

  const setItemPreference = (id: string, pref: 'like' | 'dislike' | 'unavailable') => {
    if (pref === 'like') {
      const nextHas = likedIds.includes(id);
      setLikedIds((prev) => (nextHas ? prev.filter((x) => x !== id) : [...prev, id]));
      setDislikedIds((prev) => prev.filter((x) => x !== id));
      setUnavailableIds((prev) => prev.filter((x) => x !== id));
    } else if (pref === 'dislike') {
      const nextHas = dislikedIds.includes(id);
      setDislikedIds((prev) => (nextHas ? prev.filter((x) => x !== id) : [...prev, id]));
      setLikedIds((prev) => prev.filter((x) => x !== id));
      setUnavailableIds((prev) => prev.filter((x) => x !== id));
    } else {
      const nextHas = unavailableIds.includes(id);
      setUnavailableIds((prev) => (nextHas ? prev.filter((x) => x !== id) : [...prev, id]));
      setLikedIds((prev) => prev.filter((x) => x !== id));
      setDislikedIds((prev) => prev.filter((x) => x !== id));
    }
  };

  const getItemSafety = (item: CatalogSearchResultItem) => {
    if (item.kind === 'food') {
      const res = evaluateFoodItemSafety(item.id, dietSafety);
      return {
        allergyReason: res.blockedAllergy ? `Xasaasiyad: ${res.blockedAllergy}` : null,
        intolReason: res.warningSo,
      };
    }
    const res = filterMealsForSafety([item.id], { ...dietSafety, selectionMode: 'my_food_choice' });
    const excluded = res.excluded[0];
    const warn = res.warnings[0];
    return {
      allergyReason: excluded?.kind === 'allergy' ? excluded.reason : null,
      intolReason: warn ? warn.warning : null,
    };
  };

  const openDetail = (kind: 'recipe' | 'food', id: string) => {
    const existing = selectedItems.find((s) => s.kind === kind && s.id === id);
    setActiveDetail({ kind, id });
    if (kind === 'food') {
      setDraftGrams(
        existing?.grams ?? EXPANDED_SOMALI_FOODS[id]?.defaultPortionGrams ?? 100,
      );
      setDraftIngOverrides({});
      setDraftAdditions([]);
    } else {
      setDraftIngOverrides(existing?.ingredientOverrides ? { ...existing.ingredientOverrides } : {});
      setDraftAdditions(
        existing?.extraAdditions ? existing.extraAdditions.map((a) => ({ ...a })) : [],
      );
    }
  };

  const addOrUpdateSelection = (entry: SelectedCatalogEntry) => {
    setSelectedItems((prev) => {
      const idx = prev.findIndex((p) => p.key === entry.key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = entry;
        return next;
      }
      return [...prev, entry];
    });
    showToast('Cuntada waa lagu daray liiskaaga!');
  };

  const removeSelection = (key: string) => {
    setSelectedItems((prev) => prev.filter((p) => p.key !== key));
  };

  const quickToggleItem = (item: CatalogSearchResultItem) => {
    const key = `${item.kind}:${item.id}`;
    if (selectedItems.some((s) => s.key === key)) {
      removeSelection(key);
      showToast('Cuntada waa laga saaray.');
      return;
    }
    addOrUpdateSelection({
      key,
      kind: item.kind,
      id: item.id,
      slot: item.category,
      grams: item.kind === 'food' ? item.defaultGrams : undefined,
    });
  };

  const handleSave = () => {
    const effectiveSelectedItems = selectionMode === 'my_food_choice' ? selectedItems : [];
    let resolvedPlanSnapshot = buildSyncedMealPlanFromCatalog(
      {
        selectionMode,
        frequency,
        dinnerPreference,
        allergies,
        otherAllergyText: otherAllergyText.trim(),
        intolerances,
        likedIds,
        dislikedIds,
        unavailableIds,
        selectedItems: effectiveSelectedItems,
      },
      {
        targetCalories: targetKcal,
        proteinGrams: targetProtein,
        carbsGrams: targetCarbs,
        fatGrams: targetFat,
      },
    );

    // In My Food Choice mode, FitPlan calculates and locks prescribed grams for every chosen slot
    let syncedSelectedItems = effectiveSelectedItems;
    if (selectionMode === 'my_food_choice' && lockPrescribedGrams) {
      for (const ds of resolvedPlanSnapshot.daySlots) {
        const first = ds.items[0];
        if (!first) continue;
        const lockedRes = replaceMyFoodChoiceSlotWithLockedGrams({
          snapshot: resolvedPlanSnapshot,
          slot: ds.slotType,
          slotIndex: ds.slotIndex,
          itemIndex: 0,
          replacement: { kind: first.kind, id: first.id },
          dietSafety: {
            allergies,
            otherAllergyText: otherAllergyText.trim(),
            intolerances,
            selectionMode: 'my_food_choice',
          },
          dislikedIds,
          unavailableIds,
          existingSelectedItems: syncedSelectedItems,
        });
        if (lockedRes.ok) {
          resolvedPlanSnapshot = lockedRes.updatedSnapshot;
          syncedSelectedItems = lockedRes.updatedSelectedItems;
        }
      }
    }

    const effectiveTotals = resolvedPlanSnapshot.dailyTotals;
    const saved: SavedFoodCatalogState = {
      version: 1,
      updatedAt: new Date().toISOString(),
      selectionMode,
      activeMealPlanningMode,
      modeSelectedByCustomer: true,
      planVersionNum: Math.max(1, Number(initialSaved.planVersionNum) || 1),
      modeVersionHistory: Array.isArray(initialSaved.modeVersionHistory)
        ? initialSaved.modeVersionHistory
        : [],
      customSelectedItems:
        selectionMode === 'my_food_choice'
          ? syncedSelectedItems
          : Array.isArray(initialSaved.customSelectedItems)
            ? initialSaved.customSelectedItems
            : [],
      frequency,
      dinnerPreference,
      allergies,
      otherAllergyText: otherAllergyText.trim(),
      intolerances,
      likedIds,
      dislikedIds,
      unavailableIds,
      selectedItems: syncedSelectedItems,
      totals: effectiveTotals,
      resolvedPlanSnapshot,
    };
    try {
      localStorage.setItem(FOOD_CATALOG_STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // ignore storage quota errors
    }
    onSave?.(saved);
    showToast(
      `Doorashada cuntadaada waa la kaydiyay! (${selectionMode === 'automatic' ? 'Otomaatig' : 'Doorashadayda'} · ${frequency} waqti · ${effectiveTotals.kcal} kcal)`,
    );
  };

  const activeFoodCalc =
    activeDetail?.kind === 'food'
      ? calculateFoodPortionNutrition(activeDetail.id, draftGrams)
      : null;

  const activeRecipeCalc =
    activeDetail?.kind === 'recipe'
      ? calculateRecipeNutritionFromGrams(activeDetail.id, draftIngOverrides, draftAdditions)
      : null;

  const toggleDraftAddon = (foodId: string) => {
    setDraftAdditions((prev) => {
      const exists = prev.find((a) => a.foodId === foodId);
      if (exists) return prev.filter((a) => a.foodId !== foodId);
      const defG = EXPANDED_SOMALI_FOODS[foodId]?.defaultPortionGrams ?? 15;
      return [...prev, { foodId, grams: defG }];
    });
  };

  const updateDraftAddonGrams = (foodId: string, deltaOrAbs: number, isAbs = false) => {
    setDraftAdditions((prev) =>
      prev.map((a) => {
        if (a.foodId !== foodId) return a;
        const nextG = Math.max(0, isAbs ? deltaOrAbs : a.grams + deltaOrAbs);
        return { ...a, grams: Math.round(nextG * 10) / 10 };
      }),
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#060D15]/85 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Liiska Cuntooyinka Soomaaliga"
    >
      <div className="w-full h-[100dvh] sm:h-[90dvh] sm:max-w-5xl bg-[#0F1E2E] text-[#F8FAFC] sm:rounded-2xl border border-slate-700/80 flex flex-col overflow-hidden shadow-2xl">
        {/* Top Header */}
        <header className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-700/70 bg-[#132436]">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
              FitPlan Somalia · Nafaqada
            </div>
            <h2 className="text-base sm:text-lg font-extrabold truncate">
              Liiska Cuntooyinka &amp; Qorsheeyaha Garaamka
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Xir liiska cuntooyinka"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-700 bg-[#0F1E2E] flex items-center justify-center text-slate-300 hover:text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Controls Strip: Mode + Frequency + Safety toggle */}
        <div className="shrink-0 px-4 py-2.5 border-b border-slate-700/60 bg-[#112233] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Active Mode Banner (Strictly ONE active mode — switch only via confirmed "Beddel habka cuntada") */}
            <div className="min-w-0">
              {selectionMode === 'automatic' ? (
                <div className="flex items-center gap-2 text-xs">
                  <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span className="font-extrabold text-amber-300">FITPLAN AYAA CUNTADA DOORTAY</span>
                  <span className="text-slate-400 hidden sm:inline">
                    · Dookhyadaada &amp; xasaasiyadaha halkan ka maamul
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs">
                  <Check className="w-4 h-4 text-[#10B981] shrink-0" />
                  <span className="font-extrabold text-[#10B981]">ADIGA AYAA CUNTADA DOORTAY</span>
                  <span className="text-slate-400 hidden sm:inline">
                    · Dooro cuntada, FitPlan ayaa gram-ka xisaabiya
                  </span>
                </div>
              )}
            </div>

            {/* View Toggle (My Food Choice only) + Safety Button */}
            <div className="flex items-center gap-2">
              {selectionMode === 'my_food_choice' && (
                <button
                  type="button"
                  onClick={() => setViewMode((v) => (v === 'browse' ? 'selected' : 'browse'))}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold whitespace-nowrap transition tabular-nums ${
                    viewMode === 'selected'
                      ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                      : 'bg-[#0F1E2E] border-slate-700 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {viewMode === 'selected' ? '← Ku noqo Raadinta' : `Liiskayga (${selectedItems.length})`}
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowSafetyPanel((s) => !s)}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition ${
                  allergies.length > 0 || intolerances.length > 0
                    ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                    : 'bg-[#0F1E2E] border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Xasaasiyad</span>
                <span className="tabular-nums">
                  ({allergies.length + intolerances.length})
                </span>
                {showSafetyPanel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Collapsible Safety & Preferences Panel */}
          {showSafetyPanel && (
            <div className="p-3 rounded-xl bg-[#0F1E2E] border border-slate-700 space-y-3 text-xs">
              <div>
                <div className="font-extrabold text-red-300 mb-1.5">
                  Xasaasiyadda Cuntada (Allergies — Si adag ayaa looga reebayaa)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_ALLERGENS.map((a) => {
                    const active = allergies.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleAllergen(a)}
                        className={`min-h-[36px] px-2.5 rounded-lg border font-bold transition ${
                          active
                            ? 'bg-red-500/20 border-red-400 text-red-200'
                            : 'bg-[#152639] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {active ? '✕ ' : ''}{ALLERGEN_LABELS_SO[a]}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={otherAllergyText}
                  onChange={(e) => setOtherAllergyText(e.target.value)}
                  placeholder="Xasaasiyad kale (tusaale: basbaas, sisin, kalluun)..."
                  className="mt-2 w-full min-h-[40px] px-3 rounded-lg bg-[#152639] border border-slate-700 text-xs text-white placeholder:text-slate-400 outline-none focus:border-[#10B981]"
                />
              </div>

              <div className="pt-2 border-t border-slate-700/70">
                <div className="font-extrabold text-amber-300 mb-1.5">
                  Cuntooyinka Caloosha Dhiba (Intolerances — Digniin baa lagugu siinayaa)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_INTOLERANCES.map((i) => {
                    const active = intolerances.includes(i);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => toggleIntolerance(i)}
                        className={`min-h-[36px] px-2.5 rounded-lg border font-bold transition ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-[#152639] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {active ? '! ' : ''}{INTOLERANCE_LABELS_SO[i]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-700/70 text-[11px] text-slate-300 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                <span>Jeclahay: {likedIds.length}</span>
                <span>Ma Jecli: {dislikedIds.length}</span>
                <span>Ma Helo: {unavailableIds.length}</span>
              </div>
            </div>
          )}

          {/* Frequency Selector (2–6 eating occasions) */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400 font-semibold whitespace-nowrap">Waqtiyada maalintii:</span>
            <div className="flex items-center gap-1">
              {FREQUENCIES.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFrequency(f)}
                  className={`min-h-[34px] min-w-[36px] px-2 rounded-lg border font-extrabold tabular-nums transition ${
                    frequency === f
                      ? 'bg-[#10B981] border-[#10B981] text-[#0F1E2E]'
                      : 'bg-[#0F1E2E] border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-400 tabular-nums hidden md:inline">
              {mealDistribution.map((d) => `${d.labelSo}: ~${d.targetKcal} kcal`).join(' · ')}
            </span>
          </div>
        </div>

        {/* Main Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {toastMsg && (
            <div
              role="status"
              className="sticky top-0 z-10 px-3.5 py-2.5 rounded-xl bg-[#10B981] text-[#0F1E2E] text-xs font-extrabold flex items-center justify-between gap-2 shadow-lg"
            >
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                {toastMsg}
              </span>
              <button
                type="button"
                onClick={() => setToastMsg('')}
                className="p-1 rounded hover:bg-black/10"
                aria-label="Xir ogeysiiska"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Automatic Mode Preview Banner */}
          {selectionMode === 'automatic' && autoPlanPreview && viewMode === 'browse' && (
            <section className="rounded-xl border border-amber-400/40 bg-[#152639] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-amber-300 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" />
                    Qorshe Otomaatig Ah ({frequency} waqti)
                  </h3>
                  <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
                    Ilaaliya xasaasiyadaha ({autoPlanPreview.excludedCount} laga reebay) · Mudnaan siiya wixii aad jeceshahay · Wadar: ~{autoPlanPreview.totals.kcal} kcal
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDinnerPreference((p) => (p === 'light' ? 'any' : 'light'))}
                    className="min-h-[38px] px-2.5 rounded-lg border border-slate-600 bg-[#0F1E2E] text-[11px] font-bold text-slate-200"
                  >
                    Casho: {dinnerPreference === 'light' ? 'Fudud Kaliya' : 'Fudud / Culus'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {autoPlanPreview.slots.map((slot) => (
                  <div
                    key={slot.slotIndex}
                    className="rounded-lg bg-[#0F1E2E] border border-slate-700/80 p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
                      <span className="font-bold text-[#10B981]">{slot.labelSo}</span>
                      <span>~{slot.targetKcal} kcal</span>
                    </div>
                    {slot.recipe ? (
                      <>
                        <div className="font-bold text-slate-100 leading-snug">
                          {slot.recipe.somaliName}
                        </div>
                        {slot.nutrition && (
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {slot.nutrition.kcal} kcal · P {slot.nutrition.proteinG}g · C {slot.nutrition.carbsG}g · F {slot.nutrition.fatG}g
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-[11px] text-red-300">
                        {slot.unavailableReason || 'Cunto laguma helin.'}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {autoPlanPreview.notices.length > 0 && (
                <div className="text-[11px] text-amber-200 space-y-1">
                  {autoPlanPreview.notices.map((n, idx) => (
                    <div key={idx} className="flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{n}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* VIEW: Selected Items */}
          {viewMode === 'selected' ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold">
                  Cuntooyinka Aad Dooratay ({selectedItems.length})
                </h3>
                {selectedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedItems([])}
                    className="min-h-[36px] px-2.5 rounded-lg border border-red-400/40 text-red-300 text-xs font-bold hover:bg-red-500/10"
                  >
                    Tirtir Dhammaan
                  </button>
                )}
              </div>

              {selectedItems.length === 0 ? (
                <div className="rounded-xl border border-slate-700 bg-[#152639] p-6 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-200">
                    Wali cunto ma aadan dooran.
                  </p>
                  <p className="text-xs text-slate-400">
                    Ku noqo liiska si aad u raadiso cunto Soomaali ah ama u isticmaal mode-ka Otomaatiga.
                  </p>
                  <button
                    type="button"
                    onClick={() => setViewMode('browse')}
                    className="mt-2 min-h-[44px] px-4 rounded-xl bg-[#10B981] text-[#0F1E2E] font-extrabold text-xs"
                  >
                    Raadi Cuntooyin
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-700/70 rounded-xl border border-slate-700 bg-[#152639] overflow-hidden">
                  {selectedItems.map((entry) => {
                    const isFood = entry.kind === 'food';
                    const calc = isFood
                      ? calculateFoodPortionNutrition(
                          entry.id,
                          entry.grams ?? EXPANDED_SOMALI_FOODS[entry.id]?.defaultPortionGrams ?? 100,
                        )
                      : calculateRecipeNutritionFromGrams(
                          entry.id,
                          entry.ingredientOverrides,
                          entry.extraAdditions,
                        );
                    if (!calc) return null;
                    return (
                      <div
                        key={entry.key}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="text-[11px] text-[#10B981] font-bold uppercase tracking-wide">
                            {entry.slot} · {DATA_QUALITY_LABELS_SO[calc.dataQualityStatus]}
                          </div>
                          <div className="text-sm font-extrabold text-white">
                            {calc.somaliName}
                          </div>
                          <div className="text-xs text-slate-300 tabular-nums">
                            {calc.totalGrams}g · {calc.kcal} kcal · Borotiin {calc.proteinG}g · Carbs {calc.carbsG}g · Dufan {calc.fatG}g · Fiber {calc.fiberG}g
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openDetail(entry.kind, entry.id)}
                            className="min-h-[40px] px-3 rounded-lg border border-slate-600 bg-[#0F1E2E] text-xs font-bold text-slate-100 hover:border-[#10B981]"
                          >
                            {lockPrescribedGrams ? 'Faahfaahin' : 'Wax ka beddel (g)'}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeSelection(entry.key)}
                            aria-label="Ka saar"
                            className="min-h-[40px] min-w-[40px] rounded-lg border border-red-400/40 bg-red-500/10 flex items-center justify-center text-red-300 hover:bg-red-500/20"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : (
            /* VIEW: Browse Catalog */
            <>
              {/* Search & Filter Row */}
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Raadi Soomaali ama Ingiriis (tusaale: canjeero, qamadi, fuul, oats, liver, surbiyaan)..."
                    className="w-full min-h-[46px] pl-10 pr-10 rounded-xl bg-[#152639] border border-slate-700 focus:border-[#10B981] text-sm text-white placeholder:text-slate-400 outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Nadiifi raadinta"
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Category Tabs (single horizontal scroll row) */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {FOOD_CATALOG_CATEGORIES.map((cat) => {
                    const active = category === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setCategory(cat.key)}
                        className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-extrabold whitespace-nowrap shrink-0 transition ${
                          active
                            ? 'bg-[#10B981] border-[#10B981] text-[#0F1E2E]'
                            : 'bg-[#152639] border-slate-700 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        {cat.labelSo}
                      </button>
                    );
                  })}
                </div>

                {/* Sub-filters: Dinner Light/Heavy + Content Type */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    {category === 'dinner' && (
                      <>
                        {(['all', 'light', 'heavy'] as const).map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => setDinnerWeightFilter(w)}
                            className={`min-h-[34px] px-2.5 rounded-lg border font-bold transition ${
                              dinnerWeightFilter === w
                                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                : 'bg-[#152639] border-slate-700 text-slate-300'
                            }`}
                          >
                            {w === 'all' ? 'Casho Oo Dhan' : w === 'light' ? 'Fudud (Light)' : 'Culus (Heavy)'}
                          </button>
                        ))}
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1 text-[11px]">
                    {(['all', 'recipes', 'foods'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setContentKindFilter(k)}
                        className={`min-h-[32px] px-2.5 rounded-lg border font-bold transition ${
                          contentKindFilter === k
                            ? 'bg-slate-200 border-slate-200 text-[#0F1E2E]'
                            : 'bg-[#0F1E2E] border-slate-700 text-slate-300'
                        }`}
                      >
                        {k === 'all' ? 'Saxan & Hal Cunto' : k === 'recipes' ? 'Saxan (Recipes)' : 'Hal Cunto (Foods)'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Results Count */}
              <div className="text-[11px] text-slate-400 tabular-nums">
                {searchResults.length} natiijo ayaa la helay
                {searchQuery ? ` · Raadinta: "${searchQuery}"` : ''}
              </div>

              {/* Catalog Grid */}
              {searchResults.length === 0 ? (
                <div className="rounded-xl border border-slate-700 bg-[#152639] p-6 text-center space-y-2">
                  <div className="text-sm font-bold text-slate-100">
                    Cunto laguma helin "{searchQuery}".
                  </div>
                  <p className="text-xs text-slate-400">
                    Isku day magac kale oo Soomaali ama Ingiriis ah, ama u beddel qaybta "Dhammaan".
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategory('all');
                      setDinnerWeightFilter('all');
                    }}
                    className="mt-1 min-h-[40px] px-4 rounded-xl border border-slate-600 text-xs font-bold text-white"
                  >
                    Muuji Dhammaan Cuntooyinka
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {searchResults.map((item) => {
                    const key = `${item.kind}:${item.id}`;
                    const isSelected = selectedItems.some((s) => s.key === key);
                    const isLiked = likedIds.includes(item.id);
                    const isDisliked = dislikedIds.includes(item.id);
                    const isUnavailable = unavailableIds.includes(item.id);
                    const safety = getItemSafety(item);
                    const blockedByAllergy = Boolean(safety.allergyReason);

                    return (
                      <article
                        key={key}
                        className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                          blockedByAllergy
                            ? 'bg-[#1a1822] border-red-400/50'
                            : isSelected
                              ? 'bg-[#132f2c] border-[#10B981]'
                              : 'bg-[#152639] border-slate-700/80'
                        }`}
                      >
                        <div className="space-y-1.5">
                          {/* Quiet metadata line — zero pills */}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                            <span>
                              {item.kind === 'recipe' ? 'Saxan' : 'Hal cunto'}
                              {item.state ? ` · ${FOOD_STATE_LABELS_SO[item.state]}` : ''}
                              {item.dinnerWeight ? ` · ${item.dinnerWeight === 'light' ? 'Fudud' : 'Culus'}` : ''}
                              {` · ${DATA_QUALITY_LABELS_SO[item.dataQualityStatus]}`}
                            </span>
                            <span className="font-bold text-slate-200 tabular-nums">
                              {item.defaultGrams}g · {item.previewKcal} kcal
                            </span>
                          </div>

                          <h4 className="text-sm font-extrabold text-white leading-snug">
                            {item.somaliName}
                          </h4>
                          <p className="text-[11px] text-slate-400 leading-snug">
                            {item.englishName}
                            {item.unitHintSo ? ` · ${item.unitHintSo}` : ''}
                          </p>

                          <div className="text-[11px] text-slate-300 tabular-nums pt-0.5">
                            Borotiin {item.previewProteinG}g · Carbs {item.previewCarbsG}g · Dufan {item.previewFatG}g · Fiber {item.previewFiberG}g
                          </div>

                          {safety.allergyReason && (
                            <div className="flex items-start gap-1.5 text-[11px] font-bold text-red-300 pt-1">
                              <Ban className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{safety.allergyReason} — lama ogola in la doorto.</span>
                            </div>
                          )}

                          {!safety.allergyReason && safety.intolReason && (
                            <div className="flex items-start gap-1.5 text-[11px] font-semibold text-amber-300 pt-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{safety.intolReason}</span>
                            </div>
                          )}
                        </div>

                        {/* Actions row */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-700/60">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setItemPreference(item.id, 'like')}
                              aria-label="Jeclahay"
                              title="Jeclahay"
                              className={`min-h-[36px] min-w-[36px] rounded-lg border flex items-center justify-center transition ${
                                isLiked
                                  ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                                  : 'bg-[#0F1E2E] border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              <Heart className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setItemPreference(item.id, 'dislike')}
                              aria-label="Ma jecli"
                              title="Ma jecli"
                              className={`min-h-[36px] px-2 rounded-lg border text-[11px] font-bold transition ${
                                isDisliked
                                  ? 'bg-red-500/20 border-red-400 text-red-200'
                                  : 'bg-[#0F1E2E] border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              Ma jecli
                            </button>
                            <button
                              type="button"
                              onClick={() => setItemPreference(item.id, 'unavailable')}
                              aria-label="Ma helo"
                              title="Ma helo"
                              className={`min-h-[36px] px-2 rounded-lg border text-[11px] font-bold transition ${
                                isUnavailable
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                  : 'bg-[#0F1E2E] border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              Ma helo
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetail(item.kind, item.id)}
                              className="min-h-[38px] px-2.5 rounded-lg border border-slate-600 bg-[#0F1E2E] text-xs font-bold text-slate-100 hover:border-[#10B981]"
                            >
                              {lockPrescribedGrams ? 'Faahfaahin' : 'Garaam & Faahfaahin'}
                            </button>
                            {selectionMode === 'my_food_choice' && (
                              <button
                                type="button"
                                disabled={blockedByAllergy}
                                onClick={() => quickToggleItem(item)}
                                className={`min-h-[38px] px-3 rounded-lg text-xs font-extrabold transition ${
                                  blockedByAllergy
                                    ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                                    : isSelected
                                      ? 'bg-slate-200 text-[#0F1E2E]'
                                      : 'bg-[#10B981] text-[#0F1E2E] hover:bg-emerald-400'
                                }`}
                              >
                                {blockedByAllergy ? 'Xanniban' : isSelected ? '✓ Ka saar' : '+ Ku dar'}
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Sticky Totals & Save Bar */}
        <footer className="shrink-0 border-t border-slate-700/80 bg-[#132436] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {(() => {
            const useAutoPreviewTotals =
              selectionMode === 'automatic' && selectedItems.length === 0 && Boolean(autoPlanPreview);
            const footerTotals = useAutoPreviewTotals && autoPlanPreview
              ? autoPlanPreview.totals
              : dailyTotals;
            const footerDelta = footerTotals.kcal - targetKcal;
            return (
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-white tabular-nums">
                  {useAutoPreviewTotals ? 'Qorshaha Otomaatigga:' : 'Wadarta Maanta:'}{' '}
                  {footerTotals.kcal} / {targetKcal} kcal{' '}
                  <span
                    className={`text-[11px] font-bold ${
                      Math.abs(footerDelta) <= 150
                        ? 'text-[#10B981]'
                        : footerDelta > 150
                          ? 'text-amber-300'
                          : 'text-slate-300'
                    }`}
                  >
                    ({footerDelta > 0 ? `+${footerDelta}` : footerDelta} kcal)
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 tabular-nums">
                  P {footerTotals.proteinG}/{targetProtein}g · C {footerTotals.carbsG}/{targetCarbs}g · F {footerTotals.fatG}/{targetFat}g · Fiber {footerTotals.fiberG}g
                  {footerTotals.addedOilGrams > 0 ? ` · Saliid ${footerTotals.addedOilGrams}g` : ''}
                </div>
              </div>
            );
          })()}

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-600 bg-[#0F1E2E] text-xs font-bold text-slate-200 hover:text-white"
            >
              Xir
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[44px] px-5 rounded-xl bg-[#10B981] hover:bg-emerald-400 text-[#0F1E2E] text-xs sm:text-sm font-extrabold transition"
            >
              {selectionMode === 'automatic' && selectedItems.length === 0
                ? `Kaydi Qorshaha Otomaatigga (${autoPlanPreview ? autoPlanPreview.slots.length : frequency})`
                : `Kaydi Doorashada (${selectedItems.length})`}
            </button>
          </div>
        </footer>
      </div>

      {/* Portion & Recipe Ingredient Editor Drawer */}
      {activeDetail && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/75 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cabbirka garaamka iyo maaddooyinka"
        >
          <div className="w-full max-h-[92dvh] sm:max-w-2xl bg-[#152639] text-[#F8FAFC] rounded-t-2xl sm:rounded-2xl border border-slate-600 flex flex-col overflow-hidden shadow-2xl">
            <div className="shrink-0 px-4 py-3 border-b border-slate-700 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#10B981]">
                  {activeDetail.kind === 'recipe' ? 'Faahfaahinta Saxanka & Garaamka' : 'Cabbirka Garaamka'}
                </div>
                <h3 className="text-base font-extrabold leading-snug">
                  {activeDetail.kind === 'recipe'
                    ? activeRecipeCalc?.somaliName
                    : activeFoodCalc?.somaliName}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {activeDetail.kind === 'recipe'
                    ? activeRecipeCalc?.englishName
                    : activeFoodCalc?.englishName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDetail(null)}
                aria-label="Xir faahfaahinta"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-600 bg-[#0F1E2E] flex items-center justify-center text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeDetail.kind === 'food' && activeFoodCalc && (
                <>
                  <div className="p-3.5 rounded-xl bg-[#0F1E2E] border border-slate-700 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="food-grams-inp" className="text-xs font-extrabold text-slate-200">
                        {lockPrescribedGrams ? 'Qadarka Qorshaha FitPlan (Xiran)' : 'Miisaanka (garaam / ml)'}
                      </label>
                      <span className="text-[11px] text-slate-400">
                        {FOOD_STATE_LABELS_SO[activeFoodCalc.state]} · {DATA_QUALITY_LABELS_SO[activeFoodCalc.dataQualityStatus]}
                      </span>
                    </div>
                    {lockPrescribedGrams ? (
                      <div className="rounded-xl bg-[#152639] border border-emerald-500/35 px-4 py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-lg font-extrabold tabular-nums text-white">{draftGrams} g</div>
                          <p className="text-[11px] text-slate-300 mt-0.5">
                            FitPlan ayaa xisaabiya qadarka qorshaha — gacan ahaan lagama beddeli karo.
                          </p>
                        </div>
                        <span className="text-[11px] font-bold text-[#10B981] whitespace-nowrap">FitPlan Locked</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDraftGrams((g) => Math.max(0, g - 10))}
                            aria-label="Dhim 10g"
                            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-600 bg-[#152639] flex items-center justify-center text-white"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            id="food-grams-inp"
                            type="number"
                            min={0}
                            max={2000}
                            value={draftGrams}
                            onChange={(e) => setDraftGrams(Math.max(0, Number(e.target.value) || 0))}
                            className="flex-1 min-h-[44px] text-center rounded-xl bg-[#152639] border border-slate-600 text-base font-extrabold tabular-nums text-white outline-none focus:border-[#10B981]"
                          />
                          <button
                            type="button"
                            onClick={() => setDraftGrams((g) => g + 10)}
                            aria-label="Kordhi 10g"
                            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-600 bg-[#152639] flex items-center justify-center text-white"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[4, 7, 15, 50, 100, 150, 200, 250].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setDraftGrams(preset)}
                              className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-bold tabular-nums ${
                                draftGrams === preset
                                  ? 'bg-[#10B981] border-[#10B981] text-[#0F1E2E]'
                                  : 'bg-[#152639] border-slate-700 text-slate-300'
                              }`}
                            >
                              {preset}g
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center tabular-nums">
                    {[
                      { label: 'Tamarta', val: `${activeFoodCalc.kcal} kcal` },
                      { label: 'Borotiin', val: `${activeFoodCalc.proteinG}g` },
                      { label: 'Carbs', val: `${activeFoodCalc.carbsG}g` },
                      { label: 'Dufan', val: `${activeFoodCalc.fatG}g` },
                      { label: 'Fiber', val: `${activeFoodCalc.fiberG}g` },
                    ].map((cell) => (
                      <div key={cell.label} className="rounded-xl bg-[#0F1E2E] border border-slate-700 p-2.5">
                        <div className="text-[11px] text-slate-400">{cell.label}</div>
                        <div className="text-sm font-extrabold text-white mt-0.5">{cell.val}</div>
                      </div>
                    ))}
                  </div>

                  <div className="text-[11px] text-slate-400 space-y-1">
                    <div>Xigasho: {activeFoodCalc.sourceRefId}</div>
                    <div>Fiiro gaar ah: {activeFoodCalc.uncertaintyNote}</div>
                  </div>
                </>
              )}

              {activeDetail.kind === 'recipe' && activeRecipeCalc && (
                <>
                  {activeRecipeCalc.starterNote && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 text-xs text-amber-200 leading-relaxed">
                      {activeRecipeCalc.starterNote}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center tabular-nums">
                    {[
                      { label: 'Wadar', val: `${activeRecipeCalc.kcal} kcal` },
                      { label: 'Borotiin', val: `${activeRecipeCalc.proteinG}g` },
                      { label: 'Carbs', val: `${activeRecipeCalc.carbsG}g` },
                      { label: 'Dufan', val: `${activeRecipeCalc.fatG}g` },
                      { label: 'Fiber', val: `${activeRecipeCalc.fiberG}g` },
                    ].map((cell) => (
                      <div key={cell.label} className="rounded-xl bg-[#0F1E2E] border border-slate-700 p-2.5">
                        <div className="text-[11px] text-slate-400">{cell.label}</div>
                        <div className="text-sm font-extrabold text-white mt-0.5">{cell.val}</div>
                      </div>
                    ))}
                  </div>

                  {/* Ingredients table */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-slate-200">
                        {lockPrescribedGrams
                          ? 'Maaddooyinka Saxanka (Qadarka FitPlan — Xiran)'
                          : 'Maaddooyinka Saxanka (Wax ka beddel garaamka)'}
                      </div>
                      {lockPrescribedGrams && (
                        <span className="text-[11px] font-bold text-[#10B981]">FitPlan Controls Grams</span>
                      )}
                    </div>
                    <div className="divide-y divide-slate-700/70 rounded-xl border border-slate-700 bg-[#0F1E2E] overflow-hidden">
                      {DOMAIN_RECIPES[activeDetail.id]?.ingredients.map((ing) => {
                        const f = EXPANDED_SOMALI_FOODS[ing.foodId];
                        if (!f) return null;
                        const currentG =
                          draftIngOverrides[ing.foodId] !== undefined
                            ? draftIngOverrides[ing.foodId]
                            : ing.grams;
                        const lineCalc = calculateFoodPortionNutrition(ing.foodId, currentG);
                        const step = ing.isOil ? 1 : 10;
                        return (
                          <div key={ing.foodId} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white">{f.somaliName}</div>
                              <div className="text-[11px] text-slate-400 tabular-nums">
                                {FOOD_STATE_LABELS_SO[f.state]} · {lineCalc?.kcal ?? 0} kcal · P {lineCalc?.proteinG ?? 0}g · C {lineCalc?.carbsG ?? 0}g · F {lineCalc?.fatG ?? 0}g
                              </div>
                            </div>
                            {lockPrescribedGrams ? (
                              <div className="text-xs font-extrabold tabular-nums text-emerald-300 shrink-0">
                                {currentG} g
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftIngOverrides((prev) => ({
                                      ...prev,
                                      [ing.foodId]: Math.max(0, Math.round((currentG - step) * 10) / 10),
                                    }))
                                  }
                                  aria-label={`Dhim ${f.somaliName}`}
                                  className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-600 bg-[#152639] flex items-center justify-center text-white"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  max={1000}
                                  value={currentG}
                                  onChange={(e) =>
                                    setDraftIngOverrides((prev) => ({
                                      ...prev,
                                      [ing.foodId]: Math.max(0, Number(e.target.value) || 0),
                                    }))
                                  }
                                  className="w-16 min-h-[38px] text-center rounded-lg bg-[#152639] border border-slate-600 text-xs font-extrabold tabular-nums text-white"
                                />
                                <span className="text-[11px] text-slate-400 w-3">g</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftIngOverrides((prev) => ({
                                      ...prev,
                                      [ing.foodId]: Math.round((currentG + step) * 10) / 10,
                                    }))
                                  }
                                  aria-label={`Kordhi ${f.somaliName}`}
                                  className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-600 bg-[#152639] flex items-center justify-center text-white"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Flexible Additions (hidden when FitPlan locks prescribed grams) */}
                  {!lockPrescribedGrams && (
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-slate-200">
                      Ku-daris Ikhtiyaari ah (Caano, Sonkor, Malab, Ukun, Rooti, Saliid, Liin, Basbaas)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {FOOD_ADDON_IDS.map((addId) => {
                        const addFood = EXPANDED_SOMALI_FOODS[addId];
                        if (!addFood) return null;
                        const active = draftAdditions.some((a) => a.foodId === addId);
                        return (
                          <button
                            key={addId}
                            type="button"
                            onClick={() => toggleDraftAddon(addId)}
                            className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold transition ${
                              active
                                ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                                : 'bg-[#0F1E2E] border-slate-700 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            {active ? '✓ ' : '+ '}
                            {addFood.somaliName.split('(')[0].trim()}
                          </button>
                        );
                      })}
                    </div>

                    {draftAdditions.length > 0 && (
                      <div className="divide-y divide-slate-700/70 rounded-xl border border-[#10B981]/40 bg-[#0F1E2E] overflow-hidden mt-2">
                        {draftAdditions.map((add) => {
                          const addFood = EXPANDED_SOMALI_FOODS[add.foodId];
                          if (!addFood) return null;
                          const addCalc = calculateFoodPortionNutrition(add.foodId, add.grams);
                          const step = add.grams < 20 ? 1 : 10;
                          return (
                            <div key={add.foodId} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <div className="font-bold text-white truncate">{addFood.somaliName}</div>
                                <div className="text-[11px] text-slate-400 tabular-nums">
                                  +{addCalc?.kcal ?? 0} kcal
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => updateDraftAddonGrams(add.foodId, -step)}
                                  className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-600 bg-[#152639] flex items-center justify-center"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  value={add.grams}
                                  onChange={(e) => updateDraftAddonGrams(add.foodId, Number(e.target.value) || 0, true)}
                                  className="w-14 min-h-[34px] text-center rounded-lg bg-[#152639] border border-slate-600 text-xs font-bold tabular-nums text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => updateDraftAddonGrams(add.foodId, step)}
                                  className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-600 bg-[#152639] flex items-center justify-center"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  )}

                  <div className="text-[11px] text-slate-400 space-y-1">
                    <div>Habka karinta: {activeRecipeCalc.cookingMethod}</div>
                    <div>Saliidda: {activeRecipeCalc.oilNote}</div>
                    <div>
                      Tayada xogta: {DATA_QUALITY_LABELS_SO[activeRecipeCalc.dataQualityStatus]} · Miisaanka karsan ee gudaha weli lama cabbirin (cookedWeightMeasured: false).
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="shrink-0 p-3.5 border-t border-slate-700 bg-[#112233] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveDetail(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-600 bg-[#0F1E2E] text-xs font-bold text-slate-200"
              >
                {selectionMode === 'automatic' ? 'Xir' : 'Ka noqo'}
              </button>
              {selectionMode === 'my_food_choice' && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeDetail.kind === 'food') {
                      const food = EXPANDED_SOMALI_FOODS[activeDetail.id];
                      if (!food) return;
                      addOrUpdateSelection({
                        key: `food:${food.id}`,
                        kind: 'food',
                        id: food.id,
                        slot: food.mealSlots[0] || 'side',
                        grams: lockPrescribedGrams ? undefined : draftGrams,
                      });
                    } else {
                      const rec = DOMAIN_RECIPES[activeDetail.id];
                      if (!rec) return;
                      addOrUpdateSelection({
                        key: `recipe:${rec.id}`,
                        kind: 'recipe',
                        id: rec.id,
                        slot: rec.slot,
                        ingredientOverrides: lockPrescribedGrams ? undefined : draftIngOverrides,
                        extraAdditions: lockPrescribedGrams ? undefined : draftAdditions.filter((a) => a.grams > 0),
                      });
                    }
                    setActiveDetail(null);
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-[#10B981] hover:bg-emerald-400 text-[#0F1E2E] text-xs font-extrabold"
                >
                  Ku dar / Cusboonaysii Liiskayga
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default SomaliFoodCatalogModal;
