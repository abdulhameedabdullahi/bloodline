import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

interface Props {
  label: string;
  value: string | number;
  sub?: string;
  icon?: ReactNode;
  highlight?: boolean;
  className?: string;
}

export function StatCard({ label, value, sub, icon, highlight, className }: Props) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 rounded-card border border-[#24314D] bg-[#111A2E] px-4 py-3',
        highlight && 'border-[#3B82F6]/40 bg-[#111A2E]',
        className,
      )}
    >
      <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
        {icon && <span className="opacity-70">{icon}</span>}
        {label}
      </div>
      <div className={cn('tabular text-2xl font-heading font-700', highlight ? 'text-[#3B82F6]' : 'text-[#E6EAF2]')}>
        {value}
      </div>
      {sub && <div className="text-xs text-[#94A3B8]">{sub}</div>}
    </div>
  );
}
