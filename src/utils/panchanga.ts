import type { AdDate, BsDate, DigitScript } from '../types/calendar';
import { formatDigit } from './bsCalendar';

export type Paksha = 'shukla' | 'krishna';
export type SpecialLunarBadge = 'purnima' | 'amavasya' | 'ekadashi' | null;

export interface PanchangaInfo {
  tithiNumber: number; // 1-30 (1-15 Shukla, 16-30 Krishna)
  tithiInPaksha: number; // 1-15
  paksha: Paksha;
  pakshaEn: string;
  pakshaNe: string;
  tithiNameEn: string;
  tithiNameNe: string;
  nakshatraIndex: number; // 0-26
  nakshatraEn: string;
  nakshatraNe: string;
  yogaIndex: number; // 0-26
  yogaEn: string;
  yogaNe: string;
  karanaIndex: number; // 0-10
  karanaEn: string;
  karanaNe: string;
  lunarMonthEn: string;
  lunarMonthNe: string;
  nepalSambatYear: number;
  moonPhaseAngle: number; // 0-360 deg (0 = New, 180 = Full)
  illuminationPct: number; // 0-100
  sunriseEn: string;
  sunriseNe: string;
  sunsetEn: string;
  sunsetNe: string;
  isEkadashi: boolean;
  isPurnima: boolean;
  isAmavasya: boolean;
  specialBadge: SpecialLunarBadge;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const KATHMANDU_LAT = 27.7172;
const KATHMANDU_LON = 85.324;
const NPT_OFFSET_HOURS = 5.75; // UTC+05:45

const TITHI_NAMES_1_TO_14 = [
  { en: 'Pratipada', ne: 'प्रतिपदा' },
  { en: 'Dwitiya', ne: 'द्वितीया' },
  { en: 'Tritiya', ne: 'तृतीया' },
  { en: 'Chaturthi', ne: 'चतुर्थी' },
  { en: 'Panchami', ne: 'पञ्चमी' },
  { en: 'Shashthi', ne: 'षष्ठी' },
  { en: 'Saptami', ne: 'सप्तमी' },
  { en: 'Ashtami', ne: 'अष्टमी' },
  { en: 'Navami', ne: 'नवमी' },
  { en: 'Dashami', ne: 'दशमी' },
  { en: 'Ekadashi', ne: 'एकादशी' },
  { en: 'Dwadashi', ne: 'द्वादशी' },
  { en: 'Trayodashi', ne: 'त्रयोदशी' },
  { en: 'Chaturdashi', ne: 'चतुर्दशी' },
] as const;

export const NAKSHATRAS = [
  { en: 'Ashwini', ne: 'अश्विनी' },
  { en: 'Bharani', ne: 'भरणी' },
  { en: 'Krittika', ne: 'कृत्तिका' },
  { en: 'Rohini', ne: 'रोहिणी' },
  { en: 'Mrigashira', ne: 'मृगशिरा' },
  { en: 'Ardra', ne: 'आर्द्रा' },
  { en: 'Punarvasu', ne: 'पुनर्वसु' },
  { en: 'Pushya', ne: 'पुष्य' },
  { en: 'Ashlesha', ne: 'आश्लेषा' },
  { en: 'Magha', ne: 'मघा' },
  { en: 'Purva Phalguni', ne: 'पूर्वफाल्गुनी' },
  { en: 'Uttara Phalguni', ne: 'उत्तरफाल्गुनी' },
  { en: 'Hasta', ne: 'हस्त' },
  { en: 'Chitra', ne: 'चित्रा' },
  { en: 'Swati', ne: 'स्वाती' },
  { en: 'Vishakha', ne: 'विशाखा' },
  { en: 'Anuradha', ne: 'अनुराधा' },
  { en: 'Jyeshtha', ne: 'ज्येष्ठा' },
  { en: 'Mula', ne: 'मूल' },
  { en: 'Purva Ashadha', ne: 'पूर्वाषाढा' },
  { en: 'Uttara Ashadha', ne: 'उत्तराषाढा' },
  { en: 'Shravana', ne: 'श्रवण' },
  { en: 'Dhanishta', ne: 'धनिष्ठा' },
  { en: 'Shatabhisha', ne: 'शतभिषा' },
  { en: 'Purva Bhadrapada', ne: 'पूर्वभाद्रपदा' },
  { en: 'Uttara Bhadrapada', ne: 'उत्तरभाद्रपदा' },
  { en: 'Revati', ne: 'रेवती' },
] as const;

export const YOGAS = [
  { en: 'Vishkambha', ne: 'विष्कम्भ' },
  { en: 'Priti', ne: 'प्रीति' },
  { en: 'Ayushman', ne: 'आयुष्मान्' },
  { en: 'Saubhagya', ne: 'सौभाग्य' },
  { en: 'Shobhana', ne: 'शोभन' },
  { en: 'Atiganda', ne: 'अतिगण्ड' },
  { en: 'Sukarma', ne: 'सुकर्मा' },
  { en: 'Dhriti', ne: 'धृति' },
  { en: 'Shoola', ne: 'शूल' },
  { en: 'Ganda', ne: 'गण्ड' },
  { en: 'Vriddhi', ne: 'वृद्धि' },
  { en: 'Dhruva', ne: 'ध्रुव' },
  { en: 'Vyaghata', ne: 'व्याघात' },
  { en: 'Harshana', ne: 'हर्षण' },
  { en: 'Vajra', ne: 'वज्र' },
  { en: 'Siddhi', ne: 'सिद्धि' },
  { en: 'Vyatipata', ne: 'व्यतीपात' },
  { en: 'Variyan', ne: 'वरीयान्' },
  { en: 'Parigha', ne: 'परिघ' },
  { en: 'Shiva', ne: 'शिव' },
  { en: 'Siddha', ne: 'सिद्ध' },
  { en: 'Sadhya', ne: 'साध्य' },
  { en: 'Shubha', ne: 'शुभ' },
  { en: 'Shukla', ne: 'शुक्ल' },
  { en: 'Brahma', ne: 'ब्रह्म' },
  { en: 'Indra', ne: 'इन्द्र' },
  { en: 'Vaidhriti', ne: 'वैधृति' },
] as const;

const KARANAS = [
  { en: 'Bava', ne: 'बव' }, // 0
  { en: 'Balava', ne: 'बालव' }, // 1
  { en: 'Kaulava', ne: 'कौलव' }, // 2
  { en: 'Taitila', ne: 'तैतिल' }, // 3
  { en: 'Garaja', ne: 'गर' }, // 4
  { en: 'Vanija', ne: 'वणिज' }, // 5
  { en: 'Vishti', ne: 'विष्टि (भद्रा)' }, // 6
  { en: 'Shakuni', ne: 'शकुनि' }, // 7
  { en: 'Chatushpada', ne: 'चतुष्पाद' }, // 8
  { en: 'Naga', ne: 'नाग' }, // 9
  { en: 'Kimstughna', ne: 'किंस्तुघ्न' }, // 10
] as const;

// Rashi index (0 = Aries/Mesha .. 11 = Pisces/Meena) maps to Purnimanta lunar month
// when Sun occupies that sidereal sign during Shukla/Amanta new moon.
const LUNAR_MONTHS_BY_RASHI = [
  { en: 'Baisakh', ne: 'वैशाख' }, // 0: Mesha (Sun in Aries -> Baisakh)
  { en: 'Jestha', ne: 'जेठ' }, // 1: Vrishabha
  { en: 'Asar', ne: 'असार' }, // 2: Mithuna
  { en: 'Shrawan', ne: 'श्रावण' }, // 3: Karka
  { en: 'Bhadra', ne: 'भाद्र' }, // 4: Simha
  { en: 'Ashwin', ne: 'आश्विन' }, // 5: Kanya
  { en: 'Kartik', ne: 'कार्तिक' }, // 6: Tula
  { en: 'Mangsir', ne: 'मार्गशीर्ष' }, // 7: Vrishchika
  { en: 'Poush', ne: 'पौष' }, // 8: Dhanu
  { en: 'Magh', ne: 'माघ' }, // 9: Makara
  { en: 'Falgun', ne: 'फाल्गुन' }, // 10: Kumbha
  { en: 'Chaitra', ne: 'चैत्र' }, // 11: Meena
] as const;

function normalizeDeg(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

function sinD(deg: number): number {
  return Math.sin(deg * DEG2RAD);
}

function cosD(deg: number): number {
  return Math.cos(deg * DEG2RAD);
}

function adToJulianDay(ad: AdDate, utHours = 0): number {
  let y = ad.year;
  let m = ad.month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  const dayFraction = ad.day + utHours / 24;
  return (
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    dayFraction +
    b -
    1524.5
  );
}

/**
 * Lahiri (Chitrapaksha) Ayanamsa in degrees for Julian centuries T from J2000.0.
 */
function getLahiriAyanamsa(t: number): number {
  return 23.85708 + 1.3969713 * t;
}

/**
 * Apparent tropical ecliptic longitude of the Sun (Meeus Ch. 25, ~0.01 deg precision).
 */
function getSolarLongitude(jd: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  const l0 = normalizeDeg(280.46646 + 36000.76983 * t + 0.0003032 * t * t);
  const m = normalizeDeg(357.52911 + 35999.05029 * t - 0.0001537 * t * t);
  const c =
    (1.914602 - 0.004817 * t - 0.000014 * t * t) * sinD(m) +
    (0.019993 - 0.000101 * t) * sinD(2 * m) +
    0.000289 * sinD(3 * m);
  const trueLon = l0 + c;
  const omega = 125.04 - 1934.136 * t;
  const apparentLon = trueLon - 0.00569 - 0.00478 * sinD(omega);
  return normalizeDeg(apparentLon);
}

/**
 * Apparent tropical ecliptic longitude of the Moon (Meeus Ch. 47 main terms).
 */
function getLunarLongitude(jd: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  const t2 = t * t;
  const t3 = t2 * t;
  const t4 = t3 * t;

  const lp = normalizeDeg(
    218.3164477 +
      481267.88123421 * t -
      0.0015786 * t2 +
      t3 / 538841 -
      t4 / 65194000,
  );
  const d = normalizeDeg(
    297.8501921 +
      445267.1114034 * t -
      0.0018819 * t2 +
      t3 / 545868 -
      t4 / 113065000,
  );
  const m = normalizeDeg(
    357.5291092 + 35999.0502909 * t - 0.0001536 * t2 + t3 / 24490000,
  );
  const mp = normalizeDeg(
    134.9633964 +
      477198.8675055 * t +
      0.0087414 * t2 +
      t3 / 69699 -
      t4 / 14712000,
  );
  const f = normalizeDeg(
    93.272095 +
      483202.0175233 * t -
      0.0036539 * t2 -
      t3 / 3526000 +
      t4 / 863310000,
  );

  const a1 = normalizeDeg(119.75 + 131.849 * t);
  const a2 = normalizeDeg(53.09 + 479264.29 * t);
  const e = 1 - 0.002516 * t - 0.0000074 * t2;
  const e2 = e * e;

  let sigmaL =
    6288774 * sinD(mp) +
    1274027 * sinD(2 * d - mp) +
    658314 * sinD(2 * d) +
    213618 * sinD(2 * mp) -
    185116 * e * sinD(m) -
    114332 * sinD(2 * f) +
    58793 * sinD(2 * d - 2 * mp) +
    57066 * e * sinD(2 * d - m - mp) +
    53322 * sinD(2 * d + mp) +
    45758 * e * sinD(2 * d - m) -
    40923 * e * sinD(m - mp) -
    34720 * sinD(d) -
    30383 * e * sinD(m + mp) +
    15327 * sinD(2 * d - 2 * f) -
    12528 * sinD(mp + 2 * f) +
    10980 * sinD(mp - 2 * f) +
    10675 * sinD(4 * d - mp) +
    10034 * sinD(3 * mp) +
    8548 * sinD(4 * d - 2 * mp) -
    7888 * e * sinD(2 * d + m - mp) -
    6766 * e * sinD(2 * d + m) -
    5163 * sinD(d - mp) +
    4987 * e * sinD(d + m) +
    4036 * e * sinD(2 * d - m + mp) +
    3994 * sinD(2 * d + 2 * mp) +
    3861 * sinD(4 * d) +
    3665 * sinD(2 * d - 3 * mp) -
    2689 * e * sinD(m - 2 * mp) -
    2602 * sinD(2 * d - mp + 2 * f) +
    2390 * e * sinD(2 * d - m - 2 * mp) -
    2348 * sinD(d + mp) +
    2236 * e2 * sinD(2 * d - 2 * m) -
    2120 * e * sinD(m + 2 * mp) -
    2069 * e2 * sinD(2 * m) +
    2048 * e2 * sinD(2 * d - 2 * m - mp) -
    1773 * sinD(2 * d + mp - 2 * f) -
    1595 * sinD(2 * d + 2 * f) +
    1215 * e * sinD(4 * d - m - mp) -
    1110 * sinD(2 * mp + 2 * f) -
    892 * sinD(3 * d - mp) -
    810 * e * sinD(2 * d + m + mp) +
    759 * e * sinD(4 * d - m - 2 * mp) -
    713 * e2 * sinD(2 * m - mp) -
    700 * e2 * sinD(2 * d + 2 * m - mp) +
    691 * e * sinD(2 * d + m - 2 * mp) +
    596 * e * sinD(2 * d - m - 2 * f) +
    549 * sinD(4 * d + mp) +
    537 * sinD(4 * mp) +
    520 * e * sinD(4 * d - m) -
    487 * sinD(d - 2 * mp) -
    399 * e * sinD(2 * d + m - 2 * f) -
    381 * sinD(2 * mp - 2 * f) +
    351 * e * sinD(d + m + mp) -
    340 * sinD(3 * d - 2 * mp) +
    330 * sinD(4 * d - 3 * mp) +
    327 * e * sinD(2 * d - m + 2 * mp) -
    323 * e2 * sinD(2 * m + mp) +
    299 * e * sinD(d + m - mp) +
    294 * sinD(2 * d + 3 * mp);

  // Additional Venus/Jupiter nutation corrections
  sigmaL += 3958 * sinD(a1) + 1962 * sinD(lp - f) + 318 * sinD(a2);

  // Nutation in longitude (delta Psi) ~ -17.20" sin(Omega) -> -0.00478 * sinD(Omega)
  const omega = 125.04452 - 1934.136261 * t;
  const deltaPsiDeg = (-17.2 * sinD(omega) - 1.32 * sinD(2 * lp)) / 3600;

  return normalizeDeg(lp + sigmaL / 1_000_000 + deltaPsiDeg);
}

function formatNptClock(localMinutesFromMidnight: number): { en: string; ne: string } {
  const clamped = ((Math.round(localMinutesFromMidnight) % 1440) + 1440) % 1440;
  const h24 = Math.floor(clamped / 60);
  const mins = clamped % 60;
  const suffixEn = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const timeText = `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  return {
    en: `${timeText} ${suffixEn}`,
    ne: formatDigit(timeText, 'ne'),
  };
}

/**
 * Computes approximate upper-limb refraction-adjusted sunrise & sunset at Kathmandu
 * (27.7172° N, 85.3240° E, UTC+05:45) using NOAA solar geometry.
 */
function computeKathmanduSunTimes(ad: AdDate): {
  sunriseUtHours: number;
  sunriseEn: string;
  sunriseNe: string;
  sunsetEn: string;
  sunsetNe: string;
} {
  const jdNoon = adToJulianDay(ad, 12 - NPT_OFFSET_HOURS);
  const t = (jdNoon - 2451545.0) / 36525.0;

  const l0 = normalizeDeg(280.46646 + t * (36000.76983 + 0.0003032 * t));
  const m = normalizeDeg(357.52911 + t * (35999.05029 - 0.0001537 * t));
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);

  const c =
    sinD(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    sinD(2 * m) * (0.019993 - 0.000101 * t) +
    sinD(3 * m) * 0.000289;
  const trueLon = l0 + c;
  const omega = 125.04 - 1934.136 * t;
  const lambda = trueLon - 0.00569 - 0.00478 * sinD(omega);

  const obliq0 =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliqCorr = obliq0 + 0.00256 * cosD(omega);

  const sinDecl = sinD(obliqCorr) * sinD(lambda);
  const declRad = Math.asin(Math.max(-1, Math.min(1, sinDecl)));

  const y = Math.tan((obliqCorr / 2) * DEG2RAD) ** 2;
  const eqOfTimeMin =
    4 *
    RAD2DEG *
    (y * sinD(2 * l0) -
      2 * e * sinD(m) +
      4 * e * y * sinD(m) * cosD(2 * l0) -
      0.5 * y * y * sinD(4 * l0) -
      1.25 * e * e * sinD(2 * m));

  const cosHa =
    cosD(90.833) / (cosD(KATHMANDU_LAT) * Math.cos(declRad)) -
    Math.tan(KATHMANDU_LAT * DEG2RAD) * Math.tan(declRad);
  const clampedCosHa = Math.max(-1, Math.min(1, cosHa));
  const haDeg = Math.acos(clampedCosHa) * RAD2DEG;

  const solarNoonMinNpt =
    720 - 4 * KATHMANDU_LON - eqOfTimeMin + NPT_OFFSET_HOURS * 60;
  const sunriseMinNpt = solarNoonMinNpt - haDeg * 4;
  const sunsetMinNpt = solarNoonMinNpt + haDeg * 4;

  const sunriseClock = formatNptClock(sunriseMinNpt);
  const sunsetClock = formatNptClock(sunsetMinNpt);

  return {
    sunriseUtHours: sunriseMinNpt / 60 - NPT_OFFSET_HOURS,
    sunriseEn: sunriseClock.en,
    sunriseNe: sunriseClock.ne,
    sunsetEn: sunsetClock.en,
    sunsetNe: sunsetClock.ne,
  };
}

function getKaranaForHalfTithi(halfTithiIndex: number): (typeof KARANAS)[number] {
  // 0..59 half-tithis per synodic month:
  // 0 = Kimstughna (first half of Shukla Pratipada)
  // 1..56 cycle Bava(0)..Vishti(6) 8 times
  // 57 = Shakuni, 58 = Chatushpada, 59 = Naga
  if (halfTithiIndex === 0) return KARANAS[10];
  if (halfTithiIndex === 57) return KARANAS[7];
  if (halfTithiIndex === 58) return KARANAS[8];
  if (halfTithiIndex === 59) return KARANAS[9];
  return KARANAS[(halfTithiIndex - 1) % 7];
}

function getTithiName(tithiNumber: number): { en: string; ne: string } {
  if (tithiNumber === 15) return { en: 'Purnima', ne: 'पूर्णिमा' };
  if (tithiNumber === 30) return { en: 'Amavasya', ne: 'औंसी' };
  const inPaksha = tithiNumber <= 15 ? tithiNumber : tithiNumber - 15;
  return TITHI_NAMES_1_TO_14[Math.max(0, Math.min(13, inPaksha - 1))];
}

function deriveLunarMonth(
  sunSiderealLon: number,
  tithiNumber: number,
  bs?: BsDate,
): { en: string; ne: string } {
  // Amanta lunar month corresponds to the Sun's sidereal sign at New Moon.
  // In Purnimanta tradition (standard in Nepal), Krishna Paksha starts the NEXT month's name
  // right after Purnima.
  // Calculate approximate solar sign at the start of the current Shukla/Krishna span:
  const daysSinceNewMoon = ((tithiNumber - 1) * 29.530588) / 30;
  const sunLonAtLastAmavasya = normalizeDeg(sunSiderealLon - daysSinceNewMoon * 0.9856);
  // Amavasya in Aries (0..30) ends Chaitra / starts Shukla Baisakh.
  // Wait: At Buddha Jayanti (Purnima of Baisakh), Sun is in late Mesha (~15-30 deg) or early Vrishabha.
  // Actually, Mesha Sankranti (Baisakh 1) occurs when Sun enters sidereal Mesha (0 deg)!
  // Baisakh Shukla falls when New Moon happened in Meena (11) or early Mesha (0) -> wait:
  // Chaitra Shukla Pratipada = New Moon in Meena (Sun ~330..360 deg).
  // Baisakh Shukla Pratipada = New Moon in Mesha (Sun ~0..30 deg).
  // Kartik Shukla Pratipada = New Moon in Tula (Sun ~180..210 deg).
  // Let's double-check 2083 Ashwin/Kartik:
  // 2026-10-11 (Ashwin 25) is Ghatasthapana (Ashwin Shukla Pratipada) -> Sun at ~173 deg (late Kanya -> index 5 = Ashwin)!
  // 2026-11-09 (Kartik 23) is Laxmi Puja (Kartik Krishna Amavasya) -> Sun at ~202 deg (Tula -> index 6 = Kartik)!
  // 2026-11-11 (Kartik 25) is Bhai Tika (Kartik Shukla Dwitiya) -> Last Amavasya was in Tula -> index 6 = Kartik!
  // 2026-12-24 (Poush 9) is Yomari Punhi -> Mangsir Purnima! Sun at Dec 24 is ~248 deg (Dhanu -> index 8),
  //   14 days earlier on New Moon Sun was ~234 deg (Vrishchika -> index 7 = Mangsir)!
  // In Purnimanta, Krishna Paksha (tithi 16..30) shares the name of the UPCOMING Shukla month:
  // e.g., right after Mangsir Purnima, Poush Krishna Pratipada begins (~Dec 25 -> Sun at New Moon ~14 days ahead in Dhanu = index 8 = Poush!).
  const amantaRashiIdx = Math.floor(sunLonAtLastAmavasya / 30) % 12;
  const purnimantaRashiIdx = tithiNumber <= 15 ? amantaRashiIdx : (amantaRashiIdx + 1) % 12;
  const candidate = LUNAR_MONTHS_BY_RASHI[purnimantaRashiIdx];

  // Ensure sensible fallback if called without anomalies
  if (!candidate && bs) {
    return LUNAR_MONTHS_BY_RASHI[(bs.month - 1) % 12];
  }
  return candidate;
}

function deriveNepalSambatYear(
  ad: AdDate,
  lunarMonthEn: string,
  paksha: Paksha,
  bs?: BsDate,
): number {
  // Nepal Sambat transitions at Kartik Shukla Pratipada (Mha Puja).
  // Anchor: Nov 2026 (Kartik Shukla Pratipada 2083 BS) begins NS 1147.
  // Before Kartik Shukla Pratipada in AD year Y (Jan..Oct/Nov), NS = Y - 880.
  // From Kartik Shukla Pratipada through Dec 31 of AD year Y, NS = Y - 879.
  if (bs) {
    if (bs.month >= 8) {
      // Mangsir through Chaitra (Nov..Apr): if Jan-Apr (new AD year), ad.year - 880; if Nov-Dec, ad.year - 879.
      return bs.year - 936;
    }
    if (bs.month <= 6) {
      return bs.year - 937;
    }
    // Month 7 (Kartik BS):
    // Transitions cleanly when lunarMonthEn is Kartik and paksha is shukla (or lunar month already Mangsir)
    if (lunarMonthEn === 'Mangsir' || (lunarMonthEn === 'Kartik' && paksha === 'shukla')) {
      return bs.year - 936;
    }
    return bs.year - 937;
  }

  // Pure AD fallback
  if (ad.month === 11 && (lunarMonthEn === 'Kartik' && paksha === 'shukla' || lunarMonthEn === 'Mangsir')) {
    return ad.year - 879;
  }
  if (ad.month === 10 && lunarMonthEn === 'Kartik' && paksha === 'shukla') {
    return ad.year - 879;
  }
  if (ad.month === 12) {
    return ad.year - 879;
  }
  return ad.year - 880;
}

const PANCHANGA_CACHE = new Map<string, PanchangaInfo>();

/**
 * Computes complete offline Nepali Panchanga for a given AD date (and optional BS date)
 * evaluated at Kathmandu sunrise (27.7172° N, 85.3240° E, UTC+05:45) using Lahiri Ayanamsa.
 */
export function getPanchangaForDate(ad: AdDate, bs?: BsDate): PanchangaInfo {
  const cacheKey = `${ad.year}-${ad.month}-${ad.day}|${bs ? `${bs.year}-${bs.month}` : ''}`;
  const cached = PANCHANGA_CACHE.get(cacheKey);
  if (cached) return cached;

  const sunTimes = computeKathmanduSunTimes(ad);
  const jdSunrise = adToJulianDay(ad, sunTimes.sunriseUtHours);
  const t = (jdSunrise - 2451545.0) / 36525.0;
  const ayanamsa = getLahiriAyanamsa(t);

  const sunTropical = getSolarLongitude(jdSunrise);
  const moonTropical = getLunarLongitude(jdSunrise);

  const sunSidereal = normalizeDeg(sunTropical - ayanamsa);
  const moonSidereal = normalizeDeg(moonTropical - ayanamsa);

  // Moon-Sun elongation (invariant to ayanamsa)
  const diff = normalizeDeg(moonTropical - sunTropical);

  // Tithi (1..30, each 12 degrees)
  const tithiNumber = Math.min(30, Math.floor(diff / 12) + 1);
  const paksha: Paksha = tithiNumber <= 15 ? 'shukla' : 'krishna';
  const tithiInPaksha = paksha === 'shukla' ? tithiNumber : tithiNumber - 15;
  const tithiName = getTithiName(tithiNumber);

  // Nakshatra (0..26, each 360/27 = 13.3333... degrees of sidereal Moon)
  const nakshatraIndex = Math.floor((moonSidereal * 27) / 360) % 27;
  const nakshatra = NAKSHATRAS[nakshatraIndex];

  // Yoga (0..26, sum of sidereal Sun + Moon divided by 13.3333... deg)
  const yogaIndex = Math.floor((normalizeDeg(sunSidereal + moonSidereal) * 27) / 360) % 27;
  const yoga = YOGAS[yogaIndex];

  // Karana (0..59 half-tithis)
  const halfTithiIndex = Math.min(59, Math.floor(diff / 6));
  const karana = getKaranaForHalfTithi(halfTithiIndex);
  const karanaIndex = KARANAS.indexOf(karana);

  const lunarMonth = deriveLunarMonth(sunSidereal, tithiNumber, bs);
  const nepalSambatYear = deriveNepalSambatYear(ad, lunarMonth.en, paksha, bs);

  const illuminationPct = Math.round(((1 - Math.cos(diff * DEG2RAD)) / 2) * 100);
  const isEkadashi = tithiNumber === 11 || tithiNumber === 26;
  const isPurnima = tithiNumber === 15;
  const isAmavasya = tithiNumber === 30;
  const specialBadge: SpecialLunarBadge = isPurnima
    ? 'purnima'
    : isAmavasya
      ? 'amavasya'
      : isEkadashi
        ? 'ekadashi'
        : null;

  const info: PanchangaInfo = {
    tithiNumber,
    tithiInPaksha,
    paksha,
    pakshaEn: paksha === 'shukla' ? 'Shukla Paksha' : 'Krishna Paksha',
    pakshaNe: paksha === 'shukla' ? 'शुक्ल पक्ष' : 'कृष्ण पक्ष',
    tithiNameEn: tithiName.en,
    tithiNameNe: tithiName.ne,
    nakshatraIndex,
    nakshatraEn: nakshatra.en,
    nakshatraNe: nakshatra.ne,
    yogaIndex,
    yogaEn: yoga.en,
    yogaNe: yoga.ne,
    karanaIndex: karanaIndex >= 0 ? karanaIndex : 0,
    karanaEn: karana.en,
    karanaNe: karana.ne,
    lunarMonthEn: lunarMonth.en,
    lunarMonthNe: lunarMonth.ne,
    nepalSambatYear,
    moonPhaseAngle: diff,
    illuminationPct,
    sunriseEn: sunTimes.sunriseEn,
    sunriseNe: sunTimes.sunriseNe,
    sunsetEn: sunTimes.sunsetEn,
    sunsetNe: sunTimes.sunsetNe,
    isEkadashi,
    isPurnima,
    isAmavasya,
    specialBadge,
  };

  if (PANCHANGA_CACHE.size >= 1500) {
    const oldest = PANCHANGA_CACHE.keys().next().value;
    if (oldest !== undefined) PANCHANGA_CACHE.delete(oldest);
  }
  PANCHANGA_CACHE.set(cacheKey, info);
  return info;
}

export function formatTithiSummary(info: PanchangaInfo, script: DigitScript): string {
  if (script === 'ne') {
    return `${info.lunarMonthNe} ${info.pakshaNe} ${info.tithiNameNe}`;
  }
  return `${info.lunarMonthEn} ${info.paksha === 'shukla' ? 'Shukla' : 'Krishna'} ${info.tithiNameEn}`;
}

export function formatTithiShort(info: PanchangaInfo, script: DigitScript): string {
  if (script === 'ne') {
    if (info.isPurnima) return 'पूर्णिमा';
    if (info.isAmavasya) return 'औंसी';
    return `${info.paksha === 'shukla' ? 'शुक्ल' : 'कृष्ण'} ${info.tithiNameNe}`;
  }
  if (info.isPurnima) return 'Purnima';
  if (info.isAmavasya) return 'Amavasya';
  return `${info.paksha === 'shukla' ? 'Shukla' : 'Krishna'} ${info.tithiNameEn}`;
}

export function formatNepalSambat(nsYear: number, script: DigitScript): string {
  return script === 'ne' ? `ने.सं. ${formatDigit(nsYear, 'ne')}` : `NS ${nsYear}`;
}

export function getSpecialLunarBadgeLabel(
  badge: SpecialLunarBadge,
  script: DigitScript,
): string | null {
  if (!badge) return null;
  if (script === 'ne') {
    if (badge === 'purnima') return 'पूर्णिमा';
    if (badge === 'amavasya') return 'औंसी';
    return 'एकादशी';
  }
  if (badge === 'purnima') return 'Purnima';
  if (badge === 'amavasya') return 'Amavasya';
  return 'Ekadashi';
}
