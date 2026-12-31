-- The activity record points to a revision. Earlier journal rows remain immutable.
create table ledger.activity (
  user_id uuid not null,
  id uuid not null,
  kind text not null check (kind in ('expense','income','transfer','card_payment','refund','reimbursement')),
  current_entry_id uuid not null,
  version integer not null default 1 check (version > 0),
  voided boolean not null default false,
  origin_id uuid,
  origin_entry_id uuid,
  origin_line integer,
  primary key (user_id,id),
  foreign key (user_id,id) references ledger.transactions(user_id,id),
  foreign key (user_id,origin_id) references ledger.activity(user_id,id),
  foreign key (user_id,origin_entry_id,origin_line) references ledger.postings(user_id,entry_id,line_no) match simple,
  check ((origin_id is not null) = (kind in ('refund','reimbursement'))),
  check ((origin_id is null and origin_entry_id is null and origin_line is null)
    or (origin_id is not null and origin_entry_id is not null and origin_line >= 2))
);
create index activity_origin on ledger.activity(user_id,origin_id) where not voided;

create table ledger.activity_events (
  user_id uuid not null,
  entry_id uuid not null,
  transaction_id uuid not null,
  payload jsonb not null,
  copied_from uuid,
  reverses uuid,
  refund_entry_id uuid,
  refund_line integer,
  primary key(user_id,entry_id),
  unique(user_id,transaction_id,entry_id),
  unique(user_id,reverses),
  foreign key(user_id,entry_id) references ledger.journal_entries(user_id,id),
  foreign key(user_id,transaction_id) references ledger.transactions(user_id,id),
  foreign key(user_id,copied_from) references ledger.activity_events(user_id,entry_id),
  foreign key(user_id,reverses) references ledger.activity_events(user_id,entry_id),
  foreign key(user_id,refund_entry_id,refund_line) references ledger.postings(user_id,entry_id,line_no),
  check (reverses is null or (copied_from is not null and reverses=copied_from))
);
alter table ledger.activity add foreign key(user_id,id,current_entry_id)
  references ledger.activity_events(user_id,transaction_id,entry_id);
create trigger keep_activity_event before update or delete on ledger.activity_events
  for each row execute function ledger.reject_change();

create table ledger.activity_receipts (
  user_id uuid not null,
  operation_id uuid not null,
  fingerprint bytea not null,
  activity_id uuid not null,
  primary key(user_id,operation_id),
  foreign key(user_id,activity_id) references ledger.activity(user_id,id)
);

create role money_activity_writer nologin noinherit nobypassrls;
grant money_activity_writer to postgres;
grant usage on schema ledger to money_activity_writer;
grant execute on function ledger.label_owner(), ledger.lock_labels(uuid) to money_activity_writer;
do $$
declare relation regclass;
begin
  foreach relation in array array['ledger.activity'::regclass,'ledger.activity_events'::regclass,
    'ledger.activity_receipts'::regclass]
  loop
    execute format('alter table %s enable row level security',relation);
    execute format('revoke all on %s from public,anon,authenticated,service_role',relation);
  end loop;
  foreach relation in array array['ledger.activity'::regclass,'ledger.activity_events'::regclass,
    'ledger.activity_receipts'::regclass,'ledger.accounts'::regclass,'ledger.wallets'::regclass,
    'ledger.labels'::regclass,'ledger.posting_categories'::regclass,'ledger.entry_tags'::regclass,
    'ledger.transactions'::regclass,'ledger.journal_entries'::regclass,'ledger.postings'::regclass]
  loop
    execute format('grant select on %s to money_activity_writer',relation);
    execute format('create policy activity_read on %s for select to money_activity_writer using (user_id=(select ledger.label_owner()))',relation);
    if relation not in ('ledger.accounts'::regclass,'ledger.wallets'::regclass,'ledger.labels'::regclass) then
      execute format('grant insert on %s to money_activity_writer',relation);
      execute format('create policy activity_insert on %s for insert to money_activity_writer with check (user_id=(select ledger.label_owner()))',relation);
    end if;
  end loop;
end;
$$;
grant update(current_entry_id,version,voided) on ledger.activity to money_activity_writer;
create policy activity_update on ledger.activity for update to money_activity_writer
  using (user_id=(select ledger.label_owner())) with check (user_id=(select ledger.label_owner()));

-- Share the wallet row lock with archiving and balance corrections.
create function ledger.lock_activity_wallets(wallet_ids uuid[]) returns void
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := ledger.wallet_owner();
  locked record;
  count_locked integer := 0;
begin
  for locked in select id,archived_at from ledger.wallets
    where user_id=owner_id and id=any(wallet_ids) order by id for update
  loop
    if locked.archived_at is not null then
      raise exception 'Restore archived wallets first' using errcode='PT409';
    end if;
    count_locked := count_locked+1;
  end loop;
  if count_locked<>cardinality(wallet_ids) then
    raise exception 'Wallet unavailable' using errcode='P0002';
  end if;
end;
$$;
revoke all on function ledger.lock_activity_wallets(uuid[]) from public,anon,authenticated,service_role;
grant execute on function ledger.lock_activity_wallets(uuid[]) to money_activity_writer;
grant create on schema ledger to money_wallet_writer;
alter function ledger.lock_activity_wallets(uuid[]) owner to money_wallet_writer;
revoke create on schema ledger from money_wallet_writer;

-- Snapshot copies can only originate from a server-written activity event.
create or replace function ledger.snapshot_category() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  label ledger.labels;
  category_root ledger.labels;
  account_class text;
  event ledger.activity_events;
  source ledger.posting_categories;
begin
  perform ledger.lock_labels(new.user_id);
  -- The browser never has these privileges. Legacy SQL fixtures have no activity event.
  select * into event from ledger.activity_events e
    where e.user_id=new.user_id and e.entry_id=new.entry_id;
  if event.copied_from is not null or event.refund_entry_id is not null then
    select * into strict source from ledger.posting_categories c
      where c.user_id=new.user_id and c.entry_id=coalesce(event.copied_from,event.refund_entry_id)
      and c.line_no=case when event.copied_from is not null then new.line_no else event.refund_line end;
    new.label_id := source.label_id;
    new.label_name := source.label_name;
    new.root_id := source.root_id;
    new.root_name := source.root_name;
    return new;
  end if;
  select * into label from ledger.labels l where l.user_id=new.user_id and l.id=new.label_id;
  select a.class into account_class from ledger.postings p join ledger.accounts a
    on a.user_id=p.user_id and a.id=p.account_id
    where p.user_id=new.user_id and p.entry_id=new.entry_id and p.line_no=new.line_no
      and a.system_purpose in ('income','expense');
  if label.id is null or label.archived_at is not null or account_class is null or label.kind <> account_class then
    raise exception 'Category unavailable for this posting' using errcode='22023';
  end if;
  select * into strict category_root from ledger.labels l
    where l.user_id=new.user_id and l.id=coalesce(label.parent_id,label.id);
  if category_root.archived_at is not null then
    raise exception 'Category group is archived' using errcode='22023';
  end if;
  new.label_name := label.name;
  new.root_id := category_root.id;
  new.root_name := category_root.name;
  return new;
end;
$$;
create or replace function ledger.snapshot_tag() returns trigger
language plpgsql security invoker set search_path='' as $$
declare source_entry uuid;
begin
  perform ledger.lock_labels(new.user_id);
  select copied_from into source_entry from ledger.activity_events
    where user_id=new.user_id and entry_id=new.entry_id;
  if source_entry is not null then
    select t.label_name into new.label_name from ledger.entry_tags t
      where t.user_id=new.user_id and t.entry_id=source_entry and t.label_id=new.label_id;
  else
    select l.name into new.label_name from ledger.labels l
      where l.user_id=new.user_id and l.id=new.label_id and l.kind='tag' and l.archived_at is null;
  end if;
  if new.label_name is null then raise exception 'Tag unavailable' using errcode='22023'; end if;
  return new;
end;
$$;

create function ledger.activity_amount(val jsonb) returns bigint
language plpgsql immutable security invoker set search_path='' as $$
begin
  if jsonb_typeof(val) is distinct from 'string' or (val#>>'{}') !~ '^[1-9][0-9]{0,18}$' then
    raise exception 'Enter a positive amount in centavos' using errcode='22023';
  end if;
  return (val#>>'{}')::bigint;
end;
$$;

-- This helper only takes normalized input from the guarded command.
create function ledger.write_activity_entry(owner_id uuid, activity_id uuid, revision_no integer,
  event_date date, details jsonb, copy_entry uuid, reverse_entry boolean, refund_entry uuid, refund_line_no integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
  generated_entry uuid := gen_random_uuid();
  wallet_id uuid := (details->>'walletId')::uuid;
  destination uuid := (details->>'destinationId')::uuid;
  kind text := details->>'kind';
  amount bigint := ledger.activity_amount(details->'amount');
  fee bigint := coalesce((details->>'fee')::bigint,0);
  system_id uuid;
  size integer := 2;
  line integer := 2;
  part jsonb;
begin
  if copy_entry is not null then
    select line_count into strict size from ledger.journal_entries
      where user_id=owner_id and id=copy_entry;
  elsif kind in ('expense','income') then
    size := 1+jsonb_array_length(details->'parts');
  elsif fee>0 then size := 3;
  end if;
  insert into ledger.journal_entries(user_id,id,transaction_id,revision,effective_date,line_count)
    values(owner_id,generated_entry,activity_id,revision_no,event_date,size);
  insert into ledger.activity_events(user_id,entry_id,transaction_id,payload,copied_from,reverses,refund_entry_id,refund_line)
    values(owner_id,generated_entry,activity_id,details,copy_entry,
      case when reverse_entry then copy_entry end,refund_entry,refund_line_no);

  if copy_entry is not null then
    insert into ledger.postings(user_id,entry_id,line_no,account_id,amount_minor)
      select owner_id,generated_entry,p.line_no,p.account_id,
        case when reverse_entry then -p.amount_minor else p.amount_minor end
      from ledger.postings p where p.user_id=owner_id and p.entry_id=copy_entry;
    insert into ledger.posting_categories(user_id,entry_id,line_no,label_id)
      select owner_id,generated_entry,c.line_no,c.label_id from ledger.posting_categories c
        where c.user_id=owner_id and c.entry_id=copy_entry;
    insert into ledger.entry_tags(user_id,entry_id,label_id)
      select owner_id,generated_entry,t.label_id from ledger.entry_tags t
        where t.user_id=owner_id and t.entry_id=copy_entry;
  else
    insert into ledger.postings(user_id,entry_id,line_no,account_id,amount_minor)
      values(owner_id,generated_entry,1,wallet_id,
        case when kind in ('income','refund','reimbursement') then amount else -(amount+fee) end);
    if kind in ('transfer','card_payment') then
      insert into ledger.postings values(owner_id,generated_entry,2,destination,amount);
      if fee>0 then
        select id into strict system_id from ledger.accounts where user_id=owner_id and system_purpose='expense';
        insert into ledger.postings values(owner_id,generated_entry,3,system_id,fee);
        insert into ledger.posting_categories(user_id,entry_id,line_no,label_id)
          values(owner_id,generated_entry,3,(details->>'feeCategory')::uuid);
      end if;
    elsif kind in ('refund','reimbursement') then
      select id into strict system_id from ledger.accounts where user_id=owner_id and system_purpose='expense';
      insert into ledger.postings values(owner_id,generated_entry,2,system_id,-amount);
      insert into ledger.posting_categories(user_id,entry_id,line_no,label_id)
        select owner_id,generated_entry,2,c.label_id from ledger.posting_categories c
          where c.user_id=owner_id and c.entry_id=refund_entry and c.line_no=refund_line_no;
      if not found then raise exception 'Original expense line unavailable' using errcode='P0002'; end if;
    else
      select id into strict system_id from ledger.accounts where user_id=owner_id and system_purpose=kind;
      for part in select value from jsonb_array_elements(details->'parts') loop
        insert into ledger.postings values(owner_id,generated_entry,line,system_id,
          ledger.activity_amount(part->'amount') * case when kind='income' then -1 else 1 end);
        insert into ledger.posting_categories(user_id,entry_id,line_no,label_id)
          values(owner_id,generated_entry,line,(part->>'labelId')::uuid);
        line := line+1;
      end loop;
    end if;
    insert into ledger.entry_tags(user_id,entry_id,label_id)
      select owner_id,generated_entry,value::uuid from jsonb_array_elements_text(details->'tags');
  end if;
  return generated_entry;
end;
$$;

create function ledger.activity_command(operation uuid, request jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  verb text := request->>'action';
  signature bytea := sha256(convert_to(request::text,'UTF8'));
  receipt ledger.activity_receipts;
  current_row ledger.activity;
  origin ledger.activity;
  prior ledger.activity_events;
  activity_id uuid;
  kind text;
  date_of_entry date;
  old_date date;
  revision_no integer := 1;
  wallet_id uuid;
  destination uuid;
  wallets uuid[] := array[]::uuid[];
  wallet ledger.wallets;
  dest ledger.wallets;
  wallet_class text;
  dest_class text;
  amount bigint;
  fee bigint := 0;
  parts jsonb;
  tags jsonb;
  details jsonb;
  note text;
  expected bigint;
  credits numeric;
  entry uuid;
  source_line integer;
begin
  if owner_id is null or operation is null or verb is null or verb not in ('create','edit','void','undo') then
    raise exception 'Invalid activity command' using errcode='22023';
  end if;
  -- All activity writes for an owner share a lock, including linked refund caps.
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,501));
  select * into receipt from ledger.activity_receipts r where r.user_id=owner_id and r.operation_id=operation;
  if found then
    if receipt.fingerprint<>signature then raise exception 'Operation already used' using errcode='22023'; end if;
    return receipt.activity_id;
  end if;

  if verb<>'create' then
    select * into current_row from ledger.activity a where a.user_id=owner_id and a.id=(request->>'id')::uuid;
    if not found then raise exception 'Activity unavailable' using errcode='P0002'; end if;
    if current_row.version is distinct from (request->>'version')::integer
      or current_row.voided<>(verb='undo') then raise exception 'Activity changed' using errcode='40001'; end if;
    if exists(select from ledger.activity a where a.user_id=owner_id and a.origin_id=current_row.id and not a.voided) then
      raise exception 'Resolve active refunds before changing the original' using errcode='PT409';
    end if;
    activity_id := current_row.id;
    revision_no := current_row.version*2+1;
    select * into strict prior from ledger.activity_events e
      where e.user_id=owner_id and e.entry_id=current_row.current_entry_id;
    select effective_date into strict old_date from ledger.journal_entries
      where user_id=owner_id and id=prior.entry_id;
    wallets := array[(prior.payload->>'walletId')::uuid,(prior.payload->>'destinationId')::uuid];
    kind := current_row.kind;
    source_line := current_row.origin_line;
  else
    kind := request->>'kind';
    source_line := (request->>'originLine')::integer;
  end if;

  if verb in ('create','edit') then
    if kind is null or kind not in ('expense','income','transfer','card_payment','refund','reimbursement')
      or (verb='edit' and request->>'kind' is distinct from kind)
      or (request->>'date') is null or (request->>'date') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or (request ? 'note' and jsonb_typeof(request->'note') <> 'string') then
      raise exception 'Invalid activity details' using errcode='22023';
    end if;
    date_of_entry := (request->>'date')::date;
    note := coalesce(btrim(request->>'note'),'');
    if length(note)>500 or date_of_entry>(now() at time zone 'Asia/Manila')::date then
      raise exception 'Check note length and date' using errcode='22023';
    end if;
    amount := ledger.activity_amount(request->'amount');
    wallet_id := (request->>'walletId')::uuid;
    if wallet_id is null then raise exception 'Choose a wallet' using errcode='22023'; end if;
    wallets := array_append(wallets,wallet_id);
    if kind in ('transfer','card_payment') then
      destination := (request->>'destinationId')::uuid;
      if destination is null or destination=wallet_id then
        raise exception 'Choose a different destination' using errcode='22023';
      end if;
      wallets := array_append(wallets,destination);
      if request->>'fee' is not null then
        fee := ledger.activity_amount(request->'fee');
        if request->>'feeCategory' is null then raise exception 'Choose a fee category' using errcode='22023'; end if;
      end if;
    elsif kind in ('expense','income') then
      parts := request->'parts';
      if jsonb_typeof(parts) is distinct from 'array' then
        raise exception 'Choose a category' using errcode='22023';
      end if;
      if jsonb_array_length(parts) not between 1 and 20
        or (select sum(ledger.activity_amount(value->'amount')) from jsonb_array_elements(parts)) is distinct from amount::numeric then
        raise exception 'Split amounts must equal the total' using errcode='22023';
      end if;
    end if;
    tags := coalesce(request->'tags','[]'::jsonb);
    if jsonb_typeof(tags) is distinct from 'array' then raise exception 'Invalid tags' using errcode='22023'; end if;
    if jsonb_array_length(tags)>10 or
      (select count(distinct value::uuid) from jsonb_array_elements_text(tags))<>jsonb_array_length(tags) then
      raise exception 'Choose up to ten different tags' using errcode='22023';
    end if;
  else
    date_of_entry := old_date;
    amount := ledger.activity_amount(prior.payload->'amount');
  end if;

  select coalesce(array_agg(distinct id order by id),array[]::uuid[]) into wallets
    from unnest(wallets) id where id is not null;
  perform ledger.lock_activity_wallets(wallets);
  perform ledger.lock_labels(owner_id);

  if verb in ('create','edit') then
    select * into strict wallet from ledger.wallets where user_id=owner_id and id=wallet_id;
    select class into strict wallet_class from ledger.accounts where user_id=owner_id and id=wallet_id;
    if date_of_entry<wallet.opened_on or (kind='income' and wallet_class<>'asset') then
      raise exception 'Check wallet type and opening date' using errcode='22023';
    end if;
    if destination is not null then
      select * into strict dest from ledger.wallets where user_id=owner_id and id=destination;
      select class into strict dest_class from ledger.accounts where user_id=owner_id and id=destination;
      if date_of_entry<dest.opened_on or (wallet_class='liability' and dest_class='liability') or
        (kind='card_payment' and (wallet_class<>'asset' or dest.kind<>'credit_card')) then
        raise exception 'Check transfer or card payment wallets' using errcode='22023';
      end if;
    end if;
    details := jsonb_build_object('kind',kind,'amount',amount::text,'walletId',wallet_id,
      'walletName',wallet.name,'destinationId',destination,'destinationName',dest.name,
      'parts',coalesce(parts,'[]'::jsonb),'tags',tags,'note',note,'fee',fee::text,
      'feeCategory',case when fee>0 then (request->>'feeCategory')::uuid end);
  else
    details := prior.payload;
  end if;

  if kind in ('refund','reimbursement') and verb<>'void' then
    select * into origin from ledger.activity a where a.user_id=owner_id and a.kind='expense'
      and a.id=case when verb='create' then (request->>'originId')::uuid else current_row.origin_id end
      and not a.voided;
    if not found or (verb<>'create' and origin.current_entry_id is distinct from current_row.origin_entry_id) then
      raise exception 'Original expense changed or unavailable' using errcode='P0002';
    end if;
    select p.amount_minor into expected from ledger.postings p
      join ledger.posting_categories c on c.user_id=p.user_id and c.entry_id=p.entry_id and c.line_no=p.line_no
      join ledger.journal_entries e on e.user_id=p.user_id and e.id=p.entry_id
      where p.user_id=owner_id and p.entry_id=origin.current_entry_id and p.line_no=source_line
        and p.amount_minor>0 and e.effective_date<=date_of_entry;
    if expected is null then raise exception 'Choose an original line and valid credit date' using errcode='22023'; end if;
    select coalesce(sum((e.payload->>'amount')::numeric),0) into credits from ledger.activity a
      join ledger.activity_events e on e.user_id=a.user_id and e.entry_id=a.current_entry_id
      where a.user_id=owner_id and a.origin_entry_id=origin.current_entry_id and a.origin_line=source_line
        and not a.voided and a.id is distinct from activity_id;
    if amount+credits>expected then raise exception 'Amount exceeds the refundable balance' using errcode='PT409'; end if;
  end if;

  if verb='create' then
    insert into ledger.transactions(user_id) values(owner_id) returning id into activity_id;
  elsif verb in ('void','edit') then
    perform ledger.write_activity_entry(owner_id,activity_id,revision_no-1,old_date,prior.payload,prior.entry_id,true,null,null);
  end if;
  if verb<>'void' then
    entry := ledger.write_activity_entry(owner_id,activity_id,revision_no,date_of_entry,details,
      case when verb='undo' then prior.entry_id end,false,origin.current_entry_id,
      case when origin.id is not null then source_line end);
  end if;
  -- Check both legs while this caller's scoped RLS reads are in effect.
  set constraints ledger.balanced_header, ledger.balanced_lines immediate;
  set constraints ledger.balanced_header, ledger.balanced_lines deferred;
  if verb='create' then
    insert into ledger.activity(user_id,id,kind,current_entry_id,origin_id,origin_entry_id,origin_line)
      values(owner_id,activity_id,kind,entry,origin.id,origin.current_entry_id,case when origin.id is not null then source_line end);
  else
    update ledger.activity a set current_entry_id=coalesce(entry,current_row.current_entry_id),
      version=a.version+1,voided=(verb='void') where a.user_id=owner_id and a.id=activity_id;
  end if;
  insert into ledger.activity_receipts(user_id,operation_id,fingerprint,activity_id)
    values(owner_id,operation,signature,activity_id);
  return activity_id;
end;
$$;

create function ledger.activity_event_summary(owner_id uuid, event_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('entryId',e.id,'date',e.effective_date,'recordedAt',e.recorded_at,
    'revision',e.revision,'reversal',v.reverses is not null,'payload',v.payload,
    'categories',coalesce((
      select jsonb_agg(jsonb_build_object('line',c.line_no,'labelId',c.label_id,'name',c.label_name,
        'groupId',c.root_id,'group',c.root_name,'amount',p.amount_minor::text) order by c.line_no)
      from ledger.posting_categories c join ledger.postings p using(user_id,entry_id,line_no)
      where c.user_id=e.user_id and c.entry_id=e.id
    ),'[]'::jsonb),
    'tags',coalesce((
      select jsonb_agg(jsonb_build_object('id',t.label_id,'name',t.label_name) order by t.label_name,t.label_id)
      from ledger.entry_tags t where t.user_id=e.user_id and t.entry_id=e.id
    ),'[]'::jsonb))
  from ledger.journal_entries e join ledger.activity_events v on v.user_id=e.user_id and v.entry_id=e.id
  where e.user_id=owner_id and e.id=event_id
$$;

create function ledger.activity_detail(activity_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  result jsonb;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select jsonb_build_object('id',a.id,'kind',a.kind,'version',a.version,'voided',a.voided,
    'originId',a.origin_id,'originLine',a.origin_line,
    'current',ledger.activity_event_summary(owner_id,a.current_entry_id),
    'history',coalesce((select jsonb_agg(ledger.activity_event_summary(owner_id,e.id) order by e.revision desc)
      from ledger.journal_entries e where e.user_id=owner_id and e.transaction_id=a.id),'[]'::jsonb),
    'refunds',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,
      'amount',v.payload->>'amount','date',e.effective_date,'voided',r.voided) order by e.effective_date,r.id)
      from ledger.activity r
      join ledger.activity_events v on v.user_id=r.user_id and v.entry_id=r.current_entry_id
      join ledger.journal_entries e on e.user_id=r.user_id and e.id=r.current_entry_id
      where r.user_id=owner_id and r.origin_id=a.id),'[]'::jsonb),
    'refundable',coalesce((
      select jsonb_agg(jsonb_build_object('line',p.line_no,'name',c.label_name,'remaining',
        (p.amount_minor-(select coalesce(sum((v.payload->>'amount')::numeric),0)
          from ledger.activity r join ledger.activity_events v on v.user_id=r.user_id and v.entry_id=r.current_entry_id
          where r.user_id=owner_id and r.origin_entry_id=a.current_entry_id and r.origin_line=p.line_no and not r.voided))::text)
        order by p.line_no)
      from ledger.posting_categories c join ledger.postings p using(user_id,entry_id,line_no)
      where a.kind='expense' and not a.voided and c.user_id=owner_id and c.entry_id=a.current_entry_id
    ),'[]'::jsonb)
  ) into result from ledger.activity a where a.user_id=owner_id and a.id=activity_id;
  if result is null then raise exception 'Activity unavailable' using errcode='P0002'; end if;
  return result;
end;
$$;

create function ledger.activity_list(filters jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  search_text text := lower(left(btrim(coalesce(filters->>'query','')),120));
  day_from date := (filters->>'from')::date;
  day_to date := (filters->>'to')::date;
  filter_wallet uuid := (filters->>'walletId')::uuid;
  filter_category uuid := (filters->>'categoryId')::uuid;
  filter_tag uuid := (filters->>'tagId')::uuid;
  oldest boolean := coalesce(filters->>'sort'='oldest',false);
  cursor_date date := (filters->'cursor'->>'date')::date;
  cursor_time timestamptz := (filters->'cursor'->>'recordedAt')::timestamptz;
  cursor_id uuid := (filters->'cursor'->>'id')::uuid;
  min_amount bigint := (filters->>'minAmount')::bigint;
  max_amount bigint := (filters->>'maxAmount')::bigint;
  result jsonb;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  with matched as materialized (
    select a.id,a.kind,a.current_entry_id,a.voided,e.effective_date,e.recorded_at,
      v.payload,
      coalesce((select sum(p.amount_minor) from ledger.postings p join ledger.wallets w
        on w.user_id=p.user_id and w.id=p.account_id
        where p.user_id=owner_id and p.entry_id=e.id and (filter_wallet is null or w.id=filter_wallet)),0)
        as wallet_change
    from ledger.activity a
    join ledger.activity_events v on v.user_id=a.user_id and v.entry_id=a.current_entry_id
    join ledger.journal_entries e on e.user_id=a.user_id and e.id=a.current_entry_id
    where a.user_id=owner_id and (not a.voided or filters->>'includeVoided'='true')
      and (filters->>'kind' is null or a.kind=filters->>'kind')
      and (day_from is null or e.effective_date>=day_from)
      and (day_to is null or e.effective_date<=day_to)
      and (min_amount is null or (v.payload->>'amount')::bigint>=min_amount)
      and (max_amount is null or (v.payload->>'amount')::bigint<=max_amount)
      and (filter_wallet is null or v.payload->>'walletId'=filter_wallet::text
        or v.payload->>'destinationId'=filter_wallet::text)
      and (search_text='' or strpos(lower(concat_ws(' ',v.payload->>'note',v.payload->>'walletName',
        v.payload->>'destinationName')),search_text)>0 or exists(select from ledger.posting_categories c
          where c.user_id=owner_id and c.entry_id=e.id
            and strpos(lower(c.label_name||' '||c.root_name),search_text)>0)
        or exists(select from ledger.entry_tags t where t.user_id=owner_id and t.entry_id=e.id
          and strpos(lower(t.label_name),search_text)>0))
      and (filter_category is null or exists(select from ledger.posting_categories c
        where c.user_id=owner_id and c.entry_id=e.id and filter_category in (c.label_id,c.root_id)))
      and (filter_tag is null or exists(select from ledger.entry_tags t
        where t.user_id=owner_id and t.entry_id=e.id and t.label_id=filter_tag))
  ), page as (
    select m.* from matched m where cursor_id is null or
      case when oldest then (m.effective_date,m.recorded_at,m.id)>(cursor_date,cursor_time,cursor_id)
        else (m.effective_date,m.recorded_at,m.id)<(cursor_date,cursor_time,cursor_id) end
    order by case when oldest then m.effective_date end,case when oldest then m.recorded_at end,
      case when oldest then m.id end,m.effective_date desc,m.recorded_at desc,m.id desc
    limit 31
  ), ranked as (
    select p.*,row_number() over(order by case when oldest then p.effective_date end,
      case when oldest then p.recorded_at end,case when oldest then p.id end,
      p.effective_date desc,p.recorded_at desc,p.id desc) as seq from page p
  ), days as (
    select effective_date,sum(wallet_change) as total from matched
    where not voided and effective_date in (select effective_date from ranked where seq<=30)
    group by effective_date
  )
  select jsonb_build_object('rows',coalesce((select jsonb_agg(jsonb_build_object(
    'id',r.id,'kind',r.kind,'voided',r.voided,'date',r.effective_date,'recordedAt',r.recorded_at,
    'amount',r.payload->>'amount','walletName',r.payload->>'walletName',
    'destinationName',r.payload->>'destinationName','note',r.payload->>'note',
    'category',(select min(c.root_name) from ledger.posting_categories c
      where c.user_id=owner_id and c.entry_id=r.current_entry_id),
    'dailyChange',coalesce(d.total,0)::text) order by r.seq)
    from ranked r left join days d using(effective_date) where r.seq<=30),'[]'::jsonb),
    'count',(select count(*)::text from matched),'more',exists(select from ranked where seq=31))
  into result;
  return result;
end;
$$;

create function api.activity_command(operation uuid,request jsonb) returns uuid
language sql security invoker set search_path='' return ledger.activity_command(operation,request);
create function api.activity_detail(activity_id uuid) returns jsonb
language sql stable security invoker set search_path='' return ledger.activity_detail(activity_id);
create function api.activity_list(filters jsonb) returns jsonb
language sql stable security invoker set search_path='' return ledger.activity_list(filters);

revoke all on function ledger.activity_amount(jsonb),ledger.write_activity_entry(uuid,uuid,integer,date,jsonb,uuid,boolean,uuid,integer),
  ledger.activity_event_summary(uuid,uuid),ledger.activity_command(uuid,jsonb),ledger.activity_detail(uuid),ledger.activity_list(jsonb),
  api.activity_command(uuid,jsonb),api.activity_detail(uuid),api.activity_list(jsonb)
  from public,anon,authenticated,service_role;
grant execute on function ledger.activity_amount(jsonb),ledger.write_activity_entry(uuid,uuid,integer,date,jsonb,uuid,boolean,uuid,integer),
  ledger.activity_event_summary(uuid,uuid) to money_activity_writer;
grant execute on function ledger.activity_command(uuid,jsonb),ledger.activity_detail(uuid),ledger.activity_list(jsonb),
  api.activity_command(uuid,jsonb),api.activity_detail(uuid),api.activity_list(jsonb) to authenticated;
grant create on schema ledger to money_activity_writer;
alter function ledger.activity_command(uuid,jsonb) owner to money_activity_writer;
alter function ledger.activity_detail(uuid) owner to money_activity_writer;
alter function ledger.activity_list(jsonb) owner to money_activity_writer;
revoke create on schema ledger from money_activity_writer;


-- Wallet balances already sum postings. Recognize transaction names in the history.
grant select on ledger.activity_events to money_wallet_writer;
create policy wallet_activity_read on ledger.activity_events for select to money_wallet_writer
  using (user_id=(select ledger.wallet_owner()));
create or replace function ledger.wallet_read(wallet_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  owner_id uuid := ledger.wallet_owner();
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
      select e.id,e.effective_date as day,e.recorded_at,e.transaction_id,e.revision,
        coalesce(t.purpose,case when ae.reverses is not null then 'reversal' else ae.payload->>'kind' end,'activity') as purpose,
        p.amount_minor
        from ledger.postings p
        join ledger.journal_entries e on e.user_id=p.user_id and e.id=p.entry_id
        join ledger.transactions t on t.user_id=e.user_id and t.id=e.transaction_id
        left join ledger.activity_events ae on ae.user_id=e.user_id and ae.entry_id=e.id
        where p.user_id=owner_id and p.account_id=wallet_id
    ), dates as (
      select * from activity
      union all
      select w.id,w.opened_on,'-infinity'::timestamptz,w.id,0,'opening',0::bigint
        from ledger.wallets w where w.user_id=owner_id and w.id=wallet_id
        and not exists(select from activity where purpose='opening')
    ), history as (
      select *,sum(amount_minor) over(order by day,recorded_at,transaction_id,revision,id) as closing from dates
    )
    select jsonb_agg(jsonb_build_object('id',id,'date',day,'purpose',purpose,
      'change',amount_minor::text,'balance',closing::text) order by day desc,recorded_at desc,transaction_id desc,revision desc,id desc)
      into result from history;
  end if;
  return result;
end;
$$;
