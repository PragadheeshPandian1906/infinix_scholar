import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Card,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
  StatusBadge,
} from '../../../components/ui';
import { Colors, Spacing, Typography } from '../../../constants/theme';
import { apiRequest } from '../../../services/api';
import { Scholarship } from '../../../types';

export default function ScholarshipDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [sch, setSch] = useState<Scholarship | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<Scholarship>(`/api/scholarships/${id}`);
      setSch(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load scholarship details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const toggleSave = async () => {
    if (!sch) return;
    await apiRequest(`/api/scholarships/${sch.id}/save`, {
      method: sch.is_saved ? 'DELETE' : 'POST',
    });
    setSch({ ...sch, is_saved: !sch.is_saved });
  };

  return (
    <ScreenContainer title="Scholarship Details" showBack>
      <ErrorBanner message={error} />
      {loading || !sch ? (
        <LoadingState message="Loading scholarship..." />
      ) : (
        <>
          <Card>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <StatusBadge status={sch.data_source} />
              {sch.eligibility && <StatusBadge status={sch.eligibility.status} />}
            </View>
            <Text style={Typography.h2}>{sch.name}</Text>
            <Text style={Typography.caption}>{sch.provider} · {sch.category}</Text>
            <Text style={styles.award}>
              Award: ₹{Number(sch.award_amount).toLocaleString('en-IN')} ({sch.award_currency})
            </Text>
            <Text style={Typography.body}>{sch.description}</Text>
            <Text style={Typography.caption}>
              Opening: {sch.opening_date || 'Open'} · Deadline: {sch.deadline}
            </Text>
          </Card>

          {sch.eligibility && (
            <Card>
              <Text style={Typography.h3}>Deterministic Eligibility Breakdown</Text>
              <Text style={Typography.caption}>{sch.eligibility.summary}</Text>
              {sch.eligibility.criteria.map((c, idx) => (
                <View key={idx} style={styles.criterionRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontWeight: '600', color: Colors.text }}>{c.criterion}</Text>
                    <Text style={Typography.caption}>
                      Required: {c.required} · Yours: {c.studentValue}
                    </Text>
                    <Text style={Typography.caption}>{c.explanation}</Text>
                  </View>
                  <StatusBadge status={c.status} />
                </View>
              ))}
            </Card>
          )}

          <Card>
            <Text style={Typography.h3}>Required Documents</Text>
            {(sch.required_documents || []).map((doc) => (
              <Text key={doc} style={Typography.body}>
                • {doc.replace(/_/g, ' ')}
              </Text>
            ))}
            {sch.application_steps && (
              <>
                <Text style={[Typography.h3, { marginTop: Spacing.sm }]}>Application Steps</Text>
                <Text style={Typography.body}>{sch.application_steps}</Text>
              </>
            )}
          </Card>

          <View style={{ gap: Spacing.sm }}>
            <Button
              title="Apply Now"
              onPress={() => router.push(`/(student)/apply/${sch.id}`)}
            />
            <Button
              title="Open Gap Analyzer for This Scholarship"
              variant="secondary"
              onPress={() => router.push(`/(student)/gap-analyzer?scholarshipId=${sch.id}`)}
            />
            <Button
              title="Draft SOP with AI Assistant"
              variant="outline"
              onPress={() => router.push(`/(student)/ai-assistant?scholarshipId=${sch.id}`)}
            />
            <Button
              title={sch.is_saved ? 'Remove Bookmark' : 'Save / Bookmark Scholarship'}
              variant="outline"
              onPress={toggleSave}
            />
            {sch.official_url && (
              <Button
                title="Open Reference URL"
                variant="outline"
                onPress={() => Linking.openURL(sch.official_url!)}
              />
            )}
          </View>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  award: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.secondary,
  },
  criterionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
