# VN VAT & Household Tax

**VN VAT & Household Tax** (`vn-vat-invoice`) is a fast, 100% offline-capable Vietnam tax and invoice calculator for:

- **VAT Invoices (Hóa đơn GTGT)**: `8%` temporary relief (07/2025–12/2026 under Resolution 204/2025/QH15 & Decree 174/2025/NĐ-CP), `10%` standard / excluded sectors, and `5%` essential goods — both **Exclusive → Inclusive** and **Inclusive → Exclusive** extraction.
- **Household Businesses (Hộ kinh doanh)**: Flat percentage-on-revenue rates under Circular 40/2021/TT-BTC — **1.5%** (Goods / Retail: 1.0% VAT + 0.5% PIT), **4.5%** (Production / Transport / Construction w/ materials: 3.0% VAT + 1.5% PIT), and **7.0%** (Services / F&B / Construction w/o materials: 5.0% VAT + 2.0% PIT), with optional **20% VAT relief** (Decree 174/2025/NĐ-CP → 1.3% / 3.9% / 6.0%), **Revenue → Tax & Net** or **Target Net → Gross Quote**, and a monthly-to-annual **500M VND (2026)** exemption threshold check (Law 48/2024/QH15 & Law 149/2025/QH15).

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
- **Disclaimer**: Local estimate only based on Vietnam 2025–2026 rules. Not official tax, legal, or accounting advice.

## Development

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
