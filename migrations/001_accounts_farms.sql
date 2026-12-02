begin;
create table accounts (
    id uuid primary key,
    role text not null check (role in ('farmer','buyer','consumer','admin'))
);
create table farms (
    id uuid primary key,
    owner uuid not null references accounts(id),
    name varchar(120) not null check (length(trim(name)) > 0),
    district varchar(100) not null check (length(trim(district)) > 0)
);
create index farms_owner_idx on farms(owner);
commit;
