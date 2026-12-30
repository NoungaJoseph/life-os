import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { adminClient } from '../config/supabase';
import { validate } from '../middleware/validate';
import { buildSavingsGoalView } from '../services/savings';
import { syncSavingsGoalCheckin } from '../services/savings-checkin';
import { walletContext } from '../services/wallet-ledger';
import { asyncHandler } from '../utils/asyncHandler';
import { AppError, badRequest } from '../utils/errors';
import { logger } from '../utils/logger';
import { created, ok } from '../utils/response';
import { isoDate, uuidParam } from '../validators/schemas';

export const savingsRouter = Router();

const goalBody = z.object({
  name: z.string().trim().min(2).max(100),
  kind: z.enum(['goal', 'insurance', 'personal_fund']).optional(),
  target_amount: z.number().int().positive().max(100_000_000).optional(),
  contribution_amount: z.number().int().positive().max(10_000_000).optional(),
  frequency: z.enum(['daily', 'weekly', 'monthly']).optional(),
  withdrawal_delay_days: z.number().int().min(1).max(30).optional(),
  max_withdrawal_percent: z.number().int().min(1).max(100).optional(),
  target_date: isoDate.optional(),
  locked_until: isoDate.optional(),
}).strict().superRefine((body, ctx) => {
  if (body.kind === 'insurance' || body.kind === 'personal_fund') {
    if (!body.contribution_amount) ctx.addIssue({ code: 'custom', path: ['contribution_amount'], message: 'A planned contribution is required for this fund' });
  } else if (!body.target_amount) {
    ctx.addIssue({ code: 'custom', path: ['target_amount'], message: 'Target amount is required' });
  }
});

const moveBody = z.object({
  amount: z.number().int().positive().max(100_000_000),
  goal_id: z.string().uuid().optional(),
  reason: z.string().trim().max(300).optional(),
  withdrawal_percent: z.union([z.literal(25), z.literal(50), z.literal(75)]).optional(),
}).strict();

const moneyKey = (req: any) => {
  const value = req.get('Idempotency-Key')?.trim();
  if (!value || value.length < 8 || value.length > 128) {
    throw badRequest('A valid Idempotency-Key header is required');
  }
  return value;
};

const isMissingTable = (msg: string, code?: string) =>
  code === 'PGRST205' ||
  code === '42P01' ||
  code === '42883' ||
  /personal_savings_goals|ledger_accounts|wallet_accounts|ensure_wallet|PGRST205/i.test(msg);

savingsRouter.get('/savings', asyncHandler(async (req, res) => {
  const uid = req.userId!;
  try {
    const { own } = await walletContext(uid, 'sandbox');
    const [account, goals] = await Promise.all([
      adminClient.from('ledger_accounts').select('id,balance').eq('user_id', uid).eq('code', 'savings').maybeSingle(),
      adminClient.from('personal_savings_goals').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
    ]);

    const firstErr = account.error ?? goals.error;
    if (firstErr) {
      if (isMissingTable(firstErr.message, firstErr.code)) {
        return ok(res, { wallet_balance: Number(own.balance), available_balance: 0, total_balance: 0, goals: [] });
      }
      throw new AppError(500, 'SAVINGS_ERROR', firstErr.message);
    }

    const goalRows = goals.data ?? [];
    const accountIds = goalRows.map((g: any) => g.account_id).filter(Boolean);
    const balancesRes = accountIds.length
      ? await adminClient.from('ledger_accounts').select('id,balance').in('id', accountIds)
      : { data: [], error: null };
    if (balancesRes.error) {
      throw new AppError(500, 'SAVINGS_ERROR', balancesRes.error.message);
    }
    const entriesRes = accountIds.length
      ? await adminClient.from('ledger_entries').select('account_id').in('account_id', accountIds)
      : { data: [], error: null };
    if (entriesRes.error) throw new AppError(500, 'SAVINGS_ERROR', entriesRes.error.message);
    const started = new Set((entriesRes.data ?? []).map((entry: any) => entry.account_id));
    const balanceMap = new Map((balancesRes.data ?? []).map((a: any) => [a.id, Number(a.balance ?? 0)]));

    const items = goalRows.map((goal: any) => ({
      ...buildSavingsGoalView(goal, balanceMap.get(goal.account_id) ?? 0),
      has_activity: started.has(goal.account_id),
    }));
    const goalsTotal = items.reduce((n, g) => n + g.balance, 0);
    const unassigned = Number(account.data?.balance ?? 0);

    ok(res, {
      wallet_balance: Number(own.balance),
      available_balance: unassigned,
      total_balance: goalsTotal + unassigned,
      goals: items,
    });
  } catch (e: any) {
    if (isMissingTable(String(e?.message ?? ''), e?.code)) {
      return ok(res, { wallet_balance: 0, available_balance: 0, total_balance: 0, goals: [] });
    }
    throw e;
  }
}));

savingsRouter.post('/savings/goals', validate(goalBody), asyncHandler(async (req, res) => {
  const uid = req.userId!;
  const { wallet } = await walletContext(uid, 'sandbox');
  const goalId = randomUUID();
  const contributionAmount = req.body.contribution_amount ?? Math.max(1, Math.round(Number(req.body.target_amount ?? 1000) / 10));
  const frequency = req.body.frequency ?? 'weekly';

  const account = await adminClient
    .from('ledger_accounts')
    .insert({
      user_id: uid,
      wallet_id: wallet.id,
      code: `savings-goal:${goalId}`,
      kind: 'savings_goal',
      currency: 'XAF',
      locked: req.body.kind === 'goal',
      metadata: { goal_id: goalId },
    })
    .select('id')
    .single();
  if (account.error) throw new AppError(500, 'SAVINGS_ERROR', account.error.message);

  const goal = await adminClient
    .from('personal_savings_goals')
    .insert({
      id: goalId,
      user_id: uid,
      name: req.body.name,
      kind: req.body.kind ?? 'goal',
      target_amount: req.body.target_amount ?? null,
      contribution_amount: contributionAmount,
      frequency,
      ...(req.body.kind === 'personal_fund' ? { withdrawal_delay_days: req.body.withdrawal_delay_days ?? 3 } : {}),
      ...(req.body.kind === 'insurance' ? { max_withdrawal_percent: req.body.max_withdrawal_percent ?? 50 } : {}),
      ...(req.body.target_date ? { target_date: req.body.target_date } : {}),
      ...(req.body.locked_until ? { locked_until: req.body.locked_until } : {}),
      account_id: account.data.id,
    })
    .select()
    .single();
  if (goal.error) throw new AppError(500, 'SAVINGS_ERROR', goal.error.message);
  created(res, buildSavingsGoalView(goal.data, 0));
}));

savingsRouter.get('/savings/withdrawal-requests', asyncHandler(async (req, res) => {
  const goalId = typeof req.query.goal_id === 'string' ? z.string().uuid().parse(req.query.goal_id) : null;
  let query = adminClient.from('personal_savings_withdrawal_requests')
    .select('id,user_id,goal_id,amount,reason,status,requested_at,available_at,completed_at,cancelled_at,transaction_id')
    .eq('user_id', req.userId!).order('requested_at', { ascending: false }).limit(100);
  if (goalId) query = query.eq('goal_id', goalId);
  const { data, error } = await query;
  if (error) throw new AppError(500, 'SAVINGS_ERROR', 'Could not load withdrawal requests.');
  ok(res, data ?? []);
}));

savingsRouter.post('/savings/goals/:id/withdrawal-requests', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const body = z.object({ amount: z.number().int().positive().max(100_000_000), reason: z.string().trim().max(300).optional() }).strict().parse(req.body);
  const goal = await adminClient.from('personal_savings_goals').select('kind,withdrawal_delay_days').eq('id', req.params.id).eq('user_id', req.userId!).maybeSingle();
  if (goal.error) throw new AppError(500, 'SAVINGS_ERROR', 'Could not load the savings fund.');
  if (!goal.data || goal.data.kind !== 'personal_fund') throw badRequest('Withdrawal requests are only available for a personal fund');
  const { data, error } = await adminClient.rpc('request_personal_savings_withdrawal', {
    p_user: req.userId!, p_goal: req.params.id, p_amount: body.amount, p_key: moneyKey(req), p_reason: body.reason ?? null,
  });
  if (error) {
    const insufficient = /insufficient/i.test(error.message);
    throw new AppError(insufficient ? 409 : 400, insufficient ? 'INSUFFICIENT_FUNDS' : 'SAVINGS_ERROR', error.message);
  }
  created(res, data);
}));

savingsRouter.post('/savings/withdrawal-requests/:id/cancel', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const { data, error } = await adminClient.rpc('cancel_personal_savings_withdrawal', { p_user: req.userId!, p_request: req.params.id });
  if (error) throw new AppError(409, 'WITHDRAWAL_REQUEST_ERROR', error.message);
  ok(res, data);
}));

savingsRouter.post('/savings/withdrawal-requests/:id/complete', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const { data, error } = await adminClient.rpc('complete_personal_savings_withdrawal', { p_user: req.userId!, p_request: req.params.id });
  if (error) throw new AppError(409, 'WITHDRAWAL_REQUEST_ERROR', error.message);
  ok(res, data);
}));

savingsRouter.delete('/savings/goals/:id', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const uid = req.userId!;
  const goal = await adminClient.from('personal_savings_goals').select('id,account_id').eq('id', req.params.id).eq('user_id', uid).maybeSingle();
  if (goal.error) throw new AppError(500, 'SAVINGS_ERROR', goal.error.message);
  if (!goal.data) throw badRequest('Savings goal not found');
  const entries = await adminClient.from('ledger_entries').select('id').eq('account_id', goal.data.account_id).limit(1);
  if (entries.error) throw new AppError(500, 'SAVINGS_ERROR', entries.error.message);
  if (entries.data?.length) throw new AppError(409, 'SAVINGS_GOAL_STARTED', 'A savings goal with any money activity cannot be deleted');
  const removed = await adminClient.from('personal_savings_goals').delete().eq('id', goal.data.id).eq('user_id', uid);
  if (removed.error) throw new AppError(500, 'SAVINGS_ERROR', removed.error.message);
  const account = await adminClient.from('ledger_accounts').delete().eq('id', goal.data.account_id).eq('user_id', uid);
  if (account.error) throw new AppError(500, 'SAVINGS_ERROR', account.error.message);
  ok(res, { deleted: true });
}));

for (const action of ['contribute', 'withdraw_goal', 'deposit', 'allocate', 'release', 'withdraw'] as const) {
  const path = action === 'withdraw_goal' ? '/savings/withdraw-goal' : `/savings/${action}`;
  savingsRouter.post(path, validate(moveBody), asyncHandler(async (req, res) => {
    const needsGoal = action === 'contribute' || action === 'withdraw_goal' || action === 'allocate' || action === 'release';
    if (needsGoal && !req.body.goal_id) throw badRequest('Choose a savings goal');
    const goalInfo = needsGoal
      ? await adminClient.from('personal_savings_goals').select('name,kind,account_id,max_withdrawal_percent').eq('id', req.body.goal_id).eq('user_id', req.userId!).maybeSingle()
      : null;
    if (goalInfo?.error) throw new AppError(500, 'SAVINGS_ERROR', goalInfo.error.message);
    if (action === 'withdraw_goal' && goalInfo?.data?.kind === 'insurance' && !req.body.reason?.trim()) {
      throw badRequest('A reason is required for an insurance withdrawal');
    }
    if (action === 'withdraw_goal' && goalInfo?.data?.kind === 'insurance' && !req.body.withdrawal_percent) {
      throw badRequest('Choose 25%, 50%, or 75% for this insurance withdrawal');
    }
    if (action === 'withdraw_goal' && goalInfo?.data?.kind === 'personal_fund') {
      throw new AppError(409, 'WITHDRAWAL_REQUEST_REQUIRED', 'Request a withdrawal and wait for its release date before moving this money to your wallet.');
    }
    if (action === 'release' && ['insurance', 'personal_fund'].includes(goalInfo?.data?.kind ?? '')) {
      throw new AppError(409, 'WITHDRAWAL_REQUEST_REQUIRED', 'Use the withdrawal controls for this fund.');
    }
    if (needsGoal && !goalInfo?.data) throw badRequest('Savings goal not found');
    const rpc = action === 'withdraw_goal' && goalInfo?.data?.kind === 'insurance' ? 'withdraw_insurance_with_cap' : 'move_personal_savings';
    const rpcArgs = rpc === 'withdraw_insurance_with_cap'
      ? { p_user: req.userId!, p_goal: req.body.goal_id, p_amount: req.body.amount, p_percent: req.body.withdrawal_percent, p_key: moneyKey(req), p_reason: req.body.reason?.trim() ?? '' }
      : { p_user: req.userId!, p_goal: req.body.goal_id ?? null, p_action: action, p_amount: req.body.amount, p_key: moneyKey(req), p_reason: req.body.reason?.trim() ?? null };
    const { data, error } = await adminClient.rpc(rpc, rpcArgs);
    if (error) {
      const insufficient = /insufficient/i.test(error.message);
      const locked = /locked/i.test(error.message);
      throw new AppError(
        insufficient || locked ? 409 : 400,
        locked ? 'GOAL_LOCKED' : insufficient ? 'INSUFFICIENT_FUNDS' : 'SAVINGS_ERROR',
        error.message,
      );
    }
    if ((action === 'contribute' || action === 'allocate') && goalInfo?.data) {
      try {
        await syncSavingsGoalCheckin(adminClient, req.userId!, goalInfo.data.name, goalInfo.data.account_id);
      } catch (syncError) {
        logger.warn({ err: syncError }, 'Could not sync savings contribution to a daily goal check-in');
      }
    }
    created(res, goalInfo?.data?.name ? { ...data, goal_name: goalInfo.data.name } : data);
  }));
}
