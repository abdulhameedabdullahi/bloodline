import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { getDB } from '../db';
import { broadcastToAll } from '../ws';

const router = Router();

// ── Requests ──────────────────────────────────────────────────────────────────

router.get('/requests', (_req, res) => {
  const db = getDB();
  const rows = db.prepare(`
    SELECT
      r.*,
      h.name AS hospital_name,
      COUNT(CASE WHEN ca.status = 'confirmed' THEN 1 END)         AS confirmed_count,
      COUNT(CASE WHEN ca.status IN ('ringing','talking') THEN 1 END) AS active_calls,
      COUNT(CASE WHEN ca.status = 'declined' THEN 1 END)          AS declined_count,
      COUNT(CASE WHEN ca.status = 'voicemail' THEN 1 END)         AS voicemail_count,
      COUNT(CASE WHEN ca.status = 'no_answer' THEN 1 END)         AS no_answer_count
    FROM requests r
    JOIN hospitals h ON r.hospital_id = h.id
    LEFT JOIN call_attempts ca ON ca.request_id = r.id
    GROUP BY r.id
    ORDER BY r.created_at DESC
    LIMIT 50
  `).all();
  res.json(rows);
});

router.get('/requests/:id/donors', (req, res) => {
  const db = getDB();
  const donors = db.prepare(`
    SELECT
      ca.id, ca.status, ca.role, ca.eta_minutes, ca.condition, ca.decline_reason,
      ca.started_at, ca.ended_at,
      d.first_name, d.declared_blood_group,
      (SELECT dj.stage FROM donor_journeys dj WHERE dj.call_attempt_id = ca.id ORDER BY dj.updated_at DESC LIMIT 1) AS journey_stage
    FROM call_attempts ca
    JOIN donors d ON ca.donor_id = d.id
    WHERE ca.request_id = ?
    ORDER BY ca.started_at DESC
  `).all(req.params.id);
  res.json(donors);
});

// ── Donor journey update (hospital staff) ─────────────────────────────────────

router.post('/call-attempts/:id/journey', (req, res) => {
  const db = getDB();
  const { stage, updated_by = 'staff' } = req.body as { stage: string; updated_by?: string };
  const allowedStages = ['en_route', 'arrived', 'donated', 'deferred'];
  if (!allowedStages.includes(stage)) {
    res.status(400).json({ error: `Invalid stage. Allowed: ${allowedStages.join(', ')}` });
    return;
  }
  db.prepare(`
    INSERT INTO donor_journeys (id, call_attempt_id, stage, updated_by, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'))
  `).run(uuidv4(), req.params.id, stage, updated_by);
  broadcastToAll({ type: 'journey_updated', callAttemptId: req.params.id, stage });
  res.json({ success: true });
});

// ── Donor signup ──────────────────────────────────────────────────────────────

router.post('/donors', (req, res) => {
  const db = getDB();
  const { first_name, phone, declared_blood_group, sex, birth_year, weight_kg, lat, lng, language, last_donation_date } = req.body;

  if (!first_name || !phone || !declared_blood_group || !sex || !birth_year || !weight_kg) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }

  const id = uuidv4();
  try {
    db.prepare(`
      INSERT INTO donors
        (id, first_name, phone, declared_blood_group, sex, birth_year, weight_kg, lat, lng, language, last_donation_date, consent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(id, first_name, phone, declared_blood_group, sex, birth_year, weight_kg, lat ?? 0, lng ?? 0, language ?? 'en', last_donation_date ?? null);
    res.json({ success: true, id });
  } catch (err: any) {
    if (err.message?.includes('UNIQUE')) { res.status(409).json({ error: 'Phone already registered' }); return; }
    throw err;
  }
});

// ── Metrics ───────────────────────────────────────────────────────────────────

router.get('/metrics', (_req, res) => {
  const db = getDB();
  const q = (sql: string) => (db.prepare(sql).get() as any).n as number;
  res.json({
    total_calls:      q('SELECT COUNT(*) as n FROM call_attempts'),
    answered:         q("SELECT COUNT(*) as n FROM call_attempts WHERE status IN ('confirmed','declined','talking')"),
    voicemails:       q("SELECT COUNT(*) as n FROM call_attempts WHERE status = 'voicemail'"),
    confirmed:        q("SELECT COUNT(*) as n FROM call_attempts WHERE status = 'confirmed'"),
    total_requests:   q('SELECT COUNT(*) as n FROM requests'),
    filled_requests:  q("SELECT COUNT(*) as n FROM requests WHERE status = 'filled'"),
    escalated:        q("SELECT COUNT(*) as n FROM requests WHERE status = 'escalated'"),
    acceptance_rate: (() => {
      const total   = q("SELECT COUNT(*) as n FROM call_attempts WHERE status IN ('confirmed','declined')");
      const confirmed2 = q("SELECT COUNT(*) as n FROM call_attempts WHERE status = 'confirmed'");
      return total ? Math.round((confirmed2 / total) * 100) : 0;
    })(),
  });
});

// ── Hospitals (read-only for judges) ─────────────────────────────────────────

router.get('/hospitals', (_req, res) => {
  const db = getDB();
  res.json(db.prepare('SELECT id, name, address FROM hospitals').all());
});

export default router;
