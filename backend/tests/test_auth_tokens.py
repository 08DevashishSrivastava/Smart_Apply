from datetime import datetime, timedelta, timezone

from conftest import hdr


def ext(token):
    return {"Authorization": f"Bearer {token}"}


def test_token_lifecycle(client, seeded):
    r = client.post("/api/extension/tokens", headers=hdr(seeded), json={"name": "Laptop", "expires_in_days": 7})
    assert r.status_code == 201
    tok = r.json()
    assert tok["token"].startswith("sa_") and "token_hash" not in tok
    v = client.get("/api/auth/verify", headers=ext(tok["token"])).json()
    assert v == {"user_id": seeded, "via": "extension"}
    assert client.get("/api/profile", headers=ext(tok["token"])).json()["full_name"] == "Jane Doe"
    listed = client.get("/api/extension/tokens", headers=hdr(seeded)).json()["items"]
    assert listed[0]["id"] == tok["id"] and "token" not in listed[0] and "token_hash" not in listed[0]
    assert client.delete(f"/api/extension/tokens/{tok['id']}", headers=hdr(seeded)).status_code == 200
    assert client.get("/api/profile", headers=ext(tok["token"])).status_code == 401


def test_extension_token_cannot_manage_tokens(client, seeded):
    tok = client.post("/api/extension/tokens", headers=hdr(seeded), json={}).json()["token"]
    assert client.post("/api/extension/tokens", headers=ext(tok), json={}).status_code == 403
    assert client.get("/api/extension/tokens", headers=ext(tok)).status_code == 403


def test_extension_logout_revokes(client, seeded):
    tok = client.post("/api/extension/tokens", headers=hdr(seeded), json={}).json()["token"]
    assert client.post("/api/extension/logout", headers=ext(tok)).status_code == 200
    assert client.get("/api/auth/verify", headers=ext(tok)).status_code == 401


def test_expired_token_rejected(client, seeded):
    import asyncio

    from core.db import db

    tok = client.post("/api/extension/tokens", headers=hdr(seeded), json={}).json()

    async def expire():
        past = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
        await db.extension_tokens.update_one({"id": tok["id"]}, {"$set": {"expires_at": past}})

    client.portal.call(expire) if hasattr(client, "portal") and client.portal else asyncio.get_event_loop().run_until_complete(expire())
    r = client.get("/api/profile", headers=ext(tok["token"]))
    assert r.status_code == 401 and "expired" in r.json()["detail"]


def test_other_users_tokens_not_revocable(client, seeded):
    tok = client.post("/api/extension/tokens", headers=hdr(seeded), json={}).json()
    assert client.delete(f"/api/extension/tokens/{tok['id']}", headers=hdr("someone_else")).status_code == 404


def test_bruteforce_invalid_tokens_rate_limited(client):
    codes = [client.get("/api/profile", headers=ext("sa_" + "x" * 40)).status_code for _ in range(25)]
    assert codes[0] == 401 and 429 in codes


def test_cors_policy(client):
    ok = client.options("/api/profile", headers={"Origin": "chrome-extension://abcdefghijklmnopabcdefghijklmnop", "Access-Control-Request-Method": "GET"})
    assert ok.headers.get("access-control-allow-origin") == "chrome-extension://abcdefghijklmnopabcdefghijklmnop"


def test_extension_download(client):
    r = client.get("/api/extension/download", headers={"host": "example.test", "x-forwarded-proto": "https"})
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    import io
    import zipfile

    z = zipfile.ZipFile(io.BytesIO(r.content))
    names = z.namelist()
    assert "smartapply-extension/manifest.json" in names
    assert 'DEFAULT_API_BASE = "https://example.test"' in z.read("smartapply-extension/config.js").decode()
