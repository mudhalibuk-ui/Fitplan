import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  FileDown,
  Lock,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  DATA_QUALITY_LABELS_SO,
  searchSomaliCatalog,
  type CatalogCategoryKey,
  type EatingFrequency,
  type SyncedCatalogPlanSnapshot,
} from '../../lib/fitplanDomain';
import {
  replaceMealFoodWithLockedGrams,
  resolveSectionHeroImage,
  type MealReplacementRecord,
  type ReplaceMealFoodFailure,
  type ReplaceMealFoodSuccess,
  type ReplaceableMealSlot,
} from '../../lib/fitplanSmartExperience';
import type { SavedFoodCatalogState } from '../SomaliFoodCatalogModal';
import type { AppLanguage } from '../../lib/customerStore';
import { SemanticBanner, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';

interface SmartMealPlanViewProps {
  lang: AppLanguage;
  todayDateIso: string;
  catalogState: SavedFoodCatalogState;
  snapshot: SyncedCatalogPlanSnapshot;
  recentReplacements: MealReplacementRecord[];
  initialSwapSlot?: ReplaceableMealSlot | null;
  onClearInitialSwapSlot: () => void;
  onApplyMealReplacement: (result: ReplaceMealFoodSuccess) => void;
  onSwitchMode: (mode: 'automatic' | 'my_food_choice') => void;
  onChangeFrequency: (freq: EatingFrequency) => void;
  onOpenFullCatalogPrefs: () => void;
  onExportPdf: () => void;
  onOpenClassicBook: () => void;
}

const SLOT_TITLES: Record<ReplaceableMealSlot, { so: string; en: string }> = {
  breakfast: { so: 'Quraac', en: 'Breakfast' },
  lunch: { so: 'Qado', en: 'Lunch' },
  dinner: { so: 'Casho', en: 'Dinner' },
  snack: { so: 'Snack', en: 'Snack' },
};

export function SmartMealPlanView({
  lang,
  todayDateIso,
  catalogState,
  snapshot,
  recentReplacements,
  initialSwapSlot,
  onClearInitialSwapSlot,
  onApplyMealReplacement,
  onSwitchMode,
  onChangeFrequency,
  onOpenFullCatalogPrefs,
  onExportPdf,
  onOpenClassicBook,
}: SmartMealPlanViewProps) {
  const so = lang === 'so';
  const [swapSlot, setSwapSlot] = useState<ReplaceableMealSlot | null>(initialSwapSlot || null);
  const [swapQuery, setSwapQuery] = useState('');
  const [swapFilterCat, setSwapFilterCat] = useState<CatalogCategoryKey>('all');
  const [lastSuccess, setLastSuccess] = useState<ReplaceMealFoodSuccess | null>(null);
  const [lastError, setLastError] = useState<ReplaceMealFoodFailure | null>(null);

  React.useEffect(() => {
    if (initialSwapSlot) {
      setSwapSlot(initialSwapSlot);
      setSwapFilterCat(initialSwapSlot === 'snack' ? 'snack' : initialSwapSlot);
      setSwapQuery('');
      setLastError(null);
      onClearInitialSwapSlot();
    }
  }, [initialSwapSlot, onClearInitialSwapSlot]);

  const swapCandidates = useMemo(() => {
    if (!swapSlot) return [];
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
  }, [swapSlot, swapQuery, swapFilterCat]);

  const handleSelectReplacement = (kind: 'recipe' | 'food', id: string) => {
    if (!swapSlot) return;
    const res = replaceMealFoodWithLockedGrams({
      snapshot,
      slot: swapSlot,
      itemIndex: 0,
      replacement: { kind, id },
      dietSafety: {
        allergies: catalogState.allergies || [],
        intolerances: catalogState.intolerances || [],
        selectionMode: snapshot.selectionMode,
      },
      dislikedIds: catalogState.dislikedIds || [],
      unavailableIds: catalogState.unavailableIds || [],
      dateIso: todayDateIso,
    });

    if (res.ok) {
      onApplyMealReplacement(res);
      setLastSuccess(res);
      setLastError(null);
      setSwapSlot(null);
      setSwapQuery('');
    } else {
      setLastError(res);
    }
  };

  const openSwapModal = (slot: ReplaceableMealSlot) => {
    setSwapSlot(slot);
    setSwapFilterCat(slot);
    setSwapQuery('');
    setLastError(null);
  };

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
          snapshot.selectionMode === 'automatic'
            ? so
              ? `Otomaatig · ${snapshot.frequency} waqti/maalin`
              : `Automatic · ${snapshot.frequency} meals/day`
            : so
              ? `Doorashadayda · ${snapshot.frequency} waqti/maalin`
              : `My Food Choice · ${snapshot.frequency} meals/day`
        }
        title={so ? 'Qorshaha Cuntada Smart' : 'Smart Meal Plan'}
        subtitle={
          so
            ? 'Waad beddeli kartaa magaca cuntada (tusaale: Baasto → Bariis), laakiin FitPlan ayaa xisaabiya oo xira garaamka saxda ah.'
            : 'Swap any meal name (e.g. Pasta → Rice) while FitPlan automatically calculates and locks your exact grams.'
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
              <span>{so ? 'Xasaasiyadaha' : 'Allergies'}</span>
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

      {/* Mode Switcher (strict separation) + Meal Frequency (2–6) */}
      <WellnessCard className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#0F2438]">
              {so ? 'Habka Qorshaha (Laba Nidaam oo Kala Madax-bannaan)' : 'Meal Planning Mode (Strictly Separate)'}
            </div>
            <div className="inline-flex p-1 rounded-xl bg-[#F1F5F3] border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => onSwitchMode('automatic')}
                className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap ${
                  snapshot.selectionMode === 'automatic'
                    ? 'bg-[#0F2438] text-white'
                    : 'text-[#475569] hover:text-[#0F2438]'
                }`}
              >
                {so ? 'Otomaatig (FitPlan)' : 'Automatic Meal Plan'}
              </button>
              <button
                type="button"
                onClick={() => onSwitchMode('my_food_choice')}
                className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap ${
                  snapshot.selectionMode === 'my_food_choice'
                    ? 'bg-[#0F9D6E] text-white'
                    : 'text-[#475569] hover:text-[#0F2438]'
                }`}
              >
                {so ? 'Doorashadayda' : 'My Food Choice'}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#0F2438]">
              {so ? 'Waqtiyada Cuntada Maalintii (2–6)' : 'Daily Eating Occasions (2–6)'}
            </div>
            <div className="flex items-center gap-1.5">
              {([2, 3, 4, 5, 6] as EatingFrequency[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onChangeFrequency(f)}
                  className={`min-h-[40px] min-w-[40px] rounded-xl border text-xs font-bold font-mono-tabular transition ${
                    snapshot.frequency === f
                      ? 'bg-[#0F2438] border-[#0F2438] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#0F2438] hover:bg-[#F7F8F5]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Daily nutrition totals strip */}
        <div className="pt-4 border-t border-[#E8ECEA] flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="font-mono-tabular text-[#0F2438]">
            <strong>{so ? 'Wadarta Qorshaha:' : 'Plan Total:'}</strong>{' '}
            {Math.round(snapshot.dailyTotals.kcal)} / {snapshot.goalSummary.targetCalories} kcal ·{' '}
            P {snapshot.dailyTotals.proteinG}g · C {snapshot.dailyTotals.carbsG}g · F {snapshot.dailyTotals.fatG}g · Fiber {snapshot.dailyTotals.fiberG}g
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F9D6E]">
            <Lock className="w-3.5 h-3.5" />
            <span>{so ? 'Qadarka garaamka FitPlan ayaa xakameeya' : 'Prescribed grams locked by FitPlan'}</span>
          </div>
        </div>
      </WellnessCard>

      {/* Replacement confirmation banner */}
      {lastSuccess && (
        <SemanticBanner
          tone="green"
          title={so ? lastSuccess.confirmationSo : lastSuccess.confirmationEn}
          body={
            so
              ? `${lastSuccess.replacedEntry.title}: ${lastSuccess.replacedEntry.totalGrams} g · ${lastSuccess.replacedEntry.kcalApprox} kcal (${lastSuccess.replacedEntry.pGrams}g P · ${lastSuccess.replacedEntry.cGrams}g C · ${lastSuccess.replacedEntry.fGrams}g F). Waxaa lala mideeyey Maanta, Buugga, iyo PDF-ka.`
              : `${lastSuccess.replacedEntry.title}: ${lastSuccess.replacedEntry.totalGrams} g · ${lastSuccess.replacedEntry.kcalApprox} kcal (${lastSuccess.replacedEntry.pGrams}g P · ${lastSuccess.replacedEntry.cGrams}g C · ${lastSuccess.replacedEntry.fGrams}g F). Synced across Today, Book, and offline PDF.`
          }
        />
      )}

      {/* Meal Slot Cards (exact 2–6 eating occasions) */}
      <div className="space-y-4">
        {snapshot.daySlots.map((slotObj) => {
          const entry = slotObj.items[0] || null;
          return (
            <WellnessCard key={slotObj.slotIndex} className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-semibold text-[#64748B]">
                    {slotObj.labelSo} · {slotObj.timeRange} ·{' '}
                    <span className="font-mono-tabular">
                      {so ? 'Qoondeynta:' : 'Allocation:'} ~{slotObj.targetKcal} kcal
                    </span>
                  </div>
                  {entry ? (
                    <>
                      <h2 className="text-lg font-extrabold text-[#0F2438]">{entry.title}</h2>
                      {entry.englishName && (
                        <div className="text-xs text-[#64748B]">{entry.englishName}</div>
                      )}
                    </>
                  ) : (
                    <div className="space-y-1 pt-1">
                      <h2 className="text-base font-bold text-[#64748B]">
                        {so ? 'Waqtigan cunto laguma dooran' : 'No food chosen for this slot'}
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        {slotObj.emptyReason ||
                          (so
                            ? 'Doorashadayda (My Food Choice) waxay u dhaafaysaa waqtigan mid bannaan si daacad ah — lama beddelo si qarsoon.'
                            : 'My Food Choice keeps unselected slots honestly empty — never silently substituted.')}
                      </p>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openSwapModal(slotObj.slotType)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F2438] hover:bg-[#19354F] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition whitespace-nowrap shrink-0"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>
                    {entry
                      ? so ? 'Beddel Cuntada' : 'Change Food'
                      : so ? 'Dooro Cunto' : 'Choose Food'}
                  </span>
                </button>
              </div>

              {entry && (
                <>
                  {/* Locked FitPlan Prescribed Portion & Macros */}
                  <div className="rounded-xl bg-[#F7F8F5] border border-[#E8ECEA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F9D6E]">
                        <Lock className="w-3.5 h-3.5" />
                        <span>{so ? 'Qadarka Qorshaha FitPlan (Xiran)' : 'FitPlan Prescribed Portion (Locked)'}</span>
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

                  {/* Ingredient breakdown + honest quality label */}
                  <div className="space-y-1.5 text-xs text-[#475569]">
                    {entry.breakdownLines.map((ln, idx) => (
                      <div key={idx}>· {ln}</div>
                    ))}
                    <div className="text-[11px] text-[#64748B] pt-1">
                      {so ? 'Tayada xogta:' : 'Data status:'} {DATA_QUALITY_LABELS_SO[entry.dataQualityStatus]} · {entry.sourceSummary}
                    </div>
                  </div>
                </>
              )}
            </WellnessCard>
          );
        })}
      </div>

      {/* Recent Replacements History */}
      {recentReplacements.length > 0 && (
        <WellnessCard className="space-y-3">
          <h3 className="text-sm font-bold text-[#0F2438]">
            {so ? 'Beddelaadyadii Ugu Dambeeyey' : 'Recent Food Replacements'}
          </h3>
          <div className="divide-y divide-[#E8ECEA] text-xs">
            {recentReplacements.slice(0, 5).map((r, idx) => (
              <div key={`${r.replacedAt}-${idx}`} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[#0F2438]">
                  <span className="text-[#64748B]">{r.dateIso} · {SLOT_TITLES[r.slot].so}:</span>{' '}
                  <span className="line-through text-[#94A3B8]">{r.previousTitle}</span> →{' '}
                  <strong>{r.newTitle}</strong>
                </div>
                <div className="font-mono-tabular font-bold text-[#0F9D6E]">
                  {r.prescribedGrams} g · {r.kcalApprox} kcal
                </div>
              </div>
            ))}
          </div>
        </WellnessCard>
      )}

      {/* Smart Food Replacement Modal (Customer picks ONLY food name; FitPlan locks grams) */}
      {swapSlot && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F2438]/60 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={so ? 'Beddel Cuntada' : 'Swap Food'}
        >
          <div className="w-full max-h-[90dvh] sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8F0] shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8ECEA] flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#0F9D6E]">
                  {so ? `Beddel Cuntada — ${SLOT_TITLES[swapSlot].so}` : `Replace Food — ${SLOT_TITLES[swapSlot].en}`}
                </div>
                <h3 className="text-lg font-extrabold text-[#0F2438] mt-0.5">
                  {so ? 'Dooro Cuntada Cusub (FitPlan ayaa xisaabiya garaamka)' : 'Pick Your New Food (FitPlan Calculates Grams)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSwapSlot(null);
                  setLastError(null);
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
                  placeholder={so ? 'Raadi: Bariis, Baasto, Canjeero, Kalluun, Digir...' : 'Search: Rice, Pasta, Canjeero, Fish, Beans...'}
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
              {lastError && (
                <SemanticBanner
                  tone="red"
                  title={so ? 'Cuntadan lama dooran karo' : 'This food cannot be selected'}
                  body={so ? lastError.messageSo : lastError.messageEn}
                >
                  {lastError.alternatives.length > 0 && (
                    <div className="pt-2 space-y-2">
                      <div className="text-xs font-bold text-[#991B1B]">
                        {so ? 'Beddelo ammaan ah oo FitPlan kuu soo jeediyey:' : 'Safe alternatives recommended by FitPlan:'}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {lastError.alternatives.map((alt) => (
                          <button
                            key={`${alt.kind}:${alt.id}`}
                            type="button"
                            onClick={() => handleSelectReplacement(alt.kind, alt.id)}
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
                {swapCandidates.slice(0, 40).map((item) => (
                  <button
                    key={`${item.kind}:${item.id}`}
                    type="button"
                    onClick={() => handleSelectReplacement(item.kind, item.id)}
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
    </div>
  );
}
