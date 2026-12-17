import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { GoalRow } from '../../src/components/domain';
import { Button, Card, EmptyState, Header, Loading, ProgressBar, Screen, SectionHeader, Text } from '../../src/components/ui';
import { areaText } from '../../src/i18n/helpers';
import { api } from '../../src/lib/api';
import { useGoalsOverview } from '../../src/lib/hooks';
import { LifeArea } from '../../src/lib/types';

type HabitRow = { id: string; name: string; life_area_id: string | null; frequency: string };

export default function AreaDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const areas = useQuery({ queryKey: ['areas'], queryFn: () => api<LifeArea[]>('/life-areas') });
  const goals = useGoalsOverview();
  const habits = useQuery({ queryKey: ['habits'], queryFn: () => api<HabitRow[]>('/habits') });
  if (areas.isLoading || goals.isLoading || habits.isLoading) return <Loading />;
  const area = areas.data?.find((a) => a.id === id);
  if (!area) return <Screen><Header title={t('areaDetail.title')} back /><EmptyState icon="map-outline" title={t('areaDetail.notFound')} /></Screen>;
  const text = areaText(t, area);
  const areaGoals = (goals.data ?? []).filter((g) => g.life_area_id === id && g.status !== 'abandoned');
  const active = areaGoals.filter((g) => g.status === 'active');
  const areaHabits = (habits.data ?? []).filter((h) => h.life_area_id === id);
  const score = active.length ? Math.round(active.reduce((sum, g) => sum + g.progress, 0) / active.length * 100) : 0;
  return <Screen bottomPad={40}>
    <Header title={text.name} subtitle={text.description ?? undefined} back />
    <Card className="gap-3"><View className="flex-row justify-between"><Text weight="600">{t('areaDetail.currentProgress')}</Text><Text weight="700">{score}%</Text></View><ProgressBar value={score / 100} tone={score >= 70 ? 'success' : score >= 40 ? 'info' : 'warning'} /><Text size="xs" muted>{t('areaDetail.scoreHelp')}</Text></Card>
    <SectionHeader title={t('areaDetail.activeGoals')} />
    {active.length ? active.map((g) => <GoalRow key={g.id} goal={g} />) : <EmptyState icon="flag-outline" title={t('areaDetail.noGoals')} />}
    <SectionHeader title={t('areaDetail.habits')} />
    {areaHabits.length ? areaHabits.map((h) => <Card key={h.id}><Text weight="600">{h.name}</Text><Text size="xs" muted>{h.frequency}</Text></Card>) : <Text size="sm" muted>{t('areaDetail.noHabits')}</Text>}
    <Button title={t('areaDetail.addGoal')} icon="flag-outline" onPress={() => router.push('/new-goal')} />
    <Button title={t('areaDetail.addHabit')} variant="ghost" icon="repeat" onPress={() => router.push('/new-habit')} />
  </Screen>;
}
