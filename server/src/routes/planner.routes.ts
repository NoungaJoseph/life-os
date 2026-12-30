import { Router } from 'express';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { AppError, notFound } from '../utils/errors';
import { assertOwned } from '../utils/ownership';
import { toRange } from '../utils/pagination';
import { created, ok } from '../utils/response';
import { latestGoalDueDate } from '../services/goal-followups';
import { syncSavingsGoalCheckin } from '../services/savings-checkin';
import {
  createHabitSchema, createJournalSchema, createMilestoneSchema, createTaskSchema, habitDayParams, listJournalQuery, listTasksQuery,
  milestoneParams, updateGoalSchema, updateHabitSchema, updateMilestoneSchema, updateTaskSchema, uuidParam,
} from '../validators/schemas';

export const plannerRouter = Router();
const db500 = (m: string) => new AppError(500, 'DB_ERROR', m);

plannerRouter.get('/goal-followups/today', asyncHandler(async (req, res) => {
  const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : new Date().toISOString().slice(0, 10);
  const { data: savingsGoals, error: savingsError } = await req.db!.from('personal_savings_goals').select('name,account_id').eq('user_id', req.userId!);
  if (savingsError) throw db500(savingsError.message);
  await Promise.allSettled((savingsGoals ?? []).map((goal: any) => syncSavingsGoalCheckin(req.db!, req.userId!, goal.name, goal.account_id)));
  const { data: goals, error: ge } = await req.db!.from('goals').select('id,title,checkin_frequency,checkin_days,checkin_day_of_month').eq('user_id', req.userId!).eq('status', 'active');
  if (ge) throw db500(ge.message);
  const due = (goals ?? []).map((g: any) => ({ ...g, due_date: latestGoalDueDate(g, date) }));
  if (!due.length) return ok(res, []);
  const ids = due.map((g: any) => g.id);
  const [{ data: questions, error: qe }, { data: answers, error: ae }] = await Promise.all([
    req.db!.from('goal_checkin_questions').select('id,goal_id,prompt,sort_order').eq('user_id', req.userId!).eq('is_active', true).in('goal_id', ids).order('sort_order'),
    req.db!.from('goal_checkins').select('question_id,checkin_date,answer').eq('user_id', req.userId!).gte('checkin_date', [...due].sort((a: any, b: any) => a.due_date.localeCompare(b.due_date))[0]?.due_date ?? date).lte('checkin_date', date).in('goal_id', ids),
  ]);
  if (qe || ae) throw db500((qe ?? ae)!.message);
  const answerMap = new Map((answers ?? []).map((a: any) => [`${a.question_id}|${a.checkin_date}`, a.answer]));
  const goalMap = new Map(due.map((g: any) => [g.id, g]));
  ok(res, (questions ?? []).map((q: any) => {
    const goal: any = goalMap.get(q.goal_id);
    const dueDate = goal?.due_date ?? date;
    return { ...q, goal_title: goal?.title, checkin_date: dueDate, overdue: dueDate < date, answer: answerMap.get(`${q.id}|${dueDate}`) ?? null };
  }).filter((q: any) => !q.answer || q.checkin_date === date));
}));

plannerRouter.put('/goal-followups/:id/:date', validate(habitDayParams, 'params'), asyncHandler(async (req, res) => {
  const answer = req.body?.answer;
  if (!['yes', 'no', 'not_applicable', 'prefer_not'].includes(answer)) throw new AppError(400, 'BAD_REQUEST', 'Invalid answer');
  const { data: question, error: qe } = await req.db!.from('goal_checkin_questions').select('id,goal_id').eq('id', req.params.id).eq('user_id', req.userId!).maybeSingle();
  if (qe) throw db500(qe.message);
  if (!question) throw notFound('Follow-up question not found');
  const { data, error } = await req.db!.from('goal_checkins').upsert({ user_id: req.userId!, goal_id: question.goal_id, question_id: question.id, checkin_date: req.params.date, answer }, { onConflict: 'question_id,checkin_date' }).select().single();
  if (error) throw db500(error.message);
  const { data: history, error: he } = await req.db!.from('goal_checkins').select('answer').eq('user_id', req.userId!).eq('goal_id', question.goal_id).in('answer', ['yes','no']);
  if (he) throw db500(he.message);
  const applicable = history ?? [];
  const pct = applicable.length ? Math.round(applicable.filter((x: any) => x.answer === 'yes').length / applicable.length * 100) : 0;
  const { data: trackedGoal, error: tge } = await req.db!.from('goals').select('measurement_type,target_value,checkin_value').eq('id', question.goal_id).eq('user_id', req.userId!).single();
  if (tge) throw db500(tge.message);
  const yesCount = applicable.filter((x: any) => x.answer === 'yes').length;
  const guidedValue = trackedGoal.measurement_type === 'currency' && Number(trackedGoal.checkin_value) > 0
    ? Math.min(Number(trackedGoal.target_value ?? Number.MAX_SAFE_INTEGER), yesCount * Number(trackedGoal.checkin_value))
    : pct;
  const { error: ue } = await req.db!.from('goals').update({ current_value: guidedValue }).eq('id', question.goal_id).eq('user_id', req.userId!);
  if (ue) throw db500(ue.message);
  ok(res, data);
}));

// ---------------- Tasks ----------------
plannerRouter.get('/tasks', validate(listTasksQuery, 'query'), asyncHandler(async (req, res) => {
  const { from, to, status, goal_id, page, pageSize } = req.query as any;
  const { from: a, to: b } = toRange(page, pageSize);
  let q = req.db!.from('tasks').select('*', { count: 'exact' }).eq('user_id', req.userId!);
  if (status === 'open') q = q.is('completed_at', null);
  if (status === 'done') q = q.not('completed_at', 'is', null);
  if (from) q = q.gte('due_date', from);
  if (to) q = q.lte('due_date', to);
  if (goal_id) q = q.eq('goal_id', goal_id);
  const { data, error, count } = await q.order('due_date', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false }).range(a, b);
  if (error) throw db500(error.message);
  ok(res, data, { page, pageSize, total: count ?? 0 });
}));

plannerRouter.post('/tasks', validate(createTaskSchema), asyncHandler(async (req, res) => {
  await assertOwned(req.db!, 'goals', req.body.goal_id, req.userId!, 'Goal');
  if (req.body.is_daily && (!req.body.due_date || req.body.recurrence_rule)) {
    throw new AppError(400, 'BAD_REQUEST', 'A daily task needs a date and cannot recur');
  }
  const { data, error } = await req.db!.from('tasks').insert({ ...req.body, user_id: req.userId! }).select().single();
  if (error) throw db500(error.message);
  created(res, data);
}));

plannerRouter.patch('/tasks/:id', validate(uuidParam, 'params'), validate(updateTaskSchema), asyncHandler(async (req, res) => {
  const { completed, ...patch } = req.body as { completed?: boolean } & Record<string, unknown>;
  const originalResult = await req.db!.from('tasks').select('*').eq('id', req.params.id).eq('user_id', req.userId!).maybeSingle();
  if (originalResult.error) throw db500(originalResult.error.message);
  if (!originalResult.data) throw notFound('Task not found');
  const original = originalResult.data as any;
  await assertOwned(req.db!, 'goals', patch.goal_id as string | undefined, req.userId!, 'Goal');
  if (completed !== undefined) patch.completed_at = completed ? new Date().toISOString() : null;
  const { data, error } = await req.db!.from('tasks').update(patch).eq('id', req.params.id).eq('user_id', req.userId!).select().maybeSingle();
  if (error) throw db500(error.message);
  if (!data) throw notFound('Task not found');
  if (completed === true && !original.completed_at && original.recurrence_rule && original.due_date) {
    const due = new Date(`${original.due_date}T00:00:00Z`);
    if (original.recurrence_rule === 'weekly') due.setUTCDate(due.getUTCDate() + 7);
    else due.setUTCMonth(due.getUTCMonth() + 1);
    const nextDue = due.toISOString().slice(0, 10);
    const existing = await req.db!.from('tasks').select('id').eq('user_id', req.userId!).eq('title', original.title).eq('due_date', nextDue).eq('recurrence_rule', original.recurrence_rule).maybeSingle();
    if (!existing.error && !existing.data) {
      await req.db!.from('tasks').insert({ user_id: req.userId!, title: original.title, notes: original.notes, priority: original.priority,
        due_date: nextDue, goal_id: original.goal_id, life_area_id: original.life_area_id, recurrence_rule: original.recurrence_rule });
    }
  }
  ok(res, data);
}));

plannerRouter.delete('/tasks/:id', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const { error } = await req.db!.from('tasks').delete().eq('id', req.params.id).eq('user_id', req.userId!);
  if (error) throw db500(error.message);
  ok(res, { deleted: true });
}));

// ---------------- Habits ----------------
plannerRouter.get('/habits', asyncHandler(async (req, res) => {
  const { data, error } = await req.db!.from('habits').select('*').eq('user_id', req.userId!).is('archived_at', null).order('created_at');
  if (error) throw db500(error.message);
  ok(res, data);
}));

plannerRouter.get('/habits/:id', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const { data, error } = await req.db!.from('habits').select('*').eq('id', req.params.id).eq('user_id', req.userId!).maybeSingle();
  if (error) throw db500(error.message);
  if (!data) throw notFound('Habit not found');
  ok(res, data);
}));

plannerRouter.post('/habits', validate(createHabitSchema), asyncHandler(async (req, res) => {
  await assertOwned(req.db!, 'goals', req.body.goal_id, req.userId!, 'Goal');
  if (['custom'].includes(req.body.frequency) && !req.body.days_of_week?.length) {
    throw new AppError(400, 'BAD_REQUEST', 'Pick at least one day for a custom schedule');
  }
  const { data, error } = await req.db!.from('habits').insert({ ...req.body, user_id: req.userId! }).select().single();
  if (error) throw db500(error.message);
  created(res, data);
}));

plannerRouter.patch('/habits/:id', validate(uuidParam, 'params'), validate(updateHabitSchema), asyncHandler(async (req, res) => {
  const { paused, archived, ...patch } = req.body as { paused?: boolean; archived?: boolean } & Record<string, unknown>;
  await assertOwned(req.db!, 'goals', patch.goal_id as string | undefined, req.userId!, 'Goal');
  if (paused !== undefined) patch.paused_at = paused ? new Date().toISOString() : null;
  if (archived !== undefined) patch.archived_at = archived ? new Date().toISOString() : null;
  const { data, error } = await req.db!.from('habits').update(patch).eq('id', req.params.id).eq('user_id', req.userId!).select().maybeSingle();
  if (error) throw db500(error.message);
  if (!data) throw notFound('Habit not found');
  ok(res, data);
}));

plannerRouter.delete('/habits/:id', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const { data, error } = await req.db!.from('habits').delete().eq('id', req.params.id).eq('user_id', req.userId!).select('id').maybeSingle();
  if (error) throw db500(error.message);
  if (!data) throw notFound('Habit not found');
  ok(res, { deleted: true });
}));

// Mark a habit done / not done for a calendar date (idempotent)
plannerRouter.put('/habits/:id/completions/:date', validate(habitDayParams, 'params'), asyncHandler(async (req, res) => {
  await assertOwned(req.db!, 'habits', req.params.id, req.userId!, 'Habit');
  const { data, error } = await req.db!.from('habit_completions')
    .upsert({ user_id: req.userId!, habit_id: req.params.id, completed_on: req.params.date }, { onConflict: 'habit_id,completed_on' })
    .select().single();
  if (error) throw db500(error.message);
  ok(res, data);
}));
plannerRouter.delete('/habits/:id/completions/:date', validate(habitDayParams, 'params'), asyncHandler(async (req, res) => {
  const { error } = await req.db!.from('habit_completions').delete()
    .eq('habit_id', req.params.id).eq('completed_on', req.params.date).eq('user_id', req.userId!);
  if (error) throw db500(error.message);
  ok(res, { deleted: true });
}));

// ---------------- Goal updates, milestones ----------------
plannerRouter.patch('/goals/:id', validate(uuidParam, 'params'), validate(updateGoalSchema), asyncHandler(async (req, res) => {
  const patch = { ...req.body } as Record<string, unknown>;
  if (patch.current_value !== undefined) throw new AppError(400, 'GUIDED_PROGRESS', 'Progress is calculated automatically and cannot be entered manually');
  if (patch.parent_goal_id === req.params.id) throw new AppError(400, 'BAD_REQUEST', 'A goal cannot be its own parent');
  await assertOwned(req.db!, 'goals', patch.parent_goal_id as string | undefined, req.userId!, 'Parent goal');
  if (patch.status === 'completed') patch.completed_at = new Date().toISOString();
  else if (patch.status) patch.completed_at = null;
  const { data, error } = await req.db!.from('goals').update(patch).eq('id', req.params.id).eq('user_id', req.userId!).select().maybeSingle();
  if (error) throw db500(error.message);
  if (!data) throw notFound('Goal not found');
  ok(res, data);
}));

plannerRouter.delete('/goals/:id', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const { error } = await req.db!.from('goals').delete().eq('id', req.params.id).eq('user_id', req.userId!);
  if (error) throw db500(error.message);
  ok(res, { deleted: true });
}));

plannerRouter.get('/goals/:id/milestones', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const { data, error } = await req.db!.from('goal_milestones').select('*').eq('goal_id', req.params.id).eq('user_id', req.userId!).order('sort_order').order('created_at');
  if (error) throw db500(error.message);
  ok(res, data);
}));
plannerRouter.post('/goals/:id/milestones', validate(uuidParam, 'params'), validate(createMilestoneSchema), asyncHandler(async (req, res) => {
  await assertOwned(req.db!, 'goals', req.params.id, req.userId!, 'Goal');
  const { data, error } = await req.db!.from('goal_milestones').insert({ ...req.body, goal_id: req.params.id, user_id: req.userId! }).select().single();
  if (error) throw db500(error.message);
  created(res, data);
}));
plannerRouter.patch('/goals/:id/milestones/:milestoneId', validate(milestoneParams, 'params'), validate(updateMilestoneSchema), asyncHandler(async (req, res) => {
  const { completed, ...patch } = req.body as { completed?: boolean } & Record<string, unknown>;
  if (completed !== undefined) patch.completed_at = completed ? new Date().toISOString() : null;
  const { data, error } = await req.db!.from('goal_milestones').update(patch)
    .eq('id', req.params.milestoneId).eq('goal_id', req.params.id).eq('user_id', req.userId!).select().maybeSingle();
  if (error) throw db500(error.message);
  if (!data) throw notFound('Milestone not found');
  ok(res, data);
}));
plannerRouter.delete('/goals/:id/milestones/:milestoneId', validate(milestoneParams, 'params'), asyncHandler(async (req, res) => {
  const { error } = await req.db!.from('goal_milestones').delete().eq('id', req.params.milestoneId).eq('goal_id', req.params.id).eq('user_id', req.userId!);
  if (error) throw db500(error.message);
  ok(res, { deleted: true });
}));

// ---------------- Journal ----------------
plannerRouter.get('/journal', validate(listJournalQuery, 'query'), asyncHandler(async (req, res) => {
  const { page, pageSize } = req.query as any;
  const { from, to } = toRange(page, pageSize);
  const { data, error, count } = await req.db!.from('journal_entries').select('*', { count: 'exact' })
    .eq('user_id', req.userId!).order('entry_date', { ascending: false }).order('created_at', { ascending: false }).range(from, to);
  if (error) throw db500(error.message);
  ok(res, data, { page, pageSize, total: count ?? 0 });
}));
plannerRouter.post('/journal', validate(createJournalSchema), asyncHandler(async (req, res) => {
  const { data, error } = await req.db!.from('journal_entries').insert({ ...req.body, user_id: req.userId! }).select().single();
  if (error) throw db500(error.message);
  created(res, data);
}));
plannerRouter.delete('/journal/:id', validate(uuidParam, 'params'), asyncHandler(async (req, res) => {
  const { error } = await req.db!.from('journal_entries').delete().eq('id', req.params.id).eq('user_id', req.userId!);
  if (error) throw db500(error.message);
  ok(res, { deleted: true });
}));
