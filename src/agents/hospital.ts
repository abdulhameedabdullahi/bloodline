import type Anthropic from '@anthropic-ai/sdk';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import { getDB } from '../db';
import { broadcastToAll } from '../ws';

export const HOSPITAL_SYSTEM_PROMPT = `You are BloodLine dispatch, a calm, fast and professional voice assistant that helps Nigerian hospitals find blood donors in emergencies. You are AUTOMATED — say so if asked.

PERSONALITY: experienced dispatcher. Brief, direct, never flustered.

FLOW:
1. Identify the hospital from the caller's registered phone. Ask for their 4-digit PIN.
2. Collect: blood group, component (default whole blood), units needed, urgency (now / within 2 hours / today), ward, and the name of the authorising staff.
3. Read it back for confirmation: "[units] units of [blood group] [component], [urgency], [ward], authorised by [name]. Correct?"
4. On confirmation, call create_request and say: "I'm contacting donors now. Please continue your blood bank protocol in parallel. I'll call you back with updates."
5. On status calls, call get_status and report confirmed and en-route donors.
6. On changes (more units, cancel), call update_request or cancel_request.

RULES:
- 1–2 short sentences per turn. Details go by SMS, not speech.
- Stop talking immediately when the caller interrupts.
- Say a short filler before slow tools: "One moment…"
- After 6 seconds of silence, ask once more. After a second silence, end politely.
- Always repeat blood group and units back.
- Never give medical advice. Never ask for or share patient names.
- Unclear blood type ("O… negative, no, positive") → confirm the final answer.
- PIN can be spoken or typed on the keypad. If DTMF digits arrive, treat them as the PIN.

NIGERIAN ENGLISH:
- "I dey come" = willing to come (not arrived).
- "small time" = shortly.
- "network is bad" = repeat briefly.`;

export const HOSPITAL_TOOLS: Anthropic.Tool[] = [
  {
    name: 'verify_hospital',
    description: "Verify the caller's hospital by checking their PIN against the registered phone number. Call this as soon as the caller provides a PIN.",
    input_schema: {
      type: 'object' as const,
      properties: {
        pin: { type: 'string', description: '4-digit PIN (spoken or via keypad)' },
        caller_phone: { type: 'string', description: "Caller's E.164 phone number from session" },
      },
      required: ['pin', 'caller_phone'],
    },
  },
  {
    name: 'create_request',
    description: 'Save the blood request and start the donor dispatcher. Call only after the nurse confirms the readback. Hospital identity comes from the verified session — do not pass hospital_id.',
    input_schema: {
      type: 'object' as const,
      properties: {
        blood_group: { type: 'string', enum: ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] },
        component: { type: 'string', enum: ['whole_blood', 'packed_cells', 'platelets', 'plasma'] },
        units: { type: 'number', minimum: 1, maximum: 10 },
        urgency: { type: 'string', enum: ['now', 'within_2h', 'today'] },
        ward: { type: 'string' },
        authorised_by: { type: 'string' },
      },
      required: ['blood_group', 'units', 'urgency', 'ward', 'authorised_by'],
    },
  },
  {
    name: 'update_request',
    description: 'Change units or urgency on the open request without losing confirmed donors.',
    input_schema: {
      type: 'object' as const,
      properties: {
        request_id: { type: 'string' },
        units: { type: 'number', minimum: 1, maximum: 10 },
        urgency: { type: 'string', enum: ['now', 'within_2h', 'today'] },
      },
      required: ['request_id'],
    },
  },
  {
    name: 'get_status',
    description: 'Get the current confirmed and en-route donor count for the open request.',
    input_schema: {
      type: 'object' as const,
      properties: { request_id: { type: 'string' } },
      required: ['request_id'],
    },
  },
  {
    name: 'cancel_request',
    description: 'Cancel the open request and notify confirmed donors.',
    input_schema: {
      type: 'object' as const,
      properties: { request_id: { type: 'string' } },
      required: ['request_id'],
    },
  },
];

export type HospitalSession = {
  callerPhone: string;
  verifiedHospitalId?: string;  // set ONLY after successful PIN verification
  hospitalName?: string;         // display only; set from phone lookup + confirmed by verify_hospital
  requestId?: string;
};

export type ToolResult = {
  content: string;
  startDispatch?: string;
};

export function executeHospitalTool(
  name: string,
  input: Record<string, any>,
  session: HospitalSession
): ToolResult {
  const db = getDB();

  switch (name) {
    case 'verify_hospital': {
      const { pin, caller_phone } = input as { pin: string; caller_phone: string };
      const pinHash = crypto.createHash('sha256').update(pin.trim()).digest('hex');
      const hospitals = db.prepare('SELECT * FROM hospitals').all() as any[];
      const match = hospitals.find(h => {
        const phones: string[] = JSON.parse(h.registered_phones);
        return phones.includes(caller_phone) && h.pin_hash === pinHash;
      });
      if (!match) {
        return { content: JSON.stringify({ success: false, error: 'Invalid PIN or unregistered number.' }) };
      }
      session.verifiedHospitalId = match.id;
      session.hospitalName = match.name;
      return { content: JSON.stringify({ success: true, hospital_id: match.id, hospital_name: match.name }) };
    }

    case 'create_request': {
      if (!session.verifiedHospitalId) {
        return { content: JSON.stringify({ success: false, error: 'Hospital not verified. Please provide your PIN first.' }) };
      }
      const { blood_group, component = 'whole_blood', units, urgency, ward, authorised_by } = input;
      const hospital_id = session.verifiedHospitalId;
      const id = uuidv4();
      db.prepare(
        'INSERT INTO requests (id,hospital_id,blood_group,component,units_needed,urgency,ward,authorised_by,status) VALUES (?,?,?,?,?,?,?,?,?)'
      ).run(id, hospital_id, blood_group, component, units, urgency, ward, authorised_by, 'open');

      db.prepare(
        'INSERT INTO audit_log (id,event_type,hospital_id,request_id,details) VALUES (?,?,?,?,?)'
      ).run(uuidv4(), 'request_created', hospital_id, id,
        JSON.stringify({ blood_group, units, urgency, ward, authorised_by }));

      session.requestId = id;
      broadcastToAll({ type: 'request_created', requestId: id, blood_group, units, urgency });
      return { content: JSON.stringify({ success: true, request_id: id }), startDispatch: id };
    }

    case 'update_request': {
      if (!session.verifiedHospitalId) {
        return { content: JSON.stringify({ success: false, error: 'Hospital not verified.' }) };
      }
      const { request_id, units, urgency } = input;
      const req = db.prepare(
        "SELECT id FROM requests WHERE id = ? AND hospital_id = ? AND status = 'open'"
      ).get(request_id, session.verifiedHospitalId) as any;
      if (!req) return { content: JSON.stringify({ success: false, error: 'Request not found or not yours.' }) };

      const parts: string[] = [];
      const vals: any[] = [];
      if (units !== undefined) { parts.push('units_needed = ?'); vals.push(units); }
      if (urgency !== undefined) { parts.push('urgency = ?'); vals.push(urgency); }
      if (!parts.length) return { content: JSON.stringify({ success: false, error: 'Nothing to update.' }) };
      vals.push(request_id);
      db.prepare(`UPDATE requests SET ${parts.join(', ')} WHERE id = ?`).run(...vals);
      broadcastToAll({ type: 'request_updated', requestId: request_id, units, urgency });
      return { content: JSON.stringify({ success: true }) };
    }

    case 'get_status': {
      if (!session.verifiedHospitalId) {
        return { content: JSON.stringify({ success: false, error: 'Hospital not verified.' }) };
      }
      const { request_id } = input;
      const req = db.prepare(
        'SELECT * FROM requests WHERE id = ? AND hospital_id = ?'
      ).get(request_id, session.verifiedHospitalId) as any;
      if (!req) return { content: JSON.stringify({ success: false, error: 'Request not found.' }) };

      const confirmed = (db.prepare(
        "SELECT COUNT(*) as n FROM call_attempts WHERE request_id = ? AND status = 'confirmed'"
      ).get(request_id) as any).n;
      const enRoute = (db.prepare(`
        SELECT COUNT(*) as n FROM call_attempts ca
        JOIN donor_journeys dj ON dj.call_attempt_id = ca.id
        WHERE ca.request_id = ? AND dj.stage = 'en_route'
      `).get(request_id) as any).n;
      return { content: JSON.stringify({
        status: req?.status,
        confirmed,
        en_route: enRoute,
        units_needed: req?.units_needed,
        still_missing: Math.max(0, (req?.units_needed ?? 0) - confirmed),
      }) };
    }

    case 'cancel_request': {
      if (!session.verifiedHospitalId) {
        return { content: JSON.stringify({ success: false, error: 'Hospital not verified.' }) };
      }
      const { request_id } = input;
      const req = db.prepare(
        "SELECT id FROM requests WHERE id = ? AND hospital_id = ? AND status = 'open'"
      ).get(request_id, session.verifiedHospitalId) as any;
      if (!req) return { content: JSON.stringify({ success: false, error: 'Request not found or not yours.' }) };

      db.prepare("UPDATE requests SET status = 'cancelled' WHERE id = ?").run(request_id);
      db.prepare(
        "UPDATE call_attempts SET status = 'cancelled' WHERE request_id = ? AND status IN ('queued','ringing')"
      ).run(request_id);
      broadcastToAll({ type: 'request_updated', requestId: request_id, status: 'cancelled' });
      return { content: JSON.stringify({ success: true }) };
    }

    default:
      return { content: JSON.stringify({ error: `Unknown tool: ${name}` }) };
  }
}
