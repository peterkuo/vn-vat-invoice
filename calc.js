'use strict';

// Vietnam VAT Invoice (8% relief / 10% standard / 5% essential) &
// Household Business (Ho kinh doanh) flat VAT + PIT calculation engine.
// Based on Resolution 204/2025/QH15, Decree 174/2025/ND-CP, Circular 40/2021/TT-BTC,
// Law on VAT 48/2024/QH15 & Law 149/2025/QH15. All amounts in VND (integer).

const VAT_RATES = [8, 10, 5];
const MAX_VND = 1_000_000_000_000;

const HKD_SECTORS = Object.freeze({
  goods: Object.freeze({ vatPct: 1.0, pitPct: 0.5 }),
  prod: Object.freeze({ vatPct: 3.0, pitPct: 1.5 }),
  service: Object.freeze({ vatPct: 5.0, pitPct: 2.0 })
});

const THRESHOLD_2025_VND = 100_000_000;
const THRESHOLD_2026_VND = 500_000_000;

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
  const rate = ratePct / 100;
  const direction = dir === 'incl' ? 'incl' : 'excl';

  let preTax = 0;
  let vat = 0;
  let total = 0;

  if (direction === 'excl') {
    preTax = amount;
    vat = Math.round(preTax * rate);
    total = preTax + vat;
  } else {
    total = amount;
    preTax = Math.round(total / (1 + rate));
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
  const vatRate = rates.vatPct / 100;
  const pitRate = rates.pitPct / 100;
  const totalRate = rates.totalPct / 100;
  const direction = dir === 'net' ? 'net' : 'gross';

  let gross = 0;
  if (direction === 'gross') {
    gross = amount;
  } else {
    gross = totalRate < 1 ? Math.round(amount / (1 - totalRate)) : amount;
  }

  const vat = Math.round(gross * vatRate);
  const pit = Math.round(gross * pitRate);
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
