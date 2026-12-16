import { AlertTriangle, X } from 'lucide-react';
import { useState } from 'react';

interface Props {
  reason?: string;
}

export function EscalationBanner({ reason }: Props) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div
      role="alert"
      className="animate-slide-in flex items-start gap-3 rounded-card border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
      <div className="min-w-0 flex-1 text-sm">
        <span className="font-medium text-[#F59E0B]">Escalated — </span>
        <span className="text-[#E6EAF2]">{reason ?? 'Request escalated to coordinator.'}</span>
      </div>
      <button
        onClick={() => setDismissed(true)}
        className="shrink-0 rounded p-0.5 text-[#94A3B8] hover:text-[#E6EAF2] focus-visible:outline-[#3B82F6]"
        aria-label="Dismiss escalation banner"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
