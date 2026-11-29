from __future__ import annotations

import json
import logging
import secrets
import threading
import time
from statistics import median
from typing import Callable, Optional

from .briefing import build_briefing, build_summary, confirmation
from .config import Settings
from .db import Store
from .llm import LLM
from .matcher import SERIES, rank
from .models import Appointment, ApprovalIn
from .parser import parse_rules, refine_with_llm
from .redact import redact
from .timefmt import fmt

log = logging.getLogger("ishara")
_PUBLIC = ("id", "name", "area", "certified", "languages", "domains", "reliability")
_TIMELINE = {
    "received", "parsed", "approved", "offered", "declined", "expired", "accepted", "briefing_sent", "standby_reserved",
    "interpreter_cancelled", "backup_promoted", "no_match", "coordinator_acknowledged", "arrival_updated", "completed",
}


# Learning from results: each outcome pulls reliability toward a target (exponential moving average).
# A cancellation after accepting hurts the resident most; a polite decline barely counts against anyone.
_OUTCOME = {"completed": 1.0, "declined": 0.8, "expired": 0.4, "cancelled": 0.0}
_LEARNING_RATE = 0.15


class Conflict(Exception):
    pass


class NotFound(Exception):
    pass


class Dispatcher:
    """Event-driven dispatch loop. All state lives in SQLite; `tick()` advances time-based rules."""

    def __init__(self, store: Store, llm: LLM, cfg: Settings, clock: Callable[[], float] = time.time) -> None:
        self.store, self.llm, self.cfg, self.clock = store, llm, cfg, clock
        self._last_purge = 0.0
        # shortcut: two model parses per process; use a shared queue before adding API replicas.
        self._parse_slots = threading.BoundedSemaphore(2)

    # ---- reads -------------------------------------------------------------
    def _interpreters(self) -> list:
        rows = self.store.q("SELECT * FROM interpreters")
        for r in rows:
            r["languages"], r["domains"] = json.loads(r["languages"]), json.loads(r["domains"])
            r["certified"], r["available"] = bool(r["certified"]), bool(r["available"])
        return rows

    def _by_token(self, token: str) -> dict:
        row = next((r for r in self._interpreters() if r["token"] == token), None)
        if not row:
            raise NotFound("interpreter")
        return row

    def _req(self, rid: str) -> dict:
        row = self.store.one("SELECT * FROM requests WHERE id=?", (rid,))
        if not row:
            raise NotFound("request")
        return row

    def _appt(self, req: dict) -> Appointment:
        return Appointment(**json.loads(req["appointment"]))

    def _pub(self, interp_id: Optional[str]) -> Optional[dict]:
        i = next((r for r in self._interpreters() if r["id"] == interp_id), None)
        return {k: i[k] for k in _PUBLIC} if i else None

    def _busy(self, rid: str, appt: Appointment) -> set:
        rows = self.store.q(
            "SELECT o.interpreter_id AS iid, r.appointment AS a FROM offers o JOIN requests r ON r.id=o.request_id "
            "WHERE o.status='accepted' AND r.status!='completed' AND r.id!=?",
            (rid,),
        )
        end = appt.starts_at + appt.duration_min * 60
        busy = set()
        for row in rows:
            other = json.loads(row["a"])
            if other["starts_at"] < end and appt.starts_at < other["starts_at"] + other["duration_min"] * 60:
                busy.add(row["iid"])
        return busy

    # ---- writes ------------------------------------------------------------
    def _emit(self, rid: str, kind: str, actor: str, payload: dict) -> None:
        self.store.x(
            "INSERT INTO events(request_id, ts, kind, actor, payload) VALUES (?,?,?,?,?)",
            (rid, self.clock(), kind, actor, json.dumps(payload, ensure_ascii=False)),
        )
        # Request ID and event kind only: never message text or names.
        log.info("event %s %s by %s%s", rid, kind, actor, f" source={payload['source']}" if "source" in payload else "")

    def _learn(self, rid: str, interp_id: str, outcome: str) -> None:
        """Update an interpreter's reliability from what just happened. Call inside a transaction."""
        row = self.store.one("SELECT name, reliability FROM interpreters WHERE id=?", (interp_id,))
        old = row["reliability"]
        new = round(old + _LEARNING_RATE * (_OUTCOME[outcome] - old), 4)
        self.store.x("UPDATE interpreters SET reliability=? WHERE id=?", (new, interp_id))
        self._emit(rid, "reliability_updated", "agent", {
            "text": f"Learned from this {outcome} offer: {row['name']} reliability {round(old * 100)}% → {round(new * 100)}%.",
            "interpreter_id": interp_id, "outcome": outcome, "before": old, "after": new,
        })

    def _set_offer(self, oid: int, status: str) -> None:
        self.store.x("UPDATE offers SET status=?, responded_at=? WHERE id=?", (status, self.clock(), oid))

    def create_request(self, text: str, name: str = "", on_create: Optional[Callable[[str], None]] = None) -> str:
        clean, hidden = redact(text)
        base = parse_rules(clean, self.clock())
        rid, token = "R-" + secrets.token_hex(6).upper(), secrets.token_urlsafe(24)
        with self.store.tx():
            self.store.x(
                "INSERT INTO requests(id, token, created_at, status, raw_text, requester_name, appointment) VALUES (?,?,?,?,?,?,?)",
                (rid, token, self.clock(), "parsing", clean, name.strip(), base.model_dump_json()),
            )
            if on_create:
                on_create(rid)
            note = f" Hid {hidden} personal identifier(s) before processing." if hidden else ""
            self._emit(rid, "received", "requester", {"text": "Message received." + note})
        if self.llm.enabled and self._parse_slots.acquire(blocking=False):
            try:
                threading.Thread(target=self._refine, args=(rid, clean, base), daemon=True).start()
            except RuntimeError:
                self._parse_slots.release()
                log.exception("model worker could not start; using rules")
                self._finish_parse(rid, base)
        else:
            self._finish_parse(rid, base)
        return rid

    def _refine(self, rid: str, text: str, base: Appointment) -> None:
        try:
            try:
                appt = refine_with_llm(text, base, self.llm, self.clock())
            except Exception:
                log.exception("refine failed")
                appt = base
            self._finish_parse(rid, appt)
        finally:
            self._parse_slots.release()

    def _finish_parse(self, rid: str, appt: Appointment) -> None:
        with self.store.tx():
            req = self.store.one("SELECT status FROM requests WHERE id=?", (rid,))
            if not req or req["status"] != "parsing":
                return
            self.store.x("UPDATE requests SET appointment=?, status='reviewing' WHERE id=?", (appt.model_dump_json(), rid))
            guess = f" Assumed: {', '.join(appt.assumed)}." if appt.assumed else ""
            self._emit(
                rid, "parsed", "agent",
                {"text": f"Read it as {appt.domain} at {appt.entity}, {appt.area}, {fmt(appt.starts_at)}, needs {appt.language}.{guess}", "source": appt.source},
            )
            self._emit(rid, "review_required", "agent", {"text": "Please review the date, time, venue and sign language. No interpreter will be contacted until you confirm."})

    def approve(self, token: str, details: ApprovalIn, name: Optional[str] = None, every_days: Optional[int] = None, count: int = 1) -> dict:
        count = count if every_days else 1
        with self.store.tx():
            req = self._requester(token)
            if req["status"] != "reviewing":
                raise Conflict("This request is not waiting for review.")
            if not self.clock() < details.starts_at <= self.clock() + 366 * 86400:
                raise Conflict("Choose an appointment in the future, within the next year.")
            if count > 1 and details.starts_at + (count - 1) * every_days * 86400 > self.clock() + 366 * 86400:
                raise Conflict("Repeat visits must all fall within the next year.")
            if details.attendee and len(details.attendee.strip()) < 2:
                raise Conflict("Add the name of the person the interpreter will meet.")
            appt = Appointment(**details.model_dump(include=set(ApprovalIn.model_fields)), source=self._appt(req).source)
            appt.entity = redact(appt.entity)[0]
            if not appt.attendee:
                appt.relation, appt.with_booker = "", False
            if count > 1:
                appt.series_id, appt.series_index, appt.series_total = "S-" + secrets.token_hex(5).upper(), 1, count
            self.store.x("UPDATE requests SET appointment=? WHERE id=?", (appt.model_dump_json(), req["id"]))
            if name is not None:
                self.store.x("UPDATE requests SET requester_name=? WHERE id=?", (name, req["id"]))
            self._emit(req["id"], "approved", "requester", {"text": "The requester reviewed and confirmed the appointment details."})
            self._plan(req["id"])
            # Repeat visits: one booking per date. Whoever accepts one is offered the rest (see _offer_series).
            for k in range(1, count):
                rid, tok = "R-" + secrets.token_hex(6).upper(), secrets.token_urlsafe(24)
                visit = appt.model_copy(update={"starts_at": appt.starts_at + k * every_days * 86400, "series_index": k + 1})
                self.store.x("INSERT INTO requests(id, token, created_at, status, raw_text, requester_name, appointment) VALUES (?,?,?,?,?,?,?)",
                             (rid, tok, self.clock(), "reviewing", req["raw_text"], name if name is not None else req["requester_name"], visit.model_dump_json()))
                self.store.x("INSERT INTO request_owners(request_id, resident_id) SELECT ?, resident_id FROM request_owners WHERE request_id=?", (rid, req["id"]))
                self._emit(rid, "approved", "requester", {"text": f"Visit {k + 1} of {count} in a repeating booking, confirmed with the first."})
                self._plan(rid)
            return self.snapshot(req["id"], ops=False)

    def series(self, series_id: str) -> list:
        if not series_id:
            return []
        rows = self.store.q("SELECT token, status, appointment FROM requests WHERE json_extract(appointment, '$.series_id')=? ORDER BY json_extract(appointment, '$.starts_at')", (series_id,))
        return [{"token": r["token"], "status": r["status"], "starts_at": json.loads(r["appointment"])["starts_at"]} for r in rows]

    def _siblings(self, rid: str, appt: Appointment) -> list:
        if not appt.series_id:
            return []
        return self.store.q("SELECT * FROM requests WHERE json_extract(appointment, '$.series_id')=? AND id!=? ORDER BY json_extract(appointment, '$.starts_at')", (appt.series_id, rid))

    def _series_people(self, rid: str, appt: Appointment) -> frozenset:
        return frozenset(r["assigned_id"] for r in self._siblings(rid, appt) if r["assigned_id"])

    def _offer_series(self, rid: str, me: dict) -> None:
        """After someone accepts one visit in a series, offer them every other open visit they can do."""
        for sib in self._siblings(rid, self._appt(self._req(rid))):
            if sib["status"] not in ("dispatching", "replanning") or sib["assigned_id"]:
                continue
            had = self.store.one("SELECT id, status, reasons FROM offers WHERE request_id=? AND interpreter_id=?", (sib["id"], me["id"]))
            if had:  # already offered (mark it as the same series), or they said no to that date
                reasons = json.loads(had["reasons"])
                if had["status"] == "pending" and SERIES not in reasons:
                    self.store.x("UPDATE offers SET reasons=? WHERE id=?", (json.dumps([SERIES, *reasons]), had["id"]))
                continue
            appt = self._appt(sib)
            c = next((c for c in rank([me], appt, self._busy(sib["id"], appt), set(), frozenset([me["id"]]))), None)
            if not c:
                continue
            self._offer(sib["id"], c, sib["wave"], "primary", "pending", self.clock() + self.cfg.offer_ttl_s)
            self._emit(sib["id"], "offered", "agent", {"text": f"Offered to {me['name']}: {', '.join(c.reasons)}.", "interpreter_id": me["id"]})

    def _plan(self, rid: str) -> None:
        """Offer the slot to the next wave of qualified interpreters. Call inside a transaction."""
        req = self._req(rid)
        appt = self._appt(req)
        seen = {r["interpreter_id"] for r in self.store.q("SELECT interpreter_id FROM offers WHERE request_id=?", (rid,))}
        cands = rank(self._interpreters(), appt, self._busy(rid, appt), seen, self._series_people(rid, appt))
        if not cands:
            self.store.x("UPDATE requests SET status='escalated' WHERE id=?", (rid,))
            self.store.x("INSERT OR IGNORE INTO escalations(request_id, created_at) VALUES (?,?)", (rid, self.clock()))
            self._emit(rid, "no_match", "agent", {"text": "No qualified interpreter is free. Added to the coordinator queue; remote video interpreting is available. A coordinator has not acknowledged this request yet."})
            return
        wave, now = req["wave"] + 1, self.clock()
        for c in cands[: self.cfg.wave_size]:
            self._offer(rid, c, wave, "primary", "pending", now + self.cfg.offer_ttl_s)
            self._emit(rid, "offered", "agent", {"text": f"Offered to {c.interpreter['name']}: {', '.join(c.reasons)}.", "interpreter_id": c.interpreter["id"]})
        self.store.x("UPDATE requests SET status=?, wave=? WHERE id=?", ("replanning" if req["status"] == "replanning" else "dispatching", wave, rid))

    def _offer(self, rid: str, c, wave: int, role: str, status: str, expires: float) -> None:
        self.store.x(
            "INSERT INTO offers(request_id, interpreter_id, role, status, wave, sent_at, expires_at, travel_min, reasons) VALUES (?,?,?,?,?,?,?,?,?)",
            (rid, c.interpreter["id"], role, status, wave, self.clock(), expires, c.travel_min, json.dumps(c.reasons)),
        )

    def respond(self, token: str, offer_id: int, accept: bool, whole_series: bool = False) -> int:
        """Accept or decline an offer. With whole_series, also accept this interpreter's open offers
        for the other visits in the same series. Returns how many visits were accepted."""
        me = self._by_token(token)
        with self.store.tx():
            o = self.store.one("SELECT * FROM offers WHERE id=? AND interpreter_id=?", (offer_id, me["id"]))
            if not o:
                raise NotFound("offer")
            self._check_open(o, me, accept)
            rid = o["request_id"]
            if not accept:
                self._set_offer(o["id"], "declined")
                self._emit(rid, "declined", f"interpreter:{me['id']}", {"text": f"{me['name']} declined."})
                self._learn(rid, me["id"], "declined")
                self._replan_if_idle(rid)
                return 0
            self._accept(o, me)
            self._offer_series(rid, me)
            done = 1
            if whole_series:
                for sib in self._siblings(rid, self._appt(self._req(rid))):
                    mine = self.store.one("SELECT * FROM offers WHERE request_id=? AND interpreter_id=? AND status='pending'", (sib["id"], me["id"]))
                    try:
                        if mine:
                            self._check_open(mine, me, True)
                            self._accept(mine, me)
                            done += 1
                    except Conflict:
                        continue  # that date is taken or clashes; the rest still go through
            return done

    def _check_open(self, o: dict, me: dict, accepting: bool) -> None:
        if o["status"] != "pending":
            raise Conflict("This offer is no longer open.")
        if self.clock() >= o["expires_at"]:
            raise Conflict("This offer has expired.")
        req = self._req(o["request_id"])
        if req["status"] not in ("dispatching", "replanning") or req["assigned_id"]:
            raise Conflict("This appointment is no longer accepting offers.")
        if accepting and me["id"] in self._busy(req["id"], self._appt(req)):
            raise Conflict("You already have an overlapping appointment.")

    def _accept(self, o: dict, me: dict) -> None:
        rid = o["request_id"]
        req = self._req(rid)
        replacing = req["status"] == "replanning"
        self._set_offer(o["id"], "accepted")
        self.store.x("UPDATE requests SET assigned_id=?, status='confirmed' WHERE id=?", (me["id"], rid))
        self._emit(rid, "accepted", f"interpreter:{me['id']}", {"text": f"{me['name']} accepted{' as the replacement' if replacing else ''}."})
        for other in self.store.q("SELECT o.id, i.name FROM offers o JOIN interpreters i ON i.id=o.interpreter_id WHERE o.request_id=? AND o.status='pending'", (rid,)):
            self._set_offer(other["id"], "withdrawn")
            self._emit(rid, "withdrawn", "agent", {"text": f"Withdrew the offer to {other['name']}"})
        appt = self._appt(req)
        self.store.x(
            "UPDATE requests SET briefing=?, confirmation=? WHERE id=?",
            (json.dumps(build_briefing(appt, o["travel_min"])), json.dumps(confirmation(appt, me["name"], replacing), ensure_ascii=False), rid),
        )
        self._emit(rid, "briefing_sent", "agent", {"text": f"Sent {me['name']} a briefing and the requester a confirmation (English and Arabic)."})
        self._reserve_standby(rid, appt)

    def _reserve_standby(self, rid: str, appt: Appointment) -> None:
        seen = {r["interpreter_id"] for r in self.store.q("SELECT interpreter_id FROM offers WHERE request_id=?", (rid,))}
        cands = rank(self._interpreters(), appt, self._busy(rid, appt), seen)
        if cands:
            c = cands[0]
            self._offer(rid, c, 0, "standby", "standby", 0)
            self._emit(rid, "standby_reserved", "agent", {"text": f"Pre-warmed {c.interpreter['name']} as backup, {c.travel_min} min away.", "interpreter_id": c.interpreter["id"]})

    def _replan_if_idle(self, rid: str) -> None:
        req = self._req(rid)
        pending = self.store.one("SELECT 1 FROM offers WHERE request_id=? AND status='pending'", (rid,))
        if not pending and not req["assigned_id"] and req["status"] in ("dispatching", "replanning"):
            self._plan(rid)

    def cancel(self, token: str, rid: str) -> None:
        me = self._by_token(token)
        with self.store.tx():
            req = self._req(rid)
            mine = self.store.one("SELECT * FROM offers WHERE request_id=? AND interpreter_id=? AND status='accepted'", (rid, me["id"]))
            if not mine or req["status"] != "confirmed":
                raise Conflict("You are not assigned to this appointment.")
            self._set_offer(mine["id"], "cancelled")
            self.store.x("DELETE FROM arrivals WHERE request_id=?", (rid,))
            self.store.x("UPDATE requests SET assigned_id=NULL, status='replanning', briefing=NULL, confirmation=NULL WHERE id=?", (rid,))
            self._emit(rid, "interpreter_cancelled", f"interpreter:{me['id']}", {"text": f"{me['name']} can no longer attend."})
            self._learn(rid, me["id"], "cancelled")
            backup = self.store.one("SELECT o.*, i.name FROM offers o JOIN interpreters i ON i.id=o.interpreter_id WHERE o.request_id=? AND o.status='standby'", (rid,))
            if backup and backup["interpreter_id"] in self._busy(rid, self._appt(req)):
                self._set_offer(backup["id"], "withdrawn")
                backup = None
            if backup:
                ttl = max(10, self.cfg.offer_ttl_s // 2)
                self.store.x("UPDATE offers SET role='primary', status='pending', sent_at=?, expires_at=? WHERE id=?", (self.clock(), self.clock() + ttl, backup["id"]))
                self._emit(rid, "backup_promoted", "agent", {"text": f"Backup {backup['name']} was already pre-warmed. Offering the slot now.", "interpreter_id": backup["interpreter_id"]})
            else:
                self._plan(rid)

    def update_arrival(self, token: str, rid: str, minutes: int) -> None:
        me = self._by_token(token)
        with self.store.tx():
            req = self._req(rid)
            if req["assigned_id"] != me["id"] or req["status"] != "confirmed":
                raise Conflict("You are not assigned to this appointment.")
            now = self.clock()
            self.store.x(
                "INSERT INTO arrivals(request_id, interpreter_id, eta, updated_at, arrived) VALUES (?,?,?,?,?) "
                "ON CONFLICT(request_id) DO UPDATE SET interpreter_id=excluded.interpreter_id, "
                "eta=excluded.eta, updated_at=excluded.updated_at, arrived=excluded.arrived",
                (rid, me["id"], now + minutes * 60, now, int(minutes == 0)),
            )
            text = f"{me['name']} has arrived." if minutes == 0 else f"{me['name']} reports an estimated arrival in {minutes} minutes."
            self._emit(rid, "arrival_updated", f"interpreter:{me['id']}", {"text": text})

    def _arrival(self, rid: str) -> Optional[dict]:
        row = self.store.one(
            "SELECT a.eta, a.updated_at, a.arrived FROM arrivals a JOIN requests r ON r.id=a.request_id "
            "WHERE a.request_id=? AND a.interpreter_id=r.assigned_id AND r.status='confirmed'", (rid,),
        )
        if row:
            row["arrived"] = bool(row["arrived"])
        return row

    def complete(self, token: str, rid: str, notes: str) -> None:
        me = self._by_token(token)
        req = self._req(rid)
        if req["assigned_id"] != me["id"] or req["status"] != "confirmed":
            raise Conflict("You are not assigned to this appointment.")
        summary = build_summary(notes, self.llm)  # slow call, outside the lock
        with self.store.tx():
            req = self._req(rid)
            if req["assigned_id"] != me["id"] or req["status"] != "confirmed":
                raise Conflict("Your assignment changed while the summary was being prepared.")
            self.store.x("UPDATE requests SET status='completed', summary=? WHERE id=?", (json.dumps(summary, ensure_ascii=False), rid))
            self.store.x("UPDATE offers SET status='withdrawn' WHERE request_id=? AND status='standby'", (rid,))
            self._emit(rid, "completed", f"interpreter:{me['id']}", {"text": "Visit marked complete. Plain-language summary sent to the requester."})
            self._learn(rid, me["id"], "completed")

    def tick(self) -> None:
        """Expire stale offers and move on. Safe to call every second."""
        if self.clock() - self._last_purge >= 3600:
            self.purge()
        with self.store.tx():
            due = self.store.q(
                "SELECT o.id, o.request_id, o.interpreter_id, i.name FROM offers o JOIN interpreters i ON i.id=o.interpreter_id WHERE o.status='pending' AND o.expires_at <= ?",
                (self.clock(),),
            )
            for o in due:
                self._set_offer(o["id"], "expired")
                self._emit(o["request_id"], "expired", "system", {"text": f"{o['name']} did not respond in time."})
                self._learn(o["request_id"], o["interpreter_id"], "expired")
            for rid in {o["request_id"] for o in due}:
                self._replan_if_idle(rid)

    def purge(self) -> int:
        """Delete every request (message, name, offers, history) once the later of its creation and its visit
        is more than retention_days old. Only aggregate counts outlive it, in the logs."""
        self._last_purge = self.clock()
        cutoff = self.clock() - self.cfg.retention_days * 86400
        with self.store.tx():
            old = self.store.q(
                "SELECT id FROM requests WHERE MAX(created_at, json_extract(appointment, '$.starts_at') + json_extract(appointment, '$.duration_min') * 60) < ?",
                (cutoff,),
            )
            for r in old:
                self.store.x("DELETE FROM requests WHERE id=?", (r["id"],))
        if old:
            log.info("retention: deleted %d request(s) older than %d days", len(old), self.cfg.retention_days)
        return len(old)

    def delete_request(self, token: str) -> None:
        """The resident's right to erase: remove the request and everything linked to it now."""
        with self.store.tx():
            req = self._requester(token)
            self.store.x("DELETE FROM requests WHERE id=?", (req["id"],))
        log.info("request %s deleted by the requester", req["id"])

    # ---- views -------------------------------------------------------------
    def events(self, rid: str) -> list:
        return self._decode(self.store.q("SELECT * FROM events WHERE request_id=? ORDER BY id", (rid,)))

    def events_after(self, last: int, requester_rid: Optional[str] = None, interpreter_id: Optional[str] = None) -> list:
        where, args = "id>?", (last,)
        if requester_rid:
            where += " AND request_id=?"
            args += (requester_rid,)
        elif interpreter_id:
            where += " AND request_id IN (SELECT request_id FROM offers WHERE interpreter_id=?)"
            args += (interpreter_id,)
        return self._decode(self.store.q(f"SELECT * FROM events WHERE {where} ORDER BY id LIMIT 200", args))

    def latest_event_id(self) -> int:
        row = self.store.one("SELECT COALESCE(MAX(id), 0) AS m FROM events")
        return row["m"]

    @staticmethod
    def _decode(rows: list) -> list:
        for r in rows:
            r["payload"] = json.loads(r["payload"])
        return rows

    def snapshot(self, rid: str, ops: bool = True) -> dict:
        req = self._req(rid)
        out = {
            "now": self.clock(),
            "id": req["id"],
            "token": req["token"],
            "status": req["status"],
            "created_at": req["created_at"],
            "requester_name": req["requester_name"],
            "message": req["raw_text"],
            "appointment": json.loads(req["appointment"]),
            "assigned": self._pub(req["assigned_id"]),
            "confirmation": json.loads(req["confirmation"]) if req["confirmation"] else None,
            "summary": json.loads(req["summary"]) if req["summary"] else None,
            "arrival": self._arrival(rid),
            "escalation": self.store.one("SELECT status, created_at, acknowledged_at, note FROM escalations WHERE request_id=?", (rid,)),
            # shortcut: one reviewed clip confirms status; use per-request recordings when approved media is available.
            "confirmation_video_url": (self.cfg.confirmation_video_url or None) if req["status"] == "confirmed" else None,
            "remote_interpreter_url": (self.cfg.remote_interpreter_url or None) if req["status"] == "escalated" else None,
        }
        if ops:
            offers = self.store.q("SELECT * FROM offers WHERE request_id=? ORDER BY id", (rid,))
            for o in offers:
                o["reasons"] = json.loads(o["reasons"])
            out.update(offers=offers, briefing=json.loads(req["briefing"]) if req["briefing"] else None, events=self.events(rid))
        else:
            # Requesters see what the agent did, but not interpreter names or decline reasons.
            out["timeline"] = [{"id": e["id"], "ts": e["ts"], "kind": e["kind"]} for e in self.events(rid) if e["kind"] in _TIMELINE]
        return out

    def latest(self) -> Optional[dict]:
        row = self.store.one("SELECT id FROM requests ORDER BY created_at DESC, rowid DESC LIMIT 1")
        return self.snapshot(row["id"]) if row else None

    def recent_requests(self, archived=False, query="", status=None, start=None, end=None, sort="newest") -> list:
        where = ["a.request_id IS NOT NULL" if archived else "a.request_id IS NULL"]
        args = []
        if query:
            where.append("instr(lower(r.id || ' ' || r.requester_name || ' ' || json_extract(r.appointment, '$.entity') || ' ' || json_extract(r.appointment, '$.area')), lower(?)) > 0")
            args.append(query)
        if status:
            where.append("r.status=?")
            args.append(status)
        if start is not None:
            where.append("json_extract(r.appointment, '$.starts_at') >= ?")
            args.append(start)
        if end is not None:
            where.append("json_extract(r.appointment, '$.starts_at') < ?")
            args.append(end)
        order = {"newest": "r.created_at DESC, r.rowid DESC", "soonest": "json_extract(r.appointment, '$.starts_at') ASC, r.rowid DESC", "latest": "json_extract(r.appointment, '$.starts_at') DESC, r.rowid DESC"}[sort]
        rows = self.store.q("SELECT r.id, r.created_at, r.status, r.requester_name, r.appointment FROM requests r LEFT JOIN request_archives a ON a.request_id=r.id WHERE " + " AND ".join(where) + " ORDER BY " + order + " LIMIT 100", tuple(args))
        for row in rows:
            row["appointment"] = json.loads(row["appointment"])
        return rows

    def archive_request(self, rid: str, archived: bool) -> None:
        if archived:
            self.archive_requests([rid])
            return
        with self.store.tx():
            self._req(rid)
            self.store.x("DELETE FROM request_archives WHERE request_id=?", (rid,))

    def archive_requests(self, request_ids: list[str]) -> None:
        with self.store.tx():
            for rid in dict.fromkeys(request_ids):
                self._req(rid)
                self.store.x("INSERT OR IGNORE INTO request_archives(request_id, archived_at) VALUES (?, ?)", (rid, self.clock()))

    def _requester(self, token: str) -> dict:
        row = self.store.one("SELECT * FROM requests WHERE token=?", (token,))
        if not row:
            raise NotFound("request")
        return row

    def by_requester_token(self, token: str) -> dict:
        snap = self.snapshot(self._requester(token)["id"], ops=False)
        return {**snap, "series": self.series(snap["appointment"].get("series_id", ""))}

    def escalations(self) -> list:
        return [dict(row, appointment=json.loads(row["appointment"])) for row in self.store.q(
            "SELECT e.*, r.requester_name, r.appointment FROM escalations e JOIN requests r ON r.id=e.request_id ORDER BY e.created_at DESC"
        )]

    def acknowledge(self, rid: str, note: str) -> dict:
        with self.store.tx():
            row = self.store.one("SELECT * FROM escalations WHERE request_id=?", (rid,))
            if not row:
                raise NotFound("escalation")
            if row["status"] != "acknowledged":
                note = redact(note.strip())[0]
                self.store.x("UPDATE escalations SET status='acknowledged', acknowledged_at=?, note=? WHERE request_id=?", (self.clock(), note, rid))
                self._emit(rid, "coordinator_acknowledged", "coordinator", {"text": "A coordinator has acknowledged your request."})
            return self.store.one("SELECT * FROM escalations WHERE request_id=?", (rid,))

    def interpreter_view(self, token: str) -> dict:
        me = self._by_token(token)
        rows = self.store.q(
            "SELECT o.*, r.appointment AS appt, r.status AS rstatus, r.requester_name AS rname, r.briefing AS briefing "
            "FROM offers o JOIN requests r ON r.id=o.request_id "
            "WHERE o.interpreter_id=? AND o.status IN ('pending','accepted','standby') AND r.status!='completed' "
            "ORDER BY CAST(o.sent_at AS INTEGER) DESC, json_extract(r.appointment, '$.starts_at') LIMIT 20",
            (me["id"],),
        )
        items = []
        for r in rows:
            offer = {k: r[k] for k in ("id", "request_id", "interpreter_id", "role", "status", "wave", "sent_at", "expires_at", "travel_min")}
            offer["reasons"] = json.loads(r["reasons"])
            items.append(
                {
                    "offer": offer,
                    "request": {"id": r["request_id"], "status": r["rstatus"], "appointment": json.loads(r["appt"]), "requester_name": r["rname"]},
                    "briefing": json.loads(r["briefing"]) if r["briefing"] and r["status"] == "accepted" else None,
                    "arrival": self._arrival(r["request_id"]) if r["status"] == "accepted" else None,
                }
            )
        return {"now": self.clock(), "interpreter": {k: me[k] for k in _PUBLIC}, "items": items}

    def interpreters(self, with_tokens: bool) -> list:
        out = []
        for i in self._interpreters():
            row = {k: i[k] for k in _PUBLIC}
            if with_tokens:
                row["token"] = i["token"]
            out.append(row)
        return out

    def metrics(self) -> dict:
        reqs = self.store.q("SELECT id, created_at, status FROM requests")
        first = {r["request_id"]: r["ts"] for r in self.store.q("SELECT request_id, MIN(ts) AS ts FROM events WHERE kind='accepted' GROUP BY request_id")}
        times = [first[r["id"]] - r["created_at"] for r in reqs if r["id"] in first]
        cancels = self.store.one("SELECT COUNT(*) AS n FROM events WHERE kind='interpreter_cancelled'")["n"]
        return {
            "requests": len(reqs),
            "filled": sum(1 for r in reqs if r["status"] in ("confirmed", "completed")),
            "median_confirm_s": round(median(times), 1) if times else None,
            "replans": cancels,
        }

    def reset(self) -> None:
        with self.store.tx():
            self.store.x("DELETE FROM requests")
