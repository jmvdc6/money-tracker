-- Run after approval and migration. Return only counts and permission checks.
with reversal_lines as (
  select r.user_id,r.entry_id,r.reverses
  from ledger.activity_events r
  where r.reverses is not null and (
    exists(select from ledger.postings p left join ledger.postings original
      on original.user_id=p.user_id and original.entry_id=r.reverses and original.line_no=p.line_no
      where p.user_id=r.user_id and p.entry_id=r.entry_id
        and (original.amount_minor is distinct from -p.amount_minor or original.account_id is distinct from p.account_id))
    or (select count(*) from ledger.postings p where p.user_id=r.user_id and p.entry_id=r.entry_id)
       <> (select count(*) from ledger.postings p where p.user_id=r.user_id and p.entry_id=r.reverses)
  )
), active_credits as (
  select c.user_id,c.origin_id,c.origin_entry_id,c.origin_line,sum((e.payload->>'amount')::numeric) as credited
  from ledger.activity c join ledger.activity_events e on e.user_id=c.user_id and e.entry_id=c.current_entry_id
  where c.origin_id is not null and not c.voided
  group by c.user_id,c.origin_id,c.origin_entry_id,c.origin_line
)
select
  (select count(*) from pg_class c where c.relnamespace='ledger'::regnamespace
    and c.relname in ('activity','activity_events','activity_receipts')
    and c.relrowsecurity and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete')
    and not has_table_privilege('anon',c.oid,'select,insert,update,delete')) as restricted_activity_tables,
  (select count(*) from pg_proc p where p.pronamespace='api'::regnamespace and not p.prosecdef
    and p.proname in ('activity_command','activity_list','activity_detail')
    and has_function_privilege('authenticated',p.oid,'execute')
    and not has_function_privilege('anon',p.oid,'execute')) as guarded_commands,
  (select count(*) from pg_proc p join pg_roles r on r.oid=p.proowner
    where p.pronamespace='ledger'::regnamespace and p.proname in ('activity_command','activity_list','activity_detail')
      and p.prosecdef and r.rolname='money_activity_writer' and not r.rolcanlogin and not r.rolbypassrls) as scoped_functions,
  (select count(*) from reversal_lines) as invalid_reversals,
  (select count(*) from active_credits c join ledger.activity a on a.user_id=c.user_id and a.id=c.origin_id
    join ledger.postings p on p.user_id=c.user_id and p.entry_id=c.origin_entry_id and p.line_no=c.origin_line
    where a.voided or a.current_entry_id<>c.origin_entry_id or c.credited>p.amount_minor) as invalid_credits;
