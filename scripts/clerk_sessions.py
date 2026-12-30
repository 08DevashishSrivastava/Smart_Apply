"""Dev helper: create (or reuse) a Clerk test user and print a short-lived session JWT and sign-in ticket.
Usage: python scripts/clerk_session.py [email]   (development instance only; never prints the secret key)"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / "backend" / ".env")
SK = os.environ["CLERK_SECRET_KEY"]
if not SK.startswith("sk_test_"):
    sys.exit("Refusing to run against a non-development Clerk instance.")


def bapi(path, body=None, method="POST"):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "smartapply-test"})
    return json.load(urllib.request.urlopen(req))


email = sys.argv[1] if len(sys.argv) > 1 else "jane+clerk_test@example.com"
found = bapi("/users?" + urllib.parse.urlencode({"email_address": email}), method="GET")
user = found[0] if found else bapi("/users", {"email_address": [email], "password": "SmartApply-Test-2026!", "skip_password_checks": True})
session = bapi("/sessions", {"user_id": user["id"]})
token = bapi(f"/sessions/{session['id']}/tokens", {"expires_in_seconds": 3600})["jwt"]
ticket = bapi("/sign_in_tokens", {"user_id": user["id"], "expires_in_seconds": 3600})["token"]
print(json.dumps({"user_id": user["id"], "email": email, "jwt": token, "ticket": ticket}))
