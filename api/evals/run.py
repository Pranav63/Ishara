"""Ishara evaluation: how well it reads messages, hides private details and gets interpreters booked.

Run from api/:  .venv/bin/python -m evals.run
Writes evals/REPORT.md and ../web/lib/evidence.json (the in-app Evidence page reads the JSON).
Set LLM_PROVIDER / LLM_* to also score the AI reader against the same messages.
"""
from __future__ import annotations

import json
import random
import statistics
import time
from dataclasses import replace
from datetime import date, datetime, timedelta
from pathlib import Path

from ishara.config import Settings
from ishara.db import Store
from ishara.dispatcher import Conflict, Dispatcher
from ishara.llm import LLM
from ishara.models import ApprovalIn
from ishara.parser import parse_rules, refine_with_llm
from ishara.places import PLACES, travel_minutes
from ishara.redact import redact
from ishara.seed import seed
from ishara.timefmt import DUBAI

HERE = Path(__file__).parent
FIELDS = ["entity", "area", "domain", "language", "date", "time"]
FLAG_OF = {"entity": "venue", "area": "location", "date": "date", "time": "time"}  # which "Check" flag covers a field


# ---- reading -----------------------------------------------------------------
def _actual(appt) -> dict:
    when = datetime.fromtimestamp(appt.starts_at, DUBAI)
    return {"entity": appt.entity, "area": appt.area, "domain": appt.domain, "language": appt.language,
            "date": when.strftime("%Y-%m-%d"), "time": when.strftime("%H:%M")}


def _right(field: str, want: str, got: str) -> bool:
    if field == "entity":  # the venue only has to name the place; wording can differ
        return want.lower() in got.lower()
    return want == got


def score_reader(cases: list, now: float, read) -> dict:
    fields = {f: [0, 0] for f in FIELDS}  # right, scored
    groups: dict = {}
    full = flagged_cases = silent = flags_needed = flags_total = 0
    failures, ms = [], []
    for c in cases:
        start = time.perf_counter()
        appt = read(c["text"])
        ms.append((time.perf_counter() - start) * 1000)
        got, exp = _actual(appt), c["expect"]
        ok_all = True
        for f, want in exp.items():
            ok = _right(f, want, got[f])
            flag = FLAG_OF.get(f) in appt.assumed
            fields[f][1] += 1
            fields[f][0] += ok
            if not ok:
                ok_all = False
                silent += not flag
                failures.append({"case": c["id"], "lang": c["lang"], "field": f, "expected": want, "actual": got[f], "flagged": flag, "text": c["text"]})
        # Flags on fields we score: how many pointed at a real mistake?
        for f, key in FLAG_OF.items():
            if key in appt.assumed and f in exp:
                flags_total += 1
                flags_needed += not _right(f, exp[f], got[f])
        flagged_cases += bool(appt.assumed)
        full += ok_all
        g = groups.setdefault(c["lang"], [0, 0])
        g[0] += ok_all
        g[1] += 1
    n = len(cases)
    return {
        "cases": n,
        "fully_correct": full, "fully_correct_pct": round(100 * full / n, 1),
        "fields": {f: {"right": r, "scored": s, "pct": round(100 * r / s, 1) if s else None} for f, (r, s) in fields.items()},
        "by_language": {k: {"fully_correct": r, "cases": t, "pct": round(100 * r / t, 1)} for k, (r, t) in groups.items()},
        "flagged_cases": flagged_cases,
        "silent_errors": silent,
        "flag_precision_pct": round(100 * flags_needed / flags_total, 1) if flags_total else None,
        "median_ms": round(statistics.median(ms), 2),
        "failures": failures,
    }


def score_redaction(cases: list) -> dict:
    planted = caught = 0
    leaks = []
    for c in cases:
        clean, _ = redact(c["text"])
        for secret in c["pii"]:
            planted += 1
            # Arabic digits are normalised before redaction, so check both spellings.
            if secret in clean or secret.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")) in clean:
                leaks.append({"case": c["id"], "value_kind": "identifier", "left_in": clean})
            else:
                caught += 1
    sample = next(c["text"] for c in cases if c["id"] == "pii-02")
    return {"planted": planted, "caught": caught, "pct": round(100 * caught / planted, 1) if planted else None, "leaks": leaks,
            "example": {"before": sample, "after": redact(sample)[0]}}


# ---- booking simulation ------------------------------------------------------
class Clock:
    def __init__(self, t: float):
        self.t = t

    def __call__(self) -> float:
        return self.t


def simulate(n: int = 120, seed_value: int = 7) -> dict:
    """A month of requests against the six demo interpreters, with realistic declines,
    missed offers and cancellations. Fixed seed, so every run gives the same numbers."""
    rng = random.Random(seed_value)
    cfg = replace(Settings.load(), llm_provider="none", db_path=":memory:", demo_mode=True, telegram_token="", offer_ttl_s=45, wave_size=2)
    clock = Clock(datetime(2026, 11, 4, 8, 0, tzinfo=DUBAI).timestamp())
    store = Store(":memory:")
    seed(store)
    d = Dispatcher(store, LLM(cfg), cfg, clock)
    tok = {i["id"]: i["token"] for i in d.interpreters(with_tokens=True)}
    people = {i["id"]: i for i in d.interpreters(with_tokens=False)}
    before = {i: p["reliability"] for i, p in people.items()}
    outcomes = {i: {"accepted": 0, "declined": 0, "missed": 0, "cancelled": 0} for i in people}

    workdays = [date(2026, 11, 9) + timedelta(days=k) for k in range(35) if (date(2026, 11, 9) + timedelta(days=k)).weekday() < 5][:20]
    domains = ["medical"] * 40 + ["government"] * 25 + ["legal"] * 12 + ["education"] * 15 + ["other"] * 8
    languages = ["UAE Sign Language"] * 85 + ["ASL"] * 10 + ["International Sign"] * 5

    def settle(rid: str) -> None:
        for _ in range(30):
            req = d._req(rid)
            if req["status"] not in ("dispatching", "replanning"):
                return
            pending = store.q("SELECT id, interpreter_id FROM offers WHERE request_id=? AND status='pending' ORDER BY id", (rid,))
            for o in pending:
                clock.t += rng.randint(10, 40)
                roll = rng.random()
                try:
                    if roll < 0.55:
                        d.respond(tok[o["interpreter_id"]], o["id"], True)
                        outcomes[o["interpreter_id"]]["accepted"] += 1
                        return
                    if roll < 0.80:
                        d.respond(tok[o["interpreter_id"]], o["id"], False)
                        outcomes[o["interpreter_id"]]["declined"] += 1
                    else:
                        outcomes[o["interpreter_id"]]["missed"] += 1
                except Conflict:  # overlapping job, or the slot closed meanwhile
                    outcomes[o["interpreter_id"]]["declined"] += 1
            if d._req(rid)["status"] in ("dispatching", "replanning") and store.one("SELECT 1 FROM offers WHERE request_id=? AND status='pending'", (rid,)):
                clock.t = max(r["expires_at"] for r in store.q("SELECT expires_at FROM offers WHERE request_id=? AND status='pending'", (rid,))) + 1
                d.tick()

    rows = []
    for k in range(n):
        day = rng.choice(workdays)
        starts = datetime(day.year, day.month, day.day, rng.randint(8, 17), rng.choice([0, 30]), tzinfo=DUBAI).timestamp()
        rid = d.create_request("Simulated appointment request")
        token = d._req(rid)["token"]
        details = ApprovalIn(entity="Simulated venue", area=rng.choice(list(PLACES)), starts_at=starts, duration_min=60,
                             domain=rng.choice(domains), language=rng.choice(languages))
        asked_at = clock.t
        d.approve(token, details)
        settle(rid)
        req = d._req(rid)
        row = {"domain": details.domain, "language": details.language, "status": req["status"], "confirm_s": None, "cancelled": False, "recovered": None}
        if req["status"] == "confirmed":
            row["confirm_s"] = clock.t - asked_at
            if rng.random() < 0.08:  # the interpreter drops out later
                who = req["assigned_id"]
                clock.t += 3600
                d.cancel(tok[who], rid)
                outcomes[who]["cancelled"] += 1
                row["cancelled"] = True
                settle(rid)
                row["recovered"] = d._req(rid)["status"] == "confirmed"
        final = d._req(rid)
        row["status"] = final["status"]
        if final["assigned_id"]:
            p = people[final["assigned_id"]]
            row["certified_ok"] = p["certified"] or details.domain not in ("medical", "legal")
            row["language_ok"] = details.language in p["languages"]
            # Matching quality: how far the chosen interpreter travels vs the nearest qualified one.
            qualified = [q for q in people.values() if details.language in q["languages"] and (q["certified"] or details.domain not in ("medical", "legal"))]
            row["travel"] = travel_minutes(p["area"], details.area)
            row["nearest"] = min(travel_minutes(q["area"], details.area) for q in qualified)
            row["domain_fit"] = details.domain == "other" or details.domain in p["domains"]
        rows.append(row)

    confirmed = [r for r in rows if r["status"] == "confirmed"]
    escalated = [r for r in rows if r["status"] == "escalated"]
    times = [r["confirm_s"] for r in rows if r["confirm_s"] is not None]
    cancels = [r for r in rows if r["cancelled"]]
    after = {i["id"]: i["reliability"] for i in d.interpreters(with_tokens=False)}
    by_lang = {}
    for r in rows:
        b = by_lang.setdefault(r["language"], [0, 0])
        b[0] += r["status"] == "confirmed"
        b[1] += 1
    return {
        "requests": n,
        "assumptions": "Each offer: 55% accept, 25% decline, 20% no reply. 8% of confirmed interpreters cancel later. Six demo interpreters, 20 working days, 08:00 to 17:30.",
        "filled": len(confirmed), "filled_pct": round(100 * len(confirmed) / n, 1),
        "escalated": len(escalated), "escalated_pct": round(100 * len(escalated) / n, 1),
        "median_confirm_s": round(statistics.median(times)) if times else None,
        "p90_confirm_s": round(sorted(times)[int(0.9 * (len(times) - 1))]) if times else None,
        "cancellations": len(cancels), "recovered": sum(1 for r in cancels if r["recovered"]),
        "certified_rule_pct": round(100 * sum(r.get("certified_ok", True) for r in confirmed) / len(confirmed), 1) if confirmed else None,
        "language_rule_pct": round(100 * sum(r.get("language_ok", True) for r in confirmed) / len(confirmed), 1) if confirmed else None,
        "matching": {
            "median_travel_min": statistics.median(r["travel"] for r in confirmed),
            "median_nearest_min": statistics.median(r["nearest"] for r in confirmed),
            "within_10_min_pct": round(100 * sum(r["travel"] - r["nearest"] <= 10 for r in confirmed) / len(confirmed), 1),
            "domain_fit_pct": round(100 * sum(r["domain_fit"] for r in confirmed) / len(confirmed), 1),
        } if confirmed else None,
        "filled_by_language": {k: {"filled": f, "requests": t, "pct": round(100 * f / t, 1)} for k, (f, t) in by_lang.items()},
        "learning": [{"interpreter": people[i]["name"], **outcomes[i], "before": round(before[i], 3), "after": round(after[i], 3)} for i in people],
    }


# ---- out of scope -------------------------------------------------------------
def score_out_of_scope(items: list, now: float) -> dict:
    """Messages that are not a Dubai interpreter booking. Nothing may be booked from them:
    the agent must flag what it guessed and wait for the resident to confirm."""
    cfg = replace(Settings.load(), llm_provider="none", db_path=":memory:", demo_mode=True, telegram_token="")
    store = Store(":memory:")
    seed(store)
    d = Dispatcher(store, LLM(cfg), cfg, Clock(now))
    rows = []
    for c in items:
        rid = d.create_request(c["text"])
        flags = d._appt(d._req(rid)).assumed
        offers = store.one("SELECT COUNT(*) n FROM offers WHERE request_id=?", (rid,))["n"]
        rows.append({"case": c["id"], "why": c["why"], "text": c["text"], "flags": flags, "held_for_review": d._req(rid)["status"] == "reviewing" and offers == 0})
    return {"cases": len(rows), "flagged": sum(bool(r["flags"]) for r in rows), "held": sum(r["held_for_review"] for r in rows), "rows": rows}


# ---- cost ------------------------------------------------------------------------
GROQ_PRICE = {"model": "llama-3.3-70b-versatile", "in_per_m": 0.59, "out_per_m": 0.79, "checked": "2026-11"}  # USD, groq.com/pricing


def estimate_cost(cases: list, now: float) -> dict:
    """Measure the prompt the AI reader would send for each message (about 4 characters a token)."""
    sizes = []

    class Probe:
        enabled, label = True, "probe"

        def json(self, system, user, schema, timeout=20):
            sizes.append(len(system) + len(user))
            return None

    for c in cases:
        refine_with_llm(c["text"], parse_rules(redact(c["text"])[0], now), Probe(), now)
    tokens_in, tokens_out = round(statistics.mean(sizes) / 4), 80  # a filled JSON answer is ~60-80 tokens
    read = tokens_in * GROQ_PRICE["in_per_m"] / 1e6 + tokens_out * GROQ_PRICE["out_per_m"] / 1e6
    summary = 2 * (300 * GROQ_PRICE["in_per_m"] + 150 * GROQ_PRICE["out_per_m"]) / 1e6  # after-visit summary + Arabic translation
    return {**GROQ_PRICE, "tokens_in": tokens_in, "tokens_out": tokens_out, "per_request_usd": round(read + summary, 5),
            "per_1000_usd": round(1000 * (read + summary), 2), "hosting_usd_month": 5, "rules_usd": 0}


# ---- report ------------------------------------------------------------------
def run() -> dict:
    spec = json.loads((HERE / "cases.json").read_text())
    cases = spec["cases"]
    now = datetime.fromisoformat(spec["now"]).replace(tzinfo=DUBAI).timestamp()
    readers = {"rules": score_reader(cases, now, lambda text: parse_rules(redact(text)[0], now))}
    cfg = Settings.load()
    llm = LLM(cfg)
    if llm.enabled:
        readers["ai"] = score_reader(cases, now, lambda text: refine_with_llm(text, parse_rules(redact(text)[0], now), llm, now))
        readers["ai"]["model"] = llm.label
    return {
        "generated": datetime.now(DUBAI).strftime("%Y-%m-%d %H:%M Dubai"),
        "messages": len(cases),
        "retention_days": cfg.retention_days,
        "reading": readers,
        "redaction": score_redaction(cases),
        "booking": simulate(),
        "out_of_scope": score_out_of_scope(spec["out_of_scope"], now),
        "cost": estimate_cost(cases, now),
    }


def _pct(v) -> str:
    return "–" if v is None else f"{v}%"


def markdown(r: dict) -> str:
    out = ["# Ishara evaluation report", "", f"Generated {r['generated']} by `python -m evals.run` (from `api/`). The numbers repeat exactly on every run.", ""]
    out += ["## 1. Reading appointment messages", "", f"{r['messages']} labelled messages in English, Arabic and mixed language, including messy WhatsApp texts and messages with missing details ([cases.json](cases.json)).", ""]
    names = list(r["reading"])
    out += ["| Measure | " + " | ".join(n.upper() if n == "ai" else "Rules" for n in names) + " |", "|---|" + "---|" * len(names)]
    rows = [("Messages fully correct", lambda x: f"{x['fully_correct']}/{x['cases']} ({x['fully_correct_pct']}%)")]
    rows += [(f"{f.capitalize()} correct", (lambda f: lambda x: f"{x['fields'][f]['right']}/{x['fields'][f]['scored']} ({_pct(x['fields'][f]['pct'])})")(f)) for f in FIELDS]
    rows += [("Wrong and not flagged (silent errors)", lambda x: str(x["silent_errors"])),
             ("Flags that pointed at a real mistake", lambda x: _pct(x["flag_precision_pct"])),
             ("Median time per message", lambda x: f"{x['median_ms']} ms")]
    for label, fn in rows:
        out.append(f"| {label} | " + " | ".join(fn(r["reading"][n]) for n in names) + " |")
    if "ai" in r["reading"]:
        out += ["", f"AI reader: {r['reading']['ai']['model']}."]
    for n in names:
        x = r["reading"][n]
        out += ["", f"**Fully correct by language ({'AI' if n == 'ai' else 'rules'}):** " + ", ".join(f"{k} {v['fully_correct']}/{v['cases']}" for k, v in x["by_language"].items())]
        out += ["", f"<details><summary>{len(x['failures'])} field errors ({'AI' if n == 'ai' else 'rules'}): expected vs actual</summary>", "", "| Case | Field | Expected | Actual | Flagged |", "|---|---|---|---|---|"]
        out += [f"| {f['case']} | {f['field']} | {f['expected']} | {f['actual']} | {'yes' if f['flagged'] else '**no**'} |" for f in x["failures"]]
        out += ["", "</details>"]
    red = r["redaction"]
    out += ["", "## 2. Hiding private details", "", f"Emirates ID numbers, phone numbers (including Arabic digits), emails and long reference numbers planted in the messages: **{red['caught']}/{red['planted']} removed ({_pct(red['pct'])})** before anything is stored or sent to a model.", ""]
    if red["leaks"]:
        out += ["Leaks:", ""] + [f"- {l['case']}" for l in red["leaks"]]
    b = r["booking"]
    out += ["", "## 3. Getting an interpreter booked (simulation)", "", b["assumptions"], "",
            "| Measure | Result |", "|---|---|",
            f"| Requests that got an interpreter | {b['filled']}/{b['requests']} ({b['filled_pct']}%) |",
            f"| Handed to a coordinator | {b['escalated']}/{b['requests']} ({b['escalated_pct']}%) |",
            f"| Median time to confirm | {b['median_confirm_s']} s |",
            f"| 90th percentile time to confirm | {b['p90_confirm_s']} s |",
            f"| Interpreter cancellations recovered | {b['recovered']}/{b['cancellations']} |",
            f"| Medical and legal visits given a certified interpreter | {_pct(b['certified_rule_pct'])} |",
            f"| Interpreter signs the requested language | {_pct(b['language_rule_pct'])} |",
            "", "**Filled by sign language:** " + ", ".join(f"{k} {v['filled']}/{v['requests']}" for k, v in b["filled_by_language"].items()),
            "", "**Learning:** reliability before and after the simulated month.", "",
            "| Interpreter | Accepted | Declined | No reply | Cancelled | Before | After |", "|---|---|---|---|---|---|---|"]
    out += [f"| {p['interpreter']} | {p['accepted']} | {p['declined']} | {p['missed']} | {p['cancelled']} | {p['before']} | {p['after']} |" for p in b["learning"]]
    m = b["matching"]
    out += ["", f"**Matching quality:** the confirmed interpreter's median travel was {m['median_travel_min']} min against {m['median_nearest_min']} min for the nearest qualified interpreter; {m['within_10_min_pct']}% were within 10 minutes of the nearest. {m['domain_fit_pct']}% had experience in the visit type."]
    o = r["out_of_scope"]
    out += ["", "## 4. Out-of-scope messages", "", f"Messages that are not a Dubai interpreter booking: **{o['flagged']}/{o['cases']} flagged** for the resident to check, **{o['held']}/{o['cases']} held** with no interpreter contacted until the resident confirms. Past or far-future dates are refused when confirming.", "",
            "| Case | Why it is out of scope | What Ishara asked the resident to check |", "|---|---|---|"]
    out += [f"| {x['case']} | {x['why']} | {', '.join(x['flags']) or '**nothing**'} |" for x in o["rows"]]
    c = r["cost"]
    out += ["", "## 5. Cost per request", "", f"Rules reader: ${c['rules_usd']}. AI reader ({c['model']} on Groq at ${c['in_per_m']}/M input and ${c['out_per_m']}/M output tokens, checked {c['checked']}): about {c['tokens_in']} input and {c['tokens_out']} output tokens to read a message, plus the after-visit summary, so **${c['per_request_usd']} a request (${c['per_1000_usd']} per 1,000)**. Hosting is about ${c['hosting_usd_month']} a month in total. Telegram messages are free."]
    out += ["", "## What this does not show", "",
            "- The messages are written to look real, not collected from residents. A pilot should add real, consented messages.",
            "- Interpreter behaviour in the simulation is assumed, not measured. Travel times are straight-line estimates.",
            "- Unit and browser tests (in `api/tests` and `web/tests`) check that each rule works; this report measures how well the whole agent does.", ""]
    return "\n".join(out)


if __name__ == "__main__":
    result = run()
    (HERE / "REPORT.md").write_text(markdown(result))
    web = HERE.parent.parent / "web" / "lib" / "evidence.json"
    web.write_text(json.dumps(result, ensure_ascii=False, indent=1))
    rd = result["reading"]["rules"]
    print(f"rules: {rd['fully_correct_pct']}% fully correct, {rd['silent_errors']} silent errors | redaction {result['redaction']['pct']}% | booking filled {result['booking']['filled_pct']}%")
    if "ai" in result["reading"]:
        print(f"ai: {result['reading']['ai']['fully_correct_pct']}% fully correct")
