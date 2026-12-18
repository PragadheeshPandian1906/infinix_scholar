import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  Card,
  ErrorBanner,
  LoadingState,
  ProgressBar,
  ScreenContainer,
  StatusBadge,
} from '../../components/ui';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { RecommendationItem } from '../../types';

export default function RecommendationsScreen() {
  const [items, setItems] = useState<RecommendationItem[]>([]);
  const [meta, setMeta] = useState<{ algorithm: string; source: string; model_note: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{
      algorithm: string;
      source: string;
      model_note: string;
      recommendations: RecommendationItem[];
    }>('/api/recommendations')
      .then((res) => {
        setItems(res.recommendations);
        setMeta({ algorithm: res.algorithm, source: res.source, model_note: res.model_note });
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load recommendations'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <ScreenContainer title="Recommended for You" subtitle="Eligibility-first, explainable matches" showBack>
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState message="Checking eligibility and ranking matches..." />
      ) : (
        <>
          {meta && (
            <Card>
              <Text style={Typography.caption}>
                Engine: {meta.algorithm} ({meta.source})
              </Text>
              <Text style={Typography.caption}>{meta.model_note}</Text>
            </Card>
          )}
          {items.map((item, idx) => (
            <Card key={item.scholarship_id}>
              <Pressable onPress={() => router.push(`/(student)/scholarship/${item.scholarship_id}`)}>
                <View style={styles.headerRow}>
                  <Text style={[Typography.h3, { flex: 1 }]}>
                    #{idx + 1} {item.scholarship_name}
                  </Text>
                  <StatusBadge status={item.eligibility_status} />
                </View>
                <View style={{ marginVertical: Spacing.sm }}>
                  <ProgressBar percent={item.match_score} label="Overall Match Score" />
                </View>
                <Text style={Typography.caption}>Deadline: {item.deadline}</Text>
                <Text style={[Typography.caption, { fontWeight: '700', marginTop: Spacing.xs }]}>
                  Reasons:
                </Text>
                {item.reasons.map((r, i) => (
                  <Text key={i} style={Typography.body}>• {r}</Text>
                ))}
                {item.missing_requirements.length > 0 && (
                  <>
                    <Text style={[Typography.caption, { fontWeight: '700', color: Colors.warning, marginTop: Spacing.xs }]}>
                      Missing Requirements:
                    </Text>
                    {item.missing_requirements.map((m, i) => (
                      <Text key={i} style={[Typography.caption, { color: Colors.warning }]}>• {m}</Text>
                    ))}
                  </>
                )}
              </Pressable>
            </Card>
          ))}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
});
