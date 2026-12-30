import {
  computeTurningAge,
  formatCountdownLabel,
  formatTurningAgeLabel,
} from './birthdays';
import {
  WEEKDAYS,
  formatAdDateFull,
  formatBsDateFull,
  formatDigit,
  getBsMonthName,
} from './bsCalendar';
import { getHolidayCategoryLabel } from './holidayRules';
import {
  formatNepalSambat,
  formatTithiSummary,
  getPanchangaForDate,
} from './panchanga';
import { formatReminderTime } from './reminders';
import type { ShareDateCardInput, ShareDateCardOptions } from './shareDateCard';

const DISPLAY_FONT = '"Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif';
const BODY_FONT = '"DM Sans", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) {
    let trimmed = current;
    if (lines.length === maxLines - 1 && words.length > 1) {
      while (ctx.measureText(`${trimmed}…`).width > maxWidth && trimmed.length > 4) {
        trimmed = trimmed.slice(0, -1);
      }
      if (words.join(' ').length > lines.join(' ').length + trimmed.length) {
        trimmed = `${trimmed}…`;
      }
    }
    lines.push(trimmed);
  }
  return lines.slice(0, maxLines);
}

function drawMoonGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  phaseAngleDeg: number,
  litColor: string,
  shadowColor: string,
  strokeColor: string,
) {
  const normalized = ((phaseAngleDeg % 360) + 360) % 360;
  const isFull = normalized >= 170 && normalized <= 190;
  const isNew = normalized <= 10 || normalized >= 350;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = shadowColor;
  ctx.fill();
  ctx.clip();

  if (isFull) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = litColor;
    ctx.fill();
  } else if (!isNew) {
    const rad = (normalized * Math.PI) / 180;
    const k = Math.cos(rad);
    const rx = Math.max(0.5, Math.abs(k) * radius);
    const anticlockwiseTerminator = k > 0;
    ctx.fillStyle = litColor;

    if (normalized <= 180) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, -Math.PI / 2, Math.PI / 2, false);
      ctx.ellipse(cx, cy, rx, radius, 0, Math.PI / 2, -Math.PI / 2, anticlockwiseTerminator);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, Math.PI / 2, -Math.PI / 2, false);
      ctx.ellipse(cx, cy, rx, radius, 0, -Math.PI / 2, Math.PI / 2, anticlockwiseTerminator);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function renderShareDateCardCanvas(
  canvas: HTMLCanvasElement,
  input: ShareDateCardInput,
  options: ShareDateCardOptions,
): void {
  const {
    cell,
    status,
    reminders,
    focusKind = 'date',
    highlightHoliday,
    highlightBirthday,
  } = input;
  const { palette, script, includePanchanga, includeBirthdays, includeReminders } = options;
  const panchanga = input.panchanga ?? getPanchangaForDate(cell.ad, cell.bs);
  const weekday = WEEKDAYS[cell.weekdayIndex];

  const width = 900;
  const paddingX = 64;
  const innerWidth = width - paddingX * 2;

  const isDark = palette === 'forest';
  const colors = isDark
    ? {
        bgTop: '#121a14',
        bgBottom: '#18241b',
        cardBg: '#1e2b21',
        subtleBg: '#27362b',
        border: '#344739',
        ink: '#eef5ef',
        muted: '#a4b5a7',
        accent: '#85cf69',
        accentSoft: 'rgba(133, 207, 105, 0.14)',
        holiday: '#f57587',
        holidaySoft: 'rgba(245, 117, 135, 0.14)',
        birthday: '#6ad084',
        birthdaySoft: 'rgba(106, 208, 132, 0.16)',
        personal: '#60cde0',
        moonLit: '#f4e2a1',
        moonDark: '#263429',
      }
    : {
        bgTop: '#f5f6f2',
        bgBottom: '#ebefe5',
        cardBg: '#ffffff',
        subtleBg: '#eef2e8',
        border: '#d6dfd0',
        ink: '#11240a',
        muted: '#4d5d47',
        accent: '#163b06',
        accentSoft: '#e4eee0',
        holiday: '#c42138',
        holidaySoft: '#fce8eb',
        birthday: '#197a3c',
        birthdaySoft: '#e3f4e8',
        personal: '#0e6978',
        moonLit: '#d89b1c',
        moonDark: '#dfe5d9',
      };

  const isHolidayFocus = focusKind === 'holiday' && Boolean(highlightHoliday);
  const isBirthdayFocus = focusKind === 'birthday' && Boolean(highlightBirthday);

  // Measure height dynamically first based on active sections
  let contentHeight = 520;
  if (isHolidayFocus) {
    contentHeight = 600;
    if (includePanchanga) contentHeight += 156;
  } else if (isBirthdayFocus) {
    contentHeight = 620;
    if (includePanchanga) contentHeight += 156;
  } else {
    if (includePanchanga) contentHeight += 156;
    const holidaysSlice = cell.holidays.slice(0, 3);
    if (holidaysSlice.length > 0) contentHeight += 76 + holidaysSlice.length * 64;
    const birthdaysSlice = includeBirthdays ? cell.birthdays.slice(0, 3) : [];
    if (birthdaysSlice.length > 0) contentHeight += 72 + birthdaysSlice.length * 50;
    const remindersSlice = includeReminders ? reminders.slice(0, 3) : [];
    if (remindersSlice.length > 0) contentHeight += 72 + remindersSlice.length * 50;
  }

  const height = Math.max(760, Math.min(1380, contentHeight));
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, colors.bgTop);
  grad.addColorStop(1, colors.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative botanical corner glow
  ctx.save();
  ctx.beginPath();
  ctx.arc(width - 90, 90, 220, 0, Math.PI * 2);
  ctx.fillStyle = isHolidayFocus
    ? colors.holidaySoft
    : isBirthdayFocus
      ? colors.birthdaySoft
      : colors.accentSoft;
  ctx.fill();
  ctx.restore();

  // Outer card frame
  drawRoundedRect(ctx, 32, 32, width - 64, height - 64, 38);
  ctx.fillStyle = colors.cardBg;
  ctx.fill();
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  let cursorY = 82;

  // Brand top bar
  ctx.fillStyle = colors.accent;
  ctx.font = `400 26px "Rozha One", "Noto Sans Devanagari", serif`;
  ctx.fillText('आयुषिक', paddingX, cursorY);

  const bsEraText = isHolidayFocus
    ? script === 'ne'
      ? 'पर्व तथा बिदा · नेपाल'
      : 'Festival & Holiday · Nepal'
    : isBirthdayFocus
      ? script === 'ne'
        ? 'जन्मदिन शुभकामना'
        : 'BS Birthday Reminder'
      : script === 'ne'
        ? 'नेपाली पात्रो · बि.सं.'
        : 'Bikram Sambat · Nepal';
  ctx.fillStyle = colors.muted;
  ctx.font = `600 19px ${BODY_FONT}`;
  const eraWidth = ctx.measureText(bsEraText).width;
  ctx.fillText(bsEraText, width - paddingX - eraWidth, cursorY);

  cursorY += 34;

  // Hairline rule
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(paddingX, cursorY);
  ctx.lineTo(width - paddingX, cursorY);
  ctx.stroke();

  cursorY += 46;

  if (isHolidayFocus && highlightHoliday) {
    const isHolidayOff =
      highlightHoliday.category === 'Public' ||
      highlightHoliday.category === 'Personal' ||
      status.isDayOff;
    const catLabel = getHolidayCategoryLabel(highlightHoliday);
    const pillText = isHolidayOff ? `${catLabel} · Day Off` : catLabel;
    const pillW = ctx.measureText(pillText).width + 36;
    drawRoundedRect(ctx, paddingX, cursorY - 26, pillW, 34, 17);
    ctx.fillStyle = isHolidayOff ? colors.holidaySoft : colors.accentSoft;
    ctx.fill();
    ctx.fillStyle = isHolidayOff ? colors.holiday : colors.accent;
    ctx.font = `700 17px ${BODY_FONT}`;
    ctx.fillText(pillText, paddingX + 18, cursorY - 3);

    cursorY += 62;

    const primaryTitle =
      script === 'ne' && highlightHoliday.titleNe
        ? highlightHoliday.titleNe
        : highlightHoliday.titleEn;
    ctx.fillStyle = colors.ink;
    ctx.font = `800 50px ${DISPLAY_FONT}`;
    const titleLines = wrapLines(ctx, primaryTitle, innerWidth, 2);
    for (const line of titleLines) {
      ctx.fillText(line, paddingX, cursorY);
      cursorY += 58;
    }

    const altTitle =
      script === 'ne' ? highlightHoliday.titleEn : highlightHoliday.titleNe;
    if (altTitle && altTitle !== primaryTitle) {
      ctx.fillStyle = colors.muted;
      ctx.font = `600 26px ${BODY_FONT}`;
      ctx.fillText(altTitle, paddingX, cursorY);
      cursorY += 44;
    } else {
      cursorY += 12;
    }

    drawRoundedRect(ctx, paddingX, cursorY, innerWidth, 92, 22);
    ctx.fillStyle = colors.subtleBg;
    ctx.fill();

    ctx.fillStyle = isHolidayOff ? colors.holiday : colors.accent;
    ctx.font = `800 30px ${DISPLAY_FONT}`;
    ctx.fillText(formatBsDateFull(cell.bs, script), paddingX + 24, cursorY + 40);

    ctx.fillStyle = colors.muted;
    ctx.font = `600 21px ${BODY_FONT}`;
    const wdName = script === 'ne' ? weekday.ne : weekday.en;
    ctx.fillText(`${wdName} · ${formatAdDateFull(cell.ad)}`, paddingX + 24, cursorY + 72);

    cursorY += 118;

    if (highlightHoliday.description) {
      ctx.fillStyle = colors.ink;
      ctx.font = `500 23px ${BODY_FONT}`;
      const descLines = wrapLines(ctx, highlightHoliday.description, innerWidth, 3);
      for (const line of descLines) {
        ctx.fillText(line, paddingX, cursorY);
        cursorY += 34;
      }
      cursorY += 18;
    }
  } else if (isBirthdayFocus && highlightBirthday) {
    const countdown = formatCountdownLabel(highlightBirthday.daysUntil, script);
    const pillW = Math.max(120, ctx.measureText(countdown).width + 38);
    drawRoundedRect(ctx, paddingX, cursorY - 26, pillW, 34, 17);
    ctx.fillStyle = colors.birthdaySoft;
    ctx.fill();
    ctx.fillStyle = colors.birthday;
    ctx.font = `700 17px ${BODY_FONT}`;
    ctx.fillText(countdown, paddingX + 18, cursorY - 3);

    cursorY += 62;

    ctx.fillStyle = colors.ink;
    ctx.font = `800 54px ${DISPLAY_FONT}`;
    const nameLines = wrapLines(ctx, highlightBirthday.name, innerWidth, 2);
    for (const line of nameLines) {
      ctx.fillText(line, paddingX, cursorY);
      cursorY += 62;
    }

    const turningLabel = formatTurningAgeLabel(highlightBirthday.turningAge, script);
    const subParts = [highlightBirthday.relationship, turningLabel].filter(Boolean);
    if (subParts.length > 0) {
      ctx.fillStyle = colors.birthday;
      ctx.font = `700 26px ${BODY_FONT}`;
      ctx.fillText(subParts.join(' · '), paddingX, cursorY);
      cursorY += 46;
    } else {
      cursorY += 12;
    }

    drawRoundedRect(ctx, paddingX, cursorY, innerWidth, 108, 22);
    ctx.fillStyle = colors.subtleBg;
    ctx.fill();

    const birthDateLine = highlightBirthday.bsBirthYear
      ? `${formatDigit(highlightBirthday.bsDay, script)} ${getBsMonthName(highlightBirthday.bsMonth, script)} ${formatDigit(highlightBirthday.bsBirthYear, script)}`
      : `${formatDigit(highlightBirthday.bsDay, script)} ${getBsMonthName(highlightBirthday.bsMonth, script)}`;

    ctx.fillStyle = colors.accent;
    ctx.font = `800 28px ${DISPLAY_FONT}`;
    ctx.fillText(
      script === 'ne' ? `जन्म मिति: ${birthDateLine} बि.सं.` : `BS Birthdate: ${birthDateLine}`,
      paddingX + 24,
      cursorY + 42,
    );

    ctx.fillStyle = colors.muted;
    ctx.font = `600 21px ${BODY_FONT}`;
    ctx.fillText(
      script === 'ne'
        ? `आगामी: ${formatBsDateFull(cell.bs, script)} · ${formatAdDateFull(cell.ad)}`
        : `Celebration: ${formatBsDateFull(cell.bs, script)} BS · ${formatAdDateFull(cell.ad)}`,
      paddingX + 24,
      cursorY + 78,
    );

    cursorY += 132;

    if (highlightBirthday.note) {
      ctx.fillStyle = colors.ink;
      ctx.font = `500 22px ${BODY_FONT}`;
      const noteLines = wrapLines(ctx, highlightBirthday.note, innerWidth, 2);
      for (const line of noteLines) {
        ctx.fillText(line, paddingX, cursorY);
        cursorY += 32;
      }
      cursorY += 16;
    }
  } else {
    // Hero date block (Weekday + optional Day Off pill + Big Day Number + Month/Year + AD Date)
    const dayColor =
      status.isNationalHoliday || status.isSaturdayOff
        ? colors.holiday
        : colors.accent;

    ctx.fillStyle = status.isDayOff ? dayColor : colors.muted;
    ctx.font = `700 24px ${BODY_FONT}`;
    const wdText = script === 'ne' ? `${weekday.ne} · ${weekday.en}` : `${weekday.en} · ${weekday.ne}`;
    ctx.fillText(wdText, paddingX, cursorY);

    if (status.shortLabel) {
      const labelW = ctx.measureText(status.shortLabel).width + 32;
      drawRoundedRect(ctx, width - paddingX - labelW, cursorY - 26, labelW, 34, 17);
      ctx.fillStyle = status.isNationalHoliday || status.isSaturdayOff ? colors.holidaySoft : colors.accentSoft;
      ctx.fill();
      ctx.fillStyle = status.isNationalHoliday || status.isSaturdayOff ? colors.holiday : colors.accent;
      ctx.font = `700 17px ${BODY_FONT}`;
      const pillTextW = ctx.measureText(status.shortLabel).width;
      ctx.fillText(status.shortLabel, width - paddingX - labelW + (labelW - pillTextW) / 2, cursorY - 3);
    }

    cursorY += 108;

    // Oversized BS Day + Month & Year
    const dayText = formatDigit(cell.bs.day, script);
    ctx.fillStyle = dayColor;
    ctx.font = `800 112px ${DISPLAY_FONT}`;
    ctx.fillText(dayText, paddingX - 4, cursorY);

    const dayWidth = ctx.measureText(dayText).width;
    const monthText = getBsMonthName(cell.bs.month, script === 'ne' ? 'ne' : 'en');
    const yearText = formatDigit(cell.bs.year, script);

    ctx.fillStyle = colors.ink;
    ctx.font = `800 44px ${DISPLAY_FONT}`;
    ctx.fillText(`${monthText} ${yearText}`, paddingX + dayWidth + 28, cursorY - 40);

    ctx.fillStyle = colors.muted;
    ctx.font = `500 24px ${BODY_FONT}`;
    const altBs = formatBsDateFull(cell.bs, script === 'ne' ? 'en' : 'ne');
    ctx.fillText(`${formatAdDateFull(cell.ad)}  ·  ${altBs}`, paddingX + dayWidth + 28, cursorY - 2);

    cursorY += 48;
  }

  // Panchanga strip (optional for Date, Holiday, Birthday cards)
  if (includePanchanga) {
    drawRoundedRect(ctx, paddingX, cursorY, innerWidth, 128, 24);
    ctx.fillStyle = colors.subtleBg;
    ctx.fill();

    drawMoonGlyph(
      ctx,
      paddingX + 54,
      cursorY + 64,
      26,
      panchanga.moonPhaseAngle,
      colors.moonLit,
      colors.moonDark,
      colors.border,
    );

    ctx.fillStyle = colors.ink;
    ctx.font = `700 25px ${DISPLAY_FONT}`;
    ctx.fillText(formatTithiSummary(panchanga, script), paddingX + 102, cursorY + 46);

    ctx.fillStyle = colors.muted;
    ctx.font = `500 20px ${BODY_FONT}`;
    const nakText = script === 'ne'
      ? `${panchanga.nakshatraNe} नक्षत्र · ${panchanga.yogaNe} योग · ${formatNepalSambat(panchanga.nepalSambatYear, 'ne')}`
      : `${panchanga.nakshatraEn} Nakshatra · ${panchanga.yogaEn} Yoga · ${formatNepalSambat(panchanga.nepalSambatYear, 'en')}`;
    ctx.fillText(nakText, paddingX + 102, cursorY + 79);

    const sunText = script === 'ne'
      ? `सूर्योदय ${panchanga.sunriseNe} · सूर्यास्त ${panchanga.sunsetNe}`
      : `Sunrise ${panchanga.sunriseEn} · Sunset ${panchanga.sunsetEn}`;
    ctx.font = `500 18px ${BODY_FONT}`;
    ctx.fillText(sunText, paddingX + 102, cursorY + 108);

    cursorY += 156;
  }

  if (!isHolidayFocus && !isBirthdayFocus) {
    const holidaysSlice = cell.holidays.slice(0, 3);
    const birthdaysSlice = includeBirthdays ? cell.birthdays.slice(0, 3) : [];
    const remindersSlice = includeReminders ? reminders.slice(0, 3) : [];

    // Holidays section
    if (holidaysSlice.length > 0) {
      ctx.fillStyle = colors.muted;
      ctx.font = `700 18px ${BODY_FONT}`;
      ctx.fillText(
        script === 'ne' ? 'पर्व तथा बिदा · HOLIDAYS & OBSERVANCES' : 'HOLIDAYS & OBSERVANCES',
        paddingX,
        cursorY + 12,
      );
      cursorY += 28;

      for (const h of holidaysSlice) {
        drawRoundedRect(ctx, paddingX, cursorY, innerWidth, 56, 16);
        ctx.fillStyle = colors.holidaySoft;
        ctx.fill();

        ctx.fillStyle = colors.holiday;
        ctx.beginPath();
        ctx.arc(paddingX + 24, cursorY + 28, 6, 0, Math.PI * 2);
        ctx.fill();

        const title = script === 'ne' && h.titleNe ? h.titleNe : h.titleEn;
        const sub = script === 'ne' ? h.titleEn : h.titleNe;
        ctx.fillStyle = colors.ink;
        ctx.font = `700 22px ${BODY_FONT}`;
        const line = sub ? `${title} · ${sub}` : title;
        const wrapped = wrapLines(ctx, line, innerWidth - 60, 1);
        ctx.fillText(wrapped[0] ?? title, paddingX + 44, cursorY + 36);
        cursorY += 66;
      }
      cursorY += 12;
    }

    // Birthdays section
    if (birthdaysSlice.length > 0) {
      ctx.fillStyle = colors.muted;
      ctx.font = `700 18px ${BODY_FONT}`;
      ctx.fillText(script === 'ne' ? 'जन्मदिन · BIRTHDAYS' : 'BIRTHDAYS', paddingX, cursorY + 12);
      cursorY += 28;

      for (const b of birthdaysSlice) {
        const age = computeTurningAge(b.bsBirthYear, cell.bs.year);
        const ageText = formatTurningAgeLabel(age, script);
        const label = ageText ? `${b.name} · ${ageText}` : b.name;
        ctx.fillStyle = colors.birthday;
        ctx.beginPath();
        ctx.arc(paddingX + 12, cursorY + 18, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = colors.ink;
        ctx.font = `600 22px ${BODY_FONT}`;
        ctx.fillText(wrapLines(ctx, label, innerWidth - 40, 1)[0] ?? label, paddingX + 30, cursorY + 26);
        cursorY += 44;
      }
      cursorY += 16;
    }

    // Reminders section
    if (remindersSlice.length > 0) {
      ctx.fillStyle = colors.muted;
      ctx.font = `700 18px ${BODY_FONT}`;
      ctx.fillText(script === 'ne' ? 'रिमाइन्डर · REMINDERS' : 'REMINDERS', paddingX, cursorY + 12);
      cursorY += 28;

      for (const r of remindersSlice) {
        const t = formatReminderTime(r.time, script);
        const label = t ? `${r.title} (${t})` : r.title;
        ctx.fillStyle = colors.personal;
        ctx.beginPath();
        ctx.arc(paddingX + 12, cursorY + 18, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = colors.ink;
        ctx.font = `600 22px ${BODY_FONT}`;
        ctx.fillText(wrapLines(ctx, label, innerWidth - 40, 1)[0] ?? label, paddingX + 30, cursorY + 26);
        cursorY += 44;
      }
    }
  }

  // Footer
  const footerY = height - 68;
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(paddingX, footerY - 34);
  ctx.lineTo(width - paddingX, footerY - 34);
  ctx.stroke();

  ctx.fillStyle = colors.muted;
  ctx.font = `600 19px ${BODY_FONT}`;
  ctx.fillText('Offline BS Patro · Kathmandu (UTC+05:45)', paddingX, footerY);

  const badgeText = formatBsDateFull(cell.bs, script);
  const badgeW = ctx.measureText(badgeText).width;
  ctx.fillStyle = colors.accent;
  ctx.font = `700 19px ${DISPLAY_FONT}`;
  ctx.fillText(badgeText, width - paddingX - badgeW, footerY);
}
