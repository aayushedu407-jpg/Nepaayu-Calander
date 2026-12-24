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
  size = 104,
  showShadow = false,
  className = 'block',
}: NepaayuLogoProps) {
  const height = Math.round((size * 108) / 104);

  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 104 108"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {showShadow && (
        <>
          <ellipse cx="52" cy="98" rx="33" ry="4.5" fill="#123104" fillOpacity="0.09" />
          <ellipse cx="52" cy="98" rx="22" ry="2.5" fill="#123104" fillOpacity="0.07" />
        </>
      )}

      {/* Outer rounded calendar body */}
      <rect
        x="12"
        y="20"
        width="80"
        height="72"
        rx="22"
        fill="#FFFFFF"
        stroke="#DCE5D4"
        strokeWidth="2"
      />

      {/* Forest-green top header band */}
      <path
        d="M12 42C12 29.8497 21.8497 20 34 20H70C82.1503 20 92 29.8497 92 42V45H12V42Z"
        fill="#123104"
      />

      {/* Subtle top-edge highlight on header */}
      <path
        d="M34 22H70C80.5 22 89.2 30.1 89.95 40.5H14.05C14.8 30.1 23.5 22 34 22Z"
        fill="#1A4507"
        fillOpacity="0.45"
      />

      {/* Left binding ring */}
      <rect x="31" y="10" width="9" height="20" rx="4.5" fill="#123104" />
      <circle cx="35.5" cy="16" r="2.2" fill="#FAF6EE" />

      {/* Right binding ring */}
      <rect x="64" y="10" width="9" height="20" rx="4.5" fill="#123104" />
      <circle cx="68.5" cy="16" r="2.2" fill="#FAF6EE" />

      {/* Minimal clean header tick dots */}
      <rect x="31" y="34" width="16" height="3.5" rx="1.75" fill="#E6EFE0" fillOpacity="0.7" />
      <rect x="57" y="34" width="16" height="3.5" rx="1.75" fill="#E6EFE0" fillOpacity="0.45" />

      {/* Inner BS calendar grid tiles (row 1) */}
      <rect x="26" y="54" width="13" height="11" rx="3.5" fill="#EEF3E9" />
      <rect x="45.5" y="54" width="13" height="11" rx="3.5" fill="#123104" />
      <rect x="65" y="54" width="13" height="11" rx="3.5" fill="#FDE9EE" />
      <circle cx="71.5" cy="59.5" r="2.4" fill="#C82348" />

      {/* Inner BS calendar grid tiles (row 2) */}
      <rect x="26" y="70" width="13" height="11" rx="3.5" fill="#EEF3E9" />
      <rect x="45.5" y="70" width="13" height="11" rx="3.5" fill="#EEF3E9" />
      <rect x="65" y="70" width="13" height="11" rx="3.5" fill="#DCE8D4" />

      {/* Subtle cream dot inside highlighted active day tile */}
      <circle cx="52" cy="59.5" r="2.1" fill="#FAF6EE" />
    </svg>
  );
}
