import twilio from 'twilio';
import { v4 as uuidv4 } from 'uuid';
import { getDB } from '../db';
import { scoreDonor } from './matching';
import { broadcastToAll } from '../ws';
import type { BloodRequest, Donor } from '../types';

const BATCH_SIZE          = parseInt(process.env.BATCH_SIZE           ?? '2');
const HEADS_UP_DELAY_MS   = parseInt(process.env.HEADS_UP_DELAY_MS    ?? '4000');
const CALL_STAGGER_MS     = 1200;   // Twilio 1 CPS rule
const MAX_CALLS_PER_REQUEST = parseInt(process.env.MAX_CALLS_PER_REQUEST ?? '12');
const MAX_SEARCH_RADIUS_KM  = 40;
const ESCALATION_BATCHES    = 3;

function twilioClient() {
  return twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
}

// ── In-flight guard: prevent concurrent batch calls for the same request ──────

const dispatchInProgress = new Set<string>();
const dispatchPending    = new Set<string>();

export async function startDispatch(requestId: string): Promise<void> {
  const db = getDB();
  const request = db.prepare('SELECT * FROM requests WHERE id = ?').get(requestId) as BloodRequest | undefined;
  if (!request || request.status !== 'open') return;
  await callNextBatch(requestId);
}

export async function callNextBatch(requestId: string): Promise<void> {
  if (dispatchInProgress.has(requestId)) {
    dispatchPending.add(requestId);
    return;
  }
  dispatchInProgress.add(requestId);
  try {
    await _callNextBatch(requestId);
  } finally {
    dispatchInProgress.delete(requestId);
    if (dispatchPending.has(requestId)) {
      dispatchPending.delete(requestId);
      setImmediate(() => callNextBatch(requestId));
    }
  }
}

async function _callNextBatch(requestId: string): Promise<void> {
  const db = getDB();
  const request = db.prepare('SELECT * FROM requests WHERE id = ?').get(requestId) as BloodRequest | undefined;
  if (!request || request.status !== 'open') return;

  const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(request.hospital_id) as any;

  const confirmedCount = (db.prepare(
    "SELECT COUNT(*) as n FROM call_attempts WHERE request_id = ? AND status = 'confirmed'"
  ).get(requestId) as any).n as number;

  const target = request.units_needed + 1; // units_needed + 1 backup

  if (confirmedCount >= target) {
    await fillRequest(requestId);
    return;
  }

  // Hard cap on total outbound calls per request (D8)
  const totalCallsEver = (db.prepare(
    "SELECT COUNT(*) as n FROM call_attempts WHERE request_id = ?"
  ).get(requestId) as any).n as number;
  if (totalCallsEver >= MAX_CALLS_PER_REQUEST) {
    await escalate(requestId, 'max_calls_reached');
    return;
  }

  // Count active calls to stay within batch limit
  const activeCalls = (db.prepare(
    "SELECT COUNT(*) as n FROM call_attempts WHERE request_id = ? AND status IN ('ringing','talking')"
  ).get(requestId) as any).n as number;

  const slots = Math.max(0, BATCH_SIZE - activeCalls);
  if (slots === 0) return;

  const contactedIds: string[] = db.prepare(
    'SELECT donor_id FROM call_attempts WHERE request_id = ?'
  ).all(requestId).map((r: any) => r.donor_id);

  const recentlyCalledIds = new Set<string>(
    db.prepare(
      "SELECT DISTINCT donor_id FROM call_attempts WHERE started_at > datetime('now','-7 days')"
    ).all().map((r: any) => r.donor_id)
  );

  const allDonors = db.prepare(
    'SELECT * FROM donors WHERE opted_out = 0 AND consent = 1'
  ).all() as unknown as Donor[];

  const scored = allDonors
    .filter(d => !contactedIds.includes(d.id))
    .map(d => ({
      donor: d,
      score: scoreDonor(d, request, hospital.lat, hospital.lng, recentlyCalledIds.has(d.id)),
    }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    await escalate(requestId, 'no_eligible_donors');
    return;
  }

  // Time-based escalation for urgent requests
  const ageMinutes = (Date.now() - new Date(request.created_at).getTime()) / 60_000;
  if (request.urgency === 'now' && ageMinutes > 20 && confirmedCount < request.units_needed) {
    await escalate(requestId, 'timeout_urgent');
    return;
  }

  const toCall = scored.slice(0, slots);

  // S1: Send all heads-up SMSes in parallel first
  await Promise.allSettled(toCall.map(({ donor }) => sendHeadsUpSms(donor, request, hospital)));

  // Wait for SMS delivery before the phone rings
  await new Promise(r => setTimeout(r, HEADS_UP_DELAY_MS));

  // B4: Make calls 1.2 s apart to respect Twilio's 1 CPS rate limit
  for (let i = 0; i < toCall.length; i++) {
    if (i > 0) await new Promise(r => setTimeout(r, CALL_STAGGER_MS));
    await callDonor(toCall[i].donor, request, hospital);
  }
}

async function sendHeadsUpSms(donor: Donor, request: BloodRequest, hospital: any): Promise<void> {
  const body =
    `URGENT: ${hospital.name} needs ${request.blood_group} blood. ` +
    `BloodLine will call you shortly.`;
  try {
    await twilioClient().messages.create({
      to: donor.phone,
      from: process.env.TWILIO_PHONE_NUMBER!,
      body,
    });
  } catch (err) {
    console.error(`[SMS] heads-up to ${donor.phone} failed:`, err);
  }
}

async function callDonor(donor: Donor, request: BloodRequest, hospital: any): Promise<void> {
  const db = getDB();
  const attemptId = uuidv4();

  db.prepare(
    "INSERT INTO call_attempts (id, request_id, donor_id, status, role) VALUES (?, ?, ?, 'queued', 'needed')"
  ).run(attemptId, request.id, donor.id);

  broadcastToAll({ type: 'call_attempt_created', attemptId, donorId: donor.id, requestId: request.id });

  const donorTwimlUrl = `${process.env.BASE_URL}/voice/donor-twiml?attemptId=${attemptId}`;

  try {
    const call = await twilioClient().calls.create({
      to:   donor.phone,
      from: process.env.TWILIO_PHONE_NUMBER!,
      url:  donorTwimlUrl,
      timeLimit: 240,  // D8: 4-minute cap per outbound donor call
      machineDetection: 'Enable',
      asyncAmd: 'true',
      asyncAmdStatusCallback: `${process.env.BASE_URL}/voice/amd-status`,
      statusCallback:      `${process.env.BASE_URL}/voice/call-status`,
      statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
    });

    db.prepare(
      "UPDATE call_attempts SET twilio_call_sid = ?, status = 'ringing' WHERE id = ?"
    ).run(call.sid, attemptId);

    broadcastToAll({ type: 'call_attempt_updated', attemptId, status: 'ringing' });
  } catch (err) {
    console.error(`[Call] failed to ${donor.phone}:`, err);
    db.prepare("UPDATE call_attempts SET status = 'no_answer' WHERE id = ?").run(attemptId);
    setImmediate(() => callNextBatch(request.id));
  }
}

export async function fillRequest(requestId: string): Promise<void> {
  const db = getDB();
  db.prepare("UPDATE requests SET status = 'filled' WHERE id = ?").run(requestId);
  db.prepare(
    "UPDATE call_attempts SET status = 'cancelled' WHERE request_id = ? AND status = 'queued'"
  ).run(requestId);
  broadcastToAll({ type: 'request_updated', requestId, status: 'filled' });
  await callNurseBack(requestId);
}

export async function escalate(requestId: string, reason: string): Promise<void> {
  const db = getDB();
  db.prepare(
    "UPDATE requests SET status = 'escalated', escalation_reason = ? WHERE id = ? AND status = 'open'"
  ).run(reason, requestId);

  broadcastToAll({ type: 'request_updated', requestId, status: 'escalated', reason });

  const request = db.prepare('SELECT * FROM requests WHERE id = ?').get(requestId) as unknown as BloodRequest;
  const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(request.hospital_id) as any;

  const confirmed = (db.prepare(
    "SELECT COUNT(*) as n FROM call_attempts WHERE request_id = ? AND status = 'confirmed'"
  ).get(requestId) as any).n as number;

  const summary =
    `BloodLine escalation: ${request.blood_group} request (${request.units_needed} units, ${request.urgency}). ` +
    `${confirmed}/${request.units_needed} confirmed. Reason: ${reason}. Please follow up.`;

  try {
    await twilioClient().messages.create({
      to:   hospital.coordinator_phone,
      from: process.env.TWILIO_PHONE_NUMBER!,
      body: summary,
    });
  } catch (err) {
    console.error('[Escalation SMS] failed:', err);
  }

  try {
    await twilioClient().calls.create({
      to:   hospital.coordinator_phone,
      from: process.env.TWILIO_PHONE_NUMBER!,
      twiml: `<Response><Say>This is BloodLine. The ${request.blood_group} blood request could not be fully staffed. ${confirmed} of ${request.units_needed} donors confirmed. Please take over coordination.</Say></Response>`,
    });
  } catch (err) {
    console.error('[Escalation call] failed:', err);
  }
}

async function callNurseBack(requestId: string): Promise<void> {
  const db = getDB();
  const request = db.prepare('SELECT * FROM requests WHERE id = ?').get(requestId) as unknown as BloodRequest;
  const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(request.hospital_id) as any;
  const phones: string[] = JSON.parse(hospital.registered_phones);
  if (!phones.length) return;

  try {
    await twilioClient().calls.create({
      to:   phones[0],
      from: process.env.TWILIO_PHONE_NUMBER!,
      url:  `${process.env.BASE_URL}/voice/nurse-callback?requestId=${requestId}`,
    });
  } catch (err) {
    console.error('[Nurse callback] failed:', err);
  }
}
