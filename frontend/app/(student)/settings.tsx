import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, ErrorBanner, ScreenContainer } from '../../components/ui';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../services/api';
import { SupportedLanguage } from '../../types';

export default function SettingsScreen() {
  const { profile, signOut, refreshProfile } = useAuth();
  const [lang, setLang] = useState<SupportedLanguage>(profile?.preferred_language || 'en');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const saveLanguage = async (next: SupportedLanguage) => {
    setLang(next);
    setError(null);
    setSaved(false);
    try {
      await apiRequest('/api/profile', {
        method: 'PUT',
        body: { preferred_language: next },
      });
      await refreshProfile();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update language preference');
    }
  };

  const handleLogout = async () => {
    await signOut();
    router.replace('/(auth)/login');
  };

  return (
    <ScreenContainer title="Settings" showBack>
      <ErrorBanner message={error} />
      {saved && (
        <View style={{ backgroundColor: Colors.successLight, padding: 12, borderRadius: 8 }}>
          <Text style={{ color: Colors.success, fontWeight: '600' }}>Language preference updated.</Text>
        </View>
      )}
      <Card>
        <Text style={Typography.h3}>Account</Text>
        <Text style={Typography.body}>Name: {profile?.full_name}</Text>
        <Text style={Typography.body}>Email: {profile?.email}</Text>
        <Text style={Typography.caption}>Role: {profile?.role}</Text>
      </Card>

      <Card>
        <Text style={Typography.h3}>Preferred AI Assistant Language</Text>
        <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
          <Button
            title="English"
            variant={lang === 'en' ? 'primary' : 'outline'}
            style={{ flex: 1 }}
            onPress={() => saveLanguage('en')}
          />
          <Button
            title="தமிழ் (Tamil)"
            variant={lang === 'ta' ? 'primary' : 'outline'}
            style={{ flex: 1 }}
            onPress={() => saveLanguage('ta')}
          />
        </View>
      </Card>

      <Button
        title="Change / Reset Password"
        variant="outline"
        onPress={() => router.push('/(auth)/forgot-password')}
      />
      <Button title="Sign Out" variant="danger" onPress={handleLogout} />
    </ScreenContainer>
  );
}
