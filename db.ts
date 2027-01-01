import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';

export interface DbRunner {
  readonly dialect: 'mysql' | 'sqlite';
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
}

export interface OrderUpsertInput {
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
  status: string;
  rejection_reason: string;
  verified_by: string;
  profile_snapshot: string;
  referral_code?: string;
  created_at: string;
  updated_at: string;
}

export interface PassUpsertInput {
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

export interface RecalUpsertInput {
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
}

export interface VisitorSessionUpsertInput {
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
  referral_code?: string;
  demo_viewed?: number;
  demo_viewed_at?: string;
  started_at: string;
  last_active_at: string;
}

export interface ReferralPartnerUpsertInput {
  code: string;
  name: string;
  phone: string;
  commission_pct: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface PlanVersionUpsertInput {
  id: string;
  pass_code: string;
  version_num: number;
  status: 'ACTIVE' | 'ARCHIVED' | 'DRAFT';
  source: string;
  remaining_days: number;
  plan_json: string;
  approved_at: string;
  created_at: string;
}

export interface RecalibrationDraftUpsertInput {
  id: string;
  pass_code: string;
  status: 'DRAFT' | 'NEEDS_REVIEW' | 'APPROVED' | 'SUPERSEDED';
  remaining_days: number;
  answers_json: string;
  safety_flags_json: string;
  candidate_plan_json: string;
  regen_count: number;
  max_regens: number;
  regen_feedback_json: string;
  created_at: string;
  updated_at: string;
}

export interface ServiceRequestUpsertInput {
  id: string;
  customer_name: string;
  pass_code: string;
  order_reference_id: string;
  reason: string;
  remaining_days: number;
  status: 'NEW' | 'IN_PROGRESS' | 'RESOLVED';
  source: string;
  whatsapp_launched_at: string;
  internal_notes: string;
  resolution_notes: string;
  assigned_admin: string;
  resolved_at: string;
  created_at: string;
  updated_at: string;
}

export interface WorkoutLogUpsertInput {
  id: string;
  pass_code: string;
  day_num: number;
  session_name: string;
  exercise_name: string;
  status: 'completed' | 'skipped';
  duration_sec: number;
  sets_done: number;
  reps_done: string;
  weight_kg: number | null;
  difficulty: string;
  notes: string;
  created_at: string;
}

export interface FitPlanDb extends DbRunner {
  transaction<T>(fn: (tx: DbRunner) => Promise<T>): Promise<T>;
  withDedicatedConnection?<T>(fn: (runner: DbRunner) => Promise<T>): Promise<T>;
  upsertSetting(key: string, value: string, updatedAt: string, runner?: DbRunner): Promise<void>;
  upsertOrder(order: OrderUpsertInput, runner?: DbRunner): Promise<void>;
  upsertPass(pass: PassUpsertInput, runner?: DbRunner): Promise<void>;
  upsertRecalibration(recal: RecalUpsertInput, runner?: DbRunner): Promise<void>;
  upsertVisitorSession(visit: VisitorSessionUpsertInput, runner?: DbRunner): Promise<void>;
  upsertReferralPartner(partner: ReferralPartnerUpsertInput, runner?: DbRunner): Promise<void>;
  upsertPlanVersion(ver: PlanVersionUpsertInput, runner?: DbRunner): Promise<void>;
  upsertRecalibrationDraft(draft: RecalibrationDraftUpsertInput, runner?: DbRunner): Promise<void>;
  upsertServiceRequest(reqItem: ServiceRequestUpsertInput, runner?: DbRunner): Promise<void>;
  insertWorkoutLog(log: WorkoutLogUpsertInput, runner?: DbRunner): Promise<void>;
}

function toSqliteParams(params: unknown[] = []): SQLInputValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'string' || typeof p === 'number' || typeof p === 'bigint' || p instanceof Uint8Array) {
      return p;
    }
    return String(p);
  });
}

function toMysqlParams(params: unknown[] = []): unknown[] {
  return params.map((p) => (p === undefined ? null : p));
}

async function connectMysqlPool(): Promise<Pool> {
  const host = (process.env.DB_HOST || '').trim();
  const port = Number(process.env.DB_PORT) || 3306;
  const database = (process.env.DB_NAME || '').trim();
  const user = (process.env.DB_USER || '').trim();
  const password = process.env.DB_PASSWORD || '';

  const pool = mysql.createPool({
    host,
    port,
    database,
    user,
    password,
    waitForConnections: true,
    connectionLimit: 10,
    charset: 'utf8mb4',
    allowPublicKeyRetrieval: true,
  });

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await pool.query('SELECT 1');
      return pool;
    } catch (err: any) {
      if (attempt === 2) {
        await pool.end().catch(() => {});
        throw err;
      }
      await new Promise((r) => setTimeout(r, 800));
    }
  }

  return pool;
}

async function initMysqlSchema(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      \`key\` VARCHAR(191) PRIMARY KEY,
      \`value\` LONGTEXT NOT NULL,
      updated_at VARCHAR(64) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS payment_orders (
      id VARCHAR(100) PRIMARY KEY,
      reference_id VARCHAR(100) UNIQUE NOT NULL,
      plan_id VARCHAR(32) NOT NULL,
      amount_usd INT NOT NULL,
      payment_method VARCHAR(32) NOT NULL,
      customer_name VARCHAR(191) NOT NULL,
      customer_email VARCHAR(191) NOT NULL DEFAULT '',
      sender_phone VARCHAR(40) NOT NULL,
      receiver_number VARCHAR(40) NOT NULL,
      customer_note VARCHAR(512) NOT NULL DEFAULT '',
      goal VARCHAR(64) NOT NULL DEFAULT '',
      external_tx_id VARCHAR(120) NOT NULL DEFAULT '',
      status VARCHAR(40) NOT NULL,
      rejection_reason VARCHAR(512) NOT NULL DEFAULT '',
      verified_by VARCHAR(100) NOT NULL DEFAULT '',
      profile_snapshot LONGTEXT NOT NULL,
      created_at VARCHAR(64) NOT NULL,
      updated_at VARCHAR(64) NOT NULL,
      INDEX idx_payment_orders_status (status),
      INDEX idx_payment_orders_created_at (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash VARCHAR(128) PRIMARY KEY,
      expires_at BIGINT NOT NULL,
      created_at VARCHAR(64) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS rate_limits (
      bucket_key VARCHAR(191) PRIMARY KEY,
      count INT NOT NULL DEFAULT 0,
      reset_at BIGINT NOT NULL,
      locked_until BIGINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS pass_sessions (
      token_hash VARCHAR(128) PRIMARY KEY,
      pass_code VARCHAR(80) NOT NULL,
      expires_at BIGINT NOT NULL,
      revoked TINYINT(1) NOT NULL DEFAULT 0,
      created_at VARCHAR(64) NOT NULL,
      INDEX idx_pass_sessions_code (pass_code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS plan_passes (
      pass_code VARCHAR(80) PRIMARY KEY,
      order_reference_id VARCHAR(100) UNIQUE NOT NULL,
      plan_id VARCHAR(32) NOT NULL,
      total_days INT NOT NULL,
      customer_name VARCHAR(191) NOT NULL,
      goal VARCHAR(64) NOT NULL DEFAULT '',
      profile_json LONGTEXT NOT NULL,
      started_at VARCHAR(64) NOT NULL,
      expires_at VARCHAR(64) NOT NULL,
      recalibrations_used INT NOT NULL DEFAULT 0,
      max_recalibrations INT NOT NULL DEFAULT 6,
      last_recalibrated_at VARCHAR(64) NOT NULL DEFAULT '',
      created_at VARCHAR(64) NOT NULL,
      updated_at VARCHAR(64) NOT NULL,
      INDEX idx_plan_passes_order_ref (order_reference_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS plan_recalibrations (
      id VARCHAR(100) PRIMARY KEY,
      pass_code VARCHAR(80) NOT NULL,
      remaining_days INT NOT NULL,
      current_weight_kg DOUBLE NOT NULL,
      adherence_level VARCHAR(64) NOT NULL,
      main_struggle VARCHAR(80) NOT NULL,
      energy_sleep VARCHAR(64) NOT NULL,
      notes VARCHAR(1000) NOT NULL DEFAULT '',
      ai_diagnosis_json LONGTEXT NOT NULL,
      created_at VARCHAR(64) NOT NULL,
      INDEX idx_plan_recalibrations_pass (pass_code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS visitor_sessions (
      session_id VARCHAR(80) PRIMARY KEY,
      highest_step INT NOT NULL DEFAULT 1,
      current_step INT NOT NULL DEFAULT 1,
      total_steps INT NOT NULL DEFAULT 14,
      last_step_label VARCHAR(160) NOT NULL DEFAULT '',
      completed_questions TINYINT(1) NOT NULL DEFAULT 0,
      reached_payment TINYINT(1) NOT NULL DEFAULT 0,
      payment_submitted TINYINT(1) NOT NULL DEFAULT 0,
      order_reference_id VARCHAR(100) NOT NULL DEFAULT '',
      goal VARCHAR(64) NOT NULL DEFAULT '',
      plan_id VARCHAR(32) NOT NULL DEFAULT '',
      customer_name VARCHAR(191) NOT NULL DEFAULT '',
      device_type VARCHAR(32) NOT NULL DEFAULT '',
      referral_code VARCHAR(64) NOT NULL DEFAULT '',
      demo_viewed TINYINT(1) NOT NULL DEFAULT 0,
      demo_viewed_at VARCHAR(64) NOT NULL DEFAULT '',
      started_at VARCHAR(64) NOT NULL,
      last_active_at VARCHAR(64) NOT NULL,
      INDEX idx_visitor_sessions_last_active (last_active_at),
      INDEX idx_visitor_sessions_highest_step (highest_step),
      INDEX idx_visitor_sessions_ref (referral_code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS referral_partners (
      code VARCHAR(64) PRIMARY KEY,
      name VARCHAR(191) NOT NULL,
      phone VARCHAR(40) NOT NULL DEFAULT '',
      commission_pct INT NOT NULL DEFAULT 0,
      notes VARCHAR(512) NOT NULL DEFAULT '',
      created_at VARCHAR(64) NOT NULL,
      updated_at VARCHAR(64) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS plan_versions (
      id VARCHAR(100) PRIMARY KEY,
      pass_code VARCHAR(80) NOT NULL,
      version_num INT NOT NULL,
      status VARCHAR(32) NOT NULL,
      source VARCHAR(64) NOT NULL DEFAULT '',
      remaining_days INT NOT NULL DEFAULT 0,
      plan_json LONGTEXT NOT NULL,
      approved_at VARCHAR(64) NOT NULL DEFAULT '',
      created_at VARCHAR(64) NOT NULL,
      INDEX idx_plan_versions_pass (pass_code),
      INDEX idx_plan_versions_status (pass_code, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS recalibration_drafts (
      id VARCHAR(100) PRIMARY KEY,
      pass_code VARCHAR(80) NOT NULL,
      status VARCHAR(32) NOT NULL,
      remaining_days INT NOT NULL DEFAULT 0,
      answers_json LONGTEXT NOT NULL,
      safety_flags_json LONGTEXT NOT NULL,
      candidate_plan_json LONGTEXT NOT NULL,
      regen_count INT NOT NULL DEFAULT 0,
      max_regens INT NOT NULL DEFAULT 3,
      regen_feedback_json LONGTEXT NOT NULL,
      created_at VARCHAR(64) NOT NULL,
      updated_at VARCHAR(64) NOT NULL,
      INDEX idx_recal_drafts_pass (pass_code),
      INDEX idx_recal_drafts_status (pass_code, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS service_requests (
      id VARCHAR(100) PRIMARY KEY,
      customer_name VARCHAR(191) NOT NULL DEFAULT '',
      pass_code VARCHAR(80) NOT NULL DEFAULT '',
      order_reference_id VARCHAR(100) NOT NULL DEFAULT '',
      reason VARCHAR(512) NOT NULL DEFAULT '',
      remaining_days INT NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'NEW',
      source VARCHAR(64) NOT NULL DEFAULT '',
      whatsapp_launched_at VARCHAR(64) NOT NULL DEFAULT '',
      internal_notes TEXT NULL,
      resolution_notes TEXT NULL,
      assigned_admin VARCHAR(120) NOT NULL DEFAULT '',
      resolved_at VARCHAR(64) NOT NULL DEFAULT '',
      created_at VARCHAR(64) NOT NULL,
      updated_at VARCHAR(64) NOT NULL,
      INDEX idx_service_requests_status (status),
      INDEX idx_service_requests_pass (pass_code),
      INDEX idx_service_requests_ref (order_reference_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS workout_logs (
      id VARCHAR(100) PRIMARY KEY,
      pass_code VARCHAR(80) NOT NULL,
      day_num INT NOT NULL,
      session_name VARCHAR(160) NOT NULL DEFAULT '',
      exercise_name VARCHAR(191) NOT NULL,
      status VARCHAR(24) NOT NULL,
      duration_sec INT NOT NULL DEFAULT 0,
      sets_done INT NOT NULL DEFAULT 0,
      reps_done VARCHAR(64) NOT NULL DEFAULT '',
      weight_kg DOUBLE NULL,
      difficulty VARCHAR(32) NOT NULL DEFAULT '',
      notes VARCHAR(512) NOT NULL DEFAULT '',
      created_at VARCHAR(64) NOT NULL,
      INDEX idx_workout_logs_pass (pass_code),
      INDEX idx_workout_logs_pass_day (pass_code, day_num)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS ai_conversations (
      id VARCHAR(100) PRIMARY KEY,
      channel VARCHAR(24) NOT NULL,
      external_user_hash VARCHAR(128) NOT NULL,
      customer_phone_masked VARCHAR(40) NOT NULL DEFAULT '',
      pass_code VARCHAR(80) NOT NULL DEFAULT '',
      order_reference_id VARCHAR(100) NOT NULL DEFAULT '',
      language VARCHAR(8) NOT NULL DEFAULT 'so',
      active_specialist VARCHAR(32) NOT NULL DEFAULT 'support',
      handoff_status VARCHAR(32) NOT NULL DEFAULT 'AI_ACTIVE',
      handoff_reason VARCHAR(512) NOT NULL DEFAULT '',
      service_request_id VARCHAR(100) NOT NULL DEFAULT '',
      last_message_at VARCHAR(64) NOT NULL,
      created_at VARCHAR(64) NOT NULL,
      updated_at VARCHAR(64) NOT NULL,
      UNIQUE KEY uniq_ai_conv_channel_user (channel, external_user_hash),
      INDEX idx_ai_conv_status (handoff_status),
      INDEX idx_ai_conv_last_msg (last_message_at),
      INDEX idx_ai_conv_pass (pass_code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS ai_messages (
      id VARCHAR(100) PRIMARY KEY,
      conversation_id VARCHAR(100) NOT NULL,
      direction VARCHAR(16) NOT NULL,
      sender_role VARCHAR(16) NOT NULL,
      specialist VARCHAR(32) NOT NULL DEFAULT '',
      language VARCHAR(8) NOT NULL DEFAULT 'so',
      body TEXT NOT NULL,
      external_message_id VARCHAR(160) NULL,
      grounded_sources_json TEXT NULL,
      handoff_triggered TINYINT NOT NULL DEFAULT 0,
      created_at VARCHAR(64) NOT NULL,
      UNIQUE KEY uniq_ai_msg_ext_id (external_message_id),
      INDEX idx_ai_msg_conv_created (conversation_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint_hash VARCHAR(64) PRIMARY KEY,
      endpoint TEXT NOT NULL,
      p256dh VARCHAR(255) NOT NULL,
      auth VARCHAR(255) NOT NULL,
      pass_code VARCHAR(80) NOT NULL DEFAULT '',
      language VARCHAR(8) NOT NULL DEFAULT 'so',
      timezone VARCHAR(80) NOT NULL DEFAULT 'Africa/Mogadishu',
      reminders_json LONGTEXT NOT NULL,
      last_sent_keys_json LONGTEXT NOT NULL,
      created_at VARCHAR(64) NOT NULL,
      updated_at VARCHAR(64) NOT NULL,
      INDEX idx_push_sub_pass (pass_code),
      INDEX idx_push_sub_updated (updated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS free_campaign_entries (
      id VARCHAR(100) PRIMARY KEY,
      campaign_slug VARCHAR(64) NOT NULL DEFAULT 'free30',
      full_name VARCHAR(160) NOT NULL,
      region VARCHAR(100) NOT NULL,
      goal VARCHAR(64) NOT NULL,
      ready_for_30_days TINYINT(1) NOT NULL DEFAULT 1,
      whatsapp_raw VARCHAR(40) NOT NULL,
      whatsapp_digits VARCHAR(32) NOT NULL,
      lucky_number INT NOT NULL,
      whatsapp_auto_sent TINYINT(1) NOT NULL DEFAULT 0,
      is_winner TINYINT(1) NOT NULL DEFAULT 0,
      drawn_at VARCHAR(64) NOT NULL DEFAULT '',
      created_at VARCHAR(64) NOT NULL,
      UNIQUE KEY uniq_campaign_lucky_number (campaign_slug, lucky_number),
      UNIQUE KEY uniq_campaign_whatsapp (campaign_slug, whatsapp_digits),
      INDEX idx_campaign_created (campaign_slug, created_at),
      INDEX idx_campaign_winner (campaign_slug, is_winner)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [cols] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_orders' AND COLUMN_NAME = 'profile_snapshot'`
  );
  if (!cols || cols.length === 0) {
    await pool.query(`ALTER TABLE payment_orders ADD COLUMN profile_snapshot LONGTEXT NULL`);
  }

  const [orderRefCols] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_orders' AND COLUMN_NAME = 'referral_code'`
  );
  if (!orderRefCols || orderRefCols.length === 0) {
    await pool.query(`ALTER TABLE payment_orders ADD COLUMN referral_code VARCHAR(64) NOT NULL DEFAULT ''`);
  }

  const [orderEmailCols] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_orders' AND COLUMN_NAME = 'customer_email'`
  );
  if (!orderEmailCols || orderEmailCols.length === 0) {
    await pool.query(`ALTER TABLE payment_orders ADD COLUMN customer_email VARCHAR(191) NOT NULL DEFAULT ''`);
  }

  const [visitRefCols] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visitor_sessions' AND COLUMN_NAME = 'referral_code'`
  );
  if (!visitRefCols || visitRefCols.length === 0) {
    await pool.query(`ALTER TABLE visitor_sessions ADD COLUMN referral_code VARCHAR(64) NOT NULL DEFAULT ''`);
  }

  const [visitDemoCols] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visitor_sessions' AND COLUMN_NAME = 'demo_viewed'`
  );
  if (!visitDemoCols || visitDemoCols.length === 0) {
    await pool.query(`ALTER TABLE visitor_sessions ADD COLUMN demo_viewed TINYINT(1) NOT NULL DEFAULT 0`);
  }

  const [visitDemoAtCols] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visitor_sessions' AND COLUMN_NAME = 'demo_viewed_at'`
  );
  if (!visitDemoAtCols || visitDemoAtCols.length === 0) {
    await pool.query(`ALTER TABLE visitor_sessions ADD COLUMN demo_viewed_at VARCHAR(64) NOT NULL DEFAULT ''`);
  }

  const now = new Date().toISOString();
  const seeds: Array<[string, string]> = [
    ['evc_number', '0615000101'],
    ['edahab_number', '0650000101'],
    ['edahab_ussd_template', '*113*{MERCHANT}*{AMOUNT}#'],
    ['premier_wallet_number', '0630000101'],
    ['premier_wallet_qr_image', ''],
    ['premier_wallet_qr_payload', ''],
    ['manual_merchant_name', 'FitPlan Somalia'],
    ['support_whatsapp_number', ''],
  ];
  for (const [k, v] of seeds) {
    await pool.query(
      'INSERT IGNORE INTO app_settings (`key`, `value`, updated_at) VALUES (?, ?, ?)',
      [k, v, now]
    );
  }
}

function makeMysqlRunner(executor: Pool | PoolConnection): DbRunner {
  return {
    dialect: 'mysql',
    async get<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const [rows] = await executor.query<RowDataPacket[]>(sql, toMysqlParams(params));
      return (rows && rows[0] ? (rows[0] as unknown as T) : undefined);
    },
    async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const [rows] = await executor.query<RowDataPacket[]>(sql, toMysqlParams(params));
      return (Array.isArray(rows) ? (rows as unknown as T[]) : []);
    },
    async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const [result] = await executor.query<ResultSetHeader>(sql, toMysqlParams(params));
      return { changes: Number(result?.affectedRows) || 0 };
    },
  };
}

function initSqliteDatabase(baseDir: string): DatabaseSync {
  const configuredDataDir = (process.env.FITPLAN_DATA_DIR || '').trim();
  const dataDir = configuredDataDir ? path.resolve(configuredDataDir) : path.resolve(baseDir, '.data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'fitplan.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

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
      customer_email TEXT NOT NULL DEFAULT '',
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

    CREATE TABLE IF NOT EXISTS rate_limits (
      bucket_key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      reset_at INTEGER NOT NULL,
      locked_until INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS pass_sessions (
      token_hash TEXT PRIMARY KEY,
      pass_code TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pass_sessions_code ON pass_sessions(pass_code);

    CREATE TABLE IF NOT EXISTS plan_passes (
      pass_code TEXT PRIMARY KEY,
      order_reference_id TEXT UNIQUE NOT NULL,
      plan_id TEXT NOT NULL,
      total_days INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      goal TEXT NOT NULL DEFAULT '',
      profile_json TEXT NOT NULL DEFAULT '{}',
      started_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      recalibrations_used INTEGER NOT NULL DEFAULT 0,
      max_recalibrations INTEGER NOT NULL DEFAULT 6,
      last_recalibrated_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_plan_passes_order_ref ON plan_passes(order_reference_id);

    CREATE TABLE IF NOT EXISTS plan_recalibrations (
      id TEXT PRIMARY KEY,
      pass_code TEXT NOT NULL,
      remaining_days INTEGER NOT NULL,
      current_weight_kg REAL NOT NULL,
      adherence_level TEXT NOT NULL,
      main_struggle TEXT NOT NULL,
      energy_sleep TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      ai_diagnosis_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_plan_recalibrations_pass ON plan_recalibrations(pass_code);

    CREATE TABLE IF NOT EXISTS visitor_sessions (
      session_id TEXT PRIMARY KEY,
      highest_step INTEGER NOT NULL DEFAULT 1,
      current_step INTEGER NOT NULL DEFAULT 1,
      total_steps INTEGER NOT NULL DEFAULT 14,
      last_step_label TEXT NOT NULL DEFAULT '',
      completed_questions INTEGER NOT NULL DEFAULT 0,
      reached_payment INTEGER NOT NULL DEFAULT 0,
      payment_submitted INTEGER NOT NULL DEFAULT 0,
      order_reference_id TEXT NOT NULL DEFAULT '',
      goal TEXT NOT NULL DEFAULT '',
      plan_id TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL DEFAULT '',
      device_type TEXT NOT NULL DEFAULT '',
      referral_code TEXT NOT NULL DEFAULT '',
      demo_viewed INTEGER NOT NULL DEFAULT 0,
      demo_viewed_at TEXT NOT NULL DEFAULT '',
      started_at TEXT NOT NULL,
      last_active_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS referral_partners (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      commission_pct INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS plan_versions (
      id TEXT PRIMARY KEY,
      pass_code TEXT NOT NULL,
      version_num INTEGER NOT NULL,
      status TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT '',
      remaining_days INTEGER NOT NULL DEFAULT 0,
      plan_json TEXT NOT NULL,
      approved_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_plan_versions_pass ON plan_versions(pass_code);
    CREATE INDEX IF NOT EXISTS idx_plan_versions_status ON plan_versions(pass_code, status);

    CREATE TABLE IF NOT EXISTS recalibration_drafts (
      id TEXT PRIMARY KEY,
      pass_code TEXT NOT NULL,
      status TEXT NOT NULL,
      remaining_days INTEGER NOT NULL DEFAULT 0,
      answers_json TEXT NOT NULL,
      safety_flags_json TEXT NOT NULL,
      candidate_plan_json TEXT NOT NULL,
      regen_count INTEGER NOT NULL DEFAULT 0,
      max_regens INTEGER NOT NULL DEFAULT 3,
      regen_feedback_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_recal_drafts_pass ON recalibration_drafts(pass_code);
    CREATE INDEX IF NOT EXISTS idx_recal_drafts_status ON recalibration_drafts(pass_code, status);

    CREATE TABLE IF NOT EXISTS service_requests (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL DEFAULT '',
      pass_code TEXT NOT NULL DEFAULT '',
      order_reference_id TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      remaining_days INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'NEW',
      source TEXT NOT NULL DEFAULT '',
      whatsapp_launched_at TEXT NOT NULL DEFAULT '',
      internal_notes TEXT NOT NULL DEFAULT '',
      resolution_notes TEXT NOT NULL DEFAULT '',
      assigned_admin TEXT NOT NULL DEFAULT '',
      resolved_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_service_requests_status ON service_requests(status);
    CREATE INDEX IF NOT EXISTS idx_service_requests_pass ON service_requests(pass_code);
    CREATE INDEX IF NOT EXISTS idx_service_requests_ref ON service_requests(order_reference_id);

    CREATE TABLE IF NOT EXISTS workout_logs (
      id TEXT PRIMARY KEY,
      pass_code TEXT NOT NULL,
      day_num INTEGER NOT NULL,
      session_name TEXT NOT NULL DEFAULT '',
      exercise_name TEXT NOT NULL,
      status TEXT NOT NULL,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      sets_done INTEGER NOT NULL DEFAULT 0,
      reps_done TEXT NOT NULL DEFAULT '',
      weight_kg REAL,
      difficulty TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_workout_logs_pass ON workout_logs(pass_code);
    CREATE INDEX IF NOT EXISTS idx_workout_logs_pass_day ON workout_logs(pass_code, day_num);

    CREATE TABLE IF NOT EXISTS ai_conversations (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      external_user_hash TEXT NOT NULL,
      customer_phone_masked TEXT NOT NULL DEFAULT '',
      pass_code TEXT NOT NULL DEFAULT '',
      order_reference_id TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'so',
      active_specialist TEXT NOT NULL DEFAULT 'support',
      handoff_status TEXT NOT NULL DEFAULT 'AI_ACTIVE',
      handoff_reason TEXT NOT NULL DEFAULT '',
      service_request_id TEXT NOT NULL DEFAULT '',
      last_message_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(channel, external_user_hash)
    );

    CREATE INDEX IF NOT EXISTS idx_ai_conv_status ON ai_conversations(handoff_status);
    CREATE INDEX IF NOT EXISTS idx_ai_conv_last_msg ON ai_conversations(last_message_at);
    CREATE INDEX IF NOT EXISTS idx_ai_conv_pass ON ai_conversations(pass_code);

    CREATE TABLE IF NOT EXISTS ai_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      direction TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      specialist TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'so',
      body TEXT NOT NULL,
      external_message_id TEXT UNIQUE,
      grounded_sources_json TEXT,
      handoff_triggered INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ai_msg_conv_created ON ai_messages(conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint_hash TEXT PRIMARY KEY,
      endpoint TEXT NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      pass_code TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'so',
      timezone TEXT NOT NULL DEFAULT 'Africa/Mogadishu',
      reminders_json TEXT NOT NULL DEFAULT '{}',
      last_sent_keys_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_push_sub_pass ON push_subscriptions(pass_code);
    CREATE INDEX IF NOT EXISTS idx_push_sub_updated ON push_subscriptions(updated_at);

    CREATE TABLE IF NOT EXISTS free_campaign_entries (
      id TEXT PRIMARY KEY,
      campaign_slug TEXT NOT NULL DEFAULT 'free30',
      full_name TEXT NOT NULL,
      region TEXT NOT NULL,
      goal TEXT NOT NULL,
      ready_for_30_days INTEGER NOT NULL DEFAULT 1,
      whatsapp_raw TEXT NOT NULL,
      whatsapp_digits TEXT NOT NULL,
      lucky_number INTEGER NOT NULL CHECK (lucky_number >= 0 AND lucky_number <= 500),
      whatsapp_auto_sent INTEGER NOT NULL DEFAULT 0,
      is_winner INTEGER NOT NULL DEFAULT 0,
      drawn_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(campaign_slug, lucky_number),
      UNIQUE(campaign_slug, whatsapp_digits)
    );

    CREATE INDEX IF NOT EXISTS idx_campaign_created ON free_campaign_entries(campaign_slug, created_at);
    CREATE INDEX IF NOT EXISTS idx_campaign_winner ON free_campaign_entries(campaign_slug, is_winner);

    CREATE INDEX IF NOT EXISTS idx_visitor_sessions_last_active ON visitor_sessions(last_active_at);
    CREATE INDEX IF NOT EXISTS idx_visitor_sessions_highest_step ON visitor_sessions(highest_step);
  `);

  try {
    db.exec(`ALTER TABLE payment_orders ADD COLUMN profile_snapshot TEXT NOT NULL DEFAULT '{}'`);
  } catch {
    // Column already exists
  }

  try {
    db.exec(`ALTER TABLE payment_orders ADD COLUMN referral_code TEXT NOT NULL DEFAULT ''`);
  } catch {
    // Column already exists
  }

  try {
    db.exec(`ALTER TABLE payment_orders ADD COLUMN customer_email TEXT NOT NULL DEFAULT ''`);
  } catch {
    // Column already exists
  }

  try {
    db.exec(`ALTER TABLE visitor_sessions ADD COLUMN referral_code TEXT NOT NULL DEFAULT ''`);
  } catch {
    // Column already exists
  }

  try {
    db.exec(`ALTER TABLE visitor_sessions ADD COLUMN demo_viewed INTEGER NOT NULL DEFAULT 0`);
  } catch {
    // Column already exists
  }

  try {
    db.exec(`ALTER TABLE visitor_sessions ADD COLUMN demo_viewed_at TEXT NOT NULL DEFAULT ''`);
  } catch {
    // Column already exists
  }

  db.exec(`CREATE INDEX IF NOT EXISTS idx_visitor_sessions_ref ON visitor_sessions(referral_code);`);

  const now = new Date().toISOString();
  const seedSetting = db.prepare(`
    INSERT OR IGNORE INTO app_settings (key, value, updated_at)
    VALUES (?, ?, ?)
  `);
  seedSetting.run('evc_number', '0615000101', now);
  seedSetting.run('edahab_number', '0650000101', now);
  seedSetting.run('edahab_ussd_template', '*113*{MERCHANT}*{AMOUNT}#', now);
  seedSetting.run('premier_wallet_number', '0630000101', now);
  seedSetting.run('premier_wallet_qr_image', '', now);
  seedSetting.run('premier_wallet_qr_payload', '', now);
  seedSetting.run('manual_merchant_name', 'FitPlan Somalia', now);
  seedSetting.run('support_whatsapp_number', '', now);

  return db;
}

export async function createFitPlanDb(baseDir: string): Promise<FitPlanDb> {
  const hasMysqlEnv = Boolean(
    (process.env.DB_HOST || '').trim() &&
      (process.env.DB_NAME || '').trim() &&
      (process.env.DB_USER || '').trim()
  );

  if (hasMysqlEnv) {
    const pool = await connectMysqlPool();
    await initMysqlSchema(pool);
    console.log(`FitPlan database connected: MySQL (${process.env.DB_HOST}/${process.env.DB_NAME})`);
    const rootRunner = makeMysqlRunner(pool);

    const dbApi: FitPlanDb = {
      ...rootRunner,
      async transaction<T>(fn: (tx: DbRunner) => Promise<T>): Promise<T> {
        const conn = await pool.getConnection();
        try {
          await conn.beginTransaction();
          const result = await fn(makeMysqlRunner(conn));
          await conn.commit();
          return result;
        } catch (err) {
          await conn.rollback().catch(() => {});
          throw err;
        } finally {
          conn.release();
        }
      },
      async withDedicatedConnection<T>(fn: (runner: DbRunner) => Promise<T>): Promise<T> {
        const conn = await pool.getConnection();
        try {
          return await fn(makeMysqlRunner(conn));
        } finally {
          conn.release();
        }
      },
      async upsertSetting(key, value, updatedAt, runner = rootRunner) {
        await runner.run(
          `INSERT INTO app_settings (\`key\`, \`value\`, updated_at)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`), updated_at = VALUES(updated_at)`,
          [key, value, updatedAt]
        );
      },
      async upsertOrder(o, runner = rootRunner) {
        await runner.run(
          `INSERT INTO payment_orders (
            id, reference_id, plan_id, amount_usd, payment_method, customer_name, customer_email,
            sender_phone, receiver_number, customer_note, goal, external_tx_id,
            status, rejection_reason, verified_by, profile_snapshot, referral_code, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            plan_id = VALUES(plan_id),
            amount_usd = VALUES(amount_usd),
            payment_method = VALUES(payment_method),
            customer_name = VALUES(customer_name),
            customer_email = IF(VALUES(customer_email) <> '', VALUES(customer_email), customer_email),
            sender_phone = VALUES(sender_phone),
            receiver_number = VALUES(receiver_number),
            customer_note = VALUES(customer_note),
            goal = VALUES(goal),
            external_tx_id = VALUES(external_tx_id),
            status = VALUES(status),
            rejection_reason = VALUES(rejection_reason),
            verified_by = VALUES(verified_by),
            profile_snapshot = VALUES(profile_snapshot),
            referral_code = IF(referral_code = '' AND VALUES(referral_code) <> '', VALUES(referral_code), referral_code),
            updated_at = VALUES(updated_at)`,
          [
            o.id,
            o.reference_id,
            o.plan_id,
            o.amount_usd,
            o.payment_method,
            o.customer_name,
            o.customer_email || '',
            o.sender_phone,
            o.receiver_number,
            o.customer_note,
            o.goal,
            o.external_tx_id,
            o.status,
            o.rejection_reason,
            o.verified_by,
            o.profile_snapshot,
            o.referral_code || '',
            o.created_at,
            o.updated_at,
          ]
        );
      },
      async upsertPass(p, runner = rootRunner) {
        await runner.run(
          `INSERT INTO plan_passes (
            pass_code, order_reference_id, plan_id, total_days, customer_name, goal,
            profile_json, started_at, expires_at, recalibrations_used, max_recalibrations,
            last_recalibrated_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            order_reference_id = VALUES(order_reference_id),
            plan_id = VALUES(plan_id),
            total_days = VALUES(total_days),
            customer_name = VALUES(customer_name),
            goal = VALUES(goal),
            profile_json = VALUES(profile_json),
            started_at = VALUES(started_at),
            expires_at = VALUES(expires_at),
            recalibrations_used = VALUES(recalibrations_used),
            max_recalibrations = VALUES(max_recalibrations),
            last_recalibrated_at = VALUES(last_recalibrated_at),
            updated_at = VALUES(updated_at)`,
          [
            p.pass_code,
            p.order_reference_id,
            p.plan_id,
            p.total_days,
            p.customer_name,
            p.goal,
            p.profile_json,
            p.started_at,
            p.expires_at,
            p.recalibrations_used,
            p.max_recalibrations,
            p.last_recalibrated_at,
            p.created_at,
            p.updated_at,
          ]
        );
      },
      async upsertRecalibration(r, runner = rootRunner) {
        await runner.run(
          `INSERT INTO plan_recalibrations (
            id, pass_code, remaining_days, current_weight_kg, adherence_level,
            main_struggle, energy_sleep, notes, ai_diagnosis_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            remaining_days = VALUES(remaining_days),
            current_weight_kg = VALUES(current_weight_kg),
            adherence_level = VALUES(adherence_level),
            main_struggle = VALUES(main_struggle),
            energy_sleep = VALUES(energy_sleep),
            notes = VALUES(notes),
            ai_diagnosis_json = VALUES(ai_diagnosis_json)`,
          [
            r.id,
            r.pass_code,
            r.remaining_days,
            r.current_weight_kg,
            r.adherence_level,
            r.main_struggle,
            r.energy_sleep,
            r.notes,
            r.ai_diagnosis_json,
            r.created_at,
          ]
        );
      },
      async upsertVisitorSession(v, runner = rootRunner) {
        await runner.run(
          `INSERT INTO visitor_sessions (
            session_id, highest_step, current_step, total_steps, last_step_label,
            completed_questions, reached_payment, payment_submitted, order_reference_id,
            goal, plan_id, customer_name, device_type, referral_code, demo_viewed, demo_viewed_at, started_at, last_active_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            highest_step = GREATEST(highest_step, VALUES(highest_step)),
            current_step = VALUES(current_step),
            total_steps = GREATEST(total_steps, VALUES(total_steps)),
            last_step_label = IF(VALUES(highest_step) >= highest_step AND VALUES(last_step_label) <> '', VALUES(last_step_label), last_step_label),
            completed_questions = GREATEST(completed_questions, VALUES(completed_questions)),
            reached_payment = GREATEST(reached_payment, VALUES(reached_payment)),
            payment_submitted = GREATEST(payment_submitted, VALUES(payment_submitted)),
            order_reference_id = IF(VALUES(order_reference_id) <> '', VALUES(order_reference_id), order_reference_id),
            goal = IF(VALUES(goal) <> '', VALUES(goal), goal),
            plan_id = IF(VALUES(plan_id) <> '', VALUES(plan_id), plan_id),
            customer_name = IF(VALUES(customer_name) <> '', VALUES(customer_name), customer_name),
            device_type = IF(VALUES(device_type) <> '', VALUES(device_type), device_type),
            referral_code = IF(referral_code = '' AND VALUES(referral_code) <> '', VALUES(referral_code), referral_code),
            demo_viewed = GREATEST(demo_viewed, VALUES(demo_viewed)),
            demo_viewed_at = IF(demo_viewed_at = '' AND VALUES(demo_viewed_at) <> '', VALUES(demo_viewed_at), demo_viewed_at),
            last_active_at = VALUES(last_active_at)`,
          [
            v.session_id,
            v.highest_step,
            v.current_step,
            v.total_steps,
            v.last_step_label,
            v.completed_questions,
            v.reached_payment,
            v.payment_submitted,
            v.order_reference_id,
            v.goal,
            v.plan_id,
            v.customer_name,
            v.device_type,
            v.referral_code || '',
            v.demo_viewed ? 1 : 0,
            v.demo_viewed_at || '',
            v.started_at,
            v.last_active_at,
          ]
        );
      },
      async upsertReferralPartner(p, runner = rootRunner) {
        await runner.run(
          `INSERT INTO referral_partners (
            code, name, phone, commission_pct, notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            name = VALUES(name),
            phone = VALUES(phone),
            commission_pct = VALUES(commission_pct),
            notes = VALUES(notes),
            updated_at = VALUES(updated_at)`,
          [p.code, p.name, p.phone, p.commission_pct, p.notes, p.created_at, p.updated_at]
        );
      },
      async upsertPlanVersion(v, runner = rootRunner) {
        await runner.run(
          `INSERT INTO plan_versions (
            id, pass_code, version_num, status, source, remaining_days, plan_json, approved_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            status = VALUES(status),
            source = VALUES(source),
            remaining_days = VALUES(remaining_days),
            plan_json = VALUES(plan_json),
            approved_at = VALUES(approved_at)`,
          [v.id, v.pass_code, v.version_num, v.status, v.source, v.remaining_days, v.plan_json, v.approved_at, v.created_at]
        );
      },
      async upsertRecalibrationDraft(d, runner = rootRunner) {
        await runner.run(
          `INSERT INTO recalibration_drafts (
            id, pass_code, status, remaining_days, answers_json, safety_flags_json,
            candidate_plan_json, regen_count, max_regens, regen_feedback_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            status = VALUES(status),
            remaining_days = VALUES(remaining_days),
            answers_json = VALUES(answers_json),
            safety_flags_json = VALUES(safety_flags_json),
            candidate_plan_json = VALUES(candidate_plan_json),
            regen_count = VALUES(regen_count),
            max_regens = VALUES(max_regens),
            regen_feedback_json = VALUES(regen_feedback_json),
            updated_at = VALUES(updated_at)`,
          [
            d.id, d.pass_code, d.status, d.remaining_days, d.answers_json, d.safety_flags_json,
            d.candidate_plan_json, d.regen_count, d.max_regens, d.regen_feedback_json, d.created_at, d.updated_at,
          ]
        );
      },
      async upsertServiceRequest(s, runner = rootRunner) {
        await runner.run(
          `INSERT INTO service_requests (
            id, customer_name, pass_code, order_reference_id, reason, remaining_days,
            status, source, whatsapp_launched_at, internal_notes, resolution_notes,
            assigned_admin, resolved_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            status = VALUES(status),
            whatsapp_launched_at = IF(VALUES(whatsapp_launched_at) <> '', VALUES(whatsapp_launched_at), whatsapp_launched_at),
            internal_notes = VALUES(internal_notes),
            resolution_notes = VALUES(resolution_notes),
            assigned_admin = VALUES(assigned_admin),
            resolved_at = VALUES(resolved_at),
            updated_at = VALUES(updated_at)`,
          [
            s.id, s.customer_name, s.pass_code, s.order_reference_id, s.reason, s.remaining_days,
            s.status, s.source, s.whatsapp_launched_at, s.internal_notes, s.resolution_notes,
            s.assigned_admin, s.resolved_at, s.created_at, s.updated_at,
          ]
        );
      },
      async insertWorkoutLog(l, runner = rootRunner) {
        await runner.run(
          `INSERT INTO workout_logs (
            id, pass_code, day_num, session_name, exercise_name, status,
            duration_sec, sets_done, reps_done, weight_kg, difficulty, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            l.id, l.pass_code, l.day_num, l.session_name, l.exercise_name, l.status,
            l.duration_sec, l.sets_done, l.reps_done, l.weight_kg, l.difficulty, l.notes, l.created_at,
          ]
        );
      },
    };
    return dbApi;
  }

  const sqlite = initSqliteDatabase(baseDir);
  console.log('FitPlan database connected: SQLite local storage');

  const sqliteRunner: DbRunner = {
    dialect: 'sqlite',
    async get<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const row = sqlite.prepare(sql).get(...toSqliteParams(params));
      return row ? (row as unknown as T) : undefined;
    },
    async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const rows = sqlite.prepare(sql).all(...toSqliteParams(params));
      return (Array.isArray(rows) ? (rows as unknown as T[]) : []);
    },
    async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const info = sqlite.prepare(sql).run(...toSqliteParams(params));
      return { changes: Number(info?.changes) || 0 };
    },
  };

  return {
    ...sqliteRunner,
    async transaction<T>(fn: (tx: DbRunner) => Promise<T>): Promise<T> {
      sqlite.exec('BEGIN IMMEDIATE TRANSACTION');
      try {
        const result = await fn(sqliteRunner);
        sqlite.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          sqlite.exec('ROLLBACK');
        } catch {
          // ignore rollback errors
        }
        throw err;
      }
    },
    async upsertSetting(key, value, updatedAt, runner = sqliteRunner) {
      await runner.run(
        `INSERT INTO app_settings (\`key\`, \`value\`, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(\`key\`) DO UPDATE SET \`value\` = excluded.\`value\`, updated_at = excluded.updated_at`,
        [key, value, updatedAt]
      );
    },
    async upsertOrder(o, runner = sqliteRunner) {
      await runner.run(
        `INSERT INTO payment_orders (
          id, reference_id, plan_id, amount_usd, payment_method, customer_name, customer_email,
          sender_phone, receiver_number, customer_note, goal, external_tx_id,
          status, rejection_reason, verified_by, profile_snapshot, referral_code, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(reference_id) DO UPDATE SET
          plan_id = excluded.plan_id,
          amount_usd = excluded.amount_usd,
          payment_method = excluded.payment_method,
          customer_name = excluded.customer_name,
          customer_email = CASE WHEN excluded.customer_email <> '' THEN excluded.customer_email ELSE customer_email END,
          sender_phone = excluded.sender_phone,
          receiver_number = excluded.receiver_number,
          customer_note = excluded.customer_note,
          goal = excluded.goal,
          external_tx_id = excluded.external_tx_id,
          status = excluded.status,
          rejection_reason = excluded.rejection_reason,
          verified_by = excluded.verified_by,
          profile_snapshot = excluded.profile_snapshot,
          referral_code = CASE WHEN referral_code = '' AND excluded.referral_code <> '' THEN excluded.referral_code ELSE referral_code END,
          updated_at = excluded.updated_at`,
        [
          o.id,
          o.reference_id,
          o.plan_id,
          o.amount_usd,
          o.payment_method,
          o.customer_name,
          o.customer_email || '',
          o.sender_phone,
          o.receiver_number,
          o.customer_note,
          o.goal,
          o.external_tx_id,
          o.status,
          o.rejection_reason,
          o.verified_by,
          o.profile_snapshot,
          o.referral_code || '',
          o.created_at,
          o.updated_at,
        ]
      );
    },
    async upsertPass(p, runner = sqliteRunner) {
      await runner.run(
        `INSERT INTO plan_passes (
          pass_code, order_reference_id, plan_id, total_days, customer_name, goal,
          profile_json, started_at, expires_at, recalibrations_used, max_recalibrations,
          last_recalibrated_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(pass_code) DO UPDATE SET
          order_reference_id = excluded.order_reference_id,
          plan_id = excluded.plan_id,
          total_days = excluded.total_days,
          customer_name = excluded.customer_name,
          goal = excluded.goal,
          profile_json = excluded.profile_json,
          started_at = excluded.started_at,
          expires_at = excluded.expires_at,
          recalibrations_used = excluded.recalibrations_used,
          max_recalibrations = excluded.max_recalibrations,
          last_recalibrated_at = excluded.last_recalibrated_at,
          updated_at = excluded.updated_at`,
        [
          p.pass_code,
          p.order_reference_id,
          p.plan_id,
          p.total_days,
          p.customer_name,
          p.goal,
          p.profile_json,
          p.started_at,
          p.expires_at,
          p.recalibrations_used,
          p.max_recalibrations,
          p.last_recalibrated_at,
          p.created_at,
          p.updated_at,
        ]
      );
    },
    async upsertRecalibration(r, runner = sqliteRunner) {
      await runner.run(
        `INSERT INTO plan_recalibrations (
          id, pass_code, remaining_days, current_weight_kg, adherence_level,
          main_struggle, energy_sleep, notes, ai_diagnosis_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          remaining_days = excluded.remaining_days,
          current_weight_kg = excluded.current_weight_kg,
          adherence_level = excluded.adherence_level,
          main_struggle = excluded.main_struggle,
          energy_sleep = excluded.energy_sleep,
          notes = excluded.notes,
          ai_diagnosis_json = excluded.ai_diagnosis_json`,
        [
          r.id,
          r.pass_code,
          r.remaining_days,
          r.current_weight_kg,
          r.adherence_level,
          r.main_struggle,
          r.energy_sleep,
          r.notes,
          r.ai_diagnosis_json,
          r.created_at,
        ]
      );
    },
    async upsertVisitorSession(v, runner = sqliteRunner) {
      await runner.run(
        `INSERT INTO visitor_sessions (
          session_id, highest_step, current_step, total_steps, last_step_label,
          completed_questions, reached_payment, payment_submitted, order_reference_id,
          goal, plan_id, customer_name, device_type, referral_code, demo_viewed, demo_viewed_at, started_at, last_active_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(session_id) DO UPDATE SET
          highest_step = MAX(highest_step, excluded.highest_step),
          current_step = excluded.current_step,
          total_steps = MAX(total_steps, excluded.total_steps),
          last_step_label = CASE WHEN excluded.highest_step >= highest_step AND excluded.last_step_label <> '' THEN excluded.last_step_label ELSE last_step_label END,
          completed_questions = MAX(completed_questions, excluded.completed_questions),
          reached_payment = MAX(reached_payment, excluded.reached_payment),
          payment_submitted = MAX(payment_submitted, excluded.payment_submitted),
          order_reference_id = CASE WHEN excluded.order_reference_id <> '' THEN excluded.order_reference_id ELSE order_reference_id END,
          goal = CASE WHEN excluded.goal <> '' THEN excluded.goal ELSE goal END,
          plan_id = CASE WHEN excluded.plan_id <> '' THEN excluded.plan_id ELSE plan_id END,
          customer_name = CASE WHEN excluded.customer_name <> '' THEN excluded.customer_name ELSE customer_name END,
          device_type = CASE WHEN excluded.device_type <> '' THEN excluded.device_type ELSE device_type END,
          referral_code = CASE WHEN referral_code = '' AND excluded.referral_code <> '' THEN excluded.referral_code ELSE referral_code END,
          demo_viewed = MAX(demo_viewed, excluded.demo_viewed),
          demo_viewed_at = CASE WHEN demo_viewed_at = '' AND excluded.demo_viewed_at <> '' THEN excluded.demo_viewed_at ELSE demo_viewed_at END,
          last_active_at = excluded.last_active_at`,
        [
          v.session_id,
          v.highest_step,
          v.current_step,
          v.total_steps,
          v.last_step_label,
          v.completed_questions,
          v.reached_payment,
          v.payment_submitted,
          v.order_reference_id,
          v.goal,
          v.plan_id,
          v.customer_name,
          v.device_type,
          v.referral_code || '',
          v.demo_viewed ? 1 : 0,
          v.demo_viewed_at || '',
          v.started_at,
          v.last_active_at,
        ]
      );
    },
    async upsertReferralPartner(p, runner = sqliteRunner) {
      await runner.run(
        `INSERT INTO referral_partners (
          code, name, phone, commission_pct, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET
          name = excluded.name,
          phone = excluded.phone,
          commission_pct = excluded.commission_pct,
          notes = excluded.notes,
          updated_at = excluded.updated_at`,
        [p.code, p.name, p.phone, p.commission_pct, p.notes, p.created_at, p.updated_at]
      );
    },
    async upsertPlanVersion(v, runner = sqliteRunner) {
      await runner.run(
        `INSERT INTO plan_versions (
          id, pass_code, version_num, status, source, remaining_days, plan_json, approved_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          source = excluded.source,
          remaining_days = excluded.remaining_days,
          plan_json = excluded.plan_json,
          approved_at = excluded.approved_at`,
        [v.id, v.pass_code, v.version_num, v.status, v.source, v.remaining_days, v.plan_json, v.approved_at, v.created_at]
      );
    },
    async upsertRecalibrationDraft(d, runner = sqliteRunner) {
      await runner.run(
        `INSERT INTO recalibration_drafts (
          id, pass_code, status, remaining_days, answers_json, safety_flags_json,
          candidate_plan_json, regen_count, max_regens, regen_feedback_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          remaining_days = excluded.remaining_days,
          answers_json = excluded.answers_json,
          safety_flags_json = excluded.safety_flags_json,
          candidate_plan_json = excluded.candidate_plan_json,
          regen_count = excluded.regen_count,
          max_regens = excluded.max_regens,
          regen_feedback_json = excluded.regen_feedback_json,
          updated_at = excluded.updated_at`,
        [
          d.id, d.pass_code, d.status, d.remaining_days, d.answers_json, d.safety_flags_json,
          d.candidate_plan_json, d.regen_count, d.max_regens, d.regen_feedback_json, d.created_at, d.updated_at,
        ]
      );
    },
    async upsertServiceRequest(s, runner = sqliteRunner) {
      await runner.run(
        `INSERT INTO service_requests (
          id, customer_name, pass_code, order_reference_id, reason, remaining_days,
          status, source, whatsapp_launched_at, internal_notes, resolution_notes,
          assigned_admin, resolved_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          whatsapp_launched_at = CASE WHEN excluded.whatsapp_launched_at <> '' THEN excluded.whatsapp_launched_at ELSE whatsapp_launched_at END,
          internal_notes = excluded.internal_notes,
          resolution_notes = excluded.resolution_notes,
          assigned_admin = excluded.assigned_admin,
          resolved_at = excluded.resolved_at,
          updated_at = excluded.updated_at`,
        [
          s.id, s.customer_name, s.pass_code, s.order_reference_id, s.reason, s.remaining_days,
          s.status, s.source, s.whatsapp_launched_at, s.internal_notes, s.resolution_notes,
          s.assigned_admin, s.resolved_at, s.created_at, s.updated_at,
        ]
      );
    },
    async insertWorkoutLog(l, runner = sqliteRunner) {
      await runner.run(
        `INSERT INTO workout_logs (
          id, pass_code, day_num, session_name, exercise_name, status,
          duration_sec, sets_done, reps_done, weight_kg, difficulty, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          l.id, l.pass_code, l.day_num, l.session_name, l.exercise_name, l.status,
          l.duration_sec, l.sets_done, l.reps_done, l.weight_kg, l.difficulty, l.notes, l.created_at,
        ]
      );
    },
  };
}

// ---------------------------------------------------------------------------
// WAAFIPAY STEP 2: GUARDED, OPT-IN, ADDITIVE DATABASE MIGRATION PREPARATION
// ---------------------------------------------------------------------------
// IMPORTANT: These helpers are NEVER called automatically during app startup
// (`initMysqlSchema`, `initSqliteDatabase`, or `createFitPlanDb`). They only
// execute when invoked explicitly with `{ authorized: true }` after backup
// and target environment confirmation.

export type WaafiPayOrderColumnName =
  | 'gateway_env'
  | 'gateway_state'
  | 'gateway_response_code'
  | 'gateway_error_code'
  | 'issuer_transaction_id'
  | 'idempotency_key_hash'
  | 'webhook_event_id'
  | 'reconciled_at';

export interface WaafiPayOrderColumnSpec {
  readonly name: WaafiPayOrderColumnName;
  readonly mysqlType: string;
  readonly sqliteType: string;
}

export const WAAFIPAY_PAYMENT_ORDER_COLUMNS: readonly WaafiPayOrderColumnSpec[] = Object.freeze([
  { name: 'gateway_env', mysqlType: 'VARCHAR(32) NULL', sqliteType: 'TEXT NULL' },
  { name: 'gateway_state', mysqlType: 'VARCHAR(40) NULL', sqliteType: 'TEXT NULL' },
  { name: 'gateway_response_code', mysqlType: 'VARCHAR(24) NULL', sqliteType: 'TEXT NULL' },
  { name: 'gateway_error_code', mysqlType: 'VARCHAR(32) NULL', sqliteType: 'TEXT NULL' },
  { name: 'issuer_transaction_id', mysqlType: 'VARCHAR(120) NULL', sqliteType: 'TEXT NULL' },
  { name: 'idempotency_key_hash', mysqlType: 'VARCHAR(128) NULL', sqliteType: 'TEXT NULL' },
  { name: 'webhook_event_id', mysqlType: 'VARCHAR(120) NULL', sqliteType: 'TEXT NULL' },
  { name: 'reconciled_at', mysqlType: 'VARCHAR(64) NULL', sqliteType: 'TEXT NULL' },
]);

export const WAAFIPAY_WEBHOOK_EVENTS_TABLE = 'payment_webhook_events';
export const WAAFIPAY_IDEMPOTENCY_INDEX_NAME = 'uq_payment_orders_idempotency_hash';
export const WAAFIPAY_WEBHOOK_REF_INDEX_NAME = 'idx_payment_webhook_events_ref';
export const WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME = 'idx_payment_webhook_events_status';

export interface PaymentWebhookEventInsertInput {
  id: string;
  event_id: string;
  gateway_env?: string | null;
  reference_id?: string | null;
  event_type?: string | null;
  payload_hash?: string | null;
  processing_status?: string;
  received_at: string;
  processed_at?: string | null;
  created_at: string;
}

export interface WaafiPayMigrationOptions {
  /** Must be strictly `true` to execute DDL statements after backup confirmation. */
  authorized: boolean;
  /** When `true`, inspects schema and returns planned SQL statements without mutating the DB. */
  dryRun?: boolean;
  /** Optional human-readable environment label echoed in the migration report. */
  targetLabel?: string;
}

export interface WaafiPayMigrationResult {
  dialect: 'mysql' | 'sqlite';
  targetLabel: string;
  authorized: boolean;
  dryRun: boolean;
  applied: boolean;
  addedColumns: string[];
  skippedColumns: string[];
  createdWebhookEventsTable: boolean;
  createdIndexes: string[];
  skippedIndexes: string[];
  duplicateIdempotencyHashesDetected: number;
  duplicateWebhookEventIdsDetected: number;
  plannedStatements: string[];
  notes: string[];
}

export function buildWaafiPayOrderColumnSql(
  dialect: 'mysql' | 'sqlite',
  column: WaafiPayOrderColumnSpec,
): string {
  const colType = dialect === 'mysql' ? column.mysqlType : column.sqliteType;
  return `ALTER TABLE payment_orders ADD COLUMN ${column.name} ${colType}`;
}

export function buildWaafiPayWebhookEventsTableSql(dialect: 'mysql' | 'sqlite'): string {
  if (dialect === 'mysql') {
    return `CREATE TABLE IF NOT EXISTS ${WAAFIPAY_WEBHOOK_EVENTS_TABLE} (
      id VARCHAR(100) PRIMARY KEY,
      event_id VARCHAR(120) NOT NULL,
      gateway_env VARCHAR(32) NULL,
      reference_id VARCHAR(100) NULL,
      event_type VARCHAR(80) NULL,
      payload_hash VARCHAR(128) NULL,
      processing_status VARCHAR(40) NOT NULL DEFAULT 'RECEIVED',
      received_at VARCHAR(64) NOT NULL,
      processed_at VARCHAR(64) NULL,
      created_at VARCHAR(64) NOT NULL,
      UNIQUE KEY uq_payment_webhook_events_event_id (event_id),
      INDEX ${WAAFIPAY_WEBHOOK_REF_INDEX_NAME} (reference_id),
      INDEX ${WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME} (processing_status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;
  }
  return `CREATE TABLE IF NOT EXISTS ${WAAFIPAY_WEBHOOK_EVENTS_TABLE} (
      id TEXT PRIMARY KEY,
      event_id TEXT UNIQUE NOT NULL,
      gateway_env TEXT NULL,
      reference_id TEXT NULL,
      event_type TEXT NULL,
      payload_hash TEXT NULL,
      processing_status TEXT NOT NULL DEFAULT 'RECEIVED',
      received_at TEXT NOT NULL,
      processed_at TEXT NULL,
      created_at TEXT NOT NULL
    )`;
}

export function buildWaafiPayWebhookIndexSqlList(dialect: 'mysql' | 'sqlite'): string[] {
  if (dialect === 'mysql') {
    return [
      `CREATE INDEX ${WAAFIPAY_WEBHOOK_REF_INDEX_NAME} ON ${WAAFIPAY_WEBHOOK_EVENTS_TABLE} (reference_id)`,
      `CREATE INDEX ${WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME} ON ${WAAFIPAY_WEBHOOK_EVENTS_TABLE} (processing_status)`,
    ];
  }
  return [
    `CREATE INDEX IF NOT EXISTS ${WAAFIPAY_WEBHOOK_REF_INDEX_NAME} ON ${WAAFIPAY_WEBHOOK_EVENTS_TABLE}(reference_id)`,
    `CREATE INDEX IF NOT EXISTS ${WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME} ON ${WAAFIPAY_WEBHOOK_EVENTS_TABLE}(processing_status)`,
  ];
}

export function buildWaafiPayIdempotencyUniqueIndexSql(dialect: 'mysql' | 'sqlite'): string {
  if (dialect === 'mysql') {
    return `CREATE UNIQUE INDEX ${WAAFIPAY_IDEMPOTENCY_INDEX_NAME} ON payment_orders (idempotency_key_hash)`;
  }
  return `CREATE UNIQUE INDEX IF NOT EXISTS ${WAAFIPAY_IDEMPOTENCY_INDEX_NAME} ON payment_orders(idempotency_key_hash) WHERE idempotency_key_hash IS NOT NULL AND idempotency_key_hash <> ''`;
}

export interface WaafiPayMigrationPlan {
  dialect: 'mysql' | 'sqlite';
  columnsToAdd: WaafiPayOrderColumnSpec[];
  skippedColumns: string[];
  createWebhookEventsTable: boolean;
  indexesToCreate: Array<{ name: string; sql: string }>;
  skippedIndexes: string[];
  statements: string[];
  notes: string[];
}

/**
 * Pure SQL migration planner for both MySQL and SQLite.
 * Produces only additive, non-destructive statements based on inspected schema state.
 */
export function buildWaafiPayMigrationPlan(params: {
  dialect: 'mysql' | 'sqlite';
  existingOrderColumns: Iterable<string>;
  existingOrderIndexes: Iterable<string>;
  webhookTableExists: boolean;
  existingWebhookIndexes: Iterable<string>;
  duplicateIdempotencyHashesCount?: number;
  duplicateWebhookEventIdsCount?: number;
}): WaafiPayMigrationPlan {
  const { dialect } = params;
  const orderCols = new Set(Array.from(params.existingOrderColumns, (c) => c.toLowerCase()));
  const orderIdx = new Set(Array.from(params.existingOrderIndexes, (i) => i.toLowerCase()));
  const webhookIdx = new Set(Array.from(params.existingWebhookIndexes, (i) => i.toLowerCase()));
  const dupIdem = Math.max(0, Number(params.duplicateIdempotencyHashesCount) || 0);
  const dupEvents = Math.max(0, Number(params.duplicateWebhookEventIdsCount) || 0);

  const columnsToAdd: WaafiPayOrderColumnSpec[] = [];
  const skippedColumns: string[] = [];
  const statements: string[] = [];
  const indexesToCreate: Array<{ name: string; sql: string }> = [];
  const skippedIndexes: string[] = [];
  const notes: string[] = [];

  for (const col of WAAFIPAY_PAYMENT_ORDER_COLUMNS) {
    if (orderCols.has(col.name.toLowerCase())) {
      skippedColumns.push(col.name);
    } else {
      columnsToAdd.push(col);
      statements.push(buildWaafiPayOrderColumnSql(dialect, col));
    }
  }

  const createWebhookEventsTable = !params.webhookTableExists;
  if (createWebhookEventsTable) {
    statements.push(buildWaafiPayWebhookEventsTableSql(dialect));
    if (dialect === 'sqlite') {
      const [refSql, statusSql] = buildWaafiPayWebhookIndexSqlList('sqlite');
      indexesToCreate.push(
        { name: WAAFIPAY_WEBHOOK_REF_INDEX_NAME, sql: refSql },
        { name: WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME, sql: statusSql },
      );
      statements.push(refSql, statusSql);
    } else {
      // MySQL creates these indexes inline inside CREATE TABLE
      skippedIndexes.push(WAAFIPAY_WEBHOOK_REF_INDEX_NAME, WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME);
    }
  } else {
    const [refSql, statusSql] = buildWaafiPayWebhookIndexSqlList(dialect);
    if (!webhookIdx.has(WAAFIPAY_WEBHOOK_REF_INDEX_NAME)) {
      indexesToCreate.push({ name: WAAFIPAY_WEBHOOK_REF_INDEX_NAME, sql: refSql });
      statements.push(refSql);
    } else {
      skippedIndexes.push(WAAFIPAY_WEBHOOK_REF_INDEX_NAME);
    }
    if (!webhookIdx.has(WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME)) {
      indexesToCreate.push({ name: WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME, sql: statusSql });
      statements.push(statusSql);
    } else {
      skippedIndexes.push(WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME);
    }
    if (dupEvents > 0) {
      notes.push(`Detected ${dupEvents} duplicate event_id group(s) in ${WAAFIPAY_WEBHOOK_EVENTS_TABLE}; manual review required.`);
    }
  }

  if (orderIdx.has(WAAFIPAY_IDEMPOTENCY_INDEX_NAME)) {
    skippedIndexes.push(WAAFIPAY_IDEMPOTENCY_INDEX_NAME);
  } else if (dupIdem > 0) {
    skippedIndexes.push(WAAFIPAY_IDEMPOTENCY_INDEX_NAME);
    notes.push(
      `Skipped unique index ${WAAFIPAY_IDEMPOTENCY_INDEX_NAME}: detected ${dupIdem} duplicate non-empty idempotency_key_hash group(s) in payment_orders.`,
    );
  } else {
    const idxSql = buildWaafiPayIdempotencyUniqueIndexSql(dialect);
    indexesToCreate.push({ name: WAAFIPAY_IDEMPOTENCY_INDEX_NAME, sql: idxSql });
    statements.push(idxSql);
  }

  return {
    dialect,
    columnsToAdd,
    skippedColumns,
    createWebhookEventsTable,
    indexesToCreate,
    skippedIndexes,
    statements,
    notes,
  };
}

async function inspectExistingColumns(runner: DbRunner, tableName: string): Promise<string[]> {
  if (runner.dialect === 'mysql') {
    const rows = await runner.all<{ COLUMN_NAME: string }>(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
      [tableName],
    );
    return rows.map((r) => String(r.COLUMN_NAME || '')).filter(Boolean);
  }
  const rows = await runner.all<{ name: string }>(`PRAGMA table_info(${tableName})`);
  return rows.map((r) => String(r.name || '')).filter(Boolean);
}

async function inspectExistingTableExists(runner: DbRunner, tableName: string): Promise<boolean> {
  if (runner.dialect === 'mysql') {
    const row = await runner.get<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt
       FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
      [tableName],
    );
    return Number(row?.cnt || 0) > 0;
  }
  const row = await runner.get<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
    [tableName],
  );
  return Boolean(row?.name);
}

async function inspectExistingIndexes(runner: DbRunner, tableName: string): Promise<string[]> {
  if (runner.dialect === 'mysql') {
    const rows = await runner.all<{ INDEX_NAME: string }>(
      `SELECT DISTINCT INDEX_NAME
       FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
      [tableName],
    );
    return rows.map((r) => String(r.INDEX_NAME || '')).filter(Boolean);
  }
  const rows = await runner.all<{ name: string }>(`PRAGMA index_list(${tableName})`);
  return rows.map((r) => String(r.name || '')).filter(Boolean);
}

async function countDuplicateNonEmptyValues(
  runner: DbRunner,
  tableName: string,
  columnName: string,
): Promise<number> {
  const row = await runner.get<{ dup_groups: number }>(
    `SELECT COUNT(*) AS dup_groups FROM (
       SELECT ${columnName}
       FROM ${tableName}
       WHERE ${columnName} IS NOT NULL AND ${columnName} <> ''
       GROUP BY ${columnName}
       HAVING COUNT(*) > 1
     ) AS dup_check`,
  );
  return Number(row?.dup_groups || 0);
}

export type WaafiPayMigrationReadinessStatus =
  | 'ALREADY_MIGRATED'
  | 'READY_TO_MIGRATE'
  | 'PARTIAL_MIGRATION_READY'
  | 'BLOCKED_DUPLICATES'
  | 'UNSUPPORTED_DIALECT';

export interface WaafiPaySchemaInspection {
  dialect: 'mysql' | 'sqlite';
  mysqlEligible: boolean;
  paymentOrdersExists: boolean;
  existingOrderColumns: string[];
  existingRequiredColumns: WaafiPayOrderColumnName[];
  missingRequiredColumns: WaafiPayOrderColumnName[];
  webhookTableExists: boolean;
  existingOrderIndexes: string[];
  existingWebhookIndexes: string[];
  duplicateIdempotencyHashesDetected: number;
  duplicateEmptyIdempotencyRowsDetected: number;
  duplicateWebhookEventIdsDetected: number;
  partiallyMigrated: boolean;
  schemaReady: boolean;
  readinessStatus: WaafiPayMigrationReadinessStatus;
  plan: WaafiPayMigrationPlan;
  planHash: string;
  notes: string[];
}

export function computeWaafiPayMigrationPlanHash(params: {
  dialect: 'mysql' | 'sqlite';
  existingRequiredColumns: string[];
  missingRequiredColumns: string[];
  webhookTableExists: boolean;
  existingOrderIndexes: string[];
  existingWebhookIndexes: string[];
  duplicateIdempotencyHashesDetected: number;
  duplicateEmptyIdempotencyRowsDetected?: number;
  duplicateWebhookEventIdsDetected: number;
  plannedStatements: string[];
}): string {
  const canonical = JSON.stringify({
    dialect: params.dialect,
    existingRequiredColumns: [...params.existingRequiredColumns].sort(),
    missingRequiredColumns: [...params.missingRequiredColumns].sort(),
    webhookTableExists: Boolean(params.webhookTableExists),
    existingOrderIndexes: [...params.existingOrderIndexes].map((s) => s.toLowerCase()).sort(),
    existingWebhookIndexes: [...params.existingWebhookIndexes].map((s) => s.toLowerCase()).sort(),
    duplicateIdempotencyHashesDetected: Number(params.duplicateIdempotencyHashesDetected) || 0,
    duplicateEmptyIdempotencyRowsDetected: Number(params.duplicateEmptyIdempotencyRowsDetected) || 0,
    duplicateWebhookEventIdsDetected: Number(params.duplicateWebhookEventIdsDetected) || 0,
    plannedStatements: params.plannedStatements,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

async function countEmptyStringValues(
  runner: DbRunner,
  tableName: string,
  columnName: string,
): Promise<number> {
  const row = await runner.get<{ empty_cnt: number }>(
    `SELECT COUNT(*) AS empty_cnt FROM ${tableName} WHERE ${columnName} = ''`,
  );
  return Number(row?.empty_cnt || 0);
}

/**
 * Pure read-only schema inspection using INFORMATION_SCHEMA (MySQL) or PRAGMA/sqlite_master (SQLite).
 * Detects partially applied previous migrations, existing indexes, duplicate keys, and builds the exact migration plan.
 * Never executes DDL or modifies data.
 */
export async function inspectWaafiPayDatabaseSchema(
  runner: DbRunner,
): Promise<WaafiPaySchemaInspection> {
  const existingOrderColumns = await inspectExistingColumns(runner, 'payment_orders');
  if (existingOrderColumns.length === 0) {
    throw new Error('Cannot prepare WaafiPay migration: table "payment_orders" was not found.');
  }

  const existingOrderIndexes = await inspectExistingIndexes(runner, 'payment_orders');
  const webhookTableExists = await inspectExistingTableExists(runner, WAAFIPAY_WEBHOOK_EVENTS_TABLE);
  const existingWebhookIndexes = webhookTableExists
    ? await inspectExistingIndexes(runner, WAAFIPAY_WEBHOOK_EVENTS_TABLE)
    : [];

  const existingColSet = new Set(existingOrderColumns.map((c) => c.toLowerCase()));
  const existingRequiredColumns = WAAFIPAY_PAYMENT_ORDER_COLUMNS
    .filter((c) => existingColSet.has(c.name.toLowerCase()))
    .map((c) => c.name);
  const missingRequiredColumns = WAAFIPAY_PAYMENT_ORDER_COLUMNS
    .filter((c) => !existingColSet.has(c.name.toLowerCase()))
    .map((c) => c.name);

  const hasIdemCol = existingColSet.has('idempotency_key_hash');
  const duplicateIdempotencyHashesDetected = hasIdemCol
    ? await countDuplicateNonEmptyValues(runner, 'payment_orders', 'idempotency_key_hash')
    : 0;

  // On MySQL, multiple empty-string '' rows violate UNIQUE INDEX even though multiple NULLs are allowed.
  const emptyIdemCount =
    runner.dialect === 'mysql' && hasIdemCol
      ? await countEmptyStringValues(runner, 'payment_orders', 'idempotency_key_hash')
      : 0;
  const duplicateEmptyIdempotencyRowsDetected = emptyIdemCount > 1 ? emptyIdemCount : 0;

  const duplicateWebhookEventIdsDetected = webhookTableExists
    ? await countDuplicateNonEmptyValues(runner, WAAFIPAY_WEBHOOK_EVENTS_TABLE, 'event_id')
    : 0;

  const effectiveIdemDuplicateCount =
    duplicateIdempotencyHashesDetected + (duplicateEmptyIdempotencyRowsDetected > 0 ? 1 : 0);

  const plan = buildWaafiPayMigrationPlan({
    dialect: runner.dialect,
    existingOrderColumns,
    existingOrderIndexes,
    webhookTableExists,
    existingWebhookIndexes,
    duplicateIdempotencyHashesCount: effectiveIdemDuplicateCount,
    duplicateWebhookEventIdsCount: duplicateWebhookEventIdsDetected,
  });

  const notes = [...plan.notes];
  if (duplicateEmptyIdempotencyRowsDetected > 0) {
    notes.push(
      `Detected ${duplicateEmptyIdempotencyRowsDetected} rows with empty-string ('') idempotency_key_hash in payment_orders; unique index skipped to avoid MySQL duplicate-entry failure without modifying customer records.`,
    );
  }

  const orderIdxSet = new Set(existingOrderIndexes.map((i) => i.toLowerCase()));
  const webhookIdxSet = new Set(existingWebhookIndexes.map((i) => i.toLowerCase()));
  const hasAnyWaafiArtifact =
    existingRequiredColumns.length > 0 ||
    webhookTableExists ||
    orderIdxSet.has(WAAFIPAY_IDEMPOTENCY_INDEX_NAME) ||
    webhookIdxSet.has(WAAFIPAY_WEBHOOK_REF_INDEX_NAME) ||
    webhookIdxSet.has(WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME);

  const hasRequiredIndexes =
    orderIdxSet.has(WAAFIPAY_IDEMPOTENCY_INDEX_NAME) &&
    webhookTableExists &&
    webhookIdxSet.has(WAAFIPAY_WEBHOOK_REF_INDEX_NAME) &&
    webhookIdxSet.has(WAAFIPAY_WEBHOOK_STATUS_INDEX_NAME);

  const schemaReady = missingRequiredColumns.length === 0 && webhookTableExists;
  const fullyMigrated = schemaReady && hasRequiredIndexes && plan.statements.length === 0;
  const hasBlockingDuplicates =
    duplicateIdempotencyHashesDetected > 0 ||
    duplicateEmptyIdempotencyRowsDetected > 0 ||
    duplicateWebhookEventIdsDetected > 0;
  const partiallyMigrated = hasAnyWaafiArtifact && !fullyMigrated;

  const mysqlEligible = runner.dialect === 'mysql';
  let readinessStatus: WaafiPayMigrationReadinessStatus;
  if (!mysqlEligible) {
    readinessStatus = 'UNSUPPORTED_DIALECT';
  } else if (hasBlockingDuplicates) {
    readinessStatus = 'BLOCKED_DUPLICATES';
  } else if (fullyMigrated) {
    readinessStatus = 'ALREADY_MIGRATED';
  } else if (partiallyMigrated) {
    readinessStatus = 'PARTIAL_MIGRATION_READY';
  } else {
    readinessStatus = 'READY_TO_MIGRATE';
  }

  const planHash = computeWaafiPayMigrationPlanHash({
    dialect: runner.dialect,
    existingRequiredColumns,
    missingRequiredColumns,
    webhookTableExists,
    existingOrderIndexes,
    existingWebhookIndexes,
    duplicateIdempotencyHashesDetected,
    duplicateEmptyIdempotencyRowsDetected,
    duplicateWebhookEventIdsDetected,
    plannedStatements: plan.statements,
  });

  return {
    dialect: runner.dialect,
    mysqlEligible,
    paymentOrdersExists: true,
    existingOrderColumns,
    existingRequiredColumns,
    missingRequiredColumns,
    webhookTableExists,
    existingOrderIndexes,
    existingWebhookIndexes,
    duplicateIdempotencyHashesDetected,
    duplicateEmptyIdempotencyRowsDetected,
    duplicateWebhookEventIdsDetected,
    partiallyMigrated,
    schemaReady,
    readinessStatus,
    plan,
    planHash,
    notes,
  };
}

function isMysqlAlreadyExistsDdlError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code || '');
  const errno = Number((err as { errno?: unknown }).errno || 0);
  // 1050 ER_TABLE_EXISTS_ERROR, 1060 ER_DUP_FIELDNAME, 1061 ER_DUP_KEYNAME
  return (
    errno === 1050 ||
    errno === 1060 ||
    errno === 1061 ||
    code === 'ER_TABLE_EXISTS_ERROR' ||
    code === 'ER_DUP_FIELDNAME' ||
    code === 'ER_DUP_KEYNAME'
  );
}

/**
 * Guarded, idempotent, additive migration runner for WaafiPay Step 2.
 *
 * SAFETY:
 * - Refuses to execute unless `options.authorized === true`.
 * - Supports `dryRun: true` to inspect schema and return planned SQL without mutating anything.
 * - Never runs automatically during application startup.
 * - Uses single-session advisory locking (`GET_LOCK` / `RELEASE_LOCK`) on MySQL and `BEGIN IMMEDIATE` transaction on SQLite.
 * - Checks existing columns/tables/indexes and duplicate keys before adding constraints.
 * - Handles partially applied previous migrations cleanly without failing on already-present columns/tables/indexes.
 */
export async function runWaafiPayDatabaseMigration(
  db: Pick<FitPlanDb, 'dialect' | 'get' | 'all' | 'run' | 'transaction' | 'withDedicatedConnection'>,
  options: WaafiPayMigrationOptions,
): Promise<WaafiPayMigrationResult> {
  if (!options || options.authorized !== true) {
    throw new Error(
      'WaafiPay database migration refused: explicit { authorized: true } confirmation is required after backup and target environment verification.',
    );
  }

  const dryRun = Boolean(options.dryRun);
  const targetLabel = String(options.targetLabel || db.dialect).trim() || db.dialect;

  const executeWithRunner = async (runner: DbRunner): Promise<WaafiPayMigrationResult> => {
    const inspection = await inspectWaafiPayDatabaseSchema(runner);
    const {
      plan,
      duplicateIdempotencyHashesDetected,
      duplicateWebhookEventIdsDetected,
      notes: baseNotes,
    } = inspection;

    if (dryRun) {
      return {
        dialect: runner.dialect,
        targetLabel,
        authorized: true,
        dryRun: true,
        applied: false,
        addedColumns: [],
        skippedColumns: plan.skippedColumns,
        createdWebhookEventsTable: false,
        createdIndexes: [],
        skippedIndexes: plan.skippedIndexes,
        duplicateIdempotencyHashesDetected,
        duplicateWebhookEventIdsDetected,
        plannedStatements: plan.statements,
        notes: [...baseNotes, 'Dry run only: no database schema changes were executed.'],
      };
    }

    const runtimeNotes = [...baseNotes];
    let executedCount = 0;

    for (const stmt of plan.statements) {
      try {
        await runner.run(stmt);
        executedCount += 1;
      } catch (err) {
        if (runner.dialect === 'mysql' && isMysqlAlreadyExistsDdlError(err)) {
          runtimeNotes.push(`Skipped already-present schema object during partial migration recovery: ${stmt}`);
          continue;
        }
        throw err;
      }
    }

    return {
      dialect: runner.dialect,
      targetLabel,
      authorized: true,
      dryRun: false,
      applied: executedCount > 0,
      addedColumns: plan.columnsToAdd.map((c) => c.name),
      skippedColumns: plan.skippedColumns,
      createdWebhookEventsTable: plan.createWebhookEventsTable,
      createdIndexes: plan.indexesToCreate.map((i) => i.name),
      skippedIndexes: plan.skippedIndexes,
      duplicateIdempotencyHashesDetected,
      duplicateWebhookEventIdsDetected,
      plannedStatements: plan.statements,
      notes: runtimeNotes,
    };
  };

  if (db.dialect === 'sqlite') {
    return await db.transaction(async (tx) => executeWithRunner(tx));
  }

  // Pure read-only dry-run on MySQL does not need an advisory lock.
  if (dryRun) {
    return await executeWithRunner(db);
  }

  // MySQL DDL auto-commits; serialize concurrent migration runs with a session-pinned advisory lock.
  const runLockedMysql = async (sessionRunner: DbRunner): Promise<WaafiPayMigrationResult> => {
    const lockName = 'fitplan_waafipay_step2_migration';
    const lockRow = await sessionRunner.get<{ acquired: number | null }>('SELECT GET_LOCK(?, 10) AS acquired', [lockName]);
    if (Number(lockRow?.acquired) !== 1) {
      throw new Error('Could not acquire MySQL migration advisory lock; another migration may be running.');
    }
    try {
      return await executeWithRunner(sessionRunner);
    } finally {
      await sessionRunner.get('SELECT RELEASE_LOCK(?) AS released', [lockName]).catch(() => {});
    }
  };

  if (typeof db.withDedicatedConnection === 'function') {
    return await db.withDedicatedConnection(runLockedMysql);
  }
  return await runLockedMysql(db);
}

/**
 * Inserts a webhook event row safely while guaranteeing idempotent deduplication on `event_id`.
 * Repeated deliveries with the same `event_id` are ignored without error or duplicate rows.
 */
export async function insertPaymentWebhookEventIfAbsent(
  runner: DbRunner,
  event: PaymentWebhookEventInsertInput,
): Promise<{ inserted: boolean }> {
  const sql =
    runner.dialect === 'mysql'
      ? `INSERT IGNORE INTO ${WAAFIPAY_WEBHOOK_EVENTS_TABLE} (
           id, event_id, gateway_env, reference_id, event_type, payload_hash,
           processing_status, received_at, processed_at, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      : `INSERT OR IGNORE INTO ${WAAFIPAY_WEBHOOK_EVENTS_TABLE} (
           id, event_id, gateway_env, reference_id, event_type, payload_hash,
           processing_status, received_at, processed_at, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  const result = await runner.run(sql, [
    event.id,
    event.event_id,
    event.gateway_env ?? null,
    event.reference_id ?? null,
    event.event_type ?? null,
    event.payload_hash ?? null,
    event.processing_status ?? 'RECEIVED',
    event.received_at,
    event.processed_at ?? null,
    event.created_at,
  ]);

  return { inserted: Number(result.changes) > 0 };
}

/**
 * Updates the processing status and completion timestamp of a recorded webhook event.
 */
export async function updatePaymentWebhookEventStatus(
  runner: DbRunner,
  eventId: string,
  processingStatus: string,
  processedAt: string = new Date().toISOString(),
): Promise<void> {
  await runner.run(
    `UPDATE ${WAAFIPAY_WEBHOOK_EVENTS_TABLE}
     SET processing_status = ?, processed_at = ?
     WHERE event_id = ?`,
    [processingStatus, processedAt, eventId],
  );
}

// ---------------------------------------------------------------------------
// AI Assistant Conversations & Messages (Additive, Non-Destructive Helpers)
// ---------------------------------------------------------------------------

export type AiConversationChannel = 'web' | 'whatsapp';
export type AiHandoffStatus = 'AI_ACTIVE' | 'HUMAN_REQUESTED' | 'HUMAN_HANDOFF' | 'RESOLVED';

export interface AiConversationRow {
  id: string;
  channel: AiConversationChannel;
  external_user_hash: string;
  customer_phone_masked: string;
  pass_code: string;
  order_reference_id: string;
  language: 'so' | 'en';
  active_specialist: 'nutrition' | 'fitness' | 'support' | 'sales';
  handoff_status: AiHandoffStatus;
  handoff_reason: string;
  service_request_id: string;
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

export interface AiMessageRow {
  id: string;
  conversation_id: string;
  direction: 'inbound' | 'outbound';
  sender_role: 'customer' | 'ai' | 'admin' | 'system';
  specialist: string;
  language: 'so' | 'en';
  body: string;
  external_message_id: string | null;
  grounded_sources_json: string | null;
  handoff_triggered: number;
  created_at: string;
}

export async function ensureAiConversation(
  runner: DbRunner,
  input: {
    id: string;
    channel: AiConversationChannel;
    externalUserHash: string;
    customerPhoneMasked?: string;
    passCode?: string;
    orderReferenceId?: string;
    language?: 'so' | 'en';
    activeSpecialist?: 'nutrition' | 'fitness' | 'support' | 'sales';
  },
): Promise<AiConversationRow> {
  const existing = await runner.get<AiConversationRow>(
    'SELECT * FROM ai_conversations WHERE channel = ? AND external_user_hash = ? LIMIT 1',
    [input.channel, input.externalUserHash],
  );
  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const sql =
    runner.dialect === 'mysql'
      ? `INSERT IGNORE INTO ai_conversations (
           id, channel, external_user_hash, customer_phone_masked, pass_code,
           order_reference_id, language, active_specialist, handoff_status,
           handoff_reason, service_request_id, last_message_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'AI_ACTIVE', '', '', ?, ?, ?)`
      : `INSERT OR IGNORE INTO ai_conversations (
           id, channel, external_user_hash, customer_phone_masked, pass_code,
           order_reference_id, language, active_specialist, handoff_status,
           handoff_reason, service_request_id, last_message_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'AI_ACTIVE', '', '', ?, ?, ?)`;

  await runner.run(sql, [
    input.id,
    input.channel,
    input.externalUserHash,
    input.customerPhoneMasked || '',
    input.passCode || '',
    input.orderReferenceId || '',
    input.language || 'so',
    input.activeSpecialist || 'support',
    now,
    now,
    now,
  ]);

  const created = await runner.get<AiConversationRow>(
    'SELECT * FROM ai_conversations WHERE channel = ? AND external_user_hash = ? LIMIT 1',
    [input.channel, input.externalUserHash],
  );
  if (!created) {
    throw new Error('Failed to create or load AI conversation record.');
  }
  return created;
}

export async function recordAiMessageIfAbsent(
  runner: DbRunner,
  input: {
    id: string;
    conversationId: string;
    direction: 'inbound' | 'outbound';
    senderRole: 'customer' | 'ai' | 'admin' | 'system';
    specialist?: string;
    language?: 'so' | 'en';
    body: string;
    externalMessageId?: string | null;
    groundedSources?: string[];
    handoffTriggered?: boolean;
  },
): Promise<{ inserted: boolean; createdAt: string }> {
  const now = new Date().toISOString();
  const extId = input.externalMessageId ? String(input.externalMessageId).slice(0, 160) : null;
  const sourcesJson =
    input.groundedSources && input.groundedSources.length > 0
      ? JSON.stringify(input.groundedSources.slice(0, 16))
      : null;

  const sql =
    runner.dialect === 'mysql'
      ? `INSERT IGNORE INTO ai_messages (
           id, conversation_id, direction, sender_role, specialist, language,
           body, external_message_id, grounded_sources_json, handoff_triggered, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      : `INSERT OR IGNORE INTO ai_messages (
           id, conversation_id, direction, sender_role, specialist, language,
           body, external_message_id, grounded_sources_json, handoff_triggered, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  const result = await runner.run(sql, [
    input.id,
    input.conversationId,
    input.direction,
    input.senderRole,
    input.specialist || '',
    input.language || 'so',
    input.body,
    extId,
    sourcesJson,
    input.handoffTriggered ? 1 : 0,
    now,
  ]);

  const inserted = Number(result.changes) > 0;
  if (inserted) {
    await runner.run(
      'UPDATE ai_conversations SET last_message_at = ?, updated_at = ? WHERE id = ?',
      [now, now, input.conversationId],
    );
  }
  return { inserted, createdAt: now };
}

export async function listAiMessagesForConversation(
  runner: DbRunner,
  conversationId: string,
  limit = 20,
): Promise<AiMessageRow[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)));
  const rows = await runner.all<AiMessageRow>(
    `SELECT * FROM ai_messages
     WHERE conversation_id = ?
     ORDER BY created_at DESC
     LIMIT ?`,
    [conversationId, safeLimit],
  );
  return rows.reverse();
}

export async function updateAiConversationState(
  runner: DbRunner,
  conversationId: string,
  patch: {
    language?: 'so' | 'en';
    activeSpecialist?: 'nutrition' | 'fitness' | 'support' | 'sales';
    handoffStatus?: AiHandoffStatus;
    handoffReason?: string;
    serviceRequestId?: string;
    passCode?: string;
    orderReferenceId?: string;
  },
): Promise<void> {
  const sets: string[] = [];
  const params: unknown[] = [];

  if (patch.language) {
    sets.push('language = ?');
    params.push(patch.language);
  }
  if (patch.activeSpecialist) {
    sets.push('active_specialist = ?');
    params.push(patch.activeSpecialist);
  }
  if (patch.handoffStatus) {
    sets.push('handoff_status = ?');
    params.push(patch.handoffStatus);
  }
  if (patch.handoffReason !== undefined) {
    sets.push('handoff_reason = ?');
    params.push(patch.handoffReason.slice(0, 500));
  }
  if (patch.serviceRequestId !== undefined) {
    sets.push('service_request_id = ?');
    params.push(patch.serviceRequestId.slice(0, 100));
  }
  if (patch.passCode !== undefined) {
    sets.push('pass_code = ?');
    params.push(patch.passCode.slice(0, 80));
  }
  if (patch.orderReferenceId !== undefined) {
    sets.push('order_reference_id = ?');
    params.push(patch.orderReferenceId.slice(0, 100));
  }
  if (sets.length === 0) return;
  sets.push('updated_at = ?');
  params.push(new Date().toISOString());
  params.push(conversationId);

  await runner.run(`UPDATE ai_conversations SET ${sets.join(', ')} WHERE id = ?`, params);
}

export async function listAiConversationsForAdmin(
  runner: DbRunner,
  filters?: { channel?: AiConversationChannel; handoffStatus?: AiHandoffStatus; limit?: number },
): Promise<Array<AiConversationRow & { message_count: number }>> {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters?.channel) {
    clauses.push('c.channel = ?');
    params.push(filters.channel);
  }
  if (filters?.handoffStatus) {
    clauses.push('c.handoff_status = ?');
    params.push(filters.handoffStatus);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const safeLimit = Math.max(1, Math.min(200, Math.floor(Number(filters?.limit) || 50)));
  params.push(safeLimit);

  return runner.all<AiConversationRow & { message_count: number }>(
    `SELECT c.*, (SELECT COUNT(*) FROM ai_messages m WHERE m.conversation_id = c.id) AS message_count
     FROM ai_conversations c
     ${where}
     ORDER BY c.last_message_at DESC
     LIMIT ?`,
    params,
  );
}

