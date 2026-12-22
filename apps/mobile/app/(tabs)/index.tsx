import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Card, Check, EmptyState, ErrorState, FadeIn, Loading, Pill, Press, Screen, SectionHeader, Text } from '../../src/components/ui';
import { errorMessage } from '../../src/lib/errors';
import { api } from '../../src/lib/api';
import { useDashboard, useToggleHabit, useToggleTask } from '../../src/lib/hooks';
import { spacing } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';

export default function Home() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const router = useRouter();
  const q = useDashboard();
  const followUp = useQuery({ queryKey: ['module-followup-today'], queryFn: () => api<any>('/modules/follow-up/today'), refetchOnMount: 'always' });
  const toggleTask = useToggleTask();
  const toggleHabit = useToggleHabit();
  const activeGoals = (q.data?.goals ?? []).filter((item) => item.status === 'active');
  const [goalIndex, setGoalIndex] = useState(0);
  useEffect(() => {
    setGoalIndex((index) => activeGoals.length ? index % activeGoals.length : 0);
    if (activeGoals.length < 2) return;
    const timer = setInterval(() => setGoalIndex((index) => (index + 1) % activeGoals.length), 6000);
    return () => clearInterval(timer);
  }, [activeGoals.length]);

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <Screen><ErrorState message={q.error ? errorMessage(q.error, tr) : tr('home.loadError')} onRetry={() => void q.refetch()} /></Screen>;
  const d = q.data;
  const goal = activeGoals[goalIndex];
  const progress = goal ? Math.max(0, Math.min(100, Math.round(goal.progress * 100))) : d.momentum ?? 0;
  const focusTitle = goal?.title ?? tr('home.focusEmptyTitle');
  const focusSubtitle = goal ? tr('home.goalTarget', { pct: progress }) : tr('home.focusEmptyBody');
  const rows = [
    { title: tr('home.priorities'), hint: tr('home.todoSummary', { count: d.summary.tasks_open }), icon: 'checkbox-outline' as const, href: '/planner' },
    { title: tr('home.habits'), hint: tr('home.habitsProgress', { done: d.summary.habits_done, due: d.summary.habits_due }), icon: 'repeat-outline' as const, href: '/planner' },
    { title: tr('home.eventsRow'), hint: tr('home.eventsHint'), icon: 'calendar-outline' as const, href: '/planner' },
    { title: tr('home.moneyRow'), hint: tr('home.moneyHint'), icon: 'wallet-outline' as const, href: '/money' },
  ];
  const actions = [
    { title: tr('home.quickTask'), icon: 'add-circle-outline' as const, href: '/new-task' },
    { title: tr('home.quickHabit'), icon: 'repeat-outline' as const, href: '/new-habit' },
    { title: tr('home.quickGoal'), icon: 'flag-outline' as const, href: '/new-goal' },
  ];

  return (
    <Screen onRefresh={() => { void q.refetch(); void followUp.refetch(); }} refreshing={q.isRefetching || followUp.isRefetching} bottomPad={130}>
      <FadeIn>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View className="h-9 w-9 items-center justify-center rounded-xl bg-surface-alt"><Ionicons name="triangle" size={18} color={t.primary} /></View>
            <Text size="lg" weight="700" style={{ letterSpacing: 0.7 }}>{tr('common.appName')}</Text>
            <View className="flex-row items-center gap-1 rounded-full border border-line px-2 py-1"><Ionicons name="flash" size={12} color={t.gold} /><Text size="xs" weight="700">{d.momentum ?? '—'}</Text></View>
          </View>
          <Press onPress={() => router.push('/goals')}>
            <View className="flex-row items-center gap-1 rounded-full bg-surface px-3 py-2"><Ionicons name="add" size={18} color={t.text} /><Text size="sm" weight="700">{tr('home.goalsButton', { defaultValue: tr('home.allGoals') })}</Text></View>
          </Press>
        </View>
      </FadeIn>

      <FadeIn key={goal?.id ?? 'today-focus'} delay={45}>
        <Press onPress={() => router.push(goal ? ({ pathname: '/goal/[id]', params: { id: goal.id } } as never) : '/goals')}>
          <LinearGradient colors={['#3047B5', '#263B9C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={{ marginHorizontal: -spacing.lg, borderRadius: 0, padding: spacing.lg, minHeight: 226, justifyContent: 'space-between', overflow: 'hidden' }}>
            <View style={{ position: 'absolute', right: -38, top: -34, width: 210, height: 210, borderRadius: 105, backgroundColor: 'rgba(8,20,74,0.22)' }} />
            <View className="flex-row items-center justify-between">
              <Text size="sm" color="#FFFFFF" weight="600">{goal ? tr('home.featuredGoal') : tr('home.focusToday')}</Text>
              <View className="rounded-full border border-white/30 px-3 py-1"><Text size="xs" color="#FFFFFF">{tr('home.viewGoal')}</Text></View>
            </View>
            <View className="gap-3">
              <Text size="xl" color="#FFFFFF" weight="700" numberOfLines={2}>{focusTitle}</Text>
              <View className="flex-row items-end justify-between">
                <View className="flex-row items-end gap-4">
                  <View><Text size="xxl" color="#FFFFFF" weight="700">{progress}%</Text><Text size="xs" color="#DCE3FF">{tr('home.completeLabel')}</Text></View>
                  <View className="pb-1"><Text size="lg" color="#FFFFFF" weight="600">{d.summary.tasks_open}</Text><Text size="xs" color="#DCE3FF">{tr('home.tasksOpen')}</Text></View>
                </View>
                <Text size="xs" color="#E6EAFF">{focusSubtitle}</Text>
              </View>
              <View style={{ height: 6, backgroundColor: 'rgba(255,255,255,0.28)', borderRadius: 4, overflow: 'hidden' }}><View style={{ width: `${progress}%`, height: 6, backgroundColor: '#FFFFFF', borderRadius: 4 }} /></View>
              <View className="flex-row justify-between"><Text size="xs" color="#DCE3FF">{tr('home.todayAtAGlance', { count: d.summary.habits_done, total: d.summary.habits_due })}</Text><Text size="xs" color="#FFFFFF" weight="600">{progress}%</Text></View>
              {activeGoals.length > 1 ? <View className="flex-row justify-center gap-1.5">{activeGoals.map((item, index) => <View key={item.id} style={{ width: index === goalIndex ? 14 : 5, height: 5, borderRadius: 3, backgroundColor: index === goalIndex ? '#FFFFFF' : 'rgba(255,255,255,0.45)' }} />)}</View> : null}
            </View>
          </LinearGradient>
        </Press>
      </FadeIn>

      <FadeIn delay={80}>
        <View className="flex-row gap-[10px]">
          {actions.map((action) => <Press key={action.title} onPress={() => router.push(action.href as never)} style={{ flex: 1 }}>
            <View className="min-h-[52px] flex-row items-center justify-center gap-[7px] border px-2" style={{ backgroundColor: '#1B1B1B', borderColor: '#303030', borderRadius: 9 }}>
              <Ionicons name={action.icon} size={16} color="#D8D8D8" /><Text size="sm" weight="500" color="#F2F2F2" numberOfLines={1}>{action.title}</Text>
            </View>
          </Press>)}
        </View>
      </FadeIn>

      <FadeIn delay={90}>
        <View className="flex-row gap-[10px]">
          <Press onPress={() => router.push('/morning-plan')} style={{ flex: 1 }}>
            <View className="min-h-[52px] flex-row items-center justify-center gap-2 border px-2" style={{ backgroundColor: '#1B1B1B', borderColor: '#303030', borderRadius: 9 }}>
              <Ionicons name="sunny-outline" size={17} color="#D8D8D8" /><Text size="sm" weight="500" color="#F2F2F2" numberOfLines={1}>{tr('tabs.morningPlan')}</Text>
            </View>
          </Press>
          <Press onPress={() => router.push('/evening-checkin')} style={{ flex: 1 }}>
            <View className="min-h-[52px] flex-row items-center justify-center gap-2 border px-2" style={{ backgroundColor: '#1B1B1B', borderColor: '#303030', borderRadius: 9 }}>
              <Ionicons name="moon-outline" size={17} color="#D8D8D8" /><Text size="sm" weight="500" color="#F2F2F2" numberOfLines={1}>{tr('tabs.dailyCheckin')}</Text>
            </View>
          </Press>
        </View>
      </FadeIn>

      <FadeIn delay={95}>
        <SectionHeader title={tr('home.priorities')} action={tr('home.allTasks')} onAction={() => router.push('/planner')} />
        <View className="overflow-hidden rounded-2xl border border-line bg-surface-alt px-4" style={{ marginHorizontal: -spacing.sm }}>
          {d.priorities.length === 0 ? <View className="py-4"><Text size="sm" muted>{tr('home.allClearBody')}</Text></View> : d.priorities.slice(0, 4).map((task, index) => (
            <View key={task.id} className={`min-h-[58px] flex-row items-center gap-3 py-2 ${index ? 'border-t border-line' : ''}`}>
              <Check checked={task.completed_at !== null} label={tr('home.complete', { title: task.title })} onPress={() => toggleTask.mutate({ id: task.id, completed: task.completed_at === null })} />
              <Press onPress={() => router.push('/planner')} style={{ flex: 1 }}>
                <Text weight="500" numberOfLines={1}>{task.title}</Text>
                {task.due_date ? <Text size="xs" muted>{task.due_date}</Text> : null}
              </Press>
              {task.priority === 'high' ? <Pill label={tr('home.high')} tone="error" /> : null}
            </View>
          ))}
        </View>
      </FadeIn>

      <FadeIn delay={115}>
        <SectionHeader title={tr('home.habits')} action={tr('planner.habits')} onAction={() => router.push('/planner')} />
        <View className="overflow-hidden rounded-2xl border border-line bg-surface-alt px-4" style={{ marginHorizontal: -spacing.sm }}>
          {d.habits.length === 0 ? <View className="py-4"><Text size="sm" muted>{tr('home.noHabitsBody')}</Text></View> : d.habits.map((habit, index) => (
            <View key={habit.id} className={`min-h-[58px] flex-row items-center gap-3 py-2 ${index ? 'border-t border-line' : ''}`}>
              <Check checked={habit.stats.completed_today} label={tr('home.habitLabel', { name: habit.name })} onPress={() => toggleHabit.mutate({ id: habit.id, date: d.date, done: !habit.stats.completed_today })} />
              <Press onPress={() => router.push('/planner')} style={{ flex: 1 }}><Text weight="500" numberOfLines={1}>{habit.name}</Text><Text size="xs" muted>{tr('home.overDays', { pct: Math.round(habit.stats.rate30 * 100) })}</Text></Press>
              {habit.stats.streak >= 3 ? <Ionicons name="flame" size={19} color={t.gold} /> : null}
            </View>
          ))}
        </View>
      </FadeIn>

      <FadeIn delay={100}>
        {followUp.data ? <Card className="gap-3">
          <SectionHeader title={tr('home.lifeFollowUp')} />
          {followUp.data.water ? <Press onPress={() => router.push('/module/water')}><Text size="sm" weight="600">{tr('home.waterFollowUp', { amount: followUp.data.water.consumed_ml ?? 0, target: followUp.data.water.target_ml ?? 2000 })}</Text></Press> : null}
          {(followUp.data.projects?.overdue_tasks?.length ?? 0) > 0 ? <Press onPress={() => router.push('/module/projects')}><Text size="sm" muted>{tr('modules.followUp.projectTasks', { count: followUp.data.projects.overdue_tasks.length })}</Text></Press> : null}
          {(followUp.data.projects?.active_count ?? 0) > 0 ? <Press onPress={() => router.push('/module/projects')}><Text size="sm" muted>{tr('modules.followUp.projects', { count: followUp.data.projects.active_count })}</Text></Press> : null}
          {(followUp.data.work?.due?.length ?? 0) > 0 ? <Press onPress={() => router.push('/module/work')}><Text size="sm" muted>{tr('modules.followUp.work', { count: followUp.data.work.due.length })}</Text></Press> : null}
          {(followUp.data.grocery?.outstanding?.length ?? 0) > 0 ? <Press onPress={() => router.push('/module/grocery')}><Text size="sm" muted>{tr('modules.followUp.grocery', { count: followUp.data.grocery.outstanding.length })}</Text></Press> : null}
          {(followUp.data.inventory?.expiring_soon?.length ?? 0) > 0 ? <Press onPress={() => router.push('/module/inventory')}><Text size="sm" muted>{tr('modules.followUp.inventory', { count: followUp.data.inventory.expiring_soon.length })}</Text></Press> : null}
          {(followUp.data.content?.open?.length ?? 0) > 0 ? <Press onPress={() => router.push('/module/social')}><Text size="sm" muted>{tr('modules.followUp.content', { count: followUp.data.content.open.length })}</Text></Press> : null}
          {(followUp.data.reading?.open?.length ?? 0) > 0 ? <Press onPress={() => router.push('/module/reading')}><Text size="sm" muted>{tr('modules.followUp.reading', { count: followUp.data.reading.open.length })}</Text></Press> : null}
          {(followUp.data.learning?.recent_notes?.length ?? 0) > 0 ? <Press onPress={() => router.push('/module/notes')}><Text size="sm" muted>{tr('modules.followUp.learning', { count: followUp.data.learning.recent_notes.length })}</Text></Press> : null}
          {(followUp.data.relationships?.due?.length ?? 0) > 0 ? <Press onPress={() => router.push('/module/relationships')}><Text size="sm" muted>{tr('modules.followUp.relationships', { count: followUp.data.relationships.due.length })}</Text></Press> : null}
          {(followUp.data.reminders?.today?.length ?? 0) > 0 ? <Press onPress={() => router.push('/module/reminders')}><Text size="sm" muted>{tr('modules.followUp.reminders', { count: followUp.data.reminders.today.length })}</Text></Press> : null}
          {followUp.data.workouts ? <Press onPress={() => router.push('/module/workout-logs')}><Text size="sm" muted>{tr('modules.followUp.workout', { count: followUp.data.workouts.done_this_week ?? 0, target: followUp.data.workouts.target_weekly ?? 3 })}</Text></Press> : null}
          {followUp.data.food_logs ? <Press onPress={() => router.push('/module/food-logs')}><Text size="sm" muted>{tr('modules.followUp.food', { count: followUp.data.food_logs.count ?? 0 })}</Text></Press> : null}
        </Card> : null}
      </FadeIn>

      <FadeIn delay={110}>
        <Press onPress={() => router.push('/analysis')}>
          <View className="min-h-[54px] flex-row items-center justify-center gap-2 rounded-full border border-primary bg-primary/20 px-4">
            <Ionicons name="stats-chart-outline" size={18} color={t.primary} /><Text size="sm" weight="600">{tr('tabs.analysis')}</Text><Ionicons name="arrow-forward" size={16} color={t.primary} />
          </View>
        </Press>
      </FadeIn>

      <FadeIn delay={130}>
        <View className="overflow-hidden rounded-2xl border border-line bg-surface-alt px-4">
          {rows.map((row, index) => <Press key={row.title} onPress={() => router.push(row.href as never)}>
            <View className={`min-h-[54px] flex-row items-center gap-3 py-2 ${index ? 'border-t border-line' : ''}`}>
              <Ionicons name={row.icon} size={19} color={t.textSecondary} />
              <Text size="sm" weight="500" style={{ flex: 1 }}>{row.title}</Text>
              <Text size="xs" muted>{row.hint}</Text><Ionicons name="chevron-forward" size={17} color={t.textSecondary} />
            </View>
          </Press>)}
        </View>
      </FadeIn>

      <FadeIn delay={170}>
        <LinearGradient colors={['#1F2220', '#292A26']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ borderRadius: 20, padding: spacing.lg, gap: spacing.sm }}>
          <View className="flex-row items-center gap-2"><Ionicons name="sparkles-outline" size={18} color={t.gold} /><Text size="xs" color="#E5D5B2" weight="700">{tr('home.progressNote')}</Text></View>
          <Text size="lg" color="#FFFFFF" weight="600">{tr('home.progressHeadline', { pct: d.momentum ?? 0 })}</Text>
          <Text size="sm" color="#C6C8C3">{tr('home.progressCaption', { done: d.summary.habits_done, due: d.summary.habits_due, tasks: d.summary.tasks_open })}</Text>
          {d.goals.length === 0 && d.habits.length === 0 && d.priorities.length === 0 ? <EmptyState icon="leaf-outline" title={tr('home.emptyTitle')} body={tr('home.emptyBody')} /> : null}
        </LinearGradient>
      </FadeIn>
    </Screen>
  );
}
