-- Run after an approved overview migration. Return configuration counts only.
select
  (select count(*) from pg_proc p where p.pronamespace='api'::regnamespace
    and p.proname in ('overview','overview_detail','personal_export') and not p.prosecdef and p.provolatile='s'
    and has_function_privilege('authenticated',p.oid,'execute')
    and not has_function_privilege('anon',p.oid,'execute')) as guarded_reads,
  (select count(*) from pg_proc p join pg_roles r on r.oid=p.proowner
    where p.pronamespace='ledger'::regnamespace and p.proname in ('overview','overview_detail','personal_export')
    and p.prosecdef and p.provolatile='s' and r.rolname='money_overview_reader'
    and not r.rolcanlogin and not r.rolbypassrls) as scoped_reads,
  (select count(*) from pg_policy p join pg_class c on c.oid=p.polrelid
    where c.relnamespace='ledger'::regnamespace and c.relrowsecurity and p.polname='overview_read') as scoped_policies,
  (select count(*) from pg_class c where c.relnamespace='ledger'::regnamespace and c.relkind='r'
    and (has_table_privilege('money_overview_reader',c.oid,'insert,update,delete,truncate')
      or has_any_column_privilege('money_overview_reader',c.oid,'insert,update'))) as write_grants,
  not has_function_privilege('authenticated','ledger.overview_positions(uuid,date)','execute')
    and not has_function_privilege('authenticated','ledger.overview_income_expense(uuid,date,date)','execute')
    and not has_function_privilege('authenticated','ledger.overview_cash(uuid,date,date)','execute') as private_helpers;
