import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button, Card, ErrorState, Header, Loading, Screen, SectionHeader, Text } from '../../src/components/ui';
import { api } from '../../src/lib/api';
import { errorMessage } from '../../src/lib/errors';
import { useDashboard } from '../../src/lib/hooks';
import { useSession } from '../../src/lib/session';
import { signOutDevice } from '../../src/lib/signOut';
import { Profile } from '../../src/lib/types';

export default function ProfileScreen() {
  const router = useRouter();
  const { t: tr } = useTranslation();
  const { session } = useSession();
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/profile') });
  const dashboard = useDashboard();

  if (profile.isLoading || dashboard.isLoading) return <Loading />;
  if (profile.error || !profile.data) return <Screen><ErrorState message={profile.error ? errorMessage(profile.error, tr) : tr('profile.loadError')} onRetry={() => void profile.refetch()} /></Screen>;
  const p = profile.data;
  const d = dashboard.data;

  return (
    <Screen bottomPad={130}>
      <Header title={tr('profile.title')} subtitle={tr('profile.accountOverview')} />
      <View className="gap-3 rounded-2xl border border-line bg-surface-alt p-4">
        <View className="flex-row items-center gap-3">
          <View className="h-14 w-14 items-center justify-center overflow-hidden rounded-full border border-line bg-bg">
            <View className="absolute top-2 h-5 w-5 rounded-full bg-gold" />
            <View className="absolute bottom-1 h-7 w-10 rounded-t-full bg-primary" />
          </View>
          <View className="flex-1 gap-1">
            <Text size="lg" weight="700" numberOfLines={1}>{p.display_name ?? tr('profile.title')}</Text>
            <Text size="xs" muted numberOfLines={1}>{session?.user.email}</Text>
          </View>
        </View>
        <View className="flex-row gap-2">
          <View className="flex-1 rounded-xl border border-line bg-bg px-3 py-3">
            <Text size="xs" muted>{tr('home.momentum')}</Text>
            <Text size="lg" weight="700" color="#B28A46">{d?.momentum ?? '\u2014'}{d?.momentum !== null && d?.momentum !== undefined ? '%' : ''}</Text>
          </View>
          <View className="flex-1 rounded-xl border border-line bg-bg px-3 py-3"><Text size="xs" muted>{tr('profile.todayProgress')}</Text><Text size="sm" weight="700">{d ? tr('home.habitsProgress', { done: d.summary.habits_done, due: d.summary.habits_due }) : '\u2014'}</Text><Text size="xs" muted>{d ? tr('home.toDo', { count: d.summary.tasks_open }) : ''}</Text></View>
        </View>
        <Button title={tr('profile.preferences')} variant="ghost" icon="options-outline" onPress={() => router.push('/preferences')} />
      </View>

      <SectionHeader title={tr('profile.myLife')} />
      <Card onPress={() => router.push('/areas')}><Text weight="600">{tr('profile.lifeAreas')}</Text><Text size="sm" muted>{tr('profile.lifeAreasHint')}</Text></Card>
      <Card onPress={() => router.push('/goals')}><Text weight="600">{tr('profile.goalsHabits')}</Text><Text size="sm" muted>{tr('profile.goalsHabitsHint')}</Text></Card>
      <SectionHeader title={tr('profile.guidance')} />
      <Button title={tr('guide.title')} variant="ghost" icon="help-circle-outline" onPress={() => router.push('/guide')} />
      <Button title={tr('profile.morningPlan')} variant="ghost" icon="sunny-outline" onPress={() => router.push('/morning-plan')} />
      <Button title={tr('profile.eveningCheckin')} variant="ghost" icon="moon-outline" onPress={() => router.push('/evening-checkin')} />
      <Button title={tr('profile.monthlyReport')} variant="ghost" icon="document-text-outline" onPress={() => router.push({ pathname: '/review', params: { tab: 'report' } })} />
      <Button title={tr('profile.journal')} variant="ghost" icon="book-outline" onPress={() => router.push('/journal')} />
      <Button title={tr('profile.coach')} variant="ghost" icon="sparkles-outline" onPress={() => router.push('/coach')} />
      <Button title={tr('profile.review')} variant="ghost" icon="calendar-number-outline" onPress={() => router.push('/review')} />
      <Button title={tr('transformation.title')} variant="ghost" icon="leaf-outline" onPress={() => router.push('/transformation')} />
      <SectionHeader title={tr('profile.accountApp')} />
      <Button title={tr('profile.settings')} variant="ghost" icon="settings-outline" onPress={() => router.push('/settings')} />
      <Button title={tr('profile.sessions')} variant="ghost" icon="phone-portrait-outline" onPress={() => router.push('/sessions')} />
      <Button title={tr('profile.signOut')} variant="danger" icon="log-out-outline" onPress={() => { void signOutDevice().then(() => router.replace('/login')); }} />
      <Text size="xs" muted style={{ textAlign: 'center' }}>{tr('profile.privacy')}</Text>
    </Screen>
  );
}
