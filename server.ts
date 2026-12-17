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
import { createFitPlanDb } from './db';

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
  sender_phone: string;
  receiver_number: string;
  customer_note: string;
  goal: string;
  external_tx_id: string;
  status: 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED';
  rejection_reason: string;
  verified_by: string;
  referral_code?: string;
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

async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;
  const db = await createFitPlanDb(__dirname);

  app.use(express.json({ limit: '256kb' }));

  const apiKey = process.env.GEMINI_API_KEY;
  const ai = apiKey
    ? new GoogleGenAI({
        apiKey,
        httpOptions: {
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

  async function generateUniquePassCode(): Promise<string> {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 10; attempt++) {
      const bytes = crypto.randomBytes(8);
      let code = 'FP-';
      for (let i = 0; i < 8; i++) {
        code += alphabet[bytes[i] % alphabet.length];
      }
      const existing = await db.get('SELECT pass_code FROM plan_passes WHERE pass_code = ?', [code]);
      if (!existing) return code;
    }
    return `FP-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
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
      out[String(dayNum)] = {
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
      };
    }
    try {
      if (JSON.stringify(out).length > 64000) return null;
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
    incomingProfile?: Record<string, unknown> | null
  ): Promise<PlanPassRow | null> {
    if (!order || order.status !== 'APPROVED') return null;
    const existing = await db.get<PlanPassRow>(
      'SELECT * FROM plan_passes WHERE order_reference_id = ?',
      [order.reference_id]
    );

    const now = new Date().toISOString();

    if (existing) {
      if (incomingProfile && Object.keys(incomingProfile).length > 0) {
        const serialized = JSON.stringify(incomingProfile);
        await db.run('UPDATE plan_passes SET profile_json = ?, updated_at = ? WHERE pass_code = ?', [
          serialized,
          now,
          existing.pass_code,
        ]);
        existing.profile_json = serialized;
        existing.updated_at = now;
      }
      return existing;
    }

    const tier = PLAN_TIERS_SERVER[order.plan_id] || PLAN_TIERS_SERVER['3m'];
    const passCode = await generateUniquePassCode();
    const startDate = order.updated_at && Number.isFinite(Date.parse(order.updated_at)) ? new Date(order.updated_at) : new Date();
    const expiresDate = new Date(startDate.getTime() + tier.totalDays * 86400000);
    const maxRecalibrations = Math.max(2, tier.months * 2);

    let profileJson = '{}';
    if (incomingProfile && Object.keys(incomingProfile).length > 0) {
      profileJson = JSON.stringify(incomingProfile);
    } else if (order.profile_snapshot && order.profile_snapshot.length > 2) {
      profileJson = order.profile_snapshot;
    }

    await db.run(
      `INSERT INTO plan_passes (
        pass_code, order_reference_id, plan_id, total_days, customer_name, goal,
        profile_json, started_at, expires_at, recalibrations_used, max_recalibrations,
        last_recalibrated_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, '', ?, ?)`,
      [
        passCode,
        order.reference_id,
        order.plan_id,
        tier.totalDays,
        order.customer_name,
        order.goal || '',
        profileJson,
        startDate.toISOString(),
        expiresDate.toISOString(),
        maxRecalibrations,
        now,
        now,
      ]
    );

    return (await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [passCode])) || null;
  }

  async function buildPassPayload(req: Request, pass: PlanPassRow) {
    const origin = getPublicOrigin(req);
    const checkinUrl = `${origin}/checkin/${encodeURIComponent(pass.pass_code)}`;
    const qrDataUrl = await QRCode.toDataURL(checkinUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0F1E2E', light: '#FFFFFF' },
    });
    const remainingDays = computeRemainingDays(pass.expires_at, pass.total_days);
    const isExpired = remainingDays <= 0;
    const maxRecal = Number(pass.max_recalibrations) || 6;
    const usedRecal = Number(pass.recalibrations_used) || 0;
    const tier = PLAN_TIERS_SERVER[pass.plan_id] || PLAN_TIERS_SERVER['3m'];

    return {
      passCode: pass.pass_code,
      orderReferenceId: pass.order_reference_id,
      planId: pass.plan_id,
      planLabel: tier.label,
      customerName: pass.customer_name,
      goal: pass.goal,
      totalDays: pass.total_days,
      remainingDays,
      isExpired,
      startedAt: pass.started_at,
      expiresAt: pass.expires_at,
      recalibrationsUsed: usedRecal,
      maxRecalibrations: maxRecal,
      recalibrationsRemaining: Math.max(0, maxRecal - usedRecal),
      lastRecalibratedAt: pass.last_recalibrated_at,
      checkinUrl,
      qrDataUrl,
    };
  }

  async function getSetting(key: string, fallback = ''): Promise<string> {
    const row = await db.get<{ value: string }>('SELECT `value` FROM app_settings WHERE `key` = ?', [key]);
    return row ? row.value : fallback;
  }

  async function setSetting(key: string, value: string): Promise<void> {
    await db.upsertSetting(key, value, new Date().toISOString());
  }

  function getEvcApiConfig() {
    const apiUrl = (process.env.EVC_API_URL || '').trim();
    const merchantUid = (process.env.EVC_MERCHANT_UID || '').trim();
    const apiUserId = (process.env.EVC_API_USER_ID || '').trim();
    const evcApiKey = (process.env.EVC_API_KEY || '').trim();
    const configured = Boolean(apiUrl && merchantUid && apiUserId && evcApiKey && isSafeExternalApiUrl(apiUrl));
    return { configured, apiUrl, merchantUid, apiUserId, evcApiKey };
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
        started_at: now,
        last_active_at: now,
      });

      res.json({ success: true });
    } catch (err) {
      console.error('Visitor analytics ingest error:', err);
      res.status(500).json({ success: false });
    }
  });

  // Public payment config (no secrets exposed)
  app.get('/api/public/payment-config', async (_req, res) => {
    try {
      const receiverNumber = await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101'));
      const edahabNumber = await getSetting('edahab_number', '0650000101');
      const premierWalletNumber = await getSetting('premier_wallet_number', '0630000101');
      const merchantName = await getSetting('manual_merchant_name', 'FitPlan Somalia');
      const supportPhone = await getSetting('support_phone', receiverNumber);
      const supportHours = await getSetting('support_hours', 'Sabti – Khamiis · 08:00 AM – 09:00 PM');
      const evcConfig = getEvcApiConfig();
      res.json({
        success: true,
        receiverNumber,
        edahabNumber,
        premierWalletNumber,
        merchantName,
        supportPhone,
        supportHours,
        evcApiConfigured: evcConfig.configured,
        plans: PLAN_TIERS_SERVER
      });
    } catch (err) {
      console.error('Payment config error:', err);
      res.status(500).json({ success: false, message: 'Soo dejinta xogta bixinta way fashilantay.' });
    }
  });

  // AI Plan Generation
  app.post('/api/generate-plan', async (req, res) => {
    try {
      const { profile, goal, health, diet, planId } = req.body || {};
      const selectedTier = PLAN_TIERS_SERVER[String(planId || '3m')] || PLAN_TIERS_SERVER['3m'];

      if (!ai) {
        return res.json({
          success: true,
          isAi: false,
          message: 'API Key not found. Using science-calibrated FitPlan template.',
          planData: generateFallbackPlan(profile, goal, health, diet, selectedTier.totalDays)
        });
      }

      const prompt = `
You are an expert clinical nutritionist and sports fitness trainer. Create a personalized ${selectedTier.totalDays}-Day FitPlan in Somali for the following user profile:
- Name: ${profile?.name || 'Macmiil'}
- Age: ${profile?.age || 28}, Height: ${profile?.height || 175}cm, Weight: ${profile?.weight || 75}kg, Daily Activity/Job: ${profile?.job || 'moderate'}
- Goal: ${goal?.type || 'lean'} (lean, loss, footballer, or gain)
- Health & Equipment: Conditions: ${health?.joints || 'none'}, Location: ${health?.location || 'home'}
- Diet Preferences: Morning: ${diet?.morning || ''}, Lunch: ${diet?.lunch || ''}, Dinner: ${diet?.dinner || ''}, Avoid: ${diet?.avoid || ''}

Return valid JSON only with structure:
{
  "summary": "Short encouraging intro in Somali",
  "targetCalories": 2200,
  "macros": { "protein": "155g", "carbs": "210g", "fats": "62g", "fiber": "30g" },
  "avoidList": ["Sonkorta cad", "Soodhaha"],
  "days": [
    {
      "day": 1,
      "title": "Maalinta 1: Aasaaska iyo Dhismaha",
      "workout": "35 mins tababar + core",
      "workoutCals": 320,
      "meals": { "morning": "...", "lunch": "...", "dinner": "..." },
      "mealCals": 2200
    }
  ]
}
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        }
      });

      const text = response.text;
      const parsed = JSON.parse(text || '{}');

      res.json({
        success: true,
        isAi: true,
        planData: parsed
      });
    } catch (error: any) {
      console.error('Gemini AI error:', error);
      const selectedTier = PLAN_TIERS_SERVER[String(req.body?.planId || '3m')] || PLAN_TIERS_SERVER['3m'];
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to generate plan',
        planData: generateFallbackPlan(req.body?.profile, req.body?.goal, req.body?.health, req.body?.diet, selectedTier.totalDays)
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

  // Hormuud EVC Plus API Checkout Endpoint
  app.post('/api/payments/hormuud/evc-pay', async (req, res) => {
    try {
      const { phone, planId, customerName, goal, profileSnapshot, refCode } = req.body || {};
      const cleanPhone = sanitizePhone(phone);
      const planKey = String(planId || '3m');
      const canonicalTier = PLAN_TIERS_SERVER[planKey];

      if (!canonicalTier) {
        return res.status(400).json({
          success: false,
          message: 'Xirmada la doortay ma saxna.'
        });
      }

      if (!cleanPhone || cleanPhone.length < 7 || cleanPhone.length > 15) {
        return res.status(400).json({
          success: false,
          message: 'Fadlan geli lambar telefoon oo sax ah (tusaale: 252615XXXXXX).'
        });
      }

      const safeName = sanitizeText(customerName, 100) || 'Macmiilka FitPlan';
      const safeGoal = sanitizeText(goal, 40);
      const safeRefCode = sanitizeReferralCode(refCode);
      const cleanProfile = sanitizeProfileSnapshot(profileSnapshot);
      const profileJsonStr = cleanProfile ? JSON.stringify(cleanProfile) : '{}';
      const numericAmount = canonicalTier.priceUsd;
      const receiverNumber = await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101'));
      const referenceId = `EVC-${canonicalTier.months}M-${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
      const orderId = crypto.randomUUID();
      const now = new Date().toISOString();

      const evcConfig = getEvcApiConfig();

      if (evcConfig.configured) {
        const evcResponse = await fetch(evcConfig.apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': evcConfig.evcApiKey
          },
          body: JSON.stringify({
            schemaVersion: '1.0',
            requestId: referenceId,
            timestamp: now,
            channelName: 'WEB',
            serviceName: 'API_PURCHASE',
            serviceParams: {
              merchantUid: evcConfig.merchantUid,
              apiUserId: evcConfig.apiUserId,
              apiKey: evcConfig.evcApiKey,
              paymentMethod: 'MWALLET_ACCOUNT',
              payerInfo: { accountNo: cleanPhone },
              transactionInfo: {
                referenceId,
                invoiceId: referenceId,
                amount: numericAmount,
                currency: 'USD',
                description: `FitPlan ${canonicalTier.label}`
              }
            }
          })
        });

        const evcData: any = await evcResponse.json().catch(() => ({}));
        const approved = evcData?.responseCode === '2001' || evcData?.params?.state === 'APPROVED' || evcData?.approved === true;
        const txId = sanitizeText(evcData?.params?.transactionId || evcData?.transactionId || referenceId, 80);
        const orderStatus: PaymentOrderRow['status'] = approved ? 'APPROVED' : 'PENDING_VERIFICATION';

        await db.run(
          `INSERT INTO payment_orders (
            id, reference_id, plan_id, amount_usd, payment_method, customer_name,
            sender_phone, receiver_number, customer_note, goal, external_tx_id,
            status, rejection_reason, verified_by, profile_snapshot, referral_code, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'evc_api', ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?)`,
          [
            orderId,
            referenceId,
            planKey,
            numericAmount,
            safeName,
            cleanPhone,
            receiverNumber,
            'Hormuud EVC API Checkout',
            safeGoal,
            txId,
            orderStatus,
            approved ? 'EVC API' : '',
            profileJsonStr,
            safeRefCode,
            now,
            now,
          ]
        );

        let passPayload = null;
        if (approved) {
          const insertedOrder = await db.get<PaymentOrderRow & { profile_snapshot?: string }>(
            'SELECT * FROM payment_orders WHERE reference_id = ?',
            [referenceId]
          );
          if (insertedOrder) {
            const passRow = await ensurePlanPassForOrder(insertedOrder, cleanProfile);
            if (passRow) {
              passPayload = await buildPassPayload(req, passRow);
            }
          }
        }

        return res.json({
          success: approved,
          approved,
          pending: !approved,
          mode: 'live',
          referenceId,
          transactionId: txId,
          status: orderStatus,
          receiverNumber,
          amountUsd: numericAmount,
          pass: passPayload,
          message: approved
            ? `Bixinta $${numericAmount} ee EVC Plus API waa la xaqiijiyey!`
            : (evcData?.responseMsg || 'Codsiga EVC API waa la diray. Ku xaqiiji taleefankaaga PIN-ka EVC Plus.')
        });
      }

      // When live EVC API credentials are not configured, register a tracked order awaiting verification
      await db.run(
        `INSERT INTO payment_orders (
          id, reference_id, plan_id, amount_usd, payment_method, customer_name,
          sender_phone, receiver_number, customer_note, goal, external_tx_id,
          status, rejection_reason, verified_by, profile_snapshot, referral_code, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'evc_api', ?, ?, ?, ?, ?, ?, 'PENDING_VERIFICATION', '', '', ?, ?, ?, ?)`,
        [
          orderId,
          referenceId,
          planKey,
          numericAmount,
          safeName,
          cleanPhone,
          receiverNumber,
          'EVC API Request (Pending Admin/Gateway Confirmation)',
          safeGoal,
          referenceId,
          profileJsonStr,
          safeRefCode,
          now,
          now,
        ]
      );

      return res.json({
        success: true,
        approved: false,
        pending: true,
        mode: 'sandbox',
        referenceId,
        transactionId: referenceId,
        receiverNumber,
        amountUsd: numericAmount,
        status: 'PENDING_VERIFICATION',
        message: `Codsiga EVC API ($${numericAmount}) waa la diiwaangeliyey (${referenceId}). Haddii uusan toos u furmin, ku dir $${numericAmount} lambarka ${receiverNumber} ama sug xaqiijinta maamulka.`
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || 'Cilad farsamo ayaa ka dhacday adeegga EVC API.'
      });
    }
  });

  // Manual Payment Submission Endpoint (Customer sends money to merchant number, then reports sender phone)
  app.post('/api/payments/manual/submit', async (req, res) => {
    try {
      const { planId, senderPhone, customerName, customerNote, externalTxId, goal, profileSnapshot, refCode } = req.body || {};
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

      const safeName = sanitizeText(customerName, 100) || 'Macmiilka FitPlan';
      const safeNote = sanitizeText(customerNote, 200);
      const safeExternalTx = sanitizeText(externalTxId, 80);
      const safeGoal = sanitizeText(goal, 40);
      const safeRefCode = sanitizeReferralCode(refCode);
      const cleanProfile = sanitizeProfileSnapshot(profileSnapshot);
      const profileJsonStr = cleanProfile ? JSON.stringify(cleanProfile) : '{}';
      const receiverNumber = await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101'));
      const referenceId = `MAN-${canonicalTier.months}M-${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
      const orderId = crypto.randomUUID();
      const now = new Date().toISOString();

      await db.run(
        `INSERT INTO payment_orders (
          id, reference_id, plan_id, amount_usd, payment_method, customer_name,
          sender_phone, receiver_number, customer_note, goal, external_tx_id,
          status, rejection_reason, verified_by, profile_snapshot, referral_code, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?, ?, 'PENDING_VERIFICATION', '', '', ?, ?, ?, ?)`,
        [
          orderId,
          referenceId,
          planKey,
          canonicalTier.priceUsd,
          safeName,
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

      res.json({
        success: true,
        approved: false,
        pending: true,
        status: 'PENDING_VERIFICATION',
        referenceId,
        planId: planKey,
        amountUsd: canonicalTier.priceUsd,
        senderPhone: cleanSenderPhone,
        receiverNumber,
        message: `Xogta lacag-diristaada waa la helay (${referenceId}). Maamulka ayaa hubinaya in lambarka ${cleanSenderPhone} soo diray $${canonicalTier.priceUsd}, ka dibna isla markiiba waa laguu fasaxayaa.`
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || 'Diiwaangelinta lacag-bixinta gacanta way fashilantay.'
      });
    }
  });

  // Live Status Check Endpoint for Customer Waiting on Manual/EVC Verification
  app.get('/api/payments/status/:referenceId', async (req, res) => {
    try {
      const cleanRef = sanitizeText(req.params.referenceId, 80);
      if (!cleanRef) {
        return res.status(400).json({ found: false, message: 'Tixraac sax ah soo geli.' });
      }

      const row = await db.get<PaymentOrderRow & { profile_snapshot?: string }>(
        `SELECT *
         FROM payment_orders
         WHERE reference_id = ? OR external_tx_id = ?
         ORDER BY created_at DESC
         LIMIT 1`,
        [cleanRef, cleanRef]
      );

      if (!row) {
        return res.status(404).json({
          found: false,
          approved: false,
          message: 'Tixraaca lacag-bixinta lama helin.'
        });
      }

      let passPayload = null;
      if (row.status === 'APPROVED') {
        const passRow = await ensurePlanPassForOrder(row);
        if (passRow) {
          passPayload = await buildPassPayload(req, passRow);
        }
      }

      res.json({
        found: true,
        referenceId: row.reference_id,
        planId: row.plan_id,
        amountUsd: row.amount_usd,
        paymentMethod: row.payment_method,
        senderPhone: row.sender_phone,
        receiverNumber: row.receiver_number,
        status: row.status,
        approved: row.status === 'APPROVED',
        pending: row.status === 'PENDING_VERIFICATION',
        rejected: row.status === 'REJECTED',
        rejectionReason: row.rejection_reason || '',
        updatedAt: row.updated_at,
        pass: passPayload
      });
    } catch (err) {
      console.error('Payment status lookup error:', err);
      res.status(500).json({ found: false, message: 'Hubinta lacag-bixinta way fashilantay.' });
    }
  });

  // Verify Reference/Transaction ID Endpoint (only unlocks APPROVED orders matching plan)
  app.post('/api/payments/hormuud/verify', async (req, res) => {
    try {
      const { txCode, planId, profileSnapshot } = req.body || {};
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
         WHERE reference_id = ? OR external_tx_id = ?
         ORDER BY created_at DESC
         LIMIT 1`,
        [cleanTx, cleanTx]
      );

      if (!order) {
        return res.status(402).json({
          success: false,
          verified: false,
          approved: false,
          message: `Tixraaca "${cleanTx}" lama helin. Marka hore dir codsiga EVC API ama gudbi lambarka aad lacagta ka soo dirtay (Manual Payment).`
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

      if (order.status === 'APPROVED') {
        const cleanProfile = sanitizeProfileSnapshot(profileSnapshot);
        const passRow = await ensurePlanPassForOrder(order, cleanProfile);
        const passPayload = passRow ? await buildPassPayload(req, passRow) : null;
        return res.json({
          success: true,
          verified: true,
          approved: true,
          txCode: order.reference_id,
          transactionId: order.reference_id,
          senderPhone: order.sender_phone,
          pass: passPayload,
          message: `Bixinta $${canonicalTier.priceUsd} waa la xaqiijiyey! Buugga FitPlan waa kuu furan yahay.`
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
        message: `Tixraaca ${order.reference_id} (${order.sender_phone}) wali wuxuu sugayaa xaqiijinta maamulka. Marka la xaqiijiyo isla boggan ayuu toos ugu furmayaa.`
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

  // Attach/sync user baseline profile onto an active pass
  app.post('/api/passes/attach-profile', async (req, res) => {
    try {
      const passCode = sanitizeText(req.body?.passCode, 40).toUpperCase();
      const referenceId = sanitizeText(req.body?.referenceId, 80);
      const cleanProfile = sanitizeProfileSnapshot(req.body?.profileSnapshot);
      if (!passCode || !referenceId || !cleanProfile) {
        return res.status(400).json({ success: false, message: 'Xogta pass-ka ma dhammaystirna.' });
      }
      const now = new Date().toISOString();
      const info = await db.run(
        'UPDATE plan_passes SET profile_json = ?, updated_at = ? WHERE pass_code = ? AND order_reference_id = ?',
        [JSON.stringify(cleanProfile), now, passCode, referenceId]
      );
      res.json({ success: Number(info.changes) > 0 });
    } catch (err) {
      console.error('Attach profile error:', err);
      res.status(500).json({ success: false, message: 'Cusboonaysiinta xogta pass-ka way fashilantay.' });
    }
  });

  // Sync live daily food, water & workout tracker records for a QR Pass holder
  app.post('/api/passes/sync-progress', async (req, res) => {
    try {
      const passCode = sanitizeText(req.body?.passCode, 40).toUpperCase();
      const sanitized = sanitizeTrackerProgress(req.body?.progress);
      if (!passCode || !sanitized) {
        return res.status(400).json({ success: false, message: 'Xogta diiwaanka maalinta ma saxna.' });
      }
      const pass = await db.get<{ pass_code: string }>('SELECT pass_code FROM plan_passes WHERE pass_code = ?', [passCode]);
      if (!pass) {
        return res.status(404).json({ success: false, message: 'Pass Code-ka lama helin.' });
      }

      let existingMap: Record<string, Record<string, unknown>> = {};
      try {
        const rawExisting = await getSetting(`progress:${pass.pass_code}`, '');
        if (rawExisting) {
          const parsed = JSON.parse(rawExisting);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            existingMap = parsed as Record<string, Record<string, unknown>>;
          }
        }
      } catch {
        existingMap = {};
      }

      const merged = { ...existingMap, ...sanitized };
      await setSetting(`progress:${pass.pass_code}`, JSON.stringify(merged));
      res.json({ success: true, savedDays: Object.keys(merged).length });
    } catch (err) {
      console.error('Sync progress error:', err);
      res.status(500).json({ success: false, message: 'Kaydinta diiwaanka maalinta way fashilantay.' });
    }
  });

  // ========================
  // FITPLAN CHECK-IN & RECALIBRATION API
  // ========================
  app.get('/api/checkin/:code', async (req, res) => {
    try {
      const rawCode = sanitizeText(req.params.code, 80).toUpperCase();
      if (!rawCode) {
        return res.status(400).json({ found: false, message: 'Fadlan geli koodhkaaga Check-in (tusaale: FP-...).' });
      }

      let pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [rawCode]);
      if (!pass) {
        // Also support lookup if customer enters their approved Order Reference ID
        pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE UPPER(order_reference_id) = ?', [rawCode]);
      }

      if (!pass) {
        return res.status(404).json({
          found: false,
          message: 'Koodhkan lama helin. Fadlan hubi koodhka QR-ka ama tixraaca dalabka la ansixiyey.'
        });
      }

      const passPayload = await buildPassPayload(req, pass);
      let parsedProfile: Record<string, unknown> = {};
      try {
        parsedProfile = JSON.parse(pass.profile_json || '{}');
      } catch {
        parsedProfile = {};
      }

      const historyRows = await db.all<{
        id: string;
        pass_code: string;
        remaining_days: number;
        current_weight_kg: number;
        adherence_level: string;
        main_struggle: string;
        energy_sleep: string;
        notes: string;
        ai_diagnosis_json: string;
        created_at: string;
      }>('SELECT * FROM plan_recalibrations WHERE pass_code = ? ORDER BY created_at DESC LIMIT 20', [pass.pass_code]);

      const history = historyRows.map((row) => {
        let diagnosis = null;
        try {
          diagnosis = JSON.parse(row.ai_diagnosis_json);
        } catch {
          diagnosis = null;
        }
        return {
          id: row.id,
          remainingDays: row.remaining_days,
          currentWeightKg: row.current_weight_kg,
          adherenceLevel: row.adherence_level,
          mainStruggle: row.main_struggle,
          energySleep: row.energy_sleep,
          notes: row.notes,
          diagnosis,
          createdAt: row.created_at,
        };
      });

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
        pass: passPayload,
        profile: parsedProfile,
        progress: savedProgress,
        history,
      });
    } catch (err: any) {
      res.status(500).json({
        found: false,
        message: err?.message || 'Cilad ayaa ka dhacday soo saarista xogta Check-in.'
      });
    }
  });

  app.post('/api/checkin/:code/recalibrate', async (req, res) => {
    try {
      const rawCode = sanitizeText(req.params.code, 80).toUpperCase();
      if (!rawCode) {
        return res.status(400).json({ success: false, message: 'Koodhka Check-in ma saxna.' });
      }

      const pass = await db.get<PlanPassRow>('SELECT * FROM plan_passes WHERE pass_code = ?', [rawCode]);
      if (!pass) {
        return res.status(404).json({ success: false, message: 'Koodhkan Check-in lama helin.' });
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

      if (!ai) {
        return res.status(503).json({
          success: false,
          message: 'Adeegga dib-u-habaynta FitPlan weli laguma xirin server-ka.'
        });
      }

      let baselineProfile: Record<string, any> = {};
      try {
        baselineProfile = JSON.parse(pass.profile_json || '{}');
      } catch {
        baselineProfile = {};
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

      const prompt = `You are a board-certified clinical sports nutritionist and strength coach writing exclusively in clear, natural Somali.
A FitPlan client scanned their expiring QR pass to recalibrate their plan for the REMAINING DAYS.

CLIENT BASELINE & PROGRESS:
- Customer Name: ${pass.customer_name}
- Gender: ${baselineProfile.gender || 'not specified'}
- Female Status: ${baselineProfile.femaleStatus || 'none'}${baselineProfile.femaleStatus === 'firming' ? ` (Loose Skin & Stretch Marks / Jir jilcay & Jeex-jeex — Focus: ${baselineProfile.firmingFocus || 'full_body'})` : ''}${baselineProfile.femaleStatus === 'pregnant' && baselineProfile.pregnancyTrimester ? ` (${baselineProfile.pregnancyTrimester === 't1' ? '1st Trimester (Bilaha 1-3)' : baselineProfile.pregnancyTrimester === 't3' ? '3rd Trimester (Bilaha 7-9)' : '2nd Trimester (Bilaha 4-6)'})` : ''}${baselineProfile.femaleStatus === 'breastfeeding' ? ` (${baselineProfile.postpartumStage || '0-6m'}, ${baselineProfile.birthRecoveryType === 'csection' ? 'C-Section Recovery' : 'Vaginal Birth'}, Core Separation: ${baselineProfile.coreSeparationConcern || 'yes'})` : ''}
- Goal: ${baselineProfile.goal || pass.goal || 'general fitness'}
- Age / Birth Year: ${baselineProfile.birthYear || 'not specified'}
- Height (cm): ${baselineProfile.height || 'not specified'}
- Starting Weight (kg): ${initialWeightKg}
- Current Weight Now (kg): ${currentWeightKg} (Delta: ${weightDeltaKg >= 0 ? '+' : ''}${weightDeltaKg} kg)
- Target Weight (kg): ${targetWeightKg}
- Package: ${pass.total_days} total days | Elapsed: ${elapsedDays} days | REMAINING DAYS: ${remainingDays} days
- Workout Location: ${baselineProfile.location || 'home'}
- Medical Barriers: ${Array.isArray(baselineProfile.barriers) ? baselineProfile.barriers.join(', ') : 'none'}
- Selected Supplements: ${Array.isArray(baselineProfile.supplements) && baselineProfile.supplements.length ? baselineProfile.supplements.join(', ') : 'none'}
- Baseline Sleep & Water Intake: Sleep ${baselineProfile.sleepHours || 'not specified'}, Water habit ${baselineProfile.currentWater || 'not specified'}

CHECK-IN DIAGNOSTIC INPUTS:
- Adherence to previous schedule: ${adherenceLevel}
- Primary challenge / what went wrong: ${struggleLabels[mainStruggle] || mainStruggle}
- Sleep & hydration quality: ${energySleep}
- Customer notes: ${notes || 'None'}

CLINICAL RULES:
1. If femaleStatus is 'pregnant', NEVER assign calorie deficits; respect pregnancy trimester (${baselineProfile.pregnancyTrimester || 't2'}), prioritize Folic Acid (600mcg), Iron (27mg), Calcium (1000mg), protein, hydration, strictly exclude jumping/prone/supine exercises, and explicitly advise consulting her doctor/midwife ("La tasho dhakhtarkaaga ama umulisada").
2. If femaleStatus is 'breastfeeding', protect milk supply (never crash-diet; preserve +200 to +400 kcal for 0-6m stage), emphasize high protein (~1.65g/kg) for skin/muscle firming, extra water (+0.6-0.7L), Calcium/Iron, strictly replace crunches/sit-ups/jumping with diastasis-safe deep core recovery (diaphragmatic breathing, heel slides, pelvic tilts, glute bridges, bird-dog, Kegel) especially if C-Section or core separation is noted, and advise doctor clearance.
3. If femaleStatus is 'firming' (loose skin / flabbiness & stretch marks — "jir jilcay & jeex-jeex"), NEVER prescribe crash diets or excessive steady-state cardio (which worsen skin laxity); use gentle recomposition or mild deficit (-160 to -300 kcal max), high protein (~1.65g/kg), Vitamin C + Zinc + Collagen-supporting foods, extra hydration, very low added sugar, topical skin moisturizing (olive oil/shea butter/Vitamin E), and structured resistance/toning workouts (glute bridges, squats, upper-arm & core firming).
4. Respect medical barriers (e.g., heart_condition -> low intensity only; knee_pain/back_pain -> joint-safe exercises).
5. Calculate realistic daily calories, protein, carbs, fats, fiber, and water specifically recalibrated for their CURRENT weight (${currentWeightKg} kg) and the exact ${remainingDays} remaining days.
6. Build 3 structured phases inside remainingSchedulePhases that span the exact ${remainingDays} remaining days cleanly (using Somali food options like canjeero qamadi, ukun, bariis, digaag, kalluun, hilib ari, oats, khudaar, and realistic portions).
7. All text fields MUST be in natural, encouraging, clinically accurate Somali.`;

      const aiResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Return strictly valid JSON matching the schema. All explanations, meal plans, and workout instructions must be written in clear Somali tailored to Somali cuisine and FitPlan metrics.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosisTitle: { type: Type.STRING, description: 'Short Somali headline summarizing the clinical adjustment' },
              diagnosisSummary: { type: Type.STRING, description: '2-3 Somali sentences diagnosing why progress stalled and how this update fixes it' },
              rootCauses: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-4 specific reasons identified from the check-in',
              },
              updatedMetrics: {
                type: Type.OBJECT,
                properties: {
                  targetCalories: { type: Type.INTEGER },
                  burnGoal: { type: Type.INTEGER },
                  proteinGrams: { type: Type.INTEGER },
                  carbGrams: { type: Type.INTEGER },
                  fatGrams: { type: Type.INTEGER },
                  fiberGrams: { type: Type.INTEGER },
                  waterLiters: { type: Type.STRING },
                },
                required: ['targetCalories', 'burnGoal', 'proteinGrams', 'carbGrams', 'fatGrams', 'fiberGrams', 'waterLiters'],
              },
              mealAdjustments: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-4 concrete Somali diet modifications',
              },
              workoutAdjustments: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-4 concrete workout modifications respecting location and barriers',
              },
              supplementAdvice: { type: Type.STRING, description: 'Targeted Somali supplement & hydration guidance' },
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
              'updatedMetrics',
              'mealAdjustments',
              'workoutAdjustments',
              'supplementAdvice',
              'remainingSchedulePhases',
            ],
          },
        },
      });

      const rawText = (aiResponse.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({
          success: false,
          message: 'Nidaamka FitPlan jawaab sax ah kama soo saarin. Fadlan mar kale isku day.'
        });
      }

      const diagnosis = JSON.parse(rawText);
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
      const passPayload = updatedPass ? await buildPassPayload(req, updatedPass) : null;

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
  app.post('/api/admin/setup', async (req, res) => {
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

  app.post('/api/admin/login', async (req, res) => {
    try {
      if (!(await isAdminPasscodeConfigured())) {
        return res.status(400).json({
          success: false,
          needsSetup: true,
          message: 'Marka hore deji furaha maamulka.'
        });
      }
      const passcode = String(req.body?.passcode || '').trim();
      if (!passcode || !(await verifyAdminCredentials(passcode))) {
        return res.status(401).json({
          success: false,
          message: 'Furaha sirta ah waa khalad.'
        });
      }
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

      if (statusFilter && ['PENDING_VERIFICATION', 'APPROVED', 'REJECTED'].includes(statusFilter)) {
        conditions.push('status = ?');
        params.push(statusFilter);
      }
      if (methodFilter && ['manual', 'evc_api'].includes(methodFilter)) {
        conditions.push('payment_method = ?');
        params.push(methodFilter);
      }
      if (searchQ) {
        conditions.push('(sender_phone LIKE ? OR customer_name LIKE ? OR reference_id LIKE ? OR external_tx_id LIKE ?)');
        const likeTerm = `%${searchQ}%`;
        params.push(likeTerm, likeTerm, likeTerm, likeTerm);
      }

      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const ordersRaw = await db.all<PaymentOrderRow>(
        `SELECT * FROM payment_orders ${whereClause} ORDER BY created_at DESC LIMIT 200`,
        params
      );

      const passRows = await db.all<{
        pass_code: string;
        order_reference_id: string;
        expires_at: string;
        total_days: number;
        recalibrations_used: number;
        max_recalibrations: number;
      }>('SELECT pass_code, order_reference_id, expires_at, total_days, recalibrations_used, max_recalibrations FROM plan_passes');

      const passByRef = new Map(passRows.map((p) => [p.order_reference_id, p]));
      const orders = ordersRaw.map((o) => {
        const p = passByRef.get(o.reference_id);
        return {
          ...o,
          pass_code: p?.pass_code || '',
          pass_expires_at: p?.expires_at || '',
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
      let totalRevenueUsd = 0;
      let manualRevenueUsd = 0;
      let evcApiRevenueUsd = 0;

      for (const r of summaryRows) {
        const cnt = Number(r.cnt) || 0;
        const usd = Number(r.total_usd) || 0;
        if (r.status === 'PENDING_VERIFICATION') pendingCount += cnt;
        if (r.status === 'REJECTED') rejectedCount += cnt;
        if (r.status === 'APPROVED') {
          approvedCount += cnt;
          totalRevenueUsd += usd;
          if (r.payment_method === 'manual') manualRevenueUsd += usd;
          if (r.payment_method === 'evc_api') evcApiRevenueUsd += usd;
        }
      }

      const visitorCountRow = await db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM visitor_sessions');
      const totalVisitors = Number(visitorCountRow?.cnt) || 0;

      const evcConfig = getEvcApiConfig();
      res.json({
        success: true,
        stats: {
          pendingCount,
          approvedCount,
          rejectedCount,
          totalRevenueUsd,
          manualRevenueUsd,
          evcApiRevenueUsd,
          totalVisitors
        },
        settings: {
          receiverNumber: await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101')),
          edahabNumber: await getSetting('edahab_number', '0650000101'),
          premierWalletNumber: await getSetting('premier_wallet_number', '0630000101'),
          merchantName: await getSetting('manual_merchant_name', 'FitPlan Somalia'),
          supportPhone: await getSetting('support_phone', await getSetting('evc_number', await getSetting('manual_evc_number', '0615000101'))),
          supportHours: await getSetting('support_hours', 'Sabti – Khamiis · 08:00 AM – 09:00 PM'),
          evcApiConfigured: evcConfig.configured,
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
        started_at: string;
        last_active_at: string;
        order_status: string | null;
        order_amount_usd: number | null;
        order_payment_method: string | null;
        order_sender_phone: string | null;
        order_customer_name: string | null;
        order_plan_id: string | null;
      }

      const allRows = await db.all<VisitorJoinedRow>(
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
         ORDER BY vs.last_active_at DESC
         LIMIT 1000`
      );

      let completedQuestionsCount = 0;
      let reachedPaymentCount = 0;
      let paymentSubmittedCount = 0;
      let paidApprovedCount = 0;
      let pendingPaymentCount = 0;
      let rejectedPaymentCount = 0;
      let mobileVisitorsCount = 0;
      let desktopVisitorsCount = 0;
      let highestStepSum = 0;

      const normalizedRows = allRows.map((r) => {
        const totalSteps = Math.max(1, Number(r.total_steps) || QUESTIONNAIRE_FUNNEL_STEPS.length);
        const highestStep = Math.max(1, Math.min(totalSteps, Number(r.highest_step) || 1));
        const completed = Number(r.completed_questions) === 1 || highestStep >= totalSteps;
        const reachedPay = Number(r.reached_payment) === 1 || completed;
        const submittedPay = Number(r.payment_submitted) === 1 || Boolean(r.order_status);
        const paymentStatus = r.order_status
          ? r.order_status
          : submittedPay
          ? 'PENDING_VERIFICATION'
          : 'NONE';

        if (completed) completedQuestionsCount++;
        if (reachedPay) reachedPaymentCount++;
        if (submittedPay) paymentSubmittedCount++;
        if (paymentStatus === 'APPROVED') paidApprovedCount++;
        else if (paymentStatus === 'PENDING_VERIFICATION') pendingPaymentCount++;
        else if (paymentStatus === 'REJECTED') rejectedPaymentCount++;

        if (r.device_type === 'mobile' || r.device_type === 'tablet') mobileVisitorsCount++;
        else desktopVisitorsCount++;

        highestStepSum += highestStep;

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
          started_at: r.started_at,
          last_active_at: r.last_active_at,
        };
      });

      const totalVisitors = normalizedRows.length;
      const funnelSteps = QUESTIONNAIRE_FUNNEL_STEPS.map((stepMeta) => {
        const reachedCount = normalizedRows.filter((v) => v.highest_step >= stepMeta.step).length;
        const stoppedHereCount = normalizedRows.filter(
          (v) => v.highest_step === stepMeta.step && !v.completed_questions
        ).length;
        const reachPct = totalVisitors > 0 ? Math.round((reachedCount / totalVisitors) * 100) : 0;
        return {
          step: stepMeta.step,
          label: stepMeta.label,
          reachedCount,
          stoppedHereCount,
          reachPct,
        };
      });

      const filteredVisitors = normalizedRows
        .filter((v) => {
          if (filter === 'COMPLETED') return v.completed_questions;
          if (filter === 'DROPPED') return !v.completed_questions;
          if (filter === 'PAID') return v.payment_status === 'APPROVED';
          if (filter === 'SUBMITTED_UNPAID') {
            return v.payment_submitted && v.payment_status !== 'APPROVED';
          }
          return true;
        })
        .filter((v) => {
          if (!searchQ) return true;
          return (
            v.customer_name.toLowerCase().includes(searchQ) ||
            v.sender_phone.toLowerCase().includes(searchQ) ||
            v.order_reference_id.toLowerCase().includes(searchQ) ||
            v.last_step_label.toLowerCase().includes(searchQ) ||
            v.goal.toLowerCase().includes(searchQ)
          );
        })
        .slice(0, 150);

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
      const info = await db.run(
        `UPDATE payment_orders
         SET status = 'APPROVED', rejection_reason = '', verified_by = 'Admin', updated_at = ?
         WHERE reference_id = ?`,
        [now, ref]
      );

      if (Number(info.changes) === 0) {
        return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
      }
      const updated = await db.get<PaymentOrderRow & { profile_snapshot?: string }>(
        'SELECT * FROM payment_orders WHERE reference_id = ?',
        [ref]
      );
      const passRow = updated ? await ensurePlanPassForOrder(updated) : null;
      res.json({ success: true, order: updated, passCode: passRow?.pass_code || '' });
    } catch (err) {
      console.error('Admin approve order error:', err);
      res.status(500).json({ success: false, message: 'Fasaxidda dalabka way fashilantay.' });
    }
  });

  app.post('/api/admin/orders/:referenceId/reject', requireAdmin, async (req, res) => {
    try {
      const ref = sanitizeText(req.params.referenceId, 80);
      const reason = sanitizeText(req.body?.reason, 220) || 'Lacagta lagama helin lambarkan.';
      const now = new Date().toISOString();
      const info = await db.run(
        `UPDATE payment_orders
         SET status = 'REJECTED', rejection_reason = ?, verified_by = 'Admin', updated_at = ?
         WHERE reference_id = ?`,
        [reason, now, ref]
      );

      if (Number(info.changes) === 0) {
        return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
      }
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
      const now = new Date().toISOString();
      const info = await db.run(
        `UPDATE payment_orders
         SET status = 'PENDING_VERIFICATION', rejection_reason = '', verified_by = '', updated_at = ?
         WHERE reference_id = ?`,
        [now, ref]
      );

      if (Number(info.changes) === 0) {
        return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
      }
      const updated = await db.get('SELECT * FROM payment_orders WHERE reference_id = ?', [ref]);
      res.json({ success: true, order: updated });
    } catch (err) {
      console.error('Admin pending order error:', err);
      res.status(500).json({ success: false, message: 'Cusboonaysiinta dalabka way fashilantay.' });
    }
  });

  app.delete('/api/admin/orders/:referenceId', requireAdmin, async (req, res) => {
    try {
      const ref = sanitizeText(req.params.referenceId, 80);
      const info = await db.run('DELETE FROM payment_orders WHERE reference_id = ?', [ref]);
      if (Number(info.changes) === 0) {
        return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
      }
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
      const rawPremier = sanitizeText(req.body?.premierWalletNumber, 24);
      const merchantName = sanitizeText(req.body?.merchantName, 60);
      const rawSupportPhone = sanitizeText(req.body?.supportPhone, 28) || rawEvc;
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
      await setSetting('premier_wallet_number', rawPremier);
      await setSetting('manual_merchant_name', merchantName);
      await setSetting('support_phone', rawSupportPhone);
      await setSetting('support_hours', rawSupportHours);

      res.json({
        success: true,
        settings: {
          receiverNumber: rawEvc,
          edahabNumber: rawEdahab,
          premierWalletNumber: rawPremier,
          merchantName,
          supportPhone: rawSupportPhone,
          supportHours: rawSupportHours
        }
      });
    } catch (err) {
      console.error('Admin update settings error:', err);
      res.status(500).json({ success: false, message: 'Kaydinta dejinta way fashilantay.' });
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

  app.get('/api/admin/backup', requireAdmin, async (_req, res) => {
    try {
      const appSettings = await db.all('SELECT `key`, `value`, updated_at FROM app_settings');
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
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const distIndexPath = path.resolve(distPath, 'index.html');
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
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
  });
}

function generateFallbackPlan(profile: any, goal: any, _health: any, _diet: any, totalDays = 90) {
  const name = profile?.name || 'Macmiil';
  const goalName = goal?.type || 'Jir Fudud / Caafimaad';
  const weight = Number(profile?.weight) || 75;
  const height = Number(profile?.height) || 175;
  const age = Number(profile?.age) || 28;
  const bmr = (10 * weight) + (6.25 * height) - (5 * age) + 5;
  const tdee = Math.round(bmr * 1.48);
  const targetCals = goalName === 'loss' ? Math.max(1500, tdee - 420) : (goalName === 'gain' ? tdee + 320 : tdee - 180);
  const proteinG = Math.round(weight * 1.6);
  const fatG = Math.round((targetCals * 0.26) / 9);
  const carbsG = Math.max(80, Math.round((targetCals - proteinG * 4 - fatG * 9) / 4));
  const fiberG = Math.max(25, Math.round((targetCals / 1000) * 14));

  const days = [];
  for (let i = 1; i <= Math.min(30, totalDays); i++) {
    days.push({
      day: i,
      title: `Maalinta ${i}: ${goalName} - Horumar joogto ah`,
      workout: i % 2 === 1 ? '45 daqiiqo tababarka murqaha & core + socod 15 daqiiqo' : '30 daqiiqo cardio & kala-bixin',
      workoutCals: Math.round(weight * 4.5),
      meals: {
        profileName: name,
        morning: 'Quraac: Oats + caano + miro ama canjeero qamadi + ukun',
        lunch: 'Qado: Bariis qiyaasan + digaag/kalluun + saladh khudaar leh',
        dinner: 'Habeen: Digaag ama kalluun fudud + khudaar'
      },
      mealCals: targetCals
    });
  }

  return {
    summary: `Salaan ${name}! Halkan waxaa ah qorshahaaga ${totalDays}-maalmood ee ku salaysan yoolkaaga (${goalName}) iyo baahida tamarta jirkaaga.`,
    targetCalories: targetCals,
    macros: { protein: `${proteinG}g`, carbs: `${carbsG}g`, fats: `${fatG}g`, fiber: `${fiberG}g` },
    avoidList: ['Sokorta cad', 'Cuntada saliidda badan leh (Deep fried)', 'Cabitaannada macaan ee sonkortu ku badan tahay'],
    days
  };
}

startServer();
