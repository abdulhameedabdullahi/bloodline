import { StatusBadge } from '../components/StatusBadge';
import type { DonorStatus } from '../types';

const ALL_STATUSES: DonorStatus[] = [
  'queued', 'calling', 'talking',
  'confirmed', 'confirmed_conditional',
  'declined', 'no_answer', 'voicemail',
  'en_route', 'arrived', 'donated', 'deferred',
];

export function StatusCheck() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="font-heading text-2xl font-700 text-[#E6EAF2]">Status Colour Reference</h1>
      <p className="mt-1 text-sm text-[#94A3B8]">All 12 donor statuses — verify colours before moving to dashboard build.</p>

      <div className="mt-8 space-y-3">
        {ALL_STATUSES.map(s => (
          <div key={s} className="flex items-center gap-4 rounded-card border border-[#24314D] bg-[#111A2E] px-4 py-3">
            <StatusBadge status={s} />
            <StatusBadge status={s} size="sm" />
            <code className="ml-auto font-mono text-xs text-[#94A3B8]">{s}</code>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-card border border-[#24314D] bg-[#111A2E] p-4 text-xs text-[#94A3B8]">
        <div className="font-medium text-[#E6EAF2] mb-2">Animation classes in use:</div>
        <ul className="space-y-1">
          <li><code className="text-sky-400">animate-calling-pulse</code> — dot/icon blink for <strong>calling</strong></li>
          <li><code className="text-sky-400">animate-ring-pulse</code> — expanding ring for <strong>calling / talking</strong></li>
          <li><code className="text-green-400">animate-slide-in</code> — activity feed new items</li>
          <li><code className="text-amber-400">animate-highlight</code> — flash on donor row status change</li>
        </ul>
      </div>
    </main>
  );
}
