import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const calc = createRequire(import.meta.url)('../calc.js');
const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('local day after the review deadline displays a non-blocking reminder', () => {
  const { LAW_META, needsLawReview } = calc;
  const end = Date.parse(LAW_META.reviewDue + 'T23:59:59.999+07:00');
  assert.equal(needsLawReview(new Date(end)), false);
  assert.equal(needsLawReview(new Date(end + 1)), true);
  assert.equal(LAW_META.region, 'VN');
  assert.match(page, /id="lawWarning" role="status" hidden/);
  assert.match(page, /<dialog[^>]*>[\s\S]*id="language"/);
});

test('dong stepping, inverse VAT conservation and 2026 exemption threshold', () => {
  assert.match(page, /id="amountInput".*step="1"/);
  for (const n of [1,108,100000,999999999999]) {
    const r = calc.calculateVat(n, 8, 'incl');
    assert.equal(r.preTax + r.vat, n);
  }
  assert.equal(calc.calculateVat(108, 8, 'incl').preTax, 100);
  assert.equal(calc.calculateHkd(1000000000).below2026ThresholdDirect,true);
  assert.equal(calc.calculateHkd(1000000001).below2026ThresholdDirect,false);
});

test('household quotes match target after rounding VAT and PIT separately', () => {
  for (const sector of ['goods', 'prod', 'service']) {
    for (const relief of [false, true]) {
      for (const amount of [...Array.from({length: 2001}, (_,i) => i), 1_000_000, 999_999_999_999, calc.MAX_VND]) {
        const quote = calc.calculateHkd(amount, sector, 'net', relief);
        assert.equal(quote.net, amount);
        assert.equal(quote.gross - quote.vat - quote.pit, amount);
        if (quote.gross <= calc.MAX_VND) {
          assert.equal(calc.calculateHkd(quote.gross, sector, 'gross', relief).net, amount);
        }
      }
    }
  }
});
