import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, ErrorState, Header, Loading, Pill, Screen, Text } from '../../src/components/ui';
import { InsightIllustration } from '../../src/components/InsightIllustration';
import { insightText } from '../../src/i18n/helpers';
import { api } from '../../src/lib/api';
import { InsightsPayload } from '../../src/lib/types';

export default function InsightDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const query = useQuery({ queryKey: ['insights'], queryFn: () => api<InsightsPayload>('/insights') });
  if (query.isLoading) return <Loading />;
  if (query.error || !query.data) return <Screen><ErrorState message={(query.error as Error | null)?.message ?? t('home.loadError')} onRetry={() => void query.refetch()} /></Screen>;
  const insight = query.data.insights.find((item) => item.id === id);
  if (!insight) return <Screen><Header title={t('home.insights')} back onBack={() => router.back()} /><Text muted>{t('home.insightNotFound')}</Text></Screen>;

  const copy = insightText(t, insight);
  const signals = Object.entries(insight.params ?? {}).filter(([key]) => key !== 'name' && key !== 'title' && key !== 'unit');
  const sourceRoute = insight.entity?.type === 'goal' ? { pathname: '/goal/[id]', params: { id: insight.entity.id } }
    : insight.entity?.type === 'pillar' ? '/areas' : insight.entity?.type === 'habit' ? '/planner' : '/planner';

  return (
    <Screen bottomPad={100}>
      <Header title={t('home.insights')} back onBack={() => router.back()} />
      <Card className="gap-4">
        <InsightIllustration kind={insight.kind} height={174} />
        <Pill label={t(`domain.kind.${insight.kind}`)} tone={insight.kind === 'warning' ? 'warning' : insight.kind === 'win' ? 'success' : insight.kind === 'pattern' ? 'accent' : 'info'} />
        <Text size="xl" weight="700" serif>{copy.title}</Text>
      </Card>
      <Card className="gap-2">
        <Text size="sm" weight="700">{t('home.insightBreakdownTitle')}</Text>
        <Text muted style={{ lineHeight: 25 }}>{copy.body}</Text>
      </Card>
      {signals.length > 0 ? <Card className="gap-3">
        <Text size="sm" weight="700">{t('home.insightSignalsTitle')}</Text>
        {signals.map(([key, value]) => <ViewRow key={key} label={key.replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase())} value={String(value)} />)}
      </Card> : null}
      {insight.entity ? <Card className="gap-2">
        <Text size="sm" weight="700">{t('home.insightContextTitle')}</Text>
        <Text size="sm" muted>{t('home.insightGoToSource')}</Text>
        <Button title={t('home.insightGoToSource')} variant="ghost" onPress={() => router.push(sourceRoute as never)} />
      </Card> : null}
    </Screen>
  );
}

function ViewRow({ label, value }: { label: string; value: string }) {
  return <View className="flex-row items-center justify-between gap-3 border-b border-line py-2">
    <Text size="sm" muted>{label}</Text>
    <Text size="sm" weight="600">{value}</Text>
  </View>;
}
