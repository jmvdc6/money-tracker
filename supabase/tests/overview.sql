begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000061'),('10000000-0000-4000-8000-000000000062');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000061';
do $$
declare
  bank uuid;
  savings uuid;
  card uuid;
  deposit uuid;
  salary uuid;
  food uuid;
  travel uuid;
  expense uuid;
  payload jsonb;
  request jsonb := '{"action":"create","date":"2025-01-10","note":"MVP fixture"}';
  wallet jsonb := '{"action":"create","kind":"bank","name":"Bank fixture","available":true,"amount":"100000","date":"2024-12-31"}';
  snapshot jsonb;
  previous jsonb;
  report jsonb;
  item jsonb;
  cash jsonb;
  export jsonb;
  expected numeric;
begin
  bank := api.wallet_command(gen_random_uuid(),wallet);
  savings := api.wallet_command(gen_random_uuid(),wallet||'{"kind":"savings","name":"Spare fixture","amount":"0"}');
  select (x->>'id')::uuid into strict salary from jsonb_array_elements(api.label_list()) x where x->>'name'='Salary';
  select (x->>'id')::uuid into strict food from jsonb_array_elements(api.label_list()) x where x->>'name'='Food & drinks';
  select (x->>'id')::uuid into strict travel from jsonb_array_elements(api.label_list()) x where x->>'name'='Transport';
  perform api.activity_command(gen_random_uuid(),request||jsonb_build_object('kind','income','amount','50000','walletId',bank,
    'parts',jsonb_build_array(jsonb_build_object('labelId',salary,'amount','50000'))));
  payload := request||jsonb_build_object('kind','expense','walletId',bank,'amount','12000',
    'parts',jsonb_build_array(jsonb_build_object('labelId',food,'amount','9000'),jsonb_build_object('labelId',travel,'amount','3000')));
  expense := api.activity_command(gen_random_uuid(),payload);
  perform api.activity_command(gen_random_uuid(),request||jsonb_build_object('kind','transfer','amount','20000',
    'walletId',bank,'destinationId',savings));
  snapshot := api.overview('2025-01-01');
  if snapshot->>'available' <> '138000' or snapshot->>'assets' <> '138000'
    or snapshot->>'netWorth' <> '138000' or snapshot->>'liabilities' <> '0'
    or snapshot->>'income' <> '50000' or snapshot->>'expenses' <> '12000'
    or snapshot->'cash'->>'movement' <> '38000' or snapshot->'cash'->>'opening' <> '100000'
    or snapshot->'cash'->>'closing' <> '138000' then
    raise exception 'Ledger-derived overview does not reconcile';
  end if;
  if (select x->>'balance' from jsonb_array_elements(api.wallet_list()) x where x->>'id'=bank::text)<>'118000'
    or (select x->>'balance' from jsonb_array_elements(api.wallet_list()) x where x->>'id'=savings::text)<>'20000' then
    raise exception 'Transfer changed the total or left an incorrect leg';
  end if;
  previous := api.overview('2024-12-01');
  if previous->>'available'<>snapshot->>'available' or previous->>'income'<>'0'
    or previous->'cash'->>'adjustments'<>'100000' then
    raise exception 'Month selection changed today balances or mixed in opening equity';
  end if;

  perform api.activity_command(gen_random_uuid(),payload||jsonb_build_object('action','edit','id',expense,'version',1,
    'date','2025-01-09','amount','11000',
    'parts',jsonb_build_array(jsonb_build_object('labelId',food,'amount','9000'),jsonb_build_object('labelId',travel,'amount','2000'))));
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','edit','id',travel,'version',1,'name','Commuting','position',30));
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','archive','id',travel,'version',2));
  report := api.overview('2025-01-01');
  if report->>'available'<>'139000' or report->>'expenses'<>'11000' or report->'cash'->>'movement'<>'39000'
    or (select sum((d->>'income')::numeric) from jsonb_array_elements(report->'days') d)<>50000
    or (select sum((d->>'expenses')::numeric) from jsonb_array_elements(report->'days') d)<>11000
    or (select sum((d->>'movement')::numeric) from jsonb_array_elements(report->'days') d)<>39000
    or (select sum((c->>'amount')::numeric) from jsonb_array_elements(report->'categories') c)<>11000
    or jsonb_array_length(report->'days')<>31 then
    raise exception 'Edited totals or chart buckets failed reconciliation';
  end if;
  item := api.overview_detail('2025-01-01','category',travel,'Transport',0);
  if item->>'total'<>'2000' or item->>'count'<>'3' or not exists(
    select from jsonb_array_elements(item->'rows') r where (r->>'reversal')::boolean and r->>'amount'='-3000'
  ) then raise exception 'Historical category drill lost an adjustment or snapshot'; end if;
  item := api.overview_detail('2025-01-01','available');
  if item->>'total'<>'139000' or item->>'count'<>'2' then raise exception 'Wallet drill failed'; end if;

  card := api.wallet_command(gen_random_uuid(),wallet||'{"kind":"credit_card","name":"Card fixture","available":false,"amount":"-5000"}');
  deposit := api.wallet_command(gen_random_uuid(),wallet||'{"kind":"time_deposit","name":"Deposit fixture","available":false,"amount":"0"}');
  perform api.activity_command(gen_random_uuid(),request||jsonb_build_object('kind','card_payment','amount','2000',
    'walletId',bank,'destinationId',card));
  perform api.activity_command(gen_random_uuid(),request||jsonb_build_object('kind','transfer','amount','6000','fee','200',
    'feeCategory',food,'walletId',bank,'destinationId',deposit));
  perform api.activity_command(gen_random_uuid(),request||jsonb_build_object('kind','reimbursement','amount','1000',
    'date','2025-02-01','walletId',bank,'originId',expense,'originLine',3));
  report := api.overview('2025-01-01');
  cash := report->'cash';
  if report->>'liabilities'<>'3000' or report->>'netWorth'<>'134800' or report->>'assets'<>'137800'
    or report->>'available'<>'131800' or report->>'expenses'<>'11200'
    or cash->>'operating'<>'38800' or cash->>'credit'<>'-2000'
    or cash->>'investing'<>'-6000' or cash->>'movement'<>'30800' then
    raise exception 'Cash components, current debt or assets do not reconcile';
  end if;
  if (cash->>'opening')::numeric+(cash->>'movement')::numeric+(cash->>'adjustments')::numeric
    <>(cash->>'closing')::numeric then raise exception 'Cash bridge failed'; end if;
  if api.overview('2025-02-01')->>'expenses'<>'-1000' then raise exception 'Credit should reduce later-month expenses'; end if;
  foreach item in array array[api.overview_detail('2025-01-01','cash'),api.overview_detail('2025-01-01','income')]
  loop
    select sum((r->>'amount')::numeric) into expected from jsonb_array_elements(item->'rows') r;
    if item->>'total'<>expected::text then raise exception 'Drill rows do not match total'; end if;
  end loop;
  export := api.personal_export();
  if export->>'format'<>'money-tracker-personal-data' or export->'counts'->>'wallets'<>'4'
    or (export->'counts'->>'postings')::integer<>jsonb_array_length(export->'data'->'postings')
    or exists(select from jsonb_array_elements(export->'data'->'postings') p where jsonb_typeof(p->'amount_minor')<>'string')
    or not exists(select from jsonb_array_elements(export->'data'->'activityEvents') v where (v->>'reverses') is not null) then
    raise exception 'Personal export lost owner records or exact amounts';
  end if;

  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000062',true);
  if api.overview('2025-01-01')->>'netWorth'<>'0' or api.overview_detail('2025-01-01','expenses')->>'count'<>'0'
    or api.personal_export()->'counts'->>'postings'<>'0' then
    raise exception 'Cross-owner analytics or export leak';
  end if;
  begin
    perform api.overview('2025-01-02');
    raise exception 'Non-month date accepted';
  exception when invalid_parameter_value then null; end;
end;
$$;
reset role;
do $$
begin
  if has_function_privilege('anon','api.overview(date)','execute')
    or has_function_privilege('anon','api.overview_detail(date,text,uuid,text,integer)','execute')
    or has_function_privilege('anon','api.personal_export()','execute')
    or has_function_privilege('authenticated','ledger.overview_positions(uuid,date)','execute')
    or has_table_privilege('money_overview_reader','ledger.postings','insert,update,delete') then
    raise exception 'Unexpected overview privilege';
  end if;
end;
$$;
rollback;
