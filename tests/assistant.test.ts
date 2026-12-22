import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { GoogleGenAI } from '@google/genai';

import {
  DEFAULT_WHATSAPP_GRAPH_API_VERSION,
  WHATSAPP_GRAPH_HOST,
  describeWhatsAppConfig,
  extractWhatsAppInboundMessages,
  redactWhatsAppSecrets,
  resolveWhatsAppConfig,
  sendWhatsAppTextMessage,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from '../server/whatsapp';
import {
  ASSISTANT_SPECIALISTS,
  buildFitnessGroundedFacts,
  buildNutritionGroundedFacts,
  buildSalesGroundedFacts,
  detectAssistantLanguage,
  detectHumanHandoffRequest,
  detectMedicalRedFlag,
  routeToSpecialist,
  runFitPlanAssistantTurn,
  type AssistantBusinessConfig,
} from '../server/assistant';

process.env.FITPLAN_NO_LISTEN = '1';
process.env.NODE_ENV = 'test';

const { createFitPlanApp } = await import('../server');

const TEST_WA_ENV = {
  WHATSAPP_ACCESS_TOKEN: 'EAAG_TEST_TOKEN_SECRET_999999',
  WHATSAPP_PHONE_NUMBER_ID: '123456789012345',
  WHATSAPP_VERIFY_TOKEN: 'fitplan_verify_token_test_abc',
  WHATSAPP_APP_SECRET: 'meta_app_secret_test_xyz_123',
};

const TEST_BIZ: AssistantBusinessConfig = {
  receiverNumber: '0615000101',
  edahabNumber: '0650000101',
  premierWalletNumber: '0630000101',
  merchantName: 'FitPlan Somalia',
  supportPhone: '0615000101',
  supportHours: 'Sabti – Khamiis · 08:00 AM – 09:00 PM',
  evcApiConfigured: false,
  evcTestOnly: false,
  tiers: {
    '1m': { id: '1m', months: 1, priceUsd: 5, totalDays: 30, label: 'Hal Bil (1 Month)' },
    '3m': { id: '3m', months: 3, priceUsd: 10, totalDays: 90, label: 'Saddex Bilood (3 Months)' },
    '6m': { id: '6m', months: 6, priceUsd: 15, totalDays: 180, label: 'Lix Bilood (6 Months)' },
  },
};

function makeMockAiClient(
  handler: (req: {
    model: string;
    input: unknown;
    system_instruction?: string;
    store?: boolean;
  }) => { output_text: string },
): GoogleGenAI {
  return {
    interactions: {
      create: async (req: {
        model: string;
        input: unknown;
        system_instruction?: string;
        store?: boolean;
      }) => handler(req),
    },
  } as unknown as GoogleGenAI;
}

function signMetaPayload(rawBody: string, secret: string): string {
  const hex = crypto.createHmac('sha256', secret).update(Buffer.from(rawBody, 'utf8')).digest('hex');
  return `sha256=${hex}`;
}

async function startTestServer(options: Parameters<typeof createFitPlanApp>[0]) {
  const { app, db } = await createFitPlanApp(options);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    db,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

describe('WhatsApp Cloud API helper (server/whatsapp.ts)', () => {
  it('validates config strictly and never exposes secrets in describeWhatsAppConfig', () => {
    const missing = resolveWhatsAppConfig({});
    assert.equal(missing.configured, false);
    if (!missing.configured) assert.equal(missing.reasonCode, 'missing_credentials');

    const badPhone = resolveWhatsAppConfig({ ...TEST_WA_ENV, WHATSAPP_PHONE_NUMBER_ID: 'not-digits' });
    assert.equal(badPhone.configured, false);
    if (!badPhone.configured) assert.equal(badPhone.reasonCode, 'invalid_phone_number_id');

    const badVer = resolveWhatsAppConfig({ ...TEST_WA_ENV, WHATSAPP_GRAPH_API_VERSION: 'http://evil' });
    assert.equal(badVer.configured, false);
    if (!badVer.configured) assert.equal(badVer.reasonCode, 'invalid_api_version');

    const valid = resolveWhatsAppConfig(TEST_WA_ENV);
    assert.equal(valid.configured, true);
    if (!valid.configured) return;
    assert.equal(valid.graphApiVersion, DEFAULT_WHATSAPP_GRAPH_API_VERSION);

    const summary = describeWhatsAppConfig(valid);
    assert.equal(summary.configured, true);
    assert.equal(summary.webhookVerifyReady, true);
    assert.equal('accessToken' in summary, false);
    assert.equal('appSecret' in summary, false);
    assert.equal('verifyToken' in summary, false);
  });

  it('verifies Meta GET webhook challenge with fail-closed behavior', () => {
    const unset = verifyMetaWebhookChallenge({
      mode: 'subscribe',
      verifyToken: 'anything',
      challenge: '12345',
      expectedVerifyToken: '',
    });
    assert.equal(unset.ok, false);
    if (!unset.ok) assert.equal(unset.status, 503);

    const wrong = verifyMetaWebhookChallenge({
      mode: 'subscribe',
      verifyToken: 'wrong',
      challenge: '12345',
      expectedVerifyToken: TEST_WA_ENV.WHATSAPP_VERIFY_TOKEN,
    });
    assert.equal(wrong.ok, false);
    if (!wrong.ok) assert.equal(wrong.status, 403);

    const ok = verifyMetaWebhookChallenge({
      mode: 'subscribe',
      verifyToken: TEST_WA_ENV.WHATSAPP_VERIFY_TOKEN,
      challenge: 'challenge_ok_987',
      expectedVerifyToken: TEST_WA_ENV.WHATSAPP_VERIFY_TOKEN,
    });
    assert.deepEqual(ok, { ok: true, challenge: 'challenge_ok_987' });
  });

  it('verifies Meta POST HMAC-SHA256 signature against exact raw body', () => {
    const raw = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account' }), 'utf8');
    const sig = signMetaPayload(raw.toString('utf8'), TEST_WA_ENV.WHATSAPP_APP_SECRET);

    assert.deepEqual(
      verifyMetaWebhookSignature({
        rawBody: raw,
        signatureHeader: sig,
        appSecret: TEST_WA_ENV.WHATSAPP_APP_SECRET,
      }),
      { valid: true },
    );

    const tampered = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account', x: 1 }), 'utf8');
    const bad = verifyMetaWebhookSignature({
      rawBody: tampered,
      signatureHeader: sig,
      appSecret: TEST_WA_ENV.WHATSAPP_APP_SECRET,
    });
    assert.equal(bad.valid, false);

    const missing = verifyMetaWebhookSignature({
      rawBody: raw,
      signatureHeader: undefined,
      appSecret: TEST_WA_ENV.WHATSAPP_APP_SECRET,
    });
    assert.equal(missing.valid, false);
  });

  it('extracts text and interactive messages while ignoring status receipts and masking phone numbers', () => {
    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: '252615123456', profile: { name: 'Amina' } }],
                messages: [
                  {
                    id: 'wamid.HBg111',
                    from: '252615123456',
                    timestamp: '1734800000',
                    type: 'text',
                    text: { body: 'Immisa kaloori ayaa ku jira bariis?' },
                  },
                  {
                    id: 'wamid.HBg222',
                    from: '252615123456',
                    timestamp: '1734800005',
                    type: 'interactive',
                    interactive: { button_reply: { id: 'sales', title: 'Qiimaha $5' } },
                  },
                ],
                statuses: [{ id: 'wamid.status1', status: 'delivered' }],
              },
            },
          ],
        },
      ],
    };

    const msgs = extractWhatsAppInboundMessages(payload, 'pepper');
    assert.equal(msgs.length, 2);
    assert.equal(msgs[0].messageId, 'wamid.HBg111');
    assert.equal(msgs[0].profileName, 'Amina');
    assert.equal(msgs[0].maskedFrom, '25261****456');
    assert.equal(msgs[1].text, 'Qiimaha $5');
    assert.notEqual(msgs[0].userHash, msgs[0].from);

    const onlyStatuses = extractWhatsAppInboundMessages(
      {
        object: 'whatsapp_business_account',
        entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.s', status: 'read' }] } }] }],
      },
      'pepper',
    );
    assert.equal(onlyStatuses.length, 0);
  });

  it('sends replies strictly to graph.facebook.com and redacts secrets on error', async () => {
    const cfg = resolveWhatsAppConfig(TEST_WA_ENV);
    assert.equal(cfg.configured, true);
    if (!cfg.configured) return;

    let capturedUrl = '';
    const okRes = await sendWhatsAppTextMessage({
      config: cfg,
      to: '252615123456',
      body: 'Ku soo dhawoow FitPlan Somalia!',
      fetchImpl: async (url) => {
        capturedUrl = String(url);
        return new Response(JSON.stringify({ messages: [{ id: 'wamid.out1' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    });
    assert.equal(okRes.ok, true);
    assert.ok(capturedUrl.startsWith(`${WHATSAPP_GRAPH_HOST}/`));

    const errRes = await sendWhatsAppTextMessage({
      config: cfg,
      to: '252615123456',
      body: 'test',
      fetchImpl: async () =>
        new Response(`invalid Bearer ${TEST_WA_ENV.WHATSAPP_ACCESS_TOKEN}`, { status: 401 }),
    });
    assert.equal(errRes.ok, false);
    if (!errRes.ok) {
      assert.equal(errRes.outcome, 'HTTP_ERROR');
      assert.equal(errRes.safeError.includes(TEST_WA_ENV.WHATSAPP_ACCESS_TOKEN), false);
    }

    const redacted = redactWhatsAppSecrets(`access_token=${TEST_WA_ENV.WHATSAPP_ACCESS_TOKEN}`, [
      TEST_WA_ENV.WHATSAPP_ACCESS_TOKEN,
    ]);
    assert.equal(redacted.includes(TEST_WA_ENV.WHATSAPP_ACCESS_TOKEN), false);
  });
});

describe('4-Specialist AI Assistant engine (server/assistant.ts)', () => {
  it('defaults to Somali and switches to English when requested or English-dominant', () => {
    assert.equal(detectAssistantLanguage('Salaan, sidee tahay?'), 'so');
    assert.equal(detectAssistantLanguage('Hello, what is the price of the plan?'), 'en');
    assert.equal(detectAssistantLanguage('Salaan', 'en'), 'en');
    assert.equal(detectAssistantLanguage('Hello there', 'so'), 'so');
  });

  it('routes queries accurately across all 4 specialists', () => {
    assert.equal(ASSISTANT_SPECIALISTS.length, 4);
    assert.equal(routeToSpecialist('Immisa kaloori ayaa ku jira bariis iyo digaag?'), 'nutrition');
    assert.equal(routeToSpecialist('How many sets and reps for squat workout?'), 'fitness');
    assert.equal(routeToSpecialist('How much is the 3 month plan price?'), 'sales');
    assert.equal(routeToSpecialist('My login QR pass and PDF download are not working'), 'support');
    assert.equal(routeToSpecialist('random text', 'sales'), 'sales');
  });

  it('grounds nutrition, fitness, and sales strictly in verified FitPlan data without inventing values', () => {
    const knownFood = buildNutritionGroundedFacts('200g bariis');
    assert.ok(knownFood.factsText.includes('VERIFIED_FITPLAN_SOMALI_FOODS'));
    assert.ok(knownFood.sources.some((s) => s.startsWith('food:')));
    assert.ok(knownFood.factsText.includes('200g'));

    const unknownFood = buildNutritionGroundedFacts('dragonfruitxyz999');
    assert.ok(unknownFood.factsText.includes('DO NOT invent calories'));
    assert.equal((unknownFood.structuredFacts.foods as unknown[]).length, 0);

    const fit = buildFitnessGroundedFacts('squat sets reps');
    assert.ok(fit.sources.some((s) => s.includes('squat')));

    const sales = buildSalesGroundedFacts(TEST_BIZ);
    assert.ok(sales.factsText.includes('$5'));
    assert.ok(sales.factsText.includes('$10'));
    assert.ok(sales.factsText.includes('$15'));
  });

  it('detects human handoff requests and medical red flags safely', async () => {
    assert.equal(detectHumanHandoffRequest('Waxaan rabaa inaan la hadlo qof bini-aadam ah'), true);
    assert.equal(detectHumanHandoffRequest('Please connect me to a human agent'), true);
    assert.equal(detectMedicalRedFlag('I have severe chest pain and difficulty breathing'), true);

    // When AI is missing and user reports urgent medical symptoms, return safe guidance immediately
    const safetyRes = await runFitPlanAssistantTurn({
      aiClient: null,
      message: 'I have chest pain and cannot breathe',
      businessConfig: TEST_BIZ,
    });
    assert.equal(safetyRes.ok, true);
    if (safetyRes.ok) {
      assert.equal(safetyRes.medicalSafetyNotice, true);
      assert.equal(safetyRes.handoffSuggested, true);
      assert.equal(safetyRes.modelUsed, 'safety-guard');
    }

    // Normal turn with null AI client returns honest ai_not_configured without fabricating answers
    const missingAi = await runFitPlanAssistantTurn({
      aiClient: null,
      message: 'What is the price of the 1 month plan?',
      businessConfig: TEST_BIZ,
    });
    assert.equal(missingAi.ok, false);
    if (!missingAi.ok) {
      assert.equal(missingAi.errorCode, 'ai_not_configured');
      assert.ok(missingAi.verifiedFacts);
    }

    // Mocked Gemini Interactions API is called with store: false
    let capturedStore: boolean | undefined;
    const mockRes = await runFitPlanAssistantTurn({
      aiClient: makeMockAiClient((req) => {
        capturedStore = req.store;
        assert.ok(String(req.system_instruction).includes('$5'));
        return { output_text: 'FitPlan waa $5 (1 bil), $10 (3 bilood), iyo $15 (6 bilood).' };
      }),
      message: 'Qiimaha xirmooyinka immisa weeye?',
      businessConfig: TEST_BIZ,
    });
    assert.equal(capturedStore, false);
    assert.equal(mockRes.ok, true);
    if (mockRes.ok) {
      assert.equal(mockRes.specialist, 'sales');
      assert.equal(mockRes.language, 'so');
    }
  });
});

describe('Assistant & Meta WhatsApp HTTP integration (server.ts)', () => {
  let tmpDir = '';
  const prevEnv: Record<string, string | undefined> = {};
  const ENV_KEYS = [
    'WHATSAPP_ACCESS_TOKEN',
    'WHATSAPP_PHONE_NUMBER_ID',
    'WHATSAPP_VERIFY_TOKEN',
    'WHATSAPP_APP_SECRET',
    'WHATSAPP_GRAPH_API_VERSION',
    'ADMIN_PASSCODE',
    'DB_DRIVER',
    'MYSQL_HOST',
  ];

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitplan-ai-test-'));
    for (const k of ENV_KEYS) prevEnv[k] = process.env[k];
    delete process.env.DB_DRIVER;
    delete process.env.MYSQL_HOST;
    process.env.ADMIN_PASSCODE = 'TestAdminPass_2026!';
    Object.assign(process.env, TEST_WA_ENV);
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (prevEnv[k] === undefined) delete process.env[k];
      else process.env[k] = prevEnv[k];
    }
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('exposes safe public status, handles chat persistence, unauth pass protection, and handoff', async () => {
    const mockAi = makeMockAiClient(() => ({
      output_text: 'Bariis 100g waxaa ku jira qiyaas xaqiijisan oo laga soo qaaday xogta FitPlan.',
    }));
    const srv = await startTestServer({
      dataDir: tmpDir,
      disableExternalAi: true,
      assistantAiClientOverride: mockAi,
      tokenSecret: 'test-secret-pepper',
    });

    try {
      const statusRes = await fetch(`${srv.baseUrl}/api/assistant/status`);
      assert.equal(statusRes.status, 200);
      const statusText = await statusRes.text();
      assert.equal(statusText.includes(TEST_WA_ENV.WHATSAPP_ACCESS_TOKEN), false);
      assert.equal(statusText.includes(TEST_WA_ENV.WHATSAPP_APP_SECRET), false);
      assert.equal(statusText.includes(TEST_WA_ENV.WHATSAPP_VERIFY_TOKEN), false);
      const statusJson = JSON.parse(statusText);
      assert.equal(statusJson.aiConfigured, true);
      assert.equal(statusJson.defaultLanguage, 'so');
      assert.equal(statusJson.specialists.length, 4);

      // Chat turn with fake/unauthenticated passCode must NOT leak pass details
      const chatRes = await fetch(`${srv.baseUrl}/api/assistant/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: 'web_sess_1',
          message: 'Immisa kaloori ayaa ku jira bariis?',
          passCode: 'FP-FAKE-1234',
        }),
      });
      assert.equal(chatRes.status, 200);
      const chatJson = await chatRes.json();
      assert.equal(chatJson.success, true);
      assert.equal(chatJson.specialist, 'nutrition');
      assert.equal(chatJson.language, 'so');
      assert.ok(chatJson.conversationId);

      // Explicit human support request creates a linked service_requests entry
      const handoffRes = await fetch(`${srv.baseUrl}/api/assistant/handoff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: 'web_sess_1',
          reason: 'Lacagtayda ayaan rabaa in la ii xaqiijiyo',
        }),
      });
      assert.equal(handoffRes.status, 200);
      const handoffJson = await handoffRes.json();
      assert.equal(handoffJson.handoffStatus, 'HUMAN_REQUESTED');
      assert.ok(handoffJson.requestId);

      const srRow = await srv.db.get<{ id: string; source: string }>(
        'SELECT id, source FROM service_requests WHERE id = ?',
        [handoffJson.requestId],
      );
      assert.equal(srRow?.source, 'web_ai');
    } finally {
      await srv.close();
    }
  });

  it('verifies WhatsApp GET challenge, enforces POST HMAC, deduplicates wamid, and respects HUMAN_HANDOFF', async () => {
    const sentMessages: Array<{ to: string; body: string }> = [];
    const mockAi = makeMockAiClient(() => ({
      output_text: 'FitPlan waa $5, $10, iyo $15. Fadlan noo soo dir su’aashaada!',
    }));

    const srv = await startTestServer({
      dataDir: tmpDir,
      disableExternalAi: true,
      assistantAiClientOverride: mockAi,
      whatsAppFetchImpl: async (_url, init) => {
        const parsed = JSON.parse(String(init?.body || '{}'));
        sentMessages.push({ to: parsed.to, body: parsed.text?.body || '' });
        return new Response(
          JSON.stringify({ messages: [{ id: `wamid.out.${sentMessages.length}` }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
      tokenSecret: 'test-secret-pepper',
    });

    try {
      // GET challenge check
      const badChallenge = await fetch(
        `${srv.baseUrl}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc`,
      );
      assert.equal(badChallenge.status, 403);

      const okChallenge = await fetch(
        `${srv.baseUrl}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(TEST_WA_ENV.WHATSAPP_VERIFY_TOKEN)}&hub.challenge=hello_meta_123`,
      );
      assert.equal(okChallenge.status, 200);
      assert.equal(await okChallenge.text(), 'hello_meta_123');

      // POST with invalid signature -> 401
      const waPayloadObj = {
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                value: {
                  contacts: [{ wa_id: '252615888999', profile: { name: 'Hassan' } }],
                  messages: [
                    {
                      id: 'wamid.inbound.001',
                      from: '252615888999',
                      timestamp: '1734800100',
                      type: 'text',
                      text: { body: 'Qiimaha xirmooyinka immisa? Waxaan rabaa qof bini-aadam ah.' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      };
      const waBody = JSON.stringify(waPayloadObj);
      const invalidPost = await fetch(`${srv.baseUrl}/api/webhooks/whatsapp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hub-signature-256': `sha256=${'0'.repeat(64)}`,
        },
        body: waBody,
      });
      assert.equal(invalidPost.status, 401);

      // POST with valid HMAC -> processes, replies via Meta Graph API, and creates handoff request
      const validSig = signMetaPayload(waBody, TEST_WA_ENV.WHATSAPP_APP_SECRET);
      const okPost = await fetch(`${srv.baseUrl}/api/webhooks/whatsapp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hub-signature-256': validSig,
        },
        body: waBody,
      });
      assert.equal(okPost.status, 200);
      const okJson = await okPost.json();
      assert.equal(okJson.processed, 1);
      assert.equal(okJson.duplicates, 0);
      assert.equal(okJson.replied, 1);
      assert.equal(okJson.handoffs, 1);
      assert.equal(sentMessages.length, 1);

      // Duplicate delivery of exact same wamid -> idempotent, zero extra reply
      const dupPost = await fetch(`${srv.baseUrl}/api/webhooks/whatsapp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hub-signature-256': validSig,
        },
        body: waBody,
      });
      assert.equal(dupPost.status, 200);
      const dupJson = await dupPost.json();
      assert.equal(dupJson.duplicates, 1);
      assert.equal(dupJson.replied, 0);
      assert.equal(sentMessages.length, 1);

      // Admin endpoints reject unauthenticated callers
      const unauthAdmin = await fetch(`${srv.baseUrl}/api/admin/assistant/conversations`);
      assert.equal(unauthAdmin.status, 401);

      // Log in as Admin and verify conversation list, transcript, reply -> HUMAN_HANDOFF
      const loginRes = await fetch(`${srv.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'TestAdminPass_2026!' }),
      });
      assert.equal(loginRes.status, 200);
      const { token } = await loginRes.json();
      assert.ok(token);

      const listRes = await fetch(`${srv.baseUrl}/api/admin/assistant/conversations?channel=whatsapp`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(listRes.status, 200);
      const listJson = await listRes.json();
      assert.equal(listJson.conversations.length, 1);
      const convId = listJson.conversations[0].id;
      assert.equal(listJson.conversations[0].customer_phone_masked, '25261****999');

      // Admin replies and takes over conversation
      const replyRes = await fetch(`${srv.baseUrl}/api/admin/assistant/conversations/${convId}/reply`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: 'Salaan Hassan, waan ku caawinaynaa hadda.' }),
      });
      assert.equal(replyRes.status, 200);
      const replyJson = await replyRes.json();
      assert.equal(replyJson.handoffStatus, 'HUMAN_HANDOFF');

      // Next inbound WhatsApp message during HUMAN_HANDOFF must NOT trigger AI auto-reply
      const secondPayload = JSON.stringify({
        ...waPayloadObj,
        entry: [
          {
            changes: [
              {
                value: {
                  contacts: [{ wa_id: '252615888999', profile: { name: 'Hassan' } }],
                  messages: [
                    {
                      id: 'wamid.inbound.002',
                      from: '252615888999',
                      timestamp: '1734800200',
                      type: 'text',
                      text: { body: 'Mahadsanid, waxaan sugayaa jawaabtaada' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
      const secondRes = await fetch(`${srv.baseUrl}/api/webhooks/whatsapp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hub-signature-256': signMetaPayload(secondPayload, TEST_WA_ENV.WHATSAPP_APP_SECRET),
        },
        body: secondPayload,
      });
      assert.equal(secondRes.status, 200);
      const secondJson = await secondRes.json();
      assert.equal(secondJson.processed, 1);
      assert.equal(secondJson.replied, 0);
      assert.equal(sentMessages.length, 1);
    } finally {
      await srv.close();
    }
  });
});
