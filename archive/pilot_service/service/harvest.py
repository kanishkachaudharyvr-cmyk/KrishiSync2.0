"""Crop-cycle commitments are separate from measured harvests."""
from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import text

Quantity = Annotated[int, Field(ge=0, le=10**9, strict=True)]
Label = Annotated[str, Field(min_length=1, max_length=120, pattern=r"\S")]


class Forecast(BaseModel):
    request_key: UUID
    base_version: int = Field(ge=0)
    variety: Label
    earliest: date
    latest: date
    minimum_kg: Quantity
    expected_kg: Quantity
    maximum_kg: Quantity
    quality: str = Field(min_length=1, max_length=240)
    assumptions: str = Field(min_length=1, max_length=500)
    visibility: Literal["private","buyers","selected","withdrawn"]
    buyer_id: UUID | None = None

    @model_validator(mode="after")
    def valid_ranges(self):
        if self.latest < self.earliest or not self.minimum_kg <= self.expected_kg <= self.maximum_kg:
            raise ValueError("Dates and quantities must be ordered")
        if (self.visibility == "selected") != (self.buyer_id is not None):
            raise ValueError("Select one buyer for restricted publication")
        return self


def save_forecast(conn, owner, cycle, body):
    params = body.model_dump(mode="json") | {"owner":owner,"cycle":str(cycle)}
    lock = conn.execute(text("""
        update farms set name=name where owner=:owner and id=(
            select farm_id from farm_events where id=:cycle and kind='crop.create_cycle')
    """),params)
    if lock.rowcount != 1:
        raise HTTPException(404,"Crop cycle unavailable")
    prior = conn.execute(text("select * from harvest_plans where cycle_id=:cycle and request_key=:request_key"),params).mappings().first()
    if prior:
        fields = body.model_dump(mode="json",exclude={"request_key","base_version"})
        if prior["version"] != body.base_version+1 or any(str(prior[k]) != str(v) for k,v in fields.items()):
            raise HTTPException(409,"Request key conflict")
        return {"version":prior["version"]}
    version = conn.scalar(text("select coalesce(max(version),0) from harvest_plans where cycle_id=:cycle"),params)
    if body.base_version != version:
        raise HTTPException(409,"Forecast changed. Review the current version.")
    if body.buyer_id and not conn.scalar(text("select 1 from accounts where id=:buyer_id and role='buyer'"),params):
        raise HTTPException(422,"Buyer unavailable")
    conn.execute(text("""
        insert into harvest_plans(cycle_id,version,request_key,variety,earliest,latest,minimum_kg,expected_kg,
            maximum_kg,quality,assumptions,visibility,buyer_id)
        values (:cycle,:version,:request_key,:variety,:earliest,:latest,:minimum_kg,:expected_kg,
            :maximum_kg,:quality,:assumptions,:visibility,:buyer_id)
    """),params | {"version":version+1})
    return {"version":version+1}


def forecasts(conn,user,role):
    rows = conn.execute(text("""
        select p.cycle_id,p.version,p.variety,p.earliest,p.latest,p.minimum_kg,p.expected_kg,p.maximum_kg,
               p.quality,p.assumptions,p.updated_at,p.visibility,e.description as crop,f.district,
               'farmer-reported' as provenance,'kg' as unit,
               case when f.owner=:user_id then f.id end as farm_id
        from harvest_plans p join farm_events e on e.id=p.cycle_id join farms f on f.id=e.farm_id
        where p.version=(select max(v.version) from harvest_plans v where v.cycle_id=p.cycle_id)
        and ((:role='farmer' and f.owner=:user_id) or (:role='buyer' and
             (p.visibility='buyers' or (p.visibility='selected' and p.buyer_id=:user_id))))
        order by p.earliest,p.cycle_id
    """),{"role":role,"user_id":user})
    return [dict(row) for row in rows.mappings()]
