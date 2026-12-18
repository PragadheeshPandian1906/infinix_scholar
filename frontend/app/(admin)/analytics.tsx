import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Card,
  ErrorBanner,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '../../components/ui';
import { Spacing, Typography } from '../../constants/theme';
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
              <View key={status} style={{ marginTop: Spacing.xs }}>
                <ProgressBar
                  percent={Math.round((count / totalApps) * 100)}
                  label={`${status.replace(/_/g, ' ').toUpperCase()} (${count})`}
                />
              </View>
            ))}
          </Card>

          <Card>
            <Text style={Typography.h3}>Most Popular Scholarships</Text>
            {data.analytics.most_popular_scholarships.length === 0 ? (
              <Text style={Typography.caption}>No applications submitted yet.</Text>
            ) : (
              data.analytics.most_popular_scholarships.map((s) => (
                <View key={s.scholarship_id} style={styles.rowBetween}>
                  <Text style={[Typography.body, { flex: 1 }]}>{s.scholarship_name}</Text>
                  <Text style={Typography.h3}>{s.count}</Text>
                </View>
              ))
            )}
          </Card>

          <Card>
            <Text style={Typography.h3}>Application Submission Trends</Text>
            {data.analytics.application_trends.length === 0 ? (
              <Text style={Typography.caption}>No trend data yet.</Text>
            ) : (
              data.analytics.application_trends.map((t) => (
                <View key={t.date} style={styles.rowBetween}>
                  <Text style={Typography.body}>{t.date}</Text>
                  <Text style={Typography.h3}>{t.count} app(s)</Text>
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
});
