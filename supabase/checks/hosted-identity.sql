-- Read-only Phase 2 audit. Return counts and booleans only, never identities or balances.
with protected as (
  select c.oid, c.relname, c.relrowsecurity
  from pg_class c where c.relnamespace = 'ledger'::regnamespace
    and c.relname in ('profiles','transactions','accounts','journal_entries','postings')
    and c.relkind = 'r'
), entries as (
  select e.user_id, e.id
  from ledger.journal_entries e left join ledger.postings p
    on p.user_id = e.user_id and p.entry_id = e.id
  group by e.user_id, e.id, e.line_count
  having count(p.line_no) <> e.line_count or sum(p.amount_minor) is distinct from 0
)
select
  (select count(*) from protected where relrowsecurity) as protected_tables,
  (select count(*) from protected t where exists (
    select from pg_policy where polrelid = t.oid and polname = 'read_own'
  )) as ownership_policies,
  not exists (
    select from protected t
    where has_table_privilege('anon',t.oid,'select,insert,update,delete')
      or has_table_privilege('authenticated',t.oid,'insert,update,delete')
      or (t.relname <> 'profiles' and has_table_privilege('authenticated',t.oid,'select'))
  ) as restricted_tables,
  (select 'security_invoker=true' = any(reloptions) from pg_class where oid = 'api.profiles'::regclass)
    and has_table_privilege('authenticated','api.profiles','select')
    and not has_table_privilege('anon','api.profiles','select')
    and not has_table_privilege('authenticated','api.profiles','insert,update,delete')
    as restricted_view,
  (select not rolcanlogin and not rolbypassrls from pg_roles where rolname='money_profile_creator')
    and not has_function_privilege('authenticated','ledger.create_profile()','execute')
    as restricted_creator,
  (select count(*) from pg_trigger
    where tgrelid in ('ledger.journal_entries'::regclass,'ledger.postings'::regclass)
      and tgname in ('balanced_header','balanced_lines','immutable_headers','immutable_lines')
      and tgenabled in ('O','A')) as journal_triggers,
  (select count(*) from entries) as invalid_entries,
  (select count(*) from auth.users u left join ledger.profiles p on p.user_id=u.id
    where p.user_id is null) as missing_profiles,
  (select count(*) from ledger.profiles p where
    (select count(*) from ledger.accounts a where a.user_id = p.user_id
      and a.system_purpose is not null) <> 4) as incomplete_profiles;
