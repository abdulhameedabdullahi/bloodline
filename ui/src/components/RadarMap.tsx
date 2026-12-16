import type { DonorAttempt } from '../types';
import { polarToXY } from '../lib/utils';

const SIZE      = 320;
const CX        = SIZE / 2;
const CY        = SIZE / 2;
const PX_PER_KM = 11;

const DOT_COLOR: Record<string, string> = {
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

interface Props {
  attempts: DonorAttempt[];
}

export function RadarMap({ attempts }: Props) {
  const rings = [5, 10, 15];

  return (
    <div className="rounded-card border border-[#24314D] bg-[#111A2E] p-3">
      <div className="mb-2 text-xs font-medium text-[#94A3B8] uppercase tracking-wider">Radar</div>
      <div className="flex justify-center">
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          style={{ maxWidth: '100%' }}
          aria-label="Donor proximity map"
        >
          {/* Concentric range rings */}
          {rings.map(km => (
            <circle
              key={km}
              cx={CX} cy={CY}
              r={km * PX_PER_KM}
              fill="none"
              stroke="#24314D"
              strokeWidth={1}
              strokeDasharray="4 4"
            />
          ))}

          {/* Ring labels */}
          {rings.map(km => (
            <text
              key={`lbl-${km}`}
              x={CX + km * PX_PER_KM + 3}
              y={CY - 3}
              fontSize={9}
              fill="#94A3B8"
              opacity={0.7}
            >
              {km} km
            </text>
          ))}

          {/* North tick */}
          <text x={CX - 4} y={CY - 15 * PX_PER_KM + 12} fontSize={10} fill="#94A3B8" opacity={0.5}>N</text>

          {/* Hospital cross */}
          <line x1={CX - 7} y1={CY} x2={CX + 7} y2={CY} stroke="#E11D48" strokeWidth={2} />
          <line x1={CX} y1={CY - 7} x2={CX} y2={CY + 7} stroke="#E11D48" strokeWidth={2} />
          <circle cx={CX} cy={CY} r={4} fill="none" stroke="#E11D48" strokeWidth={1.5} />

          {/* Donor dots */}
          {attempts.map(a => {
            const { x, y } = polarToXY(CX, CY, a.distanceKm, a.bearingDeg, PX_PER_KM);
            const color = DOT_COLOR[a.status] ?? '#94A3B8';
            const isPulsing = a.status === 'calling' || a.status === 'talking';
            return (
              <g key={a.id}>
                {isPulsing && (
                  <circle cx={x} cy={y} r={8} fill={color} opacity={0} className="animate-ring-pulse" />
                )}
                <circle cx={x} cy={y} r={5} fill={color} opacity={a.status === 'queued' ? 0.4 : 0.9} />
                <text
                  x={x + 8}
                  y={y + 4}
                  fontSize={9}
                  fill="#E6EAF2"
                  opacity={0.75}
                >
                  {a.donorFirstName.slice(0, 4)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
