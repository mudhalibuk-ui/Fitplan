import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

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
  created_at: string;
  updated_at: string;
}

function initDatabase() {
  const dataDir = path.resolve(__dirname, '.data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'fitplan.db');
  const db = new DatabaseSync(dbPath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_orders (
      id TEXT PRIMARY KEY,
      reference_id TEXT UNIQUE NOT NULL,
      plan_id TEXT NOT NULL,
      amount_usd INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      sender_phone TEXT NOT NULL,
      receiver_number TEXT NOT NULL,
      customer_note TEXT NOT NULL DEFAULT '',
      goal TEXT NOT NULL DEFAULT '',
      external_tx_id TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      rejection_reason TEXT NOT NULL DEFAULT '',
      verified_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_payment_orders_status ON payment_orders(status);
    CREATE INDEX IF NOT EXISTS idx_payment_orders_created_at ON payment_orders(created_at);

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const now = new Date().toISOString();
  const seedSetting = db.prepare(`
    INSERT OR IGNORE INTO app_settings (key, value, updated_at)
    VALUES (?, ?, ?)
  `);
  seedSetting.run('evc_number', '0615000101', now);
  seedSetting.run('edahab_number', '0650000101', now);
  seedSetting.run('premier_wallet_number', '0630000101', now);
  seedSetting.run('manual_merchant_name', 'FitPlan Somalia', now);

  return db;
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

async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;
  const db = initDatabase();

  app.use(express.json({ limit: '256kb' }));

  const apiKey = process.env.GEMINI_API_KEY;
  const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

  function getSetting(key: string, fallback = ''): string {
    const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
    return row ? row.value : fallback;
  }

  function setSetting(key: string, value: string): void {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO app_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(key, value, now);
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

  function isAdminPasscodeConfigured(): boolean {
    if (isEnvAdminPasscodeSet()) return true;
    const storedHash = getSetting('admin_passcode_hash', '');
    return storedHash.includes(':');
  }

  function verifyAdminCredentials(candidate: string): boolean {
    if (isEnvAdminPasscodeSet()) {
      return timingSafeComparePlaintext(candidate, process.env.ADMIN_PASSCODE!.trim());
    }
    const storedHash = getSetting('admin_passcode_hash', '');
    if (!storedHash) return false;
    return verifyScryptPasscode(candidate, storedHash);
  }

  function issueAdminSessionToken(): string {
    const nowMs = Date.now();
    db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(nowMs);
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = nowMs + 12 * 60 * 60 * 1000;
    db.prepare('INSERT INTO admin_sessions (token_hash, expires_at, created_at) VALUES (?, ?, ?)').run(
      tokenHash,
      expiresAt,
      new Date(nowMs).toISOString()
    );
    return rawToken;
  }

  function extractBearerToken(req: Request): string {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return '';
    return header.slice(7).trim();
  }

  function isBearerTokenValid(token: string): boolean {
    if (!token || token.length < 16) return false;
    const tokenHash = sha256Hex(token);
    const row = db
      .prepare('SELECT expires_at FROM admin_sessions WHERE token_hash = ?')
      .get(tokenHash) as { expires_at: number } | undefined;
    if (!row) return false;
    if (row.expires_at <= Date.now()) {
      db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
      return false;
    }
    return true;
  }

  function requireAdmin(req: Request, res: Response, next: NextFunction) {
    const token = extractBearerToken(req);
    if (!isBearerTokenValid(token)) {
      return res.status(401).json({
        success: false,
        message: 'Fadlan gal maamulka (Admin login waa loo baahan yahay).'
      });
    }
    next();
  }

  // Public payment config (no secrets exposed)
  app.get('/api/public/payment-config', (_req, res) => {
    const receiverNumber = getSetting('evc_number', getSetting('manual_evc_number', '0615000101'));
    const edahabNumber = getSetting('edahab_number', '0650000101');
    const premierWalletNumber = getSetting('premier_wallet_number', '0630000101');
    const merchantName = getSetting('manual_merchant_name', 'FitPlan Somalia');
    const evcConfig = getEvcApiConfig();
    res.json({
      success: true,
      receiverNumber,
      edahabNumber,
      premierWalletNumber,
      merchantName,
      evcApiConfigured: evcConfig.configured,
      plans: PLAN_TIERS_SERVER
    });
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
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.7,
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
      const { phone, planId, customerName, goal } = req.body || {};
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
      const numericAmount = canonicalTier.priceUsd;
      const receiverNumber = getSetting('manual_evc_number', '0615000101');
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

        db.prepare(`
          INSERT INTO payment_orders (
            id, reference_id, plan_id, amount_usd, payment_method, customer_name,
            sender_phone, receiver_number, customer_note, goal, external_tx_id,
            status, verified_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'evc_api', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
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
          now,
          now
        );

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
          message: approved
            ? `Bixinta $${numericAmount} ee EVC Plus API waa la xaqiijiyey!`
            : (evcData?.responseMsg || 'Codsiga EVC API waa la diray. Ku xaqiiji taleefankaaga PIN-ka EVC Plus.')
        });
      }

      // When live EVC API credentials are not configured, register a tracked order awaiting verification
      db.prepare(`
        INSERT INTO payment_orders (
          id, reference_id, plan_id, amount_usd, payment_method, customer_name,
          sender_phone, receiver_number, customer_note, goal, external_tx_id,
          status, verified_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'evc_api', ?, ?, ?, ?, ?, ?, 'PENDING_VERIFICATION', '', ?, ?)
      `).run(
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
        now,
        now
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
  app.post('/api/payments/manual/submit', (req, res) => {
    try {
      const { planId, senderPhone, customerName, customerNote, externalTxId, goal } = req.body || {};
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
      const receiverNumber = getSetting('manual_evc_number', '0615000101');
      const referenceId = `MAN-${canonicalTier.months}M-${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
      const orderId = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO payment_orders (
          id, reference_id, plan_id, amount_usd, payment_method, customer_name,
          sender_phone, receiver_number, customer_note, goal, external_tx_id,
          status, verified_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?, ?, 'PENDING_VERIFICATION', '', ?, ?)
      `).run(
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
        now,
        now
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
  app.get('/api/payments/status/:referenceId', (req, res) => {
    const cleanRef = sanitizeText(req.params.referenceId, 80);
    if (!cleanRef) {
      return res.status(400).json({ found: false, message: 'Tixraac sax ah soo geli.' });
    }

    const row = db.prepare(`
      SELECT reference_id, plan_id, amount_usd, payment_method, sender_phone, receiver_number, status, rejection_reason, updated_at
      FROM payment_orders
      WHERE reference_id = ? OR external_tx_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(cleanRef, cleanRef) as Partial<PaymentOrderRow> | undefined;

    if (!row) {
      return res.status(404).json({
        found: false,
        approved: false,
        message: 'Tixraaca lacag-bixinta lama helin.'
      });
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
      updatedAt: row.updated_at
    });
  });

  // Verify Reference/Transaction ID Endpoint (only unlocks APPROVED orders matching plan)
  app.post('/api/payments/hormuud/verify', (req, res) => {
    try {
      const { txCode, planId } = req.body || {};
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

      const order = db.prepare(`
        SELECT * FROM payment_orders
        WHERE reference_id = ? OR external_tx_id = ?
        ORDER BY created_at DESC
        LIMIT 1
      `).get(cleanTx, cleanTx) as PaymentOrderRow | undefined;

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
        return res.json({
          success: true,
          verified: true,
          approved: true,
          txCode: order.reference_id,
          transactionId: order.reference_id,
          senderPhone: order.sender_phone,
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

  // ========================
  // ADMIN AUTH & PANEL API
  // ========================
  app.get('/api/admin/auth-status', (req, res) => {
    const token = extractBearerToken(req);
    res.json({
      configured: isAdminPasscodeConfigured(),
      envControlled: isEnvAdminPasscodeSet(),
      authenticated: isBearerTokenValid(token)
    });
  });

  // First-run admin setup when ADMIN_PASSCODE env var is unset & no hash exists yet
  app.post('/api/admin/setup', (req, res) => {
    if (isAdminPasscodeConfigured()) {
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
    setSetting('admin_passcode_hash', hashed);
    const token = issueAdminSessionToken();
    res.json({ success: true, token });
  });

  app.post('/api/admin/login', (req, res) => {
    if (!isAdminPasscodeConfigured()) {
      return res.status(400).json({
        success: false,
        needsSetup: true,
        message: 'Marka hore deji furaha maamulka.'
      });
    }
    const passcode = String(req.body?.passcode || '').trim();
    if (!passcode || !verifyAdminCredentials(passcode)) {
      return res.status(401).json({
        success: false,
        message: 'Furaha sirta ah waa khalad.'
      });
    }
    const token = issueAdminSessionToken();
    res.json({ success: true, token });
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(sha256Hex(token));
    }
    res.json({ success: true });
  });

  app.get('/api/admin/overview', requireAdmin, (req, res) => {
    const statusFilter = sanitizeText(req.query.status, 30);
    const methodFilter = sanitizeText(req.query.method, 20);
    const searchQ = sanitizeText(req.query.q, 80);

    const conditions: string[] = [];
    const params: any[] = [];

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
    const orders = db
      .prepare(`SELECT * FROM payment_orders ${whereClause} ORDER BY created_at DESC LIMIT 200`)
      .all(...params) as unknown as PaymentOrderRow[];

    const summaryRows = db
      .prepare(`
        SELECT status, payment_method, COUNT(*) as cnt, COALESCE(SUM(amount_usd), 0) as total_usd
        FROM payment_orders
        GROUP BY status, payment_method
      `)
      .all() as Array<{ status: string; payment_method: string; cnt: number; total_usd: number }>;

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

    const evcConfig = getEvcApiConfig();
    res.json({
      success: true,
      stats: {
        pendingCount,
        approvedCount,
        rejectedCount,
        totalRevenueUsd,
        manualRevenueUsd,
        evcApiRevenueUsd
      },
      settings: {
        receiverNumber: getSetting('evc_number', getSetting('manual_evc_number', '0615000101')),
        edahabNumber: getSetting('edahab_number', '0650000101'),
        premierWalletNumber: getSetting('premier_wallet_number', '0630000101'),
        merchantName: getSetting('manual_merchant_name', 'FitPlan Somalia'),
        evcApiConfigured: evcConfig.configured,
        envAdminControlled: isEnvAdminPasscodeSet()
      },
      orders
    });
  });

  app.post('/api/admin/orders/:referenceId/approve', requireAdmin, (req, res) => {
    const ref = sanitizeText(req.params.referenceId, 80);
    const now = new Date().toISOString();
    const info = db
      .prepare(`
        UPDATE payment_orders
        SET status = 'APPROVED', rejection_reason = '', verified_by = 'Admin', updated_at = ?
        WHERE reference_id = ?
      `)
      .run(now, ref);

    if (Number(info.changes) === 0) {
      return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
    }
    const updated = db.prepare('SELECT * FROM payment_orders WHERE reference_id = ?').get(ref);
    res.json({ success: true, order: updated });
  });

  app.post('/api/admin/orders/:referenceId/reject', requireAdmin, (req, res) => {
    const ref = sanitizeText(req.params.referenceId, 80);
    const reason = sanitizeText(req.body?.reason, 220) || 'Lacagta lagama helin lambarkan.';
    const now = new Date().toISOString();
    const info = db
      .prepare(`
        UPDATE payment_orders
        SET status = 'REJECTED', rejection_reason = ?, verified_by = 'Admin', updated_at = ?
        WHERE reference_id = ?
      `)
      .run(reason, now, ref);

    if (Number(info.changes) === 0) {
      return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
    }
    const updated = db.prepare('SELECT * FROM payment_orders WHERE reference_id = ?').get(ref);
    res.json({ success: true, order: updated });
  });

  app.post('/api/admin/orders/:referenceId/pending', requireAdmin, (req, res) => {
    const ref = sanitizeText(req.params.referenceId, 80);
    const now = new Date().toISOString();
    const info = db
      .prepare(`
        UPDATE payment_orders
        SET status = 'PENDING_VERIFICATION', rejection_reason = '', verified_by = '', updated_at = ?
        WHERE reference_id = ?
      `)
      .run(now, ref);

    if (Number(info.changes) === 0) {
      return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
    }
    const updated = db.prepare('SELECT * FROM payment_orders WHERE reference_id = ?').get(ref);
    res.json({ success: true, order: updated });
  });

  app.delete('/api/admin/orders/:referenceId', requireAdmin, (req, res) => {
    const ref = sanitizeText(req.params.referenceId, 80);
    const info = db.prepare('DELETE FROM payment_orders WHERE reference_id = ?').run(ref);
    if (Number(info.changes) === 0) {
      return res.status(404).json({ success: false, message: 'Dalabka lama helin.' });
    }
    res.json({ success: true });
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const rawEvc = sanitizeText(req.body?.receiverNumber, 24);
    const rawEdahab = sanitizeText(req.body?.edahabNumber, 24);
    const rawPremier = sanitizeText(req.body?.premierWalletNumber, 24);
    const merchantName = sanitizeText(req.body?.merchantName, 60);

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

    setSetting('evc_number', rawEvc);
    setSetting('manual_evc_number', rawEvc);
    setSetting('edahab_number', rawEdahab);
    setSetting('premier_wallet_number', rawPremier);
    setSetting('manual_merchant_name', merchantName);

    res.json({
      success: true,
      settings: {
        receiverNumber: rawEvc,
        edahabNumber: rawEdahab,
        premierWalletNumber: rawPremier,
        merchantName
      }
    });
  });

  app.post('/api/admin/change-passcode', requireAdmin, (req, res) => {
    if (isEnvAdminPasscodeSet()) {
      return res.status(400).json({
        success: false,
        message: 'Furaha maamulka waxaa lagu maamulaa ADMIN_PASSCODE ee server secrets.'
      });
    }
    const currentPasscode = String(req.body?.currentPasscode || '').trim();
    const newPasscode = String(req.body?.newPasscode || '').trim();
    if (!verifyAdminCredentials(currentPasscode)) {
      return res.status(401).json({ success: false, message: 'Furaha hadda jira waa khalad.' });
    }
    if (newPasscode.length < 6 || newPasscode.length > 128) {
      return res.status(400).json({ success: false, message: 'Furaha cusub waa inuu ahaadaa ugu yaraan 6 xaraf.' });
    }
    setSetting('admin_passcode_hash', hashScryptPasscode(newPasscode));
    res.json({ success: true, message: 'Furaha maamulka waa la beddelay.' });
  });

  // Dedicated admin page route
  app.get('/admin', (_req, res) => {
    const indexPath = path.resolve(__dirname, 'index.html');
    if (fs.existsSync(indexPath)) {
      res.sendFile(indexPath);
    } else {
      res.status(404).send('Admin page not found');
    }
  });

  // Setup Vite middleware in development or serve static files in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(Number(PORT), '0.0.0.0', () => {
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
