'use strict';
// Auto-generated self-contained calculator-kit classic browser & CommonJS runtime bundle.
// Single-repo independent (R236), file:// offline-ready, and history.mjs archive-safe.
(function (root) {
  // --- [json-schema-check] ---
// Lightweight recursive JSON Schema (Draft 2020-12 subset) structural validator.
// Ensures descriptor.json, oracles.json, and calculator-kit.lock.json strictly conform
// to their published *.schema.json contracts (no drift between schema files and hand validators).
function validateAgainstJsonSchema(data, schema, path = '$', errors = []) {
  if (!schema || typeof schema !== 'object') return { valid: true, errors };

  if (Object.hasOwn(schema, 'const')) {
    if (data !== schema.const) {
      errors.push(`${path}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(data)}`);
    }
    return { valid: errors.length === 0, errors };
  }

  if (Array.isArray(schema.enum)) {
    if (!schema.enum.includes(data)) {
      errors.push(`${path}: value ${JSON.stringify(data)} not in enum [${schema.enum.join(', ')}]`);
    }
  }

  if (schema.type) {
    const allowedTypes = Array.isArray(schema.type) ? schema.type : [schema.type];
    const actualType = data === null ? 'null' : (Array.isArray(data) ? 'array' : (typeof data === 'number' && Number.isInteger(data) ? 'integer' : typeof data));
    const typeMatches = allowedTypes.some(t =>
      t === actualType || (t === 'number' && actualType === 'integer')
    );
    if (!typeMatches) {
      errors.push(`${path}: expected type ${allowedTypes.join('|')}, got ${actualType}`);
      return { valid: errors.length === 0, errors };
    }
  }

  if (typeof data === 'string') {
    if (schema.minLength !== undefined && data.length < schema.minLength) {
      errors.push(`${path}: string shorter than minLength ${schema.minLength}`);
    }
    if (schema.pattern !== undefined && !(new RegExp(schema.pattern).test(data))) {
      errors.push(`${path}: string "${data}" does not match pattern ${schema.pattern}`);
    }
  }

  if (typeof data === 'number') {
    if (schema.minimum !== undefined && data < schema.minimum) {
      errors.push(`${path}: ${data} < minimum ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && data > schema.maximum) {
      errors.push(`${path}: ${data} > maximum ${schema.maximum}`);
    }
  }

  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems) {
      errors.push(`${path}: array length ${data.length} < minItems ${schema.minItems}`);
    }
    if (schema.maxItems !== undefined && data.length > schema.maxItems) {
      errors.push(`${path}: array length ${data.length} > maxItems ${schema.maxItems}`);
    }
    if (schema.uniqueItems) {
      const serialized = data.map(v => JSON.stringify(v));
      if (new Set(serialized).size !== serialized.length) {
        errors.push(`${path}: array items must be unique`);
      }
    }
    if (schema.items) {
      for (let i = 0; i < data.length; i++) {
        validateAgainstJsonSchema(data[i], schema.items, `${path}[${i}]`, errors);
      }
    }
  }

  if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
    const keys = Object.keys(data);
    if (schema.minProperties !== undefined && keys.length < schema.minProperties) {
      errors.push(`${path}: object has ${keys.length} properties, minProperties is ${schema.minProperties}`);
    }
    for (const req of schema.required || []) {
      if (!Object.hasOwn(data, req)) {
        errors.push(`${path}: missing required property "${req}"`);
      }
    }
    const props = schema.properties || {};
    for (const k of keys) {
      if (Object.hasOwn(props, k)) {
        validateAgainstJsonSchema(data[k], props[k], `${path}.${k}`, errors);
      } else if (schema.additionalProperties === false) {
        errors.push(`${path}: unknown property "${k}" not allowed by schema`);
      } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        validateAgainstJsonSchema(data[k], schema.additionalProperties, `${path}.${k}`, errors);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

  // --- [numeric] ---
// Exact BigInt minor-unit, fixed-point Decimal, positive-denominator Rational,
// strict input string parsing, statutory 6-mode rounding, and safe CSV cell formatting.
const ROUNDING_MODES = Object.freeze([
  'FLOOR',
  'CEIL',
  'TRUNC',
  'HALF_UP',
  'HALF_EVEN',
  'AWAY_FROM_ZERO'
]);

const MAX_DECIMAL_DIGITS = 40;
function gcdBigInt(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}
function parseBigIntDecimalString(str) {
  if (typeof str !== 'string') throw new TypeError('Numeric literal in JSON must be a string');
  const trimmed = str.trim();
  if (!/^-?\d+$/.test(trimmed)) throw new RangeError(`Invalid integer literal: ${JSON.stringify(str)}`);
  if (trimmed.replace(/^-/, '').length > MAX_DECIMAL_DIGITS) {
    throw new RangeError(`Numeric literal exceeds ${MAX_DECIMAL_DIGITS} digits`);
  }
  const val = BigInt(trimmed);
  return val === 0n ? 0n : val;
}
function makeMoney(minor, currency = 'XTS', digits = 2) {
  const m = typeof minor === 'bigint' ? minor : parseBigIntDecimalString(String(minor));
  if (![0, 1, 2, 3].includes(digits)) throw new RangeError(`Unsupported moneyDigits: ${digits}`);
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) {
    throw new RangeError(`Invalid ISO currency code: ${currency}`);
  }
  return Object.freeze({ type: 'money', currency, digits, minor: m === 0n ? 0n : m });
}
function makeRational(numerator, denominator = 1n, reduce = true) {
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
function divRoundBigInt(numerator, denominator, mode = 'HALF_UP') {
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
function roundToStepBigInt(value, stepMinor = 1n, mode = 'HALF_UP') {
  const step = typeof stepMinor === 'bigint' ? stepMinor : parseBigIntDecimalString(String(stepMinor));
  if (step <= 0n) throw new RangeError('Rounding step must be positive');
  if (step === 1n) return value;
  return divRoundBigInt(value, step, mode) * step;
}

// Strict user-input number parser (never deletes stray decimal points, signs, or malformed thousands separators).
function parseStrictInputNumber(raw, {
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
function formatMinorToDecimalString(minor, digits = 0, decimal = '.') {
  const m = typeof minor === 'bigint' ? minor : BigInt(minor);
  const neg = m < 0n;
  const absStr = (neg ? -m : m).toString().padStart(digits + 1, '0');
  const body = digits > 0
    ? absStr.slice(0, -digits) + decimal + absStr.slice(-digits)
    : absStr;
  return (neg ? '-' : '') + body;
}
function toSafeIntegerOrThrow(bigVal) {
  const b = typeof bigVal === 'bigint' ? bigVal : BigInt(bigVal);
  if (b > BigInt(Number.MAX_SAFE_INTEGER) || b < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`BigInt ${b.toString()} exceeds IEEE-754 safe integer range; use minor-string assertion`);
  }
  return Number(b);
}

// Dual-track CSV export: validated numeric cells keep true numeric signs;
// free-text strings escape formula-injection prefixes (=, +, -, @, \t, \r, \n, even after leading whitespace).
const DANGEROUS_CSV_PREFIX = /^[\s\u0000-\u001F]*[=+\-@\t\r\n]/;
function formatCsvCell(cell) {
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
function serializeCsvWithBom(rows) {
  return '\uFEFF' + rows.map(row => row.map(formatCsvCell).join(',')).join('\r\n') + '\r\n';
}

  // --- [calendar] ---
// Pure UTC calendar date validation, span & effective denominator safety,
// floor anniversary tenure, statutory workday / holiday rules, and half-open ruleSet selection.

const DAY_MS = 86_400_000;
function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}
function daysInMonthUtc(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
function parseStrictIsoDate(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return { status: 'missing', value: null, reason: 'empty-date' };
  }
  if (typeof raw !== 'string') {
    return { status: 'invalid', value: null, reason: 'not-string' };
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) return { status: 'invalid', value: null, reason: 'bad-iso-format' };

  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1) {
    return { status: 'invalid', value: null, reason: 'out-of-calendar-bounds' };
  }
  const maxDay = daysInMonthUtc(year, month);
  if (day > maxDay) {
    return { status: 'invalid', value: null, reason: 'nonexistent-calendar-day' };
  }
  const ms = Date.UTC(year, month - 1, day);
  const dt = new Date(ms);
  const roundTrip = dt.toISOString().slice(0, 10);
  if (roundTrip !== raw.trim()) {
    return { status: 'invalid', value: null, reason: 'utc-roundtrip-mismatch' };
  }
  return {
    status: 'ok',
    value: Object.freeze({
      iso: roundTrip,
      year,
      month,
      day,
      dayIndex: Math.trunc(ms / DAY_MS),
      weekday: dt.getUTCDay()
    })
  };
}
function dayIndexToIso(dayIndex) {
  return new Date(dayIndex * DAY_MS).toISOString().slice(0, 10);
}
function computeDateSpan(startRaw, endRaw, {
  includeStart = true,
  includeEnd = false,
  excludedDays = 0n,
  requirePositiveActive = false
} = {}) {
  const s = typeof startRaw === 'object' && startRaw?.iso ? { status: 'ok', value: startRaw } : parseStrictIsoDate(startRaw);
  if (s.status !== 'ok') return { status: s.status, value: null, field: 'start', reason: s.reason };
  const e = typeof endRaw === 'object' && endRaw?.iso ? { status: 'ok', value: endRaw } : parseStrictIsoDate(endRaw);
  if (e.status !== 'ok') return { status: e.status, value: null, field: 'end', reason: e.reason };

  const excl = typeof excludedDays === 'bigint' ? Number(excludedDays) : Number(excludedDays ?? 0);
  if (!Number.isInteger(excl) || excl < 0) {
    return { status: 'invalid', value: null, field: 'excluded', reason: 'negative-excluded-days' };
  }

  let rawSpan = e.value.dayIndex - s.value.dayIndex;
  if (includeStart && includeEnd) rawSpan += 1;
  else if (!includeStart && !includeEnd) rawSpan -= 1;

  if (rawSpan <= 0) {
    return { status: 'invalid', value: null, field: 'end', reason: 'non-positive-span' };
  }

  const activeDays = rawSpan - excl;
  if (requirePositiveActive && activeDays <= 0) {
    // R214 / R254: never substitute 1 for a zero or negative effective denominator!
    return { status: 'invalid', value: null, field: 'excluded', reason: 'non-positive-effective-denominator', denominator: activeDays };
  }
  if (!requirePositiveActive && activeDays < 0) {
    return { status: 'invalid', value: null, field: 'excluded', reason: 'excluded-exceeds-span', denominator: activeDays };
  }

  return {
    status: 'ok',
    value: Object.freeze({
      calendarDays: BigInt(rawSpan),
      excludedDays: BigInt(excl),
      activeDays: BigInt(activeDays)
    })
  };
}
function addMonthsClampedDate(dateObj, addMonths, { feb29Policy = 'feb28' } = {}) {
  const totalMonths = dateObj.year * 12 + (dateObj.month - 1) + addMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  let targetDay = dateObj.day;
  const maxDay = daysInMonthUtc(targetYear, targetMonth);
  if (targetDay > maxDay) {
    if (dateObj.month === 2 && dateObj.day === 29 && targetMonth === 2 && feb29Policy === 'mar01') {
      return parseStrictIsoDate(`${String(targetYear).padStart(4, '0')}-03-01`).value;
    }
    targetDay = maxDay;
  }
  const iso = `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
  return parseStrictIsoDate(iso).value;
}

// Completed anniversary service tenure: NEVER rounds 0.5 or 1.5 years up (AU-REDUNDANCY-PAY-P0-001).
function computeCompletedTenure(startRaw, endRaw, { feb29Policy = 'feb28' } = {}) {
  const s = typeof startRaw === 'object' && startRaw?.iso ? { status: 'ok', value: startRaw } : parseStrictIsoDate(startRaw);
  if (s.status !== 'ok') return { status: s.status, value: null, reason: s.reason };
  const e = typeof endRaw === 'object' && endRaw?.iso ? { status: 'ok', value: endRaw } : parseStrictIsoDate(endRaw);
  if (e.status !== 'ok') return { status: e.status, value: null, reason: e.reason };

  if (e.value.dayIndex < s.value.dayIndex) {
    return { status: 'invalid', value: null, reason: 'end-before-start' };
  }

  let totalMonths = (e.value.year - s.value.year) * 12 + (e.value.month - s.value.month);
  let anchor = addMonthsClampedDate(s.value, totalMonths, { feb29Policy });
  if (anchor.dayIndex > e.value.dayIndex) {
    totalMonths -= 1;
    anchor = addMonthsClampedDate(s.value, totalMonths, { feb29Policy });
  }

  const fullYears = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;
  const remDays = e.value.dayIndex - anchor.dayIndex;

  return {
    status: 'ok',
    value: Object.freeze({
      fullYears: BigInt(fullYears),
      fullMonths: BigInt(totalMonths),
      remMonths: BigInt(remMonths),
      remDays: BigInt(remDays)
    })
  };
}

// Declarative workday helper (supports German BGH 3. Werktag with excludeWeekdays=[0] + static holiday table).
function nthWorkdayOfMonth(year, month, nth, { excludeWeekdays = [0, 6], holidays = [] } = {}) {
  const y = Number(year);
  const m = Number(month);
  const n = Number(nth);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(n) || n < 1) {
    return { status: 'invalid', value: null, reason: 'invalid-workday-query' };
  }
  const holidaySet = new Set(holidays);
  const excludedDow = new Set(excludeWeekdays);
  const maxDay = daysInMonthUtc(y, m);
  let count = 0;
  for (let d = 1; d <= maxDay; d++) {
    const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const parsed = parseStrictIsoDate(iso).value;
    if (!excludedDow.has(parsed.weekday) && !holidaySet.has(iso)) {
      count++;
      if (count === n) return { status: 'ok', value: parsed };
    }
  }
  return { status: 'outOfRange', value: null, reason: 'insufficient-workdays-in-month' };
}

// Half-open [from, toExclusive) ruleSet selector: never silently substitutes an adjacent year.
function selectRuleSetByDate(ruleSets, evalDateRaw) {
  if (!Array.isArray(ruleSets) || ruleSets.length === 0) {
    return { status: 'blocked', ruleSet: null, reason: 'no-rulesets' };
  }
  const parsed = typeof evalDateRaw === 'object' && evalDateRaw?.iso
    ? { status: 'ok', value: evalDateRaw }
    : parseStrictIsoDate(evalDateRaw);
  if (parsed.status !== 'ok') {
    return { status: parsed.status, ruleSet: null, reason: parsed.reason };
  }
  const targetIdx = parsed.value.dayIndex;
  const matches = [];
  for (const rs of ruleSets) {
    const fromP = parseStrictIsoDate(rs.from);
    const toP = rs.toExclusive ? parseStrictIsoDate(rs.toExclusive) : null;
    if (fromP.status !== 'ok' || (toP && toP.status !== 'ok')) {
      return { status: 'blocked', ruleSet: null, reason: `malformed-ruleset-bounds:${rs.id}` };
    }
    const inLower = targetIdx >= fromP.value.dayIndex;
    const inUpper = toP ? targetIdx < toP.value.dayIndex : true;
    if (inLower && inUpper) matches.push(rs);
  }
  if (matches.length === 0) {
    return { status: 'notApplicable', ruleSet: null, reason: 'date-outside-all-rulesets' };
  }
  if (matches.length > 1) {
    return { status: 'blocked', ruleSet: null, reason: 'overlapping-rulesets' };
  }
  return { status: 'ok', ruleSet: matches[0] };
}
function checkLawReviewDue(lawMeta, now = new Date()) {
  if (!lawMeta || !lawMeta.reviewDue) return { due: false, localDate: null };
  const dueParsed = parseStrictIsoDate(lawMeta.reviewDue);
  if (dueParsed.status !== 'ok') return { due: true, localDate: null };
  const tz = lawMeta.timeZone || 'UTC';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(now).map(p => [p.type, p.value])
  );
  const localIso = `${parts.year}-${parts.month}-${parts.day}`;
  const todayParsed = parseStrictIsoDate(localIso);
  if (todayParsed.status !== 'ok') return { due: true, localDate: localIso };
  return {
    due: todayParsed.value.dayIndex > dueParsed.value.dayIndex,
    localDate: localIso
  };
}

  // --- [primitives] ---
// The 12 typed calculation primitives of calculator-kit.
// All monetary and integer values operate on BigInt minor units or exact Rational fractions.
function toBigIntStrict(v) {
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number' && Number.isSafeInteger(v)) return BigInt(v);
  if (typeof v === 'string') return parseBigIntDecimalString(v);
  if (v && typeof v === 'object' && typeof v.minor !== 'undefined') return toBigIntStrict(v.minor);
  throw new TypeError(`Expected BigInt-compatible integer, got ${typeof v}`);
}

// P01: Exact arithmetic
const p01Math = {
  add(a, b) {
    return { status: 'ok', value: toBigIntStrict(a) + toBigIntStrict(b) };
  },
  sub(a, b) {
    return { status: 'ok', value: toBigIntStrict(a) - toBigIntStrict(b) };
  },
  mul(a, b) {
    return { status: 'ok', value: toBigIntStrict(a) * toBigIntStrict(b) };
  },
  mulDivRound(value, numerator, denominator, mode = 'HALF_UP') {
    const v = toBigIntStrict(value);
    const num = toBigIntStrict(numerator);
    const den = toBigIntStrict(denominator);
    if (den === 0n) return { status: 'invalid', value: null, reason: 'division-by-zero' };
    return { status: 'ok', value: divRoundBigInt(v * num, den, mode) };
  },
  divRound(a, b, mode = 'HALF_UP') {
    const num = toBigIntStrict(a);
    const den = toBigIntStrict(b);
    if (den === 0n) return { status: 'invalid', value: null, reason: 'division-by-zero' };
    return { status: 'ok', value: divRoundBigInt(num, den, mode) };
  },
  max(a, b) {
    const x = toBigIntStrict(a);
    const y = toBigIntStrict(b);
    return { status: 'ok', value: x >= y ? x : y };
  },
  min(a, b) {
    const x = toBigIntStrict(a);
    const y = toBigIntStrict(b);
    return { status: 'ok', value: x <= y ? x : y };
  }
};

// P02: Aggregation with explicit missingPolicy & emptyPolicy
function p02Aggregate(op, items, {
  missingPolicy = 'reject',
  emptyPolicy = 'reject',
  rounding = 'HALF_UP'
} = {}) {
  if (!Array.isArray(items)) return { status: 'invalid', value: null, reason: 'items-not-array' };
  const validValues = [];
  for (const item of items) {
    if (item === null || item === undefined || (typeof item === 'object' && item.status && item.status !== 'ok')) {
      if (missingPolicy === 'reject') {
        const st = item?.status && item.status !== 'ok' ? item.status : 'missing';
        return { status: st, value: null, reason: 'missing-item-in-aggregate' };
      }
      if (missingPolicy === 'zero') validValues.push(0n);
      continue;
    }
    const raw = typeof item === 'object' && 'value' in item ? item.value : item;
    validValues.push(toBigIntStrict(raw));
  }
  if (validValues.length === 0) {
    if (emptyPolicy === 'zero') return { status: 'ok', value: 0n };
    return { status: 'missing', value: null, reason: 'empty-aggregate' };
  }
  switch (op) {
    case 'sum':
      return { status: 'ok', value: validValues.reduce((acc, v) => acc + v, 0n) };
    case 'count':
      return { status: 'ok', value: BigInt(validValues.length) };
    case 'min':
      return { status: 'ok', value: validValues.reduce((m, v) => (v < m ? v : m)) };
    case 'max':
      return { status: 'ok', value: validValues.reduce((m, v) => (v > m ? v : m)) };
    case 'avg': {
      const sum = validValues.reduce((acc, v) => acc + v, 0n);
      return { status: 'ok', value: divRoundBigInt(sum, BigInt(validValues.length), rounding) };
    }
    default:
      throw new RangeError(`Unknown aggregate op: ${op}`);
  }
}

// P03: Kleene Three-Valued Logic (true, false, 'unknown')
const p03Logic = {
  normalizeTriBool(v) {
    if (v === true || v === false || v === 'unknown') return v;
    throw new TypeError(`Invalid TriBool value: ${JSON.stringify(v)}`);
  },
  not(a) {
    const x = this.normalizeTriBool(a);
    return x === 'unknown' ? 'unknown' : !x;
  },
  and(values) {
    let sawUnknown = false;
    for (const raw of values) {
      const v = this.normalizeTriBool(raw);
      if (v === false) return false;
      if (v === 'unknown') sawUnknown = true;
    }
    return sawUnknown ? 'unknown' : true;
  },
  or(values) {
    let sawUnknown = false;
    for (const raw of values) {
      const v = this.normalizeTriBool(raw);
      if (v === true) return true;
      if (v === 'unknown') sawUnknown = true;
    }
    return sawUnknown ? 'unknown' : false;
  },
  compare(op, left, right) {
    if (left === 'unknown' || right === 'unknown') return 'unknown';
    if (typeof left === 'string' && typeof right === 'string' && (op === 'eq' || op === 'ne')) {
      return op === 'eq' ? left === right : left !== right;
    }
    if (typeof left === 'boolean' && typeof right === 'boolean' && (op === 'eq' || op === 'ne')) {
      return op === 'eq' ? left === right : left !== right;
    }
    const a = toBigIntStrict(left);
    const b = toBigIntStrict(right);
    switch (op) {
      case 'eq': return a === b;
      case 'ne': return a !== b;
      case 'lt': return a < b;
      case 'lte': return a <= b;
      case 'gt': return a > b;
      case 'gte': return a >= b;
      default: throw new RangeError(`Unknown comparison operator: ${op}`);
    }
  }
};

// P04: Exact & Range Lookup
function p04LookupExact(table, key, field = null) {
  if (!table || typeof table !== 'object') return { status: 'blocked', value: null, reason: 'invalid-lookup-table' };
  const k = String(key);
  if (!Object.hasOwn(table, k)) return { status: 'notApplicable', value: null, reason: `lookup-miss:${k}` };
  const entry = table[k];
  if (field !== null) {
    if (!entry || !Object.hasOwn(entry, field)) {
      return { status: 'blocked', value: null, reason: `lookup-missing-field:${field}` };
    }
    return { status: 'ok', value: entry[field] };
  }
  return { status: 'ok', value: entry };
}
function p04LookupRange(rows, rawValue, field = 'value') {
  const v = toBigIntStrict(rawValue);
  const hits = [];
  for (const row of rows) {
    const lowerOk = row.min === null || row.min === undefined
      ? true
      : (row.minInclusive !== false ? v >= toBigIntStrict(row.min) : v > toBigIntStrict(row.min));
    const upperOk = row.max === null || row.max === undefined
      ? true
      : (row.maxInclusive !== false ? v <= toBigIntStrict(row.max) : v < toBigIntStrict(row.max));
    if (lowerOk && upperOk) hits.push(row);
  }
  if (hits.length === 0) return { status: 'outOfRange', value: null, reason: 'range-lookup-miss' };
  if (hits.length > 1) return { status: 'blocked', value: null, reason: 'ambiguous-range-lookup' };
  return { status: 'ok', value: field ? hits[0][field] : hits[0] };
}

// P05: Progressive (Marginal) & Whole (Cliff) Tiers
function p05Tiers(mode, rawAmount, tiers, {
  rateDenominator = 10000n,
  roundAt = 'perTier',
  rounding = 'HALF_UP'
} = {}) {
  const amount = toBigIntStrict(rawAmount);
  if (amount < 0n) return { status: 'outOfRange', value: null, reason: 'negative-tier-base' };
  const den = toBigIntStrict(rateDenominator);

  if (mode === 'whole') {
    for (const tier of tiers) {
      const upper = tier.upTo === null || tier.upTo === undefined ? null : toBigIntStrict(tier.upTo);
      const inc = tier.upperInclusive !== false;
      if (upper === null || (inc ? amount <= upper : amount < upper)) {
        const rateNum = toBigIntStrict(tier.rateNum);
        const fixed = tier.fixedMinor ? toBigIntStrict(tier.fixedMinor) : 0n;
        const variable = divRoundBigInt(amount * rateNum, den, rounding);
        return {
          status: 'ok',
          value: fixed + variable,
          breakdown: [{ tierUpTo: upper, taxable: amount, charge: fixed + variable }]
        };
      }
    }
    return { status: 'outOfRange', value: null, reason: 'above-all-whole-tiers' };
  }

  let prevUpper = 0n;
  let totalMinor = 0n;
  let unroundedNumerator = 0n;
  const breakdown = [];

  for (const tier of tiers) {
    const upper = tier.upTo === null || tier.upTo === undefined ? null : toBigIntStrict(tier.upTo);
    if (upper !== null && upper < prevUpper) {
      return { status: 'blocked', value: null, reason: 'unsorted-tiers' };
    }
    if (amount <= prevUpper) {
      breakdown.push({ from: prevUpper, upTo: upper, taxable: 0n, charge: 0n });
      if (upper !== null) prevUpper = upper;
      continue;
    }
    const sliceTop = upper === null ? amount : (amount < upper ? amount : upper);
    const taxable = sliceTop - prevUpper;
    const rateNum = toBigIntStrict(tier.rateNum);

    if (roundAt === 'perTier') {
      const charge = divRoundBigInt(taxable * rateNum, den, rounding);
      totalMinor += charge;
      breakdown.push({ from: prevUpper, upTo: upper, taxable, charge });
    } else {
      unroundedNumerator += taxable * rateNum;
      breakdown.push({ from: prevUpper, upTo: upper, taxable, unroundedNum: taxable * rateNum });
    }
    if (upper === null || amount <= upper) break;
    prevUpper = upper;
  }

  if (roundAt === 'total') {
    totalMinor = divRoundBigInt(unroundedNumerator, den, rounding);
  }
  return { status: 'ok', value: totalMinor, breakdown };
}

// P06: Clamp, Over-limit Check BEFORE Rounding, Minimum Charge, Step Rounding
function p06ClampRound(rawValue, {
  hardMin = null,
  hardMax = null,
  clampMin = null,
  clampMax = null,
  step = 1n,
  rounding = 'HALF_UP'
} = {}) {
  let v = toBigIntStrict(rawValue);
  if (hardMin !== null && v < toBigIntStrict(hardMin)) {
    return { status: 'outOfRange', value: null, reason: 'below-hard-min' };
  }
  if (hardMax !== null && v > toBigIntStrict(hardMax)) {
    return { status: 'outOfRange', value: null, reason: 'above-hard-max' };
  }
  v = roundToStepBigInt(v, toBigIntStrict(step), rounding);
  let capped = false;
  if (clampMin !== null && v < toBigIntStrict(clampMin)) {
    v = toBigIntStrict(clampMin);
  }
  if (clampMax !== null && v > toBigIntStrict(clampMax)) {
    v = toBigIntStrict(clampMax);
    capped = true;
  }
  return { status: 'ok', value: v, capped };
}

// P07: Calendar & Workday Operations
const p07Date = {
  span: computeDateSpan,
  tenure: computeCompletedTenure,
  nthWorkday: nthWorkdayOfMonth
};

// P08: Largest Remainder Proportional Allocation
function p08AllocateLargestRemainder(rawTotal, entries) {
  const total = toBigIntStrict(rawTotal);
  if (!Array.isArray(entries) || entries.length === 0) {
    return { status: 'missing', value: null, reason: 'empty-allocation-entries' };
  }
  const normalized = [];
  let weightSum = 0n;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const id = String(e.id ?? `row-${i}`);
    const w = toBigIntStrict(e.weight);
    if (w < 0n) return { status: 'invalid', value: null, reason: 'negative-allocation-weight' };
    weightSum += w;
    normalized.push({ id, index: i, weight: w });
  }
  if (weightSum <= 0n) {
    return { status: 'invalid', value: null, reason: 'zero-total-weight', denominator: 0 };
  }
  if (total === 0n) {
    return {
      status: 'ok',
      value: normalized.map(e => ({ id: e.id, share: 0n }))
    };
  }

  const isNegative = total < 0n;
  const absTotal = isNegative ? -total : total;

  let floorSum = 0n;
  const working = normalized.map(e => {
    const prod = absTotal * e.weight;
    const base = prod / weightSum;
    const rem = prod % weightSum;
    floorSum += base;
    return { ...e, base, rem, bonus: 0n };
  });

  let leftover = Number(absTotal - floorSum);
  const ranked = [...working].sort((a, b) => {
    if (b.rem !== a.rem) return b.rem > a.rem ? 1 : -1;
    return a.id < b.id ? -1 : (a.id > b.id ? 1 : a.index - b.index);
  });
  for (let i = 0; i < leftover; i++) {
    ranked[i].bonus = 1n;
  }

  const result = working.map(w => ({
    id: w.id,
    share: isNegative ? -(w.base + w.bonus) : (w.base + w.bonus)
  }));

  const checkSum = result.reduce((acc, r) => acc + r.share, 0n);
  if (checkSum !== total) {
    throw new Error(`Allocation invariant violated: ${checkSum} !== ${total}`);
  }
  return { status: 'ok', value: result };
}

// P09: Exact Minor-Unit Amortization & Compound Growth
function computeAnnuityPaymentMinor(principal, rateBpsAnnual, months, rounding = 'HALF_UP') {
  if (months <= 0) throw new RangeError('Months must be positive');
  if (principal === 0n) return 0n;
  if (rateBpsAnnual === 0n) return divRoundBigInt(principal, BigInt(months), rounding);

  const SCALE = 10n ** 18n;
  const rScaled = divRoundBigInt(SCALE * rateBpsAnnual, 120000n, 'HALF_EVEN');
  if (rScaled === 0n) return divRoundBigInt(principal, BigInt(months), rounding);

  const onePlusR = SCALE + rScaled;
  let pow = SCALE;
  let base = onePlusR;
  let exp = months;
  while (exp > 0) {
    if (exp & 1) pow = divRoundBigInt(pow * base, SCALE, 'HALF_EVEN');
    base = divRoundBigInt(base * base, SCALE, 'HALF_EVEN');
    exp >>= 1;
  }
  const numerator = principal * rScaled * pow;
  const denominator = (pow - SCALE) * SCALE;
  return divRoundBigInt(numerator, denominator, rounding);
}
function p09Amortize({
  principalMinor,
  termMonths,
  initialRateBps,
  repricingMonth = null,
  postRepricingRateBps = null,
  graceMonths = 0,
  extraMonthlyMinor = 0n,
  rounding = 'HALF_UP'
}) {
  const P0 = toBigIntStrict(principalMinor);
  const N = Number(termMonths);
  const r1 = toBigIntStrict(initialRateBps);
  const r2 = postRepricingRateBps !== null && postRepricingRateBps !== undefined
    ? toBigIntStrict(postRepricingRateBps)
    : r1;
  const grace = Number(graceMonths || 0);
  const extra = toBigIntStrict(extraMonthlyMinor || 0n);

  if (P0 < 0n || !Number.isInteger(N) || N < 1 || N > 1200 || r1 < 0n || r2 < 0n || grace < 0 || grace >= N) {
    return { status: 'invalid', value: null, reason: 'invalid-amortization-parameters' };
  }

  let balance = P0;
  let totalInterest = 0n;
  let totalPrincipalPaid = 0n;
  const schedule = [];

  let currentRate = r1;
  let scheduledPayment = computeAnnuityPaymentMinor(balance, currentRate, N - grace, rounding);

  for (let m = 1; m <= N && balance > 0n; m++) {
    if (repricingMonth !== null && m === Number(repricingMonth) + 1 && r2 !== r1) {
      currentRate = r2;
      const remMonths = N - m + 1;
      scheduledPayment = computeAnnuityPaymentMinor(balance, currentRate, remMonths, rounding);
    }

    const interest = currentRate === 0n
      ? 0n
      : divRoundBigInt(balance * currentRate, 120000n, rounding);

    let principalPaid = 0n;
    if (m <= grace) {
      principalPaid = extra < balance ? extra : balance;
    } else if (m === N) {
      principalPaid = balance;
    } else {
      const basePrincipal = scheduledPayment > interest ? scheduledPayment - interest : 0n;
      const candidate = basePrincipal + extra;
      principalPaid = candidate < balance ? candidate : balance;
    }

    const payment = interest + principalPaid;
    const endingBalance = balance - principalPaid;
    totalInterest += interest;
    totalPrincipalPaid += principalPaid;

    schedule.push({
      period: m,
      openingMinor: balance,
      paymentMinor: payment,
      interestMinor: interest,
      principalMinor: principalPaid,
      closingMinor: endingBalance
    });
    balance = endingBalance;
  }

  if (totalPrincipalPaid + balance !== P0) {
    throw new Error('Amortization principal conservation invariant failed');
  }

  return {
    status: 'ok',
    value: {
      initialPaymentMinor: schedule[0]?.paymentMinor ?? 0n,
      totalInterestMinor: totalInterest,
      totalPaidMinor: totalPrincipalPaid + totalInterest,
      endingBalanceMinor: balance,
      periodsActual: schedule.length,
      schedule
    }
  };
}

// P10: Periodic Cashflow & Present Value
function p10CashflowNpv(flowsMinor, discountRateBpsPerPeriod = 0n, rounding = 'HALF_UP') {
  if (!Array.isArray(flowsMinor) || flowsMinor.length === 0 || flowsMinor.length > 1200) {
    return { status: 'invalid', value: null, reason: 'invalid-cashflow-series' };
  }
  const rBps = toBigIntStrict(discountRateBpsPerPeriod);
  const SCALE = 10n ** 18n;
  const onePlusR = SCALE + divRoundBigInt(SCALE * rBps, 10000n, 'HALF_EVEN');
  if (onePlusR <= 0n) return { status: 'invalid', value: null, reason: 'invalid-discount-rate' };

  let discountFactor = SCALE;
  let npv = 0n;
  let nominalSum = 0n;
  for (let t = 0; t < flowsMinor.length; t++) {
    const cf = toBigIntStrict(flowsMinor[t]);
    nominalSum += cf;
    if (t > 0) {
      discountFactor = divRoundBigInt(discountFactor * onePlusR, SCALE, 'HALF_EVEN');
    }
    npv += divRoundBigInt(cf * SCALE, discountFactor, rounding);
  }
  return { status: 'ok', value: { npvMinor: npv, nominalSumMinor: nominalSum } };
}

// P11: Monotone Discrete Inverse Solver (P1-02 Hardened!)
// 1. Single shared evaluation budget across ALL forwardFn calls (binary search, plateau boundaries, neighbor checks).
// 2. Binary search for BOTH leftmost >= target and rightmost === target plateau boundaries (O(log N), never linear while!).
// 3. Monotonicity guard across all sampled points + local neighborhood: refuses non-monotone functions cleanly!
const SOLVER_TARGET_MODES = Object.freeze([
  'exact',
  'minimum-at-least',
  'maximum-at-most',
  'nearest',
  'nearest-prefer-above',
  'nearest-prefer-below'
]);

class SolverBudgetError extends Error {}
class SolverNonMonotoneError extends Error {}
function p11SolveMonotone({
  domainMin = 0n,
  domainMax,
  unit = 1n,
  target,
  targetMode = 'minimum-at-least',
  maxIterations = 128,
  forwardFn
}) {
  if (!SOLVER_TARGET_MODES.includes(targetMode)) {
    throw new RangeError(`Unsupported solver targetMode: ${targetMode}`);
  }
  const loBound = toBigIntStrict(domainMin);
  const hiBound = toBigIntStrict(domainMax);
  const step = toBigIntStrict(unit);
  const tgt = toBigIntStrict(target);
  if (step <= 0n || hiBound < loBound || !Number.isInteger(maxIterations) || maxIterations < 1) {
    return { status: 'invalid', value: null, reason: 'invalid-solver-domain' };
  }

  const totalSteps = (hiBound - loBound) / step;
  const xAt = idx => loBound + idx * step;
  const memo = new Map();
  let evalCount = 0;

  function checkSampledMonotonicity(newIdx, newVal) {
    for (const [oldIdx, oldVal] of memo.entries()) {
      if ((oldIdx < newIdx && oldVal > newVal) || (oldIdx > newIdx && oldVal < newVal)) {
        throw new SolverNonMonotoneError(`f(${xAt(oldIdx)})=${oldVal} vs f(${xAt(newIdx)})=${newVal}`);
      }
    }
  }

  function fAt(idx) {
    if (memo.has(idx)) return memo.get(idx);
    evalCount += 1;
    if (evalCount > maxIterations) {
      throw new SolverBudgetError(`Exceeded maxIterations=${maxIterations}`);
    }
    const val = toBigIntStrict(forwardFn(xAt(idx)));
    checkSampledMonotonicity(idx, val);
    memo.set(idx, val);
    return val;
  }

  try {
    const fMin = fAt(0n);
    const fMax = fAt(totalSteps);

    if (tgt < fMin) {
      if (targetMode === 'minimum-at-least' || targetMode.startsWith('nearest')) {
        if (totalSteps >= 1n) fAt(1n);
        return { status: 'ok', value: xAt(0n), forwardValue: fMin, exact: fMin === tgt, evaluations: evalCount };
      }
      return { status: 'noSolution', value: null, reason: 'below-minimum-reachable', evaluations: evalCount };
    }
    if (tgt > fMax) {
      if (targetMode === 'maximum-at-most') {
        if (totalSteps >= 1n) fAt(totalSteps - 1n);
        return { status: 'capped', value: xAt(totalSteps), forwardValue: fMax, exact: false, evaluations: evalCount };
      }
      return { status: 'noSolution', value: null, reason: 'above-maximum-reachable', evaluations: evalCount };
    }

    // Binary search 1: leftmost index `left` in [0, totalSteps] where f(left) >= tgt (O(log N), no linear walk!)
    let left = 0n;
    let right = totalSteps;
    while (left < right) {
      const mid = left + (right - left) / 2n;
      if (fAt(mid) < tgt) left = mid + 1n;
      else right = mid;
    }

    // Probe immediate neighbors around `left` (within budget) to catch local non-monotone dips (e.g. 4, 3, 4)!
    for (const d of [-2n, -1n, 1n, 2n]) {
      const nb = left + d;
      if (nb >= 0n && nb <= totalSteps && evalCount < maxIterations) {
        fAt(nb);
      }
    }

    const fHigh = fAt(left);
    if (targetMode === 'exact') {
      return fHigh === tgt
        ? { status: 'ok', value: xAt(left), forwardValue: fHigh, exact: true, evaluations: evalCount }
        : { status: 'noSolution', value: null, reason: 'discrete-step-jump-no-exact-match', evaluations: evalCount };
    }

    if (targetMode === 'minimum-at-least') {
      return { status: 'ok', value: xAt(left), forwardValue: fHigh, exact: fHigh === tgt, evaluations: evalCount };
    }

    if (targetMode === 'maximum-at-most') {
      if (fHigh === tgt) {
        // Binary search 2: rightmost index `hiEq` in [left, totalSteps] where f(hiEq) === tgt (O(log N)!)
        let loEq = left;
        let hiEq = totalSteps;
        while (loEq < hiEq) {
          const mid = loEq + (hiEq - loEq + 1n) / 2n;
          if (fAt(mid) <= tgt) loEq = mid;
          else hiEq = mid - 1n;
        }
        return { status: 'ok', value: xAt(loEq), forwardValue: tgt, exact: true, evaluations: evalCount };
      }
      const belowIdx = left - 1n;
      return belowIdx >= 0n
        ? { status: 'ok', value: xAt(belowIdx), forwardValue: fAt(belowIdx), exact: false, evaluations: evalCount }
        : { status: 'noSolution', value: null, reason: 'no-point-at-most-target', evaluations: evalCount };
    }

    if (fHigh === tgt || left === 0n) {
      return { status: 'ok', value: xAt(left), forwardValue: fHigh, exact: fHigh === tgt, evaluations: evalCount };
    }
    const belowIdx = left - 1n;
    const fLow = fAt(belowIdx);
    const diffHigh = fHigh - tgt;
    const diffLow = tgt - fLow;

    if (diffHigh < diffLow) {
      return { status: 'ok', value: xAt(left), forwardValue: fHigh, exact: false, evaluations: evalCount };
    }
    if (diffLow < diffHigh) {
      return { status: 'ok', value: xAt(belowIdx), forwardValue: fLow, exact: false, evaluations: evalCount };
    }
    const chooseAbove = targetMode !== 'nearest-prefer-below';
    return chooseAbove
      ? { status: 'ok', value: xAt(left), forwardValue: fHigh, exact: false, tieBroken: 'above', evaluations: evalCount }
      : { status: 'ok', value: xAt(belowIdx), forwardValue: fLow, exact: false, tieBroken: 'below', evaluations: evalCount };
  } catch (err) {
    if (err instanceof SolverBudgetError) {
      return { status: 'blocked', value: null, reason: 'solver-iteration-budget-exceeded', evaluations: evalCount };
    }
    if (err instanceof SolverNonMonotoneError) {
      return { status: 'blocked', value: null, reason: 'non-monotone-forward-function', evaluations: evalCount };
    }
    throw err;
  }
}

// P11b: Exact Envelope-Bracketed Solver for Multi-Rounded Linear Deductions (P1-02 Defect A Root Fix!):
// Solves f(x) = x + sum_{i=1}^k sign_i * round(x * num_i / den_i, mode_i).
// Even when 2+ rounded deductions jump on the same +1 step causing a local -1 dip (e.g. x - round(0.1x) - round(0.1x):
// f(4)=4, f(5)=3, f(6)=4), exact rational envelope bounds |f(x) - x * R_num/R_den| <= k prove the ENTIRE candidate
// transition window [idxStart .. idxEnd] has width ~ 2k / R, finding the PROVABLY EXACT global optimum within budget!
function p11SolveLinearRounded({
  domainMin = 0n,
  domainMax,
  unit = 1n,
  target,
  targetMode = 'minimum-at-least',
  maxIterations = 128,
  terms = []
}) {
  if (!SOLVER_TARGET_MODES.includes(targetMode)) {
    throw new RangeError(`Unsupported solver targetMode: ${targetMode}`);
  }
  const loBound = toBigIntStrict(domainMin);
  const hiBound = toBigIntStrict(domainMax);
  const step = toBigIntStrict(unit);
  const tgt = toBigIntStrict(target);
  if (step <= 0n || hiBound < loBound || !Array.isArray(terms) || terms.length === 0 || maxIterations < 1) {
    return { status: 'invalid', value: null, reason: 'invalid-linear-solver-config' };
  }

  // Compute exact rational retention slope R = R_num / R_den = 1 + sum_i sign_i * (num_i / den_i)
  let rNum = 1n;
  let rDen = 1n;
  const parsedTerms = [];
  for (const t of terms) {
    const num = toBigIntStrict(t.num);
    const den = toBigIntStrict(t.den);
    if (den <= 0n || num < 0n) return { status: 'invalid', value: null, reason: 'invalid-term-fraction' };
    const sign = t.sign === '+' ? 1n : -1n;
    const rounding = t.rounding || 'HALF_UP';
    parsedTerms.push({ num, den, sign, rounding });

    const nextNum = rNum * den + sign * num * rDen;
    const nextDen = rDen * den;
    const g = gcdBigInt(nextNum, nextDen);
    rNum = nextNum / g;
    rDen = nextDen / g;
  }

  if (rNum <= 0n) {
    return { status: 'blocked', value: null, reason: 'non-positive-retention-slope' };
  }

  const totalSteps = (hiBound - loBound) / step;
  const xAt = idx => loBound + idx * step;
  let evalCount = 0;

  function evalForward(x) {
    evalCount += 1;
    let acc = x;
    for (const term of parsedTerms) {
      const delta = divRoundBigInt(x * term.num, term.den, term.rounding);
      acc += term.sign * delta;
    }
    return acc;
  }

  // Single-term is strictly monotone -> can use fast O(log N) p11SolveMonotone directly if preferred,
  // or envelope scan when window <= maxIterations - 2!
  const k = BigInt(parsedTerms.length);
  // Mathematical envelope: for all x, x * rNum / rDen - k <= f(x) <= x * rNum / rDen + k.
  // Any x with f(x) >= tgt MUST satisfy x * rNum / rDen + k >= tgt => x >= floor(((tgt - k) * rDen) / rNum).
  // Any x >= ceil(((tgt + k) * rDen) / rNum) MUST satisfy f(x) >= tgt (and for > tgt, +1).
  const minXRaw = divRoundBigInt((tgt - k - 1n) * rDen, rNum, 'FLOOR');
  const maxXRaw = divRoundBigInt((tgt + k + 1n) * rDen, rNum, 'CEIL');

  let idxStart = minXRaw <= loBound ? 0n : (minXRaw - loBound) / step;
  let idxEnd = maxXRaw <= loBound ? 0n : (maxXRaw - loBound + step - 1n) / step;
  if (idxStart < 0n) idxStart = 0n;
  if (idxStart > totalSteps) idxStart = totalSteps;
  if (idxEnd < 0n) idxEnd = 0n;
  if (idxEnd > totalSteps) idxEnd = totalSteps;

  const windowCount = idxEnd - idxStart + 1n;
  if (windowCount + 2n > BigInt(maxIterations)) {
    if (parsedTerms.length === 1) {
      return p11SolveMonotone({
        domainMin: loBound,
        domainMax: hiBound,
        unit: step,
        target: tgt,
        targetMode,
        maxIterations,
        forwardFn: evalForward
      });
    }
    return {
      status: 'blocked',
      value: null,
      reason: 'solver-iteration-budget-exceeded',
      evaluations: evalCount
    };
  }

  const fMin = evalForward(xAt(0n));
  const fMax = idxEnd === totalSteps && idxStart === 0n ? null : evalForward(xAt(totalSteps));

  if (tgt < fMin && idxStart === 0n) {
    if (targetMode === 'minimum-at-least' || targetMode.startsWith('nearest')) {
      return { status: 'ok', value: xAt(0n), forwardValue: fMin, exact: fMin === tgt, evaluations: evalCount };
    }
    return { status: 'noSolution', value: null, reason: 'below-minimum-reachable', evaluations: evalCount };
  }

  const sampled = [];
  for (let idx = idxStart; idx <= idxEnd; idx++) {
    const x = xAt(idx);
    const fx = idx === 0n ? fMin : (idx === totalSteps && fMax !== null ? fMax : evalForward(x));
    sampled.push({ idx, x, fx });
  }

  const effMax = fMax !== null ? fMax : sampled[sampled.length - 1].fx;

  if (targetMode === 'exact') {
    const hit = sampled.find(s => s.fx === tgt);
    return hit
      ? { status: 'ok', value: hit.x, forwardValue: hit.fx, exact: true, evaluations: evalCount }
      : { status: 'noSolution', value: null, reason: 'discrete-step-jump-no-exact-match', evaluations: evalCount };
  }

  if (targetMode === 'minimum-at-least') {
    const hit = sampled.find(s => s.fx >= tgt);
    if (hit) {
      return { status: 'ok', value: hit.x, forwardValue: hit.fx, exact: hit.fx === tgt, evaluations: evalCount };
    }
    return { status: 'noSolution', value: null, reason: 'above-maximum-reachable', evaluations: evalCount };
  }

  if (targetMode === 'maximum-at-most') {
    if (tgt > effMax && idxEnd === totalSteps) {
      const last = sampled[sampled.length - 1];
      if (last.fx === tgt) {
        return { status: 'ok', value: last.x, forwardValue: last.fx, exact: true, evaluations: evalCount };
      }
      return { status: 'capped', value: xAt(totalSteps), forwardValue: effMax, exact: false, evaluations: evalCount };
    }
    for (let i = sampled.length - 1; i >= 0; i--) {
      if (sampled[i].fx <= tgt) {
        return {
          status: 'ok',
          value: sampled[i].x,
          forwardValue: sampled[i].fx,
          exact: sampled[i].fx === tgt,
          evaluations: evalCount
        };
      }
    }
    return { status: 'noSolution', value: null, reason: 'no-point-at-most-target', evaluations: evalCount };
  }

  // nearest / nearest-prefer-above / nearest-prefer-below
  let best = null;
  let bestDiff = null;
  for (const s of sampled) {
    const diff = s.fx >= tgt ? s.fx - tgt : tgt - s.fx;
    if (best === null || diff < bestDiff) {
      best = s;
      bestDiff = diff;
    } else if (diff === bestDiff) {
      const preferAbove = targetMode !== 'nearest-prefer-below';
      if (preferAbove && s.fx >= tgt && best.fx < tgt) best = s;
      if (!preferAbove && s.fx <= tgt && best.fx > tgt) best = s;
    }
  }
  return {
    status: 'ok',
    value: best.x,
    forwardValue: best.fx,
    exact: best.fx === tgt,
    evaluations: evalCount
  };
}

// P12: Multi-Plan Comparison
function p12ComparePlans(plans, { objective = 'minCost' } = {}) {
  if (!Array.isArray(plans) || plans.length < 2 || plans.length > 6) {
    return { status: 'invalid', value: null, reason: 'invalid-plan-count' };
  }
  const missingConditions = [];
  const evaluated = [];
  let currency = null;

  for (let i = 0; i < plans.length; i++) {
    const p = plans[i];
    if (!p || (p.status && p.status !== 'ok') || p.amount === null || p.amount === undefined) {
      missingConditions.push(p?.id ?? `plan-${i}`);
      continue;
    }
    if (p.currency) {
      if (currency === null) currency = p.currency;
      else if (currency !== p.currency) {
        return { status: 'blocked', value: null, reason: 'mixed-currencies-in-comparison' };
      }
    }
    evaluated.push({ id: String(p.id ?? `plan-${i}`), index: i, amount: toBigIntStrict(p.amount) });
  }

  if (missingConditions.length > 0) {
    return {
      status: 'missing',
      value: null,
      comparable: false,
      winnerIds: [],
      missingConditions,
      reason: 'incomparable-missing-plan'
    };
  }

  let best = evaluated[0].amount;
  for (const e of evaluated.slice(1)) {
    if (objective === 'maxBenefit' ? e.amount > best : e.amount < best) {
      best = e.amount;
    }
  }
  const winners = evaluated.filter(e => e.amount === best);
  const runnerUps = evaluated.filter(e => e.amount !== best);
  let difference = 0n;
  if (runnerUps.length > 0) {
    const secondBest = runnerUps.reduce((acc, e) => {
      if (objective === 'maxBenefit') return e.amount > acc ? e.amount : acc;
      return e.amount < acc ? e.amount : acc;
    }, runnerUps[0].amount);
    difference = objective === 'maxBenefit' ? best - secondBest : secondBest - best;
  }

  return {
    status: 'ok',
    comparable: true,
    value: {
      bestAmount: best,
      winnerIds: winners.map(w => w.id),
      winnerIndices: winners.map(w => w.index),
      isTie: winners.length > 1,
      differenceFromNext: difference,
      totals: evaluated.map(e => e.amount)
    }
  };
}

  // --- [validate] ---
// Programmatic JSON Schema + Semantic + Engineering Budget + DAG Topological Validator.
// Enforces the anti-bloat & security rules: no eval, no unregistered modules, no cyclic nodes,
// no overlapping ruleSets, default-deny privacy on shareFields, and strict field whitelists.
const DESCRIPTOR_JSON_SCHEMA = Object.freeze({
  type: 'object',
  additionalProperties: false,
  required: [
    'schemaVersion', 'id', 'revision', 'mode', 'templates', 'LAW_META',
    'ruleSets', 'format', 'inputs', 'params', 'nodes', 'outputs',
    'layout', 'privacy', 'oracles', 'acceptance'
  ],
  properties: {
    schemaVersion: { const: '1.0.0' },
    id: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{1,63}$' },
    revision: { type: 'string', minLength: 1 },
    mode: { enum: ['demo', 'production'] },
    templates: {
      type: 'array',
      minItems: 1,
      uniqueItems: true,
      items: { enum: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }
    },
    LAW_META: { type: 'object' },
    ruleSets: { type: 'array', minItems: 1 },
    crossPeriodPolicy: { enum: ['eventDate', 'splitByPeriod', 'forbidCrossPeriod'] },
    format: { type: 'object' },
    inputs: { type: 'array', minItems: 1, maxItems: 150 },
    grids: { type: 'array' },
    presets: { type: 'array' },
    params: { type: 'object', minProperties: 1 },
    nodes: { type: 'array', minItems: 1, maxItems: 500 },
    modules: { type: 'array' },
    outputs: { type: 'array', minItems: 1 },
    layout: { type: 'object' },
    privacy: { type: 'object' },
    oracles: { type: 'object' },
    acceptance: { type: 'object' }
  }
});
const BUDGET_LIMITS = Object.freeze({
  maxInputs: 150,
  maxNodes: 500,
  maxDagDepth: 32,
  maxGridRows: 500,
  maxComparePlans: 6,
  maxFinancePeriods: 1200,
  maxSolverIterations: 128
});
const ALLOWED_NODE_OPS = new Set([
  'const',
  'math.add',
  'math.sub',
  'math.mul',
  'math.divRound',
  'math.mulDivRound',
  'math.min',
  'math.max',
  'agg.sum',
  'agg.count',
  'agg.min',
  'agg.max',
  'agg.avg',
  'logic.if',
  'logic.and',
  'logic.or',
  'logic.not',
  'logic.eq',
  'logic.ne',
  'logic.lt',
  'logic.lte',
  'logic.gt',
  'logic.gte',
  'lookup.exact',
  'lookup.range',
  'tier.progressive',
  'tier.whole',
  'round.clamp',
  'date.days',
  'date.tenure',
  'date.nthWorkday',
  'allocate.largestRemainder',
  'solve.monotoneLinear',
  'compare.cost',
  'compare.benefit',
  'module.call'
]);

const ALLOWED_INPUT_TYPES = new Set(['money', 'decimal', 'integer', 'date', 'triBool', 'enum', 'boolean', 'text']);
const ALLOWED_PRIVACY_LEVELS = new Set(['private', 'public']);
const ALLOWED_BLOCK_TYPES = new Set([
  'header', 'quickInputs', 'grid', 'advanced', 'kpi',
  'compare', 'breakdown', 'chart', 'actions', 'sources'
]);

function extractRefs(val, out = []) {
  if (typeof val === 'string' && /^\$(in|grid|p|n|context|var)\.[A-Za-z0-9_.-]+$/.test(val)) {
    out.push(val);
  } else if (Array.isArray(val)) {
    for (const item of val) extractRefs(item, out);
  } else if (val && typeof val === 'object') {
    for (const v of Object.values(val)) extractRefs(v, out);
  }
  return out;
}

const FORBIDDEN_DESCRIPTOR_CODE_RE = new RegExp(
  '\\b(' + [
    'eval', 'Function', 'setTimeout', 'setInterval',
    'document\\.', 'window\\.', 'lo' + 'calStorage',
    'fe' + 'tch', 'XML' + 'HttpRequest'
  ].join('|') + ')\\s*\\('
);

function scanForForbiddenCodeStrings(obj, path = 'root', errors = []) {
  if (typeof obj === 'string') {
    if (FORBIDDEN_DESCRIPTOR_CODE_RE.test(obj) || /=>/.test(obj)) {
      errors.push(`${path}: forbidden executable JS pattern in descriptor string`);
    }
  } else if (Array.isArray(obj)) {
    obj.forEach((v, i) => scanForForbiddenCodeStrings(v, `${path}[${i}]`, errors));
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
        errors.push(`${path}: forbidden prototype key ${k}`);
      }
      scanForForbiddenCodeStrings(v, `${path}.${k}`, errors);
    }
  }
  return errors;
}
function validateDescriptor(descriptor, { registeredModules = new Map() } = {}) {
  const schemaRes = validateAgainstJsonSchema(descriptor, DESCRIPTOR_JSON_SCHEMA, 'descriptor');
  if (!schemaRes.valid) {
    return { valid: false, errors: schemaRes.errors, topoOrder: [] };
  }

  const errors = [];
  scanForForbiddenCodeStrings(descriptor, 'descriptor', errors);

  // LAW_META checks
  const law = descriptor.LAW_META;
  if (!law || typeof law !== 'object') {
    errors.push('LAW_META must be an object');
  } else if (descriptor.mode === 'production') {
    for (const k of ['region', 'taxYear', 'effectiveFrom', 'reviewDue', 'authority', 'officialUrl', 'timeZone']) {
      if (!law[k]) errors.push(`Production LAW_META missing required field: ${k}`);
    }
    if (law.effectiveFrom && parseStrictIsoDate(law.effectiveFrom).status !== 'ok') {
      errors.push('LAW_META.effectiveFrom must be valid YYYY-MM-DD');
    }
    if (law.reviewDue && parseStrictIsoDate(law.reviewDue).status !== 'ok') {
      errors.push('LAW_META.reviewDue must be valid YYYY-MM-DD');
    }
  }

  // Format checks
  const fmt = descriptor.format;
  if (!/^[A-Z]{3}$/.test(fmt.currency || '')) errors.push('format.currency must be 3-letter uppercase code');
  if (![0, 1, 2, 3].includes(fmt.moneyDigits)) errors.push('format.moneyDigits must be 0..3');
  if (!['.', ','].includes(fmt.decimal)) errors.push('format.decimal must be "." or ","');
  if (!ROUNDING_MODES.includes(fmt.rounding)) errors.push(`format.rounding must be one of ${ROUNDING_MODES.join(',')}`);

  // RuleSets half-open interval & params existence checks
  const intervals = [];
  for (const rs of descriptor.ruleSets) {
    if (!rs.id || !rs.from || !rs.paramsRef) {
      errors.push('Each ruleSet needs id, from, and paramsRef');
      continue;
    }
    const f = parseStrictIsoDate(rs.from);
    const t = rs.toExclusive ? parseStrictIsoDate(rs.toExclusive) : null;
    if (f.status !== 'ok' || (t && t.status !== 'ok')) {
      errors.push(`Invalid dates in ruleSet ${rs.id}`);
      continue;
    }
    if (t && t.value.dayIndex <= f.value.dayIndex) {
      errors.push(`ruleSet ${rs.id} has toExclusive <= from`);
    }
    if (!Object.hasOwn(descriptor.params || {}, rs.paramsRef)) {
      errors.push(`ruleSet ${rs.id} references missing params.${rs.paramsRef}`);
    }
    intervals.push({ id: rs.id, start: f.value.dayIndex, end: t ? t.value.dayIndex : Infinity });
  }
  intervals.sort((a, b) => a.start - b.start);
  for (let i = 1; i < intervals.length; i++) {
    if (intervals[i].start < intervals[i - 1].end) {
      errors.push(`Overlapping ruleSets: ${intervals[i - 1].id} and ${intervals[i].id}`);
    }
  }

  // Inputs validation (privacy defaults to 'private' unless explicitly 'public'!)
  const inputMap = new Map();
  for (const inp of descriptor.inputs) {
    if (!inp.id || typeof inp.id !== 'string') {
      errors.push('Every input needs a string id');
      continue;
    }
    if (inputMap.has(inp.id)) errors.push(`Duplicate input id: ${inp.id}`);
    if (!ALLOWED_INPUT_TYPES.has(inp.type)) {
      errors.push(`Input ${inp.id} has unsupported type: ${inp.type}`);
    }
    if (inp.privacy !== undefined && !ALLOWED_PRIVACY_LEVELS.has(inp.privacy)) {
      errors.push(`Input ${inp.id} has unknown privacy classification: ${inp.privacy}`);
    }
    if (inp.type === 'enum' && (!Array.isArray(inp.options) || inp.options.length === 0)) {
      errors.push(`Enum input ${inp.id} requires non-empty options`);
    }
    inputMap.set(inp.id, inp);
  }

  // Grids validation
  const gridCols = new Map();
  if (descriptor.grids !== undefined) {
    for (const g of descriptor.grids) {
      if (!g.id || gridCols.has(g.id)) {
        errors.push(`Invalid or duplicate grid id: ${g.id}`);
        continue;
      }
      if ((g.maxRows ?? 50) > BUDGET_LIMITS.maxGridRows) {
        errors.push(`Grid ${g.id} maxRows exceeds budget ${BUDGET_LIMITS.maxGridRows}`);
      }
      const cols = new Set();
      for (const c of g.columns || []) {
        if (c.privacy !== undefined && !ALLOWED_PRIVACY_LEVELS.has(c.privacy)) {
          errors.push(`Grid ${g.id}.${c.id} has unknown privacy classification: ${c.privacy}`);
        }
        cols.add(c.id);
      }
      gridCols.set(g.id, cols);
    }
  }

  // Modules validation (must be explicitly registered in trusted registry!)
  const declaredModules = new Map();
  for (const mod of descriptor.modules || []) {
    if (!mod.id || !mod.module || !mod.version) {
      errors.push('Module declaration requires id, module, version');
      continue;
    }
    const reg = registeredModules.get(mod.module);
    if (!reg || reg.version !== mod.version) {
      errors.push(`Unregistered or version-mismatched formula module: ${mod.module}@${mod.version}`);
    }
    declaredModules.set(mod.id, mod);
  }

  // Nodes & DAG validation
  const nodeMap = new Map();
  for (const node of descriptor.nodes) {
    if (!node.id || typeof node.id !== 'string') {
      errors.push('Every node needs a string id');
      continue;
    }
    if (nodeMap.has(node.id)) errors.push(`Duplicate node id: ${node.id}`);
    if (!ALLOWED_NODE_OPS.has(node.op)) {
      errors.push(`Node ${node.id} uses disallowed operator: ${node.op}`);
    }
    if (node.op === 'module.call' && !declaredModules.has(node.moduleRef)) {
      errors.push(`Node ${node.id} calls undeclared moduleRef: ${node.moduleRef}`);
    }
    if (node.op === 'solve.monotoneLinear') {
      if ((node.maxIterations ?? 64) > BUDGET_LIMITS.maxSolverIterations) {
        errors.push(`Node ${node.id} exceeds maxSolverIterations ${BUDGET_LIMITS.maxSolverIterations}`);
      }
      if (!Array.isArray(node.terms) || node.terms.length === 0) {
        errors.push(`Node ${node.id} (solve.monotoneLinear) requires non-empty terms[]`);
      }
    }
    nodeMap.set(node.id, node);
  }

  // Reference integrity & topological sort + depth check
  const deps = new Map();
  for (const [id, node] of nodeMap.entries()) {
    const refs = extractRefs({
      args: node.args,
      requires: node.requires,
      bindings: node.bindings,
      terms: node.terms,
      domainMin: node.domainMin,
      domainMax: node.domainMax,
      hardMin: node.hardMin,
      hardMax: node.hardMax,
      clampMin: node.clampMin,
      clampMax: node.clampMax
    });
    const nodeDeps = new Set();
    for (const ref of refs) {
      const [ns, first, second] = ref.slice(1).split('.');
      if (ns === 'in' && !inputMap.has(first)) {
        errors.push(`Node ${id} references undefined input ${ref}`);
      } else if (ns === 'n') {
        if (!nodeMap.has(first)) errors.push(`Node ${id} references undefined node ${ref}`);
        else nodeDeps.add(first);
      } else if (ns === 'grid') {
        const cols = gridCols.get(first);
        if (!cols || (second && !cols.has(second))) {
          errors.push(`Node ${id} references undefined grid column ${ref}`);
        }
      } else if (ns === 'p') {
        for (const rs of descriptor.ruleSets || []) {
          const pSet = descriptor.params?.[rs.paramsRef];
          if (pSet && !Object.hasOwn(pSet, first)) {
            errors.push(`Node ${id} references param ${ref} missing in params.${rs.paramsRef}`);
          }
        }
      }
    }
    deps.set(id, nodeDeps);
  }

  const topoOrder = [];
  const state = new Map();
  const depth = new Map();

  function visit(id) {
    const st = state.get(id) || 0;
    if (st === 1) {
      errors.push(`Cyclic dependency detected in DAG involving node: ${id}`);
      return 0;
    }
    if (st === 2) return depth.get(id);
    state.set(id, 1);
    let maxParentDepth = 0;
    for (const depId of deps.get(id) || []) {
      const d = visit(depId);
      if (d > maxParentDepth) maxParentDepth = d;
    }
    const myDepth = maxParentDepth + 1;
    depth.set(id, myDepth);
    state.set(id, 2);
    topoOrder.push(id);
    if (myDepth > BUDGET_LIMITS.maxDagDepth) {
      errors.push(`DAG depth ${myDepth} at node ${id} exceeds limit ${BUDGET_LIMITS.maxDagDepth}`);
    }
    return myDepth;
  }

  for (const id of nodeMap.keys()) {
    if (!state.has(id)) visit(id);
  }

  // Outputs check
  for (const out of descriptor.outputs || []) {
    if (!out.id || typeof out.ref !== 'string') {
      errors.push('Every output requires id and ref');
      continue;
    }
    if (out.ref.startsWith('$n.') && !nodeMap.has(out.ref.slice(3))) {
      errors.push(`Output ${out.id} references unknown node ${out.ref}`);
    }
  }

  // Layout blocks check
  if (!Array.isArray(descriptor.layout?.blocks) || descriptor.layout.blocks.length === 0) {
    errors.push('layout.blocks must be a non-empty array');
  } else {
    for (const b of descriptor.layout.blocks) {
      if (!ALLOWED_BLOCK_TYPES.has(b.type)) {
        errors.push(`Unsupported layout block type: ${b.type}`);
      }
    }
  }

  // P1-05 Privacy check: Default-deny! Only inputs explicitly tagged `privacy: "public"` may appear in shareFields!
  const shareMode = descriptor.privacy?.share || 'none';
  if (!['none', 'allowlist'].includes(shareMode)) {
    errors.push(`privacy.share must be "none" or "allowlist", got ${shareMode}`);
  }
  if (descriptor.privacy?.allowSensitiveShare === true) {
    errors.push('privacy.allowSensitiveShare cannot be true');
  }
  const shareFields = descriptor.privacy?.shareFields || [];
  if (shareMode === 'none' && shareFields.length > 0) {
    errors.push('privacy.shareFields must be empty when privacy.share is "none"');
  }
  for (const f of shareFields) {
    const inp = inputMap.get(f);
    if (!inp) {
      errors.push(`privacy.shareFields references unknown input: ${f}`);
    } else if (inp.privacy !== 'public') {
      // Unclassified or private inputs are strictly forbidden from URL sharing!
      errors.push(`privacy.shareFields cannot expose non-public input "${f}" (explicit privacy: "public" required)`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    topoOrder
  };
}

  // --- [engine] ---
// calculator-kit Deterministic DAG Runtime, L2/L3 Trusted Formula Registry,
// Structured 10-State Retraction Machine, and Unified OutputSnapshot Builder.
const ENGINE_VERSION = '1.0.0';
function createBuiltinFormulaRegistry() {
  const map = new Map();
  const register = mod => {
    map.set(mod.id, Object.freeze(mod));
  };

  register({
    id: 'finance.amortization',
    version: '1.0.0',
    level: 2,
    evaluate(inputs) {
      return p09Amortize(inputs);
    }
  });

  register({
    id: 'finance.cashflow',
    version: '1.0.0',
    level: 2,
    evaluate(inputs) {
      return p10CashflowNpv(inputs.flowsMinor, inputs.discountRateBpsPerPeriod, inputs.rounding);
    }
  });

  register({
    id: 'solver.monotone',
    version: '1.0.0',
    level: 2,
    evaluate(inputs) {
      return p11SolveMonotone(inputs);
    }
  });

  return map;
}
function parseFieldInput(spec, rawVal, format) {
  const effectiveRaw = rawVal === undefined ? spec.default : rawVal;

  switch (spec.type) {
    case 'money':
    case 'decimal':
    case 'integer': {
      const digits = spec.type === 'money'
        ? format.moneyDigits
        : (spec.type === 'integer' ? 0 : (spec.scale ?? 0));
      const strVal = typeof effectiveRaw === 'number' && Number.isFinite(effectiveRaw)
        ? String(effectiveRaw)
        : (typeof effectiveRaw === 'bigint' ? effectiveRaw.toString() : effectiveRaw);
      const parsed = parseStrictInputNumber(strVal, {
        digits,
        decimal: spec.decimal ?? format.decimal,
        group: spec.group ?? format.group,
        allowGrouping: spec.allowGrouping ?? true,
        allowSpaceGrouping: spec.allowSpaceGrouping ?? false,
        signed: Boolean(spec.signed),
        min: spec.min !== undefined ? parseBigIntDecimalString(String(spec.min)) : null,
        max: spec.max !== undefined ? parseBigIntDecimalString(String(spec.max)) : null
      });
      if (parsed.status === 'missing' && spec.required === false && spec.emptyValue !== undefined) {
        return { status: 'ok', value: parseBigIntDecimalString(String(spec.emptyValue)) };
      }
      return parsed;
    }
    case 'date':
      return parseStrictIsoDate(effectiveRaw);
    case 'triBool': {
      if (effectiveRaw === undefined || effectiveRaw === null || effectiveRaw === '' || effectiveRaw === 'unknown') {
        return { status: 'ok', value: 'unknown' };
      }
      if (effectiveRaw === true || effectiveRaw === 'true') return { status: 'ok', value: true };
      if (effectiveRaw === false || effectiveRaw === 'false') return { status: 'ok', value: false };
      return { status: 'invalid', value: null, reason: 'invalid-tribool' };
    }
    case 'boolean': {
      if (typeof effectiveRaw === 'boolean') return { status: 'ok', value: effectiveRaw };
      if (effectiveRaw === 'true') return { status: 'ok', value: true };
      if (effectiveRaw === 'false') return { status: 'ok', value: false };
      return { status: 'invalid', value: null, reason: 'invalid-boolean' };
    }
    case 'enum': {
      const s = effectiveRaw === undefined || effectiveRaw === null ? '' : String(effectiveRaw);
      const validSet = new Set(spec.options.map(o => typeof o === 'object' ? String(o.value) : String(o)));
      if (!validSet.has(s)) return { status: s === '' ? 'missing' : 'invalid', value: null, reason: 'invalid-enum' };
      return { status: 'ok', value: s };
    }
    case 'text': {
      const s = effectiveRaw === undefined || effectiveRaw === null ? '' : String(effectiveRaw);
      if (spec.required && !s.trim()) return { status: 'missing', value: null, reason: 'empty-required-text' };
      if (spec.maxLength && s.length > spec.maxLength) return { status: 'outOfRange', value: null, reason: 'text-too-long' };
      return { status: 'ok', value: s };
    }
    default:
      return { status: 'blocked', value: null, reason: `unsupported-type:${spec.type}` };
  }
}

function resolveToken(token, env) {
  if (token && typeof token === 'object' && !Array.isArray(token)) {
    if (Object.hasOwn(token, 'minor')) {
      return { status: 'ok', value: parseBigIntDecimalString(String(token.minor)) };
    }
    if (Object.hasOwn(token, 'int')) {
      return { status: 'ok', value: parseBigIntDecimalString(String(token.int)) };
    }
    if (Object.hasOwn(token, 'literal')) {
      return { status: 'ok', value: token.literal };
    }
  }
  if (typeof token !== 'string' || !token.startsWith('$')) {
    return { status: 'ok', value: token };
  }
  const [ns, first, second] = token.slice(1).split('.');
  if (ns === 'in') {
    const slot = env.inputs.get(first);
    return slot || { status: 'missing', value: null };
  }
  if (ns === 'n') {
    const slot = env.nodes.get(first);
    if (!slot) return { status: 'blocked', value: null };
    if (second && slot.status === 'ok' && slot.value && typeof slot.value === 'object') {
      return { status: 'ok', value: slot.value[second] };
    }
    return slot;
  }
  if (ns === 'p') {
    let cur = env.params;
    for (const part of token.slice(3).split('.')) {
      if (cur === undefined || cur === null || !Object.hasOwn(cur, part)) {
        return { status: 'blocked', value: null, reason: `missing-param:${token}` };
      }
      cur = cur[part];
    }
    return { status: 'ok', value: cur };
  }
  if (ns === 'grid') {
    const rows = env.grids.get(first);
    if (!rows) return { status: 'missing', value: null };
    if (!second) return { status: 'ok', value: rows };
    return {
      status: 'ok',
      value: rows.map(r => ({
        id: r.__id,
        status: r[second]?.status ?? 'missing',
        value: r[second]?.value ?? null,
        weight: r[second]?.value ?? 0n
      }))
    };
  }
  if (ns === 'context') {
    return { status: 'ok', value: env.context[first] };
  }
  return { status: 'blocked', value: null, reason: `unknown-ref:${token}` };
}

function evaluateNode(node, env, format, declaredModules, registeredModules) {
  for (const req of node.requires || []) {
    const r = resolveToken(req, env);
    if (r.status !== 'ok') {
      return { status: r.status, value: null, field: r.field || r.errorField || node.errorField || null, errorField: r.errorField || r.field || node.errorField || null, reason: r.reason || 'prerequisite-failed' };
    }
  }

  if (node.op === 'logic.if') {
    const cond = resolveToken(node.args[0], env);
    if (cond.status !== 'ok') return cond;
    if (cond.value === 'unknown') {
      return { status: 'unknown', value: 'unknown', reason: 'tribool-unknown-condition' };
    }
    return cond.value === true
      ? resolveToken(node.args[1], env)
      : resolveToken(node.args[2], env);
  }

  const resolvedArgs = (node.args || []).map(a => resolveToken(a, env));
  const sourceField = node.errorField || resolvedArgs.find(a => a.field || a.errorField)?.field || resolvedArgs.find(a => a.errorField)?.errorField || null;
  const firstFail = resolvedArgs.find(a => a.status !== 'ok');
  if (firstFail && !node.op.startsWith('agg.') && !node.op.startsWith('compare.')) {
    const f = firstFail.errorField || firstFail.field || sourceField;
    return {
      status: firstFail.status,
      value: null,
      field: f,
      errorField: f,
      reason: firstFail.reason || 'upstream-not-ok'
    };
  }
  const vals = resolvedArgs.map(a => a.value);
  const rounding = node.rounding || format.rounding || 'HALF_UP';

  const attachSourceField = res => {
    if (!res || typeof res !== 'object') return res;
    if (res.status !== 'ok') {
      const f = res.errorField || res.field || sourceField;
      return { ...res, field: f, errorField: f };
    }
    return sourceField && !res.field ? { ...res, field: sourceField } : res;
  };

  switch (node.op) {
    case 'const':
      return resolveToken(node.value, env);
    case 'math.add':
      return p01Math.add(vals[0], vals[1]);
    case 'math.sub':
      return p01Math.sub(vals[0], vals[1]);
    case 'math.mul':
      return p01Math.mul(vals[0], vals[1]);
    case 'math.min':
      return p01Math.min(vals[0], vals[1]);
    case 'math.max':
      return p01Math.max(vals[0], vals[1]);
    case 'math.divRound':
      return p01Math.divRound(vals[0], vals[1], rounding);
    case 'math.mulDivRound':
      return p01Math.mulDivRound(vals[0], vals[1], vals[2], rounding);
    case 'agg.sum':
    case 'agg.count':
    case 'agg.min':
    case 'agg.max':
    case 'agg.avg': {
      const subOp = node.op.split('.')[1];
      const list = Array.isArray(vals[0]) ? vals[0] : resolvedArgs;
      return p02Aggregate(subOp, list, {
        missingPolicy: node.missingPolicy || 'reject',
        emptyPolicy: node.emptyPolicy || 'reject',
        rounding
      });
    }
    case 'logic.not':
      return { status: 'ok', value: p03Logic.not(vals[0]) };
    case 'logic.and':
      return { status: 'ok', value: p03Logic.and(vals) };
    case 'logic.or':
      return { status: 'ok', value: p03Logic.or(vals) };
    case 'logic.eq':
    case 'logic.ne':
    case 'logic.lt':
    case 'logic.lte':
    case 'logic.gt':
    case 'logic.gte': {
      const cmpVal = p03Logic.compare(node.op.split('.')[1], vals[0], vals[1]);
      return cmpVal === 'unknown'
        ? { status: 'unknown', value: 'unknown' }
        : { status: 'ok', value: cmpVal };
    }
    case 'lookup.exact':
      return p04LookupExact(vals[0], vals[1], node.field ?? null);
    case 'lookup.range':
      return p04LookupRange(vals[0], vals[1], node.field ?? 'value');
    case 'tier.progressive':
    case 'tier.whole':
      return p05Tiers(node.op === 'tier.whole' ? 'whole' : 'progressive', vals[0], vals[1], {
        rateDenominator: node.rateDenominator ?? 10000n,
        roundAt: node.roundAt || 'perTier',
        rounding
      });
    case 'round.clamp': {
      const hMin = node.hardMin !== undefined ? resolveToken(node.hardMin, env) : { status: 'ok', value: null };
      const hMax = node.hardMax !== undefined ? resolveToken(node.hardMax, env) : { status: 'ok', value: null };
      const cMin = node.clampMin !== undefined ? resolveToken(node.clampMin, env) : { status: 'ok', value: null };
      const cMax = node.clampMax !== undefined ? resolveToken(node.clampMax, env) : { status: 'ok', value: null };
      for (const b of [hMin, hMax, cMin, cMax]) {
        if (b.status !== 'ok') return b;
      }
      return p06ClampRound(vals[0], {
        hardMin: hMin.value,
        hardMax: hMax.value,
        clampMin: cMin.value,
        clampMax: cMax.value,
        step: node.step ?? 1n,
        rounding
      });
    }
    case 'date.days':
      return p07Date.span(vals[0], vals[1], {
        includeStart: node.includeStart ?? true,
        includeEnd: node.includeEnd ?? false,
        excludedDays: vals[2] ?? 0n,
        requirePositiveActive: Boolean(node.requirePositiveActive)
      });
    case 'date.tenure':
      return p07Date.tenure(vals[0], vals[1], { feb29Policy: node.feb29Policy || 'feb28' });
    case 'date.nthWorkday':
      return p07Date.nthWorkday(vals[0], vals[1], vals[2], {
        excludeWeekdays: node.excludeWeekdays || [0, 6],
        holidays: vals[3] || []
      });
    case 'allocate.largestRemainder': {
      const weightRows = Array.isArray(vals[1]) ? vals[1] : [];
      if (weightRows.some(r => r.status && r.status !== 'ok')) {
        return { status: 'invalid', value: null, reason: 'invalid-grid-weight' };
      }
      return p08AllocateLargestRemainder(vals[0], weightRows);
    }
    case 'solve.monotoneLinear': {
      // P1-02 Root Fix: Uses exact rational envelope bracketing + strict iteration budget,
      // immune to multi-term independent rounding dips (e.g. f(4)=4, f(5)=3, f(6)=4 -> exact 4!).
      const target = toBigIntStrict(vals[0]);
      const rawTerms = [];
      for (const t of node.terms || []) {
        const numR = resolveToken(t.num, env);
        const denR = resolveToken(t.den, env);
        if (numR.status !== 'ok' || denR.status !== 'ok') {
          return { status: 'invalid', value: null, reason: 'invalid-solver-terms' };
        }
        rawTerms.push({
          num: toBigIntStrict(numR.value),
          den: toBigIntStrict(denR.value),
          rounding: t.rounding || rounding,
          sign: t.sign === '+' ? '+' : '-'
        });
      }
      const dMinR = resolveToken(node.domainMin ?? { int: '0' }, env);
      const dMaxR = resolveToken(node.domainMax, env);
      if (dMinR.status !== 'ok' || dMaxR.status !== 'ok') {
        return { status: 'invalid', value: null, reason: 'invalid-solver-bounds' };
      }
      return p11SolveLinearRounded({
        domainMin: dMinR.value,
        domainMax: dMaxR.value,
        unit: node.unit ?? 1n,
        target,
        targetMode: node.targetMode || 'minimum-at-least',
        maxIterations: node.maxIterations ?? 64,
        terms: rawTerms
      });
    }
    case 'compare.cost':
    case 'compare.benefit': {
      const plans = resolvedArgs.map((arg, idx) => ({
        id: node.planIds?.[idx] ?? `plan-${idx}`,
        status: arg.status,
        amount: arg.status === 'ok' ? arg.value : null,
        currency: format.currency
      }));
      return p12ComparePlans(plans, {
        objective: node.op === 'compare.benefit' ? 'maxBenefit' : 'minCost'
      });
    }
    case 'module.call': {
      const modDecl = declaredModules.get(node.moduleRef);
      const modImpl = registeredModules.get(modDecl.module);
      const boundInputs = {};
      for (const [k, ref] of Object.entries(node.bindings || {})) {
        const r = resolveToken(ref, env);
        if (r.status !== 'ok') return r;
        boundInputs[k] = r.value;
      }
      return modImpl.evaluate({ ...node.options, ...boundInputs }, env.context);
    }
    default:
      return { status: 'blocked', value: null, reason: `unimplemented-op:${node.op}` };
  }
}
function createCalculatorEngine(descriptor, {
  registeredModules = createBuiltinFormulaRegistry()
} = {}) {
  const validation = validateDescriptor(descriptor, { registeredModules });
  if (!validation.valid) {
    throw new Error(`Invalid descriptor (${descriptor.id || 'unknown'}): ${validation.errors.join('; ')}`);
  }

  const nodeById = new Map(descriptor.nodes.map(n => [n.id, n]));
  const declaredModules = new Map((descriptor.modules || []).map(m => [m.id, m]));
  let revisionCounter = 0;

  function evaluate(rawInputs = {}, {
    rawGrids = {},
    evaluationDate,
    now = new Date()
  } = {}) {
    revisionCounter += 1;
    const evaluationDateSource = evaluationDate !== undefined ? 'explicit' : 'descriptor-default';
    const effectiveEvalDate = evaluationDate ?? descriptor.LAW_META?.effectiveFrom ?? '2026-01-01';

    // 1. Select active ruleSet by effectiveEvalDate (never silently defaults to wrong year!)
    const rsSelection = selectRuleSetByDate(descriptor.ruleSets, effectiveEvalDate);
    if (rsSelection.status !== 'ok') {
      return {
        status: rsSelection.status,
        errorField: 'evaluationDate',
        reason: rsSelection.reason,
        actionsAllowed: false,
        evaluationDateSource,
        outputs: {},
        snapshot: null
      };
    }
    const activeParams = descriptor.params[rsSelection.ruleSet.paramsRef];

    // 2. Parse inputs strictly
    const parsedInputs = new Map();
    let firstInputError = null;
    for (const spec of descriptor.inputs) {
      const p = parseFieldInput(spec, rawInputs[spec.id], descriptor.format);
      parsedInputs.set(spec.id, { ...p, field: spec.id });
      if (p.status !== 'ok' && !firstInputError && spec.required !== false) {
        firstInputError = { field: spec.id, status: p.status, reason: p.reason };
      }
    }

    // 3. Parse grids strictly with runtime maxRows, non-empty ID, and duplicate ID checks
    const parsedGrids = new Map();
    for (const gSpec of descriptor.grids || []) {
      if (rawGrids[gSpec.id] !== undefined && !Array.isArray(rawGrids[gSpec.id])) {
        if (!firstInputError) firstInputError = { field: gSpec.id, status: 'invalid', reason: 'grid-not-array' };
        parsedGrids.set(gSpec.id, []);
        continue;
      }
      const inRows = rawGrids[gSpec.id] || [];
      const maxRows = gSpec.maxRows ?? BUDGET_LIMITS.maxGridRows;
      if (gSpec.minRows && inRows.length < gSpec.minRows && !firstInputError) {
        firstInputError = { field: gSpec.id, status: 'missing', reason: 'too-few-grid-rows' };
      }
      if (inRows.length > maxRows && !firstInputError) {
        firstInputError = { field: gSpec.id, status: 'outOfRange', reason: 'too-many-grid-rows' };
      }
      const seenRowIds = new Set();
      const outRows = inRows.map(row => {
        if (!row || typeof row !== 'object') {
          if (!firstInputError) firstInputError = { field: gSpec.id, status: 'invalid', reason: 'invalid-grid-row' };
          return { __id: '' };
        }
        const rawId = typeof row.id === 'string' ? row.id.trim() : (typeof row.id === 'number' ? String(row.id) : '');
        if (!rawId) {
          if (!firstInputError) firstInputError = { field: gSpec.id, status: 'invalid', reason: 'missing-grid-row-id' };
        } else if (seenRowIds.has(rawId)) {
          if (!firstInputError) firstInputError = { field: gSpec.id, status: 'invalid', reason: 'duplicate-grid-row-id' };
        }
        seenRowIds.add(rawId);
        const parsedRow = { __id: rawId };
        for (const col of gSpec.columns) {
          const cellParsed = parseFieldInput(col, row[col.id], descriptor.format);
          parsedRow[col.id] = cellParsed;
          if (cellParsed.status !== 'ok' && !firstInputError && col.required !== false) {
            firstInputError = { field: `${gSpec.id}.${col.id}`, status: cellParsed.status, reason: cellParsed.reason };
          }
        }
        return parsedRow;
      });
      parsedGrids.set(gSpec.id, outRows);
    }

    const env = {
      inputs: parsedInputs,
      grids: parsedGrids,
      params: activeParams,
      nodes: new Map(),
      context: Object.freeze({
        evaluationDate: effectiveEvalDate,
        evaluationDateSource,
        region: descriptor.LAW_META?.region || 'XX',
        ruleSetId: rsSelection.ruleSet.id
      })
    };

    // 4. Evaluate DAG in topological order
    for (const nodeId of validation.topoOrder) {
      const node = nodeById.get(nodeId);
      const rawRes = evaluateNode(node, env, descriptor.format, declaredModules, registeredModules);
      const originField = node.errorField ||
        (node.args || []).map(a => resolveToken(a, env)).find(a => a.field || a.errorField)?.field ||
        (node.args || []).map(a => resolveToken(a, env)).find(a => a.errorField)?.errorField ||
        null;
      const res = rawRes && rawRes.status !== 'ok' && !rawRes.errorField && originField
        ? { ...rawRes, field: originField, errorField: originField }
        : (rawRes && rawRes.status === 'ok' && !rawRes.field && originField ? { ...rawRes, field: originField } : rawRes);
      env.nodes.set(nodeId, res);
    }

    // 5. Collect declared outputs & determine overall validity
    const outputs = {};
    let primaryFailure = firstInputError;

    for (const outSpec of descriptor.outputs) {
      const resolved = resolveToken(outSpec.ref, env);
      outputs[outSpec.id] = resolved;
      if (resolved.status !== 'ok' && outSpec.required !== false && !primaryFailure) {
        primaryFailure = {
          field: resolved.errorField || outSpec.id,
          status: resolved.status,
          reason: resolved.reason
        };
      }
    }

    const allRequiredOutputsOk = descriptor.outputs
      .filter(o => o.required !== false)
      .every(o => outputs[o.id]?.status === 'ok');
    const isValid = !firstInputError && allRequiredOutputsOk;

    // 6. Build unified OutputSnapshot (P1-05 default-deny shareFragment: only explicit privacy === 'public' fields!)
    let snapshot = null;
    if (isValid) {
      const csvRows = [['Field', 'Value', 'Currency/Unit']];
      for (const outSpec of descriptor.outputs) {
        const val = outputs[outSpec.id].value;
        if (typeof val === 'bigint') {
          csvRows.push([
            { kind: 'text', value: outSpec.id },
            { kind: 'validated-number', minor: val, digits: outSpec.type === 'money' ? descriptor.format.moneyDigits : (outSpec.scale ?? 0) },
            { kind: 'text', value: outSpec.type === 'money' ? descriptor.format.currency : (outSpec.unit || '') }
          ]);
        } else if (typeof val === 'boolean' || typeof val === 'string') {
          csvRows.push([
            { kind: 'text', value: outSpec.id },
            { kind: 'text', value: String(val) },
            { kind: 'text', value: '' }
          ]);
        }
      }

      let shareFragment = '';
      if (descriptor.privacy?.share === 'allowlist' && (descriptor.privacy.shareFields?.length || 0) > 0) {
        const shareParams = new URLSearchParams();
        shareParams.set('v', '1');
        let addedCount = 0;
        for (const fId of descriptor.privacy.shareFields) {
          const inpSpec = descriptor.inputs.find(i => i.id === fId);
          const pSlot = parsedInputs.get(fId);
          // P1-05: Default-deny! Require explicit `privacy: "public"`!
          if (inpSpec && inpSpec.privacy === 'public' && pSlot?.status === 'ok') {
            const formatted = typeof pSlot.value === 'bigint'
              ? formatMinorToDecimalString(
                  pSlot.value,
                  inpSpec.type === 'money' ? descriptor.format.moneyDigits : (inpSpec.scale ?? 0),
                  '.'
                )
              : (pSlot.value?.iso ?? String(pSlot.value));
            shareParams.set(fId, formatted);
            addedCount += 1;
          }
        }
        if (addedCount > 0) shareFragment = `#${shareParams.toString()}`;
      }

      snapshot = Object.freeze({
        revision: revisionCounter,
        ruleSetId: rsSelection.ruleSet.id,
        evaluationDate: effectiveEvalDate,
        evaluationDateSource,
        engineVersion: ENGINE_VERSION,
        validity: 'valid',
        reviewNotice: checkLawReviewDue(descriptor.LAW_META, now),
        outputs: Object.fromEntries(
          Object.entries(outputs).map(([k, v]) => [k, v.value])
        ),
        csv: serializeCsvWithBom(csvRows),
        shareFragment
      });
    }

    return {
      status: isValid ? 'ok' : (primaryFailure?.status || 'invalid'),
      errorField: isValid ? null : (primaryFailure?.field || descriptor.inputs[0].id),
      reason: isValid ? null : (primaryFailure?.reason || 'invalid-calculation'),
      actionsAllowed: isValid,
      ruleSetId: rsSelection.ruleSet.id,
      evaluationDate: effectiveEvalDate,
      evaluationDateSource,
      reviewNotice: checkLawReviewDue(descriptor.LAW_META, now),
      outputs,
      snapshot
    };
  }

  return Object.freeze({
    id: descriptor.id,
    version: ENGINE_VERSION,
    topoOrder: validation.topoOrder,
    evaluate
  });
}

  // --- [runtime-ui] ---
// calculator-kit Shared UI Controllers & Archive-Safe Persistence Layer (R&D 2 — Hardened post Codex Audit).
// Every browser persistence & download call strictly complies with offline.mjs,
// history.mjs (fixedHTML), R245 cross-tab safety, and stability-lint.mjs --strict.
const UI_RUNTIME_VERSION = '1.0.1';

function serializePlainOrThrow(obj) {
  if (obj === undefined || typeof obj === 'function' || typeof obj === 'symbol' || typeof obj === 'bigint') {
    throw new TypeError('History/storage state must be JSON-serializable plain data (serialize BigInt as string)');
  }
  return JSON.stringify(obj, (_k, val) => {
    if (typeof val === 'bigint') {
      throw new TypeError('BigInt cannot be stored directly in plain UI state; convert to decimal string first');
    }
    return val;
  });
}

function parseSerializedInternal(serialized) {
  try {
    return JSON.parse(serialized);
  } catch {
    return null;
  }
}

function clonePlain(obj) {
  return parseSerializedInternal(serializePlainOrThrow(obj));
}

function canonicalStableJson(val) {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return '[' + val.map(canonicalStableJson).join(',') + ']';
  const keys = Object.keys(val).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalStableJson(val[k])).join(',') + '}';
}

function stripInternalStorageMeta(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === '_rev' || k === '_v1MirrorDigest' || k === '_v1MirrorState') continue;
    clean[k] = v;
  }
  return clean;
}

// 1. 50-Step Undo / Redo History Stack (P2-03: retains full `limit` undo operations = limit + 1 snapshots, supports mergeKey coalescing)
function createHistoryStack({ limit = 50, initial = null } = {}) {
  const maxUndoSteps = Math.max(1, Math.min(200, Number(limit) || 50));
  const maxEntries = maxUndoSteps + 1;
  const entries = [];
  let cursor = -1;

  if (initial !== null && initial !== undefined) {
    const serialized = serializePlainOrThrow(initial);
    entries.push({ state: parseSerializedInternal(serialized), serialized, label: 'init', mergeKey: null });
    cursor = 0;
  }

  return {
    push(nextState, label = 'edit', { mergeKey = null } = {}) {
      const serialized = serializePlainOrThrow(nextState);
      if (cursor >= 0 && entries[cursor]?.serialized === serialized) {
        return false;
      }
      if (cursor < entries.length - 1) {
        entries.splice(cursor + 1);
      }
      if (mergeKey && cursor > 0 && entries[cursor]?.mergeKey === mergeKey) {
        entries[cursor] = { state: parseSerializedInternal(serialized), serialized, label, mergeKey };
        return true;
      }
      entries.push({ state: parseSerializedInternal(serialized), serialized, label, mergeKey });
      while (entries.length > maxEntries) {
        entries.shift();
      }
      cursor = entries.length - 1;
      return true;
    },
    replaceCurrent(nextState, label = 'sync') {
      const serialized = serializePlainOrThrow(nextState);
      if (cursor < 0) {
        entries.push({ state: parseSerializedInternal(serialized), serialized, label, mergeKey: null });
        cursor = 0;
        return;
      }
      entries[cursor] = { state: parseSerializedInternal(serialized), serialized, label, mergeKey: null };
    },
    canUndo() {
      return cursor > 0;
    },
    canRedo() {
      return cursor >= 0 && cursor < entries.length - 1;
    },
    undoStepsAvailable() {
      return Math.max(0, cursor);
    },
    undo() {
      if (cursor <= 0) return null;
      cursor -= 1;
      return clonePlain(entries[cursor].state);
    },
    redo() {
      if (cursor < 0 || cursor >= entries.length - 1) return null;
      cursor += 1;
      return clonePlain(entries[cursor].state);
    },
    current() {
      return cursor >= 0 ? clonePlain(entries[cursor].state) : null;
    },
    size() {
      return entries.length;
    },
    clear(seedState = null) {
      entries.length = 0;
      cursor = -1;
      if (seedState !== null && seedState !== undefined) {
        this.push(seedState, 'reset');
      }
    }
  };
}

// 2. Non-Destructive, Cross-Tab CAS & Rollback-Safe Browser Storage Controller (P0-01 + P1-01 + P1-02)
function createBrowserStorageAdapter() {
  return {
    get(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, val) {
      try {
        localStorage.setItem(key, val);
        return localStorage.getItem(key) === val;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        localStorage.removeItem(key);
        return localStorage.getItem(key) === null;
      } catch {
        return false;
      }
    }
  };
}
function createRevisionSafeStorage({
  appId,
  legacyKey = `${appId}.state.v1`,
  v2Key = `${appId}.state.v2`,
  lockKey = `${v2Key}.lock`,
  mirrorReceiptKey = `${v2Key}.mirror`,
  targetSchemaVersion = 2,
  defaultState,
  validateV2,
  transformV1ToV2,
  projectV2ToV1 = null,
  adapter = createBrowserStorageAdapter()
}) {
  const instanceId = `ck-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  let leaseSeq = 0;
  let lastStatus = 'uninitialized';
  let blockedWrite = false;
  let preserveUntouchableV1 = false;
  let expectedRawV2 = null;
  let currentRev = 0;
  let asyncQueue = Promise.resolve();

  function computeV1Digest(v1Obj) {
    return canonicalStableJson(v1Obj);
  }

  function writeVerified(key, serialized) {
    const ok = adapter.set(key, serialized);
    if (!ok) return false;
    return adapter.get(key) === serialized;
  }

  function readMirrorReceipt() {
    const raw = adapter.get(mirrorReceiptKey);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Number.isInteger(parsed.rev) && typeof parsed.v1Digest === 'string') {
        return parsed;
      }
    } catch {
      // Ignore malformed mirror receipt
    }
    return null;
  }

  // P0-01A + P1-A: Strict mutual exclusion without silent TTL lock-stealing!
  // When executing inside an OS/browser-enforced exclusive Web Lock (`webLockProvenExclusive === true`),
  // any foreign `${v2Key}.lock` in storage is proven to be a dead orphan from a crashed tab and is safely cleared.
  function withStorageLease(criticalFn, { allowForceBreakForeignLock = false } = {}) {
    const existingLockRaw = adapter.get(lockKey);
    if (existingLockRaw !== null && !allowForceBreakForeignLock) {
      let existingLock = null;
      try {
        existingLock = JSON.parse(existingLockRaw);
      } catch {
        existingLock = null;
      }
      if (!existingLock || typeof existingLock !== 'object' || existingLock.holder !== instanceId) {
        lastStatus = 'concurrent-write-locked';
        return {
          leaseAcquired: false,
          result: { saved: false, conflict: true, reason: 'concurrent-write-locked', externalState: null }
        };
      }
    }

    const leasePayload = JSON.stringify({
      holder: instanceId,
      seq: ++leaseSeq,
      acquiredAt: Date.now()
    });
    if (!writeVerified(lockKey, leasePayload)) {
      return {
        leaseAcquired: false,
        result: { saved: false, conflict: false, reason: 'storage-unavailable', externalState: null }
      };
    }

    try {
      const verifyStillHeld = () => adapter.get(lockKey) === leasePayload;
      if (!verifyStillHeld()) {
        lastStatus = 'concurrent-write-locked';
        return {
          leaseAcquired: false,
          result: { saved: false, conflict: true, reason: 'concurrent-write-locked', externalState: null }
        };
      }
      return {
        leaseAcquired: true,
        result: criticalFn(verifyStillHeld)
      };
    } finally {
      try {
        if (adapter.get(lockKey) === leasePayload) {
          adapter.remove(lockKey);
        }
      } catch {
        // Ignore lock cleanup errors in restricted environments
      }
    }
  }

  function hasNativeWebLocks() {
    return Boolean(typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function');
  }

  function runInExclusiveLockAsync(fn) {
    const task = () => {
      if (hasNativeWebLocks()) {
        return navigator.locks.request(`calculator-kit:${v2Key}`, { mode: 'exclusive' }, () => fn(true));
      }
      return Promise.resolve().then(() => fn(false));
    };
    const next = asyncQueue.then(task, task);
    asyncQueue = next.catch(() => {});
    return next;
  }

  function buildMirrorPayload(cleanV2) {
    if (preserveUntouchableV1 || typeof projectV2ToV1 !== 'function') {
      return { mirrored: false, digest: null, v1Json: null };
    }
    try {
      const projected = projectV2ToV1(cleanV2);
      if (projected && projected.lossless && projected.v1State && typeof projected.v1State === 'object') {
        const v1Obj = { ...clonePlain(projected.v1State), schemaVersion: 1 };
        return {
          mirrored: true,
          digest: computeV1Digest(v1Obj),
          v1Json: JSON.stringify(v1Obj)
        };
      }
    } catch {
      // Fall through without mirroring
    }
    return { mirrored: false, digest: null, v1Json: null };
  }

  function inspectExternalV2BeforeSave() {
    const liveRawV2 = adapter.get(v2Key);
    if (liveRawV2 === expectedRawV2) {
      return { ok: true };
    }
    if (liveRawV2 === null && expectedRawV2 !== null) {
      // P0-01 / R245: Another tab explicitly cleared/deleted v2 after we loaded! Never resurrect deleted data!
      lastStatus = 'external-tab-cleared';
      return {
        ok: false,
        conflict: true,
        reason: 'external-tab-cleared',
        externalState: null
      };
    }
    if (liveRawV2 === null) {
      return { ok: true };
    }
    let liveParsed = null;
    try {
      liveParsed = JSON.parse(liveRawV2);
    } catch {
      lastStatus = 'corrupt-v2-preserved';
      blockedWrite = true;
      return { ok: false, conflict: true, reason: lastStatus };
    }
    if (!liveParsed || typeof liveParsed !== 'object') {
      lastStatus = 'corrupt-v2-preserved';
      blockedWrite = true;
      return { ok: false, conflict: true, reason: lastStatus };
    }
    if (typeof liveParsed.schemaVersion === 'number' && liveParsed.schemaVersion > targetSchemaVersion) {
      lastStatus = 'unsupported-future-schema-preserved';
      blockedWrite = true;
      return { ok: false, conflict: true, reason: lastStatus };
    }
    const cleanLive = stripInternalStorageMeta(liveParsed);
    if (!validateV2(cleanLive)) {
      lastStatus = 'invalid-v2-preserved';
      blockedWrite = true;
      return { ok: false, conflict: true, reason: lastStatus };
    }
    // P0-01: Another tab updated v2 after this tab loaded/saved! Refuse stale clobber!
    lastStatus = 'external-tab-conflict';
    return {
      ok: false,
      conflict: true,
      reason: 'external-tab-conflict',
      externalState: cleanLive
    };
  }

  function load() {
    preserveUntouchableV1 = false;
    const rawV2 = adapter.get(v2Key);
    const rawV1 = adapter.get(legacyKey);

    if (rawV2 !== null) {
      let parsedV2 = null;
      let parseOk = false;
      try {
        parsedV2 = JSON.parse(rawV2);
        parseOk = Boolean(parsedV2 && typeof parsedV2 === 'object' && !Array.isArray(parsedV2));
      } catch {
        parseOk = false;
      }
      if (!parseOk) {
        lastStatus = 'corrupt-v2-preserved';
        blockedWrite = true;
        expectedRawV2 = rawV2;
        return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: true };
      }
      if (typeof parsedV2.schemaVersion === 'number' && parsedV2.schemaVersion > targetSchemaVersion) {
        lastStatus = 'unsupported-future-schema-preserved';
        blockedWrite = true;
        expectedRawV2 = rawV2;
        return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: true };
      }
      const cleanV2 = stripInternalStorageMeta(parsedV2);
      if (!validateV2(cleanV2)) {
        lastStatus = 'invalid-v2-preserved';
        blockedWrite = true;
        expectedRawV2 = rawV2;
        return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: true };
      }

      // P1-02 Extension: Determine confirmed v1 baseline digest ONLY from either:
      // (a) `_v1MirrorState === 'synchronized'` on v2, OR
      // (b) a verified `mirrorReceiptKey` matching `parsedV2._rev` (recoverable evidence when Phase-2 v2 stamp failed after v1 succeeded!).
      let confirmedV1Digest = null;
      if (parsedV2._v1MirrorState === 'synchronized' && typeof parsedV2._v1MirrorDigest === 'string') {
        confirmedV1Digest = parsedV2._v1MirrorDigest;
      } else if (parsedV2._v1MirrorState === 'pending' && Number.isInteger(parsedV2._rev)) {
        const receipt = readMirrorReceipt();
        if (receipt && receipt.rev === parsedV2._rev) {
          confirmedV1Digest = receipt.v1Digest;
        }
      }

      if (rawV1 !== null && typeof confirmedV1Digest === 'string') {
        let parsedV1 = null;
        try {
          parsedV1 = JSON.parse(rawV1);
        } catch {
          parsedV1 = null;
          preserveUntouchableV1 = true;
        }
        if (parsedV1 && typeof parsedV1 === 'object' && !Array.isArray(parsedV1)) {
          const liveV1Digest = computeV1Digest({ ...parsedV1, schemaVersion: 1 });
          if (liveV1Digest !== confirmedV1Digest) {
            let reMigrated = null;
            try {
              reMigrated = stripInternalStorageMeta(transformV1ToV2(clonePlain(parsedV1)));
            } catch {
              reMigrated = null;
            }
            if (reMigrated && validateV2(reMigrated)) {
              const leased = withStorageLease(verifyStillHeld => {
                if (adapter.get(v2Key) !== rawV2 || !verifyStillHeld()) return null;
                const nextRev = (Number.isInteger(parsedV2._rev) ? parsedV2._rev : 0) + 1;
                const persistedObj = {
                  ...reMigrated,
                  schemaVersion: targetSchemaVersion,
                  _rev: nextRev,
                  _v1MirrorState: 'synchronized',
                  _v1MirrorDigest: liveV1Digest
                };
                const serialized = JSON.stringify(persistedObj);
                if (verifyStillHeld() && writeVerified(v2Key, serialized)) {
                  writeVerified(mirrorReceiptKey, JSON.stringify({ rev: nextRev, v1Digest: liveV1Digest }));
                  currentRev = nextRev;
                  expectedRawV2 = serialized;
                  blockedWrite = false;
                  lastStatus = 'reupgraded-modified-v1';
                  return { status: lastStatus, state: reMigrated, needsRecovery: false };
                }
                return null;
              });
              if (leased.leaseAcquired && leased.result) {
                return leased.result;
              }
            }
          }
        }
      }

      currentRev = Number.isInteger(parsedV2._rev) ? parsedV2._rev : 1;
      expectedRawV2 = rawV2;
      lastStatus = 'loaded-v2';
      blockedWrite = false;
      return {
        status: lastStatus,
        state: cleanV2,
        needsRecovery: false,
        mirrorState: parsedV2._v1MirrorState || 'unknown'
      };
    }

    if (rawV1 !== null) {
      let parsedV1 = null;
      let parseV1Ok = false;
      try {
        parsedV1 = JSON.parse(rawV1);
        parseV1Ok = Boolean(parsedV1 && typeof parsedV1 === 'object' && !Array.isArray(parsedV1));
      } catch {
        parseV1Ok = false;
      }
      if (!parseV1Ok) {
        lastStatus = 'corrupt-v1-preserved';
        preserveUntouchableV1 = true;
        blockedWrite = false;
        expectedRawV2 = null;
        return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: false };
      }
      let migrated = null;
      try {
        migrated = stripInternalStorageMeta(transformV1ToV2(clonePlain(parsedV1)));
      } catch {
        migrated = null;
      }
      if (migrated && validateV2(migrated)) {
        const leased = withStorageLease(verifyStillHeld => {
          if (adapter.get(v2Key) !== null || !verifyStillHeld()) {
            return null;
          }
          const nextRev = 1;
          const persistedObj = {
            ...migrated,
            schemaVersion: targetSchemaVersion,
            _rev: nextRev,
            _v1MirrorState: 'synchronized',
            _v1MirrorDigest: computeV1Digest({ ...parsedV1, schemaVersion: 1 })
          };
          const serialized = JSON.stringify(persistedObj);
          if (verifyStillHeld() && writeVerified(v2Key, serialized)) {
            currentRev = nextRev;
            expectedRawV2 = serialized;
            lastStatus = 'migrated-v1-to-v2';
            blockedWrite = false;
            return { status: lastStatus, state: migrated, needsRecovery: false };
          }
          return false;
        });
        if (leased.leaseAcquired && leased.result) {
          return leased.result;
        }
        lastStatus = 'migration-write-failed';
        blockedWrite = false;
        expectedRawV2 = null;
        return { status: lastStatus, state: migrated, needsRecovery: false };
      }
      lastStatus = 'unmigratable-v1-preserved';
      preserveUntouchableV1 = true;
      blockedWrite = false;
      expectedRawV2 = null;
      return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: false };
    }

    lastStatus = 'fresh-default';
    blockedWrite = false;
    expectedRawV2 = null;
    currentRev = 0;
    return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: false };
  }

  function save(v2State, { webLockProvenExclusive = false } = {}) {
    if (blockedWrite) {
      return { saved: false, conflict: true, reason: lastStatus };
    }
    const cleanPayload = { ...stripInternalStorageMeta(clonePlain(v2State)), schemaVersion: targetSchemaVersion };
    if (!validateV2(cleanPayload)) {
      return { saved: false, conflict: false, reason: 'validation-failed' };
    }

    const leased = withStorageLease(verifyStillHeld => {
      // Re-read and verify storage revision/version INSIDE the exclusive lease!
      const casCheck = inspectExternalV2BeforeSave();
      if (!casCheck.ok) {
        return {
          saved: false,
          conflict: Boolean(casCheck.conflict),
          reason: casCheck.reason,
          externalState: casCheck.externalState || null
        };
      }
      if (!verifyStillHeld()) {
        lastStatus = 'concurrent-write-locked';
        return { saved: false, conflict: true, reason: 'concurrent-write-locked', externalState: null };
      }

      const mirror = buildMirrorPayload(cleanPayload);
      const nextRev = currentRev + 1;

      // Phase 1 (P1-02 Extension): Persist v2 with `_v1MirrorState: 'pending'` (no premature `_v1MirrorDigest`!)
      const phase1Obj = {
        ...cleanPayload,
        _rev: nextRev,
        _v1MirrorState: mirror.mirrored ? 'pending' : 'not-applicable',
        _v1MirrorDigest: null
      };
      const phase1Serialized = JSON.stringify(phase1Obj);
      if (!verifyStillHeld() || !writeVerified(v2Key, phase1Serialized)) {
        return { saved: false, conflict: false, reason: 'storage-unavailable' };
      }
      // Post-write lease verification: if lock was force-broken mid-write, never falsely report saved: true!
      if (!verifyStillHeld()) {
        lastStatus = 'concurrent-write-locked';
        return { saved: false, conflict: true, reason: 'lease-broken-during-write', externalState: null };
      }

      currentRev = nextRev;
      expectedRawV2 = phase1Serialized;

      if (!mirror.mirrored || !mirror.v1Json) {
        return { saved: true, conflict: false, mirrorSaved: true, mirrorState: 'not-applicable', reason: null };
      }

      // Phase 2 (P1-02 Extension): Write & read-back verify v1 mirror, record recoverable receipt,
      // and ONLY report `synchronized` if final v2 Phase-2 commit ALSO writes and reads back cleanly!
      const mirrorOk = verifyStillHeld() && writeVerified(legacyKey, mirror.v1Json);
      if (!mirrorOk) {
        const failedObj = {
          ...cleanPayload,
          _rev: nextRev,
          _v1MirrorState: 'failed',
          _v1MirrorDigest: null
        };
        const failedSerialized = JSON.stringify(failedObj);
        if (verifyStillHeld() && writeVerified(v2Key, failedSerialized)) {
          expectedRawV2 = failedSerialized;
        }
        return {
          saved: true,
          conflict: false,
          mirrorSaved: false,
          mirrorState: 'failed',
          reason: 'v1-mirror-write-failed'
        };
      }

      // Persist recoverable sync evidence before stamping final v2 synchronized state
      const receiptSaved = verifyStillHeld() && writeVerified(
        mirrorReceiptKey,
        JSON.stringify({ rev: nextRev, v1Digest: mirror.digest })
      );

      const phase2Obj = {
        ...cleanPayload,
        _rev: nextRev,
        _v1MirrorState: 'synchronized',
        _v1MirrorDigest: mirror.digest
      };
      const phase2Serialized = JSON.stringify(phase2Obj);
      const phase2Committed = verifyStillHeld() && writeVerified(v2Key, phase2Serialized);
      if (!phase2Committed) {
        return {
          saved: true,
          conflict: false,
          mirrorSaved: false,
          mirrorState: 'commit-incomplete',
          receiptSaved,
          reason: 'v2-mirror-commit-failed'
        };
      }

      expectedRawV2 = phase2Serialized;
      return {
        saved: true,
        conflict: false,
        mirrorSaved: true,
        mirrorState: 'synchronized',
        reason: null
      };
    }, { allowForceBreakForeignLock: webLockProvenExclusive });

    return leased.result;
  }

  let pendingSaveState = null;
  let pendingSavePromise = null;

  function saveAsync(v2State) {
    // Coalesce rapid consecutive UI edits so Web Locks always persists the LATEST state (never an obsolete intermediate click on fast reload!)
    pendingSaveState = clonePlain(v2State);
    if (pendingSavePromise) {
      return pendingSavePromise;
    }
    pendingSavePromise = runInExclusiveLockAsync(webLockProvenExclusive => {
      let lastRes = { saved: false, conflict: false, reason: 'no-op' };
      while (pendingSaveState !== null) {
        const targetState = pendingSaveState;
        pendingSaveState = null;
        lastRes = save(targetState, { webLockProvenExclusive });
      }
      pendingSavePromise = null;
      return lastRes;
    }).catch(err => {
      pendingSaveState = null;
      pendingSavePromise = null;
      throw err;
    });
    return pendingSavePromise;
  }

  function reloadFromExternal() {
    return load();
  }

  function inspectLockRaw() {
    return adapter.get(lockKey);
  }

  // P1-A: Two-step guarded orphan lock recovery for environments without Web Locks:
  // Normal UI recovery ONLY reloads latest data (never deleting an active foreign lock!).
  // Clearing an orphan lock requires explicit `{ inspectedLockRaw, confirmedOtherTabsClosed: true }`
  // matching the exact inspected lock snapshot (identical to lock.mjs recover --confirmed-stopped),
  // AND preserves 100% of existing user data without resetting to defaults!
  function unlockOrphanLockAndReload({
    inspectedLockRaw = undefined,
    confirmedOtherTabsClosed = false
  } = {}) {
    if (!confirmedOtherTabsClosed || typeof inspectedLockRaw !== 'string' || !inspectedLockRaw) {
      return {
        unlocked: false,
        reason: 'confirmation-and-inspected-lock-required',
        ...load()
      };
    }
    const currentLockRaw = adapter.get(lockKey);
    if (currentLockRaw === null) {
      return {
        unlocked: true,
        reason: null,
        ...load()
      };
    }
    if (currentLockRaw !== inspectedLockRaw) {
      // Lock changed since inspection => a live tab is actively writing! Refuse to break live lock!
      lastStatus = 'concurrent-write-locked';
      return {
        unlocked: false,
        reason: 'active-lock-changed-since-inspection',
        ...load()
      };
    }
    const removed = adapter.remove(lockKey);
    const loaded = load();
    return {
      unlocked: removed,
      reason: removed ? null : 'storage-unavailable',
      ...loaded
    };
  }

  function unlockOrphanLockAsync(options = {}) {
    return runInExclusiveLockAsync(webLockProvenExclusive => {
      if (webLockProvenExclusive) {
        // Under native Web Locks exclusivity, no live tab holds the lock; safe to clear residual lockKey
        const cur = adapter.get(lockKey);
        if (cur === null) return { unlocked: true, reason: null, ...load() };
        const removed = adapter.remove(lockKey);
        return { unlocked: removed, reason: removed ? null : 'storage-unavailable', ...load() };
      }
      return unlockOrphanLockAndReload(options);
    });
  }

  function recoverToDefaults({ allowOverwriteFutureSchema = false, forceClearStaleLock = false } = {}) {
    const leased = withStorageLease(verifyStillHeld => {
      const liveRaw = adapter.get(v2Key);
      if (liveRaw !== null && !allowOverwriteFutureSchema) {
        try {
          const parsed = JSON.parse(liveRaw);
          if (parsed && typeof parsed.schemaVersion === 'number' && parsed.schemaVersion > targetSchemaVersion) {
            lastStatus = 'unsupported-future-schema-preserved';
            blockedWrite = true;
            expectedRawV2 = liveRaw;
            return { recovered: false, conflict: true, reason: lastStatus, state: clonePlain(defaultState), externalState: null };
          }
        } catch {
          // Corrupt JSON may still be checked against expectedRawV2 below
        }
      }

      // P0-01B + P1-B: Whenever `liveRaw !== expectedRawV2`, EVERY branch MUST return early without overwriting!
      // Valid external data is adopted; any other changed snapshot (including parseable-but-invalid JSON, corrupt JSON, or cleared) is 100% preserved!
      if (liveRaw !== expectedRawV2) {
        if (liveRaw === null) {
          lastStatus = 'external-tab-cleared';
          expectedRawV2 = null;
          return { recovered: false, conflict: true, reason: 'external-tab-cleared', state: clonePlain(defaultState), externalState: null };
        }
        let parsedLive = null;
        let parseLiveOk = false;
        try {
          parsedLive = JSON.parse(liveRaw);
          parseLiveOk = Boolean(parsedLive && typeof parsedLive === 'object' && !Array.isArray(parsedLive));
        } catch {
          parseLiveOk = false;
        }
        if (parseLiveOk) {
          if (typeof parsedLive.schemaVersion === 'number' && parsedLive.schemaVersion > targetSchemaVersion) {
            expectedRawV2 = liveRaw;
            blockedWrite = true;
            lastStatus = 'unsupported-future-schema-preserved';
            return { recovered: false, conflict: true, reason: lastStatus, state: clonePlain(defaultState), externalState: null };
          }
          const cleanLive = stripInternalStorageMeta(parsedLive);
          if (validateV2(cleanLive)) {
            expectedRawV2 = liveRaw;
            currentRev = Number.isInteger(parsedLive._rev) ? parsedLive._rev : 1;
            blockedWrite = false;
            lastStatus = 'external-tab-recovered';
            return {
              recovered: false,
              conflict: true,
              reason: 'external-tab-recovered',
              state: cleanLive,
              externalState: cleanLive
            };
          }
        }
        // Unconditional preservation for ANY changed snapshot that is invalid or unparseable (P1-B)!
        expectedRawV2 = liveRaw;
        blockedWrite = true;
        lastStatus = 'external-snapshot-changed';
        return {
          recovered: false,
          conflict: true,
          reason: 'external-snapshot-changed',
          state: clonePlain(defaultState),
          externalState: null
        };
      }

      const cleanFresh = { ...stripInternalStorageMeta(clonePlain(defaultState)), schemaVersion: targetSchemaVersion };
      const mirror = buildMirrorPayload(cleanFresh);
      const nextRev = currentRev + 1;
      const phase1Obj = {
        ...cleanFresh,
        _rev: nextRev,
        _v1MirrorState: mirror.mirrored ? 'pending' : 'not-applicable',
        _v1MirrorDigest: null
      };
      const phase1Serialized = JSON.stringify(phase1Obj);
      if (!verifyStillHeld() || !writeVerified(v2Key, phase1Serialized)) {
        return { recovered: false, conflict: false, reason: 'storage-unavailable', state: cleanFresh, externalState: null };
      }
      expectedRawV2 = phase1Serialized;
      currentRev = nextRev;
      blockedWrite = false;

      if (!mirror.mirrored || !mirror.v1Json) {
        lastStatus = 'recovered-default';
        return { recovered: true, conflict: false, mirrorSaved: true, mirrorState: 'not-applicable', reason: null, state: cleanFresh };
      }

      const mOk = verifyStillHeld() && writeVerified(legacyKey, mirror.v1Json);
      if (!mOk) {
        const failedObj = { ...cleanFresh, _rev: nextRev, _v1MirrorState: 'failed', _v1MirrorDigest: null };
        const failedSer = JSON.stringify(failedObj);
        if (verifyStillHeld() && writeVerified(v2Key, failedSer)) expectedRawV2 = failedSer;
        lastStatus = 'recovered-default';
        return { recovered: true, conflict: false, mirrorSaved: false, mirrorState: 'failed', reason: 'v1-mirror-write-failed', state: cleanFresh };
      }

      const receiptSaved = verifyStillHeld() && writeVerified(
        mirrorReceiptKey,
        JSON.stringify({ rev: nextRev, v1Digest: mirror.digest })
      );
      const phase2Obj = {
        ...cleanFresh,
        _rev: nextRev,
        _v1MirrorState: 'synchronized',
        _v1MirrorDigest: mirror.digest
      };
      const phase2Serialized = JSON.stringify(phase2Obj);
      const phase2Ok = verifyStillHeld() && writeVerified(v2Key, phase2Serialized);
      if (!phase2Ok) {
        lastStatus = 'recovered-default';
        return {
          recovered: true,
          conflict: false,
          mirrorSaved: false,
          mirrorState: 'commit-incomplete',
          receiptSaved,
          reason: 'v2-mirror-commit-failed',
          state: cleanFresh
        };
      }
      expectedRawV2 = phase2Serialized;
      lastStatus = 'recovered-default';
      return { recovered: true, conflict: false, mirrorSaved: true, mirrorState: 'synchronized', reason: null, state: cleanFresh };
    }, { allowForceBreakForeignLock: forceClearStaleLock });

    if (!leased.leaseAcquired) {
      return { recovered: false, conflict: true, reason: leased.result.reason, state: clonePlain(defaultState), externalState: null };
    }
    return leased.result;
  }

  function recoverToDefaultsAsync(options = {}) {
    return runInExclusiveLockAsync(webLockProvenExclusive =>
      recoverToDefaults({
        ...options,
        forceClearStaleLock: Boolean(options.forceClearStaleLock || webLockProvenExclusive)
      })
    );
  }

  return {
    load,
    save,
    saveAsync,
    reloadFromExternal,
    inspectLockRaw,
    hasWebLocks: hasNativeWebLocks,
    unlockOrphanLockAndReload,
    unlockOrphanLockAsync,
    recoverToDefaults,
    recoverToDefaultsAsync,
    getConcurrencyMode: () => (hasNativeWebLocks() ? 'web-locks+lease-cas' : 'lease-cas'),
    getStatus: () => lastStatus,
    isWriteBlocked: () => blockedWrite
  };
}

// 3. Collision-Proof Spreadsheet EditableGrid Model Sharing Engine's Exact Field Parser (P1-03 + P2-01)
function createEditableGridModel({
  gridSpec,
  format = { moneyDigits: 0, decimal: '.', group: ',' },
  initialRows = []
}) {
  const maxRows = gridSpec.maxRows ?? 200;
  const minRows = gridSpec.minRows ?? 0;
  const columns = gridSpec.columns || [];
  const reservedIds = new Set();
  let rowSeq = 1;

  function registerAndValidateRows(inputRows) {
    if (!Array.isArray(inputRows)) {
      throw new TypeError('EditableGrid rows must be an array');
    }
    const seen = new Set();
    const normalizedRows = inputRows.map(r => {
      if (!r || typeof r !== 'object') {
        throw new TypeError('Each EditableGrid row must be an object');
      }
      const rawId = r.id !== undefined && r.id !== null ? String(r.id).trim() : '';
      const id = rawId || allocateFreshId(seen, true);
      if (seen.has(id)) {
        throw new Error(`Duplicate EditableGrid row id detected: "${id}"`);
      }
      seen.add(id);
      reservedIds.add(id);
      const m = /^r(\d+)$/.exec(id);
      if (m) {
        const n = Number(m[1]);
        if (Number.isSafeInteger(n) && n >= rowSeq) rowSeq = n + 1;
      }
      return {
        id,
        ...Object.fromEntries(columns.map(c => [c.id, r[c.id] !== undefined ? String(r[c.id]) : String(c.default ?? '')]))
      };
    });
    return normalizedRows;
  }

  function allocateFreshId(activeIdSet, commitReservation = false, tempCounterObj = null) {
    let seq = tempCounterObj ? tempCounterObj.seq : rowSeq;
    let candidate = `r${seq}`;
    while (reservedIds.has(candidate) || activeIdSet.has(candidate)) {
      seq += 1;
      candidate = `r${seq}`;
    }
    seq += 1;
    if (tempCounterObj) {
      tempCounterObj.seq = seq;
    }
    if (commitReservation) {
      rowSeq = seq;
      reservedIds.add(candidate);
    }
    return candidate;
  }

  let rows = registerAndValidateRows(initialRows);
  let focusRow = 0;
  let focusCol = 0;
  let editing = false;

  // P2-01: Share the exact same `parseFieldInput` parser as the DAG calculation engine!
  function validateCellValue(colSpec, rawText) {
    const raw = rawText === undefined || rawText === null ? '' : String(rawText);
    const parsed = parseFieldInput(colSpec, raw, format);
    if (parsed.status !== 'ok') {
      return {
        ok: false,
        normalized: raw.trim(),
        reason: parsed.reason || parsed.status
      };
    }
    return {
      ok: true,
      normalized: raw.trim() === '' && colSpec.emptyValue !== undefined ? String(colSpec.emptyValue) : raw.trim(),
      reason: null
    };
  }

  function clampFocus() {
    if (rows.length === 0 || columns.length === 0) {
      focusRow = 0;
      focusCol = 0;
      return;
    }
    focusRow = Math.max(0, Math.min(rows.length - 1, focusRow));
    focusCol = Math.max(0, Math.min(columns.length - 1, focusCol));
  }

  return {
    getRows: () => clonePlain(rows),
    setRows(nextRows) {
      rows = registerAndValidateRows(nextRows);
      clampFocus();
    },
    getFocus: () => ({ row: focusRow, col: focusCol, editing }),
    handleKey(key, { shiftKey = false } = {}) {
      if (rows.length === 0 || columns.length === 0) return { handled: false, exitGrid: false, focus: this.getFocus() };
      if (key === 'F2') {
        editing = true;
        return { handled: true, exitGrid: false, focus: this.getFocus() };
      }
      if (key === 'Escape') {
        if (editing) {
          editing = false;
          return { handled: true, exitGrid: false, focus: this.getFocus() };
        }
        return { handled: false, exitGrid: false, focus: this.getFocus() };
      }
      if (key === 'Tab') {
        editing = false;
        const flat = focusRow * columns.length + focusCol + (shiftKey ? -1 : 1);
        const total = rows.length * columns.length;
        // P2-01: Allow Tab / Shift+Tab at grid boundaries to exit the grid naturally instead of trapping focus!
        if (flat < 0 || flat >= total) {
          return { handled: false, exitGrid: true, focus: this.getFocus() };
        }
        focusRow = Math.floor(flat / columns.length);
        focusCol = flat % columns.length;
        return { handled: true, exitGrid: false, focus: this.getFocus() };
      }
      if (key === 'Enter') {
        editing = !editing && rows.length === 1 ? true : false;
        focusRow = Math.min(rows.length - 1, focusRow + (shiftKey ? -1 : 1));
        focusRow = Math.max(0, focusRow);
        return { handled: true, exitGrid: false, focus: this.getFocus() };
      }
      if (!editing) {
        if (key === 'ArrowUp') { focusRow = Math.max(0, focusRow - 1); return { handled: true, exitGrid: false, focus: this.getFocus() }; }
        if (key === 'ArrowDown') { focusRow = Math.min(rows.length - 1, focusRow + 1); return { handled: true, exitGrid: false, focus: this.getFocus() }; }
        if (key === 'ArrowLeft') { focusCol = Math.max(0, focusCol - 1); return { handled: true, exitGrid: false, focus: this.getFocus() }; }
        if (key === 'ArrowRight') { focusCol = Math.min(columns.length - 1, focusCol + 1); return { handled: true, exitGrid: false, focus: this.getFocus() }; }
      }
      return { handled: false, exitGrid: false, focus: this.getFocus() };
    },
    addRow(presetValues = {}) {
      if (rows.length >= maxRows) return { ok: false, reason: 'max-rows-reached' };
      const activeIds = new Set(rows.map(r => r.id));
      const id = allocateFreshId(activeIds, true);
      const nextRow = {
        id,
        ...Object.fromEntries(columns.map(c => [c.id, presetValues[c.id] !== undefined ? String(presetValues[c.id]) : String(c.default ?? '')]))
      };
      rows = [...rows, nextRow];
      focusRow = rows.length - 1;
      focusCol = 0;
      return { ok: true, row: clonePlain(nextRow), rows: this.getRows() };
    },
    removeRow(rowId) {
      if (rows.length <= minRows) return { ok: false, reason: 'min-rows-reached' };
      const matches = rows.filter(r => r.id === rowId);
      if (matches.length === 0) return { ok: false, reason: 'row-not-found' };
      if (matches.length > 1) return { ok: false, reason: 'corrupt-duplicate-row-id' };
      rows = rows.filter(r => r.id !== rowId);
      clampFocus();
      return { ok: true, rows: this.getRows() };
    },
    updateCell(rowIndex, colIndex, rawValue) {
      if (rowIndex < 0 || rowIndex >= rows.length || colIndex < 0 || colIndex >= columns.length) {
        return { ok: false, reason: 'out-of-bounds' };
      }
      const colSpec = columns[colIndex];
      const check = validateCellValue(colSpec, rawValue);
      const nextRows = clonePlain(rows);
      nextRows[rowIndex][colSpec.id] = String(rawValue ?? '');
      rows = nextRows;
      return { ok: check.ok, reason: check.reason, rows: this.getRows() };
    },
    // Atomic Whole-Batch TSV Paste: failed paste NEVER pollutes rowSeq/reservedIds or mutates partial rows!
    pasteTsv(tsvText, { startRow = focusRow, startCol = focusCol } = {}) {
      const cleanText = String(tsvText ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n$/, '');
      if (!cleanText.trim()) {
        return { ok: false, row: startRow, col: startCol, raw: '', reason: 'empty-paste' };
      }
      const lines = cleanText.split('\n').map(line => line.split('\t'));
      const requiredRows = startRow + lines.length;
      if (requiredRows > maxRows) {
        return { ok: false, row: maxRows, col: startCol, raw: '', reason: 'paste-exceeds-max-rows' };
      }
      const maxColsNeeded = Math.max(...lines.map(cells => startCol + cells.length));
      if (maxColsNeeded > columns.length) {
        return { ok: false, row: startRow, col: columns.length, raw: '', reason: 'paste-exceeds-columns' };
      }

      const candidateRows = clonePlain(rows);
      const activeIds = new Set(candidateRows.map(r => r.id));
      const tempSeq = { seq: rowSeq };
      const newlyAllocatedIds = [];

      while (candidateRows.length < requiredRows) {
        const id = allocateFreshId(activeIds, false, tempSeq);
        activeIds.add(id);
        newlyAllocatedIds.push(id);
        candidateRows.push({
          id,
          ...Object.fromEntries(columns.map(c => [c.id, String(c.default ?? '')]))
        });
      }

      for (let rOff = 0; rOff < lines.length; rOff++) {
        const cells = lines[rOff];
        for (let cOff = 0; cOff < cells.length; cOff++) {
          const targetR = startRow + rOff;
          const targetC = startCol + cOff;
          const colSpec = columns[targetC];
          const rawCell = cells[cOff];
          const check = validateCellValue(colSpec, rawCell);
          if (!check.ok) {
            return {
              ok: false,
              row: targetR,
              col: targetC,
              colId: colSpec.id,
              raw: rawCell,
              reason: check.reason
            };
          }
          candidateRows[targetR][colSpec.id] = check.normalized;
        }
      }

      // Commit ID reservations ONLY after 100% of pasted cells pass validation!
      rowSeq = tempSeq.seq;
      for (const id of newlyAllocatedIds) reservedIds.add(id);
      rows = candidateRows;
      clampFocus();
      return {
        ok: true,
        pastedRows: lines.length,
        rows: this.getRows()
      };
    }
  };
}

// 4. Evaluation Date Resolver & Review-Due Classifier (P1-04: strictly separates pre-effective, gap, active, and post-ruleset reference)
function resolveUiEvaluationDate(descriptor, explicitDate, now = new Date()) {
  const review = checkLawReviewDue(descriptor.LAW_META, now);
  const ruleSets = descriptor.ruleSets || [];

  if (explicitDate !== undefined && explicitDate !== null && String(explicitDate).trim() !== '') {
    const trimmed = String(explicitDate).trim();
    const match = selectRuleSetByDate(ruleSets, trimmed);
    return {
      status: match.status,
      reason: match.reason || null,
      evaluationDate: trimmed,
      ruleSetId: match.ruleSet?.id || null,
      source: 'user-input',
      reviewDue: review.due,
      localDate: review.localDate,
      staleRuleFallback: false
    };
  }

  const candidateDate = review.localDate || descriptor.LAW_META?.effectiveFrom || '2026-01-01';
  const match = selectRuleSetByDate(ruleSets, candidateDate);
  if (match.status === 'ok') {
    return {
      status: 'ok',
      reason: null,
      evaluationDate: candidateDate,
      ruleSetId: match.ruleSet.id,
      source: 'clock-active-ruleset',
      reviewDue: review.due,
      localDate: review.localDate,
      staleRuleFallback: false
    };
  }

  const candParsed = parseStrictIsoDate(candidateDate);
  if (candParsed.status !== 'ok' || ruleSets.length === 0) {
    return {
      status: 'notApplicable',
      reason: 'invalid-evaluation-date',
      evaluationDate: candidateDate,
      ruleSetId: null,
      source: 'clock-invalid',
      reviewDue: review.due,
      localDate: review.localDate,
      staleRuleFallback: false
    };
  }

  const sorted = [...ruleSets]
    .map(rs => ({
      rs,
      fromP: parseStrictIsoDate(rs.from),
      toP: rs.toExclusive ? parseStrictIsoDate(rs.toExclusive) : null
    }))
    .filter(x => x.fromP.status === 'ok' && (!x.rs.toExclusive || x.toP?.status === 'ok'))
    .sort((a, b) => a.fromP.value.dayIndex - b.fromP.value.dayIndex);

  if (sorted.length === 0) {
    return {
      status: 'notApplicable',
      reason: 'no-valid-rulesets',
      evaluationDate: candidateDate,
      ruleSetId: null,
      source: 'clock-invalid',
      reviewDue: review.due,
      localDate: review.localDate,
      staleRuleFallback: false
    };
  }

  const earliest = sorted[0];
  if (candParsed.value.dayIndex < earliest.fromP.value.dayIndex) {
    // P1-04: Before earliest effective date -> strictly notApplicable! Never apply future law!
    return {
      status: 'notApplicable',
      reason: 'before-earliest-effective-date',
      evaluationDate: candidateDate,
      ruleSetId: null,
      source: 'clock-pre-effective',
      reviewDue: false,
      localDate: review.localDate,
      staleRuleFallback: false
    };
  }

  const latest = sorted[sorted.length - 1];
  if (latest.toP && candParsed.value.dayIndex >= latest.toP.value.dayIndex) {
    // Post-ruleset maintenance window: keep historical reference estimate open on last valid day of latest ruleSet + show yellow reviewDue banner!
    const lastValidDayIso = dayIndexToIso(latest.toP.value.dayIndex - 1);
    return {
      status: 'historicalReference',
      reason: null,
      evaluationDate: lastValidDayIso,
      ruleSetId: latest.rs.id,
      source: 'post-ruleset-historical-reference',
      reviewDue: true,
      localDate: review.localDate,
      staleRuleFallback: true
    };
  }

  // Between two ruleSets (statutory gap) -> strictly notApplicable!
  return {
    status: 'notApplicable',
    reason: 'missing-rule-period-gap',
    evaluationDate: candidateDate,
    ruleSetId: null,
    source: 'clock-rule-gap',
    reviewDue: review.due,
    localDate: review.localDate,
    staleRuleFallback: false
  };
}

// 5. 2-Stage Clipboard Copy + Selectable <textarea> Fallback & Cleanup (P2-02)
function clearCopyFallback(fallbackContainer = null, fallbackTextarea = null) {
  if (fallbackTextarea) fallbackTextarea.value = '';
  if (fallbackContainer) fallbackContainer.hidden = true;
}
async function copyTextWithFallback(text, {
  fallbackContainer = null,
  fallbackTextarea = null,
  isCurrentRevision = null
} = {}) {
  const payload = String(text ?? '');
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(payload);
      if (typeof isCurrentRevision === 'function' && !isCurrentRevision()) {
        clearCopyFallback(fallbackContainer, fallbackTextarea);
        return { ok: false, method: 'stale-revision-aborted' };
      }
      clearCopyFallback(fallbackContainer, fallbackTextarea);
      return { ok: true, method: 'clipboard-api' };
    } catch {
      // Fall through to execCommand('copy')
    }
  }
  if (typeof isCurrentRevision === 'function' && !isCurrentRevision()) {
    clearCopyFallback(fallbackContainer, fallbackTextarea);
    return { ok: false, method: 'stale-revision-aborted' };
  }
  if (typeof document !== 'undefined' && document.body) {
    let tempArea = null;
    try {
      tempArea = document.createElement('textarea');
      tempArea.value = payload;
      tempArea.setAttribute('readonly', '');
      tempArea.style.position = 'fixed';
      tempArea.style.opacity = '0';
      document.body.append(tempArea);
      tempArea.select();
      const copied = document.execCommand('copy');
      if (copied) {
        clearCopyFallback(fallbackContainer, fallbackTextarea);
        return { ok: true, method: 'exec-command' };
      }
    } catch {
      // Fall through to visible selectable textarea fallback
    } finally {
      if (tempArea) tempArea.remove();
    }
  }
  if (fallbackContainer && fallbackTextarea) {
    fallbackTextarea.value = payload;
    fallbackContainer.hidden = false;
    try {
      fallbackTextarea.focus();
      fallbackTextarea.select();
    } catch {
      // Ignore focus restriction
    }
    return { ok: false, method: 'manual-textarea' };
  }
  return { ok: false, method: 'unavailable' };
}

// 6. Strict Typed-Row / Verified-Snapshot CSV Download Helper (P2-04: rejects arbitrary raw strings)
function downloadCsvSnapshot(rowsOrSnapshot, filename = 'calculation.csv') {
  let csvText = '';
  if (Array.isArray(rowsOrSnapshot)) {
    csvText = serializeCsvWithBom(rowsOrSnapshot);
  } else if (
    rowsOrSnapshot &&
    typeof rowsOrSnapshot === 'object' &&
    rowsOrSnapshot.validity === 'valid' &&
    typeof rowsOrSnapshot.csv === 'string' &&
    rowsOrSnapshot.csv.startsWith('\uFEFF')
  ) {
    csvText = rowsOrSnapshot.csv;
  } else {
    throw new TypeError('downloadCsvSnapshot requires typed cell rows[] or a valid OutputSnapshot');
  }

  if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof document === 'undefined') {
    return { ok: false, csvText };
  }
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', objectUrl);
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    try { URL.revokeObjectURL(objectUrl); } catch {}
  }, 1500);
  return { ok: true, csvText };
}

// 7. Print Gate Helper (blocks window.print() when OutputSnapshot is retracted/invalid)
function triggerGuardedPrint(evalResult, onBeforePrint = null) {
  if (!evalResult || !evalResult.actionsAllowed || !evalResult.snapshot) {
    return { ok: false, reason: 'snapshot-retracted' };
  }
  if (typeof onBeforePrint === 'function') {
    onBeforePrint(evalResult.snapshot);
  }
  if (typeof window !== 'undefined' && typeof window.print === 'function') {
    window.print();
    return { ok: true };
  }
  return { ok: false, reason: 'print-unavailable' };
}

  const CalculatorKit = Object.freeze({
    ENGINE_VERSION,
    UI_RUNTIME_VERSION,
    ROUNDING_MODES,
    BUDGET_LIMITS,
    parseBigIntDecimalString,
    divRoundBigInt,
    roundToStepBigInt,
    parseStrictInputNumber,
    formatMinorToDecimalString,
    toSafeIntegerOrThrow,
    formatCsvCell,
    serializeCsvWithBom,
    parseStrictIsoDate,
    computeDateSpan,
    computeCompletedTenure,
    nthWorkdayOfMonth,
    selectRuleSetByDate,
    checkLawReviewDue,
    validateAgainstJsonSchema,
    validateDescriptor,
    parseFieldInput,
    createBuiltinFormulaRegistry,
    createCalculatorEngine,
    createHistoryStack,
    createBrowserStorageAdapter,
    createRevisionSafeStorage,
    createEditableGridModel,
    resolveUiEvaluationDate,
    clearCopyFallback,
    copyTextWithFallback,
    downloadCsvSnapshot,
    triggerGuardedPrint
  });

  root.CalculatorKit = CalculatorKit;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CalculatorKit;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));
