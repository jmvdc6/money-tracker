-- Aggregate checks only. Use after both wallet migrations on the verified target.
select
  (select count(*) from pg_class c where c.relnamespace='ledger'::regnamespace
    and c.relname in ('wallets','wallet_types','wallet_schedule_links','wallet_receipts')
    and c.relrowsecurity and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete')
    and not has_table_privilege('anon',c.oid,'select,insert,update,delete')) as restricted_wallet_tables,
  (select count(*) from pg_proc p where p.pronamespace='api'::regnamespace
    and p.proname in ('wallet_command','wallet_list','wallet_history') and not p.prosecdef
    and has_function_privilege('authenticated',p.oid,'execute')
    and not has_function_privilege('anon',p.oid,'execute')) as guarded_commands,
  (select count(*) from pg_proc p join pg_roles r on r.oid=p.proowner
    where p.pronamespace='ledger'::regnamespace and p.proname in ('wallet_command','wallet_read')
    and p.prosecdef and r.rolname='money_wallet_writer' and not r.rolcanlogin and not r.rolbypassrls)
    as scoped_functions,
  (select count(*) from ledger.wallets w where w.archived_at is not null and
    (exists(select from ledger.wallet_schedule_links l where l.user_id=w.user_id and l.wallet_id=w.id)
      or (select coalesce(sum(amount_minor),0) from ledger.postings p
          where p.user_id=w.user_id and p.account_id=w.id)<>0)) as invalid_archives,
  (select count(*) from ledger.transactions t join ledger.journal_entries e
    on e.user_id=t.user_id and e.transaction_id=t.id
    join ledger.postings p on p.user_id=e.user_id and p.entry_id=e.id
    join ledger.accounts a on a.user_id=p.user_id and a.id=p.account_id
    where t.purpose in ('opening','adjustment') and a.class in ('income','expense')) as misclassified_lines;
