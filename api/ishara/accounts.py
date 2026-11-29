"""Google sign-in for interpreters and coordinators. Residents never need an account.

Interpreters sign up, describe their skills, and a coordinator approves them before
they receive any offers. Coordinators must be on COORDINATOR_EMAILS (any Google user in demo mode).
"""
from __future__ import annotations

import json
import secrets
import time

import httpx

from .db import Store
from .places import PLACES

ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


def verify_google(credential: str, client_id: str) -> dict:
    """Check a Google ID token with Google and return the verified email and name."""
    try:
        r = httpx.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": credential}, timeout=10)
    except httpx.HTTPError as e:
        raise ValueError("Google could not be reached.") from e
    claims = r.json() if r.status_code == 200 else {}
    if not (claims.get("aud") == client_id and claims.get("iss") in ISSUERS and str(claims.get("email_verified")).lower() == "true"
            and int(claims.get("exp", 0)) > time.time() and claims.get("email")):
        raise ValueError("This Google sign-in could not be verified.")
    email = claims["email"].lower()
    return {"email": email, "name": (claims.get("name") or email.split("@")[0])[:60]}


class Accounts:
    def __init__(self, store: Store, coordinator_emails: set, demo: bool) -> None:
        self.store, self.coordinators, self.demo = store, coordinator_emails, demo

    # ---- residents ----
    def resident(self, rid: str):
        row = self.store.one("SELECT * FROM residents WHERE id=?", (rid,))
        return {"role": "requester", "status": "active", "id": row["id"], "name": row["name"], "email": row["email"], "phone": row["phone"], "verified": bool(row["verified"]), "profile": None} if row else None

    def save_resident(self, rid, name: str, email, phone, verified: bool = False) -> dict:
        """Create or update a resident. A verified (Google) email links to the same resident on any device."""
        with self.store.tx():
            if rid is None and email and (row := self.store.one("SELECT id FROM residents WHERE email=?", (email,))):
                rid = row["id"]
            if rid and self.store.one("SELECT 1 FROM residents WHERE id=?", (rid,)):
                clash = email and self.store.one("SELECT 1 FROM residents WHERE email=? AND id<>?", (email, rid))
                if clash:
                    raise ValueError("This email is already used by another resident. Sign in with Google to use it.")
                self.store.x("UPDATE residents SET name=?, email=COALESCE(?, email), phone=COALESCE(?, phone), verified=MAX(verified, ?) WHERE id=?", (name, email, phone, int(verified), rid))
            else:
                if email and self.store.one("SELECT 1 FROM residents WHERE email=?", (email,)):
                    raise ValueError("This email is already used by another resident. Sign in with Google to use it.")
                rid = "P-" + secrets.token_hex(6).upper()
                self.store.x("INSERT INTO residents(id, name, email, phone, verified, created_at) VALUES (?,?,?,?,?,?)", (rid, name, email, phone, int(verified), time.time()))
        return self.resident(rid)

    def forget_resident(self, rid: str) -> None:
        with self.store.tx():
            self.store.x("DELETE FROM residents WHERE id=?", (rid,))

    def own(self, request_id: str, rid: str) -> None:
        with self.store.tx():
            self.store.x("INSERT OR IGNORE INTO request_owners(request_id, resident_id) VALUES (?,?)", (request_id, rid))

    def owner_of(self, request_id: str):
        row = self.store.one("SELECT r.name, r.email, r.phone FROM request_owners o JOIN residents r ON r.id=o.resident_id WHERE o.request_id=?", (request_id,))
        return dict(row) if row else None

    # ---- interpreters and coordinators ----
    def get(self, email: str):
        row = self.store.one("SELECT * FROM accounts WHERE email=?", (email,))
        if not row:
            return None
        out = {k: row[k] for k in ("email", "name", "role", "status")}
        out["profile"] = json.loads(row["profile"]) if row["profile"] else None
        if row["interpreter_id"]:
            out["interpreter_token"] = self.store.one("SELECT token FROM interpreters WHERE id=?", (row["interpreter_id"],))["token"]
        return out

    def sign_in(self, who: dict, role: str) -> dict:
        existing = self.get(who["email"])
        if role == "coordinator" and not (self.demo or who["email"] in self.coordinators):
            raise PermissionError("This email is not on the coordinator list. Ask the Ishara team to add it.")
        if existing and existing["role"] == role:
            return existing
        if existing:  # same person, other side: coordinators are checked above; an interpreter keeps any approval
            row = self.store.one("SELECT interpreter_id FROM accounts WHERE email=?", (who["email"],))
            status = "active" if role == "coordinator" or row["interpreter_id"] else "pending"
            with self.store.tx():
                self.store.x("UPDATE accounts SET role=?, status=? WHERE email=?", (role, status, who["email"]))
            return self.get(who["email"])
        status = "active" if role == "coordinator" else "pending"
        with self.store.tx():
            self.store.x("INSERT INTO accounts(email, name, role, status, created_at) VALUES (?,?,?,?,?)", (who["email"], who["name"], role, status, time.time()))
        return self.get(who["email"])

    def save_profile(self, email: str, profile: dict) -> dict:
        acct = self.get(email)
        if not acct or acct["role"] != "interpreter":
            raise PermissionError("Only interpreters have a profile.")
        if profile["area"] not in PLACES:
            raise ValueError("Choose a supported area in the UAE.")
        with self.store.tx():
            self.store.x("UPDATE accounts SET name=?, profile=? WHERE email=?", (profile.pop("name"), json.dumps(profile), email))
        return self.get(email)

    def applications(self) -> list:
        rows = self.store.q("SELECT email FROM accounts WHERE role='interpreter' AND status='pending' AND profile IS NOT NULL ORDER BY created_at")
        return [self.get(r["email"]) for r in rows]

    def approve(self, email: str) -> dict:
        acct = self.get(email)
        if not acct or acct["status"] != "pending" or not acct["profile"]:
            raise LookupError("No application waiting for this email.")
        p = acct["profile"]
        iid = "I-" + secrets.token_hex(4).upper()
        with self.store.tx():
            self.store.x("INSERT INTO interpreters(id, name, token, languages, domains, certified, area, reliability) VALUES (?,?,?,?,?,?,?,0.9)",
                         (iid, acct["name"], secrets.token_urlsafe(24), json.dumps(p["languages"]), json.dumps(p["domains"]), int(p["certified"]), p["area"]))
            self.store.x("UPDATE accounts SET status='active', interpreter_id=? WHERE email=?", (iid, email))
        return self.get(email)
