-- Rules describe a series. Only Activity can post a payment.
create table ledger.bill_schedules (
  user_id uuid not null references ledger.profiles(user_id),
  id uuid not null default gen_random_uuid(),
  state text not null default 'active' check (state in ('active','paused','ended')),
  version integer not null default 1 check (version>0),
  revision integer not null default 1 check (revision>0),
  primary key (user_id,id)
);

create table ledger.bill_rules (
  user_id uuid not null,
  schedule_id uuid not null,
  revision integer not null check (revision>0),
  effective_on date not null,
  ends_before date,
  next_from date not null,
  anchor date not null check (anchor between date '0001-01-01' and date '9999-12-31'),
  finish date check (finish>=anchor and finish<=date '9999-12-31'),
  cadence text not null check (cadence in ('once','days','weeks','months','years')),
  step integer not null check (step between 1 and 366),
  weekdays smallint[] not null,
  template jsonb not null check (jsonb_typeof(template)='object'),
  primary key (user_id,schedule_id,revision),
  foreign key (user_id,schedule_id) references ledger.bill_schedules(user_id,id),
  check (ends_before is null or ends_before>=effective_on)
);
create index bill_rule_due on ledger.bill_rules(user_id,next_from,schedule_id);

create table ledger.bill_occurrences (
  user_id uuid not null,
  schedule_id uuid not null,
  id uuid not null default gen_random_uuid(),
  nominal_on date not null,
  due_on date not null check (due_on between date '0001-01-01' and date '9999-12-31'),
  template jsonb not null check (jsonb_typeof(template)='object'),
  state text not null default 'pending' check (state in ('pending','skipped','cancelled')),
  rescheduled boolean not null default false,
  needs_review boolean not null default false,
  version integer not null default 1 check (version>0),
  primary key (user_id,id),
  unique (user_id,schedule_id,nominal_on),
  foreign key (user_id,schedule_id) references ledger.bill_schedules(user_id,id)
);
create index bill_occurrence_due on ledger.bill_occurrences(user_id,due_on,id);
create index bill_occurrence_history on ledger.bill_occurrences(user_id,schedule_id,due_on desc,id);

create table ledger.bill_payments (
  user_id uuid not null,
  activity_id uuid not null,
  occurrence_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (user_id,activity_id),
  foreign key (user_id,occurrence_id) references ledger.bill_occurrences(user_id,id),
  foreign key (user_id,activity_id) references ledger.activity(user_id,id)
);
create index bill_payments_by_occurrence on ledger.bill_payments(user_id,occurrence_id);
create trigger keep_bill_payment before update or delete on ledger.bill_payments
  for each row execute function ledger.reject_change();

create table ledger.bill_receipts (
  user_id uuid not null,
  operation_id uuid not null,
  fingerprint bytea not null,
  schedule_id uuid not null,
  primary key (user_id,operation_id),
  foreign key (user_id,schedule_id) references ledger.bill_schedules(user_id,id)
);

create role money_bill_writer nologin noinherit nobypassrls;
grant money_bill_writer to postgres;
grant usage on schema ledger to money_bill_writer;
grant execute on function ledger.label_owner(),ledger.lock_labels(uuid),ledger.activity_amount(jsonb),
  ledger.lock_activity_wallets(uuid[]),ledger.activity_command(uuid,jsonb) to money_bill_writer;

do $$
declare relation regclass;
begin
  foreach relation in array array['ledger.bill_schedules'::regclass,'ledger.bill_rules'::regclass,
    'ledger.bill_occurrences'::regclass,'ledger.bill_payments'::regclass,'ledger.bill_receipts'::regclass]
  loop
    execute format('alter table %s enable row level security',relation);
    execute format('revoke all on %s from public,anon,authenticated,service_role',relation);
    execute format('grant select,insert on %s to money_bill_writer',relation);
    execute format('create policy bill_insert on %s for insert to money_bill_writer with check (user_id=(select ledger.label_owner()))',relation);
  end loop;
  foreach relation in array array['ledger.bill_schedules'::regclass,'ledger.bill_rules'::regclass,
    'ledger.bill_occurrences'::regclass,'ledger.bill_payments'::regclass,'ledger.bill_receipts'::regclass,
    'ledger.wallet_schedule_links'::regclass,'ledger.wallets'::regclass,'ledger.accounts'::regclass,
    'ledger.labels'::regclass,'ledger.activity'::regclass,'ledger.activity_events'::regclass,
    'ledger.journal_entries'::regclass]
  loop
    execute format('grant select on %s to money_bill_writer',relation);
    execute format('create policy bill_read on %s for select to money_bill_writer using (user_id=(select ledger.label_owner()))',relation);
  end loop;
  foreach relation in array array['ledger.bill_schedules'::regclass,'ledger.bill_rules'::regclass,'ledger.bill_occurrences'::regclass]
  loop
    execute format('create policy bill_update on %s for update to money_bill_writer using (user_id=(select ledger.label_owner())) with check (user_id=(select ledger.label_owner()))',relation);
  end loop;
end;
$$;
grant update(state,version,revision) on ledger.bill_schedules to money_bill_writer;
grant update(ends_before,next_from) on ledger.bill_rules to money_bill_writer;
grant update(due_on,template,state,rescheduled,needs_review,version) on ledger.bill_occurrences to money_bill_writer;
grant insert,delete on ledger.wallet_schedule_links to money_bill_writer;
create policy bill_link_insert on ledger.wallet_schedule_links for insert to money_bill_writer
  with check (user_id=(select ledger.label_owner()));
create policy bill_link_delete on ledger.wallet_schedule_links for delete to money_bill_writer
  using (user_id=(select ledger.label_owner()));

-- Jump by the original interval. A clamped date never becomes a new anchor.
create function ledger.bill_dates(anchor date,cadence text,step integer,weekdays smallint[],
  from_day date,until_day date,page_size integer) returns setof date
language plpgsql immutable security invoker set search_path='' as $$
declare
  lower_day date := greatest(anchor,from_day);
  anchor_month integer := extract(year from anchor)::integer*12+extract(month from anchor)::integer-1;
  first_month integer := extract(year from lower_day)::integer*12+extract(month from lower_day)::integer-1;
  last_month integer := extract(year from until_day)::integer*12+extract(month from until_day)::integer-1;
  month_step integer := step*case when cadence='years' then 12 else 1 end;
begin
  if lower_day>until_day or page_size<1 then return; end if;
  if cadence='once' then
    if anchor>=lower_day then return next anchor; end if;
  elsif cadence in ('days','weeks') then
    return query
      with bases(day,stride) as (
        select anchor,step where cadence='days'
        union all
        select anchor-extract(isodow from anchor)::integer+d,step*7
        from unnest(weekdays) d where cadence='weeks'
      ), candidates as (
        select b.day+n*b.stride as due from bases b
        cross join lateral generate_series(
          greatest(0,(lower_day-b.day+b.stride-1)/b.stride),
          least((until_day-b.day)/b.stride,greatest(0,(lower_day-b.day+b.stride-1)/b.stride)+page_size-1)
        ) n
      )
      select c.due from candidates c where c.due between lower_day and until_day
        order by c.due limit page_size;
  else
    return query
      with months as (
        select anchor_month+n*month_step as ordinal
        from generate_series(greatest(0,(first_month-anchor_month)/month_step),
          least((last_month-anchor_month)/month_step,greatest(0,(first_month-anchor_month)/month_step)+page_size)) n
      ), starts as (
        select make_date(ordinal/12,ordinal%12+1,1) as month_day from months
      ), candidates as (
        select month_day+least(extract(day from anchor)::integer,
          (month_day+interval '1 month')::date-month_day)-1 as due from starts
      )
      select c.due from candidates c where c.due between lower_day and until_day
        order by c.due limit page_size;
  end if;
end;
$$;

create function ledger.bill_day(value text) returns date
language plpgsql immutable security invoker set search_path='' as $$
begin
  if value is null or value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or left(value,4)='0000' then
    raise exception 'Choose a valid date' using errcode='22023';
  end if;
  return value::date;
end;
$$;

create function ledger.bill_rule_due(rule ledger.bill_rules) returns date
language sql immutable security invoker set search_path='' return
  least(coalesce(rule.finish,date '9999-12-31'),coalesce(rule.ends_before-1,date '9999-12-31'),
    case when rule.cadence='once' then rule.anchor else date '9999-12-31' end);

create function ledger.materialize_bills(rule ledger.bill_rules,horizon date) returns void
language plpgsql security invoker set search_path='' as $$
declare
  boundary date := least(horizon,ledger.bill_rule_due(rule));
  dates date[];
begin
  if boundary<rule.next_from then return; end if;
  select array_agg(d order by d) into dates
    from ledger.bill_dates(rule.anchor,rule.cadence,rule.step,rule.weekdays,rule.next_from,boundary,61) d;
  insert into ledger.bill_occurrences as o(user_id,schedule_id,nominal_on,due_on,template)
    select rule.user_id,rule.schedule_id,d,d,rule.template from unnest(dates[1:60]) d
    on conflict(user_id,schedule_id,nominal_on) do update
      set due_on=excluded.due_on,template=excluded.template,state='pending',rescheduled=false,
        needs_review=false,version=o.version+1
      where o.state='cancelled';
  update ledger.bill_rules r set next_from=coalesce(dates[61],boundary+1)
    where r.user_id=rule.user_id and r.schedule_id=rule.schedule_id and r.revision=rule.revision;
end;
$$;

create function ledger.bill_matches(template jsonb,payload jsonb) returns boolean
language sql immutable security invoker set search_path='' return
  coalesce(payload->>'kind'=template->>'kind' and payload->>'amount'=template->>'amount'
    and payload->>'walletId'=template->>'walletId'
    and (payload->>'destinationId') is not distinct from (template->>'destinationId')
    and payload->>'fee'='0'
    and (template->>'kind'='transfer' or
      (jsonb_array_length(payload->'parts')=1
        and payload->'parts'->0->>'labelId'=template->>'labelId'
        and payload->'parts'->0->>'amount'=template->>'amount')),false);

create function ledger.bill_candidates(owner_id uuid,template jsonb,near_day date,window_end date default null) returns table(
  id uuid,day date,note text
)
language sql stable security invoker set search_path='' as $$
  select a.id,j.effective_date,coalesce(e.payload->>'note','')
  from ledger.activity a
  join ledger.activity_events e on e.user_id=a.user_id and e.entry_id=a.current_entry_id
  join ledger.journal_entries j on j.user_id=e.user_id and j.id=e.entry_id
  where a.user_id=owner_id and not a.voided and a.kind=template->>'kind'
    and (window_end is null or j.effective_date between near_day-7 and window_end)
    and not exists(select from ledger.bill_payments p where p.user_id=a.user_id and p.activity_id=a.id)
    and ledger.bill_matches(template,e.payload)
  order by abs(j.effective_date-near_day),j.effective_date desc,a.id limit 20
$$;

create function ledger.bill_history(owner_id uuid,occurrence_id uuid) returns table(
  id uuid,day date,voided boolean
)
language sql stable security invoker set search_path='' as $$
  select a.id,j.effective_date,a.voided from ledger.bill_payments p
  join ledger.activity a on a.user_id=p.user_id and a.id=p.activity_id
  join ledger.journal_entries j on j.user_id=a.user_id and j.id=a.current_entry_id
  where p.user_id=owner_id and p.occurrence_id=bill_history.occurrence_id
  order by p.recorded_at desc,p.activity_id desc
$$;

create function ledger.post_bill(occurrence ledger.bill_occurrences,paid_on date) returns uuid
language plpgsql security invoker set search_path='' as $$
declare
  t jsonb := occurrence.template;
  payment uuid;
begin
  payment := ledger.activity_command(gen_random_uuid(),jsonb_build_object('action','create',
    'kind',t->>'kind','date',paid_on,'amount',t->>'amount','walletId',t->>'walletId','note',t->>'name')
    ||case when t->>'kind'='transfer' then jsonb_build_object('destinationId',t->>'destinationId')
      else jsonb_build_object('parts',jsonb_build_array(
        jsonb_build_object('labelId',t->>'labelId','amount',t->>'amount'))) end);
  insert into ledger.bill_payments(user_id,activity_id,occurrence_id)
    values(occurrence.user_id,payment,occurrence.id);
  return payment;
end;
$$;

-- Activity updates already hold the same owner lock. A void makes its bill
-- payable again. Restoring an earlier payment cannot create a second live link.
create function ledger.protect_bill_payment() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  linked ledger.bill_occurrences;
  payload jsonb;
begin
  if new.voided then return new; end if;
  select o.* into linked from ledger.bill_payments p join ledger.bill_occurrences o
    on o.user_id=p.user_id and o.id=p.occurrence_id
    where p.user_id=old.user_id and p.activity_id=old.id;
  if not found then return new; end if;
  select e.payload into strict payload from ledger.activity_events e
    where e.user_id=new.user_id and e.entry_id=new.current_entry_id;
  if linked.state<>'pending' or not ledger.bill_matches(linked.template,payload)
    or exists(select from ledger.bill_history(new.user_id,linked.id) h where not h.voided and h.id<>new.id) then
    raise exception 'This transaction is linked to a scheduled payment' using errcode='PT424';
  end if;
  return new;
end;
$$;
create trigger protect_bill_payment before update on ledger.activity
  for each row execute function ledger.protect_bill_payment();

create function ledger.bill_command(operation uuid,request jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  as_of date := (now() at time zone 'Asia/Manila')::date;
  action text := request->>'action';
  signature bytea := sha256(convert_to(request::text,'UTF8'));
  receipt ledger.bill_receipts;
  schedule ledger.bill_schedules;
  rule ledger.bill_rules;
  occurrence ledger.bill_occurrences;
  source_id uuid;
  destination_id uuid;
  label_id uuid;
  wallet_ids uuid[];
  entry_kind text := request->>'kind';
  category text := request->>'category';
  name text := btrim(request->>'name');
  amount bigint;
  claimed_payment uuid;
  paid_on date;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if operation is null or jsonb_typeof(request) is distinct from 'object' or action is null
    or action not in ('create','edit','pause','resume','end','pay','match','skip','reopen','reschedule') then
    raise exception 'Invalid schedule command' using errcode='22023';
  end if;
  -- Same lock order as Savings and Activity, including payment matches.
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,501));
  select * into receipt from ledger.bill_receipts r where r.user_id=owner_id and r.operation_id=operation;
  if found then
    if receipt.fingerprint<>signature then raise exception 'Operation already used' using errcode='22023'; end if;
    return receipt.schedule_id;
  end if;
  if action='create' then
    insert into ledger.bill_schedules(user_id) values(owner_id) returning * into schedule;
  else
    select * into schedule from ledger.bill_schedules s where s.user_id=owner_id and s.id=(request->>'id')::uuid;
    if not found then raise exception 'Schedule unavailable' using errcode='P0002'; end if;
  end if;

  if action in ('create','edit','pause','resume','end') then
    if action<>'create' and schedule.version is distinct from (request->>'version')::integer then
      raise exception 'Schedule changed' using errcode='40001';
    end if;
    if schedule.state='ended' or (action='pause' and schedule.state<>'active')
      or (action='resume' and schedule.state<>'paused') then
      raise exception 'Schedule state changed' using errcode='PT409';
    end if;

    if action in ('create','edit') then
      if request-array['action','id','version','name','kind','category','amount','walletId','destinationId',
        'labelId','anchor','finish','cadence','step','weekdays','auto']<>'{}'::jsonb
        or jsonb_typeof(request->'name') is distinct from 'string' or name is null
        or length(name) not between 1 and 64 or name ~ '[[:cntrl:]]'
        or coalesce(entry_kind,'') not in ('expense','income','transfer')
        or coalesce(category,'') not in ('bill','subscription','recurring')
        or coalesce(request->>'cadence','') not in ('once','days','weeks','months','years')
        or jsonb_typeof(request->'auto') is distinct from 'boolean'
        or jsonb_typeof(request->'weekdays') is distinct from 'array'
        or jsonb_typeof(request->'step') is distinct from 'number' or request->>'step' !~ '^[1-9][0-9]{0,2}$' then
        raise exception 'Invalid schedule details' using errcode='22023';
      end if;
      rule.anchor := ledger.bill_day(request->>'anchor');
      rule.finish := case when request->>'finish' is not null then ledger.bill_day(request->>'finish') end;
      rule.cadence := request->>'cadence';
      rule.step := (request->>'step')::integer;
      if rule.step>366 or (rule.cadence='once' and rule.step<>1) or rule.finish<rule.anchor
        or jsonb_array_length(request->'weekdays')>7
        or exists(select from jsonb_array_elements(request->'weekdays') d
          where jsonb_typeof(d)<>'number' or d::text !~ '^[1-7]$')
        or (rule.cadence<>'weeks' and request->'weekdays'<>'[]'::jsonb) then
        raise exception 'Invalid recurrence dates or interval' using errcode='22023';
      end if;
      select coalesce(array_agg(distinct d::smallint order by d::smallint),array[]::smallint[]) into rule.weekdays
        from jsonb_array_elements_text(request->'weekdays') d;
      if rule.cadence='weeks' and cardinality(rule.weekdays)=0 then
        rule.weekdays := array[extract(isodow from rule.anchor)::smallint];
      end if;
      amount := ledger.activity_amount(request->'amount');
      source_id := (request->>'walletId')::uuid;
      destination_id := (request->>'destinationId')::uuid;
      label_id := (request->>'labelId')::uuid;
      if source_id is null or destination_id=source_id
        or (entry_kind='transfer')<>(destination_id is not null) or (entry_kind='transfer')=(label_id is not null) then
        raise exception 'Choose the wallets and category for this schedule' using errcode='22023';
      end if;
      rule.user_id := owner_id;
      rule.schedule_id := schedule.id;
      rule.revision := case when action='create' then 1 else schedule.revision+1 end;
      rule.effective_on := case when action='create' then rule.anchor else as_of end;
      rule.next_from := greatest(rule.anchor,rule.effective_on);
      rule.template := jsonb_build_object('name',name,'category',category,'kind',entry_kind,'amount',amount::text,
        'walletId',source_id,'destinationId',destination_id,'labelId',label_id,'auto',(request->>'auto')::boolean);
    else
      if request-array['action','id','version']<>'{}'::jsonb then
        raise exception 'Invalid schedule state command' using errcode='22023';
      end if;
      if action='resume' then
        select * into strict rule from ledger.bill_rules r where r.user_id=owner_id
          and r.schedule_id=schedule.id and r.revision=schedule.revision;
        source_id := (rule.template->>'walletId')::uuid;
        destination_id := (rule.template->>'destinationId')::uuid;
        label_id := (rule.template->>'labelId')::uuid;
        entry_kind := rule.template->>'kind';
      end if;
    end if;

    if action in ('create','edit','resume') then
      wallet_ids := array_remove(array[source_id,destination_id],null);
      perform ledger.lock_activity_wallets(wallet_ids);
      perform ledger.lock_labels(owner_id);
      if exists(select from ledger.wallets w where w.user_id=owner_id and w.id=any(wallet_ids)
          and w.opened_on>rule.next_from and action<>'resume')
        or (entry_kind='income' and not exists(select from ledger.accounts a
          where a.user_id=owner_id and a.id=source_id and a.class='asset'))
        or (entry_kind='transfer' and (select count(*) from ledger.accounts a where a.user_id=owner_id
          and a.id=any(wallet_ids) and a.class='liability')=2)
        or (label_id is not null and not exists(select from ledger.labels l where l.user_id=owner_id
          and l.id=label_id and l.kind=entry_kind and l.archived_at is null)) then
        raise exception 'Check the active wallets, opening dates and category' using errcode='22023';
      end if;
    end if;

    if action<>'create' then
      update ledger.bill_schedules s set version=s.version+1,
        revision=case when action='edit' then rule.revision else s.revision end,
        state=case action when 'pause' then 'paused' when 'end' then 'ended' when 'resume' then 'active' else s.state end
        where s.user_id=owner_id and s.id=schedule.id returning * into schedule;
    end if;
    delete from ledger.wallet_schedule_links l where l.user_id=owner_id and l.schedule_id=schedule.id;
    if schedule.state='active' then
      insert into ledger.wallet_schedule_links(user_id,wallet_id,schedule_id)
        select owner_id,id,schedule.id from unnest(wallet_ids) id;
    end if;
    if action in ('edit','end') then
      update ledger.bill_rules r set ends_before=greatest(r.effective_on,as_of)
        where r.user_id=owner_id and r.schedule_id=schedule.id and r.ends_before is null;
      -- Open exceptions and every previously settled date keep their snapshots.
      update ledger.bill_occurrences o set state='cancelled',version=o.version+1
        where o.user_id=owner_id and o.schedule_id=schedule.id and (case when action='end' then o.due_on else o.nominal_on end)>=as_of and o.state='pending'
          and (action='end' or not o.rescheduled)
          and not exists(select from ledger.bill_payments p where p.user_id=o.user_id and p.occurrence_id=o.id);
    end if;
    if action in ('create','edit') then insert into ledger.bill_rules values(rule.*); end if;
    if schedule.state='active' then perform ledger.materialize_bills(rule,as_of+60); end if;
  else
    select * into occurrence from ledger.bill_occurrences o where o.user_id=owner_id
      and o.schedule_id=schedule.id and o.id=(request->>'occurrenceId')::uuid;
    if not found then raise exception 'Occurrence unavailable' using errcode='P0002'; end if;
    if occurrence.version is distinct from (request->>'version')::integer then
      raise exception 'Occurrence changed' using errcode='40001';
    end if;
    if request-array['action','id','occurrenceId','version','date','activityId','confirmNew']<>'{}'::jsonb
      or (action='reopen' and occurrence.state<>'skipped')
      or (action<>'reopen' and occurrence.state<>'pending')
      or exists(select from ledger.bill_history(owner_id,occurrence.id) h where not h.voided) then
      raise exception 'Occurrence already settled or unavailable' using errcode='PT409';
    end if;
    if action='pay' then
      paid_on := ledger.bill_day(request->>'date');
      if paid_on>as_of then raise exception 'Choose a payment date up to today' using errcode='22023'; end if;
      if request->'confirmNew' is distinct from 'true'::jsonb and exists(
          select from ledger.bill_candidates(owner_id,occurrence.template,occurrence.due_on,as_of)) then
        raise exception 'Match the existing payment or confirm a separate payment' using errcode='PT428';
      end if;
      perform ledger.post_bill(occurrence,paid_on);
    elsif action='match' then
      select a.id into claimed_payment from ledger.activity a join ledger.activity_events e
        on e.user_id=a.user_id and e.entry_id=a.current_entry_id
        where a.user_id=owner_id and a.id=(request->>'activityId')::uuid and not a.voided
          and ledger.bill_matches(occurrence.template,e.payload)
          and not exists(select from ledger.bill_payments p where p.user_id=a.user_id and p.activity_id=a.id);
      if claimed_payment is null then raise exception 'Matching transaction unavailable' using errcode='P0002'; end if;
      insert into ledger.bill_payments(user_id,activity_id,occurrence_id) values(owner_id,claimed_payment,occurrence.id);
    end if;
    update ledger.bill_occurrences o set version=o.version+1,
      state=case action when 'skip' then 'skipped' when 'reopen' then 'pending' else o.state end,
      due_on=case when action='reschedule' then ledger.bill_day(request->>'date') else o.due_on end,
      rescheduled=o.rescheduled or action='reschedule',
      needs_review=case when action in ('pay','match') then false when action='reopen' then true else o.needs_review end
      where o.user_id=owner_id and o.id=occurrence.id;
  end if;
  insert into ledger.bill_receipts values(owner_id,operation,signature,schedule.id);
  return schedule.id;
end;
$$;

-- A newer manual-review preference suppresses automatic posting for older snapshots too.
create function ledger.unposted_autobills(owner_id uuid,through_day date)
returns setof ledger.bill_occurrences
language sql stable security invoker set search_path='' as $$
  select o.* from ledger.bill_occurrences o
  join ledger.bill_schedules s on s.user_id=o.user_id and s.id=o.schedule_id
  join ledger.bill_rules r on r.user_id=s.user_id and r.schedule_id=s.id and r.revision=s.revision
  where o.user_id=owner_id and s.state='active' and o.state='pending' and o.due_on<=through_day
    and r.template->'auto'='true'::jsonb and o.template->'auto'='true'::jsonb and not o.needs_review
    and not exists(select from ledger.bill_payments p where p.user_id=o.user_id and p.occurrence_id=o.id)
$$;

create function ledger.bill_sync() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  as_of date := (now() at time zone 'Asia/Manila')::date;
  rule ledger.bill_rules;
  occurrence ledger.bill_occurrences;
  posted integer := 0;
  backlog boolean;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,501));
  for rule in select r.* from ledger.bill_rules r join ledger.bill_schedules s
      on s.user_id=r.user_id and s.id=r.schedule_id
      where r.user_id=owner_id and s.state<>'paused'
        and r.next_from<=least(as_of+60,ledger.bill_rule_due(r))
      order by r.next_from,r.schedule_id,r.revision limit 12
  loop
    perform ledger.materialize_bills(rule,as_of+60);
  end loop;
  for occurrence in select * from ledger.unposted_autobills(owner_id,as_of) o
      order by o.due_on,o.id limit 12
  loop
    begin
      if exists(select from ledger.bill_candidates(owner_id,occurrence.template,occurrence.due_on,as_of)) then
        raise exception 'Possible existing payment' using errcode='PT428';
      end if;
      perform ledger.post_bill(occurrence,occurrence.due_on);
      update ledger.bill_occurrences o set version=o.version+1 where o.user_id=owner_id and o.id=occurrence.id;
      posted := posted+1;
    exception when sqlstate 'PT428' or sqlstate 'PT409' or sqlstate '22023' or no_data_found then
      update ledger.bill_occurrences o set needs_review=true,version=o.version+1
        where o.user_id=owner_id and o.id=occurrence.id;
    end;
  end loop;
  select exists(select from ledger.bill_rules r join ledger.bill_schedules s on s.user_id=r.user_id and s.id=r.schedule_id
    where r.user_id=owner_id and s.state<>'paused' and r.next_from<=least(as_of+60,ledger.bill_rule_due(r)))
    or exists(select from ledger.unposted_autobills(owner_id,as_of))
    into backlog;
  return jsonb_build_object('more',backlog,'posted',posted);
end;
$$;

create function ledger.bill_schedule_read(s ledger.bill_schedules,r ledger.bill_rules,as_of date) returns jsonb
language sql stable security invoker set search_path='' return
  jsonb_build_object('id',s.id,'version',s.version,'state',s.state,'template',r.template,
    'anchor',r.anchor,'finish',r.finish,'cadence',r.cadence,'step',r.step,'weekdays',r.weekdays,
    'preview',coalesce((select jsonb_agg(d order by d)
      from ledger.bill_dates(r.anchor,r.cadence,r.step,r.weekdays,greatest(r.effective_on,as_of),ledger.bill_rule_due(r),3) d),
      '[]'::jsonb));

create function ledger.bill_occurrence_read(o ledger.bill_occurrences,as_of date) returns jsonb
language sql stable security invoker set search_path='' as $$
  with history as materialized (select * from ledger.bill_history(o.user_id,o.id))
  select jsonb_build_object('id',o.id,'scheduleId',o.schedule_id,'version',o.version,'template',o.template,
    'nominal',o.nominal_on,'due',o.due_on,
    'status',case
      when exists(select from history where not voided) then 'paid'
      when o.state<>'pending' then o.state
      when o.due_on<as_of then 'late' when o.due_on=as_of then 'due' else 'upcoming' end,
    'review',o.state='pending' and (o.needs_review or exists(select from history))
      and not exists(select from history where not voided),
    'history',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'date',h.day,'voided',h.voided))
      from history h),'[]'::jsonb))
$$;

create function ledger.bill_list(view_name text,page_no integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  as_of date := (now() at time zone 'Asia/Manila')::date;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if page_no is null or page_no not between 0 and 100000 or view_name is null
    or view_name not in ('schedules','subscriptions','upcoming','late','paid','skipped','reminders') then
    raise exception 'Invalid bills page' using errcode='22023';
  end if;
  if view_name in ('schedules','subscriptions') then
    return (
      with page as materialized (
        select s as schedule,r as rule,r.template->>'name' as name,s.id
        from ledger.bill_schedules s join ledger.bill_rules r
          on r.user_id=s.user_id and r.schedule_id=s.id and r.revision=s.revision
        where s.user_id=owner_id and (view_name='schedules' or r.template->>'category'='subscription') order by name,s.id limit 21 offset page_no*20
      )
      select jsonb_build_object('more',(select count(*)>20 from page),'rows','[]'::jsonb,
        'schedules',coalesce(jsonb_agg(ledger.bill_schedule_read(p.schedule,p.rule,as_of) order by p.name,p.id),'[]'::jsonb))
        from (select * from page order by name,id limit 20) p
    );
  end if;
  return (
    with page as materialized (
      select o as occurrence,o.id,case when view_name in ('paid','skipped') then -1 else 1 end
        *(o.due_on-date '2000-01-01') as sort_day
      from ledger.bill_occurrences o join ledger.bill_schedules s on s.user_id=o.user_id and s.id=o.schedule_id
      cross join lateral (select exists(select from ledger.bill_history(o.user_id,o.id) h where not h.voided) as paid) p
      where o.user_id=owner_id and (
        view_name='paid' and p.paid or view_name='skipped' and o.state='skipped'
        or o.state='pending' and not p.paid and (
          view_name='upcoming' and o.due_on>=as_of and s.state='active'
          or view_name='late' and o.due_on<as_of
          or view_name='reminders' and o.due_on<=as_of+30 and s.state<>'paused'))
      order by sort_day,o.id limit 21 offset page_no*20
    )
    select jsonb_build_object('more',(select count(*)>20 from page),'schedules','[]'::jsonb,
      'rows',coalesce(jsonb_agg(ledger.bill_occurrence_read(p.occurrence,as_of) order by p.sort_day,p.id),'[]'::jsonb))
      from (select * from page order by sort_day,id limit 20) p
  );
end;
$$;

create function ledger.bill_detail(schedule_id uuid,occurrence_id uuid default null,page_no integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  as_of date := (now() at time zone 'Asia/Manila')::date;
  schedule ledger.bill_schedules;
  rule ledger.bill_rules;
  selected ledger.bill_occurrences;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if page_no is null or page_no not between 0 and 100000 then raise exception 'Invalid bills page' using errcode='22023'; end if;
  select * into schedule from ledger.bill_schedules s where s.user_id=owner_id and s.id=schedule_id;
  if not found then raise exception 'Schedule unavailable' using errcode='P0002'; end if;
  select * into strict rule from ledger.bill_rules r where r.user_id=owner_id
    and r.schedule_id=schedule.id and r.revision=schedule.revision;
  if occurrence_id is not null then
    select * into selected from ledger.bill_occurrences o where o.user_id=owner_id
      and o.schedule_id=schedule.id and o.id=occurrence_id;
    if not found then raise exception 'Occurrence unavailable' using errcode='P0002'; end if;
  end if;
  return (
    with page as materialized (
      select o as occurrence,o.due_on,o.id from ledger.bill_occurrences o where o.user_id=owner_id
        and o.schedule_id=schedule.id and (occurrence_id is null or o.id=occurrence_id)
      order by o.due_on desc,o.id desc limit 31 offset page_no*30
    )
    select jsonb_build_object('schedule',ledger.bill_schedule_read(schedule,rule,as_of),
      'more',(select count(*)>30 from page),'rows',coalesce(
        jsonb_agg(ledger.bill_occurrence_read(p.occurrence,as_of) order by p.due_on desc,p.id desc),'[]'::jsonb),
      'candidates',case when selected.id is null or selected.state<>'pending' then '[]'::jsonb
        else coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'date',c.day,'note',c.note))
          from ledger.bill_candidates(owner_id,selected.template,selected.due_on) c),'[]'::jsonb) end)
    from (select * from page order by due_on desc,id desc limit 30) p
  );
end;
$$;

create function api.bill_list(view_name text,page_no integer) returns jsonb
language sql stable security invoker set search_path='' return ledger.bill_list(view_name,page_no);
create function api.bill_detail(schedule_id uuid,occurrence_id uuid default null,page_no integer default 0) returns jsonb
language sql stable security invoker set search_path='' return ledger.bill_detail(schedule_id,occurrence_id,page_no);
create function api.bill_command(operation uuid,request jsonb) returns uuid
language sql security invoker set search_path='' return ledger.bill_command(operation,request);
create function api.bill_sync() returns jsonb
language sql security invoker set search_path='' return ledger.bill_sync();

revoke all on function ledger.bill_dates(date,text,integer,smallint[],date,date,integer),ledger.bill_day(text),
  ledger.bill_rule_due(ledger.bill_rules),ledger.materialize_bills(ledger.bill_rules,date),
  ledger.bill_matches(jsonb,jsonb),ledger.bill_candidates(uuid,jsonb,date,date),ledger.bill_history(uuid,uuid),
  ledger.post_bill(ledger.bill_occurrences,date),ledger.protect_bill_payment(),ledger.bill_command(uuid,jsonb),
  ledger.bill_sync(),ledger.unposted_autobills(uuid,date),ledger.bill_schedule_read(ledger.bill_schedules,ledger.bill_rules,date),
  ledger.bill_occurrence_read(ledger.bill_occurrences,date),ledger.bill_list(text,integer),
  ledger.bill_detail(uuid,uuid,integer),api.bill_command(uuid,jsonb),api.bill_sync(),
  api.bill_list(text,integer),api.bill_detail(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function ledger.bill_dates(date,text,integer,smallint[],date,date,integer),ledger.bill_day(text),
  ledger.bill_rule_due(ledger.bill_rules),ledger.materialize_bills(ledger.bill_rules,date),ledger.bill_matches(jsonb,jsonb),
  ledger.bill_candidates(uuid,jsonb,date,date),ledger.bill_history(uuid,uuid),ledger.post_bill(ledger.bill_occurrences,date),
  ledger.bill_schedule_read(ledger.bill_schedules,ledger.bill_rules,date),ledger.bill_occurrence_read(ledger.bill_occurrences,date),
  ledger.unposted_autobills(uuid,date) to money_bill_writer;
grant execute on function ledger.bill_command(uuid,jsonb),ledger.bill_sync(),ledger.bill_list(text,integer),
  ledger.bill_detail(uuid,uuid,integer),api.bill_command(uuid,jsonb),api.bill_sync(),
  api.bill_list(text,integer),api.bill_detail(uuid,uuid,integer) to authenticated;

grant create on schema ledger to money_bill_writer;
alter function ledger.bill_command(uuid,jsonb) owner to money_bill_writer;
alter function ledger.bill_sync() owner to money_bill_writer;
alter function ledger.bill_list(text,integer) owner to money_bill_writer;
alter function ledger.bill_detail(uuid,uuid,integer) owner to money_bill_writer;
alter function ledger.protect_bill_payment() owner to money_bill_writer;
revoke create on schema ledger from money_bill_writer;
