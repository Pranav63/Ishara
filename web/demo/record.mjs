// Records the submission demo against a running local app, with captions burned in.
// Needs the API on :8001 (DEMO_MODE=1) and the web app (WEB, default :3000). From web/: node demo/record.mjs
// Writes demo/ishara-demo.webm (1280x720). The scene captions match demo/SCRIPT.md.
import { chromium } from "playwright";
import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";

const WEB = process.env.WEB ?? "http://127.0.0.1:3000", API = process.env.API ?? "http://127.0.0.1:8001";
const OUT = new URL("./", import.meta.url).pathname, RAW = OUT + "raw/";
const size = { width: 1280, height: 720 };
const wait = ms => new Promise(r => setTimeout(r, ms));

await fetch(`${API}/api/demo/reset`, { method: "POST" });
rmSync(RAW, { recursive: true, force: true }); mkdirSync(RAW, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: RAW, size }, colorScheme: "light", locale: "en-GB", timezoneId: "Asia/Dubai", permissions: ["geolocation"], geolocation: { latitude: 25.14, longitude: 55.23 } });

// A caption bar and a visible pointer, on every page.
await ctx.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const css = document.createElement("style");
    css.textContent = `#demo-cap{position:fixed;inset:auto;margin:0;border:0;overflow:visible;left:50%;bottom:28px;transform:translateX(-50%);max-width:980px;padding:14px 22px;border-radius:14px;background:rgba(14,26,26,.88);color:#fff;font:600 22px/1.35 system-ui,-apple-system,sans-serif;text-align:center;z-index:2147483647;pointer-events:none;transition:opacity .35s}
      #demo-cap:empty{opacity:0}
      #demo-cap::backdrop,#demo-dot::backdrop{display:none}
      #demo-dot{position:fixed;inset:auto;padding:0;overflow:visible;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(11,79,74,.3);border:2px solid rgba(11,79,74,.95);z-index:2147483646;pointer-events:none;transition:transform .15s}
      #demo-dot.down{transform:scale(.6)}
      nextjs-portal{display:none!important}`;
    document.head.append(css);
    const cap = Object.assign(document.createElement("div"), { id: "demo-cap" });
    const dot = Object.assign(document.createElement("div"), { id: "demo-dot" });
    document.body.append(cap, dot);
    // A modal dialog sits in the top layer, above any z-index. The caption and pointer are popovers,
    // re-shown whenever a dialog opens so they stay above it.
    let open = -1;
    setInterval(() => {
      const n = document.querySelectorAll("dialog[open]").length;
      if (n === open) return;
      open = n;
      for (const el of [cap, dot]) { el.popover = "manual"; if (el.matches(":popover-open")) el.hidePopover(); el.showPopover(); }
    }, 100);
    addEventListener("mousemove", e => { dot.style.left = e.clientX + "px"; dot.style.top = e.clientY + "px"; }, true);
    addEventListener("mousedown", () => dot.classList.add("down"), true);
    addEventListener("mouseup", () => dot.classList.remove("down"), true);
  });
});

const page = await ctx.newPage();
const say = async (text, ms = 3200) => {
  await page.evaluate(t => { const c = document.getElementById("demo-cap"); if (c) c.textContent = t; }, text);
  await wait(ms);
};
const tap = async (loc, pause = 500) => {
  await loc.scrollIntoViewIfNeeded();
  const box = await loc.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
  await wait(250);
  await loc.click();
  await wait(pause);
};
const type = (loc, text) => loc.pressSequentially(text, { delay: 55 });
const scrollTo = async (y, steps = 40) => {
  const from = await page.evaluate(() => scrollY);
  for (let i = 1; i <= steps; i++) { await page.evaluate(v => scrollTo(0, v), from + (y - from) * i / steps); await wait(30); }
};

// 1. Welcome
await page.goto(WEB + "/", { waitUntil: "networkidle" });
await page.mouse.move(640, 300);
await say("Ishara books sign language interpreters for Deaf residents, anywhere in the UAE.", 3800);
await say("One message from the hospital becomes a confirmed interpreter. Here is how, in one scroll.", 2500);
const moment = await page.evaluate(() => document.querySelector("#how-it-works").getBoundingClientRect().top + scrollY);
await scrollTo(moment, 50);
await say("Ishara reads the place, area and time, and hides private numbers before anything is saved.", 0);
await scrollTo(moment + 720 * 3.6 * 0.55, 160);
await say("Then the right interpreter is offered, accepts, and a backup waits just in case.", 0);
await scrollTo(moment + 720 * 3.6 + 200, 160);
await scrollTo(moment + 720 * 3.6 + 1400, 60);
await say("Anywhere in the UAE: travel time is part of every match.", 3000);
await scrollTo(0, 50);
await say("Ishara has three roles: residents, interpreters and coordinators.", 3000);
await page.locator(".welcome-roles").scrollIntoViewIfNeeded();
await page.mouse.move(430, 420, { steps: 20 });
await say("The home page shows only the two public ones: someone who needs an interpreter, or an interpreter.", 2000);
await page.mouse.move(850, 420, { steps: 20 });
await wait(1800);
await say("Coordinators are Ishara's own support team, not end users. We meet them at the end.", 3600);

// 2. Resident sign-up
await tap(page.getByRole("button", { name: /I need an interpreter/ }));
await say("Residents sign up with a name and a mobile. Google is optional.", 1200);
await type(page.getByLabel("Your name"), "Layla");
await type(page.getByRole("textbox", { name: /^Mobile/ }), "50 123 4567");
await wait(600);
await tap(page.getByRole("button", { name: "Continue", exact: true }), 1500);
await page.waitForURL(/\/book$/);

// 3. Screenshot to text
await say("No typing needed. Add a screenshot of the SMS from the hospital.", 2200);
await page.locator(".composer input[type=file]").setInputFiles(new URL("../public/samples/sms-hospital.png", import.meta.url).pathname);
await say("It is read on the phone itself. The picture never leaves the device.", 1000);
await page.waitForFunction(() => document.querySelector("textarea")?.value.includes("Rashid"), null, { timeout: 60000 });
await wait(1800);
await tap(page.locator(".composer-send"), 1500);
await page.waitForURL(/\/r\//, { timeout: 20000 });
const residentUrl = page.url();

// 4. Review: someone else, weekly
await say("The agent reads the hospital, area, date and the kind of visit. The Emirates ID is hidden.", 4200);
await say("Nothing is sent until the resident checks it. Layla is booking for her son, Noor.", 1500);
await tap(page.getByRole("button", { name: "Someone else", exact: true }));
await type(page.getByLabel("Their name"), "Noor");
await page.getByLabel("They are your").selectOption("child"); await wait(500);
await say("His follow-ups are every week, so she books four visits at once.", 1200);
await page.getByLabel("How often").selectOption("7"); await wait(500);
await page.getByLabel("Number of visits").fill("4"); await wait(1500);
await tap(page.getByRole("button", { name: "Confirm request", exact: true }), 2500);

// 5. Matching
await say("Ishara matches on sign language, certification for medical visits, travel time and reliability.", 4200);
await scrollTo(500);
await say("The best matches get an offer. A backup is lined up before anyone is needed.", 3500);
const offered = await (await fetch(`${API}/api/r/${residentUrl.split("/r/")[1]}/demo-interpreters`)).json();
const first = offered.find(p => p.status === "pending");

// 6. Interpreter phone
await page.goto(`${WEB}/i/${first.token}`, { waitUntil: "networkidle" });
await say(`This is ${first.name}'s phone. The offer shows the visit, travel time and a reply timer.`, 3800);
await say("The same interpreter for every visit helps, so she can accept all four in one tap.", 1600);
await tap(page.getByRole("button", { name: "Accept all visits" }).first(), 2000);
await say("She gets a briefing: when to leave, the medical words to expect, and how to work the room.", 4200);

// 7. Back to the resident
await page.goto(residentUrl, { waitUntil: "networkidle" });
await say(`Layla sees it confirmed, in English and Arabic, with ${first.name} for all four visits.`, 4500);
await scrollTo(450);
await wait(2000);

// 8. Help now
await page.goto(WEB + "/book", { waitUntil: "networkidle" });
await say("No appointment? Collecting a parcel or documents? Choose Help now.", 1500);
await tap(page.getByRole("button", { name: "Help now", exact: true }), 1200);
await say("Captions right away, a video interpreter in minutes, or someone in person soon.", 3000);
await tap(page.getByRole("button", { name: /Talk now/ }), 1500);
await say("Talk now turns the staff member's speech into large captions. Layla taps or types her replies.", 4500);
await page.keyboard.press("Escape"); await wait(800);
await tap(page.getByRole("button", { name: /Interpreter here/ }), 800);
await tap(page.getByText("Parcel pickup", { exact: true }), 300);
await type(page.getByLabel("Place name (optional)"), "DHL Al Quoz");
await tap(page.getByRole("button", { name: "Use my location" }), 1500);
await say("Her location only picks the nearest area. It stays on the phone.", 3000);

// 9. Emergency
await tap(page.getByRole("button", { name: "Emergency", exact: true }), 1200);
await say("Emergency shows only official UAE channels, including Abu Dhabi's SMS line 5999 for people of determination.", 4500);
await tap(page.getByRole("button", { name: /Show this to someone nearby/ }), 1200);
await say("Or a large message asking someone nearby to call for her, in English and Arabic.", 3800);
await page.keyboard.press("Escape"); await wait(600);

// 10. Coordinator: the third role, Ishara's support team
await page.goto(WEB + "/", { waitUntil: "networkidle" });
await say("The third role: coordinators, the Ishara support team. They are staff, not end users.", 3800);
await tap(page.getByRole("button", { name: "Menu", exact: true }), 800);
await say("They sign in separately, from Ishara team sign-in in the menu.", 1200);
await tap(page.getByRole("link", { name: /Ishara team sign-in/ }), 1500);
await page.waitForURL(/role=coordinator/);
await wait(1500);
await tap(page.getByRole("link", { name: /Demo: explore the console/ }), 1500);
await page.waitForURL(/\/console/);
await wait(2500); // let the map draw
await say("In the console they see every request live on a UAE map, with each offer and the reason for it.", 4200);
await say("When no one is free, the request lands in their queue so a person can step in. They also approve new interpreters.", 4500);

// 11. Evidence and privacy
await page.goto(WEB + "/evidence", { waitUntil: "networkidle" });
await say("We tested it on 51 real-style messages: reading, matching, out-of-scope requests and cost.", 4000);
for (const tab of ["Booking", "Scope", "Cost"]) {
  const t = page.getByRole("tab", { name: new RegExp(tab, "i") }).first();
  if (await t.count()) { await tap(t, 1800); }
}
await say("About a tenth of a cent per request, and hosting at about five dollars a month.", 3500);
await page.goto(WEB + "/privacy", { waitUntil: "networkidle" });
await say("Privacy: what each person can see, what is hidden, and when it is deleted.", 5000);

// 12. Close
await page.goto(WEB + "/#roadmap", { waitUntil: "networkidle" });
await say("Sign language is the start. Next: blind and low vision residents, and more.", 4500);
await page.goto(WEB + "/", { waitUntil: "networkidle" });
await say("Ishara. Every appointment, understood.", 4000);

await ctx.close(); await browser.close();
const [video] = readdirSync(RAW).filter(f => f.endsWith(".webm"));
renameSync(RAW + video, OUT + "ishara-demo.webm"); rmSync(RAW, { recursive: true, force: true });
console.log("Wrote", OUT + "ishara-demo.webm");
