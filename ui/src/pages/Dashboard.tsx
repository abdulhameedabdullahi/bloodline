import { RefreshCw, Phone, Users, CheckCircle2, Clock } from 'lucide-react';
import { useDispatchFeed } from '../hooks/useDispatchFeed';
import { RequestCard } from '../components/RequestCard';
import { DonorRow } from '../components/DonorRow';
import { RadarMap } from '../components/RadarMap';
import { ActivityFeed } from '../components/ActivityFeed';
import { EscalationBanner } from '../components/EscalationBanner';
import { StatCard } from '../components/StatCard';
import { PhoneWidget } from '../components/PhoneWidget';
import { donorSortKey, formatReplyTime } from '../lib/utils';

export function Dashboard() {
  const { request, attempts, activity, stats, isLoading, restart } = useDispatchFeed();

  const sortedAttempts = [...attempts].sort(
    (a, b) => donorSortKey(a.status) - donorSortKey(b.status),
  );
  const confirmed = attempts.filter(a =>
    ['confirmed','confirmed_conditional','en_route','arrived','donated'].includes(a.status),
  ).length;

  if (isLoading) {
    return (
      <main className="flex h-[calc(100vh-56px)] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 rounded-full border-2 border-[#E11D48] border-t-transparent animate-spin" />
          <p className="mt-3 text-sm text-[#94A3B8]">Loading dispatch feed…</p>
        </div>
      </main>
    );
  }

  if (!request) {
    return (
      <main className="flex h-[calc(100vh-56px)] items-center justify-center">
        <div className="text-center">
          <p className="text-sm text-[#94A3B8]">No active requests.</p>
          {restart && (
            <button
              onClick={restart}
              className="mt-4 flex items-center gap-2 rounded-lg border border-[#24314D] px-4 py-2 text-sm text-[#94A3B8] hover:text-[#E6EAF2] transition-colors mx-auto"
            >
              <RefreshCw className="h-4 w-4" /> Restart demo
            </button>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="px-4 py-4 md:px-6">
      {/* Stats strip */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-5">
        <StatCard label="Calls Made" value={stats.callsMade} icon={<Phone className="h-3.5 w-3.5" />} />
        <StatCard label="Answered"   value={stats.answered}  icon={<Users className="h-3.5 w-3.5" />} />
        <StatCard
          label="Confirmed" value={`${confirmed} / ${request.unitsNeeded}`}
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          highlight={confirmed >= request.unitsNeeded}
        />
        <StatCard label="Avg Reply"  value={formatReplyTime(stats.avgReplyMs)} icon={<Clock className="h-3.5 w-3.5" />} />
        <StatCard label="Donors"     value={attempts.length} className="hidden xl:flex" />
      </div>

      {/* Escalation banner */}
      {request.status === 'escalated' && (
        <div className="mb-4">
          <EscalationBanner reason={request.escalationReason} />
        </div>
      )}

      {/* Three-column layout */}
      <div className="grid gap-4 xl:grid-cols-[1fr_340px_300px] lg:grid-cols-[1fr_320px]">

        {/* Left: request + donor list */}
        <div className="space-y-3">
          <RequestCard request={request} confirmed={confirmed} />

          <div className="rounded-card border border-[#24314D] bg-[#111A2E]">
            <div className="flex items-center justify-between border-b border-[#24314D] px-4 py-2.5">
              <span className="text-xs font-medium text-[#94A3B8] uppercase tracking-wider">
                Donors <span className="ml-1 tabular text-[#E6EAF2]">{attempts.length}</span>
              </span>
              {restart && (
                <button
                  onClick={restart}
                  className="flex items-center gap-1.5 rounded px-2 py-1 text-xs text-[#94A3B8] hover:text-[#E6EAF2] transition-colors"
                  aria-label="Restart demo simulation"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Restart
                </button>
              )}
            </div>
            <div className="max-h-[480px] overflow-y-auto p-2 space-y-0.5">
              {sortedAttempts.length === 0 && (
                <div className="py-8 text-center text-xs text-[#94A3B8]">No donors yet</div>
              )}
              {sortedAttempts.map(a => (
                <DonorRow key={a.id} attempt={a} />
              ))}
            </div>
          </div>
        </div>

        {/* Centre: radar + activity */}
        <div className="space-y-3">
          <RadarMap attempts={attempts} />
          <ActivityFeed events={activity} />
        </div>

        {/* Right: phone widget (xl only) */}
        <div className="hidden xl:block">
          <PhoneWidget />
        </div>
      </div>
    </main>
  );
}
