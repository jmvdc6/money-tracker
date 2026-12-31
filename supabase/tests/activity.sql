begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000041'), ('10000000-0000-4000-8000-000000000042');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000041';
do $$
declare
  owner_id constant uuid := '10000000-0000-4000-8000-000000000041';
  wallet_input jsonb := '{"action":"create","kind":"bank","name":"Fixture bank","available":true,"amount":"1000000","date":"2025-01-01"}';
  tx_input jsonb := '{"action":"create","date":"2025-01-10","tags":[],"note":"Fixture"}';
  bank uuid;
  savings uuid;
  card uuid;
  salary uuid;
  food uuid;
  travel uuid;
  tag uuid;
  split uuid;
  purchase uuid;
  refund uuid;
  reimbursement uuid;
  separate uuid;
  last_entry uuid;
  cursor_page jsonb;
  operation uuid := gen_random_uuid();
  test_payload jsonb;
  wallets jsonb;
  report jsonb;
  original_label text;
begin
  bank := api.wallet_command(gen_random_uuid(),wallet_input);
  savings := api.wallet_command(gen_random_uuid(),wallet_input || '{"kind":"savings","name":"Fixture savings","amount":"0"}');
  card := api.wallet_command(gen_random_uuid(),wallet_input || '{"kind":"credit_card","name":"Fixture card","amount":"-50000","available":false}');
  select (x->>'id')::uuid into strict salary from jsonb_array_elements(api.label_list()) x where x->>'name'='Salary';
  select (x->>'id')::uuid into strict food from jsonb_array_elements(api.label_list()) x where x->>'name'='Food & drinks';
  select (x->>'id')::uuid into strict travel from jsonb_array_elements(api.label_list()) x where x->>'name'='Transport';
  tag := api.label_command(gen_random_uuid(),'{"action":"create","kind":"tag","name":"January fixture","position":0}');
  perform api.activity_command(gen_random_uuid(),tx_input || jsonb_build_object('kind','income','walletId',bank,
    'amount','500000','parts',jsonb_build_array(jsonb_build_object('labelId',salary,'amount','500000'))));
  test_payload := tx_input || jsonb_build_object('kind','expense','walletId',bank,'amount','80000','note','Split travel and food',
    'tags',jsonb_build_array(tag),'parts',jsonb_build_array(
      jsonb_build_object('labelId',food,'amount','60000'),jsonb_build_object('labelId',travel,'amount','20000')));
  split := api.activity_command(operation,test_payload);
  if split is distinct from api.activity_command(operation,test_payload) then raise exception 'Replay changed the entry'; end if;
  begin
    perform api.activity_command(operation,test_payload||'{"note":"Different"}');
    raise exception 'Different request accepted on same receipt';
  exception when invalid_parameter_value then null; end;
  begin
    perform api.activity_command(gen_random_uuid(),test_payload||'{"amount":"10"}');
    raise exception 'Invalid split accepted';
  exception when invalid_parameter_value then null; end;
  perform api.activity_command(gen_random_uuid(),tx_input || jsonb_build_object('kind','transfer','walletId',bank,
    'destinationId',savings,'amount','200000','fee','1000','feeCategory',travel));
  purchase := api.activity_command(gen_random_uuid(),tx_input || jsonb_build_object('kind','expense','walletId',card,
    'amount','120000','parts',jsonb_build_array(jsonb_build_object('labelId',food,'amount','120000'))));
  perform api.activity_command(gen_random_uuid(),tx_input || jsonb_build_object('kind','card_payment','walletId',bank,
    'destinationId',card,'amount','70000'));
  refund := api.activity_command(gen_random_uuid(),tx_input || jsonb_build_object('kind','refund','walletId',card,
    'amount','20000','originId',purchase,'originLine',2));
  reimbursement := api.activity_command(gen_random_uuid(),tx_input || jsonb_build_object('kind','reimbursement','walletId',bank,
    'amount','10000','originId',split,'originLine',3));
  if (api.activity_detail(refund)->'current'->'categories'->0->>'name')<>'Food & drinks'
    or (api.activity_detail(reimbursement)->'current'->'categories'->0->>'name')<>'Transport' then
    raise exception 'Credit lost its original category';
  end if;
  wallets := api.wallet_list();
  if (select value->>'balance' from jsonb_array_elements(wallets) where value->>'id'=bank::text)<>'1159000'
    or (select value->>'balance' from jsonb_array_elements(wallets) where value->>'id'=savings::text)<>'200000'
    or (select value->>'balance' from jsonb_array_elements(wallets) where value->>'id'=card::text)<>'-80000' then
    raise exception 'Acceptance wallet totals do not balance';
  end if;
  if api.activity_list(jsonb_build_object('query','split','tagId',tag,'categoryId',travel,'minAmount','79999','sort','oldest'))->>'count'<>'1' then
    raise exception 'Combined filters did not find the correct activity';
  end if;
  begin
    perform api.activity_command(gen_random_uuid(),tx_input || jsonb_build_object('kind','refund','walletId',card,
      'amount','100001','originId',purchase,'originLine',2));
    raise exception 'Refund cap exceeded';
  exception when sqlstate 'PT409' then null; end;
  begin
    perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','void','id',split,'version',1));
    raise exception 'Voided an expense with active credit';
  exception when sqlstate 'PT409' then null; end;

  -- Force a write failure after the source and destination legs have been inserted.
  test_payload := tx_input || jsonb_build_object('kind','transfer','walletId',bank,'destinationId',savings,
    'amount','500','fee','100','feeCategory',salary);
  begin
    perform api.activity_command(gen_random_uuid(),test_payload);
    raise exception 'Income label accepted on an expense leg';
  exception when invalid_parameter_value then null; end;
  if api.wallet_list() is distinct from wallets or api.activity_list('{}')->>'count'<>'7' then
    raise exception 'Partial transfer or receipt left behind';
  end if;
  reset role;
  if (select sum(p.amount_minor) from ledger.postings p join ledger.accounts a using(user_id)
    where p.user_id=owner_id and p.account_id=a.id and a.system_purpose='expense')<>171000
    or (select -sum(p.amount_minor) from ledger.postings p join ledger.accounts a using(user_id)
      where p.user_id=owner_id and p.account_id=a.id and a.system_purpose='income')<>500000 then
    raise exception 'Incorrect income or net expense';
  end if;
  set local role authenticated;

  perform api.activity_command(gen_random_uuid(),tx_input || jsonb_build_object('action','edit','id',refund,
    'version',1,'kind','refund','walletId',card,'amount','25000'));
  if api.activity_detail(purchase)->'refundable'->0->>'remaining'<>'95000' then
    raise exception 'Editing a refund miscounted its reusable amount';
  end if;
  perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','void','id',refund,'version',2));
  if api.activity_detail(purchase)->'refundable'->0->>'remaining'<>'120000' then
    raise exception 'Voiding a refund did not restore the remaining amount';
  end if;
  perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','undo','id',refund,'version',3));
  if api.activity_detail(purchase)->'refundable'->0->>'remaining'<>'95000' then
    raise exception 'Restoring a refund miscounted remaining value';
  end if;

  -- A replacement may be backdated. A reversal and undo copy stored labels even after archival.
  test_payload := tx_input || jsonb_build_object('kind','expense','walletId',bank,'amount','600',
    'tags',jsonb_build_array(tag),'parts',jsonb_build_array(jsonb_build_object('labelId',food,'amount','600')));
  separate := api.activity_command(gen_random_uuid(),test_payload);
  original_label := api.activity_detail(separate)->'current'->'categories'->0->>'name';
  perform api.activity_command(gen_random_uuid(),test_payload || jsonb_build_object('action','edit','id',separate,
    'version',1,'date','2025-01-09','amount','700','parts',jsonb_build_array(jsonb_build_object('labelId',food,'amount','700'))));
  report := api.activity_detail(separate);
  last_entry := (report->'current'->>'entryId')::uuid;
  if report->'current'->>'date'<>'2025-01-09' or jsonb_array_length(report->'history')<>3
    or report->'history'->1->>'reversal'<>'true' then raise exception 'Revision history is incorrect'; end if;
  begin
    perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','void','id',separate,'version',1));
    raise exception 'Stale revision accepted';
  exception when serialization_failure then null; end;
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','archive','id',food,'version',1));
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','archive','id',tag,'version',1));
  perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','void','id',separate,'version',2));
  if api.activity_list('{}')->>'count'<>'7' then raise exception 'Voided activity still visible by default'; end if;
  perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','undo','id',separate,'version',3));
  report := api.activity_detail(separate);
  if report->'current'->'categories'->0->>'name'<>original_label or report->'current'->'tags'->0->>'name'<>'January fixture'
    or (report->'current'->>'entryId')::uuid=last_entry or jsonb_array_length(report->'history')<>5 then
    raise exception 'Undo rewrote or lost the original snapshot';
  end if;

  for i in 1..31 loop
    perform api.activity_command(gen_random_uuid(),tx_input || jsonb_build_object('kind','transfer','walletId',bank,
      'destinationId',savings,'amount','1','note','Cursor fixture'));
  end loop;
  report := api.activity_list('{"query":"Cursor fixture","sort":"oldest"}');
  cursor_page := api.activity_list(jsonb_build_object('query','Cursor fixture','sort','oldest','cursor',report->'rows'->29));
  if report->>'count'<>'31' or report->>'more'<>'true' or jsonb_array_length(report->'rows')<>30
    or jsonb_array_length(cursor_page->'rows')<>1 or cursor_page->>'more'<>'false'
    or exists(select from jsonb_array_elements(report->'rows') item where item->>'id'=cursor_page->'rows'->0->>'id') then
    raise exception 'Cursor missed or repeated a row with matching dates and times';
  end if;

  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000042',true);
  if api.activity_list('{}')->>'count'<>'0' then raise exception 'Foreign activity leaked'; end if;
  begin
    perform api.activity_detail(separate);
    raise exception 'Foreign detail exposed';
  exception when no_data_found then null; end;
  begin
    perform api.activity_command(gen_random_uuid(),jsonb_build_object('action','void','id',separate,'version',4));
    raise exception 'Foreign activity modified';
  exception when no_data_found then null; end;
end;
$$;
reset role;
do $$
begin
  if has_function_privilege('anon','api.activity_list(jsonb)','execute')
    or has_function_privilege('anon','api.activity_command(uuid,jsonb)','execute')
    or has_table_privilege('authenticated','ledger.activity','select,insert,update,delete')
    or has_table_privilege('authenticated','ledger.activity_events','select,insert,update,delete') then
    raise exception 'Unexpected activity access';
  end if;
  if exists(select from ledger.journal_entries e left join ledger.postings p on p.user_id=e.user_id and p.entry_id=e.id
    group by e.user_id,e.id,e.line_count having count(p.line_no)<>e.line_count or sum(p.amount_minor) is distinct from 0) then
    raise exception 'Journal integrity failed';
  end if;
end;
$$;
rollback;
