begin;
create table mandi_prices (
    market varchar(100) not null,
    crop varchar(100) not null,
    day date not null,
    price_per_kg numeric(14,4) not null check (price_per_kg > 0),
    source varchar(500) not null,
    source_unit varchar(20) not null,
    source_price numeric(14,4) not null,
    primary key (market,crop,day)
);
commit;
