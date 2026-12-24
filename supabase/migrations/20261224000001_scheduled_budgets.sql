create table public.scheduled_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category <> 'health'),
  name text not null,
  period text not null check (period in ('daily','weekly','monthly')),
  release_frequency text not null check (release_frequency in ('daily','weekly','monthly')),
  amount bigint not null check (amount > 0),
  release_amount bigint not null check (release_amount > 0),
  release_time time not null default '07:00',
  weekdays smallint[] not null default array[1,2,3,4,5,6,0]::smallint[],
  timezone text not null default 'Africa/Lagos',
  period_started_on date not null default current_date,
  account_id uuid references public.ledger_accounts(id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (array_length(weekdays,1) between 1 and 7)
);
create index scheduled_budgets_due_idx on public.scheduled_budgets(active,user_id);
alter table public.scheduled_budgets enable row level security;
create policy scheduled_budgets_read on public.scheduled_budgets for select to authenticated using (user_id=auth.uid());
revoke all on public.scheduled_budgets from anon,authenticated;
grant select on public.scheduled_budgets to authenticated;

create table public.scheduled_budget_releases (
  id uuid primary key default gen_random_uuid(),
  budget_id uuid not null references public.scheduled_budgets(id) on delete cascade,
  release_on date not null,
  amount bigint not null check (amount > 0),
  transaction_id uuid references public.transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique(budget_id,release_on)
);
alter table public.scheduled_budget_releases enable row level security;
revoke all on public.scheduled_budget_releases from anon,authenticated;

create or replace function public.create_scheduled_budget(
  p_user uuid,p_name text,p_category text,p_period text,p_release_frequency text,p_amount bigint,p_release_amount bigint,
  p_release_time time,p_weekdays smallint[],p_timezone text,p_key text
) returns public.scheduled_budgets
language plpgsql security definer set search_path=public as $$
declare w public.wallets; wallet_account uuid; budget_account uuid; b public.scheduled_budgets; tx public.transactions; existing_budget uuid;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
  if p_category='health' then raise exception 'Use My Insurance for health spending'; end if;
  if p_amount<=0 or p_release_amount<=0 or p_release_amount>p_amount then raise exception 'Invalid budget amount'; end if;
  if p_period not in ('daily','weekly','monthly') or p_release_frequency not in ('daily','weekly','monthly') or cardinality(p_weekdays) not between 1 and 7 then raise exception 'Invalid schedule'; end if;
  select * into tx from public.transactions where user_id=p_user and idempotency_key=p_key;
  if found then
    existing_budget:=(tx.metadata->>'budget_id')::uuid;
    select * into b from public.scheduled_budgets where id=existing_budget and user_id=p_user;
    if found then return b; end if;
    raise exception 'Idempotency key already used';
  end if;
  select * into w from public.ensure_wallet(p_user,'XAF');
  select id into wallet_account from public.ledger_accounts where user_id=p_user and code='wallet' and currency='XAF' for update;
  if (select balance from public.ledger_accounts where id=wallet_account)<p_amount then raise exception 'Insufficient wallet balance'; end if;
  insert into public.scheduled_budgets(user_id,name,category,period,release_frequency,amount,release_amount,release_time,weekdays,timezone,period_started_on,account_id)
  values(p_user,p_name,p_category,p_period,p_release_frequency,p_amount,p_release_amount,p_release_time,p_weekdays,p_timezone,
    case p_period when 'monthly' then date_trunc('month',now() at time zone p_timezone)::date
      when 'weekly' then (date_trunc('week',now() at time zone p_timezone))::date else (now() at time zone p_timezone)::date end,null) returning * into b;
  insert into public.ledger_accounts(user_id,wallet_id,code,kind,currency,locked,metadata)
  values(p_user,w.id,'scheduled-budget:'||b.id,'vault','XAF',true,jsonb_build_object('budget_id',b.id)) returning id into budget_account;
  update public.scheduled_budgets set account_id=budget_account where id=b.id returning * into b;
  tx:=public.post_ledger_transaction(p_user,p_key,'adjustment',p_amount,
    jsonb_build_array(jsonb_build_object('account_id',wallet_account,'amount',-p_amount),jsonb_build_object('account_id',budget_account,'amount',p_amount)),null,
    jsonb_build_object('action','budget_reserve','budget_id',b.id));
  return b;
end; $$;

create or replace function public.rollover_scheduled_budget(p_budget uuid,p_period_start date)
returns boolean language plpgsql security definer set search_path=public as $$
declare b public.scheduled_budgets; wallet_account uuid; bal bigint; tx public.transactions;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
  select * into b from public.scheduled_budgets where id=p_budget and active for update;
  if not found or p_period_start<=b.period_started_on then return false; end if;
  select id into wallet_account from public.ledger_accounts where user_id=b.user_id and code='wallet' and currency='XAF' for update;
  select balance into bal from public.ledger_accounts where id=b.account_id for update;
  if coalesce(bal,0)>0 then
    tx:=public.post_ledger_transaction(b.user_id,'budget-carry:'||b.id||':'||p_period_start,'adjustment',bal,
      jsonb_build_array(jsonb_build_object('account_id',b.account_id,'amount',-bal),jsonb_build_object('account_id',wallet_account,'amount',bal)),null,
      jsonb_build_object('action','budget_period_return','budget_id',b.id,'period_start',p_period_start));
  end if;
  if (select balance from public.ledger_accounts where id=wallet_account)<b.amount then return false; end if;
  tx:=public.post_ledger_transaction(b.user_id,'budget-fund:'||b.id||':'||p_period_start,'adjustment',b.amount,
    jsonb_build_array(jsonb_build_object('account_id',wallet_account,'amount',-b.amount),jsonb_build_object('account_id',b.account_id,'amount',b.amount)),null,
    jsonb_build_object('action','budget_period_fund','budget_id',b.id,'period_start',p_period_start));
  update public.scheduled_budgets set period_started_on=p_period_start where id=b.id;
  return true;
end; $$;

create or replace function public.release_scheduled_budget(p_budget uuid,p_release_on date)
returns boolean language plpgsql security definer set search_path=public as $$
declare b public.scheduled_budgets; wallet_account uuid; bal bigint; amount bigint; tx public.transactions; dow smallint;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
  select * into b from public.scheduled_budgets where id=p_budget and active for update;
  if not found then return false; end if;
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
revoke all on function public.create_scheduled_budget(uuid,text,text,text,text,bigint,bigint,time,smallint[],text,text) from public,anon,authenticated;
grant execute on function public.create_scheduled_budget(uuid,text,text,text,text,bigint,bigint,time,smallint[],text,text) to service_role;
revoke all on function public.release_scheduled_budget(uuid,date) from public,anon,authenticated;
grant execute on function public.release_scheduled_budget(uuid,date) to service_role;
revoke all on function public.rollover_scheduled_budget(uuid,date) from public,anon,authenticated;
grant execute on function public.rollover_scheduled_budget(uuid,date) to service_role;
