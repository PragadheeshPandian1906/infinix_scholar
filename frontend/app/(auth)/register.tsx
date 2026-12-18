import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, ErrorBanner, InputField, ScreenContainer } from '../../components/ui';
import { Colors, Typography } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleRegister = async () => {
    setError(null);
    setSuccessMsg(null);
    if (fullName.trim().length < 2) return setError('Full name is required.');
    if (!email.includes('@')) return setError('Enter a valid email address.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (password !== confirm) return setError('Passwords do not match.');

    setBusy(true);
    try {
      const msg = await signUp({ email, password, fullName, phone });
      setSuccessMsg(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer title="Student Registration" subtitle="Create your ScholarAI student account" showBack>
      <Card>
        <ErrorBanner message={error} />
        {successMsg && (
          <View style={{ backgroundColor: Colors.successLight, padding: 12, borderRadius: 8 }}>
            <Text style={{ color: Colors.success, fontWeight: '600' }}>{successMsg}</Text>
          </View>
        )}
        <InputField label="Full Name" value={fullName} onChangeText={setFullName} placeholder="Ananya Krishnan" />
        <InputField
          label="Email Address"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="student@college.edu"
        />
        <InputField
          label="Phone Number (Optional)"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="+91 9876543210"
        />
        <InputField label="Password" value={password} onChangeText={setPassword} secureTextEntry />
        <InputField label="Confirm Password" value={confirm} onChangeText={setConfirm} secureTextEntry />
        <Text style={Typography.caption}>
          Public registration creates a Student account. Admin accounts are provisioned securely by administrators.
        </Text>
        <Button title="Register Student Account" onPress={handleRegister} loading={busy} />
        <Button title="Already registered? Sign In" variant="outline" onPress={() => router.replace('/(auth)/login')} />
      </Card>
    </ScreenContainer>
  );
}
