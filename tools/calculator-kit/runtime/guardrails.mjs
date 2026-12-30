// calculator-kit v1.1 Shared Engineering Guardrails.
// Hoisted once into the mother runtime so every app inherits identical protection against:
// - non-plain objects, Symbol keys, non-enumerable own keys, unknown keys, explicit undefined
// - malformed URL hashes (leading '?', empty segments '#k=1&&', bare fragments, duplicates, bad encoding)
// - conflicting input.evaluationDate vs options.evaluationDate
// - float precision loss at Number.MAX_SAFE_INTEGER in minor-unit currency formatters
// - float-imprecise toFixed() rounding on major-unit inputs (exact decimal BigInt HALF_UP)
import { divRoundBigInt, ROUNDING_MODES } from './numeric.mjs';
import { parseStrictIsoDate } from './calendar.mjs';

export function assertPlainObjectKeys(obj, allowedKeys, {
  allowUndefinedValues = false,
  rejectAccessors = false,
  label = 'input'
} = {}) {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new TypeError(`${label} must be a plain object`);
  }
  const proto = Object.getPrototypeOf(obj);
  if (proto !== Object.prototype && proto !== null) {
    throw new TypeError(`${label} must be a plain object`);
  }
  const allowed = allowedKeys instanceof Set ? allowedKeys : new Set(allowedKeys || []);
  for (const key of Reflect.ownKeys(obj)) {
    if (typeof key === 'symbol') {
      throw new TypeError(`${label} cannot contain Symbol keys`);
    }
    if (!Object.prototype.propertyIsEnumerable.call(obj, key)) {
      throw new TypeError(`${label} cannot contain non-enumerable key "${key}"`);
    }
    if (!allowed.has(key)) {
      throw new TypeError(`Unknown key "${key}" in ${label}`);
    }
    if (rejectAccessors) {
      const desc = Object.getOwnPropertyDescriptor(obj, key);
      if (desc && (typeof desc.get === 'function' || typeof desc.set === 'function')) {
        throw new TypeError(`${label} key "${key}" cannot be an accessor property`);
      }
    }
    if (!allowUndefinedValues && obj[key] === undefined) {
      throw new TypeError(`${label} key "${key}" cannot be explicitly undefined`);
    }
  }
  return true;
}

export function parseStrictScenarioHash(rawHash, allowedKeys) {
  if (rawHash === undefined || rawHash === null) {
    return { status: 'empty', params: Object.create(null), reason: null };
  }
  if (typeof rawHash !== 'string') {
    return { status: 'invalid', params: null, reason: 'hash-not-string' };
  }
  const stripped = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  if (stripped === '') {
    return { status: 'empty', params: Object.create(null), reason: null };
  }
  if (stripped.startsWith('?')) {
    return { status: 'invalid', params: null, reason: 'leading-question-mark' };
  }

  const allowed = allowedKeys instanceof Set ? allowedKeys : new Set(allowedKeys || []);
  const segments = stripped.split('&');
  const params = Object.create(null);

  for (const seg of segments) {
    if (seg === '') {
      return { status: 'invalid', params: null, reason: 'empty-hash-segment' };
    }
    const eqIdx = seg.indexOf('=');
    if (eqIdx <= 0) {
      return { status: 'invalid', params: null, reason: 'missing-equals-or-key' };
    }
    const rawKey = seg.slice(0, eqIdx);
    const rawVal = seg.slice(eqIdx + 1);
    let key;
    let val;
    try {
      key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
      val = decodeURIComponent(rawVal.replace(/\+/g, ' '));
    } catch {
      return { status: 'invalid', params: null, reason: 'malformed-percent-encoding' };
    }
    if (!allowed.has(key)) {
      return { status: 'invalid', params: null, reason: `unknown-hash-key:${key}` };
    }
    if (Object.prototype.hasOwnProperty.call(params, key)) {
      return { status: 'invalid', params: null, reason: `duplicate-hash-key:${key}` };
    }
    params[key] = val;
  }

  return { status: 'valid', params, reason: null };
}

export function resolveEvaluationDateStrict(inputDate, optionsDate, fallbackDate) {
  const hasIn = inputDate !== undefined;
  const hasOpt = optionsDate !== undefined;

  if (hasIn && typeof inputDate !== 'string') {
    return { ok: false, date: null, reason: 'invalid-input-evaluation-date' };
  }
  if (hasOpt && typeof optionsDate !== 'string') {
    return { ok: false, date: null, reason: 'invalid-options-evaluation-date' };
  }

  const inTrim = hasIn ? inputDate.trim() : null;
  const optTrim = hasOpt ? optionsDate.trim() : null;

  if (hasIn && hasOpt && inTrim !== optTrim) {
    return { ok: false, date: null, reason: 'conflicting-evaluation-dates' };
  }

  const chosen = hasOpt ? optTrim : (hasIn ? inTrim : fallbackDate);
  const parsed = parseStrictIsoDate(chosen);
  if (parsed.status !== 'ok') {
    return { ok: false, date: null, reason: parsed.reason || 'invalid-evaluation-date' };
  }
  return { ok: true, date: parsed.value.iso, reason: null };
}

function groupDigitsStandard(intStr, sep) {
  if (!sep || intStr.length <= 3) return intStr;
  let out = '';
  let count = 0;
  for (let i = intStr.length - 1; i >= 0; i--) {
    if (count > 0 && count % 3 === 0) out = sep + out;
    out = intStr[i] + out;
    count += 1;
  }
  return out;
}

function groupDigitsIndian(intStr, sep) {
  if (!sep || intStr.length <= 3) return intStr;
  const last3 = intStr.slice(-3);
  const head = intStr.slice(0, -3);
  let out = '';
  let count = 0;
  for (let i = head.length - 1; i >= 0; i--) {
    if (count > 0 && count % 2 === 0) out = sep + out;
    out = head[i] + out;
    count += 1;
  }
  return out + sep + last3;
}

export function formatMinorCurrencyBigInt(minor, {
  digits = 2,
  decimal = '.',
  group = ',',
  symbol = '',
  symbolPosition = 'prefix',
  space = '',
  indianGrouping = false,
  signed = false
} = {}) {
  if (!Number.isInteger(digits) || digits < 0 || digits > 6) {
    throw new RangeError(`Unsupported digits: ${digits}`);
  }
  let bigVal;
  if (typeof minor === 'bigint') {
    bigVal = minor;
  } else if (typeof minor === 'number') {
    if (!Number.isSafeInteger(minor)) {
      throw new RangeError('Numeric minor amount must be a safe integer or BigInt');
    }
    bigVal = BigInt(minor);
  } else if (typeof minor === 'string' && /^-?\d+$/.test(minor.trim())) {
    bigVal = BigInt(minor.trim());
  } else {
    throw new TypeError('Minor amount must be a BigInt, safe integer, or integer string');
  }

  const neg = bigVal < 0n;
  const abs = neg ? -bigVal : bigVal;
  const scale = 10n ** BigInt(digits);
  const wholeStr = (abs / scale).toString();
  const grouped = indianGrouping
    ? groupDigitsIndian(wholeStr, group)
    : groupDigitsStandard(wholeStr, group);
  const fracStr = digits > 0
    ? decimal + (abs % scale).toString().padStart(digits, '0')
    : '';
  const numBody = grouped + fracStr;
  const signPrefix = neg ? '−' : (signed && abs > 0n ? '+' : '');

  if (!symbol) return signPrefix + numBody;
  if (symbolPosition === 'suffix') {
    return signPrefix + numBody + space + symbol;
  }
  return signPrefix + symbol + space + numBody;
}

export function roundMajorNumberToMinorBigInt(n, digits = 2, mode = 'HALF_UP') {
  if (!ROUNDING_MODES.includes(mode)) {
    throw new RangeError(`Unknown rounding mode: ${mode}`);
  }
  if (typeof n !== 'number') {
    throw new TypeError('Major amount must be a finite number');
  }
  if (!Number.isFinite(n)) {
    throw new RangeError('Major amount must be finite');
  }
  if (!Number.isInteger(digits) || digits < 0 || digits > 6) {
    throw new RangeError(`Unsupported digits: ${digits}`);
  }
  if (Math.abs(n) > 1e20) {
    throw new RangeError('Major amount exceeds supported decimal range');
  }
  if (n === 0) return 0n;

  const neg = n < 0;
  const rawStr = Math.abs(n).toString();
  const [mantissa, expPart] = rawStr.split(/[eE]/);
  const exp = expPart ? parseInt(expPart, 10) : 0;
  const dotIdx = mantissa.indexOf('.');
  const fracLen = dotIdx === -1 ? 0 : mantissa.length - dotIdx - 1;
  const allDigits = (dotIdx === -1 ? mantissa : mantissa.slice(0, dotIdx) + mantissa.slice(dotIdx + 1))
    .replace(/^0+(?=\d)/, '');

  const shift = exp - fracLen + digits;
  let result;
  if (shift >= 0) {
    result = BigInt(allDigits) * (10n ** BigInt(shift));
  } else {
    const den = 10n ** BigInt(-shift);
    const num = BigInt(allDigits) * (neg ? -1n : 1n);
    return divRoundBigInt(num, den, mode);
  }
  return neg && result !== 0n ? -result : result;
}
