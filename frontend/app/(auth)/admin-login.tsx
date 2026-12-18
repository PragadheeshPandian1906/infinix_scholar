import React, { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, ErrorBanner, InputField, ScreenContainer } from '../../components/ui';
import { Typography } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';

export default function AdminLoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleAdminSignIn = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter administrator email and password.');
      return;
    }
    setBusy(true);
    try {
      await signIn(email, password, 'admin');
      router.replace('/(admin)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer title="Admin Portal" subtitle="Authorized scholarship reviewers only" showBack>
      <Card>
        <ErrorBanner message={error} />
        <Text style={Typography.caption}>
          Sign in with a provisioned administrator account. Role permissions are verified on the backend.
        </Text>
        <InputField
          label="Admin Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="admin@scholarai.org"
        />
        <InputField label="Password" value={password} onChangeText={setPassword} secureTextEntry />
        <Button title="Sign In as Admin" variant="secondary" onPress={handleAdminSignIn} loading={busy} />
      </Card>
    </ScreenContainer>
  );
}
