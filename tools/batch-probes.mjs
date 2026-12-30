// Auto-generated R230 probe adapter (100% single-repo self-contained per R236).
import { readFileSync } from 'node:fs';
import { parseStrictInputNumber, toSafeIntegerOrThrow } from './calculator-kit/runtime/numeric.mjs';
import { createCalculatorEngine } from './calculator-kit/runtime/engine.mjs';

const descriptor = JSON.parse(readFileSync(new URL('./calculator-kit/descriptor.json', import.meta.url), 'utf8'));
const oracleDoc = JSON.parse(readFileSync(new URL('./oracles/index.json', import.meta.url), 'utf8'));
const engine = createCalculatorEngine(descriptor);
const probesSpec = oracleDoc.r230Probes || {};
const defaults = Object.fromEntries(descriptor.inputs.filter(i => i.default !== undefined).map(i => [i.id, i.default]));

function evalSafeOutput(patch, outputId, evalDate) {
  const res = engine.evaluate({ ...defaults, ...patch }, evalDate ? { evaluationDate: evalDate } : {});
  if (!res.actionsAllowed) {
    return { error: res.errorField, result: null, actions: false, reason: res.reason };
  }
  const rawVal = res.snapshot.outputs[outputId];
  const converted = typeof rawVal === 'bigint' ? toSafeIntegerOrThrow(rawVal) : rawVal;
  return { error: null, result: converted, actions: true, fullOutputs: res.snapshot.outputs };
}

const probes = {};

if (probesSpec.amount) {
  const cfg = probesSpec.amount;
  probes.amountInput = () => ({
    digits: cfg.digits,
    decimal: cfg.decimal,
    signed: cfg.signed,
    empty: cfg.empty,
    zero: cfg.zero,
    grouped: cfg.grouped,
    extra: cfg.extra || [],
    parse(raw) {
      const p = parseStrictInputNumber(raw, {
        digits: cfg.digits,
        decimal: cfg.decimal,
        group: cfg.group ?? (cfg.decimal === '.' ? ',' : '.'),
        allowGrouping: cfg.allowGrouping ?? true,
        allowSpaceGrouping: cfg.allowSpaceGrouping ?? false,
        signed: cfg.signed,
        min: cfg.min !== undefined ? BigInt(cfg.min) : null,
        max: cfg.max !== undefined ? BigInt(cfg.max) : null
      });
      if (p.status === 'missing') return cfg.empty;
      if (p.status !== 'ok') return null;
      try { return toSafeIntegerOrThrow(p.value); } catch { return null; }
    }
  });
}

for (const [probeId, cfg] of Object.entries(probesSpec.fields || {})) {
  probes[probeId] = () => {
    let current = { error: null, result: null, actions: false };
    return {
      field: cfg.field,
      valid: cfg.valid,
      cases: cfg.cases,
      fill(val) {
        const patch = typeof val === 'object' && val !== null ? val : { [cfg.field]: val };
        current = evalSafeOutput(patch, cfg.outputId, cfg.evaluationDate);
      },
      read: () => ({ error: current.error, result: current.result, actions: current.actions })
    };
  };
}

for (const [probeId, cfg] of Object.entries(probesSpec.boundaries || {})) {
  probes[probeId] = () => {
    let lastResult = null;
    return {
      before: cfg.before,
      at: cfg.at,
      after: cfg.after,
      act(val) {
        const patch = typeof val === 'object' && val !== null ? val : { [cfg.field]: val };
        lastResult = evalSafeOutput(patch, cfg.outputId, patch.evaluationDate || cfg.evaluationDate).result;
      },
      read: () => lastResult
    };
  };
}

for (const [probeId, cfg] of Object.entries(probesSpec.denominators || {})) {
  probes[probeId] = () => {
    let current = { error: null, result: null, actions: false };
    return {
      field: cfg.field,
      days: cfg.days,
      normal: cfg.normal,
      lastDay: cfg.lastDay,
      fill({ days, excluded }) {
        const endDay = String(1 + days).padStart(2, '0');
        const patch = {
          [cfg.startField]: cfg.startDate || '2026-03-01',
          [cfg.endField]: `2026-03-${endDay}`,
          [cfg.field]: String(excluded)
        };
        current = evalSafeOutput(patch, cfg.outputId, cfg.evaluationDate);
      },
      read: () => ({ error: current.error, result: current.result, actions: current.actions })
    };
  };
}

for (const [probeId, cfg] of Object.entries(probesSpec.effectiveDenominators || {})) {
  probes[probeId] = () => {
    let lastInput = null;
    let current = { error: null, result: null, actions: false, reason: null };
    return {
      ...cfg.scenarios,
      unit: cfg.unit ?? 1,
      fill(inputObj) {
        lastInput = structuredClone(inputObj);
        current = evalSafeOutput(inputObj, cfg.outputId, cfg.evaluationDate);
      },
      read: () => ({
        input: lastInput,
        result: current.result,
        actions: current.actions,
        correction: current.actions ? '' : (current.reason || 'Adjust inputs so effective denominator is positive.')
      })
    };
  };
}

for (const [probeId, cfg] of Object.entries(probesSpec.inverses || {})) {
  probes[probeId] = () => ({
    min: cfg.min,
    max: cfg.max,
    unit: cfg.unit,
    extreme: cfg.extreme,
    tolerance: cfg.tolerance ?? 0,
    extra: cfg.extra || [],
    solve(target) {
      const st = evalSafeOutput({ ...cfg.basePatch, [cfg.targetField]: String(target) }, cfg.solvedOutputId, cfg.evaluationDate);
      if (!st.actions || st.result === null) return { status: 'impossible', input: null };
      return { status: 'reachable', input: st.result };
    },
    forward(inputVal) {
      const st = evalSafeOutput({ ...cfg.forwardPatch, [cfg.forwardField]: String(inputVal) }, cfg.forwardOutputId, cfg.evaluationDate);
      return st.result;
    },
    reference(target) {
      const ans = cfg.answers[String(target)];
      if (ans === undefined) throw new Error('Missing independent oracle answer for target ' + target);
      return ans === null ? { status: 'impossible', input: null } : { status: 'reachable', input: ans };
    }
  });
}

for (const [probeId, cfg] of Object.entries(probesSpec.comparisons || {})) {
  probes[probeId] = () => ({
    quotes: cfg.quotes,
    quote(val) {
      const patch = typeof val === 'object' && val !== null ? val : { [cfg.field]: val };
      const res = engine.evaluate({ ...defaults, ...patch }, cfg.evaluationDate ? { evaluationDate: cfg.evaluationDate } : {});
      const cmp = res.snapshot.outputs[cfg.outputId];
      return {
        winner: cmp.winnerIndices[0],
        amount: toSafeIntegerOrThrow(cmp.bestAmount)
      };
    }
  });
}

export default probes;
