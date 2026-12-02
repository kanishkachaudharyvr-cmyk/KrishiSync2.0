begin;
create table harvest_plans (
    cycle_id uuid not null references farm_events(id),
    version integer not null check(version > 0),
    request_key uuid not null,
    variety varchar(120) not null,
    earliest date not null,
    latest date not null check(latest >= earliest),
    minimum_kg integer not null check(minimum_kg >= 0),
    expected_kg integer not null check(expected_kg >= minimum_kg),
    maximum_kg integer not null check(maximum_kg >= expected_kg),
    quality varchar(240) not null,
    assumptions varchar(500) not null,
    visibility text not null check(visibility in ('private','buyers','selected','withdrawn')),
    buyer_id uuid references accounts(id),
    updated_at timestamp with time zone not null default current_timestamp,
    primary key(cycle_id,version),
    unique(cycle_id,request_key),
    check((visibility='selected') = (buyer_id is not null))
);
create table expense_shares (
    expense_id uuid not null references farm_events(id),
    cycle_id uuid not null references farm_events(id),
    paise bigint not null check(paise>0),
    primary key(expense_id,cycle_id)
);
commit;
