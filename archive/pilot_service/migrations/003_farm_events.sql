begin;
create table farm_events (
    id uuid primary key,
    farm_id uuid not null references farms(id),
    version integer not null check (version > 0),
    request_key uuid not null,
    kind varchar(20) not null check (kind in ('crop.create_cycle','expense.record')),
    observed_on date not null,
    recorded_at timestamp with time zone not null default current_timestamp,
    provenance text not null default 'farmer-reported',
    description varchar(120) not null,
    amount_paise bigint check (amount_paise > 0),
    unique (farm_id,version),
    unique (farm_id,request_key),
    check ((kind='expense.record') = (amount_paise is not null))
);
commit;
