# Ishara evaluation report

Generated 2026-11-28 17:28 Dubai by `python -m evals.run` (from `api/`). The numbers repeat exactly on every run.

## 1. Reading appointment messages

46 labelled messages in English, Arabic and mixed language, including messy WhatsApp texts and messages with missing details ([cases.json](cases.json)).

| Measure | Rules |
|---|---|
| Messages fully correct | 32/46 (69.6%) |
| Entity correct | 17/27 (63.0%) |
| Area correct | 38/38 (100.0%) |
| Domain correct | 43/45 (95.6%) |
| Language correct | 5/5 (100.0%) |
| Date correct | 42/44 (95.5%) |
| Time correct | 41/42 (97.6%) |
| Wrong and not flagged (silent errors) | 3 |
| Flags that pointed at a real mistake | 92.3% |
| Median time per message | 0.06 ms |

**Fully correct by language (rules):** en 23/35, ar 7/9, mixed 2/2

<details><summary>15 field errors (rules): expected vs actual</summary>

| Case | Field | Expected | Actual | Flagged |
|---|---|---|---|---|
| en-med-08 | entity | aster clinic | Appointment venue | yes |
| en-gov-02 | entity | gdrfa | Appointment venue | yes |
| en-gov-04 | entity | municipality | Karama office | **no** |
| en-gov-06 | entity | dewa | Appointment venue | yes |
| en-leg-02 | entity | police | Appointment venue | yes |
| en-leg-04 | entity | notary | Appointment venue | yes |
| en-edu-03 | entity | university | Appointment venue | yes |
| en-oth-01 | entity | emirates nbd | Appointment venue | yes |
| wa-01 | entity | latifa | Appointment venue | yes |
| wa-01 | domain | medical | other | **no** |
| wa-02 | time | 09:30 | 10:00 | yes |
| wa-03 | date | 2026-11-12 | 2026-11-05 | yes |
| miss-01 | domain | medical | other | **no** |
| ar-gov-02 | entity | بلدية | Appointment venue | yes |
| ar-miss-01 | date | 2026-11-06 | 2026-11-05 | yes |

</details>

## 2. Hiding private details

Emirates ID numbers, phone numbers (including Arabic digits), emails and long reference numbers planted in the messages: **20/20 removed (100.0%)** before anything is stored or sent to a model.


## 3. Getting an interpreter booked (simulation)

Each offer: 55% accept, 25% decline, 20% no reply. 8% of confirmed interpreters cancel later. Six demo interpreters, 20 working days, 08:00 to 17:30.

| Measure | Result |
|---|---|
| Requests that got an interpreter | 103/120 (85.8%) |
| Handed to a coordinator | 17/120 (14.2%) |
| Median time to confirm | 32 s |
| 90th percentile time to confirm | 78 s |
| Interpreter cancellations recovered | 3/6 |
| Medical and legal visits given a certified interpreter | 100.0% |
| Interpreter signs the requested language | 100.0% |

**Filled by sign language:** UAE Sign Language 91/104, ASL 10/13, International Sign 2/3

**Learning:** reliability before and after the simulated month.

| Interpreter | Accepted | Declined | No reply | Cancelled | Before | After |
|---|---|---|---|---|---|---|
| Mariam A. | 36 | 10 | 15 | 3 | 0.97 | 0.517 |
| Omar K. | 17 | 12 | 9 | 0 | 0.94 | 0.526 |
| Sana R. | 26 | 18 | 5 | 2 | 0.92 | 0.382 |
| Daniel P. | 5 | 2 | 5 | 0 | 0.9 | 0.697 |
| Fatima H. | 5 | 7 | 3 | 0 | 0.88 | 0.661 |
| Ravi N. | 20 | 16 | 10 | 1 | 0.9 | 0.621 |

**Matching quality:** the confirmed interpreter's median travel was 25 min against 20 min for the nearest qualified interpreter; 72.8% were within 10 minutes of the nearest. 75.7% had experience in the visit type.

## 4. Out-of-scope messages

Messages that are not a Dubai interpreter booking: **7/7 flagged** for the resident to check, **7/7 held** with no interpreter contacted until the resident confirms. Past or far-future dates are refused when confirming.

| Case | Why it is out of scope | What Ishara asked the resident to check |
|---|---|---|
| oos-01 | Greeting, no appointment | location, venue, date, time |
| oos-02 | Not an interpreter request | location, venue |
| oos-03 | Outside Dubai | location, venue, time |
| oos-04 | Appointment already passed | date |
| oos-05 | Gibberish | location, venue, date, time |
| oos-06 | Asks for a phone call | location, venue, date, time |
| oos-07 | Arabic thank-you, no appointment | location, venue, date, time |

## 5. Cost per request

Rules reader: $0. AI reader (llama-3.3-70b-versatile on Groq at $0.59/M input and $0.79/M output tokens, checked 2026-11): about 175 input and 80 output tokens to read a message, plus the after-visit summary, so **$0.00076 a request ($0.76 per 1,000)**. Hosting is about $5 a month in total. Telegram messages are free.

## What this does not show

- The messages are written to look real, not collected from residents. A pilot should add real, consented messages.
- Interpreter behaviour in the simulation is assumed, not measured. Travel times are straight-line estimates.
- Unit and browser tests (in `api/tests` and `web/tests`) check that each rule works; this report measures how well the whole agent does.
