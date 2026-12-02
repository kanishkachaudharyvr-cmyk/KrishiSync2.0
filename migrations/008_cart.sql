begin;
create table cart_items (
 buyer uuid not null references accounts(id), batch uuid not null references batches(id),
 kg integer not null check(kg>0), price_paise integer not null check(price_paise>0),primary key(buyer,batch)
);
alter table allocations add column status text not null default 'allocated' check(status in ('allocated','dispatched','delivered'));
commit;
