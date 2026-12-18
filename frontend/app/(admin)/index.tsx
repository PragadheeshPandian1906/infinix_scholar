import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Button, Card, ErrorBanner, LoadingState, ScreenContainer } from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../services/api';

interface OverviewSummary {
  total_students: number;
  total_scholarships: number;
  active_scholarships: number;
  total_applications: number;
  pending_applications: number;
  approved_applications: number;
  rejected_applications: number;
}

export default function AdminDashboardScreen() {
  const { profile, signOut } = useAuth();
  const [summary, setSummary] = useState<OverviewSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ summary: OverviewSummary }>('/api/admin/overview');
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleLogout = async () => {
    await signOut();
    router.replace('/(auth)/admin-login');
  };

  return (
    <ScreenContainer
      title="Admin Dashboard"
      subtitle={`Signed in as ${profile?.full_name || profile?.email || 'Admin'}`}
      rightAction={
        <Pressable onPress={() => router.push('/(admin)/notifications')} style={styles.iconBtn}>
          <Ionicons name="notifications-outline" size={22} color={Colors.secondary} />
        </Pressable>
      }
    >
      <ErrorBanner message={error} />
      {loading || !summary ? (
        <LoadingState message="Loading platform metrics..." />
      ) : (
        <>
          <View style={styles.grid}>
            {[
              { label: 'Students', value: summary.total_students, color: Colors.primary },
              { label: 'Scholarships', value: summary.total_scholarships, color: Colors.secondary },
              { label: 'Total Apps', value: summary.total_applications, color: Colors.text },
              { label: 'Pending Review', value: summary.pending_applications, color: Colors.warning },
              { label: 'Approved', value: summary.approved_applications, color: Colors.success },
              { label: 'Rejected', value: summary.rejected_applications, color: Colors.danger },
            ].map((kpi) => (
              <Card key={kpi.label} style={styles.kpiCard}>
                <Text style={[styles.kpiVal, { color: kpi.color }]}>{kpi.value}</Text>
                <Text style={Typography.caption}>{kpi.label}</Text>
              </Card>
            ))}
          </View>

          <Card>
            <Text style={Typography.h3}>Quick Actions</Text>
            <Button
              title="Add New Scholarship"
              variant="secondary"
              onPress={() => router.push('/(admin)/scholarship-form')}
            />
            <Button
              title="Review Pending Applications"
              onPress={() => router.push('/(admin)/applications')}
            />
            <Button
              title="View Analytics & Trends"
              variant="outline"
              onPress={() => router.push('/(admin)/analytics')}
            />
            <Button title="Refresh Metrics" variant="outline" onPress={loadOverview} />
            <Button title="Sign Out" variant="danger" onPress={handleLogout} />
          </Card>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    padding: 8,
    borderRadius: Radius.pill,
    backgroundColor: Colors.secondaryLight,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  kpiVal: {
    fontSize: 26,
    fontWeight: '800',
  },
});
