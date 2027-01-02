import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  RefreshCw,
  Search,
  Shuffle,
} from 'lucide-react';

interface FreeCampaignPageProps {
  onBackToHome: () => void;
  variant?: 'default' | 'tiktok';
}

interface CampaignTicket {
  id: string;
  fullName: string;
  region: string;
  goal: string;
  goalLabel: string;
  luckyNumber: number;
  whatsappMasked: string;
  createdAt: string;
  confirmationMessageSo: string;
  whatsappAutoSent: boolean;
  whatsappConfirmUrl: string;
}

const TICKET_STORAGE_KEY = 'fp_free30_campaign_ticket_v1';

const SOMALI_REGIONS = [
  'Awdal',
  'Bakool',
  'Banaadir',
  'Bari',
  'Bay',
  'Galguduud',
  'Gedo',
  'Hiiraan',
  'Jubbada Dhexe',
  'Jubbada Hoose',
  'Mudug',
  'Nugaal',
  'Sanaag',
  'Shabeellaha Dhexe',
  'Shabeellaha Hoose',
  'Sool',
  'Togdheer',
  'Woqooyi Galbeed',
  'Qurbaha (Dibadda)',
];

const GOAL_OPTIONS: Array<{ id: string; label: string; detail: string }> = [
  { id: 'loss', label: 'Miisaan Dhimis & Calool Yarayn', detail: 'Dhimis nadiif ah adigoo dheregsan' },
  { id: 'gain', label: 'Miisaan & Murqo Kordhin', detail: 'Kobac murqo & kalooriyo sax ah' },
  { id: 'lean', label: 'Jir Fudud & Adkeysi (Toning)', detail: 'Jir adag oo firfircoon' },
  { id: 'fitness', label: 'Fayoqab, Tamar & Caafimaad Guud', detail: 'Hurdo, tamar & nafaqo joogto ah' },
  { id: 'football', label: 'Xawaare & Ciyaaraha (Kubadda Cagta)', detail: 'Orad, adkeysi & soo kabasho' },
];

const NUMBER_RANGES: Array<{ label: string; start: number; end: number }> = [
  { label: '0 – 99', start: 0, end: 99 },
  { label: '100 – 199', start: 100, end: 199 },
  { label: '200 – 299', start: 200, end: 299 },
  { label: '300 – 399', start: 300, end: 399 },
  { label: '400 – 500', start: 400, end: 500 },
];

function loadSavedTicket(): CampaignTicket | null {
  try {
    const raw = localStorage.getItem(TICKET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignTicket;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.luckyNumber === 'number' &&
      typeof parsed.fullName === 'string'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export default function FreeCampaignPage({ onBackToHome, variant = 'default' }: FreeCampaignPageProps) {
  const isTikTok = variant === 'tiktok';
  const [loadingBoard, setLoadingBoard] = useState<boolean>(true);
  const [boardError, setBoardError] = useState<string>('');
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [totalSlots, setTotalSlots] = useState<number>(501);
  const [winnerSlots, setWinnerSlots] = useState<number>(30);
  const [takenNumbers, setTakenNumbers] = useState<number[]>([]);

  const [fullName, setFullName] = useState<string>('');
  const [regionSelect, setRegionSelect] = useState<string>('');
  const [customRegion, setCustomRegion] = useState<string>('');
  const [goal, setGoal] = useState<string>('loss');
  const [whatsappPhone, setWhatsappPhone] = useState<string>('');
  const [readyFor30Days, setReadyFor30Days] = useState<boolean>(false);
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);

  const [activeRangeIdx, setActiveRangeIdx] = useState<number>(0);
  const [numberLookup, setNumberLookup] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [ticket, setTicket] = useState<CampaignTicket | null>(loadSavedTicket);
  const [copiedMsg, setCopiedMsg] = useState<boolean>(false);

  const takenSet = useMemo(() => new Set<number>(takenNumbers), [takenNumbers]);
  const remainingCount = Math.max(0, totalSlots - takenNumbers.length);

  const fetchBoard = useCallback(async (silent = false) => {
    if (!silent) setLoadingBoard(true);
    setBoardError('');
    try {
      const res = await fetch('/api/campaign/free30/numbers', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setBoardError(data.message || 'Soo dejinta lambarada banaan way fashilantay.');
        return;
      }
      setIsOpen(Boolean(data.isOpen));
      setTotalSlots(Number(data.totalSlots) || 501);
      setWinnerSlots(Number(data.winnerSlots) || 30);
      const nextTaken = Array.isArray(data.takenNumbers)
        ? data.takenNumbers.map((n: unknown) => Number(n)).filter((n: number) => Number.isInteger(n))
        : [];
      setTakenNumbers(nextTaken);
      setSelectedNumber((prev) => (prev !== null && nextTaken.includes(prev) ? null : prev));
    } catch {
      setBoardError('Xiriirka internetka ayaa go’ay. Fadlan dib u cusboonaysii bogga.');
    } finally {
      if (!silent) setLoadingBoard(false);
    }
  }, []);

  useEffect(() => {
    fetchBoard(false);
    const interval = setInterval(() => fetchBoard(true), 20000);
    return () => clearInterval(interval);
  }, [fetchBoard]);

  const currentRange = NUMBER_RANGES[activeRangeIdx] || NUMBER_RANGES[0];

  const visibleNumbers = useMemo(() => {
    const trimmed = numberLookup.trim();
    if (trimmed && /^\d{1,3}$/.test(trimmed)) {
      const exact = Number(trimmed);
      if (exact >= 0 && exact <= 500) {
        const matches: number[] = [];
        for (let n = 0; n <= 500; n++) {
          if (String(n).includes(trimmed)) {
            matches.push(n);
          }
        }
        return matches.slice(0, 60);
      }
    }
    const list: number[] = [];
    for (let n = currentRange.start; n <= currentRange.end; n++) {
      list.push(n);
    }
    return list;
  }, [currentRange, numberLookup]);

  const handlePickRandomNumber = () => {
    const available: number[] = [];
    for (let n = 0; n <= 500; n++) {
      if (!takenSet.has(n)) available.push(n);
    }
    if (available.length === 0) return;
    const randIndex = Math.floor(Math.random() * available.length);
    const chosen = available[randIndex];
    setSelectedNumber(chosen);
    setNumberLookup('');
    const rangeIdx = NUMBER_RANGES.findIndex((r) => chosen >= r.start && chosen <= r.end);
    if (rangeIdx >= 0) setActiveRangeIdx(rangeIdx);
    setSubmitError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    const cleanName = fullName.trim();
    const cleanRegion =
      regionSelect === 'Qurbaha (Dibadda)' && customRegion.trim()
        ? `Qurbaha — ${customRegion.trim()}`
        : regionSelect.trim();
    const cleanPhone = whatsappPhone.trim();

    if (cleanName.length < 2) {
      setSubmitError('Fadlan geli magacaaga oo buuxa.');
      return;
    }
    if (cleanRegion.length < 2) {
      setSubmitError('Fadlan dooro ama qor gobolka aad ku nooshahay.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 9) {
      setSubmitError('Fadlan geli lambarkaaga WhatsApp oo sax ah (tusaale: 0615XXXXXX).');
      return;
    }
    if (selectedNumber === null) {
      setSubmitError('Fadlan dooro hal lambar oo banaan (0 ilaa 500) ka hor intaadan dirin.');
      return;
    }
    if (!readyFor30Days) {
      setSubmitError('Fadlan calaamadee inaad diyaar u tahay barnaamijka 30-ka maalmood.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/campaign/free30/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cleanName,
          region: cleanRegion,
          ...(isTikTok ? { source: 'tiktok' } : { goal }),
          readyFor30Days,
          whatsappPhone: cleanPhone,
          luckyNumber: selectedNumber,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        if (Array.isArray(data.takenNumbers)) {
          setTakenNumbers(data.takenNumbers);
          if (data.code === 'NUMBER_TAKEN') {
            setSelectedNumber(null);
          }
        }
        setSubmitError(data.message || 'Xareyntu way fashilantay. Fadlan mar kale isku day.');
        return;
      }

      if (Array.isArray(data.takenNumbers)) {
        setTakenNumbers(data.takenNumbers);
      }

      const nextTicket: CampaignTicket = {
        id: data.entry.id,
        fullName: data.entry.fullName,
        region: data.entry.region,
        goal: data.entry.goal,
        goalLabel: data.entry.goalLabel,
        luckyNumber: data.entry.luckyNumber,
        whatsappMasked: data.entry.whatsappMasked,
        createdAt: data.entry.createdAt,
        confirmationMessageSo: data.confirmationMessageSo,
        whatsappAutoSent: Boolean(data.whatsappAutoSent),
        whatsappConfirmUrl: String(data.whatsappConfirmUrl || ''),
      };

      setTicket(nextTicket);
      try {
        localStorage.setItem(TICKET_STORAGE_KEY, JSON.stringify(nextTicket));
      } catch {
        // Ignore private browsing storage restriction
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSubmitError('Xiriirka server-ka ayaa go’ay. Fadlan mar kale isku day.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyTicketMessage = async () => {
    if (!ticket) return;
    try {
      await navigator.clipboard.writeText(ticket.confirmationMessageSo);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F6F8F6] text-[#14211B] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#F6F8F6]/95 backdrop-blur-sm border-b border-[#DCE5DF]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {isTikTok ? (
            <span className="text-xl font-extrabold tracking-tight text-[#0D2B1F] whitespace-nowrap shrink-0">
              Fit<span className="text-[#16A36A]">Plan</span>
            </span>
          ) : (
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onBackToHome();
              }}
              className="text-xl font-extrabold tracking-tight text-[#0D2B1F] whitespace-nowrap shrink-0"
            >
              Fit<span className="text-[#16A36A]">Plan</span>
            </a>
          )}

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4A5E54]">
            <a href="#shuruudaha" className="hover:text-[#0D2B1F] transition-colors whitespace-nowrap shrink-0">
              Sida uu u Shaqeeyo
            </a>
            <a href="#lambarada" className="hover:text-[#0D2B1F] transition-colors whitespace-nowrap shrink-0">
              Dooro Lambar
            </a>
            <a href="#foomka" className="hover:text-[#0D2B1F] transition-colors whitespace-nowrap shrink-0">
              Is-Diiwaangeli
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {isTikTok ? (
              <a
                href="#foomka"
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-[#138A59] text-xs font-bold text-white inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <span>Is-Diiwaangeli</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={onBackToHome}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#C9D7CE] bg-white hover:border-[#0D2B1F] text-xs font-semibold text-[#0D2B1F] inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Bogga Hore</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
        {/* Hero Proposition Banner */}
        <section className="rounded-2xl bg-[#0D2B1F] text-[#F4F8F5] p-6 sm:p-10 lg:p-12 border border-[#174231]">
          <div className="max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#A3C7B6]">
              <span>Ololaha FitPlan Somalia</span>
              <span aria-hidden="true">·</span>
              <span>30 Qof oo Guuleysta</span>
              <span aria-hidden="true">·</span>
              <span>30 Maalmood Bilaash ah</span>
            </div>

            <h1
              className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.12] text-white"
              style={{ textWrap: 'balance' }}
            >
              {isTikTok
                ? 'Hel 30 Maalmood oo FitPlan Free ah — Jadwal Cunto Caafimaad leh & Firfircooni Maalinle ah'
                : 'Hel 30 Maalmood oo FitPlan Free ah — Qorshe Cunto, Jimicsi & La-socosho'}
            </h1>

            <p className="text-sm sm:text-base text-[#CBE0D5] leading-relaxed max-w-2xl">
              {isTikTok
                ? 'Waxaan 30 qof siineynaa 30 maalmood oo bilaash ah oo ay ku helaan qorshe maalinle ah oo cunto nadiif ah, dhaqdhaqaaq, iyo hurdo habaysan. Buuxi magacaaga, gobolka, iyo WhatsApp-kaaga, ka dibna dooro hal lambar (0 ilaa 500).'
                : 'Waxaan fursad bilaash ah siineynaa 30 qof oo diyaar u ah inay 30 maalmood ku sameeyaan isbeddel dhab ah. Buuxi xogtaada, dooro hal lambar oo kuu gaar ah (0 ilaa 500), lambarka la qabsadana qof kale ma dooran karo.'}
            </p>

            {/* Clean Unboxed Quantitative Metrics Strip */}
            <div className="pt-4 mt-4 border-t border-white/10 grid grid-cols-3 gap-4 sm:gap-8 max-w-xl">
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-[#22C583]">
                  {winnerSlots}
                </div>
                <div className="text-xs text-[#A3C7B6] mt-0.5">Guuleystayaal Free ah</div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-white">
                  {loadingBoard ? '—' : takenNumbers.length}
                  <span className="text-base font-semibold text-[#8BB3A0]">/{totalSlots}</span>
                </div>
                <div className="text-xs text-[#A3C7B6] mt-0.5">Lambar La Qabsaday</div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-[#E8B86D]">
                  {loadingBoard ? '—' : remainingCount}
                </div>
                <div className="text-xs text-[#A3C7B6] mt-0.5">Lambar Banaan Hadda</div>
              </div>
            </div>
          </div>
        </section>

        {/* Confirmation Ticket View (Shown immediately after successful registration) */}
        {ticket ? (
          <section
            aria-live="polite"
            className="bg-white border border-[#D4E2D9] rounded-2xl p-6 sm:p-8 max-w-2xl mx-auto space-y-6"
          >
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#E7EFEA]">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#16A36A] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Diiwaangelintaadu Waa Guuleysatay</span>
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight text-[#0D2B1F]">
                  Kaarkaaga Ololaha FitPlan
                </h2>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs text-[#5C6B63]">Lambarkaaga Nasiibka</div>
                <div className="text-3xl sm:text-4xl font-extrabold font-mono-tabular text-[#0D2B1F]">
                  #{ticket.luckyNumber}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#F2F8F4] border border-[#CFE3D6] p-4 sm:p-5 space-y-2">
              <p className="text-sm sm:text-base font-semibold text-[#0D2B1F] leading-relaxed">
                Waxaad xareysatay ololaha 30 maalmood ee FitPlan Free ah. Annaga ayaa WhatsApp-kaaga kaala soo
                xiriireynaa — haddii aad ka mid noqoto 30-ka qof ee guuleysta, fariin ayaan toos kuugu soo direynaa.
              </p>
              <div className="text-xs text-[#4A5E54] pt-1">
                {ticket.whatsappAutoSent
                  ? 'Fariinta xaqiijinta waxaa si toos ah loogu diray WhatsApp-kaaga. Xafid lambarkaaga nasiibka.'
                  : 'Xafid lambarkaaga nasiibka (# ' + ticket.luckyNumber + ') — annaga ayaa WhatsApp-kaaga kaala soo xiriireynaa.'}
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-3.5 rounded-xl bg-[#F8FAF8] border border-[#E4EAE6]">
                <dt className="text-xs text-[#5C6B63]">Magaca</dt>
                <dd className="font-bold text-[#14211B] mt-0.5">{ticket.fullName}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAF8] border border-[#E4EAE6]">
                <dt className="text-xs text-[#5C6B63]">Gobolka</dt>
                <dd className="font-bold text-[#14211B] mt-0.5">{ticket.region}</dd>
              </div>
              {!isTikTok && ticket.goal !== 'tiktok_general' && (
                <div className="p-3.5 rounded-xl bg-[#F8FAF8] border border-[#E4EAE6]">
                  <dt className="text-xs text-[#5C6B63]">Yoolka (Target)</dt>
                  <dd className="font-bold text-[#14211B] mt-0.5">{ticket.goalLabel}</dd>
                </div>
              )}
              <div className="p-3.5 rounded-xl bg-[#F8FAF8] border border-[#E4EAE6]">
                <dt className="text-xs text-[#5C6B63]">WhatsApp La Diiwaangeliyey</dt>
                <dd className="font-bold font-mono-tabular text-[#14211B] mt-0.5">{ticket.whatsappMasked}</dd>
              </div>
            </dl>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={handleCopyTicketMessage}
                className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#0D2B1F] hover:bg-[#143D2C] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition whitespace-nowrap"
              >
                {copiedMsg ? <Check className="w-4 h-4 text-[#22C583]" /> : <Copy className="w-4 h-4" />}
                <span>{copiedMsg ? 'Waa la Koobiyey' : 'Koobiyee Kaarkaaga'}</span>
              </button>
              {!isTikTok && (
                <button
                  type="button"
                  onClick={onBackToHome}
                  className="min-h-[48px] px-5 py-3 rounded-xl bg-white border border-[#C9D7CE] hover:border-[#0D2B1F] text-[#0D2B1F] font-semibold text-sm inline-flex items-center justify-center gap-2 transition whitespace-nowrap"
                >
                  <span>Bogga FitPlan</span>
                </button>
              )}
            </div>

            <div className="pt-4 border-t border-[#E7EFEA] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5C6B63]">
              <span>Ma rabtaa inaad qof qoyskaaga ah u diiwaangeliso lambar kale?</span>
              <button
                type="button"
                onClick={() => {
                  setTicket(null);
                  setSelectedNumber(null);
                  setFullName('');
                  setWhatsappPhone('');
                  setReadyFor30Days(false);
                  try {
                    localStorage.removeItem(TICKET_STORAGE_KEY);
                  } catch {
                    // ignore
                  }
                  fetchBoard(true);
                }}
                className="font-semibold text-[#0D2B1F] underline hover:text-[#16A36A]"
              >
                Xaree Qof Kale
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Editorial 3-Step Mechanism */}
            <section id="shuruudaha" className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white border border-[#E2EAE5] rounded-2xl p-5 space-y-1.5">
                <h2 className="text-sm font-bold text-[#0D2B1F]">
                  {isTikTok ? '01. Buuxi Xogtaada Kooban' : '01. Buuxi Xogtaada & Yoolka'}
                </h2>
                <p className="text-xs sm:text-sm text-[#52655B] leading-relaxed">
                  {isTikTok
                    ? 'Geli magacaaga, gobolka aad ku nooshahay, iyo lambarkaaga WhatsApp-ka.'
                    : 'Geli magacaaga, gobolka aad ku nooshahay, yoolkaaga jirdhiska, iyo lambarkaaga WhatsApp-ka.'}
                </p>
              </div>
              <div className="bg-white border border-[#E2EAE5] rounded-2xl p-5 space-y-1.5">
                <h2 className="text-sm font-bold text-[#0D2B1F]">02. Qabso Lambar Gaar ah (0–500)</h2>
                <p className="text-xs sm:text-sm text-[#52655B] leading-relaxed">
                  Dooro lambar banaan. Isla marka aad xareyso, lambarkaagu wuu xirmayaa oo qof kale ma qabsan karo.
                </p>
              </div>
              <div className="bg-white border border-[#E2EAE5] rounded-2xl p-5 space-y-1.5">
                <h2 className="text-sm font-bold text-[#0D2B1F]">03. Sug Fariinta WhatsApp</h2>
                <p className="text-xs sm:text-sm text-[#52655B] leading-relaxed">
                  Waxaa si cadaalad ah qori-tuur loogu xulanayaa 30 qof — guuleystayaasha WhatsApp ayaa lagala soo xiriirayaa.
                </p>
              </div>
            </section>

            {!isOpen && (
              <div className="rounded-2xl bg-[#FEF7EA] border border-[#EED29A] p-5 text-sm text-[#6B4A10] font-medium">
                Is-diiwaangelinta ololaha 30 maalmood ee FitPlan Free ah hadda way xiran tahay. Ku mahadsanid ka qeybgalkaaga — la soco boggeenna si aad u aragto 30-ka guuleyste.
              </div>
            )}

            {/* Main 2-Column Interactive Grid: Number Board (Left/Top) + Form (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Interactive 0-500 Number Picker */}
              <section
                id="lambarada"
                className="lg:col-span-7 bg-white border border-[#DCE5DF] rounded-2xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E8EFEA]">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#0D2B1F]">
                      Dooro Lambarkaaga (0 ilaa 500)
                    </h2>
                    <p className="text-xs text-[#5C6B63] mt-0.5">
                      Lambarka madow/xiran horay ayaa loo qabsaday · Dooro mid cad oo furan.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePickRandomNumber}
                      disabled={!isOpen || remainingCount === 0}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0D2B1F] hover:bg-[#143D2C] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Dooro Nasiib</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fetchBoard(false)}
                      aria-label="Cusboonaysii lambarada"
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-[#D4E0D8] hover:border-[#0D2B1F] text-[#354B40] inline-flex items-center justify-center transition"
                    >
                      <RefreshCw className={`w-4 h-4 ${loadingBoard ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Range Segmented Control + Quick Number Search */}
                <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
                  <div className="flex items-center gap-1 p-1 bg-[#F1F5F2] rounded-xl overflow-x-auto">
                    {NUMBER_RANGES.map((r, idx) => (
                      <button
                        key={r.label}
                        type="button"
                        onClick={() => {
                          setActiveRangeIdx(idx);
                          setNumberLookup('');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold font-mono-tabular transition whitespace-nowrap shrink-0 ${
                          activeRangeIdx === idx && !numberLookup.trim()
                            ? 'bg-white text-[#0D2B1F] shadow-sm'
                            : 'text-[#52655B] hover:text-[#0D2B1F]'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative sm:w-44 shrink-0">
                    <Search className="w-4 h-4 text-[#6B7E74] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      value={numberLookup}
                      onChange={(e) => setNumberLookup(e.target.value.replace(/\D/g, '').slice(0, 3))}
                      placeholder="Raadi lambar..."
                      aria-label="Raadi lambar 0 ilaa 500"
                      className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-[#D4E0D8] focus:border-[#16A36A] bg-[#FAFCFB] text-sm font-mono-tabular text-[#14211B] outline-none"
                    />
                  </div>
                </div>

                {/* Legend (Color + Text/Icon — accessible) */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#52655B]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded border border-[#C7D6CD] bg-white inline-block" />
                    <span>Banaan</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded bg-[#16A36A] inline-flex items-center justify-center text-white">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                    <span>Kaaga la doortay</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded bg-[#E5ECE8] border border-[#D4DDD8] inline-flex items-center justify-center text-[#7E9086]">
                      <Lock className="w-2.5 h-2.5" />
                    </span>
                    <span>La Qabsaday (Xiran)</span>
                  </span>
                </div>

                {boardError && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                    {boardError}
                  </div>
                )}

                {loadingBoard ? (
                  <div className="py-12 text-center text-sm text-[#5C6B63]">
                    Waa la soo dejinayaa lambarada 0 ilaa 500...
                  </div>
                ) : (
                  <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-1.5 max-h-[380px] overflow-y-auto pr-1">
                    {visibleNumbers.map((num) => {
                      const isTaken = takenSet.has(num);
                      const isSelected = selectedNumber === num;
                      return (
                        <button
                          key={num}
                          type="button"
                          disabled={isTaken || !isOpen}
                          onClick={() => {
                            setSelectedNumber(num);
                            setSubmitError('');
                          }}
                          aria-label={
                            isTaken
                              ? `Lambarka ${num} waa la qabsaday`
                              : isSelected
                                ? `Lambarka ${num} waa la doortay`
                                : `Dooro lambarka ${num}`
                          }
                          className={`min-h-[42px] rounded-lg text-xs font-bold font-mono-tabular transition flex items-center justify-center gap-0.5 ${
                            isTaken
                              ? 'bg-[#EAEFED] text-[#8E9F96] border border-[#DDE5E0] line-through cursor-not-allowed'
                              : isSelected
                                ? 'bg-[#16A36A] text-white border border-[#118455] ring-2 ring-[#16A36A]/30'
                                : 'bg-white text-[#14211B] border border-[#D4E0D8] hover:border-[#16A36A] hover:bg-[#F2FAF6]'
                          }`}
                        >
                          <span>{num}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedNumber !== null && (
                  <div className="p-3.5 rounded-xl bg-[#F0FAF5] border border-[#BFE6D2] flex items-center justify-between gap-3">
                    <div className="text-xs sm:text-sm text-[#0D2B1F]">
                      Waxaad dooratay lambarka{' '}
                      <strong className="font-mono-tabular text-base text-[#16A36A]">
                        #{selectedNumber}
                      </strong>
                      . Buuxi foomka si aad u xirato.
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedNumber(null)}
                      className="text-xs font-semibold text-[#4A5E54] hover:text-[#0D2B1F] whitespace-nowrap"
                    >
                      Beddel
                    </button>
                  </div>
                )}
              </section>

              {/* Registration Form */}
              <section
                id="foomka"
                className="lg:col-span-5 bg-white border border-[#DCE5DF] rounded-2xl p-5 sm:p-6 space-y-5"
              >
                <div className="pb-4 border-b border-[#E8EFEA]">
                  <h2 className="text-lg font-extrabold text-[#0D2B1F]">
                    Foomka Ka Qeybgalka (30 Maalmood Free)
                  </h2>
                  <p className="text-xs text-[#5C6B63] mt-0.5">
                    Qof walba hal mar oo keliya ayuu is-diiwaangelin karaa.
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="cmpFullName" className="block text-xs font-semibold text-[#2C3E35] mb-1.5">
                      Magacaaga oo Buuxa
                    </label>
                    <input
                      id="cmpFullName"
                      type="text"
                      required
                      maxLength={120}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Tusaale: Axmed Maxamed Cali"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CEDBD3] focus:border-[#16A36A] bg-[#FAFCFB] text-sm text-[#14211B] outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="cmpRegion" className="block text-xs font-semibold text-[#2C3E35] mb-1.5">
                      Gobolka aad ku Nooshahay
                    </label>
                    <select
                      id="cmpRegion"
                      required
                      value={regionSelect}
                      onChange={(e) => setRegionSelect(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CEDBD3] focus:border-[#16A36A] bg-[#FAFCFB] text-sm text-[#14211B] outline-none"
                    >
                      <option value="">Dooro gobolkaaga...</option>
                      {SOMALI_REGIONS.map((reg) => (
                        <option key={reg} value={reg}>
                          {reg}
                        </option>
                      ))}
                    </select>
                  </div>

                  {regionSelect === 'Qurbaha (Dibadda)' && (
                    <div>
                      <label htmlFor="cmpCustomRegion" className="block text-xs font-semibold text-[#2C3E35] mb-1.5">
                        Dalka / Magaalada aad Joogto (Ikhtiyaari)
                      </label>
                      <input
                        id="cmpCustomRegion"
                        type="text"
                        maxLength={60}
                        value={customRegion}
                        onChange={(e) => setCustomRegion(e.target.value)}
                        placeholder="Tusaale: Nairobi, London, Minneapolis..."
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CEDBD3] focus:border-[#16A36A] bg-[#FAFCFB] text-sm text-[#14211B] outline-none"
                      />
                    </div>
                  )}

                  {!isTikTok && (
                    <div>
                      <label htmlFor="cmpGoal" className="block text-xs font-semibold text-[#2C3E35] mb-1.5">
                        Yoolkaaga (Target-kaaga)
                      </label>
                      <select
                        id="cmpGoal"
                        value={goal}
                        onChange={(e) => setGoal(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CEDBD3] focus:border-[#16A36A] bg-[#FAFCFB] text-sm text-[#14211B] outline-none"
                      >
                        {GOAL_OPTIONS.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label htmlFor="cmpWhatsapp" className="block text-xs font-semibold text-[#2C3E35] mb-1.5">
                      Lambarkaaga WhatsApp
                    </label>
                    <input
                      id="cmpWhatsapp"
                      type="tel"
                      required
                      maxLength={24}
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      placeholder="Tusaale: 0615XXXXXX ama +252615XXXXXX"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#CEDBD3] focus:border-[#16A36A] bg-[#FAFCFB] text-sm font-mono-tabular text-[#14211B] outline-none"
                    />
                    <p className="text-[11px] text-[#5C6B63] mt-1">
                      Haddii aad ku guuleysato, lambarkan WhatsApp ayaan fariinta kugu soo direynaa.
                    </p>
                  </div>

                  {/* Selected Number Summary Box */}
                  <div className="p-3.5 rounded-xl bg-[#F6F9F7] border border-[#DCE6E0] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold text-[#5C6B63]">Lambarkaaga (0–500)</div>
                      <div className="text-base font-extrabold font-mono-tabular text-[#0D2B1F]">
                        {selectedNumber !== null ? `#${selectedNumber}` : 'Weli ma dooran'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handlePickRandomNumber}
                      disabled={!isOpen || remainingCount === 0}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#C6D5CC] bg-white hover:border-[#16A36A] text-xs font-semibold text-[#0D2B1F] whitespace-nowrap transition"
                    >
                      {selectedNumber !== null ? 'Mid Kale' : 'Ii Dooro Mid'}
                    </button>
                  </div>

                  {/* 30-Day Readiness Checkbox */}
                  <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F8FAF8] border border-[#DCE6E0] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={readyFor30Days}
                      onChange={(e) => setReadyFor30Days(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#16A36A] shrink-0"
                    />
                    <span className="text-xs text-[#26382F] leading-relaxed">
                      <strong>Haa, diyaar ayaan u ahay 30-ka maalmood:</strong> Waxaan ballan-qaadayaa inaan
                      raaco jadwalka cuntada, jimicsiga, iyo la-socoshada haddii aan ku guuleysto.
                    </span>
                  </label>

                  {submitError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold leading-relaxed"
                    >
                      {submitError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !isOpen || remainingCount === 0}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#16A36A] hover:bg-[#138A59] disabled:opacity-50 text-white font-extrabold text-sm transition whitespace-nowrap"
                  >
                    {submitting
                      ? 'Waa la Xareynayaa...'
                      : !isOpen
                        ? 'Ololuhu Waa Xiran Yahay'
                        : remainingCount === 0
                          ? 'Lambaradu Way Buuxsameen (501/501)'
                          : selectedNumber !== null
                            ? `Xaree Ololaha — Lambar #${selectedNumber}`
                            : 'Xaree Ololaha 30 Maalmood Free'}
                  </button>
                </form>
              </section>
            </div>
          </>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#DCE5DF] bg-white mt-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#5C6B63]">
          <span className="font-semibold text-[#0D2B1F]">FitPlan Somalia</span>
          <span>Ololaha 30 Maalmood Free ah · Lambarada 0 ilaa 500</span>
        </div>
      </footer>
    </div>
  );
}
