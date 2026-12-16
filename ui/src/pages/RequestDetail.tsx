import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, RefreshCw, Phone, Users, CheckCircle2, Clock } from 'lucide-react';
import { useDispatchFeed } from '../hooks/useDispatchFeed';
import { RequestCard } from '../components/RequestCard';
import { DonorRow } from '../components/DonorRow';
import { ActivityFeed } from '../components/ActivityFeed';
import { RadarMap } from '../components/RadarMap';
import { EscalationBanner } from '../components/EscalationBanner';
import { StatCard } from '../components/StatCard';
import { donorSortKey, formatReplyTime } from '../lib/utils';

export function RequestDetail() {
  const { id } = useParams<{ id: string }>();
  const { request, attempts, activity, stats, isLoading, restart } = useDispatchFeed(id);

  const sortedAttempts = [...attempts].sort(
    (a, b) => donorSortKey(a.status) - donorSortKey(b.status),
  );
  const confirmed = attempts.filter(a =>
    ['confirmed','confirmed_conditional','en_route','arrived','donated'].includes(a.status),
  ).length;

  return (
    <main className="px-4 py-4 md:px-6">
      <div className="mb-4 flex items-center gap-3">
        <Link to="/" className="flex items-center gap-1.5 text-sm text-[#94A3B8] hover:text-[#E6EAF2] transition-colors">
          <ArrowLeft className="h-4 w-4" /> Dashboard
        </Link>
        {restart && (
          <button
            onClick={restart}
            className="ml-auto flex items-center gap-1.5 rounded-lg border border-[#24314D] px-3 py-1.5 text-xs text-[#94A3B8] hover:text-[#E6EAF2] transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Restart demo
          </button>
        )}
      </div>

      {isLoading && (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 rounded-full border-2 border-[#E11D48] border-t-transparent animate-spin" />
        </div>
      )}

      {!isLoading && !request && (
        <div className="rounded-card border border-[#24314D] bg-[#111A2E] py-16 text-center text-sm text-[#94A3B8]">
          Request not found.
        </div>
      )}

      {!isLoading && request && (
        <>
          {/* Stats */}
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="Calls Made" value={stats.callsMade} icon={<Phone className="h-3.5 w-3.5" />} />
            <StatCard label="Answered"   value={stats.answered}  icon={<Users className="h-3.5 w-3.5" />} />
            <StatCard
              label="Confirmed" value={`${confirmed} / ${request.unitsNeeded}`}
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
              highlight={confirmed >= request.unitsNeeded}
            />
            <StatCard label="Avg Reply"  value={formatReplyTime(stats.avgReplyMs)} icon={<Clock className="h-3.5 w-3.5" />} />
          </div>

          {request.status === 'escalated' && (
            <div className="mb-4">
              <EscalationBanner reason={request.escalationReason} />
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <div className="space-y-3">
              <RequestCard request={request} confirmed={confirmed} />
              <div className="rounded-card border border-[#24314D] bg-[#111A2E]">
                <div className="border-b border-[#24314D] px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-[#94A3B8]">
                  Donors <span className="ml-1 tabular text-[#E6EAF2]">{attempts.length}</span>
                </div>
                <div className="p-2 space-y-0.5">
                  {sortedAttempts.map(a => <DonorRow key={a.id} attempt={a} />)}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <RadarMap attempts={attempts} />
              <ActivityFeed events={activity} />
            </div>
          </div>
        </>
      )}
    </main>
  );
}
