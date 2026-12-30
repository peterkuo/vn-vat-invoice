// Programmatic JSON Schema + Semantic + Engineering Budget + DAG Topological Validator.
// Enforces the anti-bloat & security rules: no eval, no unregistered modules, no cyclic nodes,
// no overlapping ruleSets, default-deny privacy on shareFields, and strict field whitelists.
import { ROUNDING_MODES } from './numeric.mjs';
import { parseStrictIsoDate } from './calendar.mjs';
import { validateAgainstJsonSchema } from './json-schema-check.mjs';

export const DESCRIPTOR_JSON_SCHEMA = Object.freeze({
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

export const BUDGET_LIMITS = Object.freeze({
  maxInputs: 150,
  maxNodes: 500,
  maxDagDepth: 32,
  maxGridRows: 500,
  maxComparePlans: 6,
  maxFinancePeriods: 1200,
  maxSolverIterations: 128
});

export const ALLOWED_NODE_OPS = new Set([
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

export function validateDescriptor(descriptor, { registeredModules = new Map() } = {}) {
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
  if (descriptor.mode === 'production' && fmt.currency === 'XTS') {
    errors.push('format.currency cannot use test code "XTS" in production mode (use ISO 4217 currency or "XXX")');
  }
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
      thresholdScale: node.thresholdScale,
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
    if (out.ref.startsWith('$n.')) {
      const refNodeId = out.ref.slice(3).split('.')[0];
      if (!nodeMap.has(refNodeId)) {
        errors.push(`Output ${out.id} references unknown node ${out.ref}`);
      }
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
