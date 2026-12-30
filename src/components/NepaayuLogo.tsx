interface NepaayuLogoProps {
  /** Pixel width of the calendar icon mark (maintains exact 104:108 proportions). */
  size?: number;
  /** Shows the soft pure-vector grounding shadow used on the splash screen. */
  showShadow?: boolean;
  /** Additional CSS classes for the root SVG element. */
  className?: string;
}

/**
 * Single source of truth for the approved Nepaayu Calendar vector mark.
 * Reused across the custom splash screen, header, and Settings About section,
 * and mirrored identically in Android adaptive icons and native splash assets.
 */
export function NepaayuLogo({
  size = 28,
  showShadow = false,
  className = 'block shrink-0',
}: NepaayuLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 88 88"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {showShadow && (
        <ellipse cx="44" cy="84" rx="28" ry="3.5" fill="#3F010A" fillOpacity="0.12" />
      )}
      <rect x="4" y="4" width="80" height="80" rx="12" fill="#3F010A" />
      <rect x="4" y="4" width="80" height="80" rx="12" stroke="#5C161D" strokeWidth="1.5" />
      <text
        x="44"
        y="58"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="'Noto Sans Devanagari', 'Crimson Pro', serif"
        fontSize="44"
        fontWeight="700"
      >
        ने
      </text>
      <circle cx="68" cy="20" r="5" fill="#B82925" />
    </svg>
  );
}

