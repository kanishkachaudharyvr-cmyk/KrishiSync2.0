begin;
alter table farms add column request_key uuid;
create unique index farms_owner_request on farms(owner,request_key);
commit;
