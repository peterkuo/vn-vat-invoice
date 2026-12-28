'use strict';

const el = id => document.getElementById(id);
const storageKey = 'vn-vat-invoice.language';
const stateKey = 'vn-vat-invoice.state.v1';
const language = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
const toastText = el('toastText');
const undoBtn = el('undoBtn');

const DEFAULT_STATE = Object.freeze({
  schemaVersion: 1,
  mode: 'vat',
  amount: 10_000_000,
  vatRate: 8,
  vatDir: 'excl',
  hkdSector: 'goods',
  hkdDir: 'gross',
  hkdRelief: false
});

let state = loadState();
let lastUndoSnapshot = null;
let toastTimer = 0;

function showToast(message, options = {}) {
  if (!toast || !toastText) return;
  const durationMs = options.durationMs ?? 1800;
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

function loadState() {
  try {
    const raw = localStorage.getItem(stateKey);
    if (!raw) return normalizeConfig(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return normalizeConfig(DEFAULT_STATE);
    return normalizeConfig(parsed);
  } catch {
    return normalizeConfig(DEFAULT_STATE);
  }
}

function saveState() {
  try {
    localStorage.setItem(stateKey, JSON.stringify({ ...state, schemaVersion: 1 }));
  } catch {
    // Ignore storage quota or private mode restrictions cleanly.
  }
}

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(storageKey)); } catch {}
el('version').textContent = RELEASE;
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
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
    node.textContent = LAW_META.taxYear + ' · ' + LAW_META.authority;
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
  render();
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(storageKey, choice);
    else localStorage.removeItem(storageKey);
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
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(summary);
        showToast(t.shareCopied);
        return;
      } catch {}
    }
    try {
      const area = document.createElement('textarea');
      area.value = summary;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      showToast(ok ? t.shareCopied : t.shareFailed);
    } catch {
      showToast(t.shareFailed);
    }
  };
}

function sectorName(sector, t) {
  if (sector === 'prod') return t.sectorProd;
  if (sector === 'service') return t.sectorService;
  return t.sectorGoods;
}

function render() {
  const code = currentLang();
  const t = messages[code];
  const evalRes = evaluateCalculation(state);
  state = evalRes.config;

  // Mode tabs
  for (const btn of document.querySelectorAll('[data-mode]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.mode === state.mode));
  }

  const isHkd = state.mode === 'hkd';
  el('vatGroup').hidden = isHkd;
  el('hkdGroup').hidden = !isHkd;
  el('bdCell4').hidden = !isHkd;
  el('breakdownGrid').classList.toggle('four-cols', isHkd);
  el('thresholdHint').hidden = !isHkd;

  // Direction button labels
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

  // Rate / Sector active states
  for (const btn of document.querySelectorAll('[data-vat]')) {
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.vat) === state.vatRate));
  }
  for (const btn of document.querySelectorAll('[data-sector]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.sector === state.hkdSector));
  }

  // HKD rates display with or without 20% VAT relief
  const goodsRates = getHkdRates('goods', state.hkdRelief);
  const prodRates = getHkdRates('prod', state.hkdRelief);
  const servRates = getHkdRates('service', state.hkdRelief);
  el('sectorRateGoods').textContent = goodsRates.totalPct.toFixed(1) + '%';
  el('sectorRateProd').textContent = prodRates.totalPct.toFixed(1) + '%';
  el('sectorRateService').textContent = servRates.totalPct.toFixed(1) + '%';
  el('sectorSubGoods').textContent = state.hkdRelief ? t.sectorGoodsRelief : t.sectorGoodsSub;
  el('sectorSubProd').textContent = state.hkdRelief ? t.sectorProdRelief : t.sectorProdSub;
  el('sectorSubService').textContent = state.hkdRelief ? t.sectorServiceRelief : t.sectorServiceSub;
  el('hkdReliefBtn').setAttribute('aria-pressed', String(state.hkdRelief));

  // Hero & Breakdown
  if (!isHkd) {
    const v = evalRes.vat;
    el('heroLabel').textContent = v.direction === 'excl' ? t.heroVatExcl : t.heroVatIncl;
    el('statusPill').textContent = v.ratePct === 8 ? t.pillVat8 : v.ratePct === 10 ? t.pillVat10 : t.pillVat5;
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
  } else {
    const h = evalRes.hkd;
    const sName = sectorName(h.sector, t);
    el('heroLabel').textContent = h.direction === 'gross' ? t.heroHkdGross : t.heroHkdNet;
    el('statusPill').textContent = t.pillHkd
      .replace('{sector}', sName)
      .replace('{pct}', String(h.totalPct));
    el('heroOutput').textContent = formatVnd(h.direction === 'gross' ? h.totalTax : h.gross);
    if (h.direction === 'gross') {
      el('heroSub').textContent = t.heroSubHkdGross
        .replace('{net}', formatVnd(h.net))
        .replace('{pct}', String(h.totalPct));
    } else {
      el('heroSub').textContent = t.heroSubHkdNet
        .replace('{pct}', String(h.totalPct))
        .replace('{tax}', formatVnd(h.totalTax))
        .replace('{net}', formatVnd(h.net));
    }

    el('bdLabel1').textContent = t.bdGross;
    el('bdVal1').textContent = formatVnd(h.gross);
    el('bdLabel2').textContent = t.bdHkdVat.replace('{pct}', String(h.vatPct));
    el('bdVal2').textContent = formatVnd(h.vat);
    el('bdLabel3').textContent = t.bdHkdPit.replace('{pct}', String(h.pitPct));
    el('bdVal3').textContent = formatVnd(h.pit);
    el('bdLabel4').textContent = t.bdNetKept;
    el('bdVal4').textContent = formatVnd(h.net);

    const hint = el('thresholdHint');
    const annualStr = formatVnd(h.annualized);
    hint.textContent = (h.below2026ThresholdMonthly ? t.thresholdUnder : t.thresholdOver)
      .replace('{annual}', annualStr);
    hint.classList.toggle('is-over', !h.below2026ThresholdMonthly);
  }

  // Input sync
  const amountInput = el('amountInput');
  if (document.activeElement !== amountInput) amountInput.value = String(state.amount);
  document.querySelector('.hero-card').hidden = false;
  el('copySummary').disabled = false;
  el('amountEquiv').textContent = state.amount < 1000 ? formatVnd(state.amount) : t.amountEquiv
    .replace('{vnd}', Math.round(state.amount).toLocaleString('en-US'))
    .replace('{short}', formatShortVnd(state.amount, code));
}

// Event wiring
for (const btn of document.querySelectorAll('[data-mode]')) {
  btn.onclick = () => {
    state = normalizeConfig({ ...state, mode: btn.dataset.mode });
    saveState();
    render();
  };
}

for (const btn of document.querySelectorAll('[data-dir]')) {
  btn.onclick = () => {
    const pick = btn.dataset.dir;
    if (state.mode === 'hkd') {
      state = normalizeConfig({ ...state, hkdDir: pick === 'b' ? 'net' : 'gross' });
    } else {
      state = normalizeConfig({ ...state, vatDir: pick === 'b' ? 'incl' : 'excl' });
    }
    saveState();
    render();
  };
}

for (const btn of document.querySelectorAll('[data-vat]')) {
  btn.onclick = () => {
    state = normalizeConfig({ ...state, vatRate: Number(btn.dataset.vat) });
    saveState();
    render();
  };
}

for (const btn of document.querySelectorAll('[data-sector]')) {
  btn.onclick = () => {
    state = normalizeConfig({ ...state, hkdSector: btn.dataset.sector });
    saveState();
    render();
  };
}

el('hkdReliefBtn').onclick = () => {
  state = normalizeConfig({ ...state, hkdRelief: !state.hkdRelief });
  saveState();
  render();
};

function updateAmount(next) {
  state = normalizeConfig({ ...state, amount: next });
  saveState();
  render();
}

el('amountDown').onclick = () => updateAmount(Math.max(0, state.amount - 500_000));
el('amountUp').onclick = () => updateAmount(state.amount + 500_000);
el('amountInput').oninput = () => {
  if (!el('amountInput').validity.valid) {
    document.querySelector('.hero-card').hidden = true;
    el('copySummary').disabled = true;
    el('amountEquiv').textContent = '0–1,000,000,000,000 VND · Δ 1';
    return;
  }
  updateAmount(el('amountInput').valueAsNumber);
};

for (const btn of document.querySelectorAll('[data-preset]')) {
  btn.onclick = () => updateAmount(Number(btn.dataset.preset));
}

el('copySummary').onclick = async () => {
  const code = currentLang();
  const t = messages[code];
  const res = evaluateCalculation(state);
  let text = '';
  if (state.mode === 'vat') {
    const v = res.vat;
    text = t.summaryVatTemplate
      .replaceAll('{rate}', String(v.ratePct))
      .replace('{dir}', v.direction === 'excl' ? t.dirVatExcl : t.dirVatIncl)
      .replace('{preTax}', formatVnd(v.preTax))
      .replace('{vat}', formatVnd(v.vat))
      .replace('{total}', formatVnd(v.total));
  } else {
    const h = res.hkd;
    text = t.summaryHkdTemplate
      .replace('{sector}', sectorName(h.sector, t))
      .replace('{pct}', String(h.totalPct))
      .replace('{gross}', formatVnd(h.gross))
      .replace('{vatPct}', String(h.vatPct))
      .replace('{vat}', formatVnd(h.vat))
      .replace('{pitPct}', String(h.pitPct))
      .replace('{pit}', formatVnd(h.pit))
      .replace('{totalTax}', formatVnd(h.totalTax))
      .replace('{net}', formatVnd(h.net)) + '\n' + el('thresholdHint').textContent;
  }
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      showToast(t.copied);
    } else {
      showToast(t.copyFallback);
    }
  } catch {
    showToast(t.copyFallback);
  }
};

el('resetBtn').onclick = () => {
  lastUndoSnapshot = { ...state };
  state = normalizeConfig(DEFAULT_STATE);
  saveState();
  render();
  showToast(messages[currentLang()].resetDone, { durationMs: 4200, canUndo: true });
};

undoBtn.onclick = () => {
  if (!lastUndoSnapshot) return;
  state = normalizeConfig(lastUndoSnapshot);
  lastUndoSnapshot = null;
  saveState();
  render();
  clearTimeout(toastTimer);
  toast.classList.remove('show', 'has-action');
  undoBtn.hidden = true;
  if (typeof toast.hidePopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
  }
};

document.addEventListener('keydown', event => {
  if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!dialog.open) {
      event.preventDefault();
      dialog.showModal();
    }
  }
});

window.addEventListener('error', () => {
  showToast('Unexpected error. Use Reset if display looks wrong.', { durationMs: 3000 });
});
window.addEventListener('unhandledrejection', () => {
  showToast('Unexpected error. Use Reset if display looks wrong.', { durationMs: 3000 });
});

translate();
