# Vietnam VAT & Household Business Tax (`vn-vat-invoice`) — Statutory Law Specification

## 1. Metadata & Effective Window

- **App Slug**: `vn-vat-invoice`
- **Jurisdiction / Region**: Socialist Republic of Vietnam (`VN` · `VN-National`)
- **Active Law Window**: `2027-01-01` to `2027-12-31` (Historical relief window preserved: `2025-07-01` to `2026-12-31`; `reviewDue`: `2027-12-31`, timezone `Asia/Ho_Chi_Minh`)
- **R0 Status**: `R0-VERIFIED`
- **Last Verified**: `2027-01-01`

## 2. Official Primary Sources

1. **Law on Value-Added Tax No. 48/2024/QH15** (National Assembly, passed `2024-11-26`, effective `2025-07-01`): Establishes standard `10%` VAT (Article 9.3) and essential goods/services `5%` VAT (Article 9.2), which apply in full from `2027-01-01` following expiration of temporary relief.
   - Official Portal: https://xaydungchinhsach.chinhphu.vn/
2. **Resolution No. 204/2025/QH15** (National Assembly, passed `2025-06-17`, effective `2025-07-01` through `2026-12-31`): Temporary 2% VAT reduction (`10%` → `8%`) for eligible goods and services; expired `2026-12-31` with no 2027 extension.
   - Official Full Text: https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-quyet-so-204-2025-qh15-ve-giam-thue-gia-tri-gia-tang-119250628082120511.htm
3. **Decree No. 174/2025/ND-CP** (Government of Vietnam, issued `2025-06-30`, effective `2025-07-01` through `2026-12-31`): Implementing decree for Resolution 204/2025/QH15 specifying excluded sectors (Annexes I–III: telecommunications, finance, banking, securities, insurance, real estate, metals/prefabricated metal products, mining excluding coal, special consumption tax goods/services, and IT products/services) and the temporary 20% VAT percentage-rate reduction for household/individual businesses. Both measures expired `2026-12-31`.
   - Official Portal: https://vanban.chinhphu.vn/
4. **Circular No. 40/2021/TT-BTC** (Ministry of Finance, issued `2021-06-01`, amended by Circular 100/2021/TT-BTC): Flat percentage-on-revenue VAT and PIT rates by sector for household and individual businesses (*Hộ kinh doanh, cá nhân kinh doanh*): Goods/Retail `1.0% VAT + 0.5% PIT = 1.5%`, Production/Transport/Construction w/ materials `3.0% VAT + 1.5% PIT = 4.5%`, Services/Construction w/o materials `5.0% VAT + 2.0% PIT = 7.0%`.
   - Official Portal: https://www.gdt.gov.vn/
5. **Decree No. 141/2026/ND-CP** (Government of Vietnam, issued `2026-04-29`, effective `2026-01-01`, amending Decree 68/2026/ND-CP): Sets the household and individual business annual revenue exemption threshold at `1,000,000,000 VND` (exempt from VAT and PIT when annual revenue ≤ 1B VND; mandatory e-invoices above 1B VND).
   - Official Full Text: https://xaydungchinhsach.chinhphu.vn/nghi-dinh-so-141-2026-nd-cp-quy-dinh-moi-ve-chinh-sach-thue-doi-voi-ho-kinh-doanh-doanh-nghiep-119260430091642895.htm
6. **Law No. 33/2026/QH16** (National Assembly, passed `2026-11-20`, effective `2027-01-01`): Amends CIT, Non-Agricultural Land Use Tax, and PIT laws; for household/individual businesses in 2027, retains the `≤ 1,000,000,000 VND` annual exemption, expands the PIT method choice window to `> 1B VND up to 10,000,000,000 VND` (flat percentage-on-revenue OR net taxable income `Revenue − Deductible Expenses`), and mandates net taxable income PIT above `10,000,000,000 VND`.
   - Official Portal: https://chinhphu.vn/

## 3. Statutory Parameters

### 3.1 VAT Invoice Mode (`mode = "vat"`, cleanly separated from Household Business rules)
- **Active 2027 RuleSet (`vn-2027`, effective `2027-01-01` to `2027-12-31`)**:
  - Standard VAT rate: **`10%`** (default from `2027-01-01`; `8%` temporary relief expired `2026-12-31`).
  - Essential goods/services VAT rate: **`5%`**.
  - Excluded sectors (telecom, finance, banking, securities, insurance, real estate, metals/mining, SCT items, IT): always `10%` or statutory rate.
- **Historical 2025–2026 RuleSet (`vn-2025h2-2026`, effective `2025-07-01` to `2026-12-31`)**:
  - Temporary reduced VAT rate: **`8%`** (eligible goods/services only, excluding Decree 174/2025/ND-CP Annexes I–III).
  - Standard / excluded sectors: **`10%`**; essential goods: **`5%`**.
- **Exact Formulas & Rounding (1 VND integer step, `HALF_UP`)**:
  - Exclusive → Inclusive: `vatTax = round_half_up(preTax * ratePct / 100)`, `vatTotal = preTax + vatTax`.
  - Inclusive → Exclusive (strict conservation): `vatPreTax = round_half_up(total * 100 / (100 + ratePct))`, `vatTax = total - vatPreTax` (guarantees `vatPreTax + vatTax === total`).

### 3.2 Household Business Quote Mode (`mode = "hkd"`, single-transaction flat-rate illustration)
- **Standard Sector Rates (Circular 40/2021/TT-BTC, active in `vn-2027` and baseline `vn-2025h2-2026`)**:
  - `goods` (Wholesale / Retail): `1.0% VAT + 0.5% PIT = 1.5%`
  - `prod` (Production / Transport / Construction w/ materials): `3.0% VAT + 1.5% PIT = 4.5%`
  - `service` (Services / Construction w/o materials): `5.0% VAT + 2.0% PIT = 7.0%`
- **Temporary 20% VAT Percentage Reduction (Decree 174/2025/ND-CP)**:
  - Active **ONLY** in `vn-2025h2-2026` (`2025-07-01` to `2026-12-31`): `goods` `0.8% + 0.5% = 1.3%`, `prod` `2.4% + 1.5% = 3.9%`, `service` `4.0% + 2.0% = 6.0%`.
  - **Expired on `2026-12-31`**: In `vn-2027` (`2027-01-01` onward), `vatReliefPermille === vatBasePermille` (`1.0% / 3.0% / 5.0%`), enforcing expiration even if `hkdRelief = true` is passed programmatically.
- **Exact Formulas & Reverse Quote**:
  - Gross → Tax & Net: `hkdVat = round_half_up(gross * vatPermille / 1000)`, `hkdPit = round_half_up(gross * pitPermille / 1000)`, `hkdTotalTax = hkdVat + hkdPit`, `hkdNet = max(0, gross - hkdTotalTax)`.
  - Target Net → Gross Quote: Minimum integer `gross >= 0` such that `gross - round_half_up(gross * vatPermille / 1000) - round_half_up(gross * pitPermille / 1000) >= targetNet`.
- **Annual Threshold Indicators (kept strictly separate from VAT invoice rates)**:
  - `≤ 1,000,000,000 VND/yr` (`monthly * 12 <= 1,000,000,000`): Exempt from VAT & PIT (Decree 141/2026/ND-CP & Law 33/2026/QH16). Historical 2025 benchmark was `100,000,000 VND/yr`.
  - `> 1,000,000,000 VND/yr` and `≤ 10,000,000,000 VND/yr` (2027): May choose flat percentage-on-revenue PIT or net taxable income PIT (Law 33/2026/QH16).
  - `> 10,000,000,000 VND/yr` (2027): Mandatory net taxable income PIT (`Revenue − Deductible Expenses`); flat-rate quote is illustrative only.

## 4. Independent Ground-Truth Spot Checks

1. **Case 1 (2027 Standard 10% VAT Excl → Incl)**: `evaluationDate = 2027-01-01`, `mode = vat`, `amount = 10,000,000`, `vatRate = 10`, `vatDir = excl` → `vatTax = round_half_up(10,000,000 * 10 / 100) = 1,000,000 VND`, `vatTotal = 10,000,000 + 1,000,000 = 11,000,000 VND`.
2. **Case 2 (2027 Standard 10% VAT Incl → Excl Conservation)**: `evaluationDate = 2027-01-01`, `mode = vat`, `amount = 100,000`, `vatRate = 10`, `vatDir = incl` → `vatPreTax = round_half_up(100,000 * 100 / 110) = round_half_up(90,909.0909...) = 90,909 VND`, `vatTax = 100,000 - 90,909 = 9,091 VND`, `90,909 + 9,091 = 100,000 VND`.
3. **Case 3 (Cross-Year Boundary `2026-12-31` vs `2027-01-01` HKD 20% VAT Relief Expiry)**: `mode = hkd`, `amount = 50,000,000`, `hkdSector = service`, `hkdDir = gross`, `hkdRelief = true`:
   - On `2026-12-31` (`vn-2025h2-2026`): `vat = round_half_up(50,000,000 * 40 / 1000) = 2,000,000 VND`, `pit = 1,000,000 VND`, `totalTax = 3,000,000 VND`, `net = 47,000,000 VND`.
   - On `2027-01-01` (`vn-2027`, relief expired): `vat = round_half_up(50,000,000 * 50 / 1000) = 2,500,000 VND`, `pit = 1,000,000 VND`, `totalTax = 3,500,000 VND`, `net = 46,500,000 VND`.
4. **Case 4 (Historical 2025–2026 8% VAT Incl → Excl Conservation)**: `evaluationDate = 2026-12-31`, `mode = vat`, `amount = 100,000`, `vatRate = 8`, `vatDir = incl` → `vatPreTax = round_half_up(100,000 * 100 / 108) = round_half_up(92,592.5925...) = 92,593 VND`, `vatTax = 100,000 - 92,593 = 7,407 VND`, `92,593 + 7,407 = 100,000 VND`.
5. **Case 5 (HKD Double-Rounding Inverse Quote & 2027 1B / 10B Thresholds)**: `evaluationDate = 2027-01-01`, `mode = hkd`, `hkdSector = service`, `hkdDir = net`, `targetNet = 1,000` → at `gross = 1,075`: `vat = 54`, `pit = 22`, `net = 999 < 1,000`; at `gross = 1,076`: `vat = 54`, `pit = 22`, `net = 1,000` → minimum `gross = 1,076 VND`. Monthly `83,333,333 * 12 = 999,999,996 <= 1B` (exempt); `833,333,334 * 12 = 10,000,000,008 > 10B` (mandatory net-income PIT in 2027).

## 5. Uncertainties & Open Questions

- None.

## 6. Change Verification Gate Log

| Date | Statutory Change / Issue | Classification | Primary Evidence | Action Taken |
| :--- | :--- | :--- | :--- | :--- |
| `2027-01-01` | Expiration of 8% VAT relief and 20% HKD VAT relief under Resolution 204/2025/QH15 & Decree 174/2025/ND-CP on `2026-12-31`; reversion to 10% standard VAT on `2027-01-01`; Law 33/2026/QH16 2027 1B–10B VND household PIT method choice | `verified-enacted-in-force` | Law 48/2024/QH15, Resolution 204/2025/QH15, Decree 174/2025/ND-CP, Decree 141/2026/ND-CP, Law 33/2026/QH16 (chinhphu.vn) | Added `vn-2027` ruleSet (`2027-01-01`..`2028-01-01`), defaulted UI/engine to 2027 10% VAT & expired HKD relief, preserved `2025–2026` historical mode, added 10B PIT choice boundary notice, and updated oracles/tests. |
