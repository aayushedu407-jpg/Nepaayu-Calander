import { useId } from 'react';

interface MoonPhaseIconProps {
  phaseAngle: number; // 0-360 deg (0 = Amavasya, 180 = Purnima)
  size?: number;
  className?: string;
}

export function MoonPhaseIcon({
  phaseAngle,
  size = 18,
  className = '',
}: MoonPhaseIconProps) {
  const clipId = useId();
  const normalized = ((phaseAngle % 360) + 360) % 360;
  const r = 8;
  const cx = 10;
  const cy = 10;
  const rx = Math.abs(Math.cos((normalized * Math.PI) / 180)) * r;

  // Determine SVG lit hemisphere + terminator sweep
  const isWaxing = normalized <= 180;
  const isGibbous = normalized > 90 && normalized < 270;

  // Build path inside r=8 circle centered at (10, 10)
  // Full moon (close to 180)
  const isFull = normalized >= 170 && normalized <= 190;
  const isNew = normalized <= 10 || normalized >= 350;

  let litPath = '';
  if (isFull) {
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
  } else if (isWaxing) {
    // Right limb arc from top to bottom
    const sweepTerminator = isGibbous ? 1 : 0;
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${Math.max(0.2, rx)} ${r} 0 0 ${sweepTerminator} ${cx} ${cy - r} Z`;
  } else {
    // Left limb arc from bottom to top
    const sweepTerminator = isGibbous ? 1 : 0;
    litPath = `M ${cx} ${cy + r} A ${r} ${r} 0 0 1 ${cx} ${cy - r} A ${Math.max(0.2, rx)} ${r} 0 0 ${sweepTerminator} ${cx} ${cy + r} Z`;
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx={cx} cy={cy} r={r} />
        </clipPath>
      </defs>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="var(--bg-subtle)"
        stroke="var(--border-strong)"
        strokeWidth="1.25"
      />
      {!isNew && (
        <path
          d={litPath}
          clipPath={`url(#${clipId})`}
          fill="currentColor"
        />
      )}
    </svg>
  );
}
