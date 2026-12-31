-- Retain financial records without retaining an identifiable app account.
-- Users must first move all non-zero balances out of their accounts.

alter table public.wallets alter column user_id drop not null;
alter table public.wallets drop constraint if exists wallets_user_id_fkey;
alter table public.wallets add constraint wallets_user_id_fkey foreign key (user_id) references public.profiles(id) on delete set null;

alter table public.ledger_accounts drop constraint if exists ledger_accounts_user_id_fkey;
alter table public.ledger_accounts add constraint ledger_accounts_user_id_fkey foreign key (user_id) references public.profiles(id) on delete set null;
alter table public.ledger_accounts drop constraint if exists ledger_accounts_wallet_id_fkey;
alter table public.ledger_accounts add constraint ledger_accounts_wallet_id_fkey foreign key (wallet_id) references public.wallets(id) on delete set null;

alter table public.transactions alter column user_id drop not null;
alter table public.transactions drop constraint if exists transactions_user_id_fkey;
alter table public.transactions add constraint transactions_user_id_fkey foreign key (user_id) references public.profiles(id) on delete set null;
alter table public.transactions drop constraint if exists transactions_wallet_id_fkey;
alter table public.transactions add constraint transactions_wallet_id_fkey foreign key (wallet_id) references public.wallets(id) on delete set null;

alter table public.payment_requests alter column user_id drop not null;
alter table public.payment_requests drop constraint if exists payment_requests_user_id_fkey;
alter table public.payment_requests add constraint payment_requests_user_id_fkey foreign key (user_id) references public.profiles(id) on delete set null;
alter table public.payment_requests drop constraint if exists payment_requests_wallet_id_fkey;
alter table public.payment_requests add constraint payment_requests_wallet_id_fkey foreign key (wallet_id) references public.wallets(id) on delete set null;

-- Shared savings membership and contributions remain for the other members,
-- with the deleted member anonymized. The ledger account itself is retained.
alter table public.savings_groups alter column creator_id drop not null;
alter table public.savings_groups drop constraint if exists savings_groups_creator_id_fkey;
alter table public.savings_groups add constraint savings_groups_creator_id_fkey foreign key (creator_id) references public.profiles(id) on delete set null;
alter table public.savings_group_members alter column user_id drop not null;
alter table public.savings_group_members drop constraint if exists savings_group_members_user_id_fkey;
alter table public.savings_group_members add constraint savings_group_members_user_id_fkey foreign key (user_id) references public.profiles(id) on delete set null;
alter table public.savings_group_contributions alter column user_id drop not null;
alter table public.savings_group_contributions drop constraint if exists savings_group_contributions_user_id_fkey;
alter table public.savings_group_contributions add constraint savings_group_contributions_user_id_fkey foreign key (user_id) references public.profiles(id) on delete set null;

alter table public.family_savings_groups alter column creator_id drop not null;
alter table public.family_savings_groups drop constraint if exists family_savings_groups_creator_id_fkey;
alter table public.family_savings_groups add constraint family_savings_groups_creator_id_fkey foreign key (creator_id) references public.profiles(id) on delete set null;
alter table public.family_savings_members drop constraint if exists family_savings_members_pkey;
alter table public.family_savings_members add column if not exists id uuid not null default gen_random_uuid();
alter table public.family_savings_members alter column user_id drop not null;
alter table public.family_savings_members add constraint family_savings_members_pkey primary key (id);
alter table public.family_savings_members add constraint family_savings_members_group_user_key unique (group_id, user_id);
alter table public.family_savings_members drop constraint if exists family_savings_members_user_id_fkey;
alter table public.family_savings_members add constraint family_savings_members_user_id_fkey foreign key (user_id) references public.profiles(id) on delete set null;
alter table public.family_savings_contributions alter column user_id drop not null;
alter table public.family_savings_contributions drop constraint if exists family_savings_contributions_user_id_fkey;
alter table public.family_savings_contributions add constraint family_savings_contributions_user_id_fkey foreign key (user_id) references public.profiles(id) on delete set null;
alter table public.family_savings_requests alter column requester_id drop not null;
alter table public.family_savings_requests drop constraint if exists family_savings_requests_requester_id_fkey;
alter table public.family_savings_requests add constraint family_savings_requests_requester_id_fkey foreign key (requester_id) references public.profiles(id) on delete set null;
alter table public.family_savings_requests drop constraint if exists family_savings_requests_approver_id_fkey;
alter table public.family_savings_requests add constraint family_savings_requests_approver_id_fkey foreign key (approver_id) references public.profiles(id) on delete set null;

alter table public.personal_savings_withdrawal_requests drop constraint if exists personal_savings_withdrawal_requests_goal_id_fkey;
alter table public.personal_savings_withdrawal_requests add constraint personal_savings_withdrawal_requests_goal_id_fkey foreign key (goal_id) references public.personal_savings_goals(id) on delete cascade;
alter table public.release_requests drop constraint if exists release_requests_goal_id_fkey;
alter table public.release_requests add constraint release_requests_goal_id_fkey foreign key (goal_id) references public.goals(id) on delete cascade;
alter table public.release_requests drop constraint if exists release_requests_reviewed_by_fkey;
alter table public.release_requests add constraint release_requests_reviewed_by_fkey foreign key (reviewed_by) references auth.users(id) on delete set null;

create or replace function public.redact_deleted_profile_financial_details()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.payment_requests set phone = 'deleted', metadata = '{}'::jsonb where user_id = old.id;
  update public.transactions set description = null, metadata = '{}'::jsonb where user_id = old.id;
  update public.savings_group_members set left_at = coalesce(left_at, now()) where user_id = old.id;
  return old;
end; $$;

drop trigger if exists redact_deleted_profile_financial_details on public.profiles;
create trigger redact_deleted_profile_financial_details before delete on public.profiles
for each row execute function public.redact_deleted_profile_financial_details();

revoke all on function public.redact_deleted_profile_financial_details() from public, anon, authenticated;
