-- Synthetic classification checks. Keep the journal and labels out of the database after testing.
begin;
insert into auth.users(id) values
  ('10000000-0000-4000-8000-000000000021'), ('10000000-0000-4000-8000-000000000022');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000021';

do $$
declare
  verb uuid := gen_random_uuid();
  root uuid;
  child uuid;
  tag uuid;
  other_kind uuid;
  payload jsonb := '{"action":"create","kind":"expense","name":"Local market","position":11}';
begin
  if jsonb_array_length(api.label_list())<>9 then raise exception 'Default labels missing'; end if;
  root := api.label_command(verb,payload);
  if root is distinct from api.label_command(verb,payload) then raise exception 'Replay mismatch'; end if;
  begin
    perform api.label_command(verb,payload || '{"name":"Changed"}');
    raise exception 'Changed replay accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform api.label_command(gen_random_uuid(),payload || '{"name":"  local MARKET  "}');
    raise exception 'Duplicate accepted';
  exception when unique_violation then null; end;
  child := api.label_command(gen_random_uuid(),payload || jsonb_build_object('name','Produce','parentId',root));
  other_kind := api.label_command(gen_random_uuid(),payload || '{"name":"Local market","kind":"income"}');
  tag := api.label_command(gen_random_uuid(),payload || '{"kind":"tag","name":"Weekend"}');
  begin
    perform api.label_command(gen_random_uuid(),payload || jsonb_build_object('name','Too deep','parentId',child));
    raise exception 'Second nested level accepted';
  exception when no_data_found then null; end;
  begin
    perform api.label_command(gen_random_uuid(),payload || jsonb_build_object('name','Wrong kind','parentId',other_kind));
    raise exception 'Wrong kind parent accepted';
  exception when no_data_found then null; end;
  begin
    perform api.label_command(gen_random_uuid(),jsonb_build_object('action','edit','id',root,'version',1,
      'name','Local market','position',12,'parentId',child));
    raise exception 'Cycle accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform api.label_command(gen_random_uuid(),jsonb_build_object('action','archive','id',root,'version',1));
    raise exception 'Archived parent with active child';
  exception when sqlstate 'PT409' then null; end;
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000022',true);
  if jsonb_array_length(api.label_list())<>9 then raise exception 'Foreign labels visible'; end if;
  begin
    perform api.label_command(gen_random_uuid(),payload || jsonb_build_object('name','Foreign child','parentId',root));
    raise exception 'Linked a foreign parent';
  exception when no_data_found then null; end;
  begin
    perform api.label_command(gen_random_uuid(),jsonb_build_object('action','archive','id',tag,'version',1));
    raise exception 'Archived a foreign tag';
  exception when no_data_found then null; end;
end;
$$;
reset role;

do $$
declare
  owner_id constant uuid := '10000000-0000-4000-8000-000000000021';
  other_owner constant uuid := '10000000-0000-4000-8000-000000000022';
  expense_account uuid;
  income_account uuid;
  root uuid;
  child uuid;
  tag uuid;
  foreign_id uuid;
  tx uuid;
  entry uuid;
  projection jsonb;
begin
  select id into strict expense_account from ledger.accounts where user_id=owner_id and system_purpose='expense';
  select id into strict income_account from ledger.accounts where user_id=owner_id and system_purpose='income';
  select id into strict root from ledger.labels where user_id=owner_id and kind='expense' and name='Local market';
  select id into strict child from ledger.labels where user_id=owner_id and name='Produce';
  select id into strict tag from ledger.labels where user_id=owner_id and name='Weekend';
  select id into strict foreign_id from ledger.labels where user_id=other_owner and name='Transport';
  insert into ledger.transactions(user_id) values(owner_id) returning id into tx;
  insert into ledger.journal_entries(user_id,transaction_id,revision,effective_date,line_count)
    values(owner_id,tx,1,'2025-01-01',2) returning id into entry;
  insert into ledger.postings values
    (owner_id,entry,1,expense_account,901),(owner_id,entry,2,income_account,-901);
  set constraints all immediate;
  set constraints all deferred;
  begin
    insert into ledger.posting_categories(user_id,entry_id,line_no,label_id) values(owner_id,entry,1,foreign_id);
    raise exception 'Foreign category accepted';
  exception when invalid_parameter_value then null; end;
  begin
    insert into ledger.posting_categories(user_id,entry_id,line_no,label_id) values(owner_id,entry,2,child);
    raise exception 'Category used on the wrong posting kind';
  exception when invalid_parameter_value then null; end;
  insert into ledger.posting_categories(user_id,entry_id,line_no,label_id,label_name,root_id,root_name)
    values(owner_id,entry,1,child,'Forged',foreign_id,'Forged');
  insert into ledger.entry_tags(user_id,entry_id,label_id) values(owner_id,entry,tag);
  begin
    insert into ledger.entry_tags(user_id,entry_id,label_id) values(owner_id,entry,tag);
    raise exception 'Duplicate tag attachment accepted';
  exception when unique_violation then null; end;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','edit','id',root,'name','Market','position',42,'version',1));
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','edit','id',child,'name','Fresh food','position',8,'version',1));
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','edit','id',tag,'name','Days off','position',0,'version',1));
  begin
    perform api.label_command(gen_random_uuid(),jsonb_build_object('action','archive','id',root,'version',1));
    raise exception 'Stale version accepted';
  exception when serialization_failure then null; end;
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','archive','id',child,'version',2));
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','archive','id',root,'version',2));
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','archive','id',tag,'version',2));
  begin
    perform api.label_command(gen_random_uuid(),jsonb_build_object('action','restore','id',child,'version',3));
    raise exception 'Restored a child under an archived parent';
  exception when sqlstate 'PT409' then null; end;
  select value into strict projection from jsonb_array_elements(api.label_list()) where value->>'id'=child::text;
  if projection->>'usage'<>'1' or projection->>'archived'<>'true' then raise exception 'Usage or archive lost'; end if;
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','restore','id',root,'version',3));
  perform api.label_command(gen_random_uuid(),jsonb_build_object('action','restore','id',child,'version',3));
  reset role;
  if not exists(select from ledger.posting_categories c where c.user_id=owner_id and c.entry_id=entry
    and c.label_id=child and c.label_name='Produce' and c.root_id=root and c.root_name='Local market')
    or not exists(select from ledger.entry_tags t where t.entry_id=entry and t.label_name='Weekend') then
    raise exception 'History changed after label edits';
  end if;
  begin
    update ledger.posting_categories set label_name='Replacement' where user_id=owner_id and entry_id=entry;
    raise exception 'Changed a snapshot';
  exception when check_violation then null; end;
  if has_function_privilege('anon','api.label_list()','execute')
    or has_function_privilege('anon','api.label_command(uuid,jsonb)','execute')
    or has_table_privilege('authenticated','ledger.labels','select,insert,update,delete')
    or has_table_privilege('authenticated','ledger.entry_tags','select,insert,update,delete')
    or has_table_privilege('authenticated','ledger.posting_categories','select,insert,update,delete') then
    raise exception 'Unexpected classification access';
  end if;
end;
$$;
rollback;
