import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
  StatusBadge,
} from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { GapAnalysis, Scholarship } from '../../types';

export default function GapAnalyzerScreen() {
  const { scholarshipId } = useLocalSearchParams<{ scholarshipId?: string }>();
  const [scholarships, setScholarships] = useState<Scholarship[]>([]);
  const [selectedId, setSelectedId] = useState<string>(scholarshipId || '');
  const [gap, setGap] = useState<GapAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<Scholarship[]>('/api/scholarships')
      .then((list) => {
        setScholarships(list);
        if (!selectedId && list.length > 0) {
          setSelectedId(list[0].id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load scholarships'))
      .finally(() => setLoading(false));
  }, [selectedId]);

  const loadGap = useCallback(async (id: string) => {
    if (!id) return;
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<GapAnalysis>(`/api/eligibility/${id}/gap-analysis`);
      setGap(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze gap');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) loadGap(selectedId);
  }, [selectedId, loadGap]);

  return (
    <ScreenContainer
      title="Scholarship Gap Analyzer"
      subtitle="See exact unmet criteria & actionable next steps"
      showBack
    >
      <ErrorBanner message={error} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {scholarships.map((s) => (
          <Pressable
            key={s.id}
            onPress={() => setSelectedId(s.id)}
            style={[styles.chip, selectedId === s.id && styles.chipActive]}
          >
            <Text style={[styles.chipText, selectedId === s.id && styles.chipTextActive]} numberOfLines={1}>
              {s.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? (
        <LoadingState message="Analyzing eligibility & document gaps..." />
      ) : !gap ? (
        <EmptyState title="Select a scholarship" message="Choose a scholarship above to run Gap Analyzer." />
      ) : (
        <>
          <Card>
            <View style={styles.rowBetween}>
              <Text style={[Typography.h3, { flex: 1 }]}>{gap.scholarshipName}</Text>
              <StatusBadge status={gap.eligibilityStatus} />
            </View>
          </Card>

          <Card>
            <Text style={Typography.h3}>Unmet or Missing Criteria</Text>
            {gap.unmetCriteria.length === 0 ? (
              <Text style={{ color: Colors.success, fontWeight: '600' }}>
                All eligibility criteria are currently satisfied!
              </Text>
            ) : (
              gap.unmetCriteria.map((c, idx) => (
                <View key={idx} style={styles.criterionRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontWeight: '600', color: Colors.text }}>{c.criterion}</Text>
                    <Text style={Typography.caption}>
                      Required: {c.required} · Yours: {c.studentValue}
                    </Text>
                    <Text style={Typography.body}>{c.explanation}</Text>
                  </View>
                  <StatusBadge status={c.status} />
                </View>
              ))
            )}
          </Card>

          <Card>
            <Text style={Typography.h3}>Supporting Document Readiness</Text>
            <Text style={Typography.caption}>Documents are optional for initial submission and can be provided later if requested.</Text>
            {gap.requiredDocuments.length === 0 ? (
              <Text style={Typography.caption}>No supporting documents are listed for this scholarship.</Text>
            ) : gap.missingDocuments.length === 0 ? (
              <Text style={{ color: Colors.success, fontWeight: '600' }}>
                All suggested supporting documents are uploaded.
              </Text>
            ) : (
              gap.missingDocuments.map((doc) => (
                <Text key={doc} style={{ color: Colors.warning }}>
                  • Not uploaded yet: {doc.replace(/_/g, ' ')}
                </Text>
              ))
            )}
            {gap.requiredDocuments.length > 0 && (
              <Text style={Typography.caption}>
                Uploaded: {gap.uploadedDocuments.length} / {gap.requiredDocuments.length} suggested documents
              </Text>
            )}
          </Card>

          <Card>
            <Text style={Typography.h3}>Recommended Next Steps</Text>
            {gap.nextSteps.map((step, i) => (
              <Text key={i} style={Typography.body}>
                {i + 1}. {step}
              </Text>
            ))}
            <View style={styles.actionRow}>
              <Button
                title="Update Profile"
                variant="outline"
                style={{ flex: 1 }}
                onPress={() => router.push('/(student)/edit-profile')}
              />
              <Button
                title="Upload Docs"
                style={{ flex: 1 }}
                onPress={() => router.push('/(student)/documents')}
              />
            </View>
          </Card>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  chips: { gap: Spacing.sm, paddingVertical: Spacing.xs },
  chip: {
    maxWidth: 220,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  chipTextActive: { color: Colors.white },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  criterionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  actionRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm },
});
