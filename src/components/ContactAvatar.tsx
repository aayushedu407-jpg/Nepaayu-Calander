import { memo, useEffect, useState } from 'react';
import type { Birthday } from '../types/calendar';
import { resolveBirthdayPhotoUrl } from '../utils/contactBirthdays';

const AVATAR_STYLES = [
  'bg-[var(--holiday-soft)] text-[var(--holiday-ink)]',
  'bg-[var(--weekly-sun-soft)] text-[var(--weekly-sun-ink)]',
  'bg-[var(--personal-soft)] text-[var(--personal-ink)]',
  'bg-[var(--regional-soft)] text-[var(--regional-ink)]',
  'bg-[var(--accent-soft)] text-[var(--accent-ink)]',
] as const;

export function getContactInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'N';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function stableColorIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return hash % AVATAR_STYLES.length;
}

const SIZE_CLASSES = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-10 w-10 text-xs sm:h-11 sm:w-11',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
} as const;

interface ContactAvatarProps {
  birthday: Partial<Birthday> & { name: string };
  size?: keyof typeof SIZE_CLASSES;
  colorIndex?: number;
  showSyncDot?: boolean;
  className?: string;
}

export const ContactAvatar = memo(function ContactAvatar({
  birthday,
  size = 'md',
  colorIndex,
  showSyncDot = false,
  className = '',
}: ContactAvatarProps) {
  const resolvedUrl = resolveBirthdayPhotoUrl(birthday);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  const styleIdx =
    typeof colorIndex === 'number'
      ? Math.abs(colorIndex) % AVATAR_STYLES.length
      : stableColorIndex(birthday.name);
  const paletteClass = AVATAR_STYLES[styleIdx];

  const syncStatus = birthday.googleContact?.syncStatus;
  const syncDotClass =
    syncStatus === 'conflict' || syncStatus === 'missing-remote' || syncStatus === 'error'
      ? 'bg-[var(--danger)]'
      : syncStatus === 'pending-push' || syncStatus === 'missing-birthday'
        ? 'bg-[var(--warning)]'
        : birthday.googleContact
          ? 'bg-[var(--success)]'
          : null;

  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <span
        className={`font-display flex items-center justify-center overflow-hidden rounded-full font-extrabold ring-1 ring-[var(--border-hairline)] ${SIZE_CLASSES[size]} ${
          resolvedUrl && !imgFailed ? 'bg-[var(--bg-subtle)]' : paletteClass
        }`}
      >
        {resolvedUrl && !imgFailed ? (
          <img
            src={resolvedUrl}
            alt={birthday.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span aria-hidden="true">{getContactInitials(birthday.name)}</span>
        )}
      </span>

      {showSyncDot && syncDotClass && (
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-[var(--bg-surface)] ${syncDotClass}`}
        />
      )}
    </span>
  );
});
