alter table public.scheduled_budgets
  add column starts_on date,
  add column create_idempotency_key text;

update public.scheduled_budgets
set starts_on = period_started_on;

alter table public.scheduled_budgets
  alter column starts_on set not null;

create unique index scheduled_budgets_create_idempotency_idx
  on public.scheduled_budgets(user_id, create_idempotency_key)
  where create_idempotency_key is not null;

drop function public.create_scheduled_budget(uuid,text,text,text,text,bigint,bigint,time,smallint[],text,text);

create or replace function public.create_scheduled_budget(
  p_user uuid, p_name text, p_category text, p_period text, p_release_frequency text,
  p_amount bigint, p_release_amount bigint, p_release_time time, p_weekdays smallint[],
  p_timezone text, p_starts_on date, p_key text
) returns public.scheduled_budgets
language plpgsql security definer set search_path=public as $$
declare
  w public.wallets;
  wallet_account uuid;
  budget_account uuid;
  b public.scheduled_budgets;
  tx public.transactions;
  v_current_start date;
  v_start date;
  v_future boolean;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
  if p_category='health' then raise exception 'Use My Insurance for health spending'; end if;
  if p_amount<=0 or p_release_amount<=0 or p_release_amount>p_amount then raise exception 'Invalid budget amount'; end if;
  if p_period not in ('daily','weekly','monthly') or p_release_frequency not in ('daily','weekly','monthly') or cardinality(p_weekdays) not between 1 and 7 then raise exception 'Invalid schedule'; end if;

  select * into b from public.scheduled_budgets where user_id=p_user and create_idempotency_key=p_key;
  if found then return b; end if;
  select * into tx from public.transactions where user_id=p_user and idempotency_key=p_key;
  if found then
    select * into b from public.scheduled_budgets where id=(tx.metadata->>'budget_id')::uuid and user_id=p_user;
    if found then return b; end if;
    raise exception 'Idempotency key already used';
  end if;

  v_current_start := case p_period
    when 'monthly' then date_trunc('month', now() at time zone p_timezone)::date
    when 'weekly' then date_trunc('week', now() at time zone p_timezone)::date
    else (now() at time zone p_timezone)::date
  end;
  v_start := case when p_period='monthly' then date_trunc('month', p_starts_on::timestamp)::date else p_starts_on end;
  if p_period='monthly' and v_start < v_current_start then raise exception 'Start month cannot be in the past'; end if;
  if p_period<>'monthly' and v_start > v_current_start then raise exception 'Only monthly budgets can start in a future month'; end if;
  v_future := v_start > v_current_start;

  select * into w from public.ensure_wallet(p_user,'XAF');
  select id into wallet_account from public.ledger_accounts where user_id=p_user and code='wallet' and currency='XAF' for update;
  if not v_future and (select balance from public.ledger_accounts where id=wallet_account)<p_amount then raise exception 'Insufficient wallet balance'; end if;
  insert into public.scheduled_budgets(user_id,name,category,period,release_frequency,amount,release_amount,release_time,weekdays,timezone,period_started_on,starts_on,create_idempotency_key,account_id)
  values(p_user,p_name,p_category,p_period,p_release_frequency,p_amount,p_release_amount,p_release_time,p_weekdays,p_timezone,
    case when v_future then (v_start - interval '1 month')::date else v_start end,v_start,p_key,null) returning * into b;
  insert into public.ledger_accounts(user_id,wallet_id,code,kind,currency,locked,metadata)
  values(p_user,w.id,'scheduled-budget:'||b.id,'vault','XAF',true,jsonb_build_object('budget_id',b.id)) returning id into budget_account;
  update public.scheduled_budgets set account_id=budget_account where id=b.id returning * into b;

  if not v_future then
    tx:=public.post_ledger_transaction(p_user,p_key,'adjustment',p_amount,
      jsonb_build_array(jsonb_build_object('account_id',wallet_account,'amount',-p_amount),jsonb_build_object('account_id',budget_account,'amount',p_amount)),null,
      jsonb_build_object('action','budget_reserve','budget_id',b.id));
  end if;
  return b;
end; $$;

revoke all on function public.create_scheduled_budget(uuid,text,text,text,text,bigint,bigint,time,smallint[],text,date,text) from public,anon,authenticated;
grant execute on function public.create_scheduled_budget(uuid,text,text,text,text,bigint,bigint,time,smallint[],text,date,text) to service_role;

create or replace function public.release_scheduled_budget(p_budget uuid,p_release_on date)
returns boolean language plpgsql security definer set search_path=public as $$
declare b public.scheduled_budgets; wallet_account uuid; bal bigint; amount bigint; tx public.transactions; dow smallint;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
  select * into b from public.scheduled_budgets where id=p_budget and active for update;
  if not found or p_release_on < b.starts_on then return false; end if;
  if exists(select 1 from public.scheduled_budget_releases where budget_id=b.id and release_on=p_release_on) then return false; end if;
  dow:=extract(dow from p_release_on)::smallint;
  if b.release_frequency in ('daily','weekly') and not dow=any(b.weekdays) then return false; end if;
  select id into wallet_account from public.ledger_accounts where user_id=b.user_id and code='wallet' and currency='XAF' for update;
  select balance into bal from public.ledger_accounts where id=b.account_id for update;
  amount:=least(b.release_amount,coalesce(bal,0));
  if amount<=0 then return false; end if;
  tx:=public.post_ledger_transaction(b.user_id,'budget-release:'||b.id||':'||p_release_on,'adjustment',amount,
    jsonb_build_array(jsonb_build_object('account_id',b.account_id,'amount',-amount),jsonb_build_object('account_id',wallet_account,'amount',amount)),null,
    jsonb_build_object('action','budget_release','budget_id',b.id,'release_on',p_release_on));
  insert into public.scheduled_budget_releases(budget_id,release_on,amount,transaction_id) values(b.id,p_release_on,amount,tx.id);
  return true;
end; $$;
revoke all on function public.release_scheduled_budget(uuid,date) from public,anon,authenticated;
grant execute on function public.release_scheduled_budget(uuid,date) to service_role;
