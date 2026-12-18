import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
} from '../../components/ui';
import { Colors, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { NotificationItem } from '../../types';

export default function NotificationsScreen() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<NotificationItem[]>('/api/notifications');
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markRead = async (id: string): Promise<boolean> => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update notification');
      return false;
    }
  };

  const openNotification = async (item: NotificationItem) => {
    if (!item.is_read && !(await markRead(item.id))) return;

    if (item.related_application_id) {
      router.push(`/(student)/application/${item.related_application_id}`);
    } else if (item.related_scholarship_id) {
      router.push(`/(student)/scholarship/${item.related_scholarship_id}`);
    }
  };

  return (
    <ScreenContainer title="Notifications & Alerts" subtitle="Deadlines, missing docs & status updates" showBack>
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          icon="notifications-off-outline"
          title="No alerts yet"
          message="Deadline reminders, matching scholarships, and review updates will appear here."
        />
      ) : (
        items.map((n) => (
          <Card key={n.id} style={!n.is_read ? { borderColor: Colors.primary, borderWidth: 1.5 } : undefined}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={Typography.h3}>{n.title}</Text>
              {!n.is_read && <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.primary }}>NEW</Text>}
            </View>
            <Text style={Typography.body}>{n.message}</Text>
            <Text style={Typography.caption}>{new Date(n.created_at).toLocaleString()}</Text>
            {(n.related_application_id || n.related_scholarship_id) && (
              <Button title="Open Related Item" variant="outline" onPress={() => openNotification(n)} />
            )}
            {!n.is_read && (
              <Button title="Mark as Read" variant="outline" onPress={() => markRead(n.id)} />
            )}
          </Card>
        ))
      )}
    </ScreenContainer>
  );
}
