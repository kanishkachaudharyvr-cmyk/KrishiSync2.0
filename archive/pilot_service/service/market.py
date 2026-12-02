"""Import a single authorized historical daily series. Run with python -m service.market CSV."""
import csv
import sys
from datetime import date, timedelta
from decimal import Decimal
from math import ceil, sqrt
from statistics import mean

from sqlalchemy import text


def ingest(engine, filename):
    with open(filename, encoding="utf-8-sig", newline="") as stream, engine.begin() as conn:
        for row in csv.DictReader(stream):
            day = date.fromisoformat(row["day"])
            price = Decimal(row["source_price"])
            divisor = {"INR/kg":1,"INR/quintal":100}[row["source_unit"]]
            market, crop = (row[k].strip().casefold() for k in ("market","crop"))
            if not (market and crop and row["source"].strip() and price.is_finite() and price > 0 and day <= date.today()):
                raise ValueError("Invalid market observation")
            params = {**row,"market":market,"crop":crop,"day":str(day),"price_per_kg":str(price/divisor)}
            inserted = conn.execute(text("""
                insert into mandi_prices(market,crop,day,price_per_kg,source,source_unit,source_price)
                values (:market,:crop,:day,:price_per_kg,:source,:source_unit,:source_price)
                on conflict(market,crop,day) do nothing
            """),params)
            if not inserted.rowcount:
                saved = conn.execute(text("""select source,source_unit,source_price from mandi_prices
                    where market=:market and crop=:crop and day=:day"""),params).mappings().one()
                if saved["source"]!=row["source"] or saved["source_unit"]!=row["source_unit"] or Decimal(str(saved["source_price"]))!=price:
                    raise ValueError("Conflicting observation. Review source before replacing data.")


def estimate(series, horizon, today):
    """Weekly seasonal naive baseline, calibrated and scored on successive disjoint date blocks."""
    if horizon not in (7,14,30):
        raise ValueError("Unsupported horizon")
    if not series:
        return {"status":"missing_history"}
    end=max(series)
    recent=end
    while recent-timedelta(days=1) in series:
        recent -= timedelta(days=1)
    values=[float(series[recent+timedelta(days=i)]) for i in range((end-recent).days+1)]
    result={"as_of":end,"last_inr_per_kg":values[-1],"unit":"INR/kg","horizon_days":horizon}
    if end!=today or len(values)<(2*horizon+90):
        return result | {"status":"stale_or_insufficient_history"}
    # For each target day t, only information available at t-horizon enters its estimate.
    lag=7*ceil(horizon/7)
    split=len(values)-30
    calibration=[abs(values[i]-values[i-lag]) for i in range(lag,split-horizon+1)]
    radius=sorted(calibration)[min(len(calibration)-1,ceil(.9*(len(calibration)+1))-1)]
    errors=[abs(values[i]-values[i-lag]) for i in range(split,len(values))]
    point=values[len(values)-1+horizon-lag]
    return result | {"status":"experimental_baseline","model":"weekly-naive-v1","expected":point,
                     "low":max(0,point-radius),"high":point+radius,"mae":mean(errors),
                     "rmse":sqrt(mean(e*e for e in errors)),"wape":sum(errors)/sum(values[split:]),
                     "coverage":mean(e<=radius for e in errors),"evaluation_days":len(errors)}


if __name__ == "__main__":
    from service.main import database
    ingest(database(),sys.argv[1])
