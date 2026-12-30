// calculator-kit Deterministic DAG Runtime, L2/L3 Trusted Formula Registry,
// Structured 10-State Retraction Machine, and Unified OutputSnapshot Builder.
import {
  parseStrictInputNumber,
  parseBigIntDecimalString,
  formatMinorToDecimalString,
  serializeCsvWithBom
} from './numeric.mjs';
import {
  parseStrictIsoDate,
  selectRuleSetByDate,
  checkLawReviewDue
} from './calendar.mjs';
import {
  toBigIntStrict,
  p01Math,
  p02Aggregate,
  p03Logic,
  p04LookupExact,
  p04LookupRange,
  p05Tiers,
  p06ClampRound,
  p07Date,
  p08AllocateLargestRemainder,
  p09Amortize,
  p09DebtPayoffCompare,
  p10CashflowNpv,
  p10PeriodicIrr,
  p10MonthlyCashflowCalendar,
  p11SolveMonotone,
  p11SolveLinearRounded,
  p12ComparePlans
} from './primitives.mjs';
import { validateDescriptor, BUDGET_LIMITS } from './validate.mjs';

export const ENGINE_VERSION = '1.1.0';

export function createBuiltinFormulaRegistry() {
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
    id: 'finance.irr',
    version: '1.0.0',
    level: 2,
    evaluate(inputs) {
      return p10PeriodicIrr(inputs);
    }
  });

  register({
    id: 'finance.debtPayoff',
    version: '1.0.0',
    level: 2,
    evaluate(inputs) {
      return p09DebtPayoffCompare(inputs);
    }
  });

  register({
    id: 'ledger.dailyCashflow',
    version: '1.0.0',
    level: 2,
    evaluate(inputs) {
      return p10MonthlyCashflowCalendar(inputs);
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

export function parseFieldInput(spec, rawVal, format) {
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
    if (second) {
      if (slot.status !== 'ok') return slot;
      if (slot.value && typeof slot.value === 'object' && Object.hasOwn(slot.value, second)) {
        return { status: 'ok', value: slot.value[second] };
      }
      if (second !== 'status' && second !== 'value' && Object.hasOwn(slot, second)) {
        return { status: 'ok', value: slot[second] };
      }
      return { status: 'blocked', value: null, reason: `missing-node-field:${token}` };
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
    case 'tier.whole': {
      const scaleRes = node.thresholdScale !== undefined
        ? resolveToken(node.thresholdScale, env)
        : { status: 'ok', value: 1n };
      if (scaleRes.status !== 'ok') return attachSourceField(scaleRes);
      return attachSourceField(p05Tiers(node.op === 'tier.whole' ? 'whole' : 'progressive', vals[0], vals[1], {
        rateDenominator: node.rateDenominator ?? 10000n,
        thresholdScale: scaleRes.value,
        roundAt: node.roundAt || 'perTier',
        rounding
      }));
    }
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

export function createCalculatorEngine(descriptor, {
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
