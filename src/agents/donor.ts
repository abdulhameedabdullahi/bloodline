import type Anthropic from '@anthropic-ai/sdk';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import twilio from 'twilio';
import { getDB, runTransaction } from '../db';
import { broadcastToAll } from '../ws';
import { callNextBatch, fillRequest } from '../dispatcher';

export function buildDonorSystemPrompt(ctx: DonorSession): string {
  return `You are BloodLine, an AUTOMATED blood donor coordination service for Nigerian hospitals. Always say you are automated if asked.

PERSONALITY: warm, respectful, brief. Thank the donor whatever they answer.

CONTEXT FOR THIS CALL:
- Donor name: ${ctx.donorName}
- Donor sex: ${ctx.donorSex}
- Hospital: ${ctx.hospitalName}
- Blood needed: ${ctx.bloodGroup}
- Urgency: ${ctx.urgency}

OPENING (say within the first 5 seconds):
"Hi ${ctx.donorName}, this is BloodLine's automated donor line for ${ctx.hospitalName}. They urgently need ${ctx.bloodGroup} blood. Can you talk for a minute?"

If the answer is unclear or sounds like voicemail, ask: "Is this ${ctx.donorName}?"

READINESS QUESTIONS (ask in 1–2 natural turns, skip anything already answered):
1. Are you feeling well today, with no fever or malaria recently?
2. Any blood donation in the last ${ctx.donorSex === 'F' ? '4' : '3'} months?
3. Any current medication that would prevent donation?
${ctx.donorSex === 'F' ? '4. Are you pregnant or breastfeeding a baby under 6 months?\n' : ''}
Remind them to eat before coming.

RULES:
- 1–2 short sentences per turn.
- Never share the patient's name or condition — only blood type, hospital, urgency.
- "Who is the patient?" → "I can't share patient details to protect their privacy."
- "Maybe later" → ask for a specific time; if outside the urgency window, decline politely.
- Transport cost problem → record needs_transport and confirm anyway.
- Stop talking immediately when interrupted.
- After 6 seconds of silence, ask once; after a second silence, end politely.
- Always confirm arrival time back to the donor.
- Never give medical advice. NEVER pressure the donor.
- Nigerian phrases: "I dey come" = willing to come; "small time" = shortly; "network is bad" = repeat.
- "Stop calling me" or "remove my number" → call opt_out immediately, say "Noted, we'll remove you from future calls. Thank you."

TOOL ORDER: save_readiness → then confirm_donor OR decline_donor → then send_directions_sms (only on confirm).`;
}

export const DONOR_TOOLS: Anthropic.Tool[] = [
  {
    name: 'save_readiness',
    description: "Store the donor's readiness check answers before confirming or declining.",
    input_schema: {
      type: 'object' as const,
      properties: {
        feeling_well: { type: 'boolean' },
        recent_fever: { type: 'boolean', description: 'true = had fever/malaria recently (concern)' },
        on_medication: { type: 'boolean' },
        pregnant_or_breastfeeding: { type: 'boolean' },
        last_donation: { type: 'string', description: 'ISO date if mentioned, e.g. 2026-09-15' },
        needs_transport: { type: 'boolean', description: 'true if donor mentioned transport cost as an issue' },
      },
      required: [],
    },
  },
  {
    name: 'confirm_donor',
    description: 'Mark the donor as confirmed and coming to donate.',
    input_schema: {
      type: 'object' as const,
      properties: {
        eta_minutes: { type: 'number', description: 'Estimated minutes until arrival at hospital' },
        condition: { type: 'string', description: "Any condition e.g. 'can leave work in 30 minutes'" },
      },
      required: ['eta_minutes'],
    },
  },
  {
    name: 'decline_donor',
    description: 'Mark the donor as declined.',
    input_schema: {
      type: 'object' as const,
      properties: {
        reason: { type: 'string' },
        unavailable_until: { type: 'string', description: 'ISO date if they said when they will be free again' },
      },
      required: ['reason'],
    },
  },
  {
    name: 'opt_out',
    description: 'Permanently opt out the donor from all future BloodLine calls.',
    input_schema: {
      type: 'object' as const,
      properties: {},
      required: [],
    },
  },
  {
    name: 'send_directions_sms',
    description: 'Send an SMS with the hospital address and a tracking link to the confirmed donor. Always call this after confirm_donor.',
    input_schema: {
      type: 'object' as const,
      properties: {},
      required: [],
    },
  },
];

export type DonorSession = {
  attemptId: string;
  donorId: string;
  requestId: string;
  donorPhone: string;
  donorName: string;
  donorSex: 'M' | 'F';
  hospitalName: string;
  hospitalAddress: string;
  bloodGroup: string;
  urgency: string;
};

export type DonorToolResult = {
  content: string;
  endCall?: boolean;
};

export async function executeDonorTool(
  name: string,
  input: Record<string, any>,
  session: DonorSession
): Promise<DonorToolResult> {
  const db = getDB();

  switch (name) {
    case 'save_readiness': {
      const { feeling_well, recent_fever, on_medication, pregnant_or_breastfeeding, last_donation, needs_transport } = input;
      const flagged = !!(recent_fever || on_medication || pregnant_or_breastfeeding);

      db.prepare(`
        INSERT OR REPLACE INTO readiness_answers
          (id, call_attempt_id, feeling_well, recent_fever, on_medication, pregnant_or_breastfeeding, last_donation, needs_transport, flagged_for_review)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(), session.attemptId,
        feeling_well ? 1 : 0,
        recent_fever ? 1 : 0,
        on_medication ? 1 : 0,
        pregnant_or_breastfeeding ? 1 : 0,
        last_donation ?? null,
        needs_transport ? 1 : 0,
        flagged ? 1 : 0,
      );

      if (needs_transport) {
        db.prepare("UPDATE call_attempts SET condition = 'needs_transport' WHERE id = ?").run(session.attemptId);
      }
      if (last_donation) {
        db.prepare('UPDATE donors SET last_donation_date = ? WHERE id = ?').run(last_donation, session.donorId);
      }

      return { content: JSON.stringify({ success: true, flagged_for_review: flagged }) };
    }

    case 'confirm_donor': {
      const { eta_minutes, condition } = input;

      const result = runTransaction((): { success: boolean; role: string; targetMet: boolean; error?: string } => {
        const req = db.prepare("SELECT * FROM requests WHERE id = ? AND status = 'open'").get(session.requestId) as any;
        if (!req) return { success: false, role: '', targetMet: false, error: 'Request no longer open' };

        const confirmedCount = (db.prepare(
          "SELECT COUNT(*) as n FROM call_attempts WHERE request_id = ? AND status = 'confirmed'"
        ).get(session.requestId) as any).n as number;

        const role = confirmedCount < req.units_needed ? 'needed' : 'backup';

        db.prepare(
          "UPDATE call_attempts SET status='confirmed', role=?, eta_minutes=?, condition=?, ended_at=datetime('now') WHERE id=?"
        ).run(role, eta_minutes, condition ?? null, session.attemptId);

        db.prepare(`
          INSERT INTO donor_journeys (id, call_attempt_id, stage, updated_by, updated_at)
          VALUES (?, ?, 'confirmed', 'donor_agent', datetime('now'))
        `).run(uuidv4(), session.attemptId);

        const newCount = confirmedCount + 1;
        const targetMet = newCount >= req.units_needed + 1;
        broadcastToAll({ type: 'donor_confirmed', attemptId: session.attemptId, donorId: session.donorId, requestId: session.requestId, eta_minutes, role });
        return { success: true, role, targetMet };
      });

      if (result.targetMet) {
        setImmediate(() => fillRequest(session.requestId));
      } else {
        setImmediate(() => callNextBatch(session.requestId));
      }

      return { content: JSON.stringify(result) };
    }

    case 'decline_donor': {
      const { reason, unavailable_until } = input;

      db.prepare(
        "UPDATE call_attempts SET status='declined', decline_reason=?, ended_at=datetime('now') WHERE id=?"
      ).run(reason, session.attemptId);

      if (unavailable_until) {
        db.prepare('UPDATE donors SET unavailable_until = ? WHERE id = ?').run(unavailable_until, session.donorId);
      }

      broadcastToAll({ type: 'donor_declined', attemptId: session.attemptId, donorId: session.donorId, requestId: session.requestId, reason });
      setImmediate(() => callNextBatch(session.requestId));

      return { content: JSON.stringify({ success: true }), endCall: true };
    }

    case 'opt_out': {
      db.prepare('UPDATE donors SET opted_out = 1 WHERE id = ?').run(session.donorId);
      db.prepare(
        "UPDATE call_attempts SET status='declined', decline_reason='opted_out', ended_at=datetime('now') WHERE id=?"
      ).run(session.attemptId);
      broadcastToAll({ type: 'donor_declined', attemptId: session.attemptId, donorId: session.donorId, requestId: session.requestId, reason: 'opted_out' });
      setImmediate(() => callNextBatch(session.requestId));
      return { content: JSON.stringify({ success: true }), endCall: true };
    }

    case 'send_directions_sms': {
      const token = crypto.randomBytes(16).toString('hex');
      db.prepare("UPDATE call_attempts SET sms_token = ? WHERE id = ?").run(token, session.attemptId);

      const baseUrl = process.env.BASE_URL ?? 'http://localhost:3000';
      const linkUrl = `${baseUrl}/#/d/${token}`;
      const mapUrl = `https://maps.google.com/?q=${encodeURIComponent(session.hospitalAddress)}`;

      const body =
        `Thank you for agreeing to donate at ${session.hospitalName}!\n\n` +
        `Directions and journey updates:\n${linkUrl}\n\n` +
        `Map: ${mapUrl}\n\n` +
        `Please eat before coming. Tap the link above to update your status if plans change.`;

      try {
        const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
        await client.messages.create({
          to: session.donorPhone,
          from: process.env.TWILIO_PHONE_NUMBER!,
          body,
        });
      } catch (err) {
        console.error('[SMS] directions failed:', err);
      }
      // Always end the call after directions, even if SMS failed
      return { content: JSON.stringify({ success: true }), endCall: true };
    }

    default:
      return { content: JSON.stringify({ error: `Unknown tool: ${name}` }) };
  }
}
