import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, onlineManager, QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack, useRouter, useSegments } from 'expo-router';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { PlayfairDisplay_600SemiBold, PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import '../global.css';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, useColorScheme, View } from 'react-native';
import { themeVars } from '../src/theme/vars';
import { EveningCheckinPrompt } from '../src/components/EveningCheckinPrompt';
import { RoutinePrompts } from '../src/components/RoutinePrompts';
import { Button, Loading, Text } from '../src/components/ui';
import { useTranslation } from 'react-i18next';
import { loadLanguage, setLanguage, useChosenLanguage } from '../src/i18n';
import { api, setRevokedHandler } from '../src/lib/api';
import { errorMessage } from '../src/lib/errors';
import { resolveGateRoute } from '../src/lib/gateLogic';
import { LockProvider, useLock } from '../src/lib/lock';
import { configureNotifications } from '../src/lib/notificationsSetup';
import { signOutDevice } from '../src/lib/signOut';
import { SessionProvider, useSession } from '../src/lib/session';
import { loadIntro, useIntroSeen } from '../src/lib/tutorial';
import { Profile } from '../src/lib/types';

configureNotifications();

const CACHE_KEY = 'mylifeos-query-cache';
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: CACHE_KEY, throttleTime: 2000 });

/** Tracks connectivity so queries pause offline and the app shows cached data instead of errors. */
function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => NetInfo.addEventListener((s) => {
    const on = s.isConnected !== false && s.isInternetReachable !== false;
    onlineManager.setOnline(on); setOnline(on);
  }), []);
  return online;
}

function Gate({ fontsReady }: { fontsReady: boolean }) {
  const { session, loading } = useSession();
  const qc = useQueryClient();
  const online = useOnline();
  const wasOffline = useRef(false);
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  // Cached data belongs to one person. Wipe it the moment they sign out so the next user never sees it.
  const hadSession = React.useRef(false);
  useEffect(() => {
    if (session) { hadSession.current = true; return; }
    if (!loading && hadSession.current) { hadSession.current = false; qc.clear(); void AsyncStorage.removeItem(CACHE_KEY); }
  }, [session, loading, qc]);
  const segments = useSegments();
  const router = useRouter();
  const { t } = useTranslation();
  const lock = useLock();
  const chosen = useChosenLanguage();
  const introSeen = useIntroSeen();
  const group = segments[0] as string | undefined;
  const profileQ = useQuery({
    queryKey: ['profile'],
    queryFn: () => api<Profile>('/profile'),
    enabled: !!session && !(lock.hasPin && lock.locked),
    retry: 1,
  });
  // Reconnects complete any paused writes, then refresh every screen from the server.
  useEffect(() => {
    if (!online) { wasOffline.current = true; return; }
    if (wasOffline.current) {
      wasOffline.current = false;
      void qc.resumePausedMutations().then(() => qc.invalidateQueries());
    }
  }, [online, qc]);
  useEffect(() => { void loadLanguage(); }, []);
  useEffect(() => { void loadIntro(); }, []);
  useEffect(() => {
    if (chosen === null && profileQ.data?.language) {
      void setLanguage(profileQ.data.language === 'fr' ? 'fr' : 'en');
    }
  }, [chosen, profileQ.data?.language]);
  // A device that was signed out from another phone is dropped back to the welcome screen.
  useEffect(() => { setRevokedHandler(() => { void signOutDevice(); }); return () => setRevokedHandler(null); }, []);

  const decision = resolveGateRoute({
    visualTutorial: false,
    loading,
    chosenLanguage: chosen,
    introSeen,
    hasSession: !!session,
    hasPin: lock.hasPin,
    locked: lock.locked,
    profileLoading: profileQ.isLoading,
    onboardingCompleted: profileQ.data ? profileQ.data.onboarding_completed : null,
    group,
  });

  useEffect(() => {
    if (fontsReady && !decision.waiting && decision.redirect) {
      router.replace(decision.redirect as any);
    }
  }, [fontsReady, decision.waiting, decision.redirect, router]);

  const showOverlay = !fontsReady || decision.waiting || Boolean(decision.redirect);
  const connectionBlocked = !!session && !profileQ.data && (!online || profileQ.isError);
  const promptActive = fontsReady && !decision.waiting && !decision.redirect && !!session && !(lock.hasPin && lock.locked) && !['evening-checkin', 'morning-plan', 'onboarding', 'create-pin', 'tutorial', 'language', '(auth)', 'unlock'].includes(group ?? '');
  return (
    <View className="flex-1 bg-bg" style={themeVars(scheme)}>
    {!online && <View className="bg-[#14213D] pb-1.5 pt-8"><Text size="xs" color="#E9D9A6" style={{ textAlign: 'center' }}>{t('common.offline')}</Text></View>}
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="new-task" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="new-event" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="new-habit" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="new-goal" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="morning-plan" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="evening-checkin" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
    </Stack>
    <EveningCheckinPrompt active={promptActive} />
    <RoutinePrompts active={promptActive} />
    {showOverlay || connectionBlocked ? (
      <View className="items-center justify-center bg-bg px-8" style={[StyleSheet.absoluteFill, { zIndex: 50 }]} pointerEvents="auto">
        {connectionBlocked ? <>
          <Text size="xl" weight="700" style={{ textAlign: 'center' }}>{!online ? t('common.errors.network') : errorMessage(profileQ.error, t)}</Text>
          {online ? <View style={{ marginTop: 20 }}><Button title={t('common.retry')} onPress={() => void profileQ.refetch()} /></View> : null}
        </> : <Loading />}
      </View>
    ) : null}
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, PlayfairDisplay_600SemiBold, PlayfairDisplay_700Bold });
  const [client] = useState(() => new QueryClient({ defaultOptions: {
    queries: { retry: 1, staleTime: 30_000, gcTime: 1000 * 60 * 60 * 24 * 7, refetchOnReconnect: 'always', refetchOnMount: 'always' },
    mutations: { networkMode: 'online' },
  } }));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, []);
  const fontsReady = fontsLoaded || !!fontError;
  return (
    <PersistQueryClientProvider client={client} persistOptions={{ persister, maxAge: 1000 * 60 * 60 * 24 * 7 }}>
      <SessionProvider>
        <LockProvider>
          <StatusBar style="auto" />
          <Gate fontsReady={fontsReady} />
        </LockProvider>
      </SessionProvider>
    </PersistQueryClientProvider>
  );
}
