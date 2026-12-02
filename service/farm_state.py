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
    allocations: dict[UUID, Annotated[int, Field(gt=0, strict=True)]] = Field(default_factory=dict, max_length=100)
    amount_paise: Annotated[int, Field(gt=0, le=10**12, strict=True)] | None = None


def record(engine, owner, event):
    if (event.kind == "expense.record") != (event.amount_paise is not None):
        raise HTTPException(422, "Expense requires a positive amount in paise")
    if event.observed_on > date.today():
        raise HTTPException(422, "Observation date must be today or earlier")
    if event.allocations and sum(event.allocations.values()) != event.amount_paise:
        raise HTTPException(422, "Allocated shares must equal the full expense in paise")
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
            shares = conn.execute(text("select cycle_id,paise from expense_shares where expense_id=:id"),
                                  {"id":str(existing["id"])}).all()
            if {UUID(str(c)):v for c,v in shares} != event.allocations:
                raise HTTPException(409,"Expense allocation changed on replay")
            return {"id":existing["id"], "version":existing["version"]}
        version = conn.scalar(text("select coalesce(max(version),0)+1 from farm_events where farm_id=:farm_id"),params)
        conn.execute(text("""
            insert into farm_events(id,farm_id,version,request_key,kind,observed_on,description,amount_paise)
            values (:id,:farm_id,:version,:request_key,:kind,:observed_on,:description,:amount_paise)
        """),params | {"version":version})
        for cycle, amount in event.allocations.items():
            inserted = conn.execute(text("""
                insert into expense_shares(expense_id,cycle_id,paise)
                select :id,id,:amount from farm_events where id=:cycle and farm_id=:farm_id
                and kind='crop.create_cycle'
            """),params | {"cycle":str(cycle),"amount":amount})
            if inserted.rowcount != 1:
                raise HTTPException(422,"Allocation cycle unavailable")
        return {"id":params["id"], "version":version}
