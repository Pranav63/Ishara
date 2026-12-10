# Ishara demo video (about 3 minutes)

`node demo/record.mjs` (from `web/`, with the local API and web app running) records this whole flow with the captions burned in, to `demo/ishara-demo.webm`. The captions are written so the video works with the sound off. Record a voiceover over them if you like; the narration column matches the captions.

| # | Time | Screen | Caption / narration |
|---|------|--------|---------------------|
| 1 | 0:00 | Home: ISHARA / إشارة wordmark | Ishara books sign language interpreters for Deaf residents, anywhere in the UAE. |
| | | Scroll into the pinned moment | One message from the hospital becomes a confirmed interpreter. Here is how, in one scroll. |
| | | SMS highlighted, values fly into the card, numbers hidden | Ishara reads the place, area and time, and hides private numbers before anything is saved. |
| | | Interpreter phone: offer, accept, backup | Then the right interpreter is offered, accepts, and a backup waits just in case. |
| | | UAE photo band | Anywhere in the UAE: travel time is part of every match. |
| | | Back to the top, two role cards | Ishara has three roles: residents, interpreters and coordinators. |
| | | | The home page shows only the two public ones: someone who needs an interpreter, or an interpreter. |
| | | | Coordinators are Ishara's own support team, not end users. We meet them at the end. |
| 2 | 0:35 | "I need an interpreter", name and +971 mobile | Residents sign up with a name and a mobile. Google is optional. |
| 3 | 0:42 | Book screen, screenshot added | No typing needed. Add a screenshot of the SMS from the hospital. |
| | | Reading progress, text appears | It is read on the phone itself. The picture never leaves the device. |
| 4 | 0:55 | Review screen | The agent reads the hospital, area, date and the kind of visit. The Emirates ID is hidden. |
| | | "Someone else", Noor, child | Nothing is sent until the resident checks it. Layla is booking for her son, Noor. |
| | | Repeat every week, 4 visits | His follow-ups are every week, so she books four visits at once. |
| 5 | 1:09 | Request page, live timeline | Ishara matches on sign language, certification for medical visits, travel time and reliability. |
| | | Interpreter phones (demo) | The best matches get an offer. A backup is lined up before anyone is needed. |
| 6 | 1:19 | Interpreter's phone | This is Mariam A.'s phone. The offer shows the visit, travel time and a reply timer. |
| | | "Accept all visits" | The same interpreter for every visit helps, so she can accept all four in one tap. |
| | | Briefing | She gets a briefing: when to leave, the medical words to expect, and how to work the room. |
| 7 | 1:32 | Resident page, confirmed | Layla sees it confirmed, in English and Arabic, with Mariam A. for all four visits. |
| 8 | 1:42 | Help now | No appointment? Collecting a parcel or documents? Choose Help now. |
| | | Three options | Captions right away, a video interpreter in minutes, or someone in person soon. |
| | | Talk now | Talk now turns the staff member's speech into large captions. Layla taps or types her replies. |
| | | Parcel pickup, DHL, location | Her location only picks the nearest area. It stays on the phone. |
| 9 | 2:02 | Emergency sheet | Emergency shows only official UAE channels, including Abu Dhabi's SMS line 5999 for people of determination. |
| | | "Show this to someone nearby" | Or a large message asking someone nearby to call for her, in English and Arabic. |
| 10 | 2:15 | Home, Menu, "Ishara team sign-in" | The third role: coordinators, the Ishara support team. They are staff, not end users. |
| | | Coordinator sign-in panel | They sign in separately, from Ishara team sign-in in the menu. |
| | | Coordinator console, map | In the console they see every request live on a UAE map, with each offer and the reason for it. |
| | | | When no one is free, the request lands in their queue so a person can step in. They also approve new interpreters. |
| 11 | 2:22 | Evidence page, tabs | We tested it on 51 real-style messages: reading, matching, out-of-scope requests and cost. |
| | | Cost tab | About a tenth of a cent per request, and hosting at about five dollars a month. |
| | | Privacy page | Privacy: what each person can see, what is hidden, and when it is deleted. |
| 12 | 2:42 | Roadmap | Sign language is the start. Next: blind and low vision residents, and more. |
| | | Welcome back | Ishara. Every appointment, understood. |

Before recording for the submission, check the numbers in scenes 11 against `web/lib/evidence.json` (rerun `python -m evals.run` in `api/` after changes).
