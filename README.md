# VN VAT & Household Tax

**VN VAT & Household Tax** (`vn-vat-invoice`) is a fast, 100% offline-capable Vietnam tax and invoice calculator for:

- **VAT Invoices (Hóa đơn GTGT)**: **2027 current law** defaults to `10%` standard VAT and `5%` essential goods (Law on VAT 48/2024/QH15; applicable rate follows the statutory VAT tax point under Articles 8–9, not merely calculation or payment date), after the temporary `8%` relief (Resolution 204/2025/QH15 & Decree 174/2025/NĐ-CP) expired on `2026-12-31`. Includes a **2025–2026 Historical mode** for prior-period `8%` invoices (Decree 174/2025 exclusions are in Annexes I–II only, excluding coal in mining and gasoline in SCT; Annex III is declaration form `Mẫu số 01`; IT goods/services are not blanket-excluded) — both **Exclusive → Inclusive** and **Inclusive → Exclusive** extraction.
- **Household Businesses (Hộ kinh doanh)**: Cleanly separated from VAT invoice rules. Flat percentage-on-revenue rates under Circular 40/2021/TT-BTC — **1.5%** (Goods / Retail: 1.0% VAT + 0.5% PIT), **4.5%** (Production / Transport / Construction w/ materials: 3.0% VAT + 1.5% PIT), and **7.0%** (Services / Construction w/o materials: 5.0% VAT + 2.0% PIT), with historical **20% VAT relief** (Decree 174/2025/NĐ-CP → 1.3% / 3.9% / 6.0%, valid 2025–2026 only), **Revenue → Tax & Net** or **Target Net → Gross Quote**, and annualized checks for the [**1 billion VND** VAT/PIT exemption threshold (Decree 141/2026/NĐ-CP)](https://xaydungchinhsach.chinhphu.vn/nghi-dinh-so-141-2026-nd-cp-quy-dinh-moi-ve-chinh-sach-thue-doi-voi-ho-kinh-doanh-doanh-nghiep-119260430091642895.htm) and **2027 10 billion VND** PIT method-choice cap (Law 33/2026/QH16). Quotes assume a fully taxable transaction before exemptions and deductions. Determine annual liability separately.

- **Live site (pending GH release)**: `https://peterkuo.github.io/vn-vat-invoice/`
- **Public directory**: [TaiOne Web Apps](https://peterkuo.github.io/webApps/)

## Platforms & Offline Use

- Works in modern browsers on iPhone, iPad, Android, and desktop.
- Add to Home Screen via Safari (Share → Add to Home Screen) or Chrome (⋮ → Install / Add to Home screen).
- Download `offline.html` from the `?` Help dialog (or press `Ctrl+S` / `⌘S`) for a zero-dependency single-file copy that runs offline without CDN requests.

## Languages & Region

- **Applicable region**: Vietnam (`VN`) only.
- **Beta UI languages**: Vietnamese (`vi`) and English (`en`), with unsupported primary browser languages falling back to English.

## Privacy & Disclaimer

- All calculations run locally in your browser. Settings are stored only in local browser `localStorage`; nothing is uploaded.
- Online page views on the official GitHub Pages host are counted anonymously via GoatCounter without URL query parameters or user inputs.
- **Disclaimer**: Local estimate only based on Vietnam 2027 & historical 2025–2026 rules. Not official tax, legal, or accounting advice.

## Development

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
