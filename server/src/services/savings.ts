export interface RawSavingsGoalRow {
  id: string;
  user_id: string;
  name: string;
  kind?: 'goal' | 'insurance' | 'personal_fund' | null;
  target_amount: number | string | null;
  contribution_amount?: number | string | null;
  frequency?: 'daily' | 'weekly' | 'monthly' | null;
  target_date?: string | null;
  locked_until?: string | null;
  unlocked_at?: string | null;
  withdrawal_delay_days?: number | string | null;
  max_withdrawal_percent?: number | string | null;
  account_id: string;
  created_at?: string;
}

export interface SavingsGoalView {
  id: string;
  user_id: string;
  name: string;
  kind: 'goal' | 'insurance' | 'personal_fund';
  target_amount: number;
  contribution_amount: number;
  frequency: 'daily' | 'weekly' | 'monthly';
  target_date: string | null;
  locked_until: string | null;
  unlocked_at: string | null;
  withdrawal_delay_days: number;
  max_withdrawal_percent: number;
  account_id: string;
  balance: number;
  remaining: number;
  progress_pct: number;
  is_unlocked: boolean;
  installments_remaining: number;
  projected_completion: string;
}

export function buildSavingsGoalView(row: RawSavingsGoalRow, balance: number, now = new Date()): SavingsGoalView {
  const targetAmount = Math.max(0, Number(row.target_amount) || 0);
  const contributionAmount = Math.max(1, Number(row.contribution_amount) || Math.max(1, Math.round(targetAmount / 10)));
  const frequency = row.frequency ?? 'weekly';
  const safeBalance = Math.max(0, Number(balance) || 0);
  const remaining = targetAmount > 0 ? Math.max(0, targetAmount - safeBalance) : 0;
  const progressPct = targetAmount > 0 ? Math.min(100, Math.round((safeBalance / targetAmount) * 100)) : 0;
  const isUnlocked = row.kind === 'insurance' || row.kind === 'personal_fund' || Boolean(row.unlocked_at) || (targetAmount > 0 && safeBalance >= targetAmount);
  const installmentsRemaining = targetAmount > 0 ? Math.ceil(remaining / contributionAmount) : 0;
  const days = frequency === 'daily' ? installmentsRemaining : frequency === 'weekly' ? installmentsRemaining * 7 : installmentsRemaining * 30;
  const projectedCompletion = new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);

  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    kind: row.kind ?? 'goal',
    target_amount: targetAmount,
    contribution_amount: contributionAmount,
    frequency,
    target_date: row.target_date ?? null,
    locked_until: row.locked_until ?? null,
    unlocked_at: row.unlocked_at ?? null,
    withdrawal_delay_days: Math.min(30, Math.max(1, Number(row.withdrawal_delay_days) || 3)),
    max_withdrawal_percent: Math.min(100, Math.max(1, Number(row.max_withdrawal_percent) || 50)),
    account_id: row.account_id,
    balance: safeBalance,
    remaining,
    progress_pct: progressPct,
    is_unlocked: row.kind === 'insurance' || row.kind === 'personal_fund' ? true : isUnlocked,
    installments_remaining: installmentsRemaining,
    projected_completion: projectedCompletion,
  };
}

export function validateGoalWithdrawal(
  goal: { target_amount: number | null; kind?: 'goal' | 'insurance' | 'personal_fund'; balance: number; unlocked_at?: string | null; max_withdrawal_percent?: number | null },
  amount: number,
): { ok: true } | { ok: false; code: 'LOCKED' | 'INSUFFICIENT' | 'INVALID' | 'LIMIT' | 'REQUEST_REQUIRED'; message: string } {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return { ok: false, code: 'INVALID', message: 'Enter a valid whole amount above zero.' };
  }
  if (goal.kind === 'personal_fund') {
    return { ok: false, code: 'REQUEST_REQUIRED', message: 'Request a withdrawal and wait for its configured release date before moving this money to your wallet.' };
  }
  if (goal.kind === 'insurance') {
    const percent = Math.min(100, Math.max(1, goal.max_withdrawal_percent ?? 50));
    const limit = Math.floor(goal.balance * percent / 100);
    if (amount > limit) return { ok: false, code: 'LIMIT', message: `Insurance withdrawals are limited to ${percent}% of the current balance (${limit} FCFA).` };
    return { ok: true };
  }
  const unlocked = Boolean(goal.unlocked_at) || (goal.target_amount !== null && goal.balance >= goal.target_amount);
  if (!unlocked) {
    return {
      ok: false,
      code: 'LOCKED',
      message: `Goal is locked until you reach your target of ${goal.target_amount ?? 0} FCFA.`,
    };
  }
  if (amount > goal.balance) {
    return { ok: false, code: 'INSUFFICIENT', message: 'Insufficient goal balance.' };
  }
  return { ok: true };
}
