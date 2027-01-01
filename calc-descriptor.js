'use strict';
// Auto-generated calculator-kit descriptor payload for classic script & CommonJS adapters.
(function (root) {
  const descriptor = Object.freeze({
  "schemaVersion": "1.0.0",
  "id": "vn-vat-invoice",
  "revision": "1.1.0",
  "mode": "production",
  "templates": [
    "A",
    "B",
    "D"
  ],
  "crossPeriodPolicy": "eventDate",
  "LAW_META": {
    "region": "VN",
    "jurisdiction": "VN-National",
    "taxYear": 2027,
    "effectiveFrom": "2027-01-01",
    "effectiveTo": "2027-12-31",
    "reviewDue": "2027-12-31",
    "authority": "Quốc hội · 48/2024/QH15 & 33/2026/QH16",
    "officialUrl": "https://xaydungchinhsach.chinhphu.vn/nghi-dinh-so-141-2026-nd-cp-quy-dinh-moi-ve-chinh-sach-thue-doi-voi-ho-kinh-doanh-doanh-nghiep-119260430091642895.htm",
    "checkedAt": "2027-01-01",
    "timeZone": "Asia/Ho_Chi_Minh",
    "sources": [
      "Law on VAT 48/2024/QH15 (Arts. 8-9 statutory VAT tax point; 10% standard / 5% essential VAT in force from 2027-01-01)",
      "Resolution 204/2025/QH15 & Decree 174/2025/ND-CP (historical 8% VAT & 20% HKD VAT relief, 2025-07-01..2026-12-31, expired; exclusions in Annexes I-II only, Annex III is form Mau so 01)",
      "Circular 40/2021/TT-BTC (Household Business flat VAT + PIT rates: 1.5% / 4.5% / 7.0%)",
      "Decree 141/2026/ND-CP & Law 33/2026/QH16 (1B VND annual VAT/PIT exemption; 2027 1B-10B VND PIT method choice)"
    ],
    "exclusions": [
      "Excludes special consumption tax (except gasoline), natural resources tax, and Decree 174/2025/ND-CP Annex I & II 10%-only excluded sectors (telecom, finance, banking, securities, insurance, real estate, metals, mining except coal; Annex III is declaration form Mau so 01; IT goods/services are NOT blanket-excluded) from historical 2025-07-01..2026-12-31 8% relief"
    ],
    "assumptions": [
      "Applicable VAT rate follows Vietnam statutory VAT tax point (Law 48/2024/QH15 Arts. 8-9: goods transfer/invoice or service completion/invoice), not merely calculation or payment date",
      "Single-transaction quote before personal deductions; annual 1B VND exemption and 2027 10B VND net-income PIT threshold evaluated separately from VAT invoice rates"
    ]
  },
  "ruleSets": [
    {
      "id": "vn-2025h2-2026",
      "from": "2025-07-01",
      "toExclusive": "2027-01-01",
      "paramsRef": "vn2026"
    },
    {
      "id": "vn-2027",
      "from": "2027-01-01",
      "toExclusive": "2028-01-01",
      "paramsRef": "vn2027"
    }
  ],
  "format": {
    "currency": "VND",
    "moneyDigits": 0,
    "decimal": ".",
    "group": ",",
    "date": "YYYY-MM-DD",
    "rounding": "HALF_UP"
  },
  "inputs": [
    {
      "id": "mode",
      "type": "enum",
      "options": [
        "vat",
        "hkd"
      ],
      "default": "vat",
      "privacy": "public",
      "required": true
    },
    {
      "id": "amount",
      "type": "money",
      "min": "0",
      "max": "1200000000000",
      "default": "10000000",
      "privacy": "private",
      "required": true
    },
    {
      "id": "vatRate",
      "type": "enum",
      "options": [
        "5",
        "8",
        "10"
      ],
      "default": "10",
      "privacy": "public",
      "required": true
    },
    {
      "id": "vatDir",
      "type": "enum",
      "options": [
        "excl",
        "incl"
      ],
      "default": "excl",
      "privacy": "public",
      "required": true
    },
    {
      "id": "hkdSector",
      "type": "enum",
      "options": [
        "goods",
        "prod",
        "service"
      ],
      "default": "goods",
      "privacy": "public",
      "required": true
    },
    {
      "id": "hkdDir",
      "type": "enum",
      "options": [
        "gross",
        "net"
      ],
      "default": "gross",
      "privacy": "public",
      "required": true
    },
    {
      "id": "hkdRelief",
      "type": "boolean",
      "default": false,
      "privacy": "public",
      "required": true
    }
  ],
  "presets": [
    {
      "id": "vat-10pct-10m",
      "kind": "synthetic",
      "values": {
        "mode": "vat",
        "amount": "10000000",
        "vatRate": "10",
        "vatDir": "excl",
        "hkdSector": "goods",
        "hkdDir": "gross",
        "hkdRelief": false
      }
    },
    {
      "id": "hkd-service-net-50m",
      "kind": "synthetic",
      "values": {
        "mode": "hkd",
        "amount": "50000000",
        "vatRate": "10",
        "vatDir": "excl",
        "hkdSector": "service",
        "hkdDir": "net",
        "hkdRelief": false
      }
    }
  ],
  "params": {
    "vn2026": {
      "vatRates": {
        "5": {
          "pct": "5",
          "grossDiv": "105"
        },
        "8": {
          "pct": "8",
          "grossDiv": "108"
        },
        "10": {
          "pct": "10",
          "grossDiv": "110"
        }
      },
      "hkdSectors": {
        "goods": {
          "vatBasePermille": "10",
          "vatReliefPermille": "8",
          "pitPermille": "5"
        },
        "prod": {
          "vatBasePermille": "30",
          "vatReliefPermille": "24",
          "pitPermille": "15"
        },
        "service": {
          "vatBasePermille": "50",
          "vatReliefPermille": "40",
          "pitPermille": "20"
        }
      },
      "maxInputVnd": "1000000000000",
      "threshold2025": "100000000",
      "threshold2026": "1000000000",
      "pitChoiceCap2027": "10000000000",
      "solverMaxGross": "1200000000000"
    },
    "vn2027": {
      "vatRates": {
        "5": {
          "pct": "5",
          "grossDiv": "105"
        },
        "8": {
          "pct": "8",
          "grossDiv": "108"
        },
        "10": {
          "pct": "10",
          "grossDiv": "110"
        }
      },
      "hkdSectors": {
        "goods": {
          "vatBasePermille": "10",
          "vatReliefPermille": "10",
          "pitPermille": "5"
        },
        "prod": {
          "vatBasePermille": "30",
          "vatReliefPermille": "30",
          "pitPermille": "15"
        },
        "service": {
          "vatBasePermille": "50",
          "vatReliefPermille": "50",
          "pitPermille": "20"
        }
      },
      "maxInputVnd": "1000000000000",
      "threshold2025": "100000000",
      "threshold2026": "1000000000",
      "pitChoiceCap2027": "10000000000",
      "solverMaxGross": "1200000000000"
    }
  },
  "nodes": [
    {
      "id": "isHkdGrossMode",
      "op": "logic.and",
      "args": [
        "$n.isHkdMode",
        "$n.isHkdGrossDir"
      ]
    },
    {
      "id": "isHkdMode",
      "op": "logic.eq",
      "args": [
        "$in.mode",
        {
          "literal": "hkd"
        }
      ]
    },
    {
      "id": "isHkdGrossDir",
      "op": "logic.eq",
      "args": [
        "$in.hkdDir",
        {
          "literal": "gross"
        }
      ]
    },
    {
      "id": "activeHardMax",
      "op": "logic.if",
      "args": [
        "$n.isHkdGrossMode",
        "$p.solverMaxGross",
        "$p.maxInputVnd"
      ]
    },
    {
      "id": "checkedAmount",
      "op": "round.clamp",
      "args": [
        "$in.amount"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$n.activeHardMax"
    },
    {
      "id": "vatPctNum",
      "op": "lookup.exact",
      "args": [
        "$p.vatRates",
        "$in.vatRate"
      ],
      "field": "pct"
    },
    {
      "id": "vatGrossDiv",
      "op": "lookup.exact",
      "args": [
        "$p.vatRates",
        "$in.vatRate"
      ],
      "field": "grossDiv"
    },
    {
      "id": "isVatIncl",
      "op": "logic.eq",
      "args": [
        "$in.vatDir",
        {
          "literal": "incl"
        }
      ]
    },
    {
      "id": "vatPreTaxFromIncl",
      "op": "math.mulDivRound",
      "args": [
        "$n.checkedAmount",
        {
          "int": "100"
        },
        "$n.vatGrossDiv"
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "vatPreTax",
      "op": "logic.if",
      "args": [
        "$n.isVatIncl",
        "$n.vatPreTaxFromIncl",
        "$n.checkedAmount"
      ]
    },
    {
      "id": "vatFromExcl",
      "op": "math.mulDivRound",
      "args": [
        "$n.checkedAmount",
        "$n.vatPctNum",
        {
          "int": "100"
        }
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "vatFromIncl",
      "op": "math.sub",
      "args": [
        "$n.checkedAmount",
        "$n.vatPreTaxFromIncl"
      ]
    },
    {
      "id": "vatTax",
      "op": "logic.if",
      "args": [
        "$n.isVatIncl",
        "$n.vatFromIncl",
        "$n.vatFromExcl"
      ]
    },
    {
      "id": "vatTotalFromExcl",
      "op": "math.add",
      "args": [
        "$n.vatPreTax",
        "$n.vatTax"
      ]
    },
    {
      "id": "vatTotal",
      "op": "logic.if",
      "args": [
        "$n.isVatIncl",
        "$n.checkedAmount",
        "$n.vatTotalFromExcl"
      ]
    },
    {
      "id": "hkdVatBasePermille",
      "op": "lookup.exact",
      "args": [
        "$p.hkdSectors",
        "$in.hkdSector"
      ],
      "field": "vatBasePermille"
    },
    {
      "id": "hkdVatReliefPermille",
      "op": "lookup.exact",
      "args": [
        "$p.hkdSectors",
        "$in.hkdSector"
      ],
      "field": "vatReliefPermille"
    },
    {
      "id": "hkdVatPermille",
      "op": "logic.if",
      "args": [
        "$in.hkdRelief",
        "$n.hkdVatReliefPermille",
        "$n.hkdVatBasePermille"
      ]
    },
    {
      "id": "hkdPitPermille",
      "op": "lookup.exact",
      "args": [
        "$p.hkdSectors",
        "$in.hkdSector"
      ],
      "field": "pitPermille"
    },
    {
      "id": "isHkdNet",
      "op": "logic.eq",
      "args": [
        "$in.hkdDir",
        {
          "literal": "net"
        }
      ]
    },
    {
      "id": "hkdGrossSolved",
      "op": "solve.monotoneLinear",
      "args": [
        "$n.checkedAmount"
      ],
      "domainMin": {
        "int": "0"
      },
      "domainMax": "$p.solverMaxGross",
      "unit": 1,
      "targetMode": "minimum-at-least",
      "maxIterations": 64,
      "terms": [
        {
          "num": "$n.hkdVatPermille",
          "den": {
            "int": "1000"
          },
          "sign": "-",
          "rounding": "HALF_UP"
        },
        {
          "num": "$n.hkdPitPermille",
          "den": {
            "int": "1000"
          },
          "sign": "-",
          "rounding": "HALF_UP"
        }
      ]
    },
    {
      "id": "hkdGross",
      "op": "logic.if",
      "args": [
        "$n.isHkdNet",
        "$n.hkdGrossSolved",
        "$n.checkedAmount"
      ]
    },
    {
      "id": "hkdVat",
      "op": "math.mulDivRound",
      "args": [
        "$n.hkdGross",
        "$n.hkdVatPermille",
        {
          "int": "1000"
        }
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "hkdPit",
      "op": "math.mulDivRound",
      "args": [
        "$n.hkdGross",
        "$n.hkdPitPermille",
        {
          "int": "1000"
        }
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "hkdTotalTax",
      "op": "math.add",
      "args": [
        "$n.hkdVat",
        "$n.hkdPit"
      ]
    },
    {
      "id": "hkdNetRaw",
      "op": "math.sub",
      "args": [
        "$n.hkdGross",
        "$n.hkdTotalTax"
      ]
    },
    {
      "id": "hkdNet",
      "op": "math.max",
      "args": [
        {
          "int": "0"
        },
        "$n.hkdNetRaw"
      ]
    },
    {
      "id": "hkdAnnualized",
      "op": "math.mul",
      "args": [
        "$n.hkdGross",
        {
          "int": "12"
        }
      ]
    },
    {
      "id": "below2026ThresholdMonthly",
      "op": "logic.lte",
      "args": [
        "$n.hkdAnnualized",
        "$p.threshold2026"
      ]
    },
    {
      "id": "below2026ThresholdDirect",
      "op": "logic.lte",
      "args": [
        "$n.hkdGross",
        "$p.threshold2026"
      ]
    },
    {
      "id": "below2025ThresholdDirect",
      "op": "logic.lte",
      "args": [
        "$n.hkdGross",
        "$p.threshold2025"
      ]
    },
    {
      "id": "above2027PitChoiceCapMonthly",
      "op": "logic.gt",
      "args": [
        "$n.hkdAnnualized",
        "$p.pitChoiceCap2027"
      ]
    }
  ],
  "outputs": [
    {
      "id": "vatPreTax",
      "ref": "$n.vatPreTax",
      "type": "money"
    },
    {
      "id": "vatTax",
      "ref": "$n.vatTax",
      "type": "money"
    },
    {
      "id": "vatTotal",
      "ref": "$n.vatTotal",
      "type": "money"
    },
    {
      "id": "hkdGross",
      "ref": "$n.hkdGross",
      "type": "money"
    },
    {
      "id": "hkdVat",
      "ref": "$n.hkdVat",
      "type": "money"
    },
    {
      "id": "hkdPit",
      "ref": "$n.hkdPit",
      "type": "money"
    },
    {
      "id": "hkdTotalTax",
      "ref": "$n.hkdTotalTax",
      "type": "money"
    },
    {
      "id": "hkdNet",
      "ref": "$n.hkdNet",
      "type": "money"
    },
    {
      "id": "hkdAnnualized",
      "ref": "$n.hkdAnnualized",
      "type": "money"
    },
    {
      "id": "below2026ThresholdMonthly",
      "ref": "$n.below2026ThresholdMonthly",
      "type": "boolean"
    },
    {
      "id": "below2026ThresholdDirect",
      "ref": "$n.below2026ThresholdDirect",
      "type": "boolean"
    },
    {
      "id": "below2025ThresholdDirect",
      "ref": "$n.below2025ThresholdDirect",
      "type": "boolean"
    },
    {
      "id": "above2027PitChoiceCapMonthly",
      "ref": "$n.above2027PitChoiceCapMonthly",
      "type": "boolean"
    }
  ],
  "layout": {
    "blocks": [
      {
        "type": "header"
      },
      {
        "type": "quickInputs"
      },
      {
        "type": "kpi",
        "refs": [
          "vatTotal",
          "hkdNet"
        ]
      },
      {
        "type": "breakdown"
      },
      {
        "type": "actions"
      },
      {
        "type": "sources"
      }
    ],
    "mobileTabs": [
      "input",
      "result",
      "detail"
    ]
  },
  "privacy": {
    "storage": "optIn",
    "share": "none",
    "shareFields": [],
    "allowSensitiveShare": false
  },
  "oracles": {
    "manifest": "tools/oracles/index.json",
    "required": [
      "VN-VAT-EXCL-8PCT-10M",
      "VN-VAT-INCL-8PCT-108",
      "VN-VAT-INCL-8PCT-100K-CONSERVATION",
      "VN-HKD-SERVICE-RELIEF-GROSS-50M",
      "VN-HKD-SERVICE-NET-REVERSE-1000",
      "VN-HKD-THRESHOLD-2026-BOUNDARY",
      "VN-VAT-2027-EXCL-10PCT-10M",
      "VN-VAT-2027-INCL-10PCT-100K-CONSERVATION",
      "VN-HKD-2027-RELIEF-EXPIRED-SERVICE-50M",
      "VN-HKD-2027-PIT-CHOICE-10B-BOUNDARY"
    ]
  },
  "acceptance": {
    "capabilities": [
      "amount",
      "boundary",
      "field",
      "inverse"
    ],
    "print": true,
    "offline": true
  }
});
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = descriptor;
  } else {
    root.CalculatorDescriptor = descriptor;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));
