import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Clock,
  Copy,
  CreditCard,
  Download,
  Eye,
  Gift,
  Link2,
  LogOut,
  Mail,
  MessageCircle,
  Monitor,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AdminSubscriberMonitor } from './AdminSubscriberMonitor';
import { AdminCampaignManager } from './AdminCampaignManager';

interface PaymentOrder {
  id: string;
  reference_id: string;
  plan_id: string;
  amount_usd: number;
  payment_method: 'manual' | 'evc_api' | string;
  customer_name: string;
  customer_email?: string;
  sender_phone: string;
  receiver_number: string;
  customer_note: string;
  goal: string;
  external_tx_id: string;
  status: 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED' | 'REFUNDED' | 'REVERSED';
  rejection_reason: string;
  verified_by: string;
  gateway_state?: string | null;
  reconciled_at?: string | null;
  webhook_event_id?: string | null;
  issuer_transaction_id?: string | null;
  created_at: string;
  updated_at: string;
  pass_code?: string;
  pass_started_at?: string;
  pass_expires_at?: string;
  pass_total_days?: number;
  pass_remaining_days?: number;
  pass_recalibrations_used?: number;
  pass_max_recalibrations?: number;
}

interface AdminStats {
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  refundedCount?: number;
  reversedCount?: number;
  totalRevenueUsd: number;
  refundedRevenueUsd?: number;
  netRevenueUsd?: number;
  manualRevenueUsd: number;
  evcApiRevenueUsd: number;
  totalVisitors?: number;
}

interface WaafiWebhookEventRow {
  id: string;
  event_id: string;
  gateway_env: string | null;
  reference_id: string | null;
  event_type: string | null;
  processing_status: string;
  received_at: string;
  processed_at: string | null;
}

interface AnalyticsSummary {
  totalVisitors: number;
  completedQuestionsCount: number;
  droppedOffCount: number;
  reachedPaymentCount: number;
  paymentSubmittedCount: number;
  paidApprovedCount: number;
  pendingPaymentCount: number;
  rejectedPaymentCount: number;
  mobileVisitorsCount: number;
  desktopVisitorsCount: number;
  demoViewersCount?: number;
  completionRatePct: number;
  paidConversionPct: number;
  avgHighestStep: number;
}

interface FunnelStepMetric {
  step: number;
  label: string;
  reachedCount: number;
  stoppedHereCount: number;
  reachPct: number;
}

interface VisitorSessionRow {
  session_id: string;
  highest_step: number;
  current_step: number;
  total_steps: number;
  last_step_label: string;
  completed_questions: boolean;
  reached_payment: boolean;
  payment_submitted: boolean;
  payment_status: 'APPROVED' | 'PENDING_VERIFICATION' | 'REJECTED' | 'NONE' | string;
  order_reference_id: string;
  amount_usd: number | null;
  payment_method: string;
  sender_phone: string;
  goal: string;
  plan_id: string;
  customer_name: string;
  device_type: string;
  demo_viewed?: boolean;
  demo_viewed_at?: string;
  started_at: string;
  last_active_at: string;
}

interface AiConversationRow {
  id: string;
  channel: string;
  pass_code?: string;
  language?: string;
  handoff_status: 'AI_ACTIVE' | 'HUMAN_REQUESTED' | 'HUMAN_HANDOFF' | 'RESOLVED' | string;
  active_specialist?: string;
  message_count?: number;
  last_message_at?: string;
  created_at?: string;
}

interface AiMessageRow {
  id: string;
  direction: 'inbound' | 'outbound' | string;
  sender_role: 'user' | 'assistant' | 'admin' | string;
  specialist?: string;
  body: string;
  created_at: string;
}

interface AdminSettings {
  receiverNumber: string;
  edahabNumber: string;
  edahabUssdTemplate?: string;
  premierWalletNumber: string;
  premierWalletQrImage?: string;
  premierWalletQrPayload?: string;
  premierWalletQrPreview?: string;
  premierWalletQrConfigured?: boolean;
  merchantName: string;
  supportPhone?: string;
  supportWhatsappNumber?: string;
  supportWhatsappConfigured?: boolean;
  supportHours?: string;
  evcApiConfigured: boolean;
  waafipayEnv?: 'sandbox' | 'production' | null;
  waafipayConfigured?: boolean;
  waafipaySchemaReady?: boolean;
  waafipayTestOnly?: boolean;
  waafipayTestReady?: boolean;
  envAdminControlled: boolean;
}

interface AdminWaafiTestResult {
  referenceId: string;
  status: string;
  gatewayState: string;
  transactionId: string;
  amountUsd: number;
  planId: string;
  passCode: string | null;
  duplicate?: boolean;
  message: string;
}

interface WaafiMigrationStatusPayload {
  dialect: 'mysql' | 'sqlite';
  databaseType: 'MySQL' | 'SQLite';
  databaseTarget: string;
  productionWarning: string;
  mysqlEligible: boolean;
  existingRequiredColumns: string[];
  missingRequiredColumns: string[];
  webhookTableExists: boolean;
  existingOrderIndexes: string[];
  existingWebhookIndexes: string[];
  duplicateIdempotencyHashesDetected: number;
  duplicateEmptyIdempotencyRowsDetected?: number;
  duplicateWebhookEventIdsDetected: number;
  partiallyMigrated: boolean;
  schemaReady: boolean;
  readinessStatus:
    | 'ALREADY_MIGRATED'
    | 'READY_TO_MIGRATE'
    | 'PARTIAL_MIGRATION_READY'
    | 'BLOCKED_DUPLICATES'
    | 'UNSUPPORTED_DIALECT';
  plannedStatementsCount: number;
  plannedStatements?: string[];
  planHash?: string;
  canApply?: boolean;
  dryRun?: boolean;
  applied?: boolean;
  alreadyMigrated?: boolean;
  addedColumns?: string[];
  skippedColumns?: string[];
  createdWebhookEventsTable?: boolean;
  createdIndexes?: string[];
  skippedIndexes?: string[];
  executedStatements?: string[];
  dryRunExpiresAt?: string | null;
  notes: string[];
  confirmationPhraseRequired: string;
  inspectedAt: string;
  message?: string;
}

interface AuthStatus {
  configured: boolean;
  envControlled: boolean;
  authenticated: boolean;
}

interface AdminPanelProps {
  token: string;
  onTokenChange: (token: string) => void;
  onBackToApp: () => void;
}

interface ReferralPartnerMetric {
  code: string;
  name: string;
  phone: string;
  commissionPct: number;
  notes: string;
  registered: boolean;
  visitsCount: number;
  completedQuestionsCount: number;
  pendingOrdersCount: number;
  paidOrdersCount: number;
  revenueUsd: number;
  commissionUsd: number;
  createdAt: string;
}

interface ReferralsSummary {
  totalPartners: number;
  totalReferralVisits: number;
  totalReferralPaid: number;
  totalReferralRevenueUsd: number;
}

type AdminSection = 'orders' | 'analytics' | 'referrals' | 'campaign' | 'customers' | 'monitor' | 'live_chat' | 'support' | 'settings';
type StatusFilter = 'ALL' | 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED' | 'REFUNDED' | 'REVERSED';
type MethodFilter = 'ALL' | 'manual' | 'evc_api';
type VisitorFilter = 'ALL' | 'COMPLETED' | 'DROPPED' | 'DEMO_VIEWED' | 'PAID' | 'SUBMITTED_UNPAID';

const PLAN_LABELS: Record<string, string> = {
  '1m': '1 Bil',
  '3m': '3 Bilood',
  '6m': '6 Bilood',
};

const GOAL_LABELS: Record<string, string> = {
  loss: 'Miisaan Dhimis',
  lean: 'Jir Fudud',
  fitness: 'Fayoqab & Firfircooni',
  football: 'Kubadda Cagta',
  gain: 'Murqo Kordhin',
};

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function AdminPanel({ token, onTokenChange: setToken, onBackToApp }: AdminPanelProps) {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string>('');
  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState<string>('');
  const [authSubmitting, setAuthSubmitting] = useState<boolean>(false);

  const [section, setSection] = useState<AdminSection>('orders');
  const [monitorRefreshTick, setMonitorRefreshTick] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [methodFilter, setMethodFilter] = useState<MethodFilter>('ALL');
  const [activeCustomerFilter, setActiveCustomerFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'WITH_EMAIL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [stats, setStats] = useState<AdminStats>({
    pendingCount: 0,
    approvedCount: 0,
    rejectedCount: 0,
    totalRevenueUsd: 0,
    manualRevenueUsd: 0,
    evcApiRevenueUsd: 0,
  });
  const [settings, setSettings] = useState<AdminSettings>({
    receiverNumber: '0615000101',
    edahabNumber: '0650000101',
    edahabUssdTemplate: '*113*{MERCHANT}*{AMOUNT}#',
    premierWalletNumber: '0630000101',
    premierWalletQrImage: '',
    premierWalletQrPayload: '',
    premierWalletQrConfigured: false,
    merchantName: 'FitPlan Somalia',
    supportPhone: '0615000101',
    supportWhatsappNumber: '',
    supportWhatsappConfigured: false,
    supportHours: 'Sabti – Khamiis · 08:00 AM – 09:00 PM',
    evcApiConfigured: false,
    envAdminControlled: false,
  });

  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [actionBusyRef, setActionBusyRef] = useState<string>('');
  const [rejectingRef, setRejectingRef] = useState<string>('');
  const [refundingRef, setRefundingRef] = useState<string>('');
  const [refundMode, setRefundMode] = useState<'refund' | 'reversal'>('refund');
  const [refundReasonInput, setRefundReasonInput] = useState<string>('');
  const [refundExecuteGateway, setRefundExecuteGateway] = useState<boolean>(false);
  const [webhookEvents, setWebhookEvents] = useState<WaafiWebhookEventRow[]>([]);
  const [webhookLoading, setWebhookLoading] = useState<boolean>(false);
  const [reconcileBatchBusy, setReconcileBatchBusy] = useState<boolean>(false);
  const [rejectReasonInput, setRejectReasonInput] = useState<string>('');
  const [deletingRef, setDeletingRef] = useState<string>('');
  const [panelNotice, setPanelNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [receiverNumberDraft, setReceiverNumberDraft] = useState<string>('');
  const [edahabNumberDraft, setEdahabNumberDraft] = useState<string>('');
  const [edahabUssdDraft, setEdahabUssdDraft] = useState<string>('*113*{MERCHANT}*{AMOUNT}#');
  const [premierNumberDraft, setPremierNumberDraft] = useState<string>('');
  const [premierQrImageDraft, setPremierQrImageDraft] = useState<string>('');
  const [premierQrPayloadDraft, setPremierQrPayloadDraft] = useState<string>('');
  const [premierQrUploadError, setPremierQrUploadError] = useState<string>('');
  const [merchantNameDraft, setMerchantNameDraft] = useState<string>('');
  const [supportPhoneDraft, setSupportPhoneDraft] = useState<string>('');
  const [supportWhatsappDraft, setSupportWhatsappDraft] = useState<string>('');
  const [supportHoursDraft, setSupportHoursDraft] = useState<string>('');
  const [savingSettings, setSavingSettings] = useState<boolean>(false);

  const [serviceRequests, setServiceRequests] = useState<Array<Record<string, any>>>([]);
  const [supportFilter, setSupportFilter] = useState<'ALL' | 'NEW' | 'IN_PROGRESS' | 'RESOLVED'>('ALL');
  const [supportLoading, setSupportLoading] = useState<boolean>(false);
  const [editingRequestId, setEditingRequestId] = useState<string>('');
  const [reqStatusDraft, setReqStatusDraft] = useState<'NEW' | 'IN_PROGRESS' | 'RESOLVED'>('IN_PROGRESS');
  const [reqAdminDraft, setReqAdminDraft] = useState<string>('');
  const [reqInternalNotesDraft, setReqInternalNotesDraft] = useState<string>('');
  const [reqResolutionNotesDraft, setReqResolutionNotesDraft] = useState<string>('');

  const [customer360Data, setCustomer360Data] = useState<Record<string, any> | null>(null);
  const [customer360Loading, setCustomer360Loading] = useState<boolean>(false);

  const [currentPassDraft, setCurrentPassDraft] = useState<string>('');
  const [newPassDraft, setNewPassDraft] = useState<string>('');
  const [savingPass, setSavingPass] = useState<boolean>(false);
  const [backupBusy, setBackupBusy] = useState<boolean>(false);
  const [waafiTestName, setWaafiTestName] = useState<string>('FitPlan Admin Test');
  const [waafiTestDob, setWaafiTestDob] = useState<string>('1990-01-01');
  const [waafiTestBusy, setWaafiTestBusy] = useState<boolean>(false);
  const [waafiTestError, setWaafiTestError] = useState<string>('');
  const [waafiTestResult, setWaafiTestResult] = useState<AdminWaafiTestResult | null>(null);

  const [migrationStatus, setMigrationStatus] = useState<WaafiMigrationStatusPayload | null>(null);
  const [migrationDryRun, setMigrationDryRun] = useState<WaafiMigrationStatusPayload | null>(null);
  const [migrationApplyResult, setMigrationApplyResult] = useState<WaafiMigrationStatusPayload | null>(null);
  const [migrationLoading, setMigrationLoading] = useState<boolean>(false);
  const [migrationDryRunBusy, setMigrationDryRunBusy] = useState<boolean>(false);
  const [migrationApplyBusy, setMigrationApplyBusy] = useState<boolean>(false);
  const [migrationError, setMigrationError] = useState<string>('');
  const [migrationConfirmBackup, setMigrationConfirmBackup] = useState<boolean>(false);
  const [migrationConfirmPhrase, setMigrationConfirmPhrase] = useState<string>('');

  const [visitorFilter, setVisitorFilter] = useState<VisitorFilter>('ALL');
  const [visitorSearch, setVisitorSearch] = useState<string>('');
  const [analyticsLoading, setAnalyticsLoading] = useState<boolean>(false);
  const [analyticsSummary, setAnalyticsSummary] = useState<AnalyticsSummary>({
    totalVisitors: 0,
    completedQuestionsCount: 0,
    droppedOffCount: 0,
    reachedPaymentCount: 0,
    paymentSubmittedCount: 0,
    paidApprovedCount: 0,
    pendingPaymentCount: 0,
    rejectedPaymentCount: 0,
    mobileVisitorsCount: 0,
    desktopVisitorsCount: 0,
    demoViewersCount: 0,
    completionRatePct: 0,
    paidConversionPct: 0,
    avgHighestStep: 0,
  });
  const [funnelSteps, setFunnelSteps] = useState<FunnelStepMetric[]>([]);
  const [visitors, setVisitors] = useState<VisitorSessionRow[]>([]);

  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatConversations, setChatConversations] = useState<AiConversationRow[]>([]);
  const [chatStatusFilter, setChatStatusFilter] = useState<'ALL' | 'AI_ACTIVE' | 'HUMAN_REQUESTED' | 'HUMAN_HANDOFF' | 'RESOLVED'>('ALL');
  const [chatChannelFilter, setChatChannelFilter] = useState<'ALL' | 'web' | 'whatsapp'>('ALL');
  const [selectedChatId, setSelectedChatId] = useState<string>('');
  const [chatMessagesLoading, setChatMessagesLoading] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<AiMessageRow[]>([]);
  const [chatReplyDraft, setChatReplyDraft] = useState<string>('');
  const [chatReplyBusy, setChatReplyBusy] = useState<boolean>(false);

  const [referralsLoading, setReferralsLoading] = useState<boolean>(false);
  const [referralsSummary, setReferralsSummary] = useState<ReferralsSummary>({
    totalPartners: 0,
    totalReferralVisits: 0,
    totalReferralPaid: 0,
    totalReferralRevenueUsd: 0,
  });
  const [referralPartners, setReferralPartners] = useState<ReferralPartnerMetric[]>([]);
  const [refNameDraft, setRefNameDraft] = useState<string>('');
  const [refCodeDraft, setRefCodeDraft] = useState<string>('');
  const [refPhoneDraft, setRefPhoneDraft] = useState<string>('');
  const [refCommissionDraft, setRefCommissionDraft] = useState<string>('20');
  const [savingReferral, setSavingReferral] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string>('');

  const fetchAuthStatus = useCallback(async (bearer?: string) => {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/auth-status', {
        headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
      });
      const data = await res.json();
      setAuthStatus(data);
    } catch {
      setAuthError('Xiriirka server-ka ayaan shaqayn.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAuthStatus(token);
  }, [fetchAuthStatus, token]);

  const fetchOverview = useCallback(
    async (authToken: string) => {
      if (!authToken) return;
      setDataLoading(true);
      try {
        const params = new URLSearchParams();
        if (section === 'customers') {
          params.set('status', 'APPROVED');
        } else if (statusFilter !== 'ALL') {
          params.set('status', statusFilter);
        }
        if (methodFilter !== 'ALL') {
          params.set('method', methodFilter);
        }
        if (searchQuery.trim()) {
          params.set('q', searchQuery.trim());
        }

        const res = await fetch(`/api/admin/overview?${params.toString()}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.status === 401) {
          setToken('');
          setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
          return;
        }
        const data = await res.json();
        if (data.success) {
          setOrders(Array.isArray(data.orders) ? data.orders : []);
          if (data.stats) setStats(data.stats);
          if (data.settings) {
            setSettings(data.settings);
            setReceiverNumberDraft((prev) => prev || data.settings.receiverNumber);
            setEdahabNumberDraft((prev) => prev || data.settings.edahabNumber);
            setEdahabUssdDraft((prev) => prev || data.settings.edahabUssdTemplate || '*113*{MERCHANT}*{AMOUNT}#');
            setPremierNumberDraft((prev) => prev || data.settings.premierWalletNumber);
            setPremierQrImageDraft(data.settings.premierWalletQrImage || '');
            setPremierQrPayloadDraft(data.settings.premierWalletQrPayload || '');
            setMerchantNameDraft((prev) => prev || data.settings.merchantName);
            setSupportPhoneDraft((prev) => prev || data.settings.supportPhone || data.settings.receiverNumber);
            setSupportWhatsappDraft(data.settings.supportWhatsappNumber || '');
            setSupportHoursDraft((prev) => prev || data.settings.supportHours || 'Sabti – Khamiis · 08:00 AM – 09:00 PM');
          }
        }
      } catch {
        setPanelNotice({ type: 'error', text: 'Soo dejinta xogta dalabaadka way fashilantay.' });
      } finally {
        setDataLoading(false);
      }
    },
    [section, statusFilter, methodFilter, searchQuery]
  );

  const fetchAnalytics = useCallback(
    async (authToken: string) => {
      if (!authToken) return;
      setAnalyticsLoading(true);
      try {
        const params = new URLSearchParams();
        if (visitorFilter !== 'ALL') params.set('filter', visitorFilter);
        if (visitorSearch.trim()) params.set('q', visitorSearch.trim());
        const res = await fetch(`/api/admin/analytics?${params.toString()}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.status === 401) {
          setToken('');
          setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
          return;
        }
        const data = await res.json();
        if (data.success) {
          if (data.summary) setAnalyticsSummary(data.summary);
          setFunnelSteps(Array.isArray(data.funnelSteps) ? data.funnelSteps : []);
          setVisitors(Array.isArray(data.visitors) ? data.visitors : []);
        }
      } catch {
        setPanelNotice({ type: 'error', text: 'Soo dejinta tirakoobka booqdaha way fashilantay.' });
      } finally {
        setAnalyticsLoading(false);
      }
    },
    [visitorFilter, visitorSearch, setToken]
  );

  const fetchReferrals = useCallback(
    async (authToken: string) => {
      if (!authToken) return;
      setReferralsLoading(true);
      try {
        const res = await fetch('/api/admin/referrals', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.status === 401) {
          setToken('');
          setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
          return;
        }
        const data = await res.json();
        if (data.success) {
          if (data.summary) setReferralsSummary(data.summary);
          setReferralPartners(Array.isArray(data.partners) ? data.partners : []);
        }
      } catch {
        setPanelNotice({ type: 'error', text: 'Soo dejinta xogta linkiyada xayeysiinta way fashilantay.' });
      } finally {
        setReferralsLoading(false);
      }
    },
    [setToken]
  );

  useEffect(() => {
    if (token) {
      fetchOverview(token);
    }
  }, [token, fetchOverview]);

  const fetchServiceRequests = useCallback(
    async (authToken: string) => {
      if (!authToken) return;
      setSupportLoading(true);
      try {
        const qs = supportFilter !== 'ALL' ? `?status=${encodeURIComponent(supportFilter)}` : '';
        const res = await fetch(`/api/admin/service-requests${qs}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
          setServiceRequests(Array.isArray(data.requests) ? data.requests : []);
        }
      } catch {
        setPanelNotice({ type: 'error', text: 'Soo dejinta codsiyada adeegga macaamiisha way fashilantay.' });
      } finally {
        setSupportLoading(false);
      }
    },
    [supportFilter]
  );

  const openCustomer360 = useCallback(async (lookupKey: string) => {
    if (!token || !lookupKey) return;
    setCustomer360Loading(true);
    setCustomer360Data(null);
    try {
      const res = await fetch(`/api/admin/customers/${encodeURIComponent(lookupKey)}/360`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setPanelNotice({ type: 'error', text: data.message || 'Soo saarista Customer 360 way fashilantay.' });
        return;
      }
      setCustomer360Data(data.customer360);
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa ka dhacday Customer 360.' });
    } finally {
      setCustomer360Loading(false);
    }
  }, [token]);

  async function handleSaveServiceRequest(id: string) {
    if (!token || !id) return;
    try {
      const res = await fetch(`/api/admin/service-requests/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: reqStatusDraft,
          assignedAdmin: reqAdminDraft.trim(),
          internalNotes: reqInternalNotesDraft.trim(),
          resolutionNotes: reqResolutionNotesDraft.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setPanelNotice({ type: 'error', text: data.message || 'Cusboonaysiinta codsiga way fashilantay.' });
        return;
      }
      setEditingRequestId('');
      setPanelNotice({ type: 'success', text: 'Codsiga adeegga macaamiisha waa la cusboonaysiiyey.' });
      fetchServiceRequests(token);
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    }
  }

  const fetchMigrationStatus = useCallback(async (authToken: string) => {
    if (!authToken) return;
    setMigrationLoading(true);
    setMigrationError('');
    try {
      const res = await fetch('/api/admin/waafipay/migration/status', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setToken('');
        setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setMigrationError(data.message || 'Baaritaanka xaaladda MySQL wuu fashilmay.');
        return;
      }
      setMigrationStatus(data as WaafiMigrationStatusPayload);
    } catch {
      setMigrationError('Xiriirka server-ka ee baaritaanka MySQL wuu go’ay.');
    } finally {
      setMigrationLoading(false);
    }
  }, [setToken]);

  const fetchWebhookEvents = useCallback(async (authToken: string) => {
    setWebhookLoading(true);
    try {
      const res = await fetch('/api/admin/waafipay/webhooks', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.events)) {
        setWebhookEvents(data.events);
      }
    } catch {
      // Ignore transient refresh failure
    } finally {
      setWebhookLoading(false);
    }
  }, []);

  const fetchChatConversations = useCallback(async (authToken: string) => {
    if (!authToken) return;
    setChatLoading(true);
    try {
      const qs = new URLSearchParams();
      if (chatStatusFilter !== 'ALL') qs.set('status', chatStatusFilter);
      if (chatChannelFilter !== 'ALL') qs.set('channel', chatChannelFilter);
      qs.set('limit', '80');
      const res = await fetch(`/api/admin/assistant/conversations?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.conversations)) {
        setChatConversations(data.conversations);
      }
    } catch {
      setPanelNotice({ type: 'error', text: 'Soo kicinta wada-hadalka live chat-ka way fashilantay.' });
    } finally {
      setChatLoading(false);
    }
  }, [chatStatusFilter, chatChannelFilter]);

  const openChatConversation = useCallback(async (authToken: string, convId: string) => {
    if (!authToken || !convId) return;
    setSelectedChatId(convId);
    setChatMessagesLoading(true);
    try {
      const res = await fetch(`/api/admin/assistant/conversations/${encodeURIComponent(convId)}/messages?limit=100`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.messages)) {
        setChatMessages(data.messages);
      }
    } catch {
      setPanelNotice({ type: 'error', text: 'Soo kicinta fariimaha way fashilantay.' });
    } finally {
      setChatMessagesLoading(false);
    }
  }, []);

  const handleSendChatReply = async () => {
    const text = chatReplyDraft.trim();
    if (!token || !selectedChatId || !text) return;
    setChatReplyBusy(true);
    try {
      const res = await fetch(`/api/admin/assistant/conversations/${encodeURIComponent(selectedChatId)}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      if (data.success) {
        setChatReplyDraft('');
        await openChatConversation(token, selectedChatId);
        fetchChatConversations(token);
      } else {
        setPanelNotice({ type: 'error', text: data.message || 'Dirista jawaabtu way fashilantay.' });
      }
    } catch {
      setPanelNotice({ type: 'error', text: 'Xiriirka server-ka ayaan shaqayn.' });
    } finally {
      setChatReplyBusy(false);
    }
  };

  const handleUpdateChatStatus = async (status: 'AI_ACTIVE' | 'RESOLVED') => {
    if (!token || !selectedChatId) return;
    try {
      const res = await fetch(`/api/admin/assistant/conversations/${encodeURIComponent(selectedChatId)}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (data.success) {
        fetchChatConversations(token);
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    if (token && section === 'analytics') {
      fetchAnalytics(token);
    } else if (token && section === 'referrals') {
      fetchReferrals(token);
    } else if (token && section === 'live_chat') {
      fetchChatConversations(token);
    } else if (token && section === 'support') {
      fetchServiceRequests(token);
    } else if (token && section === 'settings') {
      fetchMigrationStatus(token);
      fetchWebhookEvents(token);
    }
  }, [token, section, fetchAnalytics, fetchReferrals, fetchChatConversations, fetchServiceRequests, fetchMigrationStatus, fetchWebhookEvents]);

  // Auto-refresh orders or analytics every 15 seconds while viewing dashboard
  useEffect(() => {
    if (!token || section === 'settings') return;
    const timer = setInterval(() => {
      if (section === 'analytics') {
        fetchAnalytics(token);
      } else if (section === 'referrals') {
        fetchReferrals(token);
      } else if (section === 'live_chat') {
        fetchChatConversations(token);
      } else if (section === 'support') {
        fetchServiceRequests(token);
      } else {
        fetchOverview(token);
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [token, section, fetchOverview, fetchAnalytics, fetchReferrals, fetchChatConversations, fetchServiceRequests]);

  async function handleSetupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    if (passcodeInput.trim().length < 6) {
      setAuthError('Furaha sirta ah waa inuu ahaadaa ugu yaraan 6 xaraf ama lambar.');
      return;
    }
    if (passcodeInput !== confirmPasscodeInput) {
      setAuthError('Labada fure isma waafaqsana.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        setAuthError(data.message || 'Dejinta furaha way fashilantay.');
        return;
      }
      setPasscodeInput('');
      setConfirmPasscodeInput('');
      setToken(data.token);
      setAuthStatus({ configured: true, envControlled: false, authenticated: true });
    } catch {
      setAuthError('Cilad xiriir ayaa dhacday.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    if (!passcodeInput.trim()) {
      setAuthError('Fadlan geli furaha sirta ah.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        setAuthError(data.message || 'Furaha waa khalad.');
        return;
      }
      setPasscodeInput('');
      setToken(data.token);
      setAuthStatus((prev) => (prev ? { ...prev, authenticated: true } : { configured: true, envControlled: false, authenticated: true }));
    } catch {
      setAuthError('Cilad xiriir ayaa dhacday.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLogout() {
    if (token) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken('');
    setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
  }

  async function handleRunAdminWaafiTest(e: React.FormEvent) {
    e.preventDefault();
    if (!token || waafiTestBusy) return;
    setWaafiTestError('');
    setWaafiTestResult(null);
    setWaafiTestBusy(true);
    try {
      const randBytes = new Uint8Array(12);
      window.crypto.getRandomValues(randBytes);
      const idempotencyKey =
        'adm_test_' + Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('');

      const res = await fetch('/api/admin/waafipay/test-purchase', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'x-idempotency-key': idempotencyKey,
        },
        body: JSON.stringify({
          planId: '1m',
          customerName: waafiTestName.trim() || 'FitPlan Admin Test',
          goal: 'fitness',
          profileSnapshot: {
            name: waafiTestName.trim() || 'FitPlan Admin Test',
            dob: waafiTestDob.trim(),
            gender: 'male',
            weightKg: 75,
            heightCm: 175,
            activityLevel: 'moderate',
            goal: 'fitness',
          },
        }),
      });
      if (res.status === 401) {
        setToken('');
        setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (data.referenceId) {
        setWaafiTestResult({
          referenceId: String(data.referenceId),
          status: String(data.status || ''),
          gatewayState: String(data.gatewayState || ''),
          transactionId: String(data.transactionId || ''),
          amountUsd: Number(data.amountUsd || 5),
          planId: String(data.planId || '1m'),
          passCode: data.passCode ? String(data.passCode) : null,
          duplicate: Boolean(data.duplicate),
          message: String(data.message || ''),
        });
        fetchOverview(token);
      } else {
        setWaafiTestError(data.message || 'Tijaabada WaafiPay way fashilantay.');
      }
    } catch {
      setWaafiTestError('Xiriirka server-ka ayaa go’ay. Ha ku celin mar kale ilaa aad hubiso liiska dalabaadka.');
    } finally {
      setWaafiTestBusy(false);
    }
  }

  async function handleRunMigrationDryRun() {
    if (!token || migrationDryRunBusy) return;
    setMigrationDryRunBusy(true);
    setMigrationError('');
    setMigrationApplyResult(null);
    setMigrationConfirmBackup(false);
    setMigrationConfirmPhrase('');
    try {
      const res = await fetch('/api/admin/waafipay/migration/dry-run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      if (res.status === 401) {
        setToken('');
        setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setMigrationError(data.message || 'Dry Run wuu fashilmay.');
        return;
      }
      const payload = data as WaafiMigrationStatusPayload;
      setMigrationStatus(payload);
      setMigrationDryRun(payload);
    } catch {
      setMigrationError('Xiriirka server-ka ee Dry Run wuu go’ay.');
    } finally {
      setMigrationDryRunBusy(false);
    }
  }

  async function handleApplyMigration(e: React.FormEvent) {
    e.preventDefault();
    if (!token || migrationApplyBusy || !migrationDryRun?.planHash) return;
    setMigrationApplyBusy(true);
    setMigrationError('');
    try {
      const res = await fetch('/api/admin/waafipay/migration/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planHash: migrationDryRun.planHash,
          confirmBackup: migrationConfirmBackup,
          confirmationPhrase: migrationConfirmPhrase.trim(),
        }),
      });
      if (res.status === 401) {
        setToken('');
        setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setMigrationError(data.message || 'Fulinta MySQL migration way fashilantay.');
        if (data.reasonCode === 'dry_run_stale' || data.reasonCode === 'dry_run_required') {
          setMigrationDryRun(null);
        }
        return;
      }
      const payload = data as WaafiMigrationStatusPayload;
      setMigrationApplyResult(payload);
      setMigrationStatus(payload);
      setMigrationDryRun(null);
      setMigrationConfirmBackup(false);
      setMigrationConfirmPhrase('');
      fetchOverview(token);
    } catch {
      setMigrationError('Xiriirka server-ka wuu go’ay intii migration-ku socday. Fadlan samee Dry Run si aad u hubiso xaaladda MySQL.');
    } finally {
      setMigrationApplyBusy(false);
    }
  }

  async function handleApproveOrder(referenceId: string) {
    setActionBusyRef(referenceId);
    setPanelNotice(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(referenceId)}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelNotice({ type: 'error', text: data.message || 'Fasaxidda way fashilantay.' });
        return;
      }
      setPanelNotice({ type: 'success', text: `Dalabka ${referenceId} waa la xaqiijiyey waana la fasaxay.` });
      await fetchOverview(token);
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    } finally {
      setActionBusyRef('');
    }
  }

  async function handleRejectOrder(referenceId: string) {
    setActionBusyRef(referenceId);
    setPanelNotice(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(referenceId)}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reason: rejectReasonInput.trim() || 'Lacagta lagama helin lambarka la sheegay.',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelNotice({ type: 'error', text: data.message || 'Diidmada way fashilantay.' });
        return;
      }
      setRejectingRef('');
      setRejectReasonInput('');
      setPanelNotice({ type: 'success', text: `Dalabka ${referenceId} waa la calaamadeeyey in la diiday.` });
      await fetchOverview(token);
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    } finally {
      setActionBusyRef('');
    }
  }

  async function handleReconcileOrder(referenceId: string) {
    setActionBusyRef(referenceId);
    setPanelNotice(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(referenceId)}/reconcile`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelNotice({ type: 'error', text: data.message || 'Hubinta WaafiPay way fashilantay.' });
        return;
      }
      setPanelNotice({
        type: data.changed ? 'success' : 'error',
        text: data.message || `Xaaladda dalabka ${referenceId}: ${data.status}.`,
      });
      await fetchOverview(token);
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    } finally {
      setActionBusyRef('');
    }
  }

  async function handleReconcilePendingBatch() {
    setReconcileBatchBusy(true);
    setPanelNotice(null);
    try {
      const res = await fetch('/api/admin/waafipay/reconcile-pending', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelNotice({ type: 'error', text: data.message || 'Reconciliation-ka guud wuu fashilmay.' });
        return;
      }
      setPanelNotice({ type: 'success', text: data.message || 'Dalabyada Pending waa la hubiyey.' });
      await fetchOverview(token);
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    } finally {
      setReconcileBatchBusy(false);
    }
  }

  async function handleRefundOrder(referenceId: string) {
    const cleanReason = refundReasonInput.trim();
    if (cleanReason.length < 3) {
      setPanelNotice({
        type: 'error',
        text: 'Fadlan qor sababta lacag-celinta ama dib-u-rogidda (ugu yaraan 3 xaraf).',
      });
      return;
    }
    setActionBusyRef(referenceId);
    setPanelNotice(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(referenceId)}/refund`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: refundMode,
          reason: cleanReason,
          executeGatewayReversal: refundExecuteGateway,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelNotice({ type: 'error', text: data.message || 'Maareynta lacag-celinta way fashilantay.' });
        return;
      }
      setRefundingRef('');
      setRefundReasonInput('');
      setRefundExecuteGateway(false);
      setPanelNotice({ type: 'success', text: data.message || `Dalabka ${referenceId} waa la cusboonaysiiyey.` });
      await fetchOverview(token);
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    } finally {
      setActionBusyRef('');
    }
  }

  async function handleDeleteOrder(referenceId: string) {
    setActionBusyRef(referenceId);
    setPanelNotice(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(referenceId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setPanelNotice({ type: 'error', text: 'Tirtiridda way fashilantay.' });
        return;
      }
      setDeletingRef('');
      setPanelNotice({ type: 'success', text: `Dalabka ${referenceId} waa la tirtiray.` });
      await fetchOverview(token);
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    } finally {
      setActionBusyRef('');
    }
  }

  function handlePremierQrFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    setPremierQrUploadError('');
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setPremierQrUploadError('Fadlan dooro sawir PNG, JPG, ama WebP (SVG lama oggola).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPremierQrUploadError('Sawirka aad ayuu u weyn yahay (ugu badnaan 5MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 520;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setPremierQrUploadError('Sawirka lama habayn karin. Isku day sawir kale.');
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        let dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > 200_000) {
          dataUrl = canvas.toDataURL('image/webp', 0.85);
        }
        if (dataUrl.length > 200_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (dataUrl.length > 215_000) {
          setPremierQrUploadError('Sawirka QR-ka weli waa weyn yahay. Fadlan soo crop-garee QR-ka oo keliya.');
          return;
        }
        setPremierQrImageDraft(dataUrl);
      };
      img.onerror = () => {
        setPremierQrUploadError('Sawirka lama furin karin.');
      };
      img.src = String(reader.result || '');
    };
    reader.onerror = () => {
      setPremierQrUploadError('Akhrinta sawirka way fashilantay.');
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setPanelNotice(null);
    setPremierQrUploadError('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          receiverNumber: receiverNumberDraft.trim(),
          edahabNumber: edahabNumberDraft.trim(),
          edahabUssdTemplate: edahabUssdDraft.trim() || '*113*{MERCHANT}*{AMOUNT}#',
          premierWalletNumber: premierNumberDraft.trim(),
          premierWalletQrImage: premierQrImageDraft.trim(),
          premierWalletQrPayload: premierQrPayloadDraft.trim(),
          merchantName: merchantNameDraft.trim(),
          supportPhone: supportPhoneDraft.trim(),
          supportWhatsappNumber: supportWhatsappDraft.trim(),
          supportHours: supportHoursDraft.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelNotice({ type: 'error', text: data.message || 'Kaydinta dejinta way fashilantay.' });
        return;
      }
      setSettings((prev) => ({
        ...prev,
        receiverNumber: data.settings.receiverNumber,
        edahabNumber: data.settings.edahabNumber,
        edahabUssdTemplate: data.settings.edahabUssdTemplate,
        premierWalletNumber: data.settings.premierWalletNumber,
        premierWalletQrImage: data.settings.premierWalletQrImage || '',
        premierWalletQrPayload: data.settings.premierWalletQrPayload || '',
        premierWalletQrPreview: data.settings.premierWalletQrPreview || '',
        premierWalletQrConfigured: Boolean(data.settings.premierWalletQrConfigured),
        merchantName: data.settings.merchantName,
        supportPhone: data.settings.supportPhone,
        supportWhatsappNumber: data.settings.supportWhatsappNumber || '',
        supportWhatsappConfigured: Boolean(data.settings.supportWhatsappConfigured),
        supportHours: data.settings.supportHours,
      }));
      setEdahabUssdDraft(data.settings.edahabUssdTemplate || '*113*{MERCHANT}*{AMOUNT}#');
      setPremierQrImageDraft(data.settings.premierWalletQrImage || '');
      setPremierQrPayloadDraft(data.settings.premierWalletQrPayload || '');
      setSupportWhatsappDraft(data.settings.supportWhatsappNumber || '');
      setPanelNotice({ type: 'success', text: 'Dejinta lacag-qabashada (eDahab USSD, Premier Wallet QR & Lambarada) waa la kaydiyey.' });
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleChangePasscode(e: React.FormEvent) {
    e.preventDefault();
    setSavingPass(true);
    setPanelNotice(null);
    try {
      const res = await fetch('/api/admin/change-passcode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPasscode: currentPassDraft.trim(),
          newPasscode: newPassDraft.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelNotice({ type: 'error', text: data.message || 'Beddelidda furaha way fashilantay.' });
        return;
      }
      setCurrentPassDraft('');
      setNewPassDraft('');
      setPanelNotice({ type: 'success', text: 'Furaha sirta ah ee maamulka waa la beddelay.' });
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    } finally {
      setSavingPass(false);
    }
  }

  async function handleDownloadBackup() {
    setBackupBusy(true);
    setPanelNotice(null);
    try {
      const res = await fetch('/api/admin/backup', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.backup) {
        setPanelNotice({ type: 'error', text: data.message || 'Soo dejinta kaydka way fashilantay.' });
        return;
      }
      const blob = new Blob([JSON.stringify(data.backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `fitplan-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setPanelNotice({
        type: 'success',
        text: 'Kaydka xogta (Orders, QR Passes, Settings & Furaha) waa la soo dejiyey (.json).',
      });
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad ayaa ka dhacday soo dejinta kaydka.' });
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleRestoreBackupFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupBusy(true);
    setPanelNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ backup: parsed }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setPanelNotice({ type: 'error', text: data.message || 'Soo celinta kaydka way fashilantay.' });
        return;
      }
      const r = data.restored || {};
      setPanelNotice({
        type: 'success',
        text: `Xogta waa la soo celiyey (${r.ordersRestored || 0} dalab, ${r.passesRestored || 0} QR pass, ${r.settingsRestored || 0} dejin).`,
      });
      setReceiverNumberDraft('');
      setEdahabNumberDraft('');
      setPremierNumberDraft('');
      setMerchantNameDraft('');
      await fetchOverview(token);
    } catch {
      setPanelNotice({ type: 'error', text: 'Faylka kaydka ma saxna ama waa khalad.' });
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleSaveReferralPartner(e: React.FormEvent) {
    e.preventDefault();
    setPanelNotice(null);
    const cleanName = refNameDraft.trim();
    const rawCode = (refCodeDraft.trim() || cleanName)
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');

    if (!cleanName || rawCode.length < 2) {
      setPanelNotice({
        type: 'error',
        text: 'Fadlan geli magaca qofka xayeysiinaya iyo koodh linki (ugu yaraan 2 xaraf, tusaale: axmed).',
      });
      return;
    }

    setSavingReferral(true);
    try {
      const res = await fetch('/api/admin/referrals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: cleanName,
          code: rawCode,
          phone: refPhoneDraft.trim(),
          commissionPct: Number(refCommissionDraft) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setPanelNotice({ type: 'error', text: data.message || 'Kaydinta linkiga way fashilantay.' });
        return;
      }
      setRefNameDraft('');
      setRefCodeDraft('');
      setRefPhoneDraft('');
      setPanelNotice({
        type: 'success',
        text: `Linkiga xayeysiinta ee "${data.code}" waa la diyaariyey! Hadda waad koobiyeyn kartaa.`,
      });
      await fetchReferrals(token);
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad xiriir ayaa dhacday.' });
    } finally {
      setSavingReferral(false);
    }
  }

  async function handleDeleteReferralPartner(code: string) {
    setPanelNotice(null);
    try {
      const res = await fetch(`/api/admin/referrals/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setPanelNotice({ type: 'error', text: 'Tirtiridda linkiga way fashilantay.' });
        return;
      }
      setPanelNotice({ type: 'success', text: `Linkiga ${code} waa la tirtiray.` });
      await fetchReferrals(token);
    } catch {
      setPanelNotice({ type: 'error', text: 'Cilad farsamo ayaa dhacday.' });
    }
  }

  async function handleCopyLink(urlText: string, keyId: string) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(urlText);
      } else {
        const inp = document.createElement('input');
        inp.value = urlText;
        document.body.appendChild(inp);
        inp.select();
        document.execCommand('copy');
        document.body.removeChild(inp);
      }
      setCopiedKey(keyId);
      setTimeout(() => {
        setCopiedKey((cur) => (cur === keyId ? '' : cur));
      }, 2200);
    } catch {
      setPanelNotice({ type: 'success', text: `Linkigaagu waa: ${urlText}` });
    }
  }

  const displayedOrders = useMemo(() => orders, [orders]);

  const activeCustomersData = useMemo(() => {
    const approved = orders.filter((o) => o.status === 'APPROVED');
    const items = approved.map((o) => {
      const totalDays =
        o.pass_total_days && o.pass_total_days > 0
          ? o.pass_total_days
          : o.plan_id === '6m'
            ? 180
            : o.plan_id === '3m'
              ? 90
              : 30;
      const remainingDays = Math.max(0, Number(o.pass_remaining_days ?? 0));
      const pct = totalDays > 0 ? Math.max(0, Math.min(100, Math.round((remainingDays / totalDays) * 100))) : 0;
      const state: 'ACTIVE' | 'EXPIRING' | 'EXPIRED' =
        remainingDays <= 0 ? 'EXPIRED' : remainingDays <= 7 ? 'EXPIRING' : 'ACTIVE';
      return { order: o, totalDays, remainingDays, pct, state };
    });

    items.sort((a, b) => a.remainingDays - b.remainingDays);

    const activeCount = items.filter((it) => it.state !== 'EXPIRED').length;
    const expiringCount = items.filter((it) => it.state === 'EXPIRING').length;
    const expiredCount = items.filter((it) => it.state === 'EXPIRED').length;
    const emailLinkedCount = items.filter((it) => Boolean(it.order.customer_email?.trim())).length;

    const filtered = items.filter((it) => {
      if (activeCustomerFilter === 'ACTIVE') return it.state === 'ACTIVE';
      if (activeCustomerFilter === 'EXPIRING') return it.state === 'EXPIRING';
      if (activeCustomerFilter === 'EXPIRED') return it.state === 'EXPIRED';
      if (activeCustomerFilter === 'WITH_EMAIL') return Boolean(it.order.customer_email?.trim());
      return true;
    });

    return { items, filtered, activeCount, expiringCount, expiredCount, emailLinkedCount };
  }, [orders, activeCustomerFilter]);

  const buildSafeWhatsAppUrl = (rawPhone: string, customerName: string, remainingDays: number): string | null => {
    const digits = String(rawPhone || '').replace(/\D/g, '');
    if (digits.length < 7) return null;
    const fullPhone = digits.startsWith('252') ? digits : digits.startsWith('0') ? `252${digits.slice(1)}` : digits;
    const msg =
      remainingDays <= 0
        ? `Salaam ${customerName}, xirmaddaada FitPlan way dhammaatay. Ma rabtaa inaan kuu cusbooneysiinno si aad horumarkaaga u sii wadato?`
        : `Salaam ${customerName}, xirmaddaada FitPlan waxaa kaa dhiman ${remainingDays} maalmood. Haddii aad su'aal qabto ama aad rabto cusbooneysiin nala soo xiriir.`;
    return `https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`;
  };

  const formatExpiryDate = (iso?: string): string => {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '—';
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return '—';
    }
  };

  const funnelTotalSteps = funnelSteps.length || 11;

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0F1E2E] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#152639] border border-slate-700/60 rounded-2xl p-8 text-center">
          <div className="text-base font-bold text-[#F8FAFC]">FitPlan Maamulka</div>
          <p className="text-sm text-slate-400 mt-2">Waa la hubinayaa xaaladda maamulka...</p>
        </div>
      </div>
    );
  }

  if (!token) {
    const needsSetup = authStatus && !authStatus.configured && !authStatus.envControlled;

    return (
      <div className="min-h-screen bg-[#0F1E2E] text-[#F8FAFC] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#152639] border border-slate-700/60 rounded-2xl p-7">
          <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-700/60">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">FitPlan Maamulka</h1>
              <p className="text-xs text-slate-400 mt-1">
                {needsSetup
                  ? 'Marka ugu horreysa: Deji furahaaga sirta ah ee maamulka.'
                  : 'Geli furaha sirta ah si aad u maamusho lacag-bixinta iyo macaamiisha.'}
              </p>
            </div>
            <ShieldCheck className="w-6 h-6 text-[#10B981] shrink-0" />
          </div>

          {authError && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {authError}
            </div>
          )}

          {needsSetup ? (
            <form onSubmit={handleSetupSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5" htmlFor="setupPass">
                  Furaha Sirta Ah ee Cusub (ugu yaraan 6 xaraf/lambar)
                </label>
                <input
                  id="setupPass"
                  type="password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Geli fure adag..."
                  className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5" htmlFor="confirmSetupPass">
                  Ku Celi Furaha Sirta Ah
                </label>
                <input
                  id="confirmSetupPass"
                  type="password"
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  placeholder="Ku celi furaha..."
                  className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] font-bold text-sm transition disabled:opacity-60 whitespace-nowrap"
              >
                {authSubmitting ? 'Waa la kaydinayaa...' : 'Deji Furaha & Gal Maamulka'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5" htmlFor="loginPass">
                  Furaha Sirta Ah (Admin Passcode)
                </label>
                <input
                  id="loginPass"
                  type="password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] font-bold text-sm transition disabled:opacity-60 whitespace-nowrap"
              >
                {authSubmitting ? 'Waa la hubinayaa...' : 'Gal Qaybta Maamulka'}
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={onBackToApp}
            className="mt-5 w-full py-2.5 px-4 rounded-xl border border-slate-700/80 text-slate-300 hover:text-[#F8FAFC] hover:border-slate-500 text-xs font-semibold flex items-center justify-center gap-2 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Ku Noqo App-ka Macaamiisha</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0F1E2E] text-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 bg-[#132436] border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col justify-between">
        <div>
          <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
            <span className="text-lg font-extrabold tracking-tight text-[#F8FAFC] whitespace-nowrap">
              Fit<span className="text-[#10B981]">Plan</span> Maamulka
            </span>
          </div>

          <nav className="p-4 flex lg:flex-col gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setSection('orders')}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                section === 'orders'
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-[#F8FAFC]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <CreditCard className="w-4 h-4" />
                <span>Dalabaadka Lacagta</span>
              </span>
              {stats.pendingCount > 0 && (
                <span className="font-mono-tabular text-xs font-bold text-[#F59E0B]">
                  {stats.pendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSection('analytics')}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                section === 'analytics'
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-[#F8FAFC]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BarChart3 className="w-4 h-4" />
                <span>Tirakoobka Booqdaha</span>
              </span>
              {(stats.totalVisitors ?? 0) > 0 && (
                <span className="font-mono-tabular text-xs font-bold text-[#10B981]">
                  {stats.totalVisitors}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSection('referrals')}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                section === 'referrals'
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-[#F8FAFC]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Link2 className="w-4 h-4" />
                <span>Links &amp; Xayeysiis</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSection('campaign')}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                section === 'campaign'
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-[#F8FAFC]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Gift className="w-4 h-4" />
                <span>Ololaha 30 Free</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSection('customers')}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                section === 'customers'
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-[#F8FAFC]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Users className="w-4 h-4" />
                <span>Macaamiisha Active</span>
              </span>
              {stats.approvedCount > 0 && (
                <span className="font-mono-tabular text-xs font-bold text-[#10B981]">
                  {stats.approvedCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSection('monitor')}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                section === 'monitor'
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-[#F8FAFC]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Monitor className="w-4 h-4" />
                <span>La-socoshada &amp; WhatsApp</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSection('live_chat')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                section === 'live_chat'
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-[#F8FAFC]'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span>Wada-hadalka &amp; Su’aalaha</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('support')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                section === 'support'
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-[#F8FAFC]'
              }`}
            >
              <Phone className="w-4 h-4" />
              <span>Codsi Adeeg (Support)</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('settings')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                section === 'settings'
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-[#F8FAFC]'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Dejinta EVC &amp; Lambarka</span>
            </button>
          </nav>
        </div>

        <div className="hidden lg:flex flex-col gap-2 p-4 border-t border-slate-800">
          <button
            type="button"
            onClick={onBackToApp}
            className="w-full py-2.5 px-3.5 rounded-xl border border-slate-700 text-slate-300 hover:text-[#F8FAFC] hover:border-slate-500 text-xs font-semibold flex items-center gap-2 transition whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>App-ka Macaamiisha</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2.5 px-3.5 rounded-xl text-slate-400 hover:text-red-300 hover:bg-red-500/10 text-xs font-semibold flex items-center gap-2 transition whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>Ka Bax Maamulka</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-8 bg-[#0F1E2E]">
          <div className="text-sm text-slate-400 whitespace-nowrap truncate">
            <span>Maamulka</span>
            <span className="mx-2 text-slate-600">/</span>
            <span className="text-[#F8FAFC] font-semibold">
              {section === 'orders'
                ? 'Xaqiijinta Lacag-bixinta'
                : section === 'analytics'
                ? 'Tirakoobka Booqdaha & Su’aalaha'
                : section === 'referrals'
                ? 'Linkiyada Xayeysiinta & Xisaabinta'
                : section === 'campaign'
                ? 'Ololaha 30 Maalmood Free (0–500 & Qori-Tuur)'
                : section === 'customers'
                ? 'Macaamiisha Active & Maalmaha Haray'
                : section === 'monitor'
                ? 'La-socoshada Xaaladda Macaamiisha & Warbixinta WhatsApp'
                : section === 'live_chat'
                ? 'Wada-hadalka Live Chat & Su’aalaha Dadka'
                : section === 'support'
                ? 'Codsiyada Adeegga Macaamiisha'
                : 'Dejinta Lambarka & EVC API'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                fetchOverview(token);
                if (section === 'analytics') fetchAnalytics(token);
                if (section === 'referrals') fetchReferrals(token);
                if (section === 'campaign' || section === 'monitor') setMonitorRefreshTick((t) => t + 1);
                if (section === 'live_chat') fetchChatConversations(token);
                if (section === 'support') fetchServiceRequests(token);
              }}
              disabled={dataLoading || analyticsLoading || referralsLoading || chatLoading || supportLoading}
              className="py-2 px-4 rounded-xl bg-[#152639] border border-slate-700 hover:border-[#10B981] text-xs font-semibold text-[#F8FAFC] flex items-center gap-2 transition whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dataLoading || analyticsLoading || referralsLoading || chatLoading || supportLoading ? 'animate-spin' : ''}`} />
              <span>Cusboonaysii</span>
            </button>
            <button
              type="button"
              onClick={onBackToApp}
              className="lg:hidden py-2 px-3 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 whitespace-nowrap shrink-0"
            >
              App-ka
            </button>
          </div>
        </header>

        <main className="p-6 max-w-6xl w-full mx-auto space-y-6">
          {panelNotice && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-4 ${
                panelNotice.type === 'success'
                  ? 'bg-[#10B981]/10 border-[#10B981]/40 text-[#10B981]'
                  : 'bg-red-500/10 border-red-500/40 text-red-300'
              }`}
            >
              <span>{panelNotice.text}</span>
              <button
                type="button"
                onClick={() => setPanelNotice(null)}
                className="text-slate-400 hover:text-[#F8FAFC] shrink-0"
                aria-label="Xir ogeysiiska"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-400">Sugaya Xaqiijin</div>
              <div className="font-mono-tabular text-2xl font-bold text-[#F59E0B] mt-1">
                {stats.pendingCount}
              </div>
            </div>
            <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-400">La Fasaxay</div>
              <div className="font-mono-tabular text-2xl font-bold text-[#10B981] mt-1">
                {stats.approvedCount}
              </div>
            </div>
            <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-400">Wadarta Dakhliga</div>
              <div className="font-mono-tabular text-2xl font-bold text-[#F8FAFC] mt-1">
                ${stats.totalRevenueUsd}
              </div>
            </div>
            <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-400">Lambarka Lacag Qabashada</div>
              <div className="font-mono-tabular text-lg font-bold text-[#10B981] mt-1.5 truncate">
                {settings.receiverNumber}
              </div>
            </div>
          </div>

          {section === 'settings' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={handleSaveSettings}
                className="bg-[#152639] border border-slate-700/60 rounded-xl p-6 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-[#F8FAFC]">
                    Lambarada Lacag-qabashada (EVC, eDahab &amp; Premier)
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Lambaradan ayaa toos uga muuqanaya bogga bixinta si macaamiishu lacagta ugu soo diraan iyagoo adeegsanaya adeega ay doortaan.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5" htmlFor="receiverNumInput">
                    Hormuud EVC Plus Number
                  </label>
                  <input
                    id="receiverNumInput"
                    type="text"
                    value={receiverNumberDraft}
                    onChange={(e) => setReceiverNumberDraft(e.target.value)}
                    placeholder="Tusaale: 0615000101"
                    className="w-full font-mono-tabular bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] outline-none"
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/25 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-amber-300 mb-1.5" htmlFor="edahabNumInput">
                      Somtel eDahab Merchant Number
                    </label>
                    <input
                      id="edahabNumInput"
                      type="text"
                      value={edahabNumberDraft}
                      onChange={(e) => setEdahabNumberDraft(e.target.value)}
                      placeholder="Tusaale: 0650000101 ama 123456"
                      className="w-full font-mono-tabular bg-[#0F1E2E] border border-slate-700 focus:border-amber-400 rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5" htmlFor="edahabUssdInput">
                      Tilmaanta / Koodhka Wicitaanka eDahab (USSD Template)
                    </label>
                    <input
                      id="edahabUssdInput"
                      type="text"
                      value={edahabUssdDraft}
                      onChange={(e) => setEdahabUssdDraft(e.target.value)}
                      placeholder="*113*{MERCHANT}*{AMOUNT}#"
                      className="w-full font-mono-tabular bg-[#0F1E2E] border border-slate-700 focus:border-amber-400 rounded-xl px-4 py-2.5 text-sm text-amber-200 outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-[11px] text-slate-400">
                      <span>Isticmaal <code className="text-amber-300">{'{MERCHANT}'}</code> iyo <code className="text-amber-300">{'{AMOUNT}'}</code></span>
                      <span className="font-mono text-emerald-300 font-bold">
                        Tusaale ($15):{' '}
                        {(edahabUssdDraft || '*113*{MERCHANT}*{AMOUNT}#')
                          .replace(/\{MERCHANT\}/gi, (edahabNumberDraft || '123456').trim())
                          .replace(/\{AMOUNT\}/gi, '15')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-sky-500/5 border border-sky-500/25 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-sky-300 mb-1.5" htmlFor="premierNumInput">
                      Premier Wallet Merchant Number
                    </label>
                    <input
                      id="premierNumInput"
                      type="text"
                      value={premierNumberDraft}
                      onChange={(e) => setPremierNumberDraft(e.target.value)}
                      placeholder="Tusaale: 0630000101 ama 789012"
                      className="w-full font-mono-tabular bg-[#0F1E2E] border border-slate-700 focus:border-sky-400 rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="block text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                        <QrCode className="w-3.5 h-3.5 text-sky-300" />
                        Premier Wallet QR Code (Sawir ama Payload)
                      </label>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          premierQrImageDraft || premierQrPayloadDraft.trim()
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-700/70 text-slate-300'
                        }`}
                      >
                        {premierQrImageDraft
                          ? 'Sawir Diyaar'
                          : premierQrPayloadDraft.trim()
                            ? 'Auto QR'
                            : 'Weli lama gelin'}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-start gap-3">
                      <div className="w-24 h-24 rounded-xl bg-white p-1.5 border border-slate-600 flex items-center justify-center shrink-0 overflow-hidden">
                        {premierQrImageDraft || settings.premierWalletQrPreview ? (
                          <img
                            src={premierQrImageDraft || settings.premierWalletQrPreview}
                            alt="Premier Wallet QR"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <QrCode className="w-10 h-10 text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 w-full space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer transition">
                            <Upload className="w-3.5 h-3.5" />
                            Soo Geli Sawirka QR (PNG/JPG)
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={handlePremierQrFileChange}
                              className="hidden"
                            />
                          </label>
                          {premierQrImageDraft && (
                            <button
                              type="button"
                              onClick={() => setPremierQrImageDraft('')}
                              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-red-300 text-xs font-bold transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Tirtir
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={premierQrPayloadDraft}
                          onChange={(e) => setPremierQrPayloadDraft(e.target.value)}
                          placeholder="Ama ku dheji QR Code text/payload (ikhtiyaari)"
                          className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-sky-400 rounded-lg px-3 py-2 text-xs text-[#F8FAFC] outline-none"
                        />
                        {premierQrUploadError && (
                          <p className="text-[11px] text-red-300 font-semibold">{premierQrUploadError}</p>
                        )}
                        <p className="text-[11px] text-slate-400">
                          Soo geli screenshot-ka QR-ka rasmiga ah ee Premier Wallet Merchant si macaamiishu toos ugu scan-gareeyaan.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5" htmlFor="merchantNameInput">
                    Magaca Qaataha / Ganacsiga
                  </label>
                  <input
                    id="merchantNameInput"
                    type="text"
                    value={merchantNameDraft}
                    onChange={(e) => setMerchantNameDraft(e.target.value)}
                    placeholder="Tusaale: FitPlan Somalia"
                    className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] outline-none"
                  />
                </div>

                <div className="pt-3 border-t border-slate-700/60 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5" htmlFor="supportPhoneInput">
                      Lambarka Wicitaanka Adeegga Macaamiisha (Phone)
                    </label>
                    <input
                      id="supportPhoneInput"
                      type="text"
                      value={supportPhoneDraft}
                      onChange={(e) => setSupportPhoneDraft(e.target.value)}
                      placeholder="Tusaale: 0615000101"
                      className="w-full font-mono-tabular bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="block text-xs font-semibold text-slate-300" htmlFor="supportWhatsappInput">
                        Lambarka WhatsApp Support (Gali lambar sax ah ama bannee si uu u xirnaado)
                      </label>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          settings.supportWhatsappConfigured
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {settings.supportWhatsappConfigured ? 'Diyaar (Configured)' : 'Ma Xirna (Unconfigured)'}
                      </span>
                    </div>
                    <input
                      id="supportWhatsappInput"
                      type="text"
                      value={supportWhatsappDraft}
                      onChange={(e) => setSupportWhatsappDraft(e.target.value)}
                      placeholder="Lama dejin — geli lambar code-ka dalka wata (tusaale: 25261xxxxxxx)"
                      className="w-full font-mono-tabular bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] outline-none"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Inta uusan lambarkani ku jirin, badhannada WhatsApp Support ee macaamiisha way xirnaan doonaan.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5" htmlFor="supportHoursInput">
                      Saacadaha Shaqada ee Customer Service
                    </label>
                    <input
                      id="supportHoursInput"
                      type="text"
                      value={supportHoursDraft}
                      onChange={(e) => setSupportHoursDraft(e.target.value)}
                      placeholder="Sabti – Khamiis · 08:00 AM – 09:00 PM"
                      className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="py-2.5 px-5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] font-bold text-sm transition whitespace-nowrap"
                >
                  {savingSettings ? 'Waa la kaydinayaa...' : 'Kaydi Dejinta'}
                </button>
              </form>

              <div className="space-y-6">
                <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-6 space-y-3.5">
                  <h2 className="text-base font-bold text-[#F8FAFC]">Xaaladda Hormuud EVC / WaafiPay API</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {settings.waafipayTestOnly
                      ? 'WaafiPay Production wuxuu hadda ku jiraa Tijaabo Xaddidan (Admin-Only). Macaamiisha caadiga ah ma bilaabi karaan EVC API ilaa aad server-ka ka damiso WAAFIPAY_TEST_ONLY=false.'
                      : settings.evcApiConfigured
                        ? 'WaafiPay EVC API wuu shaqaynayaa (Live Credentials & Schema waa diyaar).'
                        : 'EVC API weli ma furna macaamiisha. Manual Payment ayaa si buuxda u shaqaynaya.'}
                  </p>
                  <div className="pt-2 border-t border-slate-700/60 space-y-1.5 text-xs text-slate-400">
                    <div className="flex items-center justify-between">
                      <span>Deegaanka (Environment)</span>
                      <span className="font-mono font-semibold text-slate-200">
                        {settings.waafipayEnv ? settings.waafipayEnv.toUpperCase() : 'NOT SET'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Xaaladda Gateway-ga</span>
                      <span
                        className={
                          settings.waafipayTestOnly
                            ? 'text-[#F59E0B] font-semibold'
                            : settings.evcApiConfigured
                              ? 'text-[#10B981] font-semibold'
                              : 'text-[#F59E0B] font-semibold'
                        }
                      >
                        {settings.waafipayTestOnly
                          ? 'Restricted Admin Test Mode'
                          : settings.evcApiConfigured
                            ? 'Live Connected'
                            : 'Manual / Not Enabled'}
                      </span>
                    </div>
                  </div>

                  {settings.waafipayTestOnly && (
                    <form
                      onSubmit={handleRunAdminWaafiTest}
                      className="mt-3 pt-3.5 border-t border-amber-500/30 space-y-3"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-extrabold text-[#F59E0B]">
                          Admin Production $5 Test (1m — WAAFIPAY_TEST_PHONE Only)
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          Server-ka ayaa si toos ah u akhrinaya lambarka tijaabada ee ku jira <span className="font-mono text-[#10B981]">WAAFIPAY_TEST_PHONE</span> (halkan lagama geliyo lagamana muujiyo). Xirmadu waa <strong className="text-slate-100">1m ($5.00 USD)</strong> oo keliya.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1" htmlFor="waafiTestNameInput">
                            Magaca Tijaabada
                          </label>
                          <input
                            id="waafiTestNameInput"
                            type="text"
                            value={waafiTestName}
                            onChange={(e) => setWaafiTestName(e.target.value)}
                            className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#F59E0B] rounded-lg px-3 py-2 text-xs text-[#F8FAFC] outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1" htmlFor="waafiTestDobInput">
                            Taariikhda Dhalashada (18+ DOB)
                          </label>
                          <input
                            id="waafiTestDobInput"
                            type="date"
                            value={waafiTestDob}
                            onChange={(e) => setWaafiTestDob(e.target.value)}
                            required
                            className="w-full font-mono bg-[#0F1E2E] border border-slate-700 focus:border-[#F59E0B] rounded-lg px-3 py-2 text-xs text-[#F8FAFC] outline-none"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={waafiTestBusy || !settings.waafipayTestReady}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#F59E0B] hover:bg-amber-400 disabled:opacity-50 text-[#0F1E2E] font-extrabold text-xs transition"
                      >
                        {waafiTestBusy
                          ? 'Waxaa socda dirista tijaabada $5...'
                          : settings.waafipayTestReady
                            ? 'Bilow Tijaabada $5 (1m · Admin Only)'
                            : 'Dejinta Server-ka Tijaabada Ma Dhamma (Hubi Env & Migration)'}
                      </button>

                      {waafiTestError && (
                        <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-[11px]">
                          {waafiTestError}
                        </div>
                      )}

                      {waafiTestResult && (
                        <div className="p-3 rounded-xl bg-[#0F1E2E] border border-slate-700 space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Tixraac (Reference ID)</span>
                            <span className="font-mono font-bold text-[#F8FAFC]">{waafiTestResult.referenceId}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Xaaladda (Status)</span>
                            <span
                              className={`font-bold ${
                                waafiTestResult.status === 'APPROVED'
                                  ? 'text-[#10B981]'
                                  : waafiTestResult.status === 'REJECTED'
                                    ? 'text-red-400'
                                    : 'text-[#F59E0B]'
                              }`}
                            >
                              {waafiTestResult.status} ({waafiTestResult.gatewayState})
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Qiimaha &amp; Xirmada</span>
                            <span className="font-mono font-bold text-slate-200">
                              ${waafiTestResult.amountUsd}.00 ({waafiTestResult.planId})
                            </span>
                          </div>
                          {waafiTestResult.transactionId && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-400">Gateway Tx ID</span>
                              <span className="font-mono text-slate-200">{waafiTestResult.transactionId}</span>
                            </div>
                          )}
                          {waafiTestResult.passCode && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-400">Pass Code</span>
                              <span className="font-mono font-bold text-[#10B981]">{waafiTestResult.passCode}</span>
                            </div>
                          )}
                          <div className="pt-1.5 border-t border-slate-800 text-slate-300 leading-relaxed">
                            {waafiTestResult.message}
                          </div>
                        </div>
                      )}

                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Marka tijaabada $5 lagu guulaysto, si toos ah uga beddel <span className="font-mono text-slate-200">WAAFIPAY_TEST_ONLY=false</span> qaybta server environment variables ka hor inta aadan macaamiisha u furin EVC Plus API.
                      </p>
                    </form>
                  )}

                  {/* Admin-only WaafiPay Reconciliation & Recent Webhooks Panel */}
                  <div className="mt-4 pt-4 border-t border-slate-700/70 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h3 className="text-sm font-bold text-[#F8FAFC]">Reconciliation &amp; Webhooks</h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Xalinta dalabyada EVC API ee Pending ah iyo hubinta fariimaha HMAC-la-xaqiijiyey ee WaafiPay.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleReconcilePendingBatch}
                          disabled={reconcileBatchBusy}
                          className="px-2.5 py-1 rounded-lg bg-[#10B981]/15 border border-[#10B981]/40 text-[11px] font-bold text-[#10B981] hover:bg-[#10B981]/25 disabled:opacity-50 transition"
                        >
                          {reconcileBatchBusy ? 'Waa la hubinayaa...' : 'Reconcile Pending EVC'}
                        </button>
                        <button
                          type="button"
                          onClick={() => fetchWebhookEvents(token)}
                          disabled={webhookLoading}
                          className="px-2.5 py-1 rounded-lg border border-slate-600 hover:border-slate-400 text-[11px] font-semibold text-slate-200 disabled:opacity-50 transition"
                        >
                          {webhookLoading ? '...' : 'Cusboonaysii'}
                        </button>
                      </div>
                    </div>

                    {webhookEvents.length === 0 ? (
                      <div className="text-[11px] text-slate-400 bg-[#0F1E2E] border border-slate-700/60 rounded-lg px-3 py-2">
                        Weli fariin webhook ah lama diiwaangelin. (Hubi in <span className="font-mono text-slate-200">WAAFIPAY_WEBHOOK_SECRET</span> lagu daray server-ka.)
                      </div>
                    ) : (
                      <div className="max-h-44 overflow-y-auto bg-[#0F1E2E] border border-slate-700/60 rounded-lg divide-y divide-slate-800 text-[11px]">
                        {webhookEvents.slice(0, 12).map((ev) => (
                          <div key={ev.id} className="px-3 py-2 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <span className="font-mono text-slate-200">{ev.reference_id || 'N/A'}</span>
                              <span className="text-slate-500 mx-1.5">·</span>
                              <span className="text-slate-400">{ev.event_type || 'CALLBACK'}</span>
                            </div>
                            <span
                              className={`font-semibold shrink-0 ${
                                ev.processing_status.includes('APPROVED')
                                  ? 'text-[#10B981]'
                                  : ev.processing_status.includes('REFUND') || ev.processing_status.includes('REVERS')
                                    ? 'text-purple-300'
                                    : ev.processing_status.includes('REJECTED') || ev.processing_status === 'FAILED'
                                      ? 'text-red-400'
                                      : 'text-slate-300'
                              }`}
                            >
                              {ev.processing_status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Admin-only WaafiPay MySQL Database Migration Panel */}
                  <div className="mt-4 pt-4 border-t border-slate-700/70 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h3 className="text-sm font-bold text-[#F8FAFC]">WaafiPay MySQL Database Migration</h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Baaritaanka tooska ah ee INFORMATION_SCHEMA iyo hirgelinta nabdoon ee GoDaddy Hosted MySQL.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => fetchMigrationStatus(token)}
                        disabled={migrationLoading}
                        className="px-2.5 py-1 rounded-lg border border-slate-600 hover:border-slate-400 text-[11px] font-semibold text-slate-200 disabled:opacity-50 transition"
                      >
                        {migrationLoading ? 'Waa la hubinayaa...' : 'Cusboonaysii Xaaladda'}
                      </button>
                    </div>

                    {migrationError && (
                      <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-[11px] leading-relaxed">
                        {migrationError}
                      </div>
                    )}

                    {migrationStatus && (
                      <div className="p-3.5 rounded-xl bg-[#0F1E2E] border border-slate-700/80 space-y-2.5 text-[11px]">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="flex items-center justify-between gap-2 bg-slate-900/60 px-2.5 py-1.5 rounded-lg">
                            <span className="text-slate-400">Database Type</span>
                            <span
                              className={`font-mono font-bold ${
                                migrationStatus.mysqlEligible ? 'text-[#10B981]' : 'text-[#F59E0B]'
                              }`}
                            >
                              {migrationStatus.databaseType} ({migrationStatus.dialect})
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 bg-slate-900/60 px-2.5 py-1.5 rounded-lg">
                            <span className="text-slate-400">Readiness Status</span>
                            <span
                              className={`font-mono font-bold ${
                                migrationStatus.readinessStatus === 'ALREADY_MIGRATED'
                                  ? 'text-[#10B981]'
                                  : migrationStatus.readinessStatus === 'BLOCKED_DUPLICATES' ||
                                      migrationStatus.readinessStatus === 'UNSUPPORTED_DIALECT'
                                    ? 'text-red-400'
                                    : 'text-[#F59E0B]'
                              }`}
                            >
                              {migrationStatus.readinessStatus}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-slate-300">
                          <span className="text-slate-400">Target</span>
                          <span className="font-mono text-right break-all">{migrationStatus.databaseTarget}</span>
                        </div>

                        <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-200 leading-relaxed">
                          {migrationStatus.productionWarning}
                        </div>

                        <div className="space-y-1.5 pt-1 border-t border-slate-800">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">payment_webhook_events Table</span>
                            <span
                              className={`font-mono font-bold ${
                                migrationStatus.webhookTableExists ? 'text-[#10B981]' : 'text-[#F59E0B]'
                              }`}
                            >
                              {migrationStatus.webhookTableExists ? 'EXISTS' : 'MISSING'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Duplicate Idempotency Hash Groups</span>
                            <span
                              className={`font-mono font-bold ${
                                migrationStatus.duplicateIdempotencyHashesDetected > 0 ||
                                (migrationStatus.duplicateEmptyIdempotencyRowsDetected || 0) > 0
                                  ? 'text-red-400'
                                  : 'text-[#10B981]'
                              }`}
                            >
                              {migrationStatus.duplicateIdempotencyHashesDetected}
                              {(migrationStatus.duplicateEmptyIdempotencyRowsDetected || 0) > 0
                                ? ` (+${migrationStatus.duplicateEmptyIdempotencyRowsDetected} empty)`
                                : ''}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400">Duplicate Webhook Event ID Groups</span>
                            <span
                              className={`font-mono font-bold ${
                                migrationStatus.duplicateWebhookEventIdsDetected > 0 ? 'text-red-400' : 'text-[#10B981]'
                              }`}
                            >
                              {migrationStatus.duplicateWebhookEventIdsDetected}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5 pt-1 border-t border-slate-800">
                          <div>
                            <div className="text-slate-400 mb-1">
                              Existing Required Columns ({migrationStatus.existingRequiredColumns.length}/8)
                            </div>
                            {migrationStatus.existingRequiredColumns.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {migrationStatus.existingRequiredColumns.map((col) => (
                                  <span
                                    key={col}
                                    className="font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-[#10B981] border border-emerald-500/30"
                                  >
                                    {col}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <div className="text-slate-500 font-mono">None</div>
                            )}
                          </div>

                          <div>
                            <div className="text-slate-400 mb-1">
                              Missing Required Columns ({migrationStatus.missingRequiredColumns.length}/8)
                            </div>
                            {migrationStatus.missingRequiredColumns.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {migrationStatus.missingRequiredColumns.map((col) => (
                                  <span
                                    key={col}
                                    className="font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-[#F59E0B] border border-amber-500/30"
                                  >
                                    {col}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <div className="text-[#10B981] font-mono">None (all 8 present)</div>
                            )}
                          </div>

                          <div>
                            <div className="text-slate-400 mb-1">Existing Indexes</div>
                            <div className="font-mono text-slate-300 break-words">
                              <span className="text-slate-400">payment_orders: </span>
                              {migrationStatus.existingOrderIndexes.length > 0
                                ? migrationStatus.existingOrderIndexes.join(', ')
                                : 'none'}
                            </div>
                            <div className="font-mono text-slate-300 break-words mt-0.5">
                              <span className="text-slate-400">payment_webhook_events: </span>
                              {migrationStatus.existingWebhookIndexes.length > 0
                                ? migrationStatus.existingWebhookIndexes.join(', ')
                                : 'none'}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Operation A: DRY RUN */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleRunMigrationDryRun}
                        disabled={migrationDryRunBusy || migrationApplyBusy}
                        className="py-2 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-[#F8FAFC] disabled:opacity-50 transition"
                      >
                        {migrationDryRunBusy ? 'Dry Run waa socdaa...' : 'A. Run Dry Run (Inspect Live Schema)'}
                      </button>
                    </div>

                    {/* Dry Run Planned SQL Preview */}
                    {migrationDryRun && (
                      <div className="p-3.5 rounded-xl bg-[#0F1E2E] border border-sky-500/40 space-y-2.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sky-300">
                            Dry Run Migration Plan ({migrationDryRun.plannedStatements?.length || 0} SQL statements)
                          </span>
                          {migrationDryRun.partiallyMigrated && (
                            <span className="font-mono text-[#F59E0B] font-semibold">Partial Migration Detected</span>
                          )}
                        </div>

                        {migrationDryRun.plannedStatements && migrationDryRun.plannedStatements.length > 0 ? (
                          <pre className="p-2.5 rounded-lg bg-slate-950/90 border border-slate-800 text-[10px] font-mono text-slate-200 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                            {migrationDryRun.plannedStatements.map((s, idx) => `-- ${idx + 1}\n${s};`).join('\n\n')}
                          </pre>
                        ) : (
                          <div className="text-[#10B981] font-semibold">
                            Wax SQL cusub oo la fulinayo ma jiro — qaab-dhismeedka WaafiPay waa dhammaystiran yahay.
                          </div>
                        )}

                        {migrationDryRun.notes && migrationDryRun.notes.length > 0 && (
                          <ul className="list-disc pl-4 space-y-0.5 text-slate-300">
                            {migrationDryRun.notes.map((n, idx) => (
                              <li key={idx}>{n}</li>
                            ))}
                          </ul>
                        )}

                        {/* Operation B: APPLY MIGRATION (strictly unlocked only after MySQL Dry Run with statements & no blocking duplicates) */}
                        {migrationDryRun.canApply && migrationDryRun.mysqlEligible && migrationDryRun.planHash && (
                          <form
                            onSubmit={handleApplyMigration}
                            className="pt-3 border-t border-slate-700/80 space-y-2.5"
                          >
                            <div className="text-xs font-extrabold text-[#10B981]">
                              B. Apply Migration to GoDaddy MySQL
                            </div>
                            <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={migrationConfirmBackup}
                                onChange={(e) => setMigrationConfirmBackup(e.target.checked)}
                                className="mt-0.5 accent-[#10B981]"
                              />
                              <span>
                                Waxaan xaqiijiyey inaan eegay qorshaha Dry Run ee kor ku qoran, in GoDaddy Preview/Live ay wadaagaan isla MySQL database-kan, iyo inaan diyaar u ahay fulinta isbeddellada additive-ka ah.
                              </span>
                            </label>

                            <div>
                              <label
                                htmlFor="migrationConfirmPhraseInput"
                                className="block text-[11px] font-semibold text-slate-300 mb-1"
                              >
                                Qor jumladda xaqiijinta:{' '}
                                <span className="font-mono text-[#F59E0B]">
                                  {migrationDryRun.confirmationPhraseRequired}
                                </span>
                              </label>
                              <input
                                id="migrationConfirmPhraseInput"
                                type="text"
                                value={migrationConfirmPhrase}
                                onChange={(e) => setMigrationConfirmPhrase(e.target.value)}
                                placeholder={migrationDryRun.confirmationPhraseRequired}
                                className="w-full font-mono bg-slate-950 border border-slate-700 focus:border-[#10B981] rounded-lg px-3 py-2 text-xs text-[#F8FAFC] outline-none"
                              />
                            </div>

                            <button
                              type="submit"
                              disabled={
                                migrationApplyBusy ||
                                !migrationConfirmBackup ||
                                migrationConfirmPhrase.trim() !== migrationDryRun.confirmationPhraseRequired
                              }
                              className="w-full py-2.5 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-45 text-[#0F1E2E] font-extrabold text-xs transition"
                            >
                              {migrationApplyBusy
                                ? 'Waxaa socda fulinta MySQL Migration...'
                                : 'B. Apply Migration (GoDaddy MySQL Only)'}
                            </button>
                          </form>
                        )}
                      </div>
                    )}

                    {/* Post-Apply Confirmation Result */}
                    {migrationApplyResult && (
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-[11px] space-y-1.5">
                        <div className="font-bold text-[#10B981]">
                          {migrationApplyResult.message || 'MySQL Migration waa la dhammaystiray.'}
                        </div>
                        <div className="text-slate-300 font-mono">
                          Columns added: {migrationApplyResult.addedColumns?.length || 0} · Webhook table created:{' '}
                          {migrationApplyResult.createdWebhookEventsTable ? 'YES' : 'NO'} · Indexes created:{' '}
                          {migrationApplyResult.createdIndexes?.length || 0} · Schema Ready:{' '}
                          {migrationApplyResult.schemaReady ? 'YES' : 'NO'}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {!settings.envAdminControlled && (
                  <form
                    onSubmit={handleChangePasscode}
                    className="bg-[#152639] border border-slate-700/60 rounded-xl p-6 space-y-3"
                  >
                    <h2 className="text-base font-bold text-[#F8FAFC]">Beddel Furaha Maamulka</h2>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1" htmlFor="currPass">
                        Furaha Hadda
                      </label>
                      <input
                        id="currPass"
                        type="password"
                        value={currentPassDraft}
                        onChange={(e) => setCurrentPassDraft(e.target.value)}
                        className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-3.5 py-2 text-sm text-[#F8FAFC] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1" htmlFor="newPass">
                        Furaha Cusub
                      </label>
                      <input
                        id="newPass"
                        type="password"
                        value={newPassDraft}
                        onChange={(e) => setNewPassDraft(e.target.value)}
                        className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-3.5 py-2 text-sm text-[#F8FAFC] outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingPass}
                      className="py-2 px-4 rounded-xl border border-slate-600 hover:border-[#10B981] text-xs font-bold text-[#F8FAFC] transition whitespace-nowrap"
                    >
                      {savingPass ? 'Waa la beddelayaa...' : 'Cusboonaysii Furaha'}
                    </button>
                  </form>
                )}

                <div className="bg-[#152639] border border-emerald-500/30 rounded-xl p-6 space-y-3.5">
                  <div>
                    <h2 className="text-base font-bold text-[#F8FAFC]">
                      Kaydinta &amp; Soo Celinta Xogta (Server Update Backup)
                    </h2>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Ka hor inta aadan code cusub ku shubin server-ka (GoDaddy), soo degso faylka kaydka (.json) ama ku kaydi xogta meel ka baxsan galka code-ka adigoo adeegsanaya <span className="font-mono text-[#10B981]">FITPLAN_DATA_DIR</span> iyo <span className="font-mono text-[#10B981]">ADMIN_PASSCODE</span>.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={backupBusy}
                      onClick={handleDownloadBackup}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-[#0F1E2E] font-bold text-xs transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{backupBusy ? 'Sug...' : 'Soo Degso Kaydka (.json)'}</span>
                    </button>

                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-600 hover:border-[#F59E0B] text-slate-200 hover:text-[#F59E0B] font-bold text-xs cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Soo Celi Kayd (.json)</span>
                      <input
                        type="file"
                        accept="application/json,.json"
                        disabled={backupBusy}
                        onChange={handleRestoreBackupFile}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="bg-[#0F1E2E] border border-slate-700/70 rounded-xl p-3 text-[11px] text-slate-300 leading-relaxed space-y-1">
                    <div className="font-bold text-[#F59E0B]">Dejinta Joogtada ah ee GoDaddy / VPS:</div>
                    <div>
                      1. Samee folder ka baxsan code-ka (tusaale: <span className="font-mono text-[#10B981]">/home/user/fitplan-data</span>).
                    </div>
                    <div>
                      2. Qaybta Environment Variables ku dar <span className="font-mono text-[#10B981]">FITPLAN_DATA_DIR</span> iyo <span className="font-mono text-[#10B981]">ADMIN_PASSCODE</span> si xogta &amp; furahaaga aysan waligood u lumin marka code-ka la update gareeyo.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : section === 'analytics' ? (
            <div className="space-y-6">
              {/* Visitor Funnel Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-400">Dadka Soo Booqday</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#F8FAFC] mt-1">
                    {analyticsSummary.totalVisitors}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Mobile: {analyticsSummary.mobileVisitorsCount} · Desktop: {analyticsSummary.desktopVisitorsCount}
                  </div>
                </div>

                <div className="bg-[#152639] border border-sky-500/35 rounded-xl p-4">
                  <div className="text-xs font-medium text-sky-300">Dadka Demo Fiiriyey</div>
                  <div className="font-mono-tabular text-2xl font-bold text-sky-300 mt-1">
                    {analyticsSummary.demoViewersCount ?? 0}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Inta furtay App Demo-ga
                  </div>
                </div>

                <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-400">
                    Dhammeeyey Su’aalaha ({funnelTotalSteps}/{funnelTotalSteps})
                  </div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#10B981] mt-1">
                    {analyticsSummary.completedQuestionsCount}
                    <span className="text-xs font-semibold text-slate-400 ml-1.5">
                      ({analyticsSummary.completionRatePct}%)
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Ka haray dhexda: {analyticsSummary.droppedOffCount} · Celcelis: {analyticsSummary.avgHighestStep}/{funnelTotalSteps}
                  </div>
                </div>

                <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-400">Diray Codsiga Lacagta</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#F59E0B] mt-1">
                    {analyticsSummary.paymentSubmittedCount}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Sugaya: {analyticsSummary.pendingPaymentCount} · Diiday: {analyticsSummary.rejectedPaymentCount}
                  </div>
                </div>

                <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
                  <div className="text-xs font-medium text-slate-400">Lacagta Bixiyey (La Fasaxay)</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#10B981] mt-1">
                    {analyticsSummary.paidApprovedCount}
                    <span className="text-xs font-semibold text-slate-400 ml-1.5">
                      ({analyticsSummary.paidConversionPct}%)
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Boqolkiiba inta soo booqatay ee iibsatay
                  </div>
                </div>
              </div>

              {/* Dynamic Drop-Off Funnel */}
              <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-base font-bold text-[#F8FAFC]">
                      Heerka Su’aalaha Ilaa Inta La Gaaray (Step 1 → Step {funnelTotalSteps})
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Waxay ku tusaysaa su’aal kasta inta qof ee soo gaartay iyo halka dadku ugu badan yihiin inay ka haraan.
                    </p>
                  </div>
                </div>

                {analyticsLoading && funnelSteps.length === 0 ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3, 4].map((r) => (
                      <div key={r} className="h-8 rounded-lg bg-[#0F1E2E]/60 animate-pulse" />
                    ))}
                  </div>
                ) : funnelSteps.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4">Weli xog booqasho ah lama diiwaangelin.</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5">
                    {funnelSteps.map((s) => (
                      <div key={s.step} className="bg-[#0F1E2E]/70 border border-slate-800 rounded-lg px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                          <span className="font-semibold text-[#F8FAFC] truncate">
                            <span className="font-mono-tabular text-[#10B981] mr-1.5">
                              {s.step}/{funnelTotalSteps}
                            </span>
                            {s.label}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-slate-300 shrink-0">
                            <strong className="text-[#F8FAFC]">{s.reachedCount}</strong> ({s.reachPct}%)
                            {s.stoppedHereCount > 0 && (
                              <span className="text-[#F59E0B] ml-1.5">· {s.stoppedHereCount} halkan ku haray</span>
                            )}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              s.step === funnelTotalSteps ? 'bg-[#F59E0B]' : 'bg-[#10B981]'
                            }`}
                            style={{ width: `${Math.max(s.reachedCount > 0 ? 3 : 0, s.reachPct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Per-Visitor Activity Table */}
              <div className="bg-[#152639] border border-slate-700/60 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-700/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-[#0F1E2E] rounded-lg overflow-x-auto">
                    {(
                      [
                        ['ALL', 'Dhammaan'],
                        ['DEMO_VIEWED', 'Demo Fiiriyey'],
                        ['COMPLETED', 'Dhammeeyey Su’aalaha'],
                        ['DROPPED', 'Ka Haray Su’aalaha'],
                        ['PAID', 'Lacagta Bixiyey'],
                        ['SUBMITTED_UNPAID', 'Diray — Aan La Fasaxin'],
                      ] as Array<[VisitorFilter, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setVisitorFilter(key)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                          visitorFilter === key
                            ? 'bg-[#152639] text-[#F8FAFC] border border-slate-700'
                            : 'text-slate-400 hover:text-[#F8FAFC]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={visitorSearch}
                      onChange={(e) => setVisitorSearch(e.target.value)}
                      placeholder="Raadi magac, lambar, tallaabo..."
                      className="w-full sm:w-64 bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-lg pl-8 pr-3 py-2 text-xs text-[#F8FAFC] outline-none"
                    />
                  </div>
                </div>

                {analyticsLoading && visitors.length === 0 ? (
                  <div className="p-6 space-y-3">
                    {[1, 2, 3].map((row) => (
                      <div key={row} className="h-11 rounded-lg bg-[#0F1E2E]/60 animate-pulse" />
                    ))}
                  </div>
                ) : visitors.length === 0 ? (
                  <div className="p-10 text-center">
                    <BarChart3 className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                    <div className="text-sm font-bold text-[#F8FAFC]">Weli booqasho ku jirta liiskaan lama helin</div>
                    <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                      Marka qof soo booqdo bogga su’aalaha, tallaabo kasta oo uu gaaro, dhammaystirka su’aalaha, iyo xaaladda lacag-bixintiisa halkaan ayaad si toos ah uga arki doontaa.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#0F1E2E]/70 border-b border-slate-700/60 text-slate-400">
                          <th className="py-3 px-4 font-semibold whitespace-nowrap">Booqde &amp; Waqti</th>
                          <th className="py-3 px-4 font-semibold whitespace-nowrap">Ilaa Intee Gaaray</th>
                          <th className="py-3 px-4 font-semibold whitespace-nowrap">Ka Wada Jawaabay?</th>
                          <th className="py-3 px-4 font-semibold whitespace-nowrap">Yoolka &amp; Xirmada</th>
                          <th className="py-3 px-4 font-semibold whitespace-nowrap">Lacagta Ma Bixiyey?</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {visitors.map((v) => (
                          <tr key={v.session_id} className="hover:bg-slate-800/35 transition-colors">
                            <td className="py-3 px-4 align-middle">
                              <div className="flex items-center gap-2 font-semibold text-[#F8FAFC]">
                                {v.device_type === 'mobile' || v.device_type === 'tablet' ? (
                                  <Smartphone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                ) : (
                                  <Monitor className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                <span>{v.customer_name || 'Booqde aan magac gelin'}</span>
                                {v.demo_viewed && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[10px] font-bold">
                                    <Eye className="w-3 h-3" />
                                    Demo
                                  </span>
                                )}
                              </div>
                              <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                                {formatDateTime(v.last_active_at)}
                                {v.sender_phone ? ` · ${v.sender_phone}` : ''}
                              </div>
                            </td>

                            <td className="py-3 px-4 align-middle">
                              <div className="flex items-center gap-2">
                                <span className="font-mono-tabular font-bold text-[#F59E0B]">
                                  {v.highest_step}/{v.total_steps}
                                </span>
                                <span className="text-slate-200">{v.last_step_label}</span>
                              </div>
                              <div className="w-32 h-1.5 rounded-full bg-slate-800 mt-1.5 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    v.completed_questions ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                                  }`}
                                  style={{
                                    width: `${Math.min(100, Math.round((v.highest_step / v.total_steps) * 100))}%`,
                                  }}
                                />
                              </div>
                            </td>

                            <td className="py-3 px-4 align-middle whitespace-nowrap">
                              {v.completed_questions ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#10B981]/15 text-[#10B981] font-bold text-[11px]">
                                  <Check className="w-3 h-3" />
                                  Haa — Wuu Dhammeeyey
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 font-semibold text-[11px]">
                                  Maya — Wuu Ka Haray
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-4 align-middle whitespace-nowrap">
                              <div className="text-[#F8FAFC] font-medium">
                                {GOAL_LABELS[v.goal] || (v.goal ? v.goal : 'Weli ma dooran')}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {v.plan_id ? (PLAN_LABELS[v.plan_id] || v.plan_id) : 'Xirmo lama dooran'}
                              </div>
                            </td>

                            <td className="py-3 px-4 align-middle whitespace-nowrap">
                              {v.payment_status === 'APPROVED' ? (
                                <div>
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#10B981]/15 text-[#10B981] font-bold text-[11px]">
                                    <Check className="w-3 h-3" />
                                    Bixiyey {v.amount_usd ? `($${v.amount_usd})` : ''}
                                  </span>
                                  {v.order_reference_id && (
                                    <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                                      {v.order_reference_id}
                                    </div>
                                  )}
                                </div>
                              ) : v.payment_status === 'PENDING_VERIFICATION' ? (
                                <div>
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F59E0B]/15 text-[#F59E0B] font-bold text-[11px]">
                                    <Clock className="w-3 h-3" />
                                    Diray — Sugaya Xaqiijin
                                  </span>
                                  {v.order_reference_id && (
                                    <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                                      {v.order_reference_id}
                                    </div>
                                  )}
                                </div>
                              ) : v.payment_status === 'REJECTED' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-500/15 text-red-300 font-bold text-[11px]">
                                  La Diiday
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[11px]">Ma Dirin Lacag</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : section === 'live_chat' ? (
            <div className="space-y-4">
              <div className="bg-[#152639] border border-slate-700/70 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#F8FAFC]">Wada-hadalka Live Chat &amp; Su’aalaha Dadka</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Arag dhammaan wada-hadalladii AI-ga iyo su’aalihii ay dadku soo qoreen, kana jawaab si toos ah.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={chatChannelFilter}
                    onChange={(e) => setChatChannelFilter(e.target.value as 'ALL' | 'web' | 'whatsapp')}
                    className="bg-[#0F1E2E] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-[#F8FAFC] outline-none"
                  >
                    <option value="ALL">Dhammaan Channels</option>
                    <option value="web">Web Live Chat</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                  {(['ALL', 'HUMAN_REQUESTED', 'AI_ACTIVE', 'RESOLVED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setChatStatusFilter(st)}
                      className={`px-2.5 py-1.5 rounded-lg font-bold border transition ${
                        chatStatusFilter === st
                          ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                          : 'bg-[#0F1E2E] border-slate-700 text-slate-300'
                      }`}
                    >
                      {st === 'ALL'
                        ? 'Dhammaan'
                        : st === 'HUMAN_REQUESTED'
                          ? 'U Baahan Jawaab'
                          : st === 'AI_ACTIVE'
                            ? 'AI Active'
                            : 'Resolved'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Conversation List */}
                <div className="lg:col-span-4 bg-[#152639] border border-slate-700/70 rounded-xl overflow-hidden flex flex-col max-h-[560px]">
                  <div className="px-4 py-3 border-b border-slate-700/70 text-xs font-bold text-slate-300">
                    Wada-hadallada ({chatConversations.length})
                  </div>
                  <div className="overflow-y-auto divide-y divide-slate-800 flex-1">
                    {chatLoading && chatConversations.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">Waa la soo dejinayaa...</div>
                    ) : chatConversations.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        Weli ma jiraan wada-hadallo ama su’aalo la diiwaangeliyey.
                      </div>
                    ) : (
                      chatConversations.map((c) => {
                        const active = selectedChatId === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => openChatConversation(token, c.id)}
                            className={`w-full text-left px-4 py-3 transition ${
                              active ? 'bg-[#10B981]/15 border-l-2 border-[#10B981]' : 'hover:bg-slate-800/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#F8FAFC] truncate">
                                {c.pass_code || (c.channel === 'whatsapp' ? 'WhatsApp User' : 'Booqde Web')}
                              </span>
                              <span className="text-[10px] font-mono-tabular text-slate-400 shrink-0">
                                {c.message_count ?? 0} fariin
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-1">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                c.handoff_status === 'HUMAN_REQUESTED'
                                  ? 'bg-amber-500/20 text-[#F59E0B]'
                                  : c.handoff_status === 'RESOLVED'
                                    ? 'bg-emerald-500/20 text-[#10B981]'
                                    : 'bg-sky-500/20 text-sky-300'
                              }`}>
                                {c.handoff_status}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {c.last_message_at ? formatDateTime(c.last_message_at) : ''}
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Transcript & Reply Box */}
                <div className="lg:col-span-8 bg-[#152639] border border-slate-700/70 rounded-xl overflow-hidden flex flex-col max-h-[560px]">
                  <div className="px-4 py-3 border-b border-slate-700/70 flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#F8FAFC]">
                      {selectedChatId ? 'Faahfaahinta Wada-hadalka & Su’aalaha' : 'Dooro wada-hadal si aad u akhriso'}
                    </div>
                    {selectedChatId && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateChatStatus('AI_ACTIVE')}
                          className="px-2.5 py-1 rounded-lg bg-[#0F1E2E] border border-slate-700 text-[11px] font-bold text-slate-300 hover:border-sky-400"
                        >
                          U celi AI
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateChatStatus('RESOLVED')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-[11px] font-bold text-[#10B981]"
                        >
                          Xalli (Resolved)
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0F1E2E]/40">
                    {!selectedChatId ? (
                      <div className="py-16 text-center text-xs text-slate-400">
                        <MessageCircle className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                        Dooro qof dhanka bidix ah si aad u aragto dhammaan su’aalihii uu qoray iyo jawaabihii AI-ga.
                      </div>
                    ) : chatMessagesLoading ? (
                      <div className="py-12 text-center text-xs text-slate-400">Soo dejinaya fariimaha...</div>
                    ) : chatMessages.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-400">Fariimo lama helin.</div>
                    ) : (
                      chatMessages.map((m) => {
                        const isUser = m.sender_role === 'user' || m.direction === 'inbound';
                        const isAdmin = m.sender_role === 'admin';
                        return (
                          <div key={m.id} className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}>
                            <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                              isUser
                                ? 'bg-[#1E293B] text-[#F8FAFC] border border-slate-700'
                                : isAdmin
                                  ? 'bg-[#10B981] text-[#0F1E2E] font-medium'
                                  : 'bg-[#0D3B2B] text-[#ECF4EF] border border-[#16A36A]/40'
                            }`}>
                              <div className={`text-[10px] font-bold mb-1 ${isAdmin ? 'text-[#0F1E2E]/80' : 'text-slate-400'}`}>
                                {isUser ? 'Macmiil (Su’aal)' : isAdmin ? 'Maamulka (Admin)' : `FitPlan AI${m.specialist ? ` · ${m.specialist}` : ''}`}
                                {m.created_at ? ` · ${formatDateTime(m.created_at)}` : ''}
                              </div>
                              <div>{m.body}</div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {selectedChatId && (
                    <div className="p-3 border-t border-slate-700/70 flex items-center gap-2 bg-[#152639]">
                      <input
                        type="text"
                        value={chatReplyDraft}
                        onChange={(e) => setChatReplyDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSendChatReply();
                          }
                        }}
                        placeholder="Qor jawaabtaada maamulka..."
                        className="flex-1 bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-3 py-2 text-xs text-[#F8FAFC] outline-none"
                      />
                      <button
                        type="button"
                        disabled={chatReplyBusy || !chatReplyDraft.trim()}
                        onClick={handleSendChatReply}
                        className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-[#0F1E2E] text-xs font-extrabold inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Dir</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : section === 'support' ? (
            <div className="space-y-4">
              <div className="bg-[#152639] border border-slate-700/70 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#F8FAFC]">Codsiyada Adeegga Macaamiisha (Customer Service)</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Maamul codsiyada ka yimid QR Check-in (NEEDS_REVIEW ama 3 dib-u-samayn kadib). Ma jiraan QR tokens oo halkan ka muuqda.</p>
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  {(['ALL', 'NEW', 'IN_PROGRESS', 'RESOLVED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSupportFilter(st)}
                      className={`px-3 py-1.5 rounded-lg font-bold border transition ${
                        supportFilter === st
                          ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                          : 'bg-[#0F1E2E] border-slate-700 text-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {supportLoading ? (
                <div className="bg-[#152639] border border-slate-700/70 rounded-xl p-8 text-center text-sm text-slate-400">
                  Waxaa la soo dejinayaa codsiyada...
                </div>
              ) : serviceRequests.length === 0 ? (
                <div className="bg-[#152639] border border-slate-700/70 rounded-xl p-8 text-center text-sm text-slate-400">
                  Ma jiraan codsiyo adeeg oo hadda yaalla.
                </div>
              ) : (
                <div className="space-y-3">
                  {serviceRequests.map((sr) => {
                    const isEditing = editingRequestId === sr.id;
                    return (
                      <div key={sr.id} className="bg-[#152639] border border-slate-700/70 rounded-xl p-4 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full font-bold ${
                              sr.status === 'RESOLVED'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : sr.status === 'IN_PROGRESS'
                                ? 'bg-blue-500/20 text-blue-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}>
                              {sr.status}
                            </span>
                            <span className="font-bold text-[#F8FAFC]">{sr.customer_name || 'Macmiil'}</span>
                            <span className="font-mono text-slate-400">{sr.pass_code || sr.order_reference_id || '—'}</span>
                            <span className="text-slate-400">{sr.remaining_days ?? 0} maalin haray</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {(sr.pass_code || sr.order_reference_id) && (
                              <button
                                type="button"
                                onClick={() => openCustomer360(sr.pass_code || sr.order_reference_id)}
                                className="px-2.5 py-1 rounded-lg border border-slate-600 text-slate-200 hover:border-[#10B981] font-semibold"
                              >
                                Customer 360
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingRequestId('');
                                } else {
                                  setEditingRequestId(sr.id);
                                  setReqStatusDraft((sr.status as any) || 'IN_PROGRESS');
                                  setReqAdminDraft(sr.assigned_admin || '');
                                  setReqInternalNotesDraft(sr.internal_notes || '');
                                  setReqResolutionNotesDraft(sr.resolution_notes || '');
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#0F1E2E] border border-[#10B981]/50 text-[#10B981] font-bold"
                            >
                              {isEditing ? 'Xir' : 'Maamul'}
                            </button>
                          </div>
                        </div>
                        <div className="text-slate-200">{sr.reason}</div>
                        <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                          <span>La abuuray: {formatDateTime(sr.created_at)}</span>
                          {sr.assigned_admin && <span>Maamule: {sr.assigned_admin}</span>}
                          {sr.whatsapp_launched_at && <span>WhatsApp furmay: {formatDateTime(sr.whatsapp_launched_at)}</span>}
                          {sr.resolved_at && <span>La xalliyay: {formatDateTime(sr.resolved_at)}</span>}
                        </div>
                        {isEditing && (
                          <div className="pt-3 border-t border-slate-700/70 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <select
                              value={reqStatusDraft}
                              onChange={(e) => setReqStatusDraft(e.target.value as any)}
                              className="bg-[#0F1E2E] border border-slate-700 rounded-lg px-3 py-2 text-[#F8FAFC]"
                            >
                              <option value="NEW">NEW</option>
                              <option value="IN_PROGRESS">IN_PROGRESS</option>
                              <option value="RESOLVED">RESOLVED</option>
                            </select>
                            <input
                              type="text"
                              value={reqAdminDraft}
                              onChange={(e) => setReqAdminDraft(e.target.value)}
                              placeholder="Assigned Admin"
                              className="bg-[#0F1E2E] border border-slate-700 rounded-lg px-3 py-2 text-[#F8FAFC]"
                            />
                            <textarea
                              rows={2}
                              value={reqInternalNotesDraft}
                              onChange={(e) => setReqInternalNotesDraft(e.target.value)}
                              placeholder="Qoraallo gudaha ah (Internal notes)"
                              className="bg-[#0F1E2E] border border-slate-700 rounded-lg px-3 py-2 text-[#F8FAFC]"
                            />
                            <textarea
                              rows={2}
                              value={reqResolutionNotesDraft}
                              onChange={(e) => setReqResolutionNotesDraft(e.target.value)}
                              placeholder="Qoraalka xalka (Resolution notes)"
                              className="bg-[#0F1E2E] border border-slate-700 rounded-lg px-3 py-2 text-[#F8FAFC]"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveServiceRequest(sr.id)}
                              className="sm:col-span-2 py-2 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] font-extrabold"
                            >
                              Kaydi Isbeddelka
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : section === 'referrals' ? (
            <div className="space-y-6">
              {/* Main Direct Links Box (Home Page & Direct Social Ad Link) */}
              <div className="bg-[#152639] border border-[#10B981]/35 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#F8FAFC]">
                    Linkiyada Rasmiga ah ee FitPlan (Home Page &amp; Xayeysiinta Tooska Ah)
                  </h2>
                  <p className="text-xs text-slate-300 mt-1">
                    Adeegso labadan linki marka aad adigu xayeysiis samaynayso, ama u samee linki gaar ah qof kasta oo kuu xayeysiinaya hoosta si aad u xisaabiso inta soo raacday &amp; inta iibsatay.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="bg-[#0F1E2E] border border-slate-700 rounded-xl p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#10B981]">1. Linkiga Xayeysiinta Social Media (Toos Onboard &amp; Su’aalo)</span>
                    </div>
                    <div className="font-mono text-xs text-slate-200 break-all bg-[#132436] px-3 py-2 rounded-lg border border-slate-800">
                      {typeof window !== 'undefined' ? `${window.location.origin}/?start=1` : '/?start=1'}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyLink(
                          typeof window !== 'undefined' ? `${window.location.origin}/?start=1` : '/?start=1',
                          'direct_ad'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] font-bold text-xs transition"
                    >
                      {copiedKey === 'direct_ad' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'direct_ad' ? 'Waa La Koobiyeeyey' : 'Koobiyee Linkiga Xayeysiinta'}</span>
                    </button>
                  </div>

                  <div className="bg-[#0F1E2E] border border-slate-700 rounded-xl p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#F59E0B]">2. Linkiga Home Page-ka (Faahfaahin, Tusaale &amp; Qiimo)</span>
                    </div>
                    <div className="font-mono text-xs text-slate-200 break-all bg-[#132436] px-3 py-2 rounded-lg border border-slate-800">
                      {typeof window !== 'undefined' ? `${window.location.origin}/` : '/'}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyLink(
                          typeof window !== 'undefined' ? `${window.location.origin}/` : '/',
                          'direct_home'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F59E0B] hover:bg-amber-400 text-[#0F1E2E] font-bold text-xs transition"
                    >
                      {copiedKey === 'direct_home' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'direct_home' ? 'Waa La Koobiyeeyey' : 'Koobiyee Linkiga Home Page'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Referral Stats & Create Partner Form */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleSaveReferralPartner}
                  className="lg:col-span-5 bg-[#152639] border border-slate-700/60 rounded-xl p-5 space-y-3.5"
                >
                  <div className="flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#10B981]" />
                    <h2 className="text-base font-bold text-[#F8FAFC]">Samee Linki Qof Xayeysiinaya</h2>
                  </div>
                  <p className="text-xs text-slate-400">
                    Qof kasta oo aad xayeysiin u dhiibto u samee koodh gaar ah. Nidaamku si toos ah ayuu u xisaabinayaa inta soo booqatay iyo inta lacagta bixisay.
                  </p>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1" htmlFor="refNameInp">
                      Magaca Qofka / Barta (tusaale: Axmed TikTok)
                    </label>
                    <input
                      id="refNameInp"
                      type="text"
                      value={refNameDraft}
                      onChange={(e) => {
                        const v = e.target.value;
                        setRefNameDraft(v);
                        if (!refCodeDraft) {
                          // keep explicit or allow auto-fill visually via placeholder
                        }
                      }}
                      placeholder="Axmed TikTok"
                      className="w-full bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-3.5 py-2 text-sm text-[#F8FAFC] outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1" htmlFor="refCodeInp">
                        Koodhka Linkiga (Ref)
                      </label>
                      <input
                        id="refCodeInp"
                        type="text"
                        value={refCodeDraft}
                        onChange={(e) => setRefCodeDraft(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                        placeholder="axmed"
                        className="w-full font-mono bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-3.5 py-2 text-sm text-[#F8FAFC] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1" htmlFor="refCommInp">
                        Saamiga (%)
                      </label>
                      <input
                        id="refCommInp"
                        type="number"
                        min={0}
                        max={70}
                        value={refCommissionDraft}
                        onChange={(e) => setRefCommissionDraft(e.target.value)}
                        className="w-full font-mono-tabular bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-3.5 py-2 text-sm text-[#F8FAFC] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1" htmlFor="refPhoneInp">
                      Lambarka Telefoonka (ikhtiyaari)
                    </label>
                    <input
                      id="refPhoneInp"
                      type="text"
                      value={refPhoneDraft}
                      onChange={(e) => setRefPhoneDraft(e.target.value)}
                      placeholder="061XXXXXXX"
                      className="w-full font-mono-tabular bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-xl px-3.5 py-2 text-sm text-[#F8FAFC] outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingReferral}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] font-bold text-sm transition disabled:opacity-60"
                  >
                    {savingReferral ? 'Waa la samaynayaa...' : 'Abuur Linkiga Xayeysiinta'}
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-3.5">
                      <div className="text-[11px] text-slate-400">Linkiyada Firfircoon</div>
                      <div className="font-mono-tabular text-xl font-bold text-[#F8FAFC] mt-1">
                        {referralsSummary.totalPartners}
                      </div>
                    </div>
                    <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-3.5">
                      <div className="text-[11px] text-slate-400">Dadka Soo Raacay</div>
                      <div className="font-mono-tabular text-xl font-bold text-[#F59E0B] mt-1">
                        {referralsSummary.totalReferralVisits}
                      </div>
                    </div>
                    <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-3.5">
                      <div className="text-[11px] text-slate-400">Dadka Iibsaday</div>
                      <div className="font-mono-tabular text-xl font-bold text-[#10B981] mt-1">
                        {referralsSummary.totalReferralPaid}
                      </div>
                    </div>
                    <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-3.5">
                      <div className="text-[11px] text-slate-400">Dakhliga Linkiyada</div>
                      <div className="font-mono-tabular text-xl font-bold text-[#F8FAFC] mt-1">
                        ${referralsSummary.totalReferralRevenueUsd}
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#152639] border border-slate-700/60 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-700/60 flex items-center justify-between">
                      <span className="text-sm font-bold text-[#F8FAFC]">Xisaabinta Xayeysiinta (Link kasta)</span>
                    </div>

                    {referralsLoading && referralPartners.length === 0 ? (
                      <div className="p-6 space-y-2.5">
                        {[1, 2].map((i) => (
                          <div key={i} className="h-12 rounded-lg bg-[#0F1E2E]/60 animate-pulse" />
                        ))}
                      </div>
                    ) : referralPartners.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400">
                        Weli lama abuurin linki xayeysiin ah. Ka abuur dhanka bidix si aad u bilowdo xisaabinta!
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800">
                        {referralPartners.map((rp) => {
                          const origin = typeof window !== 'undefined' ? window.location.origin : '';
                          const adUrl = `${origin}/?start=1&ref=${encodeURIComponent(rp.code)}`;
                          const homeUrl = `${origin}/?ref=${encodeURIComponent(rp.code)}`;
                          const convRate =
                            rp.visitsCount > 0 ? Math.round((rp.paidOrdersCount / rp.visitsCount) * 100) : 0;
                          return (
                            <div key={rp.code} className="p-4 space-y-2.5 hover:bg-slate-800/30 transition">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-sm text-[#F8FAFC]">{rp.name}</span>
                                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[#0F1E2E] border border-slate-700 text-[#10B981]">
                                      ref={rp.code}
                                    </span>
                                    {rp.commissionPct > 0 && (
                                      <span className="text-[11px] text-[#F59E0B] font-semibold">
                                        {rp.commissionPct}% saami
                                      </span>
                                    )}
                                  </div>
                                  {rp.phone && (
                                    <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                                      Tel: {rp.phone}
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center gap-2">
                                  {rp.registered && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteReferralPartner(rp.code)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/10 transition"
                                      title="Tirtir"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs bg-[#0F1E2E]/70 rounded-lg p-2.5">
                                <div>
                                  <div className="text-[10px] text-slate-400">Soo Galay</div>
                                  <div className="font-mono-tabular font-bold text-[#F8FAFC]">{rp.visitsCount}</div>
                                </div>
                                <div>
                                  <div className="text-[10px] text-slate-400">Dhammeeyay Su’aalaha</div>
                                  <div className="font-mono-tabular font-bold text-[#10B981]">{rp.completedQuestionsCount}</div>
                                </div>
                                <div>
                                  <div className="text-[10px] text-slate-400">Iibsaday (Paid)</div>
                                  <div className="font-mono-tabular font-bold text-[#10B981]">
                                    {rp.paidOrdersCount} ({convRate}%)
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[10px] text-slate-400">Dakhliga</div>
                                  <div className="font-mono-tabular font-bold text-[#F8FAFC]">${rp.revenueUsd}</div>
                                </div>
                                <div>
                                  <div className="text-[10px] text-slate-400">Saamiga Qofka</div>
                                  <div className="font-mono-tabular font-bold text-[#F59E0B]">${rp.commissionUsd}</div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleCopyLink(adUrl, `ad_${rp.code}`)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10B981]/15 border border-[#10B981]/40 text-[#10B981] hover:bg-[#10B981] hover:text-[#0F1E2E] font-bold text-[11px] transition"
                                >
                                  {copiedKey === `ad_${rp.code}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                  <span>{copiedKey === `ad_${rp.code}` ? 'Koobiyey!' : 'Koobiyee Ad Link (?start=1&ref=...)'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyLink(homeUrl, `home_${rp.code}`)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F1E2E] border border-slate-700 text-slate-200 hover:border-[#F59E0B] hover:text-[#F59E0B] font-bold text-[11px] transition"
                                >
                                  {copiedKey === `home_${rp.code}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                  <span>{copiedKey === `home_${rp.code}` ? 'Koobiyey!' : 'Koobiyee Home Link (?ref=...)'}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : section === 'campaign' ? (
            <AdminCampaignManager token={token} refreshSignal={monitorRefreshTick} />
          ) : section === 'monitor' ? (
            <AdminSubscriberMonitor token={token} refreshSignal={monitorRefreshTick} />
          ) : section === 'customers' ? (
            <div className="space-y-4">
              {/* Active Customers KPI Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-[#152639] border border-slate-700/60 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-400">Active Hadda</div>
                  <div className="text-2xl font-extrabold font-mono-tabular text-[#10B981] mt-1">
                    {activeCustomersData.activeCount}
                  </div>
                </div>
                <div className="bg-[#152639] border border-amber-500/30 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-400">Dhacaya (≤7 Bari)</div>
                  <div className="text-2xl font-extrabold font-mono-tabular text-[#F59E0B] mt-1">
                    {activeCustomersData.expiringCount}
                  </div>
                </div>
                <div className="bg-[#152639] border border-red-500/30 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-400">Xirmada Dhacday</div>
                  <div className="text-2xl font-extrabold font-mono-tabular text-red-400 mt-1">
                    {activeCustomersData.expiredCount}
                  </div>
                </div>
                <div className="bg-[#152639] border border-sky-500/30 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-400">Email Ku Xiran</div>
                  <div className="text-2xl font-extrabold font-mono-tabular text-sky-300 mt-1">
                    {activeCustomersData.emailLinkedCount}
                  </div>
                </div>
              </div>

              <div className="bg-[#152639] border border-slate-700/60 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-700/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-[#0F1E2E] rounded-lg overflow-x-auto">
                    {(
                      [
                        ['ALL', `Dhammaan (${activeCustomersData.items.length})`],
                        ['ACTIVE', 'Active'],
                        ['EXPIRING', '≤7 Bari'],
                        ['EXPIRED', 'Dhacay'],
                        ['WITH_EMAIL', 'Leh Email'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setActiveCustomerFilter(key)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                          activeCustomerFilter === key
                            ? 'bg-[#152639] text-[#F8FAFC] border border-slate-700'
                            : 'text-slate-400 hover:text-[#F8FAFC]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Raadi magac, email, lambar ama QR..."
                      className="w-full sm:w-64 bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-lg pl-8 pr-3 py-2 text-xs text-[#F8FAFC] outline-none"
                    />
                  </div>
                </div>

                {dataLoading && activeCustomersData.filtered.length === 0 ? (
                  <div className="p-6 space-y-3">
                    {[1, 2, 3].map((row) => (
                      <div key={row} className="h-11 rounded-lg bg-[#0F1E2E]/60 animate-pulse" />
                    ))}
                  </div>
                ) : activeCustomersData.filtered.length === 0 ? (
                  <div className="p-10 text-center">
                    <Users className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                    <div className="text-sm font-bold text-[#F8FAFC]">Macmiil active ah lama helin</div>
                    <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                      Marka lacag-bixin la xaqiijiyo, macmiilku halkaan ayuu si toos ah uga soo muuqanayaa iyadoo la arkayo email-kiisa iyo inta bari ee u dhiman.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#0F1E2E]/70 border-b border-slate-700/60 text-slate-400">
                          <th className="py-3 px-4 font-semibold whitespace-nowrap">Macmiilka</th>
                          <th className="py-3 px-4 font-semibold whitespace-nowrap">Email &amp; Telefoon</th>
                          <th className="py-3 px-4 font-semibold whitespace-nowrap">Xirmada &amp; QR</th>
                          <th className="py-3 px-4 font-semibold whitespace-nowrap">Maalmaha Haray</th>
                          <th className="py-3 px-4 font-semibold whitespace-nowrap">Xaaladda</th>
                          <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Ficil</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {activeCustomersData.filtered.map(({ order, totalDays, remainingDays, pct, state }) => {
                          const waUrl = buildSafeWhatsAppUrl(order.sender_phone, order.customer_name, remainingDays);
                          return (
                            <tr key={order.id} className="hover:bg-slate-800/35 transition-colors">
                              <td className="py-3 px-4 align-middle">
                                <div className="font-bold text-[#F8FAFC]">{order.customer_name}</div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {GOAL_LABELS[order.goal] || 'Qorshe FitPlan'}
                                </div>
                              </td>

                              <td className="py-3 px-4 align-middle whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5 text-[11px]">
                                  <Mail className={`w-3.5 h-3.5 ${order.customer_email ? 'text-sky-300' : 'text-slate-500'}`} />
                                  <span className={order.customer_email ? 'text-sky-200 font-semibold' : 'text-slate-500'}>
                                    {order.customer_email || 'Email lama gelin'}
                                  </span>
                                </div>
                                <div className="font-mono-tabular text-[11px] text-[#F59E0B] font-bold mt-0.5">
                                  {order.sender_phone}
                                </div>
                              </td>

                              <td className="py-3 px-4 align-middle whitespace-nowrap">
                                <div className="font-semibold text-[#F8FAFC]">
                                  {PLAN_LABELS[order.plan_id] || order.plan_id} · <span className="font-mono-tabular">${order.amount_usd}</span>
                                </div>
                                <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                                  QR: <span className="text-[#F59E0B] font-bold">{order.pass_code || '—'}</span>
                                </div>
                              </td>

                              <td className="py-3 px-4 align-middle min-w-[160px]">
                                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular mb-1">
                                  <span className={`font-extrabold ${
                                    state === 'EXPIRED'
                                      ? 'text-red-400'
                                      : state === 'EXPIRING'
                                        ? 'text-[#F59E0B]'
                                        : 'text-[#10B981]'
                                  }`}>
                                    {remainingDays} / {totalDays} bari
                                  </span>
                                  <span className="text-slate-400">{formatExpiryDate(order.pass_expires_at)}</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-[#0F1E2E] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      state === 'EXPIRED'
                                        ? 'bg-red-500'
                                        : state === 'EXPIRING'
                                          ? 'bg-[#F59E0B]'
                                          : 'bg-[#10B981]'
                                    }`}
                                    style={{ width: `${Math.max(state === 'EXPIRED' ? 0 : 4, pct)}%` }}
                                  />
                                </div>
                              </td>

                              <td className="py-3 px-4 align-middle whitespace-nowrap">
                                {state === 'EXPIRED' ? (
                                  <span className="px-2 py-1 rounded-md bg-red-500/15 border border-red-500/40 text-red-300 text-[11px] font-bold">
                                    Dhacay
                                  </span>
                                ) : state === 'EXPIRING' ? (
                                  <span className="px-2 py-1 rounded-md bg-amber-500/15 border border-amber-500/40 text-[#F59E0B] text-[11px] font-bold">
                                    Ku dhow ({remainingDays}b)
                                  </span>
                                ) : (
                                  <span className="px-2 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-[#10B981] text-[11px] font-bold">
                                    Active
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openCustomer360(order.pass_code || order.reference_id)}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-600 hover:border-[#10B981] text-slate-200 font-semibold text-xs transition whitespace-nowrap shrink-0"
                                  >
                                    360 / Xogta
                                  </button>
                                  {waUrl && (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2.5 py-1.5 rounded-lg bg-[#10B981]/15 border border-[#10B981]/40 hover:bg-[#10B981]/25 text-[#10B981] font-bold text-xs inline-flex items-center gap-1 transition whitespace-nowrap shrink-0"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      <span>WhatsApp</span>
                                    </a>
                                  )}
                                </div>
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
          ) : (
            <div className="bg-[#152639] border border-slate-700/60 rounded-xl overflow-hidden">
              {/* Filter Toolbar */}
              <div className="p-4 border-b border-slate-700/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#0F1E2E] rounded-lg overflow-x-auto">
                  {(
                    [
                      ['ALL', 'Dhammaan'],
                      ['PENDING_VERIFICATION', 'Sugaya Xaqiijin'],
                      ['APPROVED', 'La Fasaxay'],
                      ['REJECTED', 'La Diiday'],
                      ['REFUNDED', 'Lacag la Celiyey'],
                      ['REVERSED', 'Dib loo Rogay'],
                    ] as Array<[StatusFilter, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusFilter(key)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                        statusFilter === key
                          ? 'bg-[#152639] text-[#F8FAFC] border border-slate-700'
                          : 'text-slate-400 hover:text-[#F8FAFC]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <select
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value as MethodFilter)}
                    aria-label="Kala saar qaabka bixinta"
                    className="bg-[#0F1E2E] border border-slate-700 rounded-lg px-3 py-2 text-xs text-[#F8FAFC] outline-none"
                  >
                    <option value="ALL">Dhammaan Qaababka</option>
                    <option value="manual">Manual Payment</option>
                    <option value="evc_api">EVC Plus API</option>
                  </select>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Raadi lambar, magac ama tixraac..."
                      className="w-full sm:w-64 bg-[#0F1E2E] border border-slate-700 focus:border-[#10B981] rounded-lg pl-8 pr-3 py-2 text-xs text-[#F8FAFC] outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Orders Table */}
              {dataLoading && displayedOrders.length === 0 ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3].map((row) => (
                    <div key={row} className="h-11 rounded-lg bg-[#0F1E2E]/60 animate-pulse" />
                  ))}
                </div>
              ) : displayedOrders.length === 0 ? (
                <div className="p-10 text-center">
                  <Clock className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                  <div className="text-sm font-bold text-[#F8FAFC]">Weli dalab lacag-bixin ah lama helin</div>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    Marka macmiilku uu soo diro lambarka uu lacagta ka soo diray (Manual) ama uu adeegsado EVC API, halkaan ayuu si toos ah uga soo muuqanayaa si aad u xaqiijiso.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#0F1E2E]/70 border-b border-slate-700/60 text-slate-400">
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Tixraac &amp; Waqti</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Macmiilka</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Lambarka Laga Soo Diray</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Qaabka &amp; Xirmada</th>
                        <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Qiimaha</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Xaaladda</th>
                        <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Ficil</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {displayedOrders.map((order) => {
                        const isBusy = actionBusyRef === order.reference_id;
                        const isRejectOpen = rejectingRef === order.reference_id;
                        const isRefundOpen = refundingRef === order.reference_id;
                        const isDeleteConfirm = deletingRef === order.reference_id;

                        return (
                          <React.Fragment key={order.id}>
                            <tr className="hover:bg-slate-800/35 transition-colors">
                              <td className="py-3 px-4 align-middle whitespace-nowrap">
                                <div className="font-mono-tabular font-semibold text-[#F8FAFC]">
                                  {order.reference_id}
                                </div>
                                <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                                  {formatDateTime(order.created_at)}
                                </div>
                              </td>

                              <td className="py-3 px-4 align-middle">
                                <div className="font-semibold text-[#F8FAFC]">{order.customer_name}</div>
                                {order.customer_email && (
                                  <div className="text-[11px] text-sky-300 font-medium mt-0.5">{order.customer_email}</div>
                                )}
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {GOAL_LABELS[order.goal] || 'Qorshe FitPlan'}
                                  {order.customer_note ? ` · ${order.customer_note}` : ''}
                                </div>
                              </td>

                              <td className="py-3 px-4 align-middle whitespace-nowrap">
                                <div className="font-mono-tabular text-sm font-bold text-[#F59E0B]">
                                  {order.sender_phone}
                                </div>
                                <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                                  Loo diray: {order.receiver_number}
                                </div>
                              </td>

                              <td className="py-3 px-4 align-middle whitespace-nowrap">
                                <div className="font-semibold text-[#F8FAFC]">
                                  {order.payment_method === 'manual' ? 'Manual Payment' : 'EVC Plus API'}
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {PLAN_LABELS[order.plan_id] || order.plan_id}
                                </div>
                              </td>

                              <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                                <span className="font-mono-tabular text-sm font-bold text-[#F8FAFC]">
                                  ${order.amount_usd}
                                </span>
                              </td>

                              <td className="py-3 px-4 align-middle whitespace-nowrap">
                                {order.status === 'APPROVED' ? (
                                  <div>
                                    <span className="text-xs font-bold text-[#10B981]">La Fasaxay</span>
                                    {order.pass_code && (
                                      <div className="font-mono-tabular text-[11px] text-slate-300 mt-0.5">
                                        QR: <span className="text-[#F59E0B] font-bold">{order.pass_code}</span> · {order.pass_remaining_days ?? 0}d ({order.pass_recalibrations_used ?? 0}/{order.pass_max_recalibrations ?? 6} FitPlan)
                                      </div>
                                    )}
                                  </div>
                                ) : order.status === 'REFUNDED' || order.status === 'REVERSED' ? (
                                  <div>
                                    <span className="text-xs font-bold text-purple-300">
                                      {order.status === 'REFUNDED' ? 'Lacag la Celiyey' : 'Dib loo Rogay'}
                                    </span>
                                    {order.rejection_reason && (
                                      <div className="text-[11px] text-slate-400 max-w-[180px] truncate mt-0.5">
                                        {order.rejection_reason}
                                      </div>
                                    )}
                                  </div>
                                ) : order.status === 'REJECTED' ? (
                                  <div>
                                    <span className="text-xs font-bold text-red-400">La Diiday</span>
                                    {order.rejection_reason && (
                                      <div className="text-[11px] text-slate-400 max-w-[180px] truncate mt-0.5">
                                        {order.rejection_reason}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div>
                                    <span className="text-xs font-bold text-[#F59E0B]">Sugaya Xaqiijin</span>
                                    {order.gateway_state && (
                                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                        {order.gateway_state}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>

                              <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openCustomer360(order.pass_code || order.reference_id)}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-600 hover:border-[#10B981] text-slate-200 font-semibold text-xs transition whitespace-nowrap shrink-0"
                                  >
                                    360 / Taariikh
                                  </button>

                                  {order.status === 'PENDING_VERIFICATION' && order.payment_method === 'evc_api' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleReconcileOrder(order.reference_id)}
                                      className="px-2.5 py-1.5 rounded-lg border border-sky-500/50 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 font-semibold text-xs transition disabled:opacity-50 whitespace-nowrap shrink-0"
                                    >
                                      Hubi Xaaladda
                                    </button>
                                  )}

                                  {order.status !== 'APPROVED' &&
                                    order.status !== 'REFUNDED' &&
                                    order.status !== 'REVERSED' && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleApproveOrder(order.reference_id)}
                                        className="px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0F1E2E] font-bold text-xs inline-flex items-center gap-1 transition disabled:opacity-50 whitespace-nowrap shrink-0"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Xaqiiji &amp; Fasax</span>
                                      </button>
                                    )}

                                  {order.status === 'APPROVED' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => {
                                        setRefundingRef(isRefundOpen ? '' : order.reference_id);
                                        setRejectingRef('');
                                        setRefundMode('refund');
                                        setRefundReasonInput('');
                                        setRefundExecuteGateway(false);
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg border border-purple-500/50 hover:border-purple-400 text-purple-200 hover:bg-purple-500/15 font-semibold text-xs transition whitespace-nowrap shrink-0"
                                    >
                                      Lacag-Celin
                                    </button>
                                  )}

                                  {order.status === 'PENDING_VERIFICATION' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => {
                                        setRejectingRef(isRejectOpen ? '' : order.reference_id);
                                        setRefundingRef('');
                                        setRejectReasonInput('');
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-red-400 text-slate-300 hover:text-red-300 font-semibold text-xs transition whitespace-nowrap shrink-0"
                                    >
                                      Diid
                                    </button>
                                  )}

                                  {order.status !== 'APPROVED' &&
                                    order.status !== 'REFUNDED' &&
                                    order.status !== 'REVERSED' &&
                                    (isDeleteConfirm ? (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDeleteOrder(order.reference_id)}
                                        className="px-2.5 py-1.5 rounded-lg bg-red-500/20 border border-red-500/50 text-red-300 font-bold text-xs transition whitespace-nowrap shrink-0"
                                      >
                                        Tirtir?
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => setDeletingRef(order.reference_id)}
                                        title="Tirtir dalabka"
                                        className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 transition shrink-0"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    ))}
                                </div>
                              </td>
                            </tr>

                            {isRejectOpen && (
                              <tr className="bg-[#0F1E2E]/80">
                                <td colSpan={7} className="px-4 py-3">
                                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                                    <input
                                      type="text"
                                      value={rejectReasonInput}
                                      onChange={(e) => setRejectReasonInput(e.target.value)}
                                      placeholder="Qor sababta diidmada (tusaale: Lambarkan lacag kama imaan)..."
                                      className="flex-1 bg-[#152639] border border-slate-700 focus:border-red-400 rounded-lg px-3 py-2 text-xs text-[#F8FAFC] outline-none"
                                    />
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleRejectOrder(order.reference_id)}
                                        className="px-3.5 py-2 rounded-lg bg-red-500/20 border border-red-500/50 text-red-300 font-bold text-xs whitespace-nowrap"
                                      >
                                        Xaqiiji Diidmada
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setRejectingRef('')}
                                        className="px-3 py-2 rounded-lg border border-slate-700 text-slate-400 text-xs font-semibold whitespace-nowrap"
                                      >
                                        Ka Noqo
                                      </button>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}

                            {isRefundOpen && (
                              <tr className="bg-[#0F1E2E]/85">
                                <td colSpan={7} className="px-4 py-3">
                                  <div className="flex flex-col gap-2.5">
                                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                                      <select
                                        value={refundMode}
                                        onChange={(e) => setRefundMode(e.target.value as 'refund' | 'reversal')}
                                        aria-label="Nooca lacag-celinta"
                                        className="bg-[#152639] border border-slate-700 rounded-lg px-3 py-2 text-xs text-[#F8FAFC] outline-none"
                                      >
                                        <option value="refund">Lacag-Celin (REFUNDED)</option>
                                        <option value="reversal">Dib-u-Rogid (REVERSED)</option>
                                      </select>
                                      <input
                                        type="text"
                                        value={refundReasonInput}
                                        onChange={(e) => setRefundReasonInput(e.target.value)}
                                        placeholder="Qor sababta lacag-celinta ama dib-u-rogidda..."
                                        className="flex-1 bg-[#152639] border border-slate-700 focus:border-purple-400 rounded-lg px-3 py-2 text-xs text-[#F8FAFC] outline-none"
                                      />
                                      <div className="flex items-center gap-2 shrink-0">
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleRefundOrder(order.reference_id)}
                                          className="px-3.5 py-2 rounded-lg bg-purple-500/20 border border-purple-500/50 text-purple-200 font-bold text-xs whitespace-nowrap"
                                        >
                                          Xaqiiji &amp; Jooji Furaha
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setRefundingRef('')}
                                          className="px-3 py-2 rounded-lg border border-slate-700 text-slate-400 text-xs font-semibold whitespace-nowrap"
                                        >
                                          Ka Noqo
                                        </button>
                                      </div>
                                    </div>
                                    {order.payment_method === 'evc_api' && order.external_tx_id && (
                                      <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={refundExecuteGateway}
                                          onChange={(e) => setRefundExecuteGateway(e.target.checked)}
                                          className="rounded border-slate-600"
                                        />
                                        <span>Sidoo kale u dir WaafiPay API_REVERSAL (tixraac: {order.external_tx_id})</span>
                                      </label>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Admin-only Customer 360 & History Drawer (Zero QR tokens exposed) */}
      {(customer360Loading || customer360Data) && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setCustomer360Data(null);
              setCustomer360Loading(false);
            }
          }}
        >
          <div className="w-full max-w-3xl max-h-[90vh] bg-[#152639] border border-slate-700 rounded-2xl overflow-hidden flex flex-col text-xs">
            <div className="px-5 py-3.5 border-b border-slate-700 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-[#10B981] uppercase">Customer 360 (Maamulka Keliya)</div>
                <h3 className="text-base font-extrabold text-[#F8FAFC]">
                  {customer360Loading ? 'Waa la soo dejinayaa...' : customer360Data?.customerName || 'Macmiil'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCustomer360Data(null);
                  setCustomer360Loading(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0F1E2E] border border-slate-700 text-slate-300 font-bold"
              >
                Xir
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              {customer360Loading ? (
                <div className="text-center py-8 text-slate-400">Soo saarista xogta Customer 360...</div>
              ) : customer360Data ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div className="bg-[#0F1E2E] border border-slate-700 rounded-xl p-3">
                      <div className="text-slate-400">Telefoon</div>
                      <div className="font-mono font-bold text-[#F59E0B] mt-0.5">{customer360Data.phone || 'Lama hayo (Unavailable)'}</div>
                    </div>
                    <div className="bg-[#0F1E2E] border border-slate-700 rounded-xl p-3">
                      <div className="text-slate-400">Email</div>
                      <div className="font-semibold text-sky-300 mt-0.5 truncate">{customer360Data.email || 'Lama gelin'}</div>
                    </div>
                    <div className="bg-[#0F1E2E] border border-slate-700 rounded-xl p-3">
                      <div className="text-slate-400">Pass Code</div>
                      <div className="font-mono font-bold text-[#F8FAFC] mt-0.5">{customer360Data.subscription?.passCode || 'Lama hayo'}</div>
                    </div>
                    <div className="bg-[#0F1E2E] border border-slate-700 rounded-xl p-3">
                      <div className="text-slate-400">Maalmaha Haray</div>
                      <div className="font-bold text-[#10B981] mt-0.5">
                        {customer360Data.subscription ? `${customer360Data.subscription.remainingDays} / ${customer360Data.subscription.totalDays}` : 'Lama hayo'}
                      </div>
                    </div>
                    <div className="bg-[#0F1E2E] border border-slate-700 rounded-xl p-3">
                      <div className="text-slate-400">Dib-u-habaynta</div>
                      <div className="font-bold text-[#F8FAFC] mt-0.5">
                        {customer360Data.subscription ? `${customer360Data.subscription.recalibrationsUsed} / ${customer360Data.subscription.maxRecalibrations}` : 'Lama hayo'}
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#0F1E2E] border border-slate-700 rounded-xl p-3.5 space-y-1.5">
                    <div className="font-bold text-[#10B981]">Profile-kii Asalka Ahaa</div>
                    {customer360Data.profile ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-slate-200">
                        <div>Yoolka: <strong>{customer360Data.profile.goal || 'Lama hayo'}</strong></div>
                        <div>Jinsi: <strong>{customer360Data.profile.gender || 'Lama hayo'}</strong></div>
                        <div>Miisaanka: <strong>{customer360Data.profile.weight || customer360Data.profile.weightKg || 'Lama hayo'}</strong></div>
                        <div>Dhererka: <strong>{customer360Data.profile.height || customer360Data.profile.heightCm || 'Lama hayo'}</strong></div>
                        <div>Dhaqdhaqaaq: <strong>{customer360Data.profile.activityLevel || customer360Data.profile.activity || 'Lama hayo'}</strong></div>
                        <div>DOB: <strong>{customer360Data.profile.dob || customer360Data.profile.birthYear || 'Lama hayo'}</strong></div>
                      </div>
                    ) : (
                      <div className="text-slate-400">Lama hayo (Unavailable)</div>
                    )}
                  </div>

                  <div className="bg-[#0F1E2E] border border-slate-700 rounded-xl p-3.5 space-y-2">
                    <div className="font-bold text-[#F59E0B]">
                      Qorsheyaasha (Active &amp; Archived Versions: {(customer360Data.planVersions || []).length}) · Drafts: {(customer360Data.recalibrationDrafts || []).length} · Workout Logs: {(customer360Data.workoutLogs || []).length}
                    </div>
                    {(customer360Data.timeline || []).length === 0 ? (
                      <div className="text-slate-400">Weli ma jirto taariikh diiwaangashan.</div>
                    ) : (
                      <div className="space-y-1.5 max-h-64 overflow-y-auto">
                        {(customer360Data.timeline as Array<Record<string, string>>).map((ev, idx) => (
                          <div key={idx} className="border-l-2 border-[#10B981]/50 pl-3 py-1">
                            <div className="font-bold text-[#F8FAFC]">{ev.title}</div>
                            <div className="text-slate-300">{ev.detail}</div>
                            <div className="text-[10px] text-slate-500">{formatDateTime(ev.at)}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-400">
                    Ammaanka: Wax QR/Pass token ama fure sir ah halkan lagama soo bandhigo.
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
