begin;
create table mandi_observations (
 market text not null, crop text not null, variety text not null, grade text not null, day date not null,
 min_inr_quintal numeric(14,4) not null check(min_inr_quintal>0),
 modal_inr_quintal numeric(14,4) not null check(modal_inr_quintal>=min_inr_quintal),
 max_inr_quintal numeric(14,4) not null check(max_inr_quintal>=modal_inr_quintal),
 modal_inr_kg numeric(16,6) not null, source text not null, retrieved_at timestamp with time zone not null,
 primary key(market,crop,variety,grade,day)
);
commit;
