import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, ErrorBanner, LoadingState, ScreenContainer, StatusBadge } from '../../components/ui';
import { Typography } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../services/api';
import { ScholarshipApplication } from '../../types';

export default function AdminNotificationsScreen() {
  const { signOut } = useAuth();
  const [pending, setPending] = useState<ScholarshipApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<ScholarshipApplication[]>('/api/admin/applications?status=submitted')
      .then(setPending)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load activity'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <ScreenContainer title="Admin Activity & Queue" showBack>
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState />
      ) : (
        <>
          <Card>
            <Text style={Typography.h3}>Pending Submitted Applications ({pending.length})</Text>
            {pending.length === 0 ? (
              <Text style={Typography.caption}>No newly submitted applications waiting.</Text>
            ) : (
              pending.map((app) => (
                <Card key={app.id}>
                  <Text style={Typography.h3}>{app.scholarships?.name}</Text>
                  <Text style={Typography.caption}>{app.profiles?.full_name}</Text>
                  <StatusBadge status={app.risk_level} />
                  <Button
                    title="Review Now"
                    variant="secondary"
                    onPress={() => router.push(`/(admin)/application/${app.id}`)}
                  />
                </Card>
              ))
            )}
          </Card>

          <Button
            title="Sign Out"
            variant="danger"
            onPress={async () => {
              await signOut();
              router.replace('/(auth)/admin-login');
            }}
          />
        </>
      )}
    </ScreenContainer>
  );
}
