import { useEffect, useRef, useState } from 'react';
import { Navigation, Clock } from 'lucide-react';
import type { DonorAttempt } from '../types';
import { StatusBadge } from './StatusBadge';
import { cn, formatDuration } from '../lib/utils';

interface Props {
  attempt: DonorAttempt;
}

export function DonorRow({ attempt }: Props) {
  const [flash, setFlash] = useState(false);
  const prevUpdated = useRef(attempt.updatedAt);

  // Flash highlight when status changes
  useEffect(() => {
    if (attempt.updatedAt !== prevUpdated.current) {
      prevUpdated.current = attempt.updatedAt;
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 1200);
      return () => clearTimeout(t);
    }
  }, [attempt.updatedAt]);

  // Live talk timer
  const [talkSecs, setTalkSecs] = useState(0);
  useEffect(() => {
    if (!attempt.talkStartedAt) { setTalkSecs(0); return; }
    const tick = () =>
      setTalkSecs(Math.floor((Date.now() - attempt.talkStartedAt!.getTime()) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [attempt.talkStartedAt]);

  const initial = attempt.donorFirstName.charAt(0).toUpperCase();

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors',
        'border border-transparent hover:border-[#24314D] hover:bg-[#17223A]',
        flash && 'animate-highlight',
      )}
    >
      {/* Avatar */}
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#17223A] border border-[#24314D] text-sm font-heading font-700 text-[#E6EAF2]">
        {initial}
      </span>

      {/* Name + blood group */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-[#E6EAF2] truncate">
            {attempt.donorFirstName}
          </span>
          <span className="tabular shrink-0 rounded-badge bg-[#E11D48]/15 px-1.5 py-0.5 text-xs font-700 text-[#E11D48]">
            {attempt.bloodGroup}
            {attempt.groupVerified && (
              <span className="ml-0.5 text-[#22C55E]" aria-label="verified">✓</span>
            )}
          </span>
          {attempt.role === 'backup' && (
            <span className="shrink-0 rounded-badge border border-[#24314D] px-1.5 py-0.5 text-[10px] text-[#94A3B8]">
              backup
            </span>
          )}
        </div>
        <div className="mt-0.5 flex items-center gap-3 text-xs text-[#94A3B8]">
          <span className="flex items-center gap-1">
            <Navigation className="h-3 w-3 opacity-60" />
            {attempt.distanceKm.toFixed(1)} km
          </span>
          {attempt.etaMinutes != null && (
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3 opacity-60" />
              ETA {attempt.etaMinutes} min
            </span>
          )}
          {attempt.condition && (
            <span className="text-violet-400 truncate max-w-[180px]">{attempt.condition}</span>
          )}
          {attempt.declineReason && (
            <span className="text-slate-500 truncate max-w-[180px]">{attempt.declineReason}</span>
          )}
        </div>
      </div>

      {/* Right side: talk timer or status */}
      <div className="shrink-0 flex flex-col items-end gap-1">
        {attempt.status === 'talking' && attempt.talkStartedAt ? (
          <span className="tabular text-xs font-medium text-[#3B82F6] animate-calling-pulse">
            {formatDuration(talkSecs)}
          </span>
        ) : null}
        <StatusBadge status={attempt.status} size="sm" />
      </div>
    </div>
  );
}
