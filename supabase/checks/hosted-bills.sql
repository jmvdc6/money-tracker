-- Read-only integrity checks for the dedicated project after approval.
do $$
begin
  if (select count(*) from pg_class c where c.relnamespace='ledger'::regnamespace
    and c.relname in ('bill_schedules','bill_rules','bill_occurrences','bill_payments','bill_receipts')
    and c.relrowsecurity
    and not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    and not has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    and not has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))<>5
    or (select count(*) from pg_proc p where p.pronamespace='api'::regnamespace
      and p.proname in ('bill_list','bill_detail','bill_command','bill_sync') and not p.prosecdef
      and has_function_privilege('authenticated',p.oid,'EXECUTE')
      and not has_function_privilege('anon',p.oid,'EXECUTE')
      and not has_function_privilege('service_role',p.oid,'EXECUTE'))<>4
    or not exists(select from pg_roles where rolname='money_bill_writer'
      and not rolcanlogin and not rolbypassrls and not rolcreaterole and not rolinherit) then
    raise exception 'Unexpected Bills RLS, RPC or role privileges';
  end if;
  if exists(select from pg_class c where c.relnamespace='ledger'::regnamespace
    and c.relname in ('transactions','accounts','wallets','journal_entries','postings','activity','activity_events','bill_payments')
    and (has_table_privilege('money_bill_writer',c.oid,case when c.relname='bill_payments'
      then 'UPDATE,DELETE,TRUNCATE' else 'INSERT,UPDATE,DELETE,TRUNCATE' end)
      or has_any_column_privilege('money_bill_writer',c.oid,'UPDATE'))) then
    raise exception 'Bills writer can overwrite a payment or write directly to the ledger';
  end if;
  if exists(select from ledger.bill_payments p join ledger.activity a on a.user_id=p.user_id and a.id=p.activity_id
    where not a.voided group by p.user_id,p.occurrence_id having count(*)>1)
    or exists(select from ledger.bill_payments p
      join ledger.bill_occurrences o on o.user_id=p.user_id and o.id=p.occurrence_id
      join ledger.activity a on a.user_id=p.user_id and a.id=p.activity_id
      join ledger.activity_events e on e.user_id=a.user_id and e.entry_id=a.current_entry_id
      where not a.voided and (o.state<>'pending' or not ledger.bill_matches(o.template,e.payload))) then
    raise exception 'Multiple or mismatched live payments';
  end if;
  if exists (
    with expected as (
      select s.user_id,s.id as schedule_id,ids.wallet_id::uuid from ledger.bill_schedules s
      join ledger.bill_rules r on r.user_id=s.user_id and r.schedule_id=s.id and r.revision=s.revision
      cross join lateral (values (r.template->>'walletId'),(r.template->>'destinationId')) ids(wallet_id)
      where s.state='active' and ids.wallet_id is not null
    ), actual as (
      select l.user_id,l.schedule_id,l.wallet_id from ledger.wallet_schedule_links l
      join ledger.bill_schedules s on s.user_id=l.user_id and s.id=l.schedule_id
    )
    (select * from expected except select * from actual)
    union all (select * from actual except select * from expected)
  ) then raise exception 'Active wallet schedule guards differ from the current schedules'; end if;
end;
$$;
