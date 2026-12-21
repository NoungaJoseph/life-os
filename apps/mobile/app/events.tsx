import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState, ErrorState, Header, Loading, Screen, Text } from '../src/components/ui';
import { api } from '../src/lib/api';
import { addDays, prettyDate, shortDate } from '../src/lib/dates';
import { eventLocalDate, eventLocalTime } from '../src/lib/eventRemindersLogic';
import { CalendarEvent } from '../src/lib/types';

const KINDS: CalendarEvent['kind'][] = ['birthday', 'meeting', 'follow_up', 'reminder', 'event'];
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function EventsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ kind?: string }>();
  const today = localToday();
  const validKind = KINDS.includes(params.kind as CalendarEvent['kind']) ? params.kind as CalendarEvent['kind'] : null;
  const eventsQ = useQuery({
    queryKey: ['calendar-events', 'all'],
    queryFn: () => api<CalendarEvent[]>(`/calendar-events?from=${addDays(today, -365)}&to=${addDays(today, 365)}&pageSize=100`),
  });
  const allEvents = (eventsQ.data ?? []).filter((ev) => !validKind || ev.kind === validKind)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const groups = (validKind ? [validKind] : KINDS).map((kind) => ({ kind, events: allEvents.filter((ev) => ev.kind === kind) }))
    .filter((group) => group.events.length > 0);
  const title = validKind ? t(`planner.eventKinds.${validKind}`) : t('planner.events');

  return (
    <Screen bottomPad={100}>
      <Header title={title} subtitle={prettyDate(today)} back onBack={() => router.back()} />
      {eventsQ.isLoading ? <Loading /> : eventsQ.error ? <ErrorState message={(eventsQ.error as Error).message} onRetry={() => void eventsQ.refetch()} />
        : groups.length === 0 ? <EmptyState icon="notifications-outline" title={t('planner.noEventsTitle')} body={t('planner.noEventsBody')} />
          : groups.map(({ kind, events }) => (
            <Card key={kind} className="gap-2">
              {!validKind ? <Text size="sm" weight="700">{t(`planner.eventKinds.${kind}`)}</Text> : null}
              {events.map((ev) => (
                <Text key={ev.id} style={{ paddingVertical: 8 }}>
                  <Text weight="600">{ev.title}</Text>
                  {'\n'}<Text size="xs" muted>{shortDate(eventLocalDate(ev.starts_at))} · {eventLocalTime(ev.starts_at)}{ev.location ? ` · ${ev.location}` : ''}</Text>
                </Text>
              ))}
            </Card>
          ))}
      <Button title={t('planner.addEvent')} onPress={() => router.push('/new-event')} />
    </Screen>
  );
}
