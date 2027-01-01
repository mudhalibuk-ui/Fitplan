import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarClock,
  Check,
  Cloud,
  CloudOff,
  ExternalLink,
  Globe,
  HelpCircle,
  Home,
  MessageCircle,
  Minus,
  Moon,
  Plus,
  QrCode,
  RefreshCw,
  Scale,
  Settings,
  Shield,
  Sun,
  User,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { buildSafeWhatsAppSupportUrl, isWhatsappSupportConfigured } from '../../lib/fitplanDomain';
import {
  computeWakeTimeHhmm,
  getCurrentHhmmInTimezone,
  resolveSectionHeroImage,
  type CustomerReminderSettings,
} from '../../lib/fitplanSmartExperience';
import { getReminderTimezoneOptions } from '../../lib/alarmNotifications';
import type {
  AppLanguage,
  AppThemeMode,
  PublicSupportConfig,
  SavedUnlockedBook,
  SubscriptionCountdownInfo,
  TrainerGenderMode,
  WeeklyWeightStatusInfo,
} from '../../lib/customerStore';
import { ProgressBar, SemanticBanner, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';

interface ProfileRemindersViewProps {
  lang: AppLanguage;
  onChangeLang: (lang: AppLanguage) => void;
  theme: AppThemeMode;
  onChangeTheme: (theme: AppThemeMode) => void;
  trainerGender: TrainerGenderMode;
  onChangeTrainerGender: (gender: TrainerGenderMode) => void;
  initialSection?: 'profile' | 'settings';
  subscriptionCountdown: SubscriptionCountdownInfo;
  weeklyWeightStatus: WeeklyWeightStatusInfo;
  weeklyWeightReminderEnabled: boolean;
  onToggleWeeklyWeightReminder: (enabled: boolean) => void;
  onSaveWeeklyWeight: (weightKg: number) => void;
  targetWeightKg?: number | null;
  book: SavedUnlockedBook | null;
  supportConfig: PublicSupportConfig | null;
  reminders: CustomerReminderSettings;
  onChangeReminders: (next: CustomerReminderSettings) => void;
  isOnline: boolean;
  hasPendingSync: boolean;
  isSyncing: boolean;
  onSyncNow: () => void;
  onOpenClassicHome: () => void;
  onOpenClassicOnboarding: () => void;
  onOpenClassicBook: () => void;
  onOpenQrCheckin: () => void;
  onOpenAdmin: () => void;
  onTestAlarm?: () => Promise<{ notifStatus: string; soundPlayed: boolean }>;
  onOpenGoogleSleep?: () => void;
  googleSleepConnected?: boolean;
  googleSleepEmail?: string;
  focusSectionId?: string;
  onStartAppTour?: () => void;
  whatsappDailyReportOptIn?: boolean;
  onToggleWhatsappDailyReport?: (enabled: boolean) => void;
}

export function ProfileRemindersView({
  lang,
  onChangeLang,
  theme,
  onChangeTheme,
  trainerGender,
  onChangeTrainerGender,
  initialSection = 'profile',
  subscriptionCountdown,
  weeklyWeightStatus,
  weeklyWeightReminderEnabled,
  onToggleWeeklyWeightReminder,
  onSaveWeeklyWeight,
  targetWeightKg = null,
  book,
  supportConfig,
  reminders,
  onChangeReminders,
  isOnline,
  hasPendingSync,
  isSyncing,
  onSyncNow,
  onOpenClassicHome,
  onOpenClassicOnboarding,
  onOpenClassicBook,
  onOpenQrCheckin,
  onOpenAdmin,
  onTestAlarm,
  onOpenGoogleSleep,
  googleSleepConnected = false,
  googleSleepEmail = '',
  focusSectionId,
  onStartAppTour,
  whatsappDailyReportOptIn = false,
  onToggleWhatsappDailyReport,
}: ProfileRemindersViewProps) {
  const so = lang === 'so';
  const [subTab, setSubTab] = useState<'profile' | 'settings'>(initialSection);
  const [notifFeedback, setNotifFeedback] = useState('');
  const [testingAlarm, setTestingAlarm] = useState(false);
  const [tzClock, setTzClock] = useState(() => getCurrentHhmmInTimezone(reminders.timezone));
  const [weightInput, setWeightInput] = useState<string>(() =>
    weeklyWeightStatus.lastWeightKg ? String(weeklyWeightStatus.lastWeightKg) : '',
  );
  const [weightSavedMsg, setWeightSavedMsg] = useState('');

  useEffect(() => {
    setSubTab(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (weeklyWeightStatus.lastWeightKg && !weightInput) {
      setWeightInput(String(weeklyWeightStatus.lastWeightKg));
    }
  }, [weeklyWeightStatus.lastWeightKg, weightInput]);

  useEffect(() => {
    const updateClock = () => setTzClock(getCurrentHhmmInTimezone(reminders.timezone));
    updateClock();
    const id = window.setInterval(updateClock, 15_000);
    return () => window.clearInterval(id);
  }, [reminders.timezone]);

  const timezoneOptions = useMemo(
    () => getReminderTimezoneOptions(reminders.timezone),
    [reminders.timezone],
  );

  useEffect(() => {
    if (!focusSectionId) return;
    if (focusSectionId === 'reminders-section' || focusSectionId === 'settings-section') {
      setSubTab('settings');
    } else if (focusSectionId === 'support-section') {
      setSubTab('profile');
    }
    window.setTimeout(() => {
      const el = document.getElementById(focusSectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }, [focusSectionId]);

  const browserNotifSupported = typeof window !== 'undefined' && 'Notification' in window;
  const browserPerm = browserNotifSupported ? Notification.permission : 'unsupported';

  const handleToggleBrowserNotifications = async () => {
    if (!browserNotifSupported) {
      setNotifFeedback(
        so
          ? 'Browser-kan ma taageero ogaysiisyada dibadda — xusuusinta gudaha App-ka ayaa kuu shaqeynaysa.'
          : 'Browser notifications are not supported here — in-app reminders remain active.',
      );
      return;
    }
    if (reminders.browserNotificationsEnabled) {
      onChangeReminders({ ...reminders, browserNotificationsEnabled: false });
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        onChangeReminders({ ...reminders, browserNotificationsEnabled: true });
        setNotifFeedback(
          so
            ? 'Ogaysiisyada browser-ka waa la daaray.'
            : 'Browser notifications enabled.',
        );
      } else {
        onChangeReminders({ ...reminders, browserNotificationsEnabled: false });
        setNotifFeedback(
          so
            ? 'Ogolaanshaha lama siin — fadlan fur Settings-ka browser-ka haddii aad rabto ogaysiis dibadda ah, ama isticmaal gambaleelka gudaha App-ka.'
            : 'Permission not granted — enable it in browser settings for OS alerts, or use in-app bell alerts.',
        );
      }
    } catch {
      setNotifFeedback(
        so
          ? 'Xusuusinta gudaha App-ka ayaa diyaar kuu ah.'
          : 'In-app reminders remain active.',
      );
    }
  };

  const handleTestAlarmClick = async () => {
    if (!onTestAlarm) return;
    setTestingAlarm(true);
    try {
      const res = await onTestAlarm();
      if (res.notifStatus === 'sw' || res.notifStatus === 'notification') {
        setNotifFeedback(
          so
            ? `Gambaleelku wuu shaqeeyey! Codka (${res.soundPlayed ? 'shidan' : 'aamus'}) iyo ogaysiiska waa la diray.`
            : `Bell test succeeded! Sound (${res.soundPlayed ? 'on' : 'muted'}) and system notification sent.`,
        );
      } else {
        setNotifFeedback(
          so
            ? `Gambaleelka gudaha App-ka wuu shaqeeyey (${res.soundPlayed ? 'cod shidan' : 'aamus'}).`
            : `In-app bell and alert tested (${res.soundPlayed ? 'sound on' : 'muted'}).`,
        );
      }
    } finally {
      setTestingAlarm(false);
    }
  };

  const handleProfileWeightSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(weightInput);
    if (!Number.isFinite(num) || num < 25 || num > 260) return;
    onSaveWeeklyWeight(num);
    setWeightSavedMsg(
      so
        ? `Miisaankaaga (${num.toFixed(1)} kg) waa la kaydiyey! Waxaa lagaa weydiin doonaa mar kale 7 maalmood ka dib.`
        : `Weight (${num.toFixed(1)} kg) saved! Next check-in will be in 7 days.`,
    );
    window.setTimeout(() => setWeightSavedMsg(''), 4000);
  };

  const stepWeight = (delta: number) => {
    const base = Number(weightInput) || weeklyWeightStatus.lastWeightKg || 75;
    const next = Math.max(30, Math.min(250, Math.round((base + delta) * 10) / 10));
    setWeightInput(String(next));
  };

  const whatsappActive =
    Boolean(supportConfig?.supportWhatsappConfigured) &&
    isWhatsappSupportConfigured(supportConfig?.supportWhatsappNumber);
  const whatsappUrl = whatsappActive
    ? buildSafeWhatsAppSupportUrl(supportConfig?.supportWhatsappNumber, {
        customerName: book?.profile?.fullName || 'Macmiil',
        safeReferenceId: book?.passInfo?.passCode || '—',
        reason: so
          ? 'Waxaan u baahanahay caawimaad ku saabsan jadwalkayga maalinlaha ah.'
          : 'I need support with my daily FitPlan schedule.',
      })
    : null;

  const subTone: 'green' | 'amber' | 'red' =
    subscriptionCountdown.status === 'expired'
      ? 'red'
      : subscriptionCountdown.status === 'expiring_soon'
        ? 'amber'
        : 'green';

  return (
    <div className="space-y-5">
      {/* Photographic Profile & Settings Banner */}
      <SectionHeroBanner
        lang={lang}
        asset={resolveSectionHeroImage({
          section: 'profile',
          todayDateIso: new Date().toISOString().slice(0, 10),
        })}
        eyebrow={subTab === 'settings' ? (so ? 'DEJINTA · SETTINGS' : 'SETTINGS · FITPLAN') : 'PROFILE · FITPLAN'}
        amberBadge={
          subscriptionCountdown.status !== 'unlinked'
            ? so
              ? `${subscriptionCountdown.daysRemaining} maalmood ayaa haray`
              : `${subscriptionCountdown.daysRemaining} days left`
            : so
              ? 'Xisaabta & Dejinta'
              : 'Account & Settings'
        }
        title={
          subTab === 'settings'
            ? so
              ? 'Dejinta App-ka (Settings)'
              : 'App Settings'
            : so
              ? 'Profile & Xubinimada'
              : 'Profile & Membership'
        }
        subtitle={
          subTab === 'settings'
            ? so
              ? 'Beddel luqadda, habeen/maalin, qaabka jimicsiga (rag/dumar), iyo gambaleelka xusuusinta.'
              : 'Manage language, dark/light theme, male/female workout mode, and bell reminders.'
            : so
              ? 'Eeg maalmaha ka haray subscription-kaaga, miisaanka isbuuca, iyo xogta xisaabtaada.'
              : 'Track your remaining subscription days, weekly weight, and account details.'
        }
      />

      {/* Segmented Switch: Profile vs Settings (Dejinta) */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#EEF3EF] dark:bg-[#13241D] border border-[#DCE5DF] dark:border-[#20362D]">
        <button
          type="button"
          onClick={() => setSubTab('profile')}
          className={`min-h-[44px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition ${
            subTab === 'profile'
              ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white shadow-xs'
              : 'text-[#5C6B63] dark:text-[#98B2A6] hover:text-[#123D2B] dark:hover:text-white'
          }`}
        >
          <User className="w-4 h-4" />
          <span>{so ? 'Profile-kayga' : 'My Profile'}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('settings')}
          className={`min-h-[44px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition ${
            subTab === 'settings'
              ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white shadow-xs'
              : 'text-[#5C6B63] dark:text-[#98B2A6] hover:text-[#123D2B] dark:hover:text-white'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>{so ? 'Dejinta (Settings)' : 'Settings'}</span>
        </button>
      </div>

      {/* ===================== PROFILE TAB ===================== */}
      {subTab === 'profile' && (
        <div className="space-y-5">
          {/* Subscription Countdown Card — Shows Exact Remaining Days */}
          <WellnessCard className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#123D2B] dark:bg-[#16A36A] text-[#E8B86D] dark:text-white flex items-center justify-center shrink-0">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#16A36A] dark:text-[#34D399]">
                    {so ? 'Xaaladda Subscription-ka' : 'Subscription Status'}
                  </div>
                  <h2 className="text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                    {so ? subscriptionCountdown.planLabelSo : subscriptionCountdown.planLabelEn}
                  </h2>
                </div>
              </div>
              <span
                className={`text-xs font-extrabold whitespace-nowrap ${
                  subscriptionCountdown.status === 'expired'
                    ? 'text-[#DC2626] dark:text-[#F87171]'
                    : subscriptionCountdown.status === 'expiring_soon'
                      ? 'text-[#D97706] dark:text-[#E8B86D]'
                      : subscriptionCountdown.status === 'active'
                        ? 'text-[#16A36A] dark:text-[#34D399]'
                        : 'text-[#5C6B63] dark:text-[#98B2A6]'
                }`}
              >
                {subscriptionCountdown.status === 'expired'
                  ? so
                    ? 'Waa dhacay'
                    : 'Expired'
                  : subscriptionCountdown.status === 'expiring_soon'
                    ? so
                      ? 'Dhammaad u dhow'
                      : 'Expiring Soon'
                    : subscriptionCountdown.status === 'active'
                      ? so
                        ? 'Firfircoon'
                        : 'Active'
                      : so
                        ? 'Lama xirin'
                        : 'Unlinked'}
              </span>
            </div>

            {subscriptionCountdown.status !== 'unlinked' ? (
              <>
                <div className="rounded-2xl bg-[#F4F8F5] dark:bg-[#162821] border border-[#E2EBE5] dark:border-[#243B31] p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#5C6B63] dark:text-[#98B2A6]">
                      {so ? 'Inta maalmood ee kuu hartay' : 'Days remaining'}
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-1.5 font-mono-tabular">
                      <span className="text-3xl font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                        {subscriptionCountdown.daysRemaining}
                      </span>
                      <span className="text-xs font-bold text-[#5C6B63] dark:text-[#98B2A6]">
                        {so
                          ? `/ ${subscriptionCountdown.totalDays} maalmood`
                          : `/ ${subscriptionCountdown.totalDays} days`}
                      </span>
                    </div>
                  </div>
                  <div className="text-right text-[11px] font-mono-tabular text-[#5C6B63] dark:text-[#98B2A6] space-y-1">
                    {subscriptionCountdown.startDateIso && (
                      <div>
                        {so ? 'Bilow:' : 'Start:'}{' '}
                        <span className="font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                          {subscriptionCountdown.startDateIso}
                        </span>
                      </div>
                    )}
                    {subscriptionCountdown.expiryDateIso && (
                      <div>
                        {so ? 'Dhammaad:' : 'Ends:'}{' '}
                        <span className="font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                          {subscriptionCountdown.expiryDateIso}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <ProgressBar
                    percent={subscriptionCountdown.percentRemaining}
                    tone={subTone}
                    heightClass="h-2.5"
                  />
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#5C6B63] dark:text-[#98B2A6]">
                    <span>
                      {so
                        ? `La isticmaalay: ${subscriptionCountdown.daysElapsed} maalmood`
                        : `Used: ${subscriptionCountdown.daysElapsed} days`}
                    </span>
                    <span>{subscriptionCountdown.percentRemaining}% {so ? 'haray' : 'left'}</span>
                  </div>
                </div>

                {(subscriptionCountdown.status === 'expired' ||
                  subscriptionCountdown.status === 'expiring_soon') && (
                  <button
                    type="button"
                    onClick={onOpenClassicOnboarding}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-extrabold transition"
                  >
                    {so ? 'Cusboonaysii Subscription-ka ($5 · $10 · $15)' : 'Renew Subscription ($5 · $10 · $15)'}
                  </button>
                )}
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6] leading-relaxed">
                  {so
                    ? 'Weli xirmo FitPlan ah kuma xirna xisaabtan. Dooro xirmo 1, 3 ama 6 bilood ah si aad u furto jadwalkaaga.'
                    : 'No active FitPlan subscription is linked yet. Pick a 1, 3, or 6-month plan to start.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenClassicOnboarding}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#123D2B] dark:bg-[#16A36A] text-white text-xs font-extrabold transition"
                >
                  {so ? 'Dooro Xirmo ($5 · $10 · $15)' : 'Choose Plan ($5 · $10 · $15)'}
                </button>
              </div>
            )}
          </WellnessCard>

          {/* Weekly Weight Check-In Card in Profile */}
          <WellnessCard className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#EFFAF4] dark:bg-[#163327] text-[#16A36A] dark:text-[#34D399] flex items-center justify-center shrink-0">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                    {so ? 'Miisaanka Isbuuca' : 'Weekly Weight Check-In'}
                  </h2>
                  <p className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6]">
                    {weeklyWeightStatus.isDue
                      ? so
                        ? 'Waa waqtigii cabbirka isbuucan — meeqo ayuu miisaankaagu marayaa?'
                        : 'Time for your weekly weigh-in — what is your current weight?'
                      : so
                        ? `Cabbirka xiga wuxuu ku beegan yahay ${weeklyWeightStatus.daysUntilNext} maalmood ka dib.`
                        : `Next weekly weigh-in is in ${weeklyWeightStatus.daysUntilNext} days.`}
                  </p>
                </div>
              </div>
              {weeklyWeightStatus.lastWeightKg !== null && (
                <div className="text-right font-mono-tabular shrink-0">
                  <div className="text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                    {weeklyWeightStatus.lastWeightKg} kg
                  </div>
                  {targetWeightKg ? (
                    <div className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6]">
                      {so ? `Hadaf: ${targetWeightKg}kg` : `Goal: ${targetWeightKg}kg`}
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            <form onSubmit={handleProfileWeightSubmit} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepWeight(-0.5)}
                aria-label={so ? 'Ka jar 0.5 kg' : 'Decrease by 0.5 kg'}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F4EF] dark:bg-[#172720] border border-[#E4EAE6] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] flex items-center justify-center shrink-0"
              >
                <Minus className="w-4 h-4" />
              </button>
              <div className="relative flex-1">
                <input
                  type="number"
                  step="0.1"
                  min={25}
                  max={260}
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  placeholder={so ? 'Tusaale: 78.5' : 'e.g. 78.5'}
                  className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] text-sm font-extrabold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#5C6B63] dark:text-[#98B2A6]">
                  kg
                </span>
              </div>
              <button
                type="button"
                onClick={() => stepWeight(0.5)}
                aria-label={so ? 'Ku dar 0.5 kg' : 'Increase by 0.5 kg'}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F4EF] dark:bg-[#172720] border border-[#E4EAE6] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] flex items-center justify-center shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
              >
                <Check className="w-4 h-4" />
                <span>{so ? 'Kaydi' : 'Save'}</span>
              </button>
            </form>

            {weightSavedMsg && <SemanticBanner tone="green" title={weightSavedMsg} />}
          </WellnessCard>

          {/* Member Details, Connectivity & Shortcuts */}
          <WellnessCard className="space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#123D2B] dark:bg-[#163327] text-white flex items-center justify-center shrink-0">
                <User className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#123D2B] dark:text-[#ECF4EF] truncate">
                  {book?.profile?.fullName?.trim() || (so ? 'Macmiilka FitPlan' : 'FitPlan Member')}
                </h2>
                <div className="text-xs text-[#5C6B63] dark:text-[#98B2A6] font-mono-tabular mt-0.5">
                  {book?.passInfo?.passCode
                    ? `Pass: ${book.passInfo.passCode}`
                    : so
                      ? 'QR Pass weli lama xirin'
                      : 'No QR Pass linked yet'}
                  {' · '}
                  {trainerGender === 'dumar'
                    ? so
                      ? 'Jimicsi: Dumar Xijaaban'
                      : 'Workout: Modest Female'
                    : so
                      ? 'Jimicsi: Rag'
                      : 'Workout: Male'}
                </div>
              </div>
            </div>

            {/* Sync & Connectivity Status */}
            <div className="rounded-xl bg-[#F8FAF8] dark:bg-[#162821] border border-[#E8ECEA] dark:border-[#243B31] p-3.5 flex flex-col gap-3">
              <div className="flex items-center gap-2.5 text-xs text-[#123D2B] dark:text-[#ECF4EF]">
                {isOnline ? (
                  <Cloud className="w-4 h-4 text-[#16A36A] shrink-0" />
                ) : (
                  <CloudOff className="w-4 h-4 text-[#D97706] shrink-0" />
                )}
                <span>
                  {!isOnline
                    ? so
                      ? 'Offline — Isbeddelkaagu wuxuu ku kaydsan yahay telefoonkaaga.'
                      : 'Offline — Changes are safely stored locally.'
                    : hasPendingSync
                      ? so
                        ? 'Online — Waxaa jira xog sugaysa in la mideeyo.'
                        : 'Online — Local updates pending sync.'
                      : so
                        ? 'Online — Xogtaadu way mideysan tahay.'
                        : 'Online — Your data is synchronized.'}
                </span>
              </div>
              {book?.passInfo?.passCode && (
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={isSyncing || !isOnline}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] hover:bg-[#F8FAF8] disabled:opacity-50 text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{so ? 'Midee Hadda' : 'Sync Now'}</span>
                </button>
              )}
            </div>

            {/* Google Sleep / Fit Integration */}
            {onOpenGoogleSleep && (
              <div className="rounded-xl bg-[#F5F4EF] dark:bg-[#162821] border border-[#E4EAE6] dark:border-[#243B31] p-3.5 flex flex-col gap-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#123D2B] text-[#E8B86D] flex items-center justify-center shrink-0">
                    <Moon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                      Google Sleep / Google Fit
                    </div>
                    <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] leading-snug">
                      {googleSleepConnected
                        ? googleSleepEmail ||
                          (so
                            ? 'Waa ku xiran yahay — warbixinta hurdada si otomaatig ah ayaa loo akhriyaa.'
                            : 'Connected — sleep reports sync automatically.')
                        : so
                          ? 'Ku xir Google Fit si warbixinta hurdadaada maalinlaha ah si otomaatig ah looga soo akhriyo.'
                          : 'Connect Google Fit to read your nightly sleep reports automatically.'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenGoogleSleep}
                  className={`w-full min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition ${
                    googleSleepConnected
                      ? 'bg-[#EFFAF4] dark:bg-[#143326] border border-[#16A36A] text-[#123D2B] dark:text-[#ECF4EF]'
                      : 'bg-[#16A36A] hover:bg-[#128A59] text-white'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {googleSleepConnected
                      ? so
                        ? 'Cusboonaysii Google Sleep'
                        : 'Sync Google Sleep'
                      : so
                        ? 'Ku Xir Google Sleep'
                        : 'Connect Google Sleep'}
                  </span>
                </button>
              </div>
            )}

            {/* Quick Navigation Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSubTab('settings')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#123D2B] dark:bg-[#16A36A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Settings className="w-4 h-4" />
                <span>{so ? 'Fur Dejinta' : 'Open Settings'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenClassicBook}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#162821] text-[#123D2B] dark:text-[#ECF4EF] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4" />
                <span>{so ? 'Buugga & PDF' : 'Book & PDF'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenQrCheckin}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#162821] text-[#123D2B] dark:text-[#ECF4EF] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <QrCode className="w-4 h-4" />
                <span>QR Check-In</span>
              </button>
              <button
                type="button"
                onClick={onOpenClassicHome}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#162821] text-[#123D2B] dark:text-[#ECF4EF] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Home className="w-4 h-4" />
                <span>{so ? 'Bogga Hore' : 'Home Page'}</span>
              </button>
            </div>
          </WellnessCard>

          {/* Support & Contact FitPlan */}
          <WellnessCard id="support-section" className="space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#16A36A]" />
              <h2 className="text-base font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                {so ? 'La Xiriir FitPlan (Caawimaad)' : 'Contact FitPlan Support'}
              </h2>
            </div>

            {whatsappUrl ? (
              <div className="space-y-3">
                <p className="text-xs text-[#475569] dark:text-[#98B2A6]">
                  {so
                    ? 'Taageerada WhatsApp ee FitPlan way shaqeynaysaa. Waxaad si toos ah ula xiriiri kartaa kooxda taageerada.'
                    : 'FitPlan WhatsApp support is active. Contact our team directly below.'}
                </p>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-sm font-bold inline-flex items-center gap-2"
                >
                  <span>{so ? 'La Xiriir FitPlan (WhatsApp)' : 'Contact FitPlan on WhatsApp'}</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            ) : (
              <SemanticBanner
                tone="amber"
                title={so ? 'WhatsApp Support weli lama hawlgelin' : 'WhatsApp Support is not currently configured'}
                body={
                  so
                    ? 'Lambarka rasmiga ah ee WhatsApp weli laguma xirin nidaamka. Fadlan adeegso bogga QR Check-In si aad codsi taageero ugu dirto FitPlan.'
                    : 'Official WhatsApp support is not configured right now. Use the in-app QR Check-In support form to reach FitPlan.'
                }
              >
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onOpenQrCheckin}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#123D2B] text-white text-xs font-bold whitespace-nowrap"
                  >
                    {so ? 'Dir Codsi Taageero (QR Check-In)' : 'Send Support Request'}
                  </button>
                </div>
              </SemanticBanner>
            )}

            {onStartAppTour && (
              <div className="pt-3 border-t border-[#E8ECEA] dark:border-[#20362D]">
                <button
                  type="button"
                  onClick={onStartAppTour}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#F5F8F6] dark:bg-[#172820] hover:bg-[#EAF4EE] dark:hover:bg-[#1D3329] border border-[#DCE6DF] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] text-xs sm:text-sm font-extrabold flex items-center justify-between gap-2 transition"
                >
                  <span className="inline-flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#16A36A] shrink-0" />
                    <span>
                      {so
                        ? 'Dib u Arag Tilmaanta App-ka (5 Tallaabo)'
                        : 'Replay App Guide (5 Steps)'}
                    </span>
                  </span>
                  <span className="text-[11px] font-bold text-[#16A36A] dark:text-[#34D399] whitespace-nowrap">
                    {so ? 'Bilow →' : 'Start →'}
                  </span>
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-[#E8ECEA] dark:border-[#20362D] flex items-center justify-between text-xs text-[#5C6B63] dark:text-[#98B2A6]">
              <span>FitPlan Somalia</span>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1 hover:text-[#123D2B] dark:hover:text-white font-semibold"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            </div>
          </WellnessCard>
        </div>
      )}

      {/* ===================== SETTINGS (DEJINTA) TAB ===================== */}
      {subTab === 'settings' && (
        <div id="settings-section" className="space-y-5">
          {/* Core App Preferences: Language, Dark/Light Mode, Workout Mode (Male/Female), Weekly Weight Prompt */}
          <WellnessCard className="space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#E8ECEA] dark:border-[#20362D]">
              <Settings className="w-5 h-5 text-[#16A36A]" />
              <div>
                <h2 className="text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                  {so ? 'Dejinta Guud ee App-ka' : 'General App Settings'}
                </h2>
                <p className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6]">
                  {so
                    ? 'Doorashooyinkaaga si toos ah ayaa loogu kaydiyaa telefoonkaaga.'
                    : 'Your preferences are saved automatically on this device.'}
                </p>
              </div>
            </div>

            {/* 1. Language Switcher */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                <Globe className="w-4 h-4 text-[#16A36A]" />
                <span>{so ? 'Luqadda App-ka (Language)' : 'App Language'}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F1F5F3] dark:bg-[#162821] border border-[#E2E8F0] dark:border-[#243B31]">
                <button
                  type="button"
                  onClick={() => onChangeLang('so')}
                  className={`min-h-[42px] rounded-lg text-xs font-extrabold transition ${
                    lang === 'so'
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white'
                      : 'text-[#475569] dark:text-[#98B2A6]'
                  }`}
                >
                  Soomaali
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLang('en')}
                  className={`min-h-[42px] rounded-lg text-xs font-extrabold transition ${
                    lang === 'en'
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white'
                      : 'text-[#475569] dark:text-[#98B2A6]'
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            {/* 2. Theme Mode: Light (Maalin) vs Dark (Habeen) */}
            <div className="space-y-2 pt-2 border-t border-[#EDF2EE] dark:border-[#20362D]">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                {theme === 'dark' ? (
                  <Moon className="w-4 h-4 text-[#E8B86D]" />
                ) : (
                  <Sun className="w-4 h-4 text-[#D97706]" />
                )}
                <span>{so ? 'Muuqaalka Shaashadda (Maalin / Habeen)' : 'Appearance (Light / Dark)'}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F1F5F3] dark:bg-[#162821] border border-[#E2E8F0] dark:border-[#243B31]">
                <button
                  type="button"
                  onClick={() => onChangeTheme('light')}
                  className={`min-h-[42px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                    theme === 'light'
                      ? 'bg-[#123D2B] text-white'
                      : 'text-[#475569] dark:text-[#98B2A6]'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  <span>{so ? 'Maalin (Iftiin)' : 'Light Mode'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('dark')}
                  className={`min-h-[42px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                    theme === 'dark'
                      ? 'bg-[#16A36A] text-white'
                      : 'text-[#475569] dark:text-[#98B2A6]'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                  <span>{so ? 'Habeen (Madow)' : 'Dark Mode'}</span>
                </button>
              </div>
            </div>

            {/* 3. Workout Mode: Male vs Modest Hijabi Female */}
            <div className="space-y-2 pt-2 border-t border-[#EDF2EE] dark:border-[#20362D]">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                <UserCheck className="w-4 h-4 text-[#16A36A]" />
                <span>{so ? 'Qaabka Jimicsiga (Rag / Dumar Xijaaban)' : 'Workout Trainer Mode'}</span>
              </div>
              <p className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6]">
                {so
                  ? 'Waxay beddeshaa dhammaan 120-ka video iyo sawirrada 3D ee bogga jimicsiga.'
                  : 'Switches all 120 exercise videos and 3D guides across the app.'}
              </p>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F1F5F3] dark:bg-[#162821] border border-[#E2E8F0] dark:border-[#243B31]">
                <button
                  type="button"
                  onClick={() => onChangeTrainerGender('rag')}
                  className={`min-h-[42px] rounded-lg text-xs font-extrabold transition ${
                    trainerGender === 'rag'
                      ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white'
                      : 'text-[#475569] dark:text-[#98B2A6]'
                  }`}
                >
                  {so ? 'Rag (60 Video)' : 'Male (60 Videos)'}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTrainerGender('dumar')}
                  className={`min-h-[42px] rounded-lg text-xs font-extrabold transition ${
                    trainerGender === 'dumar'
                      ? 'bg-[#16A36A] text-white'
                      : 'text-[#475569] dark:text-[#98B2A6]'
                  }`}
                >
                  {so ? 'Dumar Xijaaban (60)' : 'Modest Female (60)'}
                </button>
              </div>
            </div>

            {/* 4. Weekly Weight Check-In Toggle */}
            <div className="pt-2 border-t border-[#EDF2EE] dark:border-[#20362D]">
              <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
                <div className="flex items-start gap-2.5">
                  <Scale className="w-4 h-4 text-[#16A36A] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                      {so ? 'Su’aasha Miisaanka (Isbuucii Mar)' : 'Weekly Weight Check-In'}
                    </div>
                    <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6]">
                      {so
                        ? 'Todobaadkii mar weydii: "Meeqo ayuu miisaankaagu marayaa?"'
                        : 'Ask once every 7 days for your updated body weight.'}
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={weeklyWeightReminderEnabled}
                  onChange={(e) => onToggleWeeklyWeightReminder(e.target.checked)}
                  className="w-5 h-5 accent-[#16A36A] shrink-0"
                />
              </label>
            </div>

            {/* 5. Optional WhatsApp Daily Target Report Opt-In */}
            {onToggleWhatsappDailyReport && (
              <div className="pt-2 border-t border-[#EDF2EE] dark:border-[#20362D]">
                <label className="flex items-start justify-between gap-3 cursor-pointer min-h-[44px]">
                  <div className="flex items-start gap-2.5">
                    <MessageCircle className="w-4 h-4 text-[#16A36A] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                        {so
                          ? 'Warbixinta Maalinlaha ah ee WhatsApp (Ikhtiyaari)'
                          : 'Daily WhatsApp Target Report (Optional)'}
                      </div>
                      <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] leading-relaxed">
                        {so
                          ? 'Haddii aad daarato, kooxda FitPlan waxay kuu soo diri kartaa warbixinta target-kaaga maanta (waxa aad buuxisay, waxa kaa dhiman & hurdada) — mar kasta waad demin kartaa.'
                          : 'When enabled, FitPlan can send your daily target summary on WhatsApp (what you completed, missed, and remaining) — opt out anytime.'}
                      </div>
                      <div className="mt-1.5 text-[11px] font-bold">
                        <span
                          className={
                            whatsappDailyReportOptIn
                              ? 'text-[#16A36A] dark:text-[#34D399]'
                              : 'text-[#5C6B63] dark:text-[#98B2A6]'
                          }
                        >
                          {whatsappDailyReportOptIn
                            ? so
                              ? 'Daaran · Waxaad ogolaatay warbixinta maalinlaha ee WhatsApp'
                              : 'Enabled · Daily WhatsApp report opted in'
                            : so
                              ? 'Damsan · Kaliya waxaa loo diraa ciddii rabta'
                              : 'Off · Only sent if you opt in'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={whatsappDailyReportOptIn}
                    onChange={(e) => onToggleWhatsappDailyReport(e.target.checked)}
                    className="w-5 h-5 accent-[#16A36A] shrink-0 mt-0.5"
                  />
                </label>
              </div>
            )}
          </WellnessCard>

          {/* 5. Reminders & Bell (Xusuusinta & Gambaleelka) */}
          <WellnessCard id="reminders-section" className="space-y-5">
            <div className="flex flex-col gap-3 pb-4 border-b border-[#E8ECEA] dark:border-[#20362D]">
              <div className="flex items-start gap-2.5">
                <Bell className="w-5 h-5 text-[#16A36A] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-extrabold text-[#123D2B] dark:text-[#ECF4EF]">
                    {so ? 'Xusuusinta & Gambaleelka' : 'Reminders & Bell Alerts'}
                  </h2>
                  <div className="text-xs text-[#5C6B63] dark:text-[#98B2A6]">
                    {so ? 'Saacadda hadda:' : 'Current time:'}{' '}
                    <span className="font-mono-tabular font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                      {tzClock}
                    </span>
                    <span className="mx-1.5 opacity-50">·</span>
                    <span className="font-mono-tabular">{reminders.timezone}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF] cursor-pointer min-h-[40px]">
                  <input
                    type="checkbox"
                    checked={reminders.enabled}
                    onChange={(e) => onChangeReminders({ ...reminders, enabled: e.target.checked })}
                    className="w-4 h-4 accent-[#16A36A]"
                  />
                  <span>{so ? 'Daar Xusuusinta' : 'Enable Reminders'}</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF] cursor-pointer min-h-[40px]">
                  <input
                    type="checkbox"
                    checked={reminders.soundEnabled !== false}
                    onChange={(e) => onChangeReminders({ ...reminders, soundEnabled: e.target.checked })}
                    className="w-4 h-4 accent-[#16A36A]"
                  />
                  <Volume2 className="w-3.5 h-3.5 text-[#16A36A]" />
                  <span>{so ? 'Codka Gambaleelka' : 'Bell Sound'}</span>
                </label>
              </div>
            </div>

            {/* Timezone & Test Bell */}
            <div className="grid grid-cols-1 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#123D2B] dark:text-[#ECF4EF] block">
                  {so ? 'Aagga Waqtiga (Timezone)' : 'Timezone'}
                </label>
                <select
                  value={reminders.timezone}
                  onChange={(e) => onChangeReminders({ ...reminders, timezone: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] text-xs font-semibold text-[#123D2B] dark:text-[#ECF4EF]"
                >
                  {timezoneOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              {onTestAlarm && (
                <button
                  type="button"
                  onClick={() => void handleTestAlarmClick()}
                  disabled={testingAlarm}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#16A36A] bg-[#ECFDF5] dark:bg-[#123225] hover:bg-[#D1FAE5] dark:hover:bg-[#174231] text-[#065F46] dark:text-[#A7F3D0] text-xs font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap transition disabled:opacity-60"
                >
                  <Bell className="w-4 h-4" />
                  <span>
                    {testingAlarm
                      ? so
                        ? 'Waa la tijaabinayaa...'
                        : 'Testing...'
                      : so
                        ? 'Tijaabi Gambaleelka Hadda'
                        : 'Test Bell Now'}
                  </span>
                </button>
              )}
            </div>

            {/* Browser / PWA notification permission control */}
            <div className="rounded-xl bg-[#F8FAF8] dark:bg-[#162821] border border-[#E8ECEA] dark:border-[#243B31] p-3.5 flex flex-col gap-3">
              <div className="text-xs text-[#475569] dark:text-[#98B2A6] space-y-0.5">
                <div className="font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                  {so ? 'Ogaysiisyada Telefoonka / Browser-ka' : 'Phone / Browser Notifications'}
                </div>
                <div>
                  {browserPerm === 'granted'
                    ? so
                      ? 'Browser-ku wuu oggolaaday ogaysiisyada dibadda.'
                      : 'Browser permission granted.'
                    : browserPerm === 'denied'
                      ? so
                        ? 'Browser-ku wuu xannibay Notifications. Fur Site Settings si aad u oggolaato, ama isticmaal gambaleelka gudaha App-ka.'
                        : 'Notifications blocked in browser settings. Allow them in Site Settings, or rely on in-app alerts.'
                      : browserPerm === 'unsupported'
                        ? so
                          ? 'Browser-kan ma taageero ogaysiis dibadda ah — xusuusinta gudaha App-ka ayaa shaqeynaysa.'
                          : 'Notifications unsupported here — in-app alerts remain active.'
                        : so
                          ? 'Taabo badhanka si aad u oggolaato ogaysiisyada dibadda iyo codka gambaleelka.'
                          : 'Tap to enable system notifications and bell sound.'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleBrowserNotifications}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  reminders.browserNotificationsEnabled && browserPerm === 'granted'
                    ? 'bg-[#16A36A] text-white'
                    : 'bg-[#123D2B] dark:bg-[#1E4736] text-white'
                }`}
              >
                {reminders.browserNotificationsEnabled && browserPerm === 'granted'
                  ? so
                    ? 'Waa Shidan Yahay'
                    : 'Enabled'
                  : so
                    ? 'Daar Ogaysiisyada'
                    : 'Enable Alerts'}
              </button>
            </div>

            {notifFeedback && <SemanticBanner tone="green" title={notifFeedback} />}

            {/* Meal Reminders */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#123D2B] dark:text-[#ECF4EF]">
                {so ? 'Xusuusinta Cuntooyinka' : 'Meal Reminders'}
              </h3>
              <div className="divide-y divide-[#E8ECEA] dark:divide-[#20362D] rounded-xl border border-[#E2E8F0] dark:border-[#243B31]">
                {reminders.meals.map((meal) => (
                  <div key={meal.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#123D2B] dark:text-[#ECF4EF] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={meal.enabled}
                        onChange={(e) =>
                          onChangeReminders({
                            ...reminders,
                            meals: reminders.meals.map((m) =>
                              m.id === meal.id ? { ...m, enabled: e.target.checked } : m,
                            ),
                          })
                        }
                        className="w-4 h-4 accent-[#16A36A]"
                      />
                      <span>{so ? meal.labelSo : meal.labelEn}</span>
                    </label>
                    <input
                      type="time"
                      value={meal.time}
                      onChange={(e) =>
                        onChangeReminders({
                          ...reminders,
                          meals: reminders.meals.map((m) =>
                            m.id === meal.id ? { ...m, time: e.target.value } : m,
                          ),
                        })
                      }
                      className="min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] text-xs font-bold font-mono-tabular text-[#123D2B] dark:text-[#ECF4EF]"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Water, Workout & Quiet Hours */}
            <div className="grid grid-cols-1 gap-3.5">
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243B31] p-4 space-y-3">
                <label className="flex items-center justify-between gap-2 text-sm font-bold text-[#123D2B] dark:text-[#ECF4EF] cursor-pointer">
                  <span>{so ? 'Xusuusinta Biyaha' : 'Water Reminders'}</span>
                  <input
                    type="checkbox"
                    checked={reminders.water.enabled}
                    onChange={(e) =>
                      onChangeReminders({
                        ...reminders,
                        water: { ...reminders.water, enabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#16A36A]"
                  />
                </label>
                <div className="space-y-1.5 text-xs">
                  <label className="text-[#5C6B63] dark:text-[#98B2A6] block">
                    {so ? 'Intee u dhexeysa?' : 'Interval'}
                  </label>
                  <select
                    value={reminders.water.intervalMinutes}
                    onChange={(e) =>
                      onChangeReminders({
                        ...reminders,
                        water: { ...reminders.water, intervalMinutes: Number(e.target.value) || 120 },
                      })
                    }
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] font-semibold text-[#123D2B] dark:text-[#ECF4EF]"
                  >
                    <option value={60}>{so ? 'Saacad kasta' : 'Every 1 hour'}</option>
                    <option value={90}>{so ? '1.5 saac kasta' : 'Every 1.5 hours'}</option>
                    <option value={120}>{so ? '2 saac kasta' : 'Every 2 hours'}</option>
                    <option value={180}>{so ? '3 saac kasta' : 'Every 3 hours'}</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[#5C6B63] dark:text-[#98B2A6] block">{so ? 'Bilow' : 'Start'}</label>
                    <input
                      type="time"
                      value={reminders.water.startTime}
                      onChange={(e) =>
                        onChangeReminders({
                          ...reminders,
                          water: { ...reminders.water, startTime: e.target.value },
                        })
                      }
                      className="w-full min-h-[38px] px-2 rounded-lg border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] font-mono-tabular font-bold text-[#123D2B] dark:text-[#ECF4EF]"
                    />
                  </div>
                  <div>
                    <label className="text-[#5C6B63] dark:text-[#98B2A6] block">{so ? 'Dhammaad' : 'End'}</label>
                    <input
                      type="time"
                      value={reminders.water.endTime}
                      onChange={(e) =>
                        onChangeReminders({
                          ...reminders,
                          water: { ...reminders.water, endTime: e.target.value },
                        })
                      }
                      className="w-full min-h-[38px] px-2 rounded-lg border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] font-mono-tabular font-bold text-[#123D2B] dark:text-[#ECF4EF]"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243B31] p-4 space-y-3">
                <label className="flex items-center justify-between gap-2 text-sm font-bold text-[#123D2B] dark:text-[#ECF4EF] cursor-pointer">
                  <span>{so ? 'Xusuusinta Jimicsiga' : 'Workout Reminder'}</span>
                  <input
                    type="checkbox"
                    checked={reminders.workout.enabled}
                    onChange={(e) =>
                      onChangeReminders({
                        ...reminders,
                        workout: { ...reminders.workout, enabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#16A36A]"
                  />
                </label>
                <div className="space-y-1.5 text-xs">
                  <label className="text-[#5C6B63] dark:text-[#98B2A6] block">
                    {so ? 'Waqtiga jimicsiga' : 'Workout time'}
                  </label>
                  <input
                    type="time"
                    value={reminders.workout.time}
                    onChange={(e) =>
                      onChangeReminders({
                        ...reminders,
                        workout: { ...reminders.workout, time: e.target.value },
                      })
                    }
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] font-mono-tabular font-bold text-[#123D2B] dark:text-[#ECF4EF]"
                  />
                </div>
                <div className="space-y-1 text-xs">
                  <label className="text-[#5C6B63] dark:text-[#98B2A6] block">
                    {so ? 'Ka hor intaan la bilaabin' : 'Alert before'}
                  </label>
                  <select
                    value={reminders.workout.leadMinutes}
                    onChange={(e) =>
                      onChangeReminders({
                        ...reminders,
                        workout: { ...reminders.workout, leadMinutes: Number(e.target.value) },
                      })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] font-semibold text-[#123D2B] dark:text-[#ECF4EF]"
                  >
                    <option value={0}>{so ? 'Waqtiga saxda ah' : 'At exact time'}</option>
                    <option value={5}>{so ? '5 daqiiqo ka hor' : '5 minutes before'}</option>
                    <option value={15}>{so ? '15 daqiiqo ka hor' : '15 minutes before'}</option>
                    <option value={30}>{so ? '30 daqiiqo ka hor' : '30 minutes before'}</option>
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243B31] p-4 space-y-3">
                <label className="flex items-center justify-between gap-2 text-sm font-bold text-[#123D2B] dark:text-[#ECF4EF] cursor-pointer">
                  <span>{so ? 'Xusuusinta & Alarm-ka Hurdada' : 'Sleep Bedtime & Wake-Up Alarm'}</span>
                  <input
                    type="checkbox"
                    checked={reminders.sleep?.enabled ?? true}
                    onChange={(e) => {
                      const bed = reminders.sleep?.bedtime || '22:00';
                      const hrs = Number(reminders.sleep?.targetHours) || 8;
                      onChangeReminders({
                        ...reminders,
                        sleep: {
                          enabled: e.target.checked,
                          bedtime: bed,
                          targetHours: hrs,
                          wakeTime: computeWakeTimeHhmm(bed, hrs),
                        },
                      });
                    }}
                    className="w-4 h-4 accent-[#16A36A]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="space-y-1">
                    <label className="text-[#5C6B63] dark:text-[#98B2A6] block">
                      {so ? 'Waqtiga hurdada' : 'Bedtime'}
                    </label>
                    <input
                      type="time"
                      value={reminders.sleep?.bedtime || '22:00'}
                      onChange={(e) => {
                        const bed = e.target.value || '22:00';
                        const hrs = Number(reminders.sleep?.targetHours) || 8;
                        onChangeReminders({
                          ...reminders,
                          sleep: {
                            enabled: reminders.sleep?.enabled ?? true,
                            bedtime: bed,
                            targetHours: hrs,
                            wakeTime: computeWakeTimeHhmm(bed, hrs),
                          },
                        });
                      }}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] font-mono-tabular font-bold text-[#123D2B] dark:text-[#ECF4EF]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[#5C6B63] dark:text-[#98B2A6] block">
                      {so ? 'Saacadaha hurdada' : 'Sleep duration'}
                    </label>
                    <select
                      value={Number(reminders.sleep?.targetHours) || 8}
                      onChange={(e) => {
                        const bed = reminders.sleep?.bedtime || '22:00';
                        const hrs = Number(e.target.value) || 8;
                        onChangeReminders({
                          ...reminders,
                          sleep: {
                            enabled: reminders.sleep?.enabled ?? true,
                            bedtime: bed,
                            targetHours: hrs,
                            wakeTime: computeWakeTimeHhmm(bed, hrs),
                          },
                        });
                      }}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] font-mono-tabular font-bold text-[#123D2B] dark:text-[#ECF4EF]"
                    >
                      <option value={6}>6 {so ? 'saac' : 'hours'}</option>
                      <option value={7}>7 {so ? 'saac' : 'hours'}</option>
                      <option value={7.5}>7.5 {so ? 'saac' : 'hours'}</option>
                      <option value={8}>8 {so ? 'saac' : 'hours'}</option>
                      <option value={9}>9 {so ? 'saac' : 'hours'}</option>
                    </select>
                  </div>
                </div>
                <p className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] leading-relaxed">
                  {so
                    ? `Alarm-ka “Ma soo kacday?” wuxuu kuu dhacayaa ${computeWakeTimeHhmm(reminders.sleep?.bedtime || '22:00', Number(reminders.sleep?.targetHours) || 8)}. Haddii aad ka hor soo kacdo waqtigaaga ayaad sheegi kartaa si toos loogu diiwaangeliyo.`
                    : `Wake-up alarm (“Are you awake?”) will ring at ${computeWakeTimeHhmm(reminders.sleep?.bedtime || '22:00', Number(reminders.sleep?.targetHours) || 8)}. You can also log an earlier wake-up time anytime.`}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243B31] p-4 space-y-3">
                <label className="flex items-center justify-between gap-2 text-sm font-bold text-[#123D2B] dark:text-[#ECF4EF] cursor-pointer">
                  <span>{so ? 'Saacadaha Aamusan' : 'Quiet Hours'}</span>
                  <input
                    type="checkbox"
                    checked={reminders.quietHours.enabled}
                    onChange={(e) =>
                      onChangeReminders({
                        ...reminders,
                        quietHours: { ...reminders.quietHours, enabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#16A36A]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[#5C6B63] dark:text-[#98B2A6] block">{so ? 'Bilow' : 'Start'}</label>
                    <input
                      type="time"
                      value={reminders.quietHours.start}
                      onChange={(e) =>
                        onChangeReminders({
                          ...reminders,
                          quietHours: { ...reminders.quietHours, start: e.target.value },
                        })
                      }
                      className="w-full min-h-[40px] px-2 rounded-lg border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] font-mono-tabular font-bold text-[#123D2B] dark:text-[#ECF4EF]"
                    />
                  </div>
                  <div>
                    <label className="text-[#5C6B63] dark:text-[#98B2A6] block">{so ? 'Dhammaad' : 'End'}</label>
                    <input
                      type="time"
                      value={reminders.quietHours.end}
                      onChange={(e) =>
                        onChangeReminders({
                          ...reminders,
                          quietHours: { ...reminders.quietHours, end: e.target.value },
                        })
                      }
                      className="w-full min-h-[40px] px-2 rounded-lg border border-[#CBD5E1] dark:border-[#2B463B] bg-white dark:bg-[#0D1A14] font-mono-tabular font-bold text-[#123D2B] dark:text-[#ECF4EF]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </WellnessCard>
        </div>
      )}
    </div>
  );
}
