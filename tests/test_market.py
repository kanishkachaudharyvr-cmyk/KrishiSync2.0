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
