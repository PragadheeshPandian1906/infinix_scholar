import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
  StatusBadge,
} from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { ScholarshipApplication } from '../../types';

const STATUS_FILTERS = [
  'all',
  'submitted',
  'under_review',
  'documents_required',
  'resubmitted',
  'approved',
  'rejected',
  'draft',
];

export default function AdminApplicationsScreen() {
  const [apps, setApps] = useState<ScholarshipApplication[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadApps = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<ScholarshipApplication[]>(`/api/admin/applications?status=${statusFilter}`);
      setApps(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  return (
    <ScreenContainer title="Application Review" subtitle="Inspect documents, OCR flags & decide">
      <ErrorBanner message={error} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {STATUS_FILTERS.map((st) => (
          <Pressable
            key={st}
            onPress={() => setStatusFilter(st)}
            style={[styles.chip, statusFilter === st && styles.chipActive]}
          >
            <Text style={[styles.chipText, statusFilter === st && styles.chipTextActive]}>
              {st.replace(/_/g, ' ')}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? (
        <LoadingState />
      ) : apps.length === 0 ? (
        <EmptyState title="No applications in this queue" message="Change filter or check back later." />
      ) : (
        apps.map((app) => (
          <Card key={app.id}>
            <Pressable onPress={() => router.push(`/(admin)/application/${app.id}`)}>
              <View style={styles.rowBetween}>
                <Text style={[Typography.h3, { flex: 1 }]}>{app.scholarships?.name || 'Scholarship'}</Text>
                <StatusBadge status={app.status} />
              </View>
              <Text style={Typography.body}>
                Applicant: {app.profiles?.full_name || 'Student'} ({app.profiles?.email || ''})
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <StatusBadge status={app.risk_level} />
                <Text style={Typography.caption}>
                  Updated: {new Date(app.updated_at).toLocaleDateString()}
                </Text>
              </View>
            </Pressable>
          </Card>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  chips: { gap: Spacing.sm, paddingVertical: Spacing.xs },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  chipActive: { backgroundColor: Colors.secondary, borderColor: Colors.secondary },
  chipText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  chipTextActive: { color: Colors.white },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
});
