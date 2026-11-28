# Data protection

How Ishara handles personal data in this prototype, and what a real pilot must add. Plain-language version for residents: the in-app [Privacy page](https://ishara-tan.vercel.app/privacy). Measured redaction results: [api/evals/REPORT.md](api/evals/REPORT.md).

## Data map

| Data | Where it comes from | Stored | Who can see it | Kept for |
|---|---|---|---|---|
| Appointment message | Resident pastes it, or Telegram | Yes, **after** identifiers are removed | The resident (private link) and signed-in coordinators | Until 30 days after the visit |
| Emirates ID, phone, email, long reference numbers | Inside the message | **No**: replaced by `[EMIRATES_ID]`, `[PHONE]`, `[EMAIL]`, `[NUMBER]` before storage or any model call | Nobody | Never stored |
| Appointment details (place, area, time, visit type, sign language) | Read from the message, confirmed by the resident | Yes | Resident, coordinators; interpreters only for offers sent to them | Until 30 days after the visit |
| Name and relationship of the person attending, if booked for someone else | Review step | Yes | Resident, coordinators, the assigned interpreter | Until 30 days after the visit |
| Resident name (optional) | Review step | Yes | Resident, coordinators, the assigned interpreter | Until 30 days after the visit |
| Visit notes and summary | Interpreter, after the visit | Yes | Resident, coordinators | Until 30 days after the visit |
| Agent history (offers, accepts, arrival updates) | The agent | Yes | Resident (summary), coordinators | Until 30 days after the visit |
| Interpreter profiles | Seeded demo data (fictional), or an interpreter's sign-up | Yes | Coordinators | Until removed |
| Resident sign-up (name, plus a mobile or an email; Google adds a verified email) | Welcome screen | Yes | The resident, coordinators (to reach them); interpreters see the name only | Until the resident deletes it |
| Interpreter and coordinator accounts (name, email from Google) | Google sign-in at `/join` | Yes; no Google password or token is kept | The account holder, coordinators (for applications) | Until removed |
| Screenshots and photos of messages | Resident, in the message box | **No**: read on the device; only the text the resident sends is stored, after redaction | Nobody | Never stored |
| Location (Help now, optional) | The device | **No**: used on the device to pick the nearest area | Nobody | Never stored |
| Server logs | Backend | Request ID and event type only; no text or names | Project owner (Railway) | Railway's log retention |

## Controls in the code

- **Redaction first**: `api/ishara/redact.py` runs before the message is stored, logged or sent to a model, with Arabic-Indic digits normalised first. It is checked by the evaluation (`api/evals`) and a test that fails if any planted identifier survives.
- **Review before action**: no interpreter is contacted until the resident confirms the details.
- **Least data to interpreters**: they get place, time, visit type and a short briefing, never the original message.
- **Retention**: every request and everything linked to it is deleted automatically `RETENTION_DAYS` (default 30) after the later of its creation and its visit. Runs hourly in the backend loop.
- **Right to erase**: *Delete my request* on the resident's page (`DELETE /api/r/{token}`) removes the request, its offers and its history immediately, and the link from that browser.
- **Access**: private, unguessable links for residents and interpreters; coordinator screens need the operator key outside demo mode.
- **Logs**: IDs and event kinds only.

## Known limits (prototype)

- Redaction recognises number patterns, not names, passport numbers written in words, or health details typed in free text. The resident sees the stored message and can delete it.
- Hosting is outside the UAE (Railway, Vercel), and a hosted model (for example Groq) would process redacted text outside the UAE. Demo data only.
- The SQLite database is not encrypted at rest. Deleting a request removes it from the live database; backups, if enabled, keep it until they expire.
- Deleting a confirmed request removes the job from the interpreter's page without a separate message.

## Before a real pilot

- [ ] Host the app, database and model processing in the UAE, or under an approved transfer basis.
- [ ] Legal review against the UAE Personal Data Protection Law (Federal Decree-Law 45 of 2021) and UAE health data rules, plus the requirements of any partner hospital or government entity.
- [ ] Data processing agreements with the hosting and model providers.
- [ ] Consent wording reviewed with Deaf community representatives, available in Emirati Sign Language video as well as text.
- [ ] Encryption at rest and a backup retention policy that matches the 30-day rule.
- [ ] Wider redaction (passport and visa numbers, names) and an incident response procedure.
- [ ] Real, consenting interpreters in place of the demo roster.

This document describes the software; it is not legal advice.
