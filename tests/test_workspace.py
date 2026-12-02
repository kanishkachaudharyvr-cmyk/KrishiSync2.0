"""Runtime checks against the deployed entry point, with a local signing key."""
import os
import psycopg
import sqlite3
import time
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from api.index import app
from service import main


@pytest.fixture
def workspace(tmp_path, monkeypatch):
    path = tmp_path / "farms.db"
    pg_url = os.getenv("TEST_POSTGRES_URL")
    migrations = sorted(Path("migrations").glob("*.sql"))
    schema = "test_" + uuid4().hex
    if pg_url:
        with psycopg.connect(pg_url, autocommit=True) as conn:
            conn.execute(f"create schema {schema}")
            conn.execute(f"set search_path to {schema}")
            for migration in migrations:
                conn.execute(migration.read_text())
        url = pg_url.replace("postgresql://", "postgresql+psycopg://") + "?options=-csearch_path%3D" + schema
    else:
        with sqlite3.connect(path) as conn:
            for migration in migrations:
                conn.executescript(migration.read_text())
        url = "sqlite:///" + str(path)
    monkeypatch.setenv("DATABASE_URL", url)
    monkeypatch.setenv("KRISHISYNC_ENV", "local")
    issuer = "https://test.invalid/auth/v1"
    monkeypatch.setenv("AUTH_ISSUER", issuer)
    private = ec.generate_private_key(ec.SECP256R1())
    monkeypatch.setattr(main, "keys", lambda: SimpleNamespace(
        get_signing_key_from_jwt=lambda _: SimpleNamespace(key=private.public_key())))

    def identity(**overrides):
        claims = {"sub": str(uuid4()), "iss": issuer, "aud": "authenticated", "exp": time.time()+600}
        return {"Authorization": "Bearer " + jwt.encode(claims | overrides, private, algorithm="ES256")}

    main.database.cache_clear()
    with TestClient(app) as client:
        yield client, identity
    main.database().dispose()
    main.database.cache_clear()


    if pg_url:
        with psycopg.connect(pg_url, autocommit=True) as conn:
            conn.execute(f"drop schema {schema} cascade")


def test_identity(workspace):
    client, identity = workspace
    for override in [{"exp": 0}, {"aud": "other"}, {"iss": "wrong"}, {"sub": "invalid"}]:
        assert client.get("/api/farms", headers=identity(**override)).status_code == 401
    assert client.get("/api/farms").status_code in (401,403)
    for path in ["auth/login","marketplace/buy","voice","query"]:
        assert client.post("/api/"+path).status_code == 404


def test_isolation_retries_and_restart(workspace):
    client, identity = workspace
    first, second, buyer = identity(), identity(), identity()
    for headers, role in [(first,"farmer"), (second,"farmer"), (buyer,"buyer")]:
        assert client.put("/api/me", headers=headers, json={"role":role}).is_success
    assert client.put("/api/me", headers=buyer,json={"role":"admin"}).status_code == 422
    assert client.put("/api/me", headers=buyer,json={"role":"farmer"}).status_code == 409
    assert client.get("/api/farms",headers=buyer).status_code == 403
    headers = first | {"Idempotency-Key":str(uuid4())}
    body = {"name":"Fixture","district":"Nashik"}
    result = client.post("/api/farms",headers=headers,json=body)
    assert result.status_code == 201
    assert client.post("/api/farms",headers=headers,json=body).json() == result.json()
    assert client.post("/api/farms",headers=headers,json=body | {"name":"Different"}).status_code == 409
    main.database().dispose()
    main.database.cache_clear()
    assert len(client.get("/api/farms",headers=first).json()) == 1
    assert client.get("/api/farms",headers=second).json() == []


def test_transcripts(workspace):
    client, identity = workspace
    farmer = identity()
    client.put("/api/me",headers=farmer,json={"role":"farmer"})
    for language, transcript in [("en-IN","Create farm Sahyadri in Nashik"),
                                 ("mr-IN","शेत नोंदवा सह्याद्री जिल्हा नाशिक")]:
        result = client.post("/api/voice/resolve",headers=farmer,json={"language":language,"transcript":transcript})
        assert result.json()["action"] == "farm.create"
    assert client.get("/api/farms",headers=farmer).json() == []
    result = client.post("/api/voice/resolve",headers=farmer,json={"language":"mr-IN","transcript":"?"})
    assert result.json()["action"] is None
