interface AayushikLogoProps {
  /** Square display size in CSS pixels for the transparent-background Patan Heritage emblem. */
  size?: number;
  /** Adds subtle warm parchment halo on dark surfaces so deep-maroon linework stays crisp. */
  parchmentBackdropInDark?: boolean;
  /** Additional CSS classes for the root img element. */
  className?: string;
}

/**
 * Single source of truth for the आयुषिक (Patan Heritage) transparent-background emblem.
 * Paired across Calendar Home, Festivals, Panchanga, BS–AD Converter, Settings, and Splash.
 */
export function AayushikLogo({
  size = 28,
  parchmentBackdropInDark = true,
  className = 'block shrink-0 object-contain',
}: AayushikLogoProps) {
  const darkSurfaceClass = parchmentBackdropInDark
    ? 'dark:rounded-full dark:bg-[#FBF6EC]/95 dark:p-[2px]'
    : '';
  return (
    <img
      src="/nepaayu_inapp_logo_nobg.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
      style={{ width: size, height: size }}
      className={`${darkSurfaceClass} ${className}`.trim()}
    />
  );
}

interface AayushikBrandLockupProps {
  logoSize?: number;
  wordmarkClassName?: string;
  className?: string;
  subtitle?: string;
}

/**
 * Standard horizontal Patan Heritage lockup: transparent emblem + आयुषिक in Rozha One (#3F010A).
 */
export function AayushikBrandLockup({
  logoSize = 24,
  wordmarkClassName = 'text-[19px]',
  className = '',
  subtitle,
}: AayushikBrandLockupProps) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-2 ${className}`.trim()}>
      <AayushikLogo size={logoSize} />
      <span
        className={`font-nepali-wordmark leading-none text-[#3F010A] dark:text-[#F5EDE3] ${wordmarkClassName}`}
      >
        आयुषिक
      </span>
      {subtitle && (
        <span className="truncate text-[11px] font-medium text-[var(--text-muted)]">
          {subtitle}
        </span>
      )}
    </span>
  );
}

/** Alias kept for internal component imports while presenting the आयुषिक Patan Heritage emblem. */
export const NepaayuLogo = AayushikLogo;
