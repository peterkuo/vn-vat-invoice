// The 12 typed calculation primitives of calculator-kit.
// All monetary and integer values operate on BigInt minor units or exact Rational fractions.
import {
  ROUNDING_MODES,
  divRoundBigInt,
  roundToStepBigInt,
  parseBigIntDecimalString,
  gcdBigInt
} from './numeric.mjs';
import {
  computeDateSpan,
  computeCompletedTenure,
  nthWorkdayOfMonth
} from './calendar.mjs';

export function toBigIntStrict(v) {
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number' && Number.isSafeInteger(v)) return BigInt(v);
  if (typeof v === 'string') return parseBigIntDecimalString(v);
  if (v && typeof v === 'object' && typeof v.minor !== 'undefined') return toBigIntStrict(v.minor);
  throw new TypeError(`Expected BigInt-compatible integer, got ${typeof v}`);
}

// P01: Exact arithmetic
export const p01Math = {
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
export function p02Aggregate(op, items, {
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
export const p03Logic = {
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
export function p04LookupExact(table, key, field = null) {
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

export function p04LookupRange(rows, rawValue, field = 'value') {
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
export function p05Tiers(mode, rawAmount, tiers, {
  rateDenominator = 10000n,
  thresholdScale = 1n,
  roundAt = 'perTier',
  rounding = 'HALF_UP'
} = {}) {
  const amount = toBigIntStrict(rawAmount);
  if (amount < 0n) return { status: 'outOfRange', value: null, reason: 'negative-tier-base' };
  const den = toBigIntStrict(rateDenominator);
  if (den <= 0n) return { status: 'invalid', value: null, reason: 'non-positive-rate-denominator' };
  const scale = toBigIntStrict(thresholdScale);
  if (scale <= 0n) return { status: 'invalid', value: null, reason: 'non-positive-threshold-scale' };
  if (!Array.isArray(tiers) || tiers.length === 0) {
    return { status: 'blocked', value: null, reason: 'empty-tiers' };
  }

  // P1-04: Validate complete tier table structure upfront for BOTH 'whole' and 'progressive' modes
  // so malformed higher tiers ([100, 50] or [null, 50]) can NEVER hide behind small input amounts!
  const normalizedTiers = [];
  let checkPrevScaledUpper = 0n;
  let hasPrevScaledUpper = false;
  for (let i = 0; i < tiers.length; i++) {
    const tier = tiers[i];
    if (!tier || typeof tier !== 'object') {
      return { status: 'blocked', value: null, reason: 'invalid-tier-entry' };
    }
    const isUnbounded = tier.upTo === null || tier.upTo === undefined;
    if (isUnbounded && i < tiers.length - 1) {
      return { status: 'blocked', value: null, reason: 'unbounded-tier-not-last' };
    }
    const unscaledUpper = isUnbounded ? null : toBigIntStrict(tier.upTo);
    if (unscaledUpper !== null && unscaledUpper < 0n) {
      return { status: 'blocked', value: null, reason: 'negative-tier-upper' };
    }
    const upper = unscaledUpper === null ? null : unscaledUpper * scale;
    if (upper !== null && hasPrevScaledUpper && upper <= checkPrevScaledUpper) {
      return { status: 'blocked', value: null, reason: 'unsorted-tiers' };
    }
    const rateNum = toBigIntStrict(tier.rateNum);
    const fixedMinor = tier.fixedMinor !== undefined && tier.fixedMinor !== null
      ? toBigIntStrict(tier.fixedMinor)
      : 0n;
    normalizedTiers.push({
      unscaledUpper,
      upper,
      upperInclusive: tier.upperInclusive !== false,
      rateNum,
      fixedMinor
    });
    if (upper !== null) {
      checkPrevScaledUpper = upper;
      hasPrevScaledUpper = true;
    }
  }

  if (mode === 'whole') {
    for (const tier of normalizedTiers) {
      if (tier.upper === null || (tier.upperInclusive ? amount <= tier.upper : amount < tier.upper)) {
        const variable = divRoundBigInt(amount * tier.rateNum, den, rounding);
        const charge = tier.fixedMinor + variable;
        return {
          status: 'ok',
          value: charge,
          marginalRateNum: tier.rateNum,
          thresholdScale: scale,
          breakdown: [{
            tierUpTo: tier.unscaledUpper,
            scaledUpTo: tier.upper,
            rateNum: tier.rateNum,
            taxable: amount,
            charge
          }]
        };
      }
    }
    return { status: 'outOfRange', value: null, reason: 'above-all-whole-tiers' };
  }

  let prevUnscaledUpper = 0n;
  let prevUpper = 0n;
  let totalMinor = 0n;
  let unroundedNumerator = 0n;
  let marginalRateNum = 0n;
  const breakdown = [];

  for (const tier of normalizedTiers) {
    const { unscaledUpper, upper, rateNum } = tier;
    if (amount > prevUpper || (prevUpper === 0n && amount === 0n)) {
      marginalRateNum = rateNum;
    }
    if (amount <= prevUpper) {
      const zeroEntry = {
        from: prevUnscaledUpper,
        upTo: unscaledUpper,
        scaledFrom: prevUpper,
        scaledUpTo: upper,
        rateNum,
        taxable: 0n,
        charge: 0n
      };
      if (roundAt !== 'perTier') zeroEntry.unroundedNum = 0n;
      breakdown.push(zeroEntry);
    } else {
      const sliceTop = upper === null ? amount : (amount < upper ? amount : upper);
      const taxable = sliceTop - prevUpper;
      if (roundAt === 'perTier') {
        const charge = divRoundBigInt(taxable * rateNum, den, rounding);
        totalMinor += charge;
        breakdown.push({
          from: prevUnscaledUpper,
          upTo: unscaledUpper,
          scaledFrom: prevUpper,
          scaledUpTo: upper,
          rateNum,
          taxable,
          charge
        });
      } else {
        const unroundedNum = taxable * rateNum;
        unroundedNumerator += unroundedNum;
        breakdown.push({
          from: prevUnscaledUpper,
          upTo: unscaledUpper,
          scaledFrom: prevUpper,
          scaledUpTo: upper,
          rateNum,
          taxable,
          unroundedNum,
          charge: divRoundBigInt(unroundedNum, den, rounding)
        });
      }
    }
    if (upper === null) break;
    prevUpper = upper;
    prevUnscaledUpper = unscaledUpper;
  }

  if (roundAt === 'total') {
    totalMinor = divRoundBigInt(unroundedNumerator, den, rounding);
  }
  return { status: 'ok', value: totalMinor, marginalRateNum, thresholdScale: scale, breakdown };
}

// P06: Clamp, Over-limit Check BEFORE Rounding, Minimum Charge, Step Rounding
export function p06ClampRound(rawValue, {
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
export const p07Date = {
  span: computeDateSpan,
  tenure: computeCompletedTenure,
  nthWorkday: nthWorkdayOfMonth
};

// P08: Largest Remainder Proportional Allocation
export function p08AllocateLargestRemainder(rawTotal, entries) {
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

export function p09Amortize({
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
export function p10CashflowNpv(flowsMinor, discountRateBpsPerPeriod = 0n, rounding = 'HALF_UP') {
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

// P10b: Exact Algebraic Rational-Boundary Periodic IRR & Compounded EAR Solver (`finance.irr@1.0.0`)
// Solves P0 = sum_{t=1}^{K-1} A / (1 + r)^t + B / (1 + r)^K for unique x = 1 + r > 1 when TotalRepaid > P0 > 0,
// using the exact integer polynomial g(p/q) = (P0*p - (P0 + A)*q)*p^K + ((A - B)*p + B*q)*q^K
// (zero intermediate truncation even when x^(-K) < 10^-500) and exact rational boundary tests so every output
// is proven identical at lower and upper bounds before returning `status: 'ok'`.
export function p10PeriodicIrr({
  netProceedsMinor,
  periods,
  regularPaymentMinor,
  finalPaymentMinor,
  periodsPerYear = 12,
  rounding = 'HALF_UP'
}) {
  const P0 = toBigIntStrict(netProceedsMinor);
  const K = Number(toBigIntStrict(periods));
  const A = toBigIntStrict(regularPaymentMinor);
  const B = toBigIntStrict(finalPaymentMinor);
  const M = BigInt(Number(periodsPerYear || 12));

  if (P0 <= 0n || !Number.isInteger(K) || K < 1 || K > 1200 || A < 0n || B < 0n || M < 1n || M > 366n) {
    return { status: 'invalid', value: null, reason: 'invalid-irr-parameters' };
  }

  const kBig = BigInt(K);
  const totalRepaid = BigInt(K - 1) * A + B;
  if (totalRepaid < P0) {
    return { status: 'outOfRange', value: null, reason: 'total-repaid-below-net-proceeds' };
  }

  if (totalRepaid === P0) {
    return {
      status: 'ok',
      value: {
        periodicRateMicroPct: 0n,
        nominalAprBps: 0n,
        nominalAprMicroPct: 0n,
        effectiveAnnualBps: 0n,
        effectiveAnnualMicroPct: 0n
      }
    };
  }

  if (K === 1) {
    const diff = B - P0;
    const bPowM = B ** M;
    const pPowM = P0 ** M;
    return {
      status: 'ok',
      value: {
        periodicRateMicroPct: divRoundBigInt(diff * 1000000n, P0, rounding),
        nominalAprBps: divRoundBigInt(diff * M * 10000n, P0, rounding),
        nominalAprMicroPct: divRoundBigInt(diff * M * 1000000n, P0, rounding),
        effectiveAnnualBps: divRoundBigInt(bPowM * 10000n, pPowM, rounding) - 10000n,
        effectiveAnnualMicroPct: divRoundBigInt(bPowM * 1000000n, pPowM, rounding) - 1000000n
      }
    };
  }

  const pPlusA = P0 + A;
  const aMinusB = A - B;

  // Exact integer sign of g(p / q) for p > q > 0:
  // g(p/q) < 0 <=> x_root > p/q; g(p/q) === 0 <=> x_root === p/q; g(p/q) > 0 <=> x_root < p/q.
  function signG(p, q, qPowK = null) {
    const qk = qPowK !== null ? qPowK : (q ** kBig);
    const val = (P0 * p - pPlusA * q) * (p ** kBig) + (aMinusB * p + B * q) * qk;
    return val < 0n ? -1 : (val > 0n ? 1 : 0);
  }

  function gcdBig(a, b) {
    let x = a < 0n ? -a : a;
    let y = b < 0n ? -b : b;
    while (y !== 0n) {
      const t = x % y;
      x = y;
      y = t;
    }
    return x;
  }

  function exactIntMthRoot(n, expBig) {
    if (n <= 1n) return n === 1n ? 1n : 0n;
    const expNum = Number(expBig);
    const bitLen = BigInt(n.toString(2).length);
    let hi = 1n << ((bitLen + expBig - 1n) / expBig + 1n);
    let lo = 1n;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1n;
      const p = mid ** BigInt(expNum);
      if (p === n) return mid;
      if (p < n) lo = mid + 1n;
      else hi = mid - 1n;
    }
    return null;
  }

  // Step 1: Bracket x_root in [intLo, intHi] with intHi = 2 * intLo (or [1, 2])
  let intLo = 1n;
  let intHi = 2n;
  while (signG(intHi, 1n, 1n) <= 0) {
    intLo = intHi;
    intHi <<= 1n;
  }

  // Step 2: Refine dyadic bracket [pLo / 2^bits, pHi / 2^bits] with pHi - pLo === 1n at 80 fractional bits
  let bits = 80n;
  let Q = 1n << bits;
  let qPowK = 1n << (bits * kBig);
  let pLo = intLo << bits;
  let pHi = intHi << bits;
  while (pHi - pLo > 1n) {
    const mid = (pLo + pHi) >> 1n;
    if (signG(mid, Q, qPowK) <= 0) pLo = mid;
    else pHi = mid;
  }

  // Exact rounding resolver for linear scale W * (x_root - 1)
  function resolveLinearScaled(W) {
    const cLo = divRoundBigInt((pLo - Q) * W, Q, rounding);
    const cHi = divRoundBigInt((pHi - Q) * W, Q, rounding);
    if (cLo === cHi) return cLo;

    // Candidate boundary(s) between cLo and cHi — test exact rational p/q!
    let ans = cLo;
    for (let k = cLo + 1n; k <= cHi; k++) {
      if (rounding === 'FLOOR' || rounding === 'TRUNC') {
        if (signG(W + k, W) <= 0) ans = k;
      } else if (rounding === 'CEIL') {
        if (signG(W + k - 1n, W) < 0) ans = k;
      } else if (rounding === 'HALF_EVEN') {
        const s = signG(2n * W + 2n * k - 1n, 2n * W);
        if (s < 0 || (s === 0 && (k & 1n) === 0n)) ans = k;
      } else {
        // HALF_UP: W*(x - 1) >= k - 1/2 <=> x >= (2W + 2k - 1) / (2W)
        if (signG(2n * W + 2n * k - 1n, 2n * W) <= 0) ans = k;
      }
    }
    return ans;
  }

  // Exact rounding resolver for compounded EAR: V * (x_root^M - 1)
  function resolveCompoundedScaled(V) {
    // Closed-form exact check when A === 0n (zero-coupon balloon P0 * x^K = B => x^(M*K) = (B/P0)^M)
    if (A === 0n) {
      const bPowM = B ** M;
      const pPowM = P0 ** M;
      const estLo = divRoundBigInt((pLo ** M) * V, Q ** M, rounding) - V;
      const estHi = divRoundBigInt((pHi ** M) * V, Q ** M, rounding) - V;
      if (estLo === estHi) return estLo;
      let ans = estLo;
      for (let k = estLo + 1n; k <= estHi; k++) {
        // Check x^M >= (2V + 2k - 1)/(2V) <=> (B/P0)^M >= ((2V + 2k - 1)/(2V))^K
        const lhs = bPowM * ((2n * V) ** kBig);
        const rhs = pPowM * ((2n * V + 2n * k - 1n) ** kBig);
        if (rounding === 'HALF_EVEN') {
          if (lhs > rhs || (lhs === rhs && (k & 1n) === 0n)) ans = k;
        } else if (rounding === 'FLOOR' || rounding === 'TRUNC') {
          if (bPowM * (V ** kBig) >= pPowM * ((V + k) ** kBig)) ans = k;
        } else if (rounding === 'CEIL') {
          if (bPowM * (V ** kBig) > pPowM * ((V + k - 1n) ** kBig)) ans = k;
        } else {
          if (lhs >= rhs) ans = k;
        }
      }
      return ans;
    }

    while (true) {
      const qPowM = Q ** M;
      const cLo = divRoundBigInt((pLo ** M) * V, qPowM, rounding) - V;
      const cHi = divRoundBigInt((pHi ** M) * V, qPowM, rounding) - V;
      if (cLo === cHi) return cLo;

      // Before refining dyadic bits further, check if the boundary rational R = num / den is an exact M-th power
      // (the ONLY case when A > 0 where x_root^M could equal R exactly!)
      if (cHi - cLo === 1n) {
        const k = cHi;
        const rawNum = (rounding === 'FLOOR' || rounding === 'TRUNC')
          ? (V + k)
          : (rounding === 'CEIL' ? (V + k - 1n) : (2n * V + 2n * k - 1n));
        const rawDen = (rounding === 'FLOOR' || rounding === 'TRUNC' || rounding === 'CEIL') ? V : (2n * V);
        const g = gcdBig(rawNum, rawDen);
        const rNum = exactIntMthRoot(rawNum / g, M);
        const rDen = rNum !== null ? exactIntMthRoot(rawDen / g, M) : null;
        if (rNum !== null && rDen !== null) {
          const s = signG(rNum, rDen);
          if (s === 0) {
            if (rounding === 'CEIL') return cLo;
            if (rounding === 'HALF_EVEN') return (k & 1n) === 0n ? k : cLo;
            return k;
          }
          return s < 0 ? k : cLo;
        }
      }

      // Refine dyadic bracket by 64 more bits (provably terminates since x_root^M cannot equal non-Mth-power boundary when A > 0)
      const stepBits = 64n;
      bits += stepBits;
      Q = 1n << bits;
      qPowK = 1n << (bits * kBig);
      pLo <<= stepBits;
      pHi <<= stepBits;
      while (pHi - pLo > 1n) {
        const mid = (pLo + pHi) >> 1n;
        if (signG(mid, Q, qPowK) <= 0) pLo = mid;
        else pHi = mid;
      }
    }
  }

  const periodicRateMicroPct = resolveLinearScaled(1000000n);
  const nominalAprBps = resolveLinearScaled(M * 10000n);
  const nominalAprMicroPct = resolveLinearScaled(M * 1000000n);
  const effectiveAnnualBps = resolveCompoundedScaled(10000n);
  const effectiveAnnualMicroPct = resolveCompoundedScaled(1000000n);

  return {
    status: 'ok',
    value: {
      periodicRateMicroPct,
      nominalAprBps,
      nominalAprMicroPct,
      effectiveAnnualBps,
      effectiveAnnualMicroPct
    }
  };
}

// P11: Monotone Discrete Inverse Solver (P1-02 Hardened!)
// 1. Single shared evaluation budget across ALL forwardFn calls (binary search, plateau boundaries, neighbor checks).
// 2. Binary search for BOTH leftmost >= target and rightmost === target plateau boundaries (O(log N), never linear while!).
// 3. Monotonicity guard across all sampled points + local neighborhood: refuses non-monotone functions cleanly!
export const SOLVER_TARGET_MODES = Object.freeze([
  'exact',
  'minimum-at-least',
  'maximum-at-most',
  'nearest',
  'nearest-prefer-above',
  'nearest-prefer-below'
]);

class SolverBudgetError extends Error {}
class SolverNonMonotoneError extends Error {}

export function p11SolveMonotone({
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
export function p11SolveLinearRounded({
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
export function p12ComparePlans(plans, { objective = 'minCost' } = {}) {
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

// P09b: Multi-Debt Snowball vs Avalanche vs Minimum-Only Baseline Simulator (`finance.debtPayoff@1.0.0`)
// Operates 100% in exact BigInt minor units with constant monthly budget rollover (Snowball & Avalanche)
// versus non-rollover fixed-minimum baseline, enforcing principal conservation every month.
export function p09DebtPayoffCompare(inputs = {}) {
  const maxMonths = Number(inputs.maxMonths ?? 600);
  const rounding = inputs.rounding || 'HALF_UP';
  if (!Number.isInteger(maxMonths) || maxMonths < 1 || maxMonths > 1200) {
    return { status: 'invalid', value: null, reason: 'invalid-debt-max-months' };
  }
  const extraMonthlyMinor = toBigIntStrict(inputs.extraMonthlyMinor ?? 0n);
  if (extraMonthlyMinor < 0n) {
    return { status: 'outOfRange', value: null, reason: 'negative-extra-payment' };
  }

  const slots = [];
  for (let i = 1; i <= 4; i++) {
    const enabledRaw = inputs[`d${i}Enabled`];
    const enabled = enabledRaw === true || enabledRaw === 'true';
    const bal = toBigIntStrict(inputs[`d${i}BalanceMinor`] ?? 0n);
    const apr = toBigIntStrict(inputs[`d${i}AprBps`] ?? 0n);
    const minPay = toBigIntStrict(inputs[`d${i}MinPayMinor`] ?? 0n);
    if (bal < 0n || apr < 0n || apr > 100000n || minPay < 0n) {
      return { status: 'outOfRange', value: null, reason: `invalid-debt-slot-${i}` };
    }
    slots.push({ slot: i, enabled: enabled && bal > 0n, balanceMinor: bal, aprBps: apr, minPayMinor: minPay });
  }

  const activeSlots = slots.filter(s => s.enabled);
  if (activeSlots.length === 0) {
    return { status: 'outOfRange', value: null, reason: 'no-active-debts' };
  }

  const totalInitialBalanceMinor = activeSlots.reduce((acc, s) => acc + s.balanceMinor, 0n);
  const scheduledMinSumMinor = activeSlots.reduce((acc, s) => acc + s.minPayMinor, 0n);
  const monthlyBudgetMinor = scheduledMinSumMinor + extraMonthlyMinor;
  const month1TotalInterestMinor = activeSlots.reduce(
    (acc, s) => acc + (s.aprBps === 0n ? 0n : divRoundBigInt(s.balanceMinor * s.aprBps, 120000n, rounding)),
    0n
  );

  function runStrategy(mode) {
    const working = slots.map(s => ({
      slot: s.slot,
      active: s.enabled,
      bal: s.enabled ? s.balanceMinor : 0n,
      apr: s.aprBps,
      minPay: s.minPayMinor,
      paidOffMonth: 0
    }));

    const firstRanked = working
      .filter(w => w.active)
      .sort((a, b) => {
        if (mode === 'avalanche') {
          if (b.apr !== a.apr) return b.apr > a.apr ? 1 : -1;
          if (a.bal !== b.bal) return a.bal < b.bal ? -1 : 1;
          return a.slot - b.slot;
        }
        if (a.bal !== b.bal) return a.bal < b.bal ? -1 : 1;
        if (b.apr !== a.apr) return b.apr > a.apr ? 1 : -1;
        return a.slot - b.slot;
      });
    const firstTargetSlot = firstRanked[0]?.slot ?? 0;

    let totalInterest = 0n;
    let totalPaid = 0n;
    let totalPrincipalPaid = 0n;
    let months = 0;
    const payoffOrder = [];

    for (let m = 1; m <= maxMonths; m++) {
      const prevTotalBal = working.reduce((acc, w) => acc + w.bal, 0n);
      if (prevTotalBal === 0n) break;
      months = m;

      let remPool = mode === 'baseline' ? 0n : monthlyBudgetMinor;
      let monthInterest = 0n;
      let monthPaid = 0n;

      for (const w of working) {
        if (w.bal <= 0n) {
          w.due = 0n;
          continue;
        }
        const interest = w.apr === 0n ? 0n : divRoundBigInt(w.bal * w.apr, 120000n, rounding);
        monthInterest += interest;
        w.due = w.bal + interest;
      }

      // Step 1: Pay each active debt's scheduled minimum up to w.due
      for (const w of working) {
        if (w.due <= 0n) continue;
        const basePay = w.due < w.minPay ? w.due : w.minPay;
        w.due -= basePay;
        monthPaid += basePay;
        if (mode !== 'baseline') {
          remPool -= basePay;
        }
      }

      // Step 2: Cascade remaining budget pool across active debts in strategy priority order
      if (mode !== 'baseline' && remPool > 0n) {
        const candidates = working
          .filter(w => w.due > 0n)
          .sort((a, b) => {
            if (mode === 'avalanche') {
              if (b.apr !== a.apr) return b.apr > a.apr ? 1 : -1;
              if (a.due !== b.due) return a.due < b.due ? -1 : 1;
              return a.slot - b.slot;
            }
            if (a.due !== b.due) return a.due < b.due ? -1 : 1;
            if (b.apr !== a.apr) return b.apr > a.apr ? 1 : -1;
            return a.slot - b.slot;
          });
        for (const c of candidates) {
          if (remPool <= 0n) break;
          const extraPay = c.due < remPool ? c.due : remPool;
          c.due -= extraPay;
          monthPaid += extraPay;
          remPool -= extraPay;
        }
      }

      let nextTotalBal = 0n;
      const newlyCleared = [];
      for (const w of working) {
        const wasPos = w.bal > 0n;
        w.bal = w.due;
        nextTotalBal += w.bal;
        if (wasPos && w.bal === 0n) {
          w.paidOffMonth = m;
          newlyCleared.push(w);
        }
      }
      newlyCleared.sort((a, b) => a.slot - b.slot);
      for (const w of newlyCleared) payoffOrder.push(w.slot);

      totalInterest += monthInterest;
      totalPaid += monthPaid;
      totalPrincipalPaid += (prevTotalBal - nextTotalBal);

      if (nextTotalBal === 0n) {
        break;
      }
      // Monotone non-amortization abort: if total balance failed to shrink, constant budget can never amortize it!
      if (nextTotalBal >= prevTotalBal) {
        return { payable: false };
      }
    }

    const endingBal = working.reduce((acc, w) => acc + w.bal, 0n);
    if (endingBal > 0n) {
      return { payable: false };
    }
    if (totalPrincipalPaid !== totalInitialBalanceMinor || totalPaid !== totalInitialBalanceMinor + totalInterest) {
      throw new Error('Debt payoff conservation invariant violated');
    }

    let orderDigits = 0n;
    for (const s of payoffOrder) {
      orderDigits = orderDigits * 10n + BigInt(s);
    }
    const paidMonths = working.filter(w => w.active).map(w => w.paidOffMonth);
    const firstClearedMonth = paidMonths.length > 0 ? Math.min(...paidMonths) : 0;

    return {
      payable: true,
      months,
      totalInterest,
      totalPaid,
      firstTargetSlot,
      firstClearedMonth,
      orderDigits,
      slotMonths: working.map(w => (w.active ? BigInt(w.paidOffMonth) : 0n))
    };
  }

  const avalanche = runStrategy('avalanche');
  const snowball = runStrategy('snowball');
  if (!avalanche.payable || !snowball.payable) {
    return { status: 'outOfRange', value: null, reason: 'unpayable-within-horizon' };
  }
  const baseline = runStrategy('baseline');

  return {
    status: 'ok',
    value: {
      activeDebtCount: BigInt(activeSlots.length),
      totalInitialBalanceMinor,
      scheduledMinSumMinor,
      monthlyBudgetMinor,
      month1TotalInterestMinor,
      avalancheMonths: BigInt(avalanche.months),
      avalancheInterestMinor: avalanche.totalInterest,
      avalancheTotalPaidMinor: avalanche.totalPaid,
      avalancheFirstSlot: BigInt(avalanche.firstTargetSlot),
      avalancheFirstClearedMonths: BigInt(avalanche.firstClearedMonth),
      avalancheOrderCode: avalanche.orderDigits,
      avalancheD1Months: avalanche.slotMonths[0],
      avalancheD2Months: avalanche.slotMonths[1],
      avalancheD3Months: avalanche.slotMonths[2],
      avalancheD4Months: avalanche.slotMonths[3],
      snowballMonths: BigInt(snowball.months),
      snowballInterestMinor: snowball.totalInterest,
      snowballTotalPaidMinor: snowball.totalPaid,
      snowballFirstSlot: BigInt(snowball.firstTargetSlot),
      snowballFirstClearedMonths: BigInt(snowball.firstClearedMonth),
      snowballOrderCode: snowball.orderDigits,
      snowballD1Months: snowball.slotMonths[0],
      snowballD2Months: snowball.slotMonths[1],
      snowballD3Months: snowball.slotMonths[2],
      snowballD4Months: snowball.slotMonths[3],
      avalancheSavesVsSnowballMinor: snowball.totalInterest - avalanche.totalInterest,
      avalancheMonthsDiffVsSnowball: BigInt(snowball.months - avalanche.months),
      baselinePayable: baseline.payable,
      baselineMonths: baseline.payable ? BigInt(baseline.months) : 0n,
      baselineInterestMinor: baseline.payable ? baseline.totalInterest : 0n,
      baselineTotalPaidMinor: baseline.payable ? baseline.totalPaid : 0n,
      avalancheSavesVsBaselineMinor: baseline.payable ? (baseline.totalInterest - avalanche.totalInterest) : 0n,
      avalancheMonthsSavedVsBaseline: baseline.payable ? BigInt(baseline.months - avalanche.months) : 0n,
      snowballSavesVsBaselineMinor: baseline.payable ? (baseline.totalInterest - snowball.totalInterest) : 0n,
      snowballMonthsSavedVsBaseline: baseline.payable ? BigInt(baseline.months - snowball.months) : 0n
    }
  };
}

// P10c: 31-Day Monthly Household Cashflow & Low-Water-Mark Ledger (`ledger.dailyCashflow@1.0.0`)
// Clamps day-31 items to month-end on 28/29/30-day months, supports explicit same-day ordering
// ('expensesFirst' conservative intraday check vs 'incomesFirst'), and computes exact Day-1 buffer requirements.
export function p10MonthlyCashflowCalendar(inputs = {}) {
  const startingBalanceMinor = toBigIntStrict(inputs.startingBalanceMinor ?? 0n);
  const safetyFloorMinor = toBigIntStrict(inputs.safetyFloorMinor ?? 0n);
  const daysBig = toBigIntStrict(inputs.daysInMonth ?? 30n);
  const N = Number(daysBig);
  const sameDayOrder = String(inputs.sameDayOrder || 'expensesFirst');
  const maxItems = Number(inputs.maxItems ?? 8);

  if (!Number.isInteger(N) || N < 28 || N > 31 || safetyFloorMinor < 0n) {
    return { status: 'outOfRange', value: null, reason: 'invalid-calendar-parameters' };
  }
  if (sameDayOrder !== 'expensesFirst' && sameDayOrder !== 'incomesFirst') {
    return { status: 'invalid', value: null, reason: 'invalid-same-day-order' };
  }

  const incByDay = Array(32).fill(0n);
  const expByDay = Array(32).fill(0n);
  let activeItemCount = 0n;
  let clampedMonthEndCount = 0n;
  let totalIncomeMinor = 0n;
  let totalExpenseMinor = 0n;

  for (let i = 1; i <= maxItems; i++) {
    const enRaw = inputs[`item${i}Enabled`];
    if (enRaw === undefined) continue;
    const enabled = enRaw === true || enRaw === 'true';
    const kind = String(inputs[`item${i}Kind`] || 'expense');
    const dayRaw = toBigIntStrict(inputs[`item${i}Day`] ?? 1n);
    const amt = toBigIntStrict(inputs[`item${i}AmountMinor`] ?? 0n);
    const dayNum = Number(dayRaw);
    if (kind !== 'income' && kind !== 'expense') {
      return { status: 'invalid', value: null, reason: `invalid-item-kind-${i}` };
    }
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31 || amt < 0n) {
      return { status: 'outOfRange', value: null, reason: `invalid-item-bounds-${i}` };
    }
    if (!enabled || amt === 0n) continue;

    activeItemCount += 1n;
    const effDay = dayNum > N ? N : dayNum;
    if (dayNum > N) clampedMonthEndCount += 1n;

    if (kind === 'income') {
      incByDay[effDay] += amt;
      totalIncomeMinor += amt;
    } else {
      expByDay[effDay] += amt;
      totalExpenseMinor += amt;
    }
  }

  let delta = 0n;
  let minDelta = 0n;
  let minDeltaDay = 1;
  let maxDelta = 0n;
  let maxDeltaDay = 1;
  let firstOverdraftDay = startingBalanceMinor < 0n ? 1 : 0;
  let firstBelowFloorDay = startingBalanceMinor < safetyFloorMinor ? 1 : 0;
  let daysNegativeEodCount = 0n;
  let daysBelowFloorEodCount = 0n;

  const dayEod = {};
  const dayLow = {};

  function observeCheckpoint(curDelta, dayIndex) {
    if (curDelta < minDelta) {
      minDelta = curDelta;
      minDeltaDay = dayIndex;
    }
    if (curDelta > maxDelta) {
      maxDelta = curDelta;
      maxDeltaDay = dayIndex;
    }
    const bal = startingBalanceMinor + curDelta;
    if (bal < 0n && firstOverdraftDay === 0) {
      firstOverdraftDay = dayIndex;
    }
    if (bal < safetyFloorMinor && firstBelowFloorDay === 0) {
      firstBelowFloorDay = dayIndex;
    }
  }

  for (let d = 1; d <= N; d++) {
    const inc = incByDay[d];
    const exp = expByDay[d];
    let lowDeltaToday = delta;

    if (sameDayOrder === 'expensesFirst') {
      if (exp > 0n) {
        delta -= exp;
        if (delta < lowDeltaToday) lowDeltaToday = delta;
        observeCheckpoint(delta, d);
      }
      if (inc > 0n) {
        delta += inc;
        observeCheckpoint(delta, d);
      }
    } else {
      if (inc > 0n) {
        delta += inc;
        observeCheckpoint(delta, d);
      }
      if (exp > 0n) {
        delta -= exp;
        if (delta < lowDeltaToday) lowDeltaToday = delta;
        observeCheckpoint(delta, d);
      }
    }

    const eodBal = startingBalanceMinor + delta;
    const lowBal = startingBalanceMinor + lowDeltaToday;
    dayEod[`day${d}EodMinor`] = eodBal;
    dayLow[`day${d}LowMinor`] = lowBal;
    if (eodBal < 0n) daysNegativeEodCount += 1n;
    if (eodBal < safetyFloorMinor) daysBelowFloorEodCount += 1n;
  }

  const endingBalanceMinor = startingBalanceMinor + delta;
  if (delta !== totalIncomeMinor - totalExpenseMinor) {
    throw new Error('Daily cashflow conservation invariant violated');
  }

  for (let d = N + 1; d <= 31; d++) {
    dayEod[`day${d}EodMinor`] = endingBalanceMinor;
    dayLow[`day${d}LowMinor`] = endingBalanceMinor;
  }

  const lowestBalanceMinor = startingBalanceMinor + minDelta;
  const peakBalanceMinor = startingBalanceMinor + maxDelta;
  const requiredStartingBalanceForZeroMinor = minDelta < 0n ? -minDelta : 0n;
  const requiredStartingBalanceForFloorMinor = safetyFloorMinor - minDelta;
  const rawShortfallToZero = -lowestBalanceMinor;
  const maxOverdraftGapMinor = rawShortfallToZero > 0n ? rawShortfallToZero : 0n;
  const rawBufferGap = safetyFloorMinor - lowestBalanceMinor;
  const additionalBufferNeededMinor = rawBufferGap > 0n ? rawBufferGap : 0n;

  return {
    status: 'ok',
    value: {
      activeItemCount,
      clampedMonthEndCount,
      totalIncomeMinor,
      totalExpenseMinor,
      netMonthlyChangeMinor: delta,
      endingBalanceMinor,
      lowestBalanceMinor,
      lowestBalanceDay: BigInt(minDeltaDay),
      peakBalanceMinor,
      peakBalanceDay: BigInt(maxDeltaDay),
      hasOverdraft: lowestBalanceMinor < 0n,
      firstOverdraftDay: BigInt(firstOverdraftDay),
      belowSafetyFloor: lowestBalanceMinor < safetyFloorMinor,
      firstBelowFloorDay: BigInt(firstBelowFloorDay),
      daysNegativeEodCount,
      daysBelowFloorEodCount,
      maxOverdraftGapMinor,
      requiredStartingBalanceForZeroMinor,
      requiredStartingBalanceForFloorMinor,
      additionalBufferNeededMinor,
      ...dayEod,
      ...dayLow
    }
  };
}
