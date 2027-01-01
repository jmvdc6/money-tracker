-- Budgets reference immutable posted expenses. Every limit change adds a revision.
create table ledger.budget_periods (
  user_id uuid not null references ledger.profiles(user_id),
  id uuid not null,
  series_id uuid not null,
  name text not null check (name=btrim(name) and char_length(name) between 1 and 64),
  kind text not null check (kind in ('monthly','custom')),
  starts_on date not null,
  ends_before date not null,
  primary key (user_id,id),
  foreign key (user_id,series_id) references ledger.budget_periods(user_id,id),
  check (starts_on>=date '0001-01-01' and ends_before<=date '9999-12-31'
    and starts_on<ends_before),
  check (kind<>'monthly' or (extract(day from starts_on)=1
    and ends_before=(starts_on+interval '1 month')::date))
);
create index budget_periods_dates on ledger.budget_periods(user_id,starts_on desc,id desc);
create index budget_periods_series on ledger.budget_periods(user_id,series_id,starts_on);

create table ledger.budget_limits (
  user_id uuid not null,
  period_id uuid not null,
  version integer not null check (version>0),
  limit_minor bigint not null check (limit_minor>0),
  warning integer not null check (warning between 1 and 100),
  recorded_at timestamptz not null default now(),
  primary key (user_id,period_id,version),
  foreign key (user_id,period_id) references ledger.budget_periods(user_id,id)
);

create table ledger.budget_scopes (
  user_id uuid not null,
  period_id uuid not null,
  label_id uuid not null,
  label_name text not null,
  selected boolean not null,
  primary key (user_id,period_id,label_id),
  foreign key (user_id,period_id) references ledger.budget_periods(user_id,id),
  foreign key (user_id,label_id) references ledger.labels(user_id,id)
);
create index budget_scopes_label on ledger.budget_scopes(user_id,label_id,period_id);

create table ledger.budget_receipts (
  user_id uuid not null,
  operation_id uuid not null,
  fingerprint bytea not null,
  period_id uuid not null,
  primary key (user_id,operation_id),
  foreign key (user_id,period_id) references ledger.budget_periods(user_id,id)
);

create role money_budget_writer nologin noinherit nobypassrls;
grant money_budget_writer to postgres;
grant usage on schema ledger to money_budget_writer;
grant execute on function ledger.label_owner(),ledger.lock_labels(uuid),
  ledger.activity_amount(jsonb),ledger.overview_income_expense(uuid,date,date)
  to money_budget_writer;

do $$
declare relation regclass;
begin
  foreach relation in array array['ledger.budget_periods'::regclass,'ledger.budget_limits'::regclass,
    'ledger.budget_scopes'::regclass,'ledger.budget_receipts'::regclass]
  loop
    execute format('alter table %s enable row level security',relation);
    execute format('revoke all on %s from public,anon,authenticated,service_role',relation);
    execute format('grant select,insert on %s to money_budget_writer',relation);
    execute format('create policy budget_read on %s for select to money_budget_writer using (user_id=(select ledger.label_owner()))',relation);
    execute format('create policy budget_insert on %s for insert to money_budget_writer with check (user_id=(select ledger.label_owner()))',relation);
  end loop;
  foreach relation in array array['ledger.labels'::regclass,'ledger.accounts'::regclass,
    'ledger.journal_entries'::regclass,'ledger.postings'::regclass,
    'ledger.posting_categories'::regclass,'ledger.activity_events'::regclass]
  loop
    execute format('grant select on %s to money_budget_writer',relation);
    execute format('create policy budget_read on %s for select to money_budget_writer using (user_id=(select ledger.label_owner()))',relation);
  end loop;
end;
$$;

create function ledger.budget_command(operation uuid, request jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  action text := request->>'action';
  fingerprint bytea := sha256(convert_to(request::text,'UTF8'));
  receipt ledger.budget_receipts;
  period ledger.budget_periods;
  previous ledger.budget_periods;
  current_limit ledger.budget_limits;
  selected_ids uuid[];
  scope_ids uuid[];
  amount bigint;
  warning_pct integer;
  version_no integer := 1;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if operation is null or jsonb_typeof(request) is distinct from 'object'
    or action is null or action not in ('create','edit') then
    raise exception 'Invalid budget command' using errcode='22023';
  end if;
  -- Serializes overlap checks, revisions, and snapshots taken while labels change.
  perform ledger.lock_labels(owner_id);
  select * into receipt from ledger.budget_receipts r where r.user_id=owner_id and r.operation_id=operation;
  if found then
    if receipt.fingerprint<>fingerprint then
      raise exception 'Operation already used' using errcode='22023';
    end if;
    return receipt.period_id;
  end if;

  amount := ledger.activity_amount(request->'limit');
  if jsonb_typeof(request->'warning') is distinct from 'number'
    or request->>'warning' !~ '^([1-9][0-9]?|100)$' then
    raise exception 'Choose a warning from 1 through 100' using errcode='22023';
  end if;
  warning_pct := (request->>'warning')::integer;

  if action='create' then
    if request - array['action','name','kind','start','end','labels','limit','warning','previousId'] <> '{}'::jsonb
      or jsonb_typeof(request->'name') is distinct from 'string'
      or char_length(btrim(request->>'name')) not between 1 and 64
      or request->>'name' ~ '[[:cntrl:]]'
      or coalesce(request->>'kind','') not in ('monthly','custom')
      or coalesce(request->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or coalesce(request->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or jsonb_typeof(request->'labels') is distinct from 'array' then
      raise exception 'Invalid period or categories' using errcode='22023';
    end if;
    if jsonb_array_length(request->'labels')=0 then
      raise exception 'Choose at least one category' using errcode='22023';
    end if;
    period.user_id := owner_id;
    period.id := gen_random_uuid();
    period.series_id := period.id;
    period.kind := request->>'kind';
    period.name := btrim(request->>'name');
    period.starts_on := (request->>'start')::date;
    period.ends_before := (request->>'end')::date;
    if period.starts_on<date '0001-01-01' or period.ends_before>date '9999-12-31'
      or period.ends_before<=period.starts_on
      or (period.kind='monthly' and (extract(day from period.starts_on)<>1
        or period.ends_before<>(period.starts_on+interval '1 month')::date)) then
      raise exception 'Invalid budget period' using errcode='22023';
    end if;
    if request ? 'previousId' then
      select * into previous from ledger.budget_periods p
        where p.user_id=owner_id and p.id=(request->>'previousId')::uuid;
      if not found then raise exception 'Budget unavailable' using errcode='P0002'; end if;
      if period.starts_on<previous.ends_before then
        raise exception 'Choose a later period' using errcode='PT409';
      end if;
      period.series_id := previous.series_id;
    end if;
    select array_agg(distinct value::uuid) into selected_ids
      from jsonb_array_elements_text(request->'labels');
    if coalesce(cardinality(selected_ids),0)<>jsonb_array_length(request->'labels')
      or (select count(*) from ledger.labels l where l.user_id=owner_id
        and l.id=any(selected_ids) and l.kind='expense' and l.archived_at is null)
        <>cardinality(selected_ids)
      or exists(select from ledger.labels l where l.user_id=owner_id
        and l.id=any(selected_ids) and l.parent_id=any(selected_ids)) then
      raise exception 'Select available categories without repeating a group and subcategory' using errcode='22023';
    end if;
    select array_agg(l.id) into scope_ids from ledger.labels l
      where l.user_id=owner_id and (l.id=any(selected_ids) or l.parent_id=any(selected_ids));
    if exists (
      select from ledger.budget_periods p where p.user_id=owner_id
        and p.starts_on<period.ends_before and period.starts_on<p.ends_before
        and (p.series_id=period.series_id or exists(select from ledger.budget_scopes s
          where s.user_id=owner_id and s.period_id=p.id and s.label_id=any(scope_ids)))
    ) then raise exception 'An overlapping budget already covers these dates or categories' using errcode='PT409'; end if;

    insert into ledger.budget_periods values (period.user_id,period.id,period.series_id,
      period.name,period.kind,period.starts_on,period.ends_before);
    insert into ledger.budget_scopes(user_id,period_id,label_id,label_name,selected)
      select owner_id,period.id,l.id,l.name,l.id=any(selected_ids)
      from ledger.labels l where l.user_id=owner_id and l.id=any(scope_ids);
  else
    if request - array['action','id','version','limit','warning'] <> '{}'::jsonb
      or jsonb_typeof(request->'version') is distinct from 'number'
      or request->>'version' !~ '^[1-9][0-9]{0,9}$' then
      raise exception 'Invalid limit version' using errcode='22023';
    end if;
    select * into period from ledger.budget_periods p
      where p.user_id=owner_id and p.id=(request->>'id')::uuid;
    if not found then raise exception 'Budget unavailable' using errcode='P0002'; end if;
    if period.ends_before<=(now() at time zone 'Asia/Manila')::date then
      raise exception 'Past periods retain their limits' using errcode='PT422';
    end if;
    select * into strict current_limit from ledger.budget_limits b
      where b.user_id=owner_id and b.period_id=period.id order by b.version desc limit 1;
    if current_limit.version<>(request->>'version')::numeric then
      raise exception 'Reload the changed budget' using errcode='40001';
    end if;
    if current_limit.limit_minor=amount and current_limit.warning=warning_pct then
      raise exception 'Change the limit or warning' using errcode='22023';
    end if;
    version_no := current_limit.version+1;
  end if;
  insert into ledger.budget_limits(user_id,period_id,version,limit_minor,warning)
    values(owner_id,period.id,version_no,amount,warning_pct);
  insert into ledger.budget_receipts values(owner_id,operation,fingerprint,period.id);
  return period.id;
end;
$$;

create function ledger.budget_lines(owner_id uuid, period_id uuid, starts date, ends date)
returns table(entry_id uuid,transaction_id uuid,day date,recorded_at timestamptz,line_no integer,
  label text,category_name text,amount numeric,reversal boolean)
language sql stable security invoker set search_path='' as $$
  select c.entry_id,c.transaction_id,c.day,c.recorded_at,c.line_no,c.label,c.category_name,c.amount,c.reversal
  from ledger.overview_income_expense(owner_id,starts,ends) c
  join ledger.budget_scopes s on s.user_id=owner_id and s.period_id=budget_lines.period_id and s.label_id=c.category_id
  where c.kind='expense'
$$;

create function ledger.budget_summary(period ledger.budget_periods, spent numeric) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('id',period.id,'name',period.name,'kind',period.kind,
    'start',period.starts_on,'end',period.ends_before,'version',b.version,
    'limit',b.limit_minor::text,'warning',b.warning,'spent',spent::text,
    'remaining',(b.limit_minor-spent)::text,
    'status',case when period.ends_before<=(now() at time zone 'Asia/Manila')::date then 'past'
      when period.starts_on>(now() at time zone 'Asia/Manila')::date then 'upcoming' else 'current' end,
    'level',case when spent>b.limit_minor then 'over'
      when spent*100>=b.limit_minor::numeric*b.warning then 'warning' else 'on_track' end)
  from ledger.budget_limits b where b.user_id=period.user_id and b.period_id=period.id
  order by b.version desc limit 1
$$;

create function ledger.list_budgets(page_no integer, period_status text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  today date := (now() at time zone 'Asia/Manila')::date;
  result jsonb;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if page_no is null or page_no not between 0 and 100000
    or period_status is null or period_status not in ('all','current','upcoming','past') then
    raise exception 'Invalid budget page' using errcode='22023';
  end if;
  with page as materialized (
    select p as period,p.starts_on,p.id
    from ledger.budget_periods p where p.user_id=owner_id and (
      period_status='all' or period_status='current' and p.starts_on<=today and p.ends_before>today
      or period_status='upcoming' and p.starts_on>today or period_status='past' and p.ends_before<=today)
    order by p.starts_on desc,p.id desc limit 21 offset page_no*20
  ), shown as (
    select * from page order by starts_on desc,id desc limit 20
  )
  select jsonb_build_object('more',(select count(*)>20 from page),'rows',coalesce(
    jsonb_agg(ledger.budget_summary(s.period,(select coalesce(sum(l.amount),0)
      from ledger.budget_lines(owner_id,s.id,s.starts_on,least((s.period).ends_before,today+1)) l))
      order by s.starts_on desc,s.id desc),'[]'::jsonb))
    into result from shown s;
  return result;
end;
$$;

create function ledger.budget_detail(budget_id uuid, page_no integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  today date := (now() at time zone 'Asia/Manila')::date;
  period ledger.budget_periods;
  result jsonb;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if page_no is null or page_no not between 0 and 100000 then
    raise exception 'Invalid budget page' using errcode='22023';
  end if;
  select * into period from ledger.budget_periods p where p.user_id=owner_id and p.id=budget_id;
  if not found then raise exception 'Budget unavailable' using errcode='P0002'; end if;
  with lines as materialized (
    select * from ledger.budget_lines(owner_id,budget_id,period.starts_on,least(period.ends_before,today+1))
  ), page as (
    select * from lines order by day desc,recorded_at desc,entry_id desc,line_no desc
    limit 30 offset page_no*30
  )
  select jsonb_build_object('budget',ledger.budget_summary(period,coalesce(sum(lines.amount),0)),
    'count',count(*)::text,'more',count(*)>(page_no+1)*30,
    'categories',(select jsonb_agg(jsonb_build_object('id',s.label_id,'name',s.label_name,
      'selected',s.selected) order by s.selected desc,s.label_name,s.label_id)
      from ledger.budget_scopes s where s.user_id=owner_id and s.period_id=budget_id),
    'revisions',(select jsonb_agg(jsonb_build_object('version',b.version,'limit',b.limit_minor::text,
      'warning',b.warning,'recordedAt',b.recorded_at) order by b.version desc)
      from ledger.budget_limits b where b.user_id=owner_id and b.period_id=budget_id),
    'periods',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,
      'kind',p.kind,'start',p.starts_on,'end',p.ends_before) order by p.starts_on desc,p.id desc)
      from (select * from ledger.budget_periods p where p.user_id=owner_id
        and p.series_id=period.series_id and p.id<>period.id
        order by p.starts_on desc,p.id desc limit 20) p),'[]'::jsonb),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('key',r.entry_id::text||':'||r.line_no,
      'entryId',r.entry_id,'transactionId',r.transaction_id,'date',r.day,'label',r.label,
      'category',r.category_name,'amount',r.amount::text,'reversal',r.reversal)
      order by r.day desc,r.recorded_at desc,r.entry_id desc,r.line_no desc) from page r),'[]'::jsonb))
    into result from lines;
  return result;
end;
$$;

create function api.budget_command(operation uuid,request jsonb) returns uuid
language sql security invoker set search_path='' as $$ select ledger.budget_command(operation,request) $$;
create function api.budget_list(page_no integer,period_status text) returns jsonb
language sql stable security invoker set search_path='' as $$ select ledger.list_budgets(page_no,period_status) $$;
create function api.budget_detail(budget_id uuid,page_no integer) returns jsonb
language sql stable security invoker set search_path='' as $$ select ledger.budget_detail(budget_id,page_no) $$;

revoke all on function ledger.budget_lines(uuid,uuid,date,date),
  ledger.budget_summary(ledger.budget_periods,numeric),ledger.budget_command(uuid,jsonb),
  ledger.list_budgets(integer,text),ledger.budget_detail(uuid,integer),api.budget_command(uuid,jsonb),
  api.budget_list(integer,text),api.budget_detail(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function ledger.budget_lines(uuid,uuid,date,date),
  ledger.budget_summary(ledger.budget_periods,numeric) to money_budget_writer;
grant execute on function ledger.budget_command(uuid,jsonb),ledger.list_budgets(integer,text),
  ledger.budget_detail(uuid,integer),api.budget_command(uuid,jsonb),api.budget_list(integer,text),
  api.budget_detail(uuid,integer) to authenticated;
grant create on schema ledger to money_budget_writer;
alter function ledger.budget_command(uuid,jsonb) owner to money_budget_writer;
alter function ledger.list_budgets(integer,text) owner to money_budget_writer;
alter function ledger.budget_detail(uuid,integer) owner to money_budget_writer;
revoke create on schema ledger from money_budget_writer;
