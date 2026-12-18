# PROJECTS DATA BASE.xlsx – Migration Preview Report

## 1. Workbook Summary (`WORK DATA`)
- **Total Sheet Rows:** 1045
- **Valid Project Rows to Import:** 609
- **Skipped Rows (Blank / Z-only / Summary Total / Non-Project Notes):** 435
- **Unique Customers to Create:** 436
- **Unique Sites to Create:** 511
- **Individual Projects to Create:** 609

## 2. Project Colour Classification
| Excel Fill Colour | Count | Assigned ERP Colour | ERP Status |
|---|---:|---|---|
| BLUE | 20 | BLUE (Removal / Payment Pending) | PENDING_DISMANTLE |
| GREEN | 538 | GREEN (Completed) | COMPLETED |
| PURPLE | 1 | WHITE (Manual Review: PURPLE) | ACTIVE |
| RED | 6 | RED (Attention Required) | ACTIVE |
| WHITE | 37 | WHITE (Currently Working) | ACTIVE |
| YELLOW | 7 | WHITE (Manual Review: YELLOW) | ACTIVE |

## 3. Assigned Staff Distribution
| Staff | Project Count | ERP Supervisor Mapping |
|---|---:|---|
| ALI | 401 | sup-ali |
| ABDEALI | 137 | sup-abdeali |
| MAMA | 63 | sup-fakhri-mama |
| RAGHU | 3 | Name preserved (`supervisorName`), no login created |
| RAHUL | 2 | Name preserved (`supervisorName`), no login created |
| (BLANK) | 1 | Name preserved (`supervisorName`), no login created |
| MOHIT | 1 | Name preserved (`supervisorName`), no login created |
| ANNA | 1 | Name preserved (`supervisorName`), no login created |

## 4. Duplicate & Data Quality Findings
- **Mobile Numbers Shared Across Different Customer Names:** 30
- **Customer Names With Multiple Mobile Numbers:** 12
- **Similar Site Names (>=80% match) Within Same Customer:** 20
- **Exact Duplicate-Looking Project Candidates (same customer + site + dates + amount):** 0
- **Duplicate `Z` Reference IDs:** 14
- **Incomplete Records (missing mobile/dates/amount):** 255
- **Financial Mismatches / Non-Numeric Cells:** 3
- **Records Flagged for Manual Status Verification:** 26

### Sample Financial Mismatches (first 20)
| Row | Z | Customer | Reason | Amount | Recv | Bal |
|---:|---|---|---|---|---|---|
| 94 | 750.0 | QAID BHAI GHEE(AZIZ AMJERA) | Non-numeric amount: FOC; Non-numeric amount: FOC | FOC |  | FOC |
| 115 | 774.0 | SAIFUDDIN BHAI MUKATI GODOWN (JUZER BHAI) | Non-numeric amount: FOC | FOC |  |  |
| 145 | 804.0 | RAGHU RAJ | Non-numeric amount: FOC; Non-numeric amount: FOC | FOC | FOC |  |

### Sample Manual Status Verification Flags (first 25)
| Row | Z | Customer | Excel Colour | Assigned Colour | Reason |
|---:|---|---|---|---|---|
| 17 | 363.0 | PRAFUL TALKIES | PURPLE | WHITE | Unmapped Excel fill colour 'PURPLE' — defaulted to WHITE (Active) for manual status verification |
| 52 | 805.0 | AJIT KRISH CAR DECOR | WHITE | WHITE | WHITE/Active row has zero balance (verify if scaffolding is still on site) |
| 57 | 713.0 | ABBAS BHAI (HUSSAIN SAIFFY) | YELLOW | WHITE | Unmapped Excel fill colour 'YELLOW' — defaulted to WHITE (Active) for manual status verification |
| 109 | 767.0 | OM CHOUDHARY | WHITE | WHITE | WHITE/Active row has zero balance (verify if scaffolding is still on site) |
| 119 | 778.0 | ABUZER BHAI MANNAN BHAI | YELLOW | WHITE | Unmapped Excel fill colour 'YELLOW' — defaulted to WHITE (Active) for manual status verification |
| 134 | 793.0 | ROMIL JAIN | WHITE | WHITE | WHITE/Active row has zero balance (verify if scaffolding is still on site) |
| 140 | 800.0 | AKSHARAM RESORT PVT. LTD. MOHD AKHTAR | WHITE | WHITE | WHITE/Active row has zero balance (verify if scaffolding is still on site) |
| 142 | 801.0 | AVINASH SIR | YELLOW | WHITE | Unmapped Excel fill colour 'YELLOW' — defaulted to WHITE (Active) for manual status verification |
| 145 | 804.0 | RAGHU RAJ | YELLOW | WHITE | Unmapped Excel fill colour 'YELLOW' — defaulted to WHITE (Active) for manual status verification |
| 153 | 814.0 | BURHAN BHAI | WHITE | WHITE | WHITE/Active row has zero balance (verify if scaffolding is still on site) |
| 165 | 830.0 | DILIP RAJANI | YELLOW | WHITE | Unmapped Excel fill colour 'YELLOW' — defaulted to WHITE (Active) for manual status verification |
| 166 | 831.0 | ARCH VATSAL KALA | WHITE | WHITE | WHITE/Active row has zero balance (verify if scaffolding is still on site) |
| 168 | 841.0 | ARCH VATSAL KALA | WHITE | WHITE | WHITE/Active row has zero balance (verify if scaffolding is still on site) |
| 171 | 834.0 | BURHAN BHAI | WHITE | WHITE | WHITE/Active row has zero balance (verify if scaffolding is still on site) |
| 172 | 835.0 | SOURABH JI | YELLOW | WHITE | Unmapped Excel fill colour 'YELLOW' — defaulted to WHITE (Active) for manual status verification |
| 174 | 837.0 | DEVENDRA JI | YELLOW | WHITE | Unmapped Excel fill colour 'YELLOW' — defaulted to WHITE (Active) for manual status verification |
| 192 | 856.0 | DILIP PAHUJA | WHITE | WHITE | WHITE/Active row has zero balance (verify if scaffolding is still on site) |
| 193 | 858.0 | AJIT KRISH CAR DECOR | WHITE | WHITE | WHITE/Active row has zero balance (verify if scaffolding is still on site) |
| 297 | 297.0 | NEXA SHOWROOMS | RED | RED | RED row has no remark explaining issue |
| 340 | 342.0 | SRIJEET | RED | RED | RED row has no remark explaining issue |
| 343 | 345.0 | AZIZ ANNA | GREEN | GREEN | Invalid date: 20.0.2025 |
| 375 | 374.0 | JUNAID BHAI / ABID BHAI | RED | RED | RED row has no remark explaining issue |
| 382 | 381.0 | KAILASH PALACE | RED | RED | RED row has no remark explaining issue; Invalid date: 31.11.2025 |
| 386 | 385.0 | IDRIS BHAI INTERIOR | GREEN | GREEN | Unparsed date: -; Unparsed date: - |
| 504 | 499.0 | SANDEEP JI | GREEN | GREEN | GREEN row has outstanding balance ₹7000.0 |

### Non-Project Note & Total Rows Excluded
| Row | Reason | Content |
|---:|---|---|
| 278 | TOTAL_SUMMARY_ROW | 3247620 |
| 839 | NON_PROJECT_NOTE_ROW | {"5": "SANSKIRITI COLONY RAU CHOURAHA ME 5X2X20 & 8X2X20 LAGAYA HAI 20.07.2026 KO, USKA NAAM AUR PAYMENT CHECK KARKE DALNA HAI"} |
| 840 | NON_PROJECT_NOTE_ROW | {"5": "SHIV SHANKAR KORAV HASANJI NAGAR ME 16X10 LAGAYA HAI 21.07.2026 KO , USKA PAYMENT CHECK KARKE DALNA HAI"} |
| 843 | NON_PROJECT_NOTE_ROW | {"5": "QAID BHAI GHEEWALA OPP. MASAKIN , 14X8X20 KHOLA AUR 18X12X20 & 12X20 LAGAYA 22.07.2026 KO , USKA PAYMENT CHECK KARKE DALNA HAI"} |
| 845 | NON_PROJECT_NOTE_ROW | {"5": "SHARAFAT BHAI SAIFEE NAGAR 213 ME MACHAN LAGAYA HAI 24.07.2026 KO , USKA PAYMENT CHECK KARKE DALNA HAI"} |