import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../utils/errors';

type GoalSeed = { id: string; title: string; description?: string | null; pillar_id?: string | null; life_area_id?: string | null };

const includes = (s: string, words: string[]) => words.some((w) => s.includes(w));

/** Deterministic, reviewed question library. Users answer these; they do not author the assessment. */
export async function createGoalFollowups(db: SupabaseClient, userId: string, goal: GoalSeed) {
  const [{ data: pillar }, { data: area }] = await Promise.all([
    goal.pillar_id ? db.from('life_pillars').select('slug').eq('id', goal.pillar_id).maybeSingle() : Promise.resolve({ data: null }),
    goal.life_area_id ? db.from('life_areas').select('slug').eq('id', goal.life_area_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const text = `${goal.title} ${goal.description ?? ''}`.toLowerCase();
  const character = pillar?.slug === 'character-development' || includes(text, ['patient', 'patience', 'anger', 'calm', 'discipline', 'confident', 'confidence', 'character']);
  let prompts: string[];
  if (pillar?.slug === 'financial-growth' || area?.slug === 'finance') prompts = [
    `Did you make the planned contribution toward “${goal.title}” today?`,
  ];
  else if (includes(text, ['patient', 'patience', 'anger', 'calm'])) prompts = [
    'When a difficult moment happened, did you pause before responding?',
    'Did you speak respectfully during difficult conversations?',
    'After a difficult moment, did you reflect or make a repair where needed?',
  ];
  else if (includes(text, ['confident', 'confidence'])) prompts = [
    'Did you express your honest opinion when it mattered today?',
    'Did you take one useful action even though you felt uncertain?',
    'Did you acknowledge something you handled well today?',
  ];
  else if (character) prompts = [
    `Did your choices today support your goal: “${goal.title}”?`,
    'Did you notice a moment when you could practise this quality?',
    'When the opportunity appeared, did you act according to the person you want to become?',
  ];
  else if (area?.slug === 'fitness' || includes(text, ['exercise', 'fitness', 'walk', 'run', 'sport', 'football', 'workout'])) prompts = [
    `Did you complete the activity planned for “${goal.title}” today?`,
    'Did you give the activity an honest effort without ignoring pain or injury?',
  ];
  else if (area?.slug === 'relationships' || includes(text, ['relationship', 'family', 'friend', 'partner'])) prompts = [
    `Did you take a meaningful action toward “${goal.title}” today?`,
    'Did you listen with attention during an important conversation?',
  ];
  else prompts = [`Did you take the planned next step toward “${goal.title}” today?`];

  const { error } = await db.from('goal_checkin_questions').insert(prompts.map((prompt, sort_order) => ({ user_id: userId, goal_id: goal.id, prompt, sort_order })));
  if (error) throw new AppError(500, 'DB_ERROR', error.message);
}

export function goalDueToday(goal: { checkin_frequency?: string; checkin_days?: number[] | null; checkin_day_of_month?: number | null }, date: string) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const dayOfMonth = Number(date.slice(8, 10));
  if (goal.checkin_frequency === 'weekdays') return day >= 1 && day <= 5;
  if (goal.checkin_frequency === 'custom') return (goal.checkin_days ?? []).includes(day);
  if (goal.checkin_frequency === 'weekly') return (goal.checkin_days?.[0] ?? 0) === day;
  if (goal.checkin_frequency === 'monthly') return (goal.checkin_day_of_month ?? 1) === dayOfMonth;
  return true;
}

/** Most recent scheduled occurrence, used to carry a missed check-in forward. */
export function latestGoalDueDate(goal: { checkin_frequency?: string; checkin_days?: number[] | null; checkin_day_of_month?: number | null }, today: string) {
  for (let offset = 0; offset <= 35; offset++) {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - offset);
    const date = d.toISOString().slice(0, 10);
    if (goalDueToday(goal, date)) return date;
  }
  return today;
}
