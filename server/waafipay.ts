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
