-- PostgreSQL 17. Only api is exposed to PostgREST.
create schema api;
create schema ledger;
revoke all on schema api, ledger from public, anon, authenticated, service_role;
alter default privileges in schema api, ledger revoke execute on functions from public;

create table ledger.profiles (
  user_id uuid primary key references auth.users(id) on delete restrict,
  currency text not null default 'PHP' check (currency = 'PHP'),
  minor_digits smallint not null default 2 check (minor_digits = 2),
  locale text not null default 'en-PH' check (locale = 'en-PH'),
  time_zone text not null default 'Asia/Manila' check (time_zone = 'Asia/Manila'),
  created_at timestamptz not null default now(),
  unique (user_id, currency)
);

-- Phase 2 needs posting targets. User wallet metadata and commands follow in Phase 3.
create table ledger.accounts (
  user_id uuid not null,
  id uuid not null default gen_random_uuid(),
  currency text not null default 'PHP',
  class text not null check (class in ('asset','liability','equity','income','expense')),
  system_purpose text,
  primary key (user_id, id),
  foreign key (user_id,currency) references ledger.profiles(user_id,currency),
  unique (user_id, system_purpose),
  check (case class
    when 'equity' then system_purpose is not null and system_purpose in ('opening','adjustment')
    when 'income' then system_purpose is not distinct from 'income'
    when 'expense' then system_purpose is not distinct from 'expense'
    else system_purpose is null end)
);

create table ledger.transactions (
  user_id uuid not null references ledger.profiles(user_id),
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table ledger.journal_entries (
  user_id uuid not null,
  id uuid not null default gen_random_uuid(),
  transaction_id uuid not null,
  revision integer not null check (revision > 0),
  effective_date date not null check (isfinite(effective_date)),
  recorded_at timestamptz not null default now(),
  currency text not null default 'PHP',
  line_count integer not null check (line_count between 2 and 1000),
  primary key (user_id, id),
  unique (user_id, transaction_id, revision),
  foreign key (user_id, transaction_id) references ledger.transactions(user_id, id),
  foreign key (user_id, currency) references ledger.profiles(user_id, currency)
);
create index entries_by_date on ledger.journal_entries(user_id, effective_date, id);

create table ledger.postings (
  user_id uuid not null,
  entry_id uuid not null,
  line_no integer not null check (line_no > 0),
  account_id uuid not null,
  amount_minor bigint not null check (amount_minor <> 0 and amount_minor > '-9223372036854775808'::bigint),
  primary key (user_id, entry_id, line_no),
  foreign key (user_id, entry_id) references ledger.journal_entries(user_id, id),
  foreign key (user_id, account_id) references ledger.accounts(user_id, id)
);
create index postings_by_account on ledger.postings(user_id, account_id, entry_id);

-- Check headers too, so an empty journal entry cannot be committed. The declared
-- count seals a balanced entry against later appends, even balanced pairs.
create function ledger.check_entry() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  target uuid;
  expected integer;
  actual bigint;
  total numeric;
begin
  if tg_table_name = 'journal_entries' then
    target := new.id;
  else
    target := new.entry_id;
  end if;

  select line_count into strict expected from ledger.journal_entries
    where user_id = new.user_id and id = target;
  select count(*), sum(amount_minor) into actual, total from ledger.postings
    where user_id = new.user_id and entry_id = target;
  if actual <> expected or total is distinct from 0::numeric then
    raise exception 'Journal requires the declared number of balanced lines' using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger balanced_header after insert on ledger.journal_entries
  deferrable initially deferred for each row execute function ledger.check_entry();
create constraint trigger balanced_lines after insert on ledger.postings
  deferrable initially deferred for each row execute function ledger.check_entry();

create function ledger.reject_change() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  raise exception 'Posted records are immutable' using errcode = '23514';
end;
$$;
create trigger immutable_headers before update or delete on ledger.journal_entries
  for each row execute function ledger.reject_change();
create trigger immutable_lines before update or delete on ledger.postings
  for each row execute function ledger.reject_change();

-- Explicit grants and RLS are separate barriers. Only the profile is readable
-- by the client. Later commands must scope their reads and writes by auth.uid().
do $$
declare relation regclass;
begin
  foreach relation in array array['ledger.profiles'::regclass, 'ledger.accounts'::regclass,
      'ledger.transactions'::regclass, 'ledger.journal_entries'::regclass, 'ledger.postings'::regclass]
  loop
    execute format('alter table %s enable row level security', relation);
    execute format('create policy read_own on %s for select to authenticated using (user_id = (select auth.uid()))', relation);
  end loop;
end;
$$;
revoke all on all tables in schema ledger from public, anon, authenticated, service_role;
grant usage on schema api, ledger to authenticated;
grant select on ledger.profiles to authenticated;
create view api.profiles with (security_invoker = true) as
  select user_id, currency, minor_digits, locale, time_zone from ledger.profiles;
revoke all on api.profiles from public, anon, service_role;
grant select on api.profiles to authenticated;

-- Bootstrap is invoked only by the Auth insert trigger. Its non-login owner has
-- no read, update, delete or general journal privileges. Ignore user metadata.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'money_profile_creator') then
    create role money_profile_creator nologin noinherit nobypassrls;
  end if;
end;
$$;
grant money_profile_creator to postgres;
grant usage, create on schema ledger to money_profile_creator;
grant insert (user_id) on ledger.profiles to money_profile_creator;
grant insert (user_id, class, system_purpose) on ledger.accounts to money_profile_creator;
create policy bootstrap_profile on ledger.profiles for insert to money_profile_creator with check (true);
create policy bootstrap_system on ledger.accounts for insert to money_profile_creator
  with check (system_purpose is not null);

create function ledger.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into ledger.profiles (user_id) values (new.id);
  insert into ledger.accounts (user_id, class, system_purpose) values
    (new.id,'income','income'), (new.id,'expense','expense'),
    (new.id,'equity','opening'), (new.id,'equity','adjustment');
  return new;
end;
$$;
revoke all on all functions in schema ledger from public, anon, authenticated, service_role;
create trigger money_profile_created after insert on auth.users
  for each row execute function ledger.create_profile();
alter function ledger.create_profile() owner to money_profile_creator;
revoke create on schema ledger from money_profile_creator;
