import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
  StatusBadge,
} from '../../components/ui';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { EligibilityEvaluation } from '../../types';

export default function EligibilityScreen() {
  const [results, setResults] = useState<EligibilityEvaluation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<EligibilityEvaluation[]>('/api/eligibility')
      .then(setResults)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to evaluate eligibility'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <ScreenContainer title="Eligibility Results" subtitle="Rule-based transparent evaluation" showBack>
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState message="Evaluating your profile against active scholarships..." />
      ) : results.length === 0 ? (
        <EmptyState title="No active scholarships" message="Check back later for active scholarships." />
      ) : (
        results.map((item) => (
          <Card key={item.scholarshipId}>
            <View style={styles.topRow}>
              <Text style={[Typography.h3, { flex: 1 }]}>{item.scholarshipName}</Text>
              <StatusBadge status={item.status} />
            </View>
            <Text style={Typography.caption}>{item.summary}</Text>

            {item.criteria.map((c, idx) => (
              <View key={idx} style={styles.criterionRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: Colors.text }}>
                    {c.criterion}
                  </Text>
                  <Text style={Typography.caption}>
                    Req: {c.required} | Yours: {c.studentValue}
                  </Text>
                </View>
                <StatusBadge status={c.status} />
              </View>
            ))}

            <View style={styles.linksRow}>
              <Pressable onPress={() => router.push(`/(student)/scholarship/${item.scholarshipId}`)}>
                <Text style={styles.link}>View Scholarship</Text>
              </Pressable>
              {item.status !== 'eligible' && (
                <Pressable
                  onPress={() =>
                    router.push(`/(student)/gap-analyzer?scholarshipId=${item.scholarshipId}`)
                  }
                >
                  <Text style={styles.link}>Run Gap Analyzer</Text>
                </Pressable>
              )}
            </View>
          </Card>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  criterionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: Spacing.xs,
  },
  link: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
});
