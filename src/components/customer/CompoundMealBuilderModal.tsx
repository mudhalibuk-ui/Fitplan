import React, { useMemo, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import {
  getClinicalFoodHealthAdvisory,
  getClinicalMealAdvisoriesForSelection,
  getClinicalSweetenerAndOilRule,
  getFoodsForSlotAndCategory,
  getRecommendedCompoundDefaults,
  getVerifiedFoodById,
  solveClinicalCompoundMeal,
  type ClinicalGoalKey,
  type CompoundMealSlot,
  type SolvedCompoundMeal,
} from '../../lib/clinicalCompoundMeals';
import type { AppLanguage } from '../../lib/customerStore';

interface CompoundMealBuilderModalProps {
  lang: AppLanguage;
  slot: CompoundMealSlot;
  targetKcal: number;
  targetProteinG: number;
  targetFatG: number;
  goal: ClinicalGoalKey | string;
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  onClose: () => void;
  onApply: (solved: SolvedCompoundMeal) => void;
  onSwitchToFullCatalog?: () => void;
}

const SLOT_LABELS: Record<CompoundMealSlot, { so: string; en: string }> = {
  breakfast: { so: 'Quraac', en: 'Breakfast' },
  lunch: { so: 'Qado', en: 'Lunch' },
  dinner: { so: 'Casho', en: 'Dinner' },
};

export function CompoundMealBuilderModal({
  lang,
  slot,
  targetKcal,
  targetProteinG,
  targetFatG,
  goal,
  isPregnant = false,
  isBreastfeeding = false,
  onClose,
  onApply,
  onSwitchToFullCatalog,
}: CompoundMealBuilderModalProps) {
  const so = lang === 'so';
  const g = String(goal || 'fitness').toLowerCase();
  const isGain = !isPregnant && g === 'gain';
  const isFatLoss = !isPregnant && !isBreastfeeding && (g === 'loss' || g === 'lean');

  const initialDefaults = useMemo(
    () => getRecommendedCompoundDefaults(slot, g, isPregnant),
    [slot, g, isPregnant],
  );

  const [carbId, setCarbId] = useState<string>(initialDefaults.carbId);
  const [proteinId, setProteinId] = useState<string>(initialDefaults.proteinId);
  const [fatId, setFatId] = useState<string>(initialDefaults.fatId);
  const [produceId, setProduceId] = useState<string>(initialDefaults.produceId);
  const [drinkId, setDrinkId] = useState<string>(initialDefaults.drinkId);
  const [includeHoney, setIncludeHoney] = useState<boolean>(initialDefaults.includeHoney);
  const [drinkSweetenerMode, setDrinkSweetenerMode] = useState<
    'unsweetened' | 'goal_honey' | 'goal_sugar'
  >(initialDefaults.drinkSweetenerMode);

  const carbOptions = useMemo(
    () => getFoodsForSlotAndCategory(slot, 'carb', { goal: g, isPregnant, includeRestricted: true }),
    [slot, g, isPregnant],
  );
  const proteinOptions = useMemo(
    () => getFoodsForSlotAndCategory(slot, 'protein', { goal: g, isPregnant, includeRestricted: true }),
    [slot, g, isPregnant],
  );
  const fatOptions = useMemo(
    () => getFoodsForSlotAndCategory(slot, 'fat', { goal: g, isPregnant }),
    [slot, g, isPregnant],
  );
  const produceOptions = useMemo(
    () => getFoodsForSlotAndCategory(slot, 'produce', { goal: g, isPregnant }),
    [slot, g, isPregnant],
  );
  const drinkOptions = useMemo(
    () => getFoodsForSlotAndCategory(slot, 'drink', { goal: g, isPregnant, includeRestricted: true }),
    [slot, g, isPregnant],
  );

  const regularDrinks = useMemo(
    () => drinkOptions.filter((d) => !d.isGainShake),
    [drinkOptions],
  );
  const gainShakes = useMemo(
    () => drinkOptions.filter((d) => d.isGainShake),
    [drinkOptions],
  );

  const advisoryOptions = useMemo(
    () => ({ goal: g, isPregnant, isBreastfeeding, slot }),
    [g, isPregnant, isBreastfeeding, slot],
  );

  const selectedAdvisories = useMemo(
    () =>
      getClinicalMealAdvisoriesForSelection(
        [carbId, proteinId, produceId, drinkId],
        advisoryOptions,
      ),
    [carbId, proteinId, produceId, drinkId, advisoryOptions],
  );

  const blockedSlotAdvisories = useMemo(() => {
    const groups = new Map<string, { labelSo: string; labelEn: string; shortLabelSo: string; shortLabelEn: string; reasonSo: string; reasonEn: string }>();
    for (const item of [...carbOptions, ...proteinOptions, ...drinkOptions]) {
      const adv = getClinicalFoodHealthAdvisory(item.id, advisoryOptions);
      if (adv?.status === 'not_allowed') {
        const key = item.isLiver ? 'liver_preg' : item.isGainShake ? 'shakes_cut' : item.id;
        if (!groups.has(key)) {
          groups.set(key, {
            labelSo: item.isLiver ? 'Beer (Geel, Ari, Lo’)' : item.isGainShake ? 'Protein Shakes (Miisaan Kordhin)' : item.nameSo,
            labelEn: item.isLiver ? 'Liver (Camel, Goat, Beef)' : item.isGainShake ? 'Mass-Gain Protein Shakes' : item.nameEn,
            shortLabelSo: adv.shortLabelSo,
            shortLabelEn: adv.shortLabelEn,
            reasonSo: adv.reasonSo,
            reasonEn: adv.reasonEn,
          });
        }
      }
    }
    return Array.from(groups.values());
  }, [carbOptions, proteinOptions, drinkOptions, advisoryOptions]);

  const selectedDrink = getVerifiedFoodById(drinkId);
  const sweetenerRule = useMemo(
    () => getClinicalSweetenerAndOilRule(g, isPregnant, isBreastfeeding),
    [g, isPregnant, isBreastfeeding],
  );

  const solved = useMemo(
    () =>
      solveClinicalCompoundMeal({
        slot,
        carbId,
        proteinId,
        fatId,
        produceId,
        drinkId,
        includeHoney,
        drinkSweetenerMode,
        targetKcal,
        targetProteinG,
        targetFatG,
        goal: g,
        isPregnant,
        isBreastfeeding,
      }),
    [
      slot,
      carbId,
      proteinId,
      fatId,
      produceId,
      drinkId,
      includeHoney,
      drinkSweetenerMode,
      targetKcal,
      targetProteinG,
      targetFatG,
      g,
      isPregnant,
      isBreastfeeding,
    ],
  );

  const handleApplyDoctorDefaults = () => {
    const rec = getRecommendedCompoundDefaults(slot, g, isPregnant);
    setCarbId(rec.carbId);
    setProteinId(rec.proteinId);
    setFatId(rec.fatId);
    setProduceId(rec.produceId);
    setDrinkId(rec.drinkId);
    setIncludeHoney(rec.includeHoney);
    setDrinkSweetenerMode(rec.drinkSweetenerMode);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F2438]/65 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={so ? `Dhis Saxanka ${SLOT_LABELS[slot].so}` : `Build ${SLOT_LABELS[slot].en} Plate`}
    >
      <div className="w-full max-h-[92dvh] sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8F0] shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E8ECEA] flex items-start justify-between gap-3 bg-[#0F2438] text-white">
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-semibold text-emerald-300">
              {so
                ? `${SLOT_LABELS[slot].so} · Qorshe Cilmiyeysan (5 Qaybood)`
                : `${SLOT_LABELS[slot].en} · Clinical 5-Part Plate`}
            </div>
            <h3 className="text-base sm:text-lg font-extrabold leading-snug">
              {so
                ? 'Dhis Saxankaaga — FitPlan ayaa xisaabiya garaamka'
                : 'Build Your Plate — FitPlan calculates exact grams'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={so ? 'Xir' : 'Close'}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Mode Bar */}
        <div className="px-5 py-3 bg-[#F7F8F5] border-b border-[#E8ECEA] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleApplyDoctorDefaults}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{so ? 'FitPlan ii door (Otomaatig)' : 'Auto-pick for my goal'}</span>
          </button>

          {onSwitchToFullCatalog && (
            <button
              type="button"
              onClick={onSwitchToFullCatalog}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#0F2438] text-[#0F2438] text-xs font-bold whitespace-nowrap transition"
            >
              {so ? 'Raadi liiska guud →' : 'Browse full catalog →'}
            </button>
          )}
        </div>

        {/* Scrollable 5-Part Simple Selector */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* 1. CARBS */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-extrabold text-[#0F2438]">
                {so ? '1. Carbs (Tamar)' : '1. Carbs (Energy)'}
              </h4>
              <span className="text-xs text-[#64748B]">
                {so ? 'Dooro 1 nooc' : 'Pick 1'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {carbOptions.map((item) => {
                const active = carbId === item.id;
                const adv = getClinicalFoodHealthAdvisory(item.id, advisoryOptions);
                const blocked = adv?.status === 'not_allowed';
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={blocked}
                    onClick={() => {
                      if (blocked) return;
                      setCarbId(item.id);
                      // Real Somali pairing: Canjeero pairs naturally with Ukun la dubay (not boiled egg)
                      if (
                        (item.id === 'carb_canjeero_qamadi' || item.id === 'carb_canjeero_bur') &&
                        proteinId === 'prot_ukun_karsan'
                      ) {
                        setProteinId('prot_ukun_dubay');
                      }
                    }}
                    className={`min-h-[48px] p-3 rounded-xl border text-left transition ${
                      blocked
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]/75 cursor-not-allowed'
                        : active
                          ? 'bg-[#ECFDF5] border-[#0F9D6E] text-[#0F2438] shadow-xs'
                          : 'bg-white border-[#E2E8F0] text-[#334155] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className={`text-xs sm:text-[13px] font-bold leading-tight ${blocked ? 'line-through' : ''}`}>
                      {so ? item.nameSo : item.nameEn}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                      {item.isZeroCarbOption
                        ? so
                          ? '0 kcal · Khudaar kaliya'
                          : '0 kcal · Veg only'
                        : `${item.kcalPerBase} kcal / 100g`}
                    </div>
                    {adv?.status === 'limited' && (
                      <div className="text-[10px] font-bold text-[#B45309] mt-1">
                        ⚠ {so ? adv.shortLabelSo : adv.shortLabelEn}
                      </div>
                    )}
                    {blocked && adv && (
                      <div className="text-[10px] font-extrabold text-[#B91C1C] mt-1">
                        {so ? adv.shortLabelSo : adv.shortLabelEn}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. PROTEIN */}
          <section className="space-y-2.5 pt-4 border-t border-[#E8ECEA]">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-extrabold text-[#0F2438]">
                {so ? '2. Protein (Murqo & Dhismo)' : '2. Protein'}
              </h4>
              <span className="text-xs text-[#64748B] tabular-nums">
                {so ? `Bartilmaameed ~${Math.round(targetProteinG)}g P` : `Target ~${Math.round(targetProteinG)}g P`}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {proteinOptions.map((item) => {
                const active = proteinId === item.id;
                const adv = getClinicalFoodHealthAdvisory(item.id, advisoryOptions);
                const blocked = adv?.status === 'not_allowed';
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={blocked}
                    onClick={() => {
                      if (!blocked) setProteinId(item.id);
                    }}
                    className={`min-h-[48px] p-3 rounded-xl border text-left transition ${
                      blocked
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]/75 cursor-not-allowed'
                        : active
                          ? 'bg-[#ECFDF5] border-[#0F9D6E] text-[#0F2438] shadow-xs'
                          : 'bg-white border-[#E2E8F0] text-[#334155] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className={`text-xs sm:text-[13px] font-bold leading-tight ${blocked ? 'line-through' : ''}`}>
                      {so ? item.nameSo : item.nameEn}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                      {item.unitType === 'piece'
                        ? `${item.kcalPerBase} kcal · ${item.proteinPerBase}g P / xabbo`
                        : `${item.kcalPerBase} kcal · ${item.proteinPerBase}g P`}
                    </div>
                    {adv?.status === 'limited' && (
                      <div className="text-[10px] font-bold text-[#B45309] mt-1">
                        ⚠ {so ? adv.shortLabelSo : adv.shortLabelEn}
                      </div>
                    )}
                    {blocked && adv && (
                      <div className="text-[10px] font-extrabold text-[#B91C1C] mt-1">
                        {so ? adv.shortLabelSo : adv.shortLabelEn}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. COOKING OIL & HEALTHY FATS */}
          <section className="space-y-2.5 pt-4 border-t border-[#E8ECEA]">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-extrabold text-[#0F2438]">
                {so ? '3. Saliidda Karinta (Xaddidan) ama Avocado / Sisin' : '3. Cooking Oil (Controlled) or Avocado / Sesame'}
              </h4>
              <span className="text-xs text-[#64748B]">{sweetenerRule.oilCapLabelSo}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {fatOptions.map((item) => {
                const active = fatId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFatId(item.id)}
                    className={`min-h-[48px] p-3 rounded-xl border text-left transition ${
                      active
                        ? 'bg-[#ECFDF5] border-[#0F9D6E] text-[#0F2438] shadow-xs'
                        : 'bg-white border-[#E2E8F0] text-[#334155] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="text-xs sm:text-[13px] font-bold leading-tight">
                      {so ? item.nameSo : item.nameEn}
                    </div>
                    {item.noteSo && (
                      <div className="text-[11px] text-[#64748B] mt-0.5">{item.noteSo}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. KHUDAAR / MIRO (SIDE) + MALAB */}
          <section className="space-y-3 pt-4 border-t border-[#E8ECEA]">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-extrabold text-[#0F2438]">
                {so ? '4. Dhinaca Saxanka (Moos, Liin dhanaan & Basbaas)' : '4. Side (Banana, Lime & Chili)'}
              </h4>
              <span className="text-xs text-[#64748B]">
                {so ? 'Faybar & Fiitamiin' : 'Fiber & Vitamins'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {produceOptions.map((item) => {
                const active = produceId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setProduceId(item.id)}
                    className={`min-h-[48px] p-3 rounded-xl border text-left transition ${
                      active
                        ? 'bg-[#ECFDF5] border-[#0F9D6E] text-[#0F2438] shadow-xs'
                        : 'bg-white border-[#E2E8F0] text-[#334155] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="text-xs sm:text-[13px] font-bold leading-tight">
                      {so ? item.nameSo : item.nameEn}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                      {item.unitType === 'piece'
                        ? `${item.kcalPerBase} kcal / xabbo`
                        : `${item.kcalPerBase} kcal / 100g`}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Natural Honey toggle */}
            {!selectedDrink?.isGainShake && (
              <button
                type="button"
                onClick={() => setIncludeHoney((v) => !v)}
                className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition ${
                  includeHoney
                    ? 'bg-[#FFFBEB] border-[#D97706] text-[#0F2438]'
                    : 'bg-[#F7F8F5] border-[#E2E8F0] text-[#475569] hover:border-[#94A3B8]'
                }`}
              >
                <div>
                  <div className="text-xs sm:text-[13px] font-bold">
                    {so ? 'Ku dar Malab Dabiici ah (Ku qas shaaha ama oats/canjeerada)' : 'Add Natural Honey (For tea or oats/canjeero)'}
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                    {sweetenerRule.honeyLabelSo} · +{sweetenerRule.honeyKcal} kcal ({so ? 'beddelka sonkorta cad' : 'replaces refined sugar'})
                  </div>
                </div>
                <span
                  className={`w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 transition ${
                    includeHoney
                      ? 'bg-[#D97706] border-[#D97706] text-white'
                      : 'bg-white border-[#CBD5E1] text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </section>

          {/* 5. CABITAAN (+ SUGAR RULE + HIGH-PROTEIN MASS-GAIN SHAKES) */}
          <section className="space-y-3 pt-4 border-t border-[#E8ECEA]">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-extrabold text-[#0F2438]">
                {so ? '5. Cabitaan & Xadka Sonkorta' : '5. Drink & Sugar Prescription'}
              </h4>
              <span className="text-xs font-semibold text-[#0F9D6E]">
                {isFatLoss
                  ? so
                    ? 'Sonkor la’aan'
                    : 'Zero sugar'
                  : isGain
                    ? so
                      ? 'Kordhi kaloor & borotiin'
                      : 'Surplus & protein'
                    : so
                      ? 'Xaddidan'
                      : 'Controlled'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {regularDrinks.map((item) => {
                const active = drinkId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDrinkId(item.id)}
                    className={`min-h-[48px] p-3 rounded-xl border text-left transition ${
                      active
                        ? 'bg-[#ECFDF5] border-[#0F9D6E] text-[#0F2438] shadow-xs'
                        : 'bg-white border-[#E2E8F0] text-[#334155] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="text-xs sm:text-[13px] font-bold leading-tight">
                      {so ? item.nameSo : item.nameEn}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                      {item.kcalPerBase === 0
                        ? '0 kcal'
                        : `${Math.round(item.kcalPerBase * 2.5)} kcal / koob`}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Sugar / Honey control for tea, coffee, cappuccino */}
            {selectedDrink?.acceptsSweetener && (
              <div className="rounded-xl bg-[#F7F8F5] border border-[#E8ECEA] p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-[#0F2438]">
                  {so
                    ? 'Xadka Sonkorta ee Cabitaankan (Sida Qorshahaagu Dhigayo):'
                    : 'Sugar Prescription for This Drink:'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setDrinkSweetenerMode('unsweetened')}
                    className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-bold text-left transition ${
                      drinkSweetenerMode === 'unsweetened'
                        ? 'bg-[#0F2438] border-[#0F2438] text-white'
                        : 'bg-white border-[#CBD5E1] text-[#334155]'
                    }`}
                  >
                    {so ? 'Sonkor la’aan (0g)' : 'Unsweetened (0g)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrinkSweetenerMode('goal_honey')}
                    className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-bold text-left transition ${
                      drinkSweetenerMode === 'goal_honey'
                        ? 'bg-[#0F9D6E] border-[#0F9D6E] text-white'
                        : 'bg-white border-[#CBD5E1] text-[#334155]'
                    }`}
                  >
                    {so
                      ? `Malab (${sweetenerRule.honeyGramsRecommended}g)`
                      : `Honey (${sweetenerRule.honeyGramsRecommended}g)`}
                  </button>
                  <button
                    type="button"
                    disabled={sweetenerRule.sugarTeaspoonsPerCup === 0}
                    onClick={() => setDrinkSweetenerMode('goal_sugar')}
                    className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-bold text-left transition disabled:opacity-45 disabled:cursor-not-allowed ${
                      drinkSweetenerMode === 'goal_sugar' && sweetenerRule.sugarTeaspoonsPerCup > 0
                        ? 'bg-[#D97706] border-[#D97706] text-white'
                        : 'bg-white border-[#CBD5E1] text-[#334155]'
                    }`}
                  >
                    {sweetenerRule.sugarTeaspoonsPerCup === 0
                      ? so
                        ? 'Sonkor: 0g (Miisaan dhimis)'
                        : 'Sugar: 0g (Fat loss)'
                      : so
                        ? `Sonkor (${sweetenerRule.sugarTeaspoonsPerCup} qaaddo yar)`
                        : `Sugar (${sweetenerRule.sugarTeaspoonsPerCup} tsp)`}
                  </button>
                </div>
                <p className="text-[11px] text-[#475569] leading-relaxed">
                  {so ? sweetenerRule.drinkInstructionSo : sweetenerRule.drinkInstructionEn}
                </p>
              </div>
            )}

            {/* High-Protein Mass-Gain Shakes (Weight & Muscle Gain) */}
            {gainShakes.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-xs font-extrabold text-[#0F2438]">
                    {so
                      ? 'Cabitaanno Borotiin Badan — Protein Shakes (Miisaan Kordhin)'
                      : 'High-Protein Mass-Gain Shakes'}
                  </div>
                  {isGain && (
                    <span className="text-[11px] font-bold text-[#0F9D6E]">
                      {so ? 'Lagugula talinayaa yoolkaaga' : 'Recommended for your goal'}
                    </span>
                  )}
                </div>
                <div className="space-y-2">
                  {gainShakes.map((shake) => {
                    const active = drinkId === shake.id;
                    const adv = getClinicalFoodHealthAdvisory(shake.id, advisoryOptions);
                    const blocked = adv?.status === 'not_allowed';
                    return (
                      <button
                        key={shake.id}
                        type="button"
                        disabled={blocked}
                        onClick={() => {
                          if (!blocked) setDrinkId(shake.id);
                        }}
                        className={`w-full min-h-[54px] p-3.5 rounded-xl border text-left transition ${
                          blocked
                            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]/75 cursor-not-allowed'
                            : active
                              ? 'bg-[#ECFDF5] border-[#0F9D6E] text-[#0F2438] shadow-xs'
                              : 'bg-[#F7F8F5] border-[#E2E8F0] text-[#334155] hover:border-[#0F9D6E]'
                        }`}
                      >
                        <div className={`text-xs sm:text-[13px] font-extrabold leading-snug ${blocked ? 'line-through' : ''}`}>
                          {so ? shake.nameSo : shake.nameEn}
                        </div>
                        {shake.noteSo && (
                          <div className="text-[11px] text-[#475569] mt-0.5 tabular-nums">
                            {shake.noteSo}
                          </div>
                        )}
                        {blocked && adv && (
                          <div className="text-[10px] font-extrabold text-[#B91C1C] mt-1">
                            {so ? adv.shortLabelSo : adv.shortLabelEn}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* HEALTH ADVISORIES (LIMITED & BLOCKED FOODS) */}
          {(selectedAdvisories.length > 0 || blockedSlotAdvisories.length > 0) && (
            <section className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 space-y-2.5">
              <div className="text-xs font-extrabold text-[#92400E]">
                {so
                  ? 'Talooyinka Caafimaadka & Xadka Cuntooyinka'
                  : 'Health Advisories & Weekly Limits'}
              </div>
              {blockedSlotAdvisories.map((b, idx) => (
                <div
                  key={`blk_${idx}`}
                  className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-2.5 text-[11px] leading-relaxed"
                >
                  <div className="font-extrabold text-[#B91C1C]">
                    {so ? `${b.labelSo} — ${b.shortLabelSo}` : `${b.labelEn} — ${b.shortLabelEn}`}
                  </div>
                  <div className="text-[#7F1D1D] mt-0.5">{so ? b.reasonSo : b.reasonEn}</div>
                </div>
              ))}
              {selectedAdvisories.map((adv) => {
                const food = getVerifiedFoodById(adv.foodId);
                return (
                  <div
                    key={adv.foodId}
                    className="rounded-xl bg-white border border-[#FDE68A] p-2.5 text-[11px] leading-relaxed"
                  >
                    <div className="font-extrabold text-[#92400E]">
                      {so
                        ? `${food?.nameSo ?? adv.foodId} — ${adv.shortLabelSo}`
                        : `${food?.nameEn ?? adv.foodId} — ${adv.shortLabelEn}`}
                    </div>
                    <div className="text-[#475569] mt-0.5">{so ? adv.reasonSo : adv.reasonEn}</div>
                  </div>
                );
              })}
            </section>
          )}

          {/* LIVE SOLVED CLINICAL PRESCRIPTION PREVIEW */}
          <section className="rounded-2xl bg-[#F7F8F5] border border-[#E2E8F0] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[#0F2438]">
                {so ? 'Qiyaasta Saxankaaga (Xisaabta Dhakhtarka)' : 'Prescribed Clinical Plate'}
              </div>
              <div className="text-xs font-extrabold text-[#0F9D6E] tabular-nums">
                {solved.kcalApprox} kcal · P {solved.pGrams}g · C {solved.cGrams}g · F {solved.fGrams}g · Fiber{' '}
                {solved.fiberGrams}g
              </div>
            </div>

            <div className="divide-y divide-[#E2E8F0] bg-white rounded-xl border border-[#E8ECEA] px-3.5">
              {solved.lines.map((ln) => (
                <div key={`${ln.category}_${ln.foodId}`} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#0F2438]">
                      {ln.foodId === 'fat_oil_controlled'
                        ? so
                          ? 'Saliidda karinta (Saytuun ama caadi ah)'
                          : 'Cooking oil (Olive or regular)'
                        : ln.nameSo}
                    </div>
                    {ln.noteSo && <div className="text-[11px] text-[#64748B] mt-0.5">{ln.noteSo}</div>}
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="font-extrabold text-[#0F9D6E]">{ln.amountLabelSo}</div>
                    <div className="text-[11px] text-[#64748B]">{Math.round(ln.kcal)} kcal</div>
                  </div>
                </div>
              ))}
            </div>

            {solved.clinicalNotesSo.length > 0 && (
              <div className="text-[11px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-2.5 space-y-1">
                {solved.clinicalNotesSo.map((note, idx) => (
                  <div key={idx}>{note}</div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Bottom CTA */}
        <div className="px-5 py-3.5 border-t border-[#E8ECEA] bg-white flex items-center justify-between gap-3">
          <div className="text-xs text-[#475569] tabular-nums">
            <span className="font-extrabold text-[#0F2438]">{solved.kcalApprox} kcal</span>
            {' · '}
            <span>{solved.pGrams}g P</span>
          </div>
          <button
            type="button"
            onClick={() => onApply(solved)}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white font-extrabold text-xs sm:text-sm whitespace-nowrap transition active:scale-[0.98]"
          >
            {so ? 'Ku Xir Saxankan Maanta →' : 'Apply This Plate Today →'}
          </button>
        </div>
      </div>
    </div>
  );
}
