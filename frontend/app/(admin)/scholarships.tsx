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
import { Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { Scholarship } from '../../types';

export default function AdminScholarshipsScreen() {
  const [scholarships, setScholarships] = useState<Scholarship[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<Scholarship[]>('/api/admin/scholarships');
      setScholarships(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load scholarships');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const toggleActive = async (sch: Scholarship) => {
    try {
      await apiRequest(`/api/admin/scholarships/${sch.id}`, {
        method: 'PUT',
        body: { is_active: !sch.is_active },
      });
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update scholarship status');
    }
  };

  return (
    <ScreenContainer title="Manage Scholarships" subtitle="Create, configure criteria & deadlines">
      <ErrorBanner message={error} />
      <Button
        title="+ Add New Scholarship"
        variant="secondary"
        onPress={() => router.push('/(admin)/scholarship-form')}
      />

      {loading ? (
        <LoadingState />
      ) : scholarships.length === 0 ? (
        <EmptyState title="No scholarships" message="Add a scholarship to get started." />
      ) : (
        scholarships.map((sch) => (
          <Card key={sch.id}>
            <View style={styles.topRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <StatusBadge status={sch.data_source} />
                  <StatusBadge status={sch.is_active ? 'approved' : 'rejected'} customLabel={sch.is_active ? 'Active' : 'Inactive'} />
                </View>
                <Text style={Typography.h3}>{sch.name}</Text>
                <Text style={Typography.caption}>
                  {sch.provider} · ₹{Number(sch.award_amount).toLocaleString('en-IN')} · Due {sch.deadline}
                </Text>
              </View>
            </View>
            <View style={styles.actions}>
              <Button
                title="Edit"
                variant="outline"
                style={{ flex: 1 }}
                onPress={() => router.push(`/(admin)/scholarship-form?id=${sch.id}`)}
              />
              <Button
                title={sch.is_active ? 'Deactivate' : 'Activate'}
                variant={sch.is_active ? 'danger' : 'secondary'}
                style={{ flex: 1 }}
                onPress={() => toggleActive(sch)}
              />
            </View>
          </Card>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
});
