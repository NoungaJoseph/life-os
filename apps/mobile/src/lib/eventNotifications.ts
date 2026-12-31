import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  scheduleNotificationAsync,
} from 'expo-notifications';
import type { TFunction } from 'i18next';
import { Platform } from 'react-native';
import { buildEventReminderSchedule, EventReminderOffset } from './eventRemindersLogic';
import {
  NOTIFICATION_CHANNEL_ID,
  cancelScheduledMatching,
  configureNotifications,
  ensureLocalNotificationPermission,
  ensureNotificationChannel,
  withNotificationLock,
} from './notificationsSetup';
import { CalendarEvent } from './types';

const NOTIF_IDS_KEY = 'mylifeos:calendar-events:notif-ids';
const EVENT_NOTIF_PREFIX = 'mylifeos:event:';

export interface EventReminderCopy {
  channelName: string;
  format: (title: string, offset: EventReminderOffset) => { title: string; body: string };
}

/** Build translated copy helper for 1w / 2d / 1d local event reminders. */
export function makeEventReminderCopy(t: TFunction): EventReminderCopy {
  return {
    channelName: t('ui.push.channel'),
    format: (title, offset) => {
      if (offset === 7) {
        return {
          title: t('planner.eventReminder.weekTitle'),
          body: t('planner.eventReminder.weekBody', { title }),
        };
      }
      if (offset === 2) {
        return {
          title: t('planner.eventReminder.twoDaysTitle'),
          body: t('planner.eventReminder.twoDaysBody', { title }),
        };
      }
      return {
        title: t('planner.eventReminder.oneDayTitle'),
        body: t('planner.eventReminder.oneDayBody', { title }),
      };
    },
  };
}

/** Sync local 1-week, 2-day, and 1-day notifications for upcoming calendar events. */
export function syncCalendarEventNotifications(
  events: Pick<CalendarEvent, 'id' | 'title' | 'starts_at' | 'location'>[],
  copy: EventReminderCopy,
  requestIfNeeded = false,
): Promise<'scheduled' | 'denied' | 'web'> {
  if (Platform.OS === 'web') return Promise.resolve('web');
  configureNotifications();
  return withNotificationLock('events', async () => {
    try {
      const raw = await AsyncStorage.getItem(NOTIF_IDS_KEY);
      if (raw) {
        const oldIds = JSON.parse(raw) as string[];
        if (Array.isArray(oldIds)) {
          await Promise.all(oldIds.map((id) => cancelScheduledNotificationAsync(id).catch(() => undefined)));
        }
        await AsyncStorage.removeItem(NOTIF_IDS_KEY);
      }

      await cancelScheduledMatching((req) => {
        const data = req.content.data as { route?: string; kind?: string } | undefined;
        return req.identifier.startsWith(EVENT_NOTIF_PREFIX) || (data?.route === '/(tabs)/planner' && Boolean((data as { eventId?: string } | undefined)?.eventId));
      });

      const perm = await ensureLocalNotificationPermission({ requestIfNeeded });
      if (perm !== 'granted') return 'denied';
      await ensureNotificationChannel(copy.channelName);

      const items = buildEventReminderSchedule(events, new Date());
      const scheduledIds: string[] = [];
      for (const item of items) {
        const msg = copy.format(item.eventTitle, item.offsetDays);
        try {
          const id = await scheduleNotificationAsync({
            identifier: `${EVENT_NOTIF_PREFIX}${item.eventId}:${item.offsetDays}`,
            content: {
              title: msg.title,
              body: msg.body,
              sound: 'default',
              data: {
                route: '/(tabs)/planner',
                date: item.eventDate,
                eventId: item.eventId,
                offsetDays: item.offsetDays,
              },
            },
            trigger: {
              type: SchedulableTriggerInputTypes.DATE,
              date: item.fireAt,
              channelId: NOTIFICATION_CHANNEL_ID,
            },
          });
          scheduledIds.push(id);
        } catch {
          /* continue scheduling remaining reminders if one trigger fails */
        }
      }

      await AsyncStorage.setItem(NOTIF_IDS_KEY, JSON.stringify(scheduledIds));
      return 'scheduled';
    } catch {
      return 'denied';
    }
  });
}
