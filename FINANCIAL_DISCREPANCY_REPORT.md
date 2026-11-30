# Financial Discrepancy Report

- **Total Excel Rows Analyzed:** 575
- **Total Rows with Financial Discrepancies / Flags:** 16

| Excel Row | Customer Name | Site Address | Row Colour | AMOUNT | PAYMENT RECV | BALANCE AMT | Calculated Outstanding | Difference | Issue / Recommended Action |
|---:|---|---|---|---:|---:|---:|---:|---:|---|
| 25 | RAGHU RAJ | SARASWATI NAGAR | NO_COLOUR | FOC | FOC | — | 0.00 | — | AMOUNT is FOC (Free of Cost) |
| 42 | MUSTAFA BHAI SHAJAPURWALA | MASAKIN 69 | NO_COLOUR | 2000 | — | -2000 | 2000.00 | -4000.00 | Negative BALANCE AMT (-2000.0); BALANCE AMT (-2000.0) != AMOUNT - PAYMENT RECV (2000.0); diff = -4000.0 |
| 50 | FURQAN | TRANSPORT NAGAR | NO_COLOUR | — | — | — | — | — | AMOUNT is blank |
| 51 | LABERRY | JASMINE PARK | NO_COLOUR | — | — | — | — | — | AMOUNT is blank |
| 126 | QAID BHAI GHEE(AZIZ AMJERA) | OPP MASAKIN GATE (28) | GREEN | FOC | — | FOC | 0.00 | 0.00 | AMOUNT is FOC (Free of Cost) |
| 145 | SAIFUDDIN BHAI MUKATI GODOWN (JUZER BHAI) | BIJALPUR | GREEN | FOC | — | — | 0.00 | — | AMOUNT is FOC (Free of Cost) |
| 384 | SANDEEP JI | COUNTRY WALK | GREEN | 7000 | — | 7000 | 7000.00 | 0.00 | GREEN (Fully Paid) colour conflicts with calculated outstanding 7000.0; GREEN colour conflicts with BALANCE AMT 7000.0 |
| 426 | ABN SCHOOL REF IDRIS BHAI | CHATRIBAGH | GREEN | — | — | 0 | — | — | AMOUNT is blank; GREEN colour with blank AMOUNT/PAYMENT RECV |
| 427 | ABN SCHOOL REF IDRIS BHAI | CHATRIBAGH | GREEN | — | — | 0 | — | — | AMOUNT is blank; GREEN colour with blank AMOUNT/PAYMENT RECV |
| 428 | ABN SCHOOL REF IDRIS BHAI | CHATRIBAGH | GREEN | — | — | 0 | — | — | AMOUNT is blank; GREEN colour with blank AMOUNT/PAYMENT RECV |
| 501 | HUSSAIN BHAI | SAIFEE NAGAR 14 | GREEN | — | — | 0 | — | — | AMOUNT is blank; GREEN colour with blank AMOUNT/PAYMENT RECV |
| 527 | NAZARMUNIM | MASAKIN 135 | GREEN | — | — | 0 | — | — | AMOUNT is blank; GREEN colour with blank AMOUNT/PAYMENT RECV |
| 567 | AZIZ ANNA | TREASURE FANTASY | BLUE | 3000 | -7000 | 10000 | 10000.00 | 0.00 | Negative PAYMENT RECV (-7000.0) |
| 574 | NEXA SHOWROOMS | INDORE | RED | 207043 | 185024 | 22019 | 22019.00 | 0.00 | RED (Dismantled Without Payment) has PAYMENT RECV = 185024.0 |
| 575 | JUNAID BHAI / ABID BHAI | OMAX CITY | RED | 18000 | 8000 | 10000 | 10000.00 | 0.00 | RED (Dismantled Without Payment) has PAYMENT RECV = 8000.0 |
| 576 | KAILASH PALACE | GUMASTA ROAD | RED | 8000 | 5000 | 3000 | 3000.00 | 0.00 | RED (Dismantled Without Payment) has PAYMENT RECV = 5000.0 |
