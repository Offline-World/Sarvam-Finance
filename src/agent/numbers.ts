import { wrongDayClaims } from "./day-claims";

/** Units people write after a number, in each of our languages. */
const UNITS: [number, RegExp][] = [
  [1e3, /^\s*(k\b|thousand|हज़ार|हजार|వేల|ஆயிர|ಸಾವಿರ|ആയിര|হাজার|હજાર|ਹਜ਼ਾਰ|ହଜାର)/iu],
  [1e5, /^\s*(l\b|lakh|लाख|లక్ష|இலட்ச|லட்ச|ಲಕ್ಷ|ലക്ഷ|লাখ|লক্ষ|લાખ|ਲੱਖ|ଲକ୍ଷ)/iu],
  [1e7, /^\s*(cr\b|crore|करोड़|कोटी|కోట|கோடி|ಕೋಟಿ|കോടി|কোটি|કરોડ|ਕਰੋੜ|କୋଟି)/iu],
];
/** Days of a month and small counts, such as "2 bills" or "on the 15th". */
const EVERYDAY = 31;

interface Written {
  text: string;
  value: number;
  isAmount: boolean;
  isRounded: boolean;
}

/** Digits written as 0 to 9, without thousands commas. */
function plainDigits(text: string): string {
  return text
    // Indian scripts keep 0 to 9 in order, starting at xxx6 of their block.
    .replace(/[\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F]/g, (digit) => String((digit.charCodeAt(0) & 0xf) - 6))
    .replace(/(\d),(?=\d)/g, "$1");
}

/** The size of an amount written with a minus sign, such as −₹25,000. A range or a date has a digit before its dash. */
export function negativeAmount(text: string): number | null {
  const plain = plainDigits(text);
  const found = /(?<!\d\s*)(?<!\p{L})[-−–](?=₹|\d)/u.exec(plain);
  return found ? (numbersIn(plain.slice(found.index + found[0].length))[0]?.value ?? null) : null;
}

function numbersIn(text: string): Written[] {
  const plain = plainDigits(text);
  return [...plain.matchAll(/(₹|\brs\.?|\binr)?\s*(\d+(?:\.\d+)?)/giu)].map((match) => {
    const unit = UNITS.find(([, word]) => word.test(plain.slice(match.index + match[0].length)))?.[0] ?? 1;
    return { text: match[0].trim(), value: Number(match[2]) * unit, isAmount: Boolean(match[1]) || unit > 1, isRounded: unit > 1 };
  });
}

function collect(value: unknown, into: Set<number>) {
  if (typeof value === "number") into.add(Math.abs(value));
  else if (typeof value === "string") for (const { value: number } of numbersIn(value)) into.add(number);
  else if (value && typeof value === "object") for (const item of Object.values(value)) collect(item, into);
}

/**
 * A translation that is safe to show: every amount and date is still there, and no other amount is. Null when one was lost or changed.
 * A minus sign the translation dropped is put back, because it is the difference between having money and owing it.
 */
export function withSameNumbers(original: string, translation: string): string | null {
  // The page puts this between a minus sign and its amount.
  const source = original.replace(/\u2060/g, "");
  const has = (list: Written[], { value, isRounded }: Written) =>
    list.some((item) => Math.abs(item.value - value) <= (isRounded || item.isRounded ? value * 0.01 : 0.005));
  const before = numbersIn(source);
  const after = numbersIn(translation);
  if (!before.every((item) => has(after, item))) return null;
  // "Two months" can come back as "2 months", so a small count may be new.
  if (!after.every((item) => (!item.isAmount && item.value <= EVERYDAY) || has(before, item))) return null;
  const MINUS = /(?<!\d\s*)(?<!\p{L})[-−–]\s*(₹\s*[\d,]+(?:\.\d+)?)/gu;
  let shown = translation.replace(/\u2060/g, "");
  const plus = source.replace(MINUS, "");
  for (const [, amount] of source.matchAll(MINUS)) {
    const exact = amount.replace(/[,.]$/, "");
    const at = new RegExp(`([-−–]\\s*)?${exact.replace(/[.]/g, "\\.")}(?![\\d,]*\\d)`, "g");
    // The same amount also stands without a minus, so there is no telling which one lost it.
    if (plus.includes(exact) && [...shown.matchAll(at)].some(([, minus]) => !minus)) return null;
    if (!shown.match(at)) return null;
    shown = shown.replace(at, `-${exact}`);
  }
  // Nor may it add one.
  const owed = [...source.matchAll(MINUS)].map(([, amount]) => numbersIn(amount)[0].value);
  if ([...shown.matchAll(MINUS)].some(([, amount]) => !owed.includes(numbersIn(amount)[0].value))) return null;
  if (negativeAmount(source) === null && negativeAmount(shown) !== null) return null;
  return shown;
}

/** Numbers in an answer that no source backs, so the model may have made them up. */
export function unsupportedNumbers(answer: string, sources: unknown[]): string[] {
  const known = new Set<number>();
  sources.forEach((source) => collect(source, known));
  const matches = ({ value, isRounded }: Written) =>
    [...known].some((number) => Math.abs(number - value) <= (isRounded ? number * 0.01 : 0.5));
  const unknown = numbersIn(answer).filter((item) => !(!item.isAmount && item.value <= EVERYDAY) && !matches(item)).map(({ text }) => text);
  return [...unknown, ...wrongDayClaims(plainDigits(answer), sources)];
}
