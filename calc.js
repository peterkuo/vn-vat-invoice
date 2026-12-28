'use strict';

// Annual review is a maintenance checkpoint, not a statutory sunset.
const LAW_META = Object.freeze({
  region: 'VN',
  taxYear: 2026,
  effectiveFrom: '2025-07-01',
  reviewDue: '2026-12-31',
  authority: "Quốc hội · 204/2025/QH15",
  officialUrl: 'https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-quyet-so-204-2025-qh15-ve-giam-thue-gia-tri-gia-tang-119250628082120511.htm'
});

function needsLawReview(now = new Date()) {
  // Both jurisdictions use UTC+7, including at the year boundary.
  return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10) > LAW_META.reviewDue;
}

// Vietnam VAT Invoice (8% relief / 10% standard / 5% essential) &
// Household Business (Ho kinh doanh) flat VAT + PIT calculation engine.
// Based on Resolution 204/2025/QH15, Decree 174/2025/ND-CP, Circular 40/2021/TT-BTC,
// Decrees 68/2026 and 141/2026 (annual threshold). All amounts in VND (integer).

const VAT_RATES = [8, 10, 5];
const MAX_VND = 1_000_000_000_000;

const HKD_SECTORS = Object.freeze({
  goods: Object.freeze({ vatPct: 1.0, pitPct: 0.5 }),
  prod: Object.freeze({ vatPct: 3.0, pitPct: 1.5 }),
  service: Object.freeze({ vatPct: 5.0, pitPct: 2.0 })
});

const THRESHOLD_2025_VND = 100_000_000;
const THRESHOLD_2026_VND = 1_000_000_000;

function clampAmount(val, fallback = 10_000_000) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_VND, Math.max(0, Math.round(n)));
}

function normalizeConfig(input = {}) {
  const mode = input.mode === 'hkd' ? 'hkd' : 'vat';
  const amount = clampAmount(input.amount, 10_000_000);
  const vatRate = VAT_RATES.includes(Number(input.vatRate)) ? Number(input.vatRate) : 8;
  const vatDir = input.vatDir === 'incl' ? 'incl' : 'excl';
  const hkdSector = Object.hasOwn(HKD_SECTORS, input.hkdSector) ? input.hkdSector : 'goods';
  const hkdDir = input.hkdDir === 'net' ? 'net' : 'gross';
  const hkdRelief = Boolean(input.hkdRelief);
  return { mode, amount, vatRate, vatDir, hkdSector, hkdDir, hkdRelief };
}

function calculateVat(amountInput, rateInput = 8, dir = 'excl') {
  const amount = clampAmount(amountInput, 0);
  const ratePct = VAT_RATES.includes(Number(rateInput)) ? Number(rateInput) : 8;
  const direction = dir === 'incl' ? 'incl' : 'excl';

  let preTax = 0;
  let vat = 0;
  let total = 0;

  if (direction === 'excl') {
    preTax = amount;
    vat = Math.round(preTax * ratePct / 100);
    total = preTax + vat;
  } else {
    total = amount;
    preTax = Math.round(total * 100 / (100 + ratePct));
    vat = total - preTax;
  }

  return {
    ratePct,
    direction,
    preTax,
    vat,
    total,
    effectiveSharePct: total > 0 ? (vat / total) * 100 : 0
  };
}

function getHkdRates(sectorInput = 'goods', applyRelief = false) {
  const sector = Object.hasOwn(HKD_SECTORS, sectorInput) ? sectorInput : 'goods';
  const base = HKD_SECTORS[sector];
  const vatPct = applyRelief ? +(base.vatPct * 0.8).toFixed(2) : base.vatPct;
  const pitPct = base.pitPct;
  const totalPct = +(vatPct + pitPct).toFixed(2);
  return { sector, applyRelief: Boolean(applyRelief), vatPct, pitPct, totalPct };
}

function calculateHkd(amountInput, sectorInput = 'goods', dir = 'gross', applyRelief = false) {
  const amount = clampAmount(amountInput, 0);
  const rates = getHkdRates(sectorInput, applyRelief);
  const direction = dir === 'net' ? 'net' : 'gross';
  // Integer thousandths keep half-dong ties exact for all supported rates.
  const vatUnits = Math.round(rates.vatPct * 10);
  const pitUnits = Math.round(rates.pitPct * 10);
  const tax = (quote, units) => Math.round(quote * units / 1000);
  let gross = amount;
  if (direction === 'net') {
    // Together the two rounded taxes differ from their exact sum by at most 1.
    // Start at the lower bound and choose the first quote that hits the target.
    const retained = 1000 - vatUnits - pitUnits;
    gross = Math.max(0, Math.ceil((amount - 1) * 1000 / retained));
    while (gross - tax(gross, vatUnits) - tax(gross, pitUnits) < amount) gross++;
  }

  const vat = tax(gross, vatUnits);
  const pit = tax(gross, pitUnits);
  const totalTax = vat + pit;
  const net = Math.max(0, gross - totalTax);
  const annualized = gross * 12;

  return {
    ...rates,
    direction,
    gross,
    vat,
    pit,
    totalTax,
    net,
    annualized,
    below2026ThresholdMonthly: annualized <= THRESHOLD_2026_VND,
    below2026ThresholdDirect: gross <= THRESHOLD_2026_VND,
    below2025ThresholdDirect: gross <= THRESHOLD_2025_VND
  };
}

function evaluateCalculation(input) {
  const cfg = normalizeConfig(input);
  const vat = calculateVat(cfg.amount, cfg.vatRate, cfg.vatDir);
  const hkd = calculateHkd(cfg.amount, cfg.hkdSector, cfg.hkdDir, cfg.hkdRelief);
  return { config: cfg, vat, hkd };
}

if (typeof module !== 'undefined') {
  module.exports = {
    LAW_META, needsLawReview,
    VAT_RATES,
    HKD_SECTORS,
    THRESHOLD_2025_VND,
    THRESHOLD_2026_VND,
    MAX_VND,
    clampAmount,
    normalizeConfig,
    calculateVat,
    getHkdRates,
    calculateHkd,
    evaluateCalculation
  };
}
