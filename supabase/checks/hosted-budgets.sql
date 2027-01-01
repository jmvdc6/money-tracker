-- Run read-only on the verified Money Tracker project after approved migration.
with private_tables as (
  select c.oid,c.relrowsecurity from pg_class c where c.relnamespace='ledger'::regnamespace
    and c.relname in ('budget_periods','budget_limits','budget_scopes','budget_receipts')
), budget_api as (
  select p.oid from pg_proc p where p.pronamespace='api'::regnamespace
    and p.proname in ('budget_list','budget_detail','budget_command')
)
select
  (select count(*) from private_tables where relrowsecurity
    and not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')
    and not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE')
    and not has_table_privilege('money_budget_writer',oid,'UPDATE,DELETE')) as restricted_budget_tables,
  (select count(*) from budget_api where has_function_privilege('authenticated',oid,'EXECUTE')
    and not has_function_privilege('anon',oid,'EXECUTE')) as guarded_rpc,
  (select count(*) from pg_proc p where p.pronamespace='ledger'::regnamespace and p.prosecdef
    and p.proowner='money_budget_writer'::regrole) as scoped_functions,
  (select count(*) from pg_class c where c.relnamespace='ledger'::regnamespace
    and c.relname in ('accounts','transactions','journal_entries','postings','posting_categories','activity_events','labels')
    and has_table_privilege('money_budget_writer',c.oid,'INSERT,UPDATE,DELETE')) as financial_write_grants,
  (select count(*) from ledger.budget_periods p where
    not exists(select from ledger.budget_scopes s where s.user_id=p.user_id and s.period_id=p.id and s.selected)
    or not exists(select from ledger.budget_limits b where b.user_id=p.user_id and b.period_id=p.id and b.version=1)
  ) as incomplete_periods,
  (select count(*) from ledger.budget_periods p join ledger.budget_periods q
    on q.user_id=p.user_id and q.id>p.id and q.starts_on<p.ends_before and p.starts_on<q.ends_before
    where p.series_id=q.series_id or exists (
      select from ledger.budget_scopes s join ledger.budget_scopes t
        on t.user_id=s.user_id and t.label_id=s.label_id
      where s.user_id=p.user_id and s.period_id=p.id and t.period_id=q.id
    )
  ) as overlapping_periods;
