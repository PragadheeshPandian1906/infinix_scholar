import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Button, Card, LoadingState } from '../components/ui';
import { Colors, Spacing, Typography } from '../constants/theme';
import { useAuth } from '../hooks/useAuth';

export default function SplashScreen() {
  const { loading, session, profile, envConfigured, missingEnvKeys } = useAuth();

  useEffect(() => {
    if (loading || !envConfigured) return;
    const timer = setTimeout(() => {
      if (session && profile) {
        router.replace(profile.role === 'admin' ? '/(admin)' : '/(student)');
      } else {
        router.replace('/onboarding');
      }
    }, 650);
    return () => clearTimeout(timer);
  }, [envConfigured, loading, profile, session]);

  return (
    <View style={styles.container}>
      <View style={styles.logoCircle}>
        <Ionicons name="school" size={44} color={Colors.white} />
      </View>
      <Text style={styles.title}>ScholarAI</Text>
      <Text style={styles.subtitle}>
        AI-Powered Scholarship Discovery, Deterministic Eligibility & Document Verification
      </Text>

      {!envConfigured ? (
        <Card style={styles.envCard}>
          <Text style={Typography.h3}>Environment Setup Required</Text>
          <Text style={Typography.caption}>
            Add the following public keys in frontend/.env before signing in:
          </Text>
          <Text style={[Typography.body, { fontWeight: '600', color: Colors.primary }]}>
            {missingEnvKeys.join(', ')}
          </Text>
          <Button
            title="Continue to Onboarding Preview"
            variant="outline"
            onPress={() => router.replace('/onboarding')}
          />
        </Card>
      ) : (
        <LoadingState message="Checking session..." />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  logoCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: Colors.primary,
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    maxWidth: 340,
  },
  envCard: {
    marginTop: Spacing.lg,
    width: '100%',
    maxWidth: 420,
  },
});
