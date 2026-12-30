/**
 * Shared anti-fake UTR validation, optional screenshot validation, and
 * official payment receipt serial generator used identically by Web, Mobile,
 * and automated tests.
 */

export type PaymentRail = 'UPI' | 'IMPS/NEFT';

export interface UtrValidationResult {
  valid: boolean;
  normalized: string;
  rail?: PaymentRail;
  reason?: string;
}

const FORBIDDEN_PLACEHOLDERS = [
  'TEST',
  'FAKE',
  'DEMO',
  'DUMMY',
  'SAMPLE',
  'MOCK',
  'NULL',
  'NONE',
  'PAID',
  'FREE',
  'CASH',
  'TEMP',
  'ADMIN',
  'QWERTY',
  'ASDF',
  'ABCD',
  'XXXX',
  'YYYY',
  'ZZZZ',
  'NOREF',
  'NOTPAID',
  'UTR123',
  'UPI123',
  'INVALID',
];

const KEYPAD_SEQUENCES = [
  '147258',
  '258369',
  '963852',
  '852741',
  '159357',
  '753159',
  '123654',
  '456321',
  '789654',
  '321654',
];

/**
 * Strips whitespace only and uppercases so invalid symbols are caught and rejected.
 */
export function normalizeUtr(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

function maxMonotonicDigitRun(str: string): number {
  let maxRun = 1;
  let ascRun = 1;
  let descRun = 1;
  for (let i = 1; i < str.length; i++) {
    const prev = str.charCodeAt(i - 1);
    const curr = str.charCodeAt(i);
    const bothDigits = prev >= 48 && prev <= 57 && curr >= 48 && curr <= 57;
    if (bothDigits && curr === prev + 1) {
      ascRun++;
      descRun = 1;
    } else if (bothDigits && curr === prev - 1) {
      descRun++;
      ascRun = 1;
    } else if (bothDigits && prev === 57 && curr === 48) {
      // Handle 9 -> 0 wrap in "1234567890"
      ascRun++;
      descRun = 1;
    } else if (bothDigits && prev === 48 && curr === 57) {
      // Handle 0 -> 9 wrap in "0987654321"
      descRun++;
      ascRun = 1;
    } else {
      ascRun = 1;
      descRun = 1;
    }
    if (ascRun > maxRun) maxRun = ascRun;
    if (descRun > maxRun) maxRun = descRun;
  }
  return maxRun;
}

function isRepeatingBlock(str: string): boolean {
  const len = str.length;
  for (const period of [1, 2, 3, 4, 6]) {
    if (len % period !== 0 || period >= len) continue;
    const chunk = str.slice(0, period);
    if (chunk.repeat(len / period) === str) {
      return true;
    }
  }
  return false;
}

/**
 * Validates Indian UPI 12-digit numeric UTRs and 16–22 char mixed alphanumeric
 * IMPS/NEFT bank references while rejecting dummy, repeating, sequential, and
 * low-entropy fake entries.
 */
export function validateUtr(raw: string): UtrValidationResult {
  const normalized = normalizeUtr(raw);

  if (!normalized) {
    return {
      valid: false,
      normalized,
      reason: 'Please enter the 12-digit UPI UTR from your payment app (GPay, PhonePe, Paytm, BHIM).',
    };
  }

  if (!/^[A-Z0-9]+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'UTR can only contain letters and digits (no symbols, dashes, or special characters).',
    };
  }

  for (const word of FORBIDDEN_PLACEHOLDERS) {
    if (normalized.includes(word)) {
      return {
        valid: false,
        normalized,
        reason: 'Placeholder or test references are not allowed. Enter your genuine bank/UPI UTR.',
      };
    }
  }

  const isUpi12 = /^[0-9]{12}$/.test(normalized);
  const isBankAlphaNum =
    /^[A-Z0-9]{16,22}$/.test(normalized) &&
    /[A-Z]/.test(normalized) &&
    /[0-9]/.test(normalized);

  if (!isUpi12 && !isBankAlphaNum) {
    return {
      valid: false,
      normalized,
      reason:
        'Enter a valid 12-digit UPI UTR number (or a 16–22 character alphanumeric IMPS/NEFT bank reference).',
    };
  }

  // Reject repeating patterns like 111111111111, 121212121212, 123412341234
  if (isRepeatingBlock(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'Repeating digit/pattern UTRs are rejected as invalid. Check your UPI transaction receipt.',
    };
  }

  // Reject low-entropy inputs (fewer than 4 distinct characters)
  const counts = new Map<string, number>();
  for (const ch of normalized) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  const maxFreq = Math.max(...counts.values());
  if (counts.size < 4 || maxFreq / normalized.length >= 0.75) {
    return {
      valid: false,
      normalized,
      reason: 'This UTR looks fabricated (too few distinct digits). Enter the exact reference from your UPI app.',
    };
  }

  // Reject obvious ascending / descending sequences (e.g., 123456789012, 987654321098)
  if (maxMonotonicDigitRun(normalized) >= 6) {
    return {
      valid: false,
      normalized,
      reason: 'Sequential number patterns are rejected as invalid. Enter the actual 12-digit UTR.',
    };
  }

  // Reject keypad diagonal / vertical patterns
  for (const seq of KEYPAD_SEQUENCES) {
    if (normalized.includes(seq)) {
      return {
        valid: false,
        normalized,
        reason: 'Patterned keypad sequences are not valid UPI references.',
      };
    }
  }

  // Reject trailing all-zero dummy UPI refs like 400000000000
  if (isUpi12 && /(0{6,}|9{6,})$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'This UTR looks like a placeholder number. Please verify in your payment history.',
    };
  }

  return {
    valid: true,
    normalized,
    rail: isUpi12 ? 'UPI' : 'IMPS/NEFT',
  };
}

export interface ScreenshotCheckFile {
  name: string;
  type: string;
  size: number;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|webp)$/i;
export const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024;

/**
 * Payment screenshot is strictly optional. When provided, only PNG/JPEG/WEBP <= 2 MB are allowed.
 */
export function validateOptionalScreenshot(
  file: ScreenshotCheckFile | null | undefined
): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: true };
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type) || !ALLOWED_IMAGE_EXT.test(file.name)) {
    return {
      valid: false,
      error: 'Optional screenshot must be a valid PNG, JPG, or WEBP image.',
    };
  }
  if (file.size <= 0 || file.size > MAX_SCREENSHOT_BYTES) {
    return {
      valid: false,
      error: 'Optional screenshot must be 2 MB or smaller.',
    };
  }
  return { valid: true };
}

/**
 * Generates an unpredictable official receipt serial ID (RCPT-YYYY-XXXXXXXX).
 */
export function generateReceiptNumber(nowMs = Date.now()): string {
  const year = new Date(nowMs).getFullYear();
  const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `RCPT-${year}-${suffix}`;
}
