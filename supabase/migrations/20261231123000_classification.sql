-- Classification identifiers survive renames and archives. Scope names and
-- hierarchy to one owner and one kind. Only roots can be parents.
create table ledger.labels (
  user_id uuid not null references ledger.profiles(user_id),
  id uuid not null default gen_random_uuid(),
  kind text not null check (kind in ('expense', 'income', 'tag')),
  parent_id uuid,
  depth smallint generated always as (case when parent_id is null then 0 else 1 end) stored,
  root_depth smallint generated always as (0) stored,
  name text not null check (name = btrim(name) and length(name) between 1 and 48 and name !~ '[[:cntrl:]]'),
  icon text check (icon in ('food','house','travel','shopping','health','work','gift','money')),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  archived_at timestamptz,
  version integer not null default 1 check (version > 0),
  primary key (user_id,id),
  unique (user_id,kind,id,depth),
  foreign key (user_id,kind,parent_id,root_depth) references ledger.labels(user_id,kind,id,depth),
  check (kind <> 'tag' or (parent_id is null and icon is null))
);
create unique index labels_unique_name on ledger.labels
  (user_id,kind,parent_id,lower(name)) nulls not distinct;

-- Store immutable classification snapshots next to the journal. Phase 5 will
-- attach them atomically in its posting command. Browser roles cannot write them.
create table ledger.posting_categories (
  user_id uuid not null,
  entry_id uuid not null,
  line_no integer not null,
  label_id uuid not null,
  label_name text not null,
  root_id uuid not null,
  root_name text not null,
  primary key (user_id,entry_id,line_no),
  foreign key (user_id,entry_id,line_no) references ledger.postings(user_id,entry_id,line_no),
  foreign key (user_id,label_id) references ledger.labels(user_id,id),
  foreign key (user_id,root_id) references ledger.labels(user_id,id)
);
create index posting_categories_by_label on ledger.posting_categories(user_id,label_id);
create index posting_categories_by_group on ledger.posting_categories(user_id,root_id);

create table ledger.entry_tags (
  user_id uuid not null,
  entry_id uuid not null,
  label_id uuid not null,
  label_name text not null,
  primary key (user_id,entry_id,label_id),
  foreign key (user_id,entry_id) references ledger.journal_entries(user_id,id),
  foreign key (user_id,label_id) references ledger.labels(user_id,id)
);
create index entry_tags_by_label on ledger.entry_tags(user_id,label_id);

create table ledger.label_receipts (
  user_id uuid not null,
  operation_id uuid not null,
  fingerprint bytea not null,
  label_id uuid not null,
  primary key (user_id,operation_id),
  foreign key (user_id,label_id) references ledger.labels(user_id,id)
);

create role money_label_writer nologin noinherit nobypassrls;
grant money_label_writer to postgres;
grant usage on schema ledger to money_label_writer;

create function ledger.label_owner() returns uuid
language sql stable security invoker set search_path = ''
return auth.uid();

create function ledger.lock_labels(owner_id uuid) returns void
language sql volatile security invoker set search_path = ''
return pg_advisory_xact_lock(hashtextextended(owner_id::text,401));

do $$
declare relation regclass;
begin
  foreach relation in array array['ledger.labels'::regclass,'ledger.posting_categories'::regclass,
    'ledger.entry_tags'::regclass,'ledger.label_receipts'::regclass]
  loop
    execute format('alter table %s enable row level security',relation);
    execute format('revoke all on %s from public,anon,authenticated,service_role',relation);
    execute format('grant select on %s to money_label_writer',relation);
    execute format('create policy owner_read on %s for select to money_label_writer using (user_id = (select ledger.label_owner()))',relation);
  end loop;
end;
$$;
grant insert(user_id,kind,parent_id,name,icon,sort_order), update(name,icon,sort_order,archived_at,version)
  on ledger.labels to money_label_writer;
grant insert on ledger.label_receipts to money_label_writer;
create policy owner_insert on ledger.labels for insert to money_label_writer
  with check (user_id = (select ledger.label_owner()));
create policy owner_update on ledger.labels for update to money_label_writer
  using (user_id = (select ledger.label_owner())) with check (user_id = (select ledger.label_owner()));
create policy owner_insert on ledger.label_receipts for insert to money_label_writer
  with check (user_id = (select ledger.label_owner()));

create function ledger.default_categories() returns table(kind text,name text,icon text,sort_order integer)
language sql immutable set search_path = '' as $$
  values ('expense','Food & drinks','food',10), ('expense','Housing','house',20),
    ('expense','Transport','travel',30), ('expense','Shopping','shopping',40),
    ('expense','Health','health',50), ('expense','Other expenses',null,60),
    ('income','Salary','work',10), ('income','Gifts','gift',20), ('income','Other income','money',30)
$$;

insert into ledger.labels(user_id,kind,name,icon,sort_order)
  select p.user_id,d.kind,d.name,d.icon,d.sort_order
  from ledger.profiles p cross join ledger.default_categories() d;

grant insert(user_id,kind,name,icon,sort_order) on ledger.labels to money_profile_creator;
create policy seed_categories on ledger.labels for insert to money_profile_creator
  with check (parent_id is null and kind in ('income','expense'));

create function ledger.seed_categories() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into ledger.labels(user_id,kind,name,icon,sort_order)
    select new.id,d.kind,d.name,d.icon,d.sort_order from ledger.default_categories() d;
  return new;
end;
$$;

-- The existing bootstrap trigger creates the profile first. PostgreSQL fires
-- triggers of the same kind in name order.
create trigger money_profile_seed_categories after insert on auth.users
  for each row execute function ledger.seed_categories();

create function ledger.label_command(operation uuid, request jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := ledger.label_owner();
  action text := request->>'action';
  fingerprint bytea := sha256(convert_to(request::text,'UTF8'));
  receipt ledger.label_receipts;
  item ledger.labels;
  parent ledger.labels;
  label_kind text := request->>'kind';
  parent_uuid uuid;
  label_name text;
  label_icon text;
  display_order integer;
begin
  if owner_id is null or operation is null or action is null or
    action not in ('create','edit','archive','restore') then
    raise exception 'Invalid label command' using errcode='22023';
  end if;
  perform ledger.lock_labels(owner_id);
  select * into receipt from ledger.label_receipts r where r.user_id=owner_id and r.operation_id=operation;
  if found then
    if receipt.fingerprint <> fingerprint then
      raise exception 'Operation already used' using errcode='22023';
    end if;
    return receipt.label_id;
  end if;
  if action in ('create','edit') then
    if jsonb_typeof(request->'name') is distinct from 'string'
      or jsonb_typeof(request->'position') is distinct from 'number'
      or (request->>'position') !~ '^[0-9]{1,4}$'
      or (request ? 'icon' and jsonb_typeof(request->'icon') not in ('string','null')) then
      raise exception 'Invalid label details' using errcode='22023';
    end if;
    label_name := btrim(request->>'name');
    label_icon := request->>'icon';
    display_order := (request->>'position')::integer;
  end if;
  if action='create' then
    parent_uuid := (request->>'parentId')::uuid;
    if parent_uuid is not null and not exists(select from ledger.labels l where
      l.user_id=owner_id and l.kind=label_kind and l.id=parent_uuid
      and l.parent_id is null and l.archived_at is null) then
      raise exception 'Parent unavailable' using errcode='P0002';
    end if;
    insert into ledger.labels(user_id,kind,parent_id,name,icon,sort_order)
      values(owner_id,label_kind,parent_uuid,label_name,label_icon,display_order) returning * into item;
  else
    select * into item from ledger.labels l where l.user_id=owner_id and l.id=(request->>'id')::uuid for update;
    if not found then raise exception 'Label unavailable' using errcode='P0002'; end if;
    if item.version is distinct from (request->>'version')::integer
      or (item.archived_at is not null) <> (action='restore') then
      raise exception 'Label changed' using errcode='40001';
    end if;
    if action='edit' and (request ? 'parentId' or request ? 'kind') then
      raise exception 'Label hierarchy is fixed' using errcode='22023';
    end if;
    if action='archive' and exists(select from ledger.labels l
      where l.user_id=owner_id and l.parent_id=item.id and l.archived_at is null) then
      raise exception 'Archive active subcategories first' using errcode='PT409';
    end if;
    if action='restore' and item.parent_id is not null then
      select * into strict parent from ledger.labels l where l.user_id=owner_id and l.id=item.parent_id;
      if parent.archived_at is not null then
        raise exception 'Restore the parent category first' using errcode='PT409';
      end if;
    end if;
    update ledger.labels l set
      name=case when action='edit' then label_name else l.name end,
      icon=case when action='edit' then label_icon else l.icon end,
      sort_order=case when action='edit' then display_order else l.sort_order end,
      archived_at=case when action='archive' then now() else null end,
      version=l.version+1
    where l.user_id=owner_id and l.id=item.id;
  end if;
  insert into ledger.label_receipts(user_id,operation_id,fingerprint,label_id)
    values(owner_id,operation,fingerprint,item.id);
  return item.id;
end;
$$;

create function ledger.list_labels() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  owner_id uuid := ledger.label_owner();
  result jsonb;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',l.id,'kind',l.kind,'name',l.name,'parentId',l.parent_id,'icon',l.icon,
    'position',l.sort_order,'version',l.version,'archived',l.archived_at is not null,
    'usage',case when l.kind='tag' then
      (select count(*)::text from ledger.entry_tags t where t.user_id=owner_id and t.label_id=l.id)
      else (select count(*)::text from ledger.posting_categories c where c.user_id=owner_id and c.label_id=l.id)
    end
  ) order by l.sort_order,lower(l.name),l.id),'[]'::jsonb) into result
  from ledger.labels l where l.user_id=owner_id;
  return result;
end;
$$;

create function ledger.snapshot_category() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  label ledger.labels;
  category_root ledger.labels;
  account_class text;
begin
  perform ledger.lock_labels(new.user_id);
  select * into label from ledger.labels l where l.user_id=new.user_id and l.id=new.label_id;
  select a.class into account_class from ledger.postings p join ledger.accounts a
    on a.user_id=p.user_id and a.id=p.account_id
    where p.user_id=new.user_id and p.entry_id=new.entry_id and p.line_no=new.line_no
    and a.system_purpose in ('income','expense');
  if label.id is null or label.archived_at is not null or account_class is null or label.kind <> account_class then
    raise exception 'Category unavailable for this posting' using errcode='22023';
  end if;
  select * into strict category_root from ledger.labels l where l.user_id=new.user_id
    and l.id=coalesce(label.parent_id,label.id);
  if category_root.archived_at is not null then
    raise exception 'Category group is archived' using errcode='22023';
  end if;
  new.label_name := label.name;
  new.root_id := category_root.id;
  new.root_name := category_root.name;
  return new;
end;
$$;

create function ledger.snapshot_tag() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  perform ledger.lock_labels(new.user_id);
  select l.name into new.label_name from ledger.labels l where l.user_id=new.user_id
    and l.id=new.label_id and l.kind='tag' and l.archived_at is null;
  if new.label_name is null then raise exception 'Tag unavailable' using errcode='22023'; end if;
  return new;
end;
$$;
create trigger snapshot_category before insert on ledger.posting_categories
  for each row execute function ledger.snapshot_category();
create trigger snapshot_tag before insert on ledger.entry_tags
  for each row execute function ledger.snapshot_tag();
create trigger keep_category_snapshot before update or delete on ledger.posting_categories
  for each row execute function ledger.reject_change();
create trigger keep_tag_snapshot before update or delete on ledger.entry_tags
  for each row execute function ledger.reject_change();

create function api.label_command(operation uuid,request jsonb) returns uuid
language sql security invoker set search_path = ''
return ledger.label_command(operation,request);
create function api.label_list() returns jsonb
language sql stable security invoker set search_path = ''
return ledger.list_labels();

revoke all on function ledger.label_owner(),ledger.lock_labels(uuid),ledger.default_categories(),
  ledger.seed_categories(),ledger.label_command(uuid,jsonb),ledger.list_labels(),
  ledger.snapshot_category(),ledger.snapshot_tag(),api.label_command(uuid,jsonb),api.label_list()
  from public,anon,authenticated,service_role;
grant execute on function ledger.label_owner(),ledger.lock_labels(uuid) to money_label_writer;
grant execute on function ledger.default_categories() to money_profile_creator;
grant execute on function ledger.label_command(uuid,jsonb),ledger.list_labels(),
  api.label_command(uuid,jsonb),api.label_list() to authenticated;
grant create on schema ledger to money_profile_creator,money_label_writer;
alter function ledger.seed_categories() owner to money_profile_creator;
alter function ledger.label_command(uuid,jsonb) owner to money_label_writer;
alter function ledger.list_labels() owner to money_label_writer;
revoke create on schema ledger from money_profile_creator,money_label_writer;
