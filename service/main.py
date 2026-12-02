"""Shared API for the pilot workspace."""
import os
from functools import lru_cache
from typing import Literal
from uuid import UUID, uuid4

import jwt
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError

app = FastAPI(title="KrishiSync", version="0.1.0")
bearer = HTTPBearer()


@lru_cache
def database():
    return create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)


@lru_cache
def keys():
    issuer = os.environ["AUTH_ISSUER"].rstrip("/")
    if not issuer.startswith("https://"):
        raise ValueError("HTTPS issuer required")
    return jwt.PyJWKClient(issuer + "/.well-known/jwks.json", timeout=4)


def subject(credentials: HTTPAuthorizationCredentials = Depends(bearer)) -> UUID:
    try:
        token = credentials.credentials
        key = keys().get_signing_key_from_jwt(token)
        claims = jwt.decode(token, key.key, algorithms=["ES256", "RS256"],
                            issuer=os.environ["AUTH_ISSUER"].rstrip("/"),
                            audience="authenticated", options={"require": ["sub", "exp"]})
        return UUID(claims["sub"])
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
def enroll(body: Enrollment, user: UUID = Depends(subject)):
    with database().begin() as conn:
        conn.execute(text("insert into accounts(id,role) values (:id,:role) on conflict(id) do nothing"),
                     {"id": user, "role": body.role})
        role = conn.scalar(text("select role from accounts where id=:id"), {"id": user})
        if role != body.role:
            raise HTTPException(409, "Role already assigned")
    return {"id": user, "role": role}


def farmer(user: UUID = Depends(subject)):
    with database().connect() as conn:
        role = conn.scalar(text("select role from accounts where id=:id"), {"id": user})
    if role != "farmer":
        raise HTTPException(403, "Farmer account required")
    return user


class Farm(BaseModel):
    name: str = Field(min_length=1, max_length=120, pattern=r"\S")
    district: str = Field(min_length=1, max_length=100, pattern=r"\S")


@app.post("/api/farms", status_code=201)
def register_farm(body: Farm, owner: UUID = Depends(farmer)):
    record = {"id": uuid4(), "owner": owner, **body.model_dump()}
    with database().begin() as conn:
        conn.execute(text("insert into farms(id,owner,name,district) values (:id,:owner,:name,:district)"), record)
    return record


@app.get("/api/farms")
def list_farms(owner: UUID = Depends(farmer)):
    with database().connect() as conn:
        return conn.execute(text("select id,name,district from farms where owner=:owner order by name,id"),
                            {"owner": owner}).mappings().all()
