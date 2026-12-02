from datetime import date
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text


class Event(BaseModel):
    farm_id: UUID
    request_key: UUID
    kind: Literal["crop.create_cycle", "expense.record"]
    observed_on: date
    description: Annotated[str, Field(min_length=1, max_length=120, pattern=r"\S")]
    amount_paise: Annotated[int, Field(gt=0, le=10**12, strict=True)] | None = None


def record(engine, owner, event):
    if (event.kind == "expense.record") != (event.amount_paise is not None):
        raise HTTPException(422, "Expense requires a positive amount in paise")
    if event.observed_on > date.today():
        raise HTTPException(422, "Observation date must be today or earlier")
    params = event.model_dump(mode="json") | {"id":str(uuid4()), "owner":owner}
    with engine.begin() as conn:
        # Serialize writers on the farm row, including the first event for a farm.
        locked = conn.execute(text("update farms set name=name where id=:farm_id and owner=:owner"),params)
        if locked.rowcount != 1:
            raise HTTPException(404, "Farm unavailable")
        existing = conn.execute(text("""
            select id,version,kind,description,observed_on,amount_paise from farm_events
            where farm_id=:farm_id and request_key=:request_key
        """),params).mappings().first()
        if existing:
            if any(str(existing[key]) != str(params[key]) for key in ("kind","description","observed_on","amount_paise")):
                raise HTTPException(409,"Request key already used")
            return {"id":existing["id"], "version":existing["version"]}
        version = conn.scalar(text("select coalesce(max(version),0)+1 from farm_events where farm_id=:farm_id"),params)
        conn.execute(text("""
            insert into farm_events(id,farm_id,version,request_key,kind,observed_on,description,amount_paise)
            values (:id,:farm_id,:version,:request_key,:kind,:observed_on,:description,:amount_paise)
        """),params | {"version":version})
        return {"id":params["id"], "version":version}
