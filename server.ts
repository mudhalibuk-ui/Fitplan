import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'http';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import QRCode from 'qrcode';
import * as webpush from 'web-push';
import {
  ALLOWED_EXERCISE_POSES,
  VEO_VIDEO_MODEL,
  generateExerciseVideoFromOriginalPhoto,
  getFemaleSourceImagePath,
  getMaleSourceImagePath,
  getVideoFilePath,
  isVeoConfigured,
  listGeneratedExerciseVideosByGender,
  normalizePoseKey,
  normalizeTrainerGender,
} from './server/exerciseVideoService';
import {
  createFitPlanDb,
  ensureAiConversation,
  inspectWaafiPayDatabaseSchema,
  insertPaymentWebhookEventIfAbsent,
  listAiConversationsForAdmin,
  listAiMessagesForConversation,
  recordAiMessageIfAbsent,
  runWaafiPayDatabaseMigration,
  updateAiConversationState,
  updatePaymentWebhookEventStatus,
  WAAFIPAY_PAYMENT_ORDER_COLUMNS,
  WAAFIPAY_WEBHOOK_EVENTS_TABLE,
  type AiConversationChannel,
  type AiHandoffStatus,
  type DbRunner,
  type FitPlanDb,
} from './db';
import {
  ASSISTANT_SPECIALISTS,
  DEFAULT_ASSISTANT_MODEL,
  runFitPlanAssistantTurn,
  type AssistantBusinessConfig,
  type AssistantVerifiedCustomerContext,
} from './server/assistant';
import {
  describeWhatsAppConfig,
  extractWhatsAppInboundMessages,
  resolveWhatsAppConfig,
  sendWhatsAppTextMessage,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from './server/whatsapp';
import {
  resolveWaafiPayConfig,
  describeWaafiPayConfig,
  resolveWaafiPayTestMode,
  checkWaafiPayTestPhoneAccess,
  collectWaafiPayTestPhoneRedactionValues,
  normalizeSomaliEvcPhone,
  executeWaafiPayPurchase,
  resolveWaafiPayWebhookSecret,
  verifyWaafiPayWebhookSignature,
  classifyWaafiPayWebhookEvent,
  executeWaafiPayTransactionInquiry,
  executeWaafiPayReversal,
  maskPhoneForAudit,
  redactWaafiPaySecrets,
} from './server/waafipay';
import {
  calculateAdultMetrics,
  computeRecipeBreakdown,
  getSafeReplacementExercise,
  sanitizeWorkoutLineForSafety,
  stripHtmlTags,
  validateAndNormalizePlanResponse,
  validateAndNormalizeRecalibration,
  validateProfileAdultEligibility,
} from './src/lib/fitplanClinical';
import {
  buildSafeWhatsAppSupportUrl,
  evaluateHealthSafetyGate,
  isWhatsappSupportConfigured,
  sanitizeWhatsappNumber,
} from './src/lib/fitplanDomain';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PLAN_TIERS_SERVER: Record<string, { id: string; months: number; priceUsd: number; totalDays: number; label: string }> = {
  '1m': { id: '1m', months: 1, priceUsd: 5, totalDays: 30, label: 'Hal Bil (1 Month)' },
  '3m': { id: '3m', months: 3, priceUsd: 10, totalDays: 90, label: 'Saddex Bilood (3 Months)' },
  '6m': { id: '6m', months: 6, priceUsd: 15, totalDays: 180, label: 'Lix Bilood (6 Months)' }
};

interface PaymentOrderRow {
  id: string;
  reference_id: string;
  plan_id: string;
  amount_usd: number;
  payment_method: string;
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
  referral_code?: string;
  gateway_env?: string | null;
  gateway_state?: string | null;
  gateway_response_code?: string | null;
  gateway_error_code?: string | null;
  issuer_transaction_id?: string | null;
  idempotency_key_hash?: string | null;
  webhook_event_id?: string | null;
  reconciled_at?: string | null;
  created_at: string;
  updated_at: string;
}

function isSafeExternalApiUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function timingSafeComparePlaintext(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashScryptPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyScryptPasscode(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(passcode, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function sanitizePhone(raw: unknown): string {
  return String(raw || '').replace(/\D/g, '').slice(0, 15);
}

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function sanitizeReferralCode(raw: unknown): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return cleaned.length >= 2 ? cleaned.slice(0, 40) : '';
}

function sanitizeEmail(raw: unknown): string {
  const cleaned = sanitizeText(raw, 191).toLowerCase();
  if (!cleaned) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) return '';
  return cleaned;
}

function maskPhone(phone: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length <= 4) return '****';
  return `${'*'.repeat(Math.min(8, digits.length - 4))}${digits.slice(-4)}`;
}

function redactSensitiveTokens(text: string): string {
  return String(text || '')
    .replace(/([?#&](?:t|ot|token|passToken|orderToken)=)[^&\s"'<>]+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]');
}

function parseTrustProxySetting(rawEnv: string | undefined): boolean | number | string {
  const raw = String(rawEnv ?? '').trim();
  if (!raw || raw.toLowerCase() === 'false' || raw === '0') return false;
  if (raw.toLowerCase() === 'true') return 1; // never blindly trust infinite hops
  if (/^\d+$/.test(raw)) return Math.max(0, Math.min(5, Number(raw)));
  return raw;
}

function getClientIp(req: Request): string {
  // Rely exclusively on Express req.ip (governed by explicit trust proxy setting),
  // never manually trusting arbitrary client-supplied X-Forwarded-For headers.
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function isRequestHttps(req: Request): boolean {
  return Boolean(req.secure || String(req.protocol || '').toLowerCase() === 'https');
}

function isSafeSameOriginMutation(req: Request): boolean {
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return true; // non-browser clients / same-origin fetch without Origin header
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const hostHeader = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim().toLowerCase();
    return Boolean(hostHeader && originHost === hostHeader);
  } catch {
    return false;
  }
}

export async function createFitPlanApp(options?: {
  dataDir?: string;
  disableExternalAi?: boolean;
  tokenSecret?: string;
  trustProxy?: boolean | number | string;
  /** Optional dependency injection strictly for isolated unit/integration tests using mocked fetch. */
  waafiPayFetchImpl?: typeof globalThis.fetch;
  /** Optional dependency injection strictly for isolated unit/integration tests simulating MySQL/SQLite. */
  dbOverride?: FitPlanDb;
  /** Optional dependency injection strictly for isolated unit/integration tests using mocked Gemini interactions client. */
  assistantAiClientOverride?: GoogleGenAI | null;
  /** Optional dependency injection strictly for isolated unit/integration tests using mocked Meta Graph API fetch. */
  whatsAppFetchImpl?: typeof globalThis.fetch;
}) {
  if (options?.dataDir) {
    process.env.FITPLAN_DATA_DIR = options.dataDir;
  }
  const app = express();
  const trustProxy =
    options?.trustProxy !== undefined
      ? options.trustProxy
      : parseTrustProxySetting(process.env.FITPLAN_TRUST_PROXY);
  app.set('trust proxy', trustProxy);
  const db = options?.dbOverride ?? (await createFitPlanDb(__dirname));

  // Baseline Security Headers (allow AI Studio preview iframe on UI routes; lock down /api routes)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api/')) {
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    } else {
      res.setHeader(
        'Content-Security-Policy',
        "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.usercontent.goog https://*.cloud.google.com",
      );
    }
    next();
  });

  // Never store customer/API responses in shared browser or proxy caches
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        const rawUrl = String((req as Request).originalUrl || (req as Request).url || '');
        if (
          rawUrl.startsWith('/api/payments/waafipay/webhook') ||
          rawUrl.startsWith('/api/webhooks/whatsapp')
        ) {
          (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
        }
      },
    }),
  );

  // Persistent DB-backed rate limiting & brute-force lockout (survives restarts & multi-instance deployments)
  async function consumeRateLimit(
    bucketKey: string,
    maxRequests: number,
    windowMs: number,
  ): Promise<{ allowed: boolean; retrySec: number; count: number }> {
    const now = Date.now();
    const row = await db.get<{ count: number; reset_at: number; locked_until: number }>(
      'SELECT count, reset_at, locked_until FROM rate_limits WHERE bucket_key = ?',
      [bucketKey],
    );
    if (row && Number(row.locked_until) > now) {
      return {
        allowed: false,
        retrySec: Math.max(1, Math.ceil((Number(row.locked_until) - now) / 1000)),
        count: Number(row.count) || maxRequests,
      };
    }
    if (!row || Number(row.reset_at) <= now) {
      const nextReset = now + windowMs;
      await db.run(
        db.dialect === 'mysql'
          ? 'INSERT INTO rate_limits (bucket_key, count, reset_at, locked_until) VALUES (?, 1, ?, 0) ON DUPLICATE KEY UPDATE count = 1, reset_at = VALUES(reset_at), locked_until = 0'
          : 'INSERT INTO rate_limits (bucket_key, count, reset_at, locked_until) VALUES (?, 1, ?, 0) ON CONFLICT(bucket_key) DO UPDATE SET count = 1, reset_at = excluded.reset_at, locked_until = 0',
        [bucketKey, nextReset],
      );
      return { allowed: true, retrySec: 0, count: 1 };
    }
    const nextCount = Number(row.count) + 1;
    if (Number(row.count) >= maxRequests) {
      const retrySec = Math.max(1, Math.ceil((Number(row.reset_at) - now) / 1000));
      return { allowed: false, retrySec, count: Number(row.count) };
    }
    await db.run('UPDATE rate_limits SET count = ? WHERE bucket_key = ?', [nextCount, bucketKey]);
    return { allowed: true, retrySec: 0, count: nextCount };
  }

  function rateLimitMiddleware(bucketPrefix: string, maxRequests: number, windowMs: number) {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        const key = `rl:${bucketPrefix}:${getClientIp(req)}`;
        const result = await consumeRateLimit(key, maxRequests, windowMs);
        if (!result.allowed) {
          res.setHeader('Retry-After', String(result.retrySec));
          return res.status(429).json({
            success: false,
            message: `Codsiyo badan ayaad dirtay. Fadlan sug ${result.retrySec} ilbiriqsi ka dibna mar kale isku day.`,
          });
        }
        return next();
      } catch (err) {
        console.error('Rate limit error:', redactSensitiveTokens(String(err)));
        return next();
      }
    };
  }

  const ADMIN_MAX_FAILS = 5;
  const LOCK_WINDOW_MS = 15 * 60 * 1000;
  const PASS_UNLOCK_MAX_FAILS = 5;

  async function checkPersistentLockout(lockKey: string): Promise<{ locked: boolean; retrySec: number }> {
    const row = await db.get<{ count: number; locked_until: number }>(
      'SELECT count, locked_until FROM rate_limits WHERE bucket_key = ?',
      [lockKey],
    );
    if (!row) return { locked: false, retrySec: 0 };
    const now = Date.now();
    if (Number(row.locked_until) > now) {
      return { locked: true, retrySec: Math.max(1, Math.ceil((Number(row.locked_until) - now) / 1000)) };
    }
    if (Number(row.locked_until) > 0 && Number(row.locked_until) <= now) {
      await db.run('DELETE FROM rate_limits WHERE bucket_key = ?', [lockKey]);
    }
    return { locked: false, retrySec: 0 };
  }

  async function recordPersistentFailure(lockKey: string, maxFails: number, lockMs: number): Promise<void> {
    const now = Date.now();
    const row = await db.get<{ count: number; reset_at: number; locked_until: number }>(
      'SELECT count, reset_at, locked_until FROM rate_limits WHERE bucket_key = ?',
      [lockKey],
    );
    const prevCount = row && Number(row.reset_at) > now ? Number(row.count) : 0;
    const fails = prevCount + 1;
    const lockedUntil = fails >= maxFails ? now + lockMs : 0;
    const resetAt = now + lockMs;
    await db.run(
      db.dialect === 'mysql'
        ? 'INSERT INTO rate_limits (bucket_key, count, reset_at, locked_until) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE count = VALUES(count), reset_at = VALUES(reset_at), locked_until = VALUES(locked_until)'
        : 'INSERT INTO rate_limits (bucket_key, count, reset_at, locked_until) VALUES (?, ?, ?, ?) ON CONFLICT(bucket_key) DO UPDATE SET count = excluded.count, reset_at = excluded.reset_at, locked_until = excluded.locked_until',
      [lockKey, fails, resetAt, lockedUntil],
    );
  }

  async function clearPersistentFailure(lockKey: string): Promise<void> {
    await db.run('DELETE FROM rate_limits WHERE bucket_key = ?', [lockKey]);
  }

  async function checkAdminLockout(ip: string): Promise<{ locked: boolean; retrySec: number }> {
    return checkPersistentLockout(`lock:admin:${ip}`);
  }

  async function recordAdminFailure(ip: string): Promise<void> {
    return recordPersistentFailure(`lock:admin:${ip}`, ADMIN_MAX_FAILS, LOCK_WINDOW_MS);
  }

  async function clearAdminFailure(ip: string): Promise<void> {
    return clearPersistentFailure(`lock:admin:${ip}`);
  }

  const apiKey = options?.disableExternalAi ? '' : process.env.GEMINI_API_KEY;
  const ai = apiKey
    ? new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: 15000,
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

  interface PlanPassRow {
    pass_code: string;
    order_reference_id: string;
    plan_id: string;
    total_days: number;
    customer_name: string;
    goal: string;
    profile_json: string;
    started_at: string;
    expires_at: string;
    recalibrations_used: number;
    max_recalibrations: number;
    last_recalibrated_at: string;
    created_at: string;
    updated_at: string;
  }

  async function generateUniquePassCode(runner: DbRunner = db): Promise<string> {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 10; attempt++) {
      const bytes = crypto.randomBytes(12);
      let code = 'FP-';
      for (let i = 0; i < 12; i++) {
        code += alphabet[bytes[i] % alphabet.length];
      }
      const existing = await runner.get('SELECT pass_code FROM plan_passes WHERE pass_code = ?', [code]);
      if (!existing) return code;
    }
    return `FP-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  }

  const PASS_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
  let ephemeralDevWrappingKey: Buffer | null = null;
  async function getTokenWrappingKey(): Promise<Buffer> {
    const envSecret = (options?.tokenSecret ?? process.env.FITPLAN_TOKEN_SECRET ?? '').trim();
    if (envSecret.length >= 32) {
      return crypto.createHash('sha256').update(envSecret).digest();
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'FITPLAN_TOKEN_SECRET environment variable (minimum 32 chars) must be configured in production.',
      );
    }
    if (envSecret.length >= 16) {
      return crypto.createHash('sha256').update(envSecret).digest();
    }
    // Non-production fallback kept strictly in memory — NEVER stored alongside ciphertext in the DB
    if (!ephemeralDevWrappingKey) {
      ephemeralDevWrappingKey = crypto.randomBytes(32);
    }
    return ephemeralDevWrappingKey;
  }

  async function encryptSecretToken(rawToken: string): Promise<string> {
    const key = await getTokenWrappingKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(rawToken, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}.${tag.toString('hex')}.${enc.toString('hex')}`;
  }

  async function decryptSecretToken(payload: string): Promise<string> {
    const parts = String(payload || '').split('.');
    if (parts.length !== 3) return '';
    try {
      const key = await getTokenWrappingKey();
      const iv = Buffer.from(parts[0], 'hex');
      const tag = Buffer.from(parts[1], 'hex');
      const data = Buffer.from(parts[2], 'hex');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    } catch {
      return '';
    }
  }

  async function issueOrderAccessToken(referenceId: string, idempotencyKey?: string): Promise<string> {
    const raw = crypto.randomBytes(24).toString('base64url');
    await setSetting(`order_token_hash:${referenceId}`, sha256Hex(raw));
    await setSetting(`order_token_enc:${referenceId}`, await encryptSecretToken(raw));
    if (idempotencyKey && idempotencyKey.length >= 16) {
      await setSetting(`order_idem_hash:${referenceId}`, sha256Hex(idempotencyKey));
    }
    return raw;
  }

  async function recoverOrderTokenForAuthorizedRetry(
    referenceId: string,
    idempotencyKey: string,
    candidateOrderToken: string,
  ): Promise<string | undefined> {
    const tokenCheck = await verifyOrderAccessToken(referenceId, candidateOrderToken);
    let authorized = tokenCheck.valid;
    if (!authorized && idempotencyKey && idempotencyKey.length >= 16) {
      const storedIdem = await getSetting(`order_idem_hash:${referenceId}`, '');
      if (storedIdem && timingSafeComparePlaintext(sha256Hex(idempotencyKey), storedIdem)) {
        authorized = true;
      }
    }
    if (!authorized) return undefined;
    if (tokenCheck.valid && candidateOrderToken) return candidateOrderToken;
    const storedEnc = await getSetting(`order_token_enc:${referenceId}`, '');
    const storedHash = await getSetting(`order_token_hash:${referenceId}`, '');
    if (storedEnc && storedHash) {
      const unwrapped = await decryptSecretToken(storedEnc);
      if (unwrapped && timingSafeComparePlaintext(sha256Hex(unwrapped), storedHash)) {
        return unwrapped;
      }
    }
    return undefined;
  }

  async function verifyOrderAccessToken(referenceId: string, candidateToken: string): Promise<{ hasHash: boolean; valid: boolean }> {
    const storedHash = await getSetting(`order_token_hash:${referenceId}`, '');
    if (!storedHash) return { hasHash: false, valid: false };
    if (!candidateToken || candidateToken.length < 16) return { hasHash: true, valid: false };
    return {
      hasHash: true,
      valid: timingSafeComparePlaintext(sha256Hex(candidateToken), storedHash),
    };
  }

  async function ensurePassAccessToken(passCode: string, forceRotate = false): Promise<string> {
    const cleanCode = passCode.toUpperCase();
    if (!forceRotate) {
      const existingHash = await getSetting(`pass_token_hash:${cleanCode}`, '');
      const existingEnc = await getSetting(`pass_token_enc:${cleanCode}`, '');
      if (existingHash && existingEnc) {
        const unwrapped = await decryptSecretToken(existingEnc);
        if (unwrapped && timingSafeComparePlaintext(sha256Hex(unwrapped), existingHash)) {
          return unwrapped;
        }
      }
    }
    const rawToken = crypto.randomBytes(24).toString('base64url');
    await setSetting(`pass_token_hash:${cleanCode}`, sha256Hex(rawToken));
    await setSetting(`pass_token_enc:${cleanCode}`, await encryptSecretToken(rawToken));
    await setSetting(`pass_token_revoked:${cleanCode}`, '0');
    if (forceRotate) {
      await db.run('UPDATE pass_sessions SET revoked = 1 WHERE pass_code = ?', [cleanCode]);
    }
    return rawToken;
  }

  async function revokePassTokens(passCode: string): Promise<void> {
    const cleanCode = passCode.toUpperCase();
    await setSetting(`pass_token_revoked:${cleanCode}`, '1');
    await db.run('UPDATE pass_sessions SET revoked = 1 WHERE pass_code = ?', [cleanCode]);
  }

  async function issuePassSessionToken(passCode: string, res: Response, req: Request): Promise<string> {
    const cleanCode = passCode.toUpperCase();
    const nowMs = Date.now();
    await db.run('DELETE FROM pass_sessions WHERE expires_at <= ?', [nowMs]);
    const rawSession = `ps_${crypto.randomBytes(24).toString('base64url')}`;
    await db.run(
      'INSERT INTO pass_sessions (token_hash, pass_code, expires_at, revoked, created_at) VALUES (?, ?, ?, 0, ?)',
      [sha256Hex(rawSession), cleanCode, nowMs + PASS_SESSION_TTL_MS, new Date(nowMs).toISOString()],
    );
    const cookieAttrs = isRequestHttps(req)
      ? 'HttpOnly; Secure; SameSite=None; Partitioned; Path=/api; Max-Age=86400'
      : 'HttpOnly; SameSite=Lax; Path=/api; Max-Age=86400';
    res.append('Set-Cookie', `fitplan_pass_session=${encodeURIComponent(rawSession)}; ${cookieAttrs}`);
    return rawSession;
  }

  async function verifyPassAccessToken(
    passCode: string,
    candidateToken: string,
  ): Promise<{ hasHash: boolean; valid: boolean; revoked?: boolean; expired?: boolean; viaSession?: boolean }> {
    const cleanCode = passCode.toUpperCase();
    const isRevoked = (await getSetting(`pass_token_revoked:${cleanCode}`, '0')) === '1';
    if (isRevoked) return { hasHash: true, valid: false, revoked: true };

    const storedHash = await getSetting(`pass_token_hash:${cleanCode}`, '');
    if (!candidateToken || candidateToken.length < 16) {
      return { hasHash: Boolean(storedHash), valid: false };
    }

    // Check short-lived exchanged session tokens first
    if (candidateToken.startsWith('ps_')) {
      const sess = await db.get<{ pass_code: string; expires_at: number; revoked: number }>(
        'SELECT pass_code, expires_at, revoked FROM pass_sessions WHERE token_hash = ?',
        [sha256Hex(candidateToken)],
      );
      if (!sess || sess.pass_code !== cleanCode) return { hasHash: Boolean(storedHash), valid: false };
      if (Number(sess.revoked) === 1) return { hasHash: true, valid: false, revoked: true };
      if (Number(sess.expires_at) <= Date.now()) return { hasHash: true, valid: false, expired: true };
      return { hasHash: true, valid: true, viaSession: true };
    }

    if (!storedHash) return { hasHash: false, valid: false };
    return {
      hasHash: true,
      valid: timingSafeComparePlaintext(sha256Hex(candidateToken), storedHash),
    };
  }

  function extractPassTokenFromRequest(req: Request): string {
    const fromHeader = String(req.headers['x-pass-token'] || '').trim();
    if (fromHeader) return fromHeader;
    const cookies = parseCookieHeader(req.headers.cookie);
    if (cookies.fitplan_pass_session) return cookies.fitplan_pass_session;
    const fromBody = typeof req.body?.passToken === 'string' ? req.body.passToken.trim() : '';
    if (fromBody) return fromBody;
    // Query param kept only as last-resort backward compatibility; new links use URL fragment #t=
    const fromQuery = typeof req.query?.t === 'string' ? req.query.t.trim() : '';
    return fromQuery;
  }

  function extractOrderTokenFromRequest(req: Request): string {
    const fromHeader = String(req.headers['x-order-token'] || '').trim();
    if (fromHeader) return fromHeader;
    const fromBody = typeof req.body?.orderToken === 'string' ? req.body.orderToken.trim() : '';
    if (fromBody) return fromBody;
    const fromQuery = typeof req.query?.ot === 'string' ? req.query.ot.trim() : '';
    return fromQuery;
  }

  function sanitizeProfileSnapshot(raw: unknown): Record<string, unknown> | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    try {
      const serialized = JSON.stringify(raw);
      if (serialized.length > 16000) return null;
      return JSON.parse(serialized) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  function sanitizeTrackerProgress(raw: unknown): Record<string, Record<string, unknown>> | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out: Record<string, Record<string, unknown>> = {};
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length > 200) return null;
    for (const [dayKey, val] of entries) {
      const dayNum = parseInt(dayKey, 10);
      if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 180) continue;
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      const row = val as Record<string, unknown>;
      const exDone = Array.isArray(row.exerciseDone)
        ? row.exerciseDone.slice(0, 12).map((b) => Boolean(b))
        : [];
      const rawDateIso = typeof row.dateIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.dateIso.trim())
        ? row.dateIso.trim()
        : '';
      const rawWeight = Number(row.weightKg);
      const cleanWeight = Number.isFinite(rawWeight) && rawWeight >= 25 && rawWeight <= 260
        ? Math.round(rawWeight * 10) / 10
        : undefined;
      const rawWaist = Number(row.waistCm);
      const cleanWaist = Number.isFinite(rawWaist) && rawWaist >= 40 && rawWaist <= 200
        ? Math.round(rawWaist * 10) / 10
        : undefined;
      const cleanSteps = Math.max(0, Math.min(60000, Math.round(Number(row.stepsCount) || 0)));
      const cleanOffPlanCount = Math.max(0, Math.min(25, Math.round(Number(row.offPlanCount) || 0)));
      const cleanOffPlanKcal = Math.max(0, Math.min(5000, Math.round(Number(row.offPlanKcal) || 0)));
      const cleanCustomDrinksCount = Math.max(0, Math.min(10, Math.round(Number(row.customDrinksCount) || 0)));
      const rawCalAdj = Number(row.calorieAdjustmentKcal);
      const cleanCalAdj = Number.isFinite(rawCalAdj) && rawCalAdj !== 0
        ? Math.max(-450, Math.min(450, Math.round(rawCalAdj)))
        : undefined;
      const cleanCalories = Math.max(0, Math.min(8000, Math.round(Number(row.caloriesLogged) || 0)));
      const cleanProtein = Math.max(0, Math.min(500, Math.round(Number(row.proteinLogged) || 0)));
      const cleanNote = typeof row.note === 'string' ? row.note.replace(/\s+/g, ' ').trim().slice(0, 240) : '';
      const cleanUpdatedAt = typeof row.updatedAt === 'string' ? row.updatedAt.trim().slice(0, 40) : '';
      out[String(dayNum)] = {
        dateIso: rawDateIso,
        breakfast: Boolean(row.breakfast),
        lunch: Boolean(row.lunch),
        dinner: Boolean(row.dinner),
        snacks: Boolean(row.snacks),
        workout: Boolean(row.workout),
        sleep: Boolean(row.sleep),
        sleepHours: Math.max(0, Math.min(24, Math.round((Number(row.sleepHours) || 0) * 10) / 10)),
        sleepSource: row.sleepSource === 'google_fit' ? 'google_fit' : 'manual',
        waterGlasses: Math.max(0, Math.min(30, Math.round(Number(row.waterGlasses) || 0))),
        exerciseDone: exDone,
        ...(cleanWeight !== undefined ? { weightKg: cleanWeight } : {}),
        ...(cleanWaist !== undefined ? { waistCm: cleanWaist } : {}),
        ...(cleanSteps > 0 ? { stepsCount: cleanSteps } : {}),
        ...(cleanOffPlanCount > 0 ? { offPlanCount: cleanOffPlanCount } : {}),
        ...(cleanOffPlanKcal > 0 ? { offPlanKcal: cleanOffPlanKcal } : {}),
        ...(cleanCustomDrinksCount > 0 ? { customDrinksCount: cleanCustomDrinksCount } : {}),
        ...(cleanCalAdj !== undefined ? { calorieAdjustmentKcal: cleanCalAdj } : {}),
        ...(cleanCalories > 0 ? { caloriesLogged: cleanCalories } : {}),
        ...(cleanProtein > 0 ? { proteinLogged: cleanProtein } : {}),
        ...(cleanNote ? { note: cleanNote } : {}),
        ...(cleanUpdatedAt ? { updatedAt: cleanUpdatedAt } : {}),
      };
    }
    try {
      if (JSON.stringify(out).length > 96000) return null;
    } catch {
      return null;
    }
    return out;
  }

  function getPublicOrigin(req: Request): string {
    const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const proto = rawProto === 'http' ? 'http' : 'https';
    const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
    const safeHost = rawHost.replace(/[^a-zA-Z0-9.:-]/g, '');
    const envAppUrl = (process.env.APP_URL || '').trim();
    if ((!safeHost || safeHost.startsWith('localhost') || safeHost.startsWith('127.0.0.1')) && envAppUrl && envAppUrl !== 'MY_APP_URL') {
      try {
        const parsed = new URL(envAppUrl);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return parsed.origin;
        }
      } catch {
        // Fallback to host header below
      }
    }
    return `${proto}://${safeHost || 'localhost:3000'}`;
  }

  function computeRemainingDays(expiresAtIso: string, totalDays: number): number {
    const expMs = Date.parse(expiresAtIso);
    if (!Number.isFinite(expMs)) return 0;
    const diffMs = expMs - Date.now();
    if (diffMs <= 0) return 0;
    return Math.min(totalDays, Math.max(1, Math.ceil(diffMs / 86400000)));
  }

  async function ensurePlanPassForOrder(
    order: PaymentOrderRow & { profile_snapshot?: string },
    incomingProfile?: Record<string, unknown> | null,
    runner: DbRunner = db,
    options?: { skipAccessToken?: boolean },
  ): Promise<PlanPassRow | null> {
    if (!order || !order.reference_id) return null;

    // Re-read authoritative order status from database before creating or returning a pass
    const currentOrder = await runner.get<PaymentOrderRow & { profile_snapshot?: string }>(
      'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
      [order.reference_id],
    );
    if (!currentOrder || currentOrder.status !== 'APPROVED') return null;

    // Safeguard 1: Verify canonical plan exists and paid amount matches server-owned tier price to the cent
    const canonicalTier = PLAN_TIERS_SERVER[currentOrder.plan_id];
    if (!canonicalTier) return null;
    const paidCents = Math.round(Number(currentOrder.amount_usd) * 100);
    const expectedCents = Math.round(canonicalTier.priceUsd * 100);
    if (!Number.isFinite(paidCents) || paidCents !== expectedCents) {
      return null;
    }

    // Safeguard 2: Automatic EVC API orders require gateway approval + transaction ID (unless Admin override)
    if (
      currentOrder.payment_method === 'evc_api' &&
      currentOrder.verified_by !== 'Admin'
    ) {
      const hasTxId = Boolean(String(currentOrder.external_tx_id || '').trim());
      const gwApproved = String(currentOrder.gateway_state || '').toUpperCase() === 'APPROVED';
      if (!hasTxId || !gwApproved) {
        return null;
      }
    }

    const existing = await runner.get<PlanPassRow>(
      'SELECT * FROM plan_passes WHERE order_reference_id = ?',
      [currentOrder.reference_id],
    );

    const now = new Date().toISOString();

    if (existing) {
      // Safeguard 3: Never resurrect a pass whose token was revoked (e.g. refund/reversal)
      const revokedRow = await runner.get<{ value: string }>(
        'SELECT `value` FROM app_settings WHERE `key` = ?',
        [`pass_token_revoked:${existing.pass_code.toUpperCase()}`],
      );
      if (revokedRow?.value === '1') {
        return null;
      }
      if (incomingProfile && Object.keys(incomingProfile).length > 0) {
        const serialized = JSON.stringify(incomingProfile);
        await runner.run('UPDATE plan_passes SET profile_json = ?, updated_at = ? WHERE pass_code = ?', [
          serialized,
          now,
          existing.pass_code,
        ]);
        existing.profile_json = serialized;
        existing.updated_at = now;
      }
      return existing;
    }

    const tier = canonicalTier;
    const passCode = await generateUniquePassCode(runner);
    const startDate =
      currentOrder.updated_at && Number.isFinite(Date.parse(currentOrder.updated_at))
        ? new Date(currentOrder.updated_at)
        : new Date();
    const expiresDate = new Date(startDate.getTime() + tier.totalDays * 86400000);
    const maxRecalibrations = Math.max(2, tier.months * 2);

    let profileJson = '{}';
    if (incomingProfile && Object.keys(incomingProfile).length > 0) {
      profileJson = JSON.stringify(incomingProfile);
    } else if (currentOrder.profile_snapshot && currentOrder.profile_snapshot.length > 2) {
      profileJson = currentOrder.profile_snapshot;
    }

    try {
      await runner.run(
        `INSERT INTO plan_passes (
          pass_code, order_reference_id, plan_id, total_days, customer_name, goal,
          profile_json, started_at, expires_at, recalibrations_used, max_recalibrations,
          last_recalibrated_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, '', ?, ?)`,
        [
          passCode,
          currentOrder.reference_id,
          currentOrder.plan_id,
          tier.totalDays,
          currentOrder.customer_name,
          currentOrder.goal || '',
          profileJson,
          startDate.toISOString(),
          expiresDate.toISOString(),
          maxRecalibrations,
          now,
          now,
        ],
      );
    } catch (insertErr: unknown) {
      // Handle concurrent duplicate pass creation safely via UNIQUE(order_reference_id)
      const raceExisting = await runner.get<PlanPassRow>(
        'SELECT * FROM plan_passes WHERE order_reference_id = ?',
        [currentOrder.reference_id],
      );
      if (raceExisting) {
        return raceExisting;
      }
      throw insertErr;
    }

    if (!options?.skipAccessToken && runner === db) {
      await ensurePassAccessToken(passCode);
    }
    return (await runner.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [passCode])) || null;
  }

  async function buildPassPayload(req: Request, pass: PlanPassRow, includeAccessToken = true) {
    const origin = getPublicOrigin(req);
    const passToken = includeAccessToken ? await ensurePassAccessToken(pass.pass_code) : '';
    const checkinUrl = includeAccessToken && passToken
      ? `${origin}/checkin/${encodeURIComponent(pass.pass_code)}#t=${encodeURIComponent(passToken)}`
      : `${origin}/checkin/${encodeURIComponent(pass.pass_code)}`;
    const qrDataUrl = includeAccessToken
      ? await QRCode.toDataURL(checkinUrl, {
          width: 240,
          margin: 1,
          color: { dark: '#0F1E2E', light: '#FFFFFF' },
        })
      : '';
    const remainingDays = computeRemainingDays(pass.expires_at, pass.total_days);
    const isExpired = remainingDays <= 0;
    const maxRecal = Number(pass.max_recalibrations) || 6;
    const usedRecal = Number(pass.recalibrations_used) || 0;
    const tier = PLAN_TIERS_SERVER[pass.plan_id] || PLAN_TIERS_SERVER['3m'];

    return {
      passCode: pass.pass_code,
      ...(includeAccessToken ? { passToken, orderReferenceId: pass.order_reference_id, customerName: pass.customer_name, goal: pass.goal, checkinUrl, qrDataUrl } : {}),
      planId: pass.plan_id,
      planLabel: tier.label,
      totalDays: pass.total_days,
      remainingDays,
      isExpired,
      startedAt: pass.started_at,
      expiresAt: pass.expires_at,
      recalibrationsUsed: usedRecal,
      maxRecalibrations: maxRecal,
      recalibrationsRemaining: Math.max(0, maxRecal - usedRecal),
      lastRecalibratedAt: pass.last_recalibrated_at,
    };
  }

  async function getSetting(key: string, fallback = ''): Promise<string> {
    const row = await db.get<{ value: string }>('SELECT `value` FROM app_settings WHERE `key` = ?', [key]);
    return row ? row.value : fallback;
  }

  async function setSetting(key: string, value: string): Promise<void> {
    await db.upsertSetting(key, value, new Date().toISOString());
  }

  /**
   * Read-only readiness check verifying that the Step 2 additive WaafiPay schema migration
   * has been explicitly applied before any direct WaafiPay EVC Plus request is allowed.
   * Never executes DDL or auto-migrates.
   */
  async function checkWaafiPaySchemaReadiness(
    runner: DbRunner = db,
  ): Promise<{ ready: boolean; missingColumns: string[]; missingWebhookTable: boolean }> {
    const requiredCols = WAAFIPAY_PAYMENT_ORDER_COLUMNS.map((c) => c.name);
    try {
      let existingCols: string[] = [];
      let webhookTableExists = false;

      if (runner.dialect === 'mysql') {
        const colRows = await runner.all<{ COLUMN_NAME: string }>(
          `SELECT COLUMN_NAME
           FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_orders'`,
        );
        existingCols = colRows.map((r) => String(r.COLUMN_NAME || '').toLowerCase());
        const tblRow = await runner.get<{ cnt: number }>(
          `SELECT COUNT(*) AS cnt
           FROM INFORMATION_SCHEMA.TABLES
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
          [WAAFIPAY_WEBHOOK_EVENTS_TABLE],
        );
        webhookTableExists = Number(tblRow?.cnt || 0) > 0;
      } else {
        const colRows = await runner.all<{ name: string }>('PRAGMA table_info(payment_orders)');
        existingCols = colRows.map((r) => String(r.name || '').toLowerCase());
        const tblRow = await runner.get<{ name: string }>(
          `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
          [WAAFIPAY_WEBHOOK_EVENTS_TABLE],
        );
        webhookTableExists = Boolean(tblRow?.name);
      }

      const colSet = new Set(existingCols);
      const missingColumns = requiredCols.filter((c) => !colSet.has(c.toLowerCase()));
      const missingWebhookTable = !webhookTableExists;
      return {
        ready: missingColumns.length === 0 && !missingWebhookTable,
        missingColumns,
        missingWebhookTable,
      };
    } catch {
      return {
        ready: false,
        missingColumns: [...requiredCols],
        missingWebhookTable: true,
      };
    }
  }

  function getEvcApiConfig() {
    const waafi = resolveWaafiPayConfig(process.env);
    const summary = describeWaafiPayConfig(waafi);
    return {
      configured: summary.configured,
      env: summary.env,
      timeoutMs: summary.timeoutMs,
      waafi,
    };
  }

  function validateIdempotencyKeyInput(raw: unknown): { valid: true; key: string; hash: string } | { valid: false } {
    const trimmed = String(raw ?? '').trim();
    if (!/^[A-Za-z0-9._:-]{16,120}$/.test(trimmed)) {
      return { valid: false };
    }
    return {
      valid: true,
      key: trimmed,
      hash: sha256Hex(`waafipay:${trimmed}`),
    };
  }

  function isUniqueConstraintError(err: unknown): boolean {
    const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
    return msg.includes('unique constraint') || msg.includes('duplicate entry') || msg.includes('er_dup_entry');
  }

  function isEnvAdminPasscodeSet(): boolean {
    return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length >= 4);
  }

  async function isAdminPasscodeConfigured(): Promise<boolean> {
    if (isEnvAdminPasscodeSet()) return true;
    const storedHash = await getSetting('admin_passcode_hash', '');
    return storedHash.includes(':');
  }

  async function verifyAdminCredentials(candidate: string): Promise<boolean> {
    if (isEnvAdminPasscodeSet()) {
      return timingSafeComparePlaintext(candidate, process.env.ADMIN_PASSCODE!.trim());
    }
    const storedHash = await getSetting('admin_passcode_hash', '');
    if (!storedHash) return false;
    return verifyScryptPasscode(candidate, storedHash);
  }

  async function issueAdminSessionToken(): Promise<string> {
    const nowMs = Date.now();
    await db.run('DELETE FROM admin_sessions WHERE expires_at <= ?', [nowMs]);
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = nowMs + 12 * 60 * 60 * 1000;
    await db.run('INSERT INTO admin_sessions (token_hash, expires_at, created_at) VALUES (?, ?, ?)', [
      tokenHash,
      expiresAt,
      new Date(nowMs).toISOString(),
    ]);
    return rawToken;
  }

  function extractBearerToken(req: Request): string {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return '';
    return header.slice(7).trim();
  }

  async function isBearerTokenValid(token: string): Promise<boolean> {
    if (!token || token.length < 16) return false;
    const tokenHash = sha256Hex(token);
    const row = await db.get<{ expires_at: number }>(
      'SELECT expires_at FROM admin_sessions WHERE token_hash = ?',
      [tokenHash]
    );
    if (!row) return false;
    if (Number(row.expires_at) <= Date.now()) {
      await db.run('DELETE FROM admin_sessions WHERE token_hash = ?', [tokenHash]);
      return false;
    }
    return true;
  }

  async function requireAdmin(req: Request, res: Response, next: NextFunction) {
    try {
      const token = extractBearerToken(req);
      if (!(await isBearerTokenValid(token))) {
        return res.status(401).json({
          success: false,
          message: 'Fadlan gal maamulka (Admin login waa loo baahan yahay).'
        });
      }
      next();
    } catch (err) {
      console.error('Admin auth check error:', err);
      res.status(500).json({ success: false, message: 'Cilad xaqiijin ah ayaa dhacday.' });
    }
  }

  const QUESTIONNAIRE_FUNNEL_STEPS: Array<{ step: number; label: string }> = [
    { step: 1, label: 'Magaca & Jinsiga' },
    { step: 2, label: 'Xogta Jirka & Biyaha' },
    { step: 3, label: 'Shaqada, Hurdada & Biyaha' },
    { step: 4, label: 'Yoolka Jirdhiska' },
    { step: 5, label: 'Goobta & Caafimaadka' },
    { step: 6, label: 'Jadwalka Jimicsiga' },
    { step: 7, label: 'Quraac (Breakfast)' },
    { step: 8, label: 'Qado (Lunch)' },
    { step: 9, label: 'Casho & Snacks' },
    { step: 10, label: 'Cabitaannada, Caadooyinka & Supplements' },
    { step: 11, label: 'Natiijada & Xirmada Lacagta' },
  ];

  function detectDeviceType(explicitType: unknown, req: Request): string {
    const cleanExplicit = sanitizeText(explicitType, 20).toLowerCase();
    if (cleanExplicit === 'mobile' || cleanExplicit === 'tablet' || cleanExplicit === 'desktop') {
      return cleanExplicit;
    }
    const ua = String(req.headers['user-agent'] || '').toLowerCase();
    if (/ipad|tablet/.test(ua)) return 'tablet';
    if (/mobi|android|iphone|ipod/.test(ua)) return 'mobile';
    return 'desktop';
  }

  // Public lightweight visitor funnel telemetry
  app.post('/api/analytics/visit', async (req, res) => {
    try {
      const rawSessionId = String(req.body?.sessionId || '').trim();
      if (!/^[a-zA-Z0-9_-]{8,72}$/.test(rawSessionId)) {
        return res.status(400).json({ success: false, message: 'Session ID ma saxna.' });
      }

      const rawTotal = Math.round(Number(req.body?.totalSteps) || QUESTIONNAIRE_FUNNEL_STEPS.length);
      const totalSteps = Math.max(1, Math.min(20, rawTotal));
      const rawStep = Math.round(Number(req.body?.step) || 1);
      const currentStep = Math.max(1, Math.min(totalSteps, rawStep));
      const highestStep = currentStep;

      const canonicalLabel = QUESTIONNAIRE_FUNNEL_STEPS.find((s) => s.step === currentStep)?.label || '';
      const stepLabel = sanitizeText(req.body?.stepLabel, 140) || canonicalLabel;

      const completedQuestions = req.body?.completedQuestions === true || currentStep >= totalSteps ? 1 : 0;
      const reachedPayment = req.body?.reachedPayment === true || currentStep >= totalSteps ? 1 : 0;
      const paymentSubmitted = req.body?.paymentSubmitted === true ? 1 : 0;
      const orderReferenceId = sanitizeText(req.body?.orderReferenceId, 80);
      const goal = sanitizeText(req.body?.goal, 40);
      const planId = sanitizeText(req.body?.planId, 20);
      const customerName = sanitizeText(req.body?.customerName, 120);
      const deviceType = detectDeviceType(req.body?.deviceType, req);
      const referralCode = sanitizeReferralCode(req.body?.refCode || req.body?.referralCode);
      const demoViewed = req.body?.demoViewed === true ? 1 : 0;
      const now = new Date().toISOString();

      await db.upsertVisitorSession({
        session_id: rawSessionId,
        highest_step: highestStep,
        current_step: currentStep,
        total_steps: totalSteps,
        last_step_label: stepLabel,
        completed_questions: completedQuestions,
        reached_payment: reachedPayment,
        payment_submitted: paymentSubmitted,
        order_reference_id: orderReferenceId,
        goal,
        plan_id: planId,
        customer_name: customerName,
        device_type: deviceType,
        referral_code: referralCode,
        demo_viewed: demoViewed,
        demo_viewed_at: demoViewed ? now : '',
        started_at: now,
        last_active_at: now,
      });

      res.json({ success: true });
    } catch (err) {
      console.error('Visitor analytics ingest error:', err);
      res.status(500).json({ success: false });
    }
  });

  const DEFAULT_EDAHAB_USSD_TEMPLATE = '*113*{MERCHANT}*{AMOUNT}#';

  function sanitizeUssdTemplate(raw: unknown): string {
    const cleaned = String(raw ?? '').trim().slice(0, 64);
    if (!cleaned) return DEFAULT_EDAHAB_USSD_TEMPLATE;
    if (!/^[0-9*#+$A-Za-z{}_ -]+$/.test(cleaned)) {
      return DEFAULT_EDAHAB_USSD_TEMPLATE;
    }
    return cleaned;
  }

  function sanitizeQrImageValue(raw: unknown): { ok: true; value: string } | { ok: false; message: string } {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) return { ok: true, value: '' };
    if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
      if (trimmed.length > 220_000) {
        return { ok: false, message: 'Sawirka QR Code-ka aad ayuu u weyn yahay. Fadlan dooro sawir ka yar 160KB.' };
      }
      return { ok: true, value: trimmed };
    }
    if (trimmed.startsWith('/assets/') && !trimmed.includes('..') && /^\/assets\/[A-Za-z0-9_./-]+$/.test(trimmed)) {
      return { ok: true, value: trimmed };
    }
    if (trimmed.startsWith('https://')) {
      try {
        const u = new URL(trimmed);
        if (u.protocol === 'https:' && trimmed.length <= 512) {
          return { ok: true, value: trimmed };
        }
      } catch {
        // fall through to error
      }
    }
    return {
      ok: false,
      message: 'Sawirka QR Code-ka waa inuu ahaadaa PNG/JPG/WebP ama link https:// sax ah (SVG lama oggola).',
    };
  }

  async function resolvePremierQrDisplay(
    uploadedImage: string,
    payload: string,
  ): Promise<{ qrImage: string; configured: boolean; uploaded: boolean }> {
    const cleanImg = uploadedImage ? sanitizeQrImageValue(uploadedImage) : { ok: true as const, value: '' };
    if (cleanImg.ok && cleanImg.value) {
      return { qrImage: cleanImg.value, configured: true, uploaded: true };
    }
    const cleanPayload = String(payload || '').trim().slice(0, 512);
    if (cleanPayload) {
      try {
        const dataUrl = await QRCode.toDataURL(cleanPayload, {
          errorCorrectionLevel: 'M',
          margin: 2,
          width: 360,
          color: { dark: '#0B1622', light: '#FFFFFF' },
        });
        return { qrImage: dataUrl, configured: true, uploaded: false };
      } catch (err) {
        console.error('Premier QR generate error:', err);
      }
    }
    return { qrImage: '', configured: false, uploaded: false };
  }

  // Public payment config (no secrets exposed)
  app.get('/api/public/payment-config', async (_req, res) => {
    try {
      const receiverNumber = await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101'));
      const edahabNumber = await getSetting('edahab_number', '0650000101');
      const edahabUssdTemplate = sanitizeUssdTemplate(await getSetting('edahab_ussd_template', DEFAULT_EDAHAB_USSD_TEMPLATE));
      const premierWalletNumber = await getSetting('premier_wallet_number', '0630000101');
      const premierQrRawImage = await getSetting('premier_wallet_qr_image', '');
      const premierQrPayload = await getSetting('premier_wallet_qr_payload', '');
      const premierQr = await resolvePremierQrDisplay(premierQrRawImage, premierQrPayload);
      const merchantName = await getSetting('manual_merchant_name', 'FitPlan Somalia');
      const supportPhone = await getSetting('support_phone', receiverNumber);
      const supportWhatsappNumber = sanitizeWhatsappNumber(await getSetting('support_whatsapp_number', ''));
      const supportWhatsappConfigured = isWhatsappSupportConfigured(supportWhatsappNumber);
      const supportHours = await getSetting('support_hours', 'Sabti – Khamiis · 08:00 AM – 09:00 PM');
      const evcConfig = getEvcApiConfig();
      const schemaReadiness = await checkWaafiPaySchemaReadiness(db);
      const testMode = resolveWaafiPayTestMode(evcConfig.waafi, process.env);
      res.json({
        success: true,
        receiverNumber,
        edahabNumber,
        edahabUssdTemplate,
        premierWalletNumber,
        premierWalletQrImage: premierQr.qrImage,
        premierWalletQrConfigured: premierQr.configured,
        premierWalletQrUploaded: premierQr.uploaded,
        merchantName,
        supportPhone,
        supportWhatsappNumber,
        supportWhatsappConfigured,
        supportHours,
        evcApiConfigured: evcConfig.configured && schemaReadiness.ready && !testMode.active,
        waafipayEnv: evcConfig.env,
        waafipayConfigured: evcConfig.configured,
        waafipaySchemaReady: schemaReadiness.ready,
        waafipayTestOnly: testMode.active,
        plans: PLAN_TIERS_SERVER
      });
    } catch (err) {
      console.error('Payment config error:', err);
      res.status(500).json({ success: false, message: 'Soo dejinta xogta bixinta way fashilantay.' });
    }
  });

  // Deterministic + AI-assisted Plan Generation (Adult 18+ DOB required; server locks calories/macros)
  app.post('/api/generate-plan', rateLimitMiddleware('gen-plan', 15, 60 * 1000), async (req, res) => {
    try {
      const { profile, goal, health, diet, planId } = req.body || {};
      const selectedTier = PLAN_TIERS_SERVER[String(planId || '3m')] || PLAN_TIERS_SERVER['3m'];

      const dobCheck = validateProfileAdultEligibility(profile || {});
      if (!dobCheck.valid) {
        return res.status(400).json({
          success: false,
          adultOnlyError: true,
          message: dobCheck.reason,
        });
      }

      const rawBarriers: string[] = Array.isArray(health?.barriers)
        ? health.barriers.map((x: unknown) => String(x))
        : [];
      const jointsText = String(health?.joints || '').toLowerCase();
      if (jointsText.includes('knee')) rawBarriers.push('knee_pain');
      if (jointsText.includes('back')) rawBarriers.push('back_pain');
      if (jointsText.includes('heart')) rawBarriers.push('heart_condition');
      const femaleStatus = String(profile?.femaleStatus || 'none');

      const metrics = calculateAdultMetrics({
        dob: dobCheck.dob,
        gender: profile?.gender,
        weightKg: profile?.weight ?? profile?.weightKg,
        heightCm: profile?.height ?? profile?.heightCm,
        activityLevel: profile?.job ?? profile?.activityLevel,
        goal: goal?.type ?? profile?.goal,
        femaleStatus,
        barriers: rawBarriers,
      });

      if (!ai) {
        const validated = validateAndNormalizePlanResponse({}, metrics, rawBarriers, femaleStatus);
        return res.json({
          success: true,
          isAi: false,
          message: 'Using deterministic evidence-calibrated FitPlan calculations.',
          planData: validated,
        });
      }

      const safeName = stripHtmlTags(profile?.name, 80) || 'Macmiil';
      const prompt = `
You are a Somali sports nutrition and fitness educator organizing a ${selectedTier.totalDays}-day FitPlan in clear Somali.
IMPORTANT SAFETY LOCK — YOU MUST OBEY THESE DETERMINISTIC TARGETS EXACTLY (do not alter numbers or invent clinical prescriptions):
- Client Adult Age: ${metrics.ageYears} (18+ verified)
- Locked Daily Calories: ${metrics.targetCalories} kcal
- Locked Macros: Protein ${metrics.proteinGrams}g, Carbs ${metrics.carbGrams}g, Fats ${metrics.fatGrams}g, Fiber ${metrics.fiberGrams}g
- Locked Water Target: ${metrics.waterLiters} L/day
- Health/Barriers: ${rawBarriers.join(', ') || 'none'} | Female Status: ${femaleStatus} | Location: ${stripHtmlTags(health?.location, 40) || 'home'}
- Food preferences: Morning: ${stripHtmlTags(diet?.morning, 120)}, Lunch: ${stripHtmlTags(diet?.lunch, 120)}, Dinner: ${stripHtmlTags(diet?.dinner, 120)}, Avoid: ${stripHtmlTags(diet?.avoid, 120)}
- Rules: ${metrics.clinicalNotices.join(' ')} Never prescribe high-intensity drills if heart_condition, back_pain, knee_pain, or pregnancy is present. Include warm-up and cool-down.

Return strict JSON matching:
{
  "coachAdviceSomali": "...",
  "mealPlan": [
    { "day": "Isniin", "breakfast": "...", "lunch": "...", "dinner": "...", "snack": "..." }
  ],
  "workoutPlan": [
    { "day": "Isniin", "focus": "...", "durationMinutes": 25, "exercises": ["..."] }
  ],
  "weeklyGoals": ["..."]
}
`;

      let rawParsed: unknown = {};
      let usedAi = false;
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
          },
        });
        rawParsed = JSON.parse(response.text || '{}');
        usedAi = true;
      } catch (aiErr) {
        console.error('Gemini generate-plan error, falling back to deterministic plan:', aiErr);
      }

      const validatedPlan = validateAndNormalizePlanResponse(rawParsed, metrics, rawBarriers, femaleStatus);
      res.json({
        success: true,
        isAi: usedAi,
        planData: validatedPlan,
      });
    } catch (error: any) {
      console.error('Generate-plan error:', error);
      res.status(400).json({
        success: false,
        message: error?.message || 'Dejinta qorshaha way fashilantay.',
      });
    }
  });

  // Marketing social kit
  app.post('/api/social-kit', async (_req, res) => {
    try {
      const posts = [
        {
          platform: 'TikTok / Reels',
          hook: 'Sidee ku dhimi kartaa miisaanka adigoo cunaaya cunto Soomaali ah oo garaamkeeda iyo koobkeeda la xisaabiyey? ⚽🔥',
          caption: 'Buugga FitPlan (1 Bil $5 • 3 Bilood $10 • 6 Bilood $15) wuxuu ku salaysan yahay qaaciddada cilmiga (BMR, TDEE, BMI, Fiber & Progressive Overload). Ka bilow maanta!',
          cta: 'Diyaarso Buuggaaga Hadda ($5/$10/$15) 🚀',
          imagePrompt: 'Professional athletic fitness dashboard mockup in Deep Navy #0F1E2E and Emerald Green #10B981, personalized meal and workout plan, high quality mobile screen'
        },
        {
          platform: 'Facebook / Instagram',
          hook: '⚽ Qorshaha Cuntada, Liiska Suuqa & Jimicsiga ee ku habboon shaqadaada iyo caafimaadkaaga!',
          caption: 'FitPlan wuxuu xisaabiyaa baahidaada tamarta, garaamka cuntada, cabbirka koobka/qaaddada, iyo jadwalka tababarka bil kasta sii horumaraya. Hel buuggaaga PDF isla maanta.',
          cta: 'Dooro Xirmadaada - Laga Bilaabo $5 💎',
          imagePrompt: 'FitPlan nutrition and workout schedule card showing daily calories, fiber, and macros, Warm Amber #F59E0B accents, Deep Navy #0F1E2E background'
        }
      ];
      res.json({ success: true, posts });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Shared create-first, charge-second WaafiPay EVC Plus checkout workflow
  // Reused identically by public /api/payments/hormuud/evc-pay (when test mode is off)
  // and requireAdmin /api/admin/waafipay/test-purchase (during WAAFIPAY_TEST_ONLY=true).
  async function executeCreateFirstWaafiPayCheckout(params: {
    req: Request;
    res: Response;
    waafiConfig: Extract<ReturnType<typeof resolveWaafiPayConfig>, { configured: true }>;
    testMode: ReturnType<typeof resolveWaafiPayTestMode>;
    explicitSecrets: string[];
    canonicalTier: { id: string; months: number; priceUsd: number; totalDays: number; label: string };
    normalizedPhone: string;
    storedSenderPhone: string;
    cleanProfile: Record<string, unknown> | null;
    dobCheck: { dob?: string; birthYear?: number };
    idempotencyKey: string;
    idempotencyKeyHash: string;
    candidateOrderToken: string;
    customerName: string;
    customerEmail?: string;
    goal: string;
    refCode: string;
    customerNote: string;
    adminTestResponse: boolean;
  }) {
    const {
      req,
      res,
      waafiConfig,
      testMode,
      explicitSecrets,
      canonicalTier,
      normalizedPhone,
      storedSenderPhone,
      cleanProfile,
      dobCheck,
      idempotencyKey,
      idempotencyKeyHash,
      candidateOrderToken,
      customerName,
      customerEmail,
      goal,
      refCode,
      customerNote,
      adminTestResponse,
    } = params;

    const planKey = canonicalTier.id;
    const numericAmount = canonicalTier.priceUsd;
    const safeName = sanitizeText(customerName, 100) || (adminTestResponse ? 'FitPlan Admin Test' : 'Macmiilka FitPlan');
    const safeEmail = sanitizeEmail(customerEmail);
    const safeGoal = sanitizeText(goal, 40);
    const safeRefCode = sanitizeReferralCode(refCode);
    const profileJsonStr = cleanProfile
      ? JSON.stringify({ ...cleanProfile, dob: dobCheck.dob, birthYear: dobCheck.birthYear })
      : '{}';
    const receiverNumber = await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101'));
    const newReferenceId = `EVC-${canonicalTier.months}M-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const newOrderId = crypto.randomUUID();
    const now = new Date().toISOString();

    // 7. Create-first: reserve payment_orders record inside a transaction BEFORE calling WaafiPay
    const reserveResult = await db.transaction(async (tx) => {
      const existingByIdem = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
        'SELECT * FROM payment_orders WHERE idempotency_key_hash = ? LIMIT 1',
        [idempotencyKeyHash],
      );
      if (existingByIdem) {
        return { kind: 'existing' as const, order: existingByIdem };
      }

      // Prevent rapid duplicate submissions for the exact same sender & plan within 2 minutes
      const recentCutoff = new Date(Date.now() - 120 * 1000).toISOString();
      const existingPending = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
        `SELECT * FROM payment_orders
         WHERE sender_phone = ? AND plan_id = ? AND status = 'PENDING_VERIFICATION' AND created_at >= ?
         ORDER BY created_at DESC LIMIT 1`,
        [storedSenderPhone, planKey, recentCutoff],
      );
      if (existingPending) {
        return { kind: 'existing' as const, order: existingPending };
      }

      try {
        await tx.run(
          `INSERT INTO payment_orders (
            id, reference_id, plan_id, amount_usd, payment_method, customer_name, customer_email,
            sender_phone, receiver_number, customer_note, goal, external_tx_id,
            status, rejection_reason, verified_by, profile_snapshot, referral_code,
            gateway_env, gateway_state, gateway_response_code, gateway_error_code,
            issuer_transaction_id, idempotency_key_hash, webhook_event_id, reconciled_at,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'evc_api', ?, ?, ?, ?, ?, ?, '', 'PENDING_VERIFICATION', '', '', ?, ?, ?, 'INITIATED', '', '', '', ?, NULL, NULL, ?, ?)`,
          [
            newOrderId,
            newReferenceId,
            planKey,
            numericAmount,
            safeName,
            safeEmail,
            storedSenderPhone,
            receiverNumber,
            customerNote,
            safeGoal,
            profileJsonStr,
            safeRefCode,
            waafiConfig.env,
            idempotencyKeyHash,
            now,
            now,
          ],
        );
      } catch (insertErr: unknown) {
        if (isUniqueConstraintError(insertErr)) {
          const raceExisting = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
            'SELECT * FROM payment_orders WHERE idempotency_key_hash = ? LIMIT 1',
            [idempotencyKeyHash],
          );
          if (raceExisting) {
            return { kind: 'existing' as const, order: raceExisting };
          }
        }
        throw insertErr;
      }

      const inserted = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
        'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
        [newReferenceId],
      );
      return { kind: 'created' as const, order: inserted! };
    });

    // Handle idempotent / duplicate replay without sending a second charge to WaafiPay
    if (reserveResult.kind === 'existing') {
      const existing = reserveResult.order;
      const isApproved = existing.status === 'APPROVED';
      const isRejected = existing.status === 'REJECTED';
      const msg = isApproved
        ? `Dalabkan (${existing.reference_id}) hore ayaa loo xaqiijiyey. Ha bixin mar kale.`
        : isRejected
          ? existing.rejection_reason || `Dalabkan (${existing.reference_id}) waa la diiday ama la joojiyey.`
          : `Dalabkan (${existing.reference_id}) weli waa la hubinayaa. Fadlan ha bixin mar kale hadda ilaa xaqiijintu dhammaato.`;

      if (adminTestResponse) {
        const passRow = isApproved ? await ensurePlanPassForOrder(existing, cleanProfile) : null;
        return res.json({
          success: isApproved || !isRejected,
          duplicate: true,
          adminTest: true,
          approved: isApproved,
          pending: existing.status === 'PENDING_VERIFICATION',
          rejected: isRejected,
          mode: existing.gateway_env || waafiConfig.env,
          verificationMode: 'automatic_gateway',
          referenceId: existing.reference_id,
          transactionId: existing.external_tx_id || '',
          issuerTransactionId: existing.issuer_transaction_id || '',
          planId: existing.plan_id,
          amountUsd: existing.amount_usd,
          status: existing.status,
          gatewayState: existing.gateway_state || existing.status,
          passCode: passRow?.pass_code || null,
          message: msg,
        });
      }

      const recoveredToken = await recoverOrderTokenForAuthorizedRetry(
        existing.reference_id,
        idempotencyKey,
        candidateOrderToken,
      );
      let passPayload = null;
      if (isApproved && recoveredToken) {
        const passRow = await ensurePlanPassForOrder(existing, cleanProfile);
        if (passRow) {
          passPayload = await buildPassPayload(req, passRow, true);
        }
      }
      return res.json({
        success: isApproved || !isRejected,
        duplicate: true,
        approved: isApproved,
        pending: existing.status === 'PENDING_VERIFICATION',
        rejected: isRejected,
        mode: existing.gateway_env || waafiConfig.env,
        verificationMode: existing.payment_method === 'evc_api' ? 'automatic_gateway' : 'manual_admin_verification',
        referenceId: existing.reference_id,
        ...(recoveredToken ? { orderToken: recoveredToken } : { requiresOrderRecovery: true }),
        transactionId: existing.external_tx_id || existing.reference_id,
        receiverNumber: existing.receiver_number,
        amountUsd: existing.amount_usd,
        status: existing.status,
        gatewayState: existing.gateway_state || existing.status,
        pass: passPayload,
        message: msg,
      });
    }

    const createdOrder = reserveResult.order;
    const referenceId = createdOrder.reference_id;

    // Issue orderToken BEFORE external network request so status can always be verified on timeout/crash
    const orderToken = await issueOrderAccessToken(referenceId, idempotencyKey);

    // 8. Charge-second: call isolated WaafiPay client outside DB transaction (no auto-retry)
    const requestId = crypto.randomUUID();
    const execResult = await executeWaafiPayPurchase({
      config: waafiConfig,
      input: {
        phone: normalizedPhone,
        amountUsd: numericAmount,
        referenceId,
        invoiceId: referenceId,
        description: `FitPlan ${canonicalTier.label}`,
        requestId,
        timestamp: now,
      },
      fetchImpl: options?.waafiPayFetchImpl,
    });

    const updatedAt = new Date().toISOString();
    const auditPhoneLabel = testMode.active ? '[TEST_PHONE_REDACTED]' : maskPhoneForAudit(normalizedPhone);

    // 8A. Timeout / network error / invalid JSON / ambiguous transport outcome -> keep PENDING_VERIFICATION
    if (!execResult.ok) {
      if (execResult.outcome === 'RESTRICTED_TEST_MODE') {
        console.warn(
          `WaafiPay purchase blocked by defense-in-depth test mode: ref=${referenceId} env=${waafiConfig.env}`,
        );
        await db.run(
          `UPDATE payment_orders
           SET status = 'REJECTED',
               rejection_reason = ?,
               gateway_state = 'RESTRICTED_TEST_MODE',
               updated_at = ?
           WHERE reference_id = ? AND status <> 'APPROVED'`,
          [
            'Adeegga tooska ah ee EVC Plus wuxuu hadda ku jiraa tijaabo xaddidan. Fadlan isticmaal habka Manual Payment.',
            updatedAt,
            referenceId,
          ],
        );
        const blockedStatus = !testMode.valid ? 503 : 403;
        return res.status(blockedStatus).json({
          success: false,
          approved: false,
          pending: false,
          restrictedTestMode: true,
          reasonCode: blockedStatus === 503 ? 'test_mode_not_configured' : 'restricted_test_mode',
          message:
            'Adeegga tooska ah ee EVC Plus wuxuu hadda ku jiraa tijaabo xaddidan oo maamulku wado. Fadlan isticmaal habka Manual Payment.',
        });
      }

      console.warn(
        `WaafiPay purchase uncertain: ref=${referenceId} env=${waafiConfig.env} phone=${auditPhoneLabel} outcome=${execResult.outcome} detail=${redactWaafiPaySecrets(execResult.safeErrorDetail, explicitSecrets)}`,
      );
      await db.run(
        `UPDATE payment_orders
         SET gateway_state = ?, updated_at = ?
         WHERE reference_id = ? AND status <> 'APPROVED'`,
        [execResult.outcome, updatedAt, referenceId],
      );
      if (adminTestResponse) {
        return res.status(202).json({
          success: false,
          adminTest: true,
          approved: false,
          pending: true,
          rejected: false,
          mode: waafiConfig.env,
          verificationMode: 'automatic_gateway',
          referenceId,
          transactionId: '',
          issuerTransactionId: '',
          planId: planKey,
          amountUsd: numericAmount,
          status: 'PENDING_VERIFICATION',
          gatewayState: execResult.outcome,
          passCode: null,
          message:
            'Lacag-bixinta tijaabada weli waa la hubinayaa (jawaabta adeegga way dib dhacday). Ha ku celin mar kale hadda ilaa xaaladda dalabka la xaqiijiyo.',
        });
      }
      return res.status(202).json({
        success: false,
        approved: false,
        pending: true,
        rejected: false,
        mode: waafiConfig.env,
        verificationMode: 'automatic_gateway',
        referenceId,
        orderToken,
        transactionId: '',
        status: 'PENDING_VERIFICATION',
        gatewayState: execResult.outcome,
        receiverNumber,
        amountUsd: numericAmount,
        pass: null,
        message:
          'Lacag-bixintaada weli waa la hubinayaa (jawaabta adeegga way dib dhacday). Fadlan ha bixin mar kale hadda ilaa xaaladda dalabka la xaqiijiyo.',
      });
    }

    const v = execResult.validation;
    console.info(
      `WaafiPay purchase result: ref=${referenceId} env=${execResult.env} phone=${testMode.active ? '[TEST_PHONE_REDACTED]' : execResult.maskedPhone} status=${v.status} responseCode=${v.responseCode || '-'} errorCode=${v.errorCode || '-'} approved=${v.isApproved}`,
    );

    // 8B. Strict approval check (defense-in-depth alongside validateWaafiPayPurchaseResponse)
    const strictVerified =
      v.isApproved === true &&
      v.status === 'APPROVED' &&
      v.responseCode === '2001' &&
      (!v.errorCode || v.errorCode === '0' || v.errorCode === '00') &&
      v.state === 'APPROVED' &&
      Boolean(v.transactionId) &&
      (!v.currency || v.currency === 'USD') &&
      v.txAmount !== null &&
      Math.round(v.txAmount * 100) === Math.round(numericAmount * 100) &&
      (!v.referenceId || v.referenceId === referenceId);

    if (strictVerified) {
      const activationResult = await db.transaction(async (tx) => {
        const current = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
          'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
          [referenceId],
        );
        if (!current) return { order: null, passRow: null, amountMismatch: false as const };

        // Verify stored order amount matches verified transaction amount to the cent
        if (Math.round(Number(current.amount_usd) * 100) !== Math.round(Number(v.txAmount) * 100)) {
          return { order: current, passRow: null, amountMismatch: true as const };
        }

        if (current.status !== 'APPROVED') {
          await tx.run(
            `UPDATE payment_orders
             SET status = 'APPROVED',
                 external_tx_id = ?,
                 issuer_transaction_id = ?,
                 gateway_state = 'APPROVED',
                 gateway_response_code = ?,
                 gateway_error_code = ?,
                 verified_by = ?,
                 rejection_reason = '',
                 updated_at = ?
             WHERE reference_id = ? AND status <> 'APPROVED'`,
            [
              v.transactionId,
              v.issuerTransactionId || '',
              v.responseCode,
              v.errorCode || '',
              `WaafiPay ${execResult.env}`,
              updatedAt,
              referenceId,
            ],
          );
        }

        const refreshed = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
          'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
          [referenceId],
        );
        const passRow = refreshed
          ? await ensurePlanPassForOrder(refreshed, cleanProfile, tx, { skipAccessToken: true })
          : null;
        return { order: refreshed || current, passRow, amountMismatch: false as const };
      });

      if (activationResult.amountMismatch || !activationResult.order || activationResult.order.status !== 'APPROVED') {
        await db.run(
          `UPDATE payment_orders
           SET gateway_state = 'AMOUNT_MISMATCH', gateway_response_code = ?, gateway_error_code = ?, updated_at = ?
           WHERE reference_id = ? AND status <> 'APPROVED'`,
          [v.responseCode, v.errorCode || '', updatedAt, referenceId],
        );
        if (adminTestResponse) {
          return res.status(202).json({
            success: false,
            adminTest: true,
            approved: false,
            pending: true,
            rejected: false,
            mode: execResult.env,
            verificationMode: 'automatic_gateway',
            referenceId,
            transactionId: '',
            issuerTransactionId: '',
            planId: planKey,
            amountUsd: numericAmount,
            status: 'PENDING_VERIFICATION',
            gatewayState: 'AMOUNT_MISMATCH',
            passCode: null,
            message:
              'Qaddarka lacagta la xaqiijiyey ma waafaqsana dalabka ($5.00). Ha ku celin mar kale ilaa xaaladda la hubiyo.',
          });
        }
        return res.status(202).json({
          success: false,
          approved: false,
          pending: true,
          rejected: false,
          mode: execResult.env,
          verificationMode: 'automatic_gateway',
          referenceId,
          orderToken,
          transactionId: '',
          status: 'PENDING_VERIFICATION',
          gatewayState: 'AMOUNT_MISMATCH',
          receiverNumber,
          amountUsd: numericAmount,
          pass: null,
          message:
            'Qaddarka lacagta la xaqiijiyey ma waafaqsana dalabka. Fadlan ha bixin mar kale hadda ilaa maamulka uu hubiyo.',
        });
      }

      if (activationResult.passRow) {
        await ensurePassAccessToken(activationResult.passRow.pass_code);
      }

      if (adminTestResponse) {
        return res.json({
          success: true,
          adminTest: true,
          approved: true,
          pending: false,
          rejected: false,
          mode: execResult.env,
          verificationMode: 'automatic_gateway',
          referenceId,
          transactionId: activationResult.order.external_tx_id || v.transactionId,
          issuerTransactionId: activationResult.order.issuer_transaction_id || v.issuerTransactionId || '',
          planId: planKey,
          amountUsd: numericAmount,
          status: 'APPROVED',
          gatewayState: 'APPROVED',
          passCode: activationResult.passRow?.pass_code || null,
          message: `Tijaabada Maamulka ee $${numericAmount}.00 (1m) waa la xaqiijiyey!`,
        });
      }

      const passPayload = activationResult.passRow
        ? await buildPassPayload(req, activationResult.passRow, true)
        : null;

      return res.json({
        success: true,
        approved: true,
        pending: false,
        rejected: false,
        mode: execResult.env,
        verificationMode: 'automatic_gateway',
        referenceId,
        orderToken,
        transactionId: activationResult.order.external_tx_id || v.transactionId,
        issuerTransactionId: activationResult.order.issuer_transaction_id || v.issuerTransactionId || '',
        status: 'APPROVED',
        gatewayState: 'APPROVED',
        receiverNumber,
        amountUsd: numericAmount,
        pass: passPayload,
        message: `Bixinta $${numericAmount} ee EVC Plus waa la xaqiijiyey!`,
      });
    }

    // 8C. Explicit declined or cancelled states -> REJECTED (never downgrade an already APPROVED order)
    if (v.status === 'DECLINED' || v.status === 'CANCELLED') {
      await db.run(
        `UPDATE payment_orders
         SET status = 'REJECTED',
             rejection_reason = ?,
             external_tx_id = ?,
             issuer_transaction_id = ?,
             gateway_state = ?,
             gateway_response_code = ?,
             gateway_error_code = ?,
             verified_by = ?,
             updated_at = ?
         WHERE reference_id = ? AND status <> 'APPROVED'`,
        [
          v.safeReasonSo,
          v.transactionId || '',
          v.issuerTransactionId || '',
          v.status,
          v.responseCode || '',
          v.errorCode || '',
          `WaafiPay ${execResult.env}`,
          updatedAt,
          referenceId,
        ],
      );
      if (adminTestResponse) {
        return res.json({
          success: false,
          adminTest: true,
          approved: false,
          pending: false,
          rejected: true,
          mode: execResult.env,
          verificationMode: 'automatic_gateway',
          referenceId,
          transactionId: v.transactionId || '',
          issuerTransactionId: v.issuerTransactionId || '',
          planId: planKey,
          amountUsd: numericAmount,
          status: 'REJECTED',
          gatewayState: v.status,
          passCode: null,
          message: v.safeReasonSo,
        });
      }
      return res.json({
        success: false,
        approved: false,
        pending: false,
        rejected: true,
        mode: execResult.env,
        verificationMode: 'automatic_gateway',
        referenceId,
        orderToken,
        transactionId: v.transactionId || '',
        status: 'REJECTED',
        gatewayState: v.status,
        receiverNumber,
        amountUsd: numericAmount,
        pass: null,
        message: v.safeReasonSo,
      });
    }

    // 8D. All other non-approved outcomes (PENDING, 2001 without APPROVED, AMOUNT_MISMATCH, REFERENCE_MISMATCH, MALFORMED, FAILED)
    // stay PENDING_VERIFICATION until verified reconciliation (never downgrade an already APPROVED order).
    const safeExternalTx =
      v.status === 'AMOUNT_MISMATCH' || v.status === 'REFERENCE_MISMATCH' ? '' : v.transactionId || '';
    await db.run(
      `UPDATE payment_orders
       SET external_tx_id = ?,
           issuer_transaction_id = ?,
           gateway_state = ?,
           gateway_response_code = ?,
           gateway_error_code = ?,
           updated_at = ?
       WHERE reference_id = ? AND status <> 'APPROVED'`,
      [
        safeExternalTx,
        v.issuerTransactionId || '',
        v.status,
        v.responseCode || '',
        v.errorCode || '',
        updatedAt,
        referenceId,
      ],
    );
    if (adminTestResponse) {
      return res.status(202).json({
        success: false,
        adminTest: true,
        approved: false,
        pending: true,
        rejected: false,
        mode: execResult.env,
        verificationMode: 'automatic_gateway',
        referenceId,
        transactionId: safeExternalTx,
        issuerTransactionId: v.issuerTransactionId || '',
        planId: planKey,
        amountUsd: numericAmount,
        status: 'PENDING_VERIFICATION',
        gatewayState: v.status,
        passCode: null,
        message:
          'Lacag-bixinta tijaabada weli waa la hubinayaa. Ha ku celin mar kale hadda ilaa xaaladda dalabka la xaqiijiyo.',
      });
    }
    return res.status(202).json({
      success: false,
      approved: false,
      pending: true,
      rejected: false,
      mode: execResult.env,
      verificationMode: 'automatic_gateway',
      referenceId,
      orderToken,
      transactionId: safeExternalTx,
      status: 'PENDING_VERIFICATION',
      gatewayState: v.status,
      receiverNumber,
      amountUsd: numericAmount,
      pass: null,
      message:
        'Lacag-bixintaada weli waa la hubinayaa. Fadlan ha bixin mar kale hadda ilaa xaaladda dalabka la xaqiijiyo.',
    });
  }

  // Hormuud WaafiPay EVC Plus Public Checkout Endpoint (create-first, charge-second, strict verification)
  app.post('/api/payments/hormuud/evc-pay', rateLimitMiddleware('pay-submit', 12, 5 * 60 * 1000), async (req, res) => {
    const waafiConfig = resolveWaafiPayConfig(process.env);
    const testMode = resolveWaafiPayTestMode(waafiConfig, process.env);
    const explicitSecrets = [
      ...(waafiConfig.configured ? [waafiConfig.apiKey, waafiConfig.apiUserId, waafiConfig.merchantUid] : []),
      ...collectWaafiPayTestPhoneRedactionValues(process.env),
    ];
    try {
      // 0. During WAAFIPAY_TEST_ONLY=true in production, public checkout MUST NOT initiate any WaafiPay charge.
      // Only an authenticated administrator via POST /api/admin/waafipay/test-purchase may run the restricted test.
      if (testMode.active) {
        if (!testMode.valid) {
          console.warn(`WaafiPay production test mode fail-closed (public route): reason=${testMode.reasonCode || 'invalid_config'}`);
          return res.status(503).json({
            success: false,
            approved: false,
            pending: false,
            restrictedTestMode: true,
            temporarilyUnavailable: true,
            reasonCode: 'test_mode_not_configured',
            message:
              'Adeegga tooska ah ee EVC Plus wuxuu ku jiraa tijaabo xaddidan oo maamulku leeyahay. Fadlan isticmaal habka Manual Payment.',
          });
        }
        console.warn('WaafiPay production test mode blocked public checkout request.');
        return res.status(403).json({
          success: false,
          approved: false,
          pending: false,
          restrictedTestMode: true,
          reasonCode: 'restricted_test_mode',
          message:
            'Adeegga tooska ah ee EVC Plus wuxuu hadda ku jiraa tijaabo xaddidan oo maamulka keliya u furan. Fadlan isticmaal habka Manual Payment.',
        });
      }

      const { phone, planId, customerName, customerEmail, goal, profileSnapshot, refCode } = req.body || {};

      // 1. Strict plan validation (server-owned pricing; ignore client-supplied price/amount/currency)
      const rawPlanId = typeof planId === 'string' ? planId.trim() : '';
      const canonicalTier =
        rawPlanId && Object.prototype.hasOwnProperty.call(PLAN_TIERS_SERVER, rawPlanId)
          ? PLAN_TIERS_SERVER[rawPlanId]
          : undefined;
      if (!canonicalTier) {
        return res.status(400).json({
          success: false,
          message: 'Xirmada la doortay ma saxna.'
        });
      }

      // 2. Strict Somali Hormuud EVC Plus phone normalization via server/waafipay.ts
      const phoneCheck = normalizeSomaliEvcPhone(phone);
      if (!phoneCheck.valid) {
        return res.status(400).json({
          success: false,
          reasonCode: phoneCheck.reasonCode,
          message: phoneCheck.messageSo,
        });
      }
      const normalizedPhone = phoneCheck.normalized;

      // 3. Adult (18+) eligibility validation via existing clinical rule
      const cleanProfile = sanitizeProfileSnapshot(profileSnapshot);
      const dobCheck = validateProfileAdultEligibility(cleanProfile);
      if (!dobCheck.valid) {
        return res.status(400).json({
          success: false,
          adultOnlyError: true,
          message: dobCheck.reason,
        });
      }

      // 4. Require a valid client idempotency key to prevent duplicate charges
      const rawIdemKey = req.headers['x-idempotency-key'] ?? req.body?.idempotencyKey;
      const idemCheck = validateIdempotencyKeyInput(rawIdemKey);
      if (!idemCheck.valid) {
        return res.status(400).json({
          success: false,
          reasonCode: 'invalid_idempotency_key',
          message: 'Codsigan ma wato furaha xaqiijinta (idempotency key). Fadlan bogga cusboonaysii oo mar kale isku day.',
        });
      }

      // 5. Refuse cleanly if Step 2 WaafiPay DB migration has NOT been applied (never auto-migrate or execute DDL)
      const schemaReadiness = await checkWaafiPaySchemaReadiness(db);
      if (!schemaReadiness.ready) {
        console.warn('WaafiPay checkout temporarily unavailable: database schema is not ready.');
        return res.status(503).json({
          success: false,
          approved: false,
          pending: false,
          temporarilyUnavailable: true,
          reasonCode: 'schema_not_ready',
          message:
            'Adeegga tooska ah ee EVC Plus si ku-meel-gaar ah looma isticmaali karo hadda. Fadlan isticmaal habka Manual EVC Transfer.',
        });
      }

      // 6. Refuse cleanly if WaafiPay server credentials/environment are not strictly configured
      if (!waafiConfig.configured) {
        console.warn(`WaafiPay checkout temporarily unavailable: ${waafiConfig.reasonCode}`);
        return res.status(503).json({
          success: false,
          approved: false,
          pending: false,
          temporarilyUnavailable: true,
          reasonCode: 'gateway_not_configured',
          message:
            'Adeegga tooska ah ee WaafiPay EVC Plus weli si buuxda looma dejin. Fadlan isticmaal habka Manual EVC Transfer.',
        });
      }

      return await executeCreateFirstWaafiPayCheckout({
        req,
        res,
        waafiConfig,
        testMode,
        explicitSecrets,
        canonicalTier,
        normalizedPhone,
        storedSenderPhone: normalizedPhone,
        cleanProfile,
        dobCheck,
        idempotencyKey: idemCheck.key,
        idempotencyKeyHash: idemCheck.hash,
        candidateOrderToken: extractOrderTokenFromRequest(req),
        customerName: String(customerName || ''),
        customerEmail: String(customerEmail || ''),
        goal: String(goal || ''),
        refCode: String(refCode || ''),
        customerNote: 'WaafiPay EVC Plus Checkout',
        adminTestResponse: false,
      });
    } catch (err: unknown) {
      console.error(
        'WaafiPay EVC Plus checkout error:',
        redactWaafiPaySecrets(String(err instanceof Error ? err.message : err), explicitSecrets),
      );
      return res.status(500).json({
        success: false,
        message: 'Cilad farsamo ayaa ka dhacday adeegga EVC Plus. Fadlan ha bixin mar kale ilaa xaaladda dalabka la hubiyo.',
      });
    }
  });

  // Admin-authenticated WaafiPay Production $5 Test Purchase Endpoint (strictly server-env phone + 1m/$5 only)
  app.post(
    '/api/admin/waafipay/test-purchase',
    requireAdmin,
    rateLimitMiddleware('pay-submit', 12, 5 * 60 * 1000),
    async (req, res) => {
      const waafiConfig = resolveWaafiPayConfig(process.env);
      const testMode = resolveWaafiPayTestMode(waafiConfig, process.env);
      const explicitSecrets = [
        ...(waafiConfig.configured ? [waafiConfig.apiKey, waafiConfig.apiUserId, waafiConfig.merchantUid] : []),
        ...collectWaafiPayTestPhoneRedactionValues(process.env),
      ];
      try {
        // 1. Only active when WAAFIPAY_ENV=production and WAAFIPAY_TEST_ONLY=true
        if (!testMode.active) {
          return res.status(403).json({
            success: false,
            approved: false,
            pending: false,
            reasonCode: 'test_mode_not_active',
            message:
              'Tijaabada xaddidan ee WaafiPay Production ma shidna (WAAFIPAY_ENV=production iyo WAAFIPAY_TEST_ONLY=true ayaa loo baahan yahay).',
          });
        }

        // 2. Fail closed if server-side WAAFIPAY_TEST_PHONE is missing/invalid or flag is malformed
        if (!testMode.valid || !testMode.allowedPhoneNormalized) {
          console.warn(
            `Admin WaafiPay production test fail-closed: reason=${testMode.reasonCode || 'invalid_config'}`,
          );
          return res.status(503).json({
            success: false,
            approved: false,
            pending: false,
            restrictedTestMode: true,
            reasonCode: 'test_mode_not_configured',
            message:
              'WAAFIPAY_TEST_PHONE lama dejin ama ma aha lambar Hormuud EVC Plus sax ah. Fadlan ku sax server environment variables.',
          });
        }

        const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

        // 3. Never accept a replacement test phone from the client (phone must come exclusively from process.env)
        const forbiddenPhoneFields = ['phone', 'testPhone', 'customerPhone', 'senderPhone', 'accountNo'] as const;
        for (const field of forbiddenPhoneFields) {
          if (body[field] !== undefined && body[field] !== null && String(body[field]).trim() !== '') {
            return res.status(400).json({
              success: false,
              approved: false,
              pending: false,
              reasonCode: 'client_phone_not_allowed',
              message:
                'Lambar tijaabo ah lagama soo diri karo browser-ka; server-ka ayaa si toos ah u adeegsanaya WAAFIPAY_TEST_PHONE.',
            });
          }
        }

        // 4. Restrict first test strictly to planId = '1m' and server-owned price = $5
        const rawPlanId = body.planId === undefined ? '1m' : typeof body.planId === 'string' ? body.planId.trim() : '';
        if (rawPlanId !== '1m') {
          return res.status(400).json({
            success: false,
            approved: false,
            pending: false,
            reasonCode: 'restricted_test_plan_only',
            message: 'Tijaabada koowaad waxaa loo oggol yahay oo keliya xirmada 1m ($5.00).',
          });
        }
        for (const amountField of ['amount', 'amountUsd', 'priceUsd'] as const) {
          if (body[amountField] !== undefined && body[amountField] !== null && body[amountField] !== '') {
            const parsedAmt = Number(body[amountField]);
            if (!Number.isFinite(parsedAmt) || Math.round(parsedAmt * 100) !== 500) {
              return res.status(400).json({
                success: false,
                approved: false,
                pending: false,
                reasonCode: 'invalid_test_amount',
                message: 'Qiimaha tijaabada koowaad waa $5.00 oo keliya (server-owned).',
              });
            }
          }
        }
        const canonicalTier = PLAN_TIERS_SERVER['1m'];

        // 5. Preserve adult (18+) eligibility validation
        const cleanProfile = sanitizeProfileSnapshot(body.profileSnapshot);
        const dobCheck = validateProfileAdultEligibility(cleanProfile);
        if (!dobCheck.valid) {
          return res.status(400).json({
            success: false,
            adultOnlyError: true,
            message: dobCheck.reason,
          });
        }

        // 6. Require valid idempotency key to prevent duplicate charges
        const rawIdemKey = req.headers['x-idempotency-key'] ?? body.idempotencyKey;
        const idemCheck = validateIdempotencyKeyInput(rawIdemKey);
        if (!idemCheck.valid) {
          return res.status(400).json({
            success: false,
            reasonCode: 'invalid_idempotency_key',
            message: 'Codsiga tijaabada ma wato furaha xaqiijinta (idempotency key).',
          });
        }

        // 7. Refuse cleanly if Step 2 DB migration has NOT been applied or credentials are missing
        const schemaReadiness = await checkWaafiPaySchemaReadiness(db);
        if (!schemaReadiness.ready) {
          console.warn('Admin WaafiPay test unavailable: database schema is not ready.');
          return res.status(503).json({
            success: false,
            approved: false,
            pending: false,
            reasonCode: 'schema_not_ready',
            message: 'Qaab-dhismeedka kaydka (WaafiPay migration) weli lama hirgelin.',
          });
        }
        if (!waafiConfig.configured) {
          console.warn(`Admin WaafiPay test unavailable: ${waafiConfig.reasonCode}`);
          return res.status(503).json({
            success: false,
            approved: false,
            pending: false,
            reasonCode: 'gateway_not_configured',
            message: 'Furayaasha WaafiPay ee server-ka si buuxda looma dejin.',
          });
        }

        // 8. Re-normalize server test phone strictly via normalizeSomaliEvcPhone() & enforce double-check
        const serverPhoneCheck = normalizeSomaliEvcPhone(process.env.WAAFIPAY_TEST_PHONE);
        if (!serverPhoneCheck.valid) {
          return res.status(503).json({
            success: false,
            approved: false,
            pending: false,
            reasonCode: 'test_mode_not_configured',
            message: 'WAAFIPAY_TEST_PHONE ma saxna.',
          });
        }
        const normalizedPhone = serverPhoneCheck.normalized;
        const testAccess = checkWaafiPayTestPhoneAccess(testMode, normalizedPhone);
        if (!testAccess.allowed) {
          return res.status(testAccess.httpStatus).json({
            success: false,
            approved: false,
            pending: false,
            reasonCode: testAccess.reasonCode,
            message: testAccess.messageSo,
          });
        }

        // 9. Enforce dedicated strict rate limits on the hashed test phone and admin client IP
        const testPhoneLimit = await consumeRateLimit(
          `rl:waafi-test-phone:${sha256Hex(normalizedPhone)}`,
          3,
          15 * 60 * 1000,
        );
        if (!testPhoneLimit.allowed) {
          res.setHeader('Retry-After', String(testPhoneLimit.retrySec));
          return res.status(429).json({
            success: false,
            approved: false,
            pending: false,
            restrictedTestMode: true,
            reasonCode: 'test_mode_rate_limited',
            message: `Tijaabada EVC Plus waxaa loo xaddiday codsiyada is-xiga si looga hortago lacag-bixin soo noqnoqota. Fadlan sug ${testPhoneLimit.retrySec} ilbiriqsi.`,
          });
        }
        const testIpLimit = await consumeRateLimit(
          `rl:waafi-test-ip:${getClientIp(req)}`,
          5,
          15 * 60 * 1000,
        );
        if (!testIpLimit.allowed) {
          res.setHeader('Retry-After', String(testIpLimit.retrySec));
          return res.status(429).json({
            success: false,
            approved: false,
            pending: false,
            restrictedTestMode: true,
            reasonCode: 'test_mode_rate_limited',
            message: `Tijaabada EVC Plus waxaa loo xaddiday codsiyada IP-gan. Fadlan sug ${testIpLimit.retrySec} ilbiriqsi.`,
          });
        }

        // 10. Reuse existing create-first, charge-second payment workflow with redacted sender_phone storage
        return await executeCreateFirstWaafiPayCheckout({
          req,
          res,
          waafiConfig,
          testMode,
          explicitSecrets,
          canonicalTier,
          normalizedPhone,
          storedSenderPhone: 'ADMIN_TEST_PHONE',
          cleanProfile,
          dobCheck,
          idempotencyKey: idemCheck.key,
          idempotencyKeyHash: idemCheck.hash,
          candidateOrderToken: '',
          customerName: typeof body.customerName === 'string' ? body.customerName : 'FitPlan Admin Test',
          goal: typeof body.goal === 'string' ? body.goal : 'fitness',
          refCode: '',
          customerNote: 'Admin WaafiPay Production $5 Test',
          adminTestResponse: true,
        });
      } catch (err: unknown) {
        console.error(
          'Admin WaafiPay production test error:',
          redactWaafiPaySecrets(String(err instanceof Error ? err.message : err), explicitSecrets),
        );
        return res.status(500).json({
          success: false,
          message:
            'Cilad farsamo ayaa ka dhacday tijaabada EVC Plus. Ha ku celin mar kale ilaa xaaladda dalabka la hubiyo.',
        });
      }
    },
  );

  // ---------------------------------------------------------------------------
  // ADMIN-ONLY AUTOMATED WAAFIPAY MYSQL DATABASE MIGRATION ROUTES
  // ---------------------------------------------------------------------------
  const WAAFIPAY_MIGRATION_CONFIRM_PHRASE = 'APPLY WAAFIPAY MYSQL MIGRATION';
  const MIGRATION_DRY_RUN_TTL_MS = 10 * 60 * 1000;
  const adminMigrationDryRuns = new Map<string, { planHash: string; adminTokenHash: string; expiresAt: number }>();

  function getVerifiedAdminTokenHash(req: Request): string {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    return token ? sha256Hex(token) : '';
  }

  function describeSafeMigrationTarget(): { databaseType: 'MySQL' | 'SQLite'; databaseTarget: string; productionWarning: string } {
    if (db.dialect === 'mysql') {
      const dbName = (process.env.DB_NAME || '').trim();
      const dbHost = (process.env.DB_HOST || '').trim();
      const target = dbName
        ? `GoDaddy Hosted MySQL · ${dbName}${dbHost ? ` (${dbHost})` : ''}`
        : `GoDaddy Hosted MySQL${dbHost ? ` (${dbHost})` : ''}`;
      return {
        databaseType: 'MySQL',
        databaseTarget: target,
        productionWarning:
          'GoDaddy Preview iyo Live waxay wadaagaan isla kaydkan MySQL. Ula dhaqan sidii xogta rasmiga ah ee macaamiisha.',
      };
    }
    return {
      databaseType: 'SQLite',
      databaseTarget: 'Local SQLite (AI Studio Preview / Non-Production — Migration Locked)',
      productionWarning:
        'Server-kan wuxuu ku xiran yahay SQLite ee kuma xirna GoDaddy Hosted MySQL. Apply Migration lama oggola SQLite.',
    };
  }

  function buildMigrationSecretsList(): string[] {
    const waafiCfg = resolveWaafiPayConfig(process.env);
    return [
      process.env.DB_PASSWORD || '',
      process.env.DB_USER || '',
      ...(waafiCfg.configured ? [waafiCfg.apiKey, waafiCfg.apiUserId, waafiCfg.merchantUid] : []),
      ...collectWaafiPayTestPhoneRedactionValues(process.env),
    ].filter((s) => typeof s === 'string' && s.trim().length > 0);
  }

  function formatMigrationStatusPayload(
    inspection: Awaited<ReturnType<typeof inspectWaafiPayDatabaseSchema>>,
    extra?: Record<string, unknown>,
  ) {
    const targetInfo = describeSafeMigrationTarget();
    return {
      success: true,
      dialect: inspection.dialect,
      databaseType: targetInfo.databaseType,
      databaseTarget: targetInfo.databaseTarget,
      productionWarning: targetInfo.productionWarning,
      mysqlEligible: inspection.mysqlEligible,
      existingRequiredColumns: inspection.existingRequiredColumns,
      missingRequiredColumns: inspection.missingRequiredColumns,
      webhookTableExists: inspection.webhookTableExists,
      existingOrderIndexes: inspection.existingOrderIndexes,
      existingWebhookIndexes: inspection.existingWebhookIndexes,
      duplicateIdempotencyHashesDetected: inspection.duplicateIdempotencyHashesDetected,
      duplicateEmptyIdempotencyRowsDetected: inspection.duplicateEmptyIdempotencyRowsDetected,
      duplicateWebhookEventIdsDetected: inspection.duplicateWebhookEventIdsDetected,
      partiallyMigrated: inspection.partiallyMigrated,
      schemaReady: inspection.schemaReady,
      readinessStatus: inspection.readinessStatus,
      plannedStatementsCount: inspection.plan.statements.length,
      notes: inspection.notes,
      confirmationPhraseRequired: WAAFIPAY_MIGRATION_CONFIRM_PHRASE,
      inspectedAt: new Date().toISOString(),
      ...extra,
    };
  }

  function pruneExpiredMigrationDryRuns(nowMs: number) {
    for (const [k, entry] of adminMigrationDryRuns.entries()) {
      if (entry.expiresAt <= nowMs) {
        adminMigrationDryRuns.delete(k);
      }
    }
  }

  // Read-only live schema status inspection (INFORMATION_SCHEMA on MySQL)
  app.get(
    '/api/admin/waafipay/migration/status',
    requireAdmin,
    rateLimitMiddleware('admin-migration-read', 30, 5 * 60 * 1000),
    async (_req, res) => {
      try {
        const inspection = await inspectWaafiPayDatabaseSchema(db);
        return res.json(formatMigrationStatusPayload(inspection));
      } catch (err: unknown) {
        const safeErr = redactWaafiPaySecrets(
          String(err instanceof Error ? err.message : err),
          buildMigrationSecretsList(),
        );
        console.error('Admin WaafiPay migration status error:', safeErr);
        return res.status(500).json({
          success: false,
          message: 'Baaritaanka xaaladda kaydka MySQL wuu fashilmay.',
        });
      }
    },
  );

  // Step A: Admin-only DRY RUN (live INFORMATION_SCHEMA inspection + planned SQL; NEVER executes DDL or mutates data)
  app.post(
    '/api/admin/waafipay/migration/dry-run',
    requireAdmin,
    rateLimitMiddleware('admin-migration-dryrun', 20, 5 * 60 * 1000),
    async (req, res) => {
      try {
        const targetInfo = describeSafeMigrationTarget();
        const inspection = await inspectWaafiPayDatabaseSchema(db);
        const dryRunResult = await runWaafiPayDatabaseMigration(db, {
          authorized: true,
          dryRun: true,
          targetLabel: targetInfo.databaseTarget,
        });

        const nowMs = Date.now();
        pruneExpiredMigrationDryRuns(nowMs);
        let dryRunExpiresAt: string | null = null;
        if (inspection.mysqlEligible) {
          const adminTokenHash = getVerifiedAdminTokenHash(req);
          const expiresAt = nowMs + MIGRATION_DRY_RUN_TTL_MS;
          if (adminTokenHash) {
            adminMigrationDryRuns.set(`${adminTokenHash}:${inspection.planHash}`, {
              planHash: inspection.planHash,
              adminTokenHash,
              expiresAt,
            });
            dryRunExpiresAt = new Date(expiresAt).toISOString();
          }
        }

        const canApply =
          inspection.mysqlEligible &&
          inspection.readinessStatus !== 'BLOCKED_DUPLICATES' &&
          dryRunResult.plannedStatements.length > 0;

        return res.json(
          formatMigrationStatusPayload(inspection, {
            dryRun: true,
            applied: false,
            plannedStatements: dryRunResult.plannedStatements,
            planHash: inspection.planHash,
            canApply,
            dryRunExpiresAt,
            notes: dryRunResult.notes,
          }),
        );
      } catch (err: unknown) {
        const safeErr = redactWaafiPaySecrets(
          String(err instanceof Error ? err.message : err),
          buildMigrationSecretsList(),
        );
        console.error('Admin WaafiPay migration dry-run error:', safeErr);
        return res.status(500).json({
          success: false,
          message: 'Tijaabada Dry Run ee kaydka MySQL way fashilantay.',
        });
      }
    },
  );

  // Step B: Admin-only APPLY MIGRATION (strictly MySQL only, requires prior matching Dry Run + explicit confirmation)
  app.post(
    '/api/admin/waafipay/migration/apply',
    requireAdmin,
    rateLimitMiddleware('admin-migration-apply', 6, 15 * 60 * 1000),
    async (req, res) => {
      const secrets = buildMigrationSecretsList();
      try {
        // 1. Hard guard: NEVER apply against SQLite / AI Studio Preview; MySQL ONLY
        if (db.dialect !== 'mysql') {
          return res.status(409).json({
            success: false,
            applied: false,
            dialect: db.dialect,
            reasonCode: 'mysql_required',
            message:
              'Automated WaafiPay migration waxaa loo oggol yahay oo keliya GoDaddy Hosted MySQL (db.dialect === "mysql"). SQLite / AI Studio Preview lama oggola.',
          });
        }

        const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
        const planHash = typeof body.planHash === 'string' ? body.planHash.trim() : '';
        const confirmBackup = body.confirmBackup === true;
        const confirmationPhrase = typeof body.confirmationPhrase === 'string' ? body.confirmationPhrase.trim() : '';

        // 2. Require explicit backup confirmation checkbox + exact typed confirmation phrase
        if (!confirmBackup || confirmationPhrase !== WAAFIPAY_MIGRATION_CONFIRM_PHRASE) {
          return res.status(400).json({
            success: false,
            applied: false,
            reasonCode: 'confirmation_required',
            message: `Fadlan xaqiiji backup-ka oo qor jumladda saxda ah: "${WAAFIPAY_MIGRATION_CONFIRM_PHRASE}".`,
          });
        }

        // 3. Require a fresh server-recorded Dry Run for THIS authenticated admin matching planHash
        const adminTokenHash = getVerifiedAdminTokenHash(req);
        const nowMs = Date.now();
        pruneExpiredMigrationDryRuns(nowMs);
        const dryRunKey = `${adminTokenHash}:${planHash}`;
        const recordedDryRun = planHash && adminTokenHash ? adminMigrationDryRuns.get(dryRunKey) : undefined;
        if (!recordedDryRun || recordedDryRun.expiresAt <= nowMs) {
          return res.status(400).json({
            success: false,
            applied: false,
            reasonCode: 'dry_run_required',
            message:
              'Waa inaad marka hore samaysaa DRY RUN cusub oo aad dib u eegtaa qorshaha SQL ka hor inta aadan fulin APPLY MIGRATION.',
          });
        }

        // 4. Re-inspect live MySQL INFORMATION_SCHEMA right before executing DDL
        const preInspection = await inspectWaafiPayDatabaseSchema(db);
        if (preInspection.planHash !== planHash) {
          adminMigrationDryRuns.delete(dryRunKey);
          return res.status(409).json({
            success: false,
            applied: false,
            reasonCode: 'dry_run_stale',
            message:
              'Qaab-dhismeedka kaydka MySQL wuu isbeddelay tan iyo markii Dry Run la sameeyay. Fadlan mar kale samee DRY RUN.',
          });
        }

        // 5. Refuse cleanly if blocking duplicate keys exist (never drop or modify customer data)
        if (preInspection.readinessStatus === 'BLOCKED_DUPLICATES') {
          return res.status(409).json({
            success: false,
            applied: false,
            reasonCode: 'duplicates_detected',
            duplicateIdempotencyHashesDetected: preInspection.duplicateIdempotencyHashesDetected,
            duplicateEmptyIdempotencyRowsDetected: preInspection.duplicateEmptyIdempotencyRowsDetected,
            duplicateWebhookEventIdsDetected: preInspection.duplicateWebhookEventIdsDetected,
            message:
              'Waxaa la helay xog isku mid ah (duplicate idempotency_key_hash ama event_id). Migration-ka waa la joojiyay si aan xogta macaamiisha wax looga beddelin.',
          });
        }

        const targetInfo = describeSafeMigrationTarget();
        if (preInspection.plan.statements.length === 0) {
          adminMigrationDryRuns.delete(dryRunKey);
          return res.json(
            formatMigrationStatusPayload(preInspection, {
              dryRun: false,
              applied: false,
              alreadyMigrated: true,
              addedColumns: [],
              skippedColumns: preInspection.existingRequiredColumns,
              createdWebhookEventsTable: false,
              createdIndexes: [],
              skippedIndexes: preInspection.plan.skippedIndexes,
              executedStatements: [],
              message: 'Kaydka MySQL horay ayuu u dhammaystirnaa; wax isbeddel ah looma baahnayn.',
            }),
          );
        }

        // 6. Execute guarded, session-locked, partial-migration-safe DDL via existing runWaafiPayDatabaseMigration()
        let migrationResult: Awaited<ReturnType<typeof runWaafiPayDatabaseMigration>>;
        try {
          migrationResult = await runWaafiPayDatabaseMigration(db, {
            authorized: true,
            dryRun: false,
            targetLabel: targetInfo.databaseTarget,
          });
        } finally {
          adminMigrationDryRuns.delete(dryRunKey);
        }

        // 7. Re-inspect live MySQL schema immediately after applying migration
        const postInspection = await inspectWaafiPayDatabaseSchema(db);
        console.info(
          redactWaafiPaySecrets(
            `Admin WaafiPay MySQL migration completed: target=${targetInfo.databaseTarget} applied=${migrationResult.applied} addedColumns=${migrationResult.addedColumns.join(',') || 'none'} webhookTableCreated=${migrationResult.createdWebhookEventsTable} createdIndexes=${migrationResult.createdIndexes.join(',') || 'none'} schemaReady=${postInspection.schemaReady}`,
            secrets,
          ),
        );

        return res.json(
          formatMigrationStatusPayload(postInspection, {
            dryRun: false,
            applied: migrationResult.applied,
            alreadyMigrated: !migrationResult.applied && postInspection.schemaReady,
            addedColumns: migrationResult.addedColumns,
            skippedColumns: migrationResult.skippedColumns,
            createdWebhookEventsTable: migrationResult.createdWebhookEventsTable,
            createdIndexes: migrationResult.createdIndexes,
            skippedIndexes: migrationResult.skippedIndexes,
            executedStatements: migrationResult.plannedStatements,
            notes: [...migrationResult.notes, ...postInspection.notes].filter(
              (v, idx, arr) => arr.indexOf(v) === idx,
            ),
            message: postInspection.schemaReady
              ? 'WaafiPay MySQL migration si guul leh ayaa loo fuliyey, dhammaan tiirarka iyo shaxda waa diyaar.'
              : 'Qayb ka mid ah migration-ka waa la fuliyey; fadlan dib u samee Dry Run si aad u hubiso wixii haray.',
          }),
        );
      } catch (err: unknown) {
        const safeErr = redactWaafiPaySecrets(
          String(err instanceof Error ? err.message : err),
          secrets,
        );
        console.error('Admin WaafiPay MySQL migration apply error:', safeErr);
        return res.status(500).json({
          success: false,
          applied: false,
          reasonCode: 'migration_execution_failed',
          message: `Fulinta MySQL migration way istaagtay: ${safeErr.slice(0, 220)}`,
        });
      }
    },
  );

  // ---------------------------------------------------------------------------
  // WaafiPay Webhook (HMAC-SHA256 verified, replay-protected, idempotent)
  // ---------------------------------------------------------------------------
  app.post(
    '/api/payments/waafipay/webhook',
    rateLimitMiddleware('waafi-webhook', 60, 60 * 1000),
    async (req, res) => {
      const secretConfig = resolveWaafiPayWebhookSecret(process.env);
      if (!secretConfig.configured) {
        return res.status(503).json({
          received: false,
          reasonCode: secretConfig.reasonCode,
          message: 'Webhook verification is not configured on this server.',
        });
      }

      const schemaReadiness = await checkWaafiPaySchemaReadiness(db);
      if (!schemaReadiness.ready) {
        return res.status(503).json({
          received: false,
          reasonCode: 'waafipay_schema_not_ready',
          message: 'WaafiPay database schema is not ready for webhook processing.',
        });
      }

      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
      const sigHeader = String(
        req.headers['x-waafipay-signature'] ||
          req.headers['x-webhook-signature'] ||
          req.headers['x-signature-sha256'] ||
          '',
      ).trim();
      const tsHeader = String(
        req.headers['x-waafipay-timestamp'] ||
          req.headers['x-webhook-timestamp'] ||
          '',
      ).trim();
      const headerEventId = String(
        req.headers['x-waafipay-event-id'] ||
          req.headers['x-webhook-event-id'] ||
          '',
      ).trim();

      const sigCheck = verifyWaafiPayWebhookSignature({
        rawBody: rawBody ?? Buffer.alloc(0),
        signatureHeader: sigHeader,
        timestampHeader: tsHeader || undefined,
        secret: secretConfig.secret,
        maxSkewSec: secretConfig.maxSkewSec,
      });

      if (!sigCheck.valid) {
        return res.status(401).json({
          received: false,
          reasonCode: sigCheck.reasonCode,
          message: 'Invalid webhook signature.',
        });
      }

      const parsedEvent = classifyWaafiPayWebhookEvent(req.body, rawBody!, headerEventId || undefined);
      const now = new Date().toISOString();
      const envConfig = resolveWaafiPayConfig(process.env);
      const currentEnv = envConfig.configured ? envConfig.env : (parsedEvent.gatewayEnv || null);

      try {
        const { inserted } = await insertPaymentWebhookEventIfAbsent(db, {
          id: `whe_${crypto.randomBytes(12).toString('hex')}`,
          event_id: parsedEvent.eventId,
          gateway_env: parsedEvent.gatewayEnv || currentEnv,
          reference_id: parsedEvent.referenceId || null,
          event_type: parsedEvent.eventType,
          payload_hash: parsedEvent.payloadHash,
          processing_status: 'RECEIVED',
          received_at: now,
          processed_at: null,
          created_at: now,
        });

        if (!inserted) {
          return res.json({
            received: true,
            duplicate: true,
            eventId: parsedEvent.eventId,
          });
        }

        if (parsedEvent.classification === 'MALFORMED') {
          await updatePaymentWebhookEventStatus(db, parsedEvent.eventId, 'IGNORED_MALFORMED', now);
          return res.json({
            received: true,
            processed: false,
            eventId: parsedEvent.eventId,
            status: 'IGNORED_MALFORMED',
          });
        }

        // Look up matching order by reference_id or external_tx_id
        let order: (PaymentOrderRow & { profile_snapshot?: string }) | undefined;
        if (parsedEvent.referenceId) {
          order = await db.get<PaymentOrderRow & { profile_snapshot?: string }>(
            'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
            [parsedEvent.referenceId],
          );
        }
        if (!order && parsedEvent.transactionId) {
          order = await db.get<PaymentOrderRow & { profile_snapshot?: string }>(
            "SELECT * FROM payment_orders WHERE external_tx_id <> '' AND external_tx_id = ? LIMIT 1",
            [parsedEvent.transactionId],
          );
        }

        if (!order) {
          await updatePaymentWebhookEventStatus(db, parsedEvent.eventId, 'IGNORED_UNMATCHED', now);
          return res.json({
            received: true,
            processed: false,
            eventId: parsedEvent.eventId,
            status: 'IGNORED_UNMATCHED',
          });
        }

        // Prevent cross-environment webhook mutation
        if (
          order.gateway_env &&
          parsedEvent.gatewayEnv &&
          order.gateway_env !== parsedEvent.gatewayEnv
        ) {
          await updatePaymentWebhookEventStatus(db, parsedEvent.eventId, 'REJECTED_ENV_MISMATCH', now);
          return res.status(409).json({
            received: true,
            processed: false,
            eventId: parsedEvent.eventId,
            status: 'REJECTED_ENV_MISMATCH',
          });
        }

        const canonicalTier = PLAN_TIERS_SERVER[order.plan_id];
        if (!canonicalTier) {
          await updatePaymentWebhookEventStatus(db, parsedEvent.eventId, 'REJECTED_INVALID_PLAN', now);
          return res.json({
            received: true,
            processed: false,
            eventId: parsedEvent.eventId,
            status: 'REJECTED_INVALID_PLAN',
          });
        }

        // Strict currency & cent-level amount check whenever payload supplies them (always required for APPROVED)
        if (parsedEvent.classification === 'APPROVED') {
          if (parsedEvent.currency && parsedEvent.currency !== 'USD') {
            await updatePaymentWebhookEventStatus(db, parsedEvent.eventId, 'REJECTED_CURRENCY_MISMATCH', now);
            return res.json({
              received: true,
              processed: false,
              eventId: parsedEvent.eventId,
              status: 'REJECTED_CURRENCY_MISMATCH',
            });
          }
          const expectedCents = Math.round(canonicalTier.priceUsd * 100);
          const orderCents = Math.round(Number(order.amount_usd) * 100);
          const eventCents =
            parsedEvent.txAmount !== null ? Math.round(parsedEvent.txAmount * 100) : null;
          if (eventCents === null || eventCents !== expectedCents || orderCents !== expectedCents) {
            await updatePaymentWebhookEventStatus(db, parsedEvent.eventId, 'REJECTED_AMOUNT_MISMATCH', now);
            return res.json({
              received: true,
              processed: false,
              eventId: parsedEvent.eventId,
              status: 'REJECTED_AMOUNT_MISMATCH',
            });
          }
        }

        let passToRevoke: string | null = null;
        let finalEventStatus = 'PROCESSED';
        let activatedPassCode = '';

        await db.transaction(async (tx) => {
          const fresh = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
            'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
            [order!.reference_id],
          );
          if (!fresh) {
            finalEventStatus = 'IGNORED_UNMATCHED';
            return;
          }

          if (parsedEvent.classification === 'APPROVED') {
            // Never re-activate REFUNDED or REVERSED orders
            if (fresh.status === 'REFUNDED' || fresh.status === 'REVERSED') {
              finalEventStatus = 'IGNORED_TERMINAL_STATE';
              return;
            }
            const nextTxId = parsedEvent.transactionId || fresh.external_tx_id || '';
            const nextIssuer = parsedEvent.issuerTransactionId || fresh.issuer_transaction_id || null;
            await tx.run(
              `UPDATE payment_orders
               SET status = 'APPROVED',
                   external_tx_id = ?,
                   issuer_transaction_id = ?,
                   gateway_state = 'APPROVED',
                   gateway_response_code = ?,
                   gateway_error_code = ?,
                   webhook_event_id = ?,
                   reconciled_at = ?,
                   verified_by = COALESCE(NULLIF(verified_by, ''), 'WaafiPay Webhook'),
                   rejection_reason = '',
                   updated_at = ?
               WHERE reference_id = ?`,
              [
                nextTxId,
                nextIssuer,
                parsedEvent.responseCode || '2001',
                parsedEvent.errorCode || '0',
                parsedEvent.eventId,
                now,
                now,
                fresh.reference_id,
              ],
            );
            const updatedOrder = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
              'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
              [fresh.reference_id],
            );
            if (updatedOrder) {
              const passRow = await ensurePlanPassForOrder(updatedOrder, null, tx, {
                skipAccessToken: true,
              });
              activatedPassCode = passRow?.pass_code || '';
            }
            finalEventStatus = 'PROCESSED_APPROVED';
          } else if (
            parsedEvent.classification === 'REFUNDED' ||
            parsedEvent.classification === 'REVERSED'
          ) {
            const targetStatus = parsedEvent.classification;
            if (fresh.status === targetStatus) {
              finalEventStatus = 'PROCESSED_NOOP';
            } else {
              await tx.run(
                `UPDATE payment_orders
                 SET status = ?,
                     gateway_state = ?,
                     gateway_response_code = COALESCE(NULLIF(?, ''), gateway_response_code),
                     gateway_error_code = COALESCE(NULLIF(?, ''), gateway_error_code),
                     webhook_event_id = ?,
                     reconciled_at = ?,
                     rejection_reason = COALESCE(NULLIF(rejection_reason, ''), ?),
                     verified_by = 'WaafiPay Webhook',
                     updated_at = ?
                 WHERE reference_id = ?`,
                [
                  targetStatus,
                  targetStatus,
                  parsedEvent.responseCode || '',
                  parsedEvent.errorCode || '',
                  parsedEvent.eventId,
                  now,
                  targetStatus === 'REFUNDED'
                    ? 'Lacagtan waa la celiyey (WaafiPay Webhook).'
                    : 'Lacagtan dib ayaa loo rogay (WaafiPay Webhook).',
                  now,
                  fresh.reference_id,
                ],
              );
              const existingPass = await tx.get<{ pass_code: string }>(
                'SELECT pass_code FROM plan_passes WHERE order_reference_id = ? LIMIT 1',
                [fresh.reference_id],
              );
              if (existingPass?.pass_code) {
                passToRevoke = existingPass.pass_code;
              }
              finalEventStatus = `PROCESSED_${targetStatus}`;
            }
          } else if (
            parsedEvent.classification === 'DECLINED' ||
            parsedEvent.classification === 'CANCELLED' ||
            parsedEvent.classification === 'FAILED'
          ) {
            // Never downgrade an APPROVED, REFUNDED, or REVERSED order
            if (
              fresh.status === 'APPROVED' ||
              fresh.status === 'REFUNDED' ||
              fresh.status === 'REVERSED'
            ) {
              finalEventStatus = 'IGNORED_NO_DOWNGRADE';
            } else {
              await tx.run(
                `UPDATE payment_orders
                 SET status = 'REJECTED',
                     gateway_state = ?,
                     gateway_response_code = COALESCE(NULLIF(?, ''), gateway_response_code),
                     gateway_error_code = COALESCE(NULLIF(?, ''), gateway_error_code),
                     webhook_event_id = ?,
                     reconciled_at = ?,
                     rejection_reason = ?,
                     verified_by = 'WaafiPay Webhook',
                     updated_at = ?
                 WHERE reference_id = ?`,
                [
                  parsedEvent.classification,
                  parsedEvent.responseCode || '',
                  parsedEvent.errorCode || '',
                  parsedEvent.eventId,
                  now,
                  parsedEvent.classification === 'CANCELLED'
                    ? 'Lacag-bixinta waa la joojiyey (WaafiPay).'
                    : 'Lacag-bixinta waa la diiday (WaafiPay).',
                  now,
                  fresh.reference_id,
                ],
              );
              finalEventStatus = `PROCESSED_${parsedEvent.classification}`;
            }
          } else {
            // PENDING callback: record metadata without changing terminal status
            await tx.run(
              `UPDATE payment_orders
               SET webhook_event_id = ?, reconciled_at = ?, updated_at = ?
               WHERE reference_id = ? AND status = 'PENDING_VERIFICATION'`,
              [parsedEvent.eventId, now, now, fresh.reference_id],
            );
            finalEventStatus = 'PROCESSED_PENDING';
          }
        });

        // Revoke customer pass & sessions immediately after refund/reversal
        if (passToRevoke) {
          await revokePassTokens(passToRevoke);
        }
        // Issue access token outside tx if a new pass was activated
        if (activatedPassCode) {
          await ensurePassAccessToken(activatedPassCode);
        }

        await updatePaymentWebhookEventStatus(db, parsedEvent.eventId, finalEventStatus, now);

        return res.json({
          received: true,
          processed: true,
          eventId: parsedEvent.eventId,
          status: finalEventStatus,
        });
      } catch (err: unknown) {
        const secrets = [
          secretConfig.secret,
          ...collectWaafiPayTestPhoneRedactionValues(process.env),
        ];
        console.error(
          'WaafiPay webhook processing error:',
          redactWaafiPaySecrets(String(err instanceof Error ? err.message : err), secrets),
        );
        await updatePaymentWebhookEventStatus(db, parsedEvent.eventId, 'FAILED', now).catch(() => {});
        return res.status(500).json({
          received: false,
          reasonCode: 'webhook_processing_error',
          message: 'Webhook processing failed.',
        });
      }
    },
  );

  // Admin list of recent redacted WaafiPay webhook events
  app.get('/api/admin/waafipay/webhooks', requireAdmin, async (_req, res) => {
    try {
      const schemaReadiness = await checkWaafiPaySchemaReadiness(db);
      if (!schemaReadiness.ready) {
        return res.json({ success: true, schemaReady: false, events: [] });
      }
      const rows = await db.all<{
        id: string;
        event_id: string;
        gateway_env: string | null;
        reference_id: string | null;
        event_type: string | null;
        processing_status: string;
        received_at: string;
        processed_at: string | null;
      }>(
        `SELECT id, event_id, gateway_env, reference_id, event_type, processing_status, received_at, processed_at
         FROM ${WAAFIPAY_WEBHOOK_EVENTS_TABLE}
         ORDER BY received_at DESC
         LIMIT 50`,
      );
      return res.json({ success: true, schemaReady: true, events: rows });
    } catch (err: unknown) {
      console.error('Admin webhook list error:', err);
      return res.status(500).json({ success: false, message: 'Soo dejinta webhooks-ka way fashilantay.' });
    }
  });

  // Shared read-only reconciliation helper (never sends API_PURCHASE or auto-retries)
  async function reconcileSingleEvcOrder(referenceId: string): Promise<{
    httpStatus: number;
    payload: Record<string, unknown>;
  }> {
    const order = await db.get<PaymentOrderRow & { profile_snapshot?: string }>(
      'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
      [referenceId],
    );
    if (!order) {
      return {
        httpStatus: 404,
        payload: { success: false, message: 'Dalabka lama helin.' },
      };
    }
    if (order.payment_method !== 'evc_api') {
      return {
        httpStatus: 400,
        payload: {
          success: false,
          message: 'Reconciliation toos ah waxaa loo isticmaalaa dalabyada EVC Plus API keliya.',
        },
      };
    }
    if (order.status === 'REFUNDED' || order.status === 'REVERSED') {
      return {
        httpStatus: 409,
        payload: {
          success: false,
          status: order.status,
          message: 'Dalabkan mar hore ayaa lacag-celin ama dib-u-rogid lagu sameeyey.',
        },
      };
    }
    if (order.status !== 'PENDING_VERIFICATION') {
      return {
        httpStatus: 200,
        payload: {
          success: true,
          changed: false,
          status: order.status,
          referenceId: order.reference_id,
          message: `Dalabku mar hore wuxuu ku jiraa xaaladda ${order.status}.`,
        },
      };
    }

    const evcConfig = resolveWaafiPayConfig(process.env);
    if (!evcConfig.configured) {
      return {
        httpStatus: 503,
        payload: {
          success: false,
          reasonCode: evcConfig.reasonCode,
          message: 'WaafiPay API si buuxda uguma diyaarsana server-ka.',
        },
      };
    }

    const schemaReadiness = await checkWaafiPaySchemaReadiness(db);
    if (!schemaReadiness.ready) {
      return {
        httpStatus: 503,
        payload: {
          success: false,
          reasonCode: 'waafipay_schema_not_ready',
          message: 'Database schema-ga WaafiPay weli lama cusboonaysiin.',
        },
      };
    }

    const canonicalTier = PLAN_TIERS_SERVER[order.plan_id];
    const expectedAmount = canonicalTier ? canonicalTier.priceUsd : Number(order.amount_usd);

    const inquiry = await executeWaafiPayTransactionInquiry({
      config: evcConfig,
      input: {
        referenceId: order.reference_id,
        transactionId: order.external_tx_id || undefined,
        expectedAmountUsd: expectedAmount,
        expectedCurrency: 'USD',
      },
      fetchImpl: options?.waafiPayFetchImpl,
      envSource: process.env,
    });

    const now = new Date().toISOString();
    if (!inquiry.ok) {
      await db.run(
        `UPDATE payment_orders SET reconciled_at = ?, updated_at = ? WHERE reference_id = ? AND status = 'PENDING_VERIFICATION'`,
        [now, now, order.reference_id],
      );
      return {
        httpStatus: 202,
        payload: {
          success: false,
          changed: false,
          outcome: inquiry.outcome,
          status: 'PENDING_VERIFICATION',
          referenceId: order.reference_id,
          message: inquiry.messageSo,
        },
      };
    }

    let nextStatus: PaymentOrderRow['status'] = 'PENDING_VERIFICATION';
    let passCode = '';
    let passToRevoke: string | null = null;
    let changed = false;

    await db.transaction(async (tx) => {
      const fresh = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
        'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
        [order.reference_id],
      );
      if (!fresh || fresh.status !== 'PENDING_VERIFICATION') return;

      if (inquiry.isApproved && inquiry.status === 'APPROVED') {
        nextStatus = 'APPROVED';
        changed = true;
        await tx.run(
          `UPDATE payment_orders
           SET status = 'APPROVED',
               external_tx_id = ?,
               issuer_transaction_id = ?,
               gateway_state = 'APPROVED',
               gateway_response_code = ?,
               gateway_error_code = ?,
               reconciled_at = ?,
               verified_by = 'WaafiPay Reconciliation',
               rejection_reason = '',
               updated_at = ?
           WHERE reference_id = ?`,
          [
            inquiry.transactionId || fresh.external_tx_id || '',
            inquiry.issuerTransactionId || fresh.issuer_transaction_id || null,
            inquiry.responseCode || '2001',
            inquiry.errorCode || '0',
            now,
            now,
            fresh.reference_id,
          ],
        );
        const updatedOrder = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
          'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
          [fresh.reference_id],
        );
        if (updatedOrder) {
          const passRow = await ensurePlanPassForOrder(updatedOrder, null, tx, {
            skipAccessToken: true,
          });
          passCode = passRow?.pass_code || '';
        }
      } else if (inquiry.status === 'REFUNDED' || inquiry.status === 'REVERSED') {
        nextStatus = inquiry.status;
        changed = true;
        await tx.run(
          `UPDATE payment_orders
           SET status = ?,
               gateway_state = ?,
               gateway_response_code = ?,
               gateway_error_code = ?,
               reconciled_at = ?,
               rejection_reason = ?,
               verified_by = 'WaafiPay Reconciliation',
               updated_at = ?
           WHERE reference_id = ?`,
          [
            inquiry.status,
            inquiry.status,
            inquiry.responseCode || '',
            inquiry.errorCode || '',
            now,
            inquiry.safeReasonSo,
            now,
            fresh.reference_id,
          ],
        );
        const existingPass = await tx.get<{ pass_code: string }>(
          'SELECT pass_code FROM plan_passes WHERE order_reference_id = ? LIMIT 1',
          [fresh.reference_id],
        );
        if (existingPass?.pass_code) passToRevoke = existingPass.pass_code;
      } else if (
        inquiry.status === 'DECLINED' ||
        inquiry.status === 'CANCELLED' ||
        inquiry.status === 'FAILED'
      ) {
        nextStatus = 'REJECTED';
        changed = true;
        await tx.run(
          `UPDATE payment_orders
           SET status = 'REJECTED',
               gateway_state = ?,
               gateway_response_code = ?,
               gateway_error_code = ?,
               reconciled_at = ?,
               rejection_reason = ?,
               verified_by = 'WaafiPay Reconciliation',
               updated_at = ?
           WHERE reference_id = ?`,
          [
            inquiry.status,
            inquiry.responseCode || '',
            inquiry.errorCode || '',
            now,
            inquiry.safeReasonSo,
            now,
            fresh.reference_id,
          ],
        );
      } else {
        // PENDING / AMOUNT_MISMATCH / REFERENCE_MISMATCH / MALFORMED -> keep PENDING for manual review
        await tx.run(
          `UPDATE payment_orders
           SET gateway_state = ?,
               gateway_response_code = COALESCE(NULLIF(?, ''), gateway_response_code),
               gateway_error_code = COALESCE(NULLIF(?, ''), gateway_error_code),
               reconciled_at = ?,
               updated_at = ?
           WHERE reference_id = ?`,
          [
            inquiry.status,
            inquiry.responseCode || '',
            inquiry.errorCode || '',
            now,
            now,
            fresh.reference_id,
          ],
        );
      }
    });

    if (passCode) await ensurePassAccessToken(passCode);
    if (passToRevoke) await revokePassTokens(passToRevoke);

    return {
      httpStatus: 200,
      payload: {
        success: true,
        changed,
        referenceId: order.reference_id,
        status: nextStatus,
        gatewayStatus: inquiry.status,
        passCode,
        message: inquiry.safeReasonSo,
      },
    };
  }

  // Manual Payment Submission Endpoint (Customer sends money to merchant number, then reports sender phone)
  app.post('/api/payments/manual/submit', rateLimitMiddleware('pay-submit', 12, 5 * 60 * 1000), async (req, res) => {
    try {
      const { planId, senderPhone, customerName, customerEmail, customerNote, externalTxId, goal, profileSnapshot, refCode } = req.body || {};
      const planKey = String(planId || '3m');
      const canonicalTier = PLAN_TIERS_SERVER[planKey];

      if (!canonicalTier) {
        return res.status(400).json({
          success: false,
          message: 'Xirmada la doortay ma saxna.'
        });
      }

      const cleanSenderPhone = sanitizePhone(senderPhone);
      if (!cleanSenderPhone || cleanSenderPhone.length < 7 || cleanSenderPhone.length > 15) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan geli lambarka telefoonka ee aad lacagta ka soo dirtay (ugu yaraan 7 lambar).'
        });
      }

      const cleanProfile = sanitizeProfileSnapshot(profileSnapshot);
      const dobCheck = validateProfileAdultEligibility(cleanProfile);
      if (!dobCheck.valid) {
        return res.status(400).json({
          success: false,
          adultOnlyError: true,
          message: dobCheck.reason,
        });
      }

      const safeExternalTx = sanitizeText(externalTxId, 80);
      if (safeExternalTx) {
        const dupTx = await db.get<{ reference_id: string }>(
          "SELECT reference_id FROM payment_orders WHERE external_tx_id = ? AND external_tx_id <> '' LIMIT 1",
          [safeExternalTx]
        );
        if (dupTx) {
          return res.status(409).json({
            success: false,
            message: `Tixraaca lacagta (${safeExternalTx}) hore ayaa loo isticmaalay dalabka ${dupTx.reference_id}.`,
          });
        }
      }

      const idempotencyKey = sanitizeText(req.headers['x-idempotency-key'] || req.body?.idempotencyKey || '', 120);
      const candidateOrderToken = extractOrderTokenFromRequest(req);
      const recentCutoff = new Date(Date.now() - 120 * 1000).toISOString();
      const existingPending = await db.get<PaymentOrderRow>(
        `SELECT * FROM payment_orders
         WHERE sender_phone = ? AND plan_id = ? AND status = 'PENDING_VERIFICATION' AND created_at >= ?
         ORDER BY created_at DESC LIMIT 1`,
        [cleanSenderPhone, planKey, recentCutoff]
      );
      if (existingPending) {
        const recoveredToken = await recoverOrderTokenForAuthorizedRetry(
          existingPending.reference_id,
          idempotencyKey,
          candidateOrderToken,
        );
        return res.json({
          success: true,
          duplicate: true,
          approved: false,
          pending: true,
          verificationMode: 'manual_admin_verification',
          status: existingPending.status,
          referenceId: existingPending.reference_id,
          ...(recoveredToken ? { orderToken: recoveredToken } : { requiresOrderRecovery: true }),
          planId: existingPending.plan_id,
          amountUsd: existingPending.amount_usd,
          senderPhone: maskPhone(existingPending.sender_phone),
          receiverNumber: existingPending.receiver_number,
          message: `Dalab sugaya xaqiijin ayaa hore kuu diiwaangashanaa (${existingPending.reference_id}).`,
        });
      }

      const safeName = sanitizeText(customerName, 100) || 'Macmiilka FitPlan';
      const safeEmail = sanitizeEmail(customerEmail);
      const safeNote = sanitizeText(customerNote, 200);
      const safeGoal = sanitizeText(goal, 40);
      const safeRefCode = sanitizeReferralCode(refCode);
      const profileJsonStr = cleanProfile ? JSON.stringify({ ...cleanProfile, dob: dobCheck.dob, birthYear: dobCheck.birthYear }) : '{}';
      const receiverNumber = await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101'));
      const referenceId = `MAN-${canonicalTier.months}M-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      const orderId = crypto.randomUUID();
      const now = new Date().toISOString();

      await db.run(
        `INSERT INTO payment_orders (
          id, reference_id, plan_id, amount_usd, payment_method, customer_name, customer_email,
          sender_phone, receiver_number, customer_note, goal, external_tx_id,
          status, rejection_reason, verified_by, profile_snapshot, referral_code, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?, ?, ?, 'PENDING_VERIFICATION', '', '', ?, ?, ?, ?)`,
        [
          orderId,
          referenceId,
          planKey,
          canonicalTier.priceUsd,
          safeName,
          safeEmail,
          cleanSenderPhone,
          receiverNumber,
          safeNote,
          safeGoal,
          safeExternalTx,
          profileJsonStr,
          safeRefCode,
          now,
          now,
        ]
      );

      const orderToken = await issueOrderAccessToken(referenceId, idempotencyKey);
      res.json({
        success: true,
        approved: false,
        pending: true,
        verificationMode: 'manual_admin_verification',
        status: 'PENDING_VERIFICATION',
        referenceId,
        orderToken,
        planId: planKey,
        amountUsd: canonicalTier.priceUsd,
        senderPhone: maskPhone(cleanSenderPhone),
        receiverNumber,
        message: `Xogta lacag-diristaada waa la helay (${referenceId}). Maamulka ayaa gacanta ku hubinaya in lambarku soo diray $${canonicalTier.priceUsd}, ka dibna isla markiiba waa laguu fasaxayaa.`
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || 'Diiwaangelinta lacag-bixinta gacanta way fashilantay.'
      });
    }
  });

  // Authorized order token recovery (requires exact referenceId + full matching senderPhone)
  app.post('/api/payments/recover', rateLimitMiddleware('pay-recover', 6, 15 * 60 * 1000), async (req, res) => {
    try {
      const cleanRef = sanitizeText(req.body?.referenceId, 80);
      const cleanPhone = sanitizePhone(req.body?.senderPhone);
      if (!cleanRef || cleanPhone.length < 7) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan geli Tixraaca Dalabka iyo lambarka telefoonka oo dhammaystiran.',
        });
      }
      const lockKey = `lock:order-recover:${cleanRef.toUpperCase()}`;
      const lock = await checkPersistentLockout(lockKey);
      if (lock.locked) {
        res.setHeader('Retry-After', String(lock.retrySec));
        return res.status(429).json({
          success: false,
          message: 'Isku dayo badan oo khaldan. Fadlan sug 15 daqiiqo.',
        });
      }
      const row = await db.get<PaymentOrderRow>(
        'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
        [cleanRef],
      );
      if (!row || !timingSafeComparePlaintext(cleanPhone, sanitizePhone(row.sender_phone))) {
        await recordPersistentFailure(lockKey, 5, LOCK_WINDOW_MS);
        return res.status(403).json({
          success: false,
          message: 'Tixraaca dalabka ama lambarka telefoonka ma is-waafaqaan.',
        });
      }
      await clearPersistentFailure(lockKey);
      const storedEnc = await getSetting(`order_token_enc:${row.reference_id}`, '');
      const storedHash = await getSetting(`order_token_hash:${row.reference_id}`, '');
      let recoveredToken = '';
      if (storedEnc && storedHash) {
        const unwrapped = await decryptSecretToken(storedEnc);
        if (unwrapped && timingSafeComparePlaintext(sha256Hex(unwrapped), storedHash)) {
          recoveredToken = unwrapped;
        }
      }
      if (!recoveredToken) {
        recoveredToken = await issueOrderAccessToken(row.reference_id);
      }
      return res.json({
        success: true,
        referenceId: row.reference_id,
        status: row.status,
        orderToken: recoveredToken,
      });
    } catch (err) {
      console.error('Order recovery error:', redactSensitiveTokens(String(err)));
      res.status(500).json({ success: false, message: 'Soo celinta dalabka way fashilantay.' });
    }
  });

  // Live Status Check Endpoint for Customer Waiting on Manual/EVC Verification
  app.get('/api/payments/status/:referenceId', rateLimitMiddleware('pay-status', 60, 60 * 1000), async (req, res) => {
    try {
      const cleanRef = sanitizeText(req.params.referenceId, 80);
      if (!cleanRef) {
        return res.status(400).json({ found: false, message: 'Tixraac sax ah soo geli.' });
      }

      const row = await db.get<PaymentOrderRow & { profile_snapshot?: string }>(
        `SELECT *
         FROM payment_orders
         WHERE reference_id = ?
         LIMIT 1`,
        [cleanRef]
      );

      if (!row) {
        return res.status(404).json({
          found: false,
          approved: false,
          message: 'Tixraaca lacag-bixinta lama helin.'
        });
      }

      const orderToken = extractOrderTokenFromRequest(req);
      const tokenCheck = await verifyOrderAccessToken(row.reference_id, orderToken);
      const phone4Param = sanitizePhone(req.query?.phone4).slice(-4);
      const phoneMatches = Boolean(phone4Param && phone4Param.length === 4 && row.sender_phone.endsWith(phone4Param));
      const isAuthorized = tokenCheck.valid || (!tokenCheck.hasHash && phoneMatches);

      if (!isAuthorized) {
        return res.json({
          found: true,
          requiresOrderToken: true,
          referenceId: row.reference_id,
          planId: row.plan_id,
          amountUsd: row.amount_usd,
          paymentMethod: row.payment_method,
          verificationMode: row.payment_method === 'evc_api' ? 'automatic_gateway' : 'manual_admin_verification',
          status: row.status,
          approved: row.status === 'APPROVED',
          pending: row.status === 'PENDING_VERIFICATION',
          rejected: row.status === 'REJECTED',
          refunded: row.status === 'REFUNDED',
          reversed: row.status === 'REVERSED',
          updatedAt: row.updated_at,
        });
      }

      let passPayload = null;
      if (row.status === 'APPROVED') {
        const passRow = await ensurePlanPassForOrder(row);
        if (passRow) {
          passPayload = await buildPassPayload(req, passRow, true);
        }
      }

      res.json({
        found: true,
        referenceId: row.reference_id,
        planId: row.plan_id,
        amountUsd: row.amount_usd,
        paymentMethod: row.payment_method,
        verificationMode: row.payment_method === 'evc_api' ? 'automatic_gateway' : 'manual_admin_verification',
        senderPhone: maskPhone(row.sender_phone),
        receiverNumber: row.receiver_number,
        status: row.status,
        ...(row.gateway_state ? { gatewayState: row.gateway_state } : {}),
        approved: row.status === 'APPROVED',
        pending: row.status === 'PENDING_VERIFICATION',
        rejected: row.status === 'REJECTED',
        refunded: row.status === 'REFUNDED',
        reversed: row.status === 'REVERSED',
        rejectionReason: row.rejection_reason || '',
        updatedAt: row.updated_at,
        pass: passPayload
      });
    } catch (err) {
      console.error('Payment status lookup error:', err);
      res.status(500).json({ found: false, message: 'Hubinta lacag-bixinta way fashilantay.' });
    }
  });

  // Verify Reference/Transaction ID Endpoint (only unlocks APPROVED orders matching plan + verified ownership)
  app.post('/api/payments/hormuud/verify', rateLimitMiddleware('pay-verify', 15, 5 * 60 * 1000), async (req, res) => {
    try {
      const { txCode, planId, profileSnapshot, senderPhone } = req.body || {};
      const cleanTx = sanitizeText(txCode, 80);
      const planKey = String(planId || '3m');
      const canonicalTier = PLAN_TIERS_SERVER[planKey];

      if (!canonicalTier) {
        return res.status(400).json({
          success: false,
          verified: false,
          approved: false,
          message: 'Xirmada la doortay ma saxna.'
        });
      }

      if (!cleanTx || cleanTx.length < 4) {
        return res.status(400).json({
          success: false,
          verified: false,
          approved: false,
          message: 'Fadlan geli lambarka tixraaca (Reference ID) ee saxda ah.'
        });
      }

      const order = await db.get<PaymentOrderRow & { profile_snapshot?: string }>(
        `SELECT * FROM payment_orders
         WHERE reference_id = ? OR (external_tx_id <> '' AND external_tx_id = ?)
         ORDER BY created_at DESC
         LIMIT 1`,
        [cleanTx, cleanTx]
      );

      if (!order) {
        return res.status(402).json({
          success: false,
          verified: false,
          approved: false,
          message: `Tixraaca "${cleanTx}" lama helin. Marka hore dir codsiga EVC ama gudbi lambarka aad lacagta ka soo dirtay.`
        });
      }

      if (order.plan_id !== planKey) {
        return res.status(402).json({
          success: false,
          verified: false,
          approved: false,
          message: `Tixraacaan wuxuu ku diiwaangashan yahay xirmo kale ($${order.amount_usd}). Fadlan dooro xirmada saxda ah.`
        });
      }

      // Require either valid orderToken or matching full senderPhone (>= 7 digits)
      const orderToken = extractOrderTokenFromRequest(req);
      const tokenCheck = await verifyOrderAccessToken(order.reference_id, orderToken);
      const cleanPhoneCandidate = sanitizePhone(senderPhone);
      const storedPhoneClean = sanitizePhone(order.sender_phone || '');
      const phoneMatches = Boolean(
        cleanPhoneCandidate.length >= 7 &&
          storedPhoneClean.length >= 7 &&
          (storedPhoneClean === cleanPhoneCandidate ||
            storedPhoneClean.slice(-9) === cleanPhoneCandidate.slice(-9))
      );
      if (tokenCheck.hasHash && !tokenCheck.valid && !phoneMatches) {
        return res.status(403).json({
          success: false,
          verified: false,
          approved: false,
          message: 'Si aad u xaqiijiso dalabkan, fadlan geli lambarka telefoonka oo buuxa ee lacagta soo diray ama isticmaal isla browser-ka dalabka.',
        });
      }

      if (order.status === 'APPROVED') {
        const cleanProfile = sanitizeProfileSnapshot(profileSnapshot);
        if (cleanProfile) {
          const dobCheck = validateProfileAdultEligibility(cleanProfile, { allowLegacyBirthYear: true });
          if (!dobCheck.valid) {
            return res.status(400).json({
              success: false,
              verified: false,
              approved: false,
              adultOnlyError: true,
              message: dobCheck.reason,
            });
          }
        }
        const passRow = await ensurePlanPassForOrder(order, cleanProfile);
        if (!passRow) {
          return res.status(409).json({
            success: false,
            verified: false,
            approved: false,
            message: 'Dalabkan lama furin karo sababtoo ah xaqiijinta qiimaha ama xaaladda adeegga ayaan dhammaystirnayn.',
          });
        }
        const passPayload = await buildPassPayload(req, passRow, true);
        return res.json({
          success: true,
          verified: true,
          approved: true,
          verificationMode: order.payment_method === 'evc_api' ? 'automatic_gateway' : 'manual_admin_verification',
          txCode: order.reference_id,
          transactionId: order.reference_id,
          senderPhone: maskPhone(order.sender_phone),
          pass: passPayload,
          message: `Bixinta $${canonicalTier.priceUsd} waa la xaqiijiyey! Buugga FitPlan waa kuu furan yahay.`
        });
      }

      if (order.status === 'REFUNDED' || order.status === 'REVERSED') {
        return res.status(402).json({
          success: false,
          verified: false,
          approved: false,
          refunded: order.status === 'REFUNDED',
          reversed: order.status === 'REVERSED',
          message:
            order.status === 'REFUNDED'
              ? 'Lacag-bixintaan waa la celiyey (Refunded). Buugga FitPlan hadda ma furna.'
              : 'Lacag-bixintaan dib ayaa loo rogay (Reversed). Buugga FitPlan hadda ma furna.',
        });
      }

      if (order.status === 'REJECTED') {
        return res.status(402).json({
          success: false,
          verified: false,
          approved: false,
          rejected: true,
          message: order.rejection_reason
            ? `Lacag-bixintaan waa la diiday: ${order.rejection_reason}`
            : 'Lacag-bixintaan maamulka ayaa diiday. Fadlan hubi lambarkaaga iyo lacagta oo dib u dir.'
        });
      }

      return res.status(202).json({
        success: false,
        verified: false,
        approved: false,
        pending: true,
        referenceId: order.reference_id,
        message: `Tixraaca ${order.reference_id} (${maskPhone(order.sender_phone)}) wali wuxuu sugayaa xaqiijinta maamulka. Marka la xaqiijiyo isla boggan ayuu toos ugu furmayaa.`
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        verified: false,
        approved: false,
        message: err?.message || 'Xaqiijintu way fashilantay.'
      });
    }
  });

  // Attach/sync user baseline profile onto an active pass (requires valid passToken or exchanged session token — legacy orderReferenceId alone is NOT a write credential)
  app.post('/api/passes/attach-profile', rateLimitMiddleware('pass-write', 30, 5 * 60 * 1000), async (req, res) => {
    try {
      if (!isSafeSameOriginMutation(req)) {
        return res.status(403).json({ success: false, message: 'Origin mismatch.' });
      }
      const passCode = sanitizeText(req.body?.passCode, 40).toUpperCase();
      if (!passCode) {
        return res.status(400).json({ success: false, message: 'Pass Code-ka waa maqan yahay.' });
      }

      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [passCode]);
      if (!pass) {
        return res.status(404).json({ success: false, message: 'Pass Code-ka lama helin.' });
      }

      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({
          success: false,
          requiresUnlock: !tokenCheck.hasHash,
          message: tokenCheck.revoked
            ? 'Furaha Pass-kan waa la joojiyey. Fadlan la xiriir maamulka.'
            : 'Furaha sirta ah ee Pass-ka (passToken) waa khalad ama waa maqan yahay. Pass-yada hore fadlan ku fur /api/checkin/:code/unlock.',
        });
      }

      const cleanProfile = sanitizeProfileSnapshot(req.body?.profileSnapshot);
      if (!cleanProfile) {
        return res.status(400).json({ success: false, message: 'Xogta pass-ka ma dhammaystirna.' });
      }
      const dobCheck = validateProfileAdultEligibility(cleanProfile);
      if (!dobCheck.valid) {
        return res.status(400).json({
          success: false,
          adultOnlyError: true,
          message: dobCheck.reason,
        });
      }

      const now = new Date().toISOString();
      const normalizedProfile = { ...cleanProfile, dob: dobCheck.dob, birthYear: dobCheck.birthYear };
      const info = await db.run(
        'UPDATE plan_passes SET profile_json = ?, updated_at = ? WHERE pass_code = ?',
        [JSON.stringify(normalizedProfile), now, pass.pass_code]
      );
      res.json({ success: Number(info.changes) > 0 });
    } catch (err) {
      console.error('Attach profile error:', redactSensitiveTokens(String(err)));
      res.status(500).json({ success: false, message: 'Cusboonaysiinta xogta pass-ka way fashilantay.' });
    }
  });

  // Sync live daily food, water & workout tracker records for an authorized QR Pass holder
  app.post('/api/passes/sync-progress', rateLimitMiddleware('pass-sync', 60, 5 * 60 * 1000), async (req, res) => {
    try {
      if (!isSafeSameOriginMutation(req)) {
        return res.status(403).json({ success: false, message: 'Origin mismatch.' });
      }
      const passCode = sanitizeText(req.body?.passCode, 40).toUpperCase();
      const sanitized = sanitizeTrackerProgress(req.body?.progress);
      if (!passCode || !sanitized) {
        return res.status(400).json({ success: false, message: 'Xogta diiwaanka maalinta ma saxna.' });
      }
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [passCode]);
      if (!pass) {
        return res.status(404).json({ success: false, message: 'Pass Code-ka lama helin.' });
      }

      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({
          success: false,
          requiresUnlock: !tokenCheck.hasHash,
          message: tokenCheck.revoked
            ? 'Furaha Pass-kan waa la joojiyey.'
            : 'Looma oggola kaydinta diiwaanka Pass-kan adigoon haysan Pass Token ama Session sax ah.',
        });
      }

      let existingMap: Record<string, Record<string, any>> = {};
      try {
        const rawExisting = await getSetting(`progress:${pass.pass_code}`, '');
        if (rawExisting) {
          const parsed = JSON.parse(rawExisting);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            existingMap = parsed as Record<string, Record<string, any>>;
          }
        }
      } catch {
        existingMap = {};
      }

      const merged: Record<string, Record<string, unknown>> = { ...existingMap };
      for (const [dayKey, incomingDay] of Object.entries(sanitized)) {
        const prev = existingMap[dayKey];
        if (!prev || req.body?.overwrite === true) {
          merged[dayKey] = incomingDay;
          continue;
        }
        const prevEx = Array.isArray(prev.exerciseDone) ? prev.exerciseDone : [];
        const incEx = Array.isArray(incomingDay.exerciseDone) ? incomingDay.exerciseDone : [];
        const mergedExLen = Math.max(prevEx.length, incEx.length);
        const mergedEx: boolean[] = [];
        for (let i = 0; i < mergedExLen; i++) {
          mergedEx.push(Boolean(prevEx[i]) || Boolean(incEx[i]));
        }
        const mergedWeight =
          typeof incomingDay.weightKg === 'number' && incomingDay.weightKg >= 25
            ? incomingDay.weightKg
            : typeof prev.weightKg === 'number' && prev.weightKg >= 25
              ? prev.weightKg
              : undefined;
        const mergedWaist =
          typeof incomingDay.waistCm === 'number' && incomingDay.waistCm >= 40
            ? incomingDay.waistCm
            : typeof prev.waistCm === 'number' && prev.waistCm >= 40
              ? prev.waistCm
              : undefined;
        const mergedSteps = Math.max(Number(prev.stepsCount) || 0, Number(incomingDay.stepsCount) || 0);
        const mergedOffPlanCount = Math.max(Number(prev.offPlanCount) || 0, Number(incomingDay.offPlanCount) || 0);
        const mergedOffPlanKcal = Math.max(Number(prev.offPlanKcal) || 0, Number(incomingDay.offPlanKcal) || 0);
        const mergedCustomDrinks = Math.max(
          Number(prev.customDrinksCount) || 0,
          Number(incomingDay.customDrinksCount) || 0,
        );
        const mergedCalAdj =
          typeof incomingDay.calorieAdjustmentKcal === 'number'
            ? incomingDay.calorieAdjustmentKcal
            : typeof prev.calorieAdjustmentKcal === 'number'
              ? prev.calorieAdjustmentKcal
              : undefined;
        const mergedCalories = Math.max(
          Number(prev.caloriesLogged) || 0,
          Number(incomingDay.caloriesLogged) || 0,
        );
        const mergedProtein = Math.max(
          Number(prev.proteinLogged) || 0,
          Number(incomingDay.proteinLogged) || 0,
        );
        merged[dayKey] = {
          dateIso: String(incomingDay.dateIso || prev.dateIso || ''),
          breakfast: Boolean(prev.breakfast) || Boolean(incomingDay.breakfast),
          lunch: Boolean(prev.lunch) || Boolean(incomingDay.lunch),
          dinner: Boolean(prev.dinner) || Boolean(incomingDay.dinner),
          snacks: Boolean(prev.snacks) || Boolean(incomingDay.snacks),
          workout: Boolean(prev.workout) || Boolean(incomingDay.workout),
          sleep: Boolean(prev.sleep) || Boolean(incomingDay.sleep),
          sleepHours: Number(incomingDay.sleepHours) > 0 ? incomingDay.sleepHours : Number(prev.sleepHours) || 0,
          sleepSource: incomingDay.sleepSource === 'google_fit' || prev.sleepSource === 'google_fit' ? 'google_fit' : 'manual',
          waterGlasses: Math.max(Number(prev.waterGlasses) || 0, Number(incomingDay.waterGlasses) || 0),
          exerciseDone: mergedEx,
          ...(mergedWeight !== undefined ? { weightKg: mergedWeight } : {}),
          ...(mergedWaist !== undefined ? { waistCm: mergedWaist } : {}),
          ...(mergedSteps > 0 ? { stepsCount: mergedSteps } : {}),
          ...(mergedOffPlanCount > 0 ? { offPlanCount: mergedOffPlanCount } : {}),
          ...(mergedOffPlanKcal > 0 ? { offPlanKcal: mergedOffPlanKcal } : {}),
          ...(mergedCustomDrinks > 0 ? { customDrinksCount: mergedCustomDrinks } : {}),
          ...(mergedCalAdj !== undefined ? { calorieAdjustmentKcal: mergedCalAdj } : {}),
          ...(mergedCalories > 0 ? { caloriesLogged: mergedCalories } : {}),
          ...(mergedProtein > 0 ? { proteinLogged: mergedProtein } : {}),
          ...(incomingDay.note || prev.note ? { note: String(incomingDay.note || prev.note || '').slice(0, 240) } : {}),
          updatedAt: String(incomingDay.updatedAt || prev.updatedAt || new Date().toISOString()),
        };
      }

      await setSetting(`progress:${pass.pass_code}`, JSON.stringify(merged));
      if (typeof req.body?.whatsappDailyReportOptIn === 'boolean') {
        await setSetting(
          `report_optin:${pass.pass_code}`,
          req.body.whatsappDailyReportOptIn ? '1' : '0',
        );
      }
      res.json({ success: true, savedDays: Object.keys(merged).length });
    } catch (err) {
      console.error('Sync progress error:', redactSensitiveTokens(String(err)));
      res.status(500).json({ success: false, message: 'Kaydinta diiwaanka maalinta way fashilantay.' });
    }
  });

  // Record a confirmed meal-planning mode selection/switch in existing plan_versions table
  app.post('/api/passes/meal-mode-version', rateLimitMiddleware('pass-meal-mode', 30, 5 * 60 * 1000), async (req, res) => {
    try {
      if (!isSafeSameOriginMutation(req)) {
        return res.status(403).json({ success: false, message: 'Origin mismatch.' });
      }
      const passCode = sanitizeText(req.body?.passCode, 40).toUpperCase();
      const rawMode = sanitizeText(req.body?.activeMealPlanningMode, 40);
      if (!passCode || (rawMode !== 'automatic_meal_plan' && rawMode !== 'my_food_choice')) {
        return res.status(400).json({
          success: false,
          message: 'Pass code iyo habka cuntada (automatic_meal_plan ama my_food_choice) waa waajib.',
        });
      }
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [passCode]);
      if (!pass) {
        return res.status(404).json({ success: false, message: 'Pass Code-ka lama helin.' });
      }

      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({
          success: false,
          requiresUnlock: !tokenCheck.hasHash,
          message: tokenCheck.revoked
            ? 'Furaha Pass-kan waa la joojiyey.'
            : 'Looma oggola beddelka nooca qorshaha adigoon haysan Pass Token ama Session sax ah.',
        });
      }

      const now = new Date().toISOString();
      const legacyMode = rawMode === 'my_food_choice' ? 'my_food_choice' : 'automatic';
      const rawSnapshot = req.body?.snapshot && typeof req.body.snapshot === 'object' ? req.body.snapshot : null;
      const versionRecord = req.body?.versionRecord && typeof req.body.versionRecord === 'object' ? req.body.versionRecord : null;
      const remainingDays = Math.max(
        0,
        Math.ceil((new Date(pass.expires_at).getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
      );

      const planPayload = {
        activeMealPlanningMode: rawMode,
        selectionMode: legacyMode,
        switchedAt: now,
        versionRecord,
        mealPlanSummary: rawSnapshot
          ? {
              frequency: Number((rawSnapshot as any).frequency) || 3,
              dinnerPreference: (rawSnapshot as any).dinnerPreference === 'any' ? 'any' : 'light',
              dailyTotals: (rawSnapshot as any).dailyTotals || null,
              slotCount: Array.isArray((rawSnapshot as any).daySlots) ? (rawSnapshot as any).daySlots.length : 0,
            }
          : null,
      };

      const txResult = await db.transaction(async (tx) => {
        const prevMaxVer = await tx.get<{ maxv: number }>(
          'SELECT COALESCE(MAX(version_num), 0) AS maxv FROM plan_versions WHERE pass_code = ?',
          [pass.pass_code],
        );
        const nextVersionNum = (Number(prevMaxVer?.maxv) || 0) + 1;

        await tx.run(
          `UPDATE plan_versions SET status = 'ARCHIVED' WHERE pass_code = ? AND status = 'ACTIVE'`,
          [pass.pass_code],
        );

        const newVersionId = `pv_${crypto.randomBytes(8).toString('hex')}`;
        await db.upsertPlanVersion(
          {
            id: newVersionId,
            pass_code: pass.pass_code,
            version_num: nextVersionNum,
            status: 'ACTIVE',
            source: 'meal_mode_switch',
            remaining_days: remainingDays,
            plan_json: JSON.stringify(planPayload),
            approved_at: now,
            created_at: now,
          },
          tx,
        );

        let parsedProfile: Record<string, unknown> = {};
        try {
          const tmp = JSON.parse(pass.profile_json || '{}');
          if (tmp && typeof tmp === 'object' && !Array.isArray(tmp)) {
            parsedProfile = tmp as Record<string, unknown>;
          }
        } catch {
          parsedProfile = {};
        }
        parsedProfile.activeMealPlanningMode = rawMode;
        parsedProfile.mealModeVersionNum = nextVersionNum;
        await tx.run('UPDATE plan_passes SET profile_json = ? WHERE pass_code = ?', [
          JSON.stringify(parsedProfile),
          pass.pass_code,
        ]);

        return { versionId: newVersionId, versionNum: nextVersionNum };
      });

      return res.json({
        success: true,
        activeMealPlanningMode: rawMode,
        versionId: txResult.versionId,
        versionNum: txResult.versionNum,
      });
    } catch (err) {
      console.error('Meal mode version sync error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Kaydinta habka cuntada way fashilantay.' });
    }
  });

  // ========================
  // FITPLAN CHECK-IN & RECALIBRATION API
  // ========================
  // Exchange QR fragment bootstrap token for a short-lived HttpOnly session cookie + sessionToken
  app.post('/api/checkin/:code/exchange', rateLimitMiddleware('checkin-exchange', 20, 5 * 60 * 1000), async (req, res) => {
    try {
      const rawCode = sanitizeText(req.params.code, 80).toUpperCase();
      if (!rawCode) return res.status(400).json({ success: false, message: 'Pass code waa waajib.' });
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [rawCode]);
      if (!pass) return res.status(404).json({ success: false, message: 'Pass Code-ka lama helin.' });
      const bootstrapToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, bootstrapToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({
          success: false,
          message: tokenCheck.revoked
            ? 'Furaha QR-kan waa la joojiyey.'
            : 'Bootstrap token-ka QR-ka sax ma aha ama wuu dhacay.',
        });
      }
      const sessionToken = await issuePassSessionToken(pass.pass_code, res, req);
      return res.json({ success: true, sessionToken });
    } catch (err) {
      console.error('Checkin token exchange error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Is-weydaarsiga furaha wuu fashilmay.' });
    }
  });

  // Strengthened ownership unlock with BOTH IP rate limit and per-pass brute-force lockout.
  // 4-digit phone suffix alone is NOT accepted as authentication.
  app.post('/api/checkin/:code/unlock', rateLimitMiddleware('checkin-unlock-ip', 10, 15 * 60 * 1000), async (req, res) => {
    try {
      const rawCode = sanitizeText(req.params.code, 80).toUpperCase();
      if (!rawCode) {
        return res.status(400).json({ success: false, message: 'Koodhka Check-in waa waajib.' });
      }
      const passLockKey = `lock:pass-unlock:${rawCode}`;
      const lock = await checkPersistentLockout(passLockKey);
      if (lock.locked) {
        res.setHeader('Retry-After', String(lock.retrySec));
        return res.status(429).json({
          success: false,
          locked: true,
          message: `Isku dayo badan oo khaldan awgood Pass-kan waa la xiray muddo ${Math.ceil(lock.retrySec / 60)} daqiiqo.`,
        });
      }

      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [rawCode]);
      if (!pass) {
        return res.status(404).json({ success: false, message: 'Pass Code-ka lama helin.' });
      }

      const candidateProof = sanitizeText(req.body?.proof || req.body?.orderReferenceId || '', 80);
      const candidatePhoneDigits = sanitizePhone(req.body?.senderPhone || req.body?.proof);

      const linkedOrder = await db.get<{ sender_phone: string }>(
        'SELECT sender_phone FROM payment_orders WHERE reference_id = ? LIMIT 1',
        [pass.order_reference_id]
      );
      const storedPhoneDigits = sanitizePhone(linkedOrder?.sender_phone || '');

      const refMatches = Boolean(
        candidateProof &&
          candidateProof.length >= 8 &&
          pass.order_reference_id &&
          timingSafeComparePlaintext(candidateProof.toUpperCase(), pass.order_reference_id.toUpperCase())
      );
      const fullPhoneMatches = Boolean(
        candidatePhoneDigits.length >= 7 &&
          storedPhoneDigits.length >= 7 &&
          timingSafeComparePlaintext(candidatePhoneDigits, storedPhoneDigits)
      );

      if (!refMatches && !fullPhoneMatches) {
        await recordPersistentFailure(passLockKey, PASS_UNLOCK_MAX_FAILS, LOCK_WINDOW_MS);
        return res.status(403).json({
          success: false,
          message:
            'Fadlan geli Tixraaca Dalabka oo dhammaystiran (MAN-... / EVC-...) ama lambarka telefoonka oo buuxa ee lacag-bixinta (4 lambar oo keliya kuma filna).',
        });
      }

      await clearPersistentFailure(passLockKey);
      // For legacy passes without a token hash, mint one safely on verified unlock without deleting existing records
      await ensurePassAccessToken(pass.pass_code);
      const sessionToken = await issuePassSessionToken(pass.pass_code, res, req);
      res.json({ success: true, sessionToken });
    } catch (err) {
      console.error('Checkin unlock error:', redactSensitiveTokens(String(err)));
      res.status(500).json({ success: false, message: 'Xaqiijinta Pass-ka way fashilantay.' });
    }
  });

  app.get('/api/checkin/:code', rateLimitMiddleware('checkin-read', 40, 5 * 60 * 1000), async (req, res) => {
    try {
      const rawCode = sanitizeText(req.params.code, 80).toUpperCase();
      if (!rawCode) {
        return res.status(400).json({ found: false, message: 'Fadlan geli koodhkaaga Check-in (tusaale: FP-...).' });
      }

      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [rawCode]);
      if (!pass) {
        return res.status(404).json({
          found: false,
          message: 'Pass Code-kan lama helin. Fadlan hubi koodhka QR-ka.'
        });
      }

      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        const publicPass = await buildPassPayload(req, pass, false);
        return res.json({
          found: true,
          requiresToken: true,
          pass: publicPass,
          message: tokenCheck.revoked
            ? 'Furaha Pass-kan waa la joojiyey. Fadlan la xiriir maamulka.'
            : 'Xogta gaarka ah waa la xiray. Fadlan geli Tixraaca Dalabka (MAN-... / EVC-...) ama lambarka telefoonka oo buuxa.',
        });
      }

      const passPayload = await buildPassPayload(req, pass, true);
      let parsedProfile: Record<string, unknown> = {};
      try {
        parsedProfile = JSON.parse(pass.profile_json || '{}');
      } catch {
        parsedProfile = {};
      }

      // Customers ONLY receive their current active plan and current draft (if any).
      // Archived historical plans & QR check-in history remain strictly Admin-only (Customer 360).
      const activeVersionRow = await db.get<{
        id: string;
        version_num: number;
        status: string;
        source: string;
        remaining_days: number;
        plan_json: string;
        approved_at: string;
        created_at: string;
      }>(
        `SELECT * FROM plan_versions WHERE pass_code = ? AND status = 'ACTIVE' ORDER BY version_num DESC LIMIT 1`,
        [pass.pass_code],
      );

      let activePlan: Record<string, unknown> | null = null;
      if (activeVersionRow) {
        let parsedPlan: unknown = null;
        try {
          parsedPlan = JSON.parse(activeVersionRow.plan_json || 'null');
        } catch {
          parsedPlan = null;
        }
        activePlan = {
          id: activeVersionRow.id,
          versionNum: activeVersionRow.version_num,
          status: activeVersionRow.status,
          source: activeVersionRow.source,
          remainingDays: activeVersionRow.remaining_days,
          diagnosis: parsedPlan,
          approvedAt: activeVersionRow.approved_at,
          createdAt: activeVersionRow.created_at,
        };
      } else {
        // Legacy fallback: expose ONLY the latest approved recalibration as activePlan (no archive list)
        const latestLegacy = await db.get<{
          id: string;
          remaining_days: number;
          current_weight_kg: number;
          ai_diagnosis_json: string;
          created_at: string;
        }>(
          'SELECT id, remaining_days, current_weight_kg, ai_diagnosis_json, created_at FROM plan_recalibrations WHERE pass_code = ? ORDER BY created_at DESC LIMIT 1',
          [pass.pass_code],
        );
        if (latestLegacy) {
          let diag = null;
          try {
            diag = JSON.parse(latestLegacy.ai_diagnosis_json || 'null');
          } catch {
            diag = null;
          }
          activePlan = {
            id: latestLegacy.id,
            versionNum: 1,
            status: 'ACTIVE',
            source: 'legacy_recalibration',
            remainingDays: latestLegacy.remaining_days,
            currentWeightKg: latestLegacy.current_weight_kg,
            diagnosis: diag,
            approvedAt: latestLegacy.created_at,
            createdAt: latestLegacy.created_at,
          };
        }
      }

      const activeDraftRow = await db.get<{
        id: string;
        status: string;
        remaining_days: number;
        answers_json: string;
        safety_flags_json: string;
        candidate_plan_json: string;
        regen_count: number;
        max_regens: number;
        regen_feedback_json: string;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT * FROM recalibration_drafts WHERE pass_code = ? AND status IN ('DRAFT', 'NEEDS_REVIEW') ORDER BY updated_at DESC LIMIT 1`,
        [pass.pass_code],
      );

      let activeDraft: Record<string, unknown> | null = null;
      if (activeDraftRow) {
        let answers = {};
        let safetyFlags = {};
        let candidatePlan = null;
        let regenFeedback: unknown[] = [];
        try { answers = JSON.parse(activeDraftRow.answers_json || '{}'); } catch { answers = {}; }
        try { safetyFlags = JSON.parse(activeDraftRow.safety_flags_json || '{}'); } catch { safetyFlags = {}; }
        try { candidatePlan = JSON.parse(activeDraftRow.candidate_plan_json || 'null'); } catch { candidatePlan = null; }
        try { regenFeedback = JSON.parse(activeDraftRow.regen_feedback_json || '[]'); } catch { regenFeedback = []; }
        activeDraft = {
          id: activeDraftRow.id,
          status: activeDraftRow.status,
          remainingDays: activeDraftRow.remaining_days,
          answers,
          safetyFlags,
          candidatePlan,
          regenCount: Number(activeDraftRow.regen_count) || 0,
          maxRegens: Number(activeDraftRow.max_regens) || 3,
          regensRemaining: Math.max(0, (Number(activeDraftRow.max_regens) || 3) - (Number(activeDraftRow.regen_count) || 0)),
          regenFeedback,
          createdAt: activeDraftRow.created_at,
          updatedAt: activeDraftRow.updated_at,
        };
      }

      const supportWhatsappNumber = sanitizeWhatsappNumber(await getSetting('support_whatsapp_number', ''));
      const supportWhatsappConfigured = isWhatsappSupportConfigured(supportWhatsappNumber);

      let savedProgress: Record<string, unknown> = {};
      try {
        const rawProgress = await getSetting(`progress:${pass.pass_code}`, '');
        if (rawProgress) {
          const parsedProgress = JSON.parse(rawProgress);
          if (parsedProgress && typeof parsedProgress === 'object' && !Array.isArray(parsedProgress)) {
            savedProgress = parsedProgress as Record<string, unknown>;
          }
        }
      } catch {
        savedProgress = {};
      }

      res.json({
        found: true,
        requiresToken: false,
        pass: passPayload,
        profile: parsedProfile,
        progress: savedProgress,
        activePlan,
        activeDraft,
        supportWhatsappConfigured,
        supportWhatsappNumber: supportWhatsappConfigured ? supportWhatsappNumber : '',
      });
    } catch (err: any) {
      res.status(500).json({
        found: false,
        message: err?.message || 'Cilad ayaa ka dhacday soo saarista xogta Check-in.'
      });
    }
  });

  app.post('/api/checkin/:code/recalibrate', rateLimitMiddleware('checkin-recal', 10, 5 * 60 * 1000), async (req, res) => {
    try {
      const rawCode = sanitizeText(req.params.code, 80).toUpperCase();
      if (!rawCode) {
        return res.status(400).json({ success: false, message: 'Koodhka Check-in ma saxna.' });
      }

      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [rawCode]);
      if (!pass) {
        return res.status(404).json({ success: false, message: 'Koodhkan Check-in lama helin.' });
      }

      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({
          success: false,
          requiresToken: true,
          message: 'Fadlan marka hore xaqiiji lahaanshaha Pass-ka (Pass Token waa waajib).',
        });
      }

      const remainingDays = computeRemainingDays(pass.expires_at, pass.total_days);
      if (remainingDays <= 0) {
        return res.status(403).json({
          success: false,
          expired: true,
          message: 'Muddadii xirmadaada way dhammaatay (QR Code-ku wuu dhacay). Fadlan dooro xirmo cusub.'
        });
      }

      const maxRecal = Number(pass.max_recalibrations) || 6;
      const usedRecal = Number(pass.recalibrations_used) || 0;
      if (usedRecal >= maxRecal) {
        return res.status(429).json({
          success: false,
          limitReached: true,
          message: `Waxaad dhammaysatay dhammaan ${maxRecal} fursadood ee dib-u-habaynta FitPlan ee xirmadaan.`
        });
      }

      const currentWeightKg = Number(req.body?.currentWeightKg);
      if (!Number.isFinite(currentWeightKg) || currentWeightKg < 35 || currentWeightKg > 250) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan geli miisaankaaga hadda oo sax ah (35 kg ilaa 250 kg).'
        });
      }

      const adherenceLevel = sanitizeText(req.body?.adherenceLevel, 40) || 'medium';
      const mainStruggle = sanitizeText(req.body?.mainStruggle, 60) || 'weight_stalled';
      const energySleep = sanitizeText(req.body?.energySleep, 40) || 'moderate';
      const notes = sanitizeText(req.body?.notes, 400);

      let baselineProfile: Record<string, any> = {};
      try {
        baselineProfile = JSON.parse(pass.profile_json || '{}');
      } catch {
        baselineProfile = {};
      }

      // Enforce Adult (18+) eligibility even on stored profiles (allow grandfathered legacy birthYear only when no explicit under-18 dob exists)
      const dobCheck = validateProfileAdultEligibility(baselineProfile, { allowLegacyBirthYear: true });
      if (!dobCheck.valid) {
        return res.status(400).json({
          success: false,
          adultOnlyError: true,
          message: dobCheck.reason,
        });
      }

      const barriers: string[] = Array.isArray(baselineProfile.barriers)
        ? baselineProfile.barriers.map((x: unknown) => String(x))
        : [];
      const femaleStatus = String(baselineProfile.femaleStatus || 'none');

      // Deterministic calculation locks updated targets BEFORE any AI narration (strict — no silent defaults!)
      let metrics;
      try {
        metrics = calculateAdultMetrics({
          dob: dobCheck.dob,
          birthYear: dobCheck.birthYear,
          allowLegacyBirthYear: true,
          gender: baselineProfile.gender,
          weightKg: currentWeightKg,
          heightCm: baselineProfile.height ?? baselineProfile.heightCm,
          activityLevel: baselineProfile.activityLevel ?? baselineProfile.job,
          goal: baselineProfile.goal ?? pass.goal,
          femaleStatus,
          barriers,
        });
      } catch (valErr: any) {
        return res.status(400).json({
          success: false,
          profileIncomplete: true,
          message: valErr?.message || 'Xogta profile-kaagu ma dhammaystirna (dherer, jinsi, dhaqdhaqaaq, yool). Fadlan marka hore cusboonaysii profile-ka.',
        });
      }

      const elapsedDays = Math.max(0, pass.total_days - remainingDays);
      const initialWeightKg = Number(baselineProfile.weight) || currentWeightKg;
      const targetWeightKg = Number(baselineProfile.targetWeight) || initialWeightKg;
      const weightDeltaKg = Number((currentWeightKg - initialWeightKg).toFixed(1));

      const struggleLabels: Record<string, string> = {
        weight_stalled: 'Miisaanku wuu istaagay / isbeddel ma arag',
        hunger_cravings: 'Gaajo badan iyo rabitaanka cuntada/sonkorta',
        energy_fatigue: 'Daal badan iyo tamar yari tababarka ah',
        schedule_time: 'Waqti yari iyo jadwal isku dhacay',
        digestion_meals: 'Cuntooyinka qaar ayaa ku adkaaday ama calool xanuun',
        not_gaining: 'Miisaanka iyo murqaha ma kordhin',
      };

      const bBreakfast = computeRecipeBreakdown('fuul_rooti', 'quraac', metrics.targetCalories * 0.3);
      const bLunch = computeRecipeBreakdown('bariis_digaag', 'qado', metrics.targetCalories * 0.4);
      const bDinner = computeRecipeBreakdown('kalluun_digir', 'casho', metrics.targetCalories * 0.3);
      const morningLabel = bBreakfast.found ? `${bBreakfast.mealName} (${bBreakfast.kcal} kcal)` : 'Qiyaasta quraacda lama xaqiijin';
      const lunchLabel = bLunch.found ? `${bLunch.mealName} (${bLunch.kcal} kcal)` : 'Qiyaasta qadada lama xaqiijin';
      const dinnerLabel = bDinner.found ? `${bDinner.mealName} (${bDinner.kcal} kcal)` : 'Qiyaasta cashada lama xaqiijin';
      const safeMove = getSafeReplacementExercise(barriers, femaleStatus);

      let aiRaw: any = null;
      if (ai) {
        const prompt = `You are a Somali sports nutrition & fitness educator writing clear, accurate Somali for a FitPlan client check-in.
LOCKED DETERMINISTIC METRICS (DO NOT ALTER THESE NUMBERS):
- Client Adult Age: ${metrics.ageYears} (18+ verified)
- Gender: ${metrics.gender} | Female Status: ${femaleStatus}
- Barriers: ${barriers.join(', ') || 'none'} | Location: ${baselineProfile.location || 'home'}
- Current Weight: ${currentWeightKg} kg (Start: ${initialWeightKg} kg, Delta: ${weightDeltaKg >= 0 ? '+' : ''}${weightDeltaKg} kg, Target: ${targetWeightKg} kg)
- Elapsed: ${elapsedDays} days | REMAINING DAYS: ${remainingDays} days
- LOCKED TARGET CALORIES: ${metrics.targetCalories} kcal/day
- LOCKED BURN GOAL: ${metrics.burnGoal} kcal/day
- LOCKED MACROS: Protein ${metrics.proteinGrams}g, Carbs ${metrics.carbGrams}g, Fat ${metrics.fatGrams}g, Fiber ${metrics.fiberGrams}g
- LOCKED WATER: ${metrics.waterLiters} L/day
- Check-in struggle: ${struggleLabels[mainStruggle] || mainStruggle} | Adherence: ${adherenceLevel} | Sleep/Water: ${energySleep} | Notes: ${notes || 'None'}
- Clinical Notices: ${metrics.clinicalNotices.join(' ')}

Rules:
1. Build 3 structured phases inside remainingSchedulePhases spanning ${remainingDays} remaining days using real Somali foods.
2. NEVER prescribe calorie deficits for pregnancy or active breastfeeding, and never include jumping/heavy spinal/HIIT drills when barriers or pregnancy exist.
3. Return strictly valid JSON matching the schema in clear Somali.`;

        try {
          const aiResponse = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              systemInstruction:
                'Return strictly valid JSON matching the schema. All explanations must be clear Somali and obey the server-locked calories/macros and safety rules.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  diagnosisTitle: { type: Type.STRING },
                  diagnosisSummary: { type: Type.STRING },
                  rootCauses: { type: Type.ARRAY, items: { type: Type.STRING } },
                  mealAdjustments: { type: Type.ARRAY, items: { type: Type.STRING } },
                  workoutAdjustments: { type: Type.ARRAY, items: { type: Type.STRING } },
                  supplementAdvice: { type: Type.STRING },
                  remainingSchedulePhases: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        phaseLabel: { type: Type.STRING },
                        dayRange: { type: Type.STRING },
                        focusGoal: { type: Type.STRING },
                        sampleMorning: { type: Type.STRING },
                        sampleLunch: { type: Type.STRING },
                        sampleDinner: { type: Type.STRING },
                        workoutRoutine: { type: Type.STRING },
                      },
                      required: ['phaseLabel', 'dayRange', 'focusGoal', 'sampleMorning', 'sampleLunch', 'sampleDinner', 'workoutRoutine'],
                    },
                  },
                },
                required: [
                  'diagnosisTitle',
                  'diagnosisSummary',
                  'rootCauses',
                  'mealAdjustments',
                  'workoutAdjustments',
                  'supplementAdvice',
                  'remainingSchedulePhases',
                ],
              },
            },
          });
          const rawText = (aiResponse.text ?? '').trim();
          if (rawText) {
            aiRaw = JSON.parse(rawText);
          }
        } catch (aiErr) {
          console.error('Gemini recalibration fallback triggered:', aiErr);
        }
      }

      const validatedCore = validateAndNormalizeRecalibration(
        aiRaw ? {
          headlineSomali: aiRaw.diagnosisTitle,
          diagnosisSomali: aiRaw.diagnosisSummary,
          mealAdjustments: aiRaw.mealAdjustments,
          workoutAdjustments: aiRaw.workoutAdjustments,
          coachMessageSomali: aiRaw.supplementAdvice,
        } : {},
        metrics,
        remainingDays,
        barriers,
        femaleStatus
      );

      const phaseLen = Math.max(1, Math.ceil(remainingDays / 3));
      const fallbackPhases = [
        {
          phaseLabel: 'Wajiga 1: Xasillinta & Joogteynta',
          dayRange: `Maalmaha 1–${Math.min(remainingDays, phaseLen)}`,
          focusGoal: 'Qiyaasta cuntada iyo hurdo joogto ah',
          sampleMorning: morningLabel,
          sampleLunch: lunchLabel,
          sampleDinner: dinnerLabel,
          workoutRoutine: safeMove,
        },
        {
          phaseLabel: 'Wajiga 2: Horumarinta Dhexdhexaadka ah',
          dayRange: `Maalmaha ${Math.min(remainingDays, phaseLen + 1)}–${Math.min(remainingDays, phaseLen * 2)}`,
          focusGoal: 'Ilaalinta borotiinka iyo biyo-cabidda',
          sampleMorning: morningLabel,
          sampleLunch: lunchLabel,
          sampleDinner: dinnerLabel,
          workoutRoutine: safeMove,
        },
        {
          phaseLabel: 'Wajiga 3: Dhammaystirka Xirmada',
          dayRange: `Maalmaha ${Math.min(remainingDays, phaseLen * 2 + 1)}–${remainingDays}`,
          focusGoal: 'Dhisidda caado joogto ah',
          sampleMorning: morningLabel,
          sampleLunch: lunchLabel,
          sampleDinner: dinnerLabel,
          workoutRoutine: safeMove,
        },
      ];

      const aiPhases = Array.isArray(aiRaw?.remainingSchedulePhases) && aiRaw.remainingSchedulePhases.length > 0
        ? aiRaw.remainingSchedulePhases.slice(0, 4).map((p: any, idx: number) => ({
            phaseLabel: stripHtmlTags(p?.phaseLabel, 80) || fallbackPhases[idx % 3].phaseLabel,
            dayRange: stripHtmlTags(p?.dayRange, 60) || fallbackPhases[idx % 3].dayRange,
            focusGoal: stripHtmlTags(p?.focusGoal, 120) || fallbackPhases[idx % 3].focusGoal,
            sampleMorning: stripHtmlTags(p?.sampleMorning, 180) || fallbackPhases[idx % 3].sampleMorning,
            sampleLunch: stripHtmlTags(p?.sampleLunch, 180) || fallbackPhases[idx % 3].sampleLunch,
            sampleDinner: stripHtmlTags(p?.sampleDinner, 180) || fallbackPhases[idx % 3].sampleDinner,
            workoutRoutine: sanitizeWorkoutLineForSafety(stripHtmlTags(p?.workoutRoutine, 180), barriers, femaleStatus).text || safeMove,
          }))
        : fallbackPhases;

      const diagnosis = {
        diagnosisTitle: validatedCore.headlineSomali,
        diagnosisSummary: validatedCore.diagnosisSomali,
        rootCauses: Array.isArray(aiRaw?.rootCauses) && aiRaw.rootCauses.length > 0
          ? aiRaw.rootCauses.slice(0, 4).map((x: unknown) => stripHtmlTags(x, 160)).filter(Boolean)
          : [struggleLabels[mainStruggle] || 'Isbeddelka miisaanka iyo joogteynta', `Heerka hurdada: ${energySleep}`],
        updatedMetrics: {
          targetCalories: validatedCore.updatedDailyCalories,
          burnGoal: validatedCore.updatedBurnGoal,
          proteinGrams: validatedCore.updatedProteinGrams,
          carbGrams: validatedCore.updatedCarbGrams,
          fatGrams: validatedCore.updatedFatGrams,
          fiberGrams: metrics.fiberGrams,
          waterLiters: `${validatedCore.updatedWaterLiters} L`,
        },
        mealAdjustments: validatedCore.mealAdjustments,
        workoutAdjustments: validatedCore.workoutAdjustments,
        supplementAdvice:
          stripHtmlTags(aiRaw?.supplementAdvice, 280) ||
          `Cab ${metrics.waterLiters}L biyo maalintii. Supplements-ku waa ikhtiyaari oo keliya; hubi tayada iyo talada dhakhtar haddii aad xaalad caafimaad qabto.`,
        remainingSchedulePhases: aiPhases,
        clinicalWarnings: validatedCore.clinicalWarnings,
      };

      const recalId = crypto.randomUUID();
      const now = new Date().toISOString();

      await db.run(
        `INSERT INTO plan_recalibrations (
          id, pass_code, remaining_days, current_weight_kg, adherence_level,
          main_struggle, energy_sleep, notes, ai_diagnosis_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          recalId,
          pass.pass_code,
          remainingDays,
          currentWeightKg,
          adherenceLevel,
          mainStruggle,
          energySleep,
          notes,
          JSON.stringify(diagnosis),
          now,
        ]
      );

      await db.run(
        `UPDATE plan_passes
         SET recalibrations_used = recalibrations_used + 1,
             last_recalibrated_at = ?,
             updated_at = ?
         WHERE pass_code = ?`,
        [now, now, pass.pass_code]
      );

      const updatedPass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [pass.pass_code]);
      const passPayload = updatedPass ? await buildPassPayload(req, updatedPass, true) : null;

      res.json({
        success: true,
        pass: passPayload,
        recalibration: {
          id: recalId,
          remainingDays,
          currentWeightKg,
          adherenceLevel,
          mainStruggle,
          energySleep,
          notes,
          diagnosis,
          createdAt: now,
        },
      });
    } catch (err: any) {
      console.error('FitPlan Check-in recalibration error:', err);
      res.status(500).json({
        success: false,
        message: 'Dib-u-habaynta FitPlan way fashilantay. Fadlan mar kale isku day.'
      });
    }
  });

  // ========================
  // ADMIN AUTH & PANEL API
  // ========================
  app.get('/api/admin/auth-status', async (req, res) => {
    try {
      const token = extractBearerToken(req);
      res.json({
        configured: await isAdminPasscodeConfigured(),
        envControlled: isEnvAdminPasscodeSet(),
        authenticated: await isBearerTokenValid(token)
      });
    } catch (err) {
      console.error('Admin auth-status error:', err);
      res.status(500).json({ configured: false, envControlled: isEnvAdminPasscodeSet(), authenticated: false });
    }
  });

  // First-run admin setup when ADMIN_PASSCODE env var is unset & no hash exists yet
  app.post('/api/admin/setup', rateLimitMiddleware('admin-setup', 8, 15 * 60 * 1000), async (req, res) => {
    try {
      if (await isAdminPasscodeConfigured()) {
        return res.status(403).json({
          success: false,
          message: 'Furaha maamulka hore ayaa loo dejiyey. Fadlan ku gal Login.'
        });
      }
      const passcode = String(req.body?.passcode || '').trim();
      if (passcode.length < 6 || passcode.length > 128) {
        return res.status(400).json({
          success: false,
          message: 'Furaha sirta ah waa inuu ahaadaa ugu yaraan 6 xaraf/lambar.'
        });
      }
      const hashed = hashScryptPasscode(passcode);
      await setSetting('admin_passcode_hash', hashed);
      const token = await issueAdminSessionToken();
      res.json({ success: true, token });
    } catch (err) {
      console.error('Admin setup error:', err);
      res.status(500).json({ success: false, message: 'Dejinta furaha way fashilantay.' });
    }
  });

  app.post('/api/admin/login', rateLimitMiddleware('admin-login', 20, 15 * 60 * 1000), async (req, res) => {
    try {
      const clientIp = getClientIp(req);
      const lock = await checkAdminLockout(clientIp);
      if (lock.locked) {
        res.setHeader('Retry-After', String(lock.retrySec));
        return res.status(429).json({
          success: false,
          locked: true,
          message: `Isku dayo badan oo khaldan awgood waa la xiray muddo ${Math.ceil(lock.retrySec / 60)} daqiiqo.`
        });
      }

      if (!(await isAdminPasscodeConfigured())) {
        return res.status(400).json({
          success: false,
          needsSetup: true,
          message: 'Marka hore deji furaha maamulka.'
        });
      }
      const passcode = String(req.body?.passcode || '').trim();
      if (!passcode || !(await verifyAdminCredentials(passcode))) {
        await recordAdminFailure(clientIp);
        const afterLock = await checkAdminLockout(clientIp);
        if (afterLock.locked) {
          res.setHeader('Retry-After', String(afterLock.retrySec));
          return res.status(429).json({
            success: false,
            locked: true,
            message: 'Isku dayo badan oo khaldan. Fadlan sug 15 daqiiqo ka hor intaadan mar kale isku dayin.'
          });
        }
        return res.status(401).json({
          success: false,
          message: 'Furaha sirta ah waa khalad.'
        });
      }
      await clearAdminFailure(clientIp);
      const token = await issueAdminSessionToken();
      res.json({ success: true, token });
    } catch (err) {
      console.error('Admin login error:', err);
      res.status(500).json({ success: false, message: 'Galitaanka maamulka wuu fashilmay.' });
    }
  });

  app.post('/api/admin/logout', async (req, res) => {
    try {
      const token = extractBearerToken(req);
      if (token) {
        await db.run('DELETE FROM admin_sessions WHERE token_hash = ?', [sha256Hex(token)]);
      }
      res.json({ success: true });
    } catch {
      res.json({ success: true });
    }
  });

  app.get('/api/admin/overview', requireAdmin, async (req, res) => {
    try {
      const statusFilter = sanitizeText(req.query.status, 30);
      const methodFilter = sanitizeText(req.query.method, 20);
      const searchQ = sanitizeText(req.query.q, 80);

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (statusFilter && ['PENDING_VERIFICATION', 'APPROVED', 'REJECTED', 'REFUNDED', 'REVERSED'].includes(statusFilter)) {
        conditions.push('status = ?');
        params.push(statusFilter);
      }
      if (methodFilter && ['manual', 'evc_api'].includes(methodFilter)) {
        conditions.push('payment_method = ?');
        params.push(methodFilter);
      }
      if (searchQ) {
        conditions.push('(sender_phone LIKE ? OR customer_name LIKE ? OR customer_email LIKE ? OR reference_id LIKE ? OR external_tx_id LIKE ?)');
        const likeTerm = `%${searchQ}%`;
        params.push(likeTerm, likeTerm, likeTerm, likeTerm, likeTerm);
      }

      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const ordersRaw = await db.all<PaymentOrderRow>(
        `SELECT * FROM payment_orders ${whereClause} ORDER BY created_at DESC LIMIT 200`,
        params
      );

      const passRows = await db.all<{
        pass_code: string;
        order_reference_id: string;
        started_at: string;
        expires_at: string;
        total_days: number;
        recalibrations_used: number;
        max_recalibrations: number;
      }>('SELECT pass_code, order_reference_id, started_at, expires_at, total_days, recalibrations_used, max_recalibrations FROM plan_passes');

      const evcConfig = getEvcApiConfig();
      const schemaReadiness = await checkWaafiPaySchemaReadiness(db);
      const testMode = resolveWaafiPayTestMode(evcConfig.waafi, process.env);
      const testPhoneSecrets = new Set(collectWaafiPayTestPhoneRedactionValues(process.env));

      const passByRef = new Map(passRows.map((p) => [p.order_reference_id, p]));
      const orders = ordersRaw.map((o) => {
        const p = passByRef.get(o.reference_id);
        const rawSender = String(o.sender_phone || '');
        const normSender = normalizeSomaliEvcPhone(rawSender);
        const matchesTestPhone =
          rawSender === 'ADMIN_TEST_PHONE' ||
          testPhoneSecrets.has(rawSender) ||
          (normSender.valid && Boolean(testMode.allowedPhoneNormalized) && normSender.normalized === testMode.allowedPhoneNormalized);
        return {
          ...o,
          customer_email: o.customer_email || '',
          sender_phone: matchesTestPhone ? '[ADMIN_TEST_PHONE]' : o.sender_phone,
          pass_code: p?.pass_code || '',
          pass_started_at: p?.started_at || '',
          pass_expires_at: p?.expires_at || '',
          pass_total_days: p?.total_days || 0,
          pass_remaining_days: p ? computeRemainingDays(p.expires_at, p.total_days) : 0,
          pass_recalibrations_used: p?.recalibrations_used || 0,
          pass_max_recalibrations: p?.max_recalibrations || 0,
        };
      });

      const summaryRows = await db.all<{ status: string; payment_method: string; cnt: number; total_usd: number }>(
        `SELECT status, payment_method, COUNT(*) as cnt, COALESCE(SUM(amount_usd), 0) as total_usd
         FROM payment_orders
         GROUP BY status, payment_method`
      );

      let pendingCount = 0;
      let approvedCount = 0;
      let rejectedCount = 0;
      let refundedCount = 0;
      let reversedCount = 0;
      let totalRevenueUsd = 0;
      let manualRevenueUsd = 0;
      let evcApiRevenueUsd = 0;
      let refundedRevenueUsd = 0;

      for (const r of summaryRows) {
        const cnt = Number(r.cnt) || 0;
        const usd = Number(r.total_usd) || 0;
        if (r.status === 'PENDING_VERIFICATION') pendingCount += cnt;
        if (r.status === 'REJECTED') rejectedCount += cnt;
        if (r.status === 'REFUNDED') {
          refundedCount += cnt;
          refundedRevenueUsd += usd;
        }
        if (r.status === 'REVERSED') {
          reversedCount += cnt;
          refundedRevenueUsd += usd;
        }
        if (r.status === 'APPROVED') {
          approvedCount += cnt;
          totalRevenueUsd += usd;
          if (r.payment_method === 'manual') manualRevenueUsd += usd;
          if (r.payment_method === 'evc_api') evcApiRevenueUsd += usd;
        }
      }

      const netRevenueUsd = totalRevenueUsd;
      const visitorCountRow = await db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM visitor_sessions');
      const totalVisitors = Number(visitorCountRow?.cnt) || 0;

      res.json({
        success: true,
        stats: {
          pendingCount,
          approvedCount,
          rejectedCount,
          refundedCount,
          reversedCount,
          totalRevenueUsd,
          refundedRevenueUsd,
          netRevenueUsd,
          manualRevenueUsd,
          evcApiRevenueUsd,
          totalVisitors
        },
        settings: {
          receiverNumber: await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101')),
          edahabNumber: await getSetting('edahab_number', '0650000101'),
          edahabUssdTemplate: sanitizeUssdTemplate(await getSetting('edahab_ussd_template', DEFAULT_EDAHAB_USSD_TEMPLATE)),
          premierWalletNumber: await getSetting('premier_wallet_number', '0630000101'),
          premierWalletQrImage: await getSetting('premier_wallet_qr_image', ''),
          premierWalletQrPayload: await getSetting('premier_wallet_qr_payload', ''),
          premierWalletQrConfigured: Boolean(
            (await getSetting('premier_wallet_qr_image', '')).trim() ||
              (await getSetting('premier_wallet_qr_payload', '')).trim(),
          ),
          merchantName: await getSetting('manual_merchant_name', 'FitPlan Somalia'),
          supportPhone: await getSetting('support_phone', await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101'))),
          supportWhatsappNumber: sanitizeWhatsappNumber(await getSetting('support_whatsapp_number', '')),
          supportWhatsappConfigured: isWhatsappSupportConfigured(await getSetting('support_whatsapp_number', '')),
          supportHours: await getSetting('support_hours', 'Sabti – Khamiis · 08:00 AM – 09:00 PM'),
          evcApiConfigured: evcConfig.configured && schemaReadiness.ready && !testMode.active,
          waafipayEnv: evcConfig.env,
          waafipayConfigured: evcConfig.configured,
          waafipaySchemaReady: schemaReadiness.ready,
          waafipayTestOnly: testMode.active,
          waafipayTestReady: testMode.active && testMode.valid && evcConfig.configured && schemaReadiness.ready,
          envAdminControlled: isEnvAdminPasscodeSet()
        },
        orders
      });
    } catch (err) {
      console.error('Admin overview error:', err);
      res.status(500).json({ success: false, message: 'Soo dejinta xogta maamulka way fashilantay.' });
    }
  });

  app.get('/api/admin/analytics', requireAdmin, async (req, res) => {
    try {
      const filter = sanitizeText(req.query.filter, 30).toUpperCase() || 'ALL';
      const searchQ = sanitizeText(req.query.q, 80).toLowerCase();
      const defaultTotalSteps = QUESTIONNAIRE_FUNNEL_STEPS.length;
      const requestedLimit = Number(req.query.limit);
      const listLimit = Number.isFinite(requestedLimit)
        ? Math.max(50, Math.min(500, Math.floor(requestedLimit)))
        : 250;

      // 1. Exact summary totals across ALL visitor_sessions (no 1,000-row cap)
      const aggRow = await db.get<{
        total_visitors: number;
        completed_count: number;
        reached_payment_count: number;
        payment_submitted_count: number;
        paid_approved_count: number;
        pending_payment_count: number;
        rejected_payment_count: number;
        demo_viewers_count: number;
        mobile_visitors_count: number;
      }>(
        `SELECT
           COUNT(*) AS total_visitors,
           SUM(CASE WHEN vs.completed_questions = 1 OR vs.highest_step >= COALESCE(NULLIF(vs.total_steps, 0), ?) THEN 1 ELSE 0 END) AS completed_count,
           SUM(CASE WHEN vs.reached_payment = 1 OR vs.completed_questions = 1 OR vs.highest_step >= COALESCE(NULLIF(vs.total_steps, 0), ?) THEN 1 ELSE 0 END) AS reached_payment_count,
           SUM(CASE WHEN vs.payment_submitted = 1 OR po.status IS NOT NULL THEN 1 ELSE 0 END) AS payment_submitted_count,
           SUM(CASE WHEN po.status = 'APPROVED' THEN 1 ELSE 0 END) AS paid_approved_count,
           SUM(CASE WHEN po.status = 'PENDING_VERIFICATION' OR (po.status IS NULL AND vs.payment_submitted = 1) THEN 1 ELSE 0 END) AS pending_payment_count,
           SUM(CASE WHEN po.status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected_payment_count,
           SUM(CASE WHEN vs.demo_viewed = 1 THEN 1 ELSE 0 END) AS demo_viewers_count,
           SUM(CASE WHEN vs.device_type IN ('mobile', 'tablet') THEN 1 ELSE 0 END) AS mobile_visitors_count
         FROM visitor_sessions vs
         LEFT JOIN payment_orders po ON vs.order_reference_id <> '' AND vs.order_reference_id = po.reference_id`,
        [defaultTotalSteps, defaultTotalSteps],
      );

      const totalVisitors = Number(aggRow?.total_visitors) || 0;
      const completedQuestionsCount = Number(aggRow?.completed_count) || 0;
      const reachedPaymentCount = Number(aggRow?.reached_payment_count) || 0;
      const paymentSubmittedCount = Number(aggRow?.payment_submitted_count) || 0;
      const paidApprovedCount = Number(aggRow?.paid_approved_count) || 0;
      const pendingPaymentCount = Number(aggRow?.pending_payment_count) || 0;
      const rejectedPaymentCount = Number(aggRow?.rejected_payment_count) || 0;
      const demoViewersCount = Number(aggRow?.demo_viewers_count) || 0;
      const mobileVisitorsCount = Number(aggRow?.mobile_visitors_count) || 0;
      const desktopVisitorsCount = Math.max(0, totalVisitors - mobileVisitorsCount);

      // 2. Exact funnel distribution across ALL visitor_sessions via compact GROUP BY
      const stepBuckets = await db.all<{
        highest_step: number;
        total_steps: number;
        completed_questions: number;
        cnt: number;
      }>(
        `SELECT vs.highest_step, vs.total_steps, vs.completed_questions, COUNT(*) AS cnt
         FROM visitor_sessions vs
         GROUP BY vs.highest_step, vs.total_steps, vs.completed_questions`,
      );

      let highestStepSum = 0;
      const normalizedBuckets = stepBuckets.map((b) => {
        const totalSteps = Math.max(1, Number(b.total_steps) || defaultTotalSteps);
        const highestStep = Math.max(1, Math.min(totalSteps, Number(b.highest_step) || 1));
        const completed = Number(b.completed_questions) === 1 || highestStep >= totalSteps;
        const cnt = Number(b.cnt) || 0;
        highestStepSum += highestStep * cnt;
        return { highestStep, completed, cnt };
      });

      const funnelSteps = QUESTIONNAIRE_FUNNEL_STEPS.map((stepMeta) => {
        let reachedCount = 0;
        let stoppedHereCount = 0;
        for (const b of normalizedBuckets) {
          if (b.highestStep >= stepMeta.step) reachedCount += b.cnt;
          if (b.highestStep === stepMeta.step && !b.completed) stoppedHereCount += b.cnt;
        }
        const reachPct = totalVisitors > 0 ? Math.round((reachedCount / totalVisitors) * 100) : 0;
        return {
          step: stepMeta.step,
          label: stepMeta.label,
          reachedCount,
          stoppedHereCount,
          reachPct,
        };
      });

      // 3. Filter & search across ALL visitor_sessions in SQL, returning newest matching rows
      const whereParts: string[] = [];
      const whereParams: Array<string | number> = [];
      const completedExpr = `(vs.completed_questions = 1 OR vs.highest_step >= COALESCE(NULLIF(vs.total_steps, 0), ?))`;

      if (filter === 'COMPLETED') {
        whereParts.push(completedExpr);
        whereParams.push(defaultTotalSteps);
      } else if (filter === 'DROPPED') {
        whereParts.push(`NOT ${completedExpr}`);
        whereParams.push(defaultTotalSteps);
      } else if (filter === 'DEMO_VIEWED') {
        whereParts.push('vs.demo_viewed = 1');
      } else if (filter === 'PAID') {
        whereParts.push(`po.status = 'APPROVED'`);
      } else if (filter === 'SUBMITTED_UNPAID') {
        whereParts.push(`(vs.payment_submitted = 1 OR po.status IS NOT NULL) AND COALESCE(po.status, 'PENDING_VERIFICATION') <> 'APPROVED'`);
      }

      if (searchQ) {
        const likePattern = `%${searchQ}%`;
        whereParts.push(
          `(LOWER(COALESCE(po.customer_name, vs.customer_name, '')) LIKE ? OR LOWER(COALESCE(po.sender_phone, '')) LIKE ? OR LOWER(COALESCE(vs.order_reference_id, '')) LIKE ? OR LOWER(COALESCE(vs.last_step_label, '')) LIKE ? OR LOWER(COALESCE(vs.goal, '')) LIKE ?)`,
        );
        whereParams.push(likePattern, likePattern, likePattern, likePattern, likePattern);
      }

      const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

      interface VisitorJoinedRow {
        session_id: string;
        highest_step: number;
        current_step: number;
        total_steps: number;
        last_step_label: string;
        completed_questions: number;
        reached_payment: number;
        payment_submitted: number;
        order_reference_id: string;
        goal: string;
        plan_id: string;
        customer_name: string;
        device_type: string;
        referral_code: string;
        demo_viewed?: number;
        demo_viewed_at?: string;
        started_at: string;
        last_active_at: string;
        order_status: string | null;
        order_amount_usd: number | null;
        order_payment_method: string | null;
        order_sender_phone: string | null;
        order_customer_name: string | null;
        order_plan_id: string | null;
      }

      const filteredRows = await db.all<VisitorJoinedRow>(
        `SELECT
           vs.session_id,
           vs.highest_step,
           vs.current_step,
           vs.total_steps,
           vs.last_step_label,
           vs.completed_questions,
           vs.reached_payment,
           vs.payment_submitted,
           vs.order_reference_id,
           vs.goal,
           vs.plan_id,
           vs.customer_name,
           vs.device_type,
           vs.referral_code,
           vs.demo_viewed,
           vs.demo_viewed_at,
           vs.started_at,
           vs.last_active_at,
           po.status AS order_status,
           po.amount_usd AS order_amount_usd,
           po.payment_method AS order_payment_method,
           po.sender_phone AS order_sender_phone,
           po.customer_name AS order_customer_name,
           po.plan_id AS order_plan_id
         FROM visitor_sessions vs
         LEFT JOIN payment_orders po ON vs.order_reference_id <> '' AND vs.order_reference_id = po.reference_id
         ${whereSql}
         ORDER BY vs.last_active_at DESC
         LIMIT ?`,
        [...whereParams, listLimit],
      );

      const filteredVisitors = filteredRows.map((r) => {
        const totalSteps = Math.max(1, Number(r.total_steps) || defaultTotalSteps);
        const highestStep = Math.max(1, Math.min(totalSteps, Number(r.highest_step) || 1));
        const completed = Number(r.completed_questions) === 1 || highestStep >= totalSteps;
        const reachedPay = Number(r.reached_payment) === 1 || completed;
        const submittedPay = Number(r.payment_submitted) === 1 || Boolean(r.order_status);
        const demoViewed = Number(r.demo_viewed) === 1;
        const paymentStatus = r.order_status
          ? r.order_status
          : submittedPay
          ? 'PENDING_VERIFICATION'
          : 'NONE';

        return {
          session_id: r.session_id,
          highest_step: highestStep,
          current_step: Math.max(1, Math.min(totalSteps, Number(r.current_step) || highestStep)),
          total_steps: totalSteps,
          last_step_label:
            r.last_step_label ||
            QUESTIONNAIRE_FUNNEL_STEPS.find((s) => s.step === highestStep)?.label ||
            `Tallaabada ${highestStep}`,
          completed_questions: completed,
          reached_payment: reachedPay,
          payment_submitted: submittedPay,
          payment_status: paymentStatus,
          order_reference_id: r.order_reference_id || '',
          amount_usd: r.order_amount_usd ?? null,
          payment_method: r.order_payment_method || '',
          sender_phone: r.order_sender_phone || '',
          goal: r.goal || '',
          plan_id: r.order_plan_id || r.plan_id || '',
          customer_name: r.order_customer_name || r.customer_name || '',
          device_type: r.device_type || 'desktop',
          referral_code: r.referral_code || '',
          demo_viewed: demoViewed,
          demo_viewed_at: r.demo_viewed_at || '',
          started_at: r.started_at,
          last_active_at: r.last_active_at,
        };
      });

      res.json({
        success: true,
        summary: {
          totalVisitors,
          completedQuestionsCount,
          droppedOffCount: Math.max(0, totalVisitors - completedQuestionsCount),
          reachedPaymentCount,
          paymentSubmittedCount,
          paidApprovedCount,
          pendingPaymentCount,
          rejectedPaymentCount,
          mobileVisitorsCount,
          desktopVisitorsCount,
          demoViewersCount,
          completionRatePct: totalVisitors > 0 ? Math.round((completedQuestionsCount / totalVisitors) * 100) : 0,
          paidConversionPct: totalVisitors > 0 ? Math.round((paidApprovedCount / totalVisitors) * 100) : 0,
          avgHighestStep: totalVisitors > 0 ? Number((highestStepSum / totalVisitors).toFixed(1)) : 0,
        },
        funnelSteps,
        visitors: filteredVisitors,
      });
    } catch (err) {
      console.error('Admin analytics error:', err);
      res.status(500).json({ success: false, message: 'Soo dejinta tirakoobka booqdaha way fashilantay.' });
    }
  });

  // Promoter / Referral Link Analytics & CRUD
  app.get('/api/admin/referrals', requireAdmin, async (_req, res) => {
    try {
      interface PartnerRow {
        code: string;
        name: string;
        phone: string;
        commission_pct: number;
        notes: string;
        created_at: string;
        updated_at: string;
      }
      interface VisitAggRow {
        referral_code: string;
        visits_count: number;
        completed_count: number;
        submitted_count: number;
      }
      interface OrderAggRow {
        referral_code: string;
        status: string;
        cnt: number;
        total_usd: number;
      }

      const partners = await db.all<PartnerRow>('SELECT * FROM referral_partners ORDER BY created_at DESC');
      const visitAggs = await db.all<VisitAggRow>(
        `SELECT referral_code, COUNT(*) as visits_count,
                SUM(CASE WHEN completed_questions = 1 THEN 1 ELSE 0 END) as completed_count,
                SUM(CASE WHEN payment_submitted = 1 THEN 1 ELSE 0 END) as submitted_count
         FROM visitor_sessions
         WHERE referral_code <> ''
         GROUP BY referral_code`
      );
      const orderAggs = await db.all<OrderAggRow>(
        `SELECT referral_code, status, COUNT(*) as cnt, COALESCE(SUM(amount_usd), 0) as total_usd
         FROM payment_orders
         WHERE referral_code <> ''
         GROUP BY referral_code, status`
      );

      const visitMap = new Map<string, VisitAggRow>();
      for (const v of visitAggs) {
        if (v.referral_code) visitMap.set(v.referral_code.toLowerCase(), v);
      }

      const orderMap = new Map<string, { pendingCount: number; paidCount: number; revenueUsd: number }>();
      for (const o of orderAggs) {
        const key = (o.referral_code || '').toLowerCase();
        if (!key) continue;
        const cur = orderMap.get(key) || { pendingCount: 0, paidCount: 0, revenueUsd: 0 };
        if (o.status === 'APPROVED') {
          cur.paidCount += Number(o.cnt) || 0;
          cur.revenueUsd += Number(o.total_usd) || 0;
        } else if (o.status === 'PENDING_VERIFICATION') {
          cur.pendingCount += Number(o.cnt) || 0;
        }
        orderMap.set(key, cur);
      }

      const allCodes = new Set<string>();
      for (const p of partners) allCodes.add(p.code.toLowerCase());
      for (const k of visitMap.keys()) allCodes.add(k);
      for (const k of orderMap.keys()) allCodes.add(k);

      const partnerByCode = new Map(partners.map((p) => [p.code.toLowerCase(), p]));
      const items = Array.from(allCodes).map((code) => {
        const p = partnerByCode.get(code);
        const v = visitMap.get(code);
        const o = orderMap.get(code) || { pendingCount: 0, paidCount: 0, revenueUsd: 0 };
        const visitsCount = Number(v?.visits_count) || 0;
        const completedCount = Number(v?.completed_count) || 0;
        const commissionPct = p ? Math.max(0, Math.min(70, Number(p.commission_pct) || 0)) : 0;
        const commissionUsd = Number(((o.revenueUsd * commissionPct) / 100).toFixed(2));
        return {
          code,
          name: p?.name || `Code: ${code}`,
          phone: p?.phone || '',
          commissionPct,
          notes: p?.notes || '',
          registered: Boolean(p),
          visitsCount,
          completedQuestionsCount: completedCount,
          pendingOrdersCount: o.pendingCount,
          paidOrdersCount: o.paidCount,
          revenueUsd: o.revenueUsd,
          commissionUsd,
          createdAt: p?.created_at || '',
        };
      });

      items.sort((a, b) => b.revenueUsd - a.revenueUsd || b.visitsCount - a.visitsCount);

      const summary = items.reduce(
        (acc, it) => {
          acc.totalPartners += it.registered ? 1 : 0;
          acc.totalReferralVisits += it.visitsCount;
          acc.totalReferralPaid += it.paidOrdersCount;
          acc.totalReferralRevenueUsd += it.revenueUsd;
          return acc;
        },
        { totalPartners: 0, totalReferralVisits: 0, totalReferralPaid: 0, totalReferralRevenueUsd: 0 }
      );

      res.json({ success: true, summary, partners: items });
    } catch (err) {
      console.error('Admin referrals list error:', err);
      res.status(500).json({ success: false, message: 'Soo dejinta xogta xayeysiinta way fashilantay.' });
    }
  });

  app.post('/api/admin/referrals', requireAdmin, async (req, res) => {
    try {
      const code = sanitizeReferralCode(req.body?.code || req.body?.name);
      const name = sanitizeText(req.body?.name, 100);
      const phone = sanitizeText(req.body?.phone, 30);
      const notes = sanitizeText(req.body?.notes, 240);
      const commissionPct = Math.max(0, Math.min(70, Math.round(Number(req.body?.commissionPct) || 0)));

      if (!code || code.length < 2) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan geli koodh linki oo sax ah (ugu yaraan 2 xaraf/lambar, tusaale: axmed ama tiktok1).'
        });
      }
      if (!name || name.length < 2) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan geli magaca qofka ama barta xayeysiinta.'
        });
      }

      const now = new Date().toISOString();
      await db.upsertReferralPartner({
        code,
        name,
        phone,
        commission_pct: commissionPct,
        notes,
        created_at: now,
        updated_at: now,
      });

      res.json({ success: true, code });
    } catch (err) {
      console.error('Admin create referral error:', err);
      res.status(500).json({ success: false, message: 'Kaydinta linkiga xayeysiinta way fashilantay.' });
    }
  });

  app.delete('/api/admin/referrals/:code', requireAdmin, async (req, res) => {
    try {
      const code = sanitizeReferralCode(req.params.code);
      if (!code) {
        return res.status(400).json({ success: false, message: 'Koodhka ma saxna.' });
      }
      await db.run('DELETE FROM referral_partners WHERE code = ?', [code]);
      res.json({ success: true });
    } catch (err) {
      console.error('Admin delete referral error:', err);
      res.status(500).json({ success: false, message: 'Tirtiridda linkiga way fashilantay.' });
    }
  });

  app.post('/api/admin/orders/:referenceId/approve', requireAdmin, async (req, res) => {
    try {
      const ref = sanitizeText(req.params.referenceId, 80);
      const now = new Date().toISOString();
      let statusCode = 200;
      let responseBody: Record<string, unknown> = { success: true };
      let newPassCode = '';

      await db.transaction(async (tx) => {
        const existing = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
          'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
          [ref],
        );
        if (!existing) {
          statusCode = 404;
          responseBody = { success: false, message: 'Dalabka lama helin.' };
          return;
        }
        if (existing.status === 'REFUNDED' || existing.status === 'REVERSED') {
          statusCode = 409;
          responseBody = {
            success: false,
            message: 'Dalab lacag-celin ama dib-u-rogid lagu sameeyey dib looma fasaxi karo.',
          };
          return;
        }
        const tier = PLAN_TIERS_SERVER[existing.plan_id];
        if (!tier || Math.round(Number(existing.amount_usd) * 100) !== Math.round(tier.priceUsd * 100)) {
          statusCode = 409;
          responseBody = {
            success: false,
            message: 'Qiimaha dalabka ma waafaqsana qiimaha rasmiga ah ee xirmada; lama fasaxi karo.',
          };
          return;
        }

        await tx.run(
          `UPDATE payment_orders
           SET status = 'APPROVED', rejection_reason = '', verified_by = 'Admin', updated_at = ?
           WHERE reference_id = ?`,
          [now, ref],
        );
        const updated = await tx.get<PaymentOrderRow & { profile_snapshot?: string }>(
          'SELECT * FROM payment_orders WHERE reference_id = ?',
          [ref],
        );
        const passRow = updated
          ? await ensurePlanPassForOrder(updated, null, tx, { skipAccessToken: true })
          : null;
        newPassCode = passRow?.pass_code || '';
        responseBody = { success: true, order: updated, passCode: newPassCode };
      });

      if (newPassCode) {
        await ensurePassAccessToken(newPassCode);
      }
      return res.status(statusCode).json(responseBody);
    } catch (err) {
      console.error('Admin approve order error:', err);
      res.status(500).json({ success: false, message: 'Fasaxidda dalabka way fashilantay.' });
    }
  });

  app.post('/api/admin/orders/:referenceId/reject', requireAdmin, async (req, res) => {
    try {
      const ref = sanitizeText(req.params.referenceId, 80);
      const existing = await db.get<PaymentOrderRow>(
        'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
        [ref],
      );
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
      }
      if (existing.status === 'APPROVED') {
        return res.status(409).json({
          success: false,
          message: 'Dalab la fasaxay si toos ah looma diidi karo. Fadlan isticmaal Lacag-Celin / Dib-u-Rogid (Refund / Reversal).',
        });
      }
      if (existing.status === 'REFUNDED' || existing.status === 'REVERSED') {
        return res.status(409).json({
          success: false,
          message: 'Dalabkan mar hore ayaa lacag-celin ama dib-u-rogid lagu sameeyey.',
        });
      }
      const reason = sanitizeText(req.body?.reason, 220) || 'Lacagta lagama helin lambarkan.';
      const now = new Date().toISOString();
      await db.run(
        `UPDATE payment_orders
         SET status = 'REJECTED', rejection_reason = ?, verified_by = 'Admin', updated_at = ?
         WHERE reference_id = ?`,
        [reason, now, ref],
      );
      const updated = await db.get('SELECT * FROM payment_orders WHERE reference_id = ?', [ref]);
      res.json({ success: true, order: updated });
    } catch (err) {
      console.error('Admin reject order error:', err);
      res.status(500).json({ success: false, message: 'Diidmada dalabka way fashilantay.' });
    }
  });

  app.post('/api/admin/orders/:referenceId/pending', requireAdmin, async (req, res) => {
    try {
      const ref = sanitizeText(req.params.referenceId, 80);
      const existing = await db.get<PaymentOrderRow>(
        'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
        [ref],
      );
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
      }
      if (existing.status === 'APPROVED' || existing.status === 'REFUNDED' || existing.status === 'REVERSED') {
        return res.status(409).json({
          success: false,
          message: 'Dalab la fasaxay ama lacag-celin lagu sameeyey dib looguma celin karo Pending.',
        });
      }
      const now = new Date().toISOString();
      await db.run(
        `UPDATE payment_orders
         SET status = 'PENDING_VERIFICATION', rejection_reason = '', verified_by = '', updated_at = ?
         WHERE reference_id = ?`,
        [now, ref],
      );
      const updated = await db.get('SELECT * FROM payment_orders WHERE reference_id = ?', [ref]);
      res.json({ success: true, order: updated });
    } catch (err) {
      console.error('Admin pending order error:', err);
      res.status(500).json({ success: false, message: 'Cusboonaysiinta dalabka way fashilantay.' });
    }
  });

  // Admin single-order WaafiPay reconciliation
  app.post(
    '/api/admin/orders/:referenceId/reconcile',
    requireAdmin,
    rateLimitMiddleware('admin-reconcile', 30, 60 * 1000),
    async (req, res) => {
      try {
        const ref = sanitizeText(req.params.referenceId, 80);
        const result = await reconcileSingleEvcOrder(ref);
        return res.status(result.httpStatus).json(result.payload);
      } catch (err) {
        console.error('Admin reconcile order error:', err);
        return res.status(500).json({ success: false, message: 'Hubinta WaafiPay way fashilantay.' });
      }
    },
  );

  // Admin batch reconciliation for oldest pending EVC API orders (max 25 per run)
  app.post(
    '/api/admin/waafipay/reconcile-pending',
    requireAdmin,
    rateLimitMiddleware('admin-reconcile-batch', 10, 5 * 60 * 1000),
    async (_req, res) => {
      try {
        const pendingOrders = await db.all<{ reference_id: string }>(
          `SELECT reference_id
           FROM payment_orders
           WHERE payment_method = 'evc_api' AND status = 'PENDING_VERIFICATION'
           ORDER BY created_at ASC
           LIMIT 25`,
        );

        const results: Array<{
          referenceId: string;
          status: string;
          changed: boolean;
          message: string;
        }> = [];
        let approvedCount = 0;
        let rejectedCount = 0;
        let reversedCount = 0;
        let unchangedCount = 0;

        for (const row of pendingOrders) {
          const single = await reconcileSingleEvcOrder(row.reference_id);
          const status = String(single.payload.status || 'PENDING_VERIFICATION');
          const changed = Boolean(single.payload.changed);
          if (changed && status === 'APPROVED') approvedCount += 1;
          else if (changed && status === 'REJECTED') rejectedCount += 1;
          else if (changed && (status === 'REFUNDED' || status === 'REVERSED')) reversedCount += 1;
          else unchangedCount += 1;
          results.push({
            referenceId: row.reference_id,
            status,
            changed,
            message: String(single.payload.message || ''),
          });
        }

        return res.json({
          success: true,
          checkedCount: pendingOrders.length,
          approvedCount,
          rejectedCount,
          reversedCount,
          unchangedCount,
          results,
          message:
            pendingOrders.length === 0
              ? 'Ma jiraan dalabyo EVC API ah oo Pending ah.'
              : `${pendingOrders.length} dalab ayaa la hubiyey (${approvedCount} la fasaxay, ${rejectedCount} la diiday, ${reversedCount} la rogay, ${unchangedCount} weli Pending).`,
        });
      } catch (err) {
        console.error('Admin batch reconcile error:', err);
        return res.status(500).json({ success: false, message: 'Reconciliation-ka guud wuu fashilmay.' });
      }
    },
  );

  // Admin Refund / Reversal workflow (marks order REFUNDED/REVERSED & immediately revokes customer pass)
  app.post(
    '/api/admin/orders/:referenceId/refund',
    requireAdmin,
    rateLimitMiddleware('admin-refund', 20, 5 * 60 * 1000),
    async (req, res) => {
      try {
        const ref = sanitizeText(req.params.referenceId, 80);
        const modeRaw = sanitizeText(req.body?.mode, 20).toLowerCase();
        const mode: 'refund' | 'reversal' = modeRaw === 'reversal' ? 'reversal' : 'refund';
        const targetStatus: 'REFUNDED' | 'REVERSED' = mode === 'reversal' ? 'REVERSED' : 'REFUNDED';
        const reason = sanitizeText(req.body?.reason, 220);
        const executeGatewayReversal = req.body?.executeGatewayReversal === true;

        if (!reason || reason.length < 3) {
          return res.status(400).json({
            success: false,
            message: 'Fadlan qor sababta lacag-celinta ama dib-u-rogidda (ugu yaraan 3 xaraf).',
          });
        }

        const existing = await db.get<PaymentOrderRow>(
          'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
          [ref],
        );
        if (!existing) {
          return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
        }
        if (existing.status !== 'APPROVED') {
          return res.status(409).json({
            success: false,
            message: 'Lacag-celin / dib-u-rogid waxaa lagu samayn karaa dalab APPROVED ah oo keliya.',
          });
        }

        let gatewayReversed = false;
        let gatewayResponseCode = existing.gateway_response_code || null;
        let gatewayErrorCode = existing.gateway_error_code || null;

        if (executeGatewayReversal) {
          if (existing.payment_method !== 'evc_api' || !String(existing.external_tx_id || '').trim()) {
            return res.status(400).json({
              success: false,
              message: 'Dalabkan ma laha tixraac WaafiPay transactionId si toos loogu diro reversal.',
            });
          }
          const evcConfig = resolveWaafiPayConfig(process.env);
          if (!evcConfig.configured) {
            return res.status(503).json({
              success: false,
              message: 'WaafiPay API si buuxda uguma diyaarsana server-ka.',
            });
          }
          const revResult = await executeWaafiPayReversal({
            config: evcConfig,
            input: {
              transactionId: existing.external_tx_id,
              description: reason,
              referenceId: existing.reference_id,
            },
            fetchImpl: options?.waafiPayFetchImpl,
            envSource: process.env,
          });
          if (!revResult.ok) {
            return res.status(502).json({
              success: false,
              outcome: revResult.outcome,
              message: revResult.messageSo,
            });
          }
          if (!revResult.confirmed) {
            return res.status(502).json({
              success: false,
              confirmed: false,
              responseCode: revResult.responseCode,
              errorCode: revResult.errorCode,
              message: revResult.safeReasonSo,
            });
          }
          gatewayReversed = true;
          gatewayResponseCode = revResult.responseCode || '2001';
          gatewayErrorCode = revResult.errorCode || '0';
        }

        const now = new Date().toISOString();
        let revokedPassCode = '';

        await db.transaction(async (tx) => {
          const fresh = await tx.get<PaymentOrderRow>(
            'SELECT * FROM payment_orders WHERE reference_id = ? LIMIT 1',
            [ref],
          );
          if (!fresh || fresh.status !== 'APPROVED') return;

          await tx.run(
            `UPDATE payment_orders
             SET status = ?,
                 gateway_state = ?,
                 gateway_response_code = ?,
                 gateway_error_code = ?,
                 reconciled_at = ?,
                 rejection_reason = ?,
                 verified_by = 'Admin',
                 updated_at = ?
             WHERE reference_id = ?`,
            [
              targetStatus,
              targetStatus,
              gatewayResponseCode,
              gatewayErrorCode,
              now,
              reason,
              now,
              ref,
            ],
          );

          const existingPass = await tx.get<{ pass_code: string }>(
            'SELECT pass_code FROM plan_passes WHERE order_reference_id = ? LIMIT 1',
            [ref],
          );
          if (existingPass?.pass_code) {
            revokedPassCode = existingPass.pass_code;
          }
        });

        // Immediately disable the customer's pass QR token & all active sessions
        if (revokedPassCode) {
          await revokePassTokens(revokedPassCode);
        }

        const updated = await db.get('SELECT * FROM payment_orders WHERE reference_id = ?', [ref]);
        return res.json({
          success: true,
          status: targetStatus,
          gatewayReversed,
          passRevoked: Boolean(revokedPassCode),
          order: updated,
          message:
            targetStatus === 'REFUNDED'
              ? 'Dalabka waxaa loo diiwaangeliyey lacag-celin (REFUNDED), furaha buugguna waa la joojiyey.'
              : 'Dalabka waxaa loo diiwaangeliyey dib-u-rogid (REVERSED), furaha buugguna waa la joojiyey.',
        });
      } catch (err) {
        console.error('Admin refund order error:', err);
        return res.status(500).json({ success: false, message: 'Maareynta lacag-celinta way fashilantay.' });
      }
    },
  );

  app.delete('/api/admin/orders/:referenceId', requireAdmin, async (req, res) => {
    try {
      const ref = sanitizeText(req.params.referenceId, 80);
      const existing = await db.get<PaymentOrderRow>(
        'SELECT status FROM payment_orders WHERE reference_id = ? LIMIT 1',
        [ref],
      );
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
      }
      if (existing.status === 'APPROVED' || existing.status === 'REFUNDED' || existing.status === 'REVERSED') {
        return res.status(409).json({
          success: false,
          message: 'Dalab la fasaxay ama lacag-celin lagu sameeyey lama tirtiri karo (ilaalinta xisaab-celinta).',
        });
      }
      await db.run('DELETE FROM payment_orders WHERE reference_id = ?', [ref]);
      res.json({ success: true });
    } catch (err) {
      console.error('Admin delete order error:', err);
      res.status(500).json({ success: false, message: 'Tirtiridda dalabka way fashilantay.' });
    }
  });

  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
    try {
      const rawEvc = sanitizeText(req.body?.receiverNumber, 24);
      const rawEdahab = sanitizeText(req.body?.edahabNumber, 24);
      const rawEdahabUssd = req.body?.edahabUssdTemplate !== undefined
        ? String(req.body.edahabUssdTemplate).trim().slice(0, 64)
        : await getSetting('edahab_ussd_template', DEFAULT_EDAHAB_USSD_TEMPLATE);
      if (rawEdahabUssd && !/^[0-9*#+$A-Za-z{}_ -]+$/.test(rawEdahabUssd)) {
        return res.status(400).json({
          success: false,
          message: 'Qaabka USSD-ga eDahab wuxuu oggol yahay oo keliya tirooyin, *, #, $, {MERCHANT}, iyo {AMOUNT}.',
        });
      }
      const edahabUssdTemplate = sanitizeUssdTemplate(rawEdahabUssd);
      const rawPremier = sanitizeText(req.body?.premierWalletNumber, 24);
      const rawPremierQrPayload = req.body?.premierWalletQrPayload !== undefined
        ? sanitizeText(req.body.premierWalletQrPayload, 512)
        : await getSetting('premier_wallet_qr_payload', '');
      let premierQrImage = await getSetting('premier_wallet_qr_image', '');
      if (req.body?.premierWalletQrImage !== undefined) {
        const qrValidation = sanitizeQrImageValue(req.body.premierWalletQrImage);
        if (!qrValidation.ok) {
          return res.status(400).json({ success: false, message: qrValidation.message });
        }
        premierQrImage = qrValidation.value;
      }
      const merchantName = sanitizeText(req.body?.merchantName, 60);
      const rawSupportPhone = sanitizeText(req.body?.supportPhone, 28) || rawEvc;
      const rawWhatsappInput = req.body?.supportWhatsappNumber !== undefined
        ? String(req.body.supportWhatsappNumber).trim()
        : undefined;
      let nextWhatsapp = sanitizeWhatsappNumber(await getSetting('support_whatsapp_number', ''));
      if (rawWhatsappInput !== undefined) {
        if (rawWhatsappInput === '') {
          nextWhatsapp = '';
        } else {
          let digitsOnly = rawWhatsappInput.replace(/\D+/g, '');
          if (digitsOnly.startsWith('00')) digitsOnly = digitsOnly.slice(2);
          if (/^0(6[1235689]|77)\d{7}$/.test(digitsOnly)) {
            digitsOnly = `252${digitsOnly.slice(1)}`;
          } else if (/^07\d{9}$/.test(digitsOnly)) {
            digitsOnly = `44${digitsOnly.slice(1)}`;
          } else if (/^(61|62|63|65|66|68|69|77)\d{7}$/.test(digitsOnly)) {
            digitsOnly = `252${digitsOnly}`;
          }
          if (digitsOnly.length < 8 || digitsOnly.length > 15) {
            return res.status(400).json({
              success: false,
              message: 'Lambarka WhatsApp Support waa inuu lahaadaa 8 ilaa 15 god (ama bannee si loo demiyo).'
            });
          }
          nextWhatsapp = digitsOnly;
        }
      }
      const rawSupportHours = sanitizeText(req.body?.supportHours, 80) || 'Sabti – Khamiis · 08:00 AM – 09:00 PM';

      const cleanEvc = sanitizePhone(rawEvc);
      if (!cleanEvc || cleanEvc.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan geli lambarka EVC Plus oo sax ah (ugu yaraan 6 lambar).'
        });
      }
      if (!merchantName || merchantName.length < 2) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan geli magaca ganacsiga/qaataha.'
        });
      }

      await setSetting('evc_number', rawEvc);
      await setSetting('manual_evc_number', rawEvc);
      await setSetting('edahab_number', rawEdahab);
      await setSetting('edahab_ussd_template', edahabUssdTemplate);
      await setSetting('premier_wallet_number', rawPremier);
      await setSetting('premier_wallet_qr_image', premierQrImage);
      await setSetting('premier_wallet_qr_payload', rawPremierQrPayload);
      await setSetting('manual_merchant_name', merchantName);
      await setSetting('support_phone', rawSupportPhone);
      await setSetting('support_whatsapp_number', nextWhatsapp);
      await setSetting('support_hours', rawSupportHours);

      const resolvedQr = await resolvePremierQrDisplay(premierQrImage, rawPremierQrPayload);

      res.json({
        success: true,
        settings: {
          receiverNumber: rawEvc,
          edahabNumber: rawEdahab,
          edahabUssdTemplate,
          premierWalletNumber: rawPremier,
          premierWalletQrImage: premierQrImage,
          premierWalletQrPayload: rawPremierQrPayload,
          premierWalletQrPreview: resolvedQr.qrImage,
          premierWalletQrConfigured: resolvedQr.configured,
          merchantName,
          supportPhone: rawSupportPhone,
          supportWhatsappNumber: nextWhatsapp,
          supportWhatsappConfigured: isWhatsappSupportConfigured(nextWhatsapp),
          supportHours: rawSupportHours
        }
      });
    } catch (err) {
      console.error('Admin update settings error:', err);
      res.status(500).json({ success: false, message: 'Kaydinta dejinta way fashilantay.' });
    }
  });

  // ---------------------------------------------------------------------------
  // WORKOUT LOGS API (passToken / session authenticated)
  // ---------------------------------------------------------------------------
  app.post('/api/passes/workout-logs', rateLimitMiddleware('workout-log-write', 60, 5 * 60 * 1000), async (req, res) => {
    try {
      const passCode = sanitizeText(req.body?.passCode, 80).toUpperCase();
      if (!passCode) {
        return res.status(400).json({ success: false, message: 'Pass Code waa waajib.' });
      }
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [passCode]);
      if (!pass) {
        return res.status(404).json({ success: false, message: 'Pass Code lama helin.' });
      }
      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({ success: false, requiresToken: true, message: 'Pass Token waa waajib.' });
      }

      const dayNum = Number(req.body?.dayNum);
      if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 365) {
        return res.status(400).json({ success: false, message: 'Maalinta jimicsiga sax ma aha.' });
      }
      const exerciseName = sanitizeText(req.body?.exerciseName, 140);
      if (!exerciseName) {
        return res.status(400).json({ success: false, message: 'Magaca jimicsiga waa waajib.' });
      }
      const status = req.body?.status === 'skipped' ? 'skipped' : 'completed';
      const durationSec = Math.max(0, Math.min(14400, Math.round(Number(req.body?.durationSec) || 0)));
      const setsDone = Math.max(0, Math.min(30, Math.round(Number(req.body?.setsDone) || 0)));
      const rawWeight = req.body?.weightKg;
      const weightKg =
        rawWeight !== undefined && rawWeight !== null && rawWeight !== '' && Number.isFinite(Number(rawWeight)) && Number(rawWeight) >= 0 && Number(rawWeight) <= 500
          ? Number(rawWeight)
          : null;
      const difficulty = ['easy', 'moderate', 'hard'].includes(String(req.body?.difficulty || ''))
        ? String(req.body.difficulty)
        : 'moderate';
      const id = `wl_${crypto.randomBytes(8).toString('hex')}`;
      const now = new Date().toISOString();

      await db.insertWorkoutLog({
        id,
        pass_code: pass.pass_code,
        day_num: dayNum,
        session_name: sanitizeText(req.body?.sessionName, 120),
        exercise_name: exerciseName,
        status,
        duration_sec: durationSec,
        sets_done: setsDone,
        reps_done: sanitizeText(req.body?.repsDone, 60),
        weight_kg: weightKg,
        difficulty,
        notes: sanitizeText(req.body?.notes, 280),
        created_at: now,
      });

      res.json({ success: true, id, createdAt: now });
    } catch (err) {
      console.error('Workout log save error:', err);
      res.status(500).json({ success: false, message: 'Kaydinta diiwaanka jimicsiga way fashilantay.' });
    }
  });

  app.get('/api/passes/workout-logs/:passCode', rateLimitMiddleware('workout-log-read', 40, 5 * 60 * 1000), async (req, res) => {
    try {
      const passCode = sanitizeText(req.params.passCode, 80).toUpperCase();
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [passCode]);
      if (!pass) return res.status(404).json({ success: false, message: 'Pass Code lama helin.' });
      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({ success: false, requiresToken: true, message: 'Pass Token waa waajib.' });
      }
      const rows = await db.all<Record<string, unknown>>(
        'SELECT id, day_num, session_name, exercise_name, status, duration_sec, sets_done, reps_done, weight_kg, difficulty, notes, created_at FROM workout_logs WHERE pass_code = ? ORDER BY created_at DESC LIMIT 60',
        [pass.pass_code],
      );
      res.json({ success: true, logs: rows });
    } catch (err) {
      console.error('Workout log list error:', err);
      res.status(500).json({ success: false, message: 'Soo dejinta diiwaanka jimicsiga way fashilantay.' });
    }
  });

  // ---------------------------------------------------------------------------
  // QR CHECK-IN APPROVAL FLOW B (DRAFT -> REGENERATE MAX 3 -> APPROVE ONCE)
  // NEVER increments recalibrations_used until explicit customer approval!
  // ---------------------------------------------------------------------------
  const ALLOWED_REGEN_REASONS = new Set([
    'unsuitable_food',
    'workout_too_hard',
    'bad_schedule',
    'portion_size',
    'food_unavailable',
    'other',
  ]);

  function buildDeterministicDraftCandidate(params: {
    metrics: ReturnType<typeof calculateAdultMetrics>;
    remainingDays: number;
    adherenceLevel: string;
    mainStruggle: string;
    energySleep: string;
    barriers: string[];
    femaleStatus: string;
    regenReason?: string;
    regenNotes?: string;
    regenNumber?: number;
  }) {
    const { metrics, remainingDays, adherenceLevel, mainStruggle, energySleep, barriers, femaleStatus, regenReason, regenNotes, regenNumber } = params;
    const safeWorkout = getSafeReplacementExercise(barriers, femaleStatus);
    const mealAdjustments = [
      `Qorshaha cusub wuxuu ku salaysan yahay qiyaas maalinle ah oo ~${metrics.targetCalories} kcal ah (${metrics.proteinGrams}g protein, ${metrics.carbGrams}g carbs, ${metrics.fatGrams}g fat).`,
      'Saliidda cuntada si gooni ah u cabbir (1 qaaddo yar ≈ 4.5g / ~40 kcal).',
    ];
    if (regenReason === 'food_unavailable' || regenReason === 'unsuitable_food') {
      mealAdjustments.push('Cuntooyinka la doorbidayo waxaa lagu beddelay kuwo Soomaali ah oo suuqa si fudud looga helo (fuul, digir cad, qamadi jajaban, bariis & digaag duban).');
    } else if (regenReason === 'portion_size') {
      mealAdjustments.push('Qiyaasta saxanka waxaa loo qaybiyey 3–4 waqti oo yaryar oo dherag waara bixiya.');
    }
    const workoutAdjustments = [
      `Ku soco jimicsi ammaan ah: ${safeWorkout}.`,
      regenReason === 'workout_too_hard'
        ? 'Culayska iyo tirada sets-ka waa la fududeeyay si aad u joogtayso adigoon daalin.'
        : regenReason === 'bad_schedule'
          ? 'Waqtiga tababarka waxaa loo koobay 15–25 daqiiqo maalintii.'
          : 'Ilaali 5 daqiiqo warm-up iyo 5 daqiiqo cool-down tababar kasta.',
    ];
    if (regenNotes) {
      workoutAdjustments.push(`Fiiro gaar ah (sababta dib-u-habaynta #${regenNumber || 1}): ${regenNotes}`);
    }
    const rawCandidate = {
      headlineSomali: `Qorshe Cusub (Draft #${regenNumber || 0}) — ${remainingDays} Maalmood ee Haray`,
      diagnosisSomali: `Xogtaada cusub (${adherenceLevel}, caqabadda: ${mainStruggle}, hurdada: ${energySleep}) waxaa lagu sameeyay qiyaas cusub oo ilaalinaysa ammaanka iyo joogtaynta.`,
      nextChunkTitle: `${remainingDays} Maalmood oo Joogto ah`,
      actionSteps: [
        `Joogtee ${metrics.waterLiters}L biyo maalintii.`,
        'Haddii xanuun cusub ama dawakhaad dareento, jooji jimicsiga oo la tasho dhakhtar.',
      ],
      mealAdjustments,
      workoutAdjustments,
      coachMessageSomali: 'Markaad dib u eegto qorshahan cusub, riix "Oggolow Qorshaha Cusub" si uu u beddelo kii hore.',
    };
    const normalized = validateAndNormalizeRecalibration(rawCandidate, metrics, remainingDays, barriers, femaleStatus);
    return {
      diagnosisTitle: normalized.headlineSomali,
      diagnosisSummary: normalized.diagnosisSomali,
      rootCauses: [
        `Heerka raacidda: ${adherenceLevel}`,
        `Caqabadda ugu weyn: ${mainStruggle}`,
        `Hurdada & tamarta: ${energySleep}`,
        ...(regenReason ? [`Sababta codsiga dib-u-samaynta: ${regenReason}`] : []),
      ],
      updatedMetrics: {
        targetCalories: normalized.updatedDailyCalories,
        burnGoal: normalized.updatedBurnGoal,
        proteinGrams: normalized.updatedProteinGrams,
        carbGrams: normalized.updatedCarbGrams,
        fatGrams: normalized.updatedFatGrams,
        fiberGrams: metrics.fiberGrams,
        waterLiters: `${normalized.updatedWaterLiters} L`,
      },
      mealAdjustments: normalized.mealAdjustments,
      workoutAdjustments: normalized.workoutAdjustments,
      supplementAdvice: 'Cunto dabiici ah & biyo ayaa mudnaan leh. La tasho dhakhtar ka hor supplements.',
      remainingSchedulePhases: [
        {
          phaseLabel: `Qorshaha ${Math.max(1, remainingDays)}-da Maalmood ee Haray`,
          dayRange: `1–${Math.max(1, remainingDays)} maalin`,
          focusGoal: normalized.nextChunkTitle,
          sampleMorning: 'Canjeero qamadi dhan (bilaa saliid birta) + ukun karsan ama fuul & rooti.',
          sampleLunch: 'Baradho karsan & digaag duban ama qamadi jajaban (bulgur) & hilib geel.',
          sampleDinner: 'Digir karsan & khudaar ama kalluun duban.',
          workoutRoutine: normalized.workoutAdjustments.join(' • '),
        },
      ],
      clinicalWarnings: normalized.clinicalWarnings,
    };
  }

  app.post('/api/checkin/:code/draft', rateLimitMiddleware('checkin-draft', 15, 5 * 60 * 1000), async (req, res) => {
    try {
      const rawCode = sanitizeText(req.params.code, 80).toUpperCase();
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [rawCode]);
      if (!pass) return res.status(404).json({ success: false, message: 'Koodhkan Check-in lama helin.' });
      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({ success: false, requiresToken: true, message: 'Pass Token waa waajib.' });
      }
      const remainingDays = computeRemainingDays(pass.expires_at, pass.total_days);
      if (remainingDays <= 0) {
        return res.status(403).json({ success: false, expired: true, message: 'Muddadii xirmadaada way dhammaatay.' });
      }
      const currentWeightKg = Number(req.body?.currentWeightKg);
      if (!Number.isFinite(currentWeightKg) || currentWeightKg < 35 || currentWeightKg > 250) {
        return res.status(400).json({ success: false, message: 'Fadlan geli miisaankaaga hadda oo sax ah (35–250 kg).' });
      }

      const answers = {
        currentWeightKg,
        adherenceLevel: sanitizeText(req.body?.adherenceLevel, 40) || 'medium',
        mainStruggle: sanitizeText(req.body?.mainStruggle, 60) || 'weight_stalled',
        energySleep: sanitizeText(req.body?.energySleep, 40) || 'moderate',
        waterIntake: sanitizeText(req.body?.waterIntake, 40) || '',
        mealAvailability: sanitizeText(req.body?.mealAvailability, 160) || '',
        newInjuriesOrPain: Array.isArray(req.body?.newInjuriesOrPain) ? req.body.newInjuriesOrPain.map((x: unknown) => sanitizeText(x, 100)).filter(Boolean) : [],
        newMedicalChanges: Array.isArray(req.body?.newMedicalChanges) ? req.body.newMedicalChanges.map((x: unknown) => sanitizeText(x, 100)).filter(Boolean) : [],
        pregnantConcern: Boolean(req.body?.pregnantConcern),
        severeSymptoms: Boolean(req.body?.severeSymptoms),
        notes: sanitizeText(req.body?.notes, 400),
      };

      const safetyGate = evaluateHealthSafetyGate({
        medicalConditions: answers.newMedicalChanges,
        newInjuriesOrPain: answers.newInjuriesOrPain,
        pregnantConcern: answers.pregnantConcern,
        severeSymptoms: answers.severeSymptoms,
        medicationsSummary: answers.notes,
      });

      const now = new Date().toISOString();
      const draftId = `drf_${crypto.randomBytes(8).toString('hex')}`;

      // Supersede previous unapproved drafts for this pass
      await db.run(
        `UPDATE recalibration_drafts SET status = 'SUPERSEDED', updated_at = ? WHERE pass_code = ? AND status IN ('DRAFT', 'NEEDS_REVIEW')`,
        [now, pass.pass_code],
      );

      if (safetyGate.stopAutomaticGeneration) {
        await db.upsertRecalibrationDraft({
          id: draftId,
          pass_code: pass.pass_code,
          status: 'NEEDS_REVIEW',
          remaining_days: remainingDays,
          answers_json: JSON.stringify(answers),
          safety_flags_json: JSON.stringify(safetyGate),
          candidate_plan_json: 'null',
          regen_count: 0,
          max_regens: 3,
          regen_feedback_json: '[]',
          created_at: now,
          updated_at: now,
        });
        const supportWhatsappNumber = sanitizeWhatsappNumber(await getSetting('support_whatsapp_number', ''));
        return res.json({
          success: true,
          needsReview: true,
          draft: {
            id: draftId,
            status: 'NEEDS_REVIEW',
            remainingDays,
            answers,
            safetyFlags: safetyGate,
            candidatePlan: null,
            regenCount: 0,
            maxRegens: 3,
            regensRemaining: 3,
            regenFeedback: [],
            createdAt: now,
            updatedAt: now,
          },
          supportWhatsappConfigured: isWhatsappSupportConfigured(supportWhatsappNumber),
          pass: await buildPassPayload(req, pass, true),
        });
      }

      let baselineProfile: Record<string, any> = {};
      try { baselineProfile = JSON.parse(pass.profile_json || '{}'); } catch { baselineProfile = {}; }
      const dobCheck = validateProfileAdultEligibility(baselineProfile, { allowLegacyBirthYear: true });
      if (!dobCheck.valid) {
        return res.status(400).json({ success: false, adultOnlyError: true, message: dobCheck.reason });
      }
      const barriers: string[] = Array.isArray(baselineProfile.barriers) ? baselineProfile.barriers.map(String) : [];
      const femaleStatus = String(baselineProfile.femaleStatus || 'none');

      let metrics;
      try {
        metrics = calculateAdultMetrics({
          dob: baselineProfile.dob,
          dobDay: baselineProfile.dobDay,
          dobMonth: baselineProfile.dobMonth,
          dobYear: baselineProfile.dobYear,
          birthYear: baselineProfile.birthYear,
          allowLegacyBirthYear: true,
          gender: baselineProfile.gender,
          weightKg: currentWeightKg,
          heightCm: baselineProfile.height ?? baselineProfile.heightCm,
          activityLevel: baselineProfile.activityLevel ?? baselineProfile.activity,
          goal: baselineProfile.goal,
          femaleStatus,
          barriers,
        });
      } catch (calcErr: any) {
        return res.status(400).json({
          success: false,
          message: calcErr?.message || 'Xogta profile-kaagu ma dhammaystirna si xisaab sax ah loo sameeyo.',
        });
      }

      const candidatePlan = buildDeterministicDraftCandidate({
        metrics,
        remainingDays,
        adherenceLevel: answers.adherenceLevel,
        mainStruggle: answers.mainStruggle,
        energySleep: answers.energySleep,
        barriers,
        femaleStatus,
        regenNumber: 0,
      });

      await db.upsertRecalibrationDraft({
        id: draftId,
        pass_code: pass.pass_code,
        status: 'DRAFT',
        remaining_days: remainingDays,
        answers_json: JSON.stringify(answers),
        safety_flags_json: JSON.stringify(safetyGate),
        candidate_plan_json: JSON.stringify(candidatePlan),
        regen_count: 0,
        max_regens: 3,
        regen_feedback_json: '[]',
        created_at: now,
        updated_at: now,
      });

      res.json({
        success: true,
        needsReview: false,
        draft: {
          id: draftId,
          status: 'DRAFT',
          remainingDays,
          answers,
          safetyFlags: safetyGate,
          candidatePlan,
          regenCount: 0,
          maxRegens: 3,
          regensRemaining: 3,
          regenFeedback: [],
          createdAt: now,
          updatedAt: now,
        },
        pass: await buildPassPayload(req, pass, true),
      });
    } catch (err) {
      console.error('Check-in draft error:', err);
      res.status(500).json({ success: false, message: 'Samaynta qorshaha kumeel-gaarka ah (draft) way fashilantay.' });
    }
  });

  app.post('/api/checkin/:code/draft/regenerate', rateLimitMiddleware('checkin-draft-regen', 20, 5 * 60 * 1000), async (req, res) => {
    try {
      const rawCode = sanitizeText(req.params.code, 80).toUpperCase();
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [rawCode]);
      if (!pass) return res.status(404).json({ success: false, message: 'Koodhkan Check-in lama helin.' });
      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({ success: false, requiresToken: true, message: 'Pass Token waa waajib.' });
      }
      const remainingDays = computeRemainingDays(pass.expires_at, pass.total_days);
      if (remainingDays <= 0) {
        return res.status(403).json({ success: false, expired: true, message: 'Muddadii xirmadaada way dhammaatay.' });
      }

      const reason = sanitizeText(req.body?.reason, 40);
      const notes = sanitizeText(req.body?.notes, 280);
      if (!ALLOWED_REGEN_REASONS.has(reason)) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan dooro sababta aad u rabto in qorshaha dib loo sameeyo.',
        });
      }

      const draft = await db.get<{
        id: string;
        status: string;
        remaining_days: number;
        answers_json: string;
        safety_flags_json: string;
        candidate_plan_json: string;
        regen_count: number;
        max_regens: number;
        regen_feedback_json: string;
        created_at: string;
      }>(
        `SELECT * FROM recalibration_drafts WHERE pass_code = ? AND status = 'DRAFT' ORDER BY updated_at DESC LIMIT 1`,
        [pass.pass_code],
      );
      if (!draft) {
        return res.status(404).json({ success: false, message: 'Ma jiro draft firfircoon oo dib loo samayn karo.' });
      }

      const maxRegens = Number(draft.max_regens) || 3;
      const currentCount = Number(draft.regen_count) || 0;
      if (currentCount >= maxRegens) {
        return res.status(429).json({
          success: false,
          supportRequired: true,
          message: `Waxaad dhammaysatay ${maxRegens} jeer oo dib-u-samayn draft ah. Fadlan la xiriir Adeegga Macaamiisha.`,
        });
      }

      let answers: Record<string, any> = {};
      let safetyFlags = {};
      let feedbackArr: unknown[] = [];
      try { answers = JSON.parse(draft.answers_json || '{}'); } catch { answers = {}; }
      try { safetyFlags = JSON.parse(draft.safety_flags_json || '{}'); } catch { safetyFlags = {}; }
      try { feedbackArr = JSON.parse(draft.regen_feedback_json || '[]'); } catch { feedbackArr = []; }

      let baselineProfile: Record<string, any> = {};
      try { baselineProfile = JSON.parse(pass.profile_json || '{}'); } catch { baselineProfile = {}; }
      const barriers: string[] = Array.isArray(baselineProfile.barriers) ? baselineProfile.barriers.map(String) : [];
      const femaleStatus = String(baselineProfile.femaleStatus || 'none');

      const metrics = calculateAdultMetrics({
        dob: baselineProfile.dob,
        dobDay: baselineProfile.dobDay,
        dobMonth: baselineProfile.dobMonth,
        dobYear: baselineProfile.dobYear,
        birthYear: baselineProfile.birthYear,
        allowLegacyBirthYear: true,
        gender: baselineProfile.gender,
        weightKg: Number(answers.currentWeightKg),
        heightCm: baselineProfile.height ?? baselineProfile.heightCm,
        activityLevel: baselineProfile.activityLevel ?? baselineProfile.activity,
        goal: baselineProfile.goal,
        femaleStatus,
        barriers,
      });

      const nextCount = currentCount + 1;
      const now = new Date().toISOString();
      const nextFeedback = [...feedbackArr, { reason, notes, at: now, regenNumber: nextCount }];
      const nextCandidate = buildDeterministicDraftCandidate({
        metrics,
        remainingDays,
        adherenceLevel: String(answers.adherenceLevel || 'medium'),
        mainStruggle: String(answers.mainStruggle || 'weight_stalled'),
        energySleep: String(answers.energySleep || 'moderate'),
        barriers,
        femaleStatus,
        regenReason: reason,
        regenNotes: notes,
        regenNumber: nextCount,
      });

      await db.run(
        `UPDATE recalibration_drafts SET candidate_plan_json = ?, regen_count = ?, regen_feedback_json = ?, updated_at = ? WHERE id = ?`,
        [JSON.stringify(nextCandidate), nextCount, JSON.stringify(nextFeedback), now, draft.id],
      );

      res.json({
        success: true,
        supportRequired: nextCount >= maxRegens,
        draft: {
          id: draft.id,
          status: 'DRAFT',
          remainingDays,
          answers,
          safetyFlags,
          candidatePlan: nextCandidate,
          regenCount: nextCount,
          maxRegens,
          regensRemaining: Math.max(0, maxRegens - nextCount),
          regenFeedback: nextFeedback,
          createdAt: draft.created_at,
          updatedAt: now,
        },
        pass: await buildPassPayload(req, pass, true),
      });
    } catch (err) {
      console.error('Draft regenerate error:', err);
      res.status(500).json({ success: false, message: 'Dib-u-samaynta qorshaha way fashilantay.' });
    }
  });

  app.post('/api/checkin/:code/draft/approve', rateLimitMiddleware('checkin-draft-approve', 10, 5 * 60 * 1000), async (req, res) => {
    try {
      const rawCode = sanitizeText(req.params.code, 80).toUpperCase();
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [rawCode]);
      if (!pass) return res.status(404).json({ success: false, message: 'Koodhkan Check-in lama helin.' });
      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({ success: false, requiresToken: true, message: 'Pass Token waa waajib.' });
      }
      const remainingDays = computeRemainingDays(pass.expires_at, pass.total_days);
      if (remainingDays <= 0) {
        return res.status(403).json({ success: false, expired: true, message: 'Muddadii xirmadaada way dhammaatay.' });
      }

      const txResult = await db.transaction(async (tx) => {
        const lockedPass = await tx.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [pass.pass_code]);
        if (!lockedPass) return { errorStatus: 404, errorMessage: 'Pass lama helin.' };
        const maxRecal = Number(lockedPass.max_recalibrations) || 6;
        const usedRecal = Number(lockedPass.recalibrations_used) || 0;
        if (usedRecal >= maxRecal) {
          return {
            errorStatus: 429,
            errorMessage: `Waxaad dhammaysatay dhammaan ${maxRecal} fursadood ee dib-u-habaynta.`,
            limitReached: true,
          };
        }

        const draft = await tx.get<{
          id: string;
          status: string;
          remaining_days: number;
          answers_json: string;
          candidate_plan_json: string;
        }>(
          `SELECT * FROM recalibration_drafts WHERE pass_code = ? AND status = 'DRAFT' ORDER BY updated_at DESC LIMIT 1`,
          [pass.pass_code],
        );
        if (!draft) {
          return { errorStatus: 404, errorMessage: 'Ma jiro draft diyaar u ah oggolaansho.' };
        }

        const now = new Date().toISOString();
        const prevMaxVer = await tx.get<{ maxv: number }>(
          'SELECT COALESCE(MAX(version_num), 0) AS maxv FROM plan_versions WHERE pass_code = ?',
          [pass.pass_code],
        );
        const nextVersionNum = (Number(prevMaxVer?.maxv) || 0) + 1;

        // Archive previous ACTIVE version(s)
        await tx.run(
          `UPDATE plan_versions SET status = 'ARCHIVED' WHERE pass_code = ? AND status = 'ACTIVE'`,
          [pass.pass_code],
        );

        const newVersionId = `pv_${crypto.randomBytes(8).toString('hex')}`;
        await db.upsertPlanVersion(
          {
            id: newVersionId,
            pass_code: pass.pass_code,
            version_num: nextVersionNum,
            status: 'ACTIVE',
            source: 'qr_checkin_approved',
            remaining_days: remainingDays,
            plan_json: draft.candidate_plan_json,
            approved_at: now,
            created_at: now,
          },
          tx,
        );

        let answers: Record<string, any> = {};
        try { answers = JSON.parse(draft.answers_json || '{}'); } catch { answers = {}; }
        const recalId = `rc_${crypto.randomBytes(8).toString('hex')}`;
        await db.upsertRecalibration(
          {
            id: recalId,
            pass_code: pass.pass_code,
            remaining_days: remainingDays,
            current_weight_kg: Number(answers.currentWeightKg) || 0,
            adherence_level: String(answers.adherenceLevel || 'medium'),
            main_struggle: String(answers.mainStruggle || ''),
            energy_sleep: String(answers.energySleep || ''),
            notes: String(answers.notes || ''),
            ai_diagnosis_json: draft.candidate_plan_json,
            created_at: now,
          },
          tx,
        );

        await tx.run(
          `UPDATE recalibration_drafts SET status = 'APPROVED', updated_at = ? WHERE id = ?`,
          [now, draft.id],
        );

        // Preserve expires_at unchanged; increment recalibrations_used by EXACTLY 1
        await tx.run(
          `UPDATE plan_passes SET recalibrations_used = recalibrations_used + 1, last_recalibrated_at = ? WHERE pass_code = ?`,
          [now, pass.pass_code],
        );

        const updatedPass = await tx.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [pass.pass_code]);
        let parsedPlan = null;
        try { parsedPlan = JSON.parse(draft.candidate_plan_json || 'null'); } catch { parsedPlan = null; }
        return {
          updatedPass,
          activePlan: {
            id: newVersionId,
            versionNum: nextVersionNum,
            status: 'ACTIVE',
            source: 'qr_checkin_approved',
            remainingDays,
            diagnosis: parsedPlan,
            approvedAt: now,
            createdAt: now,
          },
        };
      });

      if ('errorStatus' in txResult && txResult.errorStatus) {
        return res.status(txResult.errorStatus).json({
          success: false,
          limitReached: Boolean((txResult as any).limitReached),
          message: txResult.errorMessage,
        });
      }

      const passPayload = txResult.updatedPass ? await buildPassPayload(req, txResult.updatedPass, true) : null;
      res.json({
        success: true,
        pass: passPayload,
        activePlan: txResult.activePlan,
      });
    } catch (err) {
      console.error('Draft approve error:', err);
      res.status(500).json({ success: false, message: 'Oggolaanshaha qorshaha cusub way fashilantay.' });
    }
  });

  app.post('/api/checkin/:code/support-request', rateLimitMiddleware('checkin-support', 10, 10 * 60 * 1000), async (req, res) => {
    try {
      const rawCode = sanitizeText(req.params.code, 80).toUpperCase();
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [rawCode]);
      if (!pass) return res.status(404).json({ success: false, message: 'Koodhkan Check-in lama helin.' });
      const passToken = extractPassTokenFromRequest(req);
      const tokenCheck = await verifyPassAccessToken(pass.pass_code, passToken);
      if (!tokenCheck.valid) {
        return res.status(401).json({ success: false, requiresToken: true, message: 'Pass Token waa waajib.' });
      }

      const remainingDays = computeRemainingDays(pass.expires_at, pass.total_days);
      const reason = sanitizeText(req.body?.reason, 220) || 'Codsi taageero dib-u-habaynta qorshaha';
      const launchWhatsapp = Boolean(req.body?.launchWhatsapp);
      const configuredWhatsapp = sanitizeWhatsappNumber(await getSetting('support_whatsapp_number', ''));
      const whatsappConfigured = isWhatsappSupportConfigured(configuredWhatsapp);
      const safeWhatsappUrl =
        launchWhatsapp && whatsappConfigured
          ? buildSafeWhatsAppSupportUrl(configuredWhatsapp, {
              customerName: pass.customer_name,
              safeReferenceId: pass.order_reference_id || pass.pass_code,
              reason,
              remainingDays,
            })
          : null;

      const now = new Date().toISOString();
      const id = `sr_${crypto.randomBytes(8).toString('hex')}`;
      await db.upsertServiceRequest({
        id,
        customer_name: pass.customer_name || 'Macmiil',
        pass_code: pass.pass_code,
        order_reference_id: pass.order_reference_id || '',
        reason,
        remaining_days: remainingDays,
        status: 'NEW',
        source: sanitizeText(req.body?.source, 40) || 'qr_checkin',
        whatsapp_launched_at: safeWhatsappUrl ? now : '',
        internal_notes: '',
        resolution_notes: '',
        assigned_admin: '',
        resolved_at: '',
        created_at: now,
        updated_at: now,
      });

      res.json({
        success: true,
        requestId: id,
        status: 'NEW',
        whatsappConfigured,
        whatsappUrl: safeWhatsappUrl,
      });
    } catch (err) {
      console.error('Support request error:', err);
      res.status(500).json({ success: false, message: 'Gudbinta codsiga adeegga macaamiisha way fashilantay.' });
    }
  });

  // ---------------------------------------------------------------------------
  // ADMIN CUSTOMER 360 & SERVICE REQUESTS (Admin-only, ZERO QR/pass tokens exposed!)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/customers/:key/360', requireAdmin, async (req, res) => {
    try {
      const rawKey = sanitizeText(req.params.key, 120);
      if (!rawKey) return res.status(400).json({ success: false, message: 'Furaha macmiilka waa maqan yahay.' });

      const cleanUpper = rawKey.toUpperCase();
      const cleanPhone = sanitizePhone(rawKey);

      const pass = await db.get<PlanPassRow>(
        'SELECT * FROM plan_passes WHERE pass_code = ? OR order_reference_id = ?',
        [cleanUpper, cleanUpper],
      );

      const orders = await db.all<PaymentOrderRow>(
        pass?.order_reference_id
          ? 'SELECT id, reference_id, plan_id, amount_usd, payment_method, customer_name, customer_email, sender_phone, goal, status, rejection_reason, verified_by, referral_code, created_at, updated_at FROM payment_orders WHERE reference_id = ? OR (sender_phone = ? AND sender_phone <> \'\') ORDER BY created_at DESC LIMIT 20'
          : 'SELECT id, reference_id, plan_id, amount_usd, payment_method, customer_name, customer_email, sender_phone, goal, status, rejection_reason, verified_by, referral_code, created_at, updated_at FROM payment_orders WHERE reference_id = ? OR (sender_phone = ? AND sender_phone <> \'\') ORDER BY created_at DESC LIMIT 20',
        [pass?.order_reference_id || cleanUpper, cleanPhone || '__NONE__'],
      );

      const primaryPass =
        pass ||
        (orders[0]
          ? await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE order_reference_id = ?', [orders[0].reference_id])
          : undefined);

      const passCode = primaryPass?.pass_code || '';
      const planVersions = passCode
        ? await db.all<Record<string, unknown>>(
            'SELECT id, version_num, status, source, remaining_days, plan_json, approved_at, created_at FROM plan_versions WHERE pass_code = ? ORDER BY version_num DESC LIMIT 30',
            [passCode],
          )
        : [];
      const recalibrationDrafts = passCode
        ? await db.all<Record<string, unknown>>(
            'SELECT id, status, remaining_days, answers_json, safety_flags_json, regen_count, max_regens, regen_feedback_json, created_at, updated_at FROM recalibration_drafts WHERE pass_code = ? ORDER BY updated_at DESC LIMIT 25',
            [passCode],
          )
        : [];
      const legacyRecalibrations = passCode
        ? await db.all<Record<string, unknown>>(
            'SELECT id, remaining_days, current_weight_kg, adherence_level, main_struggle, energy_sleep, notes, ai_diagnosis_json, created_at FROM plan_recalibrations WHERE pass_code = ? ORDER BY created_at DESC LIMIT 25',
            [passCode],
          )
        : [];
      const workoutLogs = passCode
        ? await db.all<Record<string, unknown>>(
            'SELECT id, day_num, session_name, exercise_name, status, duration_sec, sets_done, reps_done, weight_kg, difficulty, notes, created_at FROM workout_logs WHERE pass_code = ? ORDER BY created_at DESC LIMIT 50',
            [passCode],
          )
        : [];
      const serviceRequests = await db.all<Record<string, unknown>>(
        'SELECT * FROM service_requests WHERE (pass_code = ? AND pass_code <> \'\') OR (order_reference_id = ? AND order_reference_id <> \'\') ORDER BY created_at DESC LIMIT 25',
        [passCode || '__NONE__', primaryPass?.order_reference_id || orders[0]?.reference_id || cleanUpper],
      );

      let profile: Record<string, unknown> | null = null;
      if (primaryPass?.profile_json) {
        try {
          const parsed = JSON.parse(primaryPass.profile_json);
          profile = parsed && Object.keys(parsed).length > 0 ? parsed : null;
        } catch {
          profile = null;
        }
      }

      const timeline: Array<{ type: string; at: string; title: string; detail: string }> = [];
      for (const o of orders) {
        timeline.push({
          type: 'order',
          at: o.created_at,
          title: `Dalab Lacag (${o.plan_id.toUpperCase()} — $${o.amount_usd})`,
          detail: `${o.reference_id} · ${o.status}`,
        });
      }
      if (primaryPass) {
        timeline.push({
          type: 'subscription',
          at: primaryPass.started_at,
          title: `QR Pass la hawlgeliyay (${primaryPass.pass_code})`,
          detail: `Ilaa ${primaryPass.expires_at} · Isticmaalka dib-u-habaynta: ${primaryPass.recalibrations_used}/${primaryPass.max_recalibrations}`,
        });
      }
      for (const d of recalibrationDrafts) {
        timeline.push({
          type: 'draft',
          at: String(d.updated_at || d.created_at || ''),
          title: `Check-in Draft (${String(d.status || '')})`,
          detail: `Dib-u-samayn: ${Number(d.regen_count) || 0}/${Number(d.max_regens) || 3}`,
        });
      }
      for (const pv of planVersions) {
        timeline.push({
          type: 'plan_version',
          at: String(pv.approved_at || pv.created_at || ''),
          title: `Qorshaha v${String(pv.version_num)} (${String(pv.status)})`,
          detail: `Isha: ${String(pv.source)} · ${String(pv.remaining_days)} maalin haray`,
        });
      }
      for (const sr of serviceRequests) {
        timeline.push({
          type: 'service_request',
          at: String(sr.created_at || ''),
          title: `Codsi Adeeg (${String(sr.status)})`,
          detail: String(sr.reason || ''),
        });
      }
      timeline.sort((a, b) => (b.at || '').localeCompare(a.at || ''));

      // Explicitly omit any pass_token / access_token secrets from Admin Customer 360 response
      res.json({
        success: true,
        customer360: {
          key: rawKey,
          customerName: primaryPass?.customer_name || orders[0]?.customer_name || 'Lama hayo',
          email: orders[0]?.customer_email || null,
          phone: orders[0]?.sender_phone || null,
          profile,
          subscription: primaryPass
            ? {
                passCode: primaryPass.pass_code,
                orderReferenceId: primaryPass.order_reference_id,
                planId: primaryPass.plan_id,
                totalDays: primaryPass.total_days,
                remainingDays: computeRemainingDays(primaryPass.expires_at, primaryPass.total_days),
                startedAt: primaryPass.started_at,
                expiresAt: primaryPass.expires_at,
                recalibrationsUsed: primaryPass.recalibrations_used,
                maxRecalibrations: primaryPass.max_recalibrations,
                lastRecalibratedAt: primaryPass.last_recalibrated_at || null,
              }
            : null,
          orders,
          planVersions,
          recalibrationDrafts,
          legacyRecalibrations,
          workoutLogs,
          serviceRequests,
          timeline,
        },
      });
    } catch (err) {
      console.error('Admin Customer 360 error:', err);
      res.status(500).json({ success: false, message: 'Soo saarista Customer 360 way fashilantay.' });
    }
  });

  // Live Subscriber Monitoring & Optional Daily WhatsApp Target Reports (Admin-only, ZERO pass tokens exposed)
  app.get('/api/admin/subscribers/monitor', requireAdmin, async (_req, res) => {
    try {
      const passes = await db.all<PlanPassRow>(
        'SELECT pass_code, order_reference_id, plan_id, customer_name, goal, total_days, started_at, expires_at, recalibrations_used, max_recalibrations, last_recalibrated_at, profile_json, created_at FROM plan_passes ORDER BY created_at DESC LIMIT 250',
      );
      const orders = await db.all<PaymentOrderRow>(
        'SELECT reference_id, plan_id, customer_name, customer_email, sender_phone, goal, status, created_at FROM payment_orders ORDER BY created_at DESC LIMIT 500',
      );
      const orderByRef = new Map<string, PaymentOrderRow>();
      for (const o of orders) {
        if (o.reference_id && !orderByRef.has(o.reference_id)) {
          orderByRef.set(o.reference_id, o);
        }
      }

      // Compute today in Africa/Mogadishu (UTC+3) as FitPlan default monitoring timezone
      const nowMs = Date.now();
      const todayIso = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Mogadishu',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(nowMs));

      const formatWhatsappDigits = (rawPhone: string): string => {
        const digits = String(rawPhone || '').replace(/\D+/g, '');
        if (!digits) return '';
        if (digits.startsWith('00')) return digits.slice(2);
        if (digits.startsWith('252')) return digits;
        if (digits.length === 10 && digits.startsWith('06')) return `252${digits.slice(1)}`;
        if (digits.length === 9 && digits.startsWith('6')) return `252${digits}`;
        if (digits.length >= 10 && digits.length <= 15) return digits;
        return '';
      };

      const deriveTargets = (profile: Record<string, unknown>, goalRaw: string) => {
        const w = Math.max(40, Math.min(200, Number(profile.weight) || 72));
        const h = Math.max(130, Math.min(220, Number(profile.height) || 170));
        const gender = String(profile.gender || '').toLowerCase();
        const g = String(goalRaw || profile.goal || 'fitness').toLowerCase();
        const bmr = gender === 'dumar' ? 10 * w + 6.25 * h - 5 * 28 - 161 : 10 * w + 6.25 * h - 5 * 28 + 5;
        let tdee = Math.round(bmr * 1.45);
        if (g.includes('loss') || g.includes('dhim')) tdee = Math.max(1350, tdee - 450);
        else if (g.includes('gain') || g.includes('kordh') || g.includes('murq')) tdee = tdee + 350;
        const proteinTargetG = Math.round(w * (g.includes('gain') ? 1.8 : 1.5));
        const waterTargetGlasses = Math.max(7, Math.min(14, Math.round((w * 35) / 250)));
        return {
          targetCalories: Math.round(tdee / 10) * 10,
          targetProteinG: proteinTargetG,
          waterTargetGlasses,
        };
      };

      const goalLabels: Record<string, string> = {
        loss: 'Miisaan Dhimis',
        lean: 'Jir Fudud & Dheellitiran',
        fitness: 'Fayoqab & Firfircooni',
        football: 'Kubadda Cagta',
        gain: 'Miisaan & Murqo Kordhin',
      };

      const subscribers = await Promise.all(
        passes.map(async (p) => {
          const linkedOrder = orderByRef.get(p.order_reference_id);
          let profile: Record<string, unknown> = {};
          if (p.profile_json) {
            try {
              const parsed = JSON.parse(p.profile_json);
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                profile = parsed as Record<string, unknown>;
              }
            } catch {
              profile = {};
            }
          }

          let progressMap: Record<string, Record<string, unknown>> = {};
          try {
            const rawProgress = await getSetting(`progress:${p.pass_code}`, '');
            if (rawProgress) {
              const parsed = JSON.parse(rawProgress);
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                progressMap = parsed as Record<string, Record<string, unknown>>;
              }
            }
          } catch {
            progressMap = {};
          }

          const optInRaw = await getSetting(`report_optin:${p.pass_code}`, '0');
          const whatsappDailyReportOptIn = optInRaw === '1' || optInRaw === 'true';

          const remainingDays = computeRemainingDays(p.expires_at, p.total_days);
          const isExpired = remainingDays <= 0;
          const startedIso = String(profile.startDate || p.started_at || '').slice(0, 10);
          const startMs = startedIso ? Date.parse(`${startedIso}T00:00:00Z`) : NaN;
          const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
          const currentDayNum = Number.isFinite(startMs) && Number.isFinite(todayMs)
            ? Math.max(1, Math.min(p.total_days || 30, Math.floor((todayMs - startMs) / 86_400_000) + 1))
            : 1;

          const dayEntries = Object.entries(progressMap)
            .map(([k, v]) => ({
              dayNum: Number(k) || 0,
              dateIso: String(v.dateIso || ''),
              breakfast: Boolean(v.breakfast),
              lunch: Boolean(v.lunch),
              dinner: Boolean(v.dinner),
              snacks: Boolean(v.snacks),
              workout: Boolean(v.workout),
              sleep: Boolean(v.sleep),
              sleepHours: Math.round((Number(v.sleepHours) || 0) * 10) / 10,
              sleepSource: v.sleepSource === 'google_fit' ? 'google_fit' : 'manual',
              waterGlasses: Math.round(Number(v.waterGlasses) || 0),
              weightKg: typeof v.weightKg === 'number' && v.weightKg > 0 ? v.weightKg : null,
              waistCm: typeof v.waistCm === 'number' && v.waistCm >= 40 ? v.waistCm : null,
              stepsCount: Math.round(Number(v.stepsCount) || 0),
              offPlanCount: Math.round(Number(v.offPlanCount) || 0),
              offPlanKcal: Math.round(Number(v.offPlanKcal) || 0),
              customDrinksCount: Math.round(Number(v.customDrinksCount) || 0),
              calorieAdjustmentKcal: typeof v.calorieAdjustmentKcal === 'number' ? Math.round(v.calorieAdjustmentKcal) : 0,
              caloriesLogged: Math.round(Number(v.caloriesLogged) || 0),
              proteinLogged: Math.round(Number(v.proteinLogged) || 0),
              note: String(v.note || ''),
              updatedAt: String(v.updatedAt || ''),
            }))
            .filter((d) => d.dayNum > 0)
            .sort((a, b) => b.dayNum - a.dayNum);

          const todayEntry =
            dayEntries.find((d) => d.dateIso === todayIso) ||
            dayEntries.find((d) => d.dayNum === currentDayNum) ||
            null;

          const sleepDays = dayEntries.filter((d) => d.sleepHours > 0).slice(0, 7);
          const avgSleepHours = sleepDays.length > 0
            ? Math.round((sleepDays.reduce((s, d) => s + d.sleepHours, 0) / sleepDays.length) * 10) / 10
            : 0;
          const totalWorkoutsDone = dayEntries.filter((d) => d.workout).length;
          const totalLoggedDays = dayEntries.filter(
            (d) => d.breakfast || d.lunch || d.dinner || d.snacks || d.workout || d.sleepHours > 0 || d.waterGlasses > 0,
          ).length;

          // Compute consecutive streak ending at latest active day
          const activeDates = new Set(
            dayEntries
              .filter((d) => d.breakfast || d.lunch || d.dinner || d.workout || d.sleepHours > 0 || d.waterGlasses > 0)
              .map((d) => d.dateIso)
              .filter((iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso)),
          );
          let streakDays = 0;
          if (activeDates.size > 0) {
            const cursor = new Date(`${todayIso}T12:00:00Z`);
            if (!activeDates.has(todayIso)) {
              cursor.setUTCDate(cursor.getUTCDate() - 1);
            }
            for (let i = 0; i < 60; i++) {
              const iso = cursor.toISOString().slice(0, 10);
              if (activeDates.has(iso)) {
                streakDays++;
                cursor.setUTCDate(cursor.getUTCDate() - 1);
              } else {
                break;
              }
            }
          }

          const latestWeightEntry = dayEntries.find((d) => d.weightKg !== null) || null;
          const startWeightKg = Number(profile.weight) > 0 ? Number(profile.weight) : null;
          const currentWeightKg = latestWeightEntry?.weightKg ?? startWeightKg;
          const targetWeightKg = Number(profile.targetWeight) > 0 ? Number(profile.targetWeight) : null;

          const latestWaistEntry = dayEntries.find((d) => d.waistCm !== null) || null;
          const firstWaistEntry = [...dayEntries].reverse().find((d) => d.waistCm !== null) || null;
          const latestCalAdjEntry = dayEntries.find((d) => d.calorieAdjustmentKcal !== 0) || null;
          const calorieAdjustmentKcal = latestCalAdjEntry?.calorieAdjustmentKcal || 0;

          const rawTargets = deriveTargets(profile, p.goal || linkedOrder?.goal || '');
          const targets = {
            ...rawTargets,
            targetCalories: Math.max(1300, rawTargets.targetCalories + calorieAdjustmentKcal),
          };
          const mealsTodayCount = todayEntry
            ? [todayEntry.breakfast, todayEntry.lunch, todayEntry.dinner, todayEntry.snacks].filter(Boolean).length
            : 0;
          const todaySleepHours = todayEntry?.sleepHours || 0;
          const todayWaterGlasses = todayEntry?.waterGlasses || 0;
          const todayWorkoutDone = Boolean(todayEntry?.workout);
          const todayCalories = todayEntry?.caloriesLogged || 0;
          const todayProtein = todayEntry?.proteinLogged || 0;
          const todayOffPlanCount = todayEntry?.offPlanCount || 0;
          const todayOffPlanKcal = todayEntry?.offPlanKcal || 0;
          const todayCustomDrinks = todayEntry?.customDrinksCount || 0;

          // Score today's target adherence (0-100) with explicit penalty for Off-Plan slips
          const mealScore = Math.min(1, mealsTodayCount / 3) * 40;
          const waterScore = Math.min(1, todayWaterGlasses / Math.max(1, targets.waterTargetGlasses)) * 20;
          const sleepScore = Math.min(1, todaySleepHours / 7) * 20;
          const workoutScore = todayWorkoutDone ? 20 : 0;
          const offPlanPenalty = Math.min(35, todayOffPlanCount * 15 + (todayOffPlanKcal >= 300 ? 10 : 0));
          const todayScorePct = Math.max(0, Math.round(mealScore + waterScore + sleepScore + workoutScore - offPlanPenalty));

          // 4 Scientific Mentor Evaluation Pillars (over last 7 logged days)
          const recent7 = dayEntries.slice(0, 7);
          const daysWithCals = recent7.filter((d) => d.caloriesLogged > 0);
          const avgCalories7d = daysWithCals.length > 0
            ? Math.round(daysWithCals.reduce((s, d) => s + d.caloriesLogged, 0) / daysWithCals.length)
            : 0;
          const avgProtein7d = daysWithCals.length > 0
            ? Math.round(daysWithCals.reduce((s, d) => s + d.proteinLogged, 0) / daysWithCals.length)
            : 0;
          const workouts7d = recent7.filter((d) => d.workout).length;
          const stepsDays7d = recent7.filter((d) => d.stepsCount > 0);
          const avgSteps7d = stepsDays7d.length > 0
            ? Math.round(stepsDays7d.reduce((s, d) => s + d.stepsCount, 0) / stepsDays7d.length)
            : 0;
          const waterDays7d = recent7.filter((d) => d.waterGlasses > 0);
          const avgWater7d = waterDays7d.length > 0
            ? Math.round((waterDays7d.reduce((s, d) => s + d.waterGlasses, 0) / waterDays7d.length) * 10) / 10
            : 0;
          const offPlanEvents7d = recent7.reduce((s, d) => s + d.offPlanCount, 0);
          const offPlanKcal7d = recent7.reduce((s, d) => s + d.offPlanKcal, 0);

          const calDiffPct = avgCalories7d > 0
            ? Math.round(((avgCalories7d - targets.targetCalories) / Math.max(1, targets.targetCalories)) * 100)
            : null;
          const pillar1Status: 'pass' | 'warn' | 'fail' | 'nodata' =
            avgCalories7d === 0
              ? 'nodata'
              : offPlanEvents7d >= 3 || (calDiffPct !== null && Math.abs(calDiffPct) > 18)
                ? 'fail'
                : offPlanEvents7d >= 1 || (calDiffPct !== null && Math.abs(calDiffPct) > 10)
                  ? 'warn'
                  : 'pass';

          const proteinPct = avgProtein7d > 0
            ? Math.min(120, Math.round((avgProtein7d / Math.max(1, targets.targetProteinG)) * 100))
            : 0;
          const pillar2Status: 'pass' | 'warn' | 'fail' | 'nodata' =
            avgProtein7d === 0 ? 'nodata' : proteinPct >= 85 ? 'pass' : proteinPct >= 65 ? 'warn' : 'fail';

          const pillar3Status: 'pass' | 'warn' | 'fail' | 'nodata' =
            recent7.length === 0
              ? 'nodata'
              : workouts7d >= 4 || (workouts7d >= 3 && avgSteps7d >= 7000)
                ? 'pass'
                : workouts7d >= 2
                  ? 'warn'
                  : 'fail';

          const waterRatio = avgWater7d / Math.max(1, targets.waterTargetGlasses);
          const pillar4Status: 'pass' | 'warn' | 'fail' | 'nodata' =
            avgSleepHours === 0 && avgWater7d === 0
              ? 'nodata'
              : avgSleepHours >= 7 && waterRatio >= 0.8
                ? 'pass'
                : avgSleepHours >= 6 || waterRatio >= 0.6
                  ? 'warn'
                  : 'fail';

          const pillarPoints = [pillar1Status, pillar2Status, pillar3Status, pillar4Status].reduce((s, st) => {
            if (st === 'pass') return s + 25;
            if (st === 'warn') return s + 14;
            if (st === 'fail') return s + 4;
            return s;
          }, 0);

          let healthStatus: 'good' | 'attention' | 'inactive' = 'inactive';
          if (todayOffPlanCount > 0 || offPlanEvents7d >= 2) {
            healthStatus = 'attention';
          } else if (todayScorePct >= 65 || (mealsTodayCount >= 2 && (todaySleepHours >= 6 || todayWorkoutDone))) {
            healthStatus = 'good';
          } else if (todayScorePct > 0 || totalLoggedDays > 0) {
            healthStatus = 'attention';
          }

          const fullName = String(profile.fullName || p.customer_name || linkedOrder?.customer_name || 'Macmiil FitPlan').trim();
          const phone = String(linkedOrder?.sender_phone || profile.phone || '').trim();
          const whatsappDigits = formatWhatsappDigits(phone);
          const goalKey = String(p.goal || profile.goal || linkedOrder?.goal || 'fitness').toLowerCase();
          const goalLabel = goalLabels[goalKey] || 'Fayoqab & Caafimaad';

          // Build personalized Somali Daily WhatsApp Target Report (including Off-Plan & Adherence)
          const completedLines: string[] = [];
          const missedLines: string[] = [];
          const mealsDoneNames: string[] = [];
          const mealsMissedNames: string[] = [];
          if (todayEntry?.breakfast) mealsDoneNames.push('Quraac');
          else mealsMissedNames.push('Quraac');
          if (todayEntry?.lunch) mealsDoneNames.push('Qado');
          else mealsMissedNames.push('Qado');
          if (todayEntry?.dinner) mealsDoneNames.push('Casho');
          else mealsMissedNames.push('Casho');
          if (todayEntry?.snacks) mealsDoneNames.push('Snack/Cabitaan');

          if (mealsDoneNames.length > 0) {
            completedLines.push(
              `✅ Cuntada (${mealsDoneNames.join(', ')})${todayCalories > 0 ? ` — ${todayCalories}/${targets.targetCalories} kcal · ${todayProtein}/${targets.targetProteinG}g borotiin` : ''}`,
            );
          }
          if (mealsMissedNames.length > 0) {
            missedLines.push(`⚠️ Cunto kaa dhiman: ${mealsMissedNames.join(', ')}`);
          }
          if (todayOffPlanCount > 0) {
            missedLines.push(
              `🚨 Jadwalka Waad Ka Baxday (${todayOffPlanCount}× · +${todayOffPlanKcal} kcal dheeri ah) — Xusuusnow natiijadaadu waxay ku xiran tahay raacidda jadwalka.`,
            );
          }
          if (todayWorkoutDone) {
            completedLines.push('✅ Jimicsiga maanta waad dhammaysay');
          } else {
            missedLines.push('⚠️ Jimicsiga maanta weli lama calaamadin');
          }
          if (todaySleepHours >= 6.5) {
            completedLines.push(`✅ Hurdada: ${todaySleepHours} saac (Wanaagsan)`);
          } else if (todaySleepHours > 0) {
            missedLines.push(`⚠️ Hurdada: ${todaySleepHours} saac oo keliya (yoolku waa 7–8 saac)`);
          } else {
            missedLines.push('⚠️ Hurdada maanta weli lama diiwaangelin');
          }
          if (todayWaterGlasses >= targets.waterTargetGlasses) {
            completedLines.push(`✅ Biyaha: ${todayWaterGlasses}/${targets.waterTargetGlasses} koob (Buuxsamay)`);
          } else {
            const leftCups = Math.max(0, targets.waterTargetGlasses - todayWaterGlasses);
            missedLines.push(`💧 Biyaha: ${todayWaterGlasses}/${targets.waterTargetGlasses} koob (${leftCups} koob ayaa kaa dhiman)`);
          }

          const reportHeading =
            todayOffPlanCount > 0
              ? `Assalamu calaykum ${fullName}! ⚠️ Warbixinta Mentorka ee maanta (${todayIso}) — Raacitaankaagu waa ${todayScorePct}% (wax ka baxsan jadwalka ayaa la diiwaangeliyey):`
              : todayScorePct >= 80
                ? `Assalamu calaykum ${fullName}! 🌟 Maanta shaqo cajiib ah ayaad qabatay (${todayScorePct}% raacitaan).`
                : todayScorePct >= 45
                  ? `Assalamu calaykum ${fullName}! 💪 Warbixinta target-kaaga FitPlan ee maanta (${todayIso}) — ${todayScorePct}% ayaad buuxisay:`
                  : `Assalamu calaykum ${fullName}! 👋 Waa warbixintaada maalinlaha ah ee FitPlan (${todayIso}) — weli fursad ayaad u haysataa inaad maanta dhammaystirto:`;

          const whatsappReportText = [
            reportHeading,
            `🎯 Yoolka: ${goalLabel} · Maalinta ${currentDayNum}/${p.total_days || 30}`,
            '',
            completedLines.length > 0 ? '*Wixii aad maanta buuxisay:*\n' + completedLines.join('\n') : '*Wixii aad maanta buuxisay:*\n— Weli waxba lama diiwaangelin maanta.',
            '',
            missedLines.length > 0 ? '*Wixii aad ka tagtay / Digniin:*\n' + missedLines.join('\n') : '🎉 Hambalyo! 100% jadwalka maanta waad raacday!',
            '',
            'Haddii aad su’aal ama caawimaad u baahan tahay, halkaan noogu soo qor — FitPlan Somalia 💚',
          ].join('\n');

          const lastActiveEntry = dayEntries.find(
            (d) => d.breakfast || d.lunch || d.dinner || d.snacks || d.workout || d.sleepHours > 0 || d.waterGlasses > 0,
          );

          // Automatic Mentor Weekly Report (7-day scientific rollup + next-week coaching decision)
          const weekNum = Math.floor((Math.max(1, currentDayNum) - 1) / 7) + 1;
          const isLossGoal = goalKey.includes('loss') || goalKey.includes('dhim');
          const isGainGoal = goalKey.includes('gain') || goalKey.includes('kordh') || goalKey.includes('murq');

          // Compute 7-day average adherence
          let adhSum = 0;
          let adhDays = 0;
          for (const d of recent7) {
            const hasAny = d.breakfast || d.lunch || d.dinner || d.workout || d.sleepHours > 0 || d.waterGlasses > 0;
            if (!hasAny) continue;
            adhDays += 1;
            const mc = [d.breakfast, d.lunch, d.dinner].filter(Boolean).length;
            const raw =
              Math.min(1, mc / 3) * 45 +
              Math.min(1, d.waterGlasses / Math.max(1, targets.waterTargetGlasses)) * 20 +
              Math.min(1, d.sleepHours / 7) * 15 +
              (d.workout ? 20 : 0) -
              Math.min(35, d.offPlanCount * 15);
            adhSum += Math.max(0, Math.min(100, Math.round(raw)));
          }
          const adherence7dPct = adhDays > 0 ? Math.round(adhSum / adhDays) : 0;

          const weightHistoryAsc = [...dayEntries]
            .filter((d) => d.weightKg !== null)
            .sort((a, b) => a.dayNum - b.dayNum);
          const latestW = weightHistoryAsc[weightHistoryAsc.length - 1]?.weightKg ?? currentWeightKg;
          const prevW =
            weightHistoryAsc.length >= 2
              ? weightHistoryAsc[weightHistoryAsc.length - 2].weightKg
              : startWeightKg;
          const weeklyWeightDeltaKg =
            latestW !== null && prevW !== null ? Math.round((latestW - prevW) * 10) / 10 : null;
          const waistDeltaCm =
            latestWaistEntry?.waistCm != null &&
            firstWaistEntry?.waistCm != null &&
            latestWaistEntry.dayNum !== firstWaistEntry.dayNum
              ? Math.round((latestWaistEntry.waistCm - firstWaistEntry.waistCm) * 10) / 10
              : null;

          // Scientific Next-Week Decision
          const actionStepsSo: string[] = [];
          let calorieDecisionSo = 'Kalooriga wax ha ka beddelin — isbeddelku si sax ah ayuu u socdaa.';
          if (adherence7dPct < 80) {
            calorieDecisionSo = `Kalooriga wax ha ka beddelin weli — raacitaanku waa ${adherence7dPct}%. Gaar ≥85% raacitaan (0 qalad Off-Plan).`;
          } else if (isLossGoal && weeklyWeightDeltaKg !== null && weeklyWeightDeltaKg >= -0.15) {
            calorieDecisionSo = 'Hagaajin Cilmiyeed: Macmiilku wuxuu u diyaar yahay −150 kcal Auto-Adjust todobaadka xiga.';
          } else if (isGainGoal && weeklyWeightDeltaKg !== null && weeklyWeightDeltaKg <= 0.15) {
            calorieDecisionSo = 'Hagaajin Cilmiyeed: Ku dar +150 kcal cunto nadiif ah todobaadka xiga.';
          }

          if (pillar4Status !== 'pass') {
            actionStepsSo.push('Hurdada gaarsii 7–8 saac & biyaha buuxi si tamarta (energy) iyo gubashada dufanku u kordhaan.');
          }
          if (pillar2Status !== 'pass') {
            actionStepsSo.push(`Kordhi burootiinka cunto kasta (yoolka: ${targets.targetProteinG}g/maalin) si murqaha u dhismaan gaajaduna u yaraato.`);
          }
          if (pillar3Status !== 'pass') {
            actionStepsSo.push('Dhammaystir ugu yaraan 4 jimicsi todobaadkii + 7,000 tallaabo maalmaha nasiinada firfircoon.');
          } else {
            const cycleWeekNext = (weekNum % 4) + 1;
            actionStepsSo.push(
              cycleWeekNext === 4
                ? 'Todobaadka xiga waa Deload (Soo Kabasho) — yaree culeyska 20% si murqaha & tamartu u cusboonaadaan.'
                : 'Progressive Overload: Jimicsiga todobaadka xiga ku dar +2 reps wareeg kasta.',
            );
          }

          const statusWordSo = (st: 'pass' | 'warn' | 'fail' | 'nodata') =>
            st === 'pass' ? 'Sax ✓' : st === 'warn' ? 'Dabagal ⚠️' : st === 'fail' ? 'Digniin 🚨' : 'Xog la’aan';

          // Weekly report is automatically highlighted as due every 7th day or on Fri/Sat in Mogadishu
          const mogadishuWeekday = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Africa/Mogadishu',
            weekday: 'short',
          }).format(new Date(nowMs));
          const isWeeklyReportDue =
            currentDayNum % 7 === 0 || mogadishuWeekday === 'Fri' || mogadishuWeekday === 'Sat';

          const whatsappWeeklyReportText = [
            `📊 *WARBIXINTA TODOBAADKA (Isbuuca ${weekNum}aad) — ${fullName}*`,
            `🎯 Yoolka: ${goalLabel} · Qiimeynta 4-ta Tiir: *${pillarPoints}/100* · Raacitaan 7d: *${adherence7dPct}%*`,
            '',
            '*1. Natiijada Jirka (Tiirka 5aad):*',
            `• Miisaanka: ${prevW !== null ? `${prevW} kg → ` : ''}${latestW !== null ? `${latestW} kg` : 'Weli lama gelin'}${weeklyWeightDeltaKg !== null ? ` (${weeklyWeightDeltaKg > 0 ? '+' : ''}${weeklyWeightDeltaKg} kg)` : ''}`,
            latestWaistEntry?.waistCm
              ? `• Wareegga Caloosha: ${latestWaistEntry.waistCm} cm${waistDeltaCm !== null ? ` (${waistDeltaCm > 0 ? '+' : ''}${waistDeltaCm} cm)` : ''}`
              : '• Wareegga Caloosha: Fadlan geli Cabbirka Todobaadlaha ah (Horumarkayga).',
            '',
            '*2. Qiimeynta Mentorka (4-ta Tiir — 7d):*',
            `• Kalooriga: ${avgCalories7d || '—'}/${targets.targetCalories} kcal · Off-Plan: ${offPlanEvents7d}× (${statusWordSo(pillar1Status)})`,
            `• Burootiinka: ${avgProtein7d || '—'}/${targets.targetProteinG}g · ${proteinPct}% (${statusWordSo(pillar2Status)})`,
            `• Jimicsi & Tallaabo: ${workouts7d}× jimicsi · ${avgSteps7d ? `${avgSteps7d} tallaabo/d` : 'Tallaabo lama gelin'} (${statusWordSo(pillar3Status)})`,
            `• Hurdo & Biyo: ${avgSleepHours || '—'}h hurdo · ${avgWater7d || '—'}/${targets.waterTargetGlasses} koob biyo (${statusWordSo(pillar4Status)})`,
            '',
            '*3. Go’aanka Cilmiyeed ee Todobaadka Xiga:*',
            `• ${calorieDecisionSo}`,
            ...actionStepsSo.map((step, i) => `• Tallaabada ${i + 1}aad: ${step}`),
            '',
            'Si joogto ah u wad — FitPlan Somalia 💚',
          ].join('\n');

          return {
            passCode: p.pass_code,
            orderReferenceId: p.order_reference_id,
            planId: p.plan_id,
            fullName,
            email: String(linkedOrder?.customer_email || profile.email || '').trim(),
            phone,
            whatsappDigits,
            whatsappDailyReportOptIn,
            goal: goalKey,
            goalLabel,
            gender: String(profile.gender || ''),
            heightCm: Number(profile.height) > 0 ? Number(profile.height) : null,
            startWeightKg,
            currentWeightKg,
            targetWeightKg,
            currentWaistCm: latestWaistEntry?.waistCm ?? null,
            startWaistCm: firstWaistEntry?.waistCm ?? null,
            calorieAdjustmentKcal,
            location: String(profile.location || ''),
            totalDays: p.total_days || 30,
            remainingDays,
            currentDayNum,
            isExpired,
            startedAt: p.started_at,
            expiresAt: p.expires_at,
            targets,
            todayIso,
            today: {
              breakfast: Boolean(todayEntry?.breakfast),
              lunch: Boolean(todayEntry?.lunch),
              dinner: Boolean(todayEntry?.dinner),
              snacks: Boolean(todayEntry?.snacks),
              mealsCount: mealsTodayCount,
              workout: todayWorkoutDone,
              sleepHours: todaySleepHours,
              sleepSource: todayEntry?.sleepSource || 'manual',
              waterGlasses: todayWaterGlasses,
              caloriesLogged: todayCalories,
              proteinLogged: todayProtein,
              offPlanCount: todayOffPlanCount,
              offPlanKcal: todayOffPlanKcal,
              customDrinksCount: todayCustomDrinks,
              note: todayEntry?.note || '',
              scorePct: todayScorePct,
            },
            mentorPillars: {
              overallScorePct: pillarPoints,
              calorieBalance: {
                status: pillar1Status,
                avgCalories7d,
                targetCalories: targets.targetCalories,
                diffPct: calDiffPct,
                offPlanEvents7d,
                offPlanKcal7d,
              },
              proteinIntake: {
                status: pillar2Status,
                avgProtein7d,
                targetProteinG: targets.targetProteinG,
                pctOfTarget: proteinPct,
              },
              trainingAndSteps: {
                status: pillar3Status,
                workouts7d,
                avgSteps7d,
                totalWorkoutsDone,
              },
              sleepAndHydration: {
                status: pillar4Status,
                avgSleepHours,
                avgWater7d,
                waterTargetGlasses: targets.waterTargetGlasses,
              },
            },
            weeklyReport: {
              weekNum,
              adherence7dPct,
              weeklyWeightDeltaKg,
              waistDeltaCm,
              calorieDecisionSo,
              actionStepsSo,
              isWeeklyReportDue,
              whatsappWeeklyReportText,
            },
            summary: {
              avgSleepHours,
              totalWorkoutsDone,
              totalLoggedDays,
              streakDays,
              offPlanEvents7d,
              lastActiveDate: lastActiveEntry?.dateIso || (lastActiveEntry ? `Maalinta ${lastActiveEntry.dayNum}` : null),
              healthStatus,
            },
            recentLogs: dayEntries.slice(0, 14),
            whatsappReportText,
          };
        }),
      );

      const summary = {
        totalSubscribers: subscribers.length,
        activeCount: subscribers.filter((s) => !s.isExpired).length,
        goodCount: subscribers.filter((s) => !s.isExpired && s.summary.healthStatus === 'good').length,
        attentionCount: subscribers.filter((s) => !s.isExpired && s.summary.healthStatus === 'attention').length,
        inactiveCount: subscribers.filter((s) => !s.isExpired && s.summary.healthStatus === 'inactive').length,
        whatsappOptInCount: subscribers.filter((s) => s.whatsappDailyReportOptIn).length,
      };

      res.json({ success: true, todayIso, summary, subscribers });
    } catch (err) {
      console.error('Admin subscriber monitor error:', err);
      res.status(500).json({ success: false, message: 'Soo saarista la-socoshada macaamiisha way fashilantay.' });
    }
  });

  app.get('/api/admin/service-requests', requireAdmin, async (req, res) => {
    try {
      const statusFilter = sanitizeText(req.query.status, 30).toUpperCase();
      const allowed = new Set(['NEW', 'IN_PROGRESS', 'RESOLVED']);
      const rows = allowed.has(statusFilter)
        ? await db.all<Record<string, unknown>>(
            'SELECT * FROM service_requests WHERE status = ? ORDER BY created_at DESC LIMIT 100',
            [statusFilter],
          )
        : await db.all<Record<string, unknown>>(
            'SELECT * FROM service_requests ORDER BY created_at DESC LIMIT 100',
          );
      res.json({ success: true, requests: rows });
    } catch (err) {
      console.error('Admin service requests list error:', err);
      res.status(500).json({ success: false, message: 'Soo dejinta codsiyada adeegga way fashilantay.' });
    }
  });

  app.patch('/api/admin/service-requests/:id', requireAdmin, async (req, res) => {
    try {
      const id = sanitizeText(req.params.id, 80);
      const existing = await db.get<Record<string, any>>('SELECT * FROM service_requests WHERE id = ?', [id]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Codsigan lama helin.' });
      }
      const nextStatusRaw = sanitizeText(req.body?.status, 30).toUpperCase();
      const nextStatus = ['NEW', 'IN_PROGRESS', 'RESOLVED'].includes(nextStatusRaw)
        ? nextStatusRaw
        : String(existing.status);
      const internalNotes = req.body?.internalNotes !== undefined
        ? sanitizeText(req.body.internalNotes, 1000)
        : String(existing.internal_notes || '');
      const resolutionNotes = req.body?.resolutionNotes !== undefined
        ? sanitizeText(req.body.resolutionNotes, 1000)
        : String(existing.resolution_notes || '');
      const assignedAdmin = req.body?.assignedAdmin !== undefined
        ? sanitizeText(req.body.assignedAdmin, 80)
        : String(existing.assigned_admin || '');
      const now = new Date().toISOString();
      const resolvedAt = nextStatus === 'RESOLVED' ? (existing.resolved_at || now) : '';

      await db.run(
        `UPDATE service_requests SET status = ?, internal_notes = ?, resolution_notes = ?, assigned_admin = ?, resolved_at = ?, updated_at = ? WHERE id = ?`,
        [nextStatus, internalNotes, resolutionNotes, assignedAdmin, resolvedAt, now, id],
      );

      const updated = await db.get<Record<string, unknown>>('SELECT * FROM service_requests WHERE id = ?', [id]);
      res.json({ success: true, request: updated });
    } catch (err) {
      console.error('Admin update service request error:', err);
      res.status(500).json({ success: false, message: 'Cusboonaysiinta codsiga adeegga way fashilantay.' });
    }
  });

  app.post('/api/admin/change-passcode', requireAdmin, async (req, res) => {
    try {
      if (isEnvAdminPasscodeSet()) {
        return res.status(400).json({
          success: false,
          message: 'Furaha maamulka waxaa lagu maamulaa ADMIN_PASSCODE ee server secrets.'
        });
      }
      const currentPasscode = String(req.body?.currentPasscode || '').trim();
      const newPasscode = String(req.body?.newPasscode || '').trim();
      if (!(await verifyAdminCredentials(currentPasscode))) {
        return res.status(401).json({ success: false, message: 'Furaha hadda jira waa khalad.' });
      }
      if (newPasscode.length < 6 || newPasscode.length > 128) {
        return res.status(400).json({ success: false, message: 'Furaha cusub waa inuu ahaadaa ugu yaraan 6 xaraf.' });
      }
      await setSetting('admin_passcode_hash', hashScryptPasscode(newPasscode));
      res.json({ success: true, message: 'Furaha maamulka waa la beddelay.' });
    } catch (err) {
      console.error('Admin change passcode error:', err);
      res.status(500).json({ success: false, message: 'Beddelidda furaha way fashilantay.' });
    }
  });

  // Admin pass token rotation & revocation endpoints
  app.post('/api/admin/passes/:code/rotate-token', requireAdmin, async (req, res) => {
    try {
      const cleanCode = sanitizeText(req.params.code, 80).toUpperCase();
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [cleanCode]);
      if (!pass) return res.status(404).json({ success: false, message: 'Pass Code-ka lama helin.' });
      const newToken = await ensurePassAccessToken(cleanCode, true);
      res.json({ success: true, passCode: cleanCode, passToken: newToken });
    } catch (err) {
      console.error('Rotate pass token error:', redactSensitiveTokens(String(err)));
      res.status(500).json({ success: false, message: 'Wareejinta furaha pass-ka way fashilantay.' });
    }
  });

  app.post('/api/admin/passes/:code/revoke-token', requireAdmin, async (req, res) => {
    try {
      const cleanCode = sanitizeText(req.params.code, 80).toUpperCase();
      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [cleanCode]);
      if (!pass) return res.status(404).json({ success: false, message: 'Pass Code-ka lama helin.' });
      await revokePassTokens(cleanCode);
      res.json({ success: true, passCode: cleanCode, revoked: true });
    } catch (err) {
      console.error('Revoke pass token error:', redactSensitiveTokens(String(err)));
      res.status(500).json({ success: false, message: 'Joojinta furaha pass-ka way fashilantay.' });
    }
  });

  app.get('/api/admin/backup', requireAdmin, async (_req, res) => {
    try {
      const rawSettings = await db.all<{ key: string; value: string; updated_at: string }>(
        'SELECT `key`, `value`, updated_at FROM app_settings',
      );
      const appSettings = rawSettings.filter(
        (row) =>
          row.key !== 'server_token_wrapping_key' &&
          !row.key.startsWith('pass_token_enc:') &&
          !row.key.startsWith('order_token_enc:'),
      );
      const paymentOrders = await db.all('SELECT * FROM payment_orders ORDER BY created_at ASC');
      const planPasses = await db.all('SELECT * FROM plan_passes ORDER BY created_at ASC');
      const planRecalibrations = await db.all('SELECT * FROM plan_recalibrations ORDER BY created_at ASC');
      const visitorSessions = await db.all('SELECT * FROM visitor_sessions ORDER BY started_at ASC');
      const referralPartners = await db.all('SELECT * FROM referral_partners ORDER BY created_at ASC');

      res.json({
        success: true,
        backup: {
          version: 3,
          exportedAt: new Date().toISOString(),
          appSettings,
          paymentOrders,
          planPasses,
          planRecalibrations,
          visitorSessions,
          referralPartners,
        },
      });
    } catch (err: any) {
      console.error('Admin backup export error:', err);
      res.status(500).json({ success: false, message: 'Soo dejinta kaydka xogta way fashilantay.' });
    }
  });

  app.post('/api/admin/restore', requireAdmin, express.json({ limit: '5mb' }), async (req, res) => {
    const payload = req.body?.backup || req.body;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return res.status(400).json({ success: false, message: 'Faylka kaydka ma saxna.' });
    }

    const appSettings = Array.isArray(payload.appSettings) ? payload.appSettings : [];
    const paymentOrders = Array.isArray(payload.paymentOrders) ? payload.paymentOrders : [];
    const planPasses = Array.isArray(payload.planPasses) ? payload.planPasses : [];
    const planRecalibrations = Array.isArray(payload.planRecalibrations) ? payload.planRecalibrations : [];
    const visitorSessions = Array.isArray(payload.visitorSessions) ? payload.visitorSessions : [];
    const referralPartners = Array.isArray(payload.referralPartners) ? payload.referralPartners : [];

    let settingsRestored = 0;
    let ordersRestored = 0;
    let passesRestored = 0;
    let recalibrationsRestored = 0;
    let visitorsRestored = 0;
    let referralsRestored = 0;
    const now = new Date().toISOString();

    try {
      await db.transaction(async (tx) => {
        for (const row of appSettings) {
          if (!row || typeof row.key !== 'string' || typeof row.value !== 'string') continue;
          await db.upsertSetting(
            sanitizeText(row.key, 120),
            row.value.slice(0, 10000),
            sanitizeText(row.updated_at, 64) || now,
            tx
          );
          settingsRestored++;
        }

        for (const o of paymentOrders) {
          if (!o || typeof o.reference_id !== 'string' || !o.reference_id.trim()) continue;
          const safeStatus = ['PENDING_VERIFICATION', 'APPROVED', 'REJECTED'].includes(o.status)
            ? o.status
            : 'PENDING_VERIFICATION';
          await db.upsertOrder(
            {
              id: sanitizeText(o.id, 100) || crypto.randomUUID(),
              reference_id: sanitizeText(o.reference_id, 80),
              plan_id: sanitizeText(o.plan_id, 20) || '3m',
              amount_usd: Number(o.amount_usd) || 10,
              payment_method: sanitizeText(o.payment_method, 30) || 'manual',
              customer_name: sanitizeText(o.customer_name, 100) || 'Macmiil',
              sender_phone: sanitizeText(o.sender_phone, 30),
              receiver_number: sanitizeText(o.receiver_number, 30),
              customer_note: sanitizeText(o.customer_note, 300),
              goal: sanitizeText(o.goal, 40),
              external_tx_id: sanitizeText(o.external_tx_id, 100),
              status: safeStatus,
              rejection_reason: sanitizeText(o.rejection_reason, 220),
              verified_by: sanitizeText(o.verified_by, 80),
              profile_snapshot: typeof o.profile_snapshot === 'string' ? o.profile_snapshot.slice(0, 16000) : '{}',
              referral_code: sanitizeReferralCode(o.referral_code),
              created_at: sanitizeText(o.created_at, 64) || now,
              updated_at: sanitizeText(o.updated_at, 64) || now,
            },
            tx
          );
          ordersRestored++;
        }

        for (const p of planPasses) {
          if (!p || typeof p.pass_code !== 'string' || typeof p.order_reference_id !== 'string') continue;
          await db.upsertPass(
            {
              pass_code: sanitizeText(p.pass_code, 80),
              order_reference_id: sanitizeText(p.order_reference_id, 80),
              plan_id: sanitizeText(p.plan_id, 20) || '3m',
              total_days: Math.max(1, Number(p.total_days) || 90),
              customer_name: sanitizeText(p.customer_name, 100) || 'Macmiil',
              goal: sanitizeText(p.goal, 40),
              profile_json: typeof p.profile_json === 'string' ? p.profile_json.slice(0, 16000) : '{}',
              started_at: sanitizeText(p.started_at, 64) || now,
              expires_at: sanitizeText(p.expires_at, 64) || now,
              recalibrations_used: Math.max(0, Number(p.recalibrations_used) || 0),
              max_recalibrations: Math.max(1, Number(p.max_recalibrations) || 6),
              last_recalibrated_at: sanitizeText(p.last_recalibrated_at, 64),
              created_at: sanitizeText(p.created_at, 64) || now,
              updated_at: sanitizeText(p.updated_at, 64) || now,
            },
            tx
          );
          passesRestored++;
        }

        for (const r of planRecalibrations) {
          if (!r || typeof r.id !== 'string' || typeof r.pass_code !== 'string') continue;
          await db.upsertRecalibration(
            {
              id: sanitizeText(r.id, 100),
              pass_code: sanitizeText(r.pass_code, 80),
              remaining_days: Math.max(0, Number(r.remaining_days) || 0),
              current_weight_kg: Number(r.current_weight_kg) || 70,
              adherence_level: sanitizeText(r.adherence_level, 40) || 'medium',
              main_struggle: sanitizeText(r.main_struggle, 60) || 'weight_stalled',
              energy_sleep: sanitizeText(r.energy_sleep, 40) || 'moderate',
              notes: sanitizeText(r.notes, 400),
              ai_diagnosis_json: typeof r.ai_diagnosis_json === 'string' ? r.ai_diagnosis_json.slice(0, 60000) : '{}',
              created_at: sanitizeText(r.created_at, 64) || now,
            },
            tx
          );
          recalibrationsRestored++;
        }

        for (const v of visitorSessions) {
          if (!v || typeof v.session_id !== 'string' || !v.session_id.trim()) continue;
          await db.upsertVisitorSession(
            {
              session_id: sanitizeText(v.session_id, 80),
              highest_step: Math.max(1, Math.min(20, Number(v.highest_step) || 1)),
              current_step: Math.max(1, Math.min(20, Number(v.current_step) || 1)),
              total_steps: Math.max(1, Math.min(20, Number(v.total_steps) || QUESTIONNAIRE_FUNNEL_STEPS.length)),
              last_step_label: sanitizeText(v.last_step_label, 140),
              completed_questions: Number(v.completed_questions) ? 1 : 0,
              reached_payment: Number(v.reached_payment) ? 1 : 0,
              payment_submitted: Number(v.payment_submitted) ? 1 : 0,
              order_reference_id: sanitizeText(v.order_reference_id, 80),
              goal: sanitizeText(v.goal, 40),
              plan_id: sanitizeText(v.plan_id, 20),
              customer_name: sanitizeText(v.customer_name, 120),
              device_type: sanitizeText(v.device_type, 20) || 'desktop',
              referral_code: sanitizeReferralCode(v.referral_code),
              started_at: sanitizeText(v.started_at, 64) || now,
              last_active_at: sanitizeText(v.last_active_at, 64) || now,
            },
            tx
          );
          visitorsRestored++;
        }

        for (const rp of referralPartners) {
          const cleanCode = sanitizeReferralCode(rp?.code);
          if (!cleanCode) continue;
          await db.upsertReferralPartner(
            {
              code: cleanCode,
              name: sanitizeText(rp.name, 100) || cleanCode,
              phone: sanitizeText(rp.phone, 30),
              commission_pct: Math.max(0, Math.min(70, Math.round(Number(rp.commission_pct) || 0))),
              notes: sanitizeText(rp.notes, 240),
              created_at: sanitizeText(rp.created_at, 64) || now,
              updated_at: sanitizeText(rp.updated_at, 64) || now,
            },
            tx
          );
          referralsRestored++;
        }
      });

      res.json({
        success: true,
        restored: {
          settingsRestored,
          ordersRestored,
          passesRestored,
          recalibrationsRestored,
          visitorsRestored,
          referralsRestored,
        },
      });
    } catch (err: any) {
      console.error('Admin backup restore error:', err);
      res.status(500).json({ success: false, message: 'Soo celinta kaydka way fashilantay.' });
    }
  });

  // ===========================================================================
  // AI ASSISTANT (4 Specialists) & META WHATSAPP CLOUD API (Strictly Additive)
  // ===========================================================================

  const assistantAiClient: GoogleGenAI | null =
    options?.assistantAiClientOverride !== undefined ? options.assistantAiClientOverride : ai;

  const ASSISTANT_HASH_PEPPER = String(
    options?.tokenSecret || process.env.FITPLAN_TOKEN_SECRET || process.env.ADMIN_PASSCODE || '',
  ).trim();

  async function getAssistantBusinessConfig(): Promise<AssistantBusinessConfig> {
    const receiverNumber = await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101'));
    const edahabNumber = await getSetting('edahab_number', '0650000101');
    const premierWalletNumber = await getSetting('premier_wallet_number', '0630000101');
    const merchantName = await getSetting('manual_merchant_name', 'FitPlan Somalia');
    const supportPhone = await getSetting('support_phone', receiverNumber);
    const supportHours = await getSetting('support_hours', 'Sabti – Khamiis · 08:00 AM – 09:00 PM');
    const waafiCfg = resolveWaafiPayConfig(process.env);
    const waafiTestMode = resolveWaafiPayTestMode(waafiCfg, process.env);
    return {
      receiverNumber,
      edahabNumber,
      premierWalletNumber,
      merchantName,
      supportPhone,
      supportHours,
      evcApiConfigured: waafiCfg.configured,
      evcTestOnly: Boolean(waafiTestMode.active),
      tiers: PLAN_TIERS_SERVER,
    };
  }

  async function buildVerifiedCustomerContextFromRequest(
    req: Request,
    candidatePassCode: unknown,
    candidateOrderRef: unknown,
  ): Promise<AssistantVerifiedCustomerContext> {
    const cleanPassCode = sanitizeText(candidatePassCode, 80).toUpperCase();
    const cleanOrderRef = sanitizeText(candidateOrderRef, 100).toUpperCase();

    if (cleanPassCode) {
      const passToken = extractPassTokenFromRequest(req);
      const auth = await verifyPassAccessToken(cleanPassCode, passToken);
      if (auth.valid) {
        const pass = await db.get<PlanPassRow>(
          'SELECT * FROM plan_passes WHERE pass_code = ? LIMIT 1',
          [cleanPassCode],
        );
        if (pass) {
          let adultMetrics: AssistantVerifiedCustomerContext['adultMetrics'] = null;
          try {
            const parsedProfile = JSON.parse(String(pass.profile_json || '{}')) as Record<string, unknown>;
            const calc = calculateAdultMetrics({
              dob: parsedProfile.dob as string | undefined,
              birthYear: parsedProfile.birthYear as number | undefined,
              allowLegacyBirthYear: true,
              gender: parsedProfile.gender as string | undefined,
              weightKg: parsedProfile.weightKg as number | undefined,
              heightCm: parsedProfile.heightCm as number | undefined,
              activityLevel: parsedProfile.activityLevel as string | undefined,
              goal: (parsedProfile.goal || pass.goal) as string | undefined,
            });
            adultMetrics = {
              bmr: calc.bmr,
              tdee: calc.tdee,
              bmi: calc.bmi,
              targetCalories: calc.targetCalories,
              targetProteinG: calc.proteinGrams,
              targetCarbsG: calc.carbGrams,
              targetFatG: calc.fatGrams,
            };
          } catch {
            adultMetrics = null;
          }

          const recentLogs = await db.all<{
            exercise_name: string;
            sets_done: number;
            reps_done: string;
            status: string;
            created_at: string;
          }>(
            `SELECT exercise_name, sets_done, reps_done, status, created_at
             FROM workout_logs
             WHERE pass_code = ?
             ORDER BY created_at DESC
             LIMIT 5`,
            [pass.pass_code],
          );

          const linkedOrder = pass.order_reference_id
            ? await db.get<PaymentOrderRow>(
                'SELECT reference_id, plan_id, amount_usd, status, payment_method FROM payment_orders WHERE reference_id = ? LIMIT 1',
                [pass.order_reference_id],
              )
            : null;

          const expiresMs = Date.parse(pass.expires_at);
          const remainingDays = Number.isFinite(expiresMs)
            ? Math.max(0, Math.ceil((expiresMs - Date.now()) / (24 * 60 * 60 * 1000)))
            : 0;

          return {
            authenticated: true,
            customerName: pass.customer_name || 'Macmiil',
            passCode: pass.pass_code,
            planId: pass.plan_id,
            remainingDays,
            expiresAt: pass.expires_at,
            goal: pass.goal,
            adultMetrics,
            recentWorkouts: recentLogs.map((w) => ({
              exerciseName: w.exercise_name,
              setsDone: Number(w.sets_done) || 0,
              repsDone: w.reps_done || '',
              status: w.status || '',
              createdAt: w.created_at || '',
            })),
            latestOrder: linkedOrder
              ? {
                  referenceId: linkedOrder.reference_id,
                  planId: linkedOrder.plan_id,
                  amountUsd: Number(linkedOrder.amount_usd) || 0,
                  status: linkedOrder.status,
                  paymentMethod: linkedOrder.payment_method,
                }
              : null,
          };
        }
      }
    }

    if (cleanOrderRef) {
      const orderToken = extractOrderTokenFromRequest(req);
      const auth = await verifyOrderAccessToken(cleanOrderRef, orderToken);
      if (auth.valid) {
        const order = await db.get<PaymentOrderRow>(
          'SELECT reference_id, plan_id, amount_usd, status, payment_method, customer_name FROM payment_orders WHERE reference_id = ? LIMIT 1',
          [cleanOrderRef],
        );
        if (order) {
          return {
            authenticated: true,
            customerName: order.customer_name || 'Macmiil',
            latestOrder: {
              referenceId: order.reference_id,
              planId: order.plan_id,
              amountUsd: Number(order.amount_usd) || 0,
              status: order.status,
              paymentMethod: order.payment_method,
            },
          };
        }
      }
    }

    return { authenticated: false };
  }

  async function createHumanHandoffServiceRequest(input: {
    conversationId: string;
    channel: AiConversationChannel;
    customerName?: string;
    passCode?: string;
    orderReferenceId?: string;
    reason: string;
    phoneMasked?: string;
  }): Promise<string> {
    const now = new Date().toISOString();
    const requestId = `sr_${crypto.randomBytes(8).toString('hex')}`;
    const safeReason = sanitizeText(input.reason, 480) || 'Codsiga caawinta bini-aadamka (AI Handoff)';
    const sourceLabel = input.channel === 'whatsapp' ? 'whatsapp_ai' : 'web_ai';
    const displayName =
      sanitizeText(input.customerName, 100) ||
      (input.phoneMasked ? `WhatsApp ${input.phoneMasked}` : 'Macmiil AI');

    await db.upsertServiceRequest({
      id: requestId,
      customer_name: displayName,
      pass_code: sanitizeText(input.passCode, 80),
      order_reference_id: sanitizeText(input.orderReferenceId, 100),
      reason: safeReason,
      remaining_days: 0,
      status: 'NEW',
      source: sourceLabel,
      whatsapp_launched_at: input.channel === 'whatsapp' ? now : '',
      internal_notes: `AI Conversation ID: ${input.conversationId}`,
      resolution_notes: '',
      assigned_admin: '',
      resolved_at: '',
      created_at: now,
      updated_at: now,
    });

    await updateAiConversationState(db, input.conversationId, {
      handoffStatus: 'HUMAN_REQUESTED',
      handoffReason: safeReason,
      serviceRequestId: requestId,
    });

    return requestId;
  }

  // Public safe status endpoint (ZERO secrets, tokens, or private phone numbers)
  const normalizeWaNumberForLink = (raw: unknown): string => {
    let digits = String(raw ?? '').replace(/\D+/g, '');
    if (!digits) return '';
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (/^0(6[1235689]|77)\d{7}$/.test(digits)) {
      digits = `252${digits.slice(1)}`;
    } else if (/^07\d{9}$/.test(digits)) {
      digits = `44${digits.slice(1)}`;
    } else if (/^(61|62|63|65|66|68|69|77)\d{7}$/.test(digits)) {
      digits = `252${digits}`;
    }
    if (digits.length < 8 || digits.length > 15) return '';
    return digits;
  };

  const resolveAdminWhatsAppDigits = async (): Promise<string> => {
    const rawWa = await getSetting('support_whatsapp_number', '');
    const waDigits = normalizeWaNumberForLink(rawWa);
    if (waDigits) return waDigits;

    // Fallback to support_phone only if it has been set to a real non-placeholder number
    const rawSupportPhone = await getSetting('support_phone', '');
    const rawSupportDigits = String(rawSupportPhone || '').replace(/\D+/g, '');
    if (rawSupportDigits && rawSupportDigits !== '0615000101' && rawSupportDigits !== '252615000101') {
      return normalizeWaNumberForLink(rawSupportPhone);
    }
    return '';
  };

  const buildLiveChatWhatsAppUrl = (
    digits: string,
    info: { customerName?: string; requestId?: string; refLine?: string; reason?: string },
  ): string => {
    if (!digits) return '';
    const lines = [
      'Salaam Kooxda FitPlan, waxaan ka soo xiriiray Live Chat:',
      info.customerName ? `Magaca: ${info.customerName}` : '',
      info.requestId ? `Ref: ${info.requestId}` : '',
      info.refLine ? info.refLine.trim() : '',
      info.reason ? `Su’aal/Sabab: ${info.reason}` : '',
    ].filter(Boolean);
    return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  app.get('/api/assistant/status', async (_req, res) => {
    const waConfig = resolveWhatsAppConfig(process.env);
    const adminWaDigits = await resolveAdminWhatsAppDigits();
    const whatsappHandoffUrl = adminWaDigits
      ? buildLiveChatWhatsAppUrl(adminWaDigits, {
          reason: 'Waxaan u baahanahay caawimaad toos ah oo kooxda FitPlan ah.',
        })
      : '';
    res.json({
      success: true,
      aiConfigured: Boolean(assistantAiClient),
      model: String(process.env.AI_ASSISTANT_MODEL || DEFAULT_ASSISTANT_MODEL).trim() || DEFAULT_ASSISTANT_MODEL,
      defaultLanguage: 'so',
      supportedLanguages: ['so', 'en'],
      specialists: ASSISTANT_SPECIALISTS,
      whatsapp: describeWhatsAppConfig(waConfig),
      whatsappConfigured: Boolean(adminWaDigits),
      whatsappHandoffUrl,
      tiers: PLAN_TIERS_SERVER,
    });
  });

  // Veo AI (gemini-omni-1.2-flash) Exercise Image-to-Video Endpoints (120 slots: 60 male + 60 modest hijab female)
  app.get('/api/exercise-videos/status', (_req, res) => {
    const library = listGeneratedExerciseVideosByGender();
    res.json({
      success: true,
      veoConfigured: isVeoConfigured(),
      model: VEO_VIDEO_MODEL,
      supportedPoses: ALLOWED_EXERCISE_POSES,
      videos: library.rag,
      byGender: {
        rag: library.rag,
        dumar: library.dumar,
      },
      counts: library.counts,
    });
  });

  app.get('/api/exercise-images/rag/:fileName', (req, res) => {
    const rawFile = String(req.params.fileName || '').trim();
    if (!rawFile.endsWith('.jpg')) {
      return res.status(404).json({ success: false, message: 'Image not found.' });
    }
    const poseKey = normalizePoseKey(rawFile.slice(0, -4));
    if (!poseKey) {
      return res.status(404).json({ success: false, message: 'Invalid exercise image.' });
    }
    const filePath = getMaleSourceImagePath(poseKey);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Male reference image not found.' });
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return fs.createReadStream(filePath).pipe(res);
  });

  app.get('/api/exercise-images/dumar/:fileName', (req, res) => {
    const rawFile = String(req.params.fileName || '').trim();
    if (!rawFile.endsWith('.jpg')) {
      return res.status(404).json({ success: false, message: 'Image not found.' });
    }
    const poseKey = normalizePoseKey(rawFile.slice(0, -4));
    if (!poseKey) {
      return res.status(404).json({ success: false, message: 'Invalid exercise image.' });
    }
    const filePath = getFemaleSourceImagePath(poseKey);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Female reference image not generated yet.' });
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return fs.createReadStream(filePath).pipe(res);
  });

  const streamExerciseVideoFile = (req: Request, res: Response, genderParam: string, rawFile: string) => {
    if (!rawFile.endsWith('.mp4')) {
      return res.status(404).json({ success: false, message: 'Video not found.' });
    }
    const poseKey = normalizePoseKey(rawFile.slice(0, -4));
    if (!poseKey) {
      return res.status(404).json({ success: false, message: 'Invalid exercise video.' });
    }
    const gender = normalizeTrainerGender(genderParam);
    const filePath = getVideoFilePath(poseKey, gender);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Video not generated yet.' });
    }
    const stat = fs.statSync(filePath);
    const total = stat.size;
    const range = req.headers.range;
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < total) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          return fs.createReadStream(filePath, { start, end }).pipe(res);
        }
      }
      return res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
    }

    res.setHeader('Content-Length', String(total));
    return fs.createReadStream(filePath).pipe(res);
  };

  app.get('/api/exercise-videos/:gender/:fileName', (req, res) => {
    return streamExerciseVideoFile(req, res, String(req.params.gender || 'rag'), String(req.params.fileName || ''));
  });

  app.get('/api/exercise-videos/:fileName', (req, res) => {
    return streamExerciseVideoFile(req, res, 'rag', String(req.params.fileName || ''));
  });

  app.post('/api/exercise-videos/generate', rateLimitMiddleware('veo-gen', 8, 60_000), async (req, res) => {
    try {
      const poseKey = normalizePoseKey(req.body?.poseKey);
      if (!poseKey) {
        return res.status(400).json({
          success: false,
          message: 'Nooca jimicsiga (poseKey) ma saxna.',
        });
      }
      const gender = normalizeTrainerGender(req.body?.gender);
      const force = req.body?.force === true;
      const result = await generateExerciseVideoFromOriginalPhoto(poseKey, { force, gender });
      return res.json({
        success: true,
        ...result,
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const errObj = err as { status?: number; statusCode?: number } | null;
      const isBillingDepleted =
        errObj?.status === 402 ||
        errObj?.statusCode === 402 ||
        /payment_required|prepayment credits are depleted|402/i.test(rawMsg);
      if (isBillingDepleted) {
        console.warn('Veo AI billing credits depleted (HTTP 402); waiting for AI Studio billing top-up.');
        return res.status(402).json({
          success: false,
          code: 'BILLING_REQUIRED',
          billingRequired: true,
          message:
            'Credits-ka Veo AI way dhammaadeen. Fadlan ku shubo AI Studio → Billing si aad fiidiyowyo cusub u samayso — inta ka horreysa fiidiyowyada diyaarka ah iyo 60/60 3D Live way shaqaynayaan.',
        });
      }
      const isSpendCap =
        errObj?.status === 429 ||
        errObj?.statusCode === 429 ||
        /monthly spending cap|rate-limited|resource_exhausted|429/i.test(rawMsg);
      if (isSpendCap) {
        console.warn('Veo AI project spend cap / rate limit reached (HTTP 429).');
        return res.status(429).json({
          success: false,
          code: 'SPEND_CAP_REACHED',
          billingRequired: true,
          message:
            'Xadka bisha ee AI Studio (Monthly Spend Cap) ayaa xannibay samaynta fiidiyowyada. Fadlan kordhi Spend Cap-ka AI Studio → Billing kadibna mar kale isku day.',
        });
      }
      console.error('Veo exercise video generation error:', redactSensitiveTokens(rawMsg));
      return res.status(502).json({
        success: false,
        message: redactSensitiveTokens(rawMsg).slice(0, 260) || 'Samaynta fiidiyowga Veo AI way fashilantay.',
      });
    }
  });

  // Public session-scoped message history endpoint (returns customer's own messages & real admin replies)
  app.get('/api/assistant/messages', rateLimitMiddleware('ai-messages', 40, 60_000), async (req, res) => {
    try {
      const rawSessionId = sanitizeText(req.query?.sessionId, 120);
      if (!rawSessionId || rawSessionId.length < 12) {
        return res.json({ success: true, handoffStatus: 'AI_ACTIVE', messages: [] });
      }
      const externalUserHash = sha256Hex(`web:${ASSISTANT_HASH_PEPPER}:${rawSessionId}`);
      const conversation = await db.get<{
        id: string;
        handoff_status: AiHandoffStatus;
        active_specialist: string;
        language: 'so' | 'en';
      }>(
        'SELECT id, handoff_status, active_specialist, language FROM ai_conversations WHERE channel = ? AND external_user_hash = ? LIMIT 1',
        ['web', externalUserHash],
      );
      if (!conversation) {
        return res.json({ success: true, handoffStatus: 'AI_ACTIVE', messages: [] });
      }
      const rows = await listAiMessagesForConversation(db, conversation.id, 40);
      const adminWaDigits = await resolveAdminWhatsAppDigits();
      const lastCustomerRow = [...rows].reverse().find((m) => m.sender_role === 'customer');
      const whatsappHandoffUrl = adminWaDigits
        ? buildLiveChatWhatsAppUrl(adminWaDigits, {
            reason: lastCustomerRow?.body?.slice(0, 260) || 'Waxaan u baahanahay caawimaad kooxda FitPlan ah.',
          })
        : '';
      return res.json({
        success: true,
        conversationId: conversation.id,
        handoffStatus: conversation.handoff_status,
        specialist: conversation.active_specialist,
        language: conversation.language,
        whatsappConfigured: Boolean(adminWaDigits),
        whatsappHandoffUrl,
        messages: rows
          .filter((m) => m.sender_role === 'customer' || m.sender_role === 'ai' || m.sender_role === 'admin')
          .map((m) => ({
            id: m.id,
            senderRole: m.sender_role,
            specialist: m.specialist || conversation.active_specialist || 'support',
            body: m.body,
            createdAt: m.created_at,
          })),
      });
    } catch (err) {
      console.error('AI assistant messages error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({
        success: false,
        message: 'Soo dejinta wada-hadalka way fashilantay.',
      });
    }
  });

  // Web AI Assistant chat endpoint (4 specialists, Somali default, grounded & rate-limited)
  app.post('/api/assistant/chat', rateLimitMiddleware('ai-chat', 25, 60_000), async (req, res) => {
    try {
      const message = String(req.body?.message ?? '').replace(/\0/g, '').trim();
      if (!message || message.length > 2000) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan qor fariin sax ah (1 ilaa 2000 xaraf).',
        });
      }

      const rawSessionId = sanitizeText(req.body?.sessionId, 120);
      const userKey = rawSessionId || `ip:${getClientIp(req)}`;
      const externalUserHash = sha256Hex(`web:${ASSISTANT_HASH_PEPPER}:${userKey}`);

      const customerContext = await buildVerifiedCustomerContextFromRequest(
        req,
        req.body?.passCode,
        req.body?.orderReferenceId,
      );

      const conversation = await ensureAiConversation(db, {
        id: `aic_${crypto.randomBytes(8).toString('hex')}`,
        channel: 'web',
        externalUserHash,
        passCode: customerContext.authenticated ? customerContext.passCode || '' : '',
        orderReferenceId:
          customerContext.authenticated ? customerContext.latestOrder?.referenceId || '' : '',
        language: req.body?.language === 'en' ? 'en' : 'so',
      });

      if (customerContext.authenticated) {
        await updateAiConversationState(db, conversation.id, {
          passCode: customerContext.passCode || conversation.pass_code || '',
          orderReferenceId:
            customerContext.latestOrder?.referenceId || conversation.order_reference_id || '',
        });
      }

      const priorRows = await listAiMessagesForConversation(db, conversation.id, 8);
      const history = priorRows
        .filter((m) => m.sender_role === 'customer' || m.sender_role === 'ai' || m.sender_role === 'admin')
        .map((m) => ({
          role: m.sender_role === 'customer' ? ('user' as const) : ('assistant' as const),
          text: m.body,
        }));

      await recordAiMessageIfAbsent(db, {
        id: `aim_${crypto.randomBytes(8).toString('hex')}`,
        conversationId: conversation.id,
        direction: 'inbound',
        senderRole: 'customer',
        language: req.body?.language === 'en' ? 'en' : 'so',
        body: message,
      });

      // If human agent has actively taken over, do not overwrite with automated AI replies
      if (conversation.handoff_status === 'HUMAN_HANDOFF') {
        const adminWaDigits = await resolveAdminWhatsAppDigits();
        const whatsappHandoffUrl = adminWaDigits
          ? buildLiveChatWhatsAppUrl(adminWaDigits, {
              customerName: customerContext.customerName || undefined,
              reason: message.slice(0, 260),
            })
          : '';
        const handoffNotice =
          conversation.language === 'en'
            ? 'A FitPlan human support agent has taken over this conversation. Your message has been recorded for our team.'
            : 'Qof ka tirsan kooxda taageerada FitPlan ayaa la wareegay wada-hadalkan. Fariintaada waa loo keydiyay kooxda.';
        return res.json({
          success: true,
          conversationId: conversation.id,
          handoffStatus: conversation.handoff_status,
          handoffActive: true,
          language: conversation.language,
          specialist: conversation.active_specialist,
          whatsappConfigured: Boolean(adminWaDigits),
          whatsappHandoffUrl,
          reply: handoffNotice,
        });
      }

      const biz = await getAssistantBusinessConfig();
      const result = await runFitPlanAssistantTurn({
        aiClient: assistantAiClient,
        message,
        language: req.body?.language,
        specialist: req.body?.specialist,
        history,
        businessConfig: biz,
        customerContext,
      });

      await updateAiConversationState(db, conversation.id, {
        language: result.language,
        activeSpecialist: result.specialist,
      });

      let serviceRequestId = conversation.service_request_id || '';
      if (result.handoffSuggested && conversation.handoff_status === 'AI_ACTIVE') {
        serviceRequestId = await createHumanHandoffServiceRequest({
          conversationId: conversation.id,
          channel: 'web',
          customerName: customerContext.customerName,
          passCode: customerContext.passCode,
          orderReferenceId: customerContext.latestOrder?.referenceId,
          reason: result.handoffReason || message.slice(0, 240),
        });
      }

      const adminWaDigits = await resolveAdminWhatsAppDigits();
      const whatsappHandoffUrl = adminWaDigits
        ? buildLiveChatWhatsAppUrl(adminWaDigits, {
            customerName: customerContext.customerName || undefined,
            requestId: serviceRequestId || undefined,
            reason: message.slice(0, 260),
          })
        : '';

      if (!result.ok) {
        const httpStatus = result.errorCode === 'ai_not_configured' ? 503 : 502;
        return res.status(httpStatus).json({
          success: false,
          errorCode: result.errorCode,
          conversationId: conversation.id,
          language: result.language,
          specialist: result.specialist,
          handoffSuggested: result.handoffSuggested,
          handoffStatus: result.handoffSuggested ? 'HUMAN_REQUESTED' : conversation.handoff_status,
          serviceRequestId: serviceRequestId || undefined,
          whatsappConfigured: Boolean(adminWaDigits),
          whatsappHandoffUrl,
          verifiedFacts: result.verifiedFacts,
          message: result.message,
        });
      }

      await recordAiMessageIfAbsent(db, {
        id: `aim_${crypto.randomBytes(8).toString('hex')}`,
        conversationId: conversation.id,
        direction: 'outbound',
        senderRole: 'ai',
        specialist: result.specialist,
        language: result.language,
        body: result.reply,
        groundedSources: result.groundedSources,
        handoffTriggered: result.handoffSuggested,
      });

      return res.json({
        success: true,
        conversationId: conversation.id,
        language: result.language,
        specialist: result.specialist,
        reply: result.reply,
        handoffSuggested: result.handoffSuggested,
        handoffStatus: result.handoffSuggested ? 'HUMAN_REQUESTED' : conversation.handoff_status,
        serviceRequestId: serviceRequestId || undefined,
        whatsappConfigured: Boolean(adminWaDigits),
        whatsappHandoffUrl,
        medicalSafetyNotice: result.medicalSafetyNotice,
        groundedSources: result.groundedSources,
        verifiedFacts: result.verifiedFacts,
      });
    } catch (err) {
      console.error('AI assistant chat error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({
        success: false,
        message: 'Cilad ayaa ku dhacday kaaliyaha AI. Fadlan mar kale isku day.',
      });
    }
  });

  // Explicit human support escalation endpoint (creates linked service_requests record)
  app.post('/api/assistant/handoff', rateLimitMiddleware('ai-handoff', 10, 60_000), async (req, res) => {
    try {
      const reason = sanitizeText(req.body?.reason, 480);
      if (!reason) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan qor sababta aad ugu baahan tahay caawinta kooxda taageerada.',
        });
      }
      const rawSessionId = sanitizeText(req.body?.sessionId, 120);
      const userKey = rawSessionId || `ip:${getClientIp(req)}`;
      const externalUserHash = sha256Hex(`web:${ASSISTANT_HASH_PEPPER}:${userKey}`);

      const customerContext = await buildVerifiedCustomerContextFromRequest(
        req,
        req.body?.passCode,
        req.body?.orderReferenceId,
      );

      const conversation = await ensureAiConversation(db, {
        id: `aic_${crypto.randomBytes(8).toString('hex')}`,
        channel: 'web',
        externalUserHash,
        passCode: customerContext.authenticated ? customerContext.passCode || '' : '',
        orderReferenceId:
          customerContext.authenticated ? customerContext.latestOrder?.referenceId || '' : '',
        language: req.body?.language === 'en' ? 'en' : 'so',
      });

      const requestId = await createHumanHandoffServiceRequest({
        conversationId: conversation.id,
        channel: 'web',
        customerName: customerContext.customerName || sanitizeText(req.body?.customerName, 80),
        passCode: customerContext.passCode,
        orderReferenceId: customerContext.latestOrder?.referenceId,
        reason,
      });

      await recordAiMessageIfAbsent(db, {
        id: `aim_${crypto.randomBytes(8).toString('hex')}`,
        conversationId: conversation.id,
        direction: 'inbound',
        senderRole: 'system',
        specialist: 'support',
        language: req.body?.language === 'en' ? 'en' : 'so',
        body: `Human support requested: ${reason}`,
        handoffTriggered: true,
      });

      const resolvedName =
        customerContext.customerName ||
        sanitizeText(req.body?.customerName, 80) ||
        'Macmiil';
      const supportWhatsappNumber = await resolveAdminWhatsAppDigits();
      const whatsappConfigured = Boolean(supportWhatsappNumber);
      const refLine = customerContext.latestOrder?.referenceId
        ? `Order: ${customerContext.latestOrder.referenceId}`
        : customerContext.passCode
          ? `Pass: ${customerContext.passCode}`
          : '';
      const whatsappSummary = [
        `FitPlan Live Chat — Codsi Qof Toos ah`,
        `Magaca: ${resolvedName}`,
        `Ref: ${requestId}`,
        refLine,
        `Sabab/Su’aal: ${reason}`,
      ].filter(Boolean).join('\n');

      const whatsappHandoffUrl = whatsappConfigured
        ? buildLiveChatWhatsAppUrl(supportWhatsappNumber, {
            customerName: resolvedName,
            requestId,
            refLine,
            reason,
          })
        : '';

      let whatsappForwarded = false;
      const waConfig = resolveWhatsAppConfig(process.env);
      if (whatsappConfigured && waConfig.configured) {
        try {
          const sendRes = await sendWhatsAppTextMessage({
            config: waConfig,
            to: supportWhatsappNumber,
            body: whatsappSummary,
          });
          whatsappForwarded = sendRes.ok;
          if (!sendRes.ok) {
            console.warn('WhatsApp handoff forward skipped:', sendRes.safeError);
          }
        } catch (waErr) {
          console.warn('WhatsApp handoff forward error:', redactSensitiveTokens(String(waErr)));
        }
      }

      return res.json({
        success: true,
        conversationId: conversation.id,
        requestId,
        handoffStatus: 'HUMAN_REQUESTED',
        whatsappConfigured,
        whatsappForwarded,
        whatsappHandoffUrl,
      });
    } catch (err) {
      console.error('AI assistant handoff error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({
        success: false,
        message: 'Gudbinta codsiga caawinta bini-aadamka way fashilantay.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // TRUE BACKGROUND WEB PUSH (VAPID) — Wakes closed phones with Haa / Maya
  // ---------------------------------------------------------------------------
  let vapidReadyPromise: Promise<{ publicKey: string }> | null = null;
  let pushSchedulerRunning = false;

  const ensureVapidConfig = async (): Promise<{ publicKey: string }> => {
    if (!vapidReadyPromise) {
      vapidReadyPromise = (async () => {
        let pub = String(process.env.VAPID_PUBLIC_KEY || '').trim();
        let priv = String(process.env.VAPID_PRIVATE_KEY || '').trim();
        if (!pub || !priv) {
          pub = String((await getSetting('webpush_vapid_public', '')) || '').trim();
          priv = String((await getSetting('webpush_vapid_private', '')) || '').trim();
        }
        if (!pub || !priv) {
          const keys = webpush.generateVAPIDKeys();
          pub = keys.publicKey;
          priv = keys.privateKey;
          await setSetting('webpush_vapid_public', pub);
          await setSetting('webpush_vapid_private', priv);
        }
        const contact = String(process.env.VAPID_CONTACT_EMAIL || 'mailto:support@fitplansomalia.com').trim();
        webpush.setVapidDetails(contact, pub, priv);
        return { publicKey: pub };
      })().catch((err) => {
        vapidReadyPromise = null;
        throw err;
      });
    }
    return vapidReadyPromise;
  };

  const isValidHttpsPushEndpoint = (raw: unknown): string | null => {
    const str = typeof raw === 'string' ? raw.trim() : '';
    if (!str || str.length > 2048) return null;
    try {
      const parsed = new URL(str);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
      return parsed.toString();
    } catch {
      return null;
    }
  };

  const parseHhmmToMinServer = (hhmm: unknown): number | null => {
    if (typeof hhmm !== 'string') return null;
    const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  };

  const getTzDateAndHhmmServer = (timezone: string): { dateIso: string; hhmm: string } => {
    const safeTz = timezone && timezone.length < 80 ? timezone : 'Africa/Mogadishu';
    const now = new Date();
    let dateIso = now.toISOString().slice(0, 10);
    let hhmm = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
    try {
      const dateParts = new Intl.DateTimeFormat('en-CA', {
        timeZone: safeTz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(now);
      const y = dateParts.find((p) => p.type === 'year')?.value;
      const mo = dateParts.find((p) => p.type === 'month')?.value;
      const d = dateParts.find((p) => p.type === 'day')?.value;
      if (y && mo && d) dateIso = `${y}-${mo}-${d}`;

      const timeParts = new Intl.DateTimeFormat('en-GB', {
        timeZone: safeTz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(now);
      const hhRaw = timeParts.find((p) => p.type === 'hour')?.value || '00';
      const hh = hhRaw === '24' ? '00' : hhRaw;
      const mm = timeParts.find((p) => p.type === 'minute')?.value || '00';
      hhmm = `${hh}:${mm}`;
    } catch {
      // fallback to UTC
    }
    return { dateIso, hhmm };
  };

  const isInQuietHoursServer = (
    nowMin: number,
    quietHours?: { enabled?: boolean; start?: string; end?: string },
  ): boolean => {
    if (!quietHours?.enabled) return false;
    const s = parseHhmmToMinServer(quietHours.start);
    const e = parseHhmmToMinServer(quietHours.end);
    if (s === null || e === null || s === e) return false;
    if (s < e) return nowMin >= s && nowMin < e;
    return nowMin >= s || nowMin < e;
  };

  interface ServerPushCandidate {
    dedupKey: string;
    title: string;
    body: string;
    category: 'water' | 'meal' | 'workout' | 'sleep' | 'sleep_wake';
    mealSlot?: string;
    yesTitle: string;
    noTitle: string;
  }

  const computeWakeTimeServer = (bedtime: string, targetHours: number): string => {
    const startMin = parseHhmmToMinServer(bedtime);
    if (startMin === null) return '06:00';
    const hrs = Math.max(4, Math.min(12, Number(targetHours) || 8));
    const wakeMin = (startMin + Math.round(hrs * 60)) % (24 * 60);
    const h = String(Math.floor(wakeMin / 60)).padStart(2, '0');
    const m = String(wakeMin % 60).padStart(2, '0');
    return `${h}:${m}`;
  };

  const evaluateServerPushReminders = (
    remindersRaw: unknown,
    language: 'so' | 'en',
    dateIso: string,
    currentHhmm: string,
    sentKeys: Record<string, string>,
  ): ServerPushCandidate[] => {
    if (!remindersRaw || typeof remindersRaw !== 'object') return [];
    const settings = remindersRaw as Record<string, unknown>;
    if (!settings.enabled || !settings.browserNotificationsEnabled) return [];
    const nowMin = parseHhmmToMinServer(currentHhmm);
    if (nowMin === null) return [];
    const so = language !== 'en';
    const out: ServerPushCandidate[] = [];

    // Sleep bedtime & wake-up alarm run even during quiet hours (bedtime/morning naturally touch quiet hours)
    const sleep = settings.sleep as
      | { enabled?: boolean; bedtime?: string; targetHours?: number; wakeTime?: string }
      | undefined;
    if (sleep?.enabled) {
      const bedtimeStr = String(sleep.bedtime || '22:00');
      const targetHrs = Math.max(4, Math.min(12, Number(sleep.targetHours) || 8));
      const wakeStr = String(sleep.wakeTime || computeWakeTimeServer(bedtimeStr, targetHrs));

      const wAlarmMin = parseHhmmToMinServer(wakeStr);
      if (wAlarmMin !== null && nowMin >= wAlarmMin && nowMin <= wAlarmMin + 5) {
        const dedupKey = `${dateIso}:sleep_wake:${wakeStr}`;
        if (!sentKeys[dedupKey]) {
          out.push({
            dedupKey,
            category: 'sleep_wake',
            title: so ? 'Alarm-kii Hurdada — Ma Soo Kacday?' : 'Sleep Alarm — Are You Awake?',
            body: so
              ? `Waqtigii soo kicidda (${wakeStr}) waa la gaaray. Riix Haa si nidaamku u kala jaro waqtiga aad xalay seexatay iyo hadda, ama dooro "Hore ayaan u soo kacay".`
              : `Wake-up time (${wakeStr}). Tap Yes to log exact hours from bedtime to now, or tap "Woke up earlier" to enter your wake time.`,
            yesTitle: so ? 'Haa, hadda soo kacay' : 'Yes, awake now',
            noTitle: so ? 'Hore ayaan u soo kacay' : 'Woke up earlier',
          });
        }
      }

      const sMin = parseHhmmToMinServer(bedtimeStr);
      if (sMin !== null && nowMin >= sMin && nowMin <= sMin + 5) {
        const dedupKey = `${dateIso}:sleep:${bedtimeStr}`;
        if (!sentKeys[dedupKey]) {
          out.push({
            dedupKey,
            category: 'sleep',
            title: so ? 'Waa Waqtiga Hurdada — Ma Seexanaysaa?' : 'Bedtime — Going to Sleep?',
            body: so
              ? `Waqtiga hurdada (${bedtimeStr}) waa la gaaray. Riix Haa si Alarm-ka (${wakeStr} · ${targetHrs} saac) uu kuugu diyaar noqdo.`
              : `It is bedtime (${bedtimeStr}). Tap Yes to set your ${wakeStr} (${targetHrs}h) wake-up alarm.`,
            yesTitle: so ? 'Haa, waan seexanayaa' : 'Yes, going to sleep',
            noTitle: so ? 'Maya, 20 daq kadib' : 'No, 20m later',
          });
        }
      }
    }

    if (isInQuietHoursServer(nowMin, settings.quietHours as { enabled?: boolean; start?: string; end?: string })) {
      return out;
    }

    // Meals
    if (Array.isArray(settings.meals)) {
      for (const rawMeal of settings.meals) {
        if (!rawMeal || typeof rawMeal !== 'object') continue;
        const m = rawMeal as Record<string, unknown>;
        if (!m.enabled) continue;
        const mMin = parseHhmmToMinServer(m.time);
        if (mMin === null || nowMin < mMin || nowMin > mMin + 5) continue;
        const slot = String(m.slotType || 'meal');
        const id = String(m.id || slot);
        const dedupKey = `${dateIso}:meal:${id}:${String(m.time)}`;
        if (sentKeys[dedupKey]) continue;
        const label = so
          ? String(m.labelSo || 'Cuntadaada')
          : String(m.labelEn || 'Your meal');
        out.push({
          dedupKey,
          category: 'meal',
          mealSlot: slot,
          title: so ? `Waqtigii ${label}!` : `Time for ${label}!`,
          body: so
            ? `Ma cuntay ${label} (${String(m.time)})? Riix Haa si aan u record gareyno ama Maya si aan gadaal kuugu xasuusinno.`
            : `Did you eat ${label} (${String(m.time)})? Tap Yes to log it or No to remind you later.`,
          yesTitle: so ? 'Haa, waan cunay' : 'Yes, ate it',
          noTitle: so ? 'Maya, gadaal' : 'No, later',
        });
      }
    }

    // Water
    const water = settings.water as { enabled?: boolean; intervalMinutes?: number; startTime?: string; endTime?: string } | undefined;
    if (water?.enabled) {
      const startMin = parseHhmmToMinServer(water.startTime) ?? 8 * 60;
      const endMin = parseHhmmToMinServer(water.endTime) ?? 21 * 60;
      const interval = Math.max(30, Math.min(360, Number(water.intervalMinutes) || 120));
      if (nowMin >= startMin && nowMin <= endMin) {
        const diff = nowMin - startMin;
        const rem = diff % interval;
        if (diff > 0 && rem >= 0 && rem <= 4) {
          const slotIdx = Math.floor(diff / interval);
          const dedupKey = `${dateIso}:water:${slotIdx}`;
          if (!sentKeys[dedupKey]) {
            out.push({
              dedupKey,
              category: 'water',
              title: so ? 'Biyo ma cabtay?' : 'Did you drink water?',
              body: so
                ? 'Cab hal koob oo biyo ah hadda. Riix Haa (+1 koob) si toos loogu record gareeyo ama Maya si 20 daq kadib laguu xasuusiyo.'
                : 'Have a glass of water now. Tap Yes (+1 cup) to record it or No to remind in 20 min.',
              yesTitle: so ? 'Haa, +1 koob' : 'Yes, +1 cup',
              noTitle: so ? 'Maya, gadaal' : 'No, later',
            });
          }
        }
      }
    }

    // Workout
    const workout = settings.workout as { enabled?: boolean; time?: string; leadMinutes?: number } | undefined;
    if (workout?.enabled) {
      const wMin = parseHhmmToMinServer(workout.time);
      const lead = Math.max(0, Math.min(60, Number(workout.leadMinutes) || 0));
      if (wMin !== null) {
        const triggerMin = Math.max(0, wMin - lead);
        if (nowMin >= triggerMin && nowMin <= triggerMin + 5) {
          const dedupKey = `${dateIso}:workout:${String(workout.time)}:${lead}`;
          if (!sentKeys[dedupKey]) {
            out.push({
              dedupKey,
              category: 'workout',
              title: so ? 'Waqtigii Jimicsiga!' : 'Workout Time!',
              body: so
                ? `Jimicsigaagu waa ${String(workout.time)}. Ma samaysay jimicsigaaga? Riix Haa ama Maya.`
                : `Your workout is at ${String(workout.time)}. Did you complete it? Tap Yes or No.`,
              yesTitle: so ? 'Haa, waan dhammeeyey' : 'Yes, done',
              noTitle: so ? 'Maya, gadaal' : 'No, later',
            });
          }
        }
      }
    }

    return out;
  };

  interface PushSubRow {
    endpoint_hash: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    pass_code: string;
    language: string;
    timezone: string;
    reminders_json: string;
    last_sent_keys_json: string;
  }

  const sendPushToSubscription = async (
    row: PushSubRow,
    candidate: ServerPushCandidate,
  ): Promise<'sent' | 'expired' | 'error'> => {
    await ensureVapidConfig();
    const payload = JSON.stringify({
      title: candidate.title,
      body: candidate.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: `fitplan-${candidate.category}`,
      requireInteraction: true,
      data: {
        category: candidate.category,
        mealSlot: candidate.mealSlot || '',
        dedupKey: candidate.dedupKey,
      },
      actions: [
        { action: 'yes', title: candidate.yesTitle },
        { action: 'no', title: candidate.noTitle },
      ],
    });
    try {
      await webpush.sendNotification(
        {
          endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
        },
        payload,
        { TTL: 3600 },
      );
      return 'sent';
    } catch (err: unknown) {
      const statusCode =
        err && typeof err === 'object' && 'statusCode' in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        await db.run('DELETE FROM push_subscriptions WHERE endpoint_hash = ?', [row.endpoint_hash]);
        return 'expired';
      }
      console.warn('Web push send failed:', statusCode || String(err));
      return 'error';
    }
  };

  const runBackgroundPushSchedulerTick = async (): Promise<void> => {
    if (pushSchedulerRunning) return;
    pushSchedulerRunning = true;
    try {
      const rows = await db.all<PushSubRow>(
        'SELECT endpoint_hash, endpoint, p256dh, auth, pass_code, language, timezone, reminders_json, last_sent_keys_json FROM push_subscriptions',
      );
      if (!rows || rows.length === 0) return;

      for (const row of rows) {
        try {
          const reminders = JSON.parse(row.reminders_json || '{}');
          const sentKeysRaw = JSON.parse(row.last_sent_keys_json || '{}');
          const sentKeys: Record<string, string> =
            sentKeysRaw && typeof sentKeysRaw === 'object' ? { ...sentKeysRaw } : {};
          const tz = row.timezone || 'Africa/Mogadishu';
          const { dateIso, hhmm } = getTzDateAndHhmmServer(tz);
          const lang: 'so' | 'en' = row.language === 'en' ? 'en' : 'so';

          const due = evaluateServerPushReminders(reminders, lang, dateIso, hhmm, sentKeys);
          if (due.length === 0) continue;

          const first = due[0];
          const status = await sendPushToSubscription(row, first);
          if (status === 'sent') {
            // Keep only recent keys (current day) to stay compact
            const nextKeys: Record<string, string> = {};
            for (const [k, v] of Object.entries(sentKeys)) {
              if (k.startsWith(dateIso)) nextKeys[k] = String(v);
            }
            nextKeys[first.dedupKey] = new Date().toISOString();
            await db.run(
              'UPDATE push_subscriptions SET last_sent_keys_json = ?, updated_at = ? WHERE endpoint_hash = ?',
              [JSON.stringify(nextKeys), new Date().toISOString(), row.endpoint_hash],
            );
          }
        } catch {
          // continue to next subscription safely
        }
      }
    } catch (err) {
      console.warn('Background push scheduler tick error:', redactSensitiveTokens(String(err)));
    } finally {
      pushSchedulerRunning = false;
    }
  };

  app.get('/api/push/public-key', rateLimitMiddleware('push-key', 60, 60_000), async (_req, res) => {
    try {
      const { publicKey } = await ensureVapidConfig();
      return res.json({ success: true, publicKey });
    } catch (err) {
      console.error('VAPID public-key error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'VAPID configuration unavailable.' });
    }
  });

  app.post('/api/push/subscribe', rateLimitMiddleware('push-sub', 30, 60_000), async (req, res) => {
    try {
      const sub = req.body?.subscription as
        | { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
        | undefined;
      const endpoint = isValidHttpsPushEndpoint(sub?.endpoint);
      const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh.trim() : '';
      const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth.trim() : '';
      if (!endpoint || !p256dh || !auth || p256dh.length > 255 || auth.length > 255) {
        return res.status(400).json({ success: false, message: 'Invalid push subscription payload.' });
      }

      const endpointHash = sha256Hex(endpoint);
      const language = req.body?.language === 'en' ? 'en' : 'so';
      const timezone = sanitizeText(req.body?.timezone, 80) || 'Africa/Mogadishu';
      const passCode = sanitizeText(req.body?.passCode, 80);
      const remindersObj =
        req.body?.reminders && typeof req.body.reminders === 'object' ? req.body.reminders : {};
      const remindersJson = JSON.stringify(remindersObj).slice(0, 12000);
      const nowIso = new Date().toISOString();

      const existing = await db.get<{ endpoint_hash: string }>(
        'SELECT endpoint_hash FROM push_subscriptions WHERE endpoint_hash = ?',
        [endpointHash],
      );
      if (existing) {
        await db.run(
          'UPDATE push_subscriptions SET endpoint = ?, p256dh = ?, auth = ?, pass_code = ?, language = ?, timezone = ?, reminders_json = ?, updated_at = ? WHERE endpoint_hash = ?',
          [endpoint, p256dh, auth, passCode, language, timezone, remindersJson, nowIso, endpointHash],
        );
      } else {
        await db.run(
          'INSERT INTO push_subscriptions (endpoint_hash, endpoint, p256dh, auth, pass_code, language, timezone, reminders_json, last_sent_keys_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [endpointHash, endpoint, p256dh, auth, passCode, language, timezone, remindersJson, '{}', nowIso, nowIso],
        );
      }

      await ensureVapidConfig();
      return res.json({ success: true });
    } catch (err) {
      console.error('Push subscribe error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Could not save push subscription.' });
    }
  });

  app.post('/api/push/unsubscribe', rateLimitMiddleware('push-unsub', 30, 60_000), async (req, res) => {
    try {
      const endpoint = isValidHttpsPushEndpoint(req.body?.endpoint);
      if (!endpoint) {
        return res.status(400).json({ success: false, message: 'Invalid endpoint.' });
      }
      const endpointHash = sha256Hex(endpoint);
      await db.run('DELETE FROM push_subscriptions WHERE endpoint_hash = ?', [endpointHash]);
      return res.json({ success: true });
    } catch (err) {
      console.error('Push unsubscribe error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Could not remove push subscription.' });
    }
  });

  app.post('/api/push/test', rateLimitMiddleware('push-test', 10, 60_000), async (req, res) => {
    try {
      const endpoint = isValidHttpsPushEndpoint(req.body?.endpoint);
      if (!endpoint) {
        return res.status(400).json({ success: false, message: 'Invalid endpoint.' });
      }
      const endpointHash = sha256Hex(endpoint);
      const row = await db.get<PushSubRow>(
        'SELECT endpoint_hash, endpoint, p256dh, auth, pass_code, language, timezone, reminders_json, last_sent_keys_json FROM push_subscriptions WHERE endpoint_hash = ?',
        [endpointHash],
      );
      if (!row) {
        return res.status(404).json({ success: false, message: 'Push subscription not found.' });
      }
      const so = req.body?.language !== 'en';
      const status = await sendPushToSubscription(row, {
        dedupKey: `test:${Date.now()}`,
        category: 'water',
        title: so ? 'Biyo ma cabtay?' : 'Did you drink water?',
        body: so
          ? 'Tijaabo True Background Push: Riix Haa (+1 koob) si toos loogu record gareeyo ama Maya.'
          : 'True Background Push test: Tap Yes (+1 cup) to record it or No.',
        yesTitle: so ? 'Haa, +1 koob' : 'Yes, +1 cup',
        noTitle: so ? 'Maya, gadaal' : 'No, later',
      });
      return res.json({ success: status === 'sent', status });
    } catch (err) {
      console.error('Push test error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Push test failed.' });
    }
  });

  let pushSchedulerTimer: NodeJS.Timeout | null = null;
  app.locals.startPushScheduler = () => {
    if (pushSchedulerTimer) return;
    pushSchedulerTimer = setInterval(() => {
      void runBackgroundPushSchedulerTick();
    }, 60_000);
    if (typeof pushSchedulerTimer.unref === 'function') {
      pushSchedulerTimer.unref();
    }
    // Kick off first check shortly after boot (non-blocking)
    setTimeout(() => {
      void runBackgroundPushSchedulerTick();
    }, 10_000).unref?.();
  };

  // Meta WhatsApp Cloud API GET webhook verification challenge
  app.get('/api/webhooks/whatsapp', (req, res) => {
    const waConfig = resolveWhatsAppConfig(process.env);
    const expectedVerifyToken = String(
      waConfig.configured ? waConfig.verifyToken : process.env.WHATSAPP_VERIFY_TOKEN || '',
    ).trim();

    const check = verifyMetaWebhookChallenge({
      mode: req.query?.['hub.mode'],
      verifyToken: req.query?.['hub.verify_token'],
      challenge: req.query?.['hub.challenge'],
      expectedVerifyToken,
    });

    if (!check.ok) {
      return res.status(check.status).json({
        success: false,
        reasonCode: check.reasonCode,
      });
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).send(check.challenge);
  });

  // Meta WhatsApp Cloud API POST webhook (HMAC-SHA256 raw-body verified + idempotent wamid dedupe)
  app.post('/api/webhooks/whatsapp', rateLimitMiddleware('wa-webhook', 120, 60_000), async (req, res) => {
    const waConfig = resolveWhatsAppConfig(process.env);
    if (!waConfig.configured) {
      return res.status(503).json({
        success: false,
        reasonCode: waConfig.reasonCode,
        message: 'Meta WhatsApp Cloud API is not configured on this server.',
      });
    }

    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const sigHeader = String(req.headers['x-hub-signature-256'] || '');
    const sigCheck = verifyMetaWebhookSignature({
      rawBody,
      signatureHeader: sigHeader,
      appSecret: waConfig.appSecret,
    });
    if (!sigCheck.valid) {
      return res.status(401).json({
        success: false,
        reasonCode: sigCheck.reasonCode,
        message: 'Invalid WhatsApp webhook signature.',
      });
    }

    const inboundMessages = extractWhatsAppInboundMessages(req.body, ASSISTANT_HASH_PEPPER);
    if (inboundMessages.length === 0) {
      // Delivery receipts, read statuses, reactions, or empty envelopes are acknowledged safely
      return res.status(200).json({ received: true, processed: 0, duplicates: 0, replied: 0 });
    }

    const biz = await getAssistantBusinessConfig();
    let processed = 0;
    let duplicates = 0;
    let replied = 0;
    let handoffs = 0;

    for (const msg of inboundMessages) {
      const conversation = await ensureAiConversation(db, {
        id: `aic_${crypto.randomBytes(8).toString('hex')}`,
        channel: 'whatsapp',
        externalUserHash: msg.userHash,
        customerPhoneMasked: msg.maskedFrom,
        language: 'so',
      });

      const recorded = await recordAiMessageIfAbsent(db, {
        id: `aim_${crypto.randomBytes(8).toString('hex')}`,
        conversationId: conversation.id,
        direction: 'inbound',
        senderRole: 'customer',
        language: conversation.language,
        body: msg.text,
        externalMessageId: msg.messageId,
      });

      if (!recorded.inserted) {
        duplicates++;
        continue;
      }
      processed++;

      // Skip automatic AI reply if a human agent has actively taken over this conversation
      if (conversation.handoff_status === 'HUMAN_HANDOFF') {
        continue;
      }

      const priorRows = await listAiMessagesForConversation(db, conversation.id, 8);
      const history = priorRows
        .filter((m) => m.external_message_id !== msg.messageId)
        .filter((m) => m.sender_role === 'customer' || m.sender_role === 'ai' || m.sender_role === 'admin')
        .map((m) => ({
          role: m.sender_role === 'customer' ? ('user' as const) : ('assistant' as const),
          text: m.body,
        }));

      // WhatsApp webhook does not carry verified pass tokens, so never expose private customer orders/passes
      const result = await runFitPlanAssistantTurn({
        aiClient: assistantAiClient,
        message: msg.text,
        history,
        businessConfig: biz,
        customerContext: { authenticated: false },
      });

      await updateAiConversationState(db, conversation.id, {
        language: result.language,
        activeSpecialist: result.specialist,
      });

      if (result.handoffSuggested && conversation.handoff_status === 'AI_ACTIVE') {
        await createHumanHandoffServiceRequest({
          conversationId: conversation.id,
          channel: 'whatsapp',
          customerName: msg.profileName,
          phoneMasked: msg.maskedFrom,
          reason: result.handoffReason || msg.text.slice(0, 240),
        });
        handoffs++;
      }

      const outboundText = result.ok
        ? result.reply
        : result.language === 'en'
          ? 'Our automated assistant is temporarily unavailable. Please reply "human" to speak with our FitPlan support team.'
          : 'Kaaliyaha AI si ku-meel-gaar ah ayuu u maqan yahay. Fadlan soo qor "qof bini-aadam" haddii aad u baahan tahay caawinta kooxda FitPlan.';

      const sendResult = await sendWhatsAppTextMessage({
        config: waConfig,
        to: msg.from,
        body: outboundText,
        fetchImpl: options?.whatsAppFetchImpl,
      });

      if (sendResult.ok) {
        replied++;
        await recordAiMessageIfAbsent(db, {
          id: `aim_${crypto.randomBytes(8).toString('hex')}`,
          conversationId: conversation.id,
          direction: 'outbound',
          senderRole: result.ok ? 'ai' : 'system',
          specialist: result.specialist,
          language: result.language,
          body: outboundText,
          externalMessageId: sendResult.messageId || null,
          groundedSources: result.ok ? result.groundedSources : undefined,
          handoffTriggered: result.handoffSuggested,
        });
      } else {
        console.error('WhatsApp outbound send failed:', sendResult.outcome, sendResult.safeError);
      }
    }

    return res.status(200).json({ received: true, processed, duplicates, replied, handoffs });
  });

  // Admin: list AI conversations (web + WhatsApp)
  app.get('/api/admin/assistant/conversations', requireAdmin, async (req, res) => {
    try {
      const rawChannel = String(req.query?.channel || '').trim().toLowerCase();
      const rawStatus = String(req.query?.status || '').trim().toUpperCase();
      const validChannel =
        rawChannel === 'web' || rawChannel === 'whatsapp'
          ? (rawChannel as AiConversationChannel)
          : undefined;
      const validStatus =
        rawStatus === 'AI_ACTIVE' ||
        rawStatus === 'HUMAN_REQUESTED' ||
        rawStatus === 'HUMAN_HANDOFF' ||
        rawStatus === 'RESOLVED'
          ? (rawStatus as AiHandoffStatus)
          : undefined;

      const conversations = await listAiConversationsForAdmin(db, {
        channel: validChannel,
        handoffStatus: validStatus,
        limit: Number(req.query?.limit) || 50,
      });

      return res.json({ success: true, conversations });
    } catch (err) {
      console.error('Admin list assistant conversations error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Soo kicinta wada-hadallada AI way fashilantay.' });
    }
  });

  // Admin: read transcript for one AI conversation
  app.get('/api/admin/assistant/conversations/:id/messages', requireAdmin, async (req, res) => {
    try {
      const conversationId = sanitizeText(req.params.id, 100);
      const conversation = await db.get(
        'SELECT * FROM ai_conversations WHERE id = ? LIMIT 1',
        [conversationId],
      );
      if (!conversation) {
        return res.status(404).json({ success: false, message: 'Wada-hadalkan lama helin.' });
      }
      const messages = await listAiMessagesForConversation(db, conversationId, Number(req.query?.limit) || 50);
      return res.json({ success: true, conversation, messages });
    } catch (err) {
      console.error('Admin get assistant messages error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Soo kicinta fariimaha way fashilantay.' });
    }
  });

  // Admin: send a human agent reply (takes over conversation as HUMAN_HANDOFF)
  app.post('/api/admin/assistant/conversations/:id/reply', requireAdmin, async (req, res) => {
    try {
      const conversationId = sanitizeText(req.params.id, 100);
      const body = String(req.body?.message ?? '').replace(/\0/g, '').trim().slice(0, 2000);
      if (!body) {
        return res.status(400).json({ success: false, message: 'Fadlan qor fariinta jawaabta.' });
      }
      const conversation = await db.get<{
        id: string;
        channel: AiConversationChannel;
        language: 'so' | 'en';
      }>('SELECT id, channel, language FROM ai_conversations WHERE id = ? LIMIT 1', [conversationId]);
      if (!conversation) {
        return res.status(404).json({ success: false, message: 'Wada-hadalkan lama helin.' });
      }

      let whatsappSent = false;
      let whatsappNote = '';
      if (conversation.channel === 'whatsapp' && typeof req.body?.recipientPhone === 'string' && req.body.recipientPhone.trim()) {
        const waConfig = resolveWhatsAppConfig(process.env);
        if (waConfig.configured) {
          const sendRes = await sendWhatsAppTextMessage({
            config: waConfig,
            to: req.body.recipientPhone.trim(),
            body,
            fetchImpl: options?.whatsAppFetchImpl,
          });
          whatsappSent = sendRes.ok;
          if (!sendRes.ok) whatsappNote = sendRes.outcome;
        } else {
          whatsappNote = waConfig.reasonCode;
        }
      }

      await updateAiConversationState(db, conversationId, {
        handoffStatus: 'HUMAN_HANDOFF',
      });

      const msgId = `aim_${crypto.randomBytes(8).toString('hex')}`;
      await recordAiMessageIfAbsent(db, {
        id: msgId,
        conversationId,
        direction: 'outbound',
        senderRole: 'admin',
        specialist: 'support',
        language: conversation.language,
        body,
      });

      return res.json({
        success: true,
        messageId: msgId,
        handoffStatus: 'HUMAN_HANDOFF',
        whatsappSent,
        whatsappNote: whatsappNote || undefined,
      });
    } catch (err) {
      console.error('Admin reply assistant conversation error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Dirista jawaabta maamulka way fashilantay.' });
    }
  });

  // Admin: update conversation handoff status
  app.post('/api/admin/assistant/conversations/:id/status', requireAdmin, async (req, res) => {
    try {
      const conversationId = sanitizeText(req.params.id, 100);
      const nextStatus = String(req.body?.status || '').trim().toUpperCase();
      if (
        nextStatus !== 'AI_ACTIVE' &&
        nextStatus !== 'HUMAN_REQUESTED' &&
        nextStatus !== 'HUMAN_HANDOFF' &&
        nextStatus !== 'RESOLVED'
      ) {
        return res.status(400).json({ success: false, message: 'Xaalad aan sax ahayn.' });
      }
      const exists = await db.get('SELECT id FROM ai_conversations WHERE id = ? LIMIT 1', [conversationId]);
      if (!exists) {
        return res.status(404).json({ success: false, message: 'Wada-hadalkan lama helin.' });
      }
      await updateAiConversationState(db, conversationId, {
        handoffStatus: nextStatus as AiHandoffStatus,
      });
      return res.json({ success: true, conversationId, handoffStatus: nextStatus });
    } catch (err) {
      console.error('Admin update assistant status error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Cusboonaysiinta xaaladda way fashilantay.' });
    }
  });

  // =========================================================================
  // 30-DAY FREE FITPLAN SOCIAL MEDIA CAMPAIGN (UNIQUE NUMBERS 0..500, 30 WINNERS)
  // =========================================================================
  const FREE30_CAMPAIGN_SLUG = 'free30';
  const FREE30_MIN_NUM = 0;
  const FREE30_MAX_NUM = 500;
  const FREE30_TOTAL_SLOTS = FREE30_MAX_NUM - FREE30_MIN_NUM + 1; // 501 numbers (0..500)
  const FREE30_WINNER_TARGET = 30;
  const FREE30_GOAL_LABELS: Record<string, string> = {
    loss: 'Miisaan Dhimis & Calool Yarayn',
    gain: 'Miisaan & Murqo Kordhin',
    lean: 'Jir Fudud & Adkeysi (Toning)',
    fitness: 'Fayoqab, Tamar & Caafimaad Guud',
    football: 'Xawaare & Ciyaaraha (Kubadda Cagta)',
  };

  function normalizeCampaignWhatsAppDigits(raw: unknown): string {
    const digits = String(raw || '').replace(/\D+/g, '');
    if (!digits) return '';
    if (digits.startsWith('00') && digits.length >= 11) {
      return digits.slice(2, 17);
    }
    if (digits.startsWith('252') && digits.length >= 11 && digits.length <= 13) {
      return digits;
    }
    if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 10) {
      const rest = digits.slice(1);
      if (/^(6[1-9]|7[0-9]|9[0-9])/.test(rest)) {
        return `252${rest}`;
      }
    }
    if (digits.length === 9 && /^(6[1-9]|7[0-9]|9[0-9])/.test(digits)) {
      return `252${digits}`;
    }
    if (digits.length >= 9 && digits.length <= 15) {
      return digits;
    }
    return '';
  }

  async function isFree30CampaignOpen(): Promise<boolean> {
    const raw = await getSetting('campaign_free30_open', '1');
    return raw !== '0';
  }

  async function getFree30TakenNumbers(): Promise<number[]> {
    const rows = await db.all<{ lucky_number: number }>(
      'SELECT lucky_number FROM free_campaign_entries WHERE campaign_slug = ? ORDER BY lucky_number ASC',
      [FREE30_CAMPAIGN_SLUG],
    );
    return rows
      .map((r) => Number(r.lucky_number))
      .filter((n) => Number.isInteger(n) && n >= FREE30_MIN_NUM && n <= FREE30_MAX_NUM);
  }

  // Public: read taken numbers (0..500) & open status ONLY — never exposes entrant PII
  app.get(
    '/api/campaign/free30/numbers',
    rateLimitMiddleware('campaign-free30-read', 90, 60 * 1000),
    async (_req, res) => {
      try {
        const [isOpen, takenNumbers, supportWaRaw] = await Promise.all([
          isFree30CampaignOpen(),
          getFree30TakenNumbers(),
          getSetting('support_whatsapp_number', ''),
        ]);
        const supportWhatsappDigits = sanitizeWhatsappNumber(supportWaRaw);
        return res.json({
          success: true,
          campaignSlug: FREE30_CAMPAIGN_SLUG,
          isOpen,
          minNumber: FREE30_MIN_NUM,
          maxNumber: FREE30_MAX_NUM,
          totalSlots: FREE30_TOTAL_SLOTS,
          winnerSlots: FREE30_WINNER_TARGET,
          takenCount: takenNumbers.length,
          remainingCount: Math.max(0, FREE30_TOTAL_SLOTS - takenNumbers.length),
          takenNumbers,
          supportWhatsappConfigured: isWhatsappSupportConfigured(supportWhatsappDigits),
        });
      } catch (err) {
        console.error('Campaign numbers read error:', redactSensitiveTokens(String(err)));
        return res.status(500).json({
          success: false,
          message: 'Soo dejinta lambarada banaan way fashilantay. Fadlan mar kale isku day.',
        });
      }
    },
  );

  // Public: submit campaign entry and atomically lock a unique number 0..500
  app.post(
    '/api/campaign/free30/register',
    rateLimitMiddleware('campaign-free30-register', 12, 10 * 60 * 1000),
    async (req, res) => {
      try {
        const isOpen = await isFree30CampaignOpen();
        if (!isOpen) {
          return res.status(403).json({
            success: false,
            code: 'CAMPAIGN_CLOSED',
            message: 'Is-diiwaangelinta ololaha 30 maalmood ee FitPlan Free ah hadda way xiran tahay.',
          });
        }

        const fullName = sanitizeText(req.body?.fullName, 120);
        const region = sanitizeText(req.body?.region, 80);
        const rawGoal = sanitizeText(req.body?.goal, 40).toLowerCase();
        const readyFor30Days = req.body?.readyFor30Days === true;
        const whatsappRaw = sanitizeText(req.body?.whatsappPhone, 32);
        const whatsappDigits = normalizeCampaignWhatsAppDigits(whatsappRaw);

        const rawNum = req.body?.luckyNumber;
        const parsedNum =
          typeof rawNum === 'number'
            ? rawNum
            : typeof rawNum === 'string' && /^\d{1,3}$/.test(rawNum.trim())
              ? Number(rawNum.trim())
              : NaN;

        if (fullName.length < 2) {
          return res.status(400).json({
            success: false,
            message: 'Fadlan qor magacaaga oo buuxa (ugu yaraan 2 xaraf).',
          });
        }
        if (region.length < 2) {
          return res.status(400).json({
            success: false,
            message: 'Fadlan dooro ama qor gobolka aad ku nooshahay.',
          });
        }
        if (!Object.prototype.hasOwnProperty.call(FREE30_GOAL_LABELS, rawGoal)) {
          return res.status(400).json({
            success: false,
            message: 'Fadlan dooro yoolkaaga (target-kaaga).',
          });
        }
        if (!readyFor30Days) {
          return res.status(400).json({
            success: false,
            message: 'Fadlan xaqiiji inaad diyaar u tahay inaad raacdo qorshaha 30-ka maalmood.',
          });
        }
        if (!whatsappDigits || whatsappDigits.length < 9 || whatsappDigits.length > 15) {
          return res.status(400).json({
            success: false,
            message: 'Fadlan geli lambar WhatsApp oo sax ah (tusaale: 0615XXXXXX ama +252615XXXXXX).',
          });
        }
        if (!Number.isInteger(parsedNum) || parsedNum < FREE30_MIN_NUM || parsedNum > FREE30_MAX_NUM) {
          return res.status(400).json({
            success: false,
            message: 'Fadlan dooro lambar sax ah oo u dhexeeya 0 ilaa 500.',
          });
        }

        const entryId = `cmp_${crypto.randomBytes(8).toString('hex')}`;
        const nowIso = new Date().toISOString();

        try {
          await db.run(
            `INSERT INTO free_campaign_entries (
              id, campaign_slug, full_name, region, goal, ready_for_30_days,
              whatsapp_raw, whatsapp_digits, lucky_number, whatsapp_auto_sent,
              is_winner, drawn_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, '', ?)`,
            [
              entryId,
              FREE30_CAMPAIGN_SLUG,
              fullName,
              region,
              rawGoal,
              1,
              whatsappRaw || `+${whatsappDigits}`,
              whatsappDigits,
              parsedNum,
              nowIso,
            ],
          );
        } catch (insertErr) {
          if (isUniqueConstraintError(insertErr)) {
            const existingByPhone = await db.get<{ lucky_number: number; full_name: string }>(
              'SELECT lucky_number, full_name FROM free_campaign_entries WHERE campaign_slug = ? AND whatsapp_digits = ? LIMIT 1',
              [FREE30_CAMPAIGN_SLUG, whatsappDigits],
            );
            if (existingByPhone) {
              return res.status(409).json({
                success: false,
                code: 'PHONE_ALREADY_REGISTERED',
                existingLuckyNumber: Number(existingByPhone.lucky_number),
                message: `Lambarkan WhatsApp horay ayaa loogu xareystay ololahan (Lambarkaagu waa #${existingByPhone.lucky_number}). Qof walba hal mar oo keliya ayuu ka qeyb geli karaa.`,
              });
            }
            const refreshedTaken = await getFree30TakenNumbers();
            return res.status(409).json({
              success: false,
              code: 'NUMBER_TAKEN',
              takenNumbers: refreshedTaken,
              message: `Lambarka #${parsedNum} qof kale ayaa hadda qabsaday! Fadlan dooro lambar kale oo banaan.`,
            });
          }
          throw insertErr;
        }

        const goalLabel = FREE30_GOAL_LABELS[rawGoal] || rawGoal;
        const confirmationMessageSo =
          `Salaam ${fullName}! Waxaad xareysatay ololaha 30 maalmood ee FitPlan Free ah.\n\n` +
          `Lambarkaaga: #${parsedNum}\n` +
          `Gobolka: ${region}\n` +
          `Yoolka: ${goalLabel}\n\n` +
          `Haddii aad ka mid noqoto 30-ka qof ee guuleysta, fariin ayaan halkan kugu soo direynaa.`;

        // Attempt real WhatsApp Cloud API push if configured in server environment
        let whatsappAutoSent = false;
        const waConfig = resolveWhatsAppConfig(process.env);
        if (waConfig.configured) {
          const sendRes = await sendWhatsAppTextMessage({
            config: waConfig,
            to: whatsappDigits,
            body: confirmationMessageSo,
            fetchImpl: options?.whatsAppFetchImpl,
          });
          if (sendRes.ok) {
            whatsappAutoSent = true;
            await db.run('UPDATE free_campaign_entries SET whatsapp_auto_sent = 1 WHERE id = ?', [entryId]);
          } else {
            console.warn('Campaign WhatsApp auto-send skipped/failed:', sendRes.outcome);
          }
        }

        // Build safe 1-tap WhatsApp confirmation link (fallback & ticket verification)
        const supportWaRaw = await getSetting('support_whatsapp_number', '');
        const supportWaDigits = sanitizeWhatsappNumber(supportWaRaw);
        const entrantVerifyMsg =
          `Salaam FitPlan! Waxaan xareystay ololaha 30 maalmood ee FitPlan Free ah.\n` +
          `Magaca: ${fullName}\n` +
          `Gobolka: ${region}\n` +
          `Yoolka: ${goalLabel}\n` +
          `Lambarkayga Nasiibka: #${parsedNum}`;
        const whatsappConfirmUrl = isWhatsappSupportConfigured(supportWaDigits)
          ? `https://wa.me/${supportWaDigits}?text=${encodeURIComponent(entrantVerifyMsg)}`
          : `https://wa.me/?text=${encodeURIComponent(confirmationMessageSo)}`;

        const updatedTaken = await getFree30TakenNumbers();

        return res.status(201).json({
          success: true,
          entry: {
            id: entryId,
            fullName,
            region,
            goal: rawGoal,
            goalLabel,
            luckyNumber: parsedNum,
            whatsappMasked: maskPhone(whatsappDigits),
            createdAt: nowIso,
          },
          confirmationMessageSo,
          whatsappAutoSent,
          whatsappConfirmUrl,
          takenCount: updatedTaken.length,
          remainingCount: Math.max(0, FREE30_TOTAL_SLOTS - updatedTaken.length),
          takenNumbers: updatedTaken,
        });
      } catch (err) {
        console.error('Campaign register error:', redactSensitiveTokens(String(err)));
        return res.status(500).json({
          success: false,
          message: 'Diiwaangelinta way fashilantay. Fadlan mar kale isku day.',
        });
      }
    },
  );

  // Admin: list all 30-day Free Campaign entrants, stats & winners
  app.get('/api/admin/campaign/free30', requireAdmin, async (_req, res) => {
    try {
      const [isOpen, rows, supportWaRaw] = await Promise.all([
        isFree30CampaignOpen(),
        db.all<{
          id: string;
          full_name: string;
          region: string;
          goal: string;
          ready_for_30_days: number;
          whatsapp_raw: string;
          whatsapp_digits: string;
          lucky_number: number;
          whatsapp_auto_sent: number;
          is_winner: number;
          drawn_at: string;
          created_at: string;
        }>(
          `SELECT id, full_name, region, goal, ready_for_30_days, whatsapp_raw, whatsapp_digits,
                  lucky_number, whatsapp_auto_sent, is_winner, drawn_at, created_at
           FROM free_campaign_entries
           WHERE campaign_slug = ?
           ORDER BY is_winner DESC, created_at DESC`,
          [FREE30_CAMPAIGN_SLUG],
        ),
        getSetting('support_whatsapp_number', ''),
      ]);

      const byRegion: Record<string, number> = {};
      const byGoal: Record<string, number> = {};
      let winnersCount = 0;

      const entries = rows.map((r) => {
        const isWinner = Number(r.is_winner) === 1;
        if (isWinner) winnersCount++;
        const reg = r.region || 'Lama sheegin';
        byRegion[reg] = (byRegion[reg] || 0) + 1;
        const g = r.goal || 'fitness';
        byGoal[g] = (byGoal[g] || 0) + 1;

        return {
          id: r.id,
          fullName: r.full_name,
          region: r.region,
          goal: r.goal,
          goalLabel: FREE30_GOAL_LABELS[r.goal] || r.goal,
          readyFor30Days: Number(r.ready_for_30_days) === 1,
          whatsappRaw: r.whatsapp_raw,
          whatsappDigits: r.whatsapp_digits,
          luckyNumber: Number(r.lucky_number),
          whatsappAutoSent: Number(r.whatsapp_auto_sent) === 1,
          isWinner,
          drawnAt: r.drawn_at || '',
          createdAt: r.created_at,
        };
      });

      const waConfig = resolveWhatsAppConfig(process.env);

      return res.json({
        success: true,
        isOpen,
        totalSlots: FREE30_TOTAL_SLOTS,
        winnerSlots: FREE30_WINNER_TARGET,
        whatsappApiConfigured: waConfig.configured,
        supportWhatsappNumber: sanitizeWhatsappNumber(supportWaRaw),
        stats: {
          totalEntries: entries.length,
          remainingSlots: Math.max(0, FREE30_TOTAL_SLOTS - entries.length),
          winnersCount,
          byRegion,
          byGoal,
        },
        entries,
      });
    } catch (err) {
      console.error('Admin campaign list error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({
        success: false,
        message: 'Soo dejinta xogta ololaha way fashilantay.',
      });
    }
  });

  // Admin: open or close the campaign form
  app.post('/api/admin/campaign/free30/status', requireAdmin, async (req, res) => {
    try {
      const nextOpen = req.body?.isOpen === true;
      await setSetting('campaign_free30_open', nextOpen ? '1' : '0');
      return res.json({
        success: true,
        isOpen: nextOpen,
        message: nextOpen
          ? 'Ololaha 30-ka maalmood hadda waa FURAN yahay.'
          : 'Ololaha 30-ka maalmood hadda waa XIRAN yahay.',
      });
    } catch (err) {
      console.error('Admin campaign status error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Beddelka xaaladda ololaha wuu fashilmay.' });
    }
  });

  // Admin: cryptographically fair random draw for up to 30 winners
  app.post('/api/admin/campaign/free30/draw', requireAdmin, async (req, res) => {
    try {
      const resetExisting = req.body?.resetExisting === true;
      const requestedCount = Math.max(
        1,
        Math.min(FREE30_WINNER_TARGET, Math.round(Number(req.body?.count) || FREE30_WINNER_TARGET)),
      );
      const nowIso = new Date().toISOString();

      const result = await db.transaction(async (tx) => {
        if (resetExisting) {
          await tx.run(
            `UPDATE free_campaign_entries SET is_winner = 0, drawn_at = '' WHERE campaign_slug = ?`,
            [FREE30_CAMPAIGN_SLUG],
          );
        }

        const existingWinners = await tx.all<{ id: string }>(
          'SELECT id FROM free_campaign_entries WHERE campaign_slug = ? AND is_winner = 1',
          [FREE30_CAMPAIGN_SLUG],
        );
        const slotsNeeded = Math.max(0, requestedCount - existingWinners.length);

        if (slotsNeeded === 0) {
          return { drawnCount: 0, totalWinners: existingWinners.length };
        }

        const candidates = await tx.all<{ id: string; lucky_number: number }>(
          'SELECT id, lucky_number FROM free_campaign_entries WHERE campaign_slug = ? AND is_winner = 0',
          [FREE30_CAMPAIGN_SLUG],
        );

        // Cryptographically fair Fisher-Yates shuffle
        const pool = [...candidates];
        for (let i = pool.length - 1; i > 0; i--) {
          const j = crypto.randomInt(0, i + 1);
          const tmp = pool[i];
          pool[i] = pool[j];
          pool[j] = tmp;
        }

        const picked = pool.slice(0, slotsNeeded);
        for (const winner of picked) {
          await tx.run(
            'UPDATE free_campaign_entries SET is_winner = 1, drawn_at = ? WHERE id = ?',
            [nowIso, winner.id],
          );
        }

        return {
          drawnCount: picked.length,
          totalWinners: existingWinners.length + picked.length,
        };
      });

      return res.json({
        success: true,
        ...result,
        message:
          result.drawnCount > 0
            ? `Qori-tuurka si cadaalad ah ayuu u dhacay: ${result.drawnCount} guuleyste cusub ayaa la doortay (Wadarta guuleystayaasha: ${result.totalWinners}/${FREE30_WINNER_TARGET}).`
            : `Guuleystayaasha (${result.totalWinners}/${FREE30_WINNER_TARGET}) horay ayaa loo doortay.`,
      });
    } catch (err) {
      console.error('Admin campaign draw error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Qori-tuurka guuleystayaasha wuu fashilmay.' });
    }
  });

  // Admin: manually toggle a single entrant's winner status
  app.post('/api/admin/campaign/free30/entries/:id/winner', requireAdmin, async (req, res) => {
    try {
      const entryId = sanitizeText(req.params.id, 100);
      const nextWinner = req.body?.isWinner === true;
      const existing = await db.get<{ id: string; is_winner: number }>(
        'SELECT id, is_winner FROM free_campaign_entries WHERE id = ? AND campaign_slug = ? LIMIT 1',
        [entryId, FREE30_CAMPAIGN_SLUG],
      );
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Qofkan lama helin.' });
      }
      if (nextWinner && Number(existing.is_winner) !== 1) {
        const countRow = await db.get<{ cnt: number }>(
          'SELECT COUNT(*) AS cnt FROM free_campaign_entries WHERE campaign_slug = ? AND is_winner = 1',
          [FREE30_CAMPAIGN_SLUG],
        );
        if (Number(countRow?.cnt || 0) >= FREE30_WINNER_TARGET) {
          return res.status(400).json({
            success: false,
            message: `Hore waxaa loo buuxiyey ${FREE30_WINNER_TARGET} guuleyste. Ka saar hal guuleyste marka hore haddii aad rabto inaad qof kale ku beddesho.`,
          });
        }
      }
      await db.run(
        'UPDATE free_campaign_entries SET is_winner = ?, drawn_at = ? WHERE id = ?',
        [nextWinner ? 1 : 0, nextWinner ? new Date().toISOString() : '', entryId],
      );
      return res.json({ success: true, id: entryId, isWinner: nextWinner });
    } catch (err) {
      console.error('Admin campaign toggle winner error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Cusboonaysiinta guuleystaha way fashilantay.' });
    }
  });

  // Admin: delete an invalid/spam entry (frees up its number 0..500)
  app.delete('/api/admin/campaign/free30/entries/:id', requireAdmin, async (req, res) => {
    try {
      const entryId = sanitizeText(req.params.id, 100);
      const del = await db.run(
        'DELETE FROM free_campaign_entries WHERE id = ? AND campaign_slug = ?',
        [entryId, FREE30_CAMPAIGN_SLUG],
      );
      if (del.changes === 0) {
        return res.status(404).json({ success: false, message: 'Qofkan lama helin.' });
      }
      return res.json({ success: true, message: 'Diiwaanka waa la tirtiray lambarkuna wuu bannaanaaday.' });
    } catch (err) {
      console.error('Admin campaign delete error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Tirtiridda way fashilantay.' });
    }
  });

  // Admin: batch push winner notifications if Meta WhatsApp Cloud API is configured
  app.post('/api/admin/campaign/free30/notify-winners', requireAdmin, async (_req, res) => {
    try {
      const waConfig = resolveWhatsAppConfig(process.env);
      if (!waConfig.configured) {
        return res.status(400).json({
          success: false,
          code: 'WHATSAPP_API_NOT_CONFIGURED',
          message:
            'Meta WhatsApp Cloud API weli lama xirin. Fadlan adeegso badhanka WhatsApp ee ku hor yaalla guuleyste kasta (1-taabasho).',
        });
      }

      const winners = await db.all<{
        id: string;
        full_name: string;
        whatsapp_digits: string;
        lucky_number: number;
      }>(
        'SELECT id, full_name, whatsapp_digits, lucky_number FROM free_campaign_entries WHERE campaign_slug = ? AND is_winner = 1',
        [FREE30_CAMPAIGN_SLUG],
      );

      let sent = 0;
      let failed = 0;
      for (const w of winners) {
        const msg =
          `Hambalyo ${w.full_name}! 🎉\n\n` +
          `Lambarkaaga #${w.lucky_number} wuxuu ka mid noqday 30-ka qof ee ku guuleystay ololaha 30 maalmood ee FitPlan Free ah!\n\n` +
          `Fadlan noogu soo jawaab fariintan si aan kuugu furno qorshahaaga 30-ka maalmood oo bilaash ah.`;
        const resSend = await sendWhatsAppTextMessage({
          config: waConfig,
          to: w.whatsapp_digits,
          body: msg,
          fetchImpl: options?.whatsAppFetchImpl,
        });
        if (resSend.ok) sent++;
        else failed++;
      }

      return res.json({
        success: true,
        sent,
        failed,
        message: `Fariinta guusha waxaa si toos ah loogu diray ${sent} guuleyste${failed > 0 ? ` (${failed} way fashilmeen)` : ''}.`,
      });
    } catch (err) {
      console.error('Admin campaign notify winners error:', redactSensitiveTokens(String(err)));
      return res.status(500).json({ success: false, message: 'Dirista fariimaha guuleystayaasha way fashilantay.' });
    }
  });

  return { app, db };
}

export async function startServer() {
  const PORT = process.env.PORT || 3000;
  const { app } = await createFitPlanApp();
  const httpServer = http.createServer(app);

  // Setup Vite middleware in development or serve static files in production
  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed?.code) {
            return next();
          }
          const patched = transformed.code
            .replace(
              /\btransport\.connect\s*\(\s*createHMRHandler\s*\(\s*handleMessage\s*\)\s*\)\s*;?/,
              '/* HMR WebSocket disabled */'
            )
            .replace(
              /throw\s+new\s+Error\s*\(\s*["']send was called before connect["']\s*\)\s*;?/,
              'return; /* HMR disabled */'
            );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.send(patched);
        } catch {
          next();
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const distIndexPath = path.resolve(distPath, 'index.html');
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('sw-notifications.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      if (fs.existsSync(distIndexPath)) {
        res.sendFile(distIndexPath);
      } else {
        res.status(500).send('Application build missing. Run npm run build first.');
      }
    });
  }

  httpServer.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`FitPlan server running on port ${PORT}`);
    if (typeof app.locals?.startPushScheduler === 'function') {
      app.locals.startPushScheduler();
    }
  });
}

if (process.env.FITPLAN_NO_LISTEN !== '1' && process.env.NODE_ENV !== 'test') {
  startServer();
}

