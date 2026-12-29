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
