-- Read-only reporting over the posted ledger. No balances are stored in the client or in a summary table.
create role money_overview_reader nologin noinherit nobypassrls;
grant money_overview_reader to postgres;
grant usage on schema ledger to money_overview_reader;
grant execute on function ledger.label_owner() to money_overview_reader;
do $$
declare relation regclass;
begin
  foreach relation in array array['ledger.profiles'::regclass,'ledger.accounts'::regclass,
    'ledger.wallets'::regclass,'ledger.wallet_types'::regclass,'ledger.labels'::regclass,
    'ledger.transactions'::regclass,'ledger.journal_entries'::regclass,'ledger.postings'::regclass,
    'ledger.posting_categories'::regclass,'ledger.entry_tags'::regclass,'ledger.activity'::regclass,
    'ledger.activity_events'::regclass]
  loop
    execute format('grant select on %s to money_overview_reader',relation);
    execute format('create policy overview_read on %s for select to money_overview_reader using (user_id=(select ledger.label_owner()))',relation);
  end loop;
end;
$$;

create function ledger.overview_positions(owner_id uuid, before_day date)
returns table(id uuid,name text,archived boolean,available boolean,in_cash boolean,balance numeric)
language sql stable security invoker set search_path='' as $$
  select w.id,w.name,w.archived_at is not null,w.available,
    w.kind in ('cash','bank','e_wallet','savings'),
    coalesce(sum(p.amount_minor) filter(where e.id is not null),0)::numeric
  from ledger.wallets w
  left join ledger.postings p on p.user_id=w.user_id and p.account_id=w.id
  left join ledger.journal_entries e on e.user_id=p.user_id and e.id=p.entry_id and e.effective_date<before_day
  where w.user_id=owner_id and w.opened_on<before_day
  group by w.user_id,w.id
$$;

create function ledger.overview_income_expense(owner_id uuid, from_day date, until_day date)
returns table(entry_id uuid,transaction_id uuid,day date,recorded_at timestamptz,line_no integer,
  kind text,category_id uuid,category_name text,root_id uuid,root_name text,label text,amount numeric,reversal boolean)
language sql stable security invoker set search_path='' as $$
  select e.id,e.transaction_id,e.effective_date,e.recorded_at,p.line_no,a.class,
    c.label_id,c.label_name,c.root_id,coalesce(c.root_name,'Uncategorized'),
    coalesce(nullif(v.payload->>'note',''),c.label_name,initcap(a.class)),
    case when a.class='income' then -p.amount_minor else p.amount_minor end::numeric,
    v.reverses is not null
  from ledger.journal_entries e
  join ledger.postings p on p.user_id=e.user_id and p.entry_id=e.id
  join ledger.accounts a on a.user_id=p.user_id and a.id=p.account_id
  left join ledger.posting_categories c on c.user_id=p.user_id and c.entry_id=p.entry_id and c.line_no=p.line_no
  left join ledger.activity_events v on v.user_id=e.user_id and v.entry_id=e.id
  where e.user_id=owner_id and e.effective_date>=from_day and e.effective_date<until_day
    and a.class in ('income','expense')
$$;

create function ledger.overview_cash(owner_id uuid, from_day date, until_day date)
returns table(entry_id uuid,transaction_id uuid,day date,recorded_at timestamptz,
  bucket text,label text,amount numeric,reversal boolean)
language sql stable security invoker set search_path='' as $$
  with movements as (
    select e.id as entry_id,e.transaction_id,e.effective_date,e.recorded_at,t.purpose,
      v.payload,v.reverses,
      sum(p.amount_minor) as delta,
      coalesce(max(case when p.line_no=1 and v.payload->>'kind' in ('transfer','card_payment')
        then (v.payload->>'fee')::numeric * case when v.reverses is null then -1 else 1 end end),0) as cash_fee,
      max(source.kind) as source_kind,max(destination.kind) as destination_kind,
      max(source_account.class) as source_class,max(destination_account.class) as destination_class
    from ledger.journal_entries e
    join ledger.transactions t on t.user_id=e.user_id and t.id=e.transaction_id
    join ledger.postings p on p.user_id=e.user_id and p.entry_id=e.id
    join ledger.wallets w on w.user_id=p.user_id and w.id=p.account_id
    left join ledger.activity_events v on v.user_id=e.user_id and v.entry_id=e.id
    left join ledger.wallets source on source.user_id=e.user_id and source.id=(v.payload->>'walletId')::uuid
    left join ledger.wallets destination on destination.user_id=e.user_id and destination.id=(v.payload->>'destinationId')::uuid
    left join ledger.accounts source_account on source_account.user_id=source.user_id and source_account.id=source.id
    left join ledger.accounts destination_account on destination_account.user_id=destination.user_id and destination_account.id=destination.id
    where e.user_id=owner_id and e.effective_date>=from_day and e.effective_date<until_day
      and w.kind in ('cash','bank','e_wallet','savings')
    group by e.id,e.transaction_id,e.effective_date,e.recorded_at,t.purpose,v.payload,v.reverses
  ), pieces as (
    select m.*,
      case
        when purpose in ('opening','adjustment') then 'adjustments'
        when payload->>'kind' not in ('transfer','card_payment') or payload is null then 'operating'
        when 'credit_card' in (source_kind,destination_kind) then 'credit'
        when source_kind in ('investment','time_deposit') or destination_kind in ('investment','time_deposit') then 'investing'
        when 'liability' in (source_class,destination_class) then 'financing'
        else 'other'
      end as flow,delta-cash_fee as piece
    from movements m
    union all
    select m.*,'operating',cash_fee from movements m where cash_fee<>0
  )
  select entry_id,transaction_id,effective_date,recorded_at,flow,
    coalesce(nullif(payload->>'note',''),initcap(replace(coalesce(payload->>'kind',purpose,'Journal entry'),'_',' '))),
    piece,reverses is not null
  from pieces where piece<>0
$$;

create function ledger.overview_month(month_start date, today date) returns date
language plpgsql stable security invoker set search_path='' as $$
begin
  if month_start is null or not isfinite(month_start) or month_start<date '0001-01-01'
    or extract(day from month_start)<>1 or month_start>date_trunc('month',today)::date then
    raise exception 'Choose a current or past month' using errcode='22023';
  end if;
  return least((month_start+interval '1 month')::date,today+1);
end;
$$;

create function ledger.overview(month_start date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  today date := (now() at time zone 'Asia/Manila')::date;
  until_day date;
  report jsonb;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  until_day := ledger.overview_month(month_start,today);
  with positions as (
    select * from ledger.overview_positions(owner_id,today+1)
  ), earnings as materialized (
    select * from ledger.overview_income_expense(owner_id,month_start,until_day)
  ), cash as materialized (
    select * from ledger.overview_cash(owner_id,month_start,until_day)
  ), buckets as (
    select sum(amount) filter(where bucket='operating') as operating,
      sum(amount) filter(where bucket='investing') as investing,
      sum(amount) filter(where bucket='financing') as financing,
      sum(amount) filter(where bucket='credit') as credit,
      sum(amount) filter(where bucket='other') as other,
      sum(amount) filter(where bucket='adjustments') as adjustments,
      sum(amount) filter(where bucket<>'adjustments') as movement
    from cash
  ), categories as (
    select root_id,root_name,sum(amount) as amount from earnings where kind='expense'
    group by root_id,root_name having sum(amount)<>0
  ), dates as (
    select day::date as day from generate_series(month_start,until_day-1,interval '1 day') day
  ), earnings_by_day as (
    select day,sum(amount) filter(where kind='income') as income,
      sum(amount) filter(where kind='expense') as expenses from earnings group by day
  ), cash_by_day as (
    select day,sum(amount) as movement from cash where bucket<>'adjustments' group by day
  ), recent as (
    select a.id,a.kind,e.effective_date as day,e.recorded_at,
      v.payload->>'amount' as amount,v.payload->>'walletName' as wallet,
      v.payload->>'destinationName' as destination,v.payload->>'note' as note
    from ledger.activity a
    join ledger.activity_events v on v.user_id=a.user_id and v.entry_id=a.current_entry_id
    join ledger.journal_entries e on e.user_id=a.user_id and e.id=a.current_entry_id
    where a.user_id=owner_id and not a.voided and e.effective_date<=today
    order by e.effective_date desc,e.recorded_at desc,a.id desc limit 5
  )
  select jsonb_build_object(
    'today',today,'month',month_start,'until',until_day,
    'walletCount',(select count(*) from positions where not archived),
    'available',coalesce((select sum(balance) from positions where available and not archived),0)::text,
    'assets',coalesce((select sum(balance) from positions where balance>0),0)::text,
    'liabilities',coalesce((select -sum(balance) from positions where balance<0),0)::text,
    'netWorth',coalesce((select sum(balance) from positions),0)::text,
    'income',coalesce((select sum(amount) from earnings where kind='income'),0)::text,
    'expenses',coalesce((select sum(amount) from earnings where kind='expense'),0)::text,
    'cash',jsonb_build_object(
      'opening',coalesce((select sum(balance) from ledger.overview_positions(owner_id,month_start) where in_cash),0)::text,
      'closing',coalesce((select sum(balance) from ledger.overview_positions(owner_id,until_day) where in_cash),0)::text,
      'operating',coalesce(b.operating,0)::text,'investing',coalesce(b.investing,0)::text,
      'financing',coalesce(b.financing,0)::text,'credit',coalesce(b.credit,0)::text,
      'other',coalesce(b.other,0)::text,'adjustments',coalesce(b.adjustments,0)::text,
      'movement',coalesce(b.movement,0)::text),
    'categories',coalesce((select jsonb_agg(jsonb_build_object('id',root_id,'name',root_name,'amount',amount::text)
      order by abs(amount) desc,root_name,root_id) from categories),'[]'::jsonb),
    'days',coalesce((select jsonb_agg(jsonb_build_object('date',d.day,'income',coalesce(e.income,0)::text,
      'expenses',coalesce(e.expenses,0)::text,'movement',coalesce(c.movement,0)::text) order by d.day)
      from dates d left join earnings_by_day e using(day) left join cash_by_day c using(day)),'[]'::jsonb),
    'recent',coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'date',day,'amount',amount,
      'wallet',wallet,'destination',destination,'note',note) order by day desc,recorded_at desc,id desc) from recent),'[]'::jsonb)
  ) into report from buckets b;
  return report;
end;
$$;

create function ledger.overview_detail(month_start date, metric text, group_id uuid,
  group_name text, page_no integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  today date := (now() at time zone 'Asia/Manila')::date;
  until_day date;
  report jsonb;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if page_no is null or page_no not between 0 and 100000 or metric is null or metric not in (
    'available','assets','liabilities','netWorth','income','expenses','category','cash','adjustments',
    'operating','investing','financing','credit','other'
  ) then raise exception 'Choose a report item' using errcode='22023'; end if;
  until_day := ledger.overview_month(month_start,today);
  if metric in ('available','assets','liabilities','netWorth') then
    with lines as (
      select id,name,case when metric='liabilities' then -balance else balance end as amount
      from ledger.overview_positions(owner_id,today+1) p
      where case metric when 'available' then p.available and not p.archived
        when 'assets' then p.balance>0 when 'liabilities' then p.balance<0 else true end
    ), sums as (
      select count(*) as n,coalesce(sum(amount),0) as total from lines
    ), page_rows as (
      select * from lines order by lower(name),id limit 30 offset page_no*30
    )
    select jsonb_build_object('total',s.total::text,'count',s.n::text,'more',s.n>(page_no+1)*30,
      'rows',coalesce((select jsonb_agg(jsonb_build_object('key',id,'linkId',id,'linkKind','wallet','date',today,
        'label',name,'group',null,'amount',amount::text,'reversal',false) order by lower(name),id)
        from page_rows),'[]'::jsonb)) into report from sums s;
  else
    with lines as materialized (
      select c.entry_id::text||':'||c.line_no as id,c.transaction_id,c.day,c.recorded_at,
        c.label,c.root_name as detail_group,c.amount,c.reversal
      from ledger.overview_income_expense(owner_id,month_start,until_day) c
      where (metric='income' and c.kind='income')
        or (metric='expenses' and c.kind='expense')
        or (metric='category' and c.kind='expense' and c.root_id is not distinct from group_id
          and c.root_name=group_name)
      union all
      select m.entry_id::text||':'||m.bucket,m.transaction_id,m.day,m.recorded_at,m.label,
        m.bucket,m.amount,m.reversal
      from ledger.overview_cash(owner_id,month_start,until_day) m
      where (metric='cash' and m.bucket<>'adjustments') or metric=m.bucket
    ), sums as (
      select count(*) as n,coalesce(sum(amount),0) as total from lines
    ), page_rows as (
      select * from lines order by day desc,recorded_at desc,id desc limit 30 offset page_no*30
    )
    select jsonb_build_object('total',s.total::text,'count',s.n::text,'more',s.n>(page_no+1)*30,
      'rows',coalesce((select jsonb_agg(jsonb_build_object('key',id,'linkId',transaction_id,'linkKind','activity',
        'date',day,'label',label,'group',detail_group,'amount',amount::text,'reversal',reversal)
        order by day desc,recorded_at desc,id desc) from page_rows),'[]'::jsonb)) into report from sums s;
  end if;
  return report;
end;
$$;

create function ledger.personal_export() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_id uuid := ledger.label_owner();
  row_counts jsonb;
  result jsonb;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select jsonb_build_object(
    'profiles',(select count(*) from ledger.profiles where user_id=owner_id),
    'wallets',(select count(*) from ledger.wallets where user_id=owner_id),
    'walletTypes',(select count(*) from ledger.wallet_types where user_id=owner_id),
    'accounts',(select count(*) from ledger.accounts where user_id=owner_id),
    'labels',(select count(*) from ledger.labels where user_id=owner_id),
    'transactions',(select count(*) from ledger.transactions where user_id=owner_id),
    'journalEntries',(select count(*) from ledger.journal_entries where user_id=owner_id),
    'postings',(select count(*) from ledger.postings where user_id=owner_id),
    'postingCategories',(select count(*) from ledger.posting_categories where user_id=owner_id),
    'entryTags',(select count(*) from ledger.entry_tags where user_id=owner_id),
    'activity',(select count(*) from ledger.activity where user_id=owner_id),
    'activityEvents',(select count(*) from ledger.activity_events where user_id=owner_id)
  ) into row_counts;
  if (select sum(value::integer) from jsonb_each_text(row_counts))>5000 then
    raise exception 'This dataset exceeds the MVP export limit of 5,000 records' using errcode='PT413';
  end if;
  select jsonb_build_object(
    'format','money-tracker-personal-data','version',1,'generatedAt',now(),'currency','PHP','minorDigits',2,
    'counts',row_counts,'data',jsonb_build_object(
      'profiles',coalesce((select jsonb_agg(to_jsonb(p)) from ledger.profiles p where p.user_id=owner_id),'[]'::jsonb),
      'wallets',coalesce((select jsonb_agg(to_jsonb(w) order by w.id) from ledger.wallets w where w.user_id=owner_id),'[]'::jsonb),
      'walletTypes',coalesce((select jsonb_agg(to_jsonb(t) order by t.label) from ledger.wallet_types t where t.user_id=owner_id),'[]'::jsonb),
      'accounts',coalesce((select jsonb_agg(to_jsonb(a) order by a.id) from ledger.accounts a where a.user_id=owner_id),'[]'::jsonb),
      'labels',coalesce((select jsonb_agg(to_jsonb(l) order by l.id) from ledger.labels l where l.user_id=owner_id),'[]'::jsonb),
      'transactions',coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from ledger.transactions t where t.user_id=owner_id),'[]'::jsonb),
      'journalEntries',coalesce((select jsonb_agg(to_jsonb(e) order by e.effective_date,e.recorded_at,e.id)
        from ledger.journal_entries e where e.user_id=owner_id),'[]'::jsonb),
      'postings',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('amount_minor',p.amount_minor::text) order by p.entry_id,p.line_no)
        from ledger.postings p where p.user_id=owner_id),'[]'::jsonb),
      'postingCategories',coalesce((select jsonb_agg(to_jsonb(c) order by c.entry_id,c.line_no)
        from ledger.posting_categories c where c.user_id=owner_id),'[]'::jsonb),
      'entryTags',coalesce((select jsonb_agg(to_jsonb(t) order by t.entry_id,t.label_id)
        from ledger.entry_tags t where t.user_id=owner_id),'[]'::jsonb),
      'activity',coalesce((select jsonb_agg(to_jsonb(a) order by a.id) from ledger.activity a where a.user_id=owner_id),'[]'::jsonb),
      'activityEvents',coalesce((select jsonb_agg(to_jsonb(v) order by v.entry_id)
        from ledger.activity_events v where v.user_id=owner_id),'[]'::jsonb)
    )
  ) into result;
  return result;
end;
$$;

create function api.overview(month_start date) returns jsonb
language sql stable security invoker set search_path='' return ledger.overview(month_start);
create function api.overview_detail(month_start date,metric text,category_id uuid default null,
  category_name text default null,page_no integer default 0) returns jsonb
language sql stable security invoker set search_path=''
return ledger.overview_detail(month_start,metric,category_id,category_name,page_no);
create function api.personal_export() returns jsonb
language sql stable security invoker set search_path='' return ledger.personal_export();

revoke all on function ledger.overview_positions(uuid,date),ledger.overview_income_expense(uuid,date,date),
  ledger.overview_cash(uuid,date,date),ledger.overview_month(date,date),ledger.overview(date),
  ledger.overview_detail(date,text,uuid,text,integer),ledger.personal_export(),
  api.overview(date),api.overview_detail(date,text,uuid,text,integer),api.personal_export()
  from public,anon,authenticated,service_role;
grant execute on function ledger.overview_positions(uuid,date),ledger.overview_income_expense(uuid,date,date),
  ledger.overview_cash(uuid,date,date),ledger.overview_month(date,date) to money_overview_reader;
grant execute on function ledger.overview(date),ledger.overview_detail(date,text,uuid,text,integer),ledger.personal_export(),
  api.overview(date),api.overview_detail(date,text,uuid,text,integer),api.personal_export() to authenticated;
grant create on schema ledger to money_overview_reader;
alter function ledger.overview(date) owner to money_overview_reader;
alter function ledger.overview_detail(date,text,uuid,text,integer) owner to money_overview_reader;
alter function ledger.personal_export() owner to money_overview_reader;
revoke create on schema ledger from money_overview_reader;
