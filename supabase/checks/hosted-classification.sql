-- Return only counts and configuration checks after applying the migration.
select
  (select count(*) from pg_class c where c.relnamespace='ledger'::regnamespace
    and c.relname in ('labels','label_receipts','posting_categories','entry_tags')
    and c.relrowsecurity
    and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete')
    and not has_table_privilege('anon',c.oid,'select,insert,update,delete')) as restricted_tables,
  (select count(*) from pg_proc p where p.pronamespace='api'::regnamespace
    and p.proname in ('label_command','label_list') and not p.prosecdef
    and has_function_privilege('authenticated',p.oid,'execute')
    and not has_function_privilege('anon',p.oid,'execute')) as guarded_commands,
  (select count(*) from pg_proc p join pg_roles r on r.oid=p.proowner
    where p.pronamespace='ledger'::regnamespace and p.proname in ('label_command','list_labels')
    and p.prosecdef and r.rolname='money_label_writer' and not r.rolcanlogin and not r.rolbypassrls)
    as scoped_functions,
  (select count(*) from ledger.labels l join ledger.labels parent
    on parent.user_id=l.user_id and parent.id=l.parent_id
    where l.archived_at is null and parent.archived_at is not null) as active_children_of_archives,
  (select count(*) from ledger.posting_categories c
    join ledger.labels l on l.user_id=c.user_id and l.id=c.label_id
    where c.root_id<>coalesce(l.parent_id,l.id)) as mismatched_snapshot_groups;
