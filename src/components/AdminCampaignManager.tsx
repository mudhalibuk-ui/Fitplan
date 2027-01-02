import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Download,
  ExternalLink,
  Gift,
  Lock,
  MessageCircle,
  RefreshCw,
  Search,
  Shuffle,
  Trash2,
  Unlock,
} from 'lucide-react';

interface AdminCampaignManagerProps {
  token: string;
  refreshSignal?: number;
}

interface CampaignEntryRow {
  id: string;
  fullName: string;
  region: string;
  goal: string;
  goalLabel: string;
  readyFor30Days: boolean;
  whatsappRaw: string;
  whatsappDigits: string;
  luckyNumber: number;
  whatsappAutoSent: boolean;
  isWinner: boolean;
  drawnAt: string;
  createdAt: string;
}

interface CampaignStats {
  totalEntries: number;
  remainingSlots: number;
  winnersCount: number;
  byRegion: Record<string, number>;
  byGoal: Record<string, number>;
}

function buildDirectWhatsAppUrl(digits: string, text: string): string | null {
  const clean = String(digits || '').replace(/\D+/g, '');
  if (clean.length < 8) return null;
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function escapeCsvCell(val: string | number, isPhone = false): string {
  let s = String(val ?? '');
  if (!isPhone && /^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function AdminCampaignManager({ token, refreshSignal = 0 }: AdminCampaignManagerProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [totalSlots, setTotalSlots] = useState<number>(501);
  const [winnerSlots, setWinnerSlots] = useState<number>(30);
  const [whatsappApiConfigured, setWhatsappApiConfigured] = useState<boolean>(false);
  const [entries, setEntries] = useState<CampaignEntryRow[]>([]);
  const [stats, setStats] = useState<CampaignStats>({
    totalEntries: 0,
    remainingSlots: 501,
    winnersCount: 0,
    byRegion: {},
    byGoal: {},
  });

  const [filterMode, setFilterMode] = useState<'ALL' | 'WINNERS' | 'NON_WINNERS'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState<'' | 'default' | 'tiktok'>('');
  const [busyAction, setBusyAction] = useState<string>('');
  const [confirmResetDraw, setConfirmResetDraw] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>('');

  const campaignPublicUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/ololaha';
    return `${window.location.origin}/ololaha`;
  }, []);

  const campaignTikTokUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/tiktok';
    return `${window.location.origin}/tiktok`;
  }, []);

  const fetchCampaignData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/campaign/free30', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setNotice({ type: 'error', text: data.message || 'Soo dejinta xogta ololaha way fashilantay.' });
        return;
      }
      setIsOpen(Boolean(data.isOpen));
      setTotalSlots(Number(data.totalSlots) || 501);
      setWinnerSlots(Number(data.winnerSlots) || 30);
      setWhatsappApiConfigured(Boolean(data.whatsappApiConfigured));
      setEntries(Array.isArray(data.entries) ? data.entries : []);
      if (data.stats) setStats(data.stats);
    } catch {
      setNotice({ type: 'error', text: 'Xiriirka server-ka ayaan shaqayn.' });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchCampaignData();
  }, [fetchCampaignData, refreshSignal]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (filterMode === 'WINNERS' && !item.isWinner) return false;
      if (filterMode === 'NON_WINNERS' && item.isWinner) return false;
      if (!q) return true;
      const numMatch = String(item.luckyNumber) === q || `#${item.luckyNumber}` === q;
      return (
        numMatch ||
        item.fullName.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q) ||
        item.goalLabel.toLowerCase().includes(q) ||
        item.whatsappDigits.includes(q) ||
        item.whatsappRaw.toLowerCase().includes(q)
      );
    });
  }, [entries, filterMode, searchQuery]);

  const topRegions = useMemo(() => {
    return Object.entries(stats.byRegion || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [stats.byRegion]);

  const handleCopyCampaignLink = async (which: 'default' | 'tiktok') => {
    try {
      await navigator.clipboard.writeText(which === 'tiktok' ? campaignTikTokUrl : campaignPublicUrl);
      setCopiedLink(which);
      setTimeout(() => setCopiedLink(''), 2500);
    } catch {
      setNotice({ type: 'error', text: 'Koobiyeynta link-ga way fashilantay.' });
    }
  };

  const handleToggleOpen = async () => {
    setBusyAction('toggle-open');
    setNotice(null);
    try {
      const res = await fetch('/api/admin/campaign/free30/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isOpen: !isOpen }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setNotice({ type: 'error', text: data.message || 'Beddelka xaaladda wuu fashilmay.' });
        return;
      }
      setIsOpen(Boolean(data.isOpen));
      setNotice({ type: 'success', text: data.message });
    } catch {
      setNotice({ type: 'error', text: 'Cilad xiriir ayaa dhacday.' });
    } finally {
      setBusyAction('');
    }
  };

  const handleRunDraw = async (resetExisting: boolean) => {
    setBusyAction('draw');
    setNotice(null);
    setConfirmResetDraw(false);
    try {
      const res = await fetch('/api/admin/campaign/free30/draw', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ count: winnerSlots, resetExisting }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setNotice({ type: 'error', text: data.message || 'Qori-tuurku wuu fashilmay.' });
        return;
      }
      setNotice({ type: 'success', text: data.message });
      await fetchCampaignData();
    } catch {
      setNotice({ type: 'error', text: 'Cilad xiriir ayaa dhacday.' });
    } finally {
      setBusyAction('');
    }
  };

  const handleToggleWinner = async (entry: CampaignEntryRow) => {
    setBusyAction(`win_${entry.id}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/campaign/free30/entries/${encodeURIComponent(entry.id)}/winner`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isWinner: !entry.isWinner }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setNotice({ type: 'error', text: data.message || 'Cusboonaysiinta guuleystaha way fashilantay.' });
        return;
      }
      await fetchCampaignData();
    } catch {
      setNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    } finally {
      setBusyAction('');
    }
  };

  const handleDeleteEntry = async (id: string) => {
    setBusyAction(`del_${id}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/campaign/free30/entries/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setNotice({ type: 'error', text: data.message || 'Tirtiriddu way fashilantay.' });
        return;
      }
      setConfirmDeleteId('');
      setNotice({ type: 'success', text: data.message });
      await fetchCampaignData();
    } catch {
      setNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    } finally {
      setBusyAction('');
    }
  };

  const handleBatchNotifyWinners = async () => {
    setBusyAction('notify-all');
    setNotice(null);
    try {
      const res = await fetch('/api/admin/campaign/free30/notify-winners', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setNotice({ type: 'error', text: data.message || 'Dirista fariimaha way fashilantay.' });
        return;
      }
      setNotice({ type: 'success', text: data.message });
    } catch {
      setNotice({ type: 'error', text: 'Cilad xiriir ayaa dhacday.' });
    } finally {
      setBusyAction('');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Lucky Number',
      'Full Name',
      'Region',
      'Goal',
      'WhatsApp',
      'Winner',
      'Registered At',
    ];
    const rows = entries.map((e) => [
      e.luckyNumber,
      e.fullName,
      e.region,
      e.goalLabel,
      e.whatsappDigits,
      e.isWinner ? 'YES' : 'NO',
      e.createdAt,
    ]);
    const csv = [header, ...rows].map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fitplan-ololaha-free30-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold border ${
            notice.type === 'success'
              ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#6EE7B7]'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Shareable Social Media Link & Controls Card */}
      <div className="bg-[#152639] border border-slate-700/60 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Gift className="w-5 h-5 text-[#10B981]" />
              <h2 className="text-base font-extrabold text-[#F8FAFC]">
                Ololaha Social Media — 30 Maalmood FitPlan Free (0 ilaa 500)
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Link-gan ku wadaag TikTok, Facebook, iyo Instagram. Qof walba hal lambar (0–500) ayuu xiran karaa.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleOpen}
              disabled={busyAction === 'toggle-open'}
              className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition whitespace-nowrap ${
                isOpen
                  ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#6EE7B7] hover:bg-[#10B981]/25'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
              }`}
            >
              {isOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{isOpen ? 'Foomku Waa Furan (Xir)' : 'Foomku Waa Xiran (Fur)'}</span>
            </button>
            <button
              type="button"
              onClick={fetchCampaignData}
              disabled={loading}
              className="min-h-[38px] px-3 py-2 rounded-xl bg-[#0F1E2E] border border-slate-700 hover:border-[#10B981] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Cusboonaysii</span>
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {/* TikTok Ads Dedicated Link (No Target/Goal field) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 p-3 rounded-xl bg-[#0F1E2E] border border-[#10B981]/35">
            <div className="flex-1 min-w-0 px-1">
              <div className="text-[11px] font-bold text-[#10B981]">
                Link-ga Gaarka ah ee TikTok Ads (Target-ka laga reebay)
              </div>
              <code className="block text-xs font-mono-tabular text-[#F8FAFC] truncate mt-0.5">
                {campaignTikTokUrl}
              </code>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyCampaignLink('tiktok')}
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] text-xs font-extrabold inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                {copiedLink === 'tiktok' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink === 'tiktok' ? 'Waa la Koobiyey!' : 'Koobiyee TikTok Link'}</span>
              </button>
              <a
                href="/tiktok"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Fur</span>
              </a>
            </div>
          </div>

          {/* General Campaign Link (/ololaha) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 p-3 rounded-xl bg-[#0F1E2E] border border-slate-800">
            <div className="flex-1 min-w-0 px-1">
              <div className="text-[11px] font-semibold text-slate-400">
                Link-ga Guud (Facebook / Instagram / WhatsApp)
              </div>
              <code className="block text-xs font-mono-tabular text-[#6EE7B7] truncate mt-0.5">
                {campaignPublicUrl}
              </code>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyCampaignLink('default')}
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#152639] border border-slate-700 hover:border-[#10B981] text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                {copiedLink === 'default' ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink === 'default' ? 'Waa la Koobiyey!' : 'Koobiyee Link-ga Guud'}</span>
              </button>
              <a
                href="/ololaha"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Fur</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-400">Dadka Is-Diiwaangeliyey</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#F8FAFC] mt-1">
            {stats.totalEntries}
            <span className="text-sm font-semibold text-slate-400"> / {totalSlots}</span>
          </div>
        </div>
        <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-400">Lambarada Banaan</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#F59E0B] mt-1">
            {stats.remainingSlots}
          </div>
        </div>
        <div className="bg-[#152639] border border-[#10B981]/30 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-400">Guuleystayaasha La Doortay</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#10B981] mt-1">
            {stats.winnersCount}
            <span className="text-sm font-semibold text-slate-400"> / {winnerSlots}</span>
          </div>
        </div>
        <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-400">Gobolka Ugu Badan</div>
          <div className="text-sm font-bold text-[#F8FAFC] mt-2 truncate">
            {topRegions[0] ? `${topRegions[0][0]} (${topRegions[0][1]})` : 'Weli ma jiro'}
          </div>
        </div>
      </div>

      {/* Fair Random Draw Controls */}
      <div className="bg-[#152639] border border-slate-700/60 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-[#F8FAFC]">
            Qori-Tuurka Cadaaladda ah (Dooro 30 Guuleyste)
          </h3>
          <p className="text-xs text-slate-400 max-w-2xl">
            Nidaamku si aan eex lahayn (random) ayuu uga xulanayaa 30 qof dadka is-diiwaangeliyey. Ka dib guuleyste
            kasta hal taabasho ayaad WhatsApp ugu diri kartaa hambalyada.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleRunDraw(false)}
            disabled={busyAction === 'draw' || stats.totalEntries === 0 || stats.winnersCount >= winnerSlots}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-45 text-[#0F1E2E] font-extrabold text-xs inline-flex items-center gap-2 transition whitespace-nowrap"
          >
            <Shuffle className="w-4 h-4" />
            <span>
              {stats.winnersCount === 0
                ? 'Qori-Tuur 30 Guuleyste'
                : stats.winnersCount < winnerSlots
                  ? `Buuxi ${winnerSlots - stats.winnersCount} Guuleyste Haray`
                  : '30 Guuleyste Waa Buuxaan'}
            </span>
          </button>

          {stats.winnersCount > 0 && !confirmResetDraw && (
            <button
              type="button"
              onClick={() => setConfirmResetDraw(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-amber-500/40 text-amber-300 hover:bg-amber-500/10 text-xs font-bold transition whitespace-nowrap"
            >
              Dib u Qori-Tuur
            </button>
          )}

          {confirmResetDraw && (
            <div className="flex items-center gap-1.5 bg-[#0F1E2E] border border-amber-500/40 rounded-xl p-1.5">
              <span className="text-[11px] text-amber-300 px-1.5 font-semibold">Ma hubtaa?</span>
              <button
                type="button"
                onClick={() => handleRunDraw(true)}
                disabled={busyAction === 'draw'}
                className="px-2.5 py-1 rounded-lg bg-amber-500 text-[#0F1E2E] text-[11px] font-extrabold"
              >
                Haa, Dib u Dooro
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetDraw(false)}
                className="px-2 py-1 rounded-lg text-slate-400 hover:text-white text-[11px] font-semibold"
              >
                Ka Noqo
              </button>
            </div>
          )}

          {whatsappApiConfigured && stats.winnersCount > 0 && (
            <button
              type="button"
              onClick={handleBatchNotifyWinners}
              disabled={busyAction === 'notify-all'}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Dir Dhammaan Guuleystayaasha (API)</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={entries.length === 0}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0F1E2E] border border-slate-700 hover:border-slate-500 disabled:opacity-45 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar + Entrants Table */}
      <div className="bg-[#152639] border border-slate-700/60 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0F1E2E] rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setFilterMode('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                filterMode === 'ALL' ? 'bg-[#152639] text-[#F8FAFC]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Dhammaan ({entries.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('WINNERS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                filterMode === 'WINNERS' ? 'bg-[#10B981]/20 text-[#6EE7B7]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Guuleystayaasha ({stats.winnersCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('NON_WINNERS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                filterMode === 'NON_WINNERS' ? 'bg-[#152639] text-[#F8FAFC]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Kuwa Kale ({Math.max(0, entries.length - stats.winnersCount)})
            </button>
          </div>

          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Raadi magac, gobol, WhatsApp ama #lambar..."
              className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] text-xs text-[#F8FAFC] outline-none"
            />
          </div>
        </div>

        {loading && entries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">Waa la soo dejinayaa liiska...</div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-sm font-bold text-slate-200">Weli cidna ma xareysan ololahan</div>
            <p className="text-xs text-slate-400">
              Koobiyee link-ga <span className="font-mono-tabular text-[#6EE7B7]">/ololaha</span> oo ku wadaag
              baraha bulshada si dadku u bilaabaan doorashada lambarada 0 ilaa 500.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {filteredEntries.map((item) => {
              const goalLine = item.goal === 'tiktok_general' ? '' : `Yoolka: ${item.goalLabel}\n`;
              const registeredWaMsg =
                `Salaam ${item.fullName}! Waxaad xareysatay ololaha 30 maalmood ee FitPlan Free ah.\n\n` +
                `Lambarkaaga: #${item.luckyNumber}\n` +
                `Gobolka: ${item.region}\n` +
                `${goalLine}\n` +
                `Haddii aad ka mid noqoto 30-ka qof ee guuleysta, fariin ayaan halkan kugu soo direynaa.`;
              const winnerWaMsg =
                `Hambalyo ${item.fullName}! 🎉\n\n` +
                `Lambarkaaga #${item.luckyNumber} wuxuu ka mid noqday 30-ka qof ee ku guuleystay ololaha 30 maalmood ee FitPlan Free ah!\n\n` +
                `Fadlan halkan noogu soo jawaab si aan kuugu diyaarino qorshahaaga 30-ka maalmood ee bilaashka ah.`;
              const consolationWaMsg =
                `Salaam ${item.fullName}! Waad ku mahadsan tahay ka qeybgalka ololaha 30 maalmood ee FitPlan (Lambarkaaga #${item.luckyNumber}).\n\n` +
                `Nasiib wanaag markan 30-ka qof ee Free-ga ah kuma soo bixin, laakiin waxaan kuu haynaa fursad gaar ah oo aad $5 keliya ku heli karto qorshahaaga 30-ka maalmood ee buuxa (Cunto + Jimicsi + La-socosho).\n\n` +
                `Ma rabtaa inaan kuu furno maanta?`;

              const registeredWaUrl = buildDirectWhatsAppUrl(item.whatsappDigits, registeredWaMsg);
              const waUrl = buildDirectWhatsAppUrl(
                item.whatsappDigits,
                item.isWinner ? winnerWaMsg : consolationWaMsg,
              );

              return (
                <div
                  key={item.id}
                  className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    item.isWinner ? 'bg-[#10B981]/[0.06]' : ''
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-14 h-12 rounded-xl flex items-center justify-center font-mono-tabular font-extrabold text-sm shrink-0 border ${
                        item.isWinner
                          ? 'bg-[#10B981]/20 border-[#10B981]/50 text-[#6EE7B7]'
                          : 'bg-[#0F1E2E] border-slate-700 text-slate-200'
                      }`}
                    >
                      #{item.luckyNumber}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span className="font-bold text-sm text-[#F8FAFC]">{item.fullName}</span>
                        {item.isWinner && (
                          <span className="text-xs font-extrabold text-[#10B981] inline-flex items-center gap-1">
                            <Award className="w-3.5 h-3.5" />
                            <span>Guuleyste 30 Free</span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                        <span>{item.region}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.goalLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-slate-300">+{item.whatsappDigits}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatShortDate(item.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!item.isWinner && registeredWaUrl && (
                      <a
                        href={registeredWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] text-xs font-extrabold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp: Fariinta Xareynta</span>
                      </a>
                    )}
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                          item.isWinner
                            ? 'bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E]'
                            : 'bg-[#0F1E2E] border border-slate-700 hover:border-[#10B981] text-slate-200'
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{item.isWinner ? 'Dir Hambalyo (WhatsApp)' : 'Dir Fariin ($5 Offer)'}</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleWinner(item)}
                      disabled={busyAction === `win_${item.id}`}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-semibold text-slate-300 transition whitespace-nowrap"
                    >
                      {item.isWinner ? 'Ka Saar Guusha' : 'Ka Dhig Guuleyste'}
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="inline-flex items-center gap-1 bg-red-500/10 border border-red-500/30 rounded-lg p-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(item.id)}
                          disabled={busyAction === `del_${item.id}`}
                          className="px-2 py-1 rounded bg-red-500 text-white text-[11px] font-bold"
                        >
                          Tirtir
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId('')}
                          className="px-2 py-1 text-[11px] text-slate-300"
                        >
                          Maya
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Tirtir ${item.fullName}`}
                        className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-700 hover:border-red-500/50 text-slate-400 hover:text-red-400 inline-flex items-center justify-center transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
