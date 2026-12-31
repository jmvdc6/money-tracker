-- Wallets use their own ledger account. No opening or current amount is cached.
create role money_wallet_writer nologin noinherit nobypassrls;
grant money_wallet_writer to postgres;
grant usage on schema auth, ledger to money_wallet_writer;
grant execute on function auth.uid() to money_wallet_writer;

create table ledger.wallet_types (
  user_id uuid not null references ledger.profiles(user_id),
  label text not null check (length(label) between 1 and 40 and label=btrim(label) and label !~ '[[:cntrl:]]'),
  class text not null check (class in ('asset','liability')),
  primary key(user_id,label)
);
create unique index unique_type_name on ledger.wallet_types(user_id,lower(label));

create table ledger.wallets (
  user_id uuid not null,
  id uuid not null,
  name text not null check (length(name) between 1 and 60 and name=btrim(name) and name !~ '[[:cntrl:]]'),
  kind text not null check (kind in ('cash','bank','e_wallet','savings','credit_card','time_deposit','investment','custom')),
  custom_type text,
  group_name text check (length(group_name) between 1 and 40 and group_name=btrim(group_name) and group_name !~ '[[:cntrl:]]'),
  available boolean not null,
  opened_on date not null check (isfinite(opened_on)),
  archived_at timestamptz,
  version integer not null default 1 check (version>0),
  primary key(user_id,id),
  foreign key(user_id,id) references ledger.accounts(user_id,id),
  foreign key(user_id,custom_type) references ledger.wallet_types(user_id,label),
  check ((kind='custom')=(custom_type is not null)),
  check (not available or kind in ('cash','bank','e_wallet','savings','custom'))
);
create unique index unique_wallet_name on ledger.wallets(user_id,lower(name));

-- One reference per active schedule. The scheduling module will maintain these
-- links under the same wallet row lock before enabling a scheduled payment.
create table ledger.wallet_schedule_links (
  user_id uuid not null,
  wallet_id uuid not null,
  schedule_id uuid not null,
  primary key(user_id,wallet_id,schedule_id),
  foreign key(user_id,wallet_id) references ledger.wallets(user_id,id)
);
create table ledger.wallet_receipts (
  user_id uuid not null,
  operation_id uuid not null,
  fingerprint bytea not null,
  wallet_id uuid not null,
  recorded_at timestamptz not null default now(),
  primary key(user_id,operation_id),
  foreign key(user_id,wallet_id) references ledger.wallets(user_id,id)
);
alter table ledger.transactions add column purpose text
  check (purpose in ('opening','adjustment'));

do $$
declare t regclass;
begin
  foreach t in array array['ledger.wallets'::regclass,'ledger.wallet_types'::regclass,
    'ledger.wallet_receipts'::regclass,'ledger.wallet_schedule_links'::regclass]
  loop
    execute format('alter table %s enable row level security',t);
    execute format('revoke all on %s from public, anon, authenticated, service_role',t);
  end loop;
  foreach t in array array['ledger.wallets'::regclass,'ledger.wallet_types'::regclass,
    'ledger.wallet_receipts'::regclass,'ledger.wallet_schedule_links'::regclass,
    'ledger.accounts'::regclass,'ledger.transactions'::regclass,
    'ledger.journal_entries'::regclass,'ledger.postings'::regclass]
  loop
    execute format('grant select on %s to money_wallet_writer',t);
    execute format('create policy wallet_read on %s for select to money_wallet_writer using (user_id=(select auth.uid()))',t);
    if t <> 'ledger.wallet_schedule_links'::regclass then
      execute format('grant insert on %s to money_wallet_writer',t);
      execute format('create policy wallet_insert on %s for insert to money_wallet_writer with check (user_id=(select auth.uid()))',t);
    end if;
  end loop;
end;
$$;
grant update(name,group_name,available,version,archived_at) on ledger.wallets to money_wallet_writer;
create policy wallet_update on ledger.wallets for update to money_wallet_writer
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create function ledger.wallet_command(operation uuid, request jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  action text := request->>'action';
  signature bytea := sha256(convert_to(request::text,'UTF8'));
  prior ledger.wallet_receipts;
  wallet ledger.wallets;
  label text := btrim(request->>'name');
  bucket text := nullif(btrim(request->>'group'),'');
  kind text := request->>'kind';
  custom_label text := nullif(btrim(request->>'customType'),'');
  category text;
  included boolean;
  event_date date;
  amount bigint;
  equity uuid;
  tx uuid;
  entry uuid;
begin
  if owner_id is null or operation is null or action is null or
     action not in ('create','edit','correct','archive','restore') then
    raise exception 'Invalid wallet command' using errcode='22023';
  end if;

  -- Serialize identical operation IDs before checking for a replay.
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text || operation::text,0));
  select * into prior from ledger.wallet_receipts r
    where r.user_id=owner_id and r.operation_id=operation;
  if found then
    if prior.fingerprint <> signature then raise exception 'Operation already used' using errcode='22023'; end if;
    return prior.wallet_id;
  end if;

  if action in ('create','edit') then
    if jsonb_typeof(request->'name') is distinct from 'string' or
       jsonb_typeof(request->'available') is distinct from 'boolean' or
       (request ? 'group' and jsonb_typeof(request->'group') <> 'string') then
      raise exception 'Invalid wallet details' using errcode='22023';
    end if;
    included := (request->>'available')::boolean;
  end if;

  if action in ('create','correct') then
    if jsonb_typeof(request->'amount') is distinct from 'string' or
       request->>'amount' !~ '^-?(0|[1-9][0-9]{0,18})$' or
       (request->>'date') is null or request->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Invalid amount or date' using errcode='22023';
    end if;
    amount := (request->>'amount')::bigint;
    event_date := (request->>'date')::date;
    if event_date > (now() at time zone 'Asia/Manila')::date then
      raise exception 'Future date' using errcode='22023';
    end if;
  end if;

  if action='create' then
    if kind='custom' then
      category := request->>'class';
      if jsonb_typeof(request->'customType') is distinct from 'string' or custom_label is null
        or lower(custom_label) in ('cash','bank','e-wallet','savings','credit card','time deposit','investment') then
        raise exception 'Invalid type' using errcode='22023';
      end if;
      insert into ledger.wallet_types(user_id,label,class) values(owner_id,custom_label,category)
        on conflict do nothing;
      if not exists(select from ledger.wallet_types t where t.user_id=owner_id
        and t.label=custom_label and t.class=category) then
        raise exception 'Type conflict' using errcode='22023';
      end if;
    else
      category := case when kind='credit_card' then 'liability' else 'asset' end;
    end if;
    if category='liability' and (included or amount>0) then
      raise exception 'Invalid opening debt' using errcode='22023';
    end if;
    insert into ledger.accounts(user_id,class) values(owner_id,category) returning id into wallet.id;
    insert into ledger.wallets(user_id,id,name,kind,custom_type,group_name,available,opened_on)
      values(owner_id,wallet.id,label,kind,custom_label,bucket,included,event_date)
      returning * into wallet;
  else
    select * into wallet from ledger.wallets w where w.user_id=owner_id and w.id=(request->>'id')::uuid for update;
    if not found then raise exception 'Wallet unavailable' using errcode='P0002'; end if;
    if wallet.version is distinct from (request->>'version')::integer or
      (wallet.archived_at is not null) <> (action='restore') then
      raise exception 'Wallet changed' using errcode='40001';
    end if;
    if action='archive' then
      if (select coalesce(sum(amount_minor),0) from ledger.postings where user_id=owner_id and account_id=wallet.id)<>0 then
        raise exception 'Nonzero balance' using errcode='PT409';
      end if;
      if exists(select from ledger.wallet_schedule_links where user_id=owner_id and wallet_id=wallet.id) then
        raise exception 'Active schedule' using errcode='PT409';
      end if;
    elsif action='correct' then
      if event_date < wallet.opened_on then raise exception 'Before opening' using errcode='22023'; end if;
      -- The requested target is the closing balance on the selected date.
      select amount - coalesce(sum(p.amount_minor),0) into amount
        from ledger.postings p join ledger.journal_entries e on e.user_id=p.user_id and e.id=p.entry_id
        where p.user_id=owner_id and p.account_id=wallet.id and e.effective_date<=event_date;
      if amount=0 then raise exception 'Balance unchanged' using errcode='22023'; end if;
    elsif action='edit' and included and exists(
      select from ledger.accounts a where a.user_id=owner_id and a.id=wallet.id and a.class='liability'
    ) then raise exception 'Cannot include debt' using errcode='22023';
    end if;
    update ledger.wallets w set
      name=case when action='edit' then label else w.name end,
      group_name=case when action='edit' then bucket else w.group_name end,
      available=case when action='edit' then included else w.available end,
      archived_at=case when action='archive' then now() else null end,
      version=w.version+1
      where w.user_id=owner_id and w.id=wallet.id;
  end if;

  if amount<>0 then
    select a.id into strict equity from ledger.accounts a where a.user_id=owner_id
      and a.system_purpose=case when action='create' then 'opening' else 'adjustment' end;
    insert into ledger.transactions(user_id,purpose) values(owner_id,case when action='create' then 'opening' else 'adjustment' end)
      returning id into tx;
    insert into ledger.journal_entries(user_id,transaction_id,revision,effective_date,line_count)
      values(owner_id,tx,1,event_date,2) returning id into entry;
    insert into ledger.postings(user_id,entry_id,line_no,account_id,amount_minor)
      values(owner_id,entry,1,wallet.id,amount),(owner_id,entry,2,equity,-amount);
    -- Run the deferred invoker checks while the writer's scoped reads apply.
    set constraints ledger.balanced_header, ledger.balanced_lines immediate;
    set constraints ledger.balanced_header, ledger.balanced_lines deferred;
  end if;
  insert into ledger.wallet_receipts(user_id,operation_id,fingerprint,wallet_id)
    values(owner_id,operation,signature,wallet.id);
  return wallet.id;
end;
$$;

-- Each projection is owner-scoped. Money leaves PostgreSQL as decimal integer strings.
create function ledger.wallet_read(wallet_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  result jsonb;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if wallet_id is null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',w.id,'name',w.name,'kind',w.kind,'customType',w.custom_type,'class',a.class,
      'group',w.group_name,'available',w.available,'openedOn',w.opened_on,
      'archived',w.archived_at is not null,'version',w.version,
      'scheduled',exists(select from ledger.wallet_schedule_links l where l.user_id=owner_id and l.wallet_id=w.id),
      'balance',(select coalesce(sum(p.amount_minor),0)::text from ledger.postings p
                 where p.user_id=w.user_id and p.account_id=w.id)
    ) order by lower(w.name),w.id),'[]'::jsonb) into result
    from ledger.wallets w join ledger.accounts a on a.user_id=w.user_id and a.id=w.id
    where w.user_id=owner_id;
  else
    if not exists(select from ledger.wallets w where w.user_id=owner_id and w.id=wallet_id)
      then raise exception 'Wallet unavailable' using errcode='P0002'; end if;
    with activity as (
      select e.id,e.effective_date as day,e.recorded_at,t.purpose,p.amount_minor
        from ledger.postings p
        join ledger.journal_entries e on e.user_id=p.user_id and e.id=p.entry_id
        join ledger.transactions t on t.user_id=e.user_id and t.id=e.transaction_id
        where p.user_id=owner_id and p.account_id=wallet_id
    ), dates as (
      select * from activity
      union all
      select w.id,w.opened_on,'-infinity'::timestamptz,'opening',0::bigint
        from ledger.wallets w where w.user_id=owner_id and w.id=wallet_id
        and not exists(select from activity where purpose='opening')
    ), history as (
      select *,sum(amount_minor) over(order by day,recorded_at,id) as closing from dates
    )
    select jsonb_agg(jsonb_build_object('id',id,'date',day,'purpose',purpose,
      'change',amount_minor::text,'balance',closing::text) order by day desc,recorded_at desc,id desc)
      into result from history;
  end if;
  return result;
end;
$$;

create function api.wallet_command(operation uuid, request jsonb) returns uuid
language sql security invoker set search_path = ''
as $$ select ledger.wallet_command(operation,request) $$;
create function api.wallet_list() returns jsonb
language sql stable security invoker set search_path = ''
as $$ select ledger.wallet_read(null) $$;
create function api.wallet_history(wallet_id uuid) returns jsonb
language sql stable security invoker set search_path = ''
as $$ select ledger.wallet_read(wallet_id) $$;

revoke all on function ledger.wallet_command(uuid,jsonb),ledger.wallet_read(uuid),
  api.wallet_command(uuid,jsonb),api.wallet_list(),api.wallet_history(uuid)
  from public,anon,authenticated,service_role;
grant execute on function ledger.wallet_command(uuid,jsonb),ledger.wallet_read(uuid),
  api.wallet_command(uuid,jsonb),api.wallet_list(),api.wallet_history(uuid) to authenticated;
grant create on schema ledger to money_wallet_writer;
alter function ledger.wallet_command(uuid,jsonb) owner to money_wallet_writer;
alter function ledger.wallet_read(uuid) owner to money_wallet_writer;
revoke create on schema ledger from money_wallet_writer;
