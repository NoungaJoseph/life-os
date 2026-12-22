import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button, Dropdown, ErrorText, Header, Loading, Screen, Text, success } from '../src/components/ui';
import { setLanguage as setAppLanguage } from '../src/i18n';
import { api } from '../src/lib/api';
import { errorMessage } from '../src/lib/errors';
import { Profile } from '../src/lib/types';
import { useTheme } from '../src/theme/useTheme';

const currencies = ['XAF', 'USD', 'EUR', 'NGN', 'GBP'] as const;
const languages = ['en', 'fr'] as const;

export default function PreferencesScreen() {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/profile') });
  const [selection, setSelection] = useState<{ currency: (typeof currencies)[number]; language: (typeof languages)[number] } | null>(null);
  const currency = selection?.currency ?? (currencies.includes(profile.data?.currency as (typeof currencies)[number]) ? profile.data?.currency as (typeof currencies)[number] : 'XAF');
  const language = selection?.language ?? (profile.data?.language === 'fr' ? 'fr' : 'en');

  const save = useMutation({
    mutationFn: () => api<Profile>('/profile', { method: 'PATCH', body: { currency, language } }),
    onSuccess: async (updated) => {
      qc.setQueryData(['profile'], updated);
      await setAppLanguage(language);
      success();
    },
  });

  if (profile.isLoading) return <Loading />;
  if (!profile.data) return <Screen><ErrorText message={errorMessage(profile.error, t)} /></Screen>;

  return <Screen bottomPad={40}>
    <Header title={t('preferences.title')} subtitle={t('preferences.subtitle')} back />
    <View className="gap-5 rounded-2xl border border-line bg-surface-alt p-4">
      <View className="gap-1"><Text size="lg" weight="700">{t('preferences.regional')}</Text><Text size="sm" muted>{t('preferences.regionalHint')}</Text></View>
      <Dropdown label={t('onboarding.currency')} value={currency} placeholder={t('preferences.chooseCurrency')} options={currencies.map((value) => ({ value, label: value === 'XAF' && i18n.language === 'fr' ? 'FCFA (XAF)' : value }))} onChange={(value) => setSelection({ currency: value, language })} />
      <Dropdown label={t('onboarding.language')} value={language} placeholder={t('preferences.chooseLanguage')} options={languages.map((value) => ({ value, label: t(value === 'en' ? 'language.english' : 'language.french') }))} onChange={(value) => setSelection({ currency, language: value })} />
      {save.error ? <ErrorText message={errorMessage(save.error, t)} /> : null}
    </View>
    <Button title={t('preferences.saveChanges')} loading={save.isPending} onPress={() => save.mutate()} />
    <View className="rounded-xl border border-line px-4 py-3" style={{ backgroundColor: theme.surface }}><Text size="xs" muted>{t('preferences.note')}</Text></View>
  </Screen>;
}
