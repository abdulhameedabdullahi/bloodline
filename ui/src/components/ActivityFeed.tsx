import { Phone, MessageSquare, CheckCircle2, MessageCircle, AlertTriangle, PhoneCall, RefreshCw } from 'lucide-react';
import type { ActivityEvent, ActivityKind } from '../types';
import { formatTimestamp } from '../lib/utils';

interface Props {
  events: ActivityEvent[];
}

const KIND_ICON: Record<ActivityKind, React.FC<{ className?: string }>> = {
  call_started:   Phone,
  utterance:      MessageSquare,
  status_change:  CheckCircle2,
  sms_sent:       MessageCircle,
  escalated:      AlertTriangle,
  nurse_callback: PhoneCall,
  request_update: RefreshCw,
};

const KIND_COLOR: Record<ActivityKind, string> = {
  call_started:   'text-sky-400',
  utterance:      'text-slate-400',
  status_change:  'text-green-400',
  sms_sent:       'text-violet-400',
  escalated:      'text-amber-400',
  nurse_callback: 'text-blue-400',
  request_update: 'text-orange-400',
};

export function ActivityFeed({ events }: Props) {
  const visible = events.slice(0, 20);

  return (
    <div className="rounded-card border border-[#24314D] bg-[#111A2E] p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-[#94A3B8] uppercase tracking-wider">Activity</span>
        <span className="tabular text-xs text-[#94A3B8]">{events.length}</span>
      </div>

      <div className="max-h-72 overflow-y-auto space-y-0.5 pr-1">
        {visible.length === 0 && (
          <div className="py-6 text-center text-xs text-[#94A3B8]">Waiting for dispatch to start…</div>
        )}
        {visible.map((evt, i) => {
          const Icon = KIND_ICON[evt.kind];
          const color = KIND_COLOR[evt.kind];
          return (
            <div
              key={evt.id}
              className={`flex items-start gap-2 rounded px-2 py-1.5 text-xs ${i === 0 ? 'animate-slide-in' : ''}`}
            >
              <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${color}`} />
              <span className="min-w-0 flex-1 leading-snug text-[#E6EAF2]">{evt.text}</span>
              <span className="tabular shrink-0 text-[10px] text-[#94A3B8]">
                {formatTimestamp(evt.at).slice(0, 5)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
