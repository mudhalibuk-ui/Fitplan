import React from 'react';
import { BatteryCharging, Droplets, Dumbbell, Flame, Moon, Zap } from 'lucide-react';
import type { AppLanguage } from '../../lib/customerStore';
import type { AdaptedDailyWorkoutPlan } from '../../lib/fitplanSmartExperience';

interface EnergyRecoveryCardProps {
  lang: AppLanguage;
  sleepHours: number;
  waterGlasses: number;
  waterTargetGlasses: number;
  consumedKcal: number;
  targetKcal: number;
  consumedProteinG: number;
  targetProteinG: number;
  adaptedWorkout: AdaptedDailyWorkoutPlan;
}

export function EnergyRecoveryCard({
  lang,
  sleepHours,
  waterGlasses,
  waterTargetGlasses,
  consumedKcal,
  targetKcal,
  consumedProteinG,
  targetProteinG,
  adaptedWorkout,
}: EnergyRecoveryCardProps) {
  const so = lang === 'so';

  const sleepPct = sleepHours > 0 ? Math.min(100, Math.round((sleepHours / 7.5) * 100)) : 0;
  const waterPct = Math.min(100, Math.round((waterGlasses / Math.max(1, waterTargetGlasses)) * 100));
  const fuelRatio = targetKcal > 0 ? consumedKcal / targetKcal : 0;
  const proteinPct = targetProteinG > 0 ? Math.min(100, Math.round((consumedProteinG / targetProteinG) * 100)) : 0;
  const fuelPct =
    consumedKcal === 0
      ? 0
      : fuelRatio >= 0.45 && fuelRatio <= 1.12
        ? Math.min(100, Math.round(proteinPct * 0.6 + 40))
        : fuelRatio > 1.12
          ? 65
          : Math.round(fuelRatio * 100);

  const recoveryReadinessPct =
    adaptedWorkout.adaptationMode === 'safety_stop'
      ? 30
      : adaptedWorkout.adaptationMode === 'recovery_day'
        ? 85
        : adaptedWorkout.adaptationMode === 'reduced_intensity'
          ? 75
          : 95;

  const hasInputs = sleepHours > 0 || waterGlasses > 0 || consumedKcal > 0;
  const energyScore = hasInputs
    ? Math.round(sleepPct * 0.35 + waterPct * 0.25 + fuelPct * 0.2 + recoveryReadinessPct * 0.2)
    : 0;

  // Pick 1 clear, science-backed Somali/English vitality tip for TODAY
  let tipSo =
    'Geli hurdadaada, biyahaaga, iyo quraacdaada maanta si FitPlan u xisaabiyo Tamarta & Soo Kabashadaada (Energy Score).';
  let tipEn =
    'Log today’s sleep, water, and meals so FitPlan can calculate your real Energy & Recovery Score.';

  if (hasInputs) {
    if (sleepHours > 0 && sleepHours < 6.5) {
      tipSo = `Hurdadaadu (${sleepHours}h) way yareyd — Cortisol-ku wuu kici karaa. FitPlan wuxuu kuu fududeeyey jimicsiga maanta; caawa u seexo 7–8 saac si tamartaadu u buuxsanto.`;
      tipEn = `Sleep (${sleepHours}h) was short — today’s workout is auto-adjusted to protect your energy. Aim for 7–8h tonight.`;
    } else if (waterPct < 50) {
      tipSo = `70% daalka maalintii wuxuu ka yimaadaa biyo la’aan (${waterGlasses}/${waterTargetGlasses} koob). Cab 2 koob oo biyo ah (+ liin dhanaan yar) hadda si firfircoonidu u soo laabato.`;
      tipEn = `Most daytime fatigue comes from mild dehydration (${waterGlasses}/${waterTargetGlasses} cups). Drink 2 glasses of water with lemon now.`;
    } else if (adaptedWorkout.cyclePhase === 'active_recovery') {
      tipSo =
        'Maanta waa Nasiino Firfircoon (Active Recovery): murqahaagu maanta ayey dhismaan — 20–30 daqiiqo oo socod deggan ah iyo burootiin ku filan ayaa tamarta kordhiya.';
      tipEn =
        'Today is Active Recovery: muscles rebuild during rest — a 20–30 min brisk walk plus steady protein restores full energy.';
    } else if (adaptedWorkout.cyclePhase === 'deload') {
      tipSo =
        'Isbuuca 4aad (Deload): culeyska waxaa laga dhimay 1 set si murqaha iyo neerfuhu u nastaan, isbuuca xigana xoog cusub ku soo laabato.';
      tipEn =
        'Week 4 Deload: slightly lighter sets let your muscles and nervous system recharge for stronger gains next week.';
    } else if (consumedKcal > 0 && proteinPct < 50) {
      tipSo =
        'Burootiinkaagu weli wuu hooseeyaa — ku dar ukun, digaag, kalluun ama digir cuntada xigta si sonkorta dhiiggu u degto gaajaduna u yaraato.';
      tipEn =
        'Protein is still low today — prioritize eggs, chicken, fish, or beans at your next meal for steady energy and satiety.';
    } else {
      tipSo =
        'Tamartaada & soo kabashadaadu way dheellitiran yihiin maanta! Waxaad diyaar u tahay jimicsi tayo leh (Progressive Overload) iyo gubasho dufan oo nadiif ah.';
      tipEn =
        'Your energy & recovery are well balanced today — you are primed for a crisp workout and steady transformation!';
    }
  }

  return (
    <section
      aria-label={so ? 'Tamarta & Soo Kabashada Maanta' : 'Today’s Energy & Recovery'}
      className="rounded-3xl bg-white dark:bg-[#11201A] border border-[#DCE6DF] dark:border-[#243B31] p-4 sm:p-5 space-y-4 shadow-[0_6px_22px_-12px_rgba(18,61,43,0.16)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0D2B1F] to-[#16A36A] text-[#FDE68A] flex items-center justify-center shrink-0">
            <BatteryCharging className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#16A36A] dark:text-[#34D399]">
              {so ? 'CILMI & FIRFIRCOONI · FITPLAN' : 'SCIENCE & VITALITY · FITPLAN'}
            </div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF] leading-snug truncate">
              {so ? 'Tamarta & Soo Kabashada Maanta' : 'Energy & Recovery Score'}
            </h2>
          </div>
        </div>

        <div className="text-right shrink-0 font-mono-tabular">
          <div className="text-xl font-extrabold text-[#123D2B] dark:text-[#FDE68A] leading-none">
            {hasInputs ? `${energyScore}` : '—'}
            <span className="text-xs font-bold text-[#5C6B63] dark:text-[#98B2A6]">/100</span>
          </div>
          {adaptedWorkout.cycleBadgeSo && (
            <div className="text-[10px] font-bold text-[#16A36A] dark:text-[#34D399] mt-1">
              {so ? adaptedWorkout.cycleBadgeSo : adaptedWorkout.cycleBadgeEn}
            </div>
          )}
        </div>
      </div>

      {/* 4 Scientific Micro-Metrics (Hairline Divided) */}
      <div className="grid grid-cols-4 divide-x divide-[#E4EAE6] dark:divide-[#243B31] rounded-2xl bg-[#F7FAF8] dark:bg-[#0D1A14] border border-[#E4EAE6] dark:border-[#243B31] py-2.5 text-center font-mono-tabular">
        <div className="px-1.5">
          <Moon className="w-3.5 h-3.5 mx-auto text-[#123D2B] dark:text-[#E8B86D]" />
          <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF] mt-1">
            {sleepHours > 0 ? `${sleepHours}h` : '—'}
          </div>
          <div className="text-[9px] font-sans text-[#5C6B63] dark:text-[#98B2A6]">
            {so ? 'Hurdo' : 'Sleep'}
          </div>
        </div>
        <div className="px-1.5">
          <Droplets className="w-3.5 h-3.5 mx-auto text-[#0284C7] dark:text-[#38BDF8]" />
          <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF] mt-1">
            {waterPct}%
          </div>
          <div className="text-[9px] font-sans text-[#5C6B63] dark:text-[#98B2A6]">
            {so ? 'Biyo' : 'Water'}
          </div>
        </div>
        <div className="px-1.5">
          <Flame className="w-3.5 h-3.5 mx-auto text-[#D49A45]" />
          <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF] mt-1">
            {consumedProteinG}g
          </div>
          <div className="text-[9px] font-sans text-[#5C6B63] dark:text-[#98B2A6]">
            {so ? 'Borotiin' : 'Protein'}
          </div>
        </div>
        <div className="px-1.5">
          <Dumbbell className="w-3.5 h-3.5 mx-auto text-[#16A36A] dark:text-[#34D399]" />
          <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF] mt-1">
            {adaptedWorkout.cycleWeek ? `W${adaptedWorkout.cycleWeek}` : 'Std'}
          </div>
          <div className="text-[9px] font-sans text-[#5C6B63] dark:text-[#98B2A6]">
            {adaptedWorkout.cyclePhase === 'deload'
              ? 'Deload'
              : adaptedWorkout.cyclePhase === 'active_recovery'
                ? so
                  ? 'Nasiino'
                  : 'Rest'
                : so
                  ? 'Wareeg'
                  : 'Cycle'}
          </div>
        </div>
      </div>

      {/* Actionable Vitality Tip */}
      <div className="rounded-xl bg-[#EFFAF4] dark:bg-[#142D23] border border-[#CDEBD9] dark:border-[#1E523B] px-3.5 py-2.5 flex items-start gap-2 text-[11px] sm:text-xs text-[#123D2B] dark:text-[#D1EFE1] leading-relaxed">
        <Zap className="w-4 h-4 text-[#16A36A] dark:text-[#FDE68A] shrink-0 mt-0.5" />
        <span>{so ? tipSo : tipEn}</span>
      </div>
    </section>
  );
}
