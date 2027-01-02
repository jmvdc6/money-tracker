do $$
begin
  if (select array_agg(d) from ledger.bill_dates('2024-01-31','months',1,array[]::smallint[],
    '2024-01-01','2024-05-31',5) d) is distinct from
    array['2024-01-31','2024-02-29','2024-03-31','2024-04-30','2024-05-31']::date[] then
    raise exception 'Month-end recurrence lost its anchor';
  end if;
  if (select array_agg(d) from ledger.bill_dates('2024-02-29','years',1,array[]::smallint[],
    '2025-01-01','2028-03-01',4) d) is distinct from
    array['2025-02-28','2026-02-28','2027-02-28','2028-02-29']::date[] then
    raise exception 'Leap-day recurrence lost its anchor';
  end if;
  if (select array_agg(d) from ledger.bill_dates('2024-01-03','weeks',2,array[1,5]::smallint[],
    '2024-01-01','2024-01-31',4) d) is distinct from
    array['2024-01-05','2024-01-15','2024-01-19','2024-01-29']::date[] then
    raise exception 'Selected weekdays did not follow the anchored week';
  end if;
  if (select array_agg(d) from ledger.bill_dates('2024-01-02','days',5,array[]::smallint[],
    '2024-01-07','2024-02-01',3) d) is distinct from
    array['2024-01-07','2024-01-12','2024-01-17']::date[] then
    raise exception 'Custom interval did not respect the calendar bounds';
  end if;
end;
$$;

begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000091'),('10000000-0000-4000-8000-000000000092');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000091';
do $$
declare
  day date := (now() at time zone 'Asia/Manila')::date;
  month date := date_trunc('month',day)::date;
  bank uuid;
  reserve_wallet uuid;
  food uuid;
  salary uuid;
  subscription uuid;
  overdue uuid;
  manual_payment uuid;
  automatic uuid;
  backlog uuid;
  command jsonb;
  base jsonb;
  once_request jsonb;
  result jsonb;
  op uuid;
  before_count text;
  manual_review uuid;
  disabled_auto uuid;
begin
  bank := api.wallet_command(gen_random_uuid(),
    '{"action":"create","kind":"bank","name":"Recurring bank","available":true,"amount":"100000","date":"2024-12-31"}');
  reserve_wallet := api.wallet_command(gen_random_uuid(),
    '{"action":"create","kind":"savings","name":"Recurring reserve","available":true,"amount":"0","date":"2024-12-31"}');
  select (l->>'id')::uuid into strict food from jsonb_array_elements(api.label_list()) l where l->>'name'='Food & drinks';
  select (l->>'id')::uuid into strict salary from jsonb_array_elements(api.label_list()) l where l->>'name'='Salary';
  base := jsonb_build_object('action','create','kind','expense','category','subscription','name','Meal subscription',
    'amount','5000','walletId',bank,'labelId',food,'anchor',day-40,'cadence','months','step',1,'weekdays','[]'::jsonb,'auto',false);
  op := gen_random_uuid();
  subscription := api.bill_command(op,base);
  if api.bill_command(op,base) is distinct from subscription
    or api.bill_list('subscriptions',0)->'schedules'->0->>'id' is distinct from subscription::text
    or api.overview(month)->>'expenses' is distinct from '0' then
    raise exception 'Subscription retry or opening balances changed';
  end if;
  select (r->>'id')::uuid into strict overdue from jsonb_array_elements(api.bill_list('late',0)->'rows') r
    where r->>'nominal'=(day-40)::text;
  command := jsonb_build_object('action','reschedule','id',subscription,'occurrenceId',overdue,'version',1,'date',day);
  perform api.bill_command(gen_random_uuid(),command);
  result := api.bill_detail(subscription,overdue)->'rows'->0;
  if result->>'nominal' is distinct from (day-40)::text or result->>'due' is distinct from day::text
    or result->>'status' is distinct from 'due' then raise exception 'Rescheduling replaced the nominal key'; end if;

  manual_payment := api.activity_command(gen_random_uuid(),jsonb_build_object('action','create','kind','expense',
    'amount','5000','date',day,'walletId',bank,'note','Manual payment',
    'parts',jsonb_build_array(jsonb_build_object('labelId',food,'amount','5000'))));
  begin
    perform api.bill_command(gen_random_uuid(),command||'{"action":"pay","version":2}');
    raise exception 'New payment was allowed while a matching transaction exists';
  exception when sqlstate 'PT428' then null;
  end;
  command := jsonb_build_object('action','match','id',subscription,'occurrenceId',overdue,'version',2,'activityId',manual_payment);
  op := gen_random_uuid();
  perform api.bill_command(op,command);
  perform api.bill_command(op,command);
  result := api.bill_detail(subscription,overdue)->'rows'->0;
  if result->>'status' is distinct from 'paid' or result->'history'->0->>'id' is distinct from manual_payment::text
    or api.overview(month)->>'expenses' is distinct from '5000' then
    raise exception 'Matching a manual payment changed the ledger or lost its link';
  end if;
  begin
    perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','edit','id',manual_payment,'version',1,
      'kind','expense','amount','6000','date',day,'walletId',bank,
      'parts',jsonb_build_array(jsonb_build_object('labelId',food,'amount','6000'))));
    raise exception 'Linked payment accepted a mismatched edit';
  exception when sqlstate 'PT424' then null;
  end;
  perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','void','id',manual_payment,'version',1));
  perform api.bill_sync();
  result := api.bill_detail(subscription,overdue)->'rows'->0;
  if result->>'status' is distinct from 'due' or result->>'review' is distinct from 'true'
    or api.overview(month)->>'expenses' is distinct from '0' then
    raise exception 'Voiding failed to reopen for review without a second posting';
  end if;
  op := gen_random_uuid();
  command := jsonb_build_object('action','pay','id',subscription,'occurrenceId',overdue,'version',3,'date',day);
  perform api.bill_command(op,command);
  perform api.bill_command(op,command);
  begin
    perform api.bill_command(gen_random_uuid(),command||'{"version":4}');
    raise exception 'A second live payment was accepted';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','undo','id',manual_payment,'version',2));
    raise exception 'Restoring an earlier payment created a duplicate';
  exception when sqlstate 'PT424' then null;
  end;
  if api.overview(month)->>'expenses' is distinct from '5000'
    or jsonb_array_length(api.bill_detail(subscription,overdue)->'rows'->0->'history')<>2 then
    raise exception 'Payment replacement did not reconcile';
  end if;
  perform api.bill_command(gen_random_uuid(),base||jsonb_build_object('action','edit','id',subscription,
    'version',1,'amount','6000','anchor',day+3));
  if api.bill_detail(subscription,overdue)->'rows'->0->'template'->>'amount' is distinct from '5000'
    or api.bill_detail(subscription)->'schedule'->'template'->>'amount' is distinct from '6000' then
    raise exception 'A future edit changed the paid occurrence';
  end if;

  once_request := base||jsonb_build_object('category','recurring','cadence','once','anchor',day,'auto',true);
  automatic := api.bill_command(gen_random_uuid(),(once_request-'labelId')||
    jsonb_build_object('name','Move to reserve','kind','transfer','destinationId',reserve_wallet,'amount','9000'));
  begin
    perform api.wallet_command(gen_random_uuid(),jsonb_build_object('action','archive','id',reserve_wallet,'version',1));
    raise exception 'An active scheduled transfer did not guard its zero balance wallet';
  exception when sqlstate 'PT409' then null;
  end;
  perform api.bill_command(gen_random_uuid(),once_request||
    jsonb_build_object('name','Salary schedule','kind','income','labelId',salary,'amount','20000'));
  if api.bill_sync()->>'posted' is distinct from '2' or api.bill_sync()->>'posted' is distinct from '0' then
    raise exception 'Automatic due payments were not posted exactly once';
  end if;
  result := api.overview(month);
  if result->>'income' is distinct from '20000' or result->>'expenses' is distinct from '5000'
    or result->>'assets' is distinct from '115000' or result->'cash'->>'movement' is distinct from '15000'
    or api.bill_detail(automatic)->'rows'->0->>'status' is distinct from 'paid' then
    raise exception 'Scheduled transfer, income and expenses did not reconcile';
  end if;

  manual_review := api.bill_command(gen_random_uuid(),once_request||
    jsonb_build_object('name','Older meal bill','anchor',day-15,'amount','5000'));
  perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','create','kind','expense',
    'amount','5000','date',day,'walletId',bank,'note','Unlinked late payment',
    'parts',jsonb_build_array(jsonb_build_object('labelId',food,'amount','5000'))));
  disabled_auto := api.bill_command(gen_random_uuid(),once_request||
    jsonb_build_object('name','Turn off automatic posting','anchor',day-10,'amount','1234'));
  perform api.bill_command(gen_random_uuid(),once_request||jsonb_build_object('action','edit','id',disabled_auto,
    'version',1,'name','Turn off automatic posting','anchor',day+10,'amount','1234','auto',false));
  result := api.bill_sync();
  if result->>'posted' is distinct from '0'
    or api.bill_detail(manual_review)->'rows'->0->>'review' is distinct from 'true'
    or exists(select from jsonb_array_elements(api.bill_detail(disabled_auto)->'rows') r where r->>'status'='paid') then
    raise exception 'Automatic posting ignored an existing late payment or the latest posting choice';
  end if;

  backlog := api.bill_command(gen_random_uuid(),base||jsonb_build_object('name','Daily backlog',
    'walletId',reserve_wallet,'cadence','days','anchor',day-150,'category','bill'));
  perform api.bill_command(gen_random_uuid(),jsonb_build_object('action','pause','id',backlog,'version',1));
  before_count := api.bill_detail(backlog)->'rows'->0->>'nominal';
  perform api.bill_sync();
  if api.bill_detail(backlog)->'rows'->0->>'nominal' is distinct from before_count then
    raise exception 'A paused schedule generated more dates';
  end if;
  perform api.bill_command(gen_random_uuid(),jsonb_build_object('action','resume','id',backlog,'version',2));
  perform api.bill_sync();
  perform api.bill_sync();
  if (api.bill_detail(backlog)->'rows'->0->>'nominal')::date<day then raise exception 'Catch-up lost due dates'; end if;
  select (r->>'id')::uuid into strict overdue from jsonb_array_elements(api.bill_detail(backlog)->'rows') r
    where r->>'nominal'=(day+60)::text;
  perform api.bill_command(gen_random_uuid(),jsonb_build_object('action','skip','id',backlog,'occurrenceId',overdue,'version',1));
  if api.bill_detail(backlog,overdue)->'rows'->0->>'status' is distinct from 'skipped' then raise exception 'Skip failed'; end if;
  perform api.bill_command(gen_random_uuid(),jsonb_build_object('action','end','id',backlog,'version',3));
  if api.bill_detail(backlog)->'schedule'->>'state' is distinct from 'ended'
    or api.bill_detail(backlog,overdue)->'rows'->0->>'status' is distinct from 'skipped' then
    raise exception 'Ending a schedule lost its skipped history';
  end if;

  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000092',true);
  if api.bill_list('schedules',0)->'schedules' is distinct from '[]'::jsonb
    or api.bill_list('paid',0)->'rows' is distinct from '[]'::jsonb then
    raise exception 'Other identity can see scheduled payments';
  end if;
  begin
    perform api.bill_detail(subscription);
    raise exception 'Other identity can read a foreign schedule';
  exception when no_data_found then null;
  end;
  begin
    perform api.bill_command(gen_random_uuid(),base);
    raise exception 'Foreign wallet and label were accepted';
  exception when no_data_found then null;
  end;
end;
$$;
set constraints all immediate;
rollback;
