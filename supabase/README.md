# Local Supabase and recovery

Use a fresh working directory with no linked project, production data or real identities. See the [setup guide](../README.md#local-setup). The [configuration](config.jsonc) enables Auth, Mailpit and the API schema. Service versions are pinned in supabase.lock. The pnpm lockfile pins the CLI and JS dependencies.

## Daily use

- Run `pnpm local:start` to start the stack and generate .env.local. The first start downloads services and applies ordered migrations. Check runtime compatibility, network access and available disk if startup fails. Inspect CLI diagnostics privately. Stack status can reveal privileged credentials.
- If the stack is already running, `pnpm local:env` refreshes its generated file. It refuses to overwrite a user-managed file. If managing your own file, set both public values in [.env.example](../.env.example) and the local `MAILPIT_URL` for browser tests. Never redirect the entire status output into an environment file. Keep the inbox private.
- For a migration, review its forward repair plan, then apply it to a disposable local stack with `pnpm exec supabase migration up`. Rebuild separately in a fresh checkout. Do not reset a working database. Run `pnpm test:db` with psql on PATH. The [SQL checks](tests/core.sql) roll back their fixtures.
- Run `pnpm db:types`, review the diff in [database.types.ts](../src/lib/database.types.ts), then run `pnpm db:types:check`. Rebuild the client before Playwright. Browser fixtures persist while this stack exists.
- Stop services with `pnpm local:stop`. No remote command is required.

## Synthetic backup and restore rehearsal

Use a private disposable environment with Bash and PostgreSQL 17 client tools on PATH, including pg_dump, pg_restore, createdb and psql. The native runtime includes these binaries in its versioned Postgres bin directory. Never enable shell tracing. Start a fresh, empty local stack in a separate checkout. Pause test writes throughout. Run from the repository root.

The first block creates synthetic fixtures in the empty local stack and captures application schemas, the identity helper and user IDs. The second restores to a new database on the same disposable cluster so the roles already exist. It provides only a minimal Auth table. Restore the trigger on that table explicitly because the dump excludes Auth. Transfer the function back to its restricted owner in the same transaction. Stop on any error.

```bash
set -euo pipefail
umask 077
work=$(mktemp -d)
db=$(pnpm exec supabase stack status --env | sed -n "s/^DB_URL='\\(.*\\)'$/\\1/p")
[[ "$db" =~ ^postgresql://[^@]+@127\.0\.0\.1:[0-9]+/postgres$ ]]
psql -Xq -1 -v ON_ERROR_STOP=1 "$db" <<'SQL'
do $$
declare
  owner_id uuid := gen_random_uuid();
  tx uuid;
  entry uuid;
begin
  if exists(select 1 from auth.users) then
    raise exception 'Use an empty disposable stack';
  end if;
  insert into auth.users(id) values (owner_id),(gen_random_uuid());
  insert into ledger.transactions(user_id) values(owner_id) returning id into tx;
  insert into ledger.journal_entries(user_id,transaction_id,revision,effective_date,line_count)
    values(owner_id,tx,1,current_date,2) returning id into entry;
  insert into ledger.postings(user_id,entry_id,line_no,account_id,amount_minor)
    select owner_id,entry,case system_purpose when 'expense' then 1 else 2 end,id,
      case system_purpose when 'expense' then 15000 else -15000 end
    from ledger.accounts where user_id=owner_id and system_purpose in ('income','expense');
end;
$$;
SQL
pg_dump -Fc -n api -n ledger --file="$work/fixture.dump" "$db"
psql -XAt "$db" -c "select pg_get_functiondef('auth.uid()'::regprocedure)" > "$work/uid.sql"
psql -XAt "$db" -c 'select user_id from ledger.profiles order by 1' > "$work/users"
```

```bash
dest="mt_rehearsal_${RANDOM}_${RANDOM}"
createdb --maintenance-db="$db" "$dest"
restored="${db%/*}/$dest"
psql -Xq -v ON_ERROR_STOP=1 "$restored" \
  -c 'create schema auth; create table auth.users(id uuid primary key); grant usage on schema auth to authenticated;' \
  -f "$work/uid.sql" -c '\copy auth.users(id) from stdin' < "$work/users"
pg_restore --no-owner --file="$work/restore.sql" "$work/fixture.dump"
cat >> "$work/restore.sql" <<'SQL'
grant create on schema ledger to money_profile_creator;
alter function ledger.create_profile() owner to money_profile_creator;
revoke create on schema ledger from money_profile_creator;
create trigger money_profile_created after insert on auth.users
  for each row execute function ledger.create_profile();
SQL
psql -Xq -1 -v ON_ERROR_STOP=1 "$restored" -f "$work/restore.sql"
```

Compare the source and restored database in the same shell.

```bash
cat > "$work/check.sql" <<'SQL'
select count(*) from ledger.profiles;
select count(*) from ledger.accounts;
select count(*) from ledger.transactions;
select count(*) from ledger.journal_entries;
select count(*), sum(amount_minor), sum(abs(amount_minor)) from ledger.postings;
select user_id, account_id, sum(amount_minor) from ledger.postings group by 1,2 order by 1,2;
select count(*) from pg_class where relnamespace='ledger'::regnamespace and relkind='r' and relrowsecurity;
select pg_get_userbyid(proowner) from pg_proc where pronamespace='ledger'::regnamespace and proname='create_profile';
begin;
select set_config('request.jwt.claim.sub',(select user_id::text from ledger.profiles order by 1 limit 1),true) is not null;
set local role authenticated;
select count(*) from api.profiles;
rollback;
SQL
psql -XqAt -v ON_ERROR_STOP=1 "$db" -f "$work/check.sql" > "$work/before"
psql -XqAt -v ON_ERROR_STOP=1 "$restored" -f "$work/check.sql" > "$work/after"
cmp "$work/before" "$work/after"
printf 'Matched. Inspect results in %s/after for %s\n' "$work" "$dest"
```

Require identical results, zero net postings, matching per-account totals, five tables with RLS, the restricted function owner, a present subject and exactly one visible profile. The Phase 2 drill used two synthetic users and one entry with +15,000 and −15,000 centavos. Dispose of the test environment and its scratch data after review.

This rehearsal excludes passwords, sessions, hosted Auth recovery and cross-cluster role creation. Before any real migration, follow the [operational backup policy](../docs/planning/assurance.md#portability-backup-and-recovery). Verify the separate project, assigned operator, identity recovery path, checksums and encrypted off-site storage. Keep all backups and extracted SQL outside the repository and CI.
