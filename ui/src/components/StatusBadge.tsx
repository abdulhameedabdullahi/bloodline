import type { DonorStatus } from '../types';
import { cn } from '../lib/utils';

type Size = 'sm' | 'md';

interface Props {
  status: DonorStatus;
  size?: Size;
  className?: string;
}

const DOT_COLOR: Record<DonorStatus, string> = {
  queued:               '#94A3B8',
  calling:              '#38BDF8',
  talking:              '#3B82F6',
  confirmed:            '#22C55E',
  confirmed_conditional:'#A78BFA',
  declined:             '#64748B',
  no_answer:            '#A1A1AA',
  voicemail:            '#A1A1AA',
  en_route:             '#2DD4BF',
  arrived:              '#10B981',
  donated:              '#22C55E',
  deferred:             '#F97316',
};

const LABEL: Record<DonorStatus, string> = {
  queued:               'Queued',
  calling:              'Calling',
  talking:              'Talking',
  confirmed:            'Confirmed',
  confirmed_conditional:'Conditional',
  declined:             'Declined',
  no_answer:            'No Answer',
  voicemail:            'Voicemail',
  en_route:             'En Route',
  arrived:              'Arrived',
  donated:              'Donated',
  deferred:             'Deferred',
};

const TEXT_COLOR: Record<DonorStatus, string> = {
  queued:               'text-slate-400',
  calling:              'text-sky-300',
  talking:              'text-blue-400',
  confirmed:            'text-green-400',
  confirmed_conditional:'text-violet-400',
  declined:             'text-slate-500',
  no_answer:            'text-zinc-400',
  voicemail:            'text-zinc-400',
  en_route:             'text-teal-400',
  arrived:              'text-emerald-400',
  donated:              'text-green-400',
  deferred:             'text-orange-400',
};

export function StatusBadge({ status, size = 'md', className }: Props) {
  const isPulsing = status === 'calling' || status === 'talking';
  const dotSize   = size === 'sm' ? 'w-1.5 h-1.5' : 'w-2 h-2';
  const textSize  = size === 'sm' ? 'text-xs' : 'text-xs font-medium';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-badge px-2 py-0.5',
        'bg-white/5 border border-white/10',
        textSize,
        TEXT_COLOR[status],
        className,
      )}
    >
      <span className="relative inline-flex items-center justify-center">
        {isPulsing && (
          <span
            className={cn('absolute rounded-full animate-ring-pulse', dotSize)}
            style={{ backgroundColor: DOT_COLOR[status] }}
          />
        )}
        <span
          className={cn(
            'relative rounded-full',
            dotSize,
            isPulsing && 'animate-calling-pulse',
          )}
          style={{ backgroundColor: DOT_COLOR[status] }}
        />
      </span>
      {LABEL[status]}
    </span>
  );
}
