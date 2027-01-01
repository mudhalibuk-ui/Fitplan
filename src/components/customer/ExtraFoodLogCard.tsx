import React, { useState } from 'react';
import { AlertTriangle, Flame, Plus, ShieldAlert } from 'lucide-react';
import type { AppLanguage } from '../../lib/customerStore';

export interface ExtraFoodLogPayload {
  nameSo: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

interface ExtraFoodLogCardProps {
  lang: AppLanguage;
  targetDailyCalories: number;
  consumedCaloriesToday: number;
  offPlanCountToday?: number;
  offPlanKcalToday?: number;
  onLogExtraFood: (payload: ExtraFoodLogPayload) => void;
}

interface ExtraPreset {
  id: string;
  nameSo: string;
  nameEn: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

const EXTRA_PRESETS: ExtraPreset[] = [
  { id: 'shaah_sonkor', nameSo: 'Shaah + Sonkor (1 koob)', nameEn: 'Sweetened Tea (1 cup)', kcal: 70, proteinG: 1, carbsG: 15, fatG: 1 },
  { id: 'sambuus', nameSo: 'Sambuus (1 xabo)', nameEn: 'Samosa (1 pc)', kcal: 150, proteinG: 5, carbsG: 16, fatG: 7 },
  { id: 'buskud', nameSo: 'Buskud (3 xabo)', nameEn: 'Biscuits (3 pcs)', kcal: 140, proteinG: 2, carbsG: 22, fatG: 5 },
  { id: 'rooti_saliid', nameSo: 'Rooti / Muufo dheeri ah', nameEn: 'Extra Bread / Muufo', kcal: 210, proteinG: 6, carbsG: 36, fatG: 4 },
  { id: 'sharaab_warshad', nameSo: 'Sharaab Warshadaysan (1 dhalo)', nameEn: 'Soda / Packaged Juice', kcal: 155, proteinG: 0, carbsG: 39, fatG: 0 },
  { id: 'macmacaan', nameSo: 'Macmacaan / Keeg / Xalwo', nameEn: 'Sweets / Cake / Halwa', kcal: 230, proteinG: 3, carbsG: 32, fatG: 10 },
];

export function ExtraFoodLogCard({
  lang,
  targetDailyCalories,
  consumedCaloriesToday,
  offPlanCountToday = 0,
  offPlanKcalToday = 0,
  onLogExtraFood,
}: ExtraFoodLogCardProps) {
  const so = lang === 'so';
  const [expanded, setExpanded] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customKcal, setCustomKcal] = useState('150');
  const [feedback, setFeedback] = useState<{ msg: string; overBy: number } | null>(null);

  const handleLog = (item: ExtraFoodLogPayload) => {
    onLogExtraFood(item);
    const nextTotal = Math.round(consumedCaloriesToday + item.kcal);
    const overBy = Math.max(0, nextTotal - targetDailyCalories);
    setFeedback({
      msg: so
        ? `"${item.nameSo}" (+${item.kcal} kcal) waxaa loo diiwaangeliyey WAX KA BAXSAN JADWALKA.`
        : `"${item.nameSo}" (+${item.kcal} kcal) recorded as OFF-PLAN.`,
      overBy,
    });
    setCustomName('');
    window.setTimeout(() => setFeedback(null), 6500);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customName.trim();
    const cleanKcal = Math.max(10, Math.min(2000, Math.round(Number(customKcal) || 0)));
    if (!cleanName || cleanKcal <= 0) return;
    const estP = Math.round((cleanKcal * 0.14) / 4);
    const estC = Math.round((cleanKcal * 0.56) / 4);
    const estF = Math.round((cleanKcal * 0.30) / 9);
    handleLog({
      nameSo: cleanName,
      kcal: cleanKcal,
      proteinG: estP,
      carbsG: estC,
      fatG: estF,
    });
  };

  const remainingKcal = Math.max(0, targetDailyCalories - Math.round(consumedCaloriesToday));
  const overKcal = Math.max(0, Math.round(consumedCaloriesToday) - targetDailyCalories);
  const adherenceImpactPct = Math.max(
    40,
    100 - offPlanCountToday * 15 - (overKcal > 150 ? Math.min(25, Math.round(overKcal / 25)) : 0),
  );
  const hasOffPlan = offPlanCountToday > 0 || offPlanKcalToday > 0;

  return (
    <section
      aria-label={so ? 'Wax Ka Baxsan Jadwalka (Digniin)' : 'Off-Plan Food Accountability Log'}
      className={`rounded-2xl overflow-hidden border transition ${
        hasOffPlan
          ? 'bg-[#FFFDF9] dark:bg-[#1B1612] border-[#E8B86D] dark:border-[#6B4B19]'
          : 'bg-white dark:bg-[#11201A] border-[#DCE6DF] dark:border-[#243B31]'
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7F2] dark:hover:bg-[#19231E] transition min-h-[58px]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              hasOffPlan
                ? 'bg-[#FEF2F2] dark:bg-[#3A1616] border-[#FECACA] dark:border-[#7F1D1D] text-[#DC2626] dark:text-[#FCA5A5]'
                : 'bg-[#FDF8EE] dark:bg-[#2A2213] border-[#F3DFA8] dark:border-[#4B3A18] text-[#B47A1D] dark:text-[#E8B86D]'
            }`}
          >
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                {so ? 'Wax Ka Baxsan Jadwalka (Digniin)' : 'Off-Plan Food (Accountability)'}
              </span>
              {hasOffPlan ? (
                <span className="text-[10px] font-extrabold font-mono-tabular px-2 py-0.5 rounded-md bg-[#FEF2F2] dark:bg-[#3A1616] text-[#B91C1C] dark:text-[#FCA5A5]">
                  {so
                    ? `${offPlanCountToday}× · +${offPlanKcalToday} kcal · Raacitaan ${adherenceImpactPct}%`
                    : `${offPlanCountToday}× · +${offPlanKcalToday} kcal · ${adherenceImpactPct}%`}
                </span>
              ) : (
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-[#EFFAF4] dark:bg-[#143025] text-[#15803D] dark:text-[#6EE7B7]">
                  {so ? '100% Raacitaan Maanta' : '100% On Plan Today'}
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] mt-0.5 truncate">
              {so
                ? 'Haddii aad qalad u cuntay wax ka baxsan jadwalka, si daacad ah halkan ugu qor — Mentorkaaga ayaa la socda.'
                : 'Only log unplanned off-plan slips here so your adherence score & Mentor stay accurate.'}
            </div>
          </div>
        </div>
        <span className="min-h-[34px] px-3 rounded-xl bg-[#F2F6F3] dark:bg-[#172C24] text-[#123D2B] dark:text-[#ECF4EF] text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
          <Plus className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-45' : ''}`} />
          <span>{expanded ? (so ? 'Xir' : 'Close') : so ? 'Qor Qalad' : 'Log Slip'}</span>
        </span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-[#EDF2EE] dark:border-[#20362D] space-y-3.5">
          {/* Strict Responsibility Warning Banner */}
          <div className="rounded-xl bg-[#FEF2F2] dark:bg-[#2F1515] border border-[#FECACA] dark:border-[#7F1D1D]/70 px-3.5 py-2.5 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#DC2626] dark:text-[#FCA5A5] shrink-0 mt-0.5" />
            <div className="text-[11px] leading-relaxed text-[#7F1D1D] dark:text-[#FECACA]">
              <strong className="font-extrabold">
                {so ? 'Xeerka Mas’uuliyadda Jadwalka:' : 'Plan Accountability Rule:'}
              </strong>{' '}
              {so
                ? 'Natiijadaadu waxay ku xiran tahay raacidda jadwalka. Wax kasta oo ka baxsan jadwalka adigaa mas’uul ka ah, waxayna hoos u dhigaan dhibcahaaga raacitaanka (Adherence %) — waxaana toos u arkaya Mentorkaaga.'
                : 'Your transformation depends on following the plan. Anything eaten off-plan is your personal responsibility, lowers your Adherence %, and is flagged to your Mentor.'}
            </div>
          </div>

          {/* Live Daily Budget & Adherence Status */}
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#5C6B63] dark:text-[#98B2A6]">
            <span>
              {so
                ? `La cunay: ${Math.round(consumedCaloriesToday)} / ${targetDailyCalories} kcal`
                : `Logged: ${Math.round(consumedCaloriesToday)} / ${targetDailyCalories} kcal`}
            </span>
            <span className={overKcal > 0 ? 'font-bold text-[#DC2626] dark:text-[#FCA5A5]' : 'font-bold text-[#16A36A] dark:text-[#34D399]'}>
              {overKcal > 0
                ? so
                  ? `+${overKcal} kcal dhaafay target-ka`
                  : `+${overKcal} kcal over target`
                : so
                  ? `${remainingKcal} kcal haray`
                  : `${remainingKcal} kcal left`}
            </span>
          </div>

          {/* 1-Tap Off-Plan Presets */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-[#123D2B] dark:text-[#C5D8CE]">
              {so ? 'Haddii aad qalad u cuntay mid ka mid ah kuwan:' : 'Common off-plan slips (1-tap):'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {EXTRA_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    handleLog({
                      nameSo: so ? p.nameSo : p.nameEn,
                      kcal: p.kcal,
                      proteinG: p.proteinG,
                      carbsG: p.carbsG,
                      fatG: p.fatG,
                    })
                  }
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E4EAE6] dark:border-[#243B31] bg-[#F8FAF8] dark:bg-[#14231C] hover:border-[#DC2626]/60 text-left flex items-center justify-between gap-2 transition"
                >
                  <span className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF] truncate">
                    {so ? p.nameSo : p.nameEn}
                  </span>
                  <span className="text-[11px] font-extrabold font-mono-tabular text-[#B91C1C] dark:text-[#FCA5A5] whitespace-nowrap shrink-0">
                    +{p.kcal} kcal
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Off-Plan Food Input */}
          <form onSubmit={handleCustomSubmit} className="space-y-2 pt-2 border-t border-[#EDF2EE] dark:border-[#20362D]">
            <div className="text-[11px] font-bold text-[#123D2B] dark:text-[#C5D8CE]">
              {so ? 'Ama qor cunto kale oo ka baxsan jadwalka:' : 'Or enter another off-plan item:'}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={so ? 'Tusaale: Pizza, bariis dheeri ah, macmacaan...' : 'e.g. Pastry, extra rice, fast food...'}
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] text-xs font-semibold text-[#123D2B] dark:text-[#ECF4EF]"
              />
              <div className="flex items-center gap-2">
                <div className="relative w-28 shrink-0">
                  <input
                    type="number"
                    min={10}
                    max={2000}
                    step={10}
                    value={customKcal}
                    onChange={(e) => setCustomKcal(e.target.value)}
                    aria-label="Calories"
                    className="w-full min-h-[44px] pl-3 pr-10 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] text-xs font-extrabold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#5C6B63] dark:text-[#98B2A6]">
                    kcal
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={!customName.trim()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>{so ? 'Diiwaangeli' : 'Record'}</span>
                </button>
              </div>
            </div>
          </form>

          {feedback && (
            <div className="rounded-xl px-3 py-2.5 text-xs space-y-1 border bg-[#FEF2F2] dark:bg-[#2F1515] border-[#FECACA] dark:border-[#7F1D1D] text-[#7F1D1D] dark:text-[#FECACA]">
              <div className="font-extrabold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{feedback.msg}</span>
              </div>
              <p className="text-[11px] leading-snug">
                {feedback.overBy > 0
                  ? so
                    ? `Target-ka maanta waxaad dhaaftay ~${feedback.overBy} kcal. Ku soo noqo jadwalka hadda: samee 20 daqiiqo oo socod degdeg ah, biyaha badi, cashadana fududee.`
                    : `You are ~${feedback.overBy} kcal over today's target. Get right back on track: add a 20-min brisk walk and keep dinner light.`
                  : so
                    ? 'Waa laguu diiwaangeliyey. Fadlan cuntooyinka haray ee maanta si adag ugu dheg jadwalkaaga si aadan u dhaafin kalooriga.'
                    : 'Logged honestly. Stick strictly to your remaining planned meals today so your daily goal stays protected.'}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
