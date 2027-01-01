import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Footprints,
  Ruler,
  Scale,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AppLanguage } from '../../lib/customerStore';
import type { ExtendedDayTrackerEntry } from '../../lib/fitplanSmartExperience';

export interface WeeklyCheckinSubmitPayload {
  weightKg: number;
  waistCm: number | null;
  stepsCount: number | null;
}

interface WeeklyCheckInAutoAdjustCardProps {
  lang: AppLanguage;
  userGoal?: string;
  targetDailyCalories: number;
  appliedCalorieAdjustmentKcal: number;
  allTrackers: Record<string, ExtendedDayTrackerEntry>;
  todayDayNum: number;
  currentWeightKg: number | null;
  onSaveWeeklyCheckin: (payload: WeeklyCheckinSubmitPayload) => void;
  onApplyCalorieAdjustment: (deltaKcal: number) => void;
}

export function WeeklyCheckInAutoAdjustCard({
  lang,
  userGoal = 'fitness',
  targetDailyCalories,
  appliedCalorieAdjustmentKcal,
  allTrackers,
  todayDayNum,
  currentWeightKg,
  onSaveWeeklyCheckin,
  onApplyCalorieAdjustment,
}: WeeklyCheckInAutoAdjustCardProps) {
  const so = lang === 'so';
  const goalLower = (userGoal || '').toLowerCase();
  const isLossGoal = /loss|dhim|yar|cut|baruur/.test(goalLower);
  const isGainGoal = /gain|kordh|dhis|bulk|murq/.test(goalLower);

  const history = useMemo(() => {
    const entries = Object.entries(allTrackers || {})
      .map(([k, v]) => ({ dayNum: Number(k) || 0, entry: v }))
      .filter((x) => x.dayNum > 0 && x.dayNum <= Math.max(1, todayDayNum) && x.entry)
      .sort((a, b) => a.dayNum - b.dayNum);

    const weightPoints = entries
      .filter((x) => typeof x.entry.dailyCheckin?.weightKg === 'number' && x.entry.dailyCheckin.weightKg > 25)
      .map((x) => ({
        dayNum: x.dayNum,
        dateIso: x.entry.dateIso || x.entry.dailyCheckin?.dateIso || '',
        weightKg: Number(x.entry.dailyCheckin?.weightKg),
      }));

    const waistPoints = entries
      .filter((x) => typeof x.entry.waistCm === 'number' && x.entry.waistCm >= 40)
      .map((x) => ({
        dayNum: x.dayNum,
        dateIso: x.entry.dateIso || '',
        waistCm: Number(x.entry.waistCm),
      }));

    // Adherence over last 14 days
    const recent14 = entries.filter((x) => x.dayNum > Math.max(0, todayDayNum - 14));
    let totalDays = 0;
    let scoreSum = 0;
    let offPlanDays = 0;
    for (const r of recent14) {
      const e = r.entry;
      const hasAny =
        Boolean(e.breakfast || e.lunch || e.dinner || e.workout) ||
        (e.waterGlasses || 0) > 0 ||
        (e.sleepHours || 0) > 0;
      if (!hasAny) continue;
      totalDays += 1;
      const mealsDone = [e.breakfast, e.lunch, e.dinner].filter(Boolean).length;
      const mealPts = Math.min(1, mealsDone / 3) * 55;
      const habitPts = (e.workout ? 20 : 0) + ((e.sleepHours || 0) >= 6.5 ? 15 : 0) + ((e.waterGlasses || 0) >= 6 ? 10 : 0);
      const penalty = Math.min(35, (Number(e.offPlanCount) || 0) * 15);
      if ((Number(e.offPlanCount) || 0) > 0) offPlanDays += 1;
      scoreSum += Math.max(0, Math.min(100, Math.round(mealPts + habitPts - penalty)));
    }
    const adherence14Pct = totalDays > 0 ? Math.round(scoreSum / totalDays) : 0;

    const latestWeight = weightPoints[weightPoints.length - 1] || null;
    const prevWeight =
      weightPoints.length >= 2
        ? weightPoints.find((pt) => latestWeight && latestWeight.dayNum - pt.dayNum >= 6) ||
          weightPoints[weightPoints.length - 2]
        : null;
    const weightDeltaKg =
      latestWeight && prevWeight
        ? Math.round((latestWeight.weightKg - prevWeight.weightKg) * 10) / 10
        : null;
    const daySpan = latestWeight && prevWeight ? latestWeight.dayNum - prevWeight.dayNum : 0;

    const latestWaist = waistPoints[waistPoints.length - 1] || null;
    const prevWaist = waistPoints.length >= 2 ? waistPoints[waistPoints.length - 2] : null;
    const waistDeltaCm =
      latestWaist && prevWaist
        ? Math.round((latestWaist.waistCm - prevWaist.waistCm) * 10) / 10
        : null;

    // Scientific Auto-Adjust recommendation (Pillar 5)
    let recommendation: {
      status: 'needs_data' | 'on_track' | 'improve_adherence' | 'adjust_down' | 'adjust_up';
      suggestedDeltaKcal: number;
      titleSo: string;
      titleEn: string;
      bodySo: string;
      bodyEn: string;
    };

    if (weightDeltaKg === null || totalDays < 5) {
      recommendation = {
        status: 'needs_data',
        suggestedDeltaKcal: 0,
        titleSo: 'Cabbirka Todobaadlaha ah Bilow',
        titleEn: 'Start Weekly Check-In',
        bodySo:
          'Geli miisaankaaga & wareegga calooshaada hal mar todobaadkii (subaxdii quraacda ka hor). Marka 2 cabbir oo isku xiga la helo, FitPlan si cilmiyeed ayuu kuu sheegayaa haddii kalooriga wax laga beddelayo.',
        bodyEn:
          'Log your morning weight & waist once per week. Once 2 check-ins are recorded, FitPlan scientifically evaluates whether to adjust your calories.',
      };
    } else if (adherence14Pct < 80) {
      recommendation = {
        status: 'improve_adherence',
        suggestedDeltaKcal: 0,
        titleSo: `Raacitaanku waa ${adherence14Pct}% — Ha Beddelin Kalooriga`,
        titleEn: `Adherence is ${adherence14Pct}% — Keep Target`,
        bodySo:
          offPlanDays > 0
            ? `2-dii todobaad ee la soo dhaafay waxaad jadwalka ka baxday ${offPlanDays} maalin. Cilmi ahaan kalooriga lama beddelo ilaa raacitaanku gaaro ≥85%. Diiradda saar jadwalkaaga hadda jira.`
            : 'Cilmi ahaan kalooriga lama beddelo ilaa raacitaanka jadwalku gaaro ugu yaraan 85%. Sii xooji cuntooyinka, biyaha iyo hurdada toddobaadkan.',
        bodyEn:
          'Scientifically, calories should only be adjusted when plan adherence is ≥85%. Focus on hitting your current plan consistently first.',
      };
    } else if (isLossGoal && weightDeltaKg >= -0.15 && (waistDeltaCm === null || waistDeltaCm >= -0.5) && daySpan >= 7) {
      recommendation = {
        status: 'adjust_down',
        suggestedDeltaKcal: -150,
        titleSo: 'Dib-u-Hagaajin Cilmiyeed: −150 kcal / Maalin',
        titleEn: 'Scientific Auto-Adjust: −150 kcal / Day',
        bodySo: `Raacitaankaagu wuu fiican yahay (${adherence14Pct}%), balse miisaanku ma dhaqaaqin (${weightDeltaKg > 0 ? '+' : ''}${weightDeltaKg} kg). Waxaa cilmi ahaan habboon in kalooriga maalinlaha ah laga jaro 150 kcal si dufanku u bilaabo gubashada.`,
        bodyEn: `Your adherence is strong (${adherence14Pct}%), yet weight stalled (${weightDeltaKg > 0 ? '+' : ''}${weightDeltaKg} kg). Reducing daily intake by 150 kcal restarts fat loss safely.`,
      };
    } else if (isGainGoal && weightDeltaKg <= 0.15 && daySpan >= 7) {
      recommendation = {
        status: 'adjust_up',
        suggestedDeltaKcal: 150,
        titleSo: 'Dib-u-Hagaajin Cilmiyeed: +150 kcal / Maalin',
        titleEn: 'Scientific Auto-Adjust: +150 kcal / Day',
        bodySo: `Raacitaankaagu waa ${adherence14Pct}% balse miisaanku ma kordhin (${weightDeltaKg > 0 ? '+' : ''}${weightDeltaKg} kg). Ku dar +150 kcal cunto nadiif ah maalin walba si murqaha iyo miisaanku u kordhaan.`,
        bodyEn: `Your adherence is ${adherence14Pct}%, yet weight hasn't climbed (${weightDeltaKg > 0 ? '+' : ''}${weightDeltaKg} kg). Adding +150 clean kcal/day drives steady lean gain.`,
      };
    } else {
      recommendation = {
        status: 'on_track',
        suggestedDeltaKcal: 0,
        titleSo: 'Jihada Isbeddelku Waa Sax (Sii Wad!)',
        titleEn: 'Transformation On Track (Keep Going!)',
        bodySo: `Raacitaankaagu waa ${adherence14Pct}% · Isbeddelka miisaanka: ${weightDeltaKg > 0 ? '+' : ''}${weightDeltaKg} kg${waistDeltaCm !== null ? ` · Caloosha: ${waistDeltaCm > 0 ? '+' : ''}${waistDeltaCm} cm` : ''}. Kaloorigaagu hadda wuu shaqaynayaa — wax ha ka beddelin!`,
        bodyEn: `Adherence ${adherence14Pct}% · Weight change: ${weightDeltaKg > 0 ? '+' : ''}${weightDeltaKg} kg${waistDeltaCm !== null ? ` · Waist: ${waistDeltaCm > 0 ? '+' : ''}${waistDeltaCm} cm` : ''}. Your current calorie target is working well — stay consistent!`,
      };
    }

    return {
      latestWeight,
      weightDeltaKg,
      latestWaist,
      waistDeltaCm,
      adherence14Pct,
      recommendation,
    };
  }, [allTrackers, todayDayNum, isLossGoal, isGainGoal]);

  const [weightInput, setWeightInput] = useState<string>(() =>
    history.latestWeight?.weightKg
      ? String(history.latestWeight.weightKg)
      : currentWeightKg
        ? String(currentWeightKg)
        : '',
  );
  const [waistInput, setWaistInput] = useState<string>(() =>
    history.latestWaist?.waistCm ? String(history.latestWaist.waistCm) : '',
  );
  const [stepsInput, setStepsInput] = useState<string>('7500');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Math.round(Number(weightInput) * 10) / 10;
    if (!Number.isFinite(w) || w < 25 || w > 250) return;
    const rawWaist = Number(waistInput);
    const cleanWaist =
      waistInput.trim() && Number.isFinite(rawWaist) && rawWaist >= 40 && rawWaist <= 200
        ? Math.round(rawWaist * 10) / 10
        : null;
    const rawSteps = Number(stepsInput);
    const cleanSteps =
      stepsInput.trim() && Number.isFinite(rawSteps) && rawSteps >= 500 && rawSteps <= 50000
        ? Math.round(rawSteps)
        : null;

    onSaveWeeklyCheckin({
      weightKg: w,
      waistCm: cleanWaist,
      stepsCount: cleanSteps,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 4500);
  };

  const rec = history.recommendation;

  return (
    <section
      aria-label={so ? 'Qiimeynta Todobaadlaha ah iyo Dib-u-Hagaajinta' : 'Weekly Check-In & Auto-Adjust'}
      className="rounded-3xl bg-white dark:bg-[#11201A] border border-[#DCE6DF] dark:border-[#243B31] shadow-[0_8px_28px_-14px_rgba(18,61,43,0.18)] overflow-hidden"
    >
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-[#071A12] via-[#0D2B1F] to-[#123D2B] px-5 py-4 text-white">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#E8B86D] flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{so ? 'TIIRKA 5AAD · QIIMEYNTA TODOBAAADKA' : 'PILLAR 5 · WEEKLY CHECK-IN'}</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-white mt-0.5 leading-snug">
              {so ? 'Cabbirka Todobaadlaha & Auto-Adjust' : 'Weekly Check-In & Auto-Adjust'}
            </h2>
            <p className="text-[11px] text-[#C5DDD2] mt-1 leading-relaxed">
              {so
                ? 'Subaxdii quraacda ka hor hal mar todobaadkii geli miisaankaaga iyo wareegga calooshaada (cm) si isbeddelkaagu u noqdo mid cilmiyeed oo la hubo.'
                : 'Log morning weight & waist circumference (cm) once a week for science-backed calorie adjustments.'}
            </p>
          </div>
          <div className="text-right shrink-0 font-mono-tabular">
            <div className="text-[10px] text-[#A8C8BA]">{so ? 'Target Hadda' : 'Active Target'}</div>
            <div className="text-base font-extrabold text-[#FDE68A]">{targetDailyCalories} kcal</div>
            {appliedCalorieAdjustmentKcal !== 0 && (
              <div className="text-[10px] font-bold text-[#6EE7B7]">
                ({appliedCalorieAdjustmentKcal > 0 ? '+' : ''}
                {appliedCalorieAdjustmentKcal} Auto-Adjust)
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {/* Current Trend Summary Strip (Hairline divided) */}
        <div className="grid grid-cols-3 divide-x divide-[#E4EAE6] dark:divide-[#243B31] rounded-2xl bg-[#F7FAF8] dark:bg-[#0D1A14] border border-[#E4EAE6] dark:border-[#243B31] py-3 font-mono-tabular">
          <div className="px-3 text-center">
            <div className="text-[10px] font-sans font-bold text-[#5C6B63] dark:text-[#98B2A6]">
              {so ? 'Miisaanka' : 'Weight'}
            </div>
            <div className="text-sm sm:text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF] mt-0.5">
              {history.latestWeight ? `${history.latestWeight.weightKg} kg` : '—'}
            </div>
            {history.weightDeltaKg !== null && (
              <div className="text-[10px] font-bold text-[#16A36A] dark:text-[#34D399]">
                {history.weightDeltaKg > 0 ? `+${history.weightDeltaKg}` : history.weightDeltaKg} kg
              </div>
            )}
          </div>

          <div className="px-3 text-center">
            <div className="text-[10px] font-sans font-bold text-[#5C6B63] dark:text-[#98B2A6]">
              {so ? 'Caloosha' : 'Waist'}
            </div>
            <div className="text-sm sm:text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF] mt-0.5">
              {history.latestWaist ? `${history.latestWaist.waistCm} cm` : '—'}
            </div>
            {history.waistDeltaCm !== null && (
              <div className="text-[10px] font-bold text-[#16A36A] dark:text-[#34D399]">
                {history.waistDeltaCm > 0 ? `+${history.waistDeltaCm}` : history.waistDeltaCm} cm
              </div>
            )}
          </div>

          <div className="px-3 text-center">
            <div className="text-[10px] font-sans font-bold text-[#5C6B63] dark:text-[#98B2A6]">
              {so ? 'Raacitaan 14d' : '14d Adherence'}
            </div>
            <div
              className={`text-sm sm:text-base font-extrabold mt-0.5 ${
                history.adherence14Pct >= 85
                  ? 'text-[#16A36A] dark:text-[#34D399]'
                  : history.adherence14Pct >= 65
                    ? 'text-[#D97706] dark:text-[#F5B041]'
                    : 'text-[#123D2B] dark:text-[#ECF4EF]'
              }`}
            >
              {history.adherence14Pct > 0 ? `${history.adherence14Pct}%` : '—'}
            </div>
            <div className="text-[10px] font-sans text-[#5C6B63] dark:text-[#98B2A6]">
              {so ? 'Yool ≥85%' : 'Goal ≥85%'}
            </div>
          </div>
        </div>

        {/* Customer Weekly Check-In Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-[#123D2B] dark:text-[#C5D8CE] flex items-center gap-1">
                <Scale className="w-3.5 h-3.5 text-[#16A36A]" />
                <span>{so ? 'Miisaanka (kg)' : 'Weight (kg)'}</span>
              </span>
              <input
                type="number"
                step="0.1"
                min={25}
                max={250}
                required
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                placeholder="74.5"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] text-sm font-extrabold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-[#123D2B] dark:text-[#C5D8CE] flex items-center gap-1">
                <Ruler className="w-3.5 h-3.5 text-[#D49A45]" />
                <span>{so ? 'Wareegga Caloosha (cm)' : 'Waist (cm)'}</span>
              </span>
              <input
                type="number"
                step="0.5"
                min={40}
                max={200}
                value={waistInput}
                onChange={(e) => setWaistInput(e.target.value)}
                placeholder="86"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] text-sm font-extrabold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-[#123D2B] dark:text-[#C5D8CE] flex items-center gap-1">
                <Footprints className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>{so ? 'Tallaabooyinka/maalin' : 'Avg Daily Steps'}</span>
              </span>
              <input
                type="number"
                step="500"
                min={500}
                max={50000}
                value={stepsInput}
                onChange={(e) => setStepsInput(e.target.value)}
                placeholder="7500"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] text-sm font-extrabold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={!weightInput.trim()}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#123D2B] dark:bg-[#16A36A] hover:bg-[#0D2E20] dark:hover:bg-[#128A59] disabled:opacity-45 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition"
          >
            <CheckCircle2 className="w-4 h-4 text-[#E8B86D] dark:text-white" />
            <span>{so ? 'Kaydi Cabbirka Todobaadkan' : 'Save Weekly Check-In'}</span>
          </button>

          {savedNotice && (
            <div className="text-center text-xs font-bold text-[#16A36A] dark:text-[#34D399]">
              {so
                ? 'Cabbirka todobaadkan waa la kaydiyey — Mentorkaaga & qiimeynta cilmiyeed way cusboonaadeen!'
                : 'Weekly check-in saved — your Mentor dashboard and Auto-Adjust engine are updated!'}
            </div>
          )}
        </form>

        {/* Scientific Auto-Adjust Recommendation Box */}
        <div
          className={`rounded-2xl p-4 border space-y-2.5 ${
            rec.status === 'adjust_down' || rec.status === 'adjust_up'
              ? 'bg-[#FDF8EE] dark:bg-[#2A2213] border-[#E8B86D]/70'
              : rec.status === 'on_track'
                ? 'bg-[#EFFAF4] dark:bg-[#132B21] border-[#BCE6D1] dark:border-[#1E523B]'
                : 'bg-[#F8FAF8] dark:bg-[#0D1A14] border-[#E4EAE6] dark:border-[#243B31]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#123D2B] text-[#E8B86D] flex items-center justify-center shrink-0 mt-0.5">
              {rec.status === 'adjust_down' ? (
                <TrendingDown className="w-4 h-4" />
              ) : rec.status === 'adjust_up' ? (
                <TrendingUp className="w-4 h-4" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                {so ? rec.titleSo : rec.titleEn}
              </div>
              <p className="text-[11px] sm:text-xs text-[#3D4B44] dark:text-[#B5CCC0] leading-relaxed">
                {so ? rec.bodySo : rec.bodyEn}
              </p>
            </div>
          </div>

          {rec.suggestedDeltaKcal !== 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onApplyCalorieAdjustment(rec.suggestedDeltaKcal)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>
                  {so
                    ? `Dhaqan-geli Auto-Adjust (${rec.suggestedDeltaKcal > 0 ? '+' : ''}${rec.suggestedDeltaKcal} kcal)`
                    : `Apply Auto-Adjust (${rec.suggestedDeltaKcal > 0 ? '+' : ''}${rec.suggestedDeltaKcal} kcal)`}
                </span>
              </button>
              {appliedCalorieAdjustmentKcal !== 0 && (
                <button
                  type="button"
                  onClick={() => onApplyCalorieAdjustment(0)}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] text-xs font-bold text-[#5C6B63] dark:text-[#98B2A6]"
                >
                  {so ? 'Ku celi bilowga' : 'Reset'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
