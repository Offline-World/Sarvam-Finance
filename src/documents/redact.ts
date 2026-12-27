const PAN_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const AADHAAR_RE = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;
const UAN_RE = /\b(?:UAN|uan)\s*[:#-]?\s*\d{12}\b/g;
const PF_ID_RE = /\b(?:PF|EPF|Provident\s+Fund)\s*(?:No\.?|Number|A\/?c\.?|Account\s*(?:No\.?|Number)?|ID)?\s*[:#-]\s*[A-Z]{2}\/[A-Z]{2,3}\/\d[\w/-]{2,}/gi;
const ESI_ID_RE = /\b(?:ESI|ESIC)\s*(?:No\.?|Number|A\/?c\.?|Account\s*(?:No\.?|Number)?|ID)?\s*[:#-]\s*[\w/-]{2,}/gi;
const LABELED_BANK_ACCT_RE =
  /((?:Bank\s*(?:Acct|Account|A\/?c|Details)|Account\s*(?:No\.?|Number)|Acct\/Cheque\s*Number)\s*[:#-]\s*)(\d{6,18})/gi;

export function maskLast4(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 4) return null;
  return `XXXX-${digits.slice(-4)}`;
}

export function redactPiiText(input: string): string {
  return input
    .replace(PAN_RE, "[PAN_REDACTED]")
    .replace(UAN_RE, "UAN: [UAN_REDACTED]")
    .replace(PF_ID_RE, "[PF_ID_REDACTED]")
    .replace(ESI_ID_RE, "[ESI_ID_REDACTED]")
    .replace(LABELED_BANK_ACCT_RE, (_, prefix: string, digits: string) => {
      return `${prefix}XXXX-${digits.slice(-4)}`;
    })
    .replace(AADHAAR_RE, (match) => {
      const digitsOnly = match.replace(/\D/g, "");
      return digitsOnly.length === 12 ? "[AADHAAR_REDACTED]" : match;
    });
}

/** Four digits in a row, six digits however spaced, an address with "@", or something already blanked out. */
const HOLDS_NUMBER_RE = /\d{4}|(?:\d[\s().+-]*){6}|@|_REDACTED\]/;

/**
 * A company's name as it can be kept. Null when it carries what could be a phone, vehicle,
 * account or ID number, so none of those is ever saved with it.
 */
export function nameWithoutNumbers(text: string): string | null {
  const name = text.trim();
  return !name || HOLDS_NUMBER_RE.test(name) ? null : name;
}
