import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Card,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
} from '../../components/ui';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';

interface AnalyticsPayload {
  summary: {
    total_applications: number;
  };
  analytics: {
    status_distribution: Record<string, number>;
    applications_by_scholarship: Array<{ scholarship_id: string; scholarship_name: string; count: number }>;
    most_popular_scholarships: Array<{ scholarship_id: string; scholarship_name: string; count: number }>;
    application_trends: Array<{ date: string; count: number }>;
  };
}

export default function AdminAnalyticsScreen() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<AnalyticsPayload>('/api/admin/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const totalApps = Math.max(1, data?.summary.total_applications || 0);
  const maxTrend = Math.max(1, ...(data?.analytics.application_trends.map((item) => item.count) ?? []));
  const statusColors: Record<string, string> = {
    draft: Colors.textMuted,
    submitted: Colors.primary,
    under_review: Colors.warning,
    documents_required: Colors.danger,
    resubmitted: Colors.secondary,
    approved: Colors.success,
    rejected: Colors.danger,
  };

  return (
    <ScreenContainer title="Analytics & Trends" subtitle="Scholarship demand & status distribution">
      <ErrorBanner message={error} />
      {loading || !data ? (
        <LoadingState />
      ) : (
        <>
          <Card>
            <Text style={Typography.h3}>Application Status Distribution</Text>
            {Object.entries(data.analytics.status_distribution).map(([status, count]) => (
              <View key={status} style={styles.chartRow}>
                <View style={styles.rowBetween}>
                  <Text style={Typography.caption}>{status.replace(/_/g, ' ')}</Text>
                  <Text style={Typography.caption}>{count} · {Math.round((count / totalApps) * 100)}%</Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${Math.min(100, (count / totalApps) * 100)}%`,
                        backgroundColor: statusColors[status] || Colors.primary,
                      },
                    ]}
                  />
                </View>
              </View>
            ))}
          </Card>

          <Card>
            <Text style={Typography.h3}>Most Popular Scholarships</Text>
            {data.analytics.most_popular_scholarships.length === 0 ? (
              <Text style={Typography.caption}>No applications submitted yet.</Text>
            ) : (
              data.analytics.most_popular_scholarships.map((s) => (
                <View key={s.scholarship_id} style={styles.chartRow}>
                  <View style={styles.rowBetween}>
                    <Text style={[Typography.body, { flex: 1 }]}>{s.scholarship_name}</Text>
                    <Text style={Typography.h3}>{s.count}</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, (s.count / Math.max(1, data.analytics.most_popular_scholarships[0]?.count || 0)) * 100)}%`,
                          backgroundColor: Colors.secondary,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))
            )}
          </Card>

          <Card>
            <Text style={Typography.h3}>Application Submission Trends</Text>
            {data.analytics.application_trends.length === 0 ? (
              <Text style={Typography.caption}>No trend data yet.</Text>
            ) : (
              data.analytics.application_trends.slice(-14).map((t) => (
                <View key={t.date} style={styles.trendRow}>
                  <Text style={[Typography.caption, styles.trendDate]}>{t.date}</Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.max(3, (t.count / maxTrend) * 100)}%`,
                          backgroundColor: Colors.primary,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[Typography.caption, styles.trendCount]}>{t.count}</Text>
                </View>
              ))
            )}
          </Card>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  chartRow: { gap: 6, paddingTop: Spacing.sm },
  barTrack: {
    height: 8,
    flex: 1,
    overflow: 'hidden',
    borderRadius: 4,
    backgroundColor: Colors.border,
  },
  barFill: { height: '100%', borderRadius: 4 },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingTop: Spacing.xs },
  trendDate: { width: 82 },
  trendCount: { width: 24, textAlign: 'right' },
});
