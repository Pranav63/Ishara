from dataclasses import replace

from fastapi.testclient import TestClient

from ishara.main import create_app

PROFILE = {"name": "Noura S.", "languages": ["UAE Sign Language"], "domains": ["medical"], "certified": True, "area": "Deira"}


def fake_google(credential, client_id):
    if credential.startswith("bad"):
        raise ValueError("This Google sign-in could not be verified.")
    return {"email": credential.split(":")[1], "name": "Test User"}


def client(cfg):
    app = create_app(replace(cfg, google_client_id="test-client", operator_cookie_secure=False))
    app.state.verify_google = fake_google
    return TestClient(app)


def test_interpreter_signs_up_and_a_coordinator_approves(cfg):
    with client(cfg) as c:
        assert c.get("/api/account").json() is None
        assert c.post("/api/account/google", json={"credential": "bad-token-xxxxxxxxxxxx", "role": "interpreter"}).status_code == 401
        acct = c.post("/api/account/google", json={"credential": "ok-token-xxxxxxxxxx:noura@example.com", "role": "interpreter"}).json()
        assert acct["role"] == "interpreter" and acct["status"] == "pending" and acct["profile"] is None
        assert c.post("/api/account/profile", json={**PROFILE, "area": "Mars"}).status_code == 422
        acct = c.post("/api/account/profile", json=PROFILE).json()
        assert acct["name"] == "Noura S." and acct["profile"]["certified"] is True and "interpreter_token" not in acct
        before = len(c.get("/api/interpreters").json())
        assert [a["email"] for a in c.get("/api/applications").json()] == ["noura@example.com"]
        assert c.post("/api/applications/noura@example.com/approve").json()["status"] == "active"
        assert len(c.get("/api/interpreters").json()) == before + 1
        token = c.get("/api/account").json()["interpreter_token"]
        assert c.get(f"/api/i/{token}").status_code == 200
        assert c.get("/api/applications").json() == []
        # The same Google account can sign in on the other side (demo: anyone may coordinate) and back, keeping the approval.
        assert c.post("/api/account/google", json={"credential": "ok-token-xxxxxxxxxx:noura@example.com", "role": "coordinator"}).json()["role"] == "coordinator"
        back = c.post("/api/account/google", json={"credential": "ok-token-xxxxxxxxxx:noura@example.com", "role": "interpreter"}).json()
        assert back["role"] == "interpreter" and back["status"] == "active" and back["interpreter_token"] == token
        c.delete("/api/account")
        assert c.get("/api/account").json() is None


def test_coordinators_must_be_on_the_list_outside_demo(cfg):
    live = replace(cfg, demo_mode=False, operator_key="k" * 40, coordinator_emails=frozenset({"lead@example.com"}), operator_cookie_secure=False)
    with client(live) as c:
        assert c.get("/api/applications").status_code == 401
        assert c.post("/api/account/google", json={"credential": "ok-token-xxxxxxxxxx:someone@example.com", "role": "coordinator"}).status_code == 403
        c.post("/api/account/google", json={"credential": "ok-token-xxxxxxxxxx:someone@example.com", "role": "interpreter"})
        assert c.post("/api/account/google", json={"credential": "ok-token-xxxxxxxxxx:someone@example.com", "role": "coordinator"}).status_code == 403  # an interpreter is not let in as a coordinator
        assert c.post("/api/account/google", json={"credential": "ok-token-xxxxxxxxxx:lead@example.com", "role": "coordinator"}).json()["status"] == "active"
        assert c.get("/api/applications").status_code == 200  # the coordinator now has the operator session
        assert c.post("/api/account/profile", json=PROFILE).status_code == 403


def test_a_forged_session_cookie_is_ignored(cfg):
    with client(cfg) as c:
        c.cookies.set("ishara_account", "9999999999." + "a@b.c".encode().hex() + ".forged", path="/api")
        assert c.get("/api/account").json() is None


def test_a_resident_signs_up_with_name_and_contact_and_their_requests_are_theirs(cfg):
    from .conftest import MEDICAL
    with client(cfg) as c:
        assert c.post("/api/account/resident", json={"name": "Layla"}).status_code == 422  # no way to reach them
        assert c.post("/api/account/resident", json={"name": "Layla", "phone": "abc"}).status_code == 422
        acct = c.post("/api/account/resident", json={"name": "Layla", "phone": "+971 50 123 4567"}).json()
        assert acct["role"] == "requester" and acct["phone"] == "+971 50 123 4567" and acct["verified"] is False
        assert c.get("/api/account").json()["id"] == acct["id"]
        snap = c.post("/api/requests", json={"text": MEDICAL}).json()
        assert snap["requester_name"] == "Layla"
        assert c.get(f"/api/requests/{snap['id']}").json()["requester_contact"] == {"name": "Layla", "email": None, "phone": "+971 50 123 4567"}
        # Google adds a verified email to the same resident.
        same = c.post("/api/account/google", json={"credential": "ok-token-xxxxxxxxxx:layla@example.com", "role": "requester"}).json()
        assert same["id"] == acct["id"] and same["verified"] is True and same["email"] == "layla@example.com"
        assert c.get(f"/api/r/{snap['token']}/demo-interpreters").json() == []
        assert c.delete("/api/account/resident").json() == {"ok": True}
        assert c.get("/api/account").json() is None
        assert c.get(f"/api/requests/{snap['id']}").json()["requester_contact"] is None
