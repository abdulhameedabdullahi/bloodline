/**
 * ConversationRelay WebSocket handler.
 *
 * Twilio sends: { type: "setup" | "prompt" | "interrupt" | "dtmf" | "info" }
 * Server sends: { type: "text", token: string, last: boolean } to stream TTS
 *               { type: "end" } to hang up
 */
import { WebSocket } from 'ws';
import Anthropic from '@anthropic-ai/sdk';
import { getDB } from '../db';
import {
  HOSPITAL_SYSTEM_PROMPT, HOSPITAL_TOOLS, executeHospitalTool,
  type HospitalSession,
} from './hospital';
import {
  buildDonorSystemPrompt, DONOR_TOOLS, executeDonorTool,
  type DonorSession,
} from './donor';
import { startDispatch } from '../dispatcher';

const anthropic = new Anthropic();

function sendToken(ws: WebSocket, token: string, last: boolean): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'text', token, last }));
  }
}

function endCall(ws: WebSocket): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'end' }));
  }
}

// ── Hospital relay ────────────────────────────────────────────────────────────

export function handleHospitalRelay(ws: WebSocket): void {
  const messages: Anthropic.MessageParam[] = [];
  const session: HospitalSession = { callerPhone: '' };
  let dtmfBuffer = '';

  ws.on('message', async (raw: Buffer) => {
    let msg: any;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === 'setup') {
      session.callerPhone = msg.from ?? '';
      // Try to identify hospital by phone number
      const db = getDB();
      const hospitals = db.prepare('SELECT * FROM hospitals').all() as any[];
      const hospital = hospitals.find(h => {
        const phones: string[] = JSON.parse(h.registered_phones);
        return phones.includes(session.callerPhone);
      });

      const contextMsg = hospital
        ? `[Call started. Caller is from ${hospital.name}. Phone: ${session.callerPhone}. Ask for 4-digit PIN to verify.]`
        : `[Call started. Phone ${session.callerPhone} is NOT registered. Tell the caller this number is not registered and end the call.]`;

      session.hospitalId = hospital?.id;
      session.hospitalName = hospital?.name;

      messages.push({ role: 'user', content: contextMsg });
      await runHospitalTurn(ws, messages, session);
      return;
    }

    if (msg.type === 'dtmf') {
      dtmfBuffer += (msg.dtmfDigit ?? '');
      if (dtmfBuffer.length >= 4) {
        messages.push({ role: 'user', content: `[PIN entered via keypad: ${dtmfBuffer.slice(0, 4)}]` });
        dtmfBuffer = '';
        await runHospitalTurn(ws, messages, session);
      }
      return;
    }

    if (msg.type === 'prompt' && msg.voicePrompt?.trim()) {
      messages.push({ role: 'user', content: msg.voicePrompt });
      await runHospitalTurn(ws, messages, session);
    }
  });
}

async function runHospitalTurn(
  ws: WebSocket,
  messages: Anthropic.MessageParam[],
  session: HospitalSession,
): Promise<void> {
  try {
    const response = await callClaude(HOSPITAL_SYSTEM_PROMPT, messages, HOSPITAL_TOOLS);
    messages.push({ role: 'assistant', content: response.content });

    // Handle tool calls
    if (response.stop_reason === 'tool_use') {
      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const block of response.content) {
        if (block.type !== 'tool_use') continue;
        const result = executeHospitalTool(block.name, block.input as Record<string, any>, session);
        toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: result.content });

        if (result.startDispatch) {
          setImmediate(() => startDispatch(result.startDispatch!));
        }
      }

      messages.push({ role: 'user', content: toolResults });
      // Recurse to get the spoken response after tool execution
      await runHospitalTurn(ws, messages, session);
      return;
    }

    // Stream text response
    const text = extractText(response.content);
    if (text) sendToken(ws, text, true);
  } catch (err) {
    console.error('[HospitalRelay] error:', err);
    sendToken(ws, 'Sorry, there was a technical issue. Please call back.', true);
  }
}

// ── Donor relay ───────────────────────────────────────────────────────────────

export function handleDonorRelay(ws: WebSocket): void {
  const messages: Anthropic.MessageParam[] = [];
  let session: DonorSession | null = null;

  ws.on('message', async (raw: Buffer) => {
    let msg: any;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === 'setup') {
      const callSid: string = msg.callSid ?? '';

      // Wait briefly for AMD to settle before greeting
      await new Promise(r => setTimeout(r, 1500));

      const db = getDB();
      const row = db.prepare(`
        SELECT ca.id, ca.donor_id, ca.request_id, ca.status,
               d.first_name, d.phone, d.sex,
               r.blood_group, r.urgency,
               h.name as hospital_name, h.address as hospital_address
        FROM call_attempts ca
        JOIN donors d ON ca.donor_id = d.id
        JOIN requests r ON ca.request_id = r.id
        JOIN hospitals h ON r.hospital_id = h.id
        WHERE ca.twilio_call_sid = ?
      `).get(callSid) as any;

      if (!row || row.status === 'voicemail') {
        endCall(ws);
        return;
      }

      session = {
        attemptId: row.id,
        donorId: row.donor_id,
        requestId: row.request_id,
        donorPhone: row.phone,
        donorName: row.first_name,
        donorSex: row.sex,
        hospitalName: row.hospital_name,
        hospitalAddress: row.hospital_address,
        bloodGroup: row.blood_group,
        urgency: row.urgency,
      };

      db.prepare("UPDATE call_attempts SET status = 'talking' WHERE id = ?").run(session.attemptId);

      messages.push({ role: 'user', content: '[Call connected. Start with your opening line.]' });
      await runDonorTurn(ws, messages, session);
      return;
    }

    if (!session) return;

    if (msg.type === 'prompt' && msg.voicePrompt?.trim()) {
      messages.push({ role: 'user', content: msg.voicePrompt });
      await runDonorTurn(ws, messages, session);
    }
  });

  ws.on('close', () => {
    if (!session) return;
    const db = getDB();
    const attempt = db.prepare('SELECT status FROM call_attempts WHERE id = ?').get(session.attemptId) as any;
    if (attempt && !['confirmed', 'declined', 'voicemail'].includes(attempt.status)) {
      db.prepare("UPDATE call_attempts SET status='no_answer', ended_at=datetime('now') WHERE id=?")
        .run(session.attemptId);
      setImmediate(() => { if (session) callNextBatchSafe(session.requestId); });
    }
  });
}

function callNextBatchSafe(requestId: string) {
  import('../dispatcher').then(m => m.callNextBatch(requestId)).catch(console.error);
}

async function runDonorTurn(
  ws: WebSocket,
  messages: Anthropic.MessageParam[],
  session: DonorSession,
): Promise<void> {
  try {
    const systemPrompt = buildDonorSystemPrompt(session);
    const response = await callClaude(systemPrompt, messages, DONOR_TOOLS);
    messages.push({ role: 'assistant', content: response.content });

    if (response.stop_reason === 'tool_use') {
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      let shouldEnd = false;

      for (const block of response.content) {
        if (block.type !== 'tool_use') continue;
        const result = await executeDonorTool(block.name, block.input as Record<string, any>, session);
        toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: result.content });
        if (result.endCall) shouldEnd = true;
      }

      messages.push({ role: 'user', content: toolResults });

      if (shouldEnd) {
        // Get a final spoken response then end
        const finalResp = await callClaude(buildDonorSystemPrompt(session), messages, DONOR_TOOLS);
        const text = extractText(finalResp.content);
        if (text) sendToken(ws, text, true);
        setTimeout(() => endCall(ws), 3000);
        return;
      }

      await runDonorTurn(ws, messages, session);
      return;
    }

    const text = extractText(response.content);
    if (text) sendToken(ws, text, true);
  } catch (err) {
    console.error('[DonorRelay] error:', err);
    sendToken(ws, 'Thank you for your time. We will be in touch. Goodbye.', true);
  }
}

// ── Shared helpers ────────────────────────────────────────────────────────────

async function callClaude(
  system: string,
  messages: Anthropic.MessageParam[],
  tools: Anthropic.Tool[],
): Promise<Anthropic.Message> {
  return anthropic.messages.create({
    model: process.env.ANTHROPIC_MODEL ?? 'claude-haiku-4-5-20251001',
    max_tokens: 512,
    system,
    messages,
    tools,
  });
}

function extractText(content: Anthropic.ContentBlock[]): string {
  return content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map(b => b.text)
    .join(' ')
    .trim();
}
