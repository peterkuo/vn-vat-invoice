// calculator-kit Shared UI Controllers & Archive-Safe Persistence Layer (R&D 2 — Hardened post Codex Audit).
// Every browser persistence & download call strictly complies with offline.mjs,
// history.mjs (fixedHTML), R245 cross-tab safety, and stability-lint.mjs --strict.
import {
  formatCsvCell,
  serializeCsvWithBom
} from './numeric.mjs';
import {
  parseStrictIsoDate,
  dayIndexToIso,
  selectRuleSetByDate,
  checkLawReviewDue
} from './calendar.mjs';
import {
  parseFieldInput
} from './engine.mjs';

export const UI_RUNTIME_VERSION = '1.2.0';

// R266 Shared RTL BiDi & Sign-After-Rounding Helpers
export function isolateLtr(text, isRtl = false) {
  const s = String(text ?? '');
  return isRtl ? `\u2066${s}\u2069` : s;
}

export function formatMoneyBidi(minor, {
  symbol = '',
  digits = 2,
  forceDecimals = false,
  signed = false,
  locale = 'en-US',
  isRtl = false,
  prefix = '',
  suffix = ''
} = {}) {
  const d = Math.max(0, Math.min(3, Number(digits) || 0));
  const scale = 10 ** d;
  const m = typeof minor === 'bigint' ? Number(minor) : Math.round(Number(minor));
  const absM = Math.abs(m);
  const showDecimals = d > 0 && (forceDecimals || (absM % scale !== 0));
  const fracDigits = showDecimals ? d : 0;
  const roundedMag = showDecimals ? absM : Math.round(absM / scale);
  const numVal = showDecimals ? roundedMag / scale : roundedMag;
  const body = numVal.toLocaleString(locale, {
    minimumFractionDigits: fracDigits,
    maximumFractionDigits: fracDigits
  });
  let sign = '';
  if (roundedMag > 0) {
    if (m < 0) sign = '−';
    else if (signed && m > 0) sign = '+';
  }
  const core = `${prefix}${sign}${symbol}${body}${suffix}`;
  return isolateLtr(core, isRtl);
}

export function retractDerivedOutputs(ids = [], {
  placeholder = '—',
  doc = typeof document !== 'undefined' ? document : null
} = {}) {
  if (!doc) return 0;
  let count = 0;
  const seen = new Set();
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const node = typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    if (node) {
      node.textContent = placeholder;
      count += 1;
    }
  }
  if (typeof doc.querySelectorAll === 'function') {
    for (const node of doc.querySelectorAll('[data-derived-output]')) {
      if (node.id && seen.has(node.id)) continue;
      node.textContent = placeholder;
      count += 1;
    }
  }
  return count;
}

function serializePlainOrThrow(obj) {
  if (obj === undefined || typeof obj === 'function' || typeof obj === 'symbol' || typeof obj === 'bigint') {
    throw new TypeError('History/storage state must be JSON-serializable plain data (serialize BigInt as string)');
  }
  return JSON.stringify(obj, (_k, val) => {
    if (typeof val === 'bigint') {
      throw new TypeError('BigInt cannot be stored directly in plain UI state; convert to decimal string first');
    }
    return val;
  });
}

function parseSerializedInternal(serialized) {
  try {
    return JSON.parse(serialized);
  } catch {
    return null;
  }
}

function clonePlain(obj) {
  return parseSerializedInternal(serializePlainOrThrow(obj));
}

function canonicalStableJson(val) {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return '[' + val.map(canonicalStableJson).join(',') + ']';
  const keys = Object.keys(val).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalStableJson(val[k])).join(',') + '}';
}

function stripInternalStorageMeta(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === '_rev' || k === '_v1MirrorDigest' || k === '_v1MirrorState') continue;
    clean[k] = v;
  }
  return clean;
}

// 1. 50-Step Undo / Redo History Stack (P2-03: retains full `limit` undo operations = limit + 1 snapshots, supports mergeKey coalescing)
export function createHistoryStack({ limit = 50, initial = null } = {}) {
  const maxUndoSteps = Math.max(1, Math.min(200, Number(limit) || 50));
  const maxEntries = maxUndoSteps + 1;
  const entries = [];
  let cursor = -1;

  if (initial !== null && initial !== undefined) {
    const serialized = serializePlainOrThrow(initial);
    entries.push({ state: parseSerializedInternal(serialized), serialized, label: 'init', mergeKey: null });
    cursor = 0;
  }

  return {
    push(nextState, label = 'edit', { mergeKey = null } = {}) {
      const serialized = serializePlainOrThrow(nextState);
      if (cursor >= 0 && entries[cursor]?.serialized === serialized) {
        return false;
      }
      if (cursor < entries.length - 1) {
        entries.splice(cursor + 1);
      }
      if (mergeKey && cursor > 0 && entries[cursor]?.mergeKey === mergeKey) {
        entries[cursor] = { state: parseSerializedInternal(serialized), serialized, label, mergeKey };
        return true;
      }
      entries.push({ state: parseSerializedInternal(serialized), serialized, label, mergeKey });
      while (entries.length > maxEntries) {
        entries.shift();
      }
      cursor = entries.length - 1;
      return true;
    },
    replaceCurrent(nextState, label = 'sync') {
      const serialized = serializePlainOrThrow(nextState);
      if (cursor < 0) {
        entries.push({ state: parseSerializedInternal(serialized), serialized, label, mergeKey: null });
        cursor = 0;
        return;
      }
      entries[cursor] = { state: parseSerializedInternal(serialized), serialized, label, mergeKey: null };
    },
    canUndo() {
      return cursor > 0;
    },
    canRedo() {
      return cursor >= 0 && cursor < entries.length - 1;
    },
    undoStepsAvailable() {
      return Math.max(0, cursor);
    },
    undo() {
      if (cursor <= 0) return null;
      cursor -= 1;
      return clonePlain(entries[cursor].state);
    },
    redo() {
      if (cursor < 0 || cursor >= entries.length - 1) return null;
      cursor += 1;
      return clonePlain(entries[cursor].state);
    },
    current() {
      return cursor >= 0 ? clonePlain(entries[cursor].state) : null;
    },
    size() {
      return entries.length;
    },
    clear(seedState = null) {
      entries.length = 0;
      cursor = -1;
      if (seedState !== null && seedState !== undefined) {
        this.push(seedState, 'reset');
      }
    }
  };
}

// 2. Non-Destructive, Cross-Tab CAS & Rollback-Safe Browser Storage Controller (P0-01 + P1-01 + P1-02)
export function createBrowserStorageAdapter() {
  return {
    get(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, val) {
      try {
        localStorage.setItem(key, val);
        return localStorage.getItem(key) === val;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        localStorage.removeItem(key);
        return localStorage.getItem(key) === null;
      } catch {
        return false;
      }
    }
  };
}

export function createRevisionSafeStorage({
  appId,
  legacyKey = `${appId}.state.v1`,
  v2Key = `${appId}.state.v2`,
  lockKey = `${v2Key}.lock`,
  mirrorReceiptKey = `${v2Key}.mirror`,
  targetSchemaVersion = 2,
  defaultState,
  validateV2,
  transformV1ToV2,
  projectV2ToV1 = null,
  adapter = createBrowserStorageAdapter()
}) {
  const instanceId = `ck-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  let leaseSeq = 0;
  let lastStatus = 'uninitialized';
  let blockedWrite = false;
  let preserveUntouchableV1 = false;
  let expectedRawV2 = null;
  let currentRev = 0;
  let asyncQueue = Promise.resolve();

  function computeV1Digest(v1Obj) {
    return canonicalStableJson(v1Obj);
  }

  function writeVerified(key, serialized) {
    const ok = adapter.set(key, serialized);
    if (!ok) return false;
    return adapter.get(key) === serialized;
  }

  function readMirrorReceipt() {
    const raw = adapter.get(mirrorReceiptKey);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Number.isInteger(parsed.rev) && typeof parsed.v1Digest === 'string') {
        return parsed;
      }
    } catch {
      // Ignore malformed mirror receipt
    }
    return null;
  }

  // P0-01A + P1-A: Strict mutual exclusion without silent TTL lock-stealing!
  // When executing inside an OS/browser-enforced exclusive Web Lock (`webLockProvenExclusive === true`),
  // any foreign `${v2Key}.lock` in storage is proven to be a dead orphan from a crashed tab and is safely cleared.
  function withStorageLease(criticalFn, { allowForceBreakForeignLock = false } = {}) {
    const existingLockRaw = adapter.get(lockKey);
    if (existingLockRaw !== null && !allowForceBreakForeignLock) {
      let existingLock = null;
      try {
        existingLock = JSON.parse(existingLockRaw);
      } catch {
        existingLock = null;
      }
      if (!existingLock || typeof existingLock !== 'object' || existingLock.holder !== instanceId) {
        lastStatus = 'concurrent-write-locked';
        return {
          leaseAcquired: false,
          result: { saved: false, conflict: true, reason: 'concurrent-write-locked', externalState: null }
        };
      }
    }

    const leasePayload = JSON.stringify({
      holder: instanceId,
      seq: ++leaseSeq,
      acquiredAt: Date.now()
    });
    if (!writeVerified(lockKey, leasePayload)) {
      return {
        leaseAcquired: false,
        result: { saved: false, conflict: false, reason: 'storage-unavailable', externalState: null }
      };
    }

    try {
      const verifyStillHeld = () => adapter.get(lockKey) === leasePayload;
      if (!verifyStillHeld()) {
        lastStatus = 'concurrent-write-locked';
        return {
          leaseAcquired: false,
          result: { saved: false, conflict: true, reason: 'concurrent-write-locked', externalState: null }
        };
      }
      return {
        leaseAcquired: true,
        result: criticalFn(verifyStillHeld)
      };
    } finally {
      try {
        if (adapter.get(lockKey) === leasePayload) {
          adapter.remove(lockKey);
        }
      } catch {
        // Ignore lock cleanup errors in restricted environments
      }
    }
  }

  function hasNativeWebLocks() {
    return Boolean(typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function');
  }

  function runInExclusiveLockAsync(fn) {
    const task = () => {
      if (hasNativeWebLocks()) {
        return navigator.locks.request(`calculator-kit:${v2Key}`, { mode: 'exclusive' }, () => fn(true));
      }
      return Promise.resolve().then(() => fn(false));
    };
    const next = asyncQueue.then(task, task);
    asyncQueue = next.catch(() => {});
    return next;
  }

  function buildMirrorPayload(cleanV2) {
    if (preserveUntouchableV1 || typeof projectV2ToV1 !== 'function') {
      return { mirrored: false, digest: null, v1Json: null };
    }
    try {
      const projected = projectV2ToV1(cleanV2);
      if (projected && projected.lossless && projected.v1State && typeof projected.v1State === 'object') {
        const v1Obj = { ...clonePlain(projected.v1State), schemaVersion: 1 };
        return {
          mirrored: true,
          digest: computeV1Digest(v1Obj),
          v1Json: JSON.stringify(v1Obj)
        };
      }
    } catch {
      // Fall through without mirroring
    }
    return { mirrored: false, digest: null, v1Json: null };
  }

  function inspectExternalV2BeforeSave() {
    const liveRawV2 = adapter.get(v2Key);
    if (liveRawV2 === expectedRawV2) {
      return { ok: true };
    }
    if (liveRawV2 === null && expectedRawV2 !== null) {
      // P0-01 / R245: Another tab explicitly cleared/deleted v2 after we loaded! Never resurrect deleted data!
      lastStatus = 'external-tab-cleared';
      return {
        ok: false,
        conflict: true,
        reason: 'external-tab-cleared',
        externalState: null
      };
    }
    if (liveRawV2 === null) {
      return { ok: true };
    }
    let liveParsed = null;
    try {
      liveParsed = JSON.parse(liveRawV2);
    } catch {
      lastStatus = 'corrupt-v2-preserved';
      blockedWrite = true;
      return { ok: false, conflict: true, reason: lastStatus };
    }
    if (!liveParsed || typeof liveParsed !== 'object') {
      lastStatus = 'corrupt-v2-preserved';
      blockedWrite = true;
      return { ok: false, conflict: true, reason: lastStatus };
    }
    if (typeof liveParsed.schemaVersion === 'number' && liveParsed.schemaVersion > targetSchemaVersion) {
      lastStatus = 'unsupported-future-schema-preserved';
      blockedWrite = true;
      return { ok: false, conflict: true, reason: lastStatus };
    }
    const cleanLive = stripInternalStorageMeta(liveParsed);
    if (!validateV2(cleanLive)) {
      lastStatus = 'invalid-v2-preserved';
      blockedWrite = true;
      return { ok: false, conflict: true, reason: lastStatus };
    }
    // P0-01: Another tab updated v2 after this tab loaded/saved! Refuse stale clobber!
    lastStatus = 'external-tab-conflict';
    return {
      ok: false,
      conflict: true,
      reason: 'external-tab-conflict',
      externalState: cleanLive
    };
  }

  function load() {
    preserveUntouchableV1 = false;
    const rawV2 = adapter.get(v2Key);
    const rawV1 = adapter.get(legacyKey);

    if (rawV2 !== null) {
      let parsedV2 = null;
      let parseOk = false;
      try {
        parsedV2 = JSON.parse(rawV2);
        parseOk = Boolean(parsedV2 && typeof parsedV2 === 'object' && !Array.isArray(parsedV2));
      } catch {
        parseOk = false;
      }
      if (!parseOk) {
        lastStatus = 'corrupt-v2-preserved';
        blockedWrite = true;
        expectedRawV2 = rawV2;
        return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: true };
      }
      if (typeof parsedV2.schemaVersion === 'number' && parsedV2.schemaVersion > targetSchemaVersion) {
        lastStatus = 'unsupported-future-schema-preserved';
        blockedWrite = true;
        expectedRawV2 = rawV2;
        return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: true };
      }
      const cleanV2 = stripInternalStorageMeta(parsedV2);
      if (!validateV2(cleanV2)) {
        lastStatus = 'invalid-v2-preserved';
        blockedWrite = true;
        expectedRawV2 = rawV2;
        return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: true };
      }

      // P1-02 Extension: Determine confirmed v1 baseline digest ONLY from either:
      // (a) `_v1MirrorState === 'synchronized'` on v2, OR
      // (b) a verified `mirrorReceiptKey` matching `parsedV2._rev` (recoverable evidence when Phase-2 v2 stamp failed after v1 succeeded!).
      let confirmedV1Digest = null;
      if (parsedV2._v1MirrorState === 'synchronized' && typeof parsedV2._v1MirrorDigest === 'string') {
        confirmedV1Digest = parsedV2._v1MirrorDigest;
      } else if (parsedV2._v1MirrorState === 'pending' && Number.isInteger(parsedV2._rev)) {
        const receipt = readMirrorReceipt();
        if (receipt && receipt.rev === parsedV2._rev) {
          confirmedV1Digest = receipt.v1Digest;
        }
      }

      if (rawV1 !== null && typeof confirmedV1Digest === 'string') {
        let parsedV1 = null;
        try {
          parsedV1 = JSON.parse(rawV1);
        } catch {
          parsedV1 = null;
          preserveUntouchableV1 = true;
        }
        if (parsedV1 && typeof parsedV1 === 'object' && !Array.isArray(parsedV1)) {
          const liveV1Digest = computeV1Digest({ ...parsedV1, schemaVersion: 1 });
          if (liveV1Digest !== confirmedV1Digest) {
            let reMigrated = null;
            try {
              reMigrated = stripInternalStorageMeta(transformV1ToV2(clonePlain(parsedV1)));
            } catch {
              reMigrated = null;
            }
            if (reMigrated && validateV2(reMigrated)) {
              const leased = withStorageLease(verifyStillHeld => {
                if (adapter.get(v2Key) !== rawV2 || !verifyStillHeld()) return null;
                const nextRev = (Number.isInteger(parsedV2._rev) ? parsedV2._rev : 0) + 1;
                const persistedObj = {
                  ...reMigrated,
                  schemaVersion: targetSchemaVersion,
                  _rev: nextRev,
                  _v1MirrorState: 'synchronized',
                  _v1MirrorDigest: liveV1Digest
                };
                const serialized = JSON.stringify(persistedObj);
                if (verifyStillHeld() && writeVerified(v2Key, serialized)) {
                  writeVerified(mirrorReceiptKey, JSON.stringify({ rev: nextRev, v1Digest: liveV1Digest }));
                  currentRev = nextRev;
                  expectedRawV2 = serialized;
                  blockedWrite = false;
                  lastStatus = 'reupgraded-modified-v1';
                  return { status: lastStatus, state: reMigrated, needsRecovery: false };
                }
                return null;
              });
              if (leased.leaseAcquired && leased.result) {
                return leased.result;
              }
            }
          }
        }
      }

      currentRev = Number.isInteger(parsedV2._rev) ? parsedV2._rev : 1;
      expectedRawV2 = rawV2;
      lastStatus = 'loaded-v2';
      blockedWrite = false;
      return {
        status: lastStatus,
        state: cleanV2,
        needsRecovery: false,
        mirrorState: parsedV2._v1MirrorState || 'unknown'
      };
    }

    if (rawV1 !== null) {
      let parsedV1 = null;
      let parseV1Ok = false;
      try {
        parsedV1 = JSON.parse(rawV1);
        parseV1Ok = Boolean(parsedV1 && typeof parsedV1 === 'object' && !Array.isArray(parsedV1));
      } catch {
        parseV1Ok = false;
      }
      if (!parseV1Ok) {
        lastStatus = 'corrupt-v1-preserved';
        preserveUntouchableV1 = true;
        blockedWrite = false;
        expectedRawV2 = null;
        return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: false };
      }
      let migrated = null;
      try {
        migrated = stripInternalStorageMeta(transformV1ToV2(clonePlain(parsedV1)));
      } catch {
        migrated = null;
      }
      if (migrated && validateV2(migrated)) {
        const leased = withStorageLease(verifyStillHeld => {
          if (adapter.get(v2Key) !== null || !verifyStillHeld()) {
            return null;
          }
          const nextRev = 1;
          const persistedObj = {
            ...migrated,
            schemaVersion: targetSchemaVersion,
            _rev: nextRev,
            _v1MirrorState: 'synchronized',
            _v1MirrorDigest: computeV1Digest({ ...parsedV1, schemaVersion: 1 })
          };
          const serialized = JSON.stringify(persistedObj);
          if (verifyStillHeld() && writeVerified(v2Key, serialized)) {
            currentRev = nextRev;
            expectedRawV2 = serialized;
            lastStatus = 'migrated-v1-to-v2';
            blockedWrite = false;
            return { status: lastStatus, state: migrated, needsRecovery: false };
          }
          return false;
        });
        if (leased.leaseAcquired && leased.result) {
          return leased.result;
        }
        lastStatus = 'migration-write-failed';
        blockedWrite = false;
        expectedRawV2 = null;
        return { status: lastStatus, state: migrated, needsRecovery: false };
      }
      lastStatus = 'unmigratable-v1-preserved';
      preserveUntouchableV1 = true;
      blockedWrite = false;
      expectedRawV2 = null;
      return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: false };
    }

    lastStatus = 'fresh-default';
    blockedWrite = false;
    expectedRawV2 = null;
    currentRev = 0;
    return { status: lastStatus, state: clonePlain(defaultState), needsRecovery: false };
  }

  function save(v2State, { webLockProvenExclusive = false } = {}) {
    if (blockedWrite) {
      return { saved: false, conflict: true, reason: lastStatus };
    }
    const cleanPayload = { ...stripInternalStorageMeta(clonePlain(v2State)), schemaVersion: targetSchemaVersion };
    if (!validateV2(cleanPayload)) {
      return { saved: false, conflict: false, reason: 'validation-failed' };
    }

    const leased = withStorageLease(verifyStillHeld => {
      // Re-read and verify storage revision/version INSIDE the exclusive lease!
      const casCheck = inspectExternalV2BeforeSave();
      if (!casCheck.ok) {
        return {
          saved: false,
          conflict: Boolean(casCheck.conflict),
          reason: casCheck.reason,
          externalState: casCheck.externalState || null
        };
      }
      if (!verifyStillHeld()) {
        lastStatus = 'concurrent-write-locked';
        return { saved: false, conflict: true, reason: 'concurrent-write-locked', externalState: null };
      }

      const mirror = buildMirrorPayload(cleanPayload);
      const nextRev = currentRev + 1;

      // Phase 1 (P1-02 Extension): Persist v2 with `_v1MirrorState: 'pending'` (no premature `_v1MirrorDigest`!)
      const phase1Obj = {
        ...cleanPayload,
        _rev: nextRev,
        _v1MirrorState: mirror.mirrored ? 'pending' : 'not-applicable',
        _v1MirrorDigest: null
      };
      const phase1Serialized = JSON.stringify(phase1Obj);
      if (!verifyStillHeld() || !writeVerified(v2Key, phase1Serialized)) {
        return { saved: false, conflict: false, reason: 'storage-unavailable' };
      }
      // Post-write lease verification: if lock was force-broken mid-write, never falsely report saved: true!
      if (!verifyStillHeld()) {
        lastStatus = 'concurrent-write-locked';
        return { saved: false, conflict: true, reason: 'lease-broken-during-write', externalState: null };
      }

      currentRev = nextRev;
      expectedRawV2 = phase1Serialized;

      if (!mirror.mirrored || !mirror.v1Json) {
        return { saved: true, conflict: false, mirrorSaved: true, mirrorState: 'not-applicable', reason: null };
      }

      // Phase 2 (P1-02 Extension): Write & read-back verify v1 mirror, record recoverable receipt,
      // and ONLY report `synchronized` if final v2 Phase-2 commit ALSO writes and reads back cleanly!
      const mirrorOk = verifyStillHeld() && writeVerified(legacyKey, mirror.v1Json);
      if (!mirrorOk) {
        const failedObj = {
          ...cleanPayload,
          _rev: nextRev,
          _v1MirrorState: 'failed',
          _v1MirrorDigest: null
        };
        const failedSerialized = JSON.stringify(failedObj);
        if (verifyStillHeld() && writeVerified(v2Key, failedSerialized)) {
          expectedRawV2 = failedSerialized;
        }
        return {
          saved: true,
          conflict: false,
          mirrorSaved: false,
          mirrorState: 'failed',
          reason: 'v1-mirror-write-failed'
        };
      }

      // Persist recoverable sync evidence before stamping final v2 synchronized state
      const receiptSaved = verifyStillHeld() && writeVerified(
        mirrorReceiptKey,
        JSON.stringify({ rev: nextRev, v1Digest: mirror.digest })
      );

      const phase2Obj = {
        ...cleanPayload,
        _rev: nextRev,
        _v1MirrorState: 'synchronized',
        _v1MirrorDigest: mirror.digest
      };
      const phase2Serialized = JSON.stringify(phase2Obj);
      const phase2Committed = verifyStillHeld() && writeVerified(v2Key, phase2Serialized);
      if (!phase2Committed) {
        return {
          saved: true,
          conflict: false,
          mirrorSaved: false,
          mirrorState: 'commit-incomplete',
          receiptSaved,
          reason: 'v2-mirror-commit-failed'
        };
      }

      expectedRawV2 = phase2Serialized;
      return {
        saved: true,
        conflict: false,
        mirrorSaved: true,
        mirrorState: 'synchronized',
        reason: null
      };
    }, { allowForceBreakForeignLock: webLockProvenExclusive });

    return leased.result;
  }

  let pendingSaveState = null;
  let pendingSavePromise = null;

  function saveAsync(v2State) {
    // Coalesce rapid consecutive UI edits so Web Locks always persists the LATEST state (never an obsolete intermediate click on fast reload!)
    pendingSaveState = clonePlain(v2State);
    if (pendingSavePromise) {
      return pendingSavePromise;
    }
    pendingSavePromise = runInExclusiveLockAsync(webLockProvenExclusive => {
      let lastRes = { saved: false, conflict: false, reason: 'no-op' };
      while (pendingSaveState !== null) {
        const targetState = pendingSaveState;
        pendingSaveState = null;
        lastRes = save(targetState, { webLockProvenExclusive });
      }
      pendingSavePromise = null;
      return lastRes;
    }).catch(err => {
      pendingSaveState = null;
      pendingSavePromise = null;
      throw err;
    });
    return pendingSavePromise;
  }

  function reloadFromExternal() {
    return load();
  }

  function inspectLockRaw() {
    return adapter.get(lockKey);
  }

  // P1-A: Two-step guarded orphan lock recovery for environments without Web Locks:
  // Normal UI recovery ONLY reloads latest data (never deleting an active foreign lock!).
  // Clearing an orphan lock requires explicit `{ inspectedLockRaw, confirmedOtherTabsClosed: true }`
  // matching the exact inspected lock snapshot (identical to lock.mjs recover --confirmed-stopped),
  // AND preserves 100% of existing user data without resetting to defaults!
  function unlockOrphanLockAndReload({
    inspectedLockRaw = undefined,
    confirmedOtherTabsClosed = false
  } = {}) {
    if (!confirmedOtherTabsClosed || typeof inspectedLockRaw !== 'string' || !inspectedLockRaw) {
      return {
        unlocked: false,
        reason: 'confirmation-and-inspected-lock-required',
        ...load()
      };
    }
    const currentLockRaw = adapter.get(lockKey);
    if (currentLockRaw === null) {
      return {
        unlocked: true,
        reason: null,
        ...load()
      };
    }
    if (currentLockRaw !== inspectedLockRaw) {
      // Lock changed since inspection => a live tab is actively writing! Refuse to break live lock!
      lastStatus = 'concurrent-write-locked';
      return {
        unlocked: false,
        reason: 'active-lock-changed-since-inspection',
        ...load()
      };
    }
    const removed = adapter.remove(lockKey);
    const loaded = load();
    return {
      unlocked: removed,
      reason: removed ? null : 'storage-unavailable',
      ...loaded
    };
  }

  function unlockOrphanLockAsync(options = {}) {
    return runInExclusiveLockAsync(webLockProvenExclusive => {
      if (webLockProvenExclusive) {
        // Under native Web Locks exclusivity, no live tab holds the lock; safe to clear residual lockKey
        const cur = adapter.get(lockKey);
        if (cur === null) return { unlocked: true, reason: null, ...load() };
        const removed = adapter.remove(lockKey);
        return { unlocked: removed, reason: removed ? null : 'storage-unavailable', ...load() };
      }
      return unlockOrphanLockAndReload(options);
    });
  }

  function recoverToDefaults({ allowOverwriteFutureSchema = false, forceClearStaleLock = false } = {}) {
    const leased = withStorageLease(verifyStillHeld => {
      const liveRaw = adapter.get(v2Key);
      if (liveRaw !== null && !allowOverwriteFutureSchema) {
        try {
          const parsed = JSON.parse(liveRaw);
          if (parsed && typeof parsed.schemaVersion === 'number' && parsed.schemaVersion > targetSchemaVersion) {
            lastStatus = 'unsupported-future-schema-preserved';
            blockedWrite = true;
            expectedRawV2 = liveRaw;
            return { recovered: false, conflict: true, reason: lastStatus, state: clonePlain(defaultState), externalState: null };
          }
        } catch {
          // Corrupt JSON may still be checked against expectedRawV2 below
        }
      }

      // P0-01B + P1-B: Whenever `liveRaw !== expectedRawV2`, EVERY branch MUST return early without overwriting!
      // Valid external data is adopted; any other changed snapshot (including parseable-but-invalid JSON, corrupt JSON, or cleared) is 100% preserved!
      if (liveRaw !== expectedRawV2) {
        if (liveRaw === null) {
          lastStatus = 'external-tab-cleared';
          expectedRawV2 = null;
          return { recovered: false, conflict: true, reason: 'external-tab-cleared', state: clonePlain(defaultState), externalState: null };
        }
        let parsedLive = null;
        let parseLiveOk = false;
        try {
          parsedLive = JSON.parse(liveRaw);
          parseLiveOk = Boolean(parsedLive && typeof parsedLive === 'object' && !Array.isArray(parsedLive));
        } catch {
          parseLiveOk = false;
        }
        if (parseLiveOk) {
          if (typeof parsedLive.schemaVersion === 'number' && parsedLive.schemaVersion > targetSchemaVersion) {
            expectedRawV2 = liveRaw;
            blockedWrite = true;
            lastStatus = 'unsupported-future-schema-preserved';
            return { recovered: false, conflict: true, reason: lastStatus, state: clonePlain(defaultState), externalState: null };
          }
          const cleanLive = stripInternalStorageMeta(parsedLive);
          if (validateV2(cleanLive)) {
            expectedRawV2 = liveRaw;
            currentRev = Number.isInteger(parsedLive._rev) ? parsedLive._rev : 1;
            blockedWrite = false;
            lastStatus = 'external-tab-recovered';
            return {
              recovered: false,
              conflict: true,
              reason: 'external-tab-recovered',
              state: cleanLive,
              externalState: cleanLive
            };
          }
        }
        // Unconditional preservation for ANY changed snapshot that is invalid or unparseable (P1-B)!
        expectedRawV2 = liveRaw;
        blockedWrite = true;
        lastStatus = 'external-snapshot-changed';
        return {
          recovered: false,
          conflict: true,
          reason: 'external-snapshot-changed',
          state: clonePlain(defaultState),
          externalState: null
        };
      }

      const cleanFresh = { ...stripInternalStorageMeta(clonePlain(defaultState)), schemaVersion: targetSchemaVersion };
      const mirror = buildMirrorPayload(cleanFresh);
      const nextRev = currentRev + 1;
      const phase1Obj = {
        ...cleanFresh,
        _rev: nextRev,
        _v1MirrorState: mirror.mirrored ? 'pending' : 'not-applicable',
        _v1MirrorDigest: null
      };
      const phase1Serialized = JSON.stringify(phase1Obj);
      if (!verifyStillHeld() || !writeVerified(v2Key, phase1Serialized)) {
        return { recovered: false, conflict: false, reason: 'storage-unavailable', state: cleanFresh, externalState: null };
      }
      expectedRawV2 = phase1Serialized;
      currentRev = nextRev;
      blockedWrite = false;

      if (!mirror.mirrored || !mirror.v1Json) {
        lastStatus = 'recovered-default';
        return { recovered: true, conflict: false, mirrorSaved: true, mirrorState: 'not-applicable', reason: null, state: cleanFresh };
      }

      const mOk = verifyStillHeld() && writeVerified(legacyKey, mirror.v1Json);
      if (!mOk) {
        const failedObj = { ...cleanFresh, _rev: nextRev, _v1MirrorState: 'failed', _v1MirrorDigest: null };
        const failedSer = JSON.stringify(failedObj);
        if (verifyStillHeld() && writeVerified(v2Key, failedSer)) expectedRawV2 = failedSer;
        lastStatus = 'recovered-default';
        return { recovered: true, conflict: false, mirrorSaved: false, mirrorState: 'failed', reason: 'v1-mirror-write-failed', state: cleanFresh };
      }

      const receiptSaved = verifyStillHeld() && writeVerified(
        mirrorReceiptKey,
        JSON.stringify({ rev: nextRev, v1Digest: mirror.digest })
      );
      const phase2Obj = {
        ...cleanFresh,
        _rev: nextRev,
        _v1MirrorState: 'synchronized',
        _v1MirrorDigest: mirror.digest
      };
      const phase2Serialized = JSON.stringify(phase2Obj);
      const phase2Ok = verifyStillHeld() && writeVerified(v2Key, phase2Serialized);
      if (!phase2Ok) {
        lastStatus = 'recovered-default';
        return {
          recovered: true,
          conflict: false,
          mirrorSaved: false,
          mirrorState: 'commit-incomplete',
          receiptSaved,
          reason: 'v2-mirror-commit-failed',
          state: cleanFresh
        };
      }
      expectedRawV2 = phase2Serialized;
      lastStatus = 'recovered-default';
      return { recovered: true, conflict: false, mirrorSaved: true, mirrorState: 'synchronized', reason: null, state: cleanFresh };
    }, { allowForceBreakForeignLock: forceClearStaleLock });

    if (!leased.leaseAcquired) {
      return { recovered: false, conflict: true, reason: leased.result.reason, state: clonePlain(defaultState), externalState: null };
    }
    return leased.result;
  }

  function recoverToDefaultsAsync(options = {}) {
    return runInExclusiveLockAsync(webLockProvenExclusive =>
      recoverToDefaults({
        ...options,
        forceClearStaleLock: Boolean(options.forceClearStaleLock || webLockProvenExclusive)
      })
    );
  }

  return {
    load,
    save,
    saveAsync,
    reloadFromExternal,
    inspectLockRaw,
    hasWebLocks: hasNativeWebLocks,
    unlockOrphanLockAndReload,
    unlockOrphanLockAsync,
    recoverToDefaults,
    recoverToDefaultsAsync,
    getConcurrencyMode: () => (hasNativeWebLocks() ? 'web-locks+lease-cas' : 'lease-cas'),
    getStatus: () => lastStatus,
    isWriteBlocked: () => blockedWrite
  };
}

// 3. Collision-Proof Spreadsheet EditableGrid Model Sharing Engine's Exact Field Parser (P1-03 + P2-01)
export function createEditableGridModel({
  gridSpec,
  format = { moneyDigits: 0, decimal: '.', group: ',' },
  initialRows = []
}) {
  const maxRows = gridSpec.maxRows ?? 200;
  const minRows = gridSpec.minRows ?? 0;
  const columns = gridSpec.columns || [];
  const reservedIds = new Set();
  let rowSeq = 1;

  function registerAndValidateRows(inputRows) {
    if (!Array.isArray(inputRows)) {
      throw new TypeError('EditableGrid rows must be an array');
    }
    const seen = new Set();
    const normalizedRows = inputRows.map(r => {
      if (!r || typeof r !== 'object') {
        throw new TypeError('Each EditableGrid row must be an object');
      }
      const rawId = r.id !== undefined && r.id !== null ? String(r.id).trim() : '';
      const id = rawId || allocateFreshId(seen, true);
      if (seen.has(id)) {
        throw new Error(`Duplicate EditableGrid row id detected: "${id}"`);
      }
      seen.add(id);
      reservedIds.add(id);
      const m = /^r(\d+)$/.exec(id);
      if (m) {
        const n = Number(m[1]);
        if (Number.isSafeInteger(n) && n >= rowSeq) rowSeq = n + 1;
      }
      return {
        id,
        ...Object.fromEntries(columns.map(c => [c.id, r[c.id] !== undefined ? String(r[c.id]) : String(c.default ?? '')]))
      };
    });
    return normalizedRows;
  }

  function allocateFreshId(activeIdSet, commitReservation = false, tempCounterObj = null) {
    let seq = tempCounterObj ? tempCounterObj.seq : rowSeq;
    let candidate = `r${seq}`;
    while (reservedIds.has(candidate) || activeIdSet.has(candidate)) {
      seq += 1;
      candidate = `r${seq}`;
    }
    seq += 1;
    if (tempCounterObj) {
      tempCounterObj.seq = seq;
    }
    if (commitReservation) {
      rowSeq = seq;
      reservedIds.add(candidate);
    }
    return candidate;
  }

  let rows = registerAndValidateRows(initialRows);
  let focusRow = 0;
  let focusCol = 0;
  let editing = false;

  // P2-01: Share the exact same `parseFieldInput` parser as the DAG calculation engine!
  function validateCellValue(colSpec, rawText) {
    const raw = rawText === undefined || rawText === null ? '' : String(rawText);
    const parsed = parseFieldInput(colSpec, raw, format);
    if (parsed.status !== 'ok') {
      return {
        ok: false,
        normalized: raw.trim(),
        reason: parsed.reason || parsed.status
      };
    }
    return {
      ok: true,
      normalized: raw.trim() === '' && colSpec.emptyValue !== undefined ? String(colSpec.emptyValue) : raw.trim(),
      reason: null
    };
  }

  function clampFocus() {
    if (rows.length === 0 || columns.length === 0) {
      focusRow = 0;
      focusCol = 0;
      return;
    }
    focusRow = Math.max(0, Math.min(rows.length - 1, focusRow));
    focusCol = Math.max(0, Math.min(columns.length - 1, focusCol));
  }

  return {
    getRows: () => clonePlain(rows),
    setRows(nextRows) {
      rows = registerAndValidateRows(nextRows);
      clampFocus();
    },
    getFocus: () => ({ row: focusRow, col: focusCol, editing }),
    handleKey(key, { shiftKey = false } = {}) {
      if (rows.length === 0 || columns.length === 0) return { handled: false, exitGrid: false, focus: this.getFocus() };
      if (key === 'F2') {
        editing = true;
        return { handled: true, exitGrid: false, focus: this.getFocus() };
      }
      if (key === 'Escape') {
        if (editing) {
          editing = false;
          return { handled: true, exitGrid: false, focus: this.getFocus() };
        }
        return { handled: false, exitGrid: false, focus: this.getFocus() };
      }
      if (key === 'Tab') {
        editing = false;
        const flat = focusRow * columns.length + focusCol + (shiftKey ? -1 : 1);
        const total = rows.length * columns.length;
        // P2-01: Allow Tab / Shift+Tab at grid boundaries to exit the grid naturally instead of trapping focus!
        if (flat < 0 || flat >= total) {
          return { handled: false, exitGrid: true, focus: this.getFocus() };
        }
        focusRow = Math.floor(flat / columns.length);
        focusCol = flat % columns.length;
        return { handled: true, exitGrid: false, focus: this.getFocus() };
      }
      if (key === 'Enter') {
        editing = !editing && rows.length === 1 ? true : false;
        focusRow = Math.min(rows.length - 1, focusRow + (shiftKey ? -1 : 1));
        focusRow = Math.max(0, focusRow);
        return { handled: true, exitGrid: false, focus: this.getFocus() };
      }
      if (!editing) {
        if (key === 'ArrowUp') { focusRow = Math.max(0, focusRow - 1); return { handled: true, exitGrid: false, focus: this.getFocus() }; }
        if (key === 'ArrowDown') { focusRow = Math.min(rows.length - 1, focusRow + 1); return { handled: true, exitGrid: false, focus: this.getFocus() }; }
        if (key === 'ArrowLeft') { focusCol = Math.max(0, focusCol - 1); return { handled: true, exitGrid: false, focus: this.getFocus() }; }
        if (key === 'ArrowRight') { focusCol = Math.min(columns.length - 1, focusCol + 1); return { handled: true, exitGrid: false, focus: this.getFocus() }; }
      }
      return { handled: false, exitGrid: false, focus: this.getFocus() };
    },
    addRow(presetValues = {}) {
      if (rows.length >= maxRows) return { ok: false, reason: 'max-rows-reached' };
      const activeIds = new Set(rows.map(r => r.id));
      const id = allocateFreshId(activeIds, true);
      const nextRow = {
        id,
        ...Object.fromEntries(columns.map(c => [c.id, presetValues[c.id] !== undefined ? String(presetValues[c.id]) : String(c.default ?? '')]))
      };
      rows = [...rows, nextRow];
      focusRow = rows.length - 1;
      focusCol = 0;
      return { ok: true, row: clonePlain(nextRow), rows: this.getRows() };
    },
    removeRow(rowId) {
      if (rows.length <= minRows) return { ok: false, reason: 'min-rows-reached' };
      const matches = rows.filter(r => r.id === rowId);
      if (matches.length === 0) return { ok: false, reason: 'row-not-found' };
      if (matches.length > 1) return { ok: false, reason: 'corrupt-duplicate-row-id' };
      rows = rows.filter(r => r.id !== rowId);
      clampFocus();
      return { ok: true, rows: this.getRows() };
    },
    updateCell(rowIndex, colIndex, rawValue) {
      if (rowIndex < 0 || rowIndex >= rows.length || colIndex < 0 || colIndex >= columns.length) {
        return { ok: false, reason: 'out-of-bounds' };
      }
      const colSpec = columns[colIndex];
      const check = validateCellValue(colSpec, rawValue);
      const nextRows = clonePlain(rows);
      nextRows[rowIndex][colSpec.id] = String(rawValue ?? '');
      rows = nextRows;
      return { ok: check.ok, reason: check.reason, rows: this.getRows() };
    },
    // Atomic Whole-Batch TSV Paste: failed paste NEVER pollutes rowSeq/reservedIds or mutates partial rows!
    pasteTsv(tsvText, { startRow = focusRow, startCol = focusCol } = {}) {
      const cleanText = String(tsvText ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n$/, '');
      if (!cleanText.trim()) {
        return { ok: false, row: startRow, col: startCol, raw: '', reason: 'empty-paste' };
      }
      const lines = cleanText.split('\n').map(line => line.split('\t'));
      const requiredRows = startRow + lines.length;
      if (requiredRows > maxRows) {
        return { ok: false, row: maxRows, col: startCol, raw: '', reason: 'paste-exceeds-max-rows' };
      }
      const maxColsNeeded = Math.max(...lines.map(cells => startCol + cells.length));
      if (maxColsNeeded > columns.length) {
        return { ok: false, row: startRow, col: columns.length, raw: '', reason: 'paste-exceeds-columns' };
      }

      const candidateRows = clonePlain(rows);
      const activeIds = new Set(candidateRows.map(r => r.id));
      const tempSeq = { seq: rowSeq };
      const newlyAllocatedIds = [];

      while (candidateRows.length < requiredRows) {
        const id = allocateFreshId(activeIds, false, tempSeq);
        activeIds.add(id);
        newlyAllocatedIds.push(id);
        candidateRows.push({
          id,
          ...Object.fromEntries(columns.map(c => [c.id, String(c.default ?? '')]))
        });
      }

      for (let rOff = 0; rOff < lines.length; rOff++) {
        const cells = lines[rOff];
        for (let cOff = 0; cOff < cells.length; cOff++) {
          const targetR = startRow + rOff;
          const targetC = startCol + cOff;
          const colSpec = columns[targetC];
          const rawCell = cells[cOff];
          const check = validateCellValue(colSpec, rawCell);
          if (!check.ok) {
            return {
              ok: false,
              row: targetR,
              col: targetC,
              colId: colSpec.id,
              raw: rawCell,
              reason: check.reason
            };
          }
          candidateRows[targetR][colSpec.id] = check.normalized;
        }
      }

      // Commit ID reservations ONLY after 100% of pasted cells pass validation!
      rowSeq = tempSeq.seq;
      for (const id of newlyAllocatedIds) reservedIds.add(id);
      rows = candidateRows;
      clampFocus();
      return {
        ok: true,
        pastedRows: lines.length,
        rows: this.getRows()
      };
    }
  };
}

// 4. Evaluation Date Resolver & Review-Due Classifier (P1-04: strictly separates pre-effective, gap, active, and post-ruleset reference)
export function resolveUiEvaluationDate(descriptor, explicitDate, now = new Date()) {
  const review = checkLawReviewDue(descriptor.LAW_META, now);
  const ruleSets = descriptor.ruleSets || [];

  if (explicitDate !== undefined && explicitDate !== null && String(explicitDate).trim() !== '') {
    const trimmed = String(explicitDate).trim();
    const match = selectRuleSetByDate(ruleSets, trimmed);
    return {
      status: match.status,
      reason: match.reason || null,
      evaluationDate: trimmed,
      ruleSetId: match.ruleSet?.id || null,
      source: 'user-input',
      reviewDue: review.due,
      localDate: review.localDate,
      staleRuleFallback: false
    };
  }

  const candidateDate = review.localDate || descriptor.LAW_META?.effectiveFrom || '2026-01-01';
  const match = selectRuleSetByDate(ruleSets, candidateDate);
  if (match.status === 'ok') {
    return {
      status: 'ok',
      reason: null,
      evaluationDate: candidateDate,
      ruleSetId: match.ruleSet.id,
      source: 'clock-active-ruleset',
      reviewDue: review.due,
      localDate: review.localDate,
      staleRuleFallback: false
    };
  }

  const candParsed = parseStrictIsoDate(candidateDate);
  if (candParsed.status !== 'ok' || ruleSets.length === 0) {
    return {
      status: 'notApplicable',
      reason: 'invalid-evaluation-date',
      evaluationDate: candidateDate,
      ruleSetId: null,
      source: 'clock-invalid',
      reviewDue: review.due,
      localDate: review.localDate,
      staleRuleFallback: false
    };
  }

  const sorted = [...ruleSets]
    .map(rs => ({
      rs,
      fromP: parseStrictIsoDate(rs.from),
      toP: rs.toExclusive ? parseStrictIsoDate(rs.toExclusive) : null
    }))
    .filter(x => x.fromP.status === 'ok' && (!x.rs.toExclusive || x.toP?.status === 'ok'))
    .sort((a, b) => a.fromP.value.dayIndex - b.fromP.value.dayIndex);

  if (sorted.length === 0) {
    return {
      status: 'notApplicable',
      reason: 'no-valid-rulesets',
      evaluationDate: candidateDate,
      ruleSetId: null,
      source: 'clock-invalid',
      reviewDue: review.due,
      localDate: review.localDate,
      staleRuleFallback: false
    };
  }

  const earliest = sorted[0];
  if (candParsed.value.dayIndex < earliest.fromP.value.dayIndex) {
    // P1-04: Before earliest effective date -> strictly notApplicable! Never apply future law!
    return {
      status: 'notApplicable',
      reason: 'before-earliest-effective-date',
      evaluationDate: candidateDate,
      ruleSetId: null,
      source: 'clock-pre-effective',
      reviewDue: false,
      localDate: review.localDate,
      staleRuleFallback: false
    };
  }

  const latest = sorted[sorted.length - 1];
  if (latest.toP && candParsed.value.dayIndex >= latest.toP.value.dayIndex) {
    // Post-ruleset maintenance window: keep historical reference estimate open on last valid day of latest ruleSet + show yellow reviewDue banner!
    const lastValidDayIso = dayIndexToIso(latest.toP.value.dayIndex - 1);
    return {
      status: 'historicalReference',
      reason: null,
      evaluationDate: lastValidDayIso,
      ruleSetId: latest.rs.id,
      source: 'post-ruleset-historical-reference',
      reviewDue: true,
      localDate: review.localDate,
      staleRuleFallback: true
    };
  }

  // Between two ruleSets (statutory gap) -> strictly notApplicable!
  return {
    status: 'notApplicable',
    reason: 'missing-rule-period-gap',
    evaluationDate: candidateDate,
    ruleSetId: null,
    source: 'clock-rule-gap',
    reviewDue: review.due,
    localDate: review.localDate,
    staleRuleFallback: false
  };
}

// 5. 2-Stage Clipboard Copy + Selectable <textarea> Fallback & Cleanup (P2-02)
export function clearCopyFallback(fallbackContainer = null, fallbackTextarea = null) {
  if (fallbackTextarea) fallbackTextarea.value = '';
  if (fallbackContainer) fallbackContainer.hidden = true;
}

export async function copyTextWithFallback(text, {
  fallbackContainer = null,
  fallbackTextarea = null,
  isCurrentRevision = null
} = {}) {
  const payload = String(text ?? '');
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(payload);
      if (typeof isCurrentRevision === 'function' && !isCurrentRevision()) {
        clearCopyFallback(fallbackContainer, fallbackTextarea);
        return { ok: false, method: 'stale-revision-aborted' };
      }
      clearCopyFallback(fallbackContainer, fallbackTextarea);
      return { ok: true, method: 'clipboard-api' };
    } catch {
      // Fall through to execCommand('copy')
    }
  }
  if (typeof isCurrentRevision === 'function' && !isCurrentRevision()) {
    clearCopyFallback(fallbackContainer, fallbackTextarea);
    return { ok: false, method: 'stale-revision-aborted' };
  }
  if (typeof document !== 'undefined' && document.body) {
    let tempArea = null;
    try {
      tempArea = document.createElement('textarea');
      tempArea.value = payload;
      tempArea.setAttribute('readonly', '');
      tempArea.style.position = 'fixed';
      tempArea.style.opacity = '0';
      document.body.append(tempArea);
      tempArea.select();
      const copied = document.execCommand('copy');
      if (copied) {
        clearCopyFallback(fallbackContainer, fallbackTextarea);
        return { ok: true, method: 'exec-command' };
      }
    } catch {
      // Fall through to visible selectable textarea fallback
    } finally {
      if (tempArea) tempArea.remove();
    }
  }
  if (fallbackContainer && fallbackTextarea) {
    fallbackTextarea.value = payload;
    fallbackContainer.hidden = false;
    try {
      fallbackTextarea.focus();
      fallbackTextarea.select();
    } catch {
      // Ignore focus restriction
    }
    return { ok: false, method: 'manual-textarea' };
  }
  return { ok: false, method: 'unavailable' };
}

// 6. Strict Typed-Row / Verified-Snapshot CSV Download Helper (P2-04: rejects arbitrary raw strings)
export function downloadCsvSnapshot(rowsOrSnapshot, filename = 'calculation.csv') {
  let csvText = '';
  if (Array.isArray(rowsOrSnapshot)) {
    csvText = serializeCsvWithBom(rowsOrSnapshot);
  } else if (
    rowsOrSnapshot &&
    typeof rowsOrSnapshot === 'object' &&
    rowsOrSnapshot.validity === 'valid' &&
    typeof rowsOrSnapshot.csv === 'string' &&
    rowsOrSnapshot.csv.startsWith('\uFEFF')
  ) {
    csvText = rowsOrSnapshot.csv;
  } else {
    throw new TypeError('downloadCsvSnapshot requires typed cell rows[] or a valid OutputSnapshot');
  }

  if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof document === 'undefined') {
    return { ok: false, csvText };
  }
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', objectUrl);
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    try { URL.revokeObjectURL(objectUrl); } catch {}
  }, 1500);
  return { ok: true, csvText };
}

// 7. Print Gate Helper (blocks window.print() when OutputSnapshot is retracted/invalid, and restores <details> open states)
export function triggerGuardedPrint(evalResult, onBeforePrint = null, onAfterPrint = null) {
  if (!evalResult || !evalResult.actionsAllowed || !evalResult.snapshot) {
    return { ok: false, reason: 'snapshot-retracted' };
  }
  if (typeof onBeforePrint === 'function') {
    onBeforePrint(evalResult.snapshot);
  }
  try {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
      return { ok: true };
    }
    return { ok: false, reason: 'print-unavailable' };
  } finally {
    if (typeof onAfterPrint === 'function') {
      onAfterPrint(evalResult.snapshot);
    }
  }
}

// 8. Declarative Strict v1 <-> v2 State Schema Validator & Migrator (P1-03 Root Fix: zero parseInt("1bad") or Boolean("false") corruption!)
function isExactTenthsNumber(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return false;
  const scaled = Math.round(n * 10);
  return Math.abs(n - scaled / 10) < 1e-9;
}

function formatCanonicalTenths(n) {
  const scaled = Math.round(Number(n) * 10);
  if (scaled % 10 === 0) return String(scaled / 10);
  const neg = scaled < 0 ? '-' : '';
  const abs = Math.abs(scaled);
  return `${neg}${Math.floor(abs / 10)}.${abs % 10}`;
}

export function createStrictStateSchema(fieldSpecs, { normalizeState = null, crossCheck = null } = {}) {
  const entries = Object.entries(fieldSpecs || {});
  if (entries.length === 0) {
    throw new Error('createStrictStateSchema requires at least one field specification');
  }

  function validateFieldRuntimeValue(spec, val) {
    switch (spec.type) {
      case 'int':
        return typeof val === 'number' && Number.isSafeInteger(val) && val >= spec.min && val <= spec.max;
      case 'optionalInt':
        if (val === '') return true;
        return typeof val === 'number' && Number.isSafeInteger(val) && val >= spec.min && val <= spec.max;
      case 'tenths':
        return isExactTenthsNumber(val) && val >= spec.min && val <= spec.max;
      case 'enum':
        return typeof val === 'string' && Array.isArray(spec.options) && spec.options.includes(val);
      case 'boolean':
        return typeof val === 'boolean';
      default:
        throw new Error(`Unsupported state field type: ${spec.type}`);
    }
  }

  function parseV2FieldToRuntime(spec, raw) {
    const asStr = spec.v2String !== false;
    switch (spec.type) {
      case 'int': {
        if (asStr) {
          if (typeof raw !== 'string' || !/^-?\d+$/.test(raw)) return { ok: false, value: null };
          const n = Number(raw);
          if (!Number.isSafeInteger(n) || n < spec.min || n > spec.max || String(n) !== raw) {
            return { ok: false, value: null };
          }
          return { ok: true, value: n };
        }
        return validateFieldRuntimeValue(spec, raw) ? { ok: true, value: raw } : { ok: false, value: null };
      }
      case 'optionalInt': {
        if (raw === '') return { ok: true, value: '' };
        if (typeof raw !== 'string' || !/^-?\d+$/.test(raw)) return { ok: false, value: null };
        const n = Number(raw);
        if (!Number.isSafeInteger(n) || n < spec.min || n > spec.max || String(n) !== raw) {
          return { ok: false, value: null };
        }
        return { ok: true, value: n };
      }
      case 'tenths': {
        if (typeof raw !== 'string' || !/^-?\d+(?:\.\d)?$/.test(raw)) return { ok: false, value: null };
        const n = Number(raw);
        if (!isExactTenthsNumber(n) || n < spec.min || n > spec.max) return { ok: false, value: null };
        return { ok: true, value: n };
      }
      case 'enum':
      case 'boolean':
        return validateFieldRuntimeValue(spec, raw) ? { ok: true, value: raw } : { ok: false, value: null };
      default:
        return { ok: false, value: null };
    }
  }

  function runtimeFieldToV2(spec, val) {
    const asStr = spec.v2String !== false;
    switch (spec.type) {
      case 'int':
        return asStr ? String(val) : val;
      case 'optionalInt':
        return val === '' ? '' : String(val);
      case 'tenths':
        return formatCanonicalTenths(val);
      case 'enum':
      case 'boolean':
        return val;
      default:
        return val;
    }
  }

  const rawDefaultRuntime = Object.fromEntries(entries.map(([k, spec]) => [k, spec.default]));
  const defaultRuntime = Object.freeze(
    typeof normalizeState === 'function' ? normalizeState({ ...rawDefaultRuntime }) : rawDefaultRuntime
  );

  function runtimeToV2(st) {
    const norm = typeof normalizeState === 'function' ? normalizeState({ ...rawDefaultRuntime, ...st }) : { ...rawDefaultRuntime, ...st };
    const out = { schemaVersion: 2 };
    for (const [k, spec] of entries) {
      out[k] = runtimeFieldToV2(spec, norm[k]);
    }
    return out;
  }

  const defaultV2 = Object.freeze(runtimeToV2(defaultRuntime));

  function isValidRuntime(rt) {
    if (!rt || typeof rt !== 'object' || Array.isArray(rt)) return false;
    for (const [k, spec] of entries) {
      if (!Object.hasOwn(rt, k) || !validateFieldRuntimeValue(spec, rt[k])) return false;
    }
    const norm = typeof normalizeState === 'function' ? normalizeState({ ...rt }) : rt;
    if (typeof crossCheck === 'function' && !crossCheck(norm)) return false;
    return true;
  }

  function isValidV1(v1) {
    if (!v1 || typeof v1 !== 'object' || Array.isArray(v1)) return false;
    if (v1.schemaVersion !== undefined && v1.schemaVersion !== 1) return false;
    const runtimeCandidate = {};
    for (const [k, spec] of entries) {
      if (!Object.hasOwn(v1, k) || v1[k] === undefined) {
        if (spec.optionalInV1) {
          runtimeCandidate[k] = spec.default;
          continue;
        }
        return false;
      }
      if (!validateFieldRuntimeValue(spec, v1[k])) return false;
      runtimeCandidate[k] = v1[k];
    }
    const norm = typeof normalizeState === 'function' ? normalizeState(runtimeCandidate) : runtimeCandidate;
    for (const [k, spec] of entries) {
      if (!validateFieldRuntimeValue(spec, norm[k])) return false;
    }
    if (typeof crossCheck === 'function' && !crossCheck(norm)) return false;
    return true;
  }

  function isValidV2(v2) {
    if (!v2 || typeof v2 !== 'object' || Array.isArray(v2) || v2.schemaVersion !== 2) return false;
    const runtimeCandidate = {};
    for (const [k, spec] of entries) {
      if (!Object.hasOwn(v2, k)) return false;
      const parsed = parseV2FieldToRuntime(spec, v2[k]);
      if (!parsed.ok) return false;
      runtimeCandidate[k] = parsed.value;
    }
    const norm = typeof normalizeState === 'function' ? normalizeState(runtimeCandidate) : runtimeCandidate;
    for (const [k, spec] of entries) {
      if (!validateFieldRuntimeValue(spec, norm[k])) return false;
    }
    if (typeof crossCheck === 'function' && !crossCheck(norm)) return false;
    return true;
  }

  function v2ToRuntime(v2) {
    if (!isValidV2(v2)) return clonePlain(defaultRuntime);
    const out = {};
    for (const [k, spec] of entries) {
      out[k] = parseV2FieldToRuntime(spec, v2[k]).value;
    }
    return typeof normalizeState === 'function' ? normalizeState(out) : out;
  }

  function transformV1ToV2(v1) {
    if (!isValidV1(v1)) return null;
    const runtime = {};
    for (const [k, spec] of entries) {
      runtime[k] = Object.hasOwn(v1, k) && v1[k] !== undefined ? v1[k] : spec.default;
    }
    const clean = typeof normalizeState === 'function' ? normalizeState(runtime) : runtime;
    if (!isValidRuntime(clean)) return null;
    return runtimeToV2(clean);
  }

  function projectV2ToV1(v2) {
    if (!isValidV2(v2)) return { lossless: false, v1State: null };
    const rt = v2ToRuntime(v2);
    return {
      lossless: true,
      v1State: {
        schemaVersion: 1,
        ...rt
      }
    };
  }

  return Object.freeze({
    defaultRuntime,
    defaultV2,
    isValidRuntime,
    isValidV1,
    isValidV2,
    validateV2: isValidV2,
    v2ToRuntime,
    runtimeToV2,
    transformV1ToV2,
    projectV2ToV1
  });
}

// 9. Declarative Calculator UI Auto-Workbench (eliminates 500+ lines of per-app DOM/storage/history/action boilerplate!)
const RTL_LANG_PREFIXES = new Set(['ar', 'he', 'fa', 'ur']);

export function mountCalculatorWorkbench(config) {
  if (typeof document === 'undefined') return null;
  const {
    appId,
    release = '',
    messages,
    matchLanguage,
    detectLanguage,
    stateSchema,
    normalizeState = s => s,
    parseHashState = null,
    isLawReviewDue = null,
    onUpdateLawNotice = null,
    inputs = [],
    segmented = [],
    counters = [],
    toggles = [],
    presets = [],
    derivedOutputIds = [],
    retractPlaceholder = '—',
    renderView,
    buildSharePayload = null,
    buildCsvRows = null,
    csvFilename = evalRes => `${appId}-${evalRes?.snapshot?.evaluationDate || 'export'}.csv`,
    ids = {}
  } = config;

  const el = id => (id ? document.getElementById(id) : null);
  const dom = {
    version: el(ids.version ?? 'version'),
    appTitle: el(ids.appTitle ?? 'appTitle'),
    language: el(ids.language ?? 'language'),
    help: el(ids.help ?? 'help'),
    close: el(ids.close ?? 'close'),
    dialog: document.querySelector('dialog'),
    undoStepBtn: el(ids.undoStepBtn ?? 'undoStepBtn'),
    redoStepBtn: el(ids.redoStepBtn ?? 'redoStepBtn'),
    storageBanner: el(ids.storageBanner ?? 'storageBanner'),
    recoverStorageBtn: el(ids.recoverStorageBtn ?? 'recoverStorageBtn'),
    lawBanner: el(ids.lawBanner ?? 'lawReview') || el('lawWarning') || el('expiry'),
    errorBanner: el(ids.errorBanner ?? 'errorBanner'),
    errorResetBtn: el(ids.errorResetBtn ?? 'errorReset'),
    shareBtn: el(ids.shareBtn ?? 'shareBtn'),
    shareIncludeScenarioBtn: el(ids.shareIncludeScenarioBtn ?? 'shareIncludeScenarioBtn'),
    appLinkShareBtn: el(ids.appLinkShareBtn ?? 'share'),
    copySummaryBtn: el(ids.copySummaryBtn ?? 'copySummary'),
    exportCsvBtn: el(ids.exportCsvBtn ?? 'exportCsvBtn'),
    printBtn: el(ids.printBtn ?? 'printBtn'),
    resetBtn: el(ids.resetBtn ?? 'resetBtn'),
    copyFallbackBox: el(ids.copyFallbackBox ?? 'copyFallbackBox'),
    copyFallbackArea: el(ids.copyFallbackArea ?? 'copyFallbackArea'),
    closeCopyFallbackBtn: el(ids.closeCopyFallbackBtn ?? 'closeCopyFallbackBtn'),
    toast: el(ids.toast ?? 'toast'),
    toastText: el(ids.toastText ?? 'toastText'),
    toastUndoBtn: el(ids.toastUndoBtn ?? 'undoBtn'),
    moreApps: el('moreApps'),
    feedback: el('feedback')
  };

  const langKey = `${appId}.language`;
  let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { choice ||= matchLanguage(localStorage.getItem(langKey)); } catch {}

  function getLang() {
    return choice || detectLanguage(navigator.languages, navigator.language);
  }

  if (dom.version) dom.version.textContent = release;
  if (dom.language) {
    dom.language.replaceChildren();
    dom.language.add(new Option('', 'auto'));
    for (const [code, text] of Object.entries(messages)) {
      dom.language.add(new Option(text.name, code));
    }
  }

  const storageCtrl = createRevisionSafeStorage({
    appId,
    defaultState: stateSchema.defaultV2,
    validateV2: stateSchema.isValidV2,
    transformV1ToV2: stateSchema.transformV1ToV2,
    projectV2ToV1: stateSchema.projectV2ToV1
  });

  const initialLoad = storageCtrl.load();
  const initialHash = typeof parseHashState === 'function' ? parseHashState() : null;
  let state = normalizeState(initialHash || stateSchema.v2ToRuntime(initialLoad.state));
  let drafts = {};
  let includePrivateScenario = false;
  let lastEval = null;
  let resetUndoSnapshot = null;
  let storageBannerMode = initialLoad.needsRecovery ? initialLoad.status : null;
  let inspectedOrphanLockRaw = null;
  let toastTimer = 0;
  let persistSeq = 0;

  const historyStack = createHistoryStack({
    limit: 50,
    initial: { state: clonePlain(state), drafts: {} }
  });

  function showToast(message, { durationMs = 2200, onUndo = null } = {}) {
    if (!dom.toast) return;
    clearTimeout(toastTimer);
    const t = messages[getLang()];
    if (dom.toastText) {
      dom.toastText.textContent = String(message ?? '');
      if (dom.toastUndoBtn) {
        if (typeof onUndo === 'function') {
          dom.toastUndoBtn.hidden = false;
          dom.toast.classList.add('has-action');
          dom.toastUndoBtn.onclick = () => {
            clearTimeout(toastTimer);
            hideToast();
            onUndo();
          };
        } else {
          dom.toastUndoBtn.hidden = true;
          dom.toast.classList.remove('has-action');
        }
      }
    } else {
      dom.toast.replaceChildren();
      const span = document.createElement('span');
      span.textContent = String(message ?? '');
      dom.toast.append(span);
      if (typeof onUndo === 'function') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = t.undoBtn || t.undo || 'Undo';
        btn.onclick = () => {
          clearTimeout(toastTimer);
          hideToast();
          onUndo();
        };
        dom.toast.append(btn);
      }
    }
    if (typeof dom.toast.showPopover === 'function') {
      try { if (dom.toast.matches(':popover-open')) dom.toast.hidePopover(); } catch {}
      try { dom.toast.showPopover(); } catch {}
    }
    dom.toast.classList.add('show');
    toastTimer = setTimeout(hideToast, durationMs);
  }

  function hideToast() {
    if (!dom.toast) return;
    dom.toast.classList.remove('show', 'has-action');
    if (dom.toastUndoBtn) dom.toastUndoBtn.hidden = true;
    if (typeof dom.toast.hidePopover === 'function') {
      try { if (dom.toast.matches(':popover-open')) dom.toast.hidePopover(); } catch {}
    }
  }

  function syncHistoryButtons() {
    if (dom.undoStepBtn) dom.undoStepBtn.disabled = !historyStack.canUndo();
    if (dom.redoStepBtn) dom.redoStepBtn.disabled = !historyStack.canRedo();
  }

  function syncStorageBannerUi() {
    if (!dom.storageBanner) return;
    const t = messages[getLang()];
    if (!storageBannerMode) {
      dom.storageBanner.hidden = true;
      return;
    }
    dom.storageBanner.hidden = false;
    const msgSpan = dom.storageBanner.querySelector('span') || dom.storageBanner;
    const setMsg = txt => {
      if (msgSpan) msgSpan.textContent = txt;
    };
    if (storageBannerMode === 'orphan-lock-confirm') {
      setMsg(t.orphanLockConfirmMsg || t.storageConflictMsg || t.conflict);
      if (dom.recoverStorageBtn) {
        dom.recoverStorageBtn.hidden = false;
        dom.recoverStorageBtn.textContent = t.orphanLockConfirmBtn || t.storageReloadBtn;
      }
      return;
    }
    const isExternalConflict =
      storageBannerMode === 'external-tab-conflict' ||
      storageBannerMode === 'external-tab-cleared' ||
      storageBannerMode === 'concurrent-write-locked';
    if (isExternalConflict) {
      setMsg(t.storageConflictMsg || t.conflict);
      if (dom.recoverStorageBtn) {
        dom.recoverStorageBtn.hidden = false;
        dom.recoverStorageBtn.textContent = t.storageReloadBtn || t.resetBtn || t.reset;
      }
    } else if (storageBannerMode === 'unsupported-future-schema-preserved') {
      setMsg(t.storageRecoveryMsg || t.noSave);
      if (dom.recoverStorageBtn) dom.recoverStorageBtn.hidden = true;
    } else {
      setMsg(t.storageRecoveryMsg || t.noSave);
      if (dom.recoverStorageBtn) {
        dom.recoverStorageBtn.hidden = false;
        dom.recoverStorageBtn.textContent = t.storageRecoverBtn || t.resetBtn || t.reset;
      }
    }
  }

  function persistValidState(st) {
    const seq = ++persistSeq;
    return storageCtrl.saveAsync(stateSchema.runtimeToV2(st)).then(saveRes => {
      if (seq !== persistSeq) return saveRes;
      if (!saveRes.saved && saveRes.conflict) {
        storageBannerMode = saveRes.reason;
        syncStorageBannerUi();
      } else if (saveRes.saved) {
        if (
          storageBannerMode === 'external-tab-conflict' ||
          storageBannerMode === 'external-tab-cleared' ||
          storageBannerMode === 'concurrent-write-locked'
        ) {
          storageBannerMode = null;
          syncStorageBannerUi();
        }
        if (saveRes.mirrorSaved === false) {
          const warnTxt = messages[getLang()].mirrorSyncWarn;
          if (warnTxt) showToast(warnTxt, { durationMs: 3200 });
        }
      }
      return saveRes;
    });
  }

  function formatInputForDom(spec, val, lang, focused) {
    if (focused && typeof spec.formatFocus === 'function') {
      return spec.formatFocus(val, { state, lang });
    }
    if (!focused && typeof spec.formatDisplay === 'function') {
      return spec.formatDisplay(val, { state, lang });
    }
    return val === undefined || val === null ? '' : String(val);
  }

  // Force-sync ALL bound <input>.value elements, even if one currently holds focus (P1-02 Root Fix!)
  function forceSyncAllInputsDom() {
    const lang = getLang();
    for (const spec of inputs) {
      const inputEl = el(spec.id);
      if (!inputEl) continue;
      if (Object.hasOwn(drafts, spec.field)) {
        const raw = drafts[spec.field];
        inputEl.value = raw === '__BAD_INPUT__' ? '' : raw;
      } else {
        const focused = document.activeElement === inputEl;
        inputEl.value = formatInputForDom(spec, state[spec.field], lang, focused);
      }
    }
  }

  function applyExternalState(nextCleanState, { persist = false, pushToHistory = false, historyLabel = 'external', resetHistory = false } = {}) {
    state = normalizeState(nextCleanState);
    drafts = {};
    resetUndoSnapshot = null;
    clearCopyFallback(dom.copyFallbackBox, dom.copyFallbackArea);
    forceSyncAllInputsDom();
    if (resetHistory) {
      historyStack.clear({ state: clonePlain(state), drafts: {} });
    } else if (pushToHistory) {
      historyStack.push({ state: clonePlain(state), drafts: {} }, historyLabel);
    }
    syncStorageBannerUi();
    render({ shouldPersist: Boolean(persist) });
  }

  if (dom.recoverStorageBtn) {
    dom.recoverStorageBtn.onclick = async () => {
      if (storageBannerMode === 'concurrent-write-locked') {
        if (storageCtrl.hasWebLocks()) {
          const unlocked = await storageCtrl.unlockOrphanLockAsync();
          storageBannerMode = unlocked.needsRecovery ? unlocked.status : null;
          applyExternalState(stateSchema.v2ToRuntime(unlocked.state), { resetHistory: true });
        } else {
          const reloaded = storageCtrl.reloadFromExternal();
          const nextSt = stateSchema.v2ToRuntime(reloaded.state);
          const remainingLock = storageCtrl.inspectLockRaw();
          if (remainingLock !== null) {
            inspectedOrphanLockRaw = remainingLock;
            storageBannerMode = 'orphan-lock-confirm';
          } else {
            inspectedOrphanLockRaw = null;
            storageBannerMode = reloaded.needsRecovery ? reloaded.status : null;
          }
          applyExternalState(nextSt, { resetHistory: true });
        }
        return;
      }
      if (storageBannerMode === 'orphan-lock-confirm') {
        const unlocked = await storageCtrl.unlockOrphanLockAsync({
          inspectedLockRaw: inspectedOrphanLockRaw,
          confirmedOtherTabsClosed: true
        });
        inspectedOrphanLockRaw = null;
        if (!unlocked.unlocked) {
          storageBannerMode = 'concurrent-write-locked';
          syncStorageBannerUi();
          return;
        }
        storageBannerMode = unlocked.needsRecovery ? unlocked.status : null;
        applyExternalState(stateSchema.v2ToRuntime(unlocked.state), { resetHistory: true });
        return;
      }
      if (storageBannerMode === 'external-tab-conflict' || storageBannerMode === 'external-tab-cleared') {
        const reloaded = storageCtrl.reloadFromExternal();
        storageBannerMode = reloaded.needsRecovery ? reloaded.status : null;
        applyExternalState(stateSchema.v2ToRuntime(reloaded.state), { resetHistory: true });
        return;
      }
      const rec = await storageCtrl.recoverToDefaultsAsync({ allowOverwriteFutureSchema: false });
      if (rec.reason === 'external-tab-recovered' && rec.externalState) {
        storageBannerMode = null;
        applyExternalState(stateSchema.v2ToRuntime(rec.externalState), { resetHistory: true });
        return;
      }
      if (!rec.recovered) {
        storageBannerMode = rec.reason;
        syncStorageBannerUi();
        return;
      }
      storageBannerMode = null;
      applyExternalState(stateSchema.v2ToRuntime(rec.state), { resetHistory: true });
      if (rec.mirrorSaved === false) {
        const warnTxt = messages[getLang()].mirrorSyncWarn;
        if (warnTxt) showToast(warnTxt, { durationMs: 3200 });
      }
    };
  }

  window.addEventListener('storage', event => {
    const v2Key = `${appId}.state.v2`;
    const v1Key = `${appId}.state.v1`;
    if (event.key === v2Key || event.key === v1Key || event.key === null) {
      storageBannerMode = event.newValue === null ? 'external-tab-cleared' : 'external-tab-conflict';
      syncStorageBannerUi();
    }
  });

  function hasAnyDraft() {
    return Object.keys(drafts).length > 0;
  }

  // P1-01: Unified mutation entry point keeping invalid field drafts strictly separated from validated state!
  function applyMutation({
    patch = null,
    fieldInput = null,
    clearFieldDrafts = [],
    mergeKey = null,
    syncInputDom = true
  } = {}) {
    resetUndoSnapshot = null;
    clearCopyFallback(dom.copyFallbackBox, dom.copyFallbackArea);
    const lang = getLang();

    if (patch) {
      state = normalizeState({ ...state, ...patch });
    }
    for (const f of clearFieldDrafts) {
      delete drafts[f];
    }

    if (fieldInput) {
      const { spec, raw } = fieldInput;
      const parsed = raw === '__BAD_INPUT__' ? { ok: false } : spec.parse(raw, { state, lang });
      if (parsed && parsed.ok) {
        delete drafts[spec.field];
        state = normalizeState({ ...state, [spec.field]: parsed.value });
      } else {
        drafts = { ...drafts, [spec.field]: String(raw) };
      }
      if (syncInputDom) {
        const inputEl = el(spec.id);
        if (inputEl) {
          if (Object.hasOwn(drafts, spec.field)) {
            inputEl.value = raw === '__BAD_INPUT__' ? '' : String(raw);
          } else {
            inputEl.value = formatInputForDom(spec, state[spec.field], lang, document.activeElement === inputEl);
          }
        }
      }
    }

    const draftActive = hasAnyDraft();
    historyStack.push(
      { state: clonePlain(state), drafts: clonePlain(drafts) },
      draftActive ? 'draft-invalid' : 'edit',
      { mergeKey }
    );
    render({ shouldPersist: !draftActive });
  }

  function syncDeclarativeControls(lang) {
    for (const spec of inputs) {
      const inputEl = el(spec.id);
      if (inputEl && document.activeElement !== inputEl) {
        if (Object.hasOwn(drafts, spec.field)) {
          const d = drafts[spec.field];
          inputEl.value = d === '__BAD_INPUT__' ? '' : d;
        } else {
          inputEl.value = formatInputForDom(spec, state[spec.field], lang, false);
        }
      }
    }
    for (const seg of segmented) {
      for (const btn of document.querySelectorAll(seg.selector)) {
        const rawVal = btn.dataset[seg.datasetKey];
        const cmpVal = typeof seg.parseValue === 'function' ? seg.parseValue(rawVal) : rawVal;
        const active = cmpVal === state[seg.field];
        if (seg.ariaMode === 'radio') {
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-checked', String(active));
        } else {
          btn.setAttribute('aria-pressed', String(active));
          if (seg.activeClass) btn.classList.toggle(seg.activeClass, active);
        }
      }
    }
    for (const cnt of counters) {
      const outEl = el(cnt.outId);
      const val = state[cnt.field];
      if (outEl) outEl.textContent = String(val);
      const decEl = el(cnt.decId);
      const incEl = el(cnt.incId);
      const min = typeof cnt.min === 'function' ? cnt.min(state) : (cnt.min ?? 0);
      const max = typeof cnt.max === 'function' ? cnt.max(state) : (cnt.max ?? 999);
      if (decEl) decEl.disabled = val <= min;
      if (incEl) incEl.disabled = val >= max;
    }
    for (const tog of toggles) {
      const btn = el(tog.id);
      if (!btn) continue;
      const enabled = typeof tog.isEnabled === 'function' ? tog.isEnabled(state) : true;
      btn.disabled = !enabled;
      btn.setAttribute('aria-pressed', String(Boolean(enabled && state[tog.field])));
    }
    for (const pr of presets) {
      const hasDraftOnField = Object.hasOwn(drafts, pr.field);
      for (const btn of document.querySelectorAll(pr.selector)) {
        const pVal = Number(btn.dataset[pr.datasetKey]);
        const active = !hasDraftOnField && pVal === Number(state[pr.field]);
        if (pr.ariaMode === 'pressed') btn.setAttribute('aria-pressed', String(active));
        else btn.classList.toggle(pr.activeClass || 'is-active', active);
      }
    }
    if (dom.shareIncludeScenarioBtn) {
      dom.shareIncludeScenarioBtn.setAttribute('aria-pressed', String(includePrivateScenario));
    }
  }

  function render({ shouldPersist = false } = {}) {
    const lang = getLang();
    const t = messages[lang];
    syncDeclarativeControls(lang);

    const viewOut = renderView({
      state,
      drafts,
      hasDraftError: hasAnyDraft(),
      includePrivateScenario,
      lang,
      t
    });
    lastEval = viewOut || null;
    const retracted = !lastEval || !lastEval.actionsAllowed;

    // P1-02 Root Fix: Persist ONLY after full cross-field + engine evaluation succeeds (actionsAllowed === true)!
    if (
      shouldPersist &&
      !retracted &&
      !hasAnyDraft() &&
      (typeof stateSchema.isValidRuntime !== 'function' || stateSchema.isValidRuntime(state))
    ) {
      persistValidState(state);
    }

    for (const btn of [dom.shareBtn, dom.copySummaryBtn, dom.exportCsvBtn, dom.printBtn]) {
      if (btn) btn.disabled = retracted;
    }
    if (retracted) {
      clearCopyFallback(dom.copyFallbackBox, dom.copyFallbackArea);
      if (!lastEval || lastEval.skipAutoRetract !== true) {
        retractDerivedOutputs(derivedOutputIds, { placeholder: retractPlaceholder, doc: document });
      }
    }
    syncHistoryButtons();
  }

  function updateLawNotice() {
    if (typeof onUpdateLawNotice === 'function') {
      onUpdateLawNotice({ lang: getLang(), t: messages[getLang()], dom });
    } else if (dom.lawBanner && typeof isLawReviewDue === 'function') {
      dom.lawBanner.hidden = !isLawReviewDue();
    }
  }
  document.addEventListener('visibilitychange', updateLawNotice);
  window.addEventListener('pageshow', updateLawNotice);

  function translate() {
    const code = getLang();
    const t = messages[code];
    const baseLang = code.split('-')[0].toLowerCase();
    document.documentElement.lang = code;
    document.documentElement.dir = RTL_LANG_PREFIXES.has(baseLang) ? 'rtl' : 'ltr';
    document.title = t.appTitle || t.appName || document.title;
    if (dom.appTitle && (t.appTitle || t.appName)) {
      dom.appTitle.textContent = t.appTitle || t.appName;
    }
    updateLawNotice();
    if (dom.language && dom.language.options.length > 0) {
      dom.language.options[0].textContent = t.auto;
      dom.language.value = choice || 'auto';
    }
    for (const [node, key] of [
      [dom.language, 'language'],
      [dom.help, 'help'],
      [dom.close, 'close'],
      [dom.undoStepBtn, 'undoAction'],
      [dom.redoStepBtn, 'redoAction'],
      [dom.exportCsvBtn, 'exportCsvAria'],
      [dom.printBtn, 'printAria'],
      [dom.moreApps, 'moreAppsAria']
    ]) {
      if (node && t[key]) node.setAttribute('aria-label', t[key]);
    }
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (Object.hasOwn(t, key)) node.textContent = t[key];
    }
    if (dom.feedback) {
      const params = new URLSearchParams({ app: appId, v: release, lang: code });
      dom.feedback.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    syncStorageBannerUi();
    render();
  }

  if (dom.language) {
    dom.language.onchange = () => {
      choice = matchLanguage(dom.language.value);
      try {
        if (choice) localStorage.setItem(langKey, choice);
        else localStorage.removeItem(langKey);
      } catch {}
      if (location.protocol !== 'file:') {
        const url = new URL(location.href);
        url.searchParams.delete('lang');
        history.replaceState(null, '', url);
      }
      translate();
    };
  }
  window.addEventListener('languagechange', () => { if (!choice) translate(); });
  if (dom.help && dom.dialog) dom.help.onclick = () => dom.dialog.showModal();

  // Wire declarative inputs & steppers
  for (const spec of inputs) {
    const inputEl = el(spec.id);
    if (!inputEl) continue;
    inputEl.addEventListener('focus', () => {
      if (!Object.hasOwn(drafts, spec.field)) {
        inputEl.value = formatInputForDom(spec, state[spec.field], getLang(), true);
      }
      if (spec.selectOnFocus) inputEl.select();
    });
    inputEl.addEventListener('input', () => {
      const badDom = inputEl.validity && inputEl.validity.badInput;
      const raw = badDom ? '__BAD_INPUT__' : inputEl.value;
      applyMutation({
        fieldInput: { spec, raw },
        mergeKey: spec.mergeKey || `input-${spec.field}`,
        syncInputDom: false
      });
    });
    inputEl.addEventListener('blur', () => render());

    const stepBy = sign => {
      if (Object.hasOwn(drafts, spec.field)) return;
      const cur = Number(state[spec.field]);
      if (!Number.isFinite(cur)) return;
      const delta = typeof spec.stepDelta === 'function' ? spec.stepDelta(state) : (spec.stepDelta ?? 1);
      const min = typeof spec.stepMin === 'function' ? spec.stepMin(state) : (spec.stepMin ?? 0);
      const max = typeof spec.stepMax === 'function' ? spec.stepMax(state) : (spec.stepMax ?? Number.MAX_SAFE_INTEGER);
      const factor = spec.stepPrecision === 1 ? 10 : 1;
      const next = Math.min(max, Math.max(min, Math.round((cur + sign * delta) * factor) / factor));
      applyMutation({
        patch: { [spec.field]: next },
        clearFieldDrafts: [spec.field]
      });
    };
    const downBtn = el(spec.stepDownId);
    const upBtn = el(spec.stepUpId);
    if (downBtn) downBtn.onclick = () => stepBy(-1);
    if (upBtn) upBtn.onclick = () => stepBy(1);
  }

  for (const seg of segmented) {
    for (const btn of document.querySelectorAll(seg.selector)) {
      btn.onclick = () => {
        const rawVal = btn.dataset[seg.datasetKey];
        const nextVal = typeof seg.parseValue === 'function' ? seg.parseValue(rawVal) : rawVal;
        const patch = typeof seg.onSelectPatch === 'function'
          ? seg.onSelectPatch(nextVal, state)
          : { [seg.field]: nextVal };
        const clearFields = typeof seg.clearDraftsOnSelect === 'function'
          ? seg.clearDraftsOnSelect(nextVal, state)
          : (seg.clearDraftsOnSelect || []);
        applyMutation({ patch, clearFieldDrafts: clearFields });
      };
    }
  }

  for (const cnt of counters) {
    const stepCounter = delta => {
      const min = typeof cnt.min === 'function' ? cnt.min(state) : (cnt.min ?? 0);
      const max = typeof cnt.max === 'function' ? cnt.max(state) : (cnt.max ?? 999);
      const cur = Number(state[cnt.field]) || 0;
      const nextVal = Math.min(max, Math.max(min, cur + delta));
      const patch = typeof cnt.onStepPatch === 'function'
        ? cnt.onStepPatch(nextVal, state)
        : { [cnt.field]: nextVal };
      applyMutation({ patch });
    };
    const decEl = el(cnt.decId);
    const incEl = el(cnt.incId);
    if (decEl) decEl.onclick = () => stepCounter(-1);
    if (incEl) incEl.onclick = () => stepCounter(1);
  }

  for (const tog of toggles) {
    const btn = el(tog.id);
    if (!btn) continue;
    btn.onclick = () => {
      if (btn.disabled) return;
      const nextVal = !state[tog.field];
      const patch = typeof tog.onTogglePatch === 'function'
        ? tog.onTogglePatch(nextVal, state)
        : { [tog.field]: nextVal };
      applyMutation({ patch });
    };
  }

  for (const pr of presets) {
    for (const btn of document.querySelectorAll(pr.selector)) {
      btn.onclick = () => {
        const val = Number(btn.dataset[pr.datasetKey]);
        applyMutation({
          patch: { [pr.field]: val },
          clearFieldDrafts: [pr.field]
        });
      };
    }
  }

  function restoreHistoryEntry(entry) {
    if (!entry) return;
    resetUndoSnapshot = null;
    clearCopyFallback(dom.copyFallbackBox, dom.copyFallbackArea);
    state = normalizeState(entry.state);
    drafts = clonePlain(entry.drafts || {});
    forceSyncAllInputsDom();
    render({ shouldPersist: !hasAnyDraft() });
  }

  if (dom.undoStepBtn) dom.undoStepBtn.onclick = () => restoreHistoryEntry(historyStack.undo());
  if (dom.redoStepBtn) dom.redoStepBtn.onclick = () => restoreHistoryEntry(historyStack.redo());

  function performReset() {
    resetUndoSnapshot = { state: clonePlain(state), drafts: clonePlain(drafts) };
    state = normalizeState(clonePlain(stateSchema.defaultRuntime));
    drafts = {};
    clearCopyFallback(dom.copyFallbackBox, dom.copyFallbackArea);
    forceSyncAllInputsDom();
    historyStack.push({ state: clonePlain(state), drafts: {} }, 'reset');
    render({ shouldPersist: true });
    const t = messages[getLang()];
    showToast(t.resetDone, {
      durationMs: 4400,
      onUndo: () => {
        if (!resetUndoSnapshot) return;
        const snap = resetUndoSnapshot;
        resetUndoSnapshot = null;
        state = normalizeState(snap.state);
        drafts = clonePlain(snap.drafts || {});
        forceSyncAllInputsDom();
        historyStack.push({ state: clonePlain(state), drafts: clonePlain(drafts) }, 'undo-reset');
        render({ shouldPersist: !hasAnyDraft() });
      }
    });
  }

  if (dom.resetBtn) dom.resetBtn.onclick = performReset;
  if (dom.errorResetBtn) {
    dom.errorResetBtn.onclick = () => {
      if (dom.errorBanner) dom.errorBanner.hidden = true;
      performReset();
    };
  }

  if (dom.shareIncludeScenarioBtn) {
    dom.shareIncludeScenarioBtn.onclick = () => {
      includePrivateScenario = !includePrivateScenario;
      dom.shareIncludeScenarioBtn.setAttribute('aria-pressed', String(includePrivateScenario));
      clearCopyFallback(dom.copyFallbackBox, dom.copyFallbackArea);
    };
  }

  if (dom.appLinkShareBtn) {
    dom.appLinkShareBtn.onclick = async () => {
      const t = messages[getLang()];
      const url = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : '';
      const title = document.title;
      const summary = url ? `${title} — ${url}` : title;
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share(url ? { title, text: title, url } : { title, text: title });
          return;
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
      }
      const res = await copyTextWithFallback(summary);
      showToast(res.ok ? (url ? t.shareCopied : (t.titleCopied || t.shareCopied)) : t.shareFailed);
    };
  }

  async function triggerPrimaryShareOrCopy(isShareAction) {
    if (!lastEval || !lastEval.actionsAllowed || !lastEval.snapshot) return;
    if (typeof buildSharePayload !== 'function') return;
    const expectedRevision = lastEval.snapshot.revision;
    const lang = getLang();
    const t = messages[lang];
    const payload = buildSharePayload({
      evalResult: lastEval,
      state,
      lang,
      t,
      includePrivateScenario,
      isShareAction
    });

    if (isShareAction && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: payload.title || document.title,
          text: payload.text,
          url: payload.url || undefined
        });
        if (t.shareSuccess) showToast(t.shareSuccess);
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }

    const copyRes = await copyTextWithFallback(payload.copyText ?? payload.text, {
      fallbackContainer: dom.copyFallbackBox,
      fallbackTextarea: dom.copyFallbackArea,
      isCurrentRevision: () => Boolean(lastEval?.snapshot && lastEval.snapshot.revision === expectedRevision)
    });
    if (copyRes.method === 'stale-revision-aborted') return;
    showToast(copyRes.ok ? (payload.copiedMessage || t.copied || t.copiedSuccess) : t.copyFallback, { durationMs: 3000 });
  }

  if (dom.shareBtn) dom.shareBtn.onclick = () => triggerPrimaryShareOrCopy(true);
  if (dom.copySummaryBtn) dom.copySummaryBtn.onclick = () => triggerPrimaryShareOrCopy(false);
  if (dom.closeCopyFallbackBtn) {
    dom.closeCopyFallbackBtn.onclick = () => clearCopyFallback(dom.copyFallbackBox, dom.copyFallbackArea);
  }

  if (dom.exportCsvBtn && typeof buildCsvRows === 'function') {
    dom.exportCsvBtn.onclick = () => {
      if (!lastEval || !lastEval.actionsAllowed || !lastEval.snapshot) return;
      const lang = getLang();
      const t = messages[lang];
      const rows = buildCsvRows({ evalResult: lastEval, state, lang, t });
      const fname = typeof csvFilename === 'function' ? csvFilename(lastEval) : String(csvFilename);
      const out = downloadCsvSnapshot(rows, fname);
      if (out.ok && t.csvExported) showToast(t.csvExported);
    };
  }

  let printSavedDetails = null;
  function expandMainDetailsForPrint() {
    if (printSavedDetails) return;
    const collapsibleDetails = [...document.querySelectorAll('main details')];
    printSavedDetails = collapsibleDetails.map(d => ({ el: d, open: d.open }));
    for (const d of collapsibleDetails) d.open = true;
  }
  function restoreMainDetailsAfterPrint() {
    if (!printSavedDetails) return;
    for (const item of printSavedDetails) {
      item.el.open = item.open;
    }
    printSavedDetails = null;
  }
  window.addEventListener('beforeprint', expandMainDetailsForPrint);
  window.addEventListener('afterprint', restoreMainDetailsAfterPrint);

  if (dom.printBtn) {
    dom.printBtn.onclick = () => {
      if (!lastEval || !lastEval.actionsAllowed || !lastEval.snapshot) return;
      triggerGuardedPrint(
        lastEval,
        expandMainDetailsForPrint,
        restoreMainDetailsAfterPrint
      );
    };
  }

  document.addEventListener('keydown', event => {
    const tag = document.activeElement?.tagName;
    const inEditable = ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag);
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !inEditable) {
      if (event.key.toLowerCase() === 'z' && !event.shiftKey && historyStack.canUndo()) {
        event.preventDefault();
        restoreHistoryEntry(historyStack.undo());
        return;
      }
      if ((event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey)) && historyStack.canRedo()) {
        event.preventDefault();
        restoreHistoryEntry(historyStack.redo());
        return;
      }
    }
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === '?' && !inEditable && dom.dialog && !dom.dialog.open) {
      event.preventDefault();
      dom.dialog.showModal();
    }
  });

  if (typeof parseHashState === 'function') {
    window.addEventListener('hashchange', () => {
      const fromHash = parseHashState();
      if (!fromHash) return;
      applyExternalState(fromHash, { persist: false, pushToHistory: true, historyLabel: 'hash-load' });
    });
  }

  window.addEventListener('error', () => {
    if (dom.errorBanner) dom.errorBanner.hidden = false;
  });
  window.addEventListener('unhandledrejection', () => {
    if (dom.errorBanner) dom.errorBanner.hidden = false;
  });

  globalThis.webAppCanReload = () => !hasAnyDraft();

  translate();

  return Object.freeze({
    getState: () => clonePlain(state),
    getDrafts: () => clonePlain(drafts),
    getLang,
    applyExternalState,
    applyMutation,
    render,
    translate,
    showToast
  });
}

export { formatCsvCell, serializeCsvWithBom };
