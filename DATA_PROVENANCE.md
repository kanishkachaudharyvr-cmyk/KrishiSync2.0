# Market and farm data provenance

The active workspace starts empty. Farm events are attributed to farmer reports and carry observation and recording dates. The legacy seed prices and marketplace fixtures are excluded from forecasting.

Use python -m service.market observations.csv with DATABASE_URL set. Required CSV columns are market,crop,day,source,source_unit,source_price. Use ISO dates and INR/kg or INR/quintal. Provide the authorized source or dataset identifier and ensure that market, crop, variety, grade and price statistic form a consistent daily series. Import is transactional. Conflicting duplicates fail the import. No automatic AGMARKNET, e-NAM or weather retrieval has been verified. The automated weekly-series fixture is synthetic and is never inserted into operational history.
