import { MapPin, Zap, Clock, AlertCircle } from 'lucide-react';
import type { Request } from '../types';
import { ProgressRing } from './ProgressRing';

const COMPONENT_LABEL: Record<string, string> = {
  whole_blood:  'Whole Blood',
  packed_cells: 'Packed Cells',
  platelets:    'Platelets',
  plasma:       'Plasma',
};

const URGENCY_COLOR: Record<string, string> = {
  now:   '#E11D48',
  '2h':  '#F59E0B',
  today: '#94A3B8',
};

const URGENCY_LABEL: Record<string, string> = {
  now:   'NOW',
  '2h':  'Within 2h',
  today: 'Today',
};

interface Props {
  request: Request;
  confirmed: number;
}

export function RequestCard({ request, confirmed }: Props) {
  const urgencyColor = URGENCY_COLOR[request.urgency] ?? '#94A3B8';

  return (
    <div className="rounded-card border border-[#24314D] bg-[#111A2E] p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-medium text-[#E6EAF2]">{request.hospitalName}</span>
          </div>
          <div className="mt-0.5 pl-5 text-xs text-[#94A3B8]">{request.ward}</div>
        </div>

        {/* Urgency badge */}
        <span
          className="shrink-0 rounded-badge px-2 py-0.5 text-xs font-700"
          style={{ backgroundColor: `${urgencyColor}22`, color: urgencyColor }}
        >
          {request.urgency === 'now' && <Zap className="inline h-3 w-3 mr-0.5 -mt-0.5" />}
          {URGENCY_LABEL[request.urgency] ?? request.urgency}
        </span>
      </div>

      {/* Blood + progress */}
      <div className="mt-4 flex items-center gap-4">
        <ProgressRing value={confirmed} max={request.unitsNeeded} size={80} strokeWidth={8} />

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1">
            <span className="font-heading text-3xl font-700 text-[#E11D48]">
              {request.bloodGroup}
            </span>
          </div>
          <div className="text-sm text-[#94A3B8]">{COMPONENT_LABEL[request.component] ?? request.component}</div>
          <div className="mt-1 tabular text-sm text-[#E6EAF2]">
            {request.unitsNeeded} unit{request.unitsNeeded !== 1 ? 's' : ''} needed
            {request.backupNeeded > 0 && (
              <span className="ml-2 text-xs text-[#94A3B8]">+{request.backupNeeded} backup</span>
            )}
          </div>
          <div className="mt-1 text-xs text-[#94A3B8]">
            Auth: <span className="text-[#E6EAF2]">{request.authorisedBy}</span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-3 flex items-center gap-2 border-t border-[#24314D] pt-3 text-xs text-[#94A3B8]">
        <Clock className="h-3.5 w-3.5" />
        {request.createdAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
        <span className="ml-auto font-mono text-[10px] opacity-50">#{request.id.slice(0, 8)}</span>
        {request.status === 'escalated' && (
          <span className="flex items-center gap-1 text-[#F59E0B]">
            <AlertCircle className="h-3.5 w-3.5" /> escalated
          </span>
        )}
      </div>
    </div>
  );
}
