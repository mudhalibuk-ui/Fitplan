import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Droplets,
  Dumbbell,
  ExternalLink,
  Flame,
  MessageCircle,
  Moon,
  RefreshCw,
  Scale,
  Search,
  User,
  Utensils,
  X,
} from 'lucide-react';

export interface SubscriberDayLog {
  dayNum: number;
  dateIso: string;
  breakfast: boolean;
  lunch: boolean;
  dinner: boolean;
  snacks: boolean;
  workout: boolean;
  sleep: boolean;
  sleepHours: number;
  sleepSource: 'manual' | 'google_fit';
  waterGlasses: number;
  weightKg: number | null;
  waistCm?: number | null;
  stepsCount?: number;
  offPlanCount?: number;
  offPlanKcal?: number;
  customDrinksCount?: number;
  caloriesLogged: number;
  proteinLogged: number;
  note: string;
  updatedAt: string;
}

export type MentorPillarStatus = 'pass' | 'warn' | 'fail' | 'nodata';

export interface MonitoredSubscriber {
  passCode: string;
  orderReferenceId: string;
  planId: string;
  fullName: string;
  email: string;
  phone: string;
  whatsappDigits: string;
  whatsappDailyReportOptIn: boolean;
  goal: string;
  goalLabel: string;
  gender: string;
  heightCm: number | null;
  startWeightKg: number | null;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  currentWaistCm?: number | null;
  startWaistCm?: number | null;
  calorieAdjustmentKcal?: number;
  location: string;
  totalDays: number;
  remainingDays: number;
  currentDayNum: number;
  isExpired: boolean;
  startedAt: string;
  expiresAt: string;
  targets: {
    targetCalories: number;
    targetProteinG: number;
    waterTargetGlasses: number;
  };
  todayIso: string;
  today: {
    breakfast: boolean;
    lunch: boolean;
    dinner: boolean;
    snacks: boolean;
    mealsCount: number;
    workout: boolean;
    sleepHours: number;
    sleepSource: 'manual' | 'google_fit';
    waterGlasses: number;
    caloriesLogged: number;
    proteinLogged: number;
    offPlanCount?: number;
    offPlanKcal?: number;
    customDrinksCount?: number;
    note: string;
    scorePct: number;
  };
  mentorPillars?: {
    overallScorePct: number;
    calorieBalance: {
      status: MentorPillarStatus;
      avgCalories7d: number;
      targetCalories: number;
      diffPct: number | null;
      offPlanEvents7d: number;
      offPlanKcal7d: number;
    };
    proteinIntake: {
      status: MentorPillarStatus;
      avgProtein7d: number;
      targetProteinG: number;
      pctOfTarget: number;
    };
    trainingAndSteps: {
      status: MentorPillarStatus;
      workouts7d: number;
      avgSteps7d: number;
      totalWorkoutsDone: number;
    };
    sleepAndHydration: {
      status: MentorPillarStatus;
      avgSleepHours: number;
      avgWater7d: number;
      waterTargetGlasses: number;
    };
  };
  weeklyReport?: {
    weekNum: number;
    adherence7dPct: number;
    weeklyWeightDeltaKg: number | null;
    waistDeltaCm: number | null;
    calorieDecisionSo: string;
    actionStepsSo: string[];
    isWeeklyReportDue: boolean;
    whatsappWeeklyReportText: string;
  };
  summary: {
    avgSleepHours: number;
    totalWorkoutsDone: number;
    totalLoggedDays: number;
    streakDays: number;
    offPlanEvents7d?: number;
    lastActiveDate: string | null;
    healthStatus: 'good' | 'attention' | 'inactive';
  };
  recentLogs: SubscriberDayLog[];
  whatsappReportText: string;
}

interface MonitorSummary {
  totalSubscribers: number;
  activeCount: number;
  goodCount: number;
  attentionCount: number;
  inactiveCount: number;
  whatsappOptInCount: number;
}

interface AdminSubscriberMonitorProps {
  token: string;
  refreshSignal?: number;
}

type MonitorFilter = 'ALL' | 'GOOD' | 'ATTENTION' | 'INACTIVE' | 'OPT_IN';

function buildSafeWaMeUrl(digits: string, message: string): string {
  const cleanDigits = digits.replace(/\D+/g, '');
  if (!cleanDigits || cleanDigits.length < 8 || cleanDigits.length > 15) return '';
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}

export function AdminSubscriberMonitor({ token, refreshSignal = 0 }: AdminSubscriberMonitorProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [todayIso, setTodayIso] = useState('');
  const [summary, setSummary] = useState<MonitorSummary>({
    totalSubscribers: 0,
    activeCount: 0,
    goodCount: 0,
    attentionCount: 0,
    inactiveCount: 0,
    whatsappOptInCount: 0,
  });
  const [subscribers, setSubscribers] = useState<MonitoredSubscriber[]>([]);
  const [filter, setFilter] = useState<MonitorFilter>('ALL');
  const [search, setSearch] = useState('');
  const [selectedPassCode, setSelectedPassCode] = useState<string | null>(null);
  const [reportMode, setReportMode] = useState<'weekly' | 'daily'>('weekly');
  const [reportDraft, setReportDraft] = useState('');
  const [copiedPass, setCopiedPass] = useState('');

  const loadMonitorData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/subscribers/monitor', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || 'Xogta la-socoshada macaamiisha lama soo heli karin.');
        return;
      }
      setTodayIso(String(data.todayIso || ''));
      setSummary(data.summary);
      setSubscribers(Array.isArray(data.subscribers) ? data.subscribers : []);
    } catch {
      setError('Khalad shabakadeed ayaa dhacay inta la soo rarayay xogta macaamiisha.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadMonitorData();
  }, [loadMonitorData, refreshSignal]);

  const selectedSubscriber = useMemo(
    () => subscribers.find((s) => s.passCode === selectedPassCode) || null,
    [subscribers, selectedPassCode],
  );

  useEffect(() => {
    if (selectedSubscriber) {
      if (reportMode === 'weekly' && selectedSubscriber.weeklyReport?.whatsappWeeklyReportText) {
        setReportDraft(selectedSubscriber.weeklyReport.whatsappWeeklyReportText);
      } else {
        setReportDraft(selectedSubscriber.whatsappReportText);
      }
    }
  }, [selectedSubscriber, reportMode]);

  const filteredSubscribers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscribers.filter((sub) => {
      if (filter === 'GOOD' && sub.summary.healthStatus !== 'good') return false;
      if (filter === 'ATTENTION' && sub.summary.healthStatus !== 'attention') return false;
      if (filter === 'INACTIVE' && sub.summary.healthStatus !== 'inactive') return false;
      if (filter === 'OPT_IN' && !sub.whatsappDailyReportOptIn) return false;
      if (q) {
        const hay = `${sub.fullName} ${sub.phone} ${sub.email} ${sub.passCode} ${sub.goalLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [subscribers, filter, search]);

  const handleCopyReport = async (passCode: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPass(passCode);
      window.setTimeout(() => setCopiedPass((curr) => (curr === passCode ? '' : curr)), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-400">Active Subscribers</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#F8FAFC] mt-1">
            {summary.activeCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Wadarta: {summary.totalSubscribers}
          </div>
        </div>
        <div className="bg-[#152639] border border-[#10B981]/30 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-400">Xaalad Wanaagsan</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#10B981] mt-1">
            {summary.goodCount}
          </div>
          <div className="text-[11px] text-emerald-300/80 mt-0.5">Target-ka maanta ≥65%</div>
        </div>
        <div className="bg-[#152639] border border-amber-500/30 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-400">U Baahan Dabagal</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#F59E0B] mt-1">
            {summary.attentionCount}
          </div>
          <div className="text-[11px] text-amber-300/80 mt-0.5">Wax baa ka dhiman</div>
        </div>
        <div className="bg-[#152639] border border-red-500/30 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-400">Maanta Ma Diiwaangelin</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-red-400 mt-1">
            {summary.inactiveCount}
          </div>
          <div className="text-[11px] text-red-300/80 mt-0.5">Weli waxba lama gelin</div>
        </div>
        <div className="bg-[#152639] border border-emerald-400/30 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-semibold text-slate-400">WhatsApp Report Doortay</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-emerald-300 mt-1">
            {summary.whatsappOptInCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Ikhtiyaari (Opt-In)</div>
        </div>
      </div>

      {/* Controls: Search, Filters & Reload */}
      <div className="bg-[#152639] border border-slate-700/60 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#F8FAFC] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#10B981]" />
              <span>La-socoshada Tooska ah ee Macaamiisha ({todayIso || 'Maanta'})</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Eeg hurdada, cuntada, biyaha, jimicsiga iyo miisaanka qof kasta — una dir warbixinta WhatsApp ciddii dooratay.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadMonitorData()}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-[#0F1E2E] border border-slate-700 hover:border-[#10B981] text-xs font-bold text-[#F8FAFC] inline-flex items-center justify-center gap-2 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Cusboonaysii</span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Raadi magac, teleefon, email, ama pass code..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#0F1E2E] border border-slate-700 text-xs text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: `Dhammaan (${subscribers.length})` },
                { id: 'GOOD', label: 'Wanaagsan' },
                { id: 'ATTENTION', label: 'Dabagal' },
                { id: 'INACTIVE', label: 'Inactive' },
                { id: 'OPT_IN', label: 'WhatsApp Report Doortay' },
              ] as Array<{ id: MonitorFilter; label: string }>
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                  filter === btn.id
                    ? 'bg-[#10B981] text-[#072017]'
                    : 'bg-[#0F1E2E] border border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-4 py-3 text-xs text-red-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Split View: Subscriber List + Full Details & WhatsApp Report Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className={`${selectedSubscriber ? 'xl:col-span-6' : 'xl:col-span-12'} space-y-2.5`}>
          {loading && subscribers.length === 0 ? (
            <div className="bg-[#152639] border border-slate-700/60 rounded-2xl p-8 text-center text-xs text-slate-400">
              Waxaa la soo rarayaa xogta macaamiisha...
            </div>
          ) : filteredSubscribers.length === 0 ? (
            <div className="bg-[#152639] border border-slate-700/60 rounded-2xl p-8 text-center text-xs text-slate-400">
              Ma jiraan macaamiil la jaanqaada shaandhayntan.
            </div>
          ) : (
            filteredSubscribers.map((sub) => {
              const isSelected = sub.passCode === selectedPassCode;
              const statusColor =
                sub.summary.healthStatus === 'good'
                  ? 'border-l-[#10B981]'
                  : sub.summary.healthStatus === 'attention'
                    ? 'border-l-[#F59E0B]'
                    : 'border-l-red-500/80';
              const statusLabel =
                sub.summary.healthStatus === 'good'
                  ? 'Wanaagsan'
                  : sub.summary.healthStatus === 'attention'
                    ? 'Dabagal'
                    : 'Ma diiwaangelin';
              const statusTextClass =
                sub.summary.healthStatus === 'good'
                  ? 'text-[#10B981]'
                  : sub.summary.healthStatus === 'attention'
                    ? 'text-[#F59E0B]'
                    : 'text-red-400';

              return (
                <button
                  key={sub.passCode}
                  type="button"
                  onClick={() => setSelectedPassCode(sub.passCode)}
                  className={`w-full text-left bg-[#152639] border rounded-2xl p-4 border-l-4 transition ${statusColor} ${
                    isSelected
                      ? 'border-[#10B981] ring-1 ring-[#10B981]/50'
                      : 'border-slate-700/60 hover:border-slate-500'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-[#F8FAFC] truncate">
                          {sub.fullName}
                        </span>
                        <span className={`text-[11px] font-bold ${statusTextClass}`}>
                          · {statusLabel} ({sub.today.scorePct}%)
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{sub.passCode}</span>
                        <span>· {sub.goalLabel}</span>
                        {sub.phone && <span>· {sub.phone}</span>}
                        <span>
                          · {sub.isExpired ? 'Dhacay' : `${sub.remainingDays} maalin haray`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                      {(sub.today.offPlanCount || 0) > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-500/20 border border-red-500/40 text-[10px] font-bold text-red-300">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Off-Plan ({sub.today.offPlanCount}×)</span>
                        </span>
                      )}
                      {sub.mentorPillars && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0F1E2E] border border-slate-700 text-[10px] font-bold font-mono-tabular text-slate-200">
                          <span>4 Tiir: {sub.mentorPillars.overallScorePct}%</span>
                        </span>
                      )}
                      {sub.whatsappDailyReportOptIn && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#10B981]/15 border border-[#10B981]/35 text-[10px] font-bold text-[#10B981]">
                          <MessageCircle className="w-3 h-3" />
                          <span>WA Report ✓</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quick 4-metric strip: Meals, Sleep, Workout, Water */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
                    <div className="rounded-xl bg-[#0F1E2E] px-2.5 py-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Utensils className="w-3 h-3 text-emerald-400" />
                        <span>Cuntada Maanta</span>
                      </div>
                      <div className="text-xs font-extrabold font-mono-tabular text-[#F8FAFC] mt-0.5">
                        {sub.today.mealsCount}/4
                        {sub.today.caloriesLogged > 0 && (
                          <span className="text-[10px] font-normal text-slate-400 ml-1">
                            ({sub.today.caloriesLogged} kcal)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#0F1E2E] px-2.5 py-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Moon className="w-3 h-3 text-indigo-300" />
                        <span>Hurdada</span>
                      </div>
                      <div className="text-xs font-extrabold font-mono-tabular text-[#F8FAFC] mt-0.5">
                        {sub.today.sleepHours > 0 ? `${sub.today.sleepHours}h` : '—'}
                        {sub.summary.avgSleepHours > 0 && (
                          <span className="text-[10px] font-normal text-slate-400 ml-1">
                            (avg {sub.summary.avgSleepHours}h)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#0F1E2E] px-2.5 py-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Dumbbell className="w-3 h-3 text-amber-300" />
                        <span>Jimicsi &amp; Streak</span>
                      </div>
                      <div className="text-xs font-extrabold font-mono-tabular text-[#F8FAFC] mt-0.5">
                        {sub.today.workout ? 'La qabtay ✓' : 'Weli'} · {sub.summary.streakDays}d
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#0F1E2E] px-2.5 py-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Droplets className="w-3 h-3 text-sky-400" />
                        <span>Biyaha</span>
                      </div>
                      <div className="text-xs font-extrabold font-mono-tabular text-[#F8FAFC] mt-0.5">
                        {sub.today.waterGlasses}/{sub.targets.waterTargetGlasses} koob
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Full Information & Daily WhatsApp Report Panel */}
        {selectedSubscriber && (
          <div className="xl:col-span-6 bg-[#152639] border border-slate-700/80 rounded-2xl p-5 space-y-5 sticky top-4">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-800">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-[#F8FAFC] truncate">
                    {selectedSubscriber.fullName}
                  </h3>
                  <div className="text-xs text-slate-400 font-mono-tabular mt-0.5">
                    {selectedSubscriber.passCode} · {selectedSubscriber.planId.toUpperCase()} · Maalinta{' '}
                    {selectedSubscriber.currentDayNum}/{selectedSubscriber.totalDays} (
                    {selectedSubscriber.remainingDays} haray)
                  </div>
                  <div className="text-xs text-slate-300 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>Yoolka: {selectedSubscriber.goalLabel}</span>
                    {selectedSubscriber.phone && <span>Tel: {selectedSubscriber.phone}</span>}
                    {selectedSubscriber.email && <span>{selectedSubscriber.email}</span>}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPassCode(null)}
                aria-label="Xir faahfaahinta"
                className="w-8 h-8 rounded-lg bg-[#0F1E2E] border border-slate-700 text-slate-400 hover:text-white flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Full Profile & Body Targets */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-[#0F1E2E] p-3 border border-slate-800">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Scale className="w-3 h-3 text-[#10B981]" />
                  <span>Miisaanka</span>
                </div>
                <div className="text-xs font-extrabold font-mono-tabular text-[#F8FAFC] mt-1">
                  {selectedSubscriber.currentWeightKg ? `${selectedSubscriber.currentWeightKg} kg` : '—'}
                </div>
                <div className="text-[10px] text-slate-400 font-mono-tabular">
                  {selectedSubscriber.startWeightKg ? `Bilow: ${selectedSubscriber.startWeightKg}kg` : ''}
                  {selectedSubscriber.targetWeightKg ? ` → ${selectedSubscriber.targetWeightKg}kg` : ''}
                  {selectedSubscriber.currentWaistCm ? ` · Calool ${selectedSubscriber.currentWaistCm}cm` : ''}
                </div>
              </div>

              <div className="rounded-xl bg-[#0F1E2E] p-3 border border-slate-800">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Flame className="w-3 h-3 text-amber-400" />
                  <span>Target Maanta</span>
                </div>
                <div className="text-xs font-extrabold font-mono-tabular text-[#F8FAFC] mt-1">
                  {selectedSubscriber.targets.targetCalories} kcal
                  {selectedSubscriber.calorieAdjustmentKcal ? (
                    <span className="text-[10px] text-[#10B981] ml-1">
                      ({selectedSubscriber.calorieAdjustmentKcal > 0 ? '+' : ''}
                      {selectedSubscriber.calorieAdjustmentKcal})
                    </span>
                  ) : null}
                </div>
                <div className="text-[10px] text-slate-400 font-mono-tabular">
                  Borotiin {selectedSubscriber.targets.targetProteinG}g
                </div>
              </div>

              <div className="rounded-xl bg-[#0F1E2E] p-3 border border-slate-800">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Moon className="w-3 h-3 text-indigo-300" />
                  <span>Celcelis Hurdo</span>
                </div>
                <div className="text-xs font-extrabold font-mono-tabular text-[#F8FAFC] mt-1">
                  {selectedSubscriber.summary.avgSleepHours > 0
                    ? `${selectedSubscriber.summary.avgSleepHours} saac`
                    : 'Weli lama gelin'}
                </div>
                <div className="text-[10px] text-slate-400">
                  Maanta: {selectedSubscriber.today.sleepHours > 0 ? `${selectedSubscriber.today.sleepHours}h` : '—'}
                </div>
              </div>

              <div className="rounded-xl bg-[#0F1E2E] p-3 border border-slate-800">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-[#10B981]" />
                  <span>Diiwaanka Guud</span>
                </div>
                <div className="text-xs font-extrabold font-mono-tabular text-[#F8FAFC] mt-1">
                  {selectedSubscriber.summary.totalLoggedDays} maalmood
                </div>
                <div className="text-[10px] text-slate-400">
                  Jimicsi: {selectedSubscriber.summary.totalWorkoutsDone} · Streak {selectedSubscriber.summary.streakDays}d
                </div>
              </div>
            </div>

            {/* Mentor 4-Pillar Scientific Transformation Evaluation */}
            {selectedSubscriber.mentorPillars && (() => {
              const mp = selectedSubscriber.mentorPillars;
              const pillBadge = (st: MentorPillarStatus) => {
                if (st === 'pass') return { text: 'Sax ✓', cls: 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/35' };
                if (st === 'warn') return { text: 'Dabagal', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' };
                if (st === 'fail') return { text: 'Digniin !', cls: 'bg-red-500/20 text-red-300 border-red-500/40' };
                return { text: 'Xog la’aan', cls: 'bg-slate-800 text-slate-400 border-slate-700' };
              };
              const p1 = pillBadge(mp.calorieBalance.status);
              const p2 = pillBadge(mp.proteinIntake.status);
              const p3 = pillBadge(mp.trainingAndSteps.status);
              const p4 = pillBadge(mp.sleepAndHydration.status);

              return (
                <div className="rounded-2xl bg-[#0B1724] border border-slate-700/80 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-extrabold text-[#F8FAFC]">
                        Qiimeynta Cilmiyeed ee Mentorka (4-ta Tiir ee Isbeddelka)
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        7-dii maalmood ee ugu dambeeyey · Tiirka 5aad (Weekly Check-In) macmiilka ayaa buuxiya.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#10B981]/15 border border-[#10B981]/35 text-xs font-extrabold font-mono-tabular text-[#10B981] shrink-0">
                      {mp.overallScorePct}/100
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {/* Pillar 1: Calorie Balance & Off-Plan */}
                    <div className="rounded-xl bg-[#0F1E2E] border border-slate-800 p-3 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-slate-200">1. Xisaabta Kalooriga</span>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${p1.cls}`}>{p1.text}</span>
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-300">
                        Avg: {mp.calorieBalance.avgCalories7d || '—'} / {mp.calorieBalance.targetCalories} kcal
                      </div>
                      <div className={`text-[10px] ${mp.calorieBalance.offPlanEvents7d > 0 ? 'text-red-300 font-bold' : 'text-slate-400'}`}>
                        {mp.calorieBalance.offPlanEvents7d > 0
                          ? `Off-Plan 7d: ${mp.calorieBalance.offPlanEvents7d}× (+${mp.calorieBalance.offPlanKcal7d} kcal)`
                          : '0 qalad ka baxsan jadwalka (7d)'}
                      </div>
                    </div>

                    {/* Pillar 2: Protein Target */}
                    <div className="rounded-xl bg-[#0F1E2E] border border-slate-800 p-3 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-slate-200">2. Burootiinka (1.6–2g/kg)</span>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${p2.cls}`}>{p2.text}</span>
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-300">
                        Avg: {mp.proteinIntake.avgProtein7d || '—'}g / {mp.proteinIntake.targetProteinG}g ({mp.proteinIntake.pctOfTarget}%)
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {mp.proteinIntake.pctOfTarget >= 85
                          ? 'Dufan-gubid & murqo ilaalin sax ah'
                          : 'Kordhi ukun, digaag, kalluun ama digir'}
                      </div>
                    </div>

                    {/* Pillar 3: Progressive Training & Daily Steps */}
                    <div className="rounded-xl bg-[#0F1E2E] border border-slate-800 p-3 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-slate-200">3. Jimicsi & Tallaabooyin</span>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${p3.cls}`}>{p3.text}</span>
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-300">
                        Jimicsi 7d: {mp.trainingAndSteps.workouts7d}× · Tallaabo: {mp.trainingAndSteps.avgSteps7d ? `${mp.trainingAndSteps.avgSteps7d}/d` : '—'}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Yool: ≥4 jimicsi/todobaad & 7,000+ tallaabo
                      </div>
                    </div>

                    {/* Pillar 4: Sleep & Hydration */}
                    <div className="rounded-xl bg-[#0F1E2E] border border-slate-800 p-3 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-slate-200">4. Hurdo (7–8h) & Biyo</span>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${p4.cls}`}>{p4.text}</span>
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-300">
                        Hurdo: {mp.sleepAndHydration.avgSleepHours || '—'}h · Biyo: {mp.sleepAndHydration.avgWater7d || '—'}/{mp.sleepAndHydration.waterTargetGlasses} koob
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {mp.sleepAndHydration.avgSleepHours > 0 && mp.sleepAndHydration.avgSleepHours < 6.5
                          ? 'Digniin Cortisol: hurdo yar ayaa dufanka xirta'
                          : 'Soo kabashada & hormoonada la socodkooda'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Today's Meal & Habit Checklist */}
            <div className="rounded-xl bg-[#0F1E2E] border border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#F8FAFC]">
                  Xaaladda Maanta ({selectedSubscriber.todayIso})
                </span>
                <span className="text-xs font-extrabold font-mono-tabular text-[#10B981]">
                  {selectedSubscriber.today.scorePct}% buuxsamay
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {[
                  { label: 'Quraac', done: selectedSubscriber.today.breakfast },
                  { label: 'Qado', done: selectedSubscriber.today.lunch },
                  { label: 'Casho', done: selectedSubscriber.today.dinner },
                  { label: 'Snack / Cabitaan', done: selectedSubscriber.today.snacks },
                  { label: 'Jimicsiga', done: selectedSubscriber.today.workout },
                  {
                    label: `Hurdada (${selectedSubscriber.today.sleepHours || 0}h)`,
                    done: selectedSubscriber.today.sleepHours >= 6.5,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-1.5 ${
                      item.done
                        ? 'bg-[#10B981]/10 border-[#10B981]/30 text-emerald-200'
                        : 'bg-slate-900/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    <span className="truncate font-semibold">{item.label}</span>
                    <span className="font-mono-tabular text-[11px] font-bold">
                      {item.done ? '✓' : '—'}
                    </span>
                  </div>
                ))}
              </div>
              {(selectedSubscriber.today.offPlanCount || 0) > 0 && (
                <div className="rounded-lg bg-red-500/15 border border-red-500/35 px-3 py-2 text-[11px] text-red-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>
                    <strong>Jadwalka Ka Baxay Maanta:</strong> {selectedSubscriber.today.offPlanCount}× (+
                    {selectedSubscriber.today.offPlanKcal || 0} kcal dheeri ah) — Mas’uuliyadda macmiilka.
                  </span>
                </div>
              )}
              {selectedSubscriber.today.note && (
                <div className="text-[11px] text-slate-300 pt-1 border-t border-slate-800">
                  <strong className="text-slate-400">Fiiro / Cabitaan:</strong> {selectedSubscriber.today.note}
                </div>
              )}
            </div>

            {/* Automatic Mentor Weekly & Daily WhatsApp Report Box */}
            <div className="rounded-2xl bg-[#0F1E2E] border border-[#10B981]/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-[#10B981]" />
                  <h4 className="text-xs font-extrabold text-[#F8FAFC]">
                    {reportMode === 'weekly'
                      ? `Warbixinta Todobaadka Otomaatig (Isbuuca ${selectedSubscriber.weeklyReport?.weekNum || 1}aad)`
                      : 'Warbixinta Target-ka Maanta ee WhatsApp'}
                  </h4>
                </div>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg ${
                    selectedSubscriber.whatsappDailyReportOptIn
                      ? 'bg-[#10B981]/20 text-[#10B981]'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {selectedSubscriber.whatsappDailyReportOptIn
                    ? 'Macmiilku wuu ogolaaday (Opt-In ✓)'
                    : 'Ikhtiyaari · Weli ma dooran App-ka'}
                </span>
              </div>

              {/* Weekly vs Daily Automatic Report Switch */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0B1622] border border-slate-800">
                <button
                  type="button"
                  onClick={() => setReportMode('weekly')}
                  className={`py-2 px-3 rounded-lg text-[11px] font-extrabold transition flex items-center justify-center gap-1.5 ${
                    reportMode === 'weekly'
                      ? 'bg-[#10B981] text-[#062117]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span>Warbixin Todobaadle (Auto)</span>
                  {selectedSubscriber.weeklyReport?.isWeeklyReportDue && (
                    <span className="px-1.5 py-0.5 rounded bg-black/20 text-[9px]">Due</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setReportMode('daily')}
                  className={`py-2 px-3 rounded-lg text-[11px] font-extrabold transition ${
                    reportMode === 'daily'
                      ? 'bg-[#10B981] text-[#062117]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Warbixin Maalinle (Maanta)
                </button>
              </div>

              {reportMode === 'weekly' && selectedSubscriber.weeklyReport && (
                <div className="rounded-xl bg-[#0B1622] border border-[#10B981]/25 p-3 space-y-1.5 text-[11px]">
                  <div className="font-extrabold text-[#10B981]">
                    Go’aanka Cilmiyeed ee Todobaadka Xiga (Auto-Generated):
                  </div>
                  <div className="text-slate-200">{selectedSubscriber.weeklyReport.calorieDecisionSo}</div>
                  {selectedSubscriber.weeklyReport.actionStepsSo.map((st, idx) => (
                    <div key={idx} className="text-slate-400">
                      • {st}
                    </div>
                  ))}
                </div>
              )}

              <textarea
                rows={reportMode === 'weekly' ? 11 : 7}
                value={reportDraft}
                onChange={(e) => setReportDraft(e.target.value)}
                className="w-full rounded-xl bg-[#0B1622] border border-slate-700 p-3 text-xs text-slate-200 leading-relaxed focus:outline-none focus:border-[#10B981]"
              />

              <div className="flex flex-wrap items-center gap-2">
                {selectedSubscriber.whatsappDigits ? (
                  <a
                    href={buildSafeWaMeUrl(selectedSubscriber.whatsappDigits, reportDraft)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex-1 min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition ${
                      selectedSubscriber.whatsappDailyReportOptIn
                        ? 'bg-[#10B981] hover:bg-[#0EA572] text-[#062117]'
                        : 'bg-slate-700 hover:bg-slate-600 text-white'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {reportMode === 'weekly'
                        ? 'Dir Warbixinta Todobaadka (WhatsApp)'
                        : selectedSubscriber.whatsappDailyReportOptIn
                          ? 'Dir Warbixinta Maanta (WhatsApp)'
                          : 'Fur WhatsApp (Haddii uu codsaday)'}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <div className="flex-1 text-[11px] text-amber-300">
                    Lambar WhatsApp sax ah kuma xirna macmiilkan.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleCopyReport(selectedSubscriber.passCode, reportDraft)}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#152639] border border-slate-700 hover:border-slate-500 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5"
                >
                  {copiedPass === selectedSubscriber.passCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      <span>La koobiyeeyey</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Koobiyeey</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Recent 14-Day Full Log Audit Table */}
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold text-slate-300">
                Diiwaanka 14-kii Maalmood ee Ugu Dambeeyey
              </h4>
              {selectedSubscriber.recentLogs.length === 0 ? (
                <div className="rounded-xl bg-[#0F1E2E] border border-slate-800 p-4 text-xs text-slate-400">
                  Macmiilkan weli wax diiwaan maalinle ah ma soo sync-garayn.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-left text-[11px] font-mono-tabular">
                    <thead className="bg-[#0F1E2E] text-slate-400">
                      <tr>
                        <th className="px-2.5 py-2">Maalin</th>
                        <th className="px-2.5 py-2">Cunto</th>
                        <th className="px-2.5 py-2">Hurdo</th>
                        <th className="px-2.5 py-2">Jimicsi</th>
                        <th className="px-2.5 py-2">Biyo</th>
                        <th className="px-2.5 py-2">Miisaan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 bg-[#0B1622]">
                      {selectedSubscriber.recentLogs.map((log) => {
                        const meals = [
                          log.breakfast ? 'Q' : '',
                          log.lunch ? 'Qd' : '',
                          log.dinner ? 'C' : '',
                          log.snacks ? 'S' : '',
                        ]
                          .filter(Boolean)
                          .join(',');
                        return (
                          <tr key={log.dayNum} className="text-slate-200">
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              <span className="font-bold">D{log.dayNum}</span>
                              {log.dateIso && (
                                <span className="text-slate-500 ml-1">{log.dateIso.slice(5)}</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              {meals || '—'}
                              {log.caloriesLogged > 0 && (
                                <span className="text-slate-400 ml-1">({log.caloriesLogged})</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              {log.sleepHours > 0 ? `${log.sleepHours}h` : '—'}
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              {log.workout ? (
                                <span className="text-[#10B981] font-bold">Haa</span>
                              ) : (
                                <span className="text-slate-500">Maya</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap">{log.waterGlasses}k</td>
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              {log.weightKg ? `${log.weightKg}kg` : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
