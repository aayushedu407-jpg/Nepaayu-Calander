import type { ComponentType } from 'react';

export type NavIconVariant = 'calendar' | 'birthdays' | 'holidays';

interface AnimatedNavIconProps {
  icon: ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;
  variant: NavIconVariant;
  /** Incrementing key triggers a crisp one-shot tap reaction animation. */
  pulseKey: number;
  strokeWidth: number;
  className?: string;
}

const ANIM_CLASS_MAP: Record<NavIconVariant, string> = {
  calendar: 'animate-nav-icon-calendar',
  birthdays: 'animate-nav-icon-birthdays',
  holidays: 'animate-nav-icon-holidays',
};

export function AnimatedNavIcon({
  icon: Icon,
  variant,
  pulseKey,
  strokeWidth,
  className,
}: AnimatedNavIconProps) {
  return (
    <span
      key={pulseKey}
      className={`inline-flex items-center justify-center will-change-transform motion-reduce:!animate-none ${
        pulseKey > 0 ? ANIM_CLASS_MAP[variant] : ''
      }`}
    >
      <Icon aria-hidden={true} className={className} strokeWidth={strokeWidth} />
    </span>
  );
}
