-- The managed auth schema does not give postgres the right to delegate USAGE.
-- Bind auth.uid() while parsing the SQL body. The caller still needs EXECUTE
-- on auth.uid(), but does not need to resolve any name inside auth at runtime.
create function ledger.wallet_owner() returns uuid
language sql stable security invoker set search_path = ''
return auth.uid();
revoke all on function ledger.wallet_owner() from public,anon,authenticated,service_role;
grant execute on function ledger.wallet_owner() to money_wallet_writer;

-- Preserve the two existing signatures, grants, owners and all command logic.
do $$
declare
  routine regprocedure;
  definition text;
begin
  foreach routine in array array['ledger.wallet_command(uuid,jsonb)'::regprocedure,
                                  'ledger.wallet_read(uuid)'::regprocedure]
  loop
    definition := pg_get_functiondef(routine);
    if position('owner_id uuid := auth.uid();' in definition) = 0 then
      raise exception 'Unexpected wallet function definition';
    end if;
    execute replace(definition,'owner_id uuid := auth.uid();','owner_id uuid := ledger.wallet_owner();');
  end loop;
end;
$$;
