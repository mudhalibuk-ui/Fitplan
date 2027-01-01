import React, { useEffect, useState } from 'react';
import { AlarmClock, Check, Clock, Moon, Sun } from 'lucide-react';
import {
  computeActualSleepHoursFromSession,
  computeSleepDurationHours,
  computeWakeTimeHhmm,
  getCurrentHhmmInTimezone,
  type ActiveSleepSession,
  type CustomerReminderSettings,
} from '../../lib/fitplanSmartExperience';
import type { AppLanguage } from '../../lib/customerStore';
import { WellnessCard } from './ui';

const TARGET_HOUR_OPTIONS = [6, 7, 7.5, 8, 9];

interface SmartSleepAlarmCardProps {
  lang: AppLanguage;
  reminders: CustomerReminderSettings;
  activeSleepSession: ActiveSleepSession | null;
  loggedSleepHours: number;
  onUpdateSleepSchedule: (next: { bedtime: string; targetHours: number; enabled: boolean }) => void;
  onStartSleepNow: (bedtimeHhmm: string, targetHours: number) => void;
  onCompleteSleepWake: (wakeTimeHhmm: string, computedHours: number, bedtimeHhmm: string) => void;
  onCancelActiveSleep: () => void;
}

export function SmartSleepAlarmCard({
  lang,
  reminders,
  activeSleepSession,
  loggedSleepHours,
  onUpdateSleepSchedule,
  onStartSleepNow,
  onCompleteSleepWake,
  onCancelActiveSleep,
}: SmartSleepAlarmCardProps) {
  const so = lang === 'so';
  const bedtime = reminders.sleep?.bedtime || '22:00';
  const targetHours = Number(reminders.sleep?.targetHours) || 8;
  const wakeTime = computeWakeTimeHhmm(bedtime, targetHours);

  const [showEarlyPicker, setShowEarlyPicker] = useState(false);
  const [earlyWakeHhmm, setEarlyWakeHhmm] = useState(() =>
    getCurrentHhmmInTimezone(reminders.timezone),
  );
  const [editingLogged, setEditingLogged] = useState(false);

  useEffect(() => {
    if (showEarlyPicker) {
      setEarlyWakeHhmm(getCurrentHhmmInTimezone(reminders.timezone));
    }
  }, [showEarlyPicker, reminders.timezone]);

  const effectiveBedtime = activeSleepSession?.bedtimeHhmm || bedtime;
  const previewEarlyHours = computeSleepDurationHours(effectiveBedtime, earlyWakeHhmm);

  // State 1: Active sleep session running (customer tapped "Waan seexanayaa")
  if (activeSleepSession) {
    const nowHhmm = getCurrentHhmmInTimezone(reminders.timezone);
    const actualElapsedHours = computeActualSleepHoursFromSession(
      activeSleepSession,
      activeSleepSession.bedtimeHhmm,
      nowHhmm,
    );

    return (
      <WellnessCard className="bg-[#0F2C20] dark:bg-[#0E241B] border-[#1F543D] text-white space-y-4 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E8B86D]/18 text-[#E8B86D] flex items-center justify-center shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#E8B86D]">
                {so ? 'Alarm-ka Hurdada Wuu Shidan Yahay' : 'Sleep Alarm Active'}
              </div>
              <h3 className="text-base font-extrabold text-white leading-snug mt-0.5">
                {so ? 'Ma soo kacday?' : 'Are you awake?'}
              </h3>
              <p className="text-xs text-[#CDE0D7] font-mono-tabular mt-0.5">
                {so
                  ? `Seexatay ${activeSleepSession.bedtimeHhmm} · Hadda ${nowHhmm} (${actualElapsedHours} saac) · Alarm ${activeSleepSession.wakeTimeHhmm}`
                  : `Slept ${activeSleepSession.bedtimeHhmm} · Now ${nowHhmm} (${actualElapsedHours}h) · Alarm ${activeSleepSession.wakeTimeHhmm}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelActiveSleep}
            className="min-h-[36px] px-2.5 text-[11px] font-semibold text-[#B9D2C6] hover:text-white whitespace-nowrap shrink-0 transition"
          >
            {so ? 'Jooji' : 'Cancel'}
          </button>
        </div>

        {!showEarlyPicker ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                onCompleteSleepWake(
                  nowHhmm,
                  actualElapsedHours,
                  activeSleepSession.bedtimeHhmm,
                )
              }
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#16A36A] hover:bg-[#19B878] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition"
            >
              <Sun className="w-4 h-4 shrink-0" />
              <span>
                {so
                  ? `Haa, Hadda Soo Kacay (${actualElapsedHours} saac)`
                  : `Yes, Awake Now (${actualElapsedHours}h)`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowEarlyPicker(true)}
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/18 border border-white/20 text-[#F5E1B9] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition"
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                {so ? 'Hore Ayaan U Soo Kacay' : 'I Woke Up Earlier'}
              </span>
            </button>
          </div>
        ) : (
          <div className="pt-3 border-t border-white/12 space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="earlyWakeTimeInput"
                className="block text-xs font-bold text-[#E8B86D]"
              >
                {so
                  ? 'Waqtigee ayaad soo kacday?'
                  : 'What time did you wake up?'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="earlyWakeTimeInput"
                  type="time"
                  value={earlyWakeHhmm}
                  onChange={(e) => setEarlyWakeHhmm(e.target.value)}
                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/25 text-white font-mono-tabular font-extrabold text-sm outline-none focus:border-[#E8B86D]"
                />
                <button
                  type="button"
                  onClick={() => {
                    onCompleteSleepWake(earlyWakeHhmm, previewEarlyHours, activeSleepSession.bedtimeHhmm);
                    setShowEarlyPicker(false);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#E8B86D] hover:bg-[#F0C681] text-[#0B2319] text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {so ? `Kaydi (${previewEarlyHours}h)` : `Save (${previewEarlyHours}h)`}
                  </span>
                </button>
              </div>
              <p className="text-[11px] text-[#CDE0D7] font-mono-tabular">
                {so
                  ? `Xisaabta: ${activeSleepSession.bedtimeHhmm} → ${earlyWakeHhmm} = ${previewEarlyHours} saac (Hadda: ${nowHhmm} ≈ ${actualElapsedHours} saac)`
                  : `Calculated: ${activeSleepSession.bedtimeHhmm} → ${earlyWakeHhmm} = ${previewEarlyHours}h`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowEarlyPicker(false)}
              className="text-[11px] font-bold text-[#BFD6CB] hover:text-white underline"
            >
              {so ? 'Ku noqo' : 'Back'}
            </button>
          </div>
        )}
      </WellnessCard>
    );
  }

  // State 2: Already logged today (quiet summary unless user taps Edit)
  if (loggedSleepHours > 0 && !editingLogged) {
    return (
      <WellnessCard className="p-4 flex items-center justify-between gap-3 bg-[#F6FBF8] dark:bg-[#11231B] border-[#D5E8DD] dark:border-[#20382D]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#123D2B] dark:bg-[#16A36A] text-[#E8B86D] dark:text-white flex items-center justify-center shrink-0">
            <AlarmClock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF] truncate">
              {so
                ? `Hurdada Maanta: ${loggedSleepHours} saac (La diiwaangeliyey)`
                : `Today’s Sleep: ${loggedSleepHours}h Logged`}
            </div>
            <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] font-mono-tabular truncate">
              {so
                ? `Jadwalka: ${bedtime} → Alarm ${wakeTime} (${targetHours} saac)`
                : `Schedule: ${bedtime} → Alarm ${wakeTime} (${targetHours}h)`}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEditingLogged(true)}
          className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#172C24] border border-[#DCE5DF] dark:border-[#243B31] text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF] whitespace-nowrap shrink-0 transition hover:border-[#16A36A]"
        >
          {so ? 'Deji' : 'Edit'}
        </button>
      </WellnessCard>
    );
  }

  // State 3: Bedtime & Target Hours setup + 1-tap "Hadda Waan Seexanayaa"
  return (
    <WellnessCard className="p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#123D2B] dark:bg-[#163628] text-[#E8B86D] flex items-center justify-center shrink-0">
            <AlarmClock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#16A36A] dark:text-[#34D399]">
              {so ? 'Jadwalka & Alarm-ka Hurdada' : 'Sleep Schedule & Alarm'}
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF] leading-snug">
              {so ? 'Xiligee ayaad seexataa? Immisa saac?' : 'When do you sleep & for how long?'}
            </h3>
          </div>
        </div>
        {editingLogged && (
          <button
            type="button"
            onClick={() => setEditingLogged(false)}
            className="min-h-[36px] px-2 text-xs font-bold text-[#5C6B63] dark:text-[#98B2A6] hover:text-[#123D2B] whitespace-nowrap"
          >
            {so ? 'Xir' : 'Close'}
          </button>
        )}
      </div>

      {/* Bedtime input + calculated wake-up time */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label
            htmlFor="homeBedtimeInput"
            className="block text-[11px] font-bold text-[#5C6B63] dark:text-[#98B2A6]"
          >
            {so ? 'Waqtiga Hurdada' : 'Bedtime'}
          </label>
          <input
            id="homeBedtimeInput"
            type="time"
            value={bedtime}
            onChange={(e) =>
              onUpdateSleepSchedule({
                bedtime: e.target.value || '22:00',
                targetHours,
                enabled: true,
              })
            }
            className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-[#F8FAF8] dark:bg-[#0D1A14] font-mono-tabular font-extrabold text-sm text-[#123D2B] dark:text-[#ECF4EF]"
          />
        </div>

        <div className="space-y-1">
          <div className="text-[11px] font-bold text-[#5C6B63] dark:text-[#98B2A6]">
            {so ? 'Alarm-ka Toosidda' : 'Wake-Up Alarm'}
          </div>
          <div className="min-h-[44px] px-3 rounded-xl bg-[#EFFAF4] dark:bg-[#143025] border border-[#CDEBD9] dark:border-[#1E523B] flex items-center justify-between font-mono-tabular">
            <span className="text-sm font-extrabold text-[#123D2B] dark:text-[#A7F3D0]">
              {wakeTime}
            </span>
            <span className="text-[11px] font-bold text-[#16A36A] dark:text-[#34D399]">
              {targetHours}h
            </span>
          </div>
        </div>
      </div>

      {/* Target sleep duration segmented control */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold text-[#5C6B63] dark:text-[#98B2A6]">
          {so ? 'Inta saacadood ee aad rabto inaad seexato' : 'Target sleep hours'}
        </div>
        <div className="grid grid-cols-5 gap-1.5 p-1 rounded-xl bg-[#F2F6F3] dark:bg-[#162821]">
          {TARGET_HOUR_OPTIONS.map((hrs) => {
            const active = Math.abs(targetHours - hrs) < 0.05;
            return (
              <button
                key={hrs}
                type="button"
                onClick={() =>
                  onUpdateSleepSchedule({
                    bedtime,
                    targetHours: hrs,
                    enabled: true,
                  })
                }
                className={`min-h-[38px] rounded-lg text-xs font-extrabold font-mono-tabular transition ${
                  active
                    ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white shadow-xs'
                    : 'text-[#5C6B63] dark:text-[#98B2A6] hover:text-[#123D2B] dark:hover:text-white'
                }`}
              >
                {hrs}h
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] leading-relaxed">
        {so
          ? `Marka ${bedtime} la gaaro FitPlan wuxuu ku xasuusinayaa hurdada; ${wakeTime}-na waxaa kuu dhacaya Alarm “Ma soo kacday?” — haddii aad ka hor soo kacdana waqtigaaga ayaad sheegaysaa si toos loogu kaydiyo.`
          : `At ${bedtime} FitPlan reminds you it’s bedtime; at ${wakeTime} your “Are you awake?” alarm rings — or log an earlier wake-up time anytime.`}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            onStartSleepNow(getCurrentHhmmInTimezone(reminders.timezone), targetHours);
            setEditingLogged(false);
          }}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#123D2B] dark:bg-[#16A36A] hover:bg-[#0D2E20] dark:hover:bg-[#128A59] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap transition"
        >
          <Moon className="w-4 h-4 text-[#E8B86D] dark:text-white shrink-0" />
          <span>{so ? 'Hadda Waan Seexanayaa' : 'Going to Sleep Now'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const nowHhmm = getCurrentHhmmInTimezone(reminders.timezone);
            const hrs = computeSleepDurationHours(bedtime, nowHhmm);
            onCompleteSleepWake(nowHhmm, hrs, bedtime);
            setEditingLogged(false);
          }}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F5F4EF] dark:bg-[#172C24] hover:bg-[#EAE8DF] dark:hover:bg-[#1D352B] text-[#123D2B] dark:text-[#ECF4EF] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition"
        >
          <Sun className="w-4 h-4 text-[#16A36A] shrink-0" />
          <span>{so ? 'Waan Soo Kacay (Kaydi)' : 'Already Woke Up'}</span>
        </button>
      </div>
    </WellnessCard>
  );
}
