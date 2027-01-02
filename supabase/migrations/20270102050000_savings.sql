-- Reservations describe existing assets. Only a move and earmark posts a transfer.
create table ledger.savings_goals (
  user_id uuid not null references ledger.profiles(user_id),
  id uuid not null,
  name text not null check (name=btrim(name) and length(name) between 1 and 64 and name !~ '[[:cntrl:]]'),
  target_minor bigint not null check (target_minor>0),
  due_on date check (due_on between date '0001-01-01' and date '9999-12-31'),
  wallet_id uuid,
  version integer not null default 1 check (version>0),
  archived_at timestamptz,
  primary key (user_id,id),
  foreign key (user_id,wallet_id) references ledger.wallets(user_id,id)
);

create table ledger.savings_allocations (
  user_id uuid not null,
  id uuid not null default gen_random_uuid(),
  goal_id uuid not null,
  wallet_id uuid not null,
  amount_minor bigint not null,
  transfer_id uuid,
  release_of uuid,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (user_id,id),
  unique (user_id,goal_id,wallet_id,id),
  unique (user_id,transfer_id),
  foreign key (user_id,goal_id) references ledger.savings_goals(user_id,id),
  foreign key (user_id,wallet_id) references ledger.wallets(user_id,id),
  foreign key (user_id,transfer_id) references ledger.activity(user_id,id),
  foreign key (user_id,goal_id,wallet_id,release_of)
    references ledger.savings_allocations(user_id,goal_id,wallet_id,id),
  check ((amount_minor>0 and release_of is null)
    or (amount_minor<0 and release_of is not null and transfer_id is null))
);
create index savings_by_wallet on ledger.savings_allocations(user_id,wallet_id);
create index savings_by_goal on ledger.savings_allocations(user_id,goal_id,recorded_at desc,id desc);
create index savings_by_contribution on ledger.savings_allocations(user_id,release_of)
  where release_of is not null;
create trigger keep_savings_allocation before update or delete on ledger.savings_allocations
  for each row execute function ledger.reject_change();

create table ledger.savings_receipts (
  user_id uuid not null,
  operation_id uuid not null,
  fingerprint bytea not null,
  goal_id uuid not null,
  primary key (user_id,operation_id),
  foreign key (user_id,goal_id) references ledger.savings_goals(user_id,id)
);

create role money_savings_writer nologin noinherit nobypassrls;
grant money_savings_writer to postgres;
grant usage on schema ledger to money_savings_writer;
grant execute on function ledger.label_owner(),ledger.activity_amount(jsonb),
  ledger.lock_activity_wallets(uuid[]),ledger.activity_command(uuid,jsonb) to money_savings_writer;

do $$
declare relation regclass;
begin
  foreach relation in array array['ledger.savings_goals'::regclass,
    'ledger.savings_allocations'::regclass,'ledger.savings_receipts'::regclass]
  loop
    execute format('alter table %s enable row level security',relation);
    execute format('revoke all on %s from public,anon,authenticated,service_role',relation);
    execute format('grant select,insert on %s to money_savings_writer',relation);
    execute format('create policy savings_insert on %s for insert to money_savings_writer with check (user_id=(select ledger.label_owner()))',relation);
  end loop;
  foreach relation in array array['ledger.savings_goals'::regclass,'ledger.savings_allocations'::regclass,
    'ledger.savings_receipts'::regclass,'ledger.wallets'::regclass,'ledger.accounts'::regclass,
    'ledger.postings'::regclass,'ledger.journal_entries'::regclass,'ledger.activity_events'::regclass]
  loop
    execute format('grant select on %s to money_savings_writer',relation);
    execute format('create policy savings_read on %s for select to money_savings_writer using (user_id=(select ledger.label_owner()))',relation);
  end loop;
end;
$$;
grant update(name,target_minor,due_on,wallet_id,version,archived_at) on ledger.savings_goals to money_savings_writer;
create policy savings_update on ledger.savings_goals for update to money_savings_writer
  using (user_id=(select ledger.label_owner())) with check (user_id=(select ledger.label_owner()));

create function ledger.savings_positions(owner_id uuid,wallet_filter uuid[]) returns table(
  id uuid,name text,archived boolean,balance numeric,reserved numeric
)
language sql stable security invoker set search_path='' as $$
  select w.id,w.name,w.archived_at is not null,
    coalesce((select sum(p.amount_minor) from ledger.postings p
      where p.user_id=w.user_id and p.account_id=w.id),0),
    coalesce((select sum(s.amount_minor) from ledger.savings_allocations s
      where s.user_id=w.user_id and s.wallet_id=w.id),0)
  from ledger.wallets w join ledger.accounts a on a.user_id=w.user_id and a.id=w.id
  where w.user_id=owner_id and a.class='asset'
    and (wallet_filter is null or w.id=any(wallet_filter))
$$;

create function ledger.savings_remaining(contribution ledger.savings_allocations) returns numeric
language sql stable security invoker set search_path='' as $$
  select contribution.amount_minor+coalesce(sum(r.amount_minor),0)
  from ledger.savings_allocations r
  where r.user_id=contribution.user_id and r.release_of=contribution.id
$$;

create function ledger.savings_command(operation uuid,request jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  action text := request->>'action';
  signature bytea := sha256(convert_to(request::text,'UTF8'));
  receipt ledger.savings_receipts;
  goal ledger.savings_goals;
  contribution ledger.savings_allocations;
  amount bigint;
  destination_id uuid;
  source_id uuid;
  transfer uuid;
  positions record;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if operation is null or jsonb_typeof(request) is distinct from 'object'
    or action is null or action not in ('create','edit','archive','restore','reserve','move','release') then
    raise exception 'Invalid savings command' using errcode='22023';
  end if;
  -- Serialize with Activity before taking its ordered wallet locks.
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,501));
  select * into receipt from ledger.savings_receipts r
    where r.user_id=owner_id and r.operation_id=operation;
  if found then
    if receipt.fingerprint<>signature then raise exception 'Operation already used' using errcode='22023'; end if;
    return receipt.goal_id;
  end if;

  if action='create' then
    goal.id := gen_random_uuid();
  else
    select * into goal from ledger.savings_goals g
      where g.user_id=owner_id and g.id=(request->>'id')::uuid;
    if not found then raise exception 'Goal unavailable' using errcode='P0002'; end if;
    if goal.archived_at is not null and action<>'restore' then
      raise exception 'Restore this goal first' using errcode='PT409';
    end if;
    if action in ('edit','archive','restore') and goal.version is distinct from (request->>'version')::integer then
      raise exception 'Goal changed' using errcode='40001';
    end if;
  end if;

  if action in ('create','edit') then
    if request-array['action','id','version','name','target','due','walletId']<>'{}'::jsonb
      or jsonb_typeof(request->'name') is distinct from 'string'
      or length(btrim(request->>'name')) not between 1 and 64 or request->>'name' ~ '[[:cntrl:]]'
      or (request->>'due' is not null and request->>'due' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then
      raise exception 'Invalid goal details' using errcode='22023';
    end if;
    amount := ledger.activity_amount(request->'target');
    destination_id := (request->>'walletId')::uuid;
    if destination_id is not null and (action='create' or destination_id is distinct from goal.wallet_id) then
      perform ledger.lock_activity_wallets(array[destination_id]);
      if not exists(select from ledger.savings_positions(owner_id,array[destination_id])) then
        raise exception 'Choose an asset wallet' using errcode='P0002';
      end if;
    end if;
    if action='create' then
      insert into ledger.savings_goals(user_id,id,name,target_minor,due_on,wallet_id)
        values(owner_id,goal.id,btrim(request->>'name'),amount,(request->>'due')::date,destination_id);
    else
      update ledger.savings_goals g set name=btrim(request->>'name'),target_minor=amount,
        due_on=(request->>'due')::date,wallet_id=destination_id,version=g.version+1
        where g.user_id=owner_id and g.id=goal.id;
    end if;
  elsif action in ('archive','restore') then
    if request-array['action','id','version']<>'{}'::jsonb
      or (action='restore' and goal.archived_at is null) then
      raise exception 'Invalid goal status' using errcode='22023';
    end if;
    if action='archive' and exists(select from ledger.savings_allocations a
      where a.user_id=owner_id and a.goal_id=goal.id having sum(a.amount_minor)>0) then
      raise exception 'Release all reserved funds before archiving' using errcode='PT409';
    end if;
    update ledger.savings_goals g set archived_at=case when action='archive' then now() end,
      version=g.version+1 where g.user_id=owner_id and g.id=goal.id;
  elsif action='release' then
    if request-array['action','id','amount','contributionId']<>'{}'::jsonb then
      raise exception 'Invalid release' using errcode='22023';
    end if;
    amount := ledger.activity_amount(request->'amount');
    select * into contribution from ledger.savings_allocations a
      where a.user_id=owner_id and a.goal_id=goal.id and a.amount_minor>0
        and a.id=(request->>'contributionId')::uuid;
    if not found then raise exception 'Contribution unavailable' using errcode='P0002'; end if;
    if amount>ledger.savings_remaining(contribution) then
      raise exception 'Amount exceeds the contribution remaining' using errcode='PT409';
    end if;
    insert into ledger.savings_allocations(user_id,goal_id,wallet_id,amount_minor,release_of)
      values(owner_id,goal.id,contribution.wallet_id,-amount,contribution.id);
  else
    amount := ledger.activity_amount(request->'amount');
    destination_id := (request->>'walletId')::uuid;
    source_id := (request->>'sourceId')::uuid;
    if request-array['action','id','amount','walletId','sourceId']<>'{}'::jsonb
      or destination_id is null or (action='reserve' and request ? 'sourceId')
      or (action='move' and (source_id is null or source_id=destination_id)) then
      raise exception 'Choose the wallets for this contribution' using errcode='22023';
    end if;
    perform ledger.lock_activity_wallets(array_remove(array[destination_id,source_id],null));
    select * into positions from ledger.savings_positions(owner_id,array[destination_id]);
    if not found then raise exception 'Choose an asset wallet' using errcode='P0002'; end if;
    if action='move' then
      -- An inbound move cannot reserve its full amount while recovering an earlier shortfall.
      if positions.balance<positions.reserved then
        raise exception 'Resolve the destination wallet shortfall first' using errcode='PT409';
      end if;
      select * into positions from ledger.savings_positions(owner_id,array[source_id]);
      if not found then raise exception 'Choose an asset wallet' using errcode='P0002'; end if;
    end if;
    if amount>greatest(0,positions.balance)-positions.reserved then
      raise exception 'Amount exceeds unreserved funds' using errcode='PT409';
    end if;
    if action='move' then
      transfer := ledger.activity_command(gen_random_uuid(),jsonb_build_object('action','create',
        'kind','transfer','date',(now() at time zone 'Asia/Manila')::date,'amount',amount::text,
        'walletId',source_id,'destinationId',destination_id,'note','Savings goal: '||goal.name));
    end if;
    insert into ledger.savings_allocations(user_id,goal_id,wallet_id,amount_minor,transfer_id)
      values(owner_id,goal.id,destination_id,amount,transfer);
  end if;
  insert into ledger.savings_receipts values(owner_id,operation,signature,goal.id);
  return goal.id;
end;
$$;

-- Activity may still change notes or tags. Money, date and reversals stay linked
-- to the contribution until it has been released in full.
create function ledger.protect_savings_transfer() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  original jsonb;
  replacement jsonb;
  original_date date;
  replacement_date date;
begin
  if old.kind<>'transfer' or not exists(select from ledger.savings_allocations a
    where a.user_id=old.user_id and a.transfer_id=old.id and ledger.savings_remaining(a)>0) then
    return new;
  end if;
  select e.payload-array['note','tags','walletName','destinationName'],j.effective_date
    into strict original,original_date
    from ledger.activity_events e join ledger.journal_entries j on j.user_id=e.user_id and j.id=e.entry_id
    where e.user_id=old.user_id and e.entry_id=old.current_entry_id;
  select e.payload-array['note','tags','walletName','destinationName'],j.effective_date
    into strict replacement,replacement_date
    from ledger.activity_events e join ledger.journal_entries j on j.user_id=e.user_id and j.id=e.entry_id
    where e.user_id=new.user_id and e.entry_id=new.current_entry_id;
  if new.voided or original<>replacement or original_date<>replacement_date then
    raise exception 'Release the linked savings funds before changing this transfer' using errcode='PT423';
  end if;
  return new;
end;
$$;
create trigger protect_savings_transfer before update on ledger.activity
  for each row execute function ledger.protect_savings_transfer();

create function ledger.savings_summary(goal ledger.savings_goals) returns jsonb
language sql stable security invoker set search_path='' as $$
  with reserved as (
    select s.wallet_id,sum(s.amount_minor) as amount
    from ledger.savings_allocations s where s.user_id=goal.user_id and s.goal_id=goal.id
    group by s.wallet_id having sum(s.amount_minor)>0
  )
  select jsonb_build_object('id',goal.id,'name',goal.name,'target',goal.target_minor::text,
    'due',goal.due_on,'walletId',goal.wallet_id,'version',goal.version,'archived',goal.archived_at is not null,
    'reserved',coalesce((select sum(amount) from reserved),0)::text,
    'shortfalls',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,
      'amount',(p.reserved-greatest(p.balance,0))::text) order by p.name,p.id)
      from ledger.savings_positions(goal.user_id,array(select wallet_id from reserved)) p
      where p.reserved>greatest(p.balance,0)),'[]'::jsonb))
$$;

create function ledger.savings_list(archived boolean,page_no integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare owner_id uuid := ledger.label_owner();
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if archived is null or page_no is null or page_no not between 0 and 100000 then
    raise exception 'Invalid savings page' using errcode='22023';
  end if;
  return (with page as materialized (
      select g as goal,g.name,g.id from ledger.savings_goals g
      where g.user_id=owner_id and (g.archived_at is not null)=archived
      order by g.name,g.id limit 21 offset page_no*20
    )
    select jsonb_build_object('more',(select count(*)>20 from page),'rows',coalesce(
      jsonb_agg(ledger.savings_summary(p.goal) order by p.name,p.id),'[]'::jsonb))
    from (select * from page order by name,id limit 20) p);
end;
$$;

create function ledger.savings_detail(goal_id uuid,page_no integer,contribution_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare owner_id uuid := ledger.label_owner();
  goal ledger.savings_goals;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if page_no is null or page_no not between 0 and 100000 then
    raise exception 'Invalid savings page' using errcode='22023';
  end if;
  select * into goal from ledger.savings_goals g where g.user_id=owner_id and g.id=goal_id;
  if not found then raise exception 'Goal unavailable' using errcode='P0002'; end if;
  return (with page as materialized (
      select a as allocation,a.recorded_at,a.id,w.name from ledger.savings_allocations a
      join ledger.wallets w on w.user_id=a.user_id and w.id=a.wallet_id
      where a.user_id=owner_id and a.goal_id=goal.id
        and (contribution_id is null or a.id=contribution_id and a.amount_minor>0)
      order by a.recorded_at desc,a.id desc limit 31 offset page_no*30
    )
    select jsonb_build_object('goal',ledger.savings_summary(goal),'more',(select count(*)>30 from page),
      'rows',coalesce(jsonb_agg(jsonb_build_object('id',p.id,'wallet',p.name,
        'amount',(p.allocation).amount_minor::text,'transferId',(p.allocation).transfer_id,
        'recordedAt',p.recorded_at,'remaining',case when (p.allocation).amount_minor>0
          then ledger.savings_remaining(p.allocation)::text end)
        order by p.recorded_at desc,p.id desc),'[]'::jsonb))
    from (select * from page order by recorded_at desc,id desc limit 30) p);
end;
$$;

create function ledger.savings_wallets() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare owner_id uuid := ledger.label_owner();
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'archived',p.archived,
    'balance',p.balance::text,'reserved',p.reserved::text) order by p.name,p.id),'[]'::jsonb)
    from ledger.savings_positions(owner_id,null) p);
end;
$$;

create function api.savings_command(operation uuid,request jsonb) returns uuid
language sql security invoker set search_path='' return ledger.savings_command(operation,request);
create function api.savings_list(archived boolean,page_no integer) returns jsonb
language sql stable security invoker set search_path='' return ledger.savings_list(archived,page_no);
create function api.savings_detail(goal_id uuid,page_no integer,contribution_id uuid default null) returns jsonb
language sql stable security invoker set search_path='' return ledger.savings_detail(goal_id,page_no,contribution_id);
create function api.savings_wallets() returns jsonb
language sql stable security invoker set search_path='' return ledger.savings_wallets();

revoke all on function ledger.savings_positions(uuid,uuid[]),ledger.savings_remaining(ledger.savings_allocations),
  ledger.savings_summary(ledger.savings_goals),ledger.savings_command(uuid,jsonb),ledger.savings_list(boolean,integer),
  ledger.savings_detail(uuid,integer,uuid),ledger.savings_wallets(),ledger.protect_savings_transfer(),
  api.savings_command(uuid,jsonb),api.savings_list(boolean,integer),api.savings_detail(uuid,integer,uuid),
  api.savings_wallets() from public,anon,authenticated,service_role;
grant execute on function ledger.savings_positions(uuid,uuid[]),ledger.savings_remaining(ledger.savings_allocations),
  ledger.savings_summary(ledger.savings_goals) to money_savings_writer;
grant execute on function ledger.savings_command(uuid,jsonb),ledger.savings_list(boolean,integer),
  ledger.savings_detail(uuid,integer,uuid),ledger.savings_wallets(),api.savings_command(uuid,jsonb),
  api.savings_list(boolean,integer),api.savings_detail(uuid,integer,uuid),api.savings_wallets() to authenticated;

grant create on schema ledger to money_savings_writer;
alter function ledger.savings_command(uuid,jsonb) owner to money_savings_writer;
alter function ledger.savings_list(boolean,integer) owner to money_savings_writer;
alter function ledger.savings_detail(uuid,integer,uuid) owner to money_savings_writer;
alter function ledger.savings_wallets() owner to money_savings_writer;
alter function ledger.protect_savings_transfer() owner to money_savings_writer;
revoke create on schema ledger from money_savings_writer;
