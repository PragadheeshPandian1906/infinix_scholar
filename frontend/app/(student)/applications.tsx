import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
  StatusBadge,
} from '../../components/ui';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { ScholarshipApplication } from '../../types';

export default function ApplicationsScreen() {
  const [apps, setApps] = useState<ScholarshipApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadApps = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<ScholarshipApplication[]>('/api/applications');
      setApps(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  return (
    <ScreenContainer title="My Applications" subtitle="Track status, risk level & admin feedback">
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState message="Loading applications..." />
      ) : apps.length === 0 ? (
        <EmptyState
          icon="briefcase-outline"
          title="No applications yet"
          message="Discover eligible scholarships and start your first draft."
          actionTitle="Browse Scholarships"
          onAction={() => router.push('/(student)/discover')}
        />
      ) : (
        apps.map((app) => (
          <Card key={app.id}>
            <View style={styles.topRow}>
              <Text style={[Typography.h3, { flex: 1 }]}>
                {app.scholarships?.name || 'Scholarship'}
              </Text>
              <StatusBadge status={app.status} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <StatusBadge status={app.risk_level} />
              <Text style={Typography.caption}>
                Deadline: {app.scholarships?.deadline || '-'}
              </Text>
            </View>

            {app.admin_comments && (
              <View style={styles.commentBox}>
                <Text style={[Typography.caption, { fontWeight: '700', color: Colors.primary }]}>
                  Admin Feedback:
                </Text>
                <Text style={Typography.body}>{app.admin_comments}</Text>
              </View>
            )}

            <Button
              title="View Application Progress"
              variant="outline"
              onPress={() => router.push(`/(student)/application/${app.id}`)}
            />

            {app.application_status_history && app.application_status_history.length > 0 && (
              <View style={styles.historyBox}>
                <Text style={[Typography.caption, { fontWeight: '700' }]}>Status History:</Text>
                {app.application_status_history.map((h) => (
                  <Text key={h.id} style={Typography.caption}>
                    • {h.new_status.replace(/_/g, ' ')} — {new Date(h.created_at).toLocaleDateString()}
                    {h.comment ? ` (${h.comment})` : ''}
                  </Text>
                ))}
              </View>
            )}

            {['draft', 'documents_required'].includes(app.status) && (
              <Button
                title={app.status === 'documents_required' ? 'Update Documents & Resubmit' : 'Continue Draft'}
                onPress={() => router.push(`/(student)/apply/${app.scholarship_id}`)}
              />
            )}
          </Card>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  commentBox: {
    backgroundColor: Colors.primaryLight,
    padding: Spacing.sm,
    borderRadius: 8,
  },
  historyBox: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.xs,
    gap: 2,
  },
});
