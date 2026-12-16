import { useState, useEffect, useRef } from 'react';
import type {
  DispatchFeedState, Request, DonorAttempt, DonorStatus, Urgency,
  BloodGroup, BloodComponent, RequestStatus, DonorRole,
} from '../types';
import { createSimulator } from '../simulator';

// Default to demo mode; set VITE_DEMO_SIMULATION=false to use the live backend
const IS_DEMO = import.meta.env.VITE_DEMO_SIMULATION !== 'false';

function mapUrgency(u: string): Urgency {
  if (u === 'within_2h') return '2h';
  return u as Urgency;
}

function mapDonorStatus(callStatus: string, journeyStage?: string | null): DonorStatus {
  if (journeyStage) {
    const jMap: Record<string, DonorStatus> = {
      en_route: 'en_route', arrived: 'arrived', donated: 'donated', deferred: 'deferred',
    };
    if (jMap[journeyStage]) return jMap[journeyStage];
  }
  const sMap: Record<string, DonorStatus> = {
    queued: 'queued', ringing: 'calling', talking: 'talking',
    confirmed: 'confirmed', confirmed_conditional: 'confirmed_conditional',
    declined: 'declined', voicemail: 'voicemail', no_answer: 'no_answer',
    busy: 'declined', cancelled: 'declined',
  };
  return sMap[callStatus] ?? 'queued';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRequest(r: any): Request {
  return {
    id: String(r.id),
    hospitalName: r.hospital_name ?? r.hospitalName ?? 'Unknown Hospital',
    ward: r.ward ?? '',
    bloodGroup: (r.blood_group ?? r.bloodGroup ?? 'O-') as BloodGroup,
    component: (r.component ?? 'whole_blood') as BloodComponent,
    unitsNeeded: Number(r.units_needed ?? r.unitsNeeded ?? 1),
    backupNeeded: Number(r.backup_needed ?? r.backupNeeded ?? 1),
    urgency: mapUrgency(r.urgency ?? 'now'),
    authorisedBy: r.authorised_by ?? r.authorisedBy ?? '',
    status: (r.status ?? 'open') as RequestStatus,
    escalationReason: r.escalation_reason ?? r.escalationReason ?? undefined,
    createdAt: new Date(r.created_at ?? r.createdAt ?? Date.now()),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapDonorAttempt(d: any): DonorAttempt {
  return {
    id: String(d.id),
    requestId: String(d.request_id ?? d.requestId),
    donorFirstName: d.donor_first_name ?? d.donorFirstName ?? d.first_name ?? 'Donor',
    bloodGroup: (d.blood_group ?? d.bloodGroup ?? 'O-') as BloodGroup,
    groupVerified: Boolean(d.group_verified ?? d.groupVerified ?? false),
    distanceKm: Number(d.distance_km ?? d.distanceKm ?? 0),
    bearingDeg: Number(d.bearing_deg ?? d.bearingDeg ?? 0),
    role: (d.role ?? 'needed') as DonorRole,
    status: mapDonorStatus(d.call_status ?? d.status ?? 'queued', d.journey_stage ?? null),
    etaMinutes: d.eta_minutes ?? d.etaMinutes ?? undefined,
    condition: d.condition ?? undefined,
    declineReason: d.decline_reason ?? d.declineReason ?? undefined,
    needsTransport: d.needs_transport ?? d.needsTransport ?? undefined,
    talkStartedAt: d.talk_started_at ? new Date(d.talk_started_at) : undefined,
    updatedAt: new Date(d.updated_at ?? d.updatedAt ?? Date.now()),
  };
}

const EMPTY_STATS = { callsMade: 0, answered: 0, confirmed: 0, backupNeeded: 0, avgReplyMs: 0 };

export function useDispatchFeed(requestId?: string) {
  const [state, setState] = useState<DispatchFeedState>({
    request: null, attempts: [], activity: [], stats: EMPTY_STATS, isLoading: true,
  });
  const [simKey, setSimKey] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);

  // ── Demo mode ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!IS_DEMO) return;
    const sim = createSimulator(setState);
    return () => sim.stop();
  }, [simKey]);

  // ── Live mode ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (IS_DEMO) return;
    let cancelled = false;

    async function fetchAll(id?: string) {
      try {
        let reqId = id;
        if (!reqId) {
          const res = await fetch('/api/requests');
          if (!res.ok) throw new Error(res.statusText);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const list = await res.json() as any[];
          if (!list.length) { setState(s => ({ ...s, isLoading: false })); return; }
          reqId = String(list[0].id);
        }

        const [reqRes, donorsRes, metricsRes] = await Promise.all([
          fetch(`/api/requests/${reqId}`),
          fetch(`/api/requests/${reqId}/donors`),
          fetch('/api/metrics'),
        ]);
        if (!cancelled) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const reqData   = await reqRes.json() as any;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const donors    = (await donorsRes.json()) as any[];
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const metrics   = metricsRes.ok ? await metricsRes.json() as any : {};
          const attempts  = donors.map(mapDonorAttempt);
          const confirmed = attempts.filter(a =>
            ['confirmed','confirmed_conditional','en_route','arrived','donated'].includes(a.status),
          ).length;
          setState({
            request:  mapRequest(reqData),
            attempts,
            activity: [],
            stats: {
              callsMade:   attempts.filter(a => a.status !== 'queued').length,
              answered:    attempts.filter(a => ['confirmed','confirmed_conditional','declined','talking'].includes(a.status)).length,
              confirmed,
              backupNeeded: 0,
              avgReplyMs:  Number(metrics.avg_reply_ms ?? 0),
            },
            isLoading: false,
          });
        }
      } catch {
        if (!cancelled) setState(s => ({ ...s, isLoading: false }));
      }
    }

    fetchAll(requestId);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;
    ws.onmessage = () => fetchAll(requestId);
    ws.onerror   = () => ws.close();

    return () => {
      cancelled = true;
      ws.close();
      wsRef.current = null;
    };
  }, [requestId]);

  const restart = IS_DEMO ? () => setSimKey(k => k + 1) : undefined;
  return { ...state, restart };
}
