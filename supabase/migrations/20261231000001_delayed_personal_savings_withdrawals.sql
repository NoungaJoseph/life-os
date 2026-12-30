alter table public.personal_savings_goals
  drop constraint if exists personal_savings_goals_kind_check;
alter table public.personal_savings_goals
  add constraint personal_savings_goals_kind_check
  check (kind in ('goal', 'insurance', 'personal_fund'));
create unique index if not exists personal_savings_one_fund_per_user
  on public.personal_savings_goals(user_id) where kind = 'personal_fund';

create table if not exists public.personal_savings_withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  goal_id uuid not null references public.personal_savings_goals(id) on delete restrict,
  amount bigint not null check (amount > 0),
  reason text,
  idempotency_key text not null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'cancelled')),
  requested_at timestamptz not null default now(),
  available_at timestamptz not null,
  completed_at timestamptz,
  cancelled_at timestamptz,
  transaction_id uuid references public.transactions(id) on delete set null,
  unique (user_id, idempotency_key)
);

create index if not exists personal_savings_withdrawal_user_idx
  on public.personal_savings_withdrawal_requests(user_id, goal_id, requested_at desc);
create index if not exists personal_savings_withdrawal_pending_idx
  on public.personal_savings_withdrawal_requests(user_id, goal_id) where status = 'pending';

alter table public.personal_savings_withdrawal_requests enable row level security;
drop policy if exists personal_savings_withdrawal_requests_read on public.personal_savings_withdrawal_requests;
create policy personal_savings_withdrawal_requests_read on public.personal_savings_withdrawal_requests
  for select to authenticated using (user_id = auth.uid());
revoke all on public.personal_savings_withdrawal_requests from anon, authenticated;
grant select on public.personal_savings_withdrawal_requests to authenticated;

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
  if not found then raise exception 'Savings fund not found'; end if;
  if goal.kind not in ('personal_fund', 'insurance') then raise exception 'Withdrawal requests are only available for personal funds and insurance'; end if;

  select balance into goal_balance from public.ledger_accounts where id = goal.account_id and user_id = p_user for update;
  if not found then raise exception 'Savings fund account not found'; end if;
  select coalesce(sum(amount), 0) into reserved from public.personal_savings_withdrawal_requests
    where user_id = p_user and goal_id = p_goal and status = 'pending';
  if goal_balance - reserved < p_amount then raise exception 'Insufficient available fund balance'; end if;

  insert into public.personal_savings_withdrawal_requests(user_id, goal_id, amount, reason, idempotency_key, available_at)
    values (p_user, p_goal, p_amount, nullif(trim(p_reason), ''), p_key, now() + interval '3 days')
    returning * into result;
  return result;
end; $$;

create or replace function public.cancel_personal_savings_withdrawal(
  p_user uuid, p_request uuid
) returns public.personal_savings_withdrawal_requests
language plpgsql security definer set search_path = public as $$
declare result public.personal_savings_withdrawal_requests;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  select * into result from public.personal_savings_withdrawal_requests where id = p_request and user_id = p_user for update;
  if not found then raise exception 'Withdrawal request not found'; end if;
  if result.status <> 'pending' then raise exception 'Only a pending withdrawal request can be cancelled'; end if;
  update public.personal_savings_withdrawal_requests set status = 'cancelled', cancelled_at = now()
    where id = p_request returning * into result;
  return result;
end; $$;

create or replace function public.complete_personal_savings_withdrawal(
  p_user uuid, p_request uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  request_row public.personal_savings_withdrawal_requests;
  goal public.personal_savings_goals;
  goal_balance bigint;
  goal_account uuid;
  wallet_account uuid;
  wallet_id uuid;
  tx public.transactions;
  key text;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  select * into request_row from public.personal_savings_withdrawal_requests where id = p_request and user_id = p_user for update;
  if not found then raise exception 'Withdrawal request not found'; end if;
  if request_row.status = 'completed' then
    select * into tx from public.transactions where id = request_row.transaction_id;
    return jsonb_build_object('request', to_jsonb(request_row), 'transaction', to_jsonb(tx));
  end if;
  if request_row.status <> 'pending' then raise exception 'Withdrawal request is no longer pending'; end if;
  if request_row.available_at > now() then raise exception 'Withdrawal is not available until %', request_row.available_at; end if;

  select * into goal from public.personal_savings_goals where id = request_row.goal_id and user_id = p_user for update;
  if not found or goal.kind not in ('personal_fund', 'insurance') then raise exception 'Savings fund not found'; end if;
  perform public.ensure_wallet(p_user, 'XAF');
  select id into wallet_id from public.wallets where user_id = p_user;
  select id into wallet_account from public.ledger_accounts where user_id = p_user and code = 'wallet' and currency = 'XAF' for update;
  select id, balance into goal_account, goal_balance from public.ledger_accounts where id = goal.account_id and user_id = p_user for update;
  if wallet_account is null or goal_account is null then raise exception 'Savings accounts are unavailable'; end if;
  if goal_balance < request_row.amount then raise exception 'Insufficient fund balance'; end if;

  key := 'savings-withdrawal-' || request_row.id::text;
  tx := public.post_ledger_transaction(
    p_user, key, 'savings_release', request_row.amount,
    jsonb_build_array(
      jsonb_build_object('account_id', goal_account, 'amount', -request_row.amount),
      jsonb_build_object('account_id', wallet_account, 'amount', request_row.amount)
    ),
    'Savings withdrawal after waiting period',
    jsonb_build_object('action', 'withdrawal_request_completed', 'goal_id', goal.id, 'withdrawal_request_id', request_row.id, 'reason', request_row.reason)
  );
  update public.personal_savings_withdrawal_requests set status = 'completed', completed_at = now(), transaction_id = tx.id
    where id = request_row.id returning * into request_row;
  return jsonb_build_object('request', to_jsonb(request_row), 'transaction', to_jsonb(tx));
end; $$;

revoke all on function public.request_personal_savings_withdrawal(uuid,uuid,bigint,text,text) from public, anon, authenticated;
revoke all on function public.cancel_personal_savings_withdrawal(uuid,uuid) from public, anon, authenticated;
revoke all on function public.complete_personal_savings_withdrawal(uuid,uuid) from public, anon, authenticated;
grant execute on function public.request_personal_savings_withdrawal(uuid,uuid,bigint,text,text) to service_role;
grant execute on function public.cancel_personal_savings_withdrawal(uuid,uuid) to service_role;
grant execute on function public.complete_personal_savings_withdrawal(uuid,uuid) to service_role;
