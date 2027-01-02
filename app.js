'use strict';

const el = id => document.getElementById(id);
const langStorageKey = 'vn-vat-invoice.language';
const language = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
const toastText = el('toastText');
const undoBtn = el('undoBtn');
const undoStepBtn = el('undoStepBtn');
const redoStepBtn = el('redoStepBtn');
const storageBanner = el('storageBanner');
const recoverStorageBtn = el('recoverStorageBtn');
const resultCard = el('resultCard');
const amountInput = el('amountInput');
const amountDownBtn = el('amountDown');
const amountUpBtn = el('amountUp');
const amountError = el('amountError');
const copySummaryBtn = el('copySummary');
const exportCsvBtn = el('exportCsvBtn');
const printBtn = el('printBtn');
const resetBtn = el('resetBtn');
const copyFallbackBox = el('copyFallbackBox');
const copyFallbackArea = el('copyFallbackArea');
const closeCopyFallbackBtn = el('closeCopyFallbackBtn');

const DEFAULT_V2_STATE = Object.freeze({
  schemaVersion: 2,
  period: '2027',
  mode: 'vat',
  amount: '10000000',
  vatRate: 10,
  vatDir: 'excl',
  hkdSector: 'goods',
  hkdDir: 'gross',
  hkdRelief: false
});

// P1-02B: Both validateV2 and v2ToConfig use the exact same strict parser `parseAmountMinorStrict`!
function isValidV2State(s) {
  if (!s || typeof s !== 'object' || s.schemaVersion !== 2) return false;
  if (s.period !== undefined && s.period !== '2027' && s.period !== '2026') return false;
  if (s.mode !== 'vat' && s.mode !== 'hkd') return false;
  if (!VAT_RATES.includes(Number(s.vatRate))) return false;
  if (s.vatDir !== 'excl' && s.vatDir !== 'incl') return false;
  if (!Object.hasOwn(HKD_SECTORS, s.hkdSector)) return false;
  if (s.hkdDir !== 'gross' && s.hkdDir !== 'net') return false;
  if (typeof s.hkdRelief !== 'boolean') return false;
  return parseAmountMinorStrict(s.amount).ok;
}

function v2ToConfig(v2) {
  const amtCheck = parseAmountMinorStrict(v2?.amount);
  return normalizeConfig({
    period: v2?.period,
    mode: v2?.mode,
    amount: amtCheck.ok ? amtCheck.value : Number(DEFAULT_V2_STATE.amount),
    vatRate: Number(v2?.vatRate),
    vatDir: v2?.vatDir,
    hkdSector: v2?.hkdSector,
    hkdDir: v2?.hkdDir,
    hkdRelief: Boolean(v2?.hkdRelief)
  });
}

function configToV2(cfg) {
  return {
    schemaVersion: 2,
    period: cfg.period === '2026' ? '2026' : '2027',
    mode: cfg.mode,
    amount: String(cfg.amount),
    vatRate: cfg.vatRate,
    vatDir: cfg.vatDir,
    hkdSector: cfg.hkdSector,
    hkdDir: cfg.hkdDir,
    hkdRelief: Boolean(cfg.hkdRelief)
  };
}

const storageCtrl = CalculatorKit.createRevisionSafeStorage({
  appId: 'vn-vat-invoice',
  defaultState: DEFAULT_V2_STATE,
  validateV2: isValidV2State,
  transformV1ToV2(v1) {
    if (!v1 || typeof v1 !== 'object') return null;
    const amtCheck = parseAmountMinorStrict(v1.amount);
    if (!amtCheck.ok) return null;
    const cfg = normalizeConfig({ ...v1, amount: amtCheck.value });
    return configToV2(cfg);
  },
  projectV2ToV1(v2) {
    if (!isValidV2State(v2)) return { lossless: false, v1State: null };
    const cfg = v2ToConfig(v2);
    return {
      lossless: true,
      v1State: {
        schemaVersion: 1,
        ...cfg
      }
    };
  }
});

const initialLoad = storageCtrl.load();
let state = v2ToConfig(initialLoad.state);
// P1-01: Keep rawAmount strictly separate from validated state so toggling rate/mode/dir/relief NEVER resurrects a stale answer!
let rawAmount = String(state.amount);
let lastEval = null;
let lastResetUndoSnapshot = null;
let storageBannerMode = initialLoad.needsRecovery ? initialLoad.status : null;
let inspectedOrphanLockRaw = null;
let toastTimer = 0;

const historyStack = CalculatorKit.createHistoryStack({
  limit: 50,
  initial: { ...state, rawAmount }
});

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(langStorageKey)); } catch {}
el('version').textContent = RELEASE;
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function syncStorageBannerUi() {
  if (!storageBanner) return;
  const t = messages[currentLang()];
  if (!storageBannerMode) {
    storageBanner.hidden = true;
    return;
  }
  storageBanner.hidden = false;
  const msgSpan = storageBanner.querySelector('span');
  if (storageBannerMode === 'orphan-lock-confirm') {
    if (msgSpan) msgSpan.textContent = t.orphanLockConfirmMsg;
    if (recoverStorageBtn) {
      recoverStorageBtn.hidden = false;
      recoverStorageBtn.textContent = t.orphanLockConfirmBtn;
    }
    return;
  }
  const isExternalConflict =
    storageBannerMode === 'external-tab-conflict' ||
    storageBannerMode === 'external-tab-cleared' ||
    storageBannerMode === 'concurrent-write-locked';
  if (isExternalConflict) {
    if (msgSpan) msgSpan.textContent = t.storageConflictMsg;
    if (recoverStorageBtn) {
      recoverStorageBtn.hidden = false;
      recoverStorageBtn.textContent = t.storageReloadBtn;
    }
  } else if (storageBannerMode === 'unsupported-future-schema-preserved') {
    // P0-01: Never overwrite future v3+ schema from a v2 tab!
    if (msgSpan) msgSpan.textContent = t.storageRecoveryMsg;
    if (recoverStorageBtn) recoverStorageBtn.hidden = true;
  } else {
    if (msgSpan) msgSpan.textContent = t.storageRecoveryMsg;
    if (recoverStorageBtn) {
      recoverStorageBtn.hidden = false;
      recoverStorageBtn.textContent = t.storageRecoverBtn;
    }
  }
}

if (recoverStorageBtn) {
  recoverStorageBtn.onclick = async () => {
    if (storageBannerMode === 'concurrent-write-locked') {
      // P1-A Step 1: Normal button ONLY reloads latest data (NEVER blindly deletes an active foreign lock!).
      if (storageCtrl.hasWebLocks()) {
        // Under native Web Locks exclusivity, waiting on Web Lock safely clears only proven dead orphan locks
        const unlocked = await storageCtrl.unlockOrphanLockAsync();
        storageBannerMode = unlocked.needsRecovery ? unlocked.status : null;
        state = v2ToConfig(unlocked.state);
      } else {
        const reloaded = storageCtrl.reloadFromExternal();
        state = v2ToConfig(reloaded.state);
        const remainingLock = storageCtrl.inspectLockRaw();
        if (remainingLock !== null) {
          // Foreign lock still present in non-Web-Locks environment: require explicit Step-2 confirmation that other tabs are closed!
          inspectedOrphanLockRaw = remainingLock;
          storageBannerMode = 'orphan-lock-confirm';
        } else {
          inspectedOrphanLockRaw = null;
          storageBannerMode = reloaded.needsRecovery ? reloaded.status : null;
        }
      }
      rawAmount = String(state.amount);
      amountInput.value = rawAmount;
      lastResetUndoSnapshot = null;
      CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
      historyStack.clear({ ...state, rawAmount });
      syncStorageBannerUi();
      render();
      return;
    }
    if (storageBannerMode === 'orphan-lock-confirm') {
      // P1-A Step 2: User explicitly confirmed other tabs are closed; unlock ONLY if lock matches the inspected snapshot!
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
      state = v2ToConfig(unlocked.state);
      rawAmount = String(state.amount);
      amountInput.value = rawAmount;
      lastResetUndoSnapshot = null;
      CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
      historyStack.clear({ ...state, rawAmount });
      syncStorageBannerUi();
      render();
      return;
    }
    if (
      storageBannerMode === 'external-tab-conflict' ||
      storageBannerMode === 'external-tab-cleared'
    ) {
      const reloaded = storageCtrl.reloadFromExternal();
      storageBannerMode = reloaded.needsRecovery ? reloaded.status : null;
      state = v2ToConfig(reloaded.state);
      rawAmount = String(state.amount);
      amountInput.value = rawAmount;
      lastResetUndoSnapshot = null;
      CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
      historyStack.clear({ ...state, rawAmount });
      syncStorageBannerUi();
      render();
      return;
    }
    const rec = await storageCtrl.recoverToDefaultsAsync({ allowOverwriteFutureSchema: false });
    if (rec.reason === 'external-tab-recovered' && rec.externalState) {
      // P0-01B: Another tab already repaired storage and saved valid data; adopt it instead of clobbering!
      storageBannerMode = null;
      state = v2ToConfig(rec.externalState);
      rawAmount = String(state.amount);
      amountInput.value = rawAmount;
      lastResetUndoSnapshot = null;
      CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
      historyStack.clear({ ...state, rawAmount });
      syncStorageBannerUi();
      render();
      return;
    }
    if (!rec.recovered) {
      storageBannerMode = rec.reason;
      syncStorageBannerUi();
      return;
    }
    storageBannerMode = null;
    state = v2ToConfig(rec.state);
    rawAmount = String(state.amount);
    amountInput.value = rawAmount;
    lastResetUndoSnapshot = null;
    CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
    historyStack.clear({ ...state, rawAmount });
    syncStorageBannerUi();
    if (rec.mirrorSaved === false) {
      showToast(messages[currentLang()].mirrorSyncWarn, { durationMs: 3200 });
    }
    render();
  };
}

function syncHistoryButtons() {
  if (undoStepBtn) undoStepBtn.disabled = !historyStack.canUndo();
  if (redoStepBtn) redoStepBtn.disabled = !historyStack.canRedo();
}

let persistSeq = 0;
function persistValidConfig(cfg) {
  const seq = ++persistSeq;
  return storageCtrl.saveAsync(configToV2(cfg)).then(saveRes => {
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
        showToast(messages[currentLang()].mirrorSyncWarn, { durationMs: 3200 });
      }
    }
    return saveRes;
  });
}

function isAmountInputDomValid() {
  if (!amountInput || !amountInput.validity) return true;
  if (amountInput.validity.badInput) return false;
  return true;
}

// P1-01: Unified mutation entry point that NEVER discards an invalid rawAmount on option toggles!
function applyUserMutation({
  nextOptions = null,
  nextRawAmount = undefined,
  pushHistory = true,
  mergeKey = null,
  syncInputDom = true,
  clearResetUndo = true
} = {}) {
  if (clearResetUndo) {
    lastResetUndoSnapshot = null;
    if (undoBtn) undoBtn.hidden = true;
    if (toast) toast.classList.remove('has-action');
  }
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);

  if (nextOptions) {
    state = normalizeConfig({ ...state, ...nextOptions, amount: state.amount });
  }
  if (nextRawAmount !== undefined) {
    rawAmount = String(nextRawAmount);
    if (syncInputDom) {
      amountInput.value = rawAmount;
    }
  }

  const domOk = nextRawAmount !== undefined ? true : isAmountInputDomValid();
  const parsedAmt = domOk ? parseAmountMinorStrict(rawAmount) : { ok: false };

  if (parsedAmt.ok) {
    state = normalizeConfig({ ...state, amount: parsedAmt.value });
    if (pushHistory) {
      historyStack.push({ ...state, rawAmount }, 'edit', { mergeKey });
    }
    persistValidConfig(state);
    if (syncInputDom && document.activeElement !== amountInput) {
      amountInput.value = rawAmount;
    }
  } else if (pushHistory) {
    // Even if user changes mode/rate while amount is invalid, keep rawAmount untouched & do NOT overwrite persisted valid state!
    historyStack.push({ ...state, rawAmount }, 'draft-invalid', { mergeKey });
  }

  syncHistoryButtons();
  render();
}

function showToast(message, options = {}) {
  if (!toast || !toastText) return;
  const durationMs = options.durationMs ?? 1900;
  clearTimeout(toastTimer);
  toastText.textContent = String(message ?? '');
  if (options.canUndo && undoBtn) {
    undoBtn.hidden = false;
    toast.classList.add('has-action');
  } else if (undoBtn) {
    undoBtn.hidden = true;
    toast.classList.remove('has-action');
  }
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show', 'has-action');
    if (undoBtn) undoBtn.hidden = true;
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

function formatVnd(amount) {
  return Math.round(amount).toLocaleString('en-US') + ' ₫';
}

function formatShortVnd(amount, code) {
  if (amount >= 1_000_000_000) {
    const val = +(amount / 1_000_000_000).toFixed(2);
    return val + (code === 'vi' ? ' tỷ' : 'B VND');
  }
  if (amount >= 1_000_000) {
    const val = +(amount / 1_000_000).toFixed(2);
    return val + (code === 'vi' ? ' triệu' : 'M VND');
  }
  if (amount >= 1_000) {
    const val = +(amount / 1_000).toFixed(1);
    return val + (code === 'vi' ? ' nghìn' : 'k VND');
  }
  return amount + ' ₫';
}

function updateLawNotice() {
  const banner = el('lawWarning');
  banner.hidden = !needsLawReview();
  banner.textContent = currentLang() === 'en'
    ? 'Review due. Check the latest official guidance before using these estimates.'
    : 'Đã đến hạn rà soát. Hãy kiểm tra thông báo chính thức mới nhất trước khi dùng kết quả.';
  for (const node of document.querySelectorAll('.law-source')) {
    node.textContent = LAW_META.taxYear + ' · ' + LAW_META.authority + ' (≤ ' + LAW_META.reviewDue + ')';
    node.title = LAW_META.officialUrl;
  }
}
document.addEventListener('visibilitychange', updateLawNotice);
window.addEventListener('pageshow', updateLawNotice);

function translate() {
  updateLawNotice();
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = 'ltr';
  document.title = t.appTitle;
  el('appTitle').textContent = t.appTitle;
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) {
    const node = el(id);
    if (node) node.setAttribute('aria-label', t[id]);
  }
  if (undoStepBtn) undoStepBtn.setAttribute('aria-label', t.undoAction);
  if (redoStepBtn) redoStepBtn.setAttribute('aria-label', t.redoAction);
  if (exportCsvBtn) exportCsvBtn.setAttribute('aria-label', t.exportCsvAria);
  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (Object.hasOwn(t, key)) node.textContent = t[key];
  }
  const moreApps = el('moreApps');
  if (moreApps) moreApps.setAttribute('aria-label', t.moreAppsAria);
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'vn-vat-invoice', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  syncStorageBannerUi();
  render();
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(langStorageKey, choice);
    else localStorage.removeItem(langStorageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => { if (!choice) translate(); });
el('help').onclick = () => dialog.showModal();

const shareBtn = el('share');
if (shareBtn) {
  shareBtn.onclick = async () => {
    const code = currentLang();
    const t = messages[code];
    const url = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : '';
    const title = document.title;
    const summary = url ? `${title} — ${url}` : title;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(url ? { title, text: title, url } : { title, text: title });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const copyRes = await CalculatorKit.copyTextWithFallback(summary);
    showToast(copyRes.ok ? t.shareCopied : t.shareFailed);
  };
}

function sectorName(sector, t) {
  if (sector === 'prod') return t.sectorProd;
  if (sector === 'service') return t.sectorService;
  return t.sectorGoods;
}

function setRetractedUi(retracted, errorText = '') {
  amountInput.setAttribute('aria-invalid', String(retracted));
  if (amountError) {
    amountError.hidden = !retracted;
    if (retracted && errorText) amountError.textContent = errorText;
  }
  if (resultCard) resultCard.hidden = retracted;
  if (copySummaryBtn) copySummaryBtn.disabled = retracted;
  if (exportCsvBtn) exportCsvBtn.disabled = retracted;
  if (printBtn) printBtn.disabled = retracted;
  if (amountDownBtn) amountDownBtn.disabled = retracted;
  if (amountUpBtn) amountUpBtn.disabled = retracted;
  if (retracted) {
    CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  }
}

function render() {
  const code = currentLang();
  const t = messages[code];

  for (const btn of document.querySelectorAll('[data-mode]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.mode === state.mode));
  }
  for (const btn of document.querySelectorAll('[data-period]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.period === state.period));
  }

  const isHistorical = state.period === '2026';
  const isHkd = state.mode === 'hkd';
  el('vatGroup').hidden = isHkd;
  el('hkdGroup').hidden = !isHkd;
  el('bdCell4').hidden = !isHkd;
  el('breakdownGrid').classList.toggle('four-cols', isHkd);
  el('thresholdHint').hidden = !isHkd;

  const dirA = el('dirBtnA');
  const dirB = el('dirBtnB');
  if (isHkd) {
    dirA.textContent = t.dirHkdGross;
    dirB.textContent = t.dirHkdNet;
    dirA.setAttribute('aria-pressed', String(state.hkdDir === 'gross'));
    dirB.setAttribute('aria-pressed', String(state.hkdDir === 'net'));
  } else {
    dirA.textContent = t.dirVatExcl;
    dirB.textContent = t.dirVatIncl;
    dirA.setAttribute('aria-pressed', String(state.vatDir === 'excl'));
    dirB.setAttribute('aria-pressed', String(state.vatDir === 'incl'));
  }

  for (const btn of document.querySelectorAll('[data-vat]')) {
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.vat) === state.vatRate));
  }
  for (const btn of document.querySelectorAll('[data-sector]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.sector === state.hkdSector));
  }

  const effectiveRelief = isHistorical && state.hkdRelief;
  const goodsRates = getHkdRates('goods', effectiveRelief, state.period);
  const prodRates = getHkdRates('prod', effectiveRelief, state.period);
  const servRates = getHkdRates('service', effectiveRelief, state.period);
  el('sectorRateGoods').textContent = goodsRates.totalPct.toFixed(1) + '%';
  el('sectorRateProd').textContent = prodRates.totalPct.toFixed(1) + '%';
  el('sectorRateService').textContent = servRates.totalPct.toFixed(1) + '%';
  el('sectorSubGoods').textContent = effectiveRelief ? t.sectorGoodsRelief : t.sectorGoodsSub;
  el('sectorSubProd').textContent = effectiveRelief ? t.sectorProdRelief : t.sectorProdSub;
  el('sectorSubService').textContent = effectiveRelief ? t.sectorServiceRelief : t.sectorServiceSub;
  const reliefBtn = el('hkdReliefBtn');
  reliefBtn.disabled = !isHistorical;
  reliefBtn.setAttribute('aria-pressed', String(effectiveRelief));
  const reliefSpan = reliefBtn.querySelector('span');
  if (reliefSpan) {
    reliefSpan.textContent = isHistorical ? t.hkdReliefLabel : t.hkdReliefExpiredLabel;
  }

  // Evaluate rawAmount strictly via CalculatorKit — NEVER bypass rawAmount!
  const domOk = isAmountInputDomValid();
  const parsedAmt = domOk ? parseAmountMinorStrict(rawAmount) : { ok: false };
  for (const btn of document.querySelectorAll('[data-preset]')) {
    btn.setAttribute('aria-pressed', String(parsedAmt.ok && Number(btn.dataset.preset) === parsedAmt.value));
  }

  if (!parsedAmt.ok) {
    lastEval = null;
    setRetractedUi(true, t.amountInvalidHint);
    el('amountEquiv').textContent = '0–1,000,000,000,000 VND · Δ 1';
    syncHistoryButtons();
    return;
  }

  const evalDateForPeriod = isHistorical ? TAX_PERIODS['2026'] : undefined;
  const strictCheck = evaluateStrictRaw({ ...state, amount: String(parsedAmt.value), evaluationDate: evalDateForPeriod });
  if (!strictCheck.evalRes.actionsAllowed || !strictCheck.evalRes.snapshot) {
    lastEval = null;
    const msg = strictCheck.evalRes.status === 'notApplicable' ? t.dateNotApplicableHint : t.amountInvalidHint;
    setRetractedUi(true, msg);
    el('amountEquiv').textContent = '0–1,000,000,000,000 VND · Δ 1';
    syncHistoryButtons();
    return;
  }

  state = normalizeConfig({ ...state, amount: parsedAmt.value });
  const evalRes = evaluateCalculation(state, { evaluationDate: strictCheck.dateCtx.evaluationDate });
  lastEval = evalRes;
  setRetractedUi(false);

  el('traceRuleVal').textContent = evalRes.snapshot.ruleSetId + ' · ' + evalRes.snapshot.evaluationDate;
  const statusPill = el('statusPill');
  statusPill.classList.toggle('is-historical', isHistorical);

  if (!isHkd) {
    const v = evalRes.vat;
    el('heroLabel').textContent = v.direction === 'excl' ? t.heroVatExcl : t.heroVatIncl;
    statusPill.textContent = v.ratePct === 8
      ? t.pillVat8
      : v.ratePct === 10
        ? (isHistorical ? t.pillVat10Hist : t.pillVat10)
        : t.pillVat5;
    el('heroOutput').textContent = formatVnd(v.direction === 'excl' ? v.total : v.preTax);
    el('heroSub').textContent = t.heroSubVat
      .replaceAll('{rate}', String(v.ratePct))
      .replaceAll('{vat}', formatVnd(v.vat));

    el('bdLabel1').textContent = t.bdPreTax;
    el('bdVal1').textContent = formatVnd(v.preTax);
    el('bdLabel2').textContent = t.bdVat.replaceAll('{rate}', String(v.ratePct));
    el('bdVal2').textContent = formatVnd(v.vat);
    el('bdLabel3').textContent = t.bdTotal;
    el('bdVal3').textContent = formatVnd(v.total);

    el('traceFormulaVal').textContent = v.direction === 'excl'
      ? `VAT = round(preTax × ${v.ratePct} / 100)`
      : `preTax = round(total × 100 / ${100 + v.ratePct}); VAT = total − preTax`;
  } else {
    const h = evalRes.hkd;
    const sName = sectorName(h.sector, t);
    el('heroLabel').textContent = h.direction === 'gross' ? t.heroHkdGross : t.heroHkdNet;
    el('statusPill').textContent = t.pillHkd
      .replaceAll('{sector}', sName)
      .replaceAll('{pct}', String(h.totalPct));
    el('heroOutput').textContent = formatVnd(h.direction === 'gross' ? h.totalTax : h.gross);
    if (h.direction === 'gross') {
      el('heroSub').textContent = t.heroSubHkdGross
        .replaceAll('{net}', formatVnd(h.net))
        .replaceAll('{pct}', String(h.totalPct));
    } else {
      el('heroSub').textContent = t.heroSubHkdNet
        .replaceAll('{pct}', String(h.totalPct))
        .replaceAll('{tax}', formatVnd(h.totalTax))
        .replaceAll('{net}', formatVnd(h.net));
    }

    el('bdLabel1').textContent = t.bdGross;
    el('bdVal1').textContent = formatVnd(h.gross);
    el('bdLabel2').textContent = t.bdHkdVat.replaceAll('{pct}', String(h.vatPct));
    el('bdVal2').textContent = formatVnd(h.vat);
    el('bdLabel3').textContent = t.bdHkdPit.replaceAll('{pct}', String(h.pitPct));
    el('bdVal3').textContent = formatVnd(h.pit);
    el('bdLabel4').textContent = t.bdNetKept;
    el('bdVal4').textContent = formatVnd(h.net);

    const hint = el('thresholdHint');
    const annualStr = formatVnd(h.annualized);
    const tpl = h.below2026ThresholdMonthly
      ? t.thresholdUnder
      : (h.above2027PitChoiceCapMonthly ? t.thresholdOver10B : t.thresholdOver);
    hint.textContent = tpl.replaceAll('{annual}', annualStr);
    hint.classList.toggle('is-over', !h.below2026ThresholdMonthly);

    el('traceFormulaVal').textContent = h.direction === 'gross'
      ? `VAT = round(gross × ${h.vatPct}%), PIT = round(gross × ${h.pitPct}%)`
      : `min gross : gross − round(VAT ${h.vatPct}%) − round(PIT ${h.pitPct}%) ≥ net`;
  }

  if (document.activeElement !== amountInput) {
    amountInput.value = rawAmount;
  }
  el('amountEquiv').textContent = state.amount < 1000 ? formatVnd(state.amount) : t.amountEquiv
    .replaceAll('{vnd}', Math.round(state.amount).toLocaleString('en-US'))
    .replaceAll('{short}', formatShortVnd(state.amount, code));
  syncHistoryButtons();
}

function buildSummaryText(evalRes, t) {
  const periodLabel = state.period === '2026' ? '2025–2026' : '2027';
  if (state.mode === 'vat') {
    const v = evalRes.vat;
    return t.summaryVatTemplate
      .replaceAll('{period}', periodLabel)
      .replaceAll('{rate}', String(v.ratePct))
      .replaceAll('{dir}', v.direction === 'excl' ? t.dirVatExcl : t.dirVatIncl)
      .replaceAll('{preTax}', formatVnd(v.preTax))
      .replaceAll('{vat}', formatVnd(v.vat))
      .replaceAll('{total}', formatVnd(v.total));
  }
  const h = evalRes.hkd;
  return t.summaryHkdTemplate
    .replaceAll('{period}', periodLabel)
    .replaceAll('{sector}', sectorName(h.sector, t))
    .replaceAll('{pct}', String(h.totalPct))
    .replaceAll('{gross}', formatVnd(h.gross))
    .replaceAll('{vatPct}', String(h.vatPct))
    .replaceAll('{vat}', formatVnd(h.vat))
    .replaceAll('{pitPct}', String(h.pitPct))
    .replaceAll('{pit}', formatVnd(h.pit))
    .replaceAll('{totalTax}', formatVnd(h.totalTax))
    .replaceAll('{net}', formatVnd(h.net)) + '\n' + el('thresholdHint').textContent;
}

function buildLocalizedCsvRows(evalRes, t) {
  const rows = [
    [{ kind: 'text', value: 'Item' }, { kind: 'text', value: 'Amount' }, { kind: 'text', value: 'Currency' }]
  ];
  if (state.mode === 'vat') {
    const v = evalRes.vat;
    rows.push([{ kind: 'text', value: t.bdPreTax }, { kind: 'validated-number', minor: BigInt(v.preTax), digits: 0 }, { kind: 'text', value: 'VND' }]);
    rows.push([{ kind: 'text', value: t.bdVat.replaceAll('{rate}', String(v.ratePct)) }, { kind: 'validated-number', minor: BigInt(v.vat), digits: 0 }, { kind: 'text', value: 'VND' }]);
    rows.push([{ kind: 'text', value: t.bdTotal }, { kind: 'validated-number', minor: BigInt(v.total), digits: 0 }, { kind: 'text', value: 'VND' }]);
  } else {
    const h = evalRes.hkd;
    rows.push([{ kind: 'text', value: t.bdGross }, { kind: 'validated-number', minor: BigInt(h.gross), digits: 0 }, { kind: 'text', value: 'VND' }]);
    rows.push([{ kind: 'text', value: t.bdHkdVat.replaceAll('{pct}', String(h.vatPct)) }, { kind: 'validated-number', minor: BigInt(h.vat), digits: 0 }, { kind: 'text', value: 'VND' }]);
    rows.push([{ kind: 'text', value: t.bdHkdPit.replaceAll('{pct}', String(h.pitPct)) }, { kind: 'validated-number', minor: BigInt(h.pit), digits: 0 }, { kind: 'text', value: 'VND' }]);
    rows.push([{ kind: 'text', value: t.bdNetKept }, { kind: 'validated-number', minor: BigInt(h.net), digits: 0 }, { kind: 'text', value: 'VND' }]);
  }
  return rows;
}

// Event wiring (P1-01: Option toggles pass nextOptions ONLY, preserving rawAmount untouched!)
for (const btn of document.querySelectorAll('[data-mode]')) {
  btn.onclick = () => applyUserMutation({ nextOptions: { mode: btn.dataset.mode } });
}

for (const btn of document.querySelectorAll('[data-period]')) {
  btn.onclick = () => {
    const nextPeriod = btn.dataset.period === '2026' ? '2026' : '2027';
    const nextOpts = { period: nextPeriod };
    if (nextPeriod === '2027') {
      if (state.vatRate === 8) nextOpts.vatRate = 10;
      nextOpts.hkdRelief = false;
    }
    applyUserMutation({ nextOptions: nextOpts });
  };
}

for (const btn of document.querySelectorAll('[data-dir]')) {
  btn.onclick = () => {
    const pick = btn.dataset.dir;
    if (state.mode === 'hkd') {
      applyUserMutation({ nextOptions: { hkdDir: pick === 'b' ? 'net' : 'gross' } });
    } else {
      applyUserMutation({ nextOptions: { vatDir: pick === 'b' ? 'incl' : 'excl' } });
    }
  };
}

for (const btn of document.querySelectorAll('[data-vat]')) {
  btn.onclick = () => {
    const rate = Number(btn.dataset.vat);
    const nextOpts = { vatRate: rate };
    if (rate === 8 && state.period !== '2026') {
      nextOpts.period = '2026';
    }
    applyUserMutation({ nextOptions: nextOpts });
  };
}

for (const btn of document.querySelectorAll('[data-sector]')) {
  btn.onclick = () => applyUserMutation({ nextOptions: { hkdSector: btn.dataset.sector } });
}

el('hkdReliefBtn').onclick = () => {
  if (state.period !== '2026') return;
  applyUserMutation({ nextOptions: { hkdRelief: !state.hkdRelief } });
};

amountDownBtn.onclick = () => {
  const parsed = parseAmountMinorStrict(rawAmount);
  if (!parsed.ok) return;
  const next = Math.max(0, parsed.value - 500_000);
  applyUserMutation({ nextRawAmount: String(next) });
};

amountUpBtn.onclick = () => {
  const parsed = parseAmountMinorStrict(rawAmount);
  if (!parsed.ok) return;
  const next = Math.min(MAX_VND, parsed.value + 500_000);
  applyUserMutation({ nextRawAmount: String(next) });
};

amountInput.oninput = () => {
  const badDom = amountInput.validity && amountInput.validity.badInput;
  const raw = badDom ? '__BAD_INPUT__' : amountInput.value;
  applyUserMutation({
    nextRawAmount: raw,
    mergeKey: 'amount-typing',
    syncInputDom: false
  });
};

for (const btn of document.querySelectorAll('[data-preset]')) {
  btn.onclick = () => {
    applyUserMutation({ nextRawAmount: String(Number(btn.dataset.preset)) });
  };
}

function restoreHistoryEntry(entry) {
  if (!entry) return;
  lastResetUndoSnapshot = null;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  state = normalizeConfig(entry);
  rawAmount = entry.rawAmount !== undefined ? String(entry.rawAmount) : String(state.amount);
  amountInput.value = rawAmount === '__BAD_INPUT__' ? '' : rawAmount;
  const parsed = rawAmount === '__BAD_INPUT__' ? { ok: false } : parseAmountMinorStrict(rawAmount);
  if (parsed.ok) {
    state = normalizeConfig({ ...state, amount: parsed.value });
    persistValidConfig(state);
  }
  render();
}

if (undoStepBtn) {
  undoStepBtn.onclick = () => restoreHistoryEntry(historyStack.undo());
}

if (redoStepBtn) {
  redoStepBtn.onclick = () => restoreHistoryEntry(historyStack.redo());
}

copySummaryBtn.onclick = async () => {
  if (!lastEval || !lastEval.snapshot) return;
  const expectedRevision = lastEval.snapshot.revision;
  const code = currentLang();
  const t = messages[code];
  const text = buildSummaryText(lastEval, t);
  const res = await CalculatorKit.copyTextWithFallback(text, {
    fallbackContainer: copyFallbackBox,
    fallbackTextarea: copyFallbackArea,
    isCurrentRevision: () => Boolean(lastEval?.snapshot && lastEval.snapshot.revision === expectedRevision)
  });
  if (res.method === 'stale-revision-aborted') return;
  showToast(res.ok ? t.copied : t.copyFallback);
};

if (closeCopyFallbackBtn) {
  closeCopyFallbackBtn.onclick = () => {
    CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  };
}

if (exportCsvBtn) {
  exportCsvBtn.onclick = () => {
    if (!lastEval || !lastEval.snapshot) return;
    const t = messages[currentLang()];
    const rows = buildLocalizedCsvRows(lastEval, t);
    const out = CalculatorKit.downloadCsvSnapshot(rows, `vn-vat-invoice-${lastEval.snapshot.evaluationDate}.csv`);
    if (out.ok) showToast(t.csvExported);
  };
}

let traceWasOpenBeforePrint = false;
let printSessionActive = false;
function preparePrintSheet() {
  const traceEl = el('formulaTrace');
  if (!printSessionActive) {
    traceWasOpenBeforePrint = Boolean(traceEl?.open);
    printSessionActive = true;
  }
  if (!lastEval || !lastEval.snapshot) {
    if (resultCard) resultCard.hidden = true;
    return false;
  }
  if (traceEl) traceEl.open = true;
  const meta = el('printMeta');
  if (meta) {
    meta.textContent = `${lastEval.snapshot.ruleSetId} · ${lastEval.snapshot.evaluationDate} · ${LAW_META.authority}`;
  }
  return true;
}

function restoreAfterPrintSheet() {
  if (!printSessionActive) return;
  const traceEl = el('formulaTrace');
  if (traceEl && !traceWasOpenBeforePrint) traceEl.open = false;
  printSessionActive = false;
}

window.addEventListener('beforeprint', preparePrintSheet);
window.addEventListener('afterprint', restoreAfterPrintSheet);

if (printBtn) {
  printBtn.onclick = () => {
    if (!lastEval || !lastEval.snapshot) return;
    CalculatorKit.triggerGuardedPrint(
      { actionsAllowed: true, snapshot: lastEval.snapshot },
      () => { preparePrintSheet(); }
    );
    restoreAfterPrintSheet();
  };
}

resetBtn.onclick = () => {
  const previousSnapshot = { ...state, rawAmount };
  const freshCfg = v2ToConfig(DEFAULT_V2_STATE);
  applyUserMutation({
    nextOptions: freshCfg,
    nextRawAmount: String(freshCfg.amount),
    clearResetUndo: false
  });
  lastResetUndoSnapshot = previousSnapshot;
  showToast(messages[currentLang()].resetDone, { durationMs: 4200, canUndo: true });
};

undoBtn.onclick = () => {
  if (!lastResetUndoSnapshot) return;
  const toRestore = lastResetUndoSnapshot;
  lastResetUndoSnapshot = null;
  historyStack.push(toRestore, 'undo-reset');
  restoreHistoryEntry(toRestore);
  clearTimeout(toastTimer);
  toast.classList.remove('show', 'has-action');
  undoBtn.hidden = true;
  if (typeof toast.hidePopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
  }
};

document.addEventListener('keydown', event => {
  const tag = document.activeElement?.tagName;
  const inEditable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (inEditable) return;
    if (!dialog.open) {
      event.preventDefault();
      dialog.showModal();
    }
    return;
  }

  if (!inEditable && !dialog.open && (event.ctrlKey || event.metaKey) && !event.altKey) {
    const k = event.key.toLowerCase();
    if (k === 'z' && !event.shiftKey) {
      if (historyStack.canUndo()) {
        event.preventDefault();
        undoStepBtn?.click();
      }
    } else if ((k === 'z' && event.shiftKey) || k === 'y') {
      if (historyStack.canRedo()) {
        event.preventDefault();
        redoStepBtn?.click();
      }
    }
  }
});

window.addEventListener('error', () => {
  showToast('Unexpected error. Use Reset if display looks wrong.', { durationMs: 3000 });
});
window.addEventListener('unhandledrejection', () => {
  showToast('Unexpected error. Use Reset if display looks wrong.', { durationMs: 3000 });
});

amountInput.value = rawAmount;
translate();

/* taione-share-result-v1 */
;(function () {
  if (typeof document === 'undefined' || typeof window === 'undefined' || typeof document.getElementById !== 'function') return;
  function getFields() {
    var form = (document.querySelector && (document.querySelector('main form') || document.querySelector('form') || document.querySelector('main'))) || document.body;
    if (!form || typeof form.querySelectorAll !== 'function') return [];
    var out = [];
    var nodes = form.querySelectorAll('input, select');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el || !el.id || el.id === 'langSelect' || el.id === 'manualCopyArea' || el.id === 'manualCopyInput') continue;
      if (el.type === 'hidden' || el.type === 'file' || el.type === 'button' || el.type === 'submit' || el.type === 'reset') continue;
      out.push(el);
    }
    return out;
  }
  function encodeState() {
    var fields = getFields();
    var obj = {};
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      if (el.type === 'checkbox') obj[el.id] = el.checked ? 1 : 0;
      else if (el.type === 'radio') { if (el.checked) obj[el.id] = 1; }
      else if (el.value !== '') obj[el.id] = el.value;
    }
    try { return encodeURIComponent(JSON.stringify(obj)); } catch (_) { return ''; }
  }
  function applyHashState() {
    if (typeof location === 'undefined') return;
    var h = location.hash || '';
    if (h.indexOf('#s=') !== 0) return;
    var raw = h.slice(3);
    if (!raw || raw.length > 4096) return;
    var data;
    try { data = JSON.parse(decodeURIComponent(raw)); } catch (_) { return; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    var fields = getFields();
    var changed = false;
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      if (!Object.prototype.hasOwnProperty.call(data, el.id)) continue;
      var val = data[el.id];
      if (el.type === 'checkbox') {
        el.checked = Boolean(val);
        if (typeof el.dispatchEvent === 'function' && typeof Event === 'function') el.dispatchEvent(new Event('change', { bubbles: true }));
        changed = true;
      } else if (el.type === 'radio') {
        if (val) { el.checked = true; if (typeof el.dispatchEvent === 'function' && typeof Event === 'function') el.dispatchEvent(new Event('change', { bubbles: true })); changed = true; }
      } else if (typeof val === 'string' || typeof val === 'number') {
        el.value = String(val);
        if (typeof el.dispatchEvent === 'function' && typeof Event === 'function') el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
        changed = true;
      }
    }
    if (changed && typeof window.recalc === 'function') { try { window.recalc(); } catch (_) {} }
  }
  function buildSummary() {
    var lines = [document.title || 'TaiOne'];
    for (var i = 0; i < 4; i++) {
      var v = document.getElementById('kpi' + i + 'Val');
      if (!v) continue;
      var txt = (v.textContent || '').trim();
      if (!txt || txt === '—' || txt === '-') continue;
      var card = typeof v.closest === 'function' ? v.closest('.kpi, .kpi-card, .metric, div') : null;
      var lblEl = card && typeof card.querySelector === 'function' ? card.querySelector('.kpi-label, .label, dt, small, span') : null;
      var lbl = lblEl && lblEl !== v ? (lblEl.textContent || '').trim() : '';
      lines.push(lbl ? (lbl + ': ' + txt) : txt);
    }
    if (lines.length === 1 && typeof document.querySelectorAll === 'function') {
      var dts = document.querySelectorAll('main dt');
      for (var j = 0; j < Math.min(4, dts.length); j++) {
        var dd = dts[j].nextElementSibling;
        if (dd && dd.tagName === 'DD' && (dd.textContent || '').trim() && (dd.textContent || '').trim() !== '—') {
          lines.push((dts[j].textContent || '').trim() + ': ' + (dd.textContent || '').trim());
        }
      }
    }
    var isHttp = typeof location !== 'undefined' && /^https?:$/.test(location.protocol || '');
    var url = '';
    if (isHttp) {
      var enc = encodeState();
      url = location.origin + location.pathname + (location.search || '') + (enc ? '#s=' + enc : '');
      lines.push(url);
    }
    return { title: document.title || 'TaiOne', text: lines.join('\n'), url: url };
  }
  function getMsg(key, fallback) {
    var lang = (document.documentElement && document.documentElement.lang) || 'en';
    var M = (typeof messages === 'object' && messages) ? messages : (window.messages || null);
    if (M) {
      var d = M[lang] || M[lang.split('-')[0]] || M.en;
      if (d && d[key]) return d[key];
    }
    return fallback;
  }
  function initShareResult() {
    applyHashState();
    var btn = document.getElementById('shareResultBtn');
    if (!btn || typeof btn.addEventListener !== 'function') return;
    var copyBtn = document.getElementById('copyBtn');
    if (copyBtn && typeof MutationObserver !== 'undefined') {
      try {
        btn.disabled = !!copyBtn.disabled;
        new MutationObserver(function () { btn.disabled = !!copyBtn.disabled; })
          .observe(copyBtn, { attributes: true, attributeFilter: ['disabled'] });
      } catch (_) {}
    }
    btn.addEventListener('click', function () {
      var payload = buildSummary();
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        var shareData = payload.url ? { title: payload.title, text: payload.text, url: payload.url } : { title: payload.title, text: payload.text };
        navigator.share(shareData).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          fallbackCopy(payload.text, btn);
        });
        return;
      }
      fallbackCopy(payload.text, btn);
    });
  }
  function fallbackCopy(text, btn) {
    var orig = btn.textContent;
    var okMsg = getMsg('shareCopied', 'Copied');
    var showOk = function () {
      btn.textContent = okMsg;
      setTimeout(function () { btn.textContent = getMsg('shareResult', orig); }, 1800);
    };
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(showOk).catch(function () { showManual(text); });
    } else {
      showManual(text);
    }
  }
  function showManual(text) {
    var box = document.getElementById('manualCopyBox');
    var area = document.getElementById('manualCopyArea') || document.getElementById('manualCopyInput');
    if (box && area) {
      area.value = text;
      box.hidden = false;
      if (typeof area.focus === 'function') area.focus();
      if (typeof area.select === 'function') area.select();
    }
  }
  try {
    if (document.readyState === 'loading' && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', initShareResult);
    } else {
      initShareResult();
    }
  } catch (_) {}
})();
