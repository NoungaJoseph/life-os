export type SavingsGoal = {
  id: string;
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
  balance: number;
  remaining: number;
  progress_pct: number;
  is_unlocked: boolean;
  installments_remaining: number;
  projected_completion: string;
  has_activity: boolean;
};

export type SavingsOverview = {
  wallet_balance: number;
  available_balance: number;
  total_balance: number;
  goals: SavingsGoal[];
};

export type SavingsWithdrawalRequest = {
  id: string;
  goal_id: string;
  amount: number;
  reason: string | null;
  status: 'pending' | 'completed' | 'cancelled';
  requested_at: string;
  available_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
};

export const moneyKey = () => `savings-${Date.now()}-${Math.random().toString(36).slice(2)}`;
