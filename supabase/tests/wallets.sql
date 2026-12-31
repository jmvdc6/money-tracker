begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000011'), ('10000000-0000-4000-8000-000000000012');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000011';
do $$
declare
  op uuid := gen_random_uuid();
  payload jsonb := '{"action":"create","kind":"cash","name":"Purse","available":true,"amount":"10000","date":"2000-01-01"}';
  wallet uuid;
  card uuid;
  custom uuid;
  result jsonb;
begin
  wallet := api.wallet_command(op,payload);
  if api.wallet_command(op,payload)<>wallet or jsonb_array_length(api.wallet_list())<>1
    then raise exception 'Replay failed'; end if;
  begin
    perform api.wallet_command(op,payload || '{"amount":"100"}');
    raise exception 'Changed replay accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform api.wallet_command(gen_random_uuid(),payload);
    raise exception 'Duplicate accepted';
  exception when unique_violation then null; end;
  card := api.wallet_command(gen_random_uuid(),payload ||
    '{"name":"Card","kind":"credit_card","available":false,"amount":"-30000"}');
  if api.wallet_history(card)->0->>'balance'<>'-30000' then raise exception 'Debt sign'; end if;
  begin
    perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','edit','id',card,'version',1,'available',true,'name','Card'));
    raise exception 'Liquid debt';
  exception when invalid_parameter_value then null; end;
  custom := api.wallet_command(gen_random_uuid(),payload ||
    '{"name":"Petty cash","group":"Office","kind":"custom","customType":"Float","class":"asset","amount":"0"}');
  if api.wallet_history(custom)->0->>'balance'<>'0' then raise exception 'Zero opening missing'; end if;
  begin
    perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','archive','id',wallet,'version',1));
    raise exception 'Archived cash with funds';
  exception when sqlstate 'PT409' then null; end;
  perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','correct','id',wallet,'version',1,'amount','12000','date','2000-01-03'));
  perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','correct','id',wallet,'version',2,'amount','8000','date','2000-01-02'));
  result := api.wallet_history(wallet);
  if result->0->>'balance'<>'10000' or result->1->>'balance'<>'8000' or result->2->>'balance'<>'10000'
    then raise exception 'Incorrect backdated balance'; end if;
  begin
    perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','correct','id',wallet,'version',2,'amount','0','date','2000-01-04'));
    raise exception 'Stale correction';
  exception when serialization_failure then null; end;
  perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','correct','id',wallet,'version',3,'amount','0','date','2000-01-04'));
  perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','archive','id',wallet,'version',4));
  if not exists(select from jsonb_array_elements(api.wallet_list()) w where w->>'id'=wallet::text and (w->>'archived')::boolean)
    then raise exception 'Archive failed'; end if;
  perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','restore','id',wallet,'version',5));
  if jsonb_array_length(api.wallet_history(wallet))<>4 then raise exception 'History changed'; end if;
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000012',true);
  if api.wallet_list()<>'[]' then raise exception 'Leaked wallet'; end if;
  begin
    perform api.wallet_history(wallet);
    raise exception 'Read foreign wallet';
  exception when no_data_found then null; end;
  begin
    perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','archive','id',wallet,'version',6));
    raise exception 'Archived foreign wallet';
  exception when no_data_found then null; end;
end;
$$;
reset role;
do $$
begin
  if exists(select from ledger.postings p join ledger.accounts a on a.id=p.account_id and a.user_id=p.user_id
    where a.user_id='10000000-0000-4000-8000-000000000011' and a.class in ('income','expense'))
    then raise exception 'Opening misclassified'; end if;
  if (select count(*) from ledger.postings where user_id='10000000-0000-4000-8000-000000000011')<>10
    then raise exception 'Incorrect number of journal lines'; end if;
  if has_function_privilege('anon','api.wallet_command(uuid,jsonb)','execute') or
     has_table_privilege('authenticated','ledger.wallets','select,insert,update,delete')
    then raise exception 'Unexpected grant'; end if;
end;
$$;
insert into ledger.wallet_schedule_links select user_id,id,gen_random_uuid() from ledger.wallets
  where user_id='10000000-0000-4000-8000-000000000011' and name='Petty cash';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000011';
do $$
declare wallet jsonb;
begin
  select value into strict wallet from jsonb_array_elements(api.wallet_list()) where value->>'name'='Petty cash';
  perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','archive','id',wallet->>'id','version',1));
  raise exception 'Archived active schedule';
exception when sqlstate 'PT409' then null;
end;
$$;
rollback;
