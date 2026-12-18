import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Button, Card, ScreenContainer } from '../components/ui';
import { Colors, Spacing, Typography } from '../constants/theme';

const SLIDES = [
  {
    icon: 'checkmark-done-circle' as const,
    title: 'Deterministic Eligibility & Gap Analyzer',
    description:
      'Every scholarship criterion—CGPA, income, course, state, and academic year—is checked transparently with exact pass/fail or missing-field explanations.',
  },
  {
    icon: 'document-attach' as const,
    title: 'Smart Document Vault & OCR Checks',
    description:
      'Upload income certificates, marksheets, and ID proofs to private encrypted storage. Automated OCR extracts key fields to assist admin verification.',
  },
  {
    icon: 'sparkles' as const,
    title: 'Bilingual AI Assistant & Draft Helper',
    description:
      'Ask questions in English or Tamil grounded in verified scholarship records, and draft editable Statements of Purpose strictly from your true profile.',
  },
];

export default function OnboardingScreen() {
  const [step, setStep] = useState(0);
  const current = SLIDES[step];

  return (
    <ScreenContainer>
      <View style={styles.hero}>
        <Text style={styles.brand}>ScholarAI</Text>
        <Text style={Typography.caption}>Step {step + 1} of {SLIDES.length}</Text>
      </View>

      <Card style={styles.slideCard}>
        <View style={styles.iconBox}>
          <Ionicons name={current.icon} size={42} color={Colors.primary} />
        </View>
        <Text style={[Typography.h2, { textAlign: 'center' }]}>{current.title}</Text>
        <Text style={[Typography.body, { textAlign: 'center', color: Colors.textSecondary }]}>
          {current.description}
        </Text>

        <View style={styles.dots}>
          {SLIDES.map((_, idx) => (
            <View key={idx} style={[styles.dot, idx === step && styles.dotActive]} />
          ))}
        </View>
      </Card>

      <View style={styles.actions}>
        {step < SLIDES.length - 1 ? (
          <Button title="Next" onPress={() => setStep(step + 1)} />
        ) : (
          <Button title="Student Sign In" onPress={() => router.replace('/(auth)/login')} />
        )}
        <Button
          title="Create Student Account"
          variant="outline"
          onPress={() => router.replace('/(auth)/register')}
        />
        <Button
          title="Admin Portal Login"
          variant="secondary"
          onPress={() => router.replace('/(auth)/admin-login')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    marginTop: Spacing.lg,
    gap: 4,
  },
  brand: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.primary,
  },
  slideCard: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.md,
  },
  iconBox: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.border,
  },
  dotActive: {
    width: 24,
    backgroundColor: Colors.primary,
  },
  actions: {
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
});
