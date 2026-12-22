import crypto from 'node:crypto';

export const DEFAULT_WHATSAPP_GRAPH_API_VERSION = 'v21.0';
export const WHATSAPP_GRAPH_HOST = 'https://graph.facebook.com';
export const WHATSAPP_SEND_TIMEOUT_MS = 10_000;
export const WHATSAPP_MAX_TEXT_LENGTH = 4000;

export interface WhatsAppEnvSource {
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_VERIFY_TOKEN?: string;
  WHATSAPP_APP_SECRET?: string;
  WHATSAPP_GRAPH_API_VERSION?: string;
}

export interface WhatsAppConfigValid {
  configured: true;
  accessToken: string;
  phoneNumberId: string;
  verifyToken: string;
  appSecret: string;
  graphApiVersion: string;
}

export type WhatsAppConfigResult =
  | WhatsAppConfigValid
  | {
      configured: false;
      missing: string[];
      reasonCode: 'missing_credentials' | 'invalid_phone_number_id' | 'invalid_api_version';
      message: string;
    };

export function resolveWhatsAppConfig(
  envSource: WhatsAppEnvSource = process.env,
): WhatsAppConfigResult {
  const accessToken = String(envSource.WHATSAPP_ACCESS_TOKEN ?? '').trim();
  const phoneNumberId = String(envSource.WHATSAPP_PHONE_NUMBER_ID ?? '').trim();
  const verifyToken = String(envSource.WHATSAPP_VERIFY_TOKEN ?? '').trim();
  const appSecret = String(envSource.WHATSAPP_APP_SECRET ?? '').trim();
  const rawVersion = String(envSource.WHATSAPP_GRAPH_API_VERSION ?? '').trim();
  const graphApiVersion = rawVersion || DEFAULT_WHATSAPP_GRAPH_API_VERSION;

  const missing: string[] = [];
  if (!accessToken) missing.push('WHATSAPP_ACCESS_TOKEN');
  if (!phoneNumberId) missing.push('WHATSAPP_PHONE_NUMBER_ID');
  if (!verifyToken) missing.push('WHATSAPP_VERIFY_TOKEN');
  if (!appSecret) missing.push('WHATSAPP_APP_SECRET');

  if (missing.length > 0) {
    return {
      configured: false,
      missing,
      reasonCode: 'missing_credentials',
      message: `Missing Meta WhatsApp Cloud API settings: ${missing.join(', ')}.`,
    };
  }

  if (!/^\d{5,30}$/.test(phoneNumberId)) {
    return {
      configured: false,
      missing: [],
      reasonCode: 'invalid_phone_number_id',
      message: 'WHATSAPP_PHONE_NUMBER_ID must contain digits only.',
    };
  }

  if (!/^v\d{1,2}\.\d{1,2}$/.test(graphApiVersion)) {
    return {
      configured: false,
      missing: [],
      reasonCode: 'invalid_api_version',
      message: 'WHATSAPP_GRAPH_API_VERSION must follow Meta version format (e.g. v21.0).',
    };
  }

  return {
    configured: true,
    accessToken,
    phoneNumberId,
    verifyToken,
    appSecret,
    graphApiVersion,
  };
}

export function describeWhatsAppConfig(config: WhatsAppConfigResult): {
  configured: boolean;
  webhookVerifyReady: boolean;
  graphApiVersion: string | null;
  reasonCode?: string;
} {
  if (config.configured) {
    return {
      configured: true,
      webhookVerifyReady: true,
      graphApiVersion: config.graphApiVersion,
    };
  }
  return {
    configured: false,
    webhookVerifyReady: false,
    graphApiVersion: null,
    reasonCode: config.reasonCode,
  };
}

function timingSafeEqualText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function redactWhatsAppSecrets(input: unknown, explicitSecrets: readonly string[] = []): string {
  let out = String(input ?? '');
  for (const s of explicitSecrets) {
    const clean = String(s ?? '').trim();
    if (clean.length >= 4) {
      out = out.split(clean).join('[REDACTED]');
    }
  }
  return out
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]')
    .replace(/\b(access_token|app_secret|verify_token)\s*[:=]\s*[^\s&,;"'}]+/gi, '$1=[REDACTED]')
    .slice(0, 600);
}

/**
 * Verifies Meta WhatsApp Cloud API GET webhook subscription challenge.
 */
export function verifyMetaWebhookChallenge(input: {
  mode: unknown;
  verifyToken: unknown;
  challenge: unknown;
  expectedVerifyToken: string;
}): { ok: true; challenge: string } | { ok: false; status: number; reasonCode: string } {
  const expected = String(input.expectedVerifyToken ?? '').trim();
  if (!expected) {
    return { ok: false, status: 503, reasonCode: 'missing_verify_token' };
  }
  const mode = String(input.mode ?? '').trim();
  const providedToken = String(input.verifyToken ?? '').trim();
  const challenge = String(input.challenge ?? '').trim();

  if (mode !== 'subscribe' || !providedToken || !challenge) {
    return { ok: false, status: 403, reasonCode: 'invalid_challenge_params' };
  }
  if (!timingSafeEqualText(providedToken, expected)) {
    return { ok: false, status: 403, reasonCode: 'verify_token_mismatch' };
  }
  return { ok: true, challenge };
}

/**
 * Verifies Meta WhatsApp Cloud API POST webhook signature (`x-hub-signature-256: sha256=<hex>`)
 * using HMAC-SHA256 over exact raw request bytes and timing-safe comparison.
 */
export function verifyMetaWebhookSignature(input: {
  rawBody: Buffer | undefined;
  signatureHeader: string | undefined;
  appSecret: string;
}): { valid: true } | { valid: false; reasonCode: string } {
  const secret = String(input.appSecret ?? '').trim();
  if (!secret) {
    return { valid: false, reasonCode: 'missing_app_secret' };
  }
  if (!input.rawBody || !Buffer.isBuffer(input.rawBody) || input.rawBody.length === 0) {
    return { valid: false, reasonCode: 'missing_raw_body' };
  }
  const rawHeader = String(input.signatureHeader ?? '').trim();
  if (!rawHeader) {
    return { valid: false, reasonCode: 'missing_signature' };
  }
  const match = rawHeader.match(/^sha256=([a-f0-9]{64})$/i);
  if (!match) {
    return { valid: false, reasonCode: 'invalid_signature_format' };
  }
  const providedBuf = Buffer.from(match[1].toLowerCase(), 'hex');
  const expectedHex = crypto.createHmac('sha256', secret).update(input.rawBody).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reasonCode: 'signature_mismatch' };
  }
  return { valid: true };
}

export interface WhatsAppInboundMessage {
  messageId: string;
  from: string;
  maskedFrom: string;
  userHash: string;
  profileName: string;
  text: string;
  timestamp: string;
  type: string;
}

export function maskWhatsAppPhone(phone: string): string {
  const digits = String(phone || '').replace(/\D+/g, '');
  if (digits.length < 7) return '****';
  return `${digits.slice(0, 5)}****${digits.slice(-3)}`;
}

export function hashWhatsAppSender(phone: string, pepper = ''): string {
  const digits = String(phone || '').replace(/\D+/g, '');
  return crypto.createHash('sha256').update(`wa:${pepper}:${digits}`).digest('hex');
}

/**
 * Extracts validated inbound text / interactive reply messages from a Meta WhatsApp webhook envelope.
 * Safely ignores delivery status events, reactions, and non-message entries.
 */
export function extractWhatsAppInboundMessages(
  payload: unknown,
  hashPepper = '',
): WhatsAppInboundMessage[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as Record<string, unknown>;
  if (root.object !== 'whatsapp_business_account' || !Array.isArray(root.entry)) {
    return [];
  }

  const out: WhatsAppInboundMessage[] = [];
  for (const entry of root.entry.slice(0, 10)) {
    if (!entry || typeof entry !== 'object') continue;
    const changes = (entry as Record<string, unknown>).changes;
    if (!Array.isArray(changes)) continue;

    for (const change of changes.slice(0, 10)) {
      if (!change || typeof change !== 'object') continue;
      const value = (change as Record<string, unknown>).value;
      if (!value || typeof value !== 'object') continue;
      const valObj = value as Record<string, unknown>;
      const messages = valObj.messages;
      if (!Array.isArray(messages)) continue;

      const contacts = Array.isArray(valObj.contacts) ? valObj.contacts : [];
      const contactNameByWaId = new Map<string, string>();
      for (const c of contacts) {
        if (!c || typeof c !== 'object') continue;
        const cObj = c as Record<string, unknown>;
        const waId = String(cObj.wa_id || '').replace(/\D+/g, '');
        const prof = cObj.profile as Record<string, unknown> | undefined;
        const name = String(prof?.name || '').trim().slice(0, 80);
        if (waId && name) contactNameByWaId.set(waId, name);
      }

      for (const msg of messages.slice(0, 20)) {
        if (!msg || typeof msg !== 'object') continue;
        const m = msg as Record<string, unknown>;
        const messageId = String(m.id || '').trim().slice(0, 160);
        const from = String(m.from || '').replace(/\D+/g, '').slice(0, 20);
        const type = String(m.type || 'text').trim().toLowerCase();
        const tsRaw = String(m.timestamp || '').trim();
        const timestamp = /^\d{10}$/.test(tsRaw)
          ? new Date(Number(tsRaw) * 1000).toISOString()
          : new Date().toISOString();

        if (!messageId || from.length < 7) continue;

        let text = '';
        if (type === 'text' && m.text && typeof m.text === 'object') {
          text = String((m.text as Record<string, unknown>).body || '');
        } else if (type === 'interactive' && m.interactive && typeof m.interactive === 'object') {
          const inter = m.interactive as Record<string, unknown>;
          const btnReply = inter.button_reply as Record<string, unknown> | undefined;
          const listReply = inter.list_reply as Record<string, unknown> | undefined;
          text = String(btnReply?.title || listReply?.title || btnReply?.id || listReply?.id || '');
        } else if (type === 'button' && m.button && typeof m.button === 'object') {
          text = String((m.button as Record<string, unknown>).text || '');
        }

        const cleanText = text.replace(/\0/g, '').trim().slice(0, 2000);
        if (!cleanText) continue;

        out.push({
          messageId,
          from,
          maskedFrom: maskWhatsAppPhone(from),
          userHash: hashWhatsAppSender(from, hashPepper),
          profileName: contactNameByWaId.get(from) || '',
          text: cleanText,
          timestamp,
          type,
        });
      }
    }
  }

  return out;
}

export type WhatsAppSendResult =
  | { ok: true; messageId: string }
  | { ok: false; outcome: 'INVALID_CONFIG' | 'INVALID_INPUT' | 'HTTP_ERROR' | 'TIMEOUT' | 'NETWORK_ERROR'; safeError: string };

/**
 * Sends a text reply via the official Meta WhatsApp Cloud API endpoint.
 * Host is strictly allowlisted to `https://graph.facebook.com`.
 */
export async function sendWhatsAppTextMessage(options: {
  config: WhatsAppConfigResult;
  to: string;
  body: string;
  fetchImpl?: typeof globalThis.fetch;
}): Promise<WhatsAppSendResult> {
  const { config } = options;
  if (!config.configured) {
    return {
      ok: false,
      outcome: 'INVALID_CONFIG',
      safeError: config.reasonCode,
    };
  }

  const toDigits = String(options.to || '').replace(/\D+/g, '');
  const textBody = String(options.body || '').replace(/\0/g, '').trim().slice(0, WHATSAPP_MAX_TEXT_LENGTH);
  if (toDigits.length < 7 || toDigits.length > 20 || !textBody) {
    return {
      ok: false,
      outcome: 'INVALID_INPUT',
      safeError: 'invalid_recipient_or_body',
    };
  }

  const endpoint = `${WHATSAPP_GRAPH_HOST}/${config.graphApiVersion}/${config.phoneNumberId}/messages`;
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const secrets = [config.accessToken, config.appSecret, config.verifyToken];

  let response: globalThis.Response;
  try {
    response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: toDigits,
        type: 'text',
        text: {
          preview_url: false,
          body: textBody,
        },
      }),
      signal: AbortSignal.timeout(WHATSAPP_SEND_TIMEOUT_MS),
    });
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : '';
    const errMsg = err instanceof Error ? err.message : String(err);
    const isTimeout = errName === 'TimeoutError' || errName === 'AbortError' || /timeout|aborted/i.test(errMsg);
    return {
      ok: false,
      outcome: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      safeError: redactWhatsAppSecrets(errMsg, secrets),
    };
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    return {
      ok: false,
      outcome: 'HTTP_ERROR',
      safeError: redactWhatsAppSecrets(`HTTP ${response.status}: ${errText}`, secrets),
    };
  }

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  const messages = Array.isArray(data.messages) ? data.messages : [];
  const firstMsg = messages[0] && typeof messages[0] === 'object' ? (messages[0] as Record<string, unknown>) : null;
  return {
    ok: true,
    messageId: String(firstMsg?.id || ''),
  };
}
