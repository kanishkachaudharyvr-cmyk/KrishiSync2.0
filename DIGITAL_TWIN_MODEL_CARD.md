# Farm-state and scenario model

A crop or expense entry creates a versioned, dated, farmer-reported event owned by the farm. A transactional row update serializes version assignment. Retry keys are scoped to the farm. Expense values use integer paise. The timeline is queryable under the authenticated owner.

The read-only scenario takes user-provided low and high saleable kilograms. It multiplies the forecast range endpoints by the corresponding quantity endpoints and subtracts the sum of all recorded farm expenses. Results are scenario margins. They exclude unrecorded transport, storage, fees and other costs. All-time farm expenses can span multiple crop cycles. There is no calibrated yield, irrigation or disease model. The implementation does not assimilate sensors or estimate joint probabilities. Named scenario storage, crop-specific cost attribution and multiple scenario comparison remain pending.

Passing cycle_id restricts margin calculations to explicit allocations to that cycle. Unallocated expenses stay at farm scope. Harvest forecast ranges are farmer-reported versioned plans. Actual batches are separate measurements recorded by the farmer. Weather assimilation, calibrated yield, soil synchronization and geospatial boundaries remain pending.
