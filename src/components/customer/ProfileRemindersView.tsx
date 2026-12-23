import React, { useState } from 'react';
import {
  Bell,
  BookOpen,
  Cloud,
  CloudOff,
  ExternalLink,
  Globe,
  HelpCircle,
  Home,
  QrCode,
  RefreshCw,
  Shield,
  User,
} from 'lucide-react';
import { buildSafeWhatsAppSupportUrl, isWhatsappSupportConfigured } from '../../lib/fitplanDomain';
import {
  getCurrentHhmmInTimezone,
  resolveSectionHeroImage,
  type CustomerReminderSettings,
} from '../../lib/fitplanSmartExperience';
import { getReminderTimezoneOptions } from '../../lib/alarmNotifications';
import type { AppLanguage, PublicSupportConfig, SavedUnlockedBook } from '../../lib/customerStore';
import { SemanticBanner, WellnessCard } from './ui';
import { SectionHeroBanner } from './SectionHeroBanner';

interface ProfileRemindersViewProps {
  lang: AppLanguage;
  onChangeLang: (lang: AppLanguage) => void;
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
  focusSectionId?: string;
}

export function ProfileRemindersView({
  lang,
  onChangeLang,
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
  focusSectionId,
}: ProfileRemindersViewProps) {
  const so = lang === 'so';
  const [notifFeedback, setNotifFeedback] = useState('');
  const [testingAlarm, setTestingAlarm] = useState(false);
  const [tzClock, setTzClock] = useState(() => getCurrentHhmmInTimezone(reminders.timezone));

  React.useEffect(() => {
    const updateClock = () => setTzClock(getCurrentHhmmInTimezone(reminders.timezone));
    updateClock();
    const id = window.setInterval(updateClock, 15_000);
    return () => window.clearInterval(id);
  }, [reminders.timezone]);

  const timezoneOptions = React.useMemo(
    () => getReminderTimezoneOptions(reminders.timezone),
    [reminders.timezone],
  );

  React.useEffect(() => {
    if (!focusSectionId) return;
    const el = document.getElementById(focusSectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
            ? 'Ogolaanshaha lama siin — fadlan fur Settings-ka browser-ka haddii aad rabto ogaysiis dibadda ah, ama isticmaal xusuusinta & codka gudaha App-ka.'
            : 'Permission not granted — enable it in browser settings for background alerts, or use in-app reminders and sound.',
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
            ? `✓ Tijaabada alarm-ka way shaqeysay! Banner-ka, codka (${res.soundPlayed ? 'shidan' : 'aamus'}), iyo ogaysiiska telefoonka waa la diray.`
            : `✓ Test alarm succeeded! Banner, sound (${res.soundPlayed ? 'on' : 'muted'}), and system notification sent.`,
        );
      } else if (res.notifStatus === 'blocked') {
        setNotifFeedback(
          so
            ? `✓ Banner-ka iyo codka alarm-ka gudaha App-ka way shaqeynayaan (${res.soundPlayed ? 'cod shidan' : 'aamus'}). Si aad dibadda uga hesho, taabo "Daar Ogaysiisyada" oo oggolow Notifications.`
            : `✓ In-app alarm banner and sound fired (${res.soundPlayed ? 'sound on' : 'muted'}). Click "Enable Browser Alerts" to also allow OS notifications.`,
        );
      } else {
        setNotifFeedback(
          so
            ? '✓ Banner-ka iyo codka alarm-ka gudaha App-ka waa la tijaabiyey.'
            : '✓ In-app alarm banner and sound tested.',
        );
      }
    } finally {
      setTestingAlarm(false);
    }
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

  return (
    <div className="space-y-6">
      {/* Photographic Profile & Wellness Banner */}
      <SectionHeroBanner
        lang={lang}
        asset={resolveSectionHeroImage({
          section: 'profile',
          todayDateIso: new Date().toISOString().slice(0, 10),
        })}
        eyebrow={so ? 'PROFILE · FITPLAN' : 'PROFILE · FITPLAN'}
        amberBadge={
          book?.passInfo?.passCode
            ? `Pass: ${book.passInfo.passCode}`
            : so
              ? 'Xisaabta & Xusuusinta'
              : 'Account & Reminders'
        }
        title={so ? 'Profile & Caawimaad' : 'Profile & Support'}
        subtitle={
          so
            ? 'Maamul xisaabtaada, luqadda, xusuusinta maalinlaha ah, iyo taageerada rasmiga ah ee FitPlan.'
            : 'Manage your account, language, daily reminders, quiet hours, and FitPlan support.'
        }
      />

      {/* Account, Plan & Language Card */}
      <WellnessCard className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#0F2438] text-white flex items-center justify-center shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0F2438]">
                {book?.profile?.fullName?.trim() || (so ? 'Macmiilka FitPlan' : 'FitPlan Member')}
              </h2>
              <div className="text-xs text-[#64748B] font-mono-tabular mt-0.5">
                {book?.passInfo?.passCode
                  ? `Pass: ${book.passInfo.passCode} · ${book.selectedPlan || '3m'}`
                  : so ? 'QR Pass weli lama xirin' : 'No QR Pass linked yet'}
              </div>
            </div>
          </div>

          {/* Language Toggle SO / EN */}
          <div className="flex items-center gap-2 shrink-0">
            <Globe className="w-4 h-4 text-[#64748B]" />
            <div className="inline-flex p-1 rounded-xl bg-[#F1F5F3] border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => onChangeLang('so')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-bold ${
                  lang === 'so' ? 'bg-[#0F2438] text-white' : 'text-[#475569]'
                }`}
              >
                Soomaali
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-bold ${
                  lang === 'en' ? 'bg-[#0F2438] text-white' : 'text-[#475569]'
                }`}
              >
                English
              </button>
            </div>
          </div>
        </div>

        {/* Sync & Connectivity Status */}
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E8ECEA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[#0F2438]">
            {isOnline ? (
              <Cloud className="w-4 h-4 text-[#0F9D6E] shrink-0" />
            ) : (
              <CloudOff className="w-4 h-4 text-[#D97706] shrink-0" />
            )}
            <span>
              {!isOnline
                ? so
                  ? 'Offline — Isbeddelkaagu wuxuu ku kaydsan yahay telefoonkaaga, wuuna is-mideyn doonaa marka internetku soo noqdo.'
                  : 'Offline — Changes are safely stored locally and will sync when you reconnect.'
                : hasPendingSync
                  ? so
                    ? 'Online — Waxaa jira xog sugaysa in la mideeyo.'
                    : 'Online — Local updates pending synchronization.'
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
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F7F8F5] disabled:opacity-50 text-xs font-bold text-[#0F2438] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{so ? 'Midee Hadda' : 'Sync Now'}</span>
            </button>
          )}
        </div>

        {/* Existing FitPlan Flows: Original Home, Onboarding/Pricing, Classic Book, QR Check-In */}
        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={onOpenClassicHome}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F7F8F5] text-[#0F2438] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            <span>{so ? 'Bogga Hore (Home)' : 'Original Home Page'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenClassicOnboarding}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F2438] hover:bg-[#19354F] text-white text-xs font-bold whitespace-nowrap"
          >
            {so ? 'Su’aalaha Onboarding & Xirmooyinka ($5 · $10 · $15)' : 'Onboarding Quiz & Plans ($5 · $10 · $15)'}
          </button>
          <button
            type="button"
            onClick={onOpenClassicBook}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F7F8F5] text-[#0F2438] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            <span>{so ? 'Fur Buugga & PDF' : 'Open Classic Book & PDF'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenQrCheckin}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F7F8F5] text-[#0F2438] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <QrCode className="w-4 h-4" />
            <span>{so ? 'QR Check-In' : 'QR Check-In'}</span>
          </button>
        </div>
      </WellnessCard>

      {/* Stage D: Reminder & Notification Settings */}
      <WellnessCard id="reminders-section" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E8ECEA]">
          <div className="flex items-start gap-2.5">
            <Bell className="w-5 h-5 text-[#0F9D6E] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0F2438]">
                {so ? 'Xusuusinta & Ogaysiisyada' : 'Reminders & Notifications'}
              </h2>
              <div className="text-xs text-[#64748B]">
                {so ? 'Saacadda hadda:' : 'Current time:'}{' '}
                <span className="font-mono-tabular font-bold text-[#0F2438]">{tzClock}</span>
                <span className="mx-1.5 text-[#CBD5E1]">·</span>
                <span className="font-mono-tabular">{reminders.timezone}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0F2438] cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={reminders.soundEnabled !== false}
                onChange={(e) => onChangeReminders({ ...reminders, soundEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#0F9D6E]"
              />
              <span>{so ? 'Codka Alarm-ka' : 'Alarm Sound'}</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0F2438] cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={reminders.enabled}
                onChange={(e) => onChangeReminders({ ...reminders, enabled: e.target.checked })}
                className="w-4 h-4 accent-[#0F9D6E]"
              />
              <span>{so ? 'Daar Xusuusinta' : 'Enable Reminders'}</span>
            </label>
          </div>
        </div>

        {/* Timezone selector so alarms fire at the user's real clock */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-8 space-y-1">
            <label className="text-xs font-bold text-[#0F2438] block">
              {so ? 'Aagga Waqtiga (Timezone)' : 'Timezone'}
            </label>
            <select
              value={reminders.timezone}
              onChange={(e) => onChangeReminders({ ...reminders, timezone: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs sm:text-sm font-semibold text-[#0F2438]"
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
              className="sm:col-span-4 min-h-[42px] px-4 py-2 rounded-xl border border-[#0F9D6E] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] text-xs font-bold whitespace-nowrap transition disabled:opacity-60"
            >
              {testingAlarm
                ? so ? 'Waa la tijaabinayaa...' : 'Testing...'
                : so ? '🔔 Tijaabi Alarm-ka Hadda' : '🔔 Test Alarm Now'}
            </button>
          )}
        </div>

        {/* Browser / PWA notification permission control (non-blocking) */}
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E8ECEA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#475569] space-y-0.5">
            <div className="font-bold text-[#0F2438]">
              {so ? 'Ogaysiisyada Telefoonka / Browser-ka' : 'Browser / PWA Notifications'}
            </div>
            <div>
              {browserPerm === 'granted'
                ? so
                  ? '✓ Browser-ku wuu oggolaaday ogaysiisyada dibadda.'
                  : '✓ Browser permission granted.'
                : browserPerm === 'denied'
                  ? so
                    ? '⚠ Browser-ku wuu xannibay Notifications. Fur Site Settings-ka browser-ka si aad u oggolaato, ama isticmaal xusuusinta gudaha App-ka.'
                    : '⚠ Notifications blocked in browser settings. Allow them in Site Settings, or rely on in-app alerts.'
                  : browserPerm === 'unsupported'
                    ? so
                      ? 'Browser-kan ma taageero ogaysiis dibadda ah — xusuusinta gudaha App-ka ayaa shaqeynaysa.'
                      : 'Notifications unsupported in this browser — in-app alerts are active.'
                    : so
                      ? 'Taabo badhanka si aad u oggolaato ogaysiisyada dibadda iyo codka.'
                      : 'Click enable to allow system notifications and alarm chime.'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggleBrowserNotifications}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              reminders.browserNotificationsEnabled && browserPerm === 'granted'
                ? 'bg-[#0F9D6E] text-white'
                : 'bg-[#0F2438] text-white'
            }`}
          >
            {reminders.browserNotificationsEnabled && browserPerm === 'granted'
              ? so ? '✓ Waa Shidan Yahay' : '✓ Enabled'
              : so ? 'Daar Ogaysiisyada' : 'Enable Browser Alerts'}
          </button>
        </div>

        {notifFeedback && <SemanticBanner tone="green" title={notifFeedback} />}

        {/* Meal Reminders */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-[#0F2438]">
            {so ? 'Xusuusinta Cuntooyinka' : 'Meal Reminders'}
          </h3>
          <div className="divide-y divide-[#E8ECEA] rounded-xl border border-[#E2E8F0]">
            {reminders.meals.map((meal) => (
              <div key={meal.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#0F2438] cursor-pointer">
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
                    className="w-4 h-4 accent-[#0F9D6E]"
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
                  className="min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-bold font-mono-tabular text-[#0F2438]"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Water, Workout & Quiet Hours */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-3">
            <label className="flex items-center justify-between gap-2 text-sm font-bold text-[#0F2438] cursor-pointer">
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
                className="w-4 h-4 accent-[#0F9D6E]"
              />
            </label>
            <div className="space-y-1.5 text-xs">
              <label className="text-[#64748B] block">{so ? 'Intee u dhexeysa?' : 'Interval'}</label>
              <select
                value={reminders.water.intervalMinutes}
                onChange={(e) =>
                  onChangeReminders({
                    ...reminders,
                    water: { ...reminders.water, intervalMinutes: Number(e.target.value) || 120 },
                  })
                }
                className="w-full min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] bg-white font-semibold text-[#0F2438]"
              >
                <option value={60}>{so ? 'Saacad kasta' : 'Every 1 hour'}</option>
                <option value={90}>{so ? '1.5 saac kasta' : 'Every 1.5 hours'}</option>
                <option value={120}>{so ? '2 saac kasta' : 'Every 2 hours'}</option>
                <option value={180}>{so ? '3 saac kasta' : 'Every 3 hours'}</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[#64748B] block">{so ? 'Bilow' : 'Start'}</label>
                <input
                  type="time"
                  value={reminders.water.startTime}
                  onChange={(e) =>
                    onChangeReminders({
                      ...reminders,
                      water: { ...reminders.water, startTime: e.target.value },
                    })
                  }
                  className="w-full min-h-[38px] px-2 rounded-lg border border-[#CBD5E1] bg-white font-mono-tabular font-bold text-[#0F2438]"
                />
              </div>
              <div>
                <label className="text-[#64748B] block">{so ? 'Dhammaad' : 'End'}</label>
                <input
                  type="time"
                  value={reminders.water.endTime}
                  onChange={(e) =>
                    onChangeReminders({
                      ...reminders,
                      water: { ...reminders.water, endTime: e.target.value },
                    })
                  }
                  className="w-full min-h-[38px] px-2 rounded-lg border border-[#CBD5E1] bg-white font-mono-tabular font-bold text-[#0F2438]"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-3">
            <label className="flex items-center justify-between gap-2 text-sm font-bold text-[#0F2438] cursor-pointer">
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
                className="w-4 h-4 accent-[#0F9D6E]"
              />
            </label>
            <div className="space-y-1.5 text-xs">
              <label className="text-[#64748B] block">{so ? 'Waqtiga jimicsiga' : 'Workout time'}</label>
              <input
                type="time"
                value={reminders.workout.time}
                onChange={(e) =>
                  onChangeReminders({
                    ...reminders,
                    workout: { ...reminders.workout, time: e.target.value },
                  })
                }
                className="w-full min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] bg-white font-mono-tabular font-bold text-[#0F2438]"
              />
            </div>
            <div className="space-y-1 text-xs">
              <label className="text-[#64748B] block">{so ? 'Ka hor intaan la bilaabin' : 'Alert before'}</label>
              <select
                value={reminders.workout.leadMinutes}
                onChange={(e) =>
                  onChangeReminders({
                    ...reminders,
                    workout: { ...reminders.workout, leadMinutes: Number(e.target.value) },
                  })
                }
                className="w-full min-h-[38px] px-3 rounded-lg border border-[#CBD5E1] bg-white font-semibold text-[#0F2438]"
              >
                <option value={0}>{so ? 'Waqtiga saxda ah' : 'At exact time'}</option>
                <option value={5}>{so ? '5 daqiiqo ka hor' : '5 minutes before'}</option>
                <option value={15}>{so ? '15 daqiiqo ka hor' : '15 minutes before'}</option>
                <option value={30}>{so ? '30 daqiiqo ka hor' : '30 minutes before'}</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-3">
            <label className="flex items-center justify-between gap-2 text-sm font-bold text-[#0F2438] cursor-pointer">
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
                className="w-4 h-4 accent-[#0F9D6E]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[#64748B] block">{so ? 'Bilow' : 'Start'}</label>
                <input
                  type="time"
                  value={reminders.quietHours.start}
                  onChange={(e) =>
                    onChangeReminders({
                      ...reminders,
                      quietHours: { ...reminders.quietHours, start: e.target.value },
                    })
                  }
                  className="w-full min-h-[40px] px-2 rounded-lg border border-[#CBD5E1] bg-white font-mono-tabular font-bold text-[#0F2438]"
                />
              </div>
              <div>
                <label className="text-[#64748B] block">{so ? 'Dhammaad' : 'End'}</label>
                <input
                  type="time"
                  value={reminders.quietHours.end}
                  onChange={(e) =>
                    onChangeReminders({
                      ...reminders,
                      quietHours: { ...reminders.quietHours, end: e.target.value },
                    })
                  }
                  className="w-full min-h-[40px] px-2 rounded-lg border border-[#CBD5E1] bg-white font-mono-tabular font-bold text-[#0F2438]"
                />
              </div>
            </div>
          </div>
        </div>
      </WellnessCard>

      {/* Support & Contact FitPlan (Real configured WhatsApp only, never invented!) */}
      <WellnessCard id="support-section" className="space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-[#0F9D6E]" />
          <h2 className="text-base sm:text-lg font-bold text-[#0F2438]">
            {so ? 'La Xiriir FitPlan (Caawimaad)' : 'Contact FitPlan Support'}
          </h2>
        </div>

        {whatsappUrl ? (
          <div className="space-y-3">
            <p className="text-xs sm:text-sm text-[#475569]">
              {so
                ? 'Taageerada WhatsApp ee FitPlan way shaqeynaysaa. Waxaad si toos ah ula xiriiri kartaa kooxda taageerada.'
                : 'FitPlan WhatsApp support is active. Contact our team directly below.'}
            </p>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-sm font-bold inline-flex items-center gap-2"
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
                ? 'Lambarka rasmiga ah ee WhatsApp weli laguma xirin nidaamka. Fadlan adeegso bogga QR Check-In si aad codsi taageero ugu dirto FitPlan gudaha App-ka.'
                : 'Official WhatsApp support is not configured right now. Please use the in-app QR Check-In support form to reach FitPlan.'
            }
          >
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onOpenQrCheckin}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F2438] text-white text-xs font-bold whitespace-nowrap"
              >
                {so ? 'Dir Codsi Taageero (QR Check-In)' : 'Send In-App Support Request'}
              </button>
              {supportConfig?.supportHours && (
                <span className="text-xs text-[#92400E] self-center">
                  {supportConfig.supportHours}
                </span>
              )}
            </div>
          </SemanticBanner>
        )}

        <div className="pt-3 border-t border-[#E8ECEA] flex items-center justify-between text-xs text-[#64748B]">
          <span>FitPlan Somalia</span>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1 hover:text-[#0F2438] font-semibold"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Admin</span>
          </button>
        </div>
      </WellnessCard>
    </div>
  );
}
