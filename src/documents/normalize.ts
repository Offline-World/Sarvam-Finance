import type { ISODate } from "../lib/money/dates";
import type { DeductionCode, EarningCode, UtilityCategory } from "./types";

const INDIC_DIGIT_SCRIPTS = [
  "०१२३४५६७८९",
  "౦౧౨౩౪౫౬౭౮౯",
  "௦௧௨௩௪௫௬௭௮௯",
  "೦೧೨೩೪೫೬೭೮೯",
  "০১২৩৪৫৬৭৮৯",
  "૦૧૨૩૪૫૬૭૮૯",
  "੦੧੨੩੪੫੬੭੮੯",
  "୦୧୨୩୪୫୬୭୮୯",
];

export function normalizeDigits(raw: string): string {
  let out = raw;
  for (const script of INDIC_DIGIT_SCRIPTS) {
    const chars = Array.from(script);
    chars.forEach((glyph, digit) => {
      out = out.replaceAll(glyph, String(digit));
    });
  }
  return out;
}

export function parseMoney(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;

  let text = normalizeDigits(raw).trim();
  if (!text || /^[-–—]+$/.test(text) || /^(nil|na|n\/a|null|none)$/i.test(text)) {
    return null;
  }

  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1).trim();
  }

  text = text
    .replace(/₹/g, "")
    .replace(/\b(?:rs\.?|inr|rupees?)(?=\s|\d|$)/gi, "")
    .replace(/\/-\s*$/g, "")
    .replace(/,/g, "")
    .replace(/\s+/g, "");

  if (text.startsWith("-")) {
    negative = true;
    text = text.slice(1);
  } else if (text.startsWith("+")) {
    text = text.slice(1);
  }

  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const parsed = Number(text);
  if (!Number.isFinite(parsed)) return null;
  return negative ? -parsed : parsed;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function buildIso(year: number, month: number, day: number): ISODate | null {
  if (!Number.isInteger(year) || year < 1990 || year > 2100) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > daysInMonth(year, month)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}` as ISODate;
}

export function isValidISODate(value: string | null | undefined): value is ISODate {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  return buildIso(y, m, d) === value;
}

export function parseISODate(raw: string | null | undefined): ISODate | null {
  if (!raw) return null;
  const text = normalizeDigits(raw).trim();
  if (!text) return null;

  const iso = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return buildIso(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const dmyText = text.match(/\b(\d{1,2})[\s/-]+([A-Za-z]+)[\s,/-]+(\d{2,4})\b/);
  if (dmyText) {
    const day = Number(dmyText[1]);
    const month = MONTH_MAP[dmyText[2].toLowerCase()];
    const rawYear = Number(dmyText[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (month) return buildIso(year, month, day);
  }

  const mdyText = text.match(/\b([A-Za-z]+)[\s/-]+(\d{1,2}),?[\s/-]+(\d{4})\b/);
  if (mdyText) {
    const month = MONTH_MAP[mdyText[1].toLowerCase()];
    if (month) return buildIso(Number(mdyText[3]), month, Number(mdyText[2]));
  }

  const numeric = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (numeric) {
    const a = Number(numeric[1]);
    const b = Number(numeric[2]);
    const rawYear = Number(numeric[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (a > 12 && b <= 12) return buildIso(year, b, a);
    if (b > 12 && a <= 12) return buildIso(year, a, b);
    return buildIso(year, b, a);
  }

  return null;
}

export function parseMonthPeriod(
  raw: string | null | undefined,
): { start: ISODate; end: ISODate } | null {
  if (!raw) return null;
  const text = normalizeDigits(raw).trim();
  const match = text.match(/\b([A-Za-z]{3,9})[\s,/-]+(\d{2,4})\b/);
  if (!match) return null;
  const month = MONTH_MAP[match[1].toLowerCase()];
  if (!month) return null;
  const rawYear = Number(match[2]);
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  const start = buildIso(year, month, 1);
  const end = buildIso(year, month, daysInMonth(year, month));
  return start && end ? { start, end } : null;
}

export function isYtdColumnHeader(header: string): boolean {
  return /\b(ytd|year[\s-]*to[\s-]*date|cumulative|total\s+paid|fytd)\b/i.test(header.trim());
}

export function normalizeEarningCode(label: string): EarningCode {
  const l = label.trim().toLowerCase();
  if (/\bbasic\b/.test(l)) return "basic";
  if (/\b(dearness|da)\b/.test(l)) return "da";
  if (/\b(house\s*rent|hra)\b/.test(l)) return "hra";
  if (/\bspecial\s*allow/i.test(l) || /\bflexi\b|\bother\s*allow/i.test(l)) return "special_allowance";
  if (/\bconveyance|transport|commute\b/.test(l)) return "conveyance";
  if (/\bmedical\b/.test(l)) return "medical";
  if (/\b(leave\s*travel|lta)\b/.test(l)) return "lta";
  if (/\b(food|meal|sodexo|tiffin)\b/.test(l)) return "food";
  if (/\bbonus|ex[\s-]*gratia\b/.test(l)) return "bonus";
  if (/\bincentive|variable|performance\s*pay\b/.test(l)) return "incentive";
  if (/\barrear/i.test(l)) return "arrears";
  return "other";
}

export function normalizeDeductionCode(label: string): DeductionCode {
  const l = label.trim().toLowerCase();
  if (/\bvpf|voluntary\s*provident\b/.test(l)) return "vpf";
  if (/\b(epf|pf|provident\s*fund)\b/.test(l)) return "epf_employee";
  if (/\b(esi|esic|employee\s*state\s*ins)\b/.test(l)) return "esi_employee";
  if (/\b(professional\s*tax|prof\.?\s*tax|\bpt\b)\b/.test(l)) return "professional_tax";
  if (/\b(tds|income\s*tax|\bit\b)\b/.test(l)) return "tds";
  if (/\b(lwf|labour\s*welfare)\b/.test(l)) return "lwf";
  if (/\b(loan|advance\s*recovery|salary\s*advance)\b/.test(l)) return "loan_recovery";
  return "other";
}

export function normalizeUtilityCategory(label: string): UtilityCategory {
  const l = label.trim().toLowerCase();
  if (/\b(electric|power|tsspdcl|bescom|msedcl|tata\s*power|adani\s*electric|eb\s*bill|electricity)\b/.test(l)) {
    return "electricity";
  }
  if (/\b(broadband|fiber|fibre|internet|wifi|act\s*fibernet|jiofiber|airtel\s*xstream)\b/.test(l)) {
    return "internet";
  }
  if (/\b(mobile|postpaid|telecom|airtel|jio|vi\b|vodafone|bsnl)\b/.test(l)) {
    return "mobile";
  }
  if (/\b(gas|piped\s*gas|lpg|indane|hp\s*gas|bharat\s*gas|mgl|igl)\b/.test(l)) {
    return "gas";
  }
  if (/\b(water|hmwssb|bwssb|jal\s*board)\b/.test(l)) {
    return "water";
  }
  if (/\b(maintenance|society|association|apartment|hoa|mygate|nobrokerhood)\b/.test(l)) {
    return "maintenance";
  }
  return "other";
}
