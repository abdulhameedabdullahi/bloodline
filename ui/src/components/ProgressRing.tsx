import { cn } from '../lib/utils';

interface Props {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  className?: string;
}

export function ProgressRing({
  value, max,
  size = 96, strokeWidth = 10,
  color = '#22C55E',
  className,
}: Props) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = max > 0 ? Math.min(value / max, 1) : 0;
  const dash = pct * circumference;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={cn('rotate-[-90deg]', className)}
      aria-label={`${value} of ${max}`}
    >
      {/* Track */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#24314D"
        strokeWidth={strokeWidth}
      />
      {/* Progress */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circumference}`}
        style={{ transition: 'stroke-dasharray 600ms ease' }}
      />
      {/* Center label — counter-rotate the text */}
      <text
        x={size / 2}
        y={size / 2}
        textAnchor="middle"
        dominantBaseline="central"
        className="tabular"
        style={{
          transform: `rotate(90deg)`,
          transformOrigin: `${size / 2}px ${size / 2}px`,
          fontFamily: 'Space Grotesk, sans-serif',
          fontSize: `${size * 0.22}px`,
          fontWeight: 700,
          fill: '#E6EAF2',
        }}
      >
        {value}<tspan style={{ fontSize: `${size * 0.14}px`, fill: '#94A3B8' }}>/{max}</tspan>
      </text>
    </svg>
  );
}
