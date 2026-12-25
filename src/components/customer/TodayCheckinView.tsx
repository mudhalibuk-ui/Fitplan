import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Droplets, Lock, Minus, Moon, Plus, Save, Utensils } from 'lucide-react';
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
  onOpenSupport,
  onOpenGoogleSleep,
  googleSleepConnected = false,
  googleSleepEmail = '',
}: TodayCheckinViewProps) {
  const so = lang === 'so';
  const [savedToast, setSavedToast] = useState(false);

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

  const missingSet = new Set(validation.missingRequiredFields.map((m) => m.fieldKey));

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
    const record: ConsumedMealTrackingEntry = calculateConsumedMealFromPlanned(
      plannedEntry,
      slot,
      consumedGrams,
    );
    const doneFlag = record.consumedGrams > 0;
    const slotDoneKey = slot === 'snack' ? 'snacks' : slot;
    onUpdateTracker((prev) => {
      const nowIso = new Date().toISOString();
      const nextConsumed = {
        ...(prev.consumedMeals || {}),
        [slot]: record,
      };
      const prevCheckin = prev.dailyCheckin || checkin;
      return {
        ...prev,
        [slotDoneKey]: doneFlag,
        consumedMeals: nextConsumed,
        dailyCheckin: {
          ...prevCheckin,
          mealsChecked: true,
          updatedAt: nowIso,
        },
        dateIso: todayDateIso,
        updatedAt: nowIso,
        pendingSync: true,
      };
    });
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

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
              ? `Xogta muhiimka ah: ${validation.completedCount} / ${validation.requiredCount}`
              : `Required check-in fields: ${validation.completedCount} / ${validation.requiredCount}`}
          </span>
        }
      />

      {/* Red Missing Information Warning (disappears automatically when required fields are completed) */}
      {validation.showRedWarning ? (
        <SemanticBanner
          tone="red"
          title={so ? validation.headlineSo : validation.headlineEn}
          body={so ? validation.bodySo : validation.bodyEn}
        >
          <ul className="mt-2 space-y-1.5 text-xs sm:text-sm">
            {validation.missingRequiredFields.map((item) => (
              <li key={item.fieldKey} className="flex flex-wrap items-center justify-between gap-2">
                <span>· {so ? item.messageSo : item.messageEn}</span>
                <button
                  type="button"
                  onClick={() => scrollToSection(item.sectionId)}
                  className="text-xs font-bold underline text-[#991B1B] hover:text-[#7F1D1D]"
                >
                  {so ? 'Buuxi hadda' : 'Fill now'}
                </button>
              </li>
            ))}
          </ul>
          <div className="pt-3 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                const first = validation.missingRequiredFields[0];
                if (first) scrollToSection(first.sectionId);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              {so ? 'Dib ugu noqo foomka' : 'Return to form'}
            </button>
            <button
              type="button"
              onClick={onOpenSupport}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#FCA5A5] text-[#991B1B] hover:bg-[#FEF2F2] text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              {so ? 'La xiriir FitPlan' : 'Contact FitPlan'}
            </button>
          </div>
        </SemanticBanner>
      ) : (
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

      {/* Section 1: Meals — Planned Grams (Locked by FitPlan) vs Actual Consumed Grams */}
      <WellnessCard
        id="checkin-section-meals"
        className={missingSet.has('meals') ? 'border-[#FCA5A5] ring-1 ring-[#FECACA]' : ''}
      >
        <div className="flex flex-col gap-2 pb-4 border-b border-[#E8ECEA]">
          <div>
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#16A36A]" />
              <h2 className="text-base sm:text-lg font-bold text-[#123D2B]">
                {so ? '1. Cuntada Maanta' : '1. Today’s Meals'}
              </h2>
              <span className="text-xs font-semibold text-[#DC2626]">
                {so ? '(Muhiim)' : '(Required)'}
              </span>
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
            <p className="text-xs text-[#5C6B63] mt-0.5">
              {so
                ? 'Qadarka qorshaha FitPlan wuu xiran yahay. Hoos waxaad ku qori kartaa qadarka aad dhab ahaan cuntay si sax ah.'
                : 'FitPlan’s prescribed portion is locked. Log the actual grams you consumed below without changing the prescribed plan.'}
            </p>
          </div>
        </div>

        <div className="mt-4 divide-y divide-[#E8ECEA]">
          {mealSlotsToRender.map(({ slot, entry, timeRange }) => {
            const consumedRec = todayTracker.consumedMeals?.[slot];
            const slotBoolKey = slot === 'snack' ? 'snacks' : slot;
            const isChecked = Boolean(todayTracker[slotBoolKey]);

            return (
              <div key={slot} className="py-4 first:pt-1 last:pb-1 space-y-3">
                <div className="flex flex-col gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-semibold text-[#5C6B63]">
                      {so ? SLOT_LABELS[slot].so : SLOT_LABELS[slot].en} · {timeRange}
                    </div>
                    {entry ? (
                      <>
                        <div className="text-base font-bold text-[#123D2B]">{entry.title}</div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569] font-mono-tabular">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#123D2B]">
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
                      <div className="text-sm font-semibold text-[#475569]">
                        {so ? 'Cunto dooro.' : 'Choose a food.'}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {snapshot.selectionMode === 'my_food_choice' ? (
                      <button
                        type="button"
                        onClick={() => onOpenMealReplacement(slot)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAF8] text-[#123D2B] text-xs font-bold whitespace-nowrap"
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
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#FFFBEB] text-[#123D2B] text-xs font-bold whitespace-nowrap"
                        >
                          {so ? 'Ma heli karo?' : 'Not available?'}
                        </button>
                      )
                    )}
                    {entry && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isChecked) {
                            handleConsumedGramsChange(slot, entry, entry.totalGrams);
                          } else {
                            handleConsumedGramsChange(slot, entry, 0);
                          }
                        }}
                        className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                          isChecked
                            ? 'bg-[#16A36A] text-white'
                            : 'bg-[#123D2B] text-white hover:bg-[#19354F]'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                        <span>{isChecked ? (so ? 'Waan cunay' : 'Logged') : (so ? 'Calaamadee' : 'Mark eaten')}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Clearly separated Actual Consumed Grams input (tracking only, never edits prescribed plan!) */}
                {entry && (
                  <div className="rounded-xl bg-[#F8FAF8] px-3 py-3 flex flex-col gap-2.5">
                    <div>
                      <label
                        htmlFor={`consumed-grams-${slot}`}
                        className="text-xs font-bold text-[#123D2B] block"
                      >
                        {so ? 'Qadarka aad dhab ahaan cuntay (garaam):' : 'Actual amount consumed (grams):'}
                      </label>
                      <span className="text-[11px] text-[#5C6B63]">
                        {so
                          ? 'Kani waa diiwaangelintaada dhabta ah — ma beddelayo qadarka qorshaha FitPlan.'
                          : 'For your personal tracking only — never overrides FitPlan’s prescribed portion.'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        id={`consumed-grams-${slot}`}
                        type="number"
                        min={0}
                        max={2000}
                        step={5}
                        value={consumedRec ? consumedRec.consumedGrams : isChecked ? entry.totalGrams : 0}
                        onChange={(e) =>
                          handleConsumedGramsChange(slot, entry, Math.max(0, Number(e.target.value) || 0))
                        }
                        className="w-24 min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-center text-sm font-bold font-mono-tabular text-[#123D2B]"
                      />
                      <span className="text-xs font-semibold text-[#475569]">g</span>
                      {consumedRec && (
                        <span className="text-xs font-mono-tabular text-[#16A36A] font-semibold whitespace-nowrap">
                          = {consumedRec.consumedKcal} kcal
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
      <WellnessCard
        id="checkin-section-water"
        className={missingSet.has('water') ? 'border-[#FCA5A5] ring-1 ring-[#FECACA]' : ''}
      >
        <div className="flex flex-col gap-3.5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Droplets className="w-4 h-4 text-[#0284C7]" />
              <h2 className="text-base sm:text-lg font-bold text-[#123D2B]">
                {so ? '2. Biyaha Maanta' : '2. Water Intake'}
              </h2>
              <span className="text-xs font-semibold text-[#DC2626]">{so ? '(Muhiim)' : '(Required)'}</span>
            </div>
            <p className="text-xs text-[#5C6B63]">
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
              className="min-h-[44px] min-w-[44px] rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAF8] flex items-center justify-center text-[#123D2B]"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="text-center min-w-[110px]">
              <div className="text-xl font-extrabold text-[#123D2B] font-mono-tabular">
                {checkin.waterGlasses} {so ? 'koob' : 'cups'}
              </div>
              <div className="text-xs text-[#5C6B63] font-mono-tabular">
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
      <WellnessCard
        id="checkin-section-workout"
        className={missingSet.has('workout') ? 'border-[#FCA5A5] ring-1 ring-[#FECACA]' : ''}
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-[#123D2B]">
              {so ? '3. Xaaladda Jimicsiga Maanta' : '3. Today’s Workout Status'}
            </h2>
            <span className="text-xs font-semibold text-[#DC2626]">{so ? '(Muhiim)' : '(Required)'}</span>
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
                      : 'bg-white border-[#CBD5E1] text-[#123D2B] hover:bg-[#F8FAF8]'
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
      <WellnessCard
        id="checkin-section-recovery"
        className={
          missingSet.has('fatigue') || missingSet.has('recovery')
            ? 'border-[#FCA5A5] ring-1 ring-[#FECACA]'
            : ''
        }
      >
        <div className="space-y-5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#123D2B]">
                {so ? '4. Daalka, Tamarta & Soo Kabashada' : '4. Fatigue, Energy & Recovery'}
              </h2>
              <span className="text-xs font-semibold text-[#DC2626]">{so ? '(Muhiim)' : '(Required)'}</span>
            </div>
            <p className="text-xs text-[#5C6B63] mt-1">
              {so
                ? 'FitPlan wuxuu xogtan u adeegsadaa inuu si badbaado leh kuugu habeeyo culeyska jimicsiga.'
                : 'FitPlan uses this feedback to safely adjust your workout intensity and recovery.'}
            </p>
          </div>

          {/* Fatigue 1-5 */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#123D2B]">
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
                      ? 'bg-[#123D2B] border-[#123D2B] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#123D2B] hover:bg-[#F8FAF8]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Recovery Status */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#123D2B]">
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
                      : 'bg-white border-[#CBD5E1] text-[#123D2B] hover:bg-[#F8FAF8]'
                  }`}
                >
                  {so ? opt.so : opt.en}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Energy & Soreness quick scales */}
          <div className="grid grid-cols-1 gap-4 pt-2 border-t border-[#E8ECEA]">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#475569]">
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
                        ? 'bg-[#123D2B] border-[#123D2B] text-white'
                        : 'bg-white border-[#CBD5E1] text-[#123D2B]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#475569]">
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
                        ? 'bg-[#123D2B] border-[#123D2B] text-white'
                        : 'bg-white border-[#CBD5E1] text-[#123D2B]'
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

      {/* Section 5: Sleep (Required) & Optional Weight / Note */}
      <WellnessCard
        id="checkin-section-sleep"
        className={missingSet.has('sleep') ? 'border-[#FCA5A5] ring-1 ring-[#FECACA]' : ''}
      >
        <div className="grid grid-cols-1 gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Moon className="w-4 h-4 text-[#123D2B]" />
              <h2 className="text-base font-bold text-[#123D2B]">
                {so ? '5. Hurdada' : '5. Sleep'}
              </h2>
              <span className="text-xs font-semibold text-[#DC2626]">{so ? '(Muhiim)' : '(Required)'}</span>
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
                className="w-28 min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-sm font-bold font-mono-tabular text-[#123D2B]"
              />
              <span className="text-xs font-semibold text-[#475569]">{so ? 'saacadood' : 'hours'}</span>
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
                      ? 'bg-[#123D2B] border-[#123D2B] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#123D2B]'
                  }`}
                >
                  {so ? q.so : q.en}
                </button>
              ))}
            </div>
            {onOpenGoogleSleep && (
              <div className="pt-2.5 border-t border-[#E8ECEA] space-y-2">
                {todayTracker.sleepSource === 'google_fit' && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EFFAF4] border border-[#BCE6D1] text-[11px] font-bold text-[#123D2B]">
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
                      ? 'bg-[#EFFAF4] border-[#16A36A] text-[#123D2B] hover:bg-[#DCF5E7]'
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

          {/* Optional Weight (never required daily) */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#123D2B]">
                {so ? 'Miisaanka Maanta' : 'Today’s Weight'}
              </h2>
              <span className="text-xs font-medium text-[#5C6B63]">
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
                className="w-32 min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-sm font-bold font-mono-tabular text-[#123D2B]"
              />
              <span className="text-xs font-semibold text-[#475569]">kg</span>
            </div>
            <p className="text-xs text-[#5C6B63] leading-relaxed">
              {so
                ? 'Isbeddelka yar ee maalinlaha ah ee miisaanku waa caadi (biyo & cunto) — waxba kama dhigna inuu dufanku kordhay ama yaraaday.'
                : 'Small daily weight fluctuations are normal water shifts, not fat gain or loss.'}
            </p>
          </div>
        </div>
      </WellnessCard>

      {/* Primary Save Button */}
      <div className="flex flex-col gap-3 pt-1">
        <p className="text-xs text-[#5C6B63]">
          {so
            ? 'Marka aad buuxiso dhammaan 6-da qodob ee muhiimka ah, digniinta cas si otomaatig ah ayay u baxdaa.'
            : 'Once all 6 required fields are completed, the red warning clears automatically.'}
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
