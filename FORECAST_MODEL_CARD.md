# KrishiPredict baseline model card

The implementation takes one daily modal-price series per normalized crop and market. The operator must select a consistent variety and grade upstream. Importing mixed grades could make the series meaningless. For a target 7, 14 or 30 days ahead, use the last observation with the target weekday available at the forecast origin. The price range uses the 90th percentile of prior absolute horizon-specific errors. Thirty subsequent daily origins evaluate coverage, MAE, RMSE and WAPE. Calibration targets end before the first evaluation origin. Overlapping errors and market regime changes limit interpretation of coverage.

The implementation requires a contiguous series through today with at least 90 plus twice the horizon days. This conservative gate can reject real mandi series with closures. Market-calendar support remains pending. A synthetic weekly fixture tests indexing and baseline behavior. No real-world accuracy, actionable selling recommendation or promoted model has been established.

Supply variety and grade to /api/market/estimate to select the normalized OGD observation series. Only synthetic fixtures have been evaluated. No real Lasalgaon held-out performance or candidate model promotion is established.
