'use strict';

// Single-source-of-truth adapter delegating all Vietnam VAT & Hộ kinh doanh
// calculations, rate tables, thresholds, and review dates to calculator-kit + descriptor.
const CK = typeof CalculatorKit !== 'undefined'
  ? CalculatorKit
  : (typeof require === 'function' ? require('./calc-kit.js') : null);
const DESCRIPTOR = typeof CalculatorDescriptor !== 'undefined'
  ? CalculatorDescriptor
  : (typeof require === 'function' ? require('./calc-descriptor.js') : null);

if (!CK || !DESCRIPTOR) {
  throw new Error('CalculatorKit runtime and CalculatorDescriptor must be loaded before calc.js');
}

const kitEngine = CK.createCalculatorEngine(DESCRIPTOR);
const VN_PARAMS = DESCRIPTOR.params.vn2026;

// Annual review is a maintenance checkpoint, not a statutory sunset (R130/R196).
const LAW_META = Object.freeze({
  region: DESCRIPTOR.LAW_META.region,
  taxYear: DESCRIPTOR.LAW_META.taxYear,
  effectiveFrom: DESCRIPTOR.LAW_META.effectiveFrom,
  reviewDue: DESCRIPTOR.LAW_META.reviewDue,
  authority: DESCRIPTOR.LAW_META.authority,
  officialUrl: DESCRIPTOR.LAW_META.officialUrl
});

function needsLawReview(now = new Date()) {
  if (!LAW_META.reviewDue) return false;
  return CK.checkLawReviewDue(DESCRIPTOR.LAW_META, now).due;
}

// Derived 100% from DESCRIPTOR (zero hand-duplicated rate literals).
const PREFERRED_VAT_ORDER = [8, 10, 5];
const VAT_RATES = Object.freeze([
  ...PREFERRED_VAT_ORDER.filter(r => Object.hasOwn(VN_PARAMS.vatRates, String(r))),
  ...Object.keys(VN_PARAMS.vatRates)
    .map(Number)
    .filter(r => !PREFERRED_VAT_ORDER.includes(r))
]);

const MAX_VND = Number(VN_PARAMS.maxInputVnd);
const THRESHOLD_2025_VND = Number(VN_PARAMS.threshold2025);
const THRESHOLD_2026_VND = Number(VN_PARAMS.threshold2026);

const HKD_SECTORS = Object.freeze(
  Object.fromEntries(
    Object.entries(VN_PARAMS.hkdSectors).map(([sectorKey, spec]) => [
      sectorKey,
      Object.freeze({
        vatPct: +(Number(spec.vatBasePermille) / 10).toFixed(2),
        pitPct: +(Number(spec.pitPermille) / 10).toFixed(2)
      })
    ])
  )
);

function parseAmountMinorStrict(raw) {
  if (typeof raw === 'number' && !Number.isFinite(raw)) {
    return { ok: false, status: 'invalid', reason: 'non-finite-number', value: null };
  }
  const str = typeof raw === 'number'
    ? String(raw)
    : (typeof raw === 'bigint' ? raw.toString() : (raw === undefined || raw === null ? '' : String(raw)));
  const parsed = CK.parseStrictInputNumber(str, {
    digits: DESCRIPTOR.format.moneyDigits,
    decimal: DESCRIPTOR.format.decimal,
    group: DESCRIPTOR.format.group,
    signed: false,
    min: 0n,
    max: BigInt(MAX_VND)
  });
  if (parsed.status !== 'ok') {
    return { ok: false, status: parsed.status, reason: parsed.reason || parsed.status, value: null };
  }
  return {
    ok: true,
    status: 'ok',
    reason: null,
    value: CK.toSafeIntegerOrThrow(parsed.value)
  };
}

function clampAmount(val, fallback = 10_000_000) {
  if (typeof val === 'string') {
    const strict = parseAmountMinorStrict(val);
    if (strict.ok) return strict.value;
  }
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_VND, Math.max(0, Math.round(n)));
}

function normalizeConfig(input = {}) {
  const mode = input.mode === 'hkd' ? 'hkd' : 'vat';
  const amount = clampAmount(input.amount, 10_000_000);
  const vatRate = VAT_RATES.includes(Number(input.vatRate)) ? Number(input.vatRate) : VAT_RATES[0];
  const vatDir = input.vatDir === 'incl' ? 'incl' : 'excl';
  const hkdSector = Object.hasOwn(HKD_SECTORS, input.hkdSector) ? input.hkdSector : 'goods';
  const hkdDir = input.hkdDir === 'net' ? 'net' : 'gross';
  const hkdRelief = Boolean(input.hkdRelief);
  return { mode, amount, vatRate, vatDir, hkdSector, hkdDir, hkdRelief };
}

function getHkdRates(sectorInput = 'goods', applyRelief = false) {
  const sector = Object.hasOwn(HKD_SECTORS, sectorInput) ? sectorInput : 'goods';
  const sectorParams = VN_PARAMS.hkdSectors[sector];
  const vatPermille = Number(applyRelief ? sectorParams.vatReliefPermille : sectorParams.vatBasePermille);
  const pitPermille = Number(sectorParams.pitPermille);
  const vatPct = +(vatPermille / 10).toFixed(2);
  const pitPct = +(pitPermille / 10).toFixed(2);
  const totalPct = +((vatPermille + pitPermille) / 10).toFixed(2);
  return { sector, applyRelief: Boolean(applyRelief), vatPct, pitPct, totalPct };
}

function evaluateStrictRaw(rawInput = {}, now = new Date()) {
  const dateCtx = CK.resolveUiEvaluationDate(DESCRIPTOR, rawInput.evaluationDate, now);
  if (dateCtx.status === 'notApplicable') {
    return {
      evalRes: {
        status: 'notApplicable',
        errorField: 'evaluationDate',
        reason: dateCtx.reason,
        actionsAllowed: false,
        ruleSetId: null,
        evaluationDate: dateCtx.evaluationDate,
        evaluationDateSource: dateCtx.source,
        reviewNotice: { due: Boolean(dateCtx.reviewDue), localDate: dateCtx.localDate },
        outputs: {},
        snapshot: null
      },
      dateCtx
    };
  }
  const amountCheck = parseAmountMinorStrict(rawInput.amount);
  const evalRes = kitEngine.evaluate({
    mode: rawInput.mode === 'hkd' ? 'hkd' : 'vat',
    amount: amountCheck.ok ? String(amountCheck.value) : String(rawInput.amount ?? ''),
    vatRate: VAT_RATES.includes(Number(rawInput.vatRate)) ? String(Number(rawInput.vatRate)) : String(VAT_RATES[0]),
    vatDir: rawInput.vatDir === 'incl' ? 'incl' : 'excl',
    hkdSector: Object.hasOwn(HKD_SECTORS, rawInput.hkdSector) ? rawInput.hkdSector : 'goods',
    hkdDir: rawInput.hkdDir === 'net' ? 'net' : 'gross',
    hkdRelief: Boolean(rawInput.hkdRelief)
  }, {
    evaluationDate: dateCtx.evaluationDate,
    now
  });
  return { evalRes, dateCtx };
}

function projectSnapshotToLegacyShape(cfg, snapshot, dateCtx) {
  const out = snapshot.outputs;
  const vTotal = CK.toSafeIntegerOrThrow(out.vatTotal);
  const vTax = CK.toSafeIntegerOrThrow(out.vatTax);
  const rates = getHkdRates(cfg.hkdSector, cfg.hkdRelief);
  return {
    config: cfg,
    status: 'ok',
    actionsAllowed: true,
    snapshot,
    dateCtx,
    vat: {
      ratePct: cfg.vatRate,
      direction: cfg.vatDir,
      preTax: CK.toSafeIntegerOrThrow(out.vatPreTax),
      vat: vTax,
      total: vTotal,
      effectiveSharePct: vTotal > 0 ? (vTax / vTotal) * 100 : 0
    },
    hkd: {
      ...rates,
      direction: cfg.hkdDir,
      gross: CK.toSafeIntegerOrThrow(out.hkdGross),
      vat: CK.toSafeIntegerOrThrow(out.hkdVat),
      pit: CK.toSafeIntegerOrThrow(out.hkdPit),
      totalTax: CK.toSafeIntegerOrThrow(out.hkdTotalTax),
      net: CK.toSafeIntegerOrThrow(out.hkdNet),
      annualized: CK.toSafeIntegerOrThrow(out.hkdAnnualized),
      below2026ThresholdMonthly: Boolean(out.below2026ThresholdMonthly),
      below2026ThresholdDirect: Boolean(out.below2026ThresholdDirect),
      below2025ThresholdDirect: Boolean(out.below2025ThresholdDirect)
    }
  };
}

function calculateVat(amountInput, rateInput = 8, dir = 'excl', options = {}) {
  const amount = clampAmount(amountInput, 0);
  const ratePct = VAT_RATES.includes(Number(rateInput)) ? Number(rateInput) : VAT_RATES[0];
  const direction = dir === 'incl' ? 'incl' : 'excl';
  const { evalRes, dateCtx } = evaluateStrictRaw({
    mode: 'vat',
    amount: String(amount),
    vatRate: String(ratePct),
    vatDir: direction,
    hkdSector: 'goods',
    hkdDir: 'gross',
    hkdRelief: false,
    evaluationDate: options.evaluationDate ?? DESCRIPTOR.LAW_META.effectiveFrom
  }, options.now);
  if (!evalRes.actionsAllowed || !evalRes.snapshot) {
    return {
      status: evalRes.status,
      reason: evalRes.reason,
      actionsAllowed: false,
      dateCtx,
      ratePct,
      direction,
      preTax: null,
      vat: null,
      total: null,
      effectiveSharePct: null
    };
  }
  return projectSnapshotToLegacyShape(
    { mode: 'vat', amount, vatRate: ratePct, vatDir: direction, hkdSector: 'goods', hkdDir: 'gross', hkdRelief: false },
    evalRes.snapshot,
    dateCtx
  ).vat;
}

function calculateHkd(amountInput, sectorInput = 'goods', dir = 'gross', applyRelief = false, options = {}) {
  const amount = clampAmount(amountInput, 0);
  const rates = getHkdRates(sectorInput, applyRelief);
  const direction = dir === 'net' ? 'net' : 'gross';
  const { evalRes, dateCtx } = evaluateStrictRaw({
    mode: 'hkd',
    amount: String(amount),
    vatRate: String(VAT_RATES[0]),
    vatDir: 'excl',
    hkdSector: rates.sector,
    hkdDir: direction,
    hkdRelief: rates.applyRelief,
    evaluationDate: options.evaluationDate ?? DESCRIPTOR.LAW_META.effectiveFrom
  }, options.now);
  if (!evalRes.actionsAllowed || !evalRes.snapshot) {
    return {
      ...rates,
      status: evalRes.status,
      reason: evalRes.reason,
      actionsAllowed: false,
      dateCtx,
      direction,
      gross: null,
      vat: null,
      pit: null,
      totalTax: null,
      net: null,
      annualized: null,
      below2026ThresholdMonthly: null,
      below2026ThresholdDirect: null,
      below2025ThresholdDirect: null
    };
  }
  return projectSnapshotToLegacyShape(
    { mode: 'hkd', amount, vatRate: VAT_RATES[0], vatDir: 'excl', hkdSector: rates.sector, hkdDir: direction, hkdRelief: rates.applyRelief },
    evalRes.snapshot,
    dateCtx
  ).hkd;
}

function evaluateCalculation(input = {}, options = {}) {
  const cfg = normalizeConfig(input);
  const hasExplicitDateOrClock = input?.evaluationDate !== undefined || options.evaluationDate !== undefined || options.now !== undefined;
  const { evalRes, dateCtx } = evaluateStrictRaw({
    ...cfg,
    amount: String(cfg.amount),
    evaluationDate: input?.evaluationDate ?? options.evaluationDate ?? (hasExplicitDateOrClock ? undefined : DESCRIPTOR.LAW_META.effectiveFrom)
  }, options.now);
  if (!evalRes.actionsAllowed || !evalRes.snapshot) {
    return {
      config: cfg,
      status: evalRes.status,
      reason: evalRes.reason,
      actionsAllowed: false,
      snapshot: null,
      dateCtx,
      vat: null,
      hkd: null
    };
  }
  return projectSnapshotToLegacyShape(cfg, evalRes.snapshot, dateCtx);
}

if (typeof module !== 'undefined') {
  module.exports = {
    LAW_META,
    needsLawReview,
    VAT_RATES,
    HKD_SECTORS,
    THRESHOLD_2025_VND,
    THRESHOLD_2026_VND,
    MAX_VND,
    parseAmountMinorStrict,
    clampAmount,
    normalizeConfig,
    calculateVat,
    getHkdRates,
    calculateHkd,
    evaluateStrictRaw,
    evaluateCalculation
  };
}
