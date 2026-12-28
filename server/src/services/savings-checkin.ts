import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays, localDate } from './dates';
import { goalDueToday } from './goal-followups';

const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');

/** Reflect actual personal-savings deposits in a matching daily currency goal. */
export async function syncSavingsGoalCheckin(db: SupabaseClient, userId: string, savingsName: string, accountId: string) {
  const profile = await db.from('profiles').select('timezone').eq('id', userId).maybeSingle();
  if (profile.error) throw profile.error;
  const tz = profile.data?.timezone ?? 'UTC';
  const today = localDate(new Date().toISOString(), tz);
  const [goals, entries] = await Promise.all([
    db.from('goals').select('id,title,measurement_type,target_value,checkin_value,checkin_frequency,checkin_days,checkin_day_of_month')
      .eq('user_id', userId).eq('status', 'active').eq('measurement_type', 'currency'),
    db.from('ledger_entries').select('amount,created_at').eq('account_id', accountId)
      .gte('created_at', `${addDays(today, -1)}T00:00:00Z`).lt('created_at', `${addDays(today, 2)}T00:00:00Z`),
  ]);
  if (goals.error) throw goals.error;
  if (entries.error) throw entries.error;

  const paidToday = (entries.data ?? []).filter((entry: any) => Number(entry.amount) > 0 && localDate(entry.created_at, tz) === today)
    .reduce((sum: number, entry: any) => sum + Number(entry.amount), 0);
  if (!paidToday) return;

  const dueGoals = (goals.data ?? []).filter((goal: any) => Number(goal.checkin_value) > 0 && goalDueToday(goal, today));
  const exact = dueGoals.filter((goal: any) => normalize(goal.title) === normalize(savingsName));
  const matched = exact.length === 1 ? exact : exact.length === 0 && dueGoals.length === 1 ? dueGoals : [];
  for (const goal of matched as any[]) {
    if (paidToday < Number(goal.checkin_value)) continue;
    const questions = await db.from('goal_checkin_questions').select('id').eq('user_id', userId).eq('goal_id', goal.id).eq('is_active', true);
    if (questions.error) throw questions.error;
    if (!questions.data?.length) continue;
    const saved = await db.from('goal_checkins').upsert(questions.data.map((question: any) => ({
      user_id: userId, goal_id: goal.id, question_id: question.id, checkin_date: today, answer: 'yes',
    })), { onConflict: 'question_id,checkin_date' });
    if (saved.error) throw saved.error;

    const history = await db.from('goal_checkins').select('answer').eq('user_id', userId).eq('goal_id', goal.id).in('answer', ['yes', 'no']);
    if (history.error) throw history.error;
    const yesCount = (history.data ?? []).filter((item: any) => item.answer === 'yes').length;
    const currentValue = Math.min(Number(goal.target_value ?? Number.MAX_SAFE_INTEGER), yesCount * Number(goal.checkin_value));
    const updated = await db.from('goals').update({ current_value: currentValue }).eq('id', goal.id).eq('user_id', userId);
    if (updated.error) throw updated.error;
  }
}
