begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000071'),('10000000-0000-4000-8000-000000000072');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000071';
do $$
declare
  wallet uuid;
  food uuid;
  travel uuid;
  child uuid;
  later_child uuid;
  expense uuid;
  budget uuid;
  next_budget uuid;
  active_budget uuid;
  active_start date := date_trunc('month',now() at time zone 'Asia/Manila')::date;
  op uuid := gen_random_uuid();
  expense_op jsonb;
  request jsonb;
  result jsonb;
  balance_snapshot jsonb;
begin
  select (x->>'id')::uuid into strict food from jsonb_array_elements(api.label_list()) x where x->>'name'='Food & drinks';
  select (x->>'id')::uuid into strict travel from jsonb_array_elements(api.label_list()) x where x->>'name'='Transport';
  child := api.label_command(gen_random_uuid(),jsonb_build_object('action','create','kind','expense',
    'name','Groceries','parentId',food,'position',0));
  wallet := api.wallet_command(gen_random_uuid(),
    '{"action":"create","kind":"bank","name":"Budget fixture","available":true,"amount":"100000","date":"2024-12-31"}');
  balance_snapshot := api.wallet_list();
  request := jsonb_build_object('action','create','kind','monthly','name','Food budget','start','2025-01-01',
    'end','2025-02-01','labels',jsonb_build_array(food),'limit','5000','warning',80);
  budget := api.budget_command(op,request);
  if api.budget_command(op,request)<>budget or api.wallet_list()<>balance_snapshot then
    raise exception 'Budget creation is not idempotent or changed a ledger balance';
  end if;
  begin
    perform api.budget_command(op,request||'{"limit":"6000"}');
    raise exception 'Different budget request reused an operation';
  exception when sqlstate '22023' then null;
  end;
  begin
    perform api.budget_command(gen_random_uuid(),request||jsonb_build_object('labels',jsonb_build_array(child)));
    raise exception 'Overlapping child period accepted';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform api.budget_command(gen_random_uuid(),request||jsonb_build_object('labels',jsonb_build_array(food,child)));
    raise exception 'Duplicated parent and child scope accepted';
  exception when sqlstate '22023' then null;
  end;
  begin
    perform api.budget_command(gen_random_uuid(),request||'{"start":"2025-01-02"}');
    raise exception 'Invalid calendar month accepted';
  exception when sqlstate '22023' then null;
  end;
  next_budget := api.budget_command(gen_random_uuid(),request||jsonb_build_object(
    'kind','custom','start','2025-02-01','end','2025-02-06','previousId',budget));
  perform api.budget_command(gen_random_uuid(),request||jsonb_build_object('labels',jsonb_build_array(travel)));

  -- Category additions and renames do not change the period's snapshot.
  later_child := api.label_command(gen_random_uuid(),jsonb_build_object('action','create','kind','expense',
    'name','Restaurants','parentId',food,'position',1));
  expense_op := jsonb_build_object('action','create','kind','expense','walletId',wallet,'date','2025-01-31',
    'amount','9500','note','First groceries','parts',jsonb_build_array(
      jsonb_build_object('labelId',child,'amount','5500'),jsonb_build_object('labelId',food,'amount','500'),
      jsonb_build_object('labelId',later_child,'amount','1000'),jsonb_build_object('labelId',travel,'amount','2500')));
  expense := api.activity_command(gen_random_uuid(),expense_op);
  result := api.budget_detail(budget,0);
  if result->'budget'->>'spent'<>'6000' or result->'budget'->>'remaining'<>'-1000'
    or result->'budget'->>'level'<>'over' or result->>'count'<>'2'
    or (select sum((l->>'amount')::numeric) from jsonb_array_elements(result->'rows') l)<>6000
    or result->'periods'->0->>'id'<>next_budget::text
    or jsonb_array_length(result->'categories')<>2 then
    raise exception 'Scope, overspend, neighboring history or drill totals do not match';
  end if;

  perform api.activity_command(gen_random_uuid(),expense_op||jsonb_build_object(
    'action','edit','id',expense,'version',1,'amount','8000','parts',jsonb_build_array(
      jsonb_build_object('labelId',child,'amount','4000'),jsonb_build_object('labelId',food,'amount','500'),
      jsonb_build_object('labelId',later_child,'amount','1000'),jsonb_build_object('labelId',travel,'amount','2500'))));
  result := api.budget_detail(budget,0);
  if result->'budget'->>'spent'<>'4500' or result->'budget'->>'level'<>'warning'
    or result->>'count'<>'6'
    or not exists(select from jsonb_array_elements(result->'rows') l where l->>'reversal'='true' and l->>'amount'='-5500') then
    raise exception 'Edit and reversal did not reconcile with the budget';
  end if;

  perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','create','kind','refund',
    'walletId',wallet,'amount','500','date','2025-02-01','originId',expense,'originLine',2));
  perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','create','kind','reimbursement',
    'walletId',wallet,'amount','100','date','2025-02-06','originId',expense,'originLine',2));
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','edit','id',child,'version',1,
    'name','Market','position',0));
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','archive','id',child,'version',2));
  result := api.budget_detail(next_budget,0);
  if result->'budget'->>'spent'<>'-500' or result->'budget'->>'remaining'<>'5500'
    or result->>'count'<>'1' or result->'rows'->0->>'category'<>'Groceries'
    or api.budget_detail(budget,0)->'budget'->>'spent'<>'4500' then
    raise exception 'Later credit, exclusive end or renamed category changed period accounting';
  end if;
  if api.budget_detail(next_budget,1)->>'count'<>'1'
    or jsonb_array_length(api.budget_detail(next_budget,1)->'rows')<>0
    or jsonb_array_length(api.budget_list(0,'past')->'rows')<>3 then
    raise exception 'Budget list and detail pagination failed';
  end if;
  perform api.budget_command(gen_random_uuid(),request||jsonb_build_object(
    'kind','custom','start','2021-01-01','end','2023-01-01','labels',jsonb_build_array(later_child)));

  begin
    perform api.budget_command(gen_random_uuid(),jsonb_build_object('action','edit','id',budget,
      'limit','7000','warning',90,'version',1));
    raise exception 'Historical period updated';
  exception when sqlstate 'PT422' then null;
  end;
  active_budget := api.budget_command(gen_random_uuid(),request||jsonb_build_object(
    'start',active_start,'end',(active_start+interval '1 month')::date,'previousId',next_budget));
  request := jsonb_build_object('action','edit','id',active_budget,'limit','7000','warning',95,'version',1);
  op := gen_random_uuid();
  perform api.budget_command(op,request);
  perform api.budget_command(op,request);
  result := api.budget_detail(active_budget,0);
  if result->'budget'->>'version'<>'2' or result->'budget'->>'limit'<>'7000'
    or result->'revisions'->1->>'limit'<>'5000' or jsonb_array_length(result->'revisions')<>2
    or api.budget_list(0,'current')->'rows'->0->>'id'<>active_budget::text then
    raise exception 'Current limit did not retain the previous limit';
  end if;
  begin
    perform api.budget_command(gen_random_uuid(),request||'{"limit":"8000"}');
    raise exception 'Stale edit accepted';
  exception when sqlstate '40001' then null;
  end;
  begin
    perform * from ledger.budget_limits;
    raise exception 'Authenticated client can read private budget history directly';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000072',true);
  if jsonb_array_length(api.budget_list(0,'all')->'rows')<>0 then
    raise exception 'Second user can list foreign budgets';
  end if;
  begin
    perform api.budget_detail(budget,0);
    raise exception 'Second user can read exact expense lines';
  exception when no_data_found then null;
  end;
  begin
    perform api.budget_command(gen_random_uuid(),request||'{"version":2}');
    raise exception 'Second user can edit a foreign budget';
  exception when no_data_found then null;
  end;
  if has_function_privilege('anon','api.budget_list(integer,text)','execute')
    or has_function_privilege('anon','api.budget_detail(uuid,integer)','execute')
    or has_function_privilege('anon','api.budget_command(uuid,jsonb)','execute') then
    raise exception 'Anonymous user has budget API grants';
  end if;
end;
$$;
set constraints all immediate;
rollback;
