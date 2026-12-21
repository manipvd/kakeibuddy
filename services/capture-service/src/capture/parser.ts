import type { CaptureDraft, CaptureJobKind } from '@kbuddy/types';

/**
 * Rule-based capture parser. Bank SMS and pasted receipt text are noisy, so this is
 * deliberately heuristic: it extracts the amount nearest a debit/credit keyword (or the
 * largest amount), guesses income vs expense from wording, and pulls a date when present.
 * A real OCR/LLM pipeline can replace this behind the same `parseCaptureText` seam.
 */

interface MoneyMatch {
  /** Minor units. */
  amountMinor: number;
  index: number;
  currency?: string;
}

const MONEY_RE = /(₹|Rs\.?|INR|\$|USD|€|EUR|£)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/g;

const CURRENCY_BY_MARKER: Record<string, string> = {
  '₹': 'INR',
  rs: 'INR',
  inr: 'INR',
  $: 'USD',
  usd: 'USD',
  '€': 'EUR',
  eur: 'EUR',
  '£': 'GBP',
};

const CREDIT_RE =
  /\b(credited|credit|received|received\s+rs|deposited|deposit|refund|refunded|salary|credited\s+to|added)\b/i;
const DEBIT_RE =
  /\b(debited|debit|paid|payment|spent|purchase|purchased|sent|transferred|withdrawn|emi|bill\s+paid|auto-?debit)\b/i;

const DATE_RES: { re: RegExp; parse: (m: RegExpMatchArray) => string | null }[] = [
  {
    // 2026-12-21
    re: /\b(\d{4})-(\d{2})-(\d{2})\b/,
    parse: (m) => iso(m[1]!, m[2]!, m[3]!),
  },
  {
    // 21-12-2026 or 21/12/26 (day-first, the common SMS format)
    re: /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/,
    parse: (m) => {
      const year = m[3]!.length === 2 ? `20${m[3]}` : m[3]!;
      return iso(year, m[2]!, m[1]!);
    },
  },
  {
    // 21 Dec 2026
    re: /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{2,4})\b/i,
    parse: (m) => {
      const month = MONTHS[m[2]!.slice(0, 3).toLowerCase()];
      if (!month) return null;
      const year = m[3]!.length === 2 ? `20${m[3]}` : m[3]!;
      return iso(year, String(month).padStart(2, '0'), m[1]!);
    },
  },
];

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function iso(year: string, month: string, day: string): string | null {
  const y = Number(year);
  const mo = Number(month);
  const d = Number(day);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  return `${year.padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function todayIso(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
}

function moneyMatches(text: string): MoneyMatch[] {
  const out: MoneyMatch[] = [];
  for (const m of text.matchAll(MONEY_RE)) {
    const marker = m[1]?.toLowerCase();
    const whole = m[2]!;
    const decimals = m[3];
    // Skip bare small integers that are clearly not money (years, counts) — require either
    // a currency marker, a thousands separator, or decimals.
    const hasMarker = !!marker;
    const hasSeparator = whole.includes(',');
    const hasDecimals = decimals !== undefined;
    if (!hasMarker && !hasSeparator && !hasDecimals) continue;
    if (!hasMarker && !hasSeparator && Number(whole) < 10) continue;
    const major = Number(whole.replace(/,/g, ''));
    const minor = major * 100 + Number((decimals ?? '0').padEnd(2, '0'));
    out.push({
      amountMinor: minor,
      index: m.index ?? 0,
      currency: marker ? CURRENCY_BY_MARKER[marker] : undefined,
    });
  }
  return out;
}

/** Amount nearest to a debit/credit keyword wins; otherwise the largest amount. */
function pickAmount(text: string, matches: MoneyMatch[]): MoneyMatch | undefined {
  if (matches.length === 0) return undefined;
  const keywordRe = new RegExp(`${CREDIT_RE.source}|${DEBIT_RE.source}`, 'gi');
  let best: MoneyMatch | undefined;
  let bestDistance = Infinity;
  for (const km of text.matchAll(keywordRe)) {
    const kIndex = km.index ?? 0;
    for (const candidate of matches) {
      const distance = Math.abs(candidate.index - kIndex);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = candidate;
      }
    }
  }
  if (best) return best;
  return matches.reduce((a, b) => (b.amountMinor > a.amountMinor ? b : a));
}

function extractDate(text: string): string {
  for (const { re, parse } of DATE_RES) {
    const m = text.match(re);
    if (m) {
      const isoDate = parse(m);
      if (isoDate) return isoDate;
    }
  }
  return todayIso();
}

const BOILERPLATE_RE =
  /\b(debited|debited\s+from|credited|credited\s+to|rs\.?|inr|₹|\$|usd|amount|balance|bal:|avl\s+bal|txn|transaction|ref|utr|rrn|on\s+\d|account|a\/c|acct|ifsc|bank|ltd|limited|pvt|neft|imps|upi)\b/gi;

/** Best-effort merchant/payee: the text around the amount with boilerplate stripped. */
function extractPayee(text: string, kind: CaptureJobKind): string | undefined {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (kind === 'receipt_text' || kind === 'receipt_image') {
    // First line of a receipt is usually the merchant name.
    const first = lines[0];
    if (first && first.length <= 80 && !/\d{3,}/.test(first)) return first;
  }
  // Look for "to/from/at <name>" patterns common in bank SMS.
  const toMatch = text.match(/\b(?:to|from|at|at\s+merchant)\s+([A-Za-z][A-Za-z0-9 &'._-]{1,60})/i);
  if (toMatch) return toMatch[1]!.trim().replace(/[.,;:!?]+$/, '');
  // Fallback: first line with letters, boilerplate words removed.
  for (const line of lines) {
    const cleaned = line
      .replace(BOILERPLATE_RE, ' ')
      .replace(/[^A-Za-z0-9 &'._-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 3 && /[A-Za-z]{3}/.test(cleaned)) {
      return cleaned.slice(0, 80);
    }
  }
  return undefined;
}

function parseSegment(segment: string, kind: CaptureJobKind): CaptureDraft | null {
  const matches = moneyMatches(segment);
  const amount = pickAmount(segment, matches);
  if (!amount) return null;

  const lower = segment.toLowerCase();
  const isCredit = CREDIT_RE.test(lower) && !DEBIT_RE.test(lower);
  const occurredOn = extractDate(segment);
  const payee = extractPayee(segment, kind);

  return {
    occurredOn,
    amountMinor: amount.amountMinor,
    ...(amount.currency && { currency: amount.currency }),
    type: isCredit ? 'income' : 'expense',
    ...(payee && { payee }),
  };
}

/**
 * Splits pasted text into transaction drafts. Blank-line-separated blocks each become a
 * draft; a single block becomes one draft. Receipt text is treated as one receipt (one
 * total) unless it contains blank-line-separated items.
 */
export function parseCaptureText(kind: CaptureJobKind, text: string): CaptureDraft[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const segments = trimmed
    .split(/\n\s*\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const drafts: CaptureDraft[] = [];
  for (const segment of segments) {
    const draft = parseSegment(segment, kind);
    if (draft) drafts.push(draft);
  }
  return drafts;
}
