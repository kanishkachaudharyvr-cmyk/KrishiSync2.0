"""Shared API for the pilot workspace."""
import os
from functools import lru_cache
from typing import Literal
from uuid import UUID, uuid4

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from service.voice import Command, resolve

app = FastAPI(title="KrishiSync", version="0.1.0")
bearer = HTTPBearer()


@lru_cache
def database():
    url = os.environ["DATABASE_URL"]
    if url.startswith("sqlite") and (os.getenv("KRISHISYNC_ENV") != "local" or os.getenv("VERCEL")):
        raise RuntimeError("SQLite requires explicit local mode")
    return create_engine(url, pool_pre_ping=True)


@lru_cache
def keys():
    issuer = os.environ["AUTH_ISSUER"].rstrip("/")
    if not issuer.startswith("https://"):
        raise ValueError("HTTPS issuer required")
    return jwt.PyJWKClient(issuer + "/.well-known/jwks.json", timeout=4)


def subject(credentials: HTTPAuthorizationCredentials = Depends(bearer)) -> str:
    try:
        token = credentials.credentials
        key = keys().get_signing_key_from_jwt(token)
        claims = jwt.decode(token, key.key, algorithms=["ES256", "RS256"],
                            issuer=os.environ["AUTH_ISSUER"].rstrip("/"),
                            audience="authenticated", options={"require": ["sub", "exp"]})
        return str(UUID(claims["sub"]))
    except (jwt.PyJWKClientConnectionError, KeyError):
        raise HTTPException(503, "Identity provider unavailable") from None
    except (jwt.PyJWTError, TypeError, ValueError):
        raise HTTPException(401, "Invalid access token") from None


class Enrollment(BaseModel):
    role: Literal["farmer", "buyer", "consumer"]


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/ready")
def ready():
    try:
        with database().connect() as conn:
            conn.execute(text("select id from accounts limit 0"))
    except (SQLAlchemyError, KeyError):
        raise HTTPException(503, "Database unavailable or migration pending") from None
    return {"status": "ready"}


@app.put("/api/me")
def enroll(body: Enrollment, user: str = Depends(subject)):
    with database().begin() as conn:
        conn.execute(text("insert into accounts(id,role) values (:id,:role) on conflict(id) do nothing"),
                     {"id": user, "role": body.role})
        role = conn.scalar(text("select role from accounts where id=:id"), {"id": user})
        if role != body.role:
            raise HTTPException(409, "Role already assigned")
    return {"id": user, "role": role}


def farmer(user: str = Depends(subject)):
    with database().connect() as conn:
        role = conn.scalar(text("select role from accounts where id=:id"), {"id": user})
    if role != "farmer":
        raise HTTPException(403, "Farmer account required")
    return user


class Farm(BaseModel):
    name: str = Field(min_length=1, max_length=120, pattern=r"\S")
    district: str = Field(min_length=1, max_length=100, pattern=r"\S")


@app.post("/api/farms", status_code=201)
def register_farm(body: Farm, owner: str = Depends(farmer),
                  idempotency_key: UUID | None = Header(default=None)):
    record = {"id": str(uuid4()), "owner": owner, "request_key": str(idempotency_key or uuid4()), **body.model_dump()}
    with database().begin() as conn:
        conn.execute(text("""
            insert into farms(id,owner,name,district,request_key)
            values (:id,:owner,:name,:district,:request_key)
            on conflict(owner,request_key) do nothing
        """), record)
        saved = conn.execute(text("""
            select id,name,district from farms where owner=:owner and request_key=:request_key
        """), record).mappings().one()
        if saved["name"] != body.name or saved["district"] != body.district:
            raise HTTPException(409, "Request key already used with different details")
        return dict(saved)


@app.post("/api/voice/resolve")
def resolve_command(command: Command, owner: str = Depends(farmer)):
    return resolve(command)


@app.get("/api/farms")
def list_farms(owner: str = Depends(farmer)):
    with database().connect() as conn:
        return conn.execute(text("select id,name,district from farms where owner=:owner order by name,id"),
                            {"owner": owner}).mappings().all()

from service.farm_state import Event, record


@app.post("/api/farm-events", status_code=201)
def append_event(event: Event, owner: str = Depends(farmer)):
    return record(database(), owner, event)


@app.get("/api/farms/{farm_id}/timeline")
def timeline(farm_id: UUID, owner: str = Depends(farmer)):
    with database().connect() as conn:
        return conn.execute(text("""
            select e.id,e.version,e.kind,e.description,e.amount_paise,e.observed_on,e.recorded_at,e.provenance
            from farm_events e join farms f on f.id=e.farm_id
            where f.owner=:owner and f.id=:id order by e.version desc
        """), {"owner": owner, "id": str(farm_id)}).mappings().all()

@app.get("/api/market/estimate")
def market_estimate(market: str, crop: str, horizon: Literal["7","14","30"] = "7", owner: str = Depends(farmer), variety: str | None = None, grade: str = ""):
    from datetime import date
    from service.market import estimate
    with database().connect() as conn:
        rows = conn.execute(text("""
            select day,price_per_kg,source from mandi_prices where market=:market and crop=:crop
            order by day desc limit 730
        """), {"market":market.strip().casefold(), "crop":crop.strip().casefold()}).all()
        if variety is not None:
            rows=conn.execute(text("""
                select day,modal_inr_kg,source from mandi_observations where market=:market and crop=:crop
                and variety=:variety and grade=:grade order by day desc limit 730
            """),{"market":market.strip().casefold(),"crop":crop.strip().casefold(),
                  "variety":variety.strip().casefold(),"grade":grade.strip().casefold()}).all()
    series = {date.fromisoformat(str(day)):price for day,price,_ in rows}
    return estimate(series, int(horizon), date.today()) | {"sources":sorted({r.source for r in rows})}

@app.get("/api/farms/{farm_id}/simulation")
def simulate(farm_id: UUID, crop: str, market: str, low_kg: int, high_kg: int,
             horizon: Literal["7","14","30"] = "7", owner: str = Depends(farmer), cycle_id: UUID | None = None):
    from decimal import Decimal
    if not 0 <= low_kg <= high_kg <= 10**9:
        raise HTTPException(422,"Invalid saleable quantity range")
    with database().connect() as conn:
        costs = conn.execute(text("""
            select coalesce(sum(e.amount_paise),0) from farms f left join farm_events e on f.id=e.farm_id
            where f.id=:id and f.owner=:owner group by f.id
        """), {"id":str(farm_id),"owner":owner}).scalar_one_or_none()
        if cycle_id:
            costs = conn.scalar(text("""
                select coalesce(sum(s.paise),0) from farm_events c join farms f on f.id=c.farm_id
                left join expense_shares s on s.cycle_id=c.id where c.kind='crop.create_cycle'
                and c.id=:cycle and f.id=:farm and f.owner=:owner and lower(c.description)=lower(:crop)
                group by c.id
            """), {"cycle":str(cycle_id),"farm":str(farm_id),"owner":owner,"crop":crop})
    if costs is None:
        raise HTTPException(404,"Farm unavailable")
    result = market_estimate(market,crop,horizon,owner)
    if result["status"] != "experimental_baseline":
        return result
    expenses = Decimal(str(costs))/100
    return result | {"margin_low":round(Decimal(str(result["low"]))*low_kg-expenses,2),
                     "margin_high":round(Decimal(str(result["high"]))*high_kg-expenses,2),
                     "expense_scope":"allocated cycle expenses" if cycle_id else "whole farm",
                     "assumptions":"User-provided saleable kilograms, recorded expenses in selected scope, no additional costs."}

from service.harvest import Forecast, forecasts, save_forecast


@app.post("/api/cycles/{cycle}/forecast")
def write_forecast(cycle: UUID, body: Forecast, owner: str = Depends(farmer)):
    with database().begin() as conn:
        return save_forecast(conn, owner, cycle, body)


@app.get("/api/harvest-forecasts")
def read_forecasts(user: str = Depends(subject)):
    with database().connect() as conn:
        role = conn.scalar(text("select role from accounts where id=:id"), {"id":user})
        if role not in ("buyer","farmer"):
            raise HTTPException(403,"Farmer or buyer enrollment required")
        return forecasts(conn,user,role)

from service.commerce import ACTIONS, READ_ONLY, execute


class CommerceRequest(BaseModel):
    action: str = Field(max_length=60)
    inputs: dict
    request_key: UUID
    confirmed: bool = False


@app.get("/api/commerce/actions")
def action_catalog(user: str = Depends(subject)):
    with database().connect() as conn:
        role = conn.scalar(text("select role from accounts where id=:user"),{"user":user})
    return {name:{"fields":model.model_json_schema()["properties"],"confirmation":name not in READ_ONLY}
            for name,(roles,model,_) in ACTIONS.items() if role in roles.split()}


@app.post("/api/commerce/actions")
def commerce_action(body: CommerceRequest,user: str = Depends(subject)):
    with database().begin() as conn:
        return execute(conn,user,body.action,body.inputs,body.request_key,body.confirmed)


@app.get("/api/trace/{batch}")
def trace(batch: UUID):
    with database().connect() as conn:
        return one_public_batch(conn,str(batch))


def one_public_batch(conn,batch):
    row=conn.execute(text("""
        select b.id as batch,e.description as crop,b.harvested,'farmer-reported' as provenance,
               'uninspected' as inspection
        from batches b join farm_events e on e.id=b.cycle where b.id=:id
        and exists(select 1 from allocations a where a.batch=b.id)
    """),{"id":batch}).mappings().first()
    if not row:
        raise HTTPException(404,"Batch unavailable")
    return dict(row)

@app.get("/api/trace/{batch}/page", include_in_schema=False)
def trace_page(batch: UUID):
    from html import escape
    from fastapi.responses import HTMLResponse
    data=trace(batch)
    fields="".join(f"<dt>{escape(key)}</dt><dd>{escape(str(value))}</dd>" for key,value in data.items())
    return HTMLResponse("<!doctype html><html lang='en'><meta charset='utf-8'><meta name='viewport' content='width=device-width'><title>KrishiSync batch record</title><main><h1>Produce batch</h1><dl>"+fields+"</dl></main></html>",
                        headers={"Content-Security-Policy":"default-src 'none'","X-Content-Type-Options":"nosniff"})


@app.get("/api/trace/{batch}/qr")
def trace_qr(batch: UUID):
    import io
    from urllib.parse import urlsplit
    import segno
    from fastapi.responses import Response
    trace(batch)
    origin=os.getenv("PUBLIC_ORIGIN","").rstrip("/")
    parts=urlsplit(origin)
    local=parts.scheme=="http" and parts.hostname in ("localhost","127.0.0.1")
    if not (parts.scheme=="https" or local) or not parts.hostname or parts.username or parts.path or parts.query or parts.fragment:
        raise HTTPException(503,"Configure the public traceability origin")
    output=io.BytesIO()
    segno.make(origin+"/api/trace/"+str(batch)+"/page",micro=False).save(output,kind="png",scale=6)
    return Response(output.getvalue(),media_type="image/png")

from fastapi import Request
from starlette.concurrency import run_in_threadpool


@app.post("/api/speech/transcribe")
async def recognize(request: Request,user: str = Depends(subject)):
    from service.speech import transcribe
    if request.headers.get("content-type")!="application/octet-stream":
        raise HTTPException(415,"Send PCM16 mono audio")
    audio=bytearray()
    async for chunk in request.stream():
        if len(audio)+len(chunk)>640000:
            raise HTTPException(413,"Recording exceeds twenty seconds")
        audio.extend(chunk)
    return await run_in_threadpool(transcribe,bytes(audio))
