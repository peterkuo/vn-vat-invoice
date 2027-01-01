# Vietnam VAT & Household Business Tax (`vn-vat-invoice`) — Statutory Law Specification

## 1. Metadata & Effective Window

- **App Slug**: `vn-vat-invoice`
- **Jurisdiction / Region**: Socialist Republic of Vietnam (`VN` · `VN-National`)
- **Active Law Window**: `2027-01-01` to `2027-12-31` (Historical relief window preserved: `2025-07-01` to `2026-12-31` inclusive; `reviewDue`: `2027-12-31`, timezone `Asia/Ho_Chi_Minh`)
- **R0 Status**: `DRAFT` (Author compilation complete `2027-01-01`; pending Codex T4 / Independent Verification Center independent second-party review — **待 Codex 獨立覆核（未自簽）**)
- **Last Verified**: `2027-01-01` (Author compilation only; independent second-party sign-off pending)

### Two-Party Verification Record (R0 / R274)

| Role | Party | Date | Scope & Primary Evidence | Hand-Recalculated Boundaries | Conclusion |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **編製者 (Author)** | Antigravity | `2027-01-01` | Cross-year VAT invoice reversion (`2026-12-31` → `2027-01-01`), Decree `174/2025/NĐ-CP` Annexes I–II exclusions vs Annex III (`Mẫu số 01`), Art. 1(1) coal/gasoline exceptions, non-blanket IT eligibility, Law `48/2024/QH15` Arts. 8–9 tax point, and separation of HKD thresholds (Decree `141/2026/NĐ-CP` & Law `33/2026/QH16`). Verified against primary Gazette/Portal URLs in §2. | All 6 cases in §4 (1M VND eligible IT cross-year counterexample `1,080,000` vs `1,100,000`, Annex I telecom `1,100,000` both periods, 5% essential `1,050,000` both periods, 100K incl→excl conservation at 10% & 8%, 50M HKD relief expiry `2026-12-31` vs `2027-01-01`, 1,000 HKD net inverse & 1B/10B boundaries). | Author draft complete and aligned with primary statutory texts; `R0 Status` honestly set to `DRAFT` (no self-signing). |
| **獨立覆核者 (Independent Second-Party Reviewer)** | **待 Codex 獨立覆核（未自簽）** | `TBD` | Pending Codex T4 / Independent Verification Center independent review of this revised draft and primary sources. | Pending independent recalculation on this revision. | `PENDING` (no self-signing) |

## 2. Official Primary Sources

1. **Law on Value-Added Tax No. 48/2024/QH15** (National Assembly, passed `2024-11-26`, effective `2025-07-01`):
   - Establishes standard `10%` VAT (Article 9(3)) and essential goods/services `5%` VAT (Article 9(2)), which apply in full from `2027-01-01` following expiration of temporary relief.
   - **VAT Tax Point (`thời điểm xác định thuế GTGT`, Articles 8 & 9)**: Governs which VAT rate applies — for goods, the time of transfer of ownership or right to use, or invoice issuance; for services, completion of service provision or invoice issuance (special cases in Article 8(2) checked separately). The applicable rate is NOT determined merely by the calculation date or payment date.
   - Official Gazette PDF (Articles 8 & 9): https://congbao.chinhphu.vn/tai-ve-van-ban-so-48-2024-qh15-43576-53720?format=pdf#page=8
2. **Resolution No. 204/2025/QH15** (National Assembly, passed `2025-06-17`, effective `2025-07-01` through `2026-12-31` inclusive; Articles 1–2):
   - Temporary 2% VAT reduction (`10%` → `8%`) for eligible goods and services under the deduction method; expired `2026-12-31` with no 2027 extension.
   - Official Signed PDF: https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/6/204-qh15.signed.pdf
   - Government Expiry Notice (`2027-01-01` reversion to `10%`): https://xaydungchinhsach.chinhphu.vn/tu-1-1-2027-ket-thuc-chinh-sach-giam-2-thue-gia-tri-gia-tang-119261228121252129.htm
3. **Decree No. 174/2025/NĐ-CP** (Government of Vietnam, issued `2025-06-30`, effective `2025-07-01` through `2026-12-31` inclusive; Article 1(1), (2), (6) and Article 2(1)):
   - Implementing decree for Resolution 204/2025/QH15.
   - **Exclusion lists are ONLY Annexes I and II**: telecommunications, financial activities, banking, securities, insurance, real estate business, metal products, mining products **except coal (`than`)**, and goods/services subject to special consumption tax (SCT) **except gasoline (`xăng`)** (Article 1(1)).
   - **Annex III is the VAT reduction declaration form (`Mẫu số 01`), NOT an exclusion list.**
   - **No blanket IT exclusion**: Unlike old Decree `180/2024/NĐ-CP` Annex III, Decree `174/2025/NĐ-CP` does NOT blanket-exclude all IT products and services. IT goods/services originally taxed at `10%` that are NOT listed in Annex I or II WERE eligible for `8%` VAT from `2025-07-01` through `2026-12-31` (not all IT is `8%`, and not all IT is excluded; eligibility must be checked per item against Annexes I and II).
   - Also granted the temporary 20% VAT percentage-rate reduction for household/individual businesses; both measures expired `2026-12-31`.
   - Official Gazette PDF: https://congbao.chinhphu.vn/tai-ve-van-ban-so-174-2025-nd-cp-45374-57334?format=pdf
   - Historical Reference (Dong Nai Tax Dept guidance listing old Decree `180/2024/NĐ-CP` Annex III IT categories, cited for contrast with Decree `174/2025/NĐ-CP`): https://dongnai.gdt.gov.vn/wps/portal/%21ut/p/z0/JcrRCoIwFADQr_Fx3GsONx-NIpQkKAi9LzE3tZVsibP6_IQeDxwgqIGcettBBeudGlc3lN6QZ8VRXi-ncrcVWOzPVS4O2QarFEqgYfTtv9rHNFEOpL0L3TdAbbwbnLIRzjZ0EbruM0eoFx3uy0pp4l6hFkwnpme8jwWTQkvGTavaTCZGSwGvJzU_mnhzYg%21%21/
4. **Circular No. 40/2021/TT-BTC** (Ministry of Finance, issued `2021-06-01`, amended by Circular 100/2021/TT-BTC): Flat percentage-on-revenue VAT and PIT rates by sector for household and individual businesses (*Hộ kinh doanh, cá nhân kinh doanh*): Goods/Retail `1.0% VAT + 0.5% PIT = 1.5%`, Production/Transport/Construction w/ materials `3.0% VAT + 1.5% PIT = 4.5%`, Services/Construction w/o materials `5.0% VAT + 2.0% PIT = 7.0%`.
   - Official Portal: https://www.gdt.gov.vn/
5. **Decree No. 141/2026/NĐ-CP** (Government of Vietnam, issued `2026-04-29`, effective `2026-01-01`, amending Decree 68/2026/NĐ-CP): Sets the household and individual business annual revenue exemption threshold at `1,000,000,000 VND` (exempt from VAT and PIT when annual revenue ≤ 1B VND; mandatory e-invoices above 1B VND). Strictly separate from VAT invoice rates.
   - Official Full Text: https://xaydungchinhsach.chinhphu.vn/nghi-dinh-so-141-2026-nd-cp-quy-dinh-moi-ve-chinh-sach-thue-doi-voi-ho-kinh-doanh-doanh-nghiep-119260430091642895.htm
6. **Law No. 33/2026/QH16** (National Assembly, passed `2026-11-20`, effective `2027-01-01`): Amends CIT, Non-Agricultural Land Use Tax, and PIT laws; for household/individual businesses in 2027, retains the `≤ 1,000,000,000 VND` annual exemption, expands the PIT method choice window to `> 1B VND up to 10,000,000,000 VND` (flat percentage-on-revenue OR net taxable income `Revenue − Deductible Expenses`), and mandates net taxable income PIT above `10,000,000,000 VND`. Strictly separate from VAT invoice rates.
   - Official Portal: https://chinhphu.vn/

## 3. Statutory Parameters

### 3.1 VAT Invoice Mode (`mode = "vat"`, strictly separated from Household Business rules)
- **Statutory Tax Point Rule (`thời điểm xác định thuế GTGT`, Law 48/2024/QH15 Arts. 8 & 9)**:
  - The applicable VAT period and rate are determined by the statutory Vietnam VAT tax point — **goods**: transfer of ownership/right to use or invoice issuance; **services**: completion of service provision or invoice issuance; **Article 8(2) special cases** checked separately — NOT merely the calculation date or payment date.
- **Active 2027 RuleSet (`vn-2027`, effective `2027-01-01` to `2027-12-31`)**:
  - Standard VAT rate: **`10%`** (default from `2027-01-01`; `8%` temporary relief expired `2026-12-31` per Resolution `204/2025/QH15` & Decree `174/2025/NĐ-CP`).
  - Essential goods/services VAT rate: **`5%`** (Law `48/2024/QH15` Art. 9(2); remains `5%` in both 2026 and 2027, never bumped to `10%`).
- **Historical 2025–2026 RuleSet (`vn-2025h2-2026`, effective `2025-07-01` to `2026-12-31` inclusive)**:
  - Temporary reduced VAT rate: **`8%`** under the deduction method for goods/services originally subject to `10%` that are NOT excluded under **Decree `174/2025/NĐ-CP` Annexes I and II** (note: **Annex III is the declaration form `Mẫu số 01`, NOT an exclusion list**).
  - **Annex I & II Excluded Sectors (remained `10%` during `2025-07-01`..`2026-12-31`)**: Telecommunications, financial activities, banking, securities, insurance, real estate business, metal products, mining products (**except coal (`than`)** — coal was eligible for `8%`), and goods/services subject to special consumption tax (**except gasoline (`xăng`)** — gasoline was eligible for `8%`) per Article 1(1).
  - **IT Products & Services Scope**: Decree `174/2025/NĐ-CP` does **NOT** blanket-exclude IT (unlike old Decree `180/2024/NĐ-CP` Annex III). IT goods/services originally taxed at `10%` and NOT listed in Annex I or II qualified for `8%` through `2026-12-31` and reverted to `10%` on `2027-01-01`; not all IT is `8%` and not all IT is excluded.
  - Essential goods/services: **`5%`** throughout.
- **Exact Formulas & Rounding (1 VND integer step, `HALF_UP`)**:
  - Exclusive → Inclusive: `vatTax = round_half_up(preTax * ratePct / 100)`, `vatTotal = preTax + vatTax`.
  - Inclusive → Exclusive (strict conservation): `vatPreTax = round_half_up(total * 100 / (100 + ratePct))`, `vatTax = total - vatPreTax` (guarantees `vatPreTax + vatTax === total`).

### 3.2 Household Business Quote Mode (`mode = "hkd"`, single-transaction flat-rate illustration, separate from VAT invoice rules)
- **Standard Sector Rates (Circular 40/2021/TT-BTC, active in `vn-2027` and baseline `vn-2025h2-2026`)**:
  - `goods` (Wholesale / Retail): `1.0% VAT + 0.5% PIT = 1.5%`
  - `prod` (Production / Transport / Construction w/ materials): `3.0% VAT + 1.5% PIT = 4.5%`
  - `service` (Services / Construction w/o materials): `5.0% VAT + 2.0% PIT = 7.0%`
- **Temporary 20% VAT Percentage Reduction (Decree 174/2025/NĐ-CP)**:
  - Active **ONLY** in `vn-2025h2-2026` (`2025-07-01` to `2026-12-31`): `goods` `0.8% + 0.5% = 1.3%`, `prod` `2.4% + 1.5% = 3.9%`, `service` `4.0% + 2.0% = 6.0%`.
  - **Expired on `2026-12-31`**: In `vn-2027` (`2027-01-01` onward), `vatReliefPermille === vatBasePermille` (`1.0% / 3.0% / 5.0%`), enforcing expiration even if `hkdRelief = true` is passed programmatically.
- **Exact Formulas & Reverse Quote**:
  - Gross → Tax & Net: `hkdVat = round_half_up(gross * vatPermille / 1000)`, `hkdPit = round_half_up(gross * pitPermille / 1000)`, `hkdTotalTax = hkdVat + hkdPit`, `hkdNet = max(0, gross - hkdTotalTax)`.
  - Target Net → Gross Quote: Minimum integer `gross >= 0` such that `gross - round_half_up(gross * vatPermille / 1000) - round_half_up(gross * pitPermille / 1000) >= targetNet`.
- **Annual Threshold Indicators (strictly separate from VAT invoice rates; never substitute for invoice VAT rates)**:
  - `≤ 1,000,000,000 VND/yr` (`monthly * 12 <= 1,000,000,000`): Exempt from VAT & PIT (Decree `141/2026/NĐ-CP` & Law `33/2026/QH16`). Historical 2025 benchmark was `100,000,000 VND/yr`.
  - `> 1,000,000,000 VND/yr` and `≤ 10,000,000,000 VND/yr` (2027): May choose flat percentage-on-revenue PIT or net taxable income PIT (Law `33/2026/QH16`).
  - `> 10,000,000,000 VND/yr` (2027): Mandatory net taxable income PIT (`Revenue − Deductible Expenses`); flat-rate quote is illustrative only.

## 4. Independent Ground-Truth Spot Checks

*(Note: All VAT invoice cases below assume a standard domestic deduction-method transaction where statutory transfer/completion and invoice issuance occur on the same day, with no amended/delayed-invoice or Article 8(2) special tax-point dispute.)*

1. **Case 1 (Cross-Year Eligible 10% IT Good — Counterexample to Blanket IT Exclusion)**: Originally `10%` IT good NOT listed in Decree `174/2025/NĐ-CP` Annex I or II, `mode = vat`, `vatDir = excl`, `amount = 1,000,000 VND`:
   - On `2026-12-31` (`vn-2025h2-2026`, eligible `8%`): `vatTax = round_half_up(1,000,000 * 8 / 100) = 80,000 VND`, `vatTotal = 1,080,000 VND`.
   - On `2027-01-01` (`vn-2027`, reverted to `10%`): `vatTax = round_half_up(1,000,000 * 10 / 100) = 100,000 VND`, `vatTotal = 1,100,000 VND` (difference = `20,000 VND`). Misclassifying IT as blanket-excluded on `2026-12-31` would overcharge `20,000 VND`.
2. **Case 2 (Annex I Excluded Telecom Service — 10% in Both Periods)**: Telecom service (originally `10%`, excluded under Decree `174/2025/NĐ-CP` Annex I), `mode = vat`, `vatDir = excl`, `amount = 1,000,000 VND` → on BOTH `2026-12-31` and `2027-01-01`: `vatTax = 100,000 VND`, `vatTotal = 1,100,000 VND`.
3. **Case 3 (Originally 5% Essential Item — 5% in Both Periods)**: Essential good/service under Law `48/2024/QH15` Art. 9(2), `mode = vat`, `vatDir = excl`, `amount = 1,000,000 VND` → on BOTH `2026-12-31` and `2027-01-01`: `vatTax = 50,000 VND`, `vatTotal = 1,050,000 VND` (never bumped to `10%`).
4. **Case 4 (2027 10% & Historical 8% VAT Incl → Excl Strict Conservation)**:
   - `2027-01-01`, `mode = vat`, `amount = 100,000`, `vatRate = 10`, `vatDir = incl` → `vatPreTax = round_half_up(100,000 * 100 / 110) = 90,909 VND`, `vatTax = 100,000 - 90,909 = 9,091 VND` (`90,909 + 9,091 = 100,000 VND`).
   - `2026-12-31`, `mode = vat`, `amount = 100,000`, `vatRate = 8`, `vatDir = incl` → `vatPreTax = round_half_up(100,000 * 100 / 108) = 92,593 VND`, `vatTax = 100,000 - 92,593 = 7,407 VND` (`92,593 + 7,407 = 100,000 VND`).
5. **Case 5 (Cross-Year Boundary `2026-12-31` vs `2027-01-01` HKD 20% VAT Relief Expiry)**: `mode = hkd`, `amount = 50,000,000`, `hkdSector = service`, `hkdDir = gross`, `hkdRelief = true`:
   - On `2026-12-31` (`vn-2025h2-2026`): `vat = round_half_up(50,000,000 * 40 / 1000) = 2,000,000 VND`, `pit = 1,000,000 VND`, `totalTax = 3,000,000 VND`, `net = 47,000,000 VND`.
   - On `2027-01-01` (`vn-2027`, relief expired): `vat = round_half_up(50,000,000 * 50 / 1000) = 2,500,000 VND`, `pit = 1,000,000 VND`, `totalTax = 3,500,000 VND`, `net = 46,500,000 VND`.
6. **Case 6 (HKD Double-Rounding Inverse Quote & 2027 1B / 10B Thresholds)**: `evaluationDate = 2027-01-01`, `mode = hkd`, `hkdSector = service`, `hkdDir = net`, `targetNet = 1,000` → at `gross = 1,075`: `vat = 54`, `pit = 22`, `net = 999 < 1,000`; at `gross = 1,076`: `vat = 54`, `pit = 22`, `net = 1,000` → minimum `gross = 1,076 VND`. Monthly `83,333,333 * 12 = 999,999,996 <= 1B` (exempt); `833,333,334 * 12 = 10,000,000,008 > 10B` (mandatory net-income PIT in 2027).

## 5. Uncertainties & Open Questions

- Pending independent second-party review by Codex T4 / Independent Verification Center on this revised author draft (no self-signing; 獨立覆核者：待 Codex 獨立覆核（未自簽）).

## 6. Change Verification Gate Log

| Date | Statutory Change / Issue | Classification | Primary Evidence | Action Taken |
| :--- | :--- | :--- | :--- | :--- |
| `2027-01-01` | Expiration of 8% VAT relief and 20% HKD VAT relief under Resolution 204/2025/QH15 & Decree 174/2025/NĐ-CP on `2026-12-31`; reversion to 10% standard VAT on `2027-01-01`; Law 33/2026/QH16 2027 1B–10B VND household PIT method choice | `verified-enacted-in-force` | Law 48/2024/QH15, Resolution 204/2025/QH15, Decree 174/2025/NĐ-CP, Decree 141/2026/NĐ-CP, Law 33/2026/QH16 (chinhphu.vn) | Added `vn-2027` ruleSet (`2027-01-01`..`2028-01-01`), defaulted UI/engine to 2027 10% VAT & expired HKD relief, preserved `2025–2026` historical mode, added 10B PIT choice boundary notice, and updated oracles/tests. |
| `2027-01-01` | MAINT-0101 #644 return remediation: prior draft misstated Decree 174/2025/NĐ-CP Annex III as an exclusion list, blanket-excluded IT, omitted Art. 1(1) coal/gasoline exceptions & Law 48/2024/QH15 Arts. 8–9 tax point, lacked direct Gazette PDF links, and self-marked `R0-VERIFIED` without two-party review | `misread-or-false-alarm` | Resolution 204/2025/QH15 signed PDF, Decree 174/2025/NĐ-CP Gazette PDF (Art. 1(1), (2), (6) & Art. 2(1); Annexes I–II vs Annex III `Mẫu số 01`), Law 48/2024/QH15 Gazette PDF (Arts. 8–9), Gov expiry notice, Dong Nai Tax Dept Decree 180/2024 reference | Corrected `docs/LAW-SPEC.md`, `locales.js`, `README.md`, `descriptor.json`, `calc-descriptor.js`, `docs/HANDOFF.md`, and `docs/KNOWLEDGE.md`; added direct official URLs, Arts. 8–9 tax point, coal/gasoline exceptions, non-blanket IT counterexample cases, and reset `R0 Status` to `DRAFT` pending Codex independent second-party review. |
