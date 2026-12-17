// Uses Node 22+ built-in sqlite (no native compilation required)
import { DatabaseSync } from 'node:sqlite';

const dbPath = process.env.DATABASE_PATH ?? './bloodline.db';

let _db: DatabaseSync | null = null;

export function getDB(): DatabaseSync {
  if (!_db) {
    _db = new DatabaseSync(dbPath);
    _db.exec("PRAGMA journal_mode = WAL");
    _db.exec("PRAGMA foreign_keys = ON");
    _db.exec("PRAGMA busy_timeout = 5000");
    migrate(_db);
  }
  return _db;
}

/** Run a function inside a BEGIN/COMMIT transaction. Rolls back on error. */
export function runTransaction<T>(fn: () => T): T {
  const db = getDB();
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hospitals (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      registered_phones TEXT NOT NULL DEFAULT '[]',
      pin_hash TEXT NOT NULL,
      coordinator_name TEXT NOT NULL,
      coordinator_phone TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS donors (
      id TEXT PRIMARY KEY,
      first_name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      declared_blood_group TEXT NOT NULL,
      verified_blood_group TEXT,
      sex TEXT NOT NULL CHECK(sex IN ('M','F')),
      birth_year INTEGER NOT NULL,
      weight_kg REAL NOT NULL,
      lat REAL NOT NULL DEFAULT 0,
      lng REAL NOT NULL DEFAULT 0,
      language TEXT NOT NULL DEFAULT 'en',
      last_donation_date TEXT,
      unavailable_until TEXT,
      consent INTEGER NOT NULL DEFAULT 0,
      opted_out INTEGER NOT NULL DEFAULT 0,
      answer_rate REAL NOT NULL DEFAULT 0.5
    );

    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id),
      blood_group TEXT NOT NULL,
      component TEXT NOT NULL DEFAULT 'whole_blood',
      units_needed INTEGER NOT NULL,
      urgency TEXT NOT NULL,
      ward TEXT NOT NULL,
      authorised_by TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      escalation_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS call_attempts (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL REFERENCES requests(id),
      donor_id TEXT NOT NULL REFERENCES donors(id),
      twilio_call_sid TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'queued',
      role TEXT NOT NULL DEFAULT 'needed',
      condition TEXT,
      decline_reason TEXT,
      eta_minutes INTEGER,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT
    );

    CREATE TABLE IF NOT EXISTS donor_journeys (
      id TEXT PRIMARY KEY,
      call_attempt_id TEXT NOT NULL REFERENCES call_attempts(id),
      stage TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS readiness_answers (
      id TEXT PRIMARY KEY,
      call_attempt_id TEXT NOT NULL REFERENCES call_attempts(id) UNIQUE,
      feeling_well INTEGER,
      recent_fever INTEGER,
      on_medication INTEGER,
      pregnant_or_breastfeeding INTEGER,
      last_donation TEXT,
      needs_transport INTEGER NOT NULL DEFAULT 0,
      flagged_for_review INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      hospital_id TEXT,
      request_id TEXT,
      donor_id TEXT,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Additive column migrations (idempotent — catch silently if column already exists)
  try { db.exec("ALTER TABLE call_attempts ADD COLUMN sms_token TEXT"); } catch {}
  try { db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_sms_token ON call_attempts(sms_token)"); } catch {}
}

export default getDB;
