-- Read-only. Run only against the verified new Money Tracker project before the first migration.
select
  current_setting('server_version_num')::integer / 10000 as postgres_major,
  current_database() = 'postgres' as expected_database,
  not exists (select from auth.users) as empty_auth,
  not exists (select from pg_namespace where nspname in ('api','ledger')) as schemas_available,
  not exists (select from pg_roles where rolname = 'money_profile_creator') as role_available,
  not exists (
    select from pg_trigger where tgrelid = 'auth.users'::regclass
    and tgname = 'money_profile_created'
  ) as trigger_available,
  not exists (
    select from pg_class where relnamespace = 'public'::regnamespace
      and relkind in ('r','p','v','m','f')
  ) as public_empty,
  has_table_privilege('postgres', 'auth.users', 'trigger') as can_install_trigger,
  has_table_privilege('postgres', 'auth.users', 'references') as can_reference_users,
  (select rolcreaterole from pg_roles where rolname = 'postgres') as can_create_role,
  pg_database_size(current_database()) as database_bytes;
