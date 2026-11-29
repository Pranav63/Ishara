from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import secrets
import time
from contextlib import asynccontextmanager
from datetime import date, datetime, time as daytime
from typing import Literal, Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from .accounts import Accounts, verify_google
from .config import Settings
from .db import Store
from .dispatcher import Conflict, Dispatcher, NotFound
from .llm import LLM
from .models import AcknowledgeIn, ArchiveIn, ArchiveManyIn, ArrivalIn, CompleteIn, GoogleSignInIn, OperatorLoginIn, PreviewIn, ProfileIn, RequestIn, RequestStatus, ResidentIn, ReviewIn
from .parser import parse_rules
from .redact import redact
from .places import PLACES
from .seed import seed
from .telegram import Telegram
from .timefmt import DUBAI

log = logging.getLogger("ishara")
# Any localhost or private-network origin, so the demo works from a phone on the same Wi-Fi.
_LOCAL_ORIGINS = r"https?://(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?"


def create_app(cfg: Optional[Settings] = None) -> FastAPI:
    cfg = cfg or Settings.load()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    if not cfg.demo_mode and len(cfg.operator_key) < 32:
        raise ValueError("Set ISHARA_OPERATOR_KEY to at least 32 random characters outside DEMO_MODE.")
    store = Store(cfg.db_path)
    if cfg.demo_mode:
        seed(store)
    llm = LLM(cfg)
    d = Dispatcher(store, llm, cfg)
    tg = Telegram(d, cfg)
    last_tick = {"at": time.time()}

    async def ticker() -> None:
        while True:
            try:
                await asyncio.to_thread(d.tick)
                last_tick["at"] = time.time()
            except Exception:
                log.exception("tick failed")
            await asyncio.sleep(1)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        task = asyncio.create_task(ticker())
        await asyncio.to_thread(tg.start)
        yield
        tg.stop()
        task.cancel()

    app = FastAPI(title="Ishara API", lifespan=lifespan)
    app.state.dispatcher = d
    app.add_middleware(CORSMiddleware, allow_origins=cfg.origins, allow_origin_regex=_LOCAL_ORIGINS if cfg.demo_mode and not cfg.operator_key else None, allow_credentials=True, allow_methods=["GET", "POST", "DELETE"], allow_headers=["Content-Type", "Last-Event-ID", "X-Operator-Key"])

    @app.middleware("http")
    async def private_responses(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    def signature(expires: str) -> str:
        return hmac.new(cfg.operator_key.encode(), expires.encode(), hashlib.sha256).hexdigest()

    def authenticated(request: Request) -> bool:
        if cfg.demo_mode and not cfg.operator_key:
            return True
        key = request.headers.get("x-operator-key", "")
        if key and secrets.compare_digest(key.encode(), cfg.operator_key.encode()):
            return True
        expires, _, signed = request.cookies.get("ishara_operator", "").partition(".")
        return bool(expires.isascii() and expires.isdigit() and len(expires) <= 12 and int(expires) > time.time() and secrets.compare_digest(signed.encode(), signature(expires).encode()))

    def operator(request: Request) -> None:
        if not authenticated(request):
            raise HTTPException(401, "Operator sign-in required.")

    @app.get("/api/operator/session")
    def operator_session(request: Request) -> dict:
        return {"authenticated": authenticated(request), "demo": cfg.demo_mode}

    @app.post("/api/operator/session")
    def login(body: OperatorLoginIn, response: Response) -> dict:
        if not cfg.operator_key or not secrets.compare_digest(body.key.encode(), cfg.operator_key.encode()):
            raise HTTPException(401, "Invalid operator key.")
        expires = str(int(time.time()) + 12 * 3600)
        response.set_cookie("ishara_operator", f"{expires}.{signature(expires)}", max_age=12 * 3600, httponly=True, secure=cfg.operator_cookie_secure, samesite="lax", path="/api")
        return {"authenticated": True, "demo": cfg.demo_mode}

    @app.delete("/api/operator/session")
    def logout(response: Response) -> dict:
        response.delete_cookie("ishara_operator", path="/api")
        return {"ok": True}

    # ---- Accounts: residents (Google or name and contact), interpreters and coordinators (Google) ----
    accounts = Accounts(store, set(cfg.coordinator_emails), cfg.demo_mode)
    # Without SESSION_SECRET, sessions last until the server restarts.
    session_key = (cfg.session_secret or secrets.token_hex(32)).encode()
    app.state.verify_google = verify_google  # tests swap this for a fake

    def account_cookie(subject: str) -> str:
        """subject is a staff email, or res:<id> for a resident."""
        expires, who = str(int(time.time()) + 30 * 86400), subject.encode().hex()
        return f"{expires}.{who}.{hmac.new(session_key, f'{expires}.{who}'.encode(), hashlib.sha256).hexdigest()}"

    def signed_in(request: Request) -> Optional[dict]:
        expires, _, rest = request.cookies.get("ishara_account", "").partition(".")
        who, _, signed = rest.partition(".")
        expected = hmac.new(session_key, f"{expires}.{who}".encode(), hashlib.sha256).hexdigest()
        if not (expires.isdigit() and int(expires) > time.time() and secrets.compare_digest(signed.encode(), expected.encode())):
            return None
        try:
            subject = bytes.fromhex(who).decode()
        except ValueError:
            return None
        return accounts.resident(subject[4:]) if subject.startswith("res:") else accounts.get(subject)

    def set_account(response: Response, acct: dict) -> None:
        subject = f"res:{acct['id']}" if acct["role"] == "requester" else acct["email"]
        response.set_cookie("ishara_account", account_cookie(subject), max_age=30 * 86400, httponly=True, secure=cfg.operator_cookie_secure, samesite="lax", path="/api")

    def me(request: Request) -> dict:
        acct = signed_in(request)
        if not acct:
            raise HTTPException(401, "Please sign in.")
        return acct

    @app.post("/api/account/google")
    def google_sign_in(body: GoogleSignInIn, request: Request, response: Response) -> dict:
        if not cfg.google_client_id:
            raise HTTPException(503, "Google sign-in is not set up.")
        try:
            who = app.state.verify_google(body.credential, cfg.google_client_id)
            if body.role == "requester":
                current = signed_in(request)
                rid = current["id"] if current and current["role"] == "requester" else None
                acct = accounts.save_resident(rid, (current or {}).get("name") or who["name"], who["email"], None, verified=True)
            else:
                acct = accounts.sign_in(who, body.role)
        except ValueError as e:
            raise HTTPException(401, str(e))
        except PermissionError as e:
            raise HTTPException(403, str(e))
        set_account(response, acct)
        if acct["role"] == "coordinator":  # coordinators also get the operator session the console uses
            expires = str(int(time.time()) + 12 * 3600)
            response.set_cookie("ishara_operator", f"{expires}.{signature(expires)}", max_age=12 * 3600, httponly=True, secure=cfg.operator_cookie_secure, samesite="lax", path="/api")
        else:
            response.delete_cookie("ishara_operator", path="/api")
        log.info("account sign-in role=%s status=%s", acct["role"], acct["status"])
        return acct

    @app.get("/api/account")
    def account(request: Request) -> Optional[dict]:
        return signed_in(request)

    @app.post("/api/account/resident")
    def save_resident(body: ResidentIn, request: Request, response: Response) -> dict:
        current = signed_in(request)
        mine = current if current and current["role"] == "requester" else None
        try:
            # A verified Google email stays; a typed one can change.
            acct = accounts.save_resident(mine["id"] if mine else None, body.name, None if mine and mine["verified"] else body.email, body.phone)
        except ValueError as e:
            raise HTTPException(409, str(e))
        set_account(response, acct)
        return acct

    @app.delete("/api/account/resident")
    def forget_resident(request: Request, response: Response) -> dict:
        acct = me(request)
        if acct["role"] != "requester":
            raise HTTPException(403, "Only residents can delete their details here.")
        accounts.forget_resident(acct["id"])
        response.delete_cookie("ishara_account", path="/api")
        return {"ok": True}

    @app.delete("/api/account")
    def sign_out(response: Response) -> dict:
        response.delete_cookie("ishara_account", path="/api")
        response.delete_cookie("ishara_operator", path="/api")
        return {"ok": True}

    @app.post("/api/account/profile")
    def save_profile(body: ProfileIn, request: Request) -> dict:
        try:
            return accounts.save_profile(me(request)["email"], body.model_dump())
        except ValueError as e:
            raise HTTPException(422, str(e))
        except PermissionError as e:
            raise HTTPException(403, str(e))

    @app.get("/api/applications", dependencies=[Depends(operator)])
    def applications() -> list:
        return [{k: a[k] for k in ("email", "name", "profile")} for a in accounts.applications()]

    @app.post("/api/applications/{email}/approve", dependencies=[Depends(operator)])
    def approve_application(email: str) -> dict:
        try:
            acct = accounts.approve(email.lower())
        except LookupError as e:
            raise HTTPException(404, str(e))
        log.info("interpreter application approved")
        return {"email": acct["email"], "status": acct["status"]}

    @app.exception_handler(NotFound)
    async def _nf(_: Request, e: NotFound) -> JSONResponse:
        return JSONResponse({"detail": f"{e} not found"}, status_code=404)

    @app.exception_handler(Conflict)
    async def _conflict(_: Request, e: Conflict) -> JSONResponse:
        return JSONResponse({"detail": str(e)}, status_code=409)

    # Healthy only if the database answers and the offer-expiry loop ran recently.
    # HEAD too: uptime monitors such as UptimeRobot check with HEAD by default.
    @app.api_route("/api/health", methods=["GET", "HEAD"])
    def health() -> JSONResponse:
        checks = {"db": False, "ticker": time.time() - last_tick["at"] < 30}
        try:
            checks["db"] = store.one("SELECT 1 AS ok") == {"ok": 1}
        except Exception:
            log.exception("health check: database query failed")
        ok = all(checks.values())
        if not ok:
            log.warning("health check failed: %s", checks)
        return JSONResponse({"ok": ok, **checks}, status_code=200 if ok else 503)

    @app.get("/api/config")
    def config() -> dict:
        return {"llm": llm.label, "offer_ttl_s": cfg.offer_ttl_s, "demo": cfg.demo_mode, "telegram": tg.username or None, "operator_auth_required": not cfg.demo_mode or bool(cfg.operator_key), "retention_days": cfg.retention_days, "google_client_id": cfg.google_client_id or None, "remote_interpreter_url": cfg.remote_interpreter_url or None}

    @app.get("/api/interpreters", dependencies=[Depends(operator)])
    def interpreters() -> list:
        rows = d.interpreters(with_tokens=True)
        if tg.username:
            for r in rows:
                if "token" in r:
                    r["tg_link"] = f"https://t.me/{tg.username}?start={r['token']}"
        return rows

    @app.get("/api/places")
    def places() -> dict:
        return PLACES

    @app.get("/api/metrics", dependencies=[Depends(operator)])
    def metrics() -> dict:
        return d.metrics()

    @app.post("/api/parse")
    def preview(body: PreviewIn) -> dict:
        """Read a draft message without storing it, so the form can show what the agent understood."""
        clean, hidden = redact(body.text)
        return {**parse_rules(clean, d.clock()).model_dump(), "hidden": hidden}

    @app.post("/api/requests")
    def create(body: RequestIn, request: Request) -> dict:
        acct = signed_in(request)
        resident = acct if acct and acct["role"] == "requester" else None
        rid = d.create_request(body.text, body.requester_name or (resident["name"] if resident else ""))
        if resident:
            accounts.own(rid, resident["id"])
        return d.snapshot(rid, ops=False)

    @app.get("/api/requests", dependencies=[Depends(operator)])
    def requests(archived: bool = False, q: str = Query(default="", max_length=120), status: Optional[RequestStatus] = None, date_from: Optional[date] = None, date_to: Optional[date] = None, sort: Literal["newest", "soonest", "latest"] = "newest") -> list:
        if date_from and date_to and date_from > date_to:
            raise HTTPException(422, "The end date must be on or after the start date.")
        start = datetime.combine(date_from, daytime.min, DUBAI).timestamp() if date_from else None
        end = datetime.combine(date_to, daytime.min, DUBAI).timestamp() + 86400 if date_to else None
        return d.recent_requests(archived, q.strip(), status, start, end, sort)

    @app.post("/api/requests/archive", dependencies=[Depends(operator)])
    def archive_many(body: ArchiveManyIn) -> dict:
        d.archive_requests(body.request_ids)
        return {"ok": True}

    @app.post("/api/requests/{rid}/archive", dependencies=[Depends(operator)])
    def archive(rid: str, body: ArchiveIn) -> dict:
        d.archive_request(rid, body.archived)
        return {"ok": True}

    @app.get("/api/requests/latest", dependencies=[Depends(operator)])
    def latest() -> Optional[dict]:
        return d.latest()

    @app.get("/api/requests/{rid}", dependencies=[Depends(operator)])
    def get_request(rid: str) -> dict:
        return {**d.snapshot(rid), "requester_contact": accounts.owner_of(rid)}

    # Demo only: the phones of the interpreters offered this request, so one person can play each role.
    @app.get("/api/r/{token}/demo-interpreters")
    def demo_interpreters(token: str) -> list:
        if not cfg.demo_mode:
            raise HTTPException(404, "Not found.")
        rows = store.q("SELECT i.name, i.token, o.status FROM offers o JOIN interpreters i ON i.id=o.interpreter_id JOIN requests r ON r.id=o.request_id WHERE r.token=? ORDER BY o.id", (token,))
        return [{"name": r["name"], "token": r["token"], "status": r["status"]} for r in rows]

    @app.get("/api/r/{token}")
    def requester(token: str) -> dict:
        return d.by_requester_token(token)

    @app.delete("/api/r/{token}")
    def delete_request(token: str) -> dict:
        d.delete_request(token)
        return {"ok": True}

    @app.post("/api/r/{token}/approve")
    def approve(token: str, body: ReviewIn) -> dict:
        return d.approve(token, body, body.requester_name, body.repeat_every_days, body.repeat_count)

    @app.get("/api/escalations", dependencies=[Depends(operator)])
    def escalations() -> list:
        return d.escalations()

    @app.post("/api/escalations/{rid}/acknowledge", dependencies=[Depends(operator)])
    def acknowledge(rid: str, body: AcknowledgeIn) -> dict:
        return d.acknowledge(rid, body.note)

    @app.get("/api/i/{token}")
    def interpreter(token: str) -> dict:
        return d.interpreter_view(token)

    @app.post("/api/i/{token}/offers/{oid}/accept")
    def accept(token: str, oid: int, series: bool = False) -> dict:
        return {"ok": True, "accepted": d.respond(token, oid, True, series)}

    @app.post("/api/i/{token}/offers/{oid}/decline")
    def decline(token: str, oid: int) -> dict:
        d.respond(token, oid, False)
        return {"ok": True}

    @app.post("/api/i/{token}/requests/{rid}/cancel")
    def cancel(token: str, rid: str) -> dict:
        d.cancel(token, rid)
        return {"ok": True}

    @app.post("/api/i/{token}/requests/{rid}/complete")
    def complete(token: str, rid: str, body: CompleteIn) -> dict:
        d.complete(token, rid, body.notes)
        return {"ok": True}

    @app.post("/api/i/{token}/requests/{rid}/arrival")
    def arrival(token: str, rid: str, body: ArrivalIn) -> dict:
        d.update_arrival(token, rid, body.minutes)
        return {"ok": True}

    @app.post("/api/demo/reset", dependencies=[Depends(operator)])
    def reset() -> dict:
        if not cfg.demo_mode:
            raise HTTPException(403, "Demo mode is off.")
        d.reset()
        return {"ok": True}

    @app.get("/api/stream")
    async def stream(request: Request, after: Optional[int] = Query(None, ge=0, le=2**63 - 1), requester_token: Optional[str] = None, interpreter_token: Optional[str] = None) -> StreamingResponse:
        if requester_token is not None and interpreter_token is not None:
            raise HTTPException(422, "Choose one event-stream identity.")
        rid = d._requester(requester_token)["id"] if requester_token is not None else None
        iid = d._by_token(interpreter_token)["id"] if interpreter_token is not None else None
        if rid is None and iid is None:
            operator(request)
        last_header = request.headers.get("last-event-id")
        if last_header is not None and (not last_header.isascii() or not last_header.isdigit() or len(last_header) > 19 or int(last_header) > 2**63 - 1):
            raise HTTPException(422, "Last-Event-ID must be a nonnegative 64-bit integer.")
        newest = await asyncio.to_thread(d.latest_event_id)
        last = min(int(last_header) if last_header is not None else (after if after is not None else newest), newest)

        async def gen():
            nonlocal last
            yield "retry: 1500\n\n"
            idle = 0
            while not await request.is_disconnected():
                rows = await asyncio.to_thread(d.events_after, last, rid, iid)
                for r in rows:
                    last = r["id"]
                    if rid is not None or iid is not None:
                        r = {k: r[k] for k in ("id", "request_id", "ts", "kind")}
                    yield f"id: {last}\ndata: {json.dumps(r, ensure_ascii=False)}\n\n"
                idle = 0 if rows else idle + 1
                if idle and idle % 35 == 0:
                    yield ": ping\n\n"
                await asyncio.sleep(0.4)

        return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    return app
