import { Router } from 'express';
import { z } from 'zod';
import { adminClient } from '../config/supabase';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { AppError, badRequest } from '../utils/errors';
import { created, ok } from '../utils/response';

export const scheduledBudgetsRouter = Router();
const schema = z.object({
  name: z.string().trim().min(2).max(80), category: z.string().trim().min(1).max(60).refine((v) => v.toLowerCase() !== 'health'),
  period: z.enum(['daily','weekly','monthly']), release_frequency: z.enum(['daily','weekly','monthly']), amount: z.number().int().positive().max(100_000_000),
  release_amount: z.number().int().positive().max(10_000_000), release_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7), timezone: z.string().min(1).max(100), starts_on: z.string().date(),
}).strict().refine((v) => v.release_amount <= v.amount, { message: 'Reserved amount must be at least the release amount', path: ['amount'] });

scheduledBudgetsRouter.get('/scheduled-budgets', asyncHandler(async (req, res) => {
  const { data, error } = await adminClient.from('scheduled_budgets').select('*,ledger_accounts!scheduled_budgets_account_id_fkey(balance)').eq('user_id', req.userId!).order('created_at', { ascending: false });
  if (error) throw new AppError(500, 'BUDGET_ERROR', error.message);
  ok(res, (data ?? []).map((b: any) => ({ ...b, reserved_balance: Number(b.ledger_accounts?.balance ?? 0), ledger_accounts: undefined })));
}));

scheduledBudgetsRouter.post('/scheduled-budgets', validate(schema), asyncHandler(async (req, res) => {
  const key = req.get('Idempotency-Key')?.trim();
  if (!key || key.length < 8 || key.length > 128) throw badRequest('A valid Idempotency-Key header is required');
  const { data, error } = await adminClient.rpc('create_scheduled_budget', {
    p_user: req.userId!, p_name: req.body.name, p_category: req.body.category, p_period: req.body.period, p_release_frequency: req.body.release_frequency,
    p_amount: req.body.amount, p_release_amount: req.body.release_amount, p_release_time: req.body.release_time,
    p_weekdays: req.body.weekdays, p_timezone: req.body.timezone, p_starts_on: req.body.starts_on, p_key: key,
  });
  if (error) throw new AppError(/insufficient/i.test(error.message) ? 409 : 400, /insufficient/i.test(error.message) ? 'INSUFFICIENT_FUNDS' : 'BUDGET_ERROR', error.message);
  created(res, data);
}));

scheduledBudgetsRouter.post('/scheduled-budgets/:id/release-now', validate(z.object({ id: z.string().uuid() }), 'params'), asyncHandler(async (req, res) => {
  const { data: budget, error } = await adminClient.from('scheduled_budgets').select('id,user_id').eq('id', req.params.id).eq('user_id', req.userId!).maybeSingle();
  if (error) throw new AppError(500, 'BUDGET_ERROR', error.message);
  if (!budget) throw badRequest('Budget not found');
  const day = new Date().toISOString().slice(0,10);
  const { data, error: releaseError } = await adminClient.rpc('release_scheduled_budget', { p_budget: budget.id, p_release_on: day });
  if (releaseError) throw new AppError(400, 'BUDGET_ERROR', releaseError.message);
  ok(res, { released: Boolean(data) });
}));
