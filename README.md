# Ishara

Interpreter dispatch agent for UAE Sign Language. A Deaf resident forwards an appointment message, reviews the inferred details, and approves before the agent contacts interpreters. The agent offers the slot to qualified interpreters in waves, confirms in English and Arabic, briefs the interpreter, keeps a pre-warmed backup, and replaces the interpreter automatically if they cancel. Each outcome (completed, declined, unanswered or cancelled after accepting) updates that interpreter's reliability score, which the next match uses; the coordinator timeline shows each update.

## Run locally

```bash
# API, from the repository root (fictional-data demo, rules-based)
cd api
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
python -m pytest
DEMO_MODE=1 LLM_PROVIDER=none .venv/bin/python -m uvicorn --factory ishara.main:create_app --reload --host 127.0.0.1 --port 8001

# Web, in a second terminal from the repository root (Node.js 24)
cd web
npm ci
ISHARA_API_URL=http://127.0.0.1:8001 npm run dev -- --hostname 127.0.0.1 --port 3001
```

Open http://127.0.0.1:3001. These commands explicitly connect the frontend on `3001` to the API on `8001`, avoiding other local projects. Run each server in its own terminal and leave both running. The API command works without activating the virtual environment. The frontend command overrides a stale `ISHARA_API_URL` in `web/.env.local`; without an override, the proxy defaults to port `8000`. Development output goes to `web/.next-dev`; production builds use `web/.next`, so building does not overwrite the running development server's chunks.

Verify both servers with `curl -fsS http://127.0.0.1:8001/api/health` and `curl -fsS http://127.0.0.1:3001/api/health`; both should return `{"ok":true}`. If the frontend says the service is unavailable, check that the API is running on the same port as `ISHARA_API_URL`. `npm run start` requires a successful `npm run build` first; use `npm run dev` for local editing. Stop the server before reinstalling dependencies or removing its build output. Do not run two development servers against the same `web/.next-dev` directory.

`.env.example` documents settings; the API reads process environment variables, rather than loading that file automatically. For local production-style operator sign-in, set `DEMO_MODE=0`, a random `ISHARA_OPERATOR_KEY` of at least 32 characters, and `OPERATOR_COOKIE_SECURE=0` only for local HTTP. Public deployments keep secure cookies enabled.

## Language, appearance and the agent

The shared display controls switch the interface between English and Arabic, including right-to-left reading order. They also offer light, dark or device-controlled appearance, three text sizes, high contrast, reduced motion, and text-first mode. Preferences are saved on the current browser. Incoming appointment text, names, free-text notes and operator audit messages retain their source language; the language switch does not claim to translate them.

**The agent orb** is Ishara's single visual identity: the hand mark inside a gradient that flows while the agent is working, turns green when an interpreter is confirmed and amber when coordinator help is needed. It signs the "What Ishara has done" timeline on the request and coordinator views. It is decorative and hidden from assistive technology; the timeline and status text carry the meaning, text-first mode hides the orb, and Reduce Motion keeps it still.

**Home page.** The hero is one heading and one box: paste the appointment message (small SMS, email and WhatsApp icons show where it can come from), or press "Try an example" to cycle through a hospital, Emirates ID and school message. Privacy sits behind the shield button, and the optional name is asked for on the review step. Above the heading, Ishara's agent is a WebGL orb (the [React Bits](https://reactbits.dev) Orb, installed with `npx shadcn@latest add @react-bits/Orb-TS-CSS` from `web/`) that leans toward the pointer, waves when tapped and wakes while the resident writes; it is decorative, stays still under Reduce Motion and is hidden in text-first and high-contrast modes. Below the hero, a scroll story explains the service: a statement that lights up word by word, a pinned journey whose chapter cards flip as you scroll (with what the agent does meanwhile), four feature tiles and a closing call to action. With Reduce Motion or text-first mode the story becomes a plain list, and screen readers always get every chapter in order.

## Evidence and data protection

- **Evaluation**: `cd api && .venv/bin/python -m evals.run` scores message reading (46 labelled English, Arabic and mixed messages, expected vs actual), redaction of planted identifiers, and a simulated month of bookings. It writes [api/evals/REPORT.md](api/evals/REPORT.md) and `web/lib/evidence.json`, which the in-app **Evidence** page (Menu → Evidence, `/evidence`) shows. With `LLM_*` set, it also scores the AI reader on the same messages. `api/tests/test_evals.py` fails if redaction misses anything or reading accuracy drops below its current floor.
- **Privacy**: requests are deleted 30 days after the visit (`RETENTION_DAYS`), residents can delete theirs at any time from their request page, and the **Privacy** page (`/privacy`) explains this in English and Arabic. See [DATA_PROTECTION.md](DATA_PROTECTION.md) for the data map and pilot checklist.

## Request review and coordinator queue

The home page is the resident's request form. Submitting opens a private request page for review; after confirmation, the resident follows matching and arrival updates there. A visible Requester / Coordinator switch appears after operator sign-in or in explicit demo mode. The Requests button reopens recent work; coordinators can search all stored requests by place, area, name or request ID, filter by status and Dubai appointment dates, and sort by creation or appointment time. Results are capped at 100 matches; narrow the filters to find older work. Selecting a request keeps subsequent live updates scoped to it. Residents do not need that workspace to request an interpreter. Help, privacy information and display settings are in Menu. Accept/decline controls on the map are an explicitly labelled demo simulation; production coordinators wait for replies from interpreters’ private pages.

Requester history stores up to 100 private link tokens in this browser, without appointment text or names. Opening a private request link adds it to this history; it cannot recover links never opened on this browser or sync across devices. The Requests dialog refreshes statuses while open and offers search, status, appointment date and sort controls. Rows use archive/restore icons with accessible labels and tooltips. Archive all shown asks for confirmation and only affects the currently filtered results (up to 100), using one atomic server transaction or browser-storage write. Current and Archived views support reversible archiving: resident archives stay in this browser, while operator archives persist in SQLite and are shared with coordinators. Archiving does not cancel matching, withdraw offers or remove an escalation from the support queue. Removing a saved link clears both its local history and archive entry without cancelling the appointment or deleting server data. These bearer links grant access: remove saved links on shared devices and keep separate browser profiles for different people.

`POST /api/parse` previews what the agent understands from a message without storing it: it redacts identifiers first and uses the rules parser only. The home page no longer calls it while the resident types; the review step shows the reading instead.

After parsing, requests remain in `reviewing` until the resident confirms the place, Dubai date/time, duration, domain and sign language, and optionally adds their name. The private requester link allows corrections and approval; no interpreter receives an offer before approval. Telegram also requires the requester to confirm the parsed appointment and accepts private chats only; groups and channels cannot create or act on requests.

Operator sign-in uses an HttpOnly session cookie. Request lists, interpreter invites, metrics, the full activity stream and the coordinator queue require operator access outside explicit demo mode. Requester and interpreter live streams use their private link token and send refresh signals scoped to that role. Keep invite links private: possession of a link grants that role's access.

When local matching is exhausted, a durable escalation appears in the operator's coordinator queue. A coordinator can acknowledge it with a note, and the requester sees whether it is still awaiting acknowledgment. This is an in-app work queue, not an email, SMS or promise that somebody has been notified. A real pilot needs a staffed queue and a response procedure.

## Arrival updates, remote support and signed confirmation

- The assigned interpreter can share a 5, 10 or 15 minute arrival estimate, or report arrival, from their invite page or the demo console. The requester's private page updates through the existing live stream and polling. Estimates are interpreter-reported, without GPS tracking. An elapsed estimate asks for a new update; it never claims the interpreter has arrived. Cancelling clears the old interpreter's estimate.
- When all local matches are exhausted, the requester can open [CDA Sanad Relay](https://www.cda.gov.ae/en/sanad-relay-center). The default portal is `https://sanadrelay.cda.gov.ae/`; set `REMOTE_INTERPRETER_URL` in the API environment to another approved HTTPS service, or leave it empty to disable the handoff. This opens the external service; it does not book an interpreter or bypass provider registration and availability. No appointment information or private tokens are sent in the link. Provider sign-in and an actual call still need acceptance testing.
- Set `CONFIRMATION_VIDEO_URL` in the API environment to a reviewed, licensed Emirati Sign Language video. A path such as `/sign/confirmed.mp4` is served from `web/public/sign/confirmed.mp4`; an HTTPS video URL also works. Playback uses native controls, never autoplays, and retains a written alternative if the recording cannot load. No confirmation recording is bundled: the official material found online describes other services, not an Ishara booking.

The generic confirmation recording must sign this exact message: **“An interpreter has been confirmed for your appointment. Read their name and your appointment details on this page.”** It confirms booking status only; names, dates and places remain in the written confirmation. Have Emirati Sign Language users review the recording and its meaning before enabling it. Keep the signer’s full signing space visible. The player shows a text equivalent in English or Arabic.

Restart the API after changing these environment variables. On an existing database, startup adds the arrivals table without replacing requests.

## Prepare for your visit

Once a request is confirmed or matching, the request page offers **Add to calendar** (a standard `.ics` file), **Directions** (opens Google Maps for the venue) and **Share status** (the system share sheet, or copying the private link, with a warning that anyone holding the link can see the appointment). Residents can write **questions for staff** in advance; they are kept only in this browser, per request, and appear as one-tap quick messages in Conversation.

## Who sees which screen

The first screen (`/`) asks **who are you today?** Residents give a name plus a mobile or an email (or use Google) and go to booking (`/book`); interpreters sign up with Google, describe their skills and wait for a coordinator's approval, then work from their phone page (`/i/…`); coordinators sign in with Google (or an access key) and use the console (`/console`). In demo mode the interpreter and coordinator cards also offer a no-sign-in demo door. **Need to talk right now?** opens live captions without an account.

## Booking for someone else, repeat visits, emergency

On the review step, **Who is this for?** can be *Someone else*: their name, how they relate to you and whether you will be there too. The interpreter sees who to meet and who booked. **Repeat** books every week or every 2 weeks, up to 12 visits within the next year; each visit is its own request and the request page links the visits. Whoever accepts one visit is offered the rest first (marked "already booked for this series") and can **Accept all visits** in one tap, so the person sees the same interpreter each time; a date they cannot do goes to others as usual. **Emergency** (welcome screen and resident header) lists only official UAE channels from u.ae (999 police, 998 ambulance, 997 civil defence; Abu Dhabi SMS 5999 for people of determination; the Dubai Ambulance app, formerly DCAS SOS, with App Store and Google Play links) and a large "please call for me" message to show people nearby. Ishara does not send emergency help itself.

## Help now and screenshots

Not every visit has an appointment message. **I need help now** on the home page offers three things, fastest first: **Talk now** opens the conversation screen at once (no booking), **Video interpreter** opens the remote interpreting service, and **Interpreter here** sends a walk-in request ("Parcel pickup at DHL, in Al Quoz, now") that the agent reads as "within the half hour". The resident still checks the details before anyone is contacted. **Use my location** only picks the nearest supported area on the device; the position is not sent.

The image button in the message box (or pasting/dropping an image) reads a screenshot or photo **on the device** with Tesseract (English and Arabic) and puts the text in the box to check and edit. The image is never uploaded; the first use downloads the reading engine and language data from a public CDN.

## Conversation (text bridge)

During the visit, **Conversation** on the request page opens a full-screen text bridge. Live captions show what staff say, using the browser's speech recognition (`SpeechRecognition`, `webkitSpeechRecognition` in Safari) in English or Gulf Arabic (`ar-AE`). The resident types replies or taps quick messages, which are written in the staff member's language; the latest reply can be turned 180° to face staff across a desk, and optionally read aloud with speech synthesis. Where recognition is unavailable, staff type into the same screen instead.

Ishara does not store or send the conversation, but the browser's own speech service processes the audio (Google in Chrome, Apple in Safari). Recognition quality, Arabic dialect handling and microphone permission prompts vary by browser and device, and need testing with Deaf participants and staff in a real clinic. Captions support a conversation; they do not replace a qualified interpreter for medical or legal decisions.

## DeafBlind accessibility verification

The requester page has a saved **Text-first mode** that turns off video, flashing and vibration while retaining written updates. Arrival announcements change by the minute, rather than every second. The staff message uses a native modal dialog for keyboard focus containment, Escape to close, and focus return. Network failures leave a visible stale-data warning.

Software checks do not establish Braille display compatibility. Real hardware testing has not been completed. Run these checks with DeafBlind participants and record the display model, firmware, screen reader/version, browser, OS, language and pass/fail result:

| Setup | Checks |
| --- | --- |
| NVDA + a refreshable Braille display on Windows, with Chrome and Firefox | Navigate headings and controls using display keys; read status, appointment, confirmation and ETA; receive an update without losing focus. |
| VoiceOver + a paired Braille display on iOS, with Safari | Read and activate controls; enable text-first mode; verify it survives reload; open and dismiss the staff message; verify focus returns. |
| English and Arabic, including the participant's preferred Braille translation table | Verify language changes, reading order, names, Dubai dates/times and minute values with the participant. |

Exercise confirmation, 5-minute ETA, revised ETA, elapsed estimate, explicit arrival, interpreter cancellation/replacement, no local match, failed video and network loss. Ensure no essential information depends on video, colour, sound, vibration or visual position. Verify the external Sanad Relay journey separately; a video service is not a substitute for tactile interpreting or accessible text support for every DeafBlind user.

API regressions: `api/.venv/bin/python -m pytest api/tests -q`. Web compilation and types: `cd web && npm run build`.

## Language model (optional)

Everything works with `LLM_PROVIDER=none`. To let a model read messy messages and write plain-language summaries:

```bash
ollama pull qwen2.5:7b-instruct
LLM_PROVIDER=ollama LLM_MODEL=qwen2.5:7b-instruct uvicorn --factory ishara.main:create_app --port 8000
```

Optional hosted model: use an OpenAI-compatible endpoint and set `LLM_PROVIDER=openai`, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`. Check that provider's data handling and usage terms before enabling it. The model never decides who gets the job; matching is deterministic. At most two model parsing jobs run per API process; additional requests use the rules immediately and still require resident review. This bounds concurrent work, not monthly provider spend. Leave `LLM_PROVIDER=none` for the zero-cost, offline parsing path.

## Deploy

The frontend and API deploy separately. The current API needs a long-running process, one worker and persistent SQLite storage; its offer-expiry timer and Telegram polling run inside that process. Do not deploy this API as a Vercel Function or increase its replica count. [Vercel Functions have execution-duration limits](https://vercel.com/docs/functions/configuring-functions/duration); converting the API to that model would require separate durable scheduling and database work.

### Vercel frontend

Import [Pranav63/Ishara](https://github.com/Pranav63/Ishara) and set:

| Setting | Value |
| --- | --- |
| Framework preset | Next.js |
| Root Directory | `web` |
| Node.js | `24.x` |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | Next.js default |
| Environment variable | `ISHARA_API_URL=https://your-public-api-origin` |

Set the [Root Directory in project settings](https://vercel.com/docs/builds/configure-a-build). Put `ISHARA_API_URL` in the required Production/Preview environments, then redeploy: [environment changes apply to new deployments](https://vercel.com/docs/environment-variables). The rewrite is resolved at build time. Leave `NEXT_PUBLIC_API_URL` unset so requests and operator cookies stay on the frontend's origin. Never expose operator, Telegram or model keys through `NEXT_PUBLIC_*`.

Without `ISHARA_API_URL` on Vercel, the frontend can build but booking and live updates remain unavailable. A frontend deployment alone is not a working dispatch service.

### Persistent API host

Build with the API directory as the Docker context:

```bash
docker build -t ishara-api ./api
```

Use a single always-running container, mount persistent storage at `/data`, expose the container's `PORT` (default `8000`) behind HTTPS, and use `/api/health` as its health check. Set these API environment variables:

| Variable | Production value |
| --- | --- |
| `DEMO_MODE` | `0` |
| `ISHARA_OPERATOR_KEY` | A unique secret of at least 32 characters, stored in the host's secret settings |
| `OPERATOR_COOKIE_SECURE` | `1` |
| `ISHARA_DB` | `/data/ishara.db` |
| `ALLOWED_ORIGINS` | Exact frontend origins, comma-separated; no wildcard |
| `LLM_PROVIDER` | `none` initially; model use is optional |
| `GOOGLE_CLIENT_ID` | The Google OAuth web client ID used by **Sign up or sign in** (`/join`). Public; the client secret is not used |
| `COORDINATOR_EMAILS` | Comma-separated Google emails allowed to sign in as coordinators (in demo mode anyone can) |
| `SESSION_SECRET` | A random secret of at least 32 characters, so sign-ins survive restarts |

The app refuses production startup without an operator key. A new production database has no interpreter roster: production does not provision the fictional demo people. Reviewed onboarding is still needed before real dispatch. SQLite schema additions run at startup; back up the database before deployments and test restoring it. Keep demo and production databases separate; switching off demo mode does not erase existing data. Use a staging API and database for Vercel previews instead of connecting them to residents' production data. Configure the HTTPS proxy to allow streaming responses and disable buffering for `/api/stream`; clients also refresh through polling.

For Railway, connect the GitHub repository, select Root Directory `/api`, and set the Railway Config File to `/api/railway.json`. The checked-in configuration selects the Dockerfile, one instance, `/api/health`, and an always-running process. Attach a persistent volume at `/data` before deploying. [Railway's config-file path is relative to the repository, independently of the service root](https://docs.railway.com/deployments/monorepo).

Railway Hobby includes $5 of monthly resource usage, but its [minimum nonzero compute hard limit is $10](https://docs.railway.com/cli/usage). A $5 alert is not a $5 spending cap. Compute limits apply to the whole workspace and can stop other projects; Railway Agent has a separate spending limit that can be set to $0 without disabling Ishara. Obtain approval for the actual budget before starting billed services. A hard limit is a shutdown threshold, not a guarantee that taxes or retained storage cannot add to the bill. Do not enable sleeping while relying on offer expiry and Telegram polling.

### Release checks

GitHub Actions runs API regressions on Python 3.12 and a clean frontend installation/build on Node.js 24 for pushes to `main` and pull requests. After deployment, verify `/api/health` through the frontend origin, operator login/logout, private requester and interpreter links, approval before dispatch, arrival updates, cancellation/replacement, and coordinator acknowledgment. Verify that an unauthenticated visitor cannot open operator data or the global stream. Exercise a stream reconnect; a disconnect must not lose the visible appointment state.

## Data handling

Pattern-based redaction removes recognized Emirates IDs, phone numbers, email addresses and long numbers from appointment messages and visit notes before storage or model processing. It does not anonymize names, free-text medical/legal details, or every possible identifier. Appointment data and private link tokens remain sensitive. Interpreters in `seed.py` are fictional and must be replaced through a reviewed onboarding process before real dispatch.

For a real pilot, select approved hosting and model processing locations, define consent and retention/deletion procedures, protect backups, add monitoring and abuse controls, and test with local Deaf and DeafBlind participants. Production operator protection and scoped streams reduce exposure; they do not establish a security or accessibility certification. Reviewed signing videos, an actual remote-provider call and physical Braille-display tests remain separate acceptance checks.
