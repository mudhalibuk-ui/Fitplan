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

  const [visitRefCols] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visitor_sessions' AND COLUMN_NAME = 'referral_code'`
  );
  if (!visitRefCols || visitRefCols.length === 0) {
    await pool.query(`ALTER TABLE visitor_sessions ADD COLUMN referral_code VARCHAR(64) NOT NULL DEFAULT ''`);
  }

  const now = new Date().toISOString();
  const seeds: Array<[string, string]> = [
    ['evc_number', '0615000101'],
    ['edahab_number', '0650000101'],
    ['premier_wallet_number', '0630000101'],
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
    db.exec(`ALTER TABLE visitor_sessions ADD COLUMN referral_code TEXT NOT NULL DEFAULT ''`);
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
  seedSetting.run('premier_wallet_number', '0630000101', now);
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
            id, reference_id, plan_id, amount_usd, payment_method, customer_name,
            sender_phone, receiver_number, customer_note, goal, external_tx_id,
            status, rejection_reason, verified_by, profile_snapshot, referral_code, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            plan_id = VALUES(plan_id),
            amount_usd = VALUES(amount_usd),
            payment_method = VALUES(payment_method),
            customer_name = VALUES(customer_name),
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
            goal, plan_id, customer_name, device_type, referral_code, started_at, last_active_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
          id, reference_id, plan_id, amount_usd, payment_method, customer_name,
          sender_phone, receiver_number, customer_note, goal, external_tx_id,
          status, rejection_reason, verified_by, profile_snapshot, referral_code, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(reference_id) DO UPDATE SET
          plan_id = excluded.plan_id,
          amount_usd = excluded.amount_usd,
          payment_method = excluded.payment_method,
          customer_name = excluded.customer_name,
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
          goal, plan_id, customer_name, device_type, referral_code, started_at, last_active_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
