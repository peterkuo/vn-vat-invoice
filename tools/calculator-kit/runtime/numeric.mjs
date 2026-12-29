// Exact BigInt minor-unit, fixed-point Decimal, positive-denominator Rational,
// strict input string parsing, statutory 6-mode rounding, and safe CSV cell formatting.

export const ROUNDING_MODES = Object.freeze([
  'FLOOR',
  'CEIL',
  'TRUNC',
  'HALF_UP',
  'HALF_EVEN',
  'AWAY_FROM_ZERO'
]);

const MAX_DECIMAL_DIGITS = 40;

export function gcdBigInt(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export function parseBigIntDecimalString(str) {
  if (typeof str !== 'string') throw new TypeError('Numeric literal in JSON must be a string');
  const trimmed = str.trim();
  if (!/^-?\d+$/.test(trimmed)) throw new RangeError(`Invalid integer literal: ${JSON.stringify(str)}`);
  if (trimmed.replace(/^-/, '').length > MAX_DECIMAL_DIGITS) {
    throw new RangeError(`Numeric literal exceeds ${MAX_DECIMAL_DIGITS} digits`);
  }
  const val = BigInt(trimmed);
  return val === 0n ? 0n : val;
}

export function makeMoney(minor, currency = 'XTS', digits = 2) {
  const m = typeof minor === 'bigint' ? minor : parseBigIntDecimalString(String(minor));
  if (![0, 1, 2, 3].includes(digits)) throw new RangeError(`Unsupported moneyDigits: ${digits}`);
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) {
    throw new RangeError(`Invalid ISO currency code: ${currency}`);
  }
  return Object.freeze({ type: 'money', currency, digits, minor: m === 0n ? 0n : m });
}

export function makeRational(numerator, denominator = 1n, reduce = true) {
  let num = typeof numerator === 'bigint' ? numerator : parseBigIntDecimalString(String(numerator));
  let den = typeof denominator === 'bigint' ? denominator : parseBigIntDecimalString(String(denominator));
  if (den === 0n) throw new RangeError('Division by zero in Rational');
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  if (num === 0n) return Object.freeze({ type: 'rational', numerator: 0n, denominator: 1n });
  if (reduce) {
    const g = gcdBigInt(num, den);
    num /= g;
    den /= g;
  }
  return Object.freeze({ type: 'rational', numerator: num, denominator: den });
}

// Divide numerator by positive denominator (> 0n) with exact statutory rounding mode.
export function divRoundBigInt(numerator, denominator, mode = 'HALF_UP') {
  if (typeof numerator !== 'bigint' || typeof denominator !== 'bigint') {
    throw new TypeError('divRoundBigInt requires BigInt operands');
  }
  if (denominator === 0n) throw new RangeError('Division by zero');
  if (!ROUNDING_MODES.includes(mode)) throw new RangeError(`Unknown rounding mode: ${mode}`);

  let num = numerator;
  let den = denominator;
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  const q = num / den; // truncates toward zero in JS BigInt
  const r = num % den;
  if (r === 0n) return q;

  const negative = num < 0n;
  const absR = r < 0n ? -r : r;
  const step = negative ? -1n : 1n;

  switch (mode) {
    case 'TRUNC':
      return q;
    case 'AWAY_FROM_ZERO':
      return q + step;
    case 'FLOOR':
      return negative ? q - 1n : q;
    case 'CEIL':
      return negative ? q : q + 1n;
    case 'HALF_UP': {
      const cmp = absR * 2n;
      return cmp >= den ? q + step : q;
    }
    case 'HALF_EVEN': {
      const cmp = absR * 2n;
      if (cmp > den) return q + step;
      if (cmp < den) return q;
      const absQ = q < 0n ? -q : q;
      return absQ % 2n === 1n ? q + step : q;
    }
    default:
      throw new RangeError(`Unhandled rounding mode: ${mode}`);
  }
}

export function roundToStepBigInt(value, stepMinor = 1n, mode = 'HALF_UP') {
  const step = typeof stepMinor === 'bigint' ? stepMinor : parseBigIntDecimalString(String(stepMinor));
  if (step <= 0n) throw new RangeError('Rounding step must be positive');
  if (step === 1n) return value;
  return divRoundBigInt(value, step, mode) * step;
}

// Strict user-input number parser (never deletes stray decimal points, signs, or malformed thousands separators).
export function parseStrictInputNumber(raw, {
  digits = 0,
  decimal = '.',
  group = ',',
  allowGrouping = true,
  signed = false,
  allowSpaceGrouping = false,
  min = null,
  max = null
} = {}) {
  if (![0, 1, 2, 3, 4, 6].includes(digits) || !['.', ','].includes(decimal)) {
    throw new RangeError('Invalid number format configuration');
  }
  if (raw === undefined || raw === null) return { status: 'missing', value: null, reason: 'empty' };
  if (typeof raw !== 'string') return { status: 'invalid', value: null, reason: 'not-string' };

  const normalized = raw.trim().replace(/[０-９]/g, c => String(c.charCodeAt(0) - 65296));
  if (!normalized) return { status: 'missing', value: null, reason: 'empty' };
  if (normalized.length > MAX_DECIMAL_DIGITS + 16) {
    return { status: 'invalid', value: null, reason: 'too-long' };
  }
  // Reject full-width minus '－', unicode minus '−', scientific notation, hex, or stray letters
  if (/[eE]|[－−+]/.test(normalized)) {
    return { status: 'invalid', value: null, reason: 'forbidden-symbol' };
  }

  const isNeg = normalized.startsWith('-');
  if (isNeg && !signed) return { status: 'invalid', value: null, reason: 'negative-not-allowed' };

  const unsigned = isNeg ? normalized.slice(1) : normalized;
  if (!unsigned) return { status: 'invalid', value: null, reason: 'bare-sign' };

  const parts = unsigned.split(decimal);
  if (parts.length > 2) return { status: 'invalid', value: null, reason: 'multiple-decimals' };
  const [wholePart, fracPart] = parts;
  if (!wholePart) return { status: 'invalid', value: null, reason: 'missing-integer-part' };

  if (fracPart !== undefined) {
    if (digits === 0) return { status: 'invalid', value: null, reason: 'fractional-not-allowed' };
    if (!/^\d+$/.test(fracPart) || fracPart.length > digits) {
      return { status: 'invalid', value: null, reason: 'excess-precision' };
    }
  }

  const effGroup = group ?? (decimal === '.' ? ',' : '.');
  let cleanWhole = wholePart;

  if (allowSpaceGrouping && /[\u0020\u00A0\u202F]/.test(wholePart)) {
    if (wholePart.includes(effGroup)) {
      return { status: 'invalid', value: null, reason: 'mixed-group-separators' };
    }
    const chunks = wholePart.split(/[\u0020\u00A0\u202F]/);
    if (!/^[1-9]\d{0,2}$/.test(chunks[0]) || !chunks.slice(1).every(c => /^\d{3}$/.test(c))) {
      return { status: 'invalid', value: null, reason: 'malformed-grouping' };
    }
    cleanWhole = chunks.join('');
  } else if (effGroup && wholePart.includes(effGroup)) {
    if (!allowGrouping) return { status: 'invalid', value: null, reason: 'grouping-disabled' };
    const chunks = wholePart.split(effGroup);
    if (!/^[1-9]\d{0,2}$/.test(chunks[0]) || !chunks.slice(1).every(c => /^\d{3}$/.test(c))) {
      return { status: 'invalid', value: null, reason: 'malformed-grouping' };
    }
    cleanWhole = chunks.join('');
  } else if (!/^\d+$/.test(wholePart)) {
    return { status: 'invalid', value: null, reason: 'invalid-characters' };
  }

  const combinedDigits = cleanWhole.replace(/^0+(?=\d)/, '') + (fracPart || '').padEnd(digits, '0');
  if (combinedDigits.length > MAX_DECIMAL_DIGITS) {
    return { status: 'outOfRange', value: null, reason: 'precision-limit' };
  }

  let value = BigInt(combinedDigits);
  if (isNeg && value !== 0n) value = -value;

  if (min !== null && min !== undefined) {
    const minVal = typeof min === 'bigint' ? min : BigInt(min);
    if (value < minVal) return { status: 'outOfRange', value: null, reason: 'below-min' };
  }
  if (max !== null && max !== undefined) {
    const maxVal = typeof max === 'bigint' ? max : BigInt(max);
    if (value > maxVal) return { status: 'outOfRange', value: null, reason: 'above-max' };
  }

  return { status: 'ok', value };
}

export function formatMinorToDecimalString(minor, digits = 0, decimal = '.') {
  const m = typeof minor === 'bigint' ? minor : BigInt(minor);
  const neg = m < 0n;
  const absStr = (neg ? -m : m).toString().padStart(digits + 1, '0');
  const body = digits > 0
    ? absStr.slice(0, -digits) + decimal + absStr.slice(-digits)
    : absStr;
  return (neg ? '-' : '') + body;
}

export function toSafeIntegerOrThrow(bigVal) {
  const b = typeof bigVal === 'bigint' ? bigVal : BigInt(bigVal);
  if (b > BigInt(Number.MAX_SAFE_INTEGER) || b < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`BigInt ${b.toString()} exceeds IEEE-754 safe integer range; use minor-string assertion`);
  }
  return Number(b);
}

// Dual-track CSV export: validated numeric cells keep true numeric signs;
// free-text strings escape formula-injection prefixes (=, +, -, @, \t, \r, \n, even after leading whitespace).
const DANGEROUS_CSV_PREFIX = /^[\s\u0000-\u001F]*[=+\-@\t\r\n]/;

export function formatCsvCell(cell) {
  if (cell === null || cell === undefined) return '';
  if (typeof cell === 'object' && cell.kind === 'validated-number') {
    const str = typeof cell.minor === 'bigint'
      ? formatMinorToDecimalString(cell.minor, cell.digits ?? 0, '.')
      : String(cell.value);
    if (!/^-?\d+(?:\.\d+)?$/.test(str)) {
      throw new RangeError(`Invalid validated-number CSV representation: ${str}`);
    }
    return str;
  }
  let text = String(cell.kind === 'text' ? (cell.value ?? '') : cell);
  if (DANGEROUS_CSV_PREFIX.test(text)) {
    text = "'" + text;
  }
  if (/[",\r\n]/.test(text)) {
    return '"' + text.replaceAll('"', '""') + '"';
  }
  return text;
}

export function serializeCsvWithBom(rows) {
  return '\uFEFF' + rows.map(row => row.map(formatCsvCell).join(',')).join('\r\n') + '\r\n';
}
