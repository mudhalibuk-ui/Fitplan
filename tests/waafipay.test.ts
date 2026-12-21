import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import {
  WAAFIPAY_ENDPOINTS,
  DEFAULT_WAAFIPAY_TIMEOUT_MS,
  buildApiPurchaseRequest,
  classifyWaafiPayWebhookEvent,
  describeWaafiPayConfig,
  executeWaafiPayPurchase,
  executeWaafiPayReversal,
  executeWaafiPayTransactionInquiry,
  formatUsdAmount,
  isSafeWaafiPayEndpoint,
  maskPhoneForAudit,
  normalizeSomaliEvcPhone,
  redactObjectForAudit,
  redactWaafiPaySecrets,
  resolveWaafiPayConfig,
  resolveWaafiPayWebhookSecret,
  validateWaafiPayPurchaseResponse,
  verifyWaafiPayWebhookSignature,
  type WaafiPayConfigValid,
} from '../server/waafipay';

const TEST_SANDBOX_ENV = {
  WAAFIPAY_ENV: 'sandbox',
  WAAFIPAY_MERCHANT_UID: 'M_TEST_UID_999',
  WAAFIPAY_API_USER_ID: 'U_TEST_USER_888',
  WAAFIPAY_API_KEY: 'API-TEST-SECRET-KEY-XYZ123',
};

const TEST_PROD_ENV = {
  WAAFIPAY_ENV: 'production',
  WAAFIPAY_MERCHANT_UID: 'M_PROD_FAKE_111',
  WAAFIPAY_API_USER_ID: 'U_PROD_FAKE_222',
  WAAFIPAY_API_KEY: 'API-PROD-FAKE-SECRET-ABC789',
};

describe('WaafiPay Client Module (Step 1 — Isolated)', () => {
  describe('strict Sandbox / Production environment selection', () => {
    it('selects official sandbox endpoint only when WAAFIPAY_ENV=sandbox', () => {
      const cfg = resolveWaafiPayConfig(TEST_SANDBOX_ENV);
      assert.equal(cfg.configured, true);
      if (!cfg.configured) return;
      assert.equal(cfg.env, 'sandbox');
      assert.equal(cfg.endpoint, 'https://sandbox.waafipay.com/asm');
      assert.equal(cfg.timeoutMs, DEFAULT_WAAFIPAY_TIMEOUT_MS);

      const summary = describeWaafiPayConfig(cfg);
      assert.equal(summary.env, 'sandbox');
      assert.equal(summary.endpoint, WAAFIPAY_ENDPOINTS.sandbox);
      assert.equal('apiKey' in summary, false);
      assert.equal('merchantUid' in summary, false);
      assert.equal('apiUserId' in summary, false);
    });

    it('selects official production endpoint only when WAAFIPAY_ENV=production', () => {
      const cfg = resolveWaafiPayConfig({ ...TEST_PROD_ENV, WAAFIPAY_TIMEOUT_MS: '25000' });
      assert.equal(cfg.configured, true);
      if (!cfg.configured) return;
      assert.equal(cfg.env, 'production');
      assert.equal(cfg.endpoint, 'https://api.waafipay.net/asm');
      assert.equal(cfg.timeoutMs, 25000);
    });

    it('rejects missing env, invalid env, missing credentials, and invalid timeouts without falling back', () => {
      const missingEnv = resolveWaafiPayConfig({
        WAAFIPAY_MERCHANT_UID: 'M',
        WAAFIPAY_API_USER_ID: 'U',
        WAAFIPAY_API_KEY: 'K',
      });
      assert.equal(missingEnv.configured, false);
      if (!missingEnv.configured) assert.equal(missingEnv.reasonCode, 'missing_env');

      const invalidEnv = resolveWaafiPayConfig({ ...TEST_SANDBOX_ENV, WAAFIPAY_ENV: 'staging' });
      assert.equal(invalidEnv.configured, false);
      if (!invalidEnv.configured) assert.equal(invalidEnv.reasonCode, 'invalid_env');

      const missingKey = resolveWaafiPayConfig({
        WAAFIPAY_ENV: 'production',
        WAAFIPAY_MERCHANT_UID: 'M',
        WAAFIPAY_API_USER_ID: 'U',
      });
      assert.equal(missingKey.configured, false);
      if (!missingKey.configured) {
        assert.equal(missingKey.env, 'production');
        assert.equal(missingKey.reasonCode, 'missing_credentials');
        assert.ok(missingKey.message.includes('WAAFIPAY_API_KEY'));
      }

      const badTimeout = resolveWaafiPayConfig({ ...TEST_SANDBOX_ENV, WAAFIPAY_TIMEOUT_MS: '100' });
      assert.equal(badTimeout.configured, false);
      if (!badTimeout.configured) assert.equal(badTimeout.reasonCode, 'invalid_timeout');
    });

    it('allowlists only exact HTTPS WaafiPay /asm endpoints', () => {
      assert.equal(isSafeWaafiPayEndpoint('https://sandbox.waafipay.com/asm'), true);
      assert.equal(isSafeWaafiPayEndpoint('https://api.waafipay.net/asm'), true);
      assert.equal(isSafeWaafiPayEndpoint('http://sandbox.waafipay.com/asm'), false);
      assert.equal(isSafeWaafiPayEndpoint('https://evil.example.com/asm'), false);
      assert.equal(isSafeWaafiPayEndpoint('https://api.waafipay.net/asm?x=1'), false);
      assert.equal(isSafeWaafiPayEndpoint('https://api.waafipay.net/other'), false);
      assert.equal(isSafeWaafiPayEndpoint('http://127.0.0.1:3000/asm'), false);
    });
  });

  describe('Somali EVC Plus phone normalization', () => {
    it('normalizes valid Hormuud EVC Plus formats (61 & 77) to 252XXXXXXXXX', () => {
      const cases = [
        { raw: '0615001122', expected: '252615001122', local: '0615001122', prefix: '61' },
        { raw: '615001122', expected: '252615001122', local: '0615001122', prefix: '61' },
        { raw: '+252 61 500 1122', expected: '252615001122', local: '0615001122', prefix: '61' },
        { raw: '00252-615-001122', expected: '252615001122', local: '0615001122', prefix: '61' },
        { raw: '252615001122', expected: '252615001122', local: '0615001122', prefix: '61' },
        { raw: '+252 0615001122', expected: '252615001122', local: '0615001122', prefix: '61' },
        { raw: '0770123456', expected: '252770123456', local: '0770123456', prefix: '77' },
        { raw: '+252770123456', expected: '252770123456', local: '0770123456', prefix: '77' },
      ];
      for (const c of cases) {
        const res = normalizeSomaliEvcPhone(c.raw);
        assert.equal(res.valid, true, `Expected valid for "${c.raw}"`);
        if (!res.valid) continue;
        assert.equal(res.normalized, c.expected);
        assert.equal(res.localNumber, c.local);
        assert.equal(res.prefix, c.prefix);
        assert.ok(!res.masked.includes(c.expected.slice(5, 9)));
      }
    });

    it('rejects empty, malformed, non-Somali, wrong-length, and non-EVC prefixes', () => {
      assert.equal(normalizeSomaliEvcPhone('').valid, false);
      assert.equal(normalizeSomaliEvcPhone('   ').valid, false);
      assert.equal(normalizeSomaliEvcPhone(null).valid, false);

      const badChars = normalizeSomaliEvcPhone('06150abc22');
      assert.equal(badChars.valid, false);
      if (!badChars.valid) assert.equal(badChars.reasonCode, 'invalid_characters');

      const foreign = normalizeSomaliEvcPhone('+254712345678');
      assert.equal(foreign.valid, false);
      if (!foreign.valid) assert.equal(foreign.reasonCode, 'unsupported_country_code');

      const foreign00 = normalizeSomaliEvcPhone('00447911123456');
      assert.equal(foreign00.valid, false);
      if (!foreign00.valid) assert.equal(foreign00.reasonCode, 'unsupported_country_code');

      const tooShort = normalizeSomaliEvcPhone('06150011');
      assert.equal(tooShort.valid, false);
      if (!tooShort.valid) assert.equal(tooShort.reasonCode, 'invalid_length');

      const tooLong = normalizeSomaliEvcPhone('061500112233');
      assert.equal(tooLong.valid, false);
      if (!tooLong.valid) assert.equal(tooLong.reasonCode, 'invalid_length');

      // Other Somali operators (e.g., Telesom 63, Somtel 65/66, Golis 90) rejected for EVC Plus
      for (const nonEvc of ['0634001122', '0659001122', '0661001122', '0907001122']) {
        const res = normalizeSomaliEvcPhone(nonEvc);
        assert.equal(res.valid, false, `Expected rejected for non-EVC "${nonEvc}"`);
        if (!res.valid) assert.equal(res.reasonCode, 'unsupported_prefix');
      }
    });
  });

  describe('API_PURCHASE / MWALLET_ACCOUNT request builder', () => {
    const cfg = resolveWaafiPayConfig(TEST_SANDBOX_ENV) as WaafiPayConfigValid;

    it('builds exact WaafiPay API_PURCHASE payload with formatted USD amount and normalized phone', () => {
      assert.equal(formatUsdAmount(5), '5.00');
      assert.equal(formatUsdAmount(10), '10.00');
      assert.equal(formatUsdAmount(15), '15.00');
      assert.equal(formatUsdAmount(0), null);
      assert.equal(formatUsdAmount(-5), null);
      assert.equal(formatUsdAmount(Number.NaN), null);

      const built = buildApiPurchaseRequest(cfg, {
        phone: '0615 001 122',
        amountUsd: 10,
        referenceId: 'EVC-3M-TEST01',
        description: 'FitPlan 3 Months\nSubscription',
        requestId: 'req-fixed-123',
        timestamp: '2026-12-20T10:00:00.000Z',
      });
      assert.equal(built.ok, true);
      if (!built.ok) return;

      assert.equal(built.payload.schemaVersion, '1.0');
      assert.equal(built.payload.requestId, 'req-fixed-123');
      assert.equal(built.payload.timestamp, '2026-12-20T10:00:00.000Z');
      assert.equal(built.payload.channelName, 'WEB');
      assert.equal(built.payload.serviceName, 'API_PURCHASE');
      assert.equal(built.payload.serviceParams.merchantUid, cfg.merchantUid);
      assert.equal(built.payload.serviceParams.apiUserId, cfg.apiUserId);
      assert.equal(built.payload.serviceParams.apiKey, cfg.apiKey);
      assert.equal(built.payload.serviceParams.paymentMethod, 'MWALLET_ACCOUNT');
      assert.equal(built.payload.serviceParams.payerInfo.accountNo, '252615001122');
      assert.equal(built.payload.serviceParams.transactionInfo.referenceId, 'EVC-3M-TEST01');
      assert.equal(built.payload.serviceParams.transactionInfo.invoiceId, 'EVC-3M-TEST01');
      assert.equal(built.payload.serviceParams.transactionInfo.amount, '10.00');
      assert.equal(built.payload.serviceParams.transactionInfo.currency, 'USD');
      assert.equal(built.payload.serviceParams.transactionInfo.description, 'FitPlan 3 Months Subscription');
    });

    it('rejects invalid phone, zero/negative amount, invalid referenceId, and empty description', () => {
      assert.equal(
        buildApiPurchaseRequest(cfg, { phone: '0635001122', amountUsd: 5, referenceId: 'REF-1', description: 'Test' }).ok,
        false,
      );
      assert.equal(
        buildApiPurchaseRequest(cfg, { phone: '0615001122', amountUsd: 0, referenceId: 'REF-1', description: 'Test' }).ok,
        false,
      );
      assert.equal(
        buildApiPurchaseRequest(cfg, { phone: '0615001122', amountUsd: 5, referenceId: 'BAD REF!', description: 'Test' }).ok,
        false,
      );
      assert.equal(
        buildApiPurchaseRequest(cfg, { phone: '0615001122', amountUsd: 5, referenceId: 'REF-1', description: '   ' }).ok,
        false,
      );
    });
  });

  describe('strict response validation (responseCode 2001 alone NEVER approves)', () => {
    const baseExpected = { expectedAmountUsd: 10, expectedCurrency: 'USD', expectedReferenceId: 'EVC-3M-ABC123' };

    it('approves ONLY when HTTP 2xx, responseCode=2001, errorCode=0, state=APPROVED, amount matches, ref matches, and transactionId exists', () => {
      const res = validateWaafiPayPurchaseResponse({
        httpOk: true,
        httpStatus: 200,
        ...baseExpected,
        body: {
          schemaVersion: '1.0',
          responseCode: '2001',
          errorCode: '0',
          responseMsg: 'RCS_SUCCESS',
          params: {
            accountNo: '252615001122',
            accountType: 'MWALLET_ACCOUNT',
            state: 'APPROVED',
            merchantCharges: '0.1',
            referenceId: 'EVC-3M-ABC123',
            transactionId: 'TXN-998877',
            issuerTransactionId: 'ISR-998877',
            txAmount: '10.00',
            currency: 'USD',
          },
        },
      });
      assert.equal(res.status, 'APPROVED');
      assert.equal(res.isApproved, true);
      assert.equal(res.transactionId, 'TXN-998877');
      assert.equal(res.issuerTransactionId, 'ISR-998877');
      assert.equal(res.txAmount, 10);
      assert.equal(res.maskedAccountNo, '25261****122');
    });

    it('NEVER approves responseCode 2001 when params.state is missing, empty, PENDING, DECLINED, CANCELLED, or FAILED', () => {
      const nonApprovedStates = [
        { state: undefined, expectedStatus: 'PENDING' },
        { state: '', expectedStatus: 'PENDING' },
        { state: 'PENDING', expectedStatus: 'PENDING' },
        { state: 'PROCESSING', expectedStatus: 'PENDING' },
        { state: 'DECLINED', expectedStatus: 'DECLINED' },
        { state: 'CANCELLED', expectedStatus: 'CANCELLED' },
        { state: 'FAILED', expectedStatus: 'FAILED' },
        { state: 'UNKNOWN_CUSTOM', expectedStatus: 'PENDING' },
      ];
      for (const tc of nonApprovedStates) {
        const res = validateWaafiPayPurchaseResponse({
          httpOk: true,
          httpStatus: 200,
          ...baseExpected,
          body: {
            responseCode: '2001',
            errorCode: '0',
            responseMsg: 'RCS_SUCCESS',
            params: {
              state: tc.state,
              referenceId: 'EVC-3M-ABC123',
              transactionId: 'TXN-1',
              txAmount: '10.00',
            },
          },
        });
        assert.equal(res.isApproved, false, `Must NOT approve state="${String(tc.state)}"`);
        assert.equal(res.status, tc.expectedStatus);
      }

      // responseCode 2001 with missing params entirely
      const noParams = validateWaafiPayPurchaseResponse({
        httpOk: true,
        httpStatus: 200,
        ...baseExpected,
        body: { responseCode: '2001', responseMsg: 'RCS_SUCCESS' },
      });
      assert.equal(noParams.isApproved, false);
      assert.equal(noParams.status, 'PENDING');

      // responseCode 2001 with non-zero errorCode
      const nonzeroErr = validateWaafiPayPurchaseResponse({
        httpOk: true,
        httpStatus: 200,
        ...baseExpected,
        body: {
          responseCode: '2001',
          errorCode: '5206',
          params: { state: 'APPROVED', referenceId: 'EVC-3M-ABC123', transactionId: 'TXN-1', txAmount: '10.00' },
        },
      });
      assert.equal(nonzeroErr.isApproved, false);
      assert.equal(nonzeroErr.status, 'FAILED');
    });

    it('rejects incorrect amount, missing amount, wrong currency, wrong referenceId, and missing transactionId', () => {
      // Wrong amount (paid $5 for a $10 tier!)
      const wrongAmount = validateWaafiPayPurchaseResponse({
        httpOk: true,
        httpStatus: 200,
        ...baseExpected,
        body: {
          responseCode: '2001',
          errorCode: '0',
          params: { state: 'APPROVED', referenceId: 'EVC-3M-ABC123', transactionId: 'TXN-1', txAmount: '5.00' },
        },
      });
      assert.equal(wrongAmount.isApproved, false);
      assert.equal(wrongAmount.status, 'AMOUNT_MISMATCH');

      // Missing amount
      const missingAmount = validateWaafiPayPurchaseResponse({
        httpOk: true,
        httpStatus: 200,
        ...baseExpected,
        body: {
          responseCode: '2001',
          errorCode: '0',
          params: { state: 'APPROVED', referenceId: 'EVC-3M-ABC123', transactionId: 'TXN-1' },
        },
      });
      assert.equal(missingAmount.isApproved, false);
      assert.equal(missingAmount.status, 'AMOUNT_MISMATCH');

      // Wrong currency
      const wrongCurrency = validateWaafiPayPurchaseResponse({
        httpOk: true,
        httpStatus: 200,
        ...baseExpected,
        body: {
          responseCode: '2001',
          errorCode: '0',
          params: { state: 'APPROVED', referenceId: 'EVC-3M-ABC123', transactionId: 'TXN-1', txAmount: '10.00', currency: 'SOS' },
        },
      });
      assert.equal(wrongCurrency.isApproved, false);
      assert.equal(wrongCurrency.status, 'AMOUNT_MISMATCH');

      // Wrong referenceId
      const wrongRef = validateWaafiPayPurchaseResponse({
        httpOk: true,
        httpStatus: 200,
        ...baseExpected,
        body: {
          responseCode: '2001',
          errorCode: '0',
          params: { state: 'APPROVED', referenceId: 'EVC-3M-OTHER99', transactionId: 'TXN-1', txAmount: '10.00' },
        },
      });
      assert.equal(wrongRef.isApproved, false);
      assert.equal(wrongRef.status, 'REFERENCE_MISMATCH');

      // Missing transactionId
      const missingTx = validateWaafiPayPurchaseResponse({
        httpOk: true,
        httpStatus: 200,
        ...baseExpected,
        body: {
          responseCode: '2001',
          errorCode: '0',
          params: { state: 'APPROVED', referenceId: 'EVC-3M-ABC123', txAmount: '10.00' },
        },
      });
      assert.equal(missingTx.isApproved, false);
      assert.equal(missingTx.status, 'MALFORMED');
    });

    it('rejects malformed bodies, non-2xx HTTP status, and non-2001 response codes', () => {
      for (const badBody of [null, undefined, 'OK', 123, []]) {
        const res = validateWaafiPayPurchaseResponse({ httpOk: true, httpStatus: 200, ...baseExpected, body: badBody });
        assert.equal(res.isApproved, false);
        assert.equal(res.status, 'MALFORMED');
      }

      const noCode = validateWaafiPayPurchaseResponse({ httpOk: true, httpStatus: 200, ...baseExpected, body: { params: { state: 'APPROVED' } } });
      assert.equal(noCode.isApproved, false);
      assert.equal(noCode.status, 'MALFORMED');

      const http500 = validateWaafiPayPurchaseResponse({
        httpOk: false,
        httpStatus: 500,
        ...baseExpected,
        body: {
          responseCode: '2001',
          params: { state: 'APPROVED', referenceId: 'EVC-3M-ABC123', transactionId: 'TXN-1', txAmount: '10.00' },
        },
      });
      assert.equal(http500.isApproved, false);
      assert.equal(http500.status, 'FAILED');

      const insufficient = validateWaafiPayPurchaseResponse({
        httpOk: true,
        httpStatus: 200,
        ...baseExpected,
        body: { responseCode: '5206', responseMsg: 'Insufficient balance' },
      });
      assert.equal(insufficient.isApproved, false);
      assert.equal(insufficient.status, 'DECLINED');
    });
  });

  describe('safe error handling, secret redaction & mocked fetch execution', () => {
    it('redacts explicit credentials, JSON keys, bearer tokens, and masks phone numbers', () => {
      const secrets = [TEST_SANDBOX_ENV.WAAFIPAY_API_KEY, TEST_SANDBOX_ENV.WAAFIPAY_API_USER_ID, TEST_SANDBOX_ENV.WAAFIPAY_MERCHANT_UID];
      const rawError = `Request failed with apiKey=${TEST_SANDBOX_ENV.WAAFIPAY_API_KEY} and {"merchantUid":"${TEST_SANDBOX_ENV.WAAFIPAY_MERCHANT_UID}","apiUserId":"${TEST_SANDBOX_ENV.WAAFIPAY_API_USER_ID}"} Authorization: Bearer supersecret123`;
      const cleaned = redactWaafiPaySecrets(rawError, secrets);

      assert.ok(!cleaned.includes(TEST_SANDBOX_ENV.WAAFIPAY_API_KEY));
      assert.ok(!cleaned.includes(TEST_SANDBOX_ENV.WAAFIPAY_API_USER_ID));
      assert.ok(!cleaned.includes(TEST_SANDBOX_ENV.WAAFIPAY_MERCHANT_UID));
      assert.ok(!cleaned.includes('supersecret123'));
      assert.ok(cleaned.includes('[REDACTED]'));

      const auditObj = redactObjectForAudit(
        {
          serviceParams: {
            merchantUid: TEST_SANDBOX_ENV.WAAFIPAY_MERCHANT_UID,
            apiUserId: TEST_SANDBOX_ENV.WAAFIPAY_API_USER_ID,
            apiKey: TEST_SANDBOX_ENV.WAAFIPAY_API_KEY,
            payerInfo: { accountNo: '252615001122' },
          },
        },
        secrets,
      ) as any;
      assert.equal(auditObj.serviceParams.merchantUid, '[REDACTED]');
      assert.equal(auditObj.serviceParams.apiUserId, '[REDACTED]');
      assert.equal(auditObj.serviceParams.apiKey, '[REDACTED]');
      assert.equal(auditObj.serviceParams.payerInfo.accountNo, '25261****122');
      assert.equal(maskPhoneForAudit('0615001122'), '******1122');
    });

    it('executes mocked API_PURCHASE without x-api-key header and redacts secrets on timeout/network errors', async () => {
      const cfg = resolveWaafiPayConfig(TEST_SANDBOX_ENV) as WaafiPayConfigValid;
      let capturedUrl = '';
      let capturedHeaders: Record<string, string> = {};
      let capturedBody: any = null;

      const mockFetchOk: typeof globalThis.fetch = async (url, init) => {
        capturedUrl = String(url);
        capturedHeaders = (init?.headers as Record<string, string>) || {};
        capturedBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            responseCode: '2001',
            errorCode: '0',
            responseMsg: 'RCS_SUCCESS',
            params: {
              state: 'APPROVED',
              referenceId: 'EVC-1M-MOCK01',
              transactionId: 'MOCK-TX-01',
              txAmount: '5.00',
              currency: 'USD',
              accountNo: '252615001122',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const okResult = await executeWaafiPayPurchase({
        config: cfg,
        input: { phone: '0615001122', amountUsd: 5, referenceId: 'EVC-1M-MOCK01', description: 'FitPlan 1 Month' },
        fetchImpl: mockFetchOk,
      });

      assert.equal(capturedUrl, WAAFIPAY_ENDPOINTS.sandbox);
      assert.equal(capturedHeaders['x-api-key'], undefined);
      assert.equal(capturedBody.serviceName, 'API_PURCHASE');
      assert.equal(capturedBody.serviceParams.paymentMethod, 'MWALLET_ACCOUNT');
      assert.equal(okResult.ok, true);
      if (okResult.ok) {
        assert.equal(okResult.validation.isApproved, true);
        assert.equal(okResult.validation.transactionId, 'MOCK-TX-01');
      }

      // Timeout error redacts leaked secret
      const mockFetchTimeout: typeof globalThis.fetch = async () => {
        const err = new Error(`The operation was aborted: key=${TEST_SANDBOX_ENV.WAAFIPAY_API_KEY}`);
        err.name = 'TimeoutError';
        throw err;
      };
      const timeoutResult = await executeWaafiPayPurchase({
        config: cfg,
        input: { phone: '0615001122', amountUsd: 5, referenceId: 'EVC-1M-MOCK02', description: 'FitPlan 1 Month' },
        fetchImpl: mockFetchTimeout,
      });
      assert.equal(timeoutResult.ok, false);
      if (!timeoutResult.ok) {
        assert.equal(timeoutResult.outcome, 'TIMEOUT');
        assert.ok(!timeoutResult.safeErrorDetail.includes(TEST_SANDBOX_ENV.WAAFIPAY_API_KEY));
        assert.ok(timeoutResult.safeErrorDetail.includes('[REDACTED]'));
      }

      // Invalid JSON response returns safe INVALID_JSON outcome
      const mockFetchBadJson: typeof globalThis.fetch = async () =>
        new Response('<html>502 Bad Gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } });
      const badJsonResult = await executeWaafiPayPurchase({
        config: cfg,
        input: { phone: '0615001122', amountUsd: 5, referenceId: 'EVC-1M-MOCK03', description: 'FitPlan 1 Month' },
        fetchImpl: mockFetchBadJson,
      });
      assert.equal(badJsonResult.ok, false);
      if (!badJsonResult.ok) {
        assert.equal(badJsonResult.outcome, 'INVALID_JSON');
      }
    });
  });

  describe('webhook HMAC-SHA256 verification, inquiry, and reversal helpers', () => {
    const WEBHOOK_SECRET = 'test-webhook-hmac-secret-9988776655';

    it('fails closed on missing or weak webhook secret', () => {
      assert.equal(resolveWaafiPayWebhookSecret({}).configured, false);
      assert.equal(resolveWaafiPayWebhookSecret({ WAAFIPAY_WEBHOOK_SECRET: 'short' }).configured, false);
      const valid = resolveWaafiPayWebhookSecret({ WAAFIPAY_WEBHOOK_SECRET: WEBHOOK_SECRET });
      assert.equal(valid.configured, true);
    });

    it('verifies HMAC-SHA256 over raw body, rejects tampered bodies and expired timestamps', () => {
      const rawBody = Buffer.from(JSON.stringify({ referenceId: 'EVC-1M-TEST', state: 'APPROVED' }), 'utf8');
      const nowMs = 1_760_000_000_000;
      const nowSec = Math.floor(nowMs / 1000);
      const goodSig = crypto.createHmac('sha256', WEBHOOK_SECRET).update(rawBody).digest('hex');

      assert.equal(
        verifyWaafiPayWebhookSignature({
          rawBody,
          signatureHeader: `sha256=${goodSig}`,
          timestampHeader: String(nowSec),
          secret: WEBHOOK_SECRET,
          nowMs,
        }).valid,
        true,
      );

      // Timestamp-prefixed HMAC (`${timestamp}.${rawBody}`)
      const tsSig = crypto
        .createHmac('sha256', WEBHOOK_SECRET)
        .update(Buffer.concat([Buffer.from(`${nowSec}.`, 'utf8'), rawBody]))
        .digest('hex');
      assert.equal(
        verifyWaafiPayWebhookSignature({
          rawBody,
          signatureHeader: tsSig,
          timestampHeader: String(nowSec),
          secret: WEBHOOK_SECRET,
          nowMs,
        }).valid,
        true,
      );

      // Tampered body rejected
      const tamperedBody = Buffer.from(JSON.stringify({ referenceId: 'EVC-1M-TEST', state: 'APPROVED', extra: 1 }), 'utf8');
      assert.equal(
        verifyWaafiPayWebhookSignature({
          rawBody: tamperedBody,
          signatureHeader: goodSig,
          secret: WEBHOOK_SECRET,
          nowMs,
        }).valid,
        false,
      );

      // Expired timestamp rejected
      const expired = verifyWaafiPayWebhookSignature({
        rawBody,
        signatureHeader: goodSig,
        timestampHeader: String(nowSec - 600),
        secret: WEBHOOK_SECRET,
        maxSkewSec: 300,
        nowMs,
      });
      assert.equal(expired.valid, false);
      if (!expired.valid) assert.equal(expired.reasonCode, 'timestamp_expired');
    });

    it('classifies webhook events safely and requires transactionId for APPROVED', () => {
      const approved = {
        responseCode: '2001',
        errorCode: '0',
        params: {
          state: 'APPROVED',
          referenceId: 'EVC-1M-OK',
          transactionId: 'TX-9001',
          txAmount: '5.00',
          currency: 'USD',
        },
      };
      assert.equal(classifyWaafiPayWebhookEvent(approved, JSON.stringify(approved)).classification, 'APPROVED');

      const missingTx = {
        responseCode: '2001',
        errorCode: '0',
        params: { state: 'APPROVED', referenceId: 'EVC-1M-BAD', txAmount: '5.00', currency: 'USD' },
      };
      assert.equal(classifyWaafiPayWebhookEvent(missingTx, JSON.stringify(missingTx)).classification, 'MALFORMED');

      const reversed = { eventType: 'PAYMENT_REVERSAL', params: { state: 'REVERSED', referenceId: 'EVC-1M-REV' } };
      assert.equal(classifyWaafiPayWebhookEvent(reversed, JSON.stringify(reversed)).classification, 'REVERSED');
    });

    it('executes mocked transaction inquiry and reversal with strict response checks', async () => {
      const cfg = resolveWaafiPayConfig(TEST_SANDBOX_ENV) as WaafiPayConfigValid;
      const inquiryOk = await executeWaafiPayTransactionInquiry({
        config: cfg,
        input: { referenceId: 'EVC-1M-INQ1', expectedAmountUsd: 5 },
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              responseCode: '2001',
              errorCode: '0',
              params: {
                state: 'APPROVED',
                referenceId: 'EVC-1M-INQ1',
                transactionId: 'TX-INQ-1',
                txAmount: '5.00',
                currency: 'USD',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      });
      assert.equal(inquiryOk.ok, true);
      if (inquiryOk.ok) {
        assert.equal(inquiryOk.isApproved, true);
        assert.equal(inquiryOk.status, 'APPROVED');
      }

      const revOk = await executeWaafiPayReversal({
        config: cfg,
        input: { transactionId: 'TX-INQ-1', description: 'Customer duplicate payment' },
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              responseCode: '2001',
              errorCode: '0',
              params: { state: 'REVERSED', transactionId: 'TX-INQ-1' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      });
      assert.equal(revOk.ok, true);
      if (revOk.ok) {
        assert.equal(revOk.confirmed, true);
      }

      const revUnconfirmed = await executeWaafiPayReversal({
        config: cfg,
        input: { transactionId: 'TX-INQ-1', description: 'Test failure' },
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              responseCode: '2001',
              errorCode: '5001',
              params: { state: 'FAILED' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      });
      assert.equal(revUnconfirmed.ok, true);
      if (revUnconfirmed.ok) {
        assert.equal(revUnconfirmed.confirmed, false);
      }
    });
  });
});
