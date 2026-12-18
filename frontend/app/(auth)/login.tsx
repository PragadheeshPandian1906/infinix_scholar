import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, ErrorBanner, InputField, ScreenContainer } from '../../components/ui';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';

export default function LoginScreen() {
  const { signIn, envConfigured, missingEnvKeys } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleLogin = async () => {
    setError(null);
    if (!envConfigured) {
      setError(`Missing frontend env config: ${missingEnvKeys.join(', ')}`);
      return;
    }
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      await signIn(email, password, 'student');
      router.replace('/(student)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer title="Student Login" subtitle="Sign in to ScholarAI">
      <Card>
        <ErrorBanner message={error} />
        <InputField
          label="Email Address"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="student@college.edu"
        />
        <InputField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="••••••••"
        />
        <Button title="Sign In" onPress={handleLogin} loading={busy} />

        <View style={styles.linksRow}>
          <Pressable onPress={() => router.push('/(auth)/forgot-password')}>
            <Text style={styles.link}>Forgot Password?</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/(auth)/register')}>
            <Text style={styles.link}>Create Account</Text>
          </Pressable>
        </View>
      </Card>

      <Button
        title="Go to Admin Login"
        variant="outline"
        onPress={() => router.push('/(auth)/admin-login')}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
  },
  link: {
    ...Typography.caption,
    color: Colors.primary,
    fontWeight: '600',
  },
});
