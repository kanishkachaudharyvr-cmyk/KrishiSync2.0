"""Manual OGD current-market ingestion. Requires an authorized data.gov.in API key."""
import json
import os
from datetime import date, datetime, timezone
from decimal import Decimal
from urllib.parse import urlencode
from urllib.request import urlopen
from urllib.error import URLError

from sqlalchemy import text

RESOURCE="https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"


def observation(row, retrieved):
    if row["district"].strip().casefold() not in {"nasik","nashik"} or row["commodity"].strip().casefold()!="onion":
        raise ValueError("Unexpected crop or district")
    if row["state"].strip().casefold()!="maharashtra":
        raise ValueError("Unexpected state")
    low,modal,high=(Decimal(str(row[k])) for k in ("min_price","modal_price","max_price"))
    if not all(v.is_finite() for v in (low,modal,high)) or not 0<low<=modal<=high:
        raise ValueError("Inconsistent price range")
    day=datetime.strptime(row["arrival_date"],"%d/%m/%Y").date()
    if day>date.today():
        raise ValueError("Future observation")
    market,variety,grade=(str(row.get(k) or "").strip().casefold() for k in ("market","variety","grade"))
    if not market or not variety:
        raise ValueError("Missing series identifier")
    return dict(market=market,crop="onion",variety=variety,grade=grade,day=str(day),low=str(low),
                modal=str(modal),high=str(high),kg=str(modal/100),source=RESOURCE,retrieved=retrieved)


def sync(engine,key):
    total=0
    for district in ("Nashik","Nasik"):
        for offset in range(0,5000,100):
            query=urlencode({"api-key":key,"format":"json","filters[state]":"Maharashtra","filters[district]":district,
                             "filters[commodity]":"Onion","limit":100,"offset":offset})
            try:
                with urlopen(RESOURCE+"?"+query,timeout=15) as response:
                    payload=json.loads(response.read(2_000_000))
            except URLError:
                raise RuntimeError("OGD service unavailable or access denied") from None
            records=payload.get("records")
            if not isinstance(records,list):
                raise ValueError("Provider response missing records")
            with engine.begin() as conn:
                for row in records:
                    params=observation(row,datetime.now(timezone.utc).isoformat())
                    result=conn.execute(text("""
                        insert into mandi_observations values (:market,:crop,:variety,:grade,:day,:low,:modal,:high,:kg,:source,:retrieved)
                        on conflict(market,crop,variety,grade,day) do nothing
                    """),params)
                    if not result.rowcount:
                        old=conn.execute(text("""select min_inr_quintal,modal_inr_quintal,max_inr_quintal
                            from mandi_observations where market=:market and crop=:crop and variety=:variety and grade=:grade and day=:day"""),params).one()
                        if [Decimal(str(v)) for v in old]!=[Decimal(params[k]) for k in ("low","modal","high")]:
                            raise ValueError("Conflicting prices for the same series and date")
                    total+=result.rowcount
            if len(records)<100:
                break
        else:
            raise ValueError("Pagination limit reached")
    return total


if __name__=="__main__":
    from service.main import database
    print("New observations:",sync(database(),os.environ["DATA_GOV_IN_API_KEY"]))
