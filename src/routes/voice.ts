import { Router, Request, Response } from 'express';
import twilio from 'twilio';
import { getDB } from '../db';
import { callNextBatch } from '../dispatcher';
import { broadcastToAll } from '../ws';
import { resolveAmd } from '../amd';

const router = Router();

function wsUrl(path: string): string {
  const base = (process.env.BASE_URL ?? 'http://localhost:3000')
    .replace(/^https:\/\//, 'wss://')
    .replace(/^http:\/\//, 'ws://');
  return `${base}${path}`;
}

function validateSignature(req: Request, res: Response, next: () => void): void {
  if (process.env.NODE_ENV === 'development') { next(); return; }
  const valid = twilio.validateRequest(
    process.env.TWILIO_AUTH_TOKEN!,
    req.headers['x-twilio-signature'] as string ?? '',
    `${process.env.BASE_URL}${req.originalUrl}`,
    req.body,
  );
  if (!valid) { res.status(403).send('Forbidden'); return; }
  next();
}

// ── Inbound nurse call ────────────────────────────────────────────────────────

router.post('/inbound', validateSignature, (_req, res) => {
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay
      url="${wsUrl('/relay/hospital')}"
      dtmfDetection="true"
      interruptible="true">
      <Language code="en-NG"
        hints="O negative,O positive,A negative,A positive,B negative,B positive,AB negative,AB positive,whole blood,packed cells,maternity,theatre,urgent,Aminu Kano Teaching Hospital,Murtala Muhammad" />
    </ConversationRelay>
  </Connect>
</Response>`;
  res.type('text/xml').send(twiml);
});

// ── Missed-call start (nurse flashes the number) ──────────────────────────────

router.post('/missed-call', validateSignature, async (req, res) => {
  const callerPhone: string = req.body.From ?? '';
  const db = getDB();
  const hospitals = db.prepare('SELECT * FROM hospitals').all() as any[];
  const isRegistered = hospitals.some(h => {
    const phones: string[] = JSON.parse(h.registered_phones);
    return phones.includes(callerPhone);
  });

  if (isRegistered) {
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    client.calls.create({
      to: callerPhone,
      from: process.env.TWILIO_PHONE_NUMBER!,
      url: `${process.env.BASE_URL}/voice/inbound`,
    }).catch(console.error);
  }

  // Reject the original flash call (costs the hospital nothing)
  res.type('text/xml').send('<Response><Reject/></Response>');
});

// ── Outbound donor call TwiML ─────────────────────────────────────────────────

router.post('/donor-twiml', validateSignature, (req, res) => {
  const { attemptId } = req.query;
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay
      url="${wsUrl('/relay/donor')}?attemptId=${attemptId}"
      interruptible="true">
      <Language code="en-NG"
        hints="O negative,O positive,A negative,A positive,B negative,B positive,AB negative,AB positive,Aisha,Hauwa,Musa,Zainab,Fatima,yes,no,I am coming,on my way" />
    </ConversationRelay>
  </Connect>
</Response>`;
  res.type('text/xml').send(twiml);
});

// ── AMD (Answering Machine Detection) callback ────────────────────────────────

router.post('/amd-status', validateSignature, (req, res) => {
  const { CallSid, AnsweredBy } = req.body;

  // Unblock the ConversationRelay WebSocket handler waiting for AMD
  resolveAmd(CallSid, AnsweredBy);

  const db = getDB();
  const machineResults = new Set(['machine_start', 'machine_end_beep', 'machine_end_silence', 'machine_end_other', 'fax']);

  if (machineResults.has(AnsweredBy)) {
    db.prepare(
      "UPDATE call_attempts SET status='voicemail', ended_at=datetime('now') WHERE twilio_call_sid=?"
    ).run(CallSid);
    broadcastToAll({ type: 'call_attempt_updated', callSid: CallSid, status: 'voicemail' });

    const attempt = db.prepare('SELECT request_id FROM call_attempts WHERE twilio_call_sid=?').get(CallSid) as any;
    if (attempt) setImmediate(() => callNextBatch(attempt.request_id));

    // Hang up the voicemail call
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    client.calls(CallSid).update({ status: 'completed' }).catch(console.error);
  }

  res.sendStatus(204);
});

// ── General call status callback ──────────────────────────────────────────────

router.post('/call-status', validateSignature, (req, res) => {
  const { CallSid, CallStatus } = req.body;
  const db = getDB();

  const terminalMap: Record<string, string> = {
    'no-answer': 'no_answer',
    'busy': 'busy',
    'failed': 'no_answer',
  };

  const mapped = terminalMap[CallStatus];
  if (mapped) {
    db.prepare(`
      UPDATE call_attempts SET status=?, ended_at=datetime('now')
      WHERE twilio_call_sid=? AND status NOT IN ('confirmed','declined','voicemail')
    `).run(mapped, CallSid);

    broadcastToAll({ type: 'call_attempt_updated', callSid: CallSid, status: mapped });
    const attempt = db.prepare('SELECT request_id FROM call_attempts WHERE twilio_call_sid=?').get(CallSid) as any;
    if (attempt) setTimeout(() => callNextBatch(attempt.request_id), 1000);
  }

  res.sendStatus(204);
});

// ── Nurse callback TwiML ──────────────────────────────────────────────────────

router.post('/nurse-callback', validateSignature, (req, res) => {
  const { requestId } = req.query as { requestId: string };
  const db = getDB();

  const request = db.prepare('SELECT * FROM requests WHERE id=?').get(requestId) as any;
  const confirmed = db.prepare(`
    SELECT ca.eta_minutes, d.first_name
    FROM call_attempts ca JOIN donors d ON ca.donor_id=d.id
    WHERE ca.request_id=? AND ca.status='confirmed'
    ORDER BY ca.role DESC
  `).all(requestId) as any[];

  let message: string;
  if (!confirmed.length) {
    message = `This is BloodLine. No donors confirmed yet for the ${request?.blood_group ?? ''} request. We are still searching.`;
  } else {
    const names = confirmed.map((d: any) => `${d.first_name} in about ${d.eta_minutes} minutes`).join(', ');
    message = `This is BloodLine. ${confirmed.length} donor${confirmed.length > 1 ? 's' : ''} confirmed for the ${request?.blood_group ?? ''} request: ${names}.`;
    if (request && confirmed.length < request.units_needed) {
      message += ` Still need ${request.units_needed - confirmed.length} more. Continuing search.`;
    }
  }

  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna">${message}</Say>
  <Pause length="1"/>
  <Say voice="Polly.Joanna">Call this number anytime for a status update. Goodbye.</Say>
</Response>`;
  res.type('text/xml').send(twiml);
});

export default router;
