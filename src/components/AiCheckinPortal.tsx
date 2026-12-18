import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  Scale,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface PassPayload {
  passCode: string;
  passToken?: string;
  orderReferenceId?: string;
  planId: string;
  planLabel: string;
  customerName?: string;
  goal?: string;
  totalDays: number;
  remainingDays: number;
  isExpired: boolean;
  startedAt: string;
  expiresAt: string;
  recalibrationsUsed: number;
  maxRecalibrations: number;
  recalibrationsRemaining: number;
  lastRecalibratedAt: string;
  checkinUrl?: string;
  qrDataUrl?: string;
}

interface UpdatedMetrics {
  targetCalories: number;
  burnGoal: number;
  proteinGrams: number;
  carbGrams: number;
  fatGrams: number;
  fiberGrams: number;
  waterLiters: string;
}

interface SchedulePhase {
  phaseLabel: string;
  dayRange: string;
  focusGoal: string;
  sampleMorning: string;
  sampleLunch: string;
  sampleDinner: string;
  workoutRoutine: string;
}

interface AiDiagnosis {
  diagnosisTitle: string;
  diagnosisSummary: string;
  rootCauses: string[];
  updatedMetrics: UpdatedMetrics;
  mealAdjustments: string[];
  workoutAdjustments: string[];
  supplementAdvice: string;
  remainingSchedulePhases: SchedulePhase[];
  clinicalWarnings?: string[];
}

interface RecalibrationItem {
  id: string;
  remainingDays: number;
  currentWeightKg: number;
  adherenceLevel: string;
  mainStruggle: string;
  energySleep: string;
  notes: string;
  diagnosis: AiDiagnosis | null;
  createdAt: string;
}

interface BaselineProfile {
  weight?: number;
  targetWeight?: number;
  height?: number;
  gender?: string;
  femaleStatus?: string;
  goal?: string;
  location?: string;
}

interface AiCheckinPortalProps {
  initialCode?: string;
  initialToken?: string;
  onBackToApp: () => void;
  onOpenBookApp?: (passCode: string, passToken?: string) => void;
}

const GOAL_LABELS: Record<string, string> = {
  loss: 'Miisaan & Calool Dhimis',
  lean: 'Jir Fudud & Adkeysi',
  footballer: 'Awoodda Kubadda Cagta',
  gain: 'Miisaan & Murqo Kordhin',
  female_tone: 'Dhisidda & Adkeynta Jirka (Dumar)',
};

const STRUGGLE_OPTIONS = [
  { id: 'weight_stalled', label: 'Miisaanku wuu istaagay / isbeddel ma arag' },
  { id: 'hunger_cravings', label: 'Gaajo badan & rabitaanka sonkorta/cuntada' },
  { id: 'energy_fatigue', label: 'Daal badan & tamar yari xilliga tababarka' },
  { id: 'schedule_time', label: 'Waqti yari & jadwal isku dhacay' },
  { id: 'digestion_meals', label: 'Cuntooyinka qaar ayaa igu adkaaday' },
  { id: 'not_gaining', label: 'Miisaanka & murqaha ma kordhin' },
];

const ADHERENCE_OPTIONS = [
  { id: 'high', label: 'Si joogto ah (80–100%)' },
  { id: 'medium', label: 'Dhexdhexaad (50–75%)' },
  { id: 'low', label: 'Way igu adkaatay (<50%)' },
];

const SLEEP_OPTIONS = [
  { id: 'good', label: 'Wanaagsan (7–8 saac & biyo badan)' },
  { id: 'moderate', label: 'Dhexdhexaad (5–6 saac)' },
  { id: 'poor', label: 'Liidata (<5 saac / daal badan)' },
];

function formatDateSo(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function AiCheckinPortal({ initialCode = '', initialToken = '', onBackToApp, onOpenBookApp }: AiCheckinPortalProps) {
  const [codeInput, setCodeInput] = useState<string>(initialCode.trim().toUpperCase());
  const [activeCode, setActiveCode] = useState<string>(initialCode.trim().toUpperCase());
  const [passToken, setPassToken] = useState<string>(initialToken.trim());
  const [requiresUnlock, setRequiresUnlock] = useState<boolean>(false);
  const [unlockProof, setUnlockProof] = useState<string>('');
  const [unlockError, setUnlockError] = useState<string>('');
  const [unlocking, setUnlocking] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(Boolean(initialCode.trim()));
  const [lookupError, setLookupError] = useState<string>('');

  const [passInfo, setPassInfo] = useState<PassPayload | null>(null);
  const [profile, setProfile] = useState<BaselineProfile>({});
  const [history, setHistory] = useState<RecalibrationItem[]>([]);
  const [selectedRecal, setSelectedRecal] = useState<RecalibrationItem | null>(null);

  const [currentWeightInput, setCurrentWeightInput] = useState<string>('');
  const [adherenceLevel, setAdherenceLevel] = useState<string>('medium');
  const [mainStruggle, setMainStruggle] = useState<string>('weight_stalled');
  const [energySleep, setEnergySleep] = useState<string>('moderate');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');

  const loadPassData = useCallback(async (codeToLoad: string, tokenOverride?: string) => {
    const cleaned = codeToLoad.trim().toUpperCase();
    if (!cleaned) {
      setLoading(false);
      setPassInfo(null);
      setRequiresUnlock(false);
      return;
    }
    let effectiveToken = (tokenOverride !== undefined ? tokenOverride : passToken).trim();
    setLoading(true);
    setLookupError('');
    setUnlockError('');
    try {
      // Exchange a QR bootstrap token (#t=...) for a revocable 24h HttpOnly session cookie + sessionToken
      if (effectiveToken && !effectiveToken.startsWith('ps_')) {
        try {
          const exRes = await fetch(`/api/checkin/${encodeURIComponent(cleaned)}/exchange`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              'x-pass-token': effectiveToken,
            },
            body: JSON.stringify({ passToken: effectiveToken }),
          });
          const exData = await exRes.json().catch(() => ({}));
          if (exRes.ok && exData.success && exData.sessionToken) {
            effectiveToken = String(exData.sessionToken).trim();
            setPassToken(effectiveToken);
          }
        } catch {
          // Proceed with direct token header fallback if exchange request encountered a network blip
        } finally {
          // Always strip fragment/query tokens from browser address bar & history
          if (typeof window !== 'undefined' && (window.location.hash.includes('t=') || window.location.search.includes('t='))) {
            window.history.replaceState(null, '', `/checkin/${encodeURIComponent(cleaned)}`);
          }
        }
      }

      const url = `/api/checkin/${encodeURIComponent(cleaned)}`;
      const res = await fetch(url, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: effectiveToken ? { 'x-pass-token': effectiveToken } : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.found || !data.pass) {
        setPassInfo(null);
        setRequiresUnlock(false);
        setLookupError(data.message || 'Koodhkan Check-in lama helin. Fadlan hubi lambarka QR-ka.');
        return;
      }
      setPassInfo(data.pass);
      if (data.requiresToken) {
        setRequiresUnlock(true);
        setProfile({});
        setHistory([]);
        setSelectedRecal(null);
        return;
      }
      setRequiresUnlock(false);
      if (data.pass.passToken) setPassToken(data.pass.passToken);
      setProfile(data.profile || {});
      const hist = Array.isArray(data.history) ? (data.history as RecalibrationItem[]) : [];
      setHistory(hist);
      setSelectedRecal(hist[0] || null);
      if (data.profile?.weight && !currentWeightInput) {
        setCurrentWeightInput(String(data.profile.weight));
      }
    } catch {
      setLookupError('Xiriirka server-ka ayaan shaqayn. Fadlan mar kale isku day.');
    } finally {
      setLoading(false);
    }
  }, [currentWeightInput, passToken]);

  useEffect(() => {
    if (activeCode) {
      loadPassData(activeCode);
    }
  }, [activeCode, loadPassData]);

  function handleLookupSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned || cleaned.length < 4) {
      setLookupError('Fadlan geli Pass Code-ka (tusaale: FP-8K4M2P9Q).');
      return;
    }
    setPassToken('');
    window.history.pushState(null, '', `/checkin/${encodeURIComponent(cleaned)}`);
    setActiveCode(cleaned);
  }

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCode || !unlockProof.trim()) {
      setUnlockError('Fadlan geli Tixraaca Dalabka oo dhammaystiran (MAN-... / EVC-...) ama lambarka telefoonka oo buuxa.');
      return;
    }
    setUnlocking(true);
    setUnlockError('');
    try {
      const res = await fetch(`/api/checkin/${encodeURIComponent(activeCode)}/unlock`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proof: unlockProof.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      const nextSession = String(data.sessionToken || data.passToken || '').trim();
      if (!res.ok || !data.success || !nextSession) {
        setUnlockError(data.message || 'Xaqiijintu ma shaqayn.');
        return;
      }
      setPassToken(nextSession);
      window.history.replaceState(null, '', `/checkin/${encodeURIComponent(activeCode)}`);
      await loadPassData(activeCode, nextSession);
    } catch {
      setUnlockError('Xiriirka server-ka ayaan shaqayn.');
    } finally {
      setUnlocking(false);
    }
  }

  async function handleRecalibrateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!passInfo) return;

    const parsedWeight = Number(currentWeightInput);
    if (!Number.isFinite(parsedWeight) || parsedWeight < 35 || parsedWeight > 250) {
      setSubmitError('Fadlan geli miisaankaaga hadda oo sax ah (35 ilaa 250 kg).');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await fetch(`/api/checkin/${encodeURIComponent(passInfo.passCode)}/recalibrate`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(passToken ? { 'x-pass-token': passToken } : {}),
        },
        body: JSON.stringify({
          currentWeightKg: parsedWeight,
          adherenceLevel,
          mainStruggle,
          energySleep,
          notes: notes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setSubmitError(data.message || 'Dib-u-habaynta FitPlan way fashilantay.');
        return;
      }
      if (data.pass) setPassInfo(data.pass);
      if (data.recalibration) {
        setHistory((prev) => [data.recalibration, ...prev]);
        setSelectedRecal(data.recalibration);
        setNotes('');
      }
    } catch {
      setSubmitError('Xiriirka server-ka ayaan shaqayn. Fadlan mar kale isku day.');
    } finally {
      setSubmitting(false);
    }
  }

  const startWeight = Number(profile.weight) || null;
  const targetWeight = Number(profile.targetWeight) || null;
  const activeDiagnosis = selectedRecal?.diagnosis || null;

  return (
    <div className="min-h-screen bg-[#0F1E2E] text-[#F8FAFC] pb-14 print:bg-white print:text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-[#0F1E2E]/95 backdrop-blur border-b border-slate-800 print:hidden">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2.5 py-1 rounded-lg bg-[#10B981] text-[#0F1E2E] font-black text-xs tracking-wide shrink-0">
              FitPlan
            </span>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] truncate">
                FitPlan Check-in &amp; Dib-u-Habayn
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                FitPlan QR Pass • Xisaabinta Maalmaha Haray
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            {activeDiagnosis && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-[#10B981] hover:bg-[#10B981] hover:text-[#0F1E2E] font-bold text-xs transition min-h-[44px]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Daabac / Save PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToApp}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#152639] border border-slate-700 hover:border-[#10B981] text-slate-200 font-bold text-xs transition min-h-[44px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Ku Noqo</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-3 sm:px-4 pt-4 sm:pt-6 space-y-5">
        {/* Pass Lookup Box (when no code or wanting to switch) */}
        {(!passInfo || !activeCode) && !loading && (
          <section className="bg-[#152639] border border-slate-700/70 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5 text-[#10B981]" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                  Geli Koodhka Buuggaaga (Scan / Pass Code)
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                  Haddii aadan toos u soo scan-garayn QR Code-ka ku yaalla buuggaaga PDF, geli Pass Code-ka (tusaale: <span className="font-mono text-[#10B981]">FP-XXXXXXXX</span>) ama Reference ID-gaaga si nidaamka FitPlan kuugu xisaabiyo maalmaha kuu haray.
                </p>
              </div>
            </div>

            <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Geli Pass Code (tusaale: FP-8K4M2P9Q)"
                className="flex-1 bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-4 py-3 text-sm font-mono text-[#F8FAFC] outline-none"
              />
              <button
                type="submit"
                className="px-5 py-3 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] font-extrabold text-sm transition whitespace-nowrap"
              >
                Hubi Pass-ka →
              </button>
            </form>

            {lookupError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-xs">
                {lookupError}
              </div>
            )}
          </section>
        )}

        {loading && (
          <div className="bg-[#152639] border border-slate-700/70 rounded-2xl p-10 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-[#10B981] animate-spin mx-auto" />
            <p className="text-sm font-bold text-slate-200">Waxaa la hubinayaa xirmadaada iyo maalmaha kuu haray...</p>
          </div>
        )}

        {/* Active Pass Overview */}
        {passInfo && !loading && (
          <>
            <section className="bg-[#152639] border border-slate-700/70 rounded-2xl p-5 sm:p-6 space-y-4 print:bg-slate-50 print:border-slate-300">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-700/60 pb-4 print:border-slate-300">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-[#10B981] font-mono text-[11px] font-bold">
                      {passInfo.passCode}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F59E0B]/20 border border-[#F59E0B]/40 text-[#F59E0B] text-[11px] font-bold">
                      {passInfo.planLabel}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        passInfo.isExpired
                          ? 'bg-red-500/20 border border-red-400/40 text-red-300'
                          : 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                      }`}
                    >
                      {passInfo.isExpired ? 'Wuu Dhacay (Expired)' : 'Wuu Shaqaynayaa (Active)'}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[#F8FAFC] print:text-slate-900">
                    {passInfo.customerName || 'Macmiilka FitPlan'}
                  </h2>
                  {!requiresUnlock && (
                    <p className="text-xs text-slate-300 mt-0.5 print:text-slate-600">
                      Yoolka: <strong>{GOAL_LABELS[passInfo.goal || ''] || 'Qorshaha FitPlan'}</strong>
                      {startWeight ? ` • Miisaankii bilowga: ${startWeight} kg` : ''}
                      {targetWeight ? ` → Bartilmaameedka: ${targetWeight} kg` : ''}
                    </p>
                  )}
                </div>

                <div className="bg-[#0F1E2E] border border-[#10B981]/40 rounded-2xl px-4 py-3 text-center shrink-0 print:bg-white print:border-slate-300">
                  <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide print:text-slate-600">
                    Maalmaha Haray
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-[#10B981] mt-0.5">
                    {passInfo.remainingDays} <span className="text-xs font-bold text-slate-300 print:text-slate-600">/ {passInfo.totalDays} maalin</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-[#0F1E2E]/80 border border-slate-700/60 rounded-xl p-3 print:bg-white print:border-slate-300">
                  <div className="text-slate-400 flex items-center gap-1.5 print:text-slate-600">
                    <CalendarClock className="w-3.5 h-3.5 text-[#10B981]" /> Bilowga
                  </div>
                  <div className="font-bold text-[#F8FAFC] mt-1 print:text-slate-900">{formatDateSo(passInfo.startedAt)}</div>
                </div>
                <div className="bg-[#0F1E2E]/80 border border-slate-700/60 rounded-xl p-3 print:bg-white print:border-slate-300">
                  <div className="text-slate-400 flex items-center gap-1.5 print:text-slate-600">
                    <Clock className="w-3.5 h-3.5 text-[#F59E0B]" /> Dhammaadka QR
                  </div>
                  <div className="font-bold text-[#F59E0B] mt-1">{formatDateSo(passInfo.expiresAt)}</div>
                </div>
                <div className="bg-[#0F1E2E]/80 border border-slate-700/60 rounded-xl p-3 print:bg-white print:border-slate-300">
                  <div className="text-slate-400 flex items-center gap-1.5 print:text-slate-600">
                    <Sparkles className="w-3.5 h-3.5 text-[#10B981]" /> Fursadaha Dib-u-Habaynta
                  </div>
                  <div className="font-bold text-[#F8FAFC] mt-1 print:text-slate-900">
                    {passInfo.recalibrationsRemaining} / {passInfo.maxRecalibrations} jeer
                  </div>
                </div>
                <div className="bg-[#0F1E2E]/80 border border-slate-700/60 rounded-xl p-3 print:bg-white print:border-slate-300">
                  <div className="text-slate-400 flex items-center gap-1.5 print:text-slate-600">
                    <RefreshCw className="w-3.5 h-3.5 text-[#10B981]" /> Tixraaca Dalabka
                  </div>
                  <div className="font-mono font-bold text-slate-200 mt-1 truncate print:text-slate-900">
                    {passInfo.orderReferenceId || 'Waa La Xaqiijinayaa'}
                  </div>
                </div>
              </div>

              {onOpenBookApp && !passInfo.isExpired && !requiresUnlock && (
                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-slate-700/60 print:hidden">
                  <div className="text-xs text-slate-300">
                    <strong className="text-[#10B981]">Buuggaagii Maalinlaha Ahaa (App Mode):</strong> Fur jadwalka maanta &amp; buuggaaga buuxa isagoo diyaar ah.
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenBookApp(passInfo.passCode, passToken)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] font-extrabold text-xs sm:text-sm transition min-h-[44px] shrink-0"
                  >
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span>Fur Buugga Maanta (App View)</span>
                  </button>
                </div>
              )}
            </section>

            {/* Ownership verification prompt when accessed via Pass Code without ?t= token */}
            {requiresUnlock ? (
              <form
                onSubmit={handleUnlockSubmit}
                className="bg-[#152639] border border-amber-500/40 rounded-2xl p-5 sm:p-6 space-y-4 print:hidden"
              >
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#F59E0B]">
                    Xaqiijinta Ammaanka Pass-ka
                  </span>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#F8FAFC] mt-0.5">
                    Xaqiiji Lahaanshahaaga si Aad u Aragto Xogtaada Gaarka ah
                  </h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    Xogta caafimaadka, miisaanka iyo dib-u-habaynta waa la ilaaliyey. Fadlan geli{' '}
                    <strong>Tixraaca Dalabka oo dhammaystiran</strong> (tusaale: <span className="font-mono">MAN-...</span> ama{' '}
                    <span className="font-mono">EVC-...</span>) ama <strong>lambarka telefoonka oo buuxa</strong> aad lacagta ka dirtay.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={unlockProof}
                    onChange={(e) => setUnlockProof(e.target.value)}
                    placeholder="Geli Tixraaca Dalabka ama lambarka telefoonka oo buuxa..."
                    className="flex-1 bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-4 py-3 text-sm font-mono text-[#F8FAFC] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={unlocking}
                    className="px-5 py-3 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-[#0F1E2E] font-extrabold text-sm transition whitespace-nowrap"
                  >
                    {unlocking ? 'Waa la xaqiijinayaa...' : 'Fur Xogtayda →'}
                  </button>
                </div>
                {unlockError && (
                  <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-xs">
                    {unlockError}
                  </div>
                )}
              </form>
            ) : passInfo.isExpired ? (
              <section className="bg-red-500/10 border-2 border-red-400/40 rounded-2xl p-6 text-center space-y-3 print:hidden">
                <AlertTriangle className="w-10 h-10 text-[#F59E0B] mx-auto" />
                <h3 className="text-lg font-extrabold text-[#F8FAFC]">
                  Muddadii Xirmadaada Way Dhammaatay
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
                  QR Code-kan wuxuu shaqaynayey muddo {passInfo.totalDays} maalmood ah (ilaa {formatDateSo(passInfo.expiresAt)}). Si aad u hesho jadwal cusub iyo FitPlan Check-in cusub, fadlan ka bilow xirmo cusub bogga hore.
                </p>
                <button
                  type="button"
                  onClick={onBackToApp}
                  className="px-6 py-3 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0F1E2E] font-extrabold text-sm transition"
                >
                  Dooro Xirmo Cusub (1, 3 ama 6 Bilood) →
                </button>
              </section>
            ) : passInfo.recalibrationsRemaining <= 0 ? (
              <section className="bg-amber-500/10 border border-[#F59E0B]/40 rounded-2xl p-5 text-xs sm:text-sm text-slate-200 print:hidden">
                <strong>Fiiro Gaar Ah:</strong> Waxaad adeegsatay dhammaan {passInfo.maxRecalibrations} fursadood ee dib-u-habaynta FitPlan ee xirmadaan. Hoos ka arag jadwaladaadii hore.
              </section>
            ) : (
              /* Follow-up Diagnostic Questionnaire */
              <form
                onSubmit={handleRecalibrateSubmit}
                className="bg-[#152639] border border-emerald-500/30 rounded-2xl p-5 sm:p-6 space-y-5 print:hidden"
              >
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#10B981]">
                    Su'aalaha Dib-u-Eegista FitPlan
                  </span>
                  <h3 className="text-lg font-extrabold text-[#F8FAFC] mt-0.5">
                    Maxaa Isbeddelay? Ugu Habee {passInfo.remainingDays} Maalmood ee Kuu Haray
                  </h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    U jawaab si sax ah si nidaamka FitPlan u ogaado meesha wax ka qaldameen, una soo saaro jadwal cunto &amp; jimicsi oo ku jaan-go'an {passInfo.remainingDays}-da maalmood ee kuu haray.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="currentWeightInput" className="block text-xs font-bold text-[#F59E0B] mb-1.5">
                      1. Miisaankaaga Hadda (kg)
                    </label>
                    <div className="relative">
                      <Scale className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="currentWeightInput"
                        type="number"
                        step="0.1"
                        min={35}
                        max={250}
                        required
                        value={currentWeightInput}
                        onChange={(e) => setCurrentWeightInput(e.target.value)}
                        placeholder={startWeight ? `Bilowgii: ${startWeight} kg` : 'Tusaale: 76'}
                        className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl pl-10 pr-4 py-2.5 text-sm font-bold text-[#F8FAFC] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#F59E0B] mb-1.5">
                      2. Sidee u raacday jadwalkii hore?
                    </label>
                    <div className="grid grid-cols-1 gap-1.5">
                      {ADHERENCE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAdherenceLevel(opt.id)}
                          className={`text-left px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                            adherenceLevel === opt.id
                              ? 'bg-[#10B981]/20 border-[#10B981] text-[#F8FAFC]'
                              : 'bg-[#0F1E2E] border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#F59E0B] mb-2">
                    3. Meesha ay wax ka qaldameen / Caqabadda ugu weyn:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {STRUGGLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMainStruggle(opt.id)}
                        className={`text-left p-3 rounded-xl border text-xs font-semibold transition ${
                          mainStruggle === opt.id
                            ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#F8FAFC]'
                            : 'bg-[#0F1E2E] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#F59E0B] mb-1.5">
                      4. Hurdada &amp; Biyo-cabidda:
                    </label>
                    <div className="space-y-1.5">
                      {SLEEP_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setEnergySleep(opt.id)}
                          className={`w-full text-left px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                            energySleep === opt.id
                              ? 'bg-[#10B981]/20 border-[#10B981] text-[#F8FAFC]'
                              : 'bg-[#0F1E2E] border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="checkinNotesInput" className="block text-xs font-bold text-[#F59E0B] mb-1.5">
                      5. Faahfaahin kale oo muhiim ah (Ikhtiyaari):
                    </label>
                    <textarea
                      id="checkinNotesInput"
                      rows={4}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Tusaale: Cuntada habeenkii way igu badnayd, shaqada ayaan ku daalaa, ama jilbaha xanuun yar ayaan ka dareemay..."
                      className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-3.5 py-2.5 text-xs text-[#F8FAFC] outline-none resize-none"
                    />
                  </div>
                </div>

                {submitError && (
                  <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-xs">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-5 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-[#0F1E2E] font-extrabold text-sm transition flex items-center justify-center gap-2 shadow-lg"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>FitPlan waxay diyaarinaysaa jadwalkaaga cusub ({passInfo.remainingDays} maalmood)...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Falanqee &amp; Soo Saar Jadwal Cusub ({passInfo.remainingDays} Maalmood) →</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* History Selector */}
            {history.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 print:hidden">
                <span className="text-xs font-bold text-slate-400 shrink-0">Dib-u-habayntii hore:</span>
                {history.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedRecal(item)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap border transition ${
                      selectedRecal?.id === item.id
                        ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                        : 'bg-[#152639] border-slate-700 text-slate-300'
                    }`}
                  >
                    #{history.length - idx} • {formatDateSo(item.createdAt)} ({item.remainingDays} maalin)
                  </button>
                ))}
              </div>
            )}

            {/* Active AI Recalibrated Output */}
            {selectedRecal && activeDiagnosis && (
              <section className="space-y-5">
                <div className="bg-[#152639] border-2 border-[#10B981]/50 rounded-2xl p-5 sm:p-6 space-y-4 print:bg-white print:border-slate-300">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-[#10B981] text-[#0F1E2E] font-black text-[11px] uppercase tracking-wider">
                      Jadwalka Cusub ee FitPlan • {selectedRecal.remainingDays} Maalmood
                    </span>
                    <span className="text-xs text-slate-400 print:text-slate-600">
                      La cusboonaysiiyey: {formatDateSo(selectedRecal.createdAt)} • Miisaanka: {selectedRecal.currentWeightKg} kg
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg sm:text-xl font-extrabold text-[#F8FAFC] print:text-slate-900">
                      {activeDiagnosis.diagnosisTitle}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-200 mt-1.5 leading-relaxed print:text-slate-700">
                      {activeDiagnosis.diagnosisSummary}
                    </p>
                  </div>

                  {Array.isArray(activeDiagnosis.rootCauses) && activeDiagnosis.rootCauses.length > 0 && (
                    <div className="bg-[#0F1E2E] border border-slate-700/70 rounded-xl p-4 space-y-1.5 print:bg-slate-50 print:border-slate-300">
                      <div className="text-xs font-extrabold text-[#F59E0B]">Sababaha Ugu Waaweyn ee La Ogaaday:</div>
                      <ul className="space-y-1 text-xs text-slate-200 print:text-slate-700">
                        {activeDiagnosis.rootCauses.map((cause, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-[#F59E0B] font-bold">•</span>
                            <span>{cause}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Updated Macros & Calorie Targets */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-[#0F1E2E] border border-slate-700/70 rounded-xl p-3 text-center print:bg-slate-50 print:border-slate-300">
                      <div className="text-lg font-black text-[#10B981]">{activeDiagnosis.updatedMetrics?.targetCalories ?? '—'} kcal</div>
                      <div className="text-[11px] text-slate-400 print:text-slate-600">Kaloorka Cusub / Maalin</div>
                    </div>
                    <div className="bg-[#0F1E2E] border border-slate-700/70 rounded-xl p-3 text-center print:bg-slate-50 print:border-slate-300">
                      <div className="text-lg font-black text-[#F59E0B]">-{activeDiagnosis.updatedMetrics?.burnGoal ?? 0} kcal</div>
                      <div className="text-[11px] text-slate-400 print:text-slate-600">Gubashada Tababarka</div>
                    </div>
                    <div className="bg-[#0F1E2E] border border-slate-700/70 rounded-xl p-3 text-center print:bg-slate-50 print:border-slate-300">
                      <div className="text-sm font-extrabold text-[#F8FAFC] print:text-slate-900">
                        {activeDiagnosis.updatedMetrics?.proteinGrams ?? 0}g P • {activeDiagnosis.updatedMetrics?.carbGrams ?? 0}g C • {activeDiagnosis.updatedMetrics?.fatGrams ?? 0}g F
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 print:text-slate-600">Macros-ka Cusub</div>
                    </div>
                    <div className="bg-[#0F1E2E] border border-slate-700/70 rounded-xl p-3 text-center print:bg-slate-50 print:border-slate-300">
                      <div className="text-sm font-extrabold text-[#10B981]">
                        {activeDiagnosis.updatedMetrics?.fiberGrams ?? 0}g Fiber • {activeDiagnosis.updatedMetrics?.waterLiters ?? '2.5 L'}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 print:text-slate-600">Fiber &amp; Biyo</div>
                    </div>
                  </div>

                  {/* Meal & Workout Adjustments */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-[#0F1E2E] border border-emerald-500/30 rounded-xl p-4 space-y-2 print:bg-white print:border-slate-300">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-[#10B981]">
                        <Utensils className="w-4 h-4" /> Isbeddelka Cuntada
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-200 print:text-slate-700">
                        {(activeDiagnosis.mealAdjustments || []).map((adj, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                            <span>{adj}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="bg-[#0F1E2E] border border-amber-500/30 rounded-xl p-4 space-y-2 print:bg-white print:border-slate-300">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-[#F59E0B]">
                        <Activity className="w-4 h-4" /> Isbeddelka Jimicsiga
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-200 print:text-slate-700">
                        {(activeDiagnosis.workoutAdjustments || []).map((adj, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <Flame className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
                            <span>{adj}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {activeDiagnosis.supplementAdvice && (
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-slate-200 print:bg-slate-50 print:text-slate-800 print:border-slate-300">
                      <strong className="text-[#10B981]">Talada Supplements &amp; Kabashada: </strong>
                      {activeDiagnosis.supplementAdvice}
                    </div>
                  )}

                  {Array.isArray(activeDiagnosis.clinicalWarnings) && activeDiagnosis.clinicalWarnings.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs text-amber-100 space-y-1 print:bg-slate-50 print:text-slate-800 print:border-slate-300">
                      <strong className="text-[#F59E0B] block">Ogeysiiska Caafimaadka &amp; Qiyaasta:</strong>
                      {activeDiagnosis.clinicalWarnings.map((warn, idx) => (
                        <div key={idx}>• {warn}</div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Remaining Days Structured Schedule Phases */}
                <div className="space-y-3">
                  <h4 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] print:text-slate-900">
                    Jadwalka Cusub ee {selectedRecal.remainingDays}-da Maalmood ee Haray
                  </h4>
                  <div className="space-y-3">
                    {(activeDiagnosis.remainingSchedulePhases || []).map((phase, idx) => (
                      <div
                        key={idx}
                        className="bg-[#152639] border border-slate-700/70 rounded-2xl p-4 sm:p-5 space-y-3 print:bg-white print:border-slate-300"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-2.5 print:border-slate-300">
                          <div>
                            <div className="text-sm font-extrabold text-[#10B981]">{phase.phaseLabel}</div>
                            <div className="text-xs text-slate-300 print:text-slate-600">{phase.focusGoal}</div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-[#0F1E2E] border border-slate-700 text-[#F59E0B] font-bold text-xs print:bg-slate-100 print:border-slate-300">
                            {phase.dayRange}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                          <div className="bg-[#0F1E2E]/80 rounded-xl p-3 border border-slate-800 print:bg-slate-50 print:border-slate-200">
                            <div className="font-bold text-[#10B981] mb-1">Quraac</div>
                            <p className="text-slate-200 leading-relaxed print:text-slate-700">{phase.sampleMorning}</p>
                          </div>
                          <div className="bg-[#0F1E2E]/80 rounded-xl p-3 border border-slate-800 print:bg-slate-50 print:border-slate-200">
                            <div className="font-bold text-[#10B981] mb-1">Qado</div>
                            <p className="text-slate-200 leading-relaxed print:text-slate-700">{phase.sampleLunch}</p>
                          </div>
                          <div className="bg-[#0F1E2E]/80 rounded-xl p-3 border border-slate-800 print:bg-slate-50 print:border-slate-200">
                            <div className="font-bold text-[#10B981] mb-1">Casho</div>
                            <p className="text-slate-200 leading-relaxed print:text-slate-700">{phase.sampleDinner}</p>
                          </div>
                        </div>

                        <div className="bg-[#0F1E2E]/80 rounded-xl p-3 border border-amber-500/25 text-xs print:bg-slate-50 print:border-slate-200">
                          <span className="font-bold text-[#F59E0B]">Jimicsiga Wajigan: </span>
                          <span className="text-slate-200 print:text-slate-700">{phase.workoutRoutine}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
