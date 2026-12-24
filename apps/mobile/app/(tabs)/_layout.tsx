import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Modal, Platform, Pressable, StyleSheet, Text as NativeText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, tap } from '../../src/components/ui';
import { fonts, radius, shadowLift, spacing } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';


// Ordered to match Expo Router's seeded route order (index first, then alphabetical:
// index, analysis, areas, goals, money, planner, profile) so useNavigationBuilder does not
// dispatch ROUTE_NAMES_CHANGED while the root Gate is redirecting on startup.
const TAB_DEFS = [
  { name: 'index', title: 'tabs.today', icon: 'today' },
  { name: 'analysis', title: 'tabs.analysis', icon: 'stats-chart' },
  { name: 'money', title: 'tabs.money', icon: 'wallet' },
  { name: 'planner', title: 'tabs.plan', icon: 'calendar' },
  { name: 'profile', title: 'tabs.profile', icon: 'person' },
] as const;

type TabDef = (typeof TAB_DEFS)[number];

const ACTIONS: { label: string; hint: string; icon: keyof typeof Ionicons.glyphMap; href: string }[] = [
  { label: 'tabs.addTask', hint: 'tabs.addTaskHint', icon: 'checkbox-outline', href: '/new-task' },
  { label: 'tabs.addHabit', hint: 'tabs.addHabitHint', icon: 'repeat', href: '/new-habit' },
  { label: 'tabs.addGoal', hint: 'tabs.addGoalHint', icon: 'flag-outline', href: '/new-goal' },
  { label: 'tabs.morningPlan', hint: 'tabs.morningPlanHint', icon: 'sunny-outline', href: '/morning-plan' },
  { label: 'tabs.dailyCheckin', hint: 'tabs.dailyCheckinHint', icon: 'moon-outline', href: '/evening-checkin' },
  { label: 'tabs.writeReflection', hint: 'tabs.writeReflectionHint', icon: 'create-outline', href: '/journal' },
  { label: 'tabs.askCoach', hint: 'tabs.askCoachHint', icon: 'sparkles-outline', href: '/coach' },
];

export default function AppLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  React.useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const renderTabScreen = (d: TabDef) => (
    <Tabs.Screen key={d.name} name={d.name} options={{
      title: tr(d.title),
      tabBarLabel: ({ color }) => (
        <NativeText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72} allowFontScaling={false}
          style={{ color, fontFamily: fonts.semibold, fontSize: 9.5, letterSpacing: 0, textAlign: 'center', width: '100%' }}>
          {tr(d.title)}
        </NativeText>
      ),
      tabBarIcon: ({ color, focused }) => (
        <View className="items-center">
          <Ionicons name={(focused ? d.icon : `${d.icon}-outline`) as keyof typeof Ionicons.glyphMap} color={color as string} size={23} />
          <View className={`mt-[3px] h-[3px] w-4 rounded-sm ${focused ? 'bg-gold' : 'bg-transparent'}`} />
        </View>
      ),
    }} />
  );

  return (
    <View className="flex-1 bg-bg">
      <Tabs screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.textSecondary,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 9.5, letterSpacing: 0 },
        tabBarItemStyle: { minWidth: 0, paddingHorizontal: 0 },
        tabBarStyle: {
          position: 'absolute', left: 8, right: 8, bottom: Math.max(insets.bottom, 8), height: 66, borderRadius: 14,
          backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingTop: 7, paddingBottom: 7, display: keyboardVisible ? 'none' : 'flex', ...shadowLift,
        },
      }}>
        {renderTabScreen(TAB_DEFS[0])}
        {renderTabScreen(TAB_DEFS[1])}
        <Tabs.Screen name="areas" options={{ tabBarItemStyle: { display: 'none' } }} />
        <Tabs.Screen name="goals" options={{ tabBarItemStyle: { display: 'none' } }} />
        {TAB_DEFS.slice(2).map((d) => renderTabScreen(d))}
      </Tabs>

      <Pressable accessibilityRole="button" accessibilityLabel={tr('tabs.quickActions')} onPress={() => { tap(); setOpen(true); }}
        style={[styles.fab, shadowLift, { bottom: Math.max(insets.bottom, 10) + 4 + 68 + 14, display: keyboardVisible ? 'none' : 'flex' }]}>
        <View style={[styles.fabInner, { backgroundColor: t.primaryDark }]}>
          <Ionicons name="add" size={28} color="#F7F5ED" />
        </View>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel={tr('tabs.closeMenu')}>
          <Pressable style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + spacing.md }]} onPress={() => undefined}>
            <View style={[styles.grabber, { backgroundColor: t.border }]} />
            <Text size="lg" serif style={{ marginBottom: spacing.sm }}>{tr('tabs.quickActions')}</Text>
            {ACTIONS.map((a) => (
              <Pressable key={a.label} accessibilityRole="button" style={styles.action}
                onPress={() => { tap(); setOpen(false); router.push(a.href as never); }}>
                <View style={[styles.actionIcon, { backgroundColor: t.surfaceAlt }]}><Ionicons name={a.icon} size={22} color={t.primary} /></View>
                <View className="flex-1">
                  <Text weight="600">{tr(a.label)}</Text>
                  <Text size="xs" muted>{tr(a.hint)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={t.textSecondary} />
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: 20, width: 54, height: 54, borderRadius: 14, padding: 2, backgroundColor: '#B28A46' },
  fabInner: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(11,18,36,0.55)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, gap: 4 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: spacing.md },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10 },
  actionIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
