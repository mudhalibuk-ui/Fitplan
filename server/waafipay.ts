import crypto from 'node:crypto';

export type WaafiPayEnvironment = 'sandbox' | 'production';

export const WAAFIPAY_ENDPOINTS: Readonly<Record<WaafiPayEnvironment, string>> = Object.freeze({
  sandbox: 'https://sandbox.waafipay.com/asm',
  production: 'https://api.waafipay.net/asm',
});

export const DEFAULT_WAAFIPAY_TIMEOUT_MS = 30_000;
export const MIN_WAAFIPAY_TIMEOUT_MS = 5_000;
export const MAX_WAAFIPAY_TIMEOUT_MS = 60_000;

/**
 * Official Hormuud EVC Plus mobile prefixes in Somalia (each has 9 national digits: prefix + 7 digits).
 * Normalized canonical format for WaafiPay MWALLET_ACCOUNT is 252 + 9 digits (12 digits total, no '+' or '00').
 */
export const HORMUUD_EVC_PREFIXES: readonly string[] = Object.freeze(['61', '77']);

export interface WaafiPayConfigValid {
  configured: true;
  env: WaafiPayEnvironment;
  endpoint: string;
  merchantUid: string;
  apiUserId: string;
  apiKey: string;
  timeoutMs: number;
}

export type WaafiPayConfigErrorCode =
  | 'missing_env'
  | 'invalid_env'
  | 'missing_credentials'
  | 'invalid_timeout';

export interface WaafiPayConfigInvalid {
  configured: false;
  env: WaafiPayEnvironment | null;
  reasonCode: WaafiPayConfigErrorCode;
  message: string;
}

export type WaafiPayConfigResult = WaafiPayConfigValid | WaafiPayConfigInvalid;

export interface WaafiPayEnvSource {
  WAAFIPAY_ENV?: string;
  WAAFIPAY_MERCHANT_UID?: string;
  WAAFIPAY_API_USER_ID?: string;
  WAAFIPAY_API_KEY?: string;
  WAAFIPAY_TIMEOUT_MS?: string;
  WAAFIPAY_TEST_ONLY?: string;
  WAAFIPAY_TEST_PHONE?: string;
  WAAFIPAY_WEBHOOK_SECRET?: string;
  WAAFIPAY_WEBHOOK_MAX_SKEW_SEC?: string;
}

export interface WaafiPayPublicConfigSummary {
  configured: boolean;
  env: WaafiPayEnvironment | 'disabled';
  endpoint: string | null;
  timeoutMs: number;
  reasonCode?: WaafiPayConfigErrorCode;
}

export function isSafeWaafiPayEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return false;
    const normalized = `${parsed.origin}${parsed.pathname}`;
    return normalized === WAAFIPAY_ENDPOINTS.sandbox || normalized === WAAFIPAY_ENDPOINTS.production;
  } catch {
    return false;
  }
}

function parseTimeoutMs(raw: string | undefined): { valid: true; value: number } | { valid: false; message: string } {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { valid: true, value: DEFAULT_WAAFIPAY_TIMEOUT_MS };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, message: 'WAAFIPAY_TIMEOUT_MS must be an integer number of milliseconds.' };
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < MIN_WAAFIPAY_TIMEOUT_MS || parsed > MAX_WAAFIPAY_TIMEOUT_MS) {
    return {
      valid: false,
      message: `WAAFIPAY_TIMEOUT_MS must be between ${MIN_WAAFIPAY_TIMEOUT_MS} and ${MAX_WAAFIPAY_TIMEOUT_MS} ms.`,
    };
  }
  return { valid: true, value: parsed };
}

/**
 * Strictly resolves WaafiPay Sandbox or Production configuration from server environment variables.
 * Never mixes environments and never falls back from production to sandbox (or vice versa).
 */
export function resolveWaafiPayConfig(envSource: WaafiPayEnvSource = process.env): WaafiPayConfigResult {
  const rawEnv = String(envSource.WAAFIPAY_ENV ?? '').trim().toLowerCase();
  if (!rawEnv) {
    return {
      configured: false,
      env: null,
      reasonCode: 'missing_env',
      message: 'WAAFIPAY_ENV is not set. Expected "sandbox" or "production".',
    };
  }
  if (rawEnv !== 'sandbox' && rawEnv !== 'production') {
    return {
      configured: false,
      env: null,
      reasonCode: 'invalid_env',
      message: 'WAAFIPAY_ENV must be strictly "sandbox" or "production".',
    };
  }

  const merchantUid = String(envSource.WAAFIPAY_MERCHANT_UID ?? '').trim();
  const apiUserId = String(envSource.WAAFIPAY_API_USER_ID ?? '').trim();
  const apiKey = String(envSource.WAAFIPAY_API_KEY ?? '').trim();

  if (!merchantUid || !apiUserId || !apiKey) {
    const missing: string[] = [];
    if (!merchantUid) missing.push('WAAFIPAY_MERCHANT_UID');
    if (!apiUserId) missing.push('WAAFIPAY_API_USER_ID');
    if (!apiKey) missing.push('WAAFIPAY_API_KEY');
    return {
      configured: false,
      env: rawEnv,
      reasonCode: 'missing_credentials',
      message: `Missing required WaafiPay credentials: ${missing.join(', ')}.`,
    };
  }

  const timeoutResult = parseTimeoutMs(envSource.WAAFIPAY_TIMEOUT_MS);
  if (!timeoutResult.valid) {
    return {
      configured: false,
      env: rawEnv,
      reasonCode: 'invalid_timeout',
      message: timeoutResult.message,
    };
  }

  const endpoint = WAAFIPAY_ENDPOINTS[rawEnv];
  return {
    configured: true,
    env: rawEnv,
    endpoint,
    merchantUid,
    apiUserId,
    apiKey,
    timeoutMs: timeoutResult.value,
  };
}

/**
 * Returns a non-secret summary safe for logs and admin status views.
 */
export function describeWaafiPayConfig(config: WaafiPayConfigResult): WaafiPayPublicConfigSummary {
  if (!config.configured) {
    return {
      configured: false,
      env: config.env ?? 'disabled',
      endpoint: null,
      timeoutMs: DEFAULT_WAAFIPAY_TIMEOUT_MS,
      reasonCode: config.reasonCode,
    };
  }
  return {
    configured: true,
    env: config.env,
    endpoint: config.endpoint,
    timeoutMs: config.timeoutMs,
  };
}

export interface WaafiPayTestModeStatus {
  /** True only when WAAFIPAY_ENV=production and WAAFIPAY_TEST_ONLY is enabled (or unrecognized/fail-closed). */
  active: boolean;
  /** False when active=true and WAAFIPAY_TEST_PHONE is missing/invalid or flag is malformed (fail closed). */
  valid: boolean;
  /** Canonical normalized Somali EVC phone (252XXXXXXXXX). Never expose to clients, public config, or logs. */
  allowedPhoneNormalized: string | null;
  reasonCode: null | 'invalid_test_only_flag' | 'missing_test_phone' | 'invalid_test_phone';
}

export type WaafiPayTestAccessResult =
  | { allowed: true }
  | {
      allowed: false;
      httpStatus: 403 | 503;
      reasonCode: 'restricted_test_mode' | 'test_mode_not_configured';
      messageSo: string;
      messageEn: string;
    };

/**
 * Resolves temporary single-phone production test mode strictly from server environment variables.
 * Only restricts when WAAFIPAY_ENV=production. Fails closed if enabled with a missing/invalid phone
 * or an unrecognized non-empty WAAFIPAY_TEST_ONLY value.
 */
export function resolveWaafiPayTestMode(
  config: Pick<WaafiPayConfigResult, 'env'> | WaafiPayEnvironment | null,
  envSource: WaafiPayEnvSource = process.env,
): WaafiPayTestModeStatus {
  const effectiveEnv =
    typeof config === 'string'
      ? config
      : config && typeof config === 'object'
        ? config.env
        : String(envSource.WAAFIPAY_ENV ?? '').trim().toLowerCase() === 'production'
          ? 'production'
          : null;

  if (effectiveEnv !== 'production') {
    return {
      active: false,
      valid: true,
      allowedPhoneNormalized: null,
      reasonCode: null,
    };
  }

  const rawFlag = String(envSource.WAAFIPAY_TEST_ONLY ?? '').trim().toLowerCase();
  if (!rawFlag || rawFlag === 'false') {
    return {
      active: false,
      valid: true,
      allowedPhoneNormalized: null,
      reasonCode: null,
    };
  }

  if (rawFlag !== 'true') {
    return {
      active: true,
      valid: false,
      allowedPhoneNormalized: null,
      reasonCode: 'invalid_test_only_flag',
    };
  }

  const rawPhone = String(envSource.WAAFIPAY_TEST_PHONE ?? '').trim();
  if (!rawPhone) {
    return {
      active: true,
      valid: false,
      allowedPhoneNormalized: null,
      reasonCode: 'missing_test_phone',
    };
  }

  const phoneCheck = normalizeSomaliEvcPhone(rawPhone);
  if (!phoneCheck.valid) {
    return {
      active: true,
      valid: false,
      allowedPhoneNormalized: null,
      reasonCode: 'invalid_test_phone',
    };
  }

  return {
    active: true,
    valid: true,
    allowedPhoneNormalized: phoneCheck.normalized,
    reasonCode: null,
  };
}

function timingSafeNormalizedEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Checks whether a customer phone is allowed under active production test mode.
 * Never reveals WAAFIPAY_TEST_PHONE in any response or error message.
 */
export function checkWaafiPayTestPhoneAccess(
  testMode: WaafiPayTestModeStatus,
  customerPhone: unknown,
): WaafiPayTestAccessResult {
  if (!testMode.active) {
    return { allowed: true };
  }
  if (!testMode.valid || !testMode.allowedPhoneNormalized) {
    return {
      allowed: false,
      httpStatus: 503,
      reasonCode: 'test_mode_not_configured',
      messageSo:
        'Adeegga tooska ah ee EVC Plus wuxuu ku jiraa tijaabo xaddidan, balse weli si buuxda looma diyaarin. Fadlan isticmaal habka Manual Payment.',
      messageEn: 'WaafiPay production test mode is enabled without a valid allowed test phone; failing closed.',
    };
  }

  const normalizedCustomer = normalizeSomaliEvcPhone(customerPhone);
  if (!normalizedCustomer.valid || !timingSafeNormalizedEqual(normalizedCustomer.normalized, testMode.allowedPhoneNormalized)) {
    return {
      allowed: false,
      httpStatus: 403,
      reasonCode: 'restricted_test_mode',
      messageSo:
        'Adeegga tooska ah ee EVC Plus wuxuu hadda ku jiraa tijaabo xaddidan oo maamulku wado. Fadlan isticmaal habka Manual Payment.',
      messageEn: 'Direct EVC Plus checkout is currently undergoing restricted testing. Please use Manual Payment.',
    };
  }

  return { allowed: true };
}

/**
 * Returns secret strings (including raw/normalized/local test phone variants) that must be stripped from logs.
 */
export function collectWaafiPayTestPhoneRedactionValues(envSource: WaafiPayEnvSource = process.env): string[] {
  const raw = String(envSource.WAAFIPAY_TEST_PHONE ?? '').trim();
  if (!raw) return [];
  const out = new Set<string>([raw]);
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 7) out.add(digits);
  const norm = normalizeSomaliEvcPhone(raw);
  if (norm.valid) {
    out.add(norm.normalized);
    out.add(norm.localNumber);
    out.add(norm.normalized.slice(3));
  }
  return Array.from(out);
}

export interface EvcPhoneValidResult {
  valid: true;
  normalized: string; // e.g. 252615000000
  localNumber: string; // e.g. 0615000000
  prefix: string; // e.g. 61 or 77
  masked: string; // e.g. 25261****000
}

export type EvcPhoneErrorCode =
  | 'empty'
  | 'invalid_characters'
  | 'unsupported_country_code'
  | 'unsupported_prefix'
  | 'invalid_length';

export interface EvcPhoneInvalidResult {
  valid: false;
  reasonCode: EvcPhoneErrorCode;
  messageSo: string;
  messageEn: string;
}

export type EvcPhoneNormalizationResult = EvcPhoneValidResult | EvcPhoneInvalidResult;

/**
 * Masks a phone number while keeping only a safe prefix/suffix for logs or UI display.
 */
export function maskPhoneForAudit(phone: string): string {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length <= 4) return '****';
  if (digits.length >= 12 && digits.startsWith('252')) {
    return `${digits.slice(0, 5)}****${digits.slice(-3)}`;
  }
  return `${'*'.repeat(Math.min(8, digits.length - 4))}${digits.slice(-4)}`;
}

/**
 * Normalizes a Somali Hormuud EVC Plus number to WaafiPay's canonical format: 252 + 9 digits
 * (no '+', no '00', no spaces or punctuation). Accepts 061..., 61..., 077..., 77..., +252..., 00252..., 252...
 */
export function normalizeSomaliEvcPhone(rawInput: unknown): EvcPhoneNormalizationResult {
  if (rawInput === null || rawInput === undefined) {
    return {
      valid: false,
      reasonCode: 'empty',
      messageSo: 'Fadlan geli lambarkaaga EVC Plus.',
      messageEn: 'Please enter your EVC Plus phone number.',
    };
  }

  const rawText = String(rawInput).trim();
  if (!rawText) {
    return {
      valid: false,
      reasonCode: 'empty',
      messageSo: 'Fadlan geli lambarkaaga EVC Plus.',
      messageEn: 'Please enter your EVC Plus phone number.',
    };
  }

  // Allow only digits, spaces, hyphens, parentheses, and an optional leading '+'
  if (!/^\+?[\d\s\-()]+$/.test(rawText)) {
    return {
      valid: false,
      reasonCode: 'invalid_characters',
      messageSo: 'Lambarka EVC Plus waa inuu ka koobnaadaa lambarro keliya.',
      messageEn: 'Phone number may contain digits and standard formatting characters only.',
    };
  }

  const hadPlus = rawText.startsWith('+');
  let digits = rawText.replace(/\D/g, '');

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
    if (!digits.startsWith('252')) {
      return {
        valid: false,
        reasonCode: 'unsupported_country_code',
        messageSo: 'Fadlan geli lambar Soomaali ah (+252).',
        messageEn: 'Only Somalia (+252) EVC Plus numbers are supported.',
      };
    }
  } else if (hadPlus && !digits.startsWith('252')) {
    return {
      valid: false,
      reasonCode: 'unsupported_country_code',
      messageSo: 'Fadlan geli lambar Soomaali ah (+252).',
      messageEn: 'Only Somalia (+252) EVC Plus numbers are supported.',
    };
  }

  let national = '';
  if (digits.startsWith('252')) {
    national = digits.slice(3);
    // Tolerate a single trunk 0 accidentally typed after +252 (e.g., +252 061...)
    if (national.length === 10 && national.startsWith('0')) {
      national = national.slice(1);
    }
  } else if (digits.startsWith('0')) {
    national = digits.slice(1);
  } else {
    national = digits;
  }

  if (national.length !== 9) {
    return {
      valid: false,
      reasonCode: 'invalid_length',
      messageSo: 'Lambarka EVC Plus waa inuu lahaadaa 9 god oo gudaha ah (tusaale: 0615XXXXXX ama 252615XXXXXX).',
      messageEn: 'Somali EVC Plus number must have 9 national digits (e.g., 0615XXXXXX or 252615XXXXXX).',
    };
  }

  const prefix = national.slice(0, 2);
  if (!HORMUUD_EVC_PREFIXES.includes(prefix)) {
    return {
      valid: false,
      reasonCode: 'unsupported_prefix',
      messageSo: 'Lambarkani ma aha lambar Hormuud EVC Plus ah (061 ama 077).',
      messageEn: 'Only Hormuud EVC Plus prefixes (61 or 77) are supported for direct EVC Plus checkout.',
    };
  }

  const normalized = `252${national}`;
  return {
    valid: true,
    normalized,
    localNumber: `0${national}`,
    prefix,
    masked: maskPhoneForAudit(normalized),
  };
}

export interface WaafiPayPurchaseInput {
  phone: string;
  amountUsd: number;
  referenceId: string;
  invoiceId?: string;
  description: string;
  requestId?: string;
  timestamp?: string;
}

export interface WaafiPayApiPurchasePayload {
  schemaVersion: '1.0';
  requestId: string;
  timestamp: string;
  channelName: 'WEB';
  serviceName: 'API_PURCHASE';
  serviceParams: {
    merchantUid: string;
    apiUserId: string;
    apiKey: string;
    paymentMethod: 'MWALLET_ACCOUNT';
    payerInfo: {
      accountNo: string;
    };
    transactionInfo: {
      referenceId: string;
      invoiceId: string;
      amount: string;
      currency: 'USD';
      description: string;
    };
  };
}

export interface WaafiPayBuildResultSuccess {
  ok: true;
  payload: WaafiPayApiPurchasePayload;
  normalizedPhone: string;
  maskedPhone: string;
  formattedAmount: string;
  referenceId: string;
  invoiceId: string;
  requestId: string;
}

export interface WaafiPayBuildResultFailure {
  ok: false;
  reasonCode: 'invalid_phone' | 'invalid_amount' | 'invalid_reference' | 'invalid_description';
  messageSo: string;
  messageEn: string;
}

export type WaafiPayBuildResult = WaafiPayBuildResultSuccess | WaafiPayBuildResultFailure;

function sanitizeAsciiControl(value: unknown, maxLen: number): string {
  return String(value ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Formats a positive USD amount strictly to 2 decimal places ("5.00", "10.00", "15.00").
 */
export function formatUsdAmount(amount: unknown): string | null {
  const numeric = typeof amount === 'number' ? amount : Number(String(amount ?? '').trim());
  if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 100_000) return null;
  const roundedCents = Math.round(numeric * 100);
  if (roundedCents <= 0) return null;
  return (roundedCents / 100).toFixed(2);
}

/**
 * Builds a strict WaafiPay API_PURCHASE / MWALLET_ACCOUNT request body.
 * Cannot override serviceName, paymentMethod, channelName, or currency.
 */
export function buildApiPurchaseRequest(
  config: WaafiPayConfigValid,
  input: WaafiPayPurchaseInput,
): WaafiPayBuildResult {
  const phoneResult = normalizeSomaliEvcPhone(input.phone);
  if (!phoneResult.valid) {
    return {
      ok: false,
      reasonCode: 'invalid_phone',
      messageSo: phoneResult.messageSo,
      messageEn: phoneResult.messageEn,
    };
  }

  const formattedAmount = formatUsdAmount(input.amountUsd);
  if (!formattedAmount) {
    return {
      ok: false,
      reasonCode: 'invalid_amount',
      messageSo: 'Qiimaha lacag-bixintu ma saxna.',
      messageEn: 'Payment amount must be a valid positive USD value.',
    };
  }

  const referenceId = sanitizeAsciiControl(input.referenceId, 64);
  if (!referenceId || !/^[A-Za-z0-9._-]+$/.test(referenceId)) {
    return {
      ok: false,
      reasonCode: 'invalid_reference',
      messageSo: 'Tixraaca dalabku ma saxna.',
      messageEn: 'referenceId must be non-empty and contain only letters, digits, ".", "_", or "-".',
    };
  }

  const invoiceId = sanitizeAsciiControl(input.invoiceId || referenceId, 64);
  if (!invoiceId || !/^[A-Za-z0-9._-]+$/.test(invoiceId)) {
    return {
      ok: false,
      reasonCode: 'invalid_reference',
      messageSo: 'Tixraaca rasiidhku (invoiceId) ma saxna.',
      messageEn: 'invoiceId must contain only letters, digits, ".", "_", or "-".',
    };
  }

  const description = sanitizeAsciiControl(input.description, 160);
  if (!description) {
    return {
      ok: false,
      reasonCode: 'invalid_description',
      messageSo: 'Faahfaahinta lacag-bixinta waa waajib.',
      messageEn: 'Payment description is required.',
    };
  }

  const requestId = sanitizeAsciiControl(input.requestId || crypto.randomUUID(), 64);
  const timestamp = sanitizeAsciiControl(input.timestamp || new Date().toISOString(), 40);

  return {
    ok: true,
    normalizedPhone: phoneResult.normalized,
    maskedPhone: phoneResult.masked,
    formattedAmount,
    referenceId,
    invoiceId,
    requestId,
    payload: {
      schemaVersion: '1.0',
      requestId,
      timestamp,
      channelName: 'WEB',
      serviceName: 'API_PURCHASE',
      serviceParams: {
        merchantUid: config.merchantUid,
        apiUserId: config.apiUserId,
        apiKey: config.apiKey,
        paymentMethod: 'MWALLET_ACCOUNT',
        payerInfo: {
          accountNo: phoneResult.normalized,
        },
        transactionInfo: {
          referenceId,
          invoiceId,
          amount: formattedAmount,
          currency: 'USD',
          description,
        },
      },
    },
  };
}

export type WaafiPayTransactionStatus =
  | 'APPROVED'
  | 'PENDING'
  | 'DECLINED'
  | 'CANCELLED'
  | 'FAILED'
  | 'MALFORMED'
  | 'AMOUNT_MISMATCH'
  | 'REFERENCE_MISMATCH';

export interface WaafiPayValidationInput {
  httpOk: boolean;
  httpStatus: number;
  body: unknown;
  expectedAmountUsd: number;
  expectedCurrency?: string;
  expectedReferenceId: string;
}

export interface WaafiPayValidationResult {
  status: WaafiPayTransactionStatus;
  /** Strictly true ONLY when every HTTP, responseCode, state, amount, currency, reference, and transactionId check passes. */
  isApproved: boolean;
  httpStatus: number;
  responseCode: string;
  errorCode: string;
  responseMsg: string;
  state: string;
  transactionId: string;
  issuerTransactionId: string;
  referenceId: string;
  txAmount: number | null;
  currency: string;
  merchantCharges: string;
  maskedAccountNo: string;
  safeReasonSo: string;
  safeReasonEn: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseFiniteAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'boolean') return null;
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

function amountsMatchCents(actual: number, expected: number): boolean {
  return Math.round(actual * 100) === Math.round(expected * 100);
}

/**
 * Strictly validates a WaafiPay API_PURCHASE response.
 * IMPORTANT: responseCode "2001" alone NEVER marks a transaction APPROVED.
 */
export function validateWaafiPayPurchaseResponse(input: WaafiPayValidationInput): WaafiPayValidationResult {
  const expectedCurrency = String(input.expectedCurrency || 'USD').trim().toUpperCase();
  const expectedRef = String(input.expectedReferenceId || '').trim();
  const expectedAmount = Number(input.expectedAmountUsd);

  const base: WaafiPayValidationResult = {
    status: 'MALFORMED',
    isApproved: false,
    httpStatus: input.httpStatus,
    responseCode: '',
    errorCode: '',
    responseMsg: '',
    state: '',
    transactionId: '',
    issuerTransactionId: '',
    referenceId: '',
    txAmount: null,
    currency: '',
    merchantCharges: '',
    maskedAccountNo: '',
    safeReasonSo: 'Jawaabta adeegga bixinta ma cadda. Fadlan sug xaqiijin inta aadan mar kale bixin.',
    safeReasonEn: 'Gateway response was malformed or incomplete. Do not retry payment blindly.',
  };

  if (!Number.isFinite(expectedAmount) || expectedAmount <= 0 || !expectedRef) {
    return {
      ...base,
      safeReasonSo: 'Xogta xaqiijinta dalabka gudaha ma dhammaystirna.',
      safeReasonEn: 'Internal expected amount or referenceId is invalid.',
    };
  }

  if (!isPlainObject(input.body)) {
    return base;
  }

  const body = input.body;
  const responseCode = sanitizeAsciiControl(body.responseCode, 24);
  const errorCode = sanitizeAsciiControl(body.errorCode, 32);
  const responseMsg = sanitizeAsciiControl(body.responseMsg, 180);
  const params = isPlainObject(body.params) ? body.params : null;

  const rawState = params ? sanitizeAsciiControl(params.state, 32).toUpperCase() : '';
  const transactionId = params ? sanitizeAsciiControl(params.transactionId, 100) : '';
  const issuerTransactionId = params ? sanitizeAsciiControl(params.issuerTransactionId, 100) : '';
  const returnedRef = params ? sanitizeAsciiControl(params.referenceId, 100) : '';
  const txAmount = params ? parseFiniteAmount(params.txAmount) : null;
  const currency = params && params.currency !== undefined ? sanitizeAsciiControl(params.currency, 12).toUpperCase() : '';
  const merchantCharges = params && params.merchantCharges !== undefined ? sanitizeAsciiControl(params.merchantCharges, 24) : '';
  const maskedAccountNo = params && params.accountNo !== undefined ? maskPhoneForAudit(String(params.accountNo)) : '';

  const populated: WaafiPayValidationResult = {
    ...base,
    responseCode,
    errorCode,
    responseMsg,
    state: rawState,
    transactionId,
    issuerTransactionId,
    referenceId: returnedRef,
    txAmount,
    currency,
    merchantCharges,
    maskedAccountNo,
  };

  if (!input.httpOk) {
    return {
      ...populated,
      status: rawState === 'CANCELLED' || rawState === 'CANCELED' ? 'CANCELLED' : rawState === 'DECLINED' ? 'DECLINED' : 'FAILED',
      isApproved: false,
      safeReasonSo: 'Adeegga EVC Plus ma aqbalin codsiga (cilad HTTP).',
      safeReasonEn: `Gateway returned HTTP ${input.httpStatus}.`,
    };
  }

  if (!responseCode) {
    return {
      ...populated,
      status: 'MALFORMED',
      isApproved: false,
      safeReasonSo: 'Jawaabta WaafiPay kuma jiro responseCode.',
      safeReasonEn: 'WaafiPay response is missing responseCode.',
    };
  }

  // Handle explicit terminal failure/cancel states before checking approval
  if (rawState === 'CANCELLED' || rawState === 'CANCELED') {
    return {
      ...populated,
      status: 'CANCELLED',
      isApproved: false,
      safeReasonSo: 'Lacag-bixinta waa la joojiyey.',
      safeReasonEn: 'Transaction was cancelled.',
    };
  }
  if (rawState === 'DECLINED' || rawState === 'REJECTED') {
    return {
      ...populated,
      status: 'DECLINED',
      isApproved: false,
      safeReasonSo: 'Lacag-bixinta waa la diiday. Fadlan hubi haraagaaga ama PIN-ka.',
      safeReasonEn: 'Transaction was declined by the payment provider.',
    };
  }
  if (rawState === 'FAILED' || rawState === 'ERROR') {
    return {
      ...populated,
      status: 'FAILED',
      isApproved: false,
      safeReasonSo: 'Lacag-bixintu way fashilantay.',
      safeReasonEn: 'Transaction failed.',
    };
  }
  if (rawState === 'PENDING' || rawState === 'INITIATED' || rawState === 'PROCESSING') {
    return {
      ...populated,
      status: 'PENDING',
      isApproved: false,
      safeReasonSo: 'Lacag-bixintu wali way socotaa. Fadlan sug xaqiijinta.',
      safeReasonEn: 'Transaction is still pending final confirmation.',
    };
  }

  // Reject any non-2001 responseCode
  if (responseCode !== '2001') {
    const isCancelMsg = /cancel/i.test(responseMsg);
    const isDeclineMsg = /declin|reject|insufficient|balance|pin/i.test(responseMsg);
    return {
      ...populated,
      status: isCancelMsg ? 'CANCELLED' : isDeclineMsg ? 'DECLINED' : 'FAILED',
      isApproved: false,
      safeReasonSo: 'Lacag-bixinta lama xaqiijin (responseCode ma aha 2001).',
      safeReasonEn: `Non-success responseCode "${responseCode}".`,
    };
  }

  // Non-zero errorCode prevents approval even if responseCode === '2001'
  if (errorCode && errorCode !== '0' && errorCode !== '00') {
    return {
      ...populated,
      status: 'FAILED',
      isApproved: false,
      safeReasonSo: 'Lacag-bixinta lama xaqiijin (cilad gateway).',
      safeReasonEn: `Gateway returned non-zero errorCode "${errorCode}".`,
    };
  }

  // CRITICAL: responseCode "2001" alone MUST NEVER mean APPROVED.
  if (!params || rawState !== 'APPROVED') {
    return {
      ...populated,
      status: 'PENDING',
      isApproved: false,
      safeReasonSo: 'Codsiga waa la helay, laakiin weli lama helin xaqiijinta APPROVED.',
      safeReasonEn: `responseCode 2001 received without verified APPROVED state (got "${rawState || 'EMPTY'}").`,
    };
  }

  // Reference check (if gateway returns referenceId, it must match our order referenceId exactly)
  if (returnedRef && returnedRef !== expectedRef) {
    return {
      ...populated,
      status: 'REFERENCE_MISMATCH',
      isApproved: false,
      safeReasonSo: 'Tixraaca lacag-bixintu ma waafaqsana dalabkaaga.',
      safeReasonEn: 'Returned referenceId does not match the expected order referenceId.',
    };
  }

  // Currency check (if gateway returns currency, it must match expected USD)
  if (currency && currency !== expectedCurrency) {
    return {
      ...populated,
      status: 'AMOUNT_MISMATCH',
      isApproved: false,
      safeReasonSo: 'Lacagta nooceedu (currency) ma waafaqsana USD.',
      safeReasonEn: `Currency mismatch: expected ${expectedCurrency}, got ${currency}.`,
    };
  }

  // Strict amount verification: txAmount must be present and equal expected USD amount to the cent
  if (txAmount === null || !amountsMatchCents(txAmount, expectedAmount)) {
    return {
      ...populated,
      status: 'AMOUNT_MISMATCH',
      isApproved: false,
      safeReasonSo: 'Qaddarka lacagta la xaqiijiyey ma waafaqsana qiimaha xirmada.',
      safeReasonEn: `Amount mismatch: expected ${expectedAmount.toFixed(2)}, got ${txAmount === null ? 'MISSING' : txAmount.toFixed(2)}.`,
    };
  }

  // Require a non-empty transactionId for verifiable approved records
  if (!transactionId) {
    return {
      ...populated,
      status: 'MALFORMED',
      isApproved: false,
      safeReasonSo: 'Tixraaca transactionId waa maqan yahay; lama fasaxi karo dalabka.',
      safeReasonEn: 'Approved state received without a transactionId.',
    };
  }

  return {
    ...populated,
    status: 'APPROVED',
    isApproved: true,
    safeReasonSo: 'Lacag-bixinta EVC Plus waa la xaqiijiyey (APPROVED).',
    safeReasonEn: 'WaafiPay EVC Plus payment verified APPROVED.',
  };
}

const SENSITIVE_KEY_PATTERN = /^(api[_-]?key|x-api-key|api[_-]?user[_-]?id|merchant[_-]?uid|authorization|secret|password|token|pass[_-]?token|order[_-]?token)$/i;

/**
 * Redacts explicit secret values and common credential patterns from strings before logging or returning errors.
 */
export function redactWaafiPaySecrets(input: unknown, explicitSecrets: readonly string[] = []): string {
  let out = String(input ?? '');
  for (const secret of explicitSecrets) {
    const clean = String(secret ?? '').trim();
    if (clean.length >= 4) {
      out = out.split(clean).join('[REDACTED]');
    }
  }
  out = out
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]')
    .replace(/("(?:apiKey|api_key|x-api-key|apiUserId|api_user_id|merchantUid|merchant_uid|secret|password|token|authorization)"\s*:\s*")[^"]*(")/gi, '$1[REDACTED]$2')
    .replace(/\b((?:apiKey|api_key|x-api-key|apiUserId|api_user_id|merchantUid|merchant_uid|secret|password|token)\s*[:=]\s*)[^\s&,;"'}]+/gi, '$1[REDACTED]');
  return out.slice(0, 1000);
}

/**
 * Returns a redacted deep copy of a request/response object suitable for safe server audit logging.
 */
export function redactObjectForAudit(
  value: unknown,
  explicitSecrets: readonly string[] = [],
  depth = 0,
): unknown {
  if (depth > 6) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactWaafiPaySecrets(value, explicitSecrets);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactObjectForAudit(item, explicitSecrets, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else if (/^accountNo$/i.test(key) && typeof val === 'string') {
        out[key] = maskPhoneForAudit(val);
      } else {
        out[key] = redactObjectForAudit(val, explicitSecrets, depth + 1);
      }
    }
    return out;
  }
  return redactWaafiPaySecrets(String(value), explicitSecrets);
}

export interface ExecuteWaafiPayPurchaseOptions {
  config: WaafiPayConfigResult;
  input: WaafiPayPurchaseInput;
  /** Optional dependency injection strictly for isolated unit testing with mocked fetch. */
  fetchImpl?: typeof globalThis.fetch;
  /** Optional env source for evaluating WAAFIPAY_TEST_ONLY / WAAFIPAY_TEST_PHONE defense-in-depth. */
  envSource?: WaafiPayEnvSource;
}

export type WaafiPayExecutionResult =
  | {
      ok: true;
      env: WaafiPayEnvironment;
      endpoint: string;
      requestId: string;
      referenceId: string;
      maskedPhone: string;
      validation: WaafiPayValidationResult;
    }
  | {
      ok: false;
      outcome:
        | 'INVALID_CONFIG'
        | 'INVALID_ENDPOINT'
        | 'INVALID_INPUT'
        | 'RESTRICTED_TEST_MODE'
        | 'TIMEOUT'
        | 'NETWORK_ERROR'
        | 'INVALID_JSON';
      env: WaafiPayEnvironment | null;
      referenceId: string;
      requestId: string;
      messageSo: string;
      messageEn: string;
      /** Guaranteed to be redacted — never contains credentials or raw authorization strings. */
      safeErrorDetail: string;
    };

/**
 * Executes an isolated WaafiPay API_PURCHASE JSON request over native Node.js fetch.
 * Always enforces endpoint allowlisting, timeout control, strict response validation,
 * and secret redaction on every error path.
 */
export async function executeWaafiPayPurchase(
  options: ExecuteWaafiPayPurchaseOptions,
): Promise<WaafiPayExecutionResult> {
  const { config, input } = options;
  if (!config.configured) {
    return {
      ok: false,
      outcome: 'INVALID_CONFIG',
      env: config.env,
      referenceId: sanitizeAsciiControl(input.referenceId, 64),
      requestId: sanitizeAsciiControl(input.requestId || '', 64),
      messageSo: 'Adeegga WaafiPay weli si sax ah looma dejin server-ka.',
      messageEn: config.message,
      safeErrorDetail: config.reasonCode,
    };
  }

  const envSource = options.envSource ?? process.env;
  const secrets = [
    config.apiKey,
    config.apiUserId,
    config.merchantUid,
    ...collectWaafiPayTestPhoneRedactionValues(envSource),
  ];
  if (!isSafeWaafiPayEndpoint(config.endpoint) || config.endpoint !== WAAFIPAY_ENDPOINTS[config.env]) {
    return {
      ok: false,
      outcome: 'INVALID_ENDPOINT',
      env: config.env,
      referenceId: sanitizeAsciiControl(input.referenceId, 64),
      requestId: sanitizeAsciiControl(input.requestId || '', 64),
      messageSo: 'Cinwaanka WaafiPay ma waafaqsana deegaanka la doortay.',
      messageEn: 'WaafiPay endpoint does not match the strict allowlist for the selected environment.',
      safeErrorDetail: 'endpoint_allowlist_mismatch',
    };
  }

  const built = buildApiPurchaseRequest(config, input);
  if (!built.ok) {
    return {
      ok: false,
      outcome: 'INVALID_INPUT',
      env: config.env,
      referenceId: sanitizeAsciiControl(input.referenceId, 64),
      requestId: sanitizeAsciiControl(input.requestId || '', 64),
      messageSo: built.messageSo,
      messageEn: built.messageEn,
      safeErrorDetail: built.reasonCode,
    };
  }

  // Defense-in-depth: never allow a production purchase request to leave the server if restricted test mode denies it
  if (config.env === 'production') {
    const testMode = resolveWaafiPayTestMode(config, envSource);
    const testAccess = checkWaafiPayTestPhoneAccess(testMode, built.normalizedPhone);
    if (!testAccess.allowed) {
      return {
        ok: false,
        outcome: 'RESTRICTED_TEST_MODE',
        env: config.env,
        referenceId: built.referenceId,
        requestId: built.requestId,
        messageSo: testAccess.messageSo,
        messageEn: testAccess.messageEn,
        safeErrorDetail: testAccess.reasonCode,
      };
    }
  }

  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  let response: globalThis.Response;
  try {
    response = await fetchFn(config.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(built.payload),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : '';
    const errMsg = err instanceof Error ? err.message : String(err);
    const isTimeout = errName === 'TimeoutError' || errName === 'AbortError' || /timeout|aborted/i.test(errMsg);
    return {
      ok: false,
      outcome: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      env: config.env,
      referenceId: built.referenceId,
      requestId: built.requestId,
      messageSo: isTimeout
        ? 'Xiriirka WaafiPay waqtigii wuu ka dhammaaday. Ha bixin mar kale ilaa xaaladda dalabka la hubiyo.'
        : 'Xiriirka WaafiPay wuu go’ay. Ha bixin mar kale ilaa xaaladda dalabka la hubiyo.',
      messageEn: isTimeout
        ? 'WaafiPay request timed out; transaction status is uncertain and requires reconciliation.'
        : 'Network error reaching WaafiPay; transaction status is uncertain and requires reconciliation.',
      safeErrorDetail: redactWaafiPaySecrets(errMsg, secrets),
    };
  }

  let parsedBody: unknown;
  try {
    parsedBody = await response.json();
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      outcome: 'INVALID_JSON',
      env: config.env,
      referenceId: built.referenceId,
      requestId: built.requestId,
      messageSo: 'Jawaabta WaafiPay ma ahayn JSON sax ah. Ha bixin mar kale ilaa la hubiyo.',
      messageEn: 'WaafiPay returned a non-JSON response; transaction status requires verification.',
      safeErrorDetail: redactWaafiPaySecrets(`HTTP ${response.status}: ${errMsg}`, secrets),
    };
  }

  const validation = validateWaafiPayPurchaseResponse({
    httpOk: response.ok,
    httpStatus: response.status,
    body: parsedBody,
    expectedAmountUsd: Number(built.formattedAmount),
    expectedCurrency: 'USD',
    expectedReferenceId: built.referenceId,
  });

  return {
    ok: true,
    env: config.env,
    endpoint: config.endpoint,
    requestId: built.requestId,
    referenceId: built.referenceId,
    maskedPhone: built.maskedPhone,
    validation,
  };
}

// ---------------------------------------------------------------------------
// 1. Webhook HMAC-SHA256 Verification & Safe Payload Classification
// ---------------------------------------------------------------------------

export const DEFAULT_WAAFIPAY_WEBHOOK_MAX_SKEW_SEC = 300;
export const MIN_WAAFIPAY_WEBHOOK_SECRET_LEN = 16;

export type WaafiPayWebhookSecretResult =
  | { configured: true; secret: string; maxSkewSec: number }
  | { configured: false; reasonCode: 'missing_webhook_secret' | 'weak_webhook_secret' | 'invalid_webhook_skew'; message: string };

/**
 * Resolves the server-side WaafiPay webhook HMAC signing secret. Fails closed when absent or too short.
 */
export function resolveWaafiPayWebhookSecret(
  envSource: WaafiPayEnvSource = process.env,
): WaafiPayWebhookSecretResult {
  const secret = String(envSource.WAAFIPAY_WEBHOOK_SECRET ?? '').trim();
  if (!secret) {
    return {
      configured: false,
      reasonCode: 'missing_webhook_secret',
      message: 'WAAFIPAY_WEBHOOK_SECRET is not configured on the server.',
    };
  }
  if (secret.length < MIN_WAAFIPAY_WEBHOOK_SECRET_LEN) {
    return {
      configured: false,
      reasonCode: 'weak_webhook_secret',
      message: `WAAFIPAY_WEBHOOK_SECRET must be at least ${MIN_WAAFIPAY_WEBHOOK_SECRET_LEN} characters.`,
    };
  }

  const rawSkew = String(envSource.WAAFIPAY_WEBHOOK_MAX_SKEW_SEC ?? '').trim();
  let maxSkewSec = DEFAULT_WAAFIPAY_WEBHOOK_MAX_SKEW_SEC;
  if (rawSkew) {
    if (!/^\d+$/.test(rawSkew)) {
      return {
        configured: false,
        reasonCode: 'invalid_webhook_skew',
        message: 'WAAFIPAY_WEBHOOK_MAX_SKEW_SEC must be an integer number of seconds.',
      };
    }
    const parsedSkew = Number(rawSkew);
    if (!Number.isSafeInteger(parsedSkew) || parsedSkew < 30 || parsedSkew > 3600) {
      return {
        configured: false,
        reasonCode: 'invalid_webhook_skew',
        message: 'WAAFIPAY_WEBHOOK_MAX_SKEW_SEC must be between 30 and 3600 seconds.',
      };
    }
    maxSkewSec = parsedSkew;
  }

  return { configured: true, secret, maxSkewSec };
}

export interface VerifyWaafiPayWebhookSignatureInput {
  rawBody: Buffer | string;
  signatureHeader: string | undefined;
  timestampHeader?: string | undefined;
  secret: string;
  maxSkewSec?: number;
  nowMs?: number;
}

export type VerifyWaafiPayWebhookSignatureResult =
  | { valid: true; timestampSec: number | null }
  | {
      valid: false;
      reasonCode:
        | 'missing_secret'
        | 'missing_body'
        | 'missing_signature'
        | 'invalid_signature_format'
        | 'invalid_timestamp'
        | 'timestamp_expired'
        | 'signature_mismatch';
      message: string;
    };

function parseWebhookTimestampSec(raw: string | undefined): number | null | 'INVALID' {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;
  if (/^\d{10}$/.test(trimmed)) return Number(trimmed);
  if (/^\d{13}$/.test(trimmed)) return Math.floor(Number(trimmed) / 1000);
  const parsedMs = Date.parse(trimmed);
  if (Number.isFinite(parsedMs)) return Math.floor(parsedMs / 1000);
  return 'INVALID';
}

/**
 * Verifies WaafiPay webhook authenticity using HMAC-SHA256 over the raw request body
 * with timing-safe comparison. When a timestamp header is supplied, enforces a replay window
 * and checks `${timestamp}.${rawBody}` as well as plain `rawBody` digests.
 */
export function verifyWaafiPayWebhookSignature(
  input: VerifyWaafiPayWebhookSignatureInput,
): VerifyWaafiPayWebhookSignatureResult {
  const secret = String(input.secret ?? '').trim();
  if (!secret || secret.length < MIN_WAAFIPAY_WEBHOOK_SECRET_LEN) {
    return { valid: false, reasonCode: 'missing_secret', message: 'Webhook signing secret is missing or invalid.' };
  }
  const rawBuf = Buffer.isBuffer(input.rawBody)
    ? input.rawBody
    : typeof input.rawBody === 'string'
      ? Buffer.from(input.rawBody, 'utf8')
      : null;
  if (!rawBuf || rawBuf.length === 0) {
    return { valid: false, reasonCode: 'missing_body', message: 'Raw webhook body is empty.' };
  }

  const rawSig = String(input.signatureHeader ?? '').trim();
  if (!rawSig) {
    return { valid: false, reasonCode: 'missing_signature', message: 'Missing webhook signature header.' };
  }

  const cleanedSig = rawSig.replace(/^sha256=/i, '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanedSig)) {
    return { valid: false, reasonCode: 'invalid_signature_format', message: 'Invalid webhook signature format.' };
  }

  const rawTimestamp = String(input.timestampHeader ?? '').trim();
  const parsedTs = parseWebhookTimestampSec(rawTimestamp);
  if (parsedTs === 'INVALID') {
    return { valid: false, reasonCode: 'invalid_timestamp', message: 'Invalid webhook timestamp header.' };
  }

  const maxSkewSec = input.maxSkewSec ?? DEFAULT_WAAFIPAY_WEBHOOK_MAX_SKEW_SEC;
  if (parsedTs !== null) {
    const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
    if (Math.abs(nowSec - parsedTs) > maxSkewSec) {
      return { valid: false, reasonCode: 'timestamp_expired', message: 'Webhook timestamp outside allowed window.' };
    }
  }

  const providedBuf = Buffer.from(cleanedSig, 'hex');
  const directExpectedHex = crypto.createHmac('sha256', secret).update(rawBuf).digest('hex');
  const directMatch = crypto.timingSafeEqual(providedBuf, Buffer.from(directExpectedHex, 'hex'));
  if (directMatch) {
    return { valid: true, timestampSec: parsedTs };
  }

  // Also support timestamp-prefixed HMAC signing (`${timestamp}.${rawBody}`) when timestamp header is present
  if (rawTimestamp) {
    const tsPayload = Buffer.concat([Buffer.from(`${rawTimestamp}.`, 'utf8'), rawBuf]);
    const tsExpectedHex = crypto.createHmac('sha256', secret).update(tsPayload).digest('hex');
    if (crypto.timingSafeEqual(providedBuf, Buffer.from(tsExpectedHex, 'hex'))) {
      return { valid: true, timestampSec: parsedTs };
    }
  }

  return { valid: false, reasonCode: 'signature_mismatch', message: 'Webhook signature verification failed.' };
}

export type WaafiPayWebhookClassification =
  | 'APPROVED'
  | 'PENDING'
  | 'DECLINED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'REVERSED'
  | 'FAILED'
  | 'MALFORMED';

export interface WaafiPayWebhookParsedEvent {
  classification: WaafiPayWebhookClassification;
  eventId: string;
  eventType: string;
  payloadHash: string;
  referenceId: string;
  transactionId: string;
  issuerTransactionId: string;
  responseCode: string;
  errorCode: string;
  state: string;
  txAmount: number | null;
  currency: string;
  gatewayEnv: WaafiPayEnvironment | null;
  maskedAccountNo: string;
}

/**
 * Extracts normalized, redacted fields from a parsed WaafiPay webhook payload and derives a
 * deterministic `eventId` for strict idempotency/deduplication.
 */
export function classifyWaafiPayWebhookEvent(
  body: unknown,
  rawBody: Buffer | string,
  headerEventId?: string,
): WaafiPayWebhookParsedEvent {
  const payloadHash = crypto
    .createHash('sha256')
    .update(Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody ?? ''), 'utf8'))
    .digest('hex');

  if (!isPlainObject(body)) {
    return {
      classification: 'MALFORMED',
      eventId: sanitizeAsciiControl(headerEventId || `wh_${payloadHash.slice(0, 32)}`, 100),
      eventType: 'MALFORMED',
      payloadHash,
      referenceId: '',
      transactionId: '',
      issuerTransactionId: '',
      responseCode: '',
      errorCode: '',
      state: '',
      txAmount: null,
      currency: '',
      gatewayEnv: null,
      maskedAccountNo: '',
    };
  }

  const params = isPlainObject(body.params)
    ? body.params
    : isPlainObject(body.data)
      ? body.data
      : body;

  const responseCode = sanitizeAsciiControl(body.responseCode ?? params.responseCode, 24);
  const errorCode = sanitizeAsciiControl(body.errorCode ?? params.errorCode, 32);
  const rawState = sanitizeAsciiControl(params.state ?? body.state ?? params.status, 32).toUpperCase();
  const eventType = sanitizeAsciiControl(
    body.eventType ?? body.event_type ?? body.type ?? body.serviceName ?? rawState ?? 'PAYMENT_CALLBACK',
    64,
  ).toUpperCase();
  const referenceId = sanitizeAsciiControl(
    params.referenceId ?? params.reference_id ?? body.referenceId ?? body.reference_id,
    100,
  );
  const transactionId = sanitizeAsciiControl(
    params.transactionId ?? params.transaction_id ?? body.transactionId,
    100,
  );
  const issuerTransactionId = sanitizeAsciiControl(
    params.issuerTransactionId ?? params.issuer_transaction_id ?? body.issuerTransactionId,
    100,
  );
  const txAmount = parseFiniteAmount(params.txAmount ?? params.amount ?? body.txAmount ?? body.amount);
  const currency = sanitizeAsciiControl(params.currency ?? body.currency ?? '', 12).toUpperCase();
  const rawEnv = sanitizeAsciiControl(body.env ?? body.environment ?? params.env, 20).toLowerCase();
  const gatewayEnv: WaafiPayEnvironment | null =
    rawEnv === 'sandbox' || rawEnv === 'production' ? rawEnv : null;
  const maskedAccountNo =
    params.accountNo !== undefined ? maskPhoneForAudit(String(params.accountNo)) : '';

  const explicitEventId = sanitizeAsciiControl(
    headerEventId ?? body.eventId ?? body.event_id ?? body.notificationId ?? params.eventId,
    100,
  );
  const eventId = explicitEventId || `wh_${payloadHash.slice(0, 32)}`;

  let classification: WaafiPayWebhookClassification = 'MALFORMED';
  if (rawState === 'REFUNDED' || /REFUND/.test(eventType)) {
    classification = 'REFUNDED';
  } else if (rawState === 'REVERSED' || /REVERS/.test(eventType)) {
    classification = 'REVERSED';
  } else if (rawState === 'CANCELLED' || rawState === 'CANCELED') {
    classification = 'CANCELLED';
  } else if (rawState === 'DECLINED' || rawState === 'REJECTED') {
    classification = 'DECLINED';
  } else if (rawState === 'FAILED' || rawState === 'ERROR') {
    classification = 'FAILED';
  } else if (rawState === 'PENDING' || rawState === 'INITIATED' || rawState === 'PROCESSING') {
    classification = 'PENDING';
  } else if (
    rawState === 'APPROVED' &&
    (!responseCode || responseCode === '2001') &&
    (!errorCode || errorCode === '0' || errorCode === '00') &&
    Boolean(transactionId)
  ) {
    classification = 'APPROVED';
  } else if (responseCode && responseCode !== '2001') {
    classification = 'FAILED';
  } else if (errorCode && errorCode !== '0' && errorCode !== '00') {
    classification = 'FAILED';
  } else if (rawState === 'APPROVED') {
    // Missing transactionId or malformed approved notice cannot auto-approve
    classification = 'MALFORMED';
  }

  return {
    classification,
    eventId,
    eventType,
    payloadHash,
    referenceId,
    transactionId,
    issuerTransactionId,
    responseCode,
    errorCode,
    state: rawState,
    txAmount,
    currency,
    gatewayEnv,
    maskedAccountNo,
  };
}

// ---------------------------------------------------------------------------
// 2. Payment Reconciliation (Transaction Inquiry)
// ---------------------------------------------------------------------------

export interface WaafiPayInquiryInput {
  referenceId: string;
  transactionId?: string;
  expectedAmountUsd: number;
  expectedCurrency?: 'USD';
  requestId?: string;
}

export interface WaafiPayInquiryPayload {
  schemaVersion: '1.0';
  requestId: string;
  timestamp: string;
  channelName: 'WEB';
  serviceName: 'API_GET_TRANSACTION_INFO';
  serviceParams: {
    merchantUid: string;
    apiUserId: string;
    apiKey: string;
    transactionId?: string;
    referenceId: string;
  };
}

export function buildTransactionInquiryRequest(
  config: WaafiPayConfigValid,
  input: WaafiPayInquiryInput,
):
  | { ok: true; payload: WaafiPayInquiryPayload; requestId: string; referenceId: string }
  | { ok: false; reasonCode: 'invalid_reference' | 'invalid_amount'; messageEn: string } {
  const referenceId = sanitizeAsciiControl(input.referenceId, 64);
  if (!referenceId || referenceId.length < 4) {
    return { ok: false, reasonCode: 'invalid_reference', messageEn: 'A valid referenceId is required for inquiry.' };
  }
  const formattedAmount = formatUsdAmount(input.expectedAmountUsd);
  if (!formattedAmount) {
    return { ok: false, reasonCode: 'invalid_amount', messageEn: 'expectedAmountUsd must be a positive USD amount.' };
  }
  const transactionId = sanitizeAsciiControl(input.transactionId ?? '', 100);
  const requestId =
    sanitizeAsciiControl(input.requestId ?? '', 64) ||
    `inq_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

  return {
    ok: true,
    requestId,
    referenceId,
    payload: {
      schemaVersion: '1.0',
      requestId,
      timestamp: new Date().toISOString(),
      channelName: 'WEB',
      serviceName: 'API_GET_TRANSACTION_INFO',
      serviceParams: {
        merchantUid: config.merchantUid,
        apiUserId: config.apiUserId,
        apiKey: config.apiKey,
        ...(transactionId ? { transactionId } : {}),
        referenceId,
      },
    },
  };
}

export type WaafiPayInquiryValidationStatus = WaafiPayValidationResult['status'] | 'REFUNDED' | 'REVERSED';

export interface WaafiPayInquiryResult {
  ok: true;
  env: WaafiPayEnvironment;
  referenceId: string;
  requestId: string;
  status: WaafiPayInquiryValidationStatus;
  isApproved: boolean;
  responseCode: string;
  errorCode: string;
  responseMsg: string;
  state: string;
  transactionId: string;
  issuerTransactionId: string;
  txAmount: number | null;
  currency: string;
  safeReasonSo: string;
  safeReasonEn: string;
}

export type WaafiPayInquiryExecutionResult =
  | WaafiPayInquiryResult
  | {
      ok: false;
      outcome: 'INVALID_CONFIG' | 'INVALID_ENDPOINT' | 'INVALID_INPUT' | 'TIMEOUT' | 'NETWORK_ERROR' | 'INVALID_JSON';
      env: WaafiPayEnvironment | null;
      referenceId: string;
      requestId: string;
      messageSo: string;
      messageEn: string;
      safeErrorDetail: string;
    };

/**
 * Executes a read-only WaafiPay transaction inquiry to reconcile a PENDING_VERIFICATION order.
 * Never initiates a charge and never auto-retries on timeout/uncertainty.
 */
export async function executeWaafiPayTransactionInquiry(options: {
  config: WaafiPayConfigResult;
  input: WaafiPayInquiryInput;
  fetchImpl?: typeof globalThis.fetch;
  envSource?: WaafiPayEnvSource;
}): Promise<WaafiPayInquiryExecutionResult> {
  const { config, input } = options;
  if (!config.configured) {
    return {
      ok: false,
      outcome: 'INVALID_CONFIG',
      env: config.env,
      referenceId: sanitizeAsciiControl(input.referenceId, 64),
      requestId: sanitizeAsciiControl(input.requestId || '', 64),
      messageSo: 'Adeegga WaafiPay si sax ah looma dejin server-ka.',
      messageEn: config.message,
      safeErrorDetail: config.reasonCode,
    };
  }
  if (!isSafeWaafiPayEndpoint(config.endpoint) || config.endpoint !== WAAFIPAY_ENDPOINTS[config.env]) {
    return {
      ok: false,
      outcome: 'INVALID_ENDPOINT',
      env: config.env,
      referenceId: sanitizeAsciiControl(input.referenceId, 64),
      requestId: sanitizeAsciiControl(input.requestId || '', 64),
      messageSo: 'Cinwaanka WaafiPay ma waafaqsana deegaanka la doortay.',
      messageEn: 'WaafiPay endpoint mismatch.',
      safeErrorDetail: 'endpoint_allowlist_mismatch',
    };
  }

  const built = buildTransactionInquiryRequest(config, input);
  if (!built.ok) {
    return {
      ok: false,
      outcome: 'INVALID_INPUT',
      env: config.env,
      referenceId: sanitizeAsciiControl(input.referenceId, 64),
      requestId: sanitizeAsciiControl(input.requestId || '', 64),
      messageSo: 'Xogta hubinta dalabka ma saxna.',
      messageEn: built.messageEn,
      safeErrorDetail: built.reasonCode,
    };
  }

  const envSource = options.envSource ?? process.env;
  const secrets = [
    config.apiKey,
    config.apiUserId,
    config.merchantUid,
    ...collectWaafiPayTestPhoneRedactionValues(envSource),
  ];
  const fetchFn = options.fetchImpl ?? globalThis.fetch;

  let response: globalThis.Response;
  try {
    response = await fetchFn(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(built.payload),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : '';
    const errMsg = err instanceof Error ? err.message : String(err);
    const isTimeout = errName === 'TimeoutError' || errName === 'AbortError' || /timeout|aborted/i.test(errMsg);
    return {
      ok: false,
      outcome: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      env: config.env,
      referenceId: built.referenceId,
      requestId: built.requestId,
      messageSo: isTimeout
        ? 'Xiriirka hubinta WaafiPay waqtigii wuu ka dhammaaday. Dalabku wuxuu sii ahaanayaa Pending.'
        : 'Cilad shabakad ayaa dhacday intii la hubinayey WaafiPay. Dalabku wuxuu sii ahaanayaa Pending.',
      messageEn: isTimeout ? 'WaafiPay inquiry timed out.' : 'Network error during WaafiPay inquiry.',
      safeErrorDetail: redactWaafiPaySecrets(errMsg, secrets),
    };
  }

  let parsedBody: unknown;
  try {
    parsedBody = await response.json();
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      outcome: 'INVALID_JSON',
      env: config.env,
      referenceId: built.referenceId,
      requestId: built.requestId,
      messageSo: 'Jawaabta hubinta WaafiPay ma ahayn JSON sax ah.',
      messageEn: 'WaafiPay inquiry returned non-JSON body.',
      safeErrorDetail: redactWaafiPaySecrets(`HTTP ${response.status}: ${errMsg}`, secrets),
    };
  }

  // Handle explicit REFUNDED / REVERSED state returned by inquiry before generic purchase validation
  if (isPlainObject(parsedBody)) {
    const params = isPlainObject(parsedBody.params) ? parsedBody.params : null;
    const rawState = params ? sanitizeAsciiControl(params.state, 32).toUpperCase() : '';
    if (response.ok && (rawState === 'REFUNDED' || rawState === 'REVERSED')) {
      return {
        ok: true,
        env: config.env,
        referenceId: sanitizeAsciiControl(params?.referenceId || built.referenceId, 100),
        requestId: built.requestId,
        status: rawState,
        isApproved: false,
        responseCode: sanitizeAsciiControl(parsedBody.responseCode, 24),
        errorCode: sanitizeAsciiControl(parsedBody.errorCode, 32),
        responseMsg: sanitizeAsciiControl(parsedBody.responseMsg, 180),
        state: rawState,
        transactionId: sanitizeAsciiControl(params?.transactionId, 100),
        issuerTransactionId: sanitizeAsciiControl(params?.issuerTransactionId, 100),
        txAmount: parseFiniteAmount(params?.txAmount),
        currency: sanitizeAsciiControl(params?.currency, 12).toUpperCase(),
        safeReasonSo: rawState === 'REFUNDED' ? 'Lacagtan waa la celiyey (REFUNDED).' : 'Lacagtan dib ayaa loo rogay (REVERSED).',
        safeReasonEn: `Gateway reports transaction state ${rawState}.`,
      };
    }
  }

  const validation = validateWaafiPayPurchaseResponse({
    httpOk: response.ok,
    httpStatus: response.status,
    body: parsedBody,
    expectedAmountUsd: input.expectedAmountUsd,
    expectedCurrency: input.expectedCurrency ?? 'USD',
    expectedReferenceId: built.referenceId,
  });

  return {
    ok: true,
    env: config.env,
    referenceId: validation.referenceId || built.referenceId,
    requestId: built.requestId,
    status: validation.status,
    isApproved: validation.isApproved,
    responseCode: validation.responseCode,
    errorCode: validation.errorCode,
    responseMsg: validation.responseMsg,
    state: validation.state,
    transactionId: validation.transactionId,
    issuerTransactionId: validation.issuerTransactionId,
    txAmount: validation.txAmount,
    currency: validation.currency,
    safeReasonSo: validation.safeReasonSo,
    safeReasonEn: validation.safeReasonEn,
  };
}

// ---------------------------------------------------------------------------
// 3. Reversal / Refund Gateway Request
// ---------------------------------------------------------------------------

export interface WaafiPayReversalInput {
  transactionId: string;
  description: string;
  referenceId?: string;
  requestId?: string;
}

export interface WaafiPayReversalPayload {
  schemaVersion: '1.0';
  requestId: string;
  timestamp: string;
  channelName: 'WEB';
  serviceName: 'API_REVERSAL';
  serviceParams: {
    merchantUid: string;
    apiUserId: string;
    apiKey: string;
    transactionId: string;
    description: string;
  };
}

export function buildReversalRequest(
  config: WaafiPayConfigValid,
  input: WaafiPayReversalInput,
):
  | { ok: true; payload: WaafiPayReversalPayload; requestId: string; transactionId: string }
  | { ok: false; reasonCode: 'missing_transaction_id' | 'missing_description'; messageEn: string } {
  const transactionId = sanitizeAsciiControl(input.transactionId, 100);
  if (!transactionId || transactionId.length < 3) {
    return {
      ok: false,
      reasonCode: 'missing_transaction_id',
      messageEn: 'A valid WaafiPay transactionId is required for reversal.',
    };
  }
  const description = sanitizeAsciiControl(input.description, 160);
  if (!description || description.length < 3) {
    return {
      ok: false,
      reasonCode: 'missing_description',
      messageEn: 'A reversal reason/description is required.',
    };
  }
  const requestId =
    sanitizeAsciiControl(input.requestId ?? '', 64) ||
    `rev_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

  return {
    ok: true,
    requestId,
    transactionId,
    payload: {
      schemaVersion: '1.0',
      requestId,
      timestamp: new Date().toISOString(),
      channelName: 'WEB',
      serviceName: 'API_REVERSAL',
      serviceParams: {
        merchantUid: config.merchantUid,
        apiUserId: config.apiUserId,
        apiKey: config.apiKey,
        transactionId,
        description,
      },
    },
  };
}

export type WaafiPayReversalExecutionResult =
  | {
      ok: true;
      confirmed: boolean;
      env: WaafiPayEnvironment;
      requestId: string;
      transactionId: string;
      responseCode: string;
      errorCode: string;
      state: string;
      responseMsg: string;
      safeReasonSo: string;
      safeReasonEn: string;
    }
  | {
      ok: false;
      outcome: 'INVALID_CONFIG' | 'INVALID_ENDPOINT' | 'INVALID_INPUT' | 'TIMEOUT' | 'NETWORK_ERROR' | 'INVALID_JSON';
      env: WaafiPayEnvironment | null;
      requestId: string;
      transactionId: string;
      messageSo: string;
      messageEn: string;
      safeErrorDetail: string;
    };

/**
 * Sends a WaafiPay API_REVERSAL request for a previously approved transaction.
 * Only marks `confirmed: true` on HTTP 2xx + responseCode === '2001' + zero errorCode + explicit
 * terminal reversal/refund/approved state.
 */
export async function executeWaafiPayReversal(options: {
  config: WaafiPayConfigResult;
  input: WaafiPayReversalInput;
  fetchImpl?: typeof globalThis.fetch;
  envSource?: WaafiPayEnvSource;
}): Promise<WaafiPayReversalExecutionResult> {
  const { config, input } = options;
  if (!config.configured) {
    return {
      ok: false,
      outcome: 'INVALID_CONFIG',
      env: config.env,
      requestId: sanitizeAsciiControl(input.requestId || '', 64),
      transactionId: sanitizeAsciiControl(input.transactionId, 100),
      messageSo: 'Adeegga WaafiPay si sax ah looma dejin server-ka.',
      messageEn: config.message,
      safeErrorDetail: config.reasonCode,
    };
  }
  if (!isSafeWaafiPayEndpoint(config.endpoint) || config.endpoint !== WAAFIPAY_ENDPOINTS[config.env]) {
    return {
      ok: false,
      outcome: 'INVALID_ENDPOINT',
      env: config.env,
      requestId: sanitizeAsciiControl(input.requestId || '', 64),
      transactionId: sanitizeAsciiControl(input.transactionId, 100),
      messageSo: 'Cinwaanka WaafiPay ma waafaqsana deegaanka la doortay.',
      messageEn: 'WaafiPay endpoint mismatch.',
      safeErrorDetail: 'endpoint_allowlist_mismatch',
    };
  }

  const built = buildReversalRequest(config, input);
  if (!built.ok) {
    return {
      ok: false,
      outcome: 'INVALID_INPUT',
      env: config.env,
      requestId: sanitizeAsciiControl(input.requestId || '', 64),
      transactionId: sanitizeAsciiControl(input.transactionId, 100),
      messageSo: 'Tixraaca transactionId iyo sababta dib-u-rogidda waa khasab.',
      messageEn: built.messageEn,
      safeErrorDetail: built.reasonCode,
    };
  }

  const envSource = options.envSource ?? process.env;
  const secrets = [
    config.apiKey,
    config.apiUserId,
    config.merchantUid,
    ...collectWaafiPayTestPhoneRedactionValues(envSource),
  ];
  const fetchFn = options.fetchImpl ?? globalThis.fetch;

  let response: globalThis.Response;
  try {
    response = await fetchFn(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(built.payload),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : '';
    const errMsg = err instanceof Error ? err.message : String(err);
    const isTimeout = errName === 'TimeoutError' || errName === 'AbortError' || /timeout|aborted/i.test(errMsg);
    return {
      ok: false,
      outcome: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      env: config.env,
      requestId: built.requestId,
      transactionId: built.transactionId,
      messageSo: isTimeout
        ? 'Codsiga dib-u-rogidda WaafiPay waqtigii wuu ka dhammaaday. Ha ku celin ilaa xaaladda la hubiyo.'
        : 'Cilad shabakad ayaa dhacday intii la dirayey codsiga dib-u-rogidda.',
      messageEn: isTimeout ? 'WaafiPay reversal timed out.' : 'Network error during WaafiPay reversal.',
      safeErrorDetail: redactWaafiPaySecrets(errMsg, secrets),
    };
  }

  let parsedBody: unknown;
  try {
    parsedBody = await response.json();
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      outcome: 'INVALID_JSON',
      env: config.env,
      requestId: built.requestId,
      transactionId: built.transactionId,
      messageSo: 'Jawaabta dib-u-rogidda WaafiPay ma ahayn JSON sax ah.',
      messageEn: 'WaafiPay reversal returned non-JSON body.',
      safeErrorDetail: redactWaafiPaySecrets(`HTTP ${response.status}: ${errMsg}`, secrets),
    };
  }

  const body = isPlainObject(parsedBody) ? parsedBody : {};
  const params = isPlainObject(body.params) ? body.params : {};
  const responseCode = sanitizeAsciiControl(body.responseCode, 24);
  const errorCode = sanitizeAsciiControl(body.errorCode, 32);
  const responseMsg = sanitizeAsciiControl(body.responseMsg, 180);
  const state = sanitizeAsciiControl(params.state, 32).toUpperCase();
  const confirmed =
    response.ok &&
    responseCode === '2001' &&
    (!errorCode || errorCode === '0' || errorCode === '00') &&
    (state === 'APPROVED' || state === 'REVERSED' || state === 'REFUNDED');

  return {
    ok: true,
    confirmed,
    env: config.env,
    requestId: built.requestId,
    transactionId: sanitizeAsciiControl(params.transactionId || built.transactionId, 100),
    responseCode,
    errorCode,
    state,
    responseMsg,
    safeReasonSo: confirmed
      ? 'Dib-u-rogidda lacagta (WaafiPay reversal) waa la xaqiijiyey.'
      : 'WaafiPay ma xaqiijin dib-u-rogidda lacagta.',
    safeReasonEn: confirmed
      ? 'WaafiPay reversal confirmed.'
      : `WaafiPay reversal not confirmed (HTTP ${response.status}, responseCode="${responseCode}", errorCode="${errorCode}", state="${state}").`,
  };
}

