import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, ErrorBanner, InputField, ScreenContainer } from '../../components/ui';
import { Colors, Typography } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';

export default function ForgotPasswordScreen() {
  const { sendPasswordReset, updatePassword, session } = useAuth();
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSendReset = async () => {
    setError(null);
    setInfo(null);
    if (!email.includes('@')) return setError('Enter your registered email address.');
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setInfo('Password reset link sent to your email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePassword = async () => {
    setError(null);
    setInfo(null);
    if (newPassword.length < 8) return setError('New password must be at least 8 characters.');
    setBusy(true);
    try {
      await updatePassword(newPassword);
      setInfo('Password updated successfully.');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer title="Password Recovery" subtitle="Reset or update your password" showBack>
      <Card>
        <ErrorBanner message={error} />
        {info && (
          <View style={{ backgroundColor: Colors.successLight, padding: 12, borderRadius: 8 }}>
            <Text style={{ color: Colors.success, fontWeight: '600' }}>{info}</Text>
          </View>
        )}
        <Text style={Typography.h3}>Send Reset Email</Text>
        <InputField
          label="Email Address"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Button title="Send Reset Link" onPress={handleSendReset} loading={busy} />
      </Card>

      {session && (
        <Card>
          <Text style={Typography.h3}>Update Current Password</Text>
          <InputField
            label="New Password (min 8 chars)"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
          />
          <Button title="Update Password" variant="secondary" onPress={handleUpdatePassword} loading={busy} />
        </Card>
      )}
    </ScreenContainer>
  );
}
