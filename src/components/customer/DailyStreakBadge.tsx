import React from 'react';
import { ArrowRight, Check, Flame } from 'lucide-react';
import type { DailyCheckinStreakSummary } from '../../lib/fitplanSmartExperience';
import type { AppLanguage, CustomerNavTab } from '../../lib/customerStore';

interface DailyStreakBadgeProps {
  lang: AppLanguage;
  streak: DailyCheckinStreakSummary;
  onNavigate: (tab: CustomerNavTab, sectionId?: string) => void;
}

export function DailyStreakBadge({ lang, streak, onNavigate }: DailyStreakBadgeProps) {
  const so = lang === 'so';
  const isActive = streak.currentStreakDays > 0;

  // Navigate directly to whichever requirement is still pending today, or Progress if both done
  const targetTab: CustomerNavTab = !streak.todayWorkoutDone
    ? 'jimicsiga'
    : !streak.todayMealLogged
      ? 'cuntada'
      : 'horumarkayga';

  const statusText = streak.todayQualified
    ? so
      ? 'Maanta waa dhammaysay'
      : 'Completed today'
    : !streak.todayWorkoutDone && !streak.todayMealLogged
      ? so
        ? 'Jimicsi & Cunto diiwaangeli'
        : 'Log workout & meals'
      : !streak.todayWorkoutDone
        ? so
          ? 'Jimicsiga maanta dhiman'
          : 'Finish today’s workout'
        : so
          ? 'Cuntada maanta diiwaangeli'
          : 'Log today’s meals';

  return (
    <section
      aria-label={so ? 'Taxanaha Maalmaha Joogtada ah' : 'Daily Check-In Streak'}
      className="rounded-2xl bg-white dark:bg-[#111F19] border border-[#E4EAE6] dark:border-[#243B31] shadow-[0_8px_22px_-16px_rgba(18,61,43,0.18)] overflow-hidden"
    >
      {/* Top interactive streak counter row */}
      <button
        type="button"
        onClick={() => onNavigate(targetTab)}
        className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-[#F7FBF8] dark:hover:bg-[#152820] transition min-h-[64px]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            aria-hidden="true"
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
              isActive
                ? 'bg-[#FDF6E7] dark:bg-[#2B2212] border-[#E8B86D]/55 text-[#B45309] dark:text-[#E8B86D]'
                : 'bg-[#F3F6F4] dark:bg-[#172820] border-[#DCE5DF] dark:border-[#243B31] text-[#6B7E74] dark:text-[#8CA89C]'
            }`}
          >
            <Flame className="w-5 h-5" />
          </div>

          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-xl font-extrabold tracking-tight text-[#123D2B] dark:text-[#ECF4EF] tabular-nums leading-none">
                {streak.currentStreakDays}
              </span>
              <span className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                {so
                  ? streak.currentStreakDays === 1
                    ? 'Maalin oo Xiriir ah'
                    : 'Maalmood oo Xiriir ah'
                  : streak.currentStreakDays === 1
                    ? 'Day Streak'
                    : 'Days Streak'}
              </span>
            </div>

            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#5C6B63] dark:text-[#98B2A6] truncate">
              <span>{so ? 'Jimicsi & Cunto' : 'Workouts & Meals'}</span>
              {streak.bestStreakDays > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-semibold text-[#123D2B] dark:text-[#C5D8CE]">
                    {so ? `Rikoorka: ${streak.bestStreakDays}` : `Best: ${streak.bestStreakDays}d`}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 text-[11px] font-bold shrink-0 whitespace-nowrap">
          <span
            className={
              streak.todayQualified
                ? 'text-[#16A36A] dark:text-[#34D399]'
                : 'text-[#8A5A12] dark:text-[#E8B86D]'
            }
          >
            {statusText}
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-[#5C6B63] dark:text-[#98B2A6]" />
        </div>
      </button>

      {/* Hairline-separated current week (Mon -> Sun) consecutive workout + meal rhythm strip */}
      <div className="px-4 py-2.5 border-t border-[#E4EAE6]/80 dark:border-[#243B31]/80 bg-[#FAFBF9] dark:bg-[#0D1A14]">
        <div className="grid grid-cols-7 gap-1.5">
          {streak.last7Days.map((day) => {
            const partial = !day.isFuture && !day.qualified && (day.workoutDone || day.mealLogged);
            const stateDesc = day.isFuture
              ? so
                ? 'Maalin soo socota'
                : 'Upcoming day'
              : day.qualified
                ? so
                  ? 'Jimicsi iyo cunto waa la dhammeeyey'
                  : 'Workout and meals logged'
                : partial
                  ? so
                    ? 'Qayb baa la diiwaangeliyey'
                    : 'Partially logged'
                  : so
                    ? 'Weli lama diiwaangelin'
                    : 'Not logged';

            return (
              <div
                key={day.dateIso}
                title={`${day.dateIso} — ${stateDesc}`}
                aria-label={`${so ? day.dayShortSo : day.dayShortEn}: ${stateDesc}`}
                className={`flex flex-col items-center gap-1 rounded-lg py-1 ${
                  day.isToday
                    ? 'bg-[#EFFAF4] dark:bg-[#143025] ring-1 ring-[#16A36A]/45'
                    : ''
                }`}
              >
                <span
                  className={`text-[10px] leading-none tabular-nums ${
                    day.isToday
                      ? 'font-extrabold text-[#123D2B] dark:text-[#E8B86D]'
                      : day.isFuture
                        ? 'font-medium text-[#9BA9A1] dark:text-[#556E63]'
                        : 'font-semibold text-[#6B7E74] dark:text-[#8CA89C]'
                  }`}
                >
                  {so ? day.dayShortSo : day.dayShortEn}
                </span>

                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition ${
                    day.qualified
                      ? 'bg-[#16A36A] text-white'
                      : partial
                        ? 'bg-[#FDF6E7] dark:bg-[#2B2212] border border-[#E8B86D] text-[#B45309] dark:text-[#E8B86D]'
                        : day.isToday
                          ? 'bg-white dark:bg-[#15261E] border border-dashed border-[#16A36A]/75 text-transparent'
                          : day.isFuture
                            ? 'bg-transparent border border-[#E4EAE6] dark:border-[#1E332A] text-transparent opacity-60'
                            : 'bg-[#EEF2EF] dark:bg-[#16261F] text-transparent'
                  }`}
                >
                  {day.qualified ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  ) : partial ? (
                    <span className="text-[9px] font-extrabold leading-none">½</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {/* Unboxed inline legend for today's dual requirement */}
        <div className="mt-2 pt-2 border-t border-[#E4EAE6]/60 dark:border-[#243B31]/60 flex items-center justify-between gap-2 text-[10px] text-[#5C6B63] dark:text-[#98B2A6]">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className={streak.todayWorkoutDone ? 'font-bold text-[#16A36A] dark:text-[#34D399]' : ''}>
              {so ? 'Jimicsi' : 'Workout'}: {streak.todayWorkoutDone ? '✓' : '—'}
            </span>
            <span aria-hidden="true">·</span>
            <span className={streak.todayMealLogged ? 'font-bold text-[#16A36A] dark:text-[#34D399]' : ''}>
              {so ? 'Cunto' : 'Meals'}: {streak.todayMealLogged ? '✓' : '—'}
            </span>
          </div>
          <span className="tabular-nums shrink-0">
            {so
              ? `${streak.totalQualifiedDays} maalmood guud`
              : `${streak.totalQualifiedDays} total days`}
          </span>
        </div>
      </div>
    </section>
  );
}
