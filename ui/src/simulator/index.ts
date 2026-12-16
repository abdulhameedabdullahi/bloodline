import type {
  DonorAttempt, DonorStatus,
  ActivityEvent, ActivityKind,
  DispatchFeedState, Request, Stats,
} from '../types';

// ── Donor seed data ───────────────────────────────────────────────────────────

type DonorSeed = Omit<DonorAttempt, 'status' | 'updatedAt' | 'talkStartedAt' | 'etaMinutes' | 'condition' | 'declineReason' | 'needsTransport'>;

const REQ_ID = 'demo-req-1';

const DONORS: DonorSeed[] = [
  { id: 'aisha',    requestId: REQ_ID, donorFirstName: 'Aisha',    bloodGroup: 'O-', groupVerified: true,  distanceKm: 4.2,  bearingDeg: 42,  role: 'needed' },
  { id: 'musa',     requestId: REQ_ID, donorFirstName: 'Musa',     bloodGroup: 'O-', groupVerified: false, distanceKm: 6.1,  bearingDeg: 268, role: 'needed' },
  { id: 'chiamaka', requestId: REQ_ID, donorFirstName: 'Chiamaka', bloodGroup: 'O-', groupVerified: true,  distanceKm: 3.8,  bearingDeg: 318, role: 'needed' },
  { id: 'ibrahim',  requestId: REQ_ID, donorFirstName: 'Ibrahim',  bloodGroup: 'O-', groupVerified: false, distanceKm: 7.5,  bearingDeg: 132, role: 'needed' },
  { id: 'fatima',   requestId: REQ_ID, donorFirstName: 'Fatima',   bloodGroup: 'O-', groupVerified: true,  distanceKm: 9.0,  bearingDeg: 14,  role: 'backup' },
  { id: 'halima',   requestId: REQ_ID, donorFirstName: 'Halima',   bloodGroup: 'O-', groupVerified: true,  distanceKm: 11.3, bearingDeg: 192, role: 'needed' },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

let _evtCounter = 0;
function evt(kind: ActivityKind, text: string): ActivityEvent {
  return { id: `evt-${++_evtCounter}`, requestId: REQ_ID, at: new Date(), kind, text };
}

function updateDonor(state: SimState, id: string, patch: Partial<DonorAttempt>): SimState {
  return {
    ...state,
    attempts: state.attempts.map(a =>
      a.id === id ? { ...a, ...patch, updatedAt: new Date() } : a,
    ),
  };
}

function pushEvent(state: SimState, ...events: ActivityEvent[]): SimState {
  return { ...state, activity: [...events.reverse(), ...state.activity] };
}

function computeStats(attempts: DonorAttempt[]): Stats {
  const active    = attempts.filter(a => a.status !== 'queued');
  const answered  = attempts.filter(a => ['confirmed','confirmed_conditional','declined','talking'].includes(a.status));
  const confirmed = attempts.filter(a => ['confirmed','confirmed_conditional','en_route','arrived','donated'].includes(a.status));
  const backup    = confirmed.filter(a => a.role === 'backup');
  return {
    callsMade:   active.length,
    answered:    answered.length,
    confirmed:   confirmed.length,
    backupNeeded: backup.length,
    avgReplyMs:  active.length ? 4800 + active.length * 200 : 0,
  };
}

// ── State type ────────────────────────────────────────────────────────────────

type SimState = Omit<DispatchFeedState, 'isLoading'>;

function makeInitialState(): SimState {
  const now = new Date();
  const request: Request = {
    id: REQ_ID,
    hospitalName: 'Aminu Kano Teaching Hospital',
    ward: 'Maternity Theatre',
    bloodGroup: 'O-',
    component: 'whole_blood',
    unitsNeeded: 2,
    backupNeeded: 1,
    urgency: 'now',
    authorisedBy: 'Nurse Zainab',
    status: 'open',
    createdAt: now,
  };
  const attempts: DonorAttempt[] = DONORS.map(d => ({
    ...d,
    status: 'queued' as DonorStatus,
    updatedAt: now,
  }));
  return {
    request,
    attempts,
    activity: [],
    stats: { callsMade: 0, answered: 0, confirmed: 0, backupNeeded: 0, avgReplyMs: 0 },
  };
}

// ── Script ────────────────────────────────────────────────────────────────────

type StepFn = (s: SimState) => SimState;
type Step   = [number, StepFn]; // [seconds_from_start, fn]

function makeScript(): Step[] {
  const setStatus = (id: string, status: DonorStatus, extra?: Partial<DonorAttempt>) =>
    (s: SimState) => {
      const ns = updateDonor(s, id, { status, ...extra });
      return { ...ns, stats: computeStats(ns.attempts) };
    };

  return [
    // Batch 1: calling
    [3, s => {
      let ns = s;
      ns = updateDonor(ns, 'aisha',    { status: 'calling' });
      ns = updateDonor(ns, 'musa',     { status: 'calling' });
      ns = updateDonor(ns, 'chiamaka', { status: 'calling' });
      ns = pushEvent(ns,
        evt('call_started', 'Calling Aisha (O−, 4.2 km)'),
        evt('call_started', 'Calling Musa (O−, 6.1 km)'),
        evt('call_started', 'Calling Chiamaka (O−, 3.8 km)'),
      );
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Aisha: talking
    [8, setStatus('aisha', 'talking', { talkStartedAt: new Date() })],

    // Aisha: confirmed
    [13, s => {
      let ns = s;
      ns = updateDonor(ns, 'aisha', { status: 'confirmed', etaMinutes: 20, talkStartedAt: undefined });
      ns = pushEvent(ns,
        evt('utterance',     '"Aisha: Yes, I can come now."'),
        evt('status_change', 'Aisha confirmed · ETA 20 min'),
        evt('sms_sent',      'SMS sent to Aisha: directions to AKTH'),
      );
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Musa: declined
    [17, s => {
      let ns = s;
      ns = updateDonor(ns, 'musa', { status: 'declined', declineReason: 'Travelling until Friday' });
      ns = pushEvent(ns,
        evt('utterance',     '"Musa: I am travelling until Friday."'),
        evt('status_change', 'Musa declined · Travelling until Friday'),
      );
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Chiamaka: no answer
    [21, s => {
      let ns = updateDonor(s, 'chiamaka', { status: 'no_answer' });
      ns = pushEvent(ns, evt('status_change', 'Chiamaka: no answer'));
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Ibrahim: calling
    [24, s => {
      let ns = updateDonor(s, 'ibrahim', { status: 'calling' });
      ns = pushEvent(ns, evt('call_started', 'Calling Ibrahim (O−, 7.5 km)'));
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Ibrahim: talking
    [29, setStatus('ibrahim', 'talking', { talkStartedAt: new Date() })],

    // Ibrahim: confirmed_conditional
    [35, s => {
      let ns = updateDonor(s, 'ibrahim', {
        status: 'confirmed_conditional',
        condition: 'Can leave work in 30 min',
        talkStartedAt: undefined,
      });
      ns = pushEvent(ns,
        evt('utterance',     '"Ibrahim: I can leave work in 30 minutes."'),
        evt('status_change', 'Ibrahim confirmed (conditional) · Can leave in 30 min'),
      );
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Fatima: calling (backup)
    [38, s => {
      let ns = updateDonor(s, 'fatima', { status: 'calling' });
      ns = pushEvent(ns, evt('call_started', 'Calling Fatima (O−, 9.0 km) · backup slot'));
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Fatima: confirmed
    [44, s => {
      let ns = updateDonor(s, 'fatima', { status: 'confirmed', etaMinutes: 25 });
      ns = pushEvent(ns,
        evt('utterance',     '"Fatima: Yes, I will come."'),
        evt('status_change', 'Fatima confirmed · ETA 25 min'),
        evt('sms_sent',      'SMS sent to Fatima: directions to AKTH'),
      );
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Nurse raises request to 3 units
    [50, s => {
      const ns = pushEvent(s, evt('request_update', 'Nurse Zainab changed request: 2 → 3 units'));
      return { ...ns, request: ns.request ? { ...ns.request, unitsNeeded: 3 } : null };
    }],

    // Halima: calling
    [54, s => {
      let ns = updateDonor(s, 'halima', { status: 'calling' });
      ns = pushEvent(ns, evt('call_started', 'Calling Halima (O−, 11.3 km)'));
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Halima: declined
    [61, s => {
      let ns = updateDonor(s, 'halima', { status: 'declined', declineReason: 'Not available' });
      ns = pushEvent(ns, evt('status_change', 'Halima declined · Not available'));
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Escalated
    [65, s => {
      let ns = pushEvent(s,
        evt('escalated', 'Escalated to coordinator: Dr. Bello'),
        evt('nurse_callback', 'Calling back Nurse Zainab…'),
      );
      ns = {
        ...ns,
        request: ns.request
          ? { ...ns.request, status: 'escalated', escalationReason: 'No eligible donors left within 10 km' }
          : null,
      };
      return ns;
    }],

    // Aisha: en route
    [70, s => {
      let ns = updateDonor(s, 'aisha', { status: 'en_route', etaMinutes: 12 });
      ns = pushEvent(ns, evt('status_change', 'Aisha is on her way to AKTH'));
      return { ...ns, stats: computeStats(ns.attempts) };
    }],

    // Aisha: arrived
    [82, s => {
      let ns = updateDonor(s, 'aisha', { status: 'arrived', etaMinutes: undefined });
      ns = pushEvent(ns, evt('status_change', 'Aisha arrived at AKTH'));
      return { ...ns, stats: computeStats(ns.attempts) };
    }],
  ];
}

// ── Public API ────────────────────────────────────────────────────────────────

export interface SimHandle { stop: () => void }

export function createSimulator(
  onUpdate: (state: DispatchFeedState) => void,
): SimHandle {
  _evtCounter = 0;
  let state = makeInitialState();
  const script = makeScript();
  let stepIdx = 0;
  const startMs = Date.now();

  onUpdate({ ...state, isLoading: false });

  const timer = setInterval(() => {
    const elapsed = (Date.now() - startMs) / 1000;
    let changed = false;
    while (stepIdx < script.length && script[stepIdx][0] <= elapsed) {
      state = script[stepIdx][1](state);
      stepIdx++;
      changed = true;
    }
    if (changed) onUpdate({ ...state, isLoading: false });
    if (stepIdx >= script.length) clearInterval(timer);
  }, 300);

  return { stop: () => clearInterval(timer) };
}
