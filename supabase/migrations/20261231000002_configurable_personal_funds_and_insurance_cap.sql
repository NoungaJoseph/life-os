drop index if exists public.personal_savings_one_fund_per_user;

alter table public.personal_savings_goals
  add column if not exists withdrawal_delay_days smallint not null default 3
    check (withdrawal_delay_days between 1 and 30),
  add column if not exists max_withdrawal_percent smallint not null default 50
    check (max_withdrawal_percent between 1 and 100);

-- Insurance withdrawals are immediate now. Clear pending insurance reservations
-- created by the previous delayed-withdrawal rollout.
update public.personal_savings_withdrawal_requests r
set status = 'cancelled', cancelled_at = now()
from public.personal_savings_goals g
where r.goal_id = g.id and r.status = 'pending' and g.kind = 'insurance';

create or replace function public.request_personal_savings_withdrawal(
  p_user uuid, p_goal uuid, p_amount bigint, p_key text, p_reason text default null
) returns public.personal_savings_withdrawal_requests
language plpgsql security definer set search_path = public as $$
declare
  existing public.personal_savings_withdrawal_requests;
  goal public.personal_savings_goals;
  goal_balance bigint;
  reserved bigint;
  result public.personal_savings_withdrawal_requests;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  if p_amount <= 0 or length(p_key) not between 8 and 128 then raise exception 'Invalid withdrawal request'; end if;
  select * into existing from public.personal_savings_withdrawal_requests where user_id = p_user and idempotency_key = p_key;
  if found then return existing; end if;
  select * into goal from public.personal_savings_goals where id = p_goal and user_id = p_user for update;
  if not found or goal.kind <> 'personal_fund' then raise exception 'Personal fund not found'; end if;
  select balance into goal_balance from public.ledger_accounts where id = goal.account_id and user_id = p_user for update;
  if not found then raise exception 'Personal fund account not found'; end if;
  select coalesce(sum(amount), 0) into reserved from public.personal_savings_withdrawal_requests
    where user_id = p_user and goal_id = p_goal and status = 'pending';
  if goal_balance - reserved < p_amount then raise exception 'Insufficient available fund balance'; end if;
  insert into public.personal_savings_withdrawal_requests(user_id, goal_id, amount, reason, idempotency_key, available_at)
    values (p_user, p_goal, p_amount, nullif(trim(p_reason), ''), p_key, now() + make_interval(days => goal.withdrawal_delay_days::integer))
    returning * into result;
  return result;
end; $$;

create or replace function public.withdraw_insurance_with_cap(
  p_user uuid, p_goal uuid, p_amount bigint, p_key text, p_reason text
) returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  goal public.personal_savings_goals;
  balance bigint;
  cap bigint;
  existing public.transactions;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  if p_amount <= 0 or length(p_key) not between 8 and 128 then raise exception 'Invalid insurance withdrawal'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'A reason is required for an insurance withdrawal'; end if;
  select * into existing from public.transactions where user_id = p_user and idempotency_key = p_key;
  if found then return existing; end if;
  select * into goal from public.personal_savings_goals where id = p_goal and user_id = p_user and kind = 'insurance' for update;
  if not found then raise exception 'Insurance fund not found'; end if;
  select a.balance into balance from public.ledger_accounts a where a.id = goal.account_id and a.user_id = p_user for update;
  if not found then raise exception 'Insurance fund account not found'; end if;
  cap := floor(balance::numeric * goal.max_withdrawal_percent / 100)::bigint;
  if p_amount > cap then raise exception 'Insurance withdrawal cannot exceed % percent of the current balance (% FCFA)', goal.max_withdrawal_percent, cap; end if;
  return public.move_personal_savings(p_user, p_goal, 'withdraw_goal', p_amount, p_key, p_reason);
end; $$;

revoke all on function public.request_personal_savings_withdrawal(uuid,uuid,bigint,text,text) from public, anon, authenticated;
revoke all on function public.withdraw_insurance_with_cap(uuid,uuid,bigint,text,text) from public, anon, authenticated;
grant execute on function public.request_personal_savings_withdrawal(uuid,uuid,bigint,text,text) to service_role;
grant execute on function public.withdraw_insurance_with_cap(uuid,uuid,bigint,text,text) to service_role;
