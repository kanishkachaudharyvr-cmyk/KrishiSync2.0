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

def test_farm_events(workspace):
    client, identity = workspace
    owner, stranger = identity(), identity()
    for headers in [owner,stranger]:
        client.put("/api/me",headers=headers,json={"role":"farmer"})
    farm = client.post("/api/farms",headers=owner,json={"name":"Onion plot","district":"Nashik"}).json()
    event = {"farm_id":farm["id"],"request_key":str(uuid4()),"kind":"expense.record",
             "description":"Fertilizer","observed_on":"2026-01-01","amount_paise":300000}
    assert client.post("/api/farm-events",headers=stranger,json=event).status_code == 404
    result = client.post("/api/farm-events",headers=owner,json=event)
    assert result.status_code == 201
    assert client.post("/api/farm-events",headers=owner,json=event).json() == result.json()
    url = "/api/farms/"+farm["id"]+"/timeline"
    assert client.get(url,headers=stranger).json() == []
    assert client.get(url,headers=owner).json()[0]["amount_paise"] == 300000

def test_market_to_margin(workspace, tmp_path):
    from datetime import date, timedelta
    from service.market import ingest
    client, identity = workspace
    headers = identity()
    client.put("/api/me",headers=headers,json={"role":"farmer"})
    farm = client.post("/api/farms",headers=headers,json={"name":"Synthetic plot","district":"Nashik"}).json()
    query = {"crop":"onion","market":"nashik","horizon":"7"}
    assert client.get("/api/market/estimate",headers=headers,params=query).json()["status"] == "missing_history"
    history = tmp_path/"fixture.csv"
    dates = [date.today()-timedelta(days=n) for n in range(180)]
    history.write_text("market,crop,day,source,source_unit,source_price\n"+"".join(
        f"Nashik,onion,{day},synthetic-test,INR/quintal,2000\n" for day in dates))
    ingest(main.database(),history)
    ingest(main.database(),history)
    event={"farm_id":farm["id"],"kind":"expense.record","description":"Test input","amount_paise":10000,
           "observed_on":str(date.today()),"request_key":str(uuid4())}
    assert client.post("/api/farm-events",headers=headers,json=event).is_success
    response=client.get("/api/farms/"+farm["id"]+"/simulation",headers=headers,params=query | {"low_kg":100,"high_kg":120})
    assert response.is_success
    assert float(response.json()["margin_low"])==1900
    assert float(response.json()["margin_high"])==2300

def test_forecast_visibility_and_allocation(workspace):
    client, identity = workspace
    owner, first, second = identity(), identity(), identity()
    for headers, role in [(owner,"farmer"),(first,"buyer"),(second,"buyer")]:
        enrolled=client.put("/api/me",headers=headers,json={"role":role}).json()
        if headers==first:
            recipient=enrolled["id"]
    farm=client.post("/api/farms",headers=owner,json={"name":"Demo","district":"Nashik"}).json()["id"]
    event={"farm_id":farm,"kind":"crop.create_cycle","description":"onion","observed_on":"2026-01-01","request_key":str(uuid4())}
    cycle=client.post("/api/farm-events",headers=owner,json=event).json()["id"]
    expense=event | {"request_key":str(uuid4()),"kind":"expense.record","description":"input",
                     "amount_paise":500,"allocations":{cycle:500}}
    assert client.post("/api/farm-events",headers=owner,json=expense).is_success
    assert client.post("/api/farm-events",headers=owner,json=expense | {"allocations":{cycle:400}}).status_code==422
    body={"request_key":str(uuid4()),"base_version":0,"variety":"red","earliest":"2027-01-01",
          "latest":"2027-01-10","minimum_kg":100,"expected_kg":120,"maximum_kg":150,
          "quality":"unsorted","assumptions":"regular irrigation","visibility":"selected","buyer_id":recipient}
    path=f"/api/cycles/{cycle}/forecast"
    assert client.post(path,headers=owner,json=body).json()=={"version":1}
    assert client.post(path,headers=owner,json=body).json()=={"version":1}
    assert client.post(path,headers=owner,json=body | {"request_key":str(uuid4())}).status_code==409
    assert client.get("/api/harvest-forecasts",headers=first).json()[0]["farm_id"] is None
    assert client.get("/api/harvest-forecasts",headers=second).json()==[]
    assert client.post(path,headers=owner,json=body | {"request_key":str(uuid4()),"base_version":1,
                       "visibility":"withdrawn","buyer_id":None}).is_success
    assert client.get("/api/harvest-forecasts",headers=first).json()==[]


def test_commerce_and_concurrent_last_stock(workspace):
    from concurrent.futures import ThreadPoolExecutor
    from datetime import date,timedelta
    from threading import Barrier
    client,identity=workspace
    farmer,buyer,c1,c2=(identity() for _ in range(4))
    for headers,role in [(farmer,"farmer"),(buyer,"buyer"),(c1,"consumer"),(c2,"consumer")]:
        assert client.put("/api/me",headers=headers,json={"role":role}).is_success
    def act(user,action,inputs,key=None):
        return client.post("/api/commerce/actions",headers=user,json={"action":action,"inputs":inputs,
                           "confirmed":True,"request_key":key or str(uuid4())})
    def ok(user,action,**inputs):
        r=act(user,action,inputs)
        assert r.is_success,r.text
        return r.json()
    now=str(date.today())
    deadline=str(date.today()+timedelta(days=5))
    farm=client.post("/api/farms",headers=farmer,json={"name":"Synthetic test","district":"Nashik"}).json()["id"]
    cycle=client.post("/api/farm-events",headers=farmer,json={"farm_id":farm,"request_key":str(uuid4()),
        "kind":"crop.create_cycle","observed_on":now,"description":"Onion"}).json()["id"]
    plan={"base_version":0,"request_key":str(uuid4()),"variety":"Red","earliest":now,"latest":deadline,
          "minimum_kg":8,"expected_kg":10,"maximum_kg":12,"quality":"unsorted","assumptions":"fixture","visibility":"buyers"}
    assert client.post(f"/api/cycles/{cycle}/forecast",headers=farmer,json=plan).is_success
    demand=ok(buyer,"create requirement",crop="onion",kg=6,max_paise=2200,deadline=deadline)["demand"]
    assert ok(buyer,"find suppliers",demand=demand)[0]["score"]==100
    assert ok(c1,"browse produce")==[]
    agreement=ok(buyer,"request quotation",demand=demand,cycle=cycle,kg=6,paise=2000)["agreement"]
    assert act(buyer,"offer agreement",{"agreement":agreement}).status_code==403
    assert act(buyer,"accept agreement",{"agreement":agreement}).status_code==409
    ok(farmer,"offer agreement",agreement=agreement)
    ok(buyer,"accept agreement",agreement=agreement)
    batch=ok(farmer,"record harvest",cycle=cycle,harvested=now,actual_kg=12,saleable_kg=10,observations="fixture")["batch"]
    assert act(farmer,"publish batch",{"batch":batch,"kg":5,"price_paise":2100}).status_code==409
    for kg in (2,4):
        ok(farmer,"fulfil agreement",agreement=agreement,batch=batch,kg=kg)
    ok(farmer,"publish batch",batch=batch,kg=4,price_paise=2100)
    barrier=Barrier(2)
    inputs={"batch":batch,"kg":4,"price_paise":2100}
    def buy(user):
        key=str(uuid4())
        barrier.wait(timeout=5)
        return act(user,"confirm checkout",inputs,key),key,user
    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes=list(pool.map(buy,[c1,c2]))
    assert sorted(r.status_code for r,_,_ in outcomes)==[200,409]
    r,key,user=next(x for x in outcomes if x[0].is_success)
    assert act(user,"confirm checkout",inputs,key).json()==r.json()
    assert len(ok(user,"list orders"))==1
    assert ok(user,"browse produce")==[]
    assert client.get("/api/trace/"+batch).json()["crop"]=="Onion"
    more=ok(farmer,"record harvest",cycle=cycle,harvested=now,actual_kg=3,saleable_kg=3,observations="second fixture")["batch"]
    ok(farmer,"publish batch",batch=more,kg=3,price_paise=2200)
    item={"batch":more,"kg":2,"price_paise":2200}
    ok(c1,"set cart item",**item)
    assert ok(c1,"view cart")==[item]
    assert act(c1,"checkout cart",{"items":[item | {"kg":1}]}).status_code==409
    cart_order=ok(c1,"checkout cart",items=[item])
    allocation=cart_order["orders"][0]["sandbox_order"]
    assert cart_order["total_paise"]==4400
    assert ok(c1,"view cart")==[]
    ok(farmer,"dispatch allocation",allocation=allocation)
    ok(c1,"confirm delivery",allocation=allocation)
    assert client.get("/api/trace/"+more+"/page").status_code==200



def test_provider_and_admin_permissions(workspace,monkeypatch):
    client,identity=workspace
    user=identity()
    client.put("/api/me",headers=user,json={"role":"consumer"})
    headers=user | {"Content-Type":"application/octet-stream"}
    assert client.post("/api/speech/transcribe",headers=headers,content=b"abc").status_code==422
    monkeypatch.delenv("WHISPER_MODEL_DIR",raising=False)
    assert client.post("/api/speech/transcribe",headers=headers,content=bytes(6400)).status_code==503
    assert "review audit" not in client.get("/api/commerce/actions",headers=user).json()
    assert client.post("/api/commerce/actions",headers=user,json={"action":"review audit","inputs":{},
                       "request_key":str(uuid4())}).status_code==403
