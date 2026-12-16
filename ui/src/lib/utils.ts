/** Merge class names, filtering falsy values */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

/** Format milliseconds as "1.2 s" or "1m 24s" */
export function formatReplyTime(ms: number): string {
  if (ms <= 0) return '—';
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const m = Math.floor(ms / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${m}m ${s}s`;
}

/** Format elapsed seconds as M:SS */
export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Human-readable time-ago (minutes only for conciseness) */
export function timeAgo(date: Date): string {
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

/** Format a Date as HH:MM:SS */
export function formatTimestamp(date: Date): string {
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

/** Polar → SVG cartesian (bearing 0 = north/up, clockwise) */
export function polarToXY(
  cx: number, cy: number,
  distanceKm: number, bearingDeg: number,
  pxPerKm: number,
): { x: number; y: number } {
  const rad = (bearingDeg * Math.PI) / 180;
  return {
    x: cx + distanceKm * pxPerKm * Math.sin(rad),
    y: cy - distanceKm * pxPerKm * Math.cos(rad),
  };
}

/** Donor sort priority (lower = shown first) */
export function donorSortKey(status: string): number {
  const order: Record<string, number> = {
    talking: 0, calling: 1,
    en_route: 2, arrived: 3,
    confirmed: 4, confirmed_conditional: 5,
    donated: 6, deferred: 7,
    no_answer: 8, voicemail: 9,
    declined: 10, queued: 11,
  };
  return order[status] ?? 99;
}
