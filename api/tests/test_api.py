from fastapi.testclient import TestClient

from ishara.main import create_app

from .conftest import MEDICAL, approve_api


def test_api_flow(cfg):
    with TestClient(create_app(cfg)) as c:
        assert c.get("/api/health").json() == {"ok": True, "db": True, "ticker": True}
        assert c.head("/api/health").status_code == 200
        snap = c.post("/api/requests", json={"text": MEDICAL, "requester_name": "Layla"}).json()
        assert snap["status"] == "reviewing" and "offers" not in snap
        assert approve_api(c, snap).json()["status"] == "dispatching"
        snap = c.get(f"/api/requests/{snap['id']}").json()
        tok = {i["id"]: i["token"] for i in c.get("/api/interpreters").json()}
        offer = snap["offers"][0]
        assert c.post(f"/api/i/{tok[offer['interpreter_id']]}/offers/{offer['id']}/accept").json() == {"ok": True, "accepted": 1}
        assert c.post(f"/api/i/{tok[offer['interpreter_id']]}/offers/{offer['id']}/accept").status_code == 409
        view = c.get(f"/api/r/{snap['token']}").json()
        assert view["status"] == "confirmed" and "offers" not in view and "events" not in view
        kinds = [e["kind"] for e in view["timeline"]]
        assert kinds[:3] == ["received", "parsed", "approved"] and "offered" in kinds and "accepted" in kinds
        assert "review_required" not in kinds and "withdrawn" not in kinds
        assert all(set(e) == {"id", "ts", "kind"} for e in view["timeline"])
        assert c.get("/api/i/nope").status_code == 404
        assert c.get("/api/requests/latest").json()["id"] == snap["id"]


def test_recent_requests_keeps_older_pending_work_and_excludes_private_links(cfg):
    with TestClient(create_app(cfg)) as c:
        first = c.post("/api/requests", json={"text": MEDICAL, "requester_name": "First"}).json()
        second = c.post("/api/requests", json={"text": MEDICAL, "requester_name": "Second"}).json()
        assert c.get("/api/requests/latest").json()["id"] == second["id"]
        rows = c.get("/api/requests").json()
        assert [row["id"] for row in rows] == [second["id"], first["id"]]
        assert all(row["status"] == "reviewing" for row in rows)
        assert all(set(row) == {"id", "created_at", "status", "requester_name", "appointment"} for row in rows)
        assert c.get(f"/api/requests/{first['id']}").json()["id"] == first["id"]


def test_archiving_persists_without_changing_booking_or_support(cfg, tmp_path):
    from dataclasses import replace

    cfg = replace(cfg, db_path=str(tmp_path / "archive.db"))
    app = create_app(cfg)
    with TestClient(app) as c:
        snap = c.post("/api/requests", json={"text": MEDICAL}).json()
        assert approve_api(c, snap).status_code == 200
        path = f"/api/requests/{snap['id']}/archive"
        for _ in range(2):
            assert c.post(path, json={"archived": True}).status_code == 200
        assert c.get("/api/requests").json() == []
        assert [r["id"] for r in c.get("/api/requests?archived=true").json()] == [snap["id"]]
        view = c.get(f"/api/r/{snap['token']}").json()
        assert view["status"] == "dispatching"
        assert "archive" not in view
        assert len(c.get(f"/api/requests/{snap['id']}").json()["offers"]) > 0
        app.state.dispatcher.store.x("UPDATE requests SET status='escalated' WHERE id=?", (snap["id"],))
        app.state.dispatcher.store.x("INSERT INTO escalations(request_id, created_at) VALUES (?, ?)", (snap["id"], snap["now"]))
        assert c.get("/api/escalations").json()[0]["request_id"] == snap["id"]
    with TestClient(create_app(cfg)) as c:
        assert c.get("/api/requests").json() == []
        assert len(c.get("/api/requests?archived=true").json()) == 1
        assert c.post(path, json={"archived": False}).status_code == 200
        assert c.post(path, json={"archived": False}).status_code == 200
        assert c.get("/api/requests").json()[0]["id"] == snap["id"]
        assert c.get("/api/requests?archived=true").json() == []
        assert c.post("/api/requests/missing/archive", json={"archived": True}).status_code == 404
        for value in ("false", 0, None):
            assert c.post(path, json={"archived": value}).status_code == 422


def test_history_filters_use_dubai_appointment_dates_and_search_all_requests(cfg):
    import json
    from datetime import datetime

    app = create_app(cfg)
    with TestClient(app) as c:
        ids = []
        for name, instant in [("Midnight", "2026-11-11T20:00:00+00:00"), ("Evening", "2026-11-12T19:59:59+00:00"), ("Next day", "2026-11-12T20:00:00+00:00")]:
            snap = c.post("/api/requests", json={"text": MEDICAL, "requester_name": name}).json()
            ids.append(snap["id"])
            appointment = {**snap["appointment"], "starts_at": datetime.fromisoformat(instant).timestamp()}
            app.state.dispatcher.store.x("UPDATE requests SET appointment=? WHERE id=?", (json.dumps(appointment), snap["id"]))
        params = {"date_from": "2026-11-12", "date_to": "2026-11-12", "sort": "soonest", "status": "reviewing", "q": "rashid"}
        assert [r["id"] for r in c.get("/api/requests", params=params).json()] == ids[:2]
        assert [r["id"] for r in c.get("/api/requests", params={**params, "sort": "latest"}).json()] == ids[1::-1]
        assert c.get("/api/requests", params={**params, "q": "EVENING"}).json()[0]["id"] == ids[1]
        assert c.get("/api/requests", params={"q": ids[0]}).json()[0]["id"] == ids[0]
        assert c.get("/api/requests", params={"q": "Oud Metha"}).json()
        assert c.get("/api/requests", params={"q": "%"}).json() == []
        assert c.get("/api/requests", params={"status": "completed"}).json() == []
        for bad in ({"status": "unknown"}, {"sort": "unsafe"}, {"q": "a" * 121}, {"date_from": "bad"}, {"date_from": "2026-11-13", "date_to": "2026-11-12"}):
            assert c.get("/api/requests", params=bad).status_code == 422
        # Old matches remain searchable even after 100 newer non-matching requests.
        for i in range(101):
            app.state.dispatcher.create_request(MEDICAL, f"New resident {i}")
        assert len(c.get("/api/requests").json()) == 100
        assert c.get("/api/requests?q=Midnight").json()[0]["id"] == ids[0]


def test_bulk_archive_is_atomic_and_only_archives_selected_requests(cfg):
    with TestClient(create_app(cfg)) as c:
        requests = [c.post("/api/requests", json={"text": MEDICAL}).json() for _ in range(3)]
        ids = [row["id"] for row in requests]
        path = "/api/requests/archive"
        assert c.post(path, json={"request_ids": [ids[0], "missing"]}).status_code == 404
        assert len(c.get("/api/requests").json()) == 3
        for bad in ([], ids * 34, [""], ["a" * 129], [123]):
            assert c.post(path, json={"request_ids": bad}).status_code == 422
        assert c.post(path, json={"request_ids": ids[:2]}).json() == {"ok": True}
        assert c.post(path, json={"request_ids": ids[:2]}).json() == {"ok": True}
        assert [row["id"] for row in c.get("/api/requests").json()] == ids[2:]
        assert {row["id"] for row in c.get("/api/requests?archived=true").json()} == set(ids[:2])
        assert all(c.get(f"/api/r/{row['token']}").json()["status"] == "reviewing" for row in requests)


def test_parse_preview_reads_without_storing(cfg):
    with TestClient(create_app(cfg)) as c:
        out = c.post("/api/parse", json={"text": MEDICAL}).json()
        assert out["entity"] == "Rashid Hospital" and out["area"] == "Oud Metha" and out["domain"] == "medical"
        assert out["hidden"] == 1 and out["assumed"] == []
        vague = c.post("/api/parse", json={"text": "I have a check-up soon"}).json()
        assert {"venue", "date", "time"} <= set(vague["assumed"])
        assert c.get("/api/requests").json() == []
        assert c.post("/api/parse", json={"text": ""}).status_code == 422


def test_review_sets_the_name_asked_for_on_the_review_step(cfg):
    with TestClient(create_app(cfg)) as c:
        snap = c.post("/api/requests", json={"text": MEDICAL}).json()
        details = {k: snap["appointment"][k] for k in ("entity", "area", "starts_at", "duration_min", "domain", "language")}
        assert c.post(f"/api/r/{snap['token']}/approve", json={**details, "requester_name": "  Amal "}).status_code == 200
        assert c.get(f"/api/requests/{snap['id']}").json()["requester_name"] == "Amal"
        assert c.post(f"/api/r/{snap['token']}/approve", json={**details, "requester_name": "x" * 61}).status_code == 422



def test_health_fails_when_the_database_is_gone(cfg, monkeypatch):
    import sqlite3
    from ishara.db import Store
    with TestClient(create_app(cfg)) as c:
        def broken(*_a, **_k):
            raise sqlite3.OperationalError("disk I/O error")
        monkeypatch.setattr(Store, "one", broken)
        r = c.get("/api/health")
        assert r.status_code == 503 and r.json() == {"ok": False, "db": False, "ticker": True}


def test_requester_can_delete_their_request(cfg):
    with TestClient(create_app(cfg)) as c:
        snap = c.post("/api/requests", json={"text": MEDICAL, "requester_name": "Amal"}).json()
        approve_api(c, snap)
        assert c.delete(f"/api/r/{snap['token']}").json() == {"ok": True}
        assert c.get(f"/api/r/{snap['token']}").status_code == 404
        assert c.get(f"/api/requests/{snap['id']}").status_code == 404
        assert c.delete(f"/api/r/{snap['token']}").status_code == 404
        assert c.delete("/api/r/not-a-token").status_code == 404


def test_booking_for_someone_else_and_weekly_repeats(cfg):
    with TestClient(create_app(cfg)) as c:
        snap = c.post("/api/requests", json={"text": MEDICAL}).json()
        a = snap["appointment"]
        body = {k: a[k] for k in ("entity", "area", "starts_at", "duration_min", "domain", "language")}
        far = {**body, "repeat_every_days": 14, "repeat_count": 12, "starts_at": a["starts_at"] + 250 * 86400}
        assert c.post(f"/api/r/{snap['token']}/approve", json=far).status_code == 409  # would run past a year
        out = c.post(f"/api/r/{snap['token']}/approve", json={**body, "requester_name": "Layla", "attendee": "Noor", "relation": "child", "with_booker": True, "repeat_every_days": 7, "repeat_count": 4}).json()
        assert out["appointment"]["attendee"] == "Noor" and out["appointment"]["series_total"] == 4
        series = c.get(f"/api/r/{snap['token']}").json()["series"]
        assert len(series) == 4 and [round((s["starts_at"] - a["starts_at"]) / 86400) for s in series] == [0, 7, 14, 21]
        assert all(s["status"] in ("dispatching", "escalated") for s in series)
        later = c.get(f"/api/r/{series[2]['token']}").json()
        assert later["appointment"]["series_index"] == 3 and later["appointment"]["attendee"] == "Noor" and later["requester_name"] == "Layla"


def test_repeat_visits_keep_the_same_interpreter(cfg):
    with TestClient(create_app(cfg)) as c:
        snap = c.post("/api/requests", json={"text": MEDICAL}).json()
        a = snap["appointment"]
        body = {k: a[k] for k in ("entity", "area", "starts_at", "duration_min", "domain", "language")}
        c.post(f"/api/r/{snap['token']}/approve", json={**body, "repeat_every_days": 7, "repeat_count": 3})
        series = c.get(f"/api/r/{snap['token']}").json()["series"]
        tok = {i["id"]: i["token"] for i in c.get("/api/interpreters").json()}
        first = c.get(f"/api/requests/{snap['id']}").json()["offers"][0]
        me = first["interpreter_id"]
        # Accepting one visit offers them the rest, marked as the same series.
        c.post(f"/api/i/{tok[me]}/offers/{first['id']}/accept")
        mine = [i for i in c.get(f"/api/i/{tok[me]}").json()["items"] if i["offer"]["status"] == "pending"]
        assert len(mine) == 2 and all("already booked for this series" in i["offer"]["reasons"] for i in mine)
        # A decline on one date leaves the others with them.
        c.post(f"/api/i/{tok[me]}/offers/{mine[0]['offer']['id']}/decline")
        assert len([i for i in c.get(f"/api/i/{tok[me]}").json()["items"] if i["offer"]["status"] == "pending"]) == 1


def test_accepting_a_whole_series_at_once(cfg):
    with TestClient(create_app(cfg)) as c:
        snap = c.post("/api/requests", json={"text": MEDICAL}).json()
        a = snap["appointment"]
        body = {k: a[k] for k in ("entity", "area", "starts_at", "duration_min", "domain", "language")}
        c.post(f"/api/r/{snap['token']}/approve", json={**body, "repeat_every_days": 14, "repeat_count": 4})
        tok = {i["id"]: i["token"] for i in c.get("/api/interpreters").json()}
        first = c.get(f"/api/requests/{snap['id']}").json()["offers"][0]
        out = c.post(f"/api/i/{tok[first['interpreter_id']]}/offers/{first['id']}/accept?series=true").json()
        assert out == {"ok": True, "accepted": 4}
        series = c.get(f"/api/r/{snap['token']}").json()["series"]
        assert [s["status"] for s in series] == ["confirmed"] * 4
