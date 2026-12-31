import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Headphones,
  Loader2,
  MessageCircle,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import type { AssistantSpecialistMetadata } from '../../server/assistant';

const SESSION_STORAGE_KEY = 'fitplan_live_chat_session_v1';

interface LiveChatMessage {
  id: string;
  senderRole: 'customer' | 'ai' | 'admin' | 'system';
  specialist?: string;
  body: string;
  createdAt?: string;
}

interface FitPlanLiveChatWidgetProps {
  /** Current surface label so the chat can show tailored quick prompts. */
  context: 'home' | 'onboarding' | 'book' | 'app';
  /** Optional saved customer pass code & reference id when logged in. */
  passCode?: string;
  orderReferenceId?: string;
  customerName?: string;
  /** Default UI language (Somali default). */
  language?: 'so' | 'en';
  /** Lift floating trigger above bottom tab bar when inside mobile Customer App. */
  bottomOffsetClass?: string;
}

const DEFAULT_SPECIALISTS: Array<{
  id: 'support' | 'sales' | 'nutrition' | 'fitness';
  labelSo: string;
  labelEn: string;
}> = [
  { id: 'support', labelSo: 'Taageero', labelEn: 'Support' },
  { id: 'sales', labelSo: 'Qiimaha', labelEn: 'Pricing' },
  { id: 'nutrition', labelSo: 'Nafaqo', labelEn: 'Nutrition' },
  { id: 'fitness', labelSo: 'Jimicsi', labelEn: 'Workout' },
];

function getOrCreateSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && existing.length >= 16) return existing;
    const randomPart =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    const next = `fpc_${randomPart}`;
    localStorage.setItem(SESSION_STORAGE_KEY, next);
    return next;
  } catch {
    return `fpc_mem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function FitPlanLiveChatWidget({
  context,
  passCode = '',
  orderReferenceId = '',
  customerName = '',
  language = 'so',
  bottomOffsetClass = 'bottom-4',
}: FitPlanLiveChatWidgetProps) {
  const so = language === 'so';
  const [open, setOpen] = useState(false);
  const [sessionId] = useState<string>(() => getOrCreateSessionId());
  const [specialist, setSpecialist] = useState<'support' | 'sales' | 'nutrition' | 'fitness'>(
    context === 'onboarding' ? 'support' : 'sales',
  );
  const [specialistsMeta, setSpecialistsMeta] = useState<AssistantSpecialistMetadata[]>([]);
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [handoffStatus, setHandoffStatus] = useState<
    'AI_ACTIVE' | 'HUMAN_REQUESTED' | 'HUMAN_HANDOFF' | 'RESOLVED'
  >('AI_ACTIVE');
  const [whatsappHandoffUrl, setWhatsappHandoffUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [hasLoadedStatus, setHasLoadedStatus] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Sync default specialist when switching between Home Page and Onboarding Questions
  useEffect(() => {
    if (messages.length === 0) {
      setSpecialist(context === 'onboarding' ? 'support' : 'sales');
    }
  }, [context, messages.length]);

  // Fetch public assistant metadata once when opened
  useEffect(() => {
    if (!open || hasLoadedStatus) return;
    let active = true;
    fetch('/api/assistant/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json?.success) return;
        setHasLoadedStatus(true);
        if (Array.isArray(json.specialists)) {
          setSpecialistsMeta(json.specialists as AssistantSpecialistMetadata[]);
        }
        if (typeof json.whatsappHandoffUrl === 'string' && json.whatsappHandoffUrl.startsWith('https://wa.me/')) {
          setWhatsappHandoffUrl((prev) => prev || json.whatsappHandoffUrl);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, hasLoadedStatus]);

  const fetchHistory = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingHistory(true);
      try {
        const res = await fetch(
          `/api/assistant/messages?sessionId=${encodeURIComponent(sessionId)}`,
        );
        if (!res.ok) return;
        const json = await res.json();
        if (!json?.success) return;
        if (json.handoffStatus) {
          setHandoffStatus(json.handoffStatus);
        }
        if (typeof json.whatsappHandoffUrl === 'string' && json.whatsappHandoffUrl.startsWith('https://wa.me/')) {
          setWhatsappHandoffUrl((prev) => prev || json.whatsappHandoffUrl);
        }
        if (Array.isArray(json.messages)) {
          setMessages(json.messages as LiveChatMessage[]);
        }
      } catch {
        // Keep UI calm on transient offline checks
      } finally {
        if (!silent) setLoadingHistory(false);
      }
    },
    [sessionId],
  );

  // Load persisted history whenever drawer opens
  useEffect(() => {
    if (!open) return;
    void fetchHistory(false);
    window.setTimeout(() => inputRef.current?.focus(), 120);
  }, [open, fetchHistory]);

  // Poll cleanly ONLY while open AND waiting for / talking to a human agent
  useEffect(() => {
    if (!open) return;
    if (handoffStatus !== 'HUMAN_REQUESTED' && handoffStatus !== 'HUMAN_HANDOFF') return;
    const id = window.setInterval(() => {
      void fetchHistory(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [open, handoffStatus, fetchHistory]);

  useEffect(() => {
    if (!open) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, open, sending]);

  const quickPrompts =
    context === 'onboarding'
      ? so
        ? [
            'Sideen u buuxiyaa su’aalahan?',
            'Cuntooyin aanan cunin ma ka saari karaa?',
            'Qiimaha xirmooyinka waa imisa?',
            'Sideen lacagta u bixiyaa?',
          ]
        : [
            'How do I fill these questions?',
            'Can I exclude foods I do not eat?',
            'What are the plan prices?',
            'How do I pay?',
          ]
      : so
        ? [
            'Sidee FitPlan u shaqeeyaa?',
            'Qiimaha ($5, $10, $15) kala sharax',
            'Cuntooyin Soomaali ah ma ku jiraan?',
            'Sideen ku bilaabaa hadda?',
          ]
        : [
            'How does FitPlan work?',
            'Explain the $5, $10, $15 plans',
            'Does it include Somali foods?',
            'How do I get started?',
          ];

  const sendMessage = async (rawText?: string) => {
    const text = String(rawText ?? input).trim();
    if (!text || sending) return;
    setErrorMsg('');
    setInput('');

    const optimisticId = `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg: LiveChatMessage = {
      id: optimisticId,
      senderRole: 'customer',
      specialist,
      body: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);
    setSending(true);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          message: text,
          language,
          specialist,
          passCode: passCode || undefined,
          orderReferenceId: orderReferenceId || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (
        typeof json?.whatsappHandoffUrl === 'string' &&
        json.whatsappHandoffUrl.startsWith('https://wa.me/')
      ) {
        setWhatsappHandoffUrl(json.whatsappHandoffUrl);
      }
      if (!res.ok || !json?.success) {
        if (json?.handoffSuggested) {
          setHandoffStatus('HUMAN_REQUESTED');
        }
        setErrorMsg(
          json?.message ||
            (so
              ? 'Fariinta lama diri karin hadda. Fadlan mar kale isku day.'
              : 'Could not send message right now. Please try again.'),
        );
        return;
      }

      if (json.handoffStatus) {
        setHandoffStatus(json.handoffStatus);
      }

      if (json.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `srv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            senderRole: json.handoffActive ? 'system' : 'ai',
            specialist: json.specialist || specialist,
            body: String(json.reply),
            createdAt: new Date().toISOString(),
          },
        ]);
      }
    } catch {
      setErrorMsg(
        so
          ? 'Xiriirka internet-ka ayaa go’an. Hubi internet-kaaga oo mar kale isku day.'
          : 'Network error. Please check your connection and try again.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleRequestHuman = async () => {
    if (handoffBusy) return;
    setHandoffBusy(true);
    setErrorMsg('');
    try {
      const lastCustomerMsg = [...messages].reverse().find((m) => m.senderRole === 'customer');
      const reason =
        lastCustomerMsg?.body.slice(0, 300) ||
        (context === 'onboarding'
          ? 'Macmiilku wuxuu u baahan yahay caawimaad su’aalaha onboarding-ka.'
          : 'Macmiilku wuxuu codsaday inuu si toos ah ula hadlo kooxda FitPlan.');

      const res = await fetch('/api/assistant/handoff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          language,
          reason,
          customerName: customerName || undefined,
          passCode: passCode || undefined,
          orderReferenceId: orderReferenceId || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setErrorMsg(
          json?.message ||
            (so
              ? 'Codsiga kooxda taageerada lama diri karin hadda.'
              : 'Could not reach support team right now.'),
        );
        return;
      }
      setHandoffStatus('HUMAN_REQUESTED');
      const waUrl =
        typeof json?.whatsappHandoffUrl === 'string' && json.whatsappHandoffUrl.startsWith('https://wa.me/')
          ? json.whatsappHandoffUrl
          : '';
      if (waUrl) {
        setWhatsappHandoffUrl(waUrl);
      }
      const waForwarded = Boolean(json?.whatsappForwarded);
      setMessages((prev) => [
        ...prev,
        {
          id: `handoff_${Date.now()}`,
          senderRole: 'system',
          body: so
            ? waUrl
              ? waForwarded
                ? 'Codsigaaga waa loo gudbiyey kooxda FitPlan iyo WhatsApp-kooda. Kan hoose si toos ah ugala xariir WhatsApp-ka.'
                : 'Codsigaaga waa la diiwaangeliyey. Fadlan link-ga WhatsApp-ka ee hoose riix — kan kala xariir kooxda FitPlan.'
              : 'Codsigaaga waa loo gudbiyey kooxda FitPlan. Halkan ayay si toos ah kaaga soo jawaabi doonaan.'
            : waUrl
              ? 'Your request has been saved. Please tap the WhatsApp link below to contact the FitPlan team directly.'
              : 'Your request has been sent to the FitPlan team. They will reply directly here.',
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch {
      setErrorMsg(
        so ? 'Cilad xiriir ayaa dhacday. Mar kale isku day.' : 'Connection error. Try again.',
      );
    } finally {
      setHandoffBusy(false);
    }
  };

  const specialistOptions =
    specialistsMeta.length > 0
      ? specialistsMeta.map((s) => ({
          id: s.id,
          label: so ? s.titleSo.replace(/^Khabiirka\s+/i, '') : s.titleEn.replace(/\s+Specialist$/i, ''),
        }))
      : DEFAULT_SPECIALISTS.map((s) => ({ id: s.id, label: so ? s.labelSo : s.labelEn }));

  return (
    <>
      {/* Floating Live Chat Trigger */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={so ? 'Fur Live Chat' : 'Open Live Chat'}
          data-testid="fitplan-live-chat-trigger"
          className={`fixed right-4 ${bottomOffsetClass} z-50 min-h-[48px] px-4 py-2.5 rounded-full bg-[#123D2B] hover:bg-[#0D2E20] text-white border border-[#E8B86D]/60 shadow-[0_8px_24px_rgba(18,61,43,0.32)] flex items-center gap-2 transition active:scale-[0.97]`}
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#16A36A]" />
          </span>
          <MessageCircle className="w-4 h-4 text-[#E8B86D] shrink-0" />
          <span className="text-xs font-extrabold whitespace-nowrap">
            {so ? 'Live Chat' : 'Live Chat'}
          </span>
        </button>
      )}

      {/* Compact Mobile-First Live Chat Panel */}
      {open && (
        <div
          role="dialog"
          aria-label={so ? 'FitPlan Live Chat' : 'FitPlan Live Chat'}
          className="fixed inset-0 sm:inset-auto sm:right-4 sm:bottom-4 z-50 flex flex-col w-full h-[100dvh] sm:w-[390px] sm:h-[580px] sm:max-h-[calc(100dvh-2rem)] bg-[#F8FAF8] sm:rounded-3xl sm:border sm:border-[#D4DFD8] shadow-[0_20px_50px_rgba(18,61,43,0.35)] overflow-hidden"
        >
          {/* Header */}
          <div className="shrink-0 bg-[#123D2B] text-white px-4 py-3.5 flex items-center justify-between gap-3 border-b border-[#1E563E]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#16A36A] text-white flex items-center justify-center shrink-0">
                <Headphones className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold leading-tight truncate">
                  FitPlan Live Chat
                </div>
                <div className="text-[11px] text-[#DCE8E1] truncate flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] inline-block shrink-0" />
                  <span>
                    {handoffStatus === 'HUMAN_HANDOFF'
                      ? so
                        ? 'Kooxda FitPlan ayaa kula hadlaysa'
                        : 'Connected to FitPlan Support'
                      : handoffStatus === 'HUMAN_REQUESTED'
                        ? so
                          ? 'Waxaa loo gudbiyey kooxda'
                          : 'Waiting for support team'
                        : context === 'onboarding'
                          ? so
                            ? 'Caawimaadda Su’aalaha'
                            : 'Onboarding Help'
                          : so
                            ? 'Jawaab degdeg ah · 24/7'
                            : 'Instant Help · 24/7'}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={so ? 'Xir Live Chat' : 'Close Live Chat'}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Specialist Selector Strip */}
          <div className="shrink-0 bg-white border-b border-[#E4EAE6] px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {specialistOptions.map((opt) => {
              const active = specialist === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSpecialist(opt.id as typeof specialist)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition shrink-0 ${
                    active
                      ? 'bg-[#123D2B] text-white'
                      : 'bg-[#F5F4EF] text-[#5C6B63] hover:text-[#123D2B]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3">
            {/* Welcome Card */}
            <div className="rounded-2xl bg-white border border-[#E4EAE6] p-3.5 text-xs text-[#202A25] leading-relaxed shadow-[0_1px_4px_rgba(18,61,43,0.04)]">
              <div className="font-extrabold text-[#123D2B] mb-1">
                {so ? 'Ku soo dhowow FitPlan Somalia!' : 'Welcome to FitPlan Somalia!'}
              </div>
              <p className="text-[#5C6B63]">
                {context === 'onboarding'
                  ? so
                    ? 'Haddii su’aalo ama cuntooyin ku wareeriyaan, halkan iigu soo qor — waxaan kaa caawinayaa inaad si sax ah u buuxiso qorshahaaga.'
                    : 'Have a question while completing onboarding? Ask here and we will guide you.'
                  : so
                    ? 'Wax walba oo ku saabsan xirmooyinka ($5 · $10 · $15), cuntooyinka Soomaalida, jimicsiga, ama lacag-bixinta naga weydii.'
                    : 'Ask anything about plans ($5 · $10 · $15), Somali meals, workouts, or payments.'}
              </p>
            </div>

            {loadingHistory && messages.length === 0 && (
              <div className="flex items-center justify-center py-4 text-xs text-[#5C6B63] gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#16A36A]" />
                <span>{so ? 'Wada-hadalka waa la soo dejinayaa...' : 'Loading chat...'}</span>
              </div>
            )}

            {/* Quick Question Suggestions (when conversation is fresh) */}
            {messages.length === 0 && !loadingHistory && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="px-3 py-1.5 rounded-xl bg-[#EFFAF4] hover:bg-[#DCF5E7] border border-[#BCE6D1] text-[#123D2B] text-[11px] font-bold text-left transition"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {/* Message Bubbles */}
            {messages.map((m) => {
              const isCustomer = m.senderRole === 'customer';
              const isAdmin = m.senderRole === 'admin';
              const isSystem = m.senderRole === 'system';

              if (isSystem) {
                return (
                  <div
                    key={m.id}
                    className="mx-auto max-w-[92%] rounded-xl bg-[#FDF8EE] border border-[#EFE0BC] px-3 py-2 text-[11px] font-semibold text-[#7C5315] text-center leading-snug"
                  >
                    {m.body}
                  </div>
                );
              }

              return (
                <div
                  key={m.id}
                  className={`flex ${isCustomer ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                      isCustomer
                        ? 'bg-[#123D2B] text-white rounded-br-sm'
                        : isAdmin
                          ? 'bg-[#EFFAF4] border border-[#16A36A] text-[#123D2B] rounded-bl-sm'
                          : 'bg-white border border-[#E4EAE6] text-[#202A25] rounded-bl-sm shadow-[0_1px_4px_rgba(18,61,43,0.04)]'
                    }`}
                  >
                    {isAdmin && (
                      <div className="text-[10px] font-extrabold text-[#16A36A] uppercase tracking-wider mb-1">
                        {so ? 'Kooxda FitPlan' : 'FitPlan Team'}
                      </div>
                    )}
                    {m.body}
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm bg-white border border-[#E4EAE6] px-3.5 py-2.5 text-xs text-[#5C6B63] inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#16A36A]" />
                  <span>{so ? 'Waxaa la qorayaa jawaab...' : 'Typing reply...'}</span>
                </div>
              </div>
            )}

            {/* Direct clickable WhatsApp card inside chat stream when human support is requested */}
            {(handoffStatus === 'HUMAN_REQUESTED' || handoffStatus === 'HUMAN_HANDOFF') &&
              whatsappHandoffUrl && (
                <div className="mx-auto w-full rounded-2xl bg-[#EFFAF4] border border-[#16A36A] p-3.5 text-center space-y-2 shadow-[0_2px_10px_rgba(22,163,106,0.12)]">
                  <div className="text-[11px] font-extrabold text-[#123D2B] leading-snug">
                    {so
                      ? 'Kooxda FitPlan toos ugala xariir WhatsApp-kan:'
                      : 'Contact the FitPlan team directly on WhatsApp:'}
                  </div>
                  <a
                    href={whatsappHandoffUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16A36A] hover:bg-[#0E7B4F] text-white px-4 py-2.5 text-xs font-extrabold transition-colors shadow-[0_2px_8px_rgba(22,163,106,0.28)]"
                  >
                    <span>{so ? 'Kan Kala Xariir WhatsApp →' : 'Contact on WhatsApp →'}</span>
                  </a>
                </div>
              )}

            {errorMsg && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2.5 text-[11px] font-semibold text-[#991B1B] space-y-2">
                <div>{errorMsg}</div>
                <div className="flex flex-wrap gap-2">
                  {handoffStatus === 'AI_ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => void handleRequestHuman()}
                      disabled={handoffBusy}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#123D2B] text-white px-2.5 py-1.5 text-[10px] font-extrabold hover:bg-[#0E7B4F] transition-colors disabled:opacity-60"
                    >
                      <UserCheck className="w-3 h-3" />
                      <span>{so ? 'La hadal kooxda' : 'Talk to team'}</span>
                    </button>
                  )}
                  {whatsappHandoffUrl && (
                    <a
                      href={whatsappHandoffUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#16A36A] text-white px-2.5 py-1.5 text-[10px] font-extrabold hover:bg-[#0E7B4F] transition-colors"
                    >
                      <span>{so ? 'Kan Kala Xariir WhatsApp →' : 'Open WhatsApp →'}</span>
                    </a>
                  )}
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Human Support Escalation Strip */}
          {handoffStatus === 'AI_ACTIVE' && (
            <div className="shrink-0 px-3.5 py-1.5 bg-[#F5F4EF] border-t border-[#E4EAE6] flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-[#5C6B63] truncate">
                {so ? 'Ma u baahan tahay qof toos ah?' : 'Need a real person?'}
              </span>
              <button
                type="button"
                onClick={() => void handleRequestHuman()}
                disabled={handoffBusy}
                className="text-[11px] font-extrabold text-[#123D2B] hover:text-[#16A36A] inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#16A36A]" />
                <span>
                  {handoffBusy
                    ? so
                      ? 'Diraya...'
                      : 'Sending...'
                    : so
                      ? 'La hadal kooxda'
                      : 'Talk to team'}
                </span>
              </button>
            </div>
          )}

          {/* Direct WhatsApp Handoff Action */}
          {(handoffStatus === 'HUMAN_REQUESTED' || handoffStatus === 'HUMAN_HANDOFF') &&
            whatsappHandoffUrl && (
              <div className="shrink-0 px-3 py-2 bg-[#EFFAF4] border-t border-[#BDE8D2] flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-[#0E5E3C] leading-tight">
                  {so ? 'Kan kala xariir:' : 'Contact us here:'}
                </span>
                <a
                  href={whatsappHandoffUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] hover:bg-[#0E7B4F] text-white px-3 py-1.5 text-[11px] font-extrabold transition-colors whitespace-nowrap shrink-0 shadow-[0_2px_8px_rgba(22,163,106,0.28)]"
                >
                  <span>{so ? 'WhatsApp-ka FitPlan →' : 'FitPlan WhatsApp →'}</span>
                </a>
              </div>
            )}

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="shrink-0 p-2.5 bg-white border-t border-[#E4EAE6] flex items-center gap-2 pb-[max(0.625rem,env(safe-area-inset-bottom))]"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={so ? 'Qor su’aashaada halkan...' : 'Type your message...'}
              maxLength={1000}
              className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#F8FAF8] border border-[#D4DFD8] focus:border-[#16A36A] focus:outline-none text-xs text-[#202A25]"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              aria-label={so ? 'Dir fariinta' : 'Send message'}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-[#16A36A] hover:bg-[#128A59] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
