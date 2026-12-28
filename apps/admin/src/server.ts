import dotenv from 'dotenv';
import { resolve } from 'node:path';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import pino from 'pino';

dotenv.config({ path: resolve(__dirname, '../.env') });
dotenv.config({ path: resolve(__dirname, '../../../server/.env') });

const configSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  ADMIN_PORT: z.coerce.number().int().positive().default(4100),
  ADMIN_HOST: z.string().default('127.0.0.1'),
  ADMIN_CORS_ORIGINS: z.string().default('http://localhost:3000,http://localhost:3001'),
  ADMIN_USER_IDS: z.string().default(''),
});
const parsedConfig = configSchema.safeParse(process.env);
if (!parsedConfig.success) {
  const missing = parsedConfig.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(`Admin backend configuration is incomplete (${missing}). Set the required Supabase values in server/.env or apps/admin/.env.`);
}
const config = parsedConfig.data;
const adminAllowlist = new Set(config.ADMIN_USER_IDS.split(',').map((value) => value.trim()).filter(Boolean));
const logger = pino({ level: process.env.LOG_LEVEL ?? 'info', redact: ['req.headers.authorization'] });
const authClient = createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const db = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: config.ADMIN_CORS_ORIGINS.split(',').map((value) => value.trim()), allowedHeaders: ['Authorization', 'Content-Type'], methods: ['GET', 'POST', 'PATCH', 'OPTIONS'] }));
app.use(express.json({ limit: '32kb' }));
app.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }));
const publicDir = resolve(__dirname, '../public');
app.use('/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
app.get('/', (_req, res) => res.sendFile(resolve(publicDir, 'index.html')));

type AdminRequest = Request & { adminId?: string };
const adminOnly = async (req: AdminRequest, res: Response, next: NextFunction) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) { res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Sign in with an admin account.' } }); return; }
    const { data, error } = await authClient.auth.getUser(header.slice(7).trim());
    if (error || !data.user) { res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Your session is invalid or expired.' } }); return; }
    if (data.user.app_metadata?.role !== 'admin' && !adminAllowlist.has(data.user.id)) { res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Admin access is required.' } }); return; }
    req.adminId = data.user.id;
    next();
  } catch (error) { next(error); }
};
const ok = (res: Response, data: unknown) => res.json({ success: true, data });
const fail = (res: Response, status: number, code: string, message: string) => res.status(status).json({ success: false, error: { code, message } });
const uuid = z.string().uuid();
const pageSchema = z.coerce.number().int().min(1).max(100_000).default(1);

app.get('/health', (_req, res) => ok(res, { status: 'ok' }));
async function hasConfiguredAdmin() {
  if (adminAllowlist.size) return true;
  for (let page = 1; ; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    if (data.users.some((user) => user.app_metadata?.role === 'admin')) return true;
    if (data.users.length < 1000) return false;
  }
}
const localOnly = (req: Request) => {
  const host = req.hostname.toLowerCase();
  const remote = req.socket.remoteAddress ?? '';
  return ['localhost', '127.0.0.1', '::1'].includes(host) && (remote === '::1' || remote === '127.0.0.1' || remote.startsWith('::ffff:127.0.0.1'));
};
app.get('/api/admin/bootstrap/status', async (req, res, next) => {
  if (!localOnly(req)) { fail(res, 403, 'FORBIDDEN', 'First-admin setup is only available on this computer.'); return; }
  try { ok(res, { available: !(await hasConfiguredAdmin()) }); } catch (error) { next(error); }
});
app.post('/api/admin/bootstrap', async (req, res, next) => {
  if (!localOnly(req)) { fail(res, 403, 'FORBIDDEN', 'First-admin setup is only available on this computer.'); return; }
  try {
    const input = z.object({ full_name: z.string().trim().min(2).max(100), email: z.string().trim().email().max(254), password: z.string().min(8).max(128), password_confirm: z.string().min(8).max(128) }).strict().parse(req.body);
    if (input.password !== input.password_confirm) { fail(res, 400, 'BAD_REQUEST', 'The passwords do not match.'); return; }
    if (await hasConfiguredAdmin()) { fail(res, 409, 'BOOTSTRAP_CLOSED', 'An admin is already configured.'); return; }
    const names = input.full_name.split(/\s+/);
    const { data, error } = await db.auth.admin.createUser({
      email: input.email, password: input.password, email_confirm: true,
      user_metadata: { display_name: input.full_name, first_name: names[0], last_name: names.slice(1).join(' ') },
      app_metadata: { role: 'admin' },
    });
    if (error) { fail(res, 400, 'CREATE_ADMIN_FAILED', error.message); return; }
    logger.info({ target_user_id: data.user.id }, 'First administrator created');
    res.status(201).json({ success: true, data: { id: data.user.id, email: data.user.email } });
  } catch (error) { next(error); }
});
app.post('/api/admin/login', async (req, res, next) => {
  try {
    const credentials = z.object({ email: z.string().email(), password: z.string().min(1).max(1024) }).strict().parse(req.body);
    const { data, error } = await authClient.auth.signInWithPassword(credentials);
    if (error || !data.user || !data.session) { fail(res, 401, 'UNAUTHORIZED', 'Email or password is incorrect.'); return; }
    if (data.user.app_metadata?.role !== 'admin' && !adminAllowlist.has(data.user.id)) { fail(res, 403, 'FORBIDDEN', 'Admin access is required for this account.'); return; }
    ok(res, { access_token: data.session.access_token, email: data.user.email });
  } catch (error) { next(error); }
});
app.use('/api/admin', adminOnly);

app.get('/api/admin/overview', async (_req, res, next) => {
  try {
    const tables = ['profiles', 'goals', 'tasks', 'habits', 'income_records', 'expense_records', 'personal_savings_goals'];
    const counts = await Promise.all(tables.map(async (table) => {
      const { count, error } = await db.from(table).select('id', { count: 'exact', head: true });
      if (error) throw error;
      return [table, count ?? 0] as const;
    }));
    ok(res, { counts: Object.fromEntries(counts), checked_at: new Date().toISOString() });
  } catch (error) { next(error); }
});

app.get('/api/admin/users', async (req, res, next) => {
  try {
    const page = pageSchema.parse(req.query.page ?? 1);
    const perPage = z.coerce.number().int().min(1).max(100).default(50).parse(req.query.perPage ?? 50);
    const search = z.string().trim().max(254).default('').parse(req.query.search ?? '');
    const { data, error } = await db.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const userIds = data.users.map((user) => user.id);
    const profiles = userIds.length ? await db.from('profiles').select('id,display_name,first_name,last_name,created_at').in('id', userIds) : { data: [], error: null };
    if (profiles.error) throw profiles.error;
    const profileMap = new Map((profiles.data ?? []).map((profile: any) => [profile.id, profile]));
    const users = data.users.map((user) => ({
      id: user.id, email: user.email ?? null, created_at: user.created_at, last_sign_in_at: user.last_sign_in_at ?? null,
      suspended: Boolean(user.banned_until && new Date(user.banned_until).getTime() > Date.now()),
      profile: profileMap.get(user.id) ?? null,
    })).filter((user) => !search || `${user.email ?? ''} ${user.profile?.display_name ?? ''} ${user.profile?.first_name ?? ''} ${user.profile?.last_name ?? ''}`.toLowerCase().includes(search.toLowerCase()));
    ok(res, { users, page, perPage });
  } catch (error) { next(error); }
});

app.get('/api/admin/users/:id', async (req, res, next) => {
  try {
    const id = uuid.parse(req.params.id);
    const [authUser, profile] = await Promise.all([
      db.auth.admin.getUserById(id),
      db.from('profiles').select('*').eq('id', id).maybeSingle(),
    ]);
    if (authUser.error) throw authUser.error;
    if (profile.error) throw profile.error;
    if (!authUser.data.user) { fail(res, 404, 'NOT_FOUND', 'User not found.'); return; }
    ok(res, { id, email: authUser.data.user.email ?? null, created_at: authUser.data.user.created_at, last_sign_in_at: authUser.data.user.last_sign_in_at ?? null, profile: profile.data });
  } catch (error) { next(error); }
});

app.patch('/api/admin/users/:id/status', async (req: AdminRequest, res, next) => {
  try {
    const id = uuid.parse(req.params.id);
    const body = z.object({ status: z.enum(['active', 'suspended']) }).strict().parse(req.body);
    if (req.adminId === id && body.status === 'suspended') { fail(res, 400, 'BAD_REQUEST', 'You cannot suspend the admin account currently in use.'); return; }
    const { data, error } = await db.auth.admin.updateUserById(id, { ban_duration: body.status === 'suspended' ? '876000h' : 'none' });
    if (error) throw error;
    const audit = await db.from('admin_audit_logs').insert({ admin_user_id: req.adminId, action: body.status === 'suspended' ? 'user.suspend' : 'user.reactivate', target_user_id: id, details: {} });
    if (audit.error) logger.error({ err: audit.error }, 'Admin status action audit write failed');
    logger.info({ admin_id: req.adminId, target_user_id: id, action: body.status }, 'Admin changed user access');
    ok(res, { id: data.user.id, status: body.status });
  } catch (error) { next(error); }
});

app.get('/api/admin/audit', async (req, res, next) => {
  try {
    const limit = z.coerce.number().int().min(1).max(100).default(50).parse(req.query.limit ?? 50);
    const { data, error } = await db.from('admin_audit_logs').select('id,admin_user_id,action,target_user_id,details,created_at').order('created_at', { ascending: false }).limit(limit);
    if (error) throw error;
    ok(res, data ?? []);
  } catch (error) { next(error); }
});

app.use((_req, res) => fail(res, 404, 'NOT_FOUND', 'Admin route not found.'));
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof z.ZodError) { fail(res, 400, 'BAD_REQUEST', 'The request is not valid.'); return; }
  logger.error({ err: error }, 'Admin API request failed');
  fail(res, 500, 'ADMIN_ERROR', 'The admin service could not complete that request.');
});

app.listen(config.ADMIN_PORT, config.ADMIN_HOST, () => logger.info({ host: config.ADMIN_HOST, port: config.ADMIN_PORT }, 'MY LIFE OS admin website listening'));
