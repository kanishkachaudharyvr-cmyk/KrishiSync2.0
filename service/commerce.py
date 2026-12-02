"""Small typed action registry. All mutations run in one transaction per request."""
from datetime import date
import json
from uuid import UUID, uuid4
from typing import Annotated

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import text

Positive = Annotated[int,Field(gt=0,le=10**9,strict=True)]
Name = Annotated[str,Field(min_length=1,max_length=120,pattern=r"\S")]


class Inputs(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Demand(Inputs):
    crop: Name
    kg: Positive
    deadline: date
    max_paise: Positive


class Requirement(Inputs):
    demand: UUID


class Quote(Requirement):
    cycle: UUID
    kg: Positive
    paise: Positive


class Batch(Inputs):
    batch: UUID


class Agreement(Inputs):
    agreement: UUID


class Harvest(Inputs):
    cycle: UUID
    harvested: date
    actual_kg: Positive
    saleable_kg: Positive
    observations: Name


class BatchQuantity(Inputs):
    batch: UUID
    kg: Positive


class Listing(BatchQuantity):
    price_paise: Positive


class Fulfil(BatchQuantity):
    agreement: UUID


def one(conn,sql,p):
    row=conn.execute(text(sql),p).mappings().first()
    if row is None:
        raise HTTPException(404,"Record unavailable")
    return dict(row)


def rows(conn,sql,p):
    return [dict(row) for row in conn.execute(text(sql),p).mappings()]


def changed(conn,sql,p):
    if conn.execute(text(sql),p).rowcount!=1:
        raise HTTPException(409,"State or available quantity changed")


def demand(conn,p):
    if date.fromisoformat(p["deadline"]) < date.today():
        raise HTTPException(422,"Delivery deadline has passed")
    conn.execute(text("insert into demands values (:id,:actor,:crop,:kg,:deadline,:max_paise)"),p)
    return {"demand":p["id"]}


def matches(conn,p):
    d=one(conn,"select * from demands where id=:demand and buyer=:actor",p)
    if date.fromisoformat(str(d["deadline"])) < date.today():
        return []
    options=rows(conn,"""
        select h.cycle_id,h.version,h.expected_kg,h.minimum_kg,h.maximum_kg,h.variety,h.quality,h.earliest,h.latest,f.district,
        coalesce((select sum(a.kg) from agreements a where a.cycle=h.cycle_id and a.state in ('accepted','fulfilled')),0) as committed
        from harvest_plans h join farm_events e on h.cycle_id=e.id join farms f on e.farm_id=f.id
        where lower(e.description)=lower(:crop) and h.earliest<=:deadline and h.latest>=:today
        and h.version=(select max(v.version) from harvest_plans v where v.cycle_id=h.cycle_id)
        and (h.visibility='buyers' or (h.visibility='selected' and h.buyer_id=:actor))
    """,p | {"crop":d["crop"],"deadline":str(d["deadline"]),"today":str(date.today())})
    for opt in options:
        free=max(0,opt["expected_kg"]-opt["committed"])
        opt["score"]=round(100*min(1,free/d["kg"]))
        opt["reason"]=f"Crop and date window compatible. Expected uncommitted {free} kg against {d['kg']} kg required."
    return sorted((o for o in options if o["score"]),key=lambda o:(-o["score"],str(o["cycle_id"])))


def quote(conn,p):
    options=matches(conn,p)
    if not any(str(o["cycle_id"])==p["cycle"] for o in options):
        raise HTTPException(409,"Forecast unavailable for this requirement")
    d=one(conn,"select * from demands where id=:demand and buyer=:actor",p)
    if p["kg"]>d["kg"] or p["paise"]>d["max_paise"]:
        raise HTTPException(422,"Quote exceeds requirement")
    conn.execute(text("""
      insert into agreements(id,demand,cycle,seller,buyer,kg,paise,state)
      select :id,:demand,:cycle,f.owner,:actor,:kg,:paise,'requested'
      from farm_events e join farms f on f.id=e.farm_id where e.id=:cycle
    """),p)
    return {"agreement":p["id"],"state":"requested"}


def offer(conn,p):
    changed(conn,"update agreements set state='offered' where id=:agreement and seller=:actor and state='requested'",p)
    return {"state":"offered"}


def accept(conn,p):
    a=one(conn,"select * from agreements where id=:agreement and buyer=:actor",p)
    cycle=str(a["cycle"])
    conn.execute(text("""update farms set name=name where id=(select farm_id from farm_events where id=:cycle)"""),{"cycle":cycle})
    conn.execute(text("update farm_events set version=version where id=:cycle"),{"cycle":cycle})
    opts=matches(conn,p | {"demand":str(a["demand"])})
    if not any(str(o["cycle_id"])==cycle and o["expected_kg"]-o["committed"]>=a["kg"] for o in opts):
        raise HTTPException(409,"Forecast no longer covers commitment")
    committed=conn.scalar(text("select coalesce(sum(kg),0) from agreements where demand=:d and state in ('accepted','fulfilled')"),{"d":a["demand"]})
    requested=conn.scalar(text("select kg from demands where id=:d"),{"d":a["demand"]})
    if committed+a["kg"]>requested:
        raise HTTPException(409,"Requirement already covered")
    changed(conn,"update agreements set state='accepted' where id=:agreement and buyer=:actor and state='offered'",p)
    return {"state":"accepted"}


def cancel(conn,p):
    changed(conn,"""update agreements set state='cancelled' where id=:agreement and
        (buyer=:actor or seller=:actor) and delivered=0 and state in ('requested','offered','accepted')""",p)
    return {"state":"cancelled"}


def harvest(conn,p):
    if p["saleable_kg"]>p["actual_kg"] or date.fromisoformat(p["harvested"])>date.today():
        raise HTTPException(422,"Invalid harvest date or quantity")
    changed(conn,"""
        insert into batches(id,cycle,seller,harvested,actual_kg,saleable_kg,remaining,observations)
        select :id,:cycle,:actor,:harvested,:actual_kg,:saleable_kg,:saleable_kg,:observations
        from farm_events e join farms f on f.id=e.farm_id where e.id=:cycle and e.kind='crop.create_cycle'
        and f.owner=:actor and e.observed_on<=:harvested
    """,p)
    return {"batch":p["id"],"quality_status":"farmer-reported, uninspected"}


def fulfil(conn,p):
    a=one(conn,"select * from agreements where id=:agreement and seller=:actor",p)
    changed(conn,"""update batches set remaining=remaining-:kg where id=:batch and seller=:actor
        and cycle=:cycle and remaining-listed>=:kg""",p | {"cycle":str(a["cycle"])})
    changed(conn,"""update agreements set delivered=delivered+:kg,
        state=case when delivered+:kg=kg then 'fulfilled' else 'accepted' end
        where id=:agreement and state='accepted' and delivered+:kg<=kg""",p)
    conn.execute(text("insert into allocations(id,batch,buyer,agreement,kg,price_paise) values (:id,:batch,:buyer,:agreement,:kg,:paise)"),
                 p | {"buyer":str(a["buyer"]),"paise":a["paise"]})
    return {"allocation":p["id"]}


def publish(conn,p):
    batch=one(conn,"select cycle from batches where id=:batch and seller=:actor",p)
    cycle={"cycle":str(batch["cycle"])}
    conn.execute(text("update farm_events set version=version where id=:cycle"),cycle)
    due=conn.scalar(text("select coalesce(sum(kg-delivered),0) from agreements where cycle=:cycle and state='accepted'"),cycle)
    free=conn.scalar(text("select sum(remaining-listed) from batches where cycle=:cycle"),cycle)
    changed(conn,"""update batches set listed=:kg,price_paise=:price_paise where id=:batch and seller=:actor
        and remaining>=:kg and :free+listed-:kg>=:due""",p | {"free":free,"due":due})
    return {"listed_kg":p["kg"]}


def shop(conn,p):
    return rows(conn,"""select b.id as batch,e.description as crop,b.listed as available_kg,b.price_paise,f.district
        from batches b join farm_events e on b.cycle=e.id join farms f on f.id=e.farm_id where b.listed>0 order by e.description,b.id""",p)


def checkout(conn,p):
    changed(conn,"""update batches set remaining=remaining-:kg,listed=listed-:kg
        where id=:batch and listed>=:kg and price_paise=:price_paise""",p)
    conn.execute(text("""insert into allocations(id,batch,buyer,kg,price_paise)
        values (:id,:batch,:actor,:kg,:price_paise)"""),p)
    return {"sandbox_order":p["id"],"total_paise":p["kg"]*p["price_paise"],"payment":"sandbox only"}


def orders(conn,p):
    return rows(conn,"select id,batch,agreement,kg,price_paise,status,created_at from allocations where buyer=:actor order by created_at desc",p)


def agreements(conn,p):
    return rows(conn,"select id,demand,cycle,kg,paise,state,delivered from agreements where buyer=:actor or seller=:actor order by id",p)


def cart_items(conn,p):
    return rows(conn,"select batch,kg,price_paise from cart_items where buyer=:actor order by batch",p)


def set_cart_item(conn,p):
    changed(conn,"""
        insert into cart_items(buyer,batch,kg,price_paise)
        select :actor,id,:kg,price_paise from batches where id=:batch and listed>=:kg and price_paise=:price_paise
        on conflict(buyer,batch) do update set kg=excluded.kg,price_paise=excluded.price_paise
    """,p)
    return {"batch":p["batch"],"cart_kg":p["kg"]}


def remove_item(conn,p):
    changed(conn,"delete from cart_items where buyer=:actor and batch=:batch",p)
    return {"removed":p["batch"]}


class CartReview(Inputs):
    items: list[Listing] = Field(min_length=1,max_length=100)


def checkout_cart(conn,p):
    reviewed=sorted(p["items"],key=lambda item:item["batch"])
    saved=[dict(item,batch=str(item["batch"])) for item in cart_items(conn,p)]
    if saved!=reviewed:
        raise HTTPException(409,"Cart changed. Review quantities and prices again.")
    orders=[checkout(conn,item | {"actor":p["actor"],"id":str(uuid4())}) for item in saved]
    conn.execute(text("delete from cart_items where buyer=:actor"),p)
    return {"orders":orders,"total_paise":sum(o["total_paise"] for o in orders),"payment":"sandbox only"}


class Allocation(Inputs):
    allocation: UUID


def dispatch(conn,p):
    changed(conn,"""update allocations set status='dispatched' where id=:allocation and status='allocated'
        and batch in (select id from batches where seller=:actor)""",p)
    return {"status":"dispatched"}


def receive(conn,p):
    changed(conn,"update allocations set status='delivered' where id=:allocation and buyer=:actor and status='dispatched'",p)
    return {"status":"delivered"}


def trace_links(conn,p):
    one(conn,"select 1 from allocations where batch=:batch and buyer=:actor",p)
    path="/api/trace/"+p["batch"]
    return {"trace_page":path+"/page","qr":path+"/qr"}


def audit(conn,p):
    return rows(conn,"select action,actor,created_at,result from commerce_events order by created_at desc limit 100",p)


ACTIONS={
    "view cart":("consumer",Inputs,cart_items),
    "set cart item":("consumer",Listing,set_cart_item),
    "remove cart item":("consumer",Batch,remove_item),
    "checkout cart":("consumer",CartReview,checkout_cart),
    "dispatch allocation":("farmer",Allocation,dispatch),
    "confirm delivery":("buyer consumer",Allocation,receive),
    "trace purchase":("buyer consumer",Batch,trace_links),
    "review audit":("admin",Inputs,audit),
    "create requirement":("buyer",Demand,demand),
    "find suppliers":("buyer",Requirement,matches),
    "request quotation":("buyer",Quote,quote),
    "offer agreement":("farmer",Agreement,offer),
    "accept agreement":("buyer",Agreement,accept),
    "cancel agreement":("farmer buyer",Agreement,cancel),
    "list agreements":("farmer buyer",Inputs,agreements),
    "record harvest":("farmer",Harvest,harvest),
    "fulfil agreement":("farmer",Fulfil,fulfil),
    "publish batch":("farmer",Listing,publish),
    "browse produce":("consumer",Inputs,shop),
    "confirm checkout":("consumer",Listing,checkout),
    "list orders":("consumer buyer",Inputs,orders),
}
READ_ONLY={"view cart","trace purchase","review audit","find suppliers","browse produce","list orders","list agreements"}


def execute(conn,actor,action,inputs,key,confirmed):
    role=conn.scalar(text("select role from accounts where id=:actor"),{"actor":actor})
    if action not in ACTIONS or role not in ACTIONS[action][0].split():
        raise HTTPException(403,"Action unavailable")
    _,schema,handler=ACTIONS[action]
    try:
        values=schema.model_validate(inputs).model_dump(mode="json")
    except ValidationError as exc:
        raise HTTPException(422,str(exc)) from None
    if action in READ_ONLY:
        return handler(conn,values | {"actor":actor})
    if not confirmed:
        raise HTTPException(422,"Review and confirm action")
    conn.execute(text("update accounts set role=role where id=:actor"),{"actor":actor})
    params={"actor":actor,"key":str(key),"action":action,"payload":json.dumps(values,sort_keys=True)}
    prior=conn.execute(text("select * from commerce_events where actor=:actor and request_key=:key"),params).mappings().first()
    if prior:
        if prior["action"]!=action or prior["payload"]!=params["payload"]:
            raise HTTPException(409,"Request key conflict")
        return json.loads(prior["result"])
    result=handler(conn,values | {"actor":actor,"id":str(uuid4())})
    conn.execute(text("""insert into commerce_events(actor,request_key,action,payload,result)
        values (:actor,:key,:action,:payload,:result)"""),params | {"result":json.dumps(result)})
    return result
