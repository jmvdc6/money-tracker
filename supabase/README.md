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
begin
  if exists(select 1 from auth.users) then
    raise exception 'Use an empty disposable stack';
  end if;
  insert into auth.users(id) values (owner_id),(gen_random_uuid());
  perform set_config('request.jwt.claim.sub',(select user_id::text from ledger.profiles order by 1 limit 1),true);
end;
$$;
set local role authenticated;
select api.wallet_command(gen_random_uuid(),
  '{"action":"create","kind":"cash","name":"Fixture","available":true,"amount":"15000","date":"2025-01-01"}') is not null;
select api.label_command(gen_random_uuid(),
  '{"action":"create","kind":"tag","name":"Fixture tag","position":0}') is not null;
select api.activity_command(gen_random_uuid(),jsonb_build_object(
    'action','create','kind','expense','amount','1000','date','2025-01-02','note','Restore fixture',
    'walletId',api.wallet_list()->0->>'id',
    'parts',jsonb_build_array(jsonb_build_object('amount','1000','labelId',
      (select value->>'id' from jsonb_array_elements(api.label_list()) where value->>'name'='Transport'))),
    'tags',jsonb_build_array(
      (select value->>'id' from jsonb_array_elements(api.label_list()) where value->>'name'='Fixture tag'))
)) is not null;
select api.budget_command(gen_random_uuid(),jsonb_build_object(
    'action','create','kind','monthly','name','Restore budget','start','2025-01-01','end','2025-02-01',
    'limit','1500','warning',80,'labels',jsonb_build_array(
      (select value->>'id' from jsonb_array_elements(api.label_list()) where value->>'name'='Transport'))
)) is not null;
select api.savings_command(gen_random_uuid(),jsonb_build_object(
    'action','reserve','id',api.savings_command(gen_random_uuid(),
      '{"action":"create","name":"Restore goal","target":"20000"}'),
    'walletId',api.wallet_list()->0->>'id','amount','7500'
)) is not null;
do $$
declare
  schedule uuid;
  occurrence uuid;
  payment uuid := (api.activity_list('{}')->'rows'->0->>'id')::uuid;
begin
  schedule := api.bill_command(gen_random_uuid(),jsonb_build_object(
    'action','create','kind','expense','category','subscription','name','Restore transit bill',
    'amount','1000','walletId',api.wallet_list()->0->>'id','anchor','2025-01-02',
    'cadence','once','step',1,'weekdays','[]'::jsonb,'auto',false,
    'labelId',(select value->>'id' from jsonb_array_elements(api.label_list()) where value->>'name'='Transport')));
  occurrence := (api.bill_detail(schedule)->'rows'->0->>'id')::uuid;
  perform api.bill_command(gen_random_uuid(),jsonb_build_object('action','match','id',schedule,
    'occurrenceId',occurrence,'version',1,'activityId',payment));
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
alter function ledger.seed_categories() owner to money_profile_creator;
revoke create on schema ledger from money_profile_creator;
grant create on schema ledger to money_wallet_writer;
alter function ledger.wallet_read(uuid) owner to money_wallet_writer;
alter function ledger.wallet_command(uuid,jsonb) owner to money_wallet_writer;
alter function ledger.lock_activity_wallets(uuid[]) owner to money_wallet_writer;
revoke create on schema ledger from money_wallet_writer;
grant create on schema ledger to money_label_writer;
alter function ledger.label_command(uuid,jsonb) owner to money_label_writer;
alter function ledger.list_labels() owner to money_label_writer;
revoke create on schema ledger from money_label_writer;
grant create on schema ledger to money_activity_writer;
alter function ledger.activity_command(uuid,jsonb) owner to money_activity_writer;
alter function ledger.activity_list(jsonb) owner to money_activity_writer;
alter function ledger.activity_detail(uuid) owner to money_activity_writer;
revoke create on schema ledger from money_activity_writer;
grant create on schema ledger to money_overview_reader;
alter function ledger.overview(date) owner to money_overview_reader;
alter function ledger.overview_detail(date,text,uuid,text,integer) owner to money_overview_reader;
alter function ledger.personal_export() owner to money_overview_reader;
revoke create on schema ledger from money_overview_reader;
grant create on schema ledger to money_budget_writer;
alter function ledger.budget_command(uuid,jsonb) owner to money_budget_writer;
alter function ledger.list_budgets(integer,text) owner to money_budget_writer;
alter function ledger.budget_detail(uuid,integer) owner to money_budget_writer;
revoke create on schema ledger from money_budget_writer;
grant create on schema ledger to money_savings_writer;
alter function ledger.savings_command(uuid,jsonb) owner to money_savings_writer;
alter function ledger.savings_list(boolean,integer) owner to money_savings_writer;
alter function ledger.savings_detail(uuid,integer,uuid) owner to money_savings_writer;
alter function ledger.savings_wallets() owner to money_savings_writer;
alter function ledger.protect_savings_transfer() owner to money_savings_writer;
revoke create on schema ledger from money_savings_writer;
grant create on schema ledger to money_bill_writer;
alter function ledger.bill_command(uuid,jsonb) owner to money_bill_writer;
alter function ledger.bill_list(text,integer) owner to money_bill_writer;
alter function ledger.bill_detail(uuid,uuid,integer) owner to money_bill_writer;
alter function ledger.bill_sync() owner to money_bill_writer;
alter function ledger.protect_bill_payment() owner to money_bill_writer;
revoke create on schema ledger from money_bill_writer;
create trigger money_profile_created after insert on auth.users
  for each row execute function ledger.create_profile();
create trigger money_profile_seed_categories after insert on auth.users
  for each row execute function ledger.seed_categories();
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
select count(*) from ledger.wallet_receipts;
select count(*) from pg_proc where pronamespace='ledger'::regnamespace and prosecdef and proowner='money_wallet_writer'::regrole;
select count(*) from ledger.label_receipts;
select count(*) from pg_proc where pronamespace='ledger'::regnamespace and prosecdef and proowner='money_label_writer'::regrole;
select label_name,root_name from ledger.posting_categories;
select label_name from ledger.entry_tags;
select count(*) from ledger.activity_receipts;
select count(*) from pg_proc where pronamespace='ledger'::regnamespace and prosecdef and proowner='money_activity_writer'::regrole;
begin;
select set_config('request.jwt.claim.sub',(select user_id::text from ledger.profiles order by 1 limit 1),true) is not null;
set local role authenticated;
select count(*) from api.profiles;
select jsonb_array_length(api.wallet_list()),api.wallet_list()->0->>'balance';
select jsonb_array_length(api.label_list());
select api.activity_list('{}')->>'count';
select api.activity_detail((api.activity_list('{}')->'rows'->0->>'id')::uuid)->'current'->'payload'->>'amount';
select api.overview('2025-01-01')->>'available',api.overview('2025-01-01')->>'expenses';
select api.overview_detail('2025-01-01','expenses')->>'total';
select api.personal_export()->'counts';
select api.budget_list(0,'past')->'rows'->0->>'spent';
select api.budget_detail((api.budget_list(0,'past')->'rows'->0->>'id')::uuid,0)->'revisions';
select api.savings_detail((api.savings_list(false,0)->'rows'->0->>'id')::uuid,0);
select api.savings_wallets();
select api.bill_detail((api.bill_list('schedules',0)->'schedules'->0->>'id')::uuid);
rollback;
SQL
psql -XqAt -v ON_ERROR_STOP=1 "$db" -f "$work/check.sql" > "$work/before"
psql -XqAt -v ON_ERROR_STOP=1 "$restored" -f "$work/check.sql" > "$work/after"
cmp "$work/before" "$work/after"
printf 'Matched. Inspect results in %s/after for %s\n' "$work" "$dest"
```

Require identical results, zero net postings, matching per-account totals, 28 tables with RLS and the restricted function owners. The fixture owner should see one profile, a 14,000-centavo wallet, one 1,000-centavo expense and ten labels. Verify the original category group, tag snapshot, overview, spending drill, export counts and the restored budget's 1,000 centavos of spending against its 1,500-centavo limit. Verify the restored goal reserves 7,500 centavos against the existing 14,000-centavo wallet balance. Verify the restored transit bill has one matched payment and the original ledger expense. Dispose of the test environment and its scratch data after review.

This rehearsal excludes passwords, sessions, hosted Auth recovery and cross-cluster role creation. Before any real migration, follow the [operational backup policy](../docs/planning/assurance.md#portability-backup-and-recovery). Verify the separate project, assigned operator, identity recovery path, checksums and encrypted off-site storage. Keep all backups and extracted SQL outside the repository and CI.
