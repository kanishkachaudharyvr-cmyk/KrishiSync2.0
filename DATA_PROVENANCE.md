# Market and farm data provenance

The active workspace starts empty. Farm events are attributed to farmer reports and carry observation and recording dates. The legacy seed prices and marketplace fixtures are excluded from forecasting.

Use python -m service.market observations.csv with DATABASE_URL set. Required CSV columns are market,crop,day,source,source_unit,source_price. Use ISO dates and INR/kg or INR/quintal. Provide the authorized source or dataset identifier and ensure that market, crop, variety, grade and price statistic form a consistent daily series. Import is transactional. Conflicting duplicates fail the import. No automatic AGMARKNET, e-NAM or weather retrieval has been verified. The automated weekly-series fixture is synthetic and is never inserted into operational history.
## OGD integration

The official mandi catalog describes AGMARKNET wholesale minimum, maximum and modal prices. The OGD resource page lists the Government Open Data License - India. The command python -m service.ogd uses an operator-supplied DATA_GOV_IN_API_KEY. It filters Maharashtra onion records, handles Nasik and Nashik district spellings, retains variety and grade, stores original INR/quintal and normalized INR/kg, checks duplicate conflicts and timestamps retrieval. Arrival quantity is unavailable in the implemented mapping. Provider failures leave already committed pages available. Credentials and a historical Lasalgaon export were unavailable for verification.

[Government catalog](https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi) · [Resource and licence](https://data.gov.in/apis/9ef84268-d588-465a-a308-a864a43d0070)
