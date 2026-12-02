begin;
create table demands (
 id uuid primary key, buyer uuid not null references accounts(id), crop varchar(120) not null,
 kg integer not null check(kg>0), deadline date not null, max_paise integer not null check(max_paise>0)
);
create table agreements (
 id uuid primary key, demand uuid not null references demands(id), cycle uuid not null references farm_events(id),
 seller uuid not null references accounts(id), buyer uuid not null references accounts(id),
 kg integer not null check(kg>0), paise integer not null check(paise>0),
 state text not null check(state in ('requested','offered','accepted','cancelled','fulfilled')),
 delivered integer not null default 0 check(delivered between 0 and kg)
);
create index agreements_cycle on agreements(cycle,state);
create table batches (
 id uuid primary key, cycle uuid not null references farm_events(id), seller uuid not null references accounts(id),
 harvested date not null, actual_kg integer not null, saleable_kg integer not null check(saleable_kg between 1 and actual_kg),
 remaining integer not null check(remaining between 0 and saleable_kg), listed integer not null default 0 check(listed between 0 and remaining),
 price_paise integer not null default 0, observations text not null
);
create table allocations (
 id uuid primary key, batch uuid not null references batches(id), buyer uuid not null references accounts(id),
 agreement uuid references agreements(id), kg integer not null check(kg>0), price_paise integer not null check(price_paise>0),
 created_at timestamp with time zone not null default current_timestamp
);
create table commerce_events (
 actor uuid not null references accounts(id), request_key uuid not null, action text not null, payload text not null,
 result text not null, created_at timestamp with time zone not null default current_timestamp, primary key(actor,request_key)
);
commit;
