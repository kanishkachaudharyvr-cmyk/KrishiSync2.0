from datetime import date, timedelta
from service.market import estimate


def test_weekly_baseline():
    today = date(2026,1,1)
    series = {today-timedelta(days=i):20+i%7 for i in range(200)}
    for h in (7,14,30):
        result = estimate(series,h,today)
        assert result["expected"] == 20+(-h)%7
        assert result["coverage"] == 1 and result["mae"] == 0
    assert estimate({},7,today)["status"]=="missing_history"
    assert estimate(series,7,today+timedelta(days=1))["status"]=="stale_or_insufficient_history"

def test_ogd_normalization():
    from service.ogd import observation
    from decimal import Decimal
    import pytest
    row={"state":"Maharashtra","district":"Nasik","commodity":"Onion","market":"Lasalgaon","variety":"Red",
         "grade":"FAQ","arrival_date":"01/01/2025","min_price":"1000","max_price":"1500","modal_price":"1250"}
    record=observation(row,"2025-01-02T00:00:00Z")
    assert record["market"]=="lasalgaon" and Decimal(record["kg"])==Decimal("12.5")
    with pytest.raises(ValueError):
        observation(row | {"modal_price":"500"},"2025-01-02T00:00:00Z")
