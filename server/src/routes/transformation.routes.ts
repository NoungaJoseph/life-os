import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate';
import { quitProgress, quitStreak, weekStart } from '../services/transformation';
import { asyncHandler } from '../utils/asyncHandler';
import { dbFail } from '../utils/dbError';
import { notFound } from '../utils/errors';
import { created, ok } from '../utils/response';
import { uuidParam } from '../validators/schemas';

export const transformationRouter = Router();
const uuid = z.string().uuid();
const areaBody = z.object({
  category: z.enum(['relationships', 'addictions', 'health', 'finance', 'character']),
  title: z.string().trim().min(2).max(100),
  current_self: z.string().trim().max(4000).default(''),
  target_self: z.string().trim().max(4000).default(''),
  reason: z.string().trim().max(2000).default(''),
  goal_id: uuid.nullable().optional(),
}).strict();
const behaviorBody = z.object({
  title: z.string().trim().min(2).max(100),
  direction: z.enum(['build', 'quit']),
  habit_id: uuid.nullable().optional(),
  target_days: z.number().int().min(1).max(3650).nullable().optional(),
}).strict();
const behaviorPatchBody = z.object({
  title: z.string().trim().min(2).max(100).optional(),
  target_days: z.number().int().min(1).max(3650).nullable().optional(),
}).strict();
const eventBody = z.object({ kind: z.enum(['urge', 'relapse', 'success']), trigger_note: z.string().trim().max(1000).default('') }).strict();
const checkinBody = z.object({ note: z.string().trim().max(1000).default('') }).strict();
const must = <T>(result: { data: T | null; error: { message: string; code?: string } | null }): T => { if (result.error) throw dbFail(result.error); return result.data as T; };

async function ownArea(req: any, id: string) {
  const area = must<any>(await req.db.from('transformation_areas').select('*').eq('id', id).eq('user_id', req.userId).maybeSingle());
  if (!area) throw notFound('Transformation area not found');
  return area;
}
async function ownBehavior(req: any, id: string) {
  const behavior = must<any>(await req.db.from('transformation_behaviors').select('*').eq('id', id).eq('user_id', req.userId).maybeSingle());
  if (!behavior) throw notFound('Behavior not found');
  return behavior;
}
async function ownedLink(req: any, table: 'goals' | 'habits', id?: string | null) {
  if (!id) return;
  const linked = must<any>(await req.db.from(table).select('id').eq('id', id).eq('user_id', req.userId).maybeSingle());
  if (!linked) throw notFound('Linked goal or habit not found');
}

transformationRouter.get('/transformation', asyncHandler(async (req, res) => {
  const result = await req.db!.from('transformation_areas').select('*').eq('user_id', req.userId!).order('created_at', { ascending: false });
  if (result.error && (result.error.code === 'PGRST205' || /transformation_areas/i.test(result.error.message))) return ok(res, []);
  const areas = must<any[]>(result);
  ok(res, areas);
}));

transformationRouter.post('/transformation', validate(areaBody), asyncHandler(async (req, res) => {
  await ownedLink(req, 'goals', req.body.goal_id);
  const row = must<any>(await req.db!.from('transformation_areas').insert({ ...req.body, user_id: req.userId }).select().single());
  created(res, row);
}));

// Active behaviors across all transformation areas, used by the daily check-in.
transformationRouter.get('/transformation/quit-behaviors/active', asyncHandler(async (req, res) => {
  const behaviorsRes = await req.db!.from('transformation_behaviors')
    .select('*')
    .eq('user_id', req.userId!)
    .order('created_at', { ascending: false });
  if (behaviorsRes.error && (behaviorsRes.error.code === 'PGRST205' || /transformation_behaviors/i.test(behaviorsRes.error.message))) {
    return ok(res, []);
  }
  const behaviors = must<any[]>(behaviorsRes);
  if (!behaviors.length) return ok(res, []);

  const areaIds = [...new Set(behaviors.map((b) => b.area_id))];
  const behaviorIds = behaviors.map((b) => b.id);
  const [areasRes, eventsRes] = await Promise.all([
    req.db!.from('transformation_areas').select('id,title,reason').eq('user_id', req.userId!).in('id', areaIds),
    req.db!.from('transformation_events').select('*').eq('user_id', req.userId!).in('behavior_id', behaviorIds).order('occurred_at', { ascending: false }).limit(2000),
  ]);
  const areasById = new Map(must<any[]>(areasRes).map((a) => [a.id, a]));
  const events = must<any[]>(eventsRes);
  const today = new Date().toISOString().slice(0, 10);

  ok(res, behaviors.map((b) => {
    const area = areasById.get(b.area_id);
    const bEvents = events.filter((e) => e.behavior_id === b.id);
    const quit = b.direction === 'quit' ? quitProgress(b.started_on, bEvents, today, b.target_days) : null;
    const doneToday = bEvents.some((e) => e.kind === 'success' && String(e.occurred_at).slice(0, 10) === today);
    return {
      id: b.id,
      area_id: b.area_id,
      area_title: area?.title ?? '',
      reason: area?.reason ?? '',
      title: b.title,
      direction: b.direction,
      started_on: b.started_on,
      target_days: b.target_days ?? null,
      reward_text: b.reward_text ?? '',
      completed_at: b.completed_at ?? null,
      progress: quit ?? { current: bEvents.filter((e) => e.kind === 'success').length, best: 0, target_days: null, progress_pct: 0,
        days_remaining: null, latest_milestone: null, next_milestone: null, goal_achieved: false, today_status: doneToday ? 'success' : null },
    };
  }));
}));

transformationRouter.get('/transformation/:id', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const area = await ownArea(req, req.params.id);
  const [behaviorsResult, checkinsResult] = await Promise.all([
    req.db!.from('transformation_behaviors').select('*').eq('area_id', area.id).eq('user_id', req.userId!),
    req.db!.from('transformation_checkins').select('*').eq('area_id', area.id).eq('user_id', req.userId!).order('week_start', { ascending: false }).limit(52),
  ]);
  const behaviors = must<any[]>(behaviorsResult);
  const checkins = must<any[]>(checkinsResult);
  const ids = behaviors.map((row) => row.id);
  const events = ids.length ? must<any[]>(await req.db!.from('transformation_events').select('*').eq('user_id', req.userId!).in('behavior_id', ids).order('occurred_at', { ascending: false }).limit(1000)) : [];
  const today = new Date().toISOString().slice(0, 10);
  ok(res, {
    ...area,
    behaviors: behaviors.map((row) => {
      const rowEvents = events.filter((event) => event.behavior_id === row.id);
      return {
        ...row,
        target_days: row.target_days ?? null,
        reward_text: row.reward_text ?? '',
        completed_at: row.completed_at ?? null,
        events: rowEvents,
        streak: row.direction === 'quit' ? quitStreak(row.started_on, rowEvents, today) : null,
        progress: row.direction === 'quit' ? quitProgress(row.started_on, rowEvents, today, row.target_days) : null,
      };
    }),
    checkins,
  });
}));

transformationRouter.patch('/transformation/:id', validate(uuidParam, 'params'), validate(areaBody.partial()), asyncHandler(async (req, res) => {
  await ownArea(req, req.params.id);
  await ownedLink(req, 'goals', req.body.goal_id);
  const row = must<any>(await req.db!.from('transformation_areas').update({ ...req.body, updated_at: new Date().toISOString() }).eq('id', req.params.id).eq('user_id', req.userId!).select().single());
  ok(res, row);
}));

transformationRouter.delete('/transformation/:id', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  await ownArea(req, req.params.id);
  must(await req.db!.from('transformation_areas').delete().eq('id', req.params.id).eq('user_id', req.userId!));
  ok(res, { deleted: true });
}));

transformationRouter.post('/transformation/:id/behaviors', validate(uuidParam, 'params'), validate(behaviorBody), asyncHandler(async (req, res) => {
  await ownArea(req, req.params.id);
  await ownedLink(req, 'habits', req.body.habit_id);
  const payload = {
    ...req.body,
    area_id: req.params.id,
    user_id: req.userId,
    ...(req.body.direction === 'build' ? { target_days: null } : {}),
  };
  const row = must<any>(await req.db!.from('transformation_behaviors').insert(payload).select().single());
  created(res, row);
}));

transformationRouter.patch('/transformation/behaviors/:id', validate(uuidParam, 'params'), validate(behaviorPatchBody), asyncHandler(async (req, res) => {
  await ownBehavior(req, req.params.id);
  const row = must<any>(await req.db!.from('transformation_behaviors').update(req.body).eq('id', req.params.id).eq('user_id', req.userId!).select().single());
  ok(res, row);
}));

transformationRouter.post('/transformation/behaviors/:id/events', validate(uuidParam, 'params'), validate(eventBody), asyncHandler(async (req, res) => {
  const behavior = await ownBehavior(req, req.params.id);
  if (behavior.direction !== 'quit' && req.body.kind !== 'success') throw notFound('Quit behavior not found');
  const row = must<any>(await req.db!.from('transformation_events').insert({ ...req.body, behavior_id: behavior.id, user_id: req.userId }).select().single());

  if (behavior.direction !== 'quit') {
    return created(res, row);
  }

  const allEvents = must<any[]>(await req.db!.from('transformation_events').select('*').eq('user_id', req.userId!).eq('behavior_id', behavior.id).order('occurred_at', { ascending: false }).limit(1000));
  const today = new Date().toISOString().slice(0, 10);
  const progress = quitProgress(behavior.started_on, allEvents, today, behavior.target_days);
  let justAchieved = false;

  if (progress.goal_achieved && !behavior.completed_at) {
    justAchieved = true;
    await req.db!.from('transformation_behaviors').update({ completed_at: new Date().toISOString() }).eq('id', behavior.id).eq('user_id', req.userId!);
  } else if (req.body.kind === 'relapse' && behavior.completed_at) {
    await req.db!.from('transformation_behaviors').update({ completed_at: null }).eq('id', behavior.id).eq('user_id', req.userId!);
  }

  created(res, { ...row, progress, just_achieved: justAchieved });
}));

transformationRouter.put('/transformation/:id/checkin', validate(uuidParam, 'params'), validate(checkinBody), asyncHandler(async (req, res) => {
  await ownArea(req, req.params.id);
  const today = new Date().toISOString().slice(0, 10);
  const week = weekStart(today);
  const behaviors = must<any[]>(await req.db!.from('transformation_behaviors').select('id').eq('area_id', req.params.id).eq('user_id', req.userId!));
  const ids = behaviors.map((b) => b.id);
  const events = ids.length ? must<any[]>(await req.db!.from('transformation_events').select('behavior_id,kind,occurred_at').eq('user_id', req.userId!).in('behavior_id', ids).gte('occurred_at', `${week}T00:00:00Z`)) : [];
  const successfulDays = new Set(events.filter((e) => e.kind === 'success').map((e) => `${e.behavior_id}|${String(e.occurred_at).slice(0, 10)}`)).size;
  const elapsedDays = Math.max(1, Math.min(7, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${week}T00:00:00Z`)) / 86400000) + 1));
  const current_score = Math.max(1, Math.min(10, Math.round((successfulDays / Math.max(1, behaviors.length * elapsedDays)) * 10)));
  const row = must<any>(await req.db!.from('transformation_checkins').upsert({ ...req.body, current_score, target_score: 10, user_id: req.userId, area_id: req.params.id, week_start: week }, { onConflict: 'user_id,area_id,week_start' }).select().single());
  ok(res, row);
}));
