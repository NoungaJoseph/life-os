import { Router } from 'express';
import { z } from 'zod';
import { adminClient } from '../config/supabase';
import { asyncHandler } from '../utils/asyncHandler';
import { AppError, forbidden } from '../utils/errors';
import { ok } from '../utils/response';

export const adminRouter = Router();

adminRouter.use((req, _res, next) => {
  if (!req.isAdmin) return next(forbidden('Admin access is required.'));
  next();
});

const uuid = z.string().uuid();
const pageSchema = z.coerce.number().int().min(1).max(100_000).default(1);
const dashboardFeePercent = 0.5;
type AdminAuthUser = { id: string; email?: string | null; created_at: string; last_sign_in_at?: string | null; banned_until?: string | null };

async function completedPayments() {
  const rows: Array<{ direction: string; amount: number; metadata: Record<string, unknown> | null; created_at: string; completed_at: string | null }> = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await adminClient.from('payment_requests')
      .select('direction,amount,metadata,created_at,completed_at')
      .eq('status', 'succeeded')
      .order('created_at', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load completed payment totals.');
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}

adminRouter.get('/overview', asyncHandler(async (_req, res) => {
  const tables = ['profiles', 'goals', 'tasks', 'habits', 'income_records', 'expense_records', 'personal_savings_goals'];
  const [counts, payments] = await Promise.all([Promise.all(tables.map(async (table) => {
    const { count, error } = await adminClient.from(table).select('id', { count: 'exact', head: true });
    if (error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load admin overview.');
    return [table, count ?? 0] as const;
  })), completedPayments()]);
  const daily = new Map<string, { deposits: number; withdrawals: number; fee_income: number; fee_income_at_rate: number; deposit_count: number; withdrawal_count: number }>();
  for (let offset = 13; offset >= 0; offset -= 1) {
    const date = new Date(); date.setUTCHours(0, 0, 0, 0); date.setUTCDate(date.getUTCDate() - offset);
    daily.set(date.toISOString().slice(0, 10), { deposits: 0, withdrawals: 0, fee_income: 0, fee_income_at_rate: 0, deposit_count: 0, withdrawal_count: 0 });
  }
  let totalDeposits = 0; let totalWithdrawals = 0; let feeIncome = 0; let feeIncomeAtRate = 0; let paymentsWithoutRecordedFee = 0;
  for (const payment of payments) {
    const amount = Number(payment.amount) || 0;
    const estimatedFee = Math.ceil(amount * dashboardFeePercent / 100);
    const savedFee = Number(payment.metadata?.fee_amount);
    const hasRecordedFee = payment.metadata?.fee_amount !== undefined && payment.metadata?.fee_amount !== null && Number.isFinite(savedFee) && savedFee >= 0;
    const recordedFee = hasRecordedFee ? savedFee : 0;
    if (!hasRecordedFee) paymentsWithoutRecordedFee += 1;
    if (payment.direction === 'deposit') totalDeposits += amount;
    if (payment.direction === 'withdrawal') totalWithdrawals += amount;
    feeIncome += recordedFee; feeIncomeAtRate += estimatedFee;
    const day = daily.get((payment.completed_at ?? payment.created_at).slice(0, 10));
    if (!day) continue;
    if (payment.direction === 'deposit') { day.deposits += amount; day.deposit_count += 1; }
    if (payment.direction === 'withdrawal') { day.withdrawals += amount; day.withdrawal_count += 1; }
    day.fee_income += recordedFee; day.fee_income_at_rate += estimatedFee;
  }
  const { count: totalUsers, error: usersError } = await adminClient.from('profiles').select('id', { count: 'exact', head: true });
  if (usersError) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load the user total.');
  ok(res, {
    counts: Object.fromEntries(counts), total_users: totalUsers ?? 0,
    total_deposits: totalDeposits, total_withdrawals: totalWithdrawals,
    fee_income: feeIncome, fee_income_at_rate: feeIncomeAtRate,
    fee_percent: dashboardFeePercent, payments_without_recorded_fee: paymentsWithoutRecordedFee,
    daily: [...daily.entries()].map(([date, values]) => ({ date, ...values })),
    checked_at: new Date().toISOString(),
  });
}));

adminRouter.get('/me', asyncHandler(async (req, res) => {
  const id = req.userId!;
  const [auth, profile] = await Promise.all([
    adminClient.auth.admin.getUserById(id),
    adminClient.from('profiles').select('id,display_name,first_name,last_name,phone,timezone,created_at').eq('id', id).maybeSingle(),
  ]);
  if (auth.error) throw new AppError(502, 'ADMIN_AUTH_UNAVAILABLE', 'Could not load the administrator account.');
  if (profile.error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load the administrator profile.');
  ok(res, { id, email: auth.data.user?.email ?? null, created_at: auth.data.user?.created_at ?? null, last_sign_in_at: auth.data.user?.last_sign_in_at ?? null, profile: profile.data });
}));

adminRouter.get('/users', asyncHandler(async (req, res) => {
  const page = pageSchema.parse(req.query.page ?? 1);
  const perPage = z.coerce.number().int().min(1).max(100).default(20).parse(req.query.perPage ?? 20);
  const search = z.string().trim().max(254).default('').parse(req.query.search ?? '').toLowerCase();
  let authUsers: AdminAuthUser[] = [];
  let total = 0;
  if (search) {
    const batchSize = 500;
    for (let authPage = 1; ; authPage += 1) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page: authPage, perPage: batchSize });
      if (error) throw new AppError(502, 'ADMIN_AUTH_UNAVAILABLE', 'Could not search user accounts in the auth service.');
      const authIds = data.users.map((user) => user.id);
      const profiles = authIds.length
        ? await adminClient.from('profiles').select('id,display_name,first_name,last_name,created_at').in('id', authIds)
        : { data: [], error: null };
      if (profiles.error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not search user profiles.');
      const profileMap = new Map((profiles.data ?? []).map((profile) => [profile.id, profile]));
      const matching = data.users.filter((user) => {
        const profile = profileMap.get(user.id);
        return Boolean(profile) && `${user.email ?? ''} ${profile?.display_name ?? ''} ${profile?.first_name ?? ''} ${profile?.last_name ?? ''}`.toLowerCase().includes(search);
      });
      authUsers.push(...matching);
      if (data.users.length < batchSize) break;
    }
    total = authUsers.length;
    authUsers = authUsers.slice((page - 1) * perPage, page * perPage);
  } else {
    const from = (page - 1) * perPage;
    const { data: memberProfiles, count, error } = await adminClient.from('profiles')
      .select('id,display_name,first_name,last_name,created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, from + perPage - 1);
    if (error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load user profiles.');
    const userResults = await Promise.all((memberProfiles ?? []).map((profile) => adminClient.auth.admin.getUserById(profile.id)));
    if (userResults.some((result) => result.error)) throw new AppError(502, 'ADMIN_AUTH_UNAVAILABLE', 'Could not load user accounts from the auth service.');
    const users = userResults.flatMap((result, index) => result.data.user ? [{
      id: result.data.user.id,
      email: result.data.user.email ?? null,
      created_at: result.data.user.created_at,
      last_sign_in_at: result.data.user.last_sign_in_at ?? null,
      suspended: Boolean(result.data.user.banned_until && new Date(result.data.user.banned_until).getTime() > Date.now()),
      profile: memberProfiles?.[index] ?? null,
    }] : []);
    ok(res, { users, page, perPage, total: count ?? 0, last_page: Math.max(1, Math.ceil((count ?? 0) / perPage)) });
    return;
  }
  const userIds = authUsers.map((user) => user.id);
  const profiles = userIds.length
    ? await adminClient.from('profiles').select('id,display_name,first_name,last_name,created_at').in('id', userIds)
    : { data: [], error: null };
  if (profiles.error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load user profiles.');
  const profileMap = new Map((profiles.data ?? []).map((profile) => [profile.id, profile]));
  const users = authUsers.map((user) => ({
    id: user.id,
    email: user.email ?? null,
    created_at: user.created_at,
    last_sign_in_at: user.last_sign_in_at ?? null,
    suspended: Boolean(user.banned_until && new Date(user.banned_until).getTime() > Date.now()),
    profile: profileMap.get(user.id) ?? null,
  }));
  ok(res, { users, page, perPage, total, last_page: Math.max(1, Math.ceil(total / perPage)) });
}));

adminRouter.get('/users/:id', asyncHandler(async (req, res) => {
  const id = uuid.parse(req.params.id);
  const [authUser, profile] = await Promise.all([
    adminClient.auth.admin.getUserById(id),
    adminClient.from('profiles').select('*').eq('id', id).maybeSingle(),
  ]);
  if (authUser.error) throw new AppError(502, 'ADMIN_AUTH_UNAVAILABLE', 'Could not load the account from the auth service.');
  if (profile.error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load the user profile.');
  if (!authUser.data.user) throw new AppError(404, 'NOT_FOUND', 'User not found.');
  const wallet = await adminClient.from('wallets').select('id,currency,status,created_at').eq('user_id', id).maybeSingle();
  if (wallet.error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load the user wallet.');
  ok(res, {
    id, email: authUser.data.user.email ?? null, created_at: authUser.data.user.created_at,
    last_sign_in_at: authUser.data.user.last_sign_in_at ?? null,
    suspended: Boolean(authUser.data.user.banned_until && new Date(authUser.data.user.banned_until).getTime() > Date.now()),
    profile: profile.data, wallet: wallet.data,
  });
}));

adminRouter.get('/users/:id/history', asyncHandler(async (req, res) => {
  const id = uuid.parse(req.params.id);
  const page = pageSchema.parse(req.query.page ?? 1);
  const perPage = z.coerce.number().int().min(1).max(100).default(50).parse(req.query.perPage ?? 50);
  const from = (page - 1) * perPage;
  const to = from + perPage - 1;
  const [transactions, payments, moneyAudit] = await Promise.all([
    adminClient.from('transactions').select('id,kind,status,amount,currency,description,metadata,created_at,completed_at').eq('user_id', id).order('created_at', { ascending: false }).range(from, to),
    adminClient.from('payment_requests').select('id,direction,status,amount,currency,provider,provider_reference,metadata,transaction_id,created_at,completed_at').eq('user_id', id).order('created_at', { ascending: false }).range(from, to),
    adminClient.from('money_audit_log').select('id,action,entity_type,entity_id,metadata,created_at').eq('user_id', id).order('created_at', { ascending: false }).range(from, to),
  ]);
  if (transactions.error || payments.error || moneyAudit.error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load the user history.');
  const history = [
    ...(transactions.data ?? []).map((row) => ({ ...row, record_type: 'transaction' as const })),
    ...(payments.data ?? []).map((row) => ({ ...row, record_type: 'payment_request' as const })),
    ...(moneyAudit.data ?? []).map((row) => ({ ...row, record_type: 'money_activity' as const, amount: null, currency: 'XAF' })),
  ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  ok(res, { history, page, perPage, has_more: [transactions.data, payments.data, moneyAudit.data].some((rows) => (rows?.length ?? 0) === perPage) });
}));

adminRouter.patch('/users/:id/status', asyncHandler(async (req, res) => {
  const id = uuid.parse(req.params.id);
  const body = z.object({ status: z.enum(['active', 'suspended']) }).strict().parse(req.body);
  if (req.userId === id && body.status === 'suspended') throw new AppError(400, 'BAD_REQUEST', 'You cannot suspend the admin account currently in use.');
  const { data, error } = await adminClient.auth.admin.updateUserById(id, { ban_duration: body.status === 'suspended' ? '876000h' : 'none' });
  if (error) throw new AppError(502, 'ADMIN_AUTH_UNAVAILABLE', 'Could not update the account in the auth service.');
  const audit = await adminClient.from('admin_audit_logs').insert({ admin_user_id: req.userId, action: body.status === 'suspended' ? 'user.suspend' : 'user.reactivate', target_user_id: id, details: {} });
  if (audit.error) throw new AppError(500, 'ADMIN_AUDIT_FAILED', 'The account changed, but its audit entry could not be saved.');
  ok(res, { id: data.user.id, status: body.status });
}));

adminRouter.get('/audit', asyncHandler(async (req, res) => {
  const limit = z.coerce.number().int().min(1).max(100).default(50).parse(req.query.limit ?? 50);
  const { data, error } = await adminClient.from('admin_audit_logs').select('id,admin_user_id,action,target_user_id,details,created_at').order('created_at', { ascending: false }).limit(limit);
  if (error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load admin history.');
  ok(res, data ?? []);
}));

adminRouter.get('/activity', asyncHandler(async (req, res) => {
  const limit = z.coerce.number().int().min(1).max(100).default(50).parse(req.query.limit ?? 50);
  const [transactions, payments, moneyAudit] = await Promise.all([
    adminClient.from('transactions').select('id,kind,status,amount,currency,description,created_at,user_id').order('created_at', { ascending: false }).limit(limit),
    adminClient.from('payment_requests').select('id,direction,status,amount,currency,provider,created_at,user_id').order('created_at', { ascending: false }).limit(limit),
    adminClient.from('money_audit_log').select('id,action,entity_type,entity_id,created_at,user_id').order('created_at', { ascending: false }).limit(limit),
  ]);
  if (transactions.error || payments.error || moneyAudit.error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load platform activity.');
  const rows = [
    ...(transactions.data ?? []).map((row) => ({ ...row, record_type: 'transaction' as const })),
    ...(payments.data ?? []).map((row) => ({ ...row, record_type: 'payment_request' as const })),
    ...(moneyAudit.data ?? []).map((row) => ({ ...row, record_type: 'money_activity' as const, amount: null, currency: 'XAF' })),
  ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, limit);
  const userIds = [...new Set(rows.map((row) => row.user_id).filter((id): id is string => Boolean(id)))];
  const profiles = userIds.length ? await adminClient.from('profiles').select('id,display_name,first_name,last_name').in('id', userIds) : { data: [], error: null };
  if (profiles.error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load activity account names.');
  const names = new Map((profiles.data ?? []).map((profile) => [profile.id, profile.display_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ')]));
  ok(res, rows.map((row) => ({ ...row, user_name: row.user_id ? names.get(row.user_id) ?? null : null })));
}));

adminRouter.post('/broadcast', asyncHandler(async (req, res) => {
  const body = z.object({ title: z.string().trim().min(1).max(80), body: z.string().trim().min(1).max(240) }).strict().parse(req.body);
  const [tokens, preferences] = await Promise.all([
    adminClient.from('push_tokens').select('user_id,token'),
    adminClient.from('notification_preferences').select('user_id,push_enabled'),
  ]);
  if (tokens.error || preferences.error) throw new AppError(500, 'ADMIN_QUERY_FAILED', 'Could not load broadcast recipients.');
  const disabled = new Set((preferences.data ?? []).filter((row) => row.push_enabled === false).map((row) => row.user_id));
  const recipients = [...new Set((tokens.data ?? []).filter((row) => !disabled.has(row.user_id)).map((row) => row.token))];
  let accepted = 0;
  for (let offset = 0; offset < recipients.length; offset += 100) {
    let response: Response;
    try {
      response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(recipients.slice(offset, offset + 100).map((to) => ({ to, title: body.title, body: body.body, sound: 'default', data: { kind: 'admin_broadcast' } }))),
      });
    } catch { throw new AppError(502, 'BROADCAST_UNAVAILABLE', 'Could not reach the push notification service.'); }
    const result = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(result?.data)) throw new AppError(502, 'BROADCAST_FAILED', 'The push notification service could not accept the broadcast.');
    accepted += result.data.filter((ticket: { status?: string }) => ticket.status === 'ok').length;
  }
  const audit = await adminClient.from('admin_audit_logs').insert({
    admin_user_id: req.userId, action: 'broadcast.sent', target_user_id: null,
    details: { title: body.title, recipient_count: recipients.length, accepted_count: accepted },
  });
  if (audit.error) throw new AppError(500, 'ADMIN_AUDIT_FAILED', 'The broadcast was sent, but its audit entry could not be saved.');
  ok(res, { recipient_count: recipients.length, accepted_count: accepted });
}));
