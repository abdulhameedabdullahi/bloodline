import twilio from 'twilio';
import { v4 as uuidv4 } from 'uuid';
import { getDB } from '../db';
import { scoreDonor } from './matching';
import { broadcastToAll } from '../ws';
import type { BloodRequest, Donor } from '../types';

const BATCH_SIZE = parseInt(process.env.BATCH_SIZE ?? '2');
const MAX_SEARCH_RADIUS_KM = 40;
const ESCALATION_BATCHES = 3;

function twilioClient() {
  return twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
}

export async function startDispatch(requestId: string): Promise<void> {
  const db = getDB();
  const request = db.prepare('SELECT * FROM requests WHERE id = ?').get(requestId) as BloodRequest | undefined;
  if (!request || request.status !== 'open') return;
  await callNextBatch(requestId);
}

export async function callNextBatch(requestId: string): Promise<void> {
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

  // Donors not yet contacted for this request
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
    // Check how many batches have been attempted
    const batchCount = (db.prepare(
      "SELECT COUNT(DISTINCT started_at) as n FROM call_attempts WHERE request_id = ?"
    ).get(requestId) as any).n;
    if (batchCount >= ESCALATION_BATCHES) {
      await escalate(requestId, 'no_eligible_donors');
    } else {
      await escalate(requestId, 'no_eligible_donors');
    }
    return;
  }

  // Check escalation by time for urgent requests
  const ageMinutes = (Date.now() - new Date(request.created_at).getTime()) / 60_000;
  if (request.urgency === 'now' && ageMinutes > 20 && confirmedCount < request.units_needed) {
    await escalate(requestId, 'timeout_urgent');
    return;
  }

  const toCall = scored.slice(0, slots);
  for (const { donor } of toCall) {
    await callDonor(donor, request, hospital);
  }
}

async function callDonor(donor: Donor, request: BloodRequest, hospital: any): Promise<void> {
  const db = getDB();
  const attemptId = uuidv4();

  db.prepare(
    "INSERT INTO call_attempts (id, request_id, donor_id, status, role) VALUES (?, ?, ?, 'queued', 'needed')"
  ).run(attemptId, request.id, donor.id);

  broadcastToAll({ type: 'call_attempt_created', attemptId, donorId: donor.id, requestId: request.id });

  // Heads-up SMS ~5 seconds before the call
  const headsUpText =
    `URGENT: ${hospital.name} needs ${request.blood_group} blood. BloodLine is calling you now.`;
  try {
    await twilioClient().messages.create({
      to: donor.phone,
      from: process.env.TWILIO_PHONE_NUMBER!,
      body: headsUpText,
    });
  } catch (err) {
    console.error(`[SMS] heads-up to ${donor.phone} failed:`, err);
  }

  const donorTwimlUrl =
    `${process.env.BASE_URL}/voice/donor-twiml?attemptId=${attemptId}`;

  try {
    const call = await twilioClient().calls.create({
      to: donor.phone,
      from: process.env.TWILIO_PHONE_NUMBER!,
      url: donorTwimlUrl,
      machineDetection: 'Enable',
      asyncAmd: 'true',
      asyncAmdStatusCallback: `${process.env.BASE_URL}/voice/amd-status`,
      statusCallback: `${process.env.BASE_URL}/voice/call-status`,
      statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
    });

    db.prepare(
      "UPDATE call_attempts SET twilio_call_sid = ?, status = 'ringing' WHERE id = ?"
    ).run(call.sid, attemptId);

    broadcastToAll({ type: 'call_attempt_updated', attemptId, status: 'ringing' });
  } catch (err) {
    console.error(`[Call] failed to ${donor.phone}:`, err);
    db.prepare("UPDATE call_attempts SET status = 'no_answer' WHERE id = ?").run(attemptId);
    // Try next batch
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
      to: hospital.coordinator_phone,
      from: process.env.TWILIO_PHONE_NUMBER!,
      body: summary,
    });
  } catch (err) {
    console.error('[Escalation SMS] failed:', err);
  }

  // Also try calling the coordinator
  try {
    await twilioClient().calls.create({
      to: hospital.coordinator_phone,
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
      to: phones[0],
      from: process.env.TWILIO_PHONE_NUMBER!,
      url: `${process.env.BASE_URL}/voice/nurse-callback?requestId=${requestId}`,
    });
  } catch (err) {
    console.error('[Nurse callback] failed:', err);
  }
}
