-- Run read-only after the migration on the verified Money Tracker project.
do $$
begin
  if (select count(*) from pg_class c where c.relnamespace='ledger'::regnamespace
    and c.relname in ('savings_goals','savings_allocations','savings_receipts')
    and c.relrowsecurity
    and not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    and not has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    and not has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))<>3 then
    raise exception 'Savings RLS or private table grants differ from the expected schema';
  end if;
  if (select count(*) from pg_proc p where p.pronamespace='api'::regnamespace
    and p.proname in ('savings_list','savings_detail','savings_wallets','savings_command') and not p.prosecdef
    and has_function_privilege('authenticated',p.oid,'EXECUTE')
    and not has_function_privilege('anon',p.oid,'EXECUTE')
    and not has_function_privilege('service_role',p.oid,'EXECUTE'))<>4
    or not exists(select from pg_roles r where r.rolname='money_savings_writer'
       and not r.rolcanlogin and not r.rolbypassrls and not r.rolinherit) then
    raise exception 'Unexpected Savings function or role grants';
  end if;
  if exists(select from pg_class c where c.relnamespace='ledger'::regnamespace
    and c.relname in ('accounts','wallets','transactions','journal_entries','postings','activity_events','activity')
    and (has_table_privilege('money_savings_writer',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')
      or has_any_column_privilege('money_savings_writer',c.oid,'INSERT,UPDATE')))
    or has_table_privilege('money_savings_writer','ledger.savings_allocations','UPDATE,DELETE,TRUNCATE') then
    raise exception 'Savings writer has financial or allocation overwrite privileges';
  end if;
  if exists(select from ledger.savings_allocations r join ledger.savings_allocations c
    on c.user_id=r.user_id and c.id=r.release_of
    group by c.user_id,c.id,c.amount_minor
    having c.amount_minor<=0 or c.amount_minor+sum(r.amount_minor)<0) then
    raise exception 'Invalid savings release total';
  end if;
  if exists(select from ledger.savings_goals g join ledger.savings_allocations a
    on a.user_id=g.user_id and a.goal_id=g.id where g.archived_at is not null
    group by g.user_id,g.id having sum(a.amount_minor)<>0) then
    raise exception 'Archived savings goal has reserved funds';
  end if;
  if exists(select from ledger.savings_allocations a join ledger.activity t on t.user_id=a.user_id and t.id=a.transfer_id
    join ledger.activity_events e on e.user_id=t.user_id and e.entry_id=t.current_entry_id
    where a.amount_minor+coalesce((select sum(r.amount_minor) from ledger.savings_allocations r
      where r.user_id=a.user_id and r.release_of=a.id),0)>0
    and (t.kind<>'transfer' or t.voided or (e.payload->>'destinationId')::uuid is distinct from a.wallet_id
      or (e.payload->>'amount')::numeric is distinct from a.amount_minor::numeric)) then
    raise exception 'An active savings link does not match its transfer';
  end if;
end;
$$;
