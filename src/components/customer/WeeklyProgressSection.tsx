import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Dumbbell,
  HeartPulse,
  Scale,
  Utensils,
} from 'lucide-react';
import type {
  WeeklyDayDetail,
  WeeklyIndicatorState,
  WeeklyProgressSummary,
} from '../../lib/fitplanSmartExperience';
import type { AppLanguage, CustomerNavTab } from '../../lib/customerStore';
import { WellnessCard } from './ui';

interface WeeklyProgressSectionProps {
  lang: AppLanguage;
  weekly: WeeklyProgressSummary;
  onChangeWeekOffset: (nextOffset: number) => void;
  onNavigate: (tab: CustomerNavTab, sectionId?: string) => void;
}

function indicatorDotClass(state: WeeklyIndicatorState): string {
  switch (state) {
    case 'completed':
      return 'bg-[#0F9D6E]';
    case 'partial':
      return 'bg-[#D97706]';
    case 'incomplete':
      return 'bg-[#DC2626]';
    case 'rest':
      return 'bg-[#94A3B8]';
    case 'future':
      return 'bg-[#E2E8F0]';
    case 'no_data':
    default:
      return 'bg-[#CBD5E1]';
  }
}

function indicatorLabel(state: WeeklyIndicatorState, so: boolean): string {
  switch (state) {
    case 'completed':
      return so ? 'Dhammaystiran' : 'Completed';
    case 'partial':
      return so ? 'Qayb' : 'Partial';
    case 'incomplete':
      return so ? 'Dhiman' : 'Incomplete';
    case 'rest':
      return so ? 'Maalin Nasasho' : 'Rest day';
    case 'future':
      return so ? 'Soo socda' : 'Upcoming';
    case 'no_data':
    default:
      return so ? 'Xog lama hayo' : 'No data';
  }
}

export function WeeklyProgressSection({
  lang,
  weekly,
  onChangeWeekOffset,
  onNavigate,
}: WeeklyProgressSectionProps) {
  const so = lang === 'so';

  const pickDefaultDate = (w: WeeklyProgressSummary): string => {
    const todayDay = w.days.find((d) => d.isToday);
    if (todayDay) return todayDay.dateIso;
    const lastRecorded = [...w.days].reverse().find((d) => d.hasAnyRecordedData);
    return lastRecorded?.dateIso || w.days[0]?.dateIso || '';
  };

  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => pickDefaultDate(weekly));

  useEffect(() => {
    if (!weekly.days.some((d) => d.dateIso === selectedDateIso)) {
      setSelectedDateIso(pickDefaultDate(weekly));
    }
  }, [weekly, selectedDateIso]);

  const selectedDay: WeeklyDayDetail =
    weekly.days.find((d) => d.dateIso === selectedDateIso) || weekly.days[0];

  const noDataText = so ? 'Xog lama hayo' : 'No data recorded';

  return (
    <section
      aria-label={so ? 'Horumarka Toddobaadka' : 'Weekly Progress'}
      className="space-y-4"
    >
      {/* Section Header + Previous/Next Week Controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xs font-extrabold tracking-[0.12em] uppercase text-[#0F9D6E]">
            {so ? 'HORUMARKA TODDOBAADKA' : 'WEEKLY PROGRESS'}
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            {so
              ? 'Bal eeg sida aad usoo socotay 7-dii maalmood ee la soo dhaafay.'
              : 'Review your real recorded progress across Monday to Sunday.'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            disabled={!weekly.canGoPrevWeek}
            onClick={() => onChangeWeekOffset(weekly.weekOffset - 1)}
            aria-label={so ? 'Toddobaadkii hore' : 'Previous week'}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition whitespace-nowrap ${
              weekly.canGoPrevWeek
                ? 'bg-white border-[#E2E8F0] text-[#0F2438] hover:bg-[#F7F8F5]'
                : 'bg-[#F8FAFC] border-[#E8ECEA] text-[#94A3B8] cursor-not-allowed'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden xs:inline">{so ? 'Hore' : 'Prev'}</span>
          </button>

          <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#0F2438] font-mono-tabular whitespace-nowrap">
            {so ? weekly.rangeLabelSo : weekly.rangeLabelEn}
          </span>

          <button
            type="button"
            disabled={!weekly.canGoNextWeek}
            onClick={() => onChangeWeekOffset(Math.min(0, weekly.weekOffset + 1))}
            aria-label={so ? 'Toddobaadka xiga' : 'Next week'}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition whitespace-nowrap ${
              weekly.canGoNextWeek
                ? 'bg-white border-[#E2E8F0] text-[#0F2438] hover:bg-[#F7F8F5]'
                : 'bg-[#F8FAFC] border-[#E8ECEA] text-[#94A3B8] cursor-not-allowed'
            }`}
          >
            <span className="hidden xs:inline">{so ? 'Xiga' : 'Next'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Weekly Overview Card: Summary + Mon-Sun Grid + Day Detail + 7-Day Bar Chart */}
      <WellnessCard className="space-y-5">
        {/* Honest Somali Weekly Summary Sentence */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E8ECEA]">
          <p className="text-sm sm:text-[15px] font-semibold text-[#0F2438] leading-snug">
            {so ? weekly.summarySentenceSo : weekly.summarySentenceEn}
          </p>
          <span className="text-xs font-medium text-[#64748B] font-mono-tabular shrink-0">
            {so
              ? `${weekly.recordedDaysCount} / 7 maalmood la diiwaangeliyey`
              : `${weekly.recordedDaysCount} / 7 days recorded`}
          </span>
        </div>

        {/* Monday–Sunday Interactive Day Strip (7 Columns, No Horizontal Overflow) */}
        <div className="space-y-3">
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
            {weekly.days.map((day) => {
              const isSelected = selectedDay?.dateIso === day.dateIso;
              return (
                <button
                  key={day.dateIso}
                  type="button"
                  onClick={() => setSelectedDateIso(day.dateIso)}
                  aria-pressed={isSelected}
                  aria-label={`${so ? day.fullLabelSo : day.fullLabelEn} ${day.dayOfMonth}`}
                  className={`min-h-[82px] sm:min-h-[92px] px-1 py-2 sm:px-2 sm:py-2.5 rounded-2xl border flex flex-col items-center justify-between transition text-center ${
                    isSelected
                      ? 'bg-[#0F2438] border-[#0F2438] text-white shadow-sm'
                      : day.isToday
                        ? 'bg-[#ECFDF5] border-[#0F9D6E]/45 text-[#0F2438]'
                        : day.isFuture
                          ? 'bg-[#F8FAFC] border-[#EDF1F4] text-[#94A3B8]'
                          : 'bg-white border-[#E2E8F0] text-[#0F2438] hover:border-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`text-[10px] sm:text-xs font-bold uppercase tracking-wide ${
                      isSelected
                        ? 'text-emerald-300'
                        : day.isToday
                          ? 'text-[#0F9D6E]'
                          : day.isFuture
                            ? 'text-[#94A3B8]'
                            : 'text-[#64748B]'
                    }`}
                  >
                    {so ? day.shortLabelSo : day.shortLabelEn}
                  </span>

                  <span className="text-sm sm:text-base font-extrabold font-mono-tabular leading-none">
                    {day.dayOfMonth}
                  </span>

                  {/* 4 Compact Status Dots: Cuntada, Biyaha, Jimicsiga, Check-in */}
                  <div
                    className="grid grid-cols-2 gap-1 pt-1"
                    title={`${so ? 'Cuntada' : 'Meals'}: ${indicatorLabel(day.indicators.meals, so)} | ${so ? 'Biyaha' : 'Water'}: ${indicatorLabel(day.indicators.water, so)} | ${so ? 'Jimicsiga' : 'Workout'}: ${indicatorLabel(day.indicators.workout, so)} | Check-in: ${indicatorLabel(day.indicators.checkin, so)}`}
                  >
                    <span className={`w-2 h-2 rounded-full ${indicatorDotClass(day.indicators.meals)}`} />
                    <span className={`w-2 h-2 rounded-full ${indicatorDotClass(day.indicators.water)}`} />
                    <span className={`w-2 h-2 rounded-full ${indicatorDotClass(day.indicators.workout)}`} />
                    <span className={`w-2 h-2 rounded-full ${indicatorDotClass(day.indicators.checkin)}`} />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Accessible Color & Dot Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] pt-0.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#0F9D6E]" />
                {so ? 'Dhammaystiran' : 'Completed'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D97706]" />
                {so ? 'Qayb' : 'Partial'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
                {so ? 'Xog waajib ah oo dhiman' : 'Required incomplete'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#CBD5E1]" />
                {so ? 'Xog lama hayo / Nasasho' : 'No data / Rest'}
              </span>
            </div>
            <span className="text-[11px] text-[#475569] font-medium">
              {so ? 'Taabo maalin si aad faahfaahinta u aragto' : 'Tap any day for details'}
            </span>
          </div>
        </div>

        {/* Tapped Day Detail Inspection Panel */}
        {selectedDay && (
          <div className="rounded-2xl bg-[#F7F8F5] border border-[#E2E8F0] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-extrabold text-[#0F2438]">
                  {so ? selectedDay.fullLabelSo : selectedDay.fullLabelEn} · {selectedDay.dateIso}
                  {selectedDay.isToday && (
                    <span className="ml-2 text-xs font-bold text-[#0F9D6E]">
                      ({so ? 'Maanta' : 'Today'})
                    </span>
                  )}
                </div>
                <div className="text-xs text-[#64748B] mt-0.5">
                  {selectedDay.isFuture
                    ? so
                      ? 'Maalin soo socota — xog weli lama filayo.'
                      : 'Upcoming day — no data expected yet.'
                    : selectedDay.isRestDay
                      ? so
                        ? 'Maalin Nasasho (lama tiriyo inay jimicsi ka maqan tahay).'
                        : 'Scheduled Rest Day (not counted as a missed workout).'
                      : selectedDay.hasAnyRecordedData
                        ? so
                          ? 'Xogta dhabta ah ee maalintan la kaydiyey.'
                          : 'Actual saved records for this day.'
                        : noDataText}
                </div>
              </div>

              {selectedDay.isToday && (
                <button
                  type="button"
                  onClick={() => onNavigate('maanta')}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs font-bold whitespace-nowrap transition"
                >
                  {so ? 'Cusboonaysii Maanta' : 'Update Today'}
                </button>
              )}
            </div>

            {!selectedDay.isFuture && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-xl bg-white border border-[#E8ECEA] p-3">
                  <div className="text-[#64748B] font-medium">{so ? 'Cuntada' : 'Meals'}</div>
                  <div className="font-bold text-[#0F2438] font-mono-tabular mt-1">
                    {selectedDay.hasAnyRecordedData && selectedDay.indicators.meals !== 'no_data'
                      ? `${selectedDay.mealsCompleted} / ${selectedDay.mealsPlanned}`
                      : noDataText}
                  </div>
                  {selectedDay.caloriesRecorded !== null && (
                    <div className="text-[11px] text-[#64748B] font-mono-tabular mt-0.5">
                      {selectedDay.caloriesRecorded} kcal
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-white border border-[#E8ECEA] p-3">
                  <div className="text-[#64748B] font-medium">{so ? 'Biyaha' : 'Water'}</div>
                  <div className="font-bold text-[#0F2438] font-mono-tabular mt-1">
                    {selectedDay.waterMl !== null
                      ? `${(selectedDay.waterMl / 1000).toFixed(2)} L`
                      : noDataText}
                  </div>
                  {selectedDay.waterGlasses !== null && (
                    <div className="text-[11px] text-[#64748B] font-mono-tabular mt-0.5">
                      {selectedDay.waterGlasses} {so ? 'koob' : 'cups'}
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-white border border-[#E8ECEA] p-3">
                  <div className="text-[#64748B] font-medium">{so ? 'Jimicsiga' : 'Workout'}</div>
                  <div className="font-bold text-[#0F2438] mt-1">
                    {selectedDay.workoutStatus === 'completed'
                      ? so ? 'La dhammeeyey' : 'Completed'
                      : selectedDay.workoutStatus === 'rest'
                        ? so ? 'Maalin Nasasho' : 'Rest Day'
                        : selectedDay.workoutStatus === 'skipped'
                          ? so ? 'La dhaafay' : 'Skipped'
                          : selectedDay.workoutStatus === 'pending'
                            ? so ? 'Weli dhiman' : 'Pending'
                            : noDataText}
                  </div>
                </div>

                <div className="rounded-xl bg-white border border-[#E8ECEA] p-3">
                  <div className="text-[#64748B] font-medium">
                    {so ? 'Soo kabasho & Hurdo' : 'Recovery & Sleep'}
                  </div>
                  <div className="font-bold text-[#0F2438] mt-1">
                    {selectedDay.recoveryStatus === 'good'
                      ? so ? 'Wanaagsan' : 'Good'
                      : selectedDay.recoveryStatus === 'moderate'
                        ? so ? 'Dhexdhexaad' : 'Moderate'
                        : selectedDay.recoveryStatus === 'poor'
                          ? so ? 'Hooseysa' : 'Poor'
                          : noDataText}
                  </div>
                  {selectedDay.sleepHours !== null && (
                    <div className="text-[11px] text-[#64748B] font-mono-tabular mt-0.5">
                      {so ? 'Hurdo:' : 'Sleep:'} {selectedDay.sleepHours}h
                      {selectedDay.weightKg !== null ? ` · ${selectedDay.weightKg}kg` : ''}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Honest Missing Information List (only when applicable & not a future day) */}
            {!selectedDay.isFuture &&
              (selectedDay.missingInfoSo.length > 0) &&
              (selectedDay.isToday || selectedDay.hasAnyRecordedData) && (
                <div className="pt-2 border-t border-[#E2E8F0] text-xs text-[#991B1B] space-y-1">
                  <div className="font-bold">
                    {so ? 'Xogta dhiman ee maalintan:' : 'Missing information for this day:'}
                  </div>
                  <ul className="space-y-0.5 text-[#7F1D1D]">
                    {(so ? selectedDay.missingInfoSo : selectedDay.missingInfoEn)
                      .slice(0, 4)
                      .map((msg, i) => (
                        <li key={i}>· {msg}</li>
                      ))}
                  </ul>
                </div>
              )}
          </div>
        )}

        {/* Clean 7-Day Visual Completion Chart (No Fabricated Bars on Empty/Future Days) */}
        <div className="pt-2 border-t border-[#E8ECEA] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#0F2438] inline-flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-[#0F9D6E]" />
              <span>{so ? 'Shaxda Joogteynta 7-da Maalmood' : '7-Day Consistency Chart'}</span>
            </span>
            <span className="text-[#64748B]">
              {so ? 'Maalmaha xogtu jirto oo keliya' : 'Recorded days only'}
            </span>
          </div>

          <div
            role="img"
            aria-label={so ? 'Shaxda horumarka Isniin ilaa Axad' : 'Monday to Sunday progress chart'}
            className="grid grid-cols-7 gap-2 items-end h-28 pt-2 px-1"
          >
            {weekly.days.map((day) => {
              const score = day.chartScorePct;
              const barColor =
                score === null
                  ? 'bg-[#E2E8F0]'
                  : score >= 80
                    ? 'bg-[#0F9D6E]'
                    : score >= 50
                      ? 'bg-[#D97706]'
                      : 'bg-[#DC2626]';
              const heightPct = score === null ? 10 : Math.max(14, score);

              return (
                <button
                  key={`bar-${day.dateIso}`}
                  type="button"
                  onClick={() => setSelectedDateIso(day.dateIso)}
                  className="flex flex-col items-center gap-1.5 h-full justify-end group"
                >
                  <span className="text-[10px] font-bold font-mono-tabular text-[#64748B]">
                    {score !== null ? `${score}%` : day.isRestDay && !day.isFuture ? '—' : '·'}
                  </span>
                  <div className="w-full max-w-[34px] h-16 bg-[#F1F5F3] rounded-lg flex items-end overflow-hidden p-0.5">
                    <div
                      className={`w-full rounded-md transition-all duration-300 ${barColor} ${
                        day.isFuture ? 'opacity-40' : ''
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-semibold ${
                      selectedDay?.dateIso === day.dateIso ? 'text-[#0F2438] font-extrabold' : 'text-[#64748B]'
                    }`}
                  >
                    {so ? day.shortLabelSo : day.shortLabelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </WellnessCard>

      {/* Five Weekly Progress Cards: Cuntada, Biyaha, Jimicsiga, Miisaanka, Soo kabashada */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* 1. Cuntada */}
        <WellnessCard className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F2438]">
              <Utensils className="w-4 h-4 text-[#0F9D6E]" />
              <span>{so ? 'Cuntada' : 'Meals'}</span>
            </span>
            <span className="text-xs font-mono-tabular font-bold text-[#0F9D6E]">
              {weekly.mealsCard.avgAdherencePct !== null
                ? `${weekly.mealsCard.avgAdherencePct}%`
                : noDataText}
            </span>
          </div>
          <div className="text-xl font-extrabold text-[#0F2438] font-mono-tabular">
            {weekly.mealsCard.recordedDays > 0
              ? `${weekly.mealsCard.mealsCompleted} / ${weekly.mealsCard.mealsPlanned}`
              : noDataText}
          </div>
          <div className="text-xs text-[#64748B] space-y-0.5">
            <div>
              {so ? 'Cunto la dhammaystiray vs la qorsheeyey' : 'Meals completed vs planned'}
            </div>
            <div className="font-mono-tabular text-[#475569]">
              {so ? 'Celceliska Kalooriga:' : 'Avg Daily Calories:'}{' '}
              {weekly.mealsCard.avgDailyCalories !== null
                ? `${weekly.mealsCard.avgDailyCalories} kcal`
                : noDataText}
            </div>
          </div>
        </WellnessCard>

        {/* 2. Biyaha */}
        <WellnessCard className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F2438]">
              <Droplets className="w-4 h-4 text-[#0284C7]" />
              <span>{so ? 'Biyaha' : 'Water'}</span>
            </span>
            <span className="text-xs font-mono-tabular font-semibold text-[#475569]">
              {weekly.waterCard.recordedDays > 0
                ? so
                  ? `${weekly.waterCard.daysGoalMet} maalin la gaaray`
                  : `${weekly.waterCard.daysGoalMet} days met`
                : noDataText}
            </span>
          </div>
          <div className="text-xl font-extrabold text-[#0F2438] font-mono-tabular">
            {weekly.waterCard.avgDailyLiters !== null
              ? `${weekly.waterCard.avgDailyLiters.toFixed(1)} L / ${so ? 'maalin' : 'day'}`
              : noDataText}
          </div>
          <div className="text-xs text-[#64748B]">
            {weekly.waterCard.avgDailyMl !== null
              ? so
                ? `Celcelis ahaan ${weekly.waterCard.avgDailyMl} ml maalintii (${weekly.waterCard.recordedDays} maalin oo xog leh).`
                : `Average ${weekly.waterCard.avgDailyMl} ml/day across ${weekly.waterCard.recordedDays} recorded days.`
              : so
                ? 'Cabitaanka biyaha maalinlaha ah weli lama diiwaangelin toddobaadkan.'
                : 'No daily water intake recorded this week yet.'}
          </div>
        </WellnessCard>

        {/* 3. Jimicsiga */}
        <WellnessCard className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F2438]">
              <Dumbbell className="w-4 h-4 text-[#0F9D6E]" />
              <span>{so ? 'Jimicsiga' : 'Workout'}</span>
            </span>
            <span className="text-xs font-mono-tabular font-bold text-[#0F9D6E]">
              {weekly.workoutCard.consistencyPct !== null
                ? `${weekly.workoutCard.consistencyPct}%`
                : noDataText}
            </span>
          </div>
          <div className="text-xl font-extrabold text-[#0F2438] font-mono-tabular">
            {weekly.workoutCard.plannedSessions > 0
              ? `${weekly.workoutCard.completedSessions} / ${weekly.workoutCard.plannedSessions}`
              : noDataText}
          </div>
          <div className="text-xs text-[#64748B]">
            {so
              ? `Kulammo la dhammeeyey vs la qorsheeyey · ${weekly.workoutCard.restDays} maalin nasasho.`
              : `Completed vs planned sessions · ${weekly.workoutCard.restDays} rest days excluded.`}
          </div>
        </WellnessCard>

        {/* 4. Miisaanka */}
        <WellnessCard className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F2438]">
              <Scale className="w-4 h-4 text-[#0F2438]" />
              <span>{so ? 'Miisaanka' : 'Weight'}</span>
            </span>
            {weekly.weightCard.changeKg !== null && (
              <span className="text-xs font-mono-tabular font-bold text-[#0F9D6E]">
                {weekly.weightCard.changeKg > 0
                  ? `+${weekly.weightCard.changeKg} kg`
                  : `${weekly.weightCard.changeKg} kg`}
              </span>
            )}
          </div>
          <div className="text-xl font-extrabold text-[#0F2438] font-mono-tabular">
            {weekly.weightCard.latestWeightKg !== null
              ? `${weekly.weightCard.latestWeightKg} kg`
              : noDataText}
          </div>
          <div className="text-xs text-[#64748B]">
            {weekly.weightCard.validRecordsCount >= 2 ? (
              <span className="font-mono-tabular">
                {so ? 'Bilowga muddada:' : 'Period start:'} {weekly.weightCard.startingWeightKg} kg →{' '}
                {weekly.weightCard.latestWeightKg} kg
              </span>
            ) : weekly.weightCard.validRecordsCount === 1 ? (
              so
                ? 'Hal cabbir ayaa la diiwaangeliyey toddobaadkan — isbeddelku wuxuu soo baxaa marka 2+ cabbir la helo.'
                : '1 weigh-in logged this period — change appears once 2+ records exist.'
            ) : (
              so
                ? 'Miisaan lama gelin toddobaadkan.'
                : 'No weight recorded during this period.'
            )}
          </div>
        </WellnessCard>

        {/* 5. Soo kabashada */}
        <WellnessCard className="space-y-2.5 sm:col-span-2 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F2438]">
              <HeartPulse className="w-4 h-4 text-[#0F9D6E]" />
              <span>{so ? 'Soo kabashada & Daalka' : 'Recovery & Fatigue'}</span>
            </span>
            {weekly.recoveryCard.avgFatigueLevel !== null && (
              <span className="text-xs font-mono-tabular font-semibold text-[#475569]">
                {so ? 'Celceliska daalka:' : 'Avg fatigue:'} {weekly.recoveryCard.avgFatigueLevel}/5
              </span>
            )}
          </div>

          {weekly.recoveryCard.recordedDays > 0 ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-3 text-xs font-semibold">
                <span className="text-[#0F9D6E] font-mono-tabular">
                  {so ? 'Wanaagsan:' : 'Good:'} {weekly.recoveryCard.goodDays}
                </span>
                <span className="text-[#D97706] font-mono-tabular">
                  {so ? 'Dhexdhexaad:' : 'Moderate:'} {weekly.recoveryCard.moderateDays}
                </span>
                <span className="text-[#DC2626] font-mono-tabular">
                  {so ? 'Hooseysa:' : 'Poor:'} {weekly.recoveryCard.poorDays}
                </span>
              </div>

              {weekly.recoveryCard.poorRecoveryDays.length > 0 ? (
                <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-xs text-[#92400E] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                  <span>
                    {so
                      ? `Maalmaha soo kabashadu hooseysay: ${weekly.recoveryCard.poorRecoveryDays
                          .map((d) => `${d.labelSo} (${d.dateIso})`)
                          .join(', ')}. Sii jirkaaga hurdo iyo nasasho ku filan.`
                      : `Poor recovery recorded on: ${weekly.recoveryCard.poorRecoveryDays
                          .map((d) => `${d.labelEn} (${d.dateIso})`)
                          .join(', ')}. Prioritize rest and sleep.`}
                  </span>
                </div>
              ) : (
                <div className="text-xs text-[#64748B]">
                  {so
                    ? 'Ma jiro maalin soo kabasho hooseysa la diiwaangeliyey toddobaadkan.'
                    : 'No poor-recovery days recorded this week.'}
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-[#64748B]">
              {noDataText} —{' '}
              {so
                ? 'Buuxi xogta soo kabashada ee Maanta si aad u aragto isbeddelka daalka.'
                : 'Log daily recovery in Today’s Check-In to see fatigue and recovery trends.'}
            </div>
          )}
        </WellnessCard>
      </div>
    </section>
  );
}
