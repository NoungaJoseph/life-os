import dotenv from 'dotenv';
import { resolve } from 'node:path';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import pino from 'pino';

dotenv.config({ path: resolve(__dirname, '../.env') });
dotenv.config({ path: resolve(__dirname, '../../../server/.env') });

const configSchema = z.object({
  PUBLIC_API_URL: z.string().url().default('https://lifeos-backend-gs37.onrender.com'),
  ADMIN_PORT: z.coerce.number().int().positive().default(4101),
  ADMIN_HOST: z.string().default('127.0.0.1'),
  ADMIN_CORS_ORIGINS: z.string().default('http://localhost:3000,http://localhost:3001'),
});
const parsedConfig = configSchema.safeParse(process.env);
if (!parsedConfig.success) {
  const invalid = parsedConfig.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(`Admin backend configuration is invalid (${invalid}). Check PUBLIC_API_URL in server/.env or apps/admin/.env.`);
}
const config = parsedConfig.data;
const apiBase = config.PUBLIC_API_URL.replace(/\/+$/, '');
const logger = pino({ level: process.env.LOG_LEVEL ?? 'info', redact: ['req.headers.authorization'] });
const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: config.ADMIN_CORS_ORIGINS.split(',').map((value) => value.trim()), allowedHeaders: ['Authorization', 'Content-Type'], methods: ['GET', 'POST', 'PATCH', 'OPTIONS'] }));
app.use(express.json({ limit: '32kb' }));
app.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }));
const publicDir = resolve(__dirname, '../public');
app.use('/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
app.get('/', (_req, res) => res.sendFile(resolve(publicDir, 'index.html')));

type RenderResult = { status: number; payload: any };
async function callRender(path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<RenderResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const response = await fetch(`${apiBase}/api/v1${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: AbortSignal.timeout(60_000),
  });
  return { status: response.status, payload: await response.json().catch(() => null) };
}

function sendRenderResult(res: Response, result: RenderResult) {
  if (!result.payload) {
    res.status(502).json({ success: false, error: { code: 'BACKEND_ERROR', message: 'The Render API returned an unreadable response.' } });
    return;
  }
  res.status(result.status).json(result.payload);
}

function renderFailure(res: Response, error: unknown) {
  logger.error({ err: error }, 'Render API request failed');
  res.status(502).json({ success: false, error: { code: 'BACKEND_UNAVAILABLE', message: 'Could not reach the Render API. Try again in a moment.' } });
}

function tokenFrom(req: Request, res: Response) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Sign in with an admin account.' } });
    return null;
  }
  return header.slice(7).trim();
}

async function proxyAdmin(req: Request, res: Response, path: string, method = 'GET', body?: unknown) {
  const token = tokenFrom(req, res);
  if (!token) return;
  try { sendRenderResult(res, await callRender(path, { method, token, body })); }
  catch (error) { renderFailure(res, error); }
}

app.get('/health', (_req, res) => res.json({ success: true, data: { status: 'ok', upstream: apiBase } }));

app.post('/api/admin/login', async (req, res) => {
  const credentials = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(1024) }).strict().safeParse(req.body);
  if (!credentials.success) { res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Enter a valid email and password.' } }); return; }
  try {
    const result = await callRender('/public/auth/login', { method: 'POST', body: { identifier: credentials.data.email, password: credentials.data.password } });
    if (result.status < 200 || result.status >= 300 || !result.payload?.success) { sendRenderResult(res, result); return; }
    const session = result.payload.data;
    if (!session?.access_token || !session?.user?.email) { res.status(502).json({ success: false, error: { code: 'BACKEND_ERROR', message: 'The Render API returned an incomplete login session.' } }); return; }
    const access = await callRender('/admin/overview', { token: session.access_token });
    if (access.status < 200 || access.status >= 300 || !access.payload?.success) { sendRenderResult(res, access); return; }
    res.json({ success: true, data: { access_token: session.access_token, email: session.user.email } });
  } catch (error) { renderFailure(res, error); }
});

// First-admin bootstrap is disabled here; Render owns auth and admin provisioning.
app.get('/api/admin/bootstrap/status', (_req, res) => res.json({ success: true, data: { available: false } }));
app.post('/api/admin/bootstrap', (_req, res) => res.status(410).json({ success: false, error: { code: 'BOOTSTRAP_DISABLED', message: 'Create administrator accounts through the Render backend.' } }));

app.get('/api/admin/overview', (req, res) => void proxyAdmin(req, res, '/admin/overview'));
app.get('/api/admin/me', (req, res) => void proxyAdmin(req, res, '/admin/me'));
app.get('/api/admin/users', (req, res) => {
  const query = new URLSearchParams();
  for (const key of ['page', 'perPage', 'search']) {
    const value = req.query[key];
    if (typeof value === 'string') query.set(key, value);
  }
  void proxyAdmin(req, res, `/admin/users${query.size ? `?${query.toString()}` : ''}`);
});
app.get('/api/admin/users/:id', (req, res) => void proxyAdmin(req, res, `/admin/users/${encodeURIComponent(req.params.id)}`));
app.get('/api/admin/users/:id/history', (req, res) => {
  const page = typeof req.query.page === 'string' ? `page=${encodeURIComponent(req.query.page)}` : 'page=1';
  const perPage = typeof req.query.perPage === 'string' ? `&perPage=${encodeURIComponent(req.query.perPage)}` : '';
  void proxyAdmin(req, res, `/admin/users/${encodeURIComponent(req.params.id)}/history?${page}${perPage}`);
});
app.patch('/api/admin/users/:id/status', (req, res) => void proxyAdmin(req, res, `/admin/users/${encodeURIComponent(req.params.id)}/status`, 'PATCH', req.body));
app.get('/api/admin/audit', (req, res) => {
  const limit = typeof req.query.limit === 'string' ? `?limit=${encodeURIComponent(req.query.limit)}` : '';
  void proxyAdmin(req, res, `/admin/audit${limit}`);
});
app.get('/api/admin/activity', (req, res) => {
  const limit = typeof req.query.limit === 'string' ? `?limit=${encodeURIComponent(req.query.limit)}` : '';
  void proxyAdmin(req, res, `/admin/activity${limit}`);
});
app.post('/api/admin/broadcast', (req, res) => void proxyAdmin(req, res, '/admin/broadcast', 'POST', req.body));

app.use((_req, res) => res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Admin route not found.' } }));
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof z.ZodError) { res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'The request is not valid.' } }); return; }
  logger.error({ err: error }, 'Admin API request failed');
  res.status(500).json({ success: false, error: { code: 'ADMIN_ERROR', message: 'The admin service could not complete that request.' } });
});

app.listen(config.ADMIN_PORT, config.ADMIN_HOST, () => logger.info({ host: config.ADMIN_HOST, port: config.ADMIN_PORT, upstream: apiBase }, 'MY LIFE OS admin website listening'));
