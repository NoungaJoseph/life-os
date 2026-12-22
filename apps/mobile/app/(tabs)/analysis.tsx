import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { GoalRow, InsightCard } from '../../src/components/domain';
import { Button, EmptyState, ErrorState, Header, Loading, ProgressBar, Screen, SectionHeader, Text } from '../../src/components/ui';
import { errorMessage } from '../../src/lib/errors';
import { useGoalsOverview, useInsights } from '../../src/lib/hooks';
import { useTheme } from '../../src/theme/useTheme';

export default function Analysis() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const router = useRouter();
  const goals = useGoalsOverview();
  const insights = useInsights();

  if (goals.isLoading || insights.isLoading) return <Loading />;
  const err = (goals.error ?? insights.error) as Error | null;
  if (err || !goals.data || !insights.data) return <Screen><ErrorState message={err ? errorMessage(err, tr) : tr('analysis.loadError')} onRetry={() => { void goals.refetch(); void insights.refetch(); }} /></Screen>;

  const visibleGoals = goals.data.filter((goal) => goal.status !== 'abandoned');
  const goalInsights = insights.data.insights.filter((insight) => insight.entity?.type === 'goal');
  const otherInsights = insights.data.insights.filter((insight) => insight.entity?.type !== 'goal');
  const behavior = insights.data.behavior;
  const habits = insights.data.habits.filter((habit) => habit.rate30 > 0 || habit.streak > 0);
  return (
    <Screen bottomPad={130} onRefresh={() => { void goals.refetch(); void insights.refetch(); }} refreshing={goals.isRefetching || insights.isRefetching}>
      <Header title={tr('tabs.analysis')} subtitle={tr('analysis.subtitle')} />
      <View className="flex-row items-center gap-3 rounded-2xl border border-line bg-surface-alt p-4">
        <View className="h-11 w-11 items-center justify-center rounded-xl bg-bg"><Ionicons name="analytics-outline" size={22} color={t.primary} /></View>
        <View className="flex-1 gap-1"><Text size="sm" weight="700">{tr('analysis.overview')}</Text><Text size="xs" muted>{tr('analysis.overviewBody', { momentum: insights.data.momentum ?? '\u2014', count: visibleGoals.length })}</Text></View>
      </View>

      <SectionHeader title={tr('profile.patterns')} />
      <View className="gap-4 rounded-2xl border border-line bg-surface-alt p-4">
        {behavior.completion_rate === null && behavior.best_weekday === null && habits.length === 0 ? <Text size="sm" muted>{tr('profile.learning')}</Text> : <>
          {behavior.best_weekday && behavior.peak_hour !== null ? <View><Text size="xs" muted>{tr('profile.mostProductive')}</Text><Text weight="600">{tr('profile.mostProductiveValue', { weekday: tr(`domain.weekdayPlural.${behavior.best_weekday}`, { defaultValue: behavior.best_weekday }), hour: `${String(behavior.peak_hour).padStart(2, '0')}:00` })}</Text></View> : null}
          {behavior.completion_rate !== null ? <View className="gap-2"><View className="flex-row justify-between"><Text size="sm">{tr('profile.completion')}</Text><Text size="sm" weight="600">{Math.round(behavior.completion_rate * 100)}%</Text></View><ProgressBar value={behavior.completion_rate} tone={behavior.completion_rate >= 0.7 ? 'success' : 'warning'} /></View> : null}
          {behavior.avg_days_late !== null && behavior.avg_days_late >= 1 ? <Text size="sm" muted>{tr('profile.late', { days: behavior.avg_days_late })}</Text> : null}
          {habits.slice(0, 5).map((habit) => <View key={habit.id} className="gap-2"><View className="flex-row justify-between"><Text size="sm" style={{ flex: 1 }}>{habit.name}</Text><Text size="xs" muted>{tr('profile.rate', { pct: Math.round(habit.rate30 * 100) })}</Text></View><ProgressBar value={habit.rate30} tone={habit.rate30 >= 0.7 ? 'success' : 'info'} height={6} /></View>)}
        </>}
      </View>

      <SectionHeader title={tr('analysis.goalsTitle')} />
      {visibleGoals.length === 0 ? <EmptyState icon="flag-outline" title={tr('goals.emptyTitle')} body={tr('goals.emptyBody')} action={tr('goals.create')} onAction={() => router.push('/new-goal')} /> : visibleGoals.map((goal) => {
        const related = goalInsights.filter((item) => item.entity?.id === goal.id);
        return <View key={goal.id} className="gap-2">
          <GoalRow goal={goal} />
          {related.map((insight) => <InsightCard key={insight.id} insight={insight} />)}
        </View>;
      })}

      <SectionHeader title={tr('analysis.allInsights')} />
      {otherInsights.length ? otherInsights.map((insight) => <InsightCard key={insight.id} insight={insight} />) : <Text size="sm" muted>{tr('analysis.noInsights')}</Text>}
      <Button title={tr('analysis.reports')} variant="ghost" icon="document-text-outline" onPress={() => router.push({ pathname: '/review', params: { tab: 'report' } })} />
    </Screen>
  );
}
