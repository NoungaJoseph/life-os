alter table public.personal_savings_goals
  add column if not exists kind text not null default 'goal'
  check (kind in ('goal', 'insurance'));
alter table public.personal_savings_goals alter column target_amount drop not null;
alter table public.personal_savings_goals alter column target_amount drop default;

create or replace function public.move_personal_savings(
  p_user uuid,
  p_goal uuid,
  p_action text,
  p_amount bigint,
  p_key text,
  p_reason text default null
) returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  source_id uuid;
  destination_id uuid;
  savings_id uuid;
  wallet_id uuid;
  goal public.personal_savings_goals;
  goal_balance bigint;
  tx public.transactions;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  if p_amount <= 0 or p_action not in ('contribute','withdraw_goal','deposit','allocate','release','withdraw') then
    raise exception 'Invalid savings movement';
  end if;
  select * into tx from public.transactions where user_id = p_user and idempotency_key = p_key;
  if found then return tx; end if;

  perform public.ensure_wallet(p_user, 'XAF');
  insert into public.ledger_accounts(user_id, wallet_id, code, kind, currency)
    values (p_user, (select id from public.wallets where user_id = p_user), 'savings', 'savings', 'XAF')
    on conflict (user_id, code, currency) do nothing;
  select id into wallet_id from public.ledger_accounts where user_id = p_user and code = 'wallet' for update;
  select id into savings_id from public.ledger_accounts where user_id = p_user and code = 'savings' for update;

  if p_action in ('contribute','withdraw_goal','allocate','release') then
    select * into goal from public.personal_savings_goals where id = p_goal and user_id = p_user;
    if not found then raise exception 'Savings goal not found'; end if;
    if p_action = 'withdraw_goal' and goal.kind = 'insurance' and nullif(trim(p_reason), '') is null then
      raise exception 'A reason is required for an insurance withdrawal';
    end if;
    select balance into goal_balance from public.ledger_accounts where id = goal.account_id for update;
    if p_action in ('withdraw_goal','release') and goal.kind <> 'insurance' then
      if goal.unlocked_at is null and goal_balance < goal.target_amount then
        raise exception 'Goal is locked until you reach your target of % FCFA', goal.target_amount;
      end if;
      if goal.unlocked_at is null and goal.locked_until is not null and goal.locked_until > current_date then
        raise exception 'Goal is locked until %', goal.locked_until;
      end if;
    end if;
  end if;

  source_id := case p_action when 'contribute' then wallet_id when 'withdraw_goal' then goal.account_id
    when 'deposit' then wallet_id when 'allocate' then savings_id when 'release' then goal.account_id else savings_id end;
  destination_id := case p_action when 'contribute' then goal.account_id when 'withdraw_goal' then wallet_id
    when 'deposit' then savings_id when 'allocate' then goal.account_id when 'release' then savings_id else wallet_id end;
  if (select balance from public.ledger_accounts where id = source_id for update) < p_amount then
    if p_action in ('contribute','deposit') then raise exception 'Insufficient wallet balance';
    elsif p_action in ('withdraw_goal','release') then raise exception 'Insufficient goal balance';
    else raise exception 'Insufficient savings balance'; end if;
  end if;

  tx := public.post_ledger_transaction(
    p_user, p_key,
    case p_action when 'contribute' then 'savings_allocate' when 'withdraw_goal' then 'savings_release'
      when 'deposit' then 'savings_deposit' when 'allocate' then 'savings_allocate' else 'savings_release' end,
    p_amount,
    jsonb_build_array(jsonb_build_object('account_id', source_id, 'amount', -p_amount),
      jsonb_build_object('account_id', destination_id, 'amount', p_amount)),
    null,
    jsonb_build_object('action', p_action, 'goal_id', p_goal, 'reason', nullif(trim(p_reason), ''))
  );
  if p_action in ('contribute','allocate') and goal.kind <> 'insurance'
      and (coalesce(goal_balance, 0) + p_amount) >= goal.target_amount then
    update public.personal_savings_goals set unlocked_at = coalesce(unlocked_at, now()) where id = goal.id;
    update public.ledger_accounts set locked = false where id = goal.account_id;
  end if;
  return tx;
end; $$;

revoke all on function public.move_personal_savings(uuid, uuid, text, bigint, text, text) from public, anon, authenticated;
grant execute on function public.move_personal_savings(uuid, uuid, text, bigint, text, text) to service_role;
