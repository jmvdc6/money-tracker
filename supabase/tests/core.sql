-- Runs as the local database owner, in a rolled-back transaction.
begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002');

do $$
declare
  owner_id constant uuid := '10000000-0000-4000-8000-000000000001';
  peer_id constant uuid := '10000000-0000-4000-8000-000000000002';
  debit_id uuid;
  credit_id uuid;
  foreign_id uuid;
  tx uuid;
  entry uuid;
  invalid uuid;
begin
  if (select count(*) from ledger.accounts where user_id=owner_id) <> 4 then
    raise exception 'Missing bootstrap accounts';
  end if;
  if exists(select from pg_class where relnamespace='ledger'::regnamespace and relkind='r' and not relrowsecurity)
    then raise exception 'Missing RLS'; end if;
  if exists(select from pg_proc where pronamespace='api'::regnamespace and prosecdef)
    then raise exception 'Privileged API function'; end if;
  if has_function_privilege('authenticated','ledger.create_profile()','execute')
    or has_schema_privilege('anon','ledger','usage')
    or has_table_privilege('authenticated','ledger.postings','select,insert,update,delete')
    then raise exception 'Unexpected grant'; end if;
  select id into debit_id from ledger.accounts where user_id=owner_id and system_purpose='expense';
  select id into credit_id from ledger.accounts where user_id=owner_id and system_purpose='income';
  select id into foreign_id from ledger.accounts where user_id=peer_id and system_purpose='income';
  insert into ledger.transactions(user_id) values(owner_id) returning id into tx;
  insert into ledger.journal_entries(user_id,transaction_id,revision,effective_date,line_count)
    values(owner_id,tx,1,current_date,2) returning id into entry;
  insert into ledger.postings values
    (owner_id,entry,1,debit_id,9007199254740993),(owner_id,entry,2,credit_id,-9007199254740993);
  set constraints all immediate;
  set constraints all deferred;
  begin
    insert into ledger.journal_entries(user_id,transaction_id,revision,effective_date,line_count)
      values(owner_id,tx,2,current_date,2);
    set constraints all immediate;
    raise exception 'Empty journal accepted';
  exception when check_violation then null; end;
  begin
    insert into ledger.journal_entries(user_id,transaction_id,revision,effective_date,line_count)
      values(owner_id,tx,2,current_date,2) returning id into invalid;
    insert into ledger.postings values
      (owner_id,invalid,1,debit_id,100),(owner_id,invalid,2,credit_id,-99);
    set constraints all immediate;
    raise exception 'Unbalanced journal accepted';
  exception when check_violation then null; end;
  if (select count(*) from ledger.journal_entries where user_id=owner_id) <> 1
    or (select count(*) from ledger.postings where user_id=owner_id) <> 2
    then raise exception 'Partial write'; end if;
  begin
    insert into ledger.postings values(owner_id,entry,3,foreign_id,5);
    raise exception 'Foreign wallet accepted';
  exception when foreign_key_violation then null; end;
  begin
    insert into ledger.postings values(owner_id,entry,3,debit_id,10),(owner_id,entry,4,credit_id,-10);
    set constraints all immediate;
    raise exception 'Late balanced pair accepted';
  exception when check_violation then null; end;
  begin
    update ledger.postings set amount_minor=1 where user_id=owner_id;
    raise exception 'Updated immutable posting';
  exception when check_violation then null; end;
  begin
    delete from ledger.journal_entries where user_id=owner_id;
    raise exception 'Deleted journal entry';
  exception when check_violation then null; end;
end;
$$;

-- Exercise the client role, including a missing identity.
set local role authenticated;
do $$
begin
  if exists(select from api.profiles) then raise exception 'Null subject saw profiles'; end if;
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
  if (select count(*) from api.profiles) <> 1 or exists(select from api.profiles where user_id<>auth.uid())
    then raise exception 'Owner isolation failed'; end if;
  begin
    update api.profiles set locale='en-PH';
    raise exception 'Direct profile mutation';
  exception when insufficient_privilege then null; end;
end;
$$;
set local role anon;
do $$
begin
  begin
    perform 1 from api.profiles;
    raise exception 'Anonymous profile access';
  exception when insufficient_privilege then null; end;
end;
$$;
rollback;
