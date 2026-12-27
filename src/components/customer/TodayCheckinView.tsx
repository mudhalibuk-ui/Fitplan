import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Droplets, Lock, Minus, Moon, Plus, RotateCcw, Save, Utensils } from 'lucide-react';
import type { SyncedCatalogPlanSnapshot, SyncedMealEntry } from '../../lib/fitplanDomain';
import {
  calculateConsumedMealFromPlanned,
  resolveSectionHeroImage,
  type ConsumedMealTrackingEntry,
  type DailyCheckinRecord,
  type DailyCheckinValidationResult,
  type ExtendedDayTrackerEntry,
  type RecoveryStatusKey,
  type ReplaceableMealSlot,
  type SleepQualityKey,
} from '../../lib/fitplanSmartExperience';
import type { AppLanguage } from '../../lib/customerStore';
import { SemanticBanner, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';

interface TodayCheckinViewProps {
  lang: AppLanguage;
  todayDayNum: number;
  todayDateIso: string;
  todayTracker: ExtendedDayTrackerEntry;
  snapshot: SyncedCatalogPlanSnapshot;
  waterTargetGlasses: number;
  waterTargetMl: number;
  validation: DailyCheckinValidationResult;
  focusSectionId?: string;
  onUpdateTracker: (updater: (prev: ExtendedDayTrackerEntry) => ExtendedDayTrackerEntry) => void;
  onOpenMealReplacement: (slot: ReplaceableMealSlot) => void;
  onOpenSupport: () => void;
  onOpenGoogleSleep?: () => void;
  googleSleepConnected?: boolean;
  googleSleepEmail?: string;
}

const SLOT_LABELS: Record<ReplaceableMealSlot, { so: string; en: string }> = {
  breakfast: { so: 'Quraac', en: 'Breakfast' },
  lunch: { so: 'Qado', en: 'Lunch' },
  dinner: { so: 'Casho', en: 'Dinner' },
  snack: { so: 'Snack', en: 'Snack' },
};

export function TodayCheckinView({
  lang,
  todayDayNum,
  todayDateIso,
  todayTracker,
  snapshot,
  waterTargetGlasses,
  waterTargetMl,
  validation,
  focusSectionId,
  onUpdateTracker,
  onOpenMealReplacement,
  onOpenGoogleSleep,
  googleSleepConnected = false,
  googleSleepEmail = '',
}: TodayCheckinViewProps) {
  const so = lang === 'so';
  const [savedToast, setSavedToast] = useState(false);
  // Tracks only user-typed optional gram overrides per slot; empty/undefined always defaults to FitPlan's prescribed grams
  const [customGramsDraft, setCustomGramsDraft] = useState<Partial<Record<ReplaceableMealSlot, string>>>({});

  const checkin: DailyCheckinRecord = todayTracker.dailyCheckin || {
    dateIso: todayDateIso,
    mealsChecked: Boolean(todayTracker.breakfast || todayTracker.lunch || todayTracker.dinner),
    waterGlasses: todayTracker.waterGlasses || 0,
    waterLogged: (todayTracker.waterGlasses || 0) > 0,
    workoutStatus: todayTracker.workout ? 'completed' : 'pending',
    energyLevel: null,
    fatigueLevel: null,
    sorenessLevel: null,
    recoveryStatus: null,
    sleepHours: todayTracker.sleepHours || null,
    sleepQuality: null,
    weightKg: null,
    note: '',
    updatedAt: todayTracker.updatedAt || new Date().toISOString(),
  };

  useEffect(() => {
    if (!focusSectionId) return;
    const el = document.getElementById(focusSectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusSectionId]);

  const patchCheckin = (patch: Partial<DailyCheckinRecord>, extra?: Partial<ExtendedDayTrackerEntry>) => {
    const nowIso = new Date().toISOString();
    onUpdateTracker((prev) => {
      const prevCheckin: DailyCheckinRecord = prev.dailyCheckin || {
        dateIso: todayDateIso,
        mealsChecked: Boolean(prev.breakfast || prev.lunch || prev.dinner),
        waterGlasses: prev.waterGlasses || 0,
        waterLogged: (prev.waterGlasses || 0) > 0,
        workoutStatus: prev.workout ? 'completed' : 'pending',
        energyLevel: null,
        fatigueLevel: null,
        sorenessLevel: null,
        recoveryStatus: null,
        sleepHours: prev.sleepHours || null,
        sleepQuality: null,
        weightKg: null,
        note: '',
        updatedAt: nowIso,
      };
      const mergedCheckin: DailyCheckinRecord = {
        ...prevCheckin,
        ...patch,
        dateIso: todayDateIso,
        updatedAt: nowIso,
      };
      return {
        ...prev,
        ...extra,
        dateIso: todayDateIso,
        waterGlasses: mergedCheckin.waterGlasses,
        sleepHours: mergedCheckin.sleepHours || 0,
        sleep: Boolean(mergedCheckin.sleepHours && mergedCheckin.sleepHours > 0),
        workout: mergedCheckin.workoutStatus === 'completed',
        dailyCheckin: mergedCheckin,
        updatedAt: nowIso,
        pendingSync: true,
      };
    });
  };

  const handleConsumedGramsChange = (
    slot: ReplaceableMealSlot,
    plannedEntry: SyncedMealEntry,
    consumedGrams: number,
  ) => {
    const slotDoneKey = slot === 'snack' ? 'snacks' : slot;
    const doneFlag = consumedGrams > 0;
    onUpdateTracker((prev) => {
      const nowIso = new Date().toISOString();
      const nextConsumed = { ...(prev.consumedMeals || {}) };
      if (doneFlag) {
        const record: ConsumedMealTrackingEntry = calculateConsumedMealFromPlanned(
          plannedEntry,
          slot,
          consumedGrams,
        );
        nextConsumed[slot] = record;
      } else {
        delete nextConsumed[slot];
      }

      const nextBreakfast = slotDoneKey === 'breakfast' ? doneFlag : Boolean(prev.breakfast);
      const nextLunch = slotDoneKey === 'lunch' ? doneFlag : Boolean(prev.lunch);
      const nextDinner = slotDoneKey === 'dinner' ? doneFlag : Boolean(prev.dinner);
      const nextSnacks = slotDoneKey === 'snacks' ? doneFlag : Boolean(prev.snacks);
      const prevCheckin = prev.dailyCheckin || checkin;

      return {
        ...prev,
        [slotDoneKey]: doneFlag,
        consumedMeals: nextConsumed,
        dailyCheckin: {
          ...prevCheckin,
          mealsChecked: Boolean(nextBreakfast || nextLunch || nextDinner || nextSnacks),
          updatedAt: nowIso,
        },
        dateIso: todayDateIso,
        updatedAt: nowIso,
        pendingSync: true,
      };
    });
  };

  const handleToggleMealEaten = (
    slot: ReplaceableMealSlot,
    entry: SyncedMealEntry,
    isChecked: boolean,
  ) => {
    if (!isChecked) {
      const draftRaw = customGramsDraft[slot];
      const parsedDraft = draftRaw && draftRaw.trim() !== '' ? Number(draftRaw) : NaN;
      const gramsToLog =
        Number.isFinite(parsedDraft) && parsedDraft > 0 ? Math.min(2000, Math.round(parsedDraft)) : entry.totalGrams;
      handleConsumedGramsChange(slot, entry, gramsToLog);
    } else {
      setCustomGramsDraft((prev) => {
        const next = { ...prev };
        delete next[slot];
        return next;
      });
      handleConsumedGramsChange(slot, entry, 0);
    }
  };

  const handleOptionalGramsInput = (
    slot: ReplaceableMealSlot,
    entry: SyncedMealEntry,
    isChecked: boolean,
    rawValue: string,
  ) => {
    const trimmed = rawValue.trim();
    setCustomGramsDraft((prev) => ({ ...prev, [slot]: rawValue }));

    // If cleared to empty string, DO NOT uncheck or save 0 — automatically fall back to FitPlan's default grams!
    if (trimmed === '') {
      if (isChecked) {
        handleConsumedGramsChange(slot, entry, entry.totalGrams);
      }
      return;
    }

    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      handleConsumedGramsChange(slot, entry, Math.min(2000, Math.round(parsed)));
    }
  };

  const handleResetGramsToDefault = (
    slot: ReplaceableMealSlot,
    entry: SyncedMealEntry,
    isChecked: boolean,
  ) => {
    setCustomGramsDraft((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    if (isChecked) {
      handleConsumedGramsChange(slot, entry, entry.totalGrams);
    }
  };

  const mealSlotsToRender: Array<{ slot: ReplaceableMealSlot; entry: SyncedMealEntry | null; timeRange: string }> =
    Array.isArray(snapshot.daySlots) && snapshot.daySlots.length > 0
      ? snapshot.daySlots.map((ds) => ({
          slot: ds.slotType as ReplaceableMealSlot,
          entry: ds.items[0] || null,
          timeRange: ds.timeRange,
        }))
      : [
          { slot: 'breakfast' as ReplaceableMealSlot, entry: snapshot.pools.breakfast[0] || null, timeRange: '07:30 – 08:30 AM' },
          { slot: 'lunch' as ReplaceableMealSlot, entry: snapshot.pools.lunch[0] || null, timeRange: '01:00 – 02:00 PM' },
          { slot: 'dinner' as ReplaceableMealSlot, entry: snapshot.pools.dinner[0] || null, timeRange: '07:00 – 08:30 PM' },
          ...(snapshot.pools.snacks.length > 0
            ? [{ slot: 'snack' as ReplaceableMealSlot, entry: snapshot.pools.snacks[0], timeRange: '04:00 – 04:30 PM' }]
            : []),
        ];

  const handleSubmitCheckin = (e: React.FormEvent) => {
    e.preventDefault();
    patchCheckin({ submittedAt: new Date().toISOString() });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 3200);
  };

  return (
    <form onSubmit={handleSubmitCheckin} className="space-y-6">
      {/* Photographic Maanta Banner */}
      <SectionHeroBanner
        lang={lang}
        asset={resolveSectionHeroImage({ section: 'maanta', todayDateIso })}
        eyebrow={so ? 'MAANTA · FITPLAN' : 'TODAY · FITPLAN'}
        amberBadge={
          so
            ? `Maalinta ${todayDayNum}aad · ${todayDateIso}`
            : `Day ${todayDayNum} · ${todayDateIso}`
        }
        title={so ? 'Qorshaha & Xog-Ururinta Maanta' : 'Today’s Plan & Daily Check-In'}
        subtitle={
          so
            ? 'Diiwaangeli cuntada aad cuntay, biyaha, jimicsiga, hurdada iyo soo kabashada si FitPlan kuu hagaajiyo jadwalkaaga.'
            : 'Log meals eaten, water, workout, sleep, and recovery so FitPlan adapts your plan accurately.'
        }
        metaLine={
          <span className="font-mono-tabular">
            {so
              ? `Xogta maanta la buuxiyey: ${validation.completedCount} / ${validation.requiredCount}`
              : `Today’s check-in progress: ${validation.completedCount} / ${validation.requiredCount}`}
          </span>
        }
      />

      {/* Calm completion confirmation when all check-in items are logged */}
      {validation.isComplete && !savedToast && (
        <SemanticBanner
          tone="green"
          title={so ? validation.headlineSo : validation.headlineEn}
          body={so ? validation.bodySo : validation.bodyEn}
        />
      )}

      {savedToast && (
        <SemanticBanner
          tone="green"
          title={so ? 'Xogtaada maanta waa la kaydiyey' : 'Today’s check-in saved'}
          body={
            so
              ? 'Isbeddelkaagu wuxuu ku kaydsan yahay qalabkaaga waxaana lala mideeyey bogga Horumarka iyo Buugga.'
              : 'Your updates are saved and synchronized with your dashboard and progress history.'
          }
        />
      )}

      {/* Section 1: Meals — FitPlan Default Grams + Optional Custom Grams */}
      <WellnessCard id="checkin-section-meals">
        <div className="flex flex-col gap-2 pb-4 border-b border-[#E8ECEA] dark:border-[#243B31]">
          <div>
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#16A36A]" />
              <h2 className="text-base sm:text-lg font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                {so ? '1. Cuntada Maanta' : '1. Today’s Meals'}
              </h2>
            </div>
            <div className="text-xs font-bold text-[#16A36A] mt-1">
              {snapshot.selectionMode === 'automatic'
                ? so
                  ? 'FITPLAN AYAA CUNTADA DOORTAY'
                  : 'FITPLAN CHOSE YOUR MEALS'
                : so
                  ? 'ADIGA AYAA CUNTADA DOORTAY'
                  : 'YOU CHOOSE YOUR MEALS'}
            </div>
            <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6] mt-0.5 leading-relaxed">
              {so
                ? 'Taabo "Calaamadee" si loo diiwaangeliyo qadarka default-ka ah ee FitPlan. Qorista garaamku waa ikhtiyaari (waajib ma aha).'
                : 'Tap "Mark eaten" to log FitPlan’s default grams automatically. Entering custom grams is completely optional.'}
            </p>
          </div>
        </div>

        <div className="mt-4 divide-y divide-[#E8ECEA] dark:divide-[#243B31]">
          {mealSlotsToRender.map(({ slot, entry, timeRange }) => {
            const consumedRec = todayTracker.consumedMeals?.[slot];
            const slotBoolKey = slot === 'snack' ? 'snacks' : slot;
            const isChecked = Boolean(todayTracker[slotBoolKey]);

            const hasCustomGrams = Boolean(
              entry &&
                consumedRec &&
                consumedRec.consumedGrams > 0 &&
                consumedRec.consumedGrams !== entry.totalGrams,
            );
            const draftValue = customGramsDraft[slot];
            const inputValue =
              draftValue !== undefined
                ? draftValue
                : hasCustomGrams && consumedRec
                  ? String(consumedRec.consumedGrams)
                  : '';

            return (
              <div key={slot} className="py-4 first:pt-1 last:pb-1 space-y-3">
                <div className="flex flex-col gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-semibold text-[#5C6B63] dark:text-[#98B2A6]">
                      {so ? SLOT_LABELS[slot].so : SLOT_LABELS[slot].en} · {timeRange}
                    </div>
                    {entry ? (
                      <>
                        <div className="text-base font-bold text-[#123D2B] dark:text-[#ECF4EF]">{entry.title}</div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569] dark:text-[#98B2A6] font-mono-tabular">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#123D2B] dark:text-[#ECF4EF]">
                            <Lock className="w-3.5 h-3.5 text-[#16A36A]" />
                            {so ? 'Qadarka qorshaha FitPlan:' : 'FitPlan Prescribed:'} {entry.totalGrams} g
                          </span>
                          <span>·</span>
                          <span>
                            {entry.kcalApprox} kcal ({entry.pGrams}g P · {entry.cGrams}g C · {entry.fGrams}g F)
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="text-sm font-semibold text-[#475569] dark:text-[#98B2A6]">
                        {so ? 'Cunto dooro.' : 'Choose a food.'}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {snapshot.selectionMode === 'my_food_choice' ? (
                      <button
                        type="button"
                        onClick={() => onOpenMealReplacement(slot)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#243B31] bg-white dark:bg-[#172C24] hover:bg-[#F8FAF8] dark:hover:bg-[#1F382E] text-[#123D2B] dark:text-[#ECF4EF] text-xs font-bold whitespace-nowrap transition"
                      >
                        {entry
                          ? so
                            ? 'Beddel Cuntada'
                            : 'Change Food'
                          : so
                            ? 'Dooro Cunto'
                            : 'Choose Food'}
                      </button>
                    ) : (
                      entry && (
                        <button
                          type="button"
                          onClick={() => onOpenMealReplacement(slot)}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#243B31] bg-white dark:bg-[#172C24] hover:bg-[#FFFBEB] dark:hover:bg-[#1F382E] text-[#123D2B] dark:text-[#ECF4EF] text-xs font-bold whitespace-nowrap transition"
                        >
                          {so ? 'Ma heli karo?' : 'Not available?'}
                        </button>
                      )
                    )}
                    {entry && (
                      <button
                        type="button"
                        onClick={() => handleToggleMealEaten(slot, entry, isChecked)}
                        className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                          isChecked
                            ? 'bg-[#16A36A] text-white'
                            : 'bg-[#123D2B] text-white hover:bg-[#0D2E20]'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                        <span>{isChecked ? (so ? 'Waan cunay' : 'Logged') : (so ? 'Calaamadee' : 'Mark eaten')}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional Actual Consumed Grams — strictly optional, defaults automatically to entry.totalGrams */}
                {entry && (
                  <div className="rounded-xl bg-[#F8FAF8] dark:bg-[#102019] border border-[#E8ECEA] dark:border-[#1E332A] px-3 py-3 flex flex-col gap-2.5">
                    <div>
                      <label
                        htmlFor={`consumed-grams-${slot}`}
                        className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF] block"
                      >
                        {so
                          ? 'Qadarka aad cuntay (Ikhtiyaari — waajib ma aha):'
                          : 'Actual amount consumed (Optional):'}
                      </label>
                      <span className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6]">
                        {so
                          ? `Haddii aad ka tagto, waxaa si otomaatig ah loo qaadanayaa default-ka FitPlan (${entry.totalGrams} g).`
                          : `Leave blank to automatically use FitPlan’s default (${entry.totalGrams} g).`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id={`consumed-grams-${slot}`}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={2000}
                        step={5}
                        value={inputValue}
                        placeholder={String(entry.totalGrams)}
                        onChange={(e) => handleOptionalGramsInput(slot, entry, isChecked, e.target.value)}
                        className="w-24 min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] dark:border-[#243B31] bg-white dark:bg-[#172C24] text-center text-sm font-bold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF] placeholder:text-[#94A3B8] dark:placeholder:text-[#6B8478]"
                      />
                      <span className="text-xs font-semibold text-[#475569] dark:text-[#98B2A6]">g</span>
                      {hasCustomGrams && consumedRec ? (
                        <>
                          <span className="text-xs font-mono-tabular text-[#16A36A] font-semibold whitespace-nowrap">
                            = {consumedRec.consumedKcal} kcal
                          </span>
                          <button
                            type="button"
                            onClick={() => handleResetGramsToDefault(slot, entry, isChecked)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#DCE5DF] dark:border-[#243B31] bg-white dark:bg-[#172C24] text-[11px] font-bold text-[#123D2B] dark:text-[#ECF4EF] inline-flex items-center gap-1 hover:border-[#16A36A] transition"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{so ? `Default (${entry.totalGrams}g)` : `Default (${entry.totalGrams}g)`}</span>
                          </button>
                        </>
                      ) : (
                        <span className="text-xs font-mono-tabular text-[#16A36A] font-semibold whitespace-nowrap">
                          {so
                            ? `Default: ${entry.totalGrams} g · ${entry.kcalApprox} kcal`
                            : `Default: ${entry.totalGrams} g · ${entry.kcalApprox} kcal`}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </WellnessCard>

      {/* Section 2: Water Intake */}
      <WellnessCard id="checkin-section-water">
        <div className="flex flex-col gap-3.5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Droplets className="w-4 h-4 text-[#0284C7]" />
              <h2 className="text-base sm:text-lg font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                {so ? '2. Biyaha Maanta' : '2. Water Intake'}
              </h2>
            </div>
            <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6]">
              {so
                ? `Bartilmaameedkaaga: ${(waterTargetMl / 1000).toFixed(1)} L (${waterTargetGlasses} koob × 250ml).`
                : `Your daily target: ${(waterTargetMl / 1000).toFixed(1)} L (${waterTargetGlasses} cups × 250ml).`}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                patchCheckin({
                  waterGlasses: Math.max(0, checkin.waterGlasses - 1),
                  waterLogged: true,
                })
              }
              aria-label={so ? 'Ka jar 1 koob' : 'Remove 1 cup'}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-[#CBD5E1] dark:border-[#243B31] bg-white dark:bg-[#172C24] hover:bg-[#F8FAF8] dark:hover:bg-[#1F382E] flex items-center justify-center text-[#123D2B] dark:text-[#ECF4EF]"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="text-center min-w-[110px]">
              <div className="text-xl font-extrabold text-[#123D2B] dark:text-[#ECF4EF] font-mono-tabular">
                {checkin.waterGlasses} {so ? 'koob' : 'cups'}
              </div>
              <div className="text-xs text-[#5C6B63] dark:text-[#98B2A6] font-mono-tabular">
                {((checkin.waterGlasses * 250) / 1000).toFixed(2)} L
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                patchCheckin({
                  waterGlasses: Math.min(20, checkin.waterGlasses + 1),
                  waterLogged: true,
                })
              }
              aria-label={so ? 'Ku dar 1 koob' : 'Add 1 cup'}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#16A36A] hover:bg-[#128A59] flex items-center justify-center text-white"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </WellnessCard>

      {/* Section 3: Workout Completion Status */}
      <WellnessCard id="checkin-section-workout">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-[#123D2B] dark:text-[#ECF4EF]">
              {so ? '3. Xaaladda Jimicsiga Maanta' : '3. Today’s Workout Status'}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {(
              [
                { id: 'completed', so: 'Waan dhammeeyey', en: 'Completed' },
                { id: 'skipped', so: 'Maanta waan dhaafay', en: 'Skipped today' },
                { id: 'rest_day', so: 'Maalin nasasho', en: 'Rest / recovery day' },
              ] as const
            ).map((opt) => {
              const active = checkin.workoutStatus === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patchCheckin({ workoutStatus: opt.id })}
                  className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-sm font-bold transition ${
                    active
                      ? 'bg-[#16A36A] border-[#16A36A] text-white'
                      : 'bg-white dark:bg-[#172C24] border-[#CBD5E1] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] hover:bg-[#F8FAF8] dark:hover:bg-[#1F382E]'
                  }`}
                >
                  {so ? opt.so : opt.en}
                </button>
              );
            })}
          </div>
        </div>
      </WellnessCard>

      {/* Section 4: Fatigue, Energy, Soreness & Recovery */}
      <WellnessCard id="checkin-section-recovery">
        <div className="space-y-5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                {so ? '4. Daalka, Tamarta & Soo Kabashada' : '4. Fatigue, Energy & Recovery'}
              </h2>
            </div>
            <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6] mt-1">
              {so
                ? 'FitPlan wuxuu xogtan u adeegsadaa inuu si badbaado leh kuugu habeeyo culeyska jimicsiga.'
                : 'FitPlan uses this feedback to safely adjust your workout intensity and recovery.'}
            </p>
          </div>

          {/* Fatigue 1-5 */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF]">
              {so ? 'Ma dareemaysaa daal? (1 = Daal ma jiro, 5 = Daal daran)' : 'Fatigue level (1 = None, 5 = Severe)'}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {([1, 2, 3, 4, 5] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => patchCheckin({ fatigueLevel: lvl })}
                  className={`min-h-[44px] rounded-xl border text-sm font-bold font-mono-tabular transition ${
                    checkin.fatigueLevel === lvl
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] border-[#123D2B] dark:border-[#16A36A] text-white'
                      : 'bg-white dark:bg-[#172C24] border-[#CBD5E1] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] hover:bg-[#F8FAF8] dark:hover:bg-[#1F382E]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Recovery Status */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF]">
              {so ? 'Sidee tahay soo kabashadaadu?' : 'How is your recovery today?'}
            </div>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  { id: 'good', so: 'Wanaagsan (Diyaar)', en: 'Good (Ready)' },
                  { id: 'moderate', so: 'Dhexdhexaad', en: 'Moderate' },
                  { id: 'poor', so: 'Hooseysa (Daal badan)', en: 'Poor (Low recovery)' },
                ] as Array<{ id: RecoveryStatusKey; so: string; en: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patchCheckin({ recoveryStatus: opt.id })}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold transition ${
                    checkin.recoveryStatus === opt.id
                      ? 'bg-[#16A36A] border-[#16A36A] text-white'
                      : 'bg-white dark:bg-[#172C24] border-[#CBD5E1] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] hover:bg-[#F8FAF8] dark:hover:bg-[#1F382E]'
                  }`}
                >
                  {so ? opt.so : opt.en}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Energy & Soreness quick scales */}
          <div className="grid grid-cols-1 gap-4 pt-2 border-t border-[#E8ECEA] dark:border-[#243B31]">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#475569] dark:text-[#98B2A6]">
                {so ? 'Sidee tamartaadu tahay? (1–5)' : 'Energy level (1–5)'}
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {([1, 2, 3, 4, 5] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => patchCheckin({ energyLevel: lvl })}
                    className={`min-h-[40px] rounded-lg border text-xs font-bold font-mono-tabular ${
                      checkin.energyLevel === lvl
                        ? 'bg-[#123D2B] dark:bg-[#16A36A] border-[#123D2B] dark:border-[#16A36A] text-white'
                        : 'bg-white dark:bg-[#172C24] border-[#CBD5E1] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#475569] dark:text-[#98B2A6]">
                {so ? 'Murqaha ma ku xanuunayaan? (1–5)' : 'Muscle soreness (1–5)'}
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {([1, 2, 3, 4, 5] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => patchCheckin({ sorenessLevel: lvl })}
                    className={`min-h-[40px] rounded-lg border text-xs font-bold font-mono-tabular ${
                      checkin.sorenessLevel === lvl
                        ? 'bg-[#123D2B] dark:bg-[#16A36A] border-[#123D2B] dark:border-[#16A36A] text-white'
                        : 'bg-white dark:bg-[#172C24] border-[#CBD5E1] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </WellnessCard>

      {/* Section 5: Sleep & Optional Weight */}
      <WellnessCard id="checkin-section-sleep">
        <div className="grid grid-cols-1 gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Moon className="w-4 h-4 text-[#123D2B] dark:text-[#E8B86D]" />
              <h2 className="text-base font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                {so ? '5. Hurdada' : '5. Sleep'}
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={0}
                max={14}
                step={0.5}
                value={checkin.sleepHours ?? ''}
                placeholder="7.5"
                onChange={(e) => {
                  const v = Number(e.target.value);
                  patchCheckin({ sleepHours: Number.isFinite(v) && v > 0 ? v : null });
                }}
                className="w-28 min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] dark:border-[#243B31] bg-white dark:bg-[#172C24] text-sm font-bold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
              />
              <span className="text-xs font-semibold text-[#475569] dark:text-[#98B2A6]">
                {so ? 'saacadood' : 'hours'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'good', so: 'Hurdo fiican', en: 'Good' },
                  { id: 'fair', so: 'Dhexdhexaad', en: 'Fair' },
                  { id: 'poor', so: 'Hurdo yar', en: 'Poor' },
                ] as Array<{ id: SleepQualityKey; so: string; en: string }>
              ).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => patchCheckin({ sleepQuality: q.id })}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                    checkin.sleepQuality === q.id
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] border-[#123D2B] dark:border-[#16A36A] text-white'
                      : 'bg-white dark:bg-[#172C24] border-[#CBD5E1] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF]'
                  }`}
                >
                  {so ? q.so : q.en}
                </button>
              ))}
            </div>
            {onOpenGoogleSleep && (
              <div className="pt-2.5 border-t border-[#E8ECEA] dark:border-[#243B31] space-y-2">
                {todayTracker.sleepSource === 'google_fit' && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EFFAF4] dark:bg-[#133325] border border-[#BCE6D1] dark:border-[#23543E] text-[11px] font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A]" />
                    <span>
                      {so
                        ? 'Hurdada maanta waxaa laga soo akhriyey Google Sleep'
                        : 'Today’s sleep was read from Google Sleep'}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={onOpenGoogleSleep}
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-2 transition ${
                    googleSleepConnected
                      ? 'bg-[#EFFAF4] dark:bg-[#133325] border-[#16A36A] text-[#123D2B] dark:text-[#ECF4EF] hover:bg-[#DCF5E7] dark:hover:bg-[#1A4230]'
                      : 'bg-[#123D2B] border-[#123D2B] text-white hover:bg-[#0D2E20]'
                  }`}
                >
                  <Moon className="w-4 h-4 shrink-0 text-[#E8B86D]" />
                  <span>
                    {googleSleepConnected
                      ? so
                        ? 'Cusboonaysii Google Sleep / Fit'
                        : 'Refresh Google Sleep / Fit'
                      : so
                        ? 'Ku Xir Google Sleep / Fit (Otomaatig)'
                        : 'Connect Google Sleep / Fit (Auto)'}
                  </span>
                </button>
                {googleSleepConnected && googleSleepEmail && (
                  <div className="text-[11px] text-[#16A36A] font-semibold text-center truncate">
                    {so ? 'Ku xiran:' : 'Connected:'} {googleSleepEmail}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Optional Weight */}
          <div className="space-y-3 pt-2 border-t border-[#E8ECEA] dark:border-[#243B31]">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                {so ? 'Miisaanka Maanta' : 'Today’s Weight'}
              </h2>
              <span className="text-xs font-medium text-[#5C6B63] dark:text-[#98B2A6]">
                {so ? '(Ikhtiyaari — khasab ma aha)' : '(Optional)'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={30}
                max={250}
                step={0.1}
                value={checkin.weightKg ?? ''}
                placeholder={so ? 'Tusaale: 74.5' : 'e.g. 74.5'}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  patchCheckin({ weightKg: Number.isFinite(v) && v > 25 ? v : null });
                }}
                className="w-32 min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] dark:border-[#243B31] bg-white dark:bg-[#172C24] text-sm font-bold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
              />
              <span className="text-xs font-semibold text-[#475569] dark:text-[#98B2A6]">kg</span>
            </div>
            <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6] leading-relaxed">
              {so
                ? 'Isbeddelka yar ee maalinlaha ah ee miisaanku waa caadi (biyo & cunto) — waxba kama dhigna inuu dufanku kordhay ama yaraaday.'
                : 'Small daily weight fluctuations are normal water shifts, not fat gain or loss.'}
            </p>
          </div>
        </div>
      </WellnessCard>

      {/* Primary Save Button */}
      <div className="flex flex-col gap-3 pt-1">
        <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6]">
          {so
            ? 'Xogta aad diiwaangeliso si otomaatig ah ayaa loogu kaydinayaa horumarkaaga maalinlaha ah.'
            : 'Everything you log is automatically saved to your daily progress.'}
        </p>
        <button
          type="submit"
          className="min-h-[48px] px-6 py-3 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition whitespace-nowrap"
        >
          <Save className="w-4 h-4" />
          <span>{so ? 'Kaydi Xogta Maanta' : 'Save Daily Check-In'}</span>
        </button>
      </div>
    </form>
  );
}
