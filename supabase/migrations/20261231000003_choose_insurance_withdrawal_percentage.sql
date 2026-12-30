create or replace function public.withdraw_insurance_with_cap(
  p_user uuid, p_goal uuid, p_amount bigint, p_percent smallint, p_key text, p_reason text
) returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  goal public.personal_savings_goals;
  balance bigint;
  selected_amount bigint;
  existing public.transactions;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  if p_amount <= 0 or length(p_key) not between 8 and 128 then raise exception 'Invalid insurance withdrawal'; end if;
  if p_percent not in (25, 50, 75) then raise exception 'Choose 25%, 50%, or 75%'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'A reason is required for an insurance withdrawal'; end if;
  select * into existing from public.transactions where user_id = p_user and idempotency_key = p_key;
  if found then return existing; end if;
  select * into goal from public.personal_savings_goals where id = p_goal and user_id = p_user and kind = 'insurance' for update;
  if not found then raise exception 'Insurance fund not found'; end if;
  select a.balance into balance from public.ledger_accounts a where a.id = goal.account_id and a.user_id = p_user for update;
  if not found then raise exception 'Insurance fund account not found'; end if;
  selected_amount := floor(balance::numeric * p_percent / 100)::bigint;
  if selected_amount <= 0 then raise exception 'The current balance is too small for this percentage withdrawal'; end if;
  if p_amount <> selected_amount then raise exception 'Withdrawal amount does not match the selected percentage of the current balance'; end if;
  return public.move_personal_savings(p_user, p_goal, 'withdraw_goal', p_amount, p_key, p_reason);
end; $$;

revoke all on function public.withdraw_insurance_with_cap(uuid,uuid,bigint,smallint,text,text) from public, anon, authenticated;
grant execute on function public.withdraw_insurance_with_cap(uuid,uuid,bigint,smallint,text,text) to service_role;
