begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000081'),('10000000-0000-4000-8000-000000000082');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000081';

do $$
declare
  day date := (now() at time zone 'Asia/Manila')::date;
  month_start date := date_trunc('month',day)::date;
  bank uuid;
  savings uuid;
  card uuid;
  goal_id uuid;
  other_goal uuid;
  reservation uuid;
  moved_reservation uuid;
  transfer uuid;
  food uuid;
  operation uuid;
  command jsonb;
  result jsonb;
  balances jsonb;
  report jsonb;
begin
  bank := api.wallet_command(gen_random_uuid(),
    '{"action":"create","kind":"bank","name":"Savings bank","available":true,"amount":"100000","date":"2024-12-31"}');
  savings := api.wallet_command(gen_random_uuid(),
    '{"action":"create","kind":"savings","name":"Savings wallet","available":true,"amount":"0","date":"2024-12-31"}');
  card := api.wallet_command(gen_random_uuid(),
    '{"action":"create","kind":"credit_card","name":"Savings fixture card","available":false,"amount":"0","date":"2024-12-31"}');
  balances := api.wallet_list();
  report := api.overview(month_start);
  goal_id := api.savings_command(gen_random_uuid(),jsonb_build_object(
    'action','create','name','Emergency reserve','target','80000','due',day+90,'walletId',savings));
  other_goal := api.savings_command(gen_random_uuid(),
    '{"action":"create","name":"Home repairs","target":"50000"}');

  operation := gen_random_uuid();
  command := jsonb_build_object('action','reserve','id',goal_id,'walletId',bank,'amount','25000');
  perform api.savings_command(operation,command);
  if api.savings_command(operation,command) is distinct from goal_id or balances<>api.wallet_list()
    or report<>api.overview(month_start) then
    raise exception 'An earmark changed the ledger or lost its idempotency';
  end if;
  result := api.savings_detail(goal_id,0);
  reservation := (result->'rows'->0->>'id')::uuid;
  if result->'goal'->>'reserved' is distinct from '25000'
    or jsonb_array_length(result->'rows')<>1 or result->'goal'->>'walletId' is distinct from savings::text then
    raise exception 'Earmark, configured wallet or retry history is incorrect';
  end if;
  begin
    perform api.savings_command(operation,command||'{"amount":"1"}');
    raise exception 'Changed reservation silently reused an operation';
  exception when sqlstate '22023' then null;
  end;
  begin
    perform api.savings_command(gen_random_uuid(),command||jsonb_build_object('walletId',card));
    raise exception 'Liability wallet accepted an earmark';
  exception when no_data_found then null;
  end;

  command := jsonb_build_object('action','move','id',goal_id,'walletId',savings,'sourceId',bank,'amount','30000');
  operation := gen_random_uuid();
  perform api.savings_command(operation,command);
  perform api.savings_command(operation,command);
  result := api.savings_detail(goal_id,0);
  select (a->>'transferId')::uuid,(a->>'id')::uuid into strict transfer,moved_reservation
    from jsonb_array_elements(result->'rows') a where a->>'transferId' is not null;
  report := api.overview(month_start);
  if report->>'assets' is distinct from '100000' or report->>'netWorth' is distinct from '100000'
    or report->>'income' is distinct from '0' or report->>'expenses' is distinct from '0'
    or report->'cash'->>'movement' is distinct from '0'
    or result->'goal'->>'reserved' is distinct from '55000'
    or jsonb_array_length(result->'rows')<>2
    or (select w->>'balance' from jsonb_array_elements(api.savings_wallets()) w where w->>'id'=bank::text) is distinct from '70000'
    or (select w->>'balance' from jsonb_array_elements(api.savings_wallets()) w where w->>'id'=savings::text) is distinct from '30000' then
    raise exception 'Moving and earmarking changed net assets, duplicated a posting or misallocated the transfer';
  end if;
  begin
    perform api.savings_command(gen_random_uuid(),jsonb_build_object('action','reserve',
      'id',other_goal,'walletId',bank,'amount','45001'));
    raise exception 'A second goal overallocated a shared wallet';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform api.savings_command(gen_random_uuid(),command||'{"amount":"45001"}');
    raise exception 'A move used funds reserved in the source wallet';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform api.savings_command(gen_random_uuid(),jsonb_build_object('action','archive','id',goal_id,'version',1));
    raise exception 'Archiving lost reserved funds';
  exception when sqlstate 'PT409' then null;
  end;

  select (x->>'id')::uuid into strict food from jsonb_array_elements(api.label_list()) x where x->>'name'='Food & drinks';
  perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','create','kind','expense',
    'date',day,'walletId',savings,'amount','5000','parts',jsonb_build_array(jsonb_build_object('labelId',food,'amount','5000'))));
  result := api.savings_detail(goal_id,0);
  report := api.overview(month_start);
  if result->'goal'->'shortfalls'->0->>'amount' is distinct from '5000'
    or report->>'expenses' is distinct from '5000'
    or report->>'income' is distinct from '0' or report->'cash'->>'movement' is distinct from '-5000' then
    raise exception 'Ordinary spending did not reconcile with the savings shortfall';
  end if;
  begin
    perform api.savings_command(gen_random_uuid(),command||'{"amount":"6000"}');
    raise exception 'A move reserved funds needed to cover a destination shortfall';
  exception when sqlstate 'PT409' then null;
  end;

  balances := api.wallet_list();
  command := jsonb_build_object('action','release','id',goal_id,'contributionId',moved_reservation,'amount','10000');
  operation := gen_random_uuid();
  perform api.savings_command(operation,command);
  perform api.savings_command(operation,command);
  result := api.savings_detail(goal_id,0,moved_reservation);
  if api.wallet_list()<>balances or api.overview(month_start)<>report
    or jsonb_array_length(result->'goal'->'shortfalls')<>0
    or result->'rows'->0->>'remaining' is distinct from '20000' then
    raise exception 'Release changed a wallet balance or failed to clear the shortfall';
  end if;
  begin
    perform api.savings_command(gen_random_uuid(),command||'{"amount":"20001"}');
    raise exception 'Release exceeded a specific contribution';
  exception when sqlstate 'PT409' then null;
  end;
  command := jsonb_build_object('action','edit','kind','transfer','date',day,'id',transfer,
    'version',1,'walletId',bank,'destinationId',savings,'amount','30000','note','Updated note');
  perform api.activity_command(gen_random_uuid(),command);
  begin
    perform api.activity_command(gen_random_uuid(),command||'{"version":2,"amount":"29000"}');
    raise exception 'Transfer edit invalidated an active savings link';
  exception when sqlstate 'PT423' then null;
  end;
  begin
    perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','void','id',transfer,'version',2));
    raise exception 'Voiding a funding transfer invalidated an active savings link';
  exception when sqlstate 'PT423' then null;
  end;
  if api.wallet_list()<>balances then raise exception 'Rejected edits changed the ledger'; end if;

  perform api.savings_command(gen_random_uuid(),jsonb_build_object('action','release','id',goal_id,
    'contributionId',moved_reservation,'amount','20000'));
  perform api.savings_command(gen_random_uuid(),jsonb_build_object('action','release','id',goal_id,
    'contributionId',reservation,'amount','25000'));
  perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','void','id',transfer,'version',2));
  perform api.savings_command(gen_random_uuid(),jsonb_build_object('action','edit','id',goal_id,
    'version',1,'name','Emergency fund','target','90000'));
  perform api.savings_command(gen_random_uuid(),jsonb_build_object('action','archive','id',goal_id,'version',2));
  result := api.savings_detail(goal_id,0);
  if result->'goal'->>'archived' is distinct from 'true' or result->'goal'->>'reserved' is distinct from '0'
    or result->'goal'->>'target' is distinct from '90000' or jsonb_array_length(result->'rows')<>5
    or api.savings_list(true,0)->'rows'->0->>'id' is distinct from goal_id::text
    or api.overview(month_start)->>'netWorth' is distinct from '95000' then
    raise exception 'Archived savings history or transfer reversal is incorrect';
  end if;
  perform api.savings_command(gen_random_uuid(),jsonb_build_object('action','restore','id',goal_id,'version',3));
  if jsonb_array_length(api.savings_list(false,0)->'rows')<>2 then
    raise exception 'Restoring a goal lost history or active listing';
  end if;
  begin
    perform * from ledger.savings_allocations;
    raise exception 'Client can query private allocation table';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000082',true);
  if api.savings_list(false,0)->'rows'<>'[]'::jsonb or api.savings_wallets()<>'[]'::jsonb then
    raise exception 'Another identity can list foreign savings or balances';
  end if;
  begin
    perform api.savings_detail(goal_id,0);
    raise exception 'Another identity can read foreign contributions';
  exception when no_data_found then null;
  end;
  begin
    perform api.savings_command(gen_random_uuid(),jsonb_build_object('action','release','id',goal_id,
      'contributionId',reservation,'amount','1'));
    raise exception 'Another identity can release a foreign contribution';
  exception when no_data_found then null;
  end;
  begin
    perform api.savings_command(gen_random_uuid(),jsonb_build_object('action','create','name','Foreign wallet',
      'target','1','walletId',bank));
    raise exception 'Another identity can use a foreign wallet';
  exception when no_data_found then null;
  end;
end;
$$;
set constraints all immediate;
rollback;
