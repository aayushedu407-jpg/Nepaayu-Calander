import { memo, type CSSProperties } from 'react';
import type { ResolvedFestivalId } from '../types/calendar';

interface FestivalDecorationProps {
  festival: ResolvedFestivalId;
}

const SNOWFLAKES: Array<{
  left: string;
  size: number;
  dur: string;
  delay: string;
  drift: string;
}> = [
  { left: '8%', size: 4, dur: '7.2s', delay: '-1.2s', drift: '6px' },
  { left: '24%', size: 3, dur: '8.6s', delay: '-4.1s', drift: '-5px' },
  { left: '43%', size: 4.5, dur: '6.8s', delay: '-2.5s', drift: '7px' },
  { left: '61%', size: 3, dur: '9.1s', delay: '-5.8s', drift: '-6px' },
  { left: '78%', size: 4, dur: '7.6s', delay: '-0.6s', drift: '5px' },
  { left: '92%', size: 3.5, dur: '8.2s', delay: '-3.4s', drift: '-4px' },
];

/**
 * Small, crisp cultural motif placed in the open upper-right corner above the
 * calendar card without affecting calendar dimensions or overlapping text.
 */
export const FestivalHeroMotif = memo(function FestivalHeroMotif({
  festival,
}: FestivalDecorationProps) {
  if (festival === 'none') return null;

  if (festival === 'christmas') {
    return (
      <div
        aria-hidden="true"
        data-testid="festival-motif-christmas"
        className="pointer-events-none flex shrink-0 items-end gap-1.5 select-none"
      >
        {/* Tiny decorated Christmas tree */}
        <svg width="34" height="40" viewBox="0 0 34 40" fill="none">
          {/* Star */}
          <path
            d="M17 2.5L18.4 5.7L21.9 6L19.2 8.2L20.1 11.5L17 9.6L13.9 11.5L14.8 8.2L12.1 6L15.6 5.7L17 2.5Z"
            fill="#D49B2A"
          />
          {/* Layered pine tiers */}
          <path d="M17 9L9 19H25L17 9Z" fill="#1F6238" />
          <path d="M17 15.5L6.5 27H27.5L17 15.5Z" fill="#184E30" />
          <path d="M17 22L4.5 34H29.5L17 22Z" fill="#133F26" />
          {/* Trunk */}
          <rect x="14.5" y="34" width="5" height="4.5" rx="1.2" fill="#7A4F2B" />
          {/* Restrained ornaments */}
          <circle cx="14.5" cy="20" r="1.7" fill="#C8283B" />
          <circle cx="20" cy="24.5" r="1.8" fill="#FAF4E6" />
          <circle cx="12" cy="29.5" r="1.7" fill="#E3B34C" />
          <circle cx="22.5" cy="30.5" r="1.6" fill="#C8283B" />
        </svg>

        {/* Small Santa hat */}
        <svg width="24" height="22" viewBox="0 0 24 22" fill="none" className="mb-0.5">
          <path d="M4 15.5C4 9.5 8.5 5 14 4.5C17.2 4.2 19.6 6.2 20.5 9.5L18 10.5C17 7.8 15 7.5 14 9.5C13.3 11 13.5 13.5 14 15.5H4Z" fill="#C0283B" />
          <circle cx="20.6" cy="11.2" r="2.3" fill="#FAF6EE" stroke="#E2DCD0" strokeWidth="0.6" />
          <rect x="2.5" y="14.8" width="13.5" height="4" rx="2" fill="#FAF6EE" stroke="#E2DCD0" strokeWidth="0.6" />
        </svg>
      </div>
    );
  }

  if (festival === 'dashain') {
    return (
      <div
        aria-hidden="true"
        data-testid="festival-motif-dashain"
        className="pointer-events-none flex shrink-0 items-end gap-1 select-none"
      >
        <svg width="46" height="36" viewBox="0 0 46 36" fill="none">
          {/* Jamara blades */}
          <path d="M12 32C11 22 8 15 4 9" stroke="#C69C2E" strokeWidth="2" strokeLinecap="round" />
          <path d="M14 32C14 20 13 12 10 5" stroke="#B68B20" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M16 32C17.5 21 19.5 14 22 7" stroke="#D4AD3E" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M18 32C21 24 24 19 27 14" stroke="#B68B20" strokeWidth="1.7" strokeLinecap="round" />
          {/* Tika plate & vermilion tika dot */}
          <ellipse cx="34" cy="27" rx="9" ry="5.5" fill="#F2DEC1" stroke="#C79A3F" strokeWidth="1" />
          <circle cx="34" cy="26.5" r="3.6" fill="#A61C28" />
          <circle cx="33" cy="25.5" r="0.8" fill="#F8E7CD" />
          <circle cx="35.3" cy="27.4" r="0.7" fill="#F8E7CD" />
          <circle cx="32.5" cy="27.8" r="0.6" fill="#F8E7CD" />
        </svg>
      </div>
    );
  }

  if (festival === 'tihar') {
    return (
      <div
        aria-hidden="true"
        data-testid="festival-motif-tihar"
        className="pointer-events-none flex shrink-0 items-end gap-1.5 select-none"
      >
        <svg width="52" height="34" viewBox="0 0 52 34" fill="none">
          {/* Small marigold blossom */}
          <circle cx="10" cy="22" r="5" fill="#E38B18" />
          <circle cx="10" cy="22" r="2.7" fill="#F4BC3F" />
          {/* Glowing earthen diya 1 */}
          <path
            className="festival-diya-flame"
            d="M27 8C29.5 11.2 30.2 13.7 29.2 16C28.6 17.5 25.4 17.5 24.8 16C23.8 13.7 24.5 11.2 27 8Z"
            fill="#F5A623"
          />
          <path d="M27 11.5C28.2 13 28.4 14.3 27.9 15.2C27.5 15.9 26.5 15.9 26.1 15.2C25.6 14.3 25.8 13 27 11.5Z" fill="#FFF2B8" />
          <path d="M19 20H35C34.2 25.5 31 28.5 27 28.5C23 28.5 19.8 25.5 19 20Z" fill="#9E5624" />
          <ellipse cx="27" cy="20" rx="8" ry="1.8" fill="#C47436" />
          {/* Smaller diya 2 */}
          <path
            className="festival-diya-flame"
            d="M44 13C45.8 15.4 46.2 17.2 45.5 18.8C45 19.9 43 19.9 42.5 18.8C41.8 17.2 42.2 15.4 44 13Z"
            fill="#F5A623"
          />
          <path d="M38 22H50C49.4 26 47 28.2 44 28.2C41 28.2 38.6 26 38 22Z" fill="#9E5624" />
          <ellipse cx="44" cy="22" rx="6" ry="1.4" fill="#C47436" />
        </svg>
      </div>
    );
  }

  if (festival === 'newyear') {
    return (
      <div
        aria-hidden="true"
        data-testid="festival-motif-newyear"
        className="pointer-events-none flex shrink-0 items-end select-none"
      >
        <svg width="44" height="34" viewBox="0 0 44 34" fill="none">
          <path d="M8 29C14 21 20 15 30 9" stroke="#274E19" strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="20" cy="18" rx="4.5" ry="2.2" transform="rotate(-38 20 18)" fill="#588D3E" />
          <ellipse cx="27" cy="13" rx="4" ry="2" transform="rotate(-15 27 13)" fill="#3F7029" />
          <ellipse cx="24" cy="23" rx="4.2" ry="2" transform="rotate(24 24 23)" fill="#78A85A" />
          <circle cx="35" cy="11" r="2.2" fill="#9E1E36" />
          <circle cx="39" cy="18" r="1.7" fill="#C99A2E" />
          <circle cx="14" cy="11" r="1.6" fill="#C99A2E" />
          <circle cx="33" cy="25" r="1.5" fill="#9E1E36" />
        </svg>
      </div>
    );
  }

  if (festival === 'holi') {
    return (
      <div
        aria-hidden="true"
        data-testid="festival-motif-holi"
        className="pointer-events-none flex shrink-0 items-end select-none"
      >
        <svg width="46" height="32" viewBox="0 0 46 32" fill="none">
          <circle cx="14" cy="20" r="8" fill="#A83A8C" fillOpacity="0.24" />
          <circle cx="24" cy="16" r="9" fill="#148C98" fillOpacity="0.22" />
          <circle cx="34" cy="21" r="7" fill="#E39D24" fillOpacity="0.28" />
          <circle cx="19" cy="13" r="2" fill="#9E2A7E" fillOpacity="0.6" />
          <circle cx="31" cy="12" r="1.8" fill="#107884" fillOpacity="0.55" />
          <circle cx="26" cy="25" r="1.6" fill="#D48418" fillOpacity="0.65" />
        </svg>
      </div>
    );
  }

  // Losar
  return (
    <div
      aria-hidden="true"
      data-testid="festival-motif-losar"
      className="pointer-events-none flex shrink-0 items-end select-none"
    >
      <svg width="52" height="28" viewBox="0 0 52 28" fill="none">
        <path d="M2 7Q26 14 50 7" stroke="#6B7280" strokeWidth="1" />
        <path d="M7 9H14V18L10.5 16L7 18V9Z" fill="#2E5496" />
        <path d="M16 10.5H23V19.5L19.5 17.5L16 19.5V10.5Z" fill="#F4F1E8" stroke="#D1CCC0" strokeWidth="0.6" />
        <path d="M25 11H32V20L28.5 18L25 20V11Z" fill="#B52B39" />
        <path d="M34 10H41V19L37.5 17L34 19V10Z" fill="#267347" />
        <path d="M43 8.5H49V17L46 15.2L43 17V8.5Z" fill="#D99A1E" />
      </svg>
    </div>
  );
});

/**
 * Ambient header accent rendered strictly inside the calendar card's top header
 * strip (`overflow-hidden`, `pointer-events-none`) so layout dimensions never shift.
 */
export const FestivalHeaderAccent = memo(function FestivalHeaderAccent({
  festival,
}: FestivalDecorationProps) {
  if (festival === 'none') return null;

  if (festival === 'christmas') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-14 overflow-hidden select-none"
      >
        {SNOWFLAKES.map((flake, idx) => {
          const style: CSSProperties = {
            left: flake.left,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            ['--snow-dur' as string]: flake.dur,
            ['--snow-delay' as string]: flake.delay,
            ['--snow-drift' as string]: flake.drift,
          };
          return (
            <span
              key={idx}
              style={style}
              className="festival-snow-flake absolute top-0 rounded-full bg-[#DCE9E2] dark:bg-white/45"
            />
          );
        })}
      </div>
    );
  }

  // Subtle translucent top tint for other active festivals (zero animation cost)
  const washClass =
    festival === 'dashain'
      ? 'from-[#C68E2D]/10 via-[#9E1F2A]/6 to-transparent'
      : festival === 'tihar'
        ? 'from-[#E5A932]/14 via-[#C98A1A]/6 to-transparent'
        : festival === 'newyear'
          ? 'from-[#9E1E36]/8 via-[#3F7029]/6 to-transparent'
          : festival === 'holi'
            ? 'from-[#A83A8C]/8 via-[#148C98]/8 to-transparent'
            : 'from-[#2E5496]/8 via-[#D99A1E]/6 to-transparent';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b ${washClass}`}
    />
  );
});

export const ChristmasHeaderBanner = memo(function ChristmasHeaderBanner() {
  return (
    <div
      aria-hidden="true"
      className="christmas-banner pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      <svg
        className="h-full w-full"
        viewBox="0 0 760 116"
        preserveAspectRatio="xMaxYMin slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="xmas-hill-back" x1="470" y1="68" x2="760" y2="116" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9FC0B4" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#D7E6DF" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="xmas-hill-front" x1="510" y1="84" x2="760" y2="116" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DCEAE3" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#F5FAF7" stopOpacity="0.95" />
          </linearGradient>
          <radialGradient id="xmas-bauble-red" cx="35%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#F06A78" />
            <stop offset="55%" stopColor="#C8283B" />
            <stop offset="100%" stopColor="#7C1422" />
          </radialGradient>
          <radialGradient id="xmas-bauble-gold" cx="35%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#FCE7A2" />
            <stop offset="55%" stopColor="#D8A63D" />
            <stop offset="100%" stopColor="#8E6518" />
          </radialGradient>
          <radialGradient id="xmas-bauble-pine" cx="35%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#5BB07F" />
            <stop offset="55%" stopColor="#1E603B" />
            <stop offset="100%" stopColor="#0E341E" />
          </radialGradient>
          <radialGradient id="xmas-bauble-pearl" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="65%" stopColor="#EAE5D8" />
            <stop offset="100%" stopColor="#B8C2BC" />
          </radialGradient>
        </defs>

        <path
          d="M420 116C485 96 545 84 612 90C668 95 712 68 760 62V116H420Z"
          fill="url(#xmas-hill-back)"
        />
        <g fill="#215338" opacity="0.65">
          <path d="M676 74L681 58L686 74H676Z" />
          <path d="M674 79L681 65L688 79H674Z" />
          <path d="M726 67L732 48L738 67H726Z" />
          <path d="M724 72L732 56L740 72H724Z" />
          <path d="M741 68L746 53L751 68H741Z" />
          <path d="M739 73L746 59L753 73H739Z" />
        </g>
        <path
          d="M495 116C555 101 612 94 672 98C710 100 738 86 760 80V116H495Z"
          fill="url(#xmas-hill-front)"
        />

        <g>
          <path
            d="M412 14L413.3 18.2L417.5 19.5L413.3 20.8L412 25L410.7 20.8L406.5 19.5L410.7 18.2L412 14Z"
            fill="#DFB350"
          />
          <path
            d="M506 20L507.1 23.4L510.5 24.5L507.1 25.6L506 29L504.9 25.6L501.5 24.5L504.9 23.4L506 20Z"
            fill="#DFB350"
            opacity="0.85"
          />
          <path
            d="M604 34L605.4 38.4L609.8 39.8L605.4 41.2L604 45.6L602.6 41.2L598.2 39.8L602.6 38.4L604 34Z"
            fill="#C89B35"
            opacity="0.9"
          />
          <path
            d="M716 42L717 45L720 46L717 47L716 50L715 47L712 46L715 45L716 42Z"
            fill="#E8C76A"
            opacity="0.85"
          />
          <circle cx="342" cy="11" r="1.4" fill="#DFB350" opacity="0.65" />
          <circle cx="468" cy="10" r="1.2" fill="#E8F0EC" opacity="0.8" />
          <circle cx="562" cy="46" r="1.3" fill="#DFB350" opacity="0.6" />
          <circle cx="654" cy="28" r="1.4" fill="#F0F5F2" opacity="0.85" />
          <circle cx="696" cy="54" r="1.1" fill="#DFB350" opacity="0.7" />
        </g>

        <g strokeLinecap="round">
          <path d="M465 -2C515 10 568 18 628 14C678 10 722 18 764 28" stroke="#16402A" strokeWidth="2.5" />
          <path d="M618 12C646 24 684 30 724 28" stroke="#1B4D31" strokeWidth="2" />
          <path d="M482 3L474 11M494 5L487 14M506 8L500 18M518 11L513 21M530 13L526 23M542 14L539 24M554 15L552 25M566 15L565 25M578 15L579 25M590 14L592 24M602 14L606 23M614 13L619 22M626 12L632 22M638 11L645 20M650 11L658 19M662 12L671 20M674 13L684 21M686 15L696 23M698 17L708 25M710 19L720 27M722 21L732 30M734 23L744 33M746 25L756 36" stroke="#225E3B" strokeWidth="2" />
          <path d="M490 3L482 -4M508 8L501 -1M526 12L520 2M544 14L539 4M562 15L559 4M580 15L578 4M598 14L598 3M616 13L618 2M634 11L639 0M652 11L659 1M670 13L679 3M688 15L698 5M706 18L716 8M724 21L734 11M742 24L752 14" stroke="#2F7A4D" strokeWidth="1.9" />
          <path d="M626 16L621 26M639 21L636 31M653 25L652 35M667 27L667 37M681 29L682 39M695 29L698 39M709 29L714 38" stroke="#18472C" strokeWidth="1.8" />
          <path d="M645 20L640 12M660 24L656 15M675 26L673 16M690 27L690 17M705 27L707 17" stroke="#3B8F5B" strokeWidth="1.6" />
          <path d="M712 2L726 14M724 1L740 15M736 1L752 16M748 2L762 17" stroke="#143A24" strokeWidth="2.4" />
          <path d="M716 6L722 4M729 9L737 6M742 12L750 9" stroke="#EDF5F0" strokeWidth="1.4" opacity="0.8" />
        </g>

        <g fill="#C8283B">
          <circle cx="556" cy="14" r="2.2" />
          <circle cx="560.5" cy="16.5" r="2" />
          <circle cx="555" cy="18.5" r="1.9" />
          <circle cx="678" cy="14" r="2.3" />
          <circle cx="683" cy="16" r="2" />
          <circle cx="679.5" cy="19" r="1.8" />
        </g>

        <g>
          <line x1="538" y1="0" x2="538" y2="27" stroke="#C79F44" strokeWidth="1" />
          <rect x="535.5" y="26" width="5" height="3" rx="0.8" fill="#C79F44" />
          <circle cx="538" cy="35" r="7" fill="url(#xmas-bauble-pearl)" />
          <ellipse cx="535.5" cy="32.5" rx="2" ry="1.2" transform="rotate(-30 535.5 32.5)" fill="#FFFFFF" opacity="0.85" />

          <line x1="584" y1="0" x2="584" y2="39" stroke="#C79F44" strokeWidth="1.1" />
          <rect x="581" y="38" width="6" height="3.5" rx="1" fill="#D4A641" />
          <circle cx="584" cy="51" r="10.5" fill="url(#xmas-bauble-red)" />
          <ellipse cx="580.5" cy="47" rx="3" ry="1.6" transform="rotate(-32 580.5 47)" fill="#FFFFFF" opacity="0.45" />

          <line x1="636" y1="0" x2="636" y2="29" stroke="#C79F44" strokeWidth="1" />
          <rect x="633.5" y="28" width="5" height="3" rx="0.8" fill="#D4A641" />
          <circle cx="636" cy="39" r="8.5" fill="url(#xmas-bauble-pine)" />
          <ellipse cx="633" cy="35.8" rx="2.3" ry="1.3" transform="rotate(-30 633 35.8)" fill="#FFFFFF" opacity="0.4" />

          <line x1="686" y1="0" x2="686" y2="41" stroke="#C79F44" strokeWidth="1.1" />
          <rect x="683" y="40" width="6" height="3.5" rx="1" fill="#B98A28" />
          <circle cx="686" cy="52" r="9.5" fill="url(#xmas-bauble-gold)" />
          <ellipse cx="682.8" cy="48.5" rx="2.7" ry="1.5" transform="rotate(-30 682.8 48.5)" fill="#FFFFFF" opacity="0.55" />

          <line x1="736" y1="0" x2="736" y2="24" stroke="#C79F44" strokeWidth="1" />
          <rect x="733.8" y="23" width="4.4" height="2.8" rx="0.8" fill="#D4A641" />
          <circle cx="736" cy="31.5" r="6.5" fill="url(#xmas-bauble-red)" />
          <ellipse cx="733.8" cy="29.3" rx="1.8" ry="1" transform="rotate(-30 733.8 29.3)" fill="#FFFFFF" opacity="0.48" />
        </g>
      </svg>
    </div>
  );
});

