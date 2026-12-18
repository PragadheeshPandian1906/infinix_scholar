import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  Button,
  Card,
  ErrorBanner,
  LoadingState,
  ProgressBar,
  ScreenContainer,
  StatusBadge,
} from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../services/api';
import { NotificationItem, RecommendationItem, ScholarshipApplication } from '../../types';

export default function StudentDashboardScreen() {
  const { profile } = useAuth();
  const [completion, setCompletion] = useState(0);
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [applications, setApplications] = useState<ScholarshipApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [profData, recData, notifData, appData] = await Promise.all([
        apiRequest<{ profile_completion: number }>('/api/profile'),
        apiRequest<{ recommendations: RecommendationItem[] }>('/api/recommendations'),
        apiRequest<NotificationItem[]>('/api/notifications'),
        apiRequest<ScholarshipApplication[]>('/api/applications'),
      ]);
      setCompletion(profData.profile_completion);
      setRecommendations(recData.recommendations.slice(0, 3));
      const unreadNotifications = notifData.filter((n) => !n.is_read);
      setUnreadCount(unreadNotifications.length);
      setNotifications(unreadNotifications.slice(0, 3));
      setApplications(appData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <ScreenContainer
      title={`Welcome, ${profile?.full_name || 'Student'}`}
      subtitle="Your personalized scholarship workspace"
      rightAction={
        <Pressable
          onPress={() => router.push('/(student)/notifications')}
          style={styles.bellBtn}
          accessibilityLabel="Notifications"
        >
          <Ionicons name="notifications-outline" size={22} color={Colors.primary} />
          {unreadCount > 0 && (
            <View style={styles.bellDot}>
              <Text style={styles.bellDotText}>{unreadCount}</Text>
            </View>
          )}
        </Pressable>
      }
    >
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState message="Loading your recommendations and alerts..." />
      ) : (
        <>
          <Card>
            <View style={styles.rowBetween}>
              <Text style={Typography.h3}>Profile Readiness</Text>
              <Pressable onPress={() => router.push('/(student)/edit-profile')}>
                <Text style={styles.link}>Edit Profile</Text>
              </Pressable>
            </View>
            <ProgressBar percent={completion} label="Profile completion" />
            {completion < 80 && (
              <Text style={Typography.caption}>
                Complete your academic, income, and state fields to unlock accurate deterministic eligibility results.
              </Text>
            )}
          </Card>

          <View style={styles.quickGrid}>
            {[
              { label: 'Eligibility', icon: 'checkmark-circle-outline' as const, route: '/(student)/eligibility' },
              { label: 'Gap Analyzer', icon: 'analytics-outline' as const, route: '/(student)/gap-analyzer' },
              { label: 'Documents', icon: 'folder-open-outline' as const, route: '/(student)/documents' },
              { label: 'AI Writer', icon: 'create-outline' as const, route: '/(student)/ai-assistant' },
            ].map((item) => (
              <Pressable
                key={item.label}
                style={styles.quickTile}
                onPress={() => router.push(item.route as never)}
              >
                <Ionicons name={item.icon} size={22} color={Colors.primary} />
                <Text style={styles.quickLabel}>{item.label}</Text>
              </Pressable>
            ))}
          </View>

          <Card>
            <View style={styles.rowBetween}>
              <Text style={Typography.h3}>Top Recommended Scholarships</Text>
              <Pressable onPress={() => router.push('/(student)/recommendations')}>
                <Text style={styles.link}>See All</Text>
              </Pressable>
            </View>
            {recommendations.length === 0 ? (
              <Text style={Typography.caption}>No active scholarships available yet.</Text>
            ) : (
              recommendations.map((rec) => (
                <Pressable
                  key={rec.scholarship_id}
                  style={styles.recItem}
                  onPress={() => router.push(`/(student)/scholarship/${rec.scholarship_id}`)}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={Typography.h3}>{rec.scholarship_name}</Text>
                    <Text style={Typography.caption}>
                      Match Score: {rec.match_score}% · Deadline: {rec.deadline}
                    </Text>
                    <StatusBadge status={rec.eligibility_status} />
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
                </Pressable>
              ))
            )}
          </Card>

          <Card>
            <View style={styles.rowBetween}>
              <Text style={Typography.h3}>Recent Applications ({applications.length})</Text>
              <Pressable onPress={() => router.push('/(student)/applications')}>
                <Text style={styles.link}>Track</Text>
              </Pressable>
            </View>
            {applications.length > 0 && (
              <View style={styles.statusChart}>
                {[
                  { status: 'draft', label: 'Draft', color: Colors.textMuted },
                  { status: 'submitted', label: 'Submitted', color: Colors.primary },
                  { status: 'under_review', label: 'In review', color: Colors.warning },
                  { status: 'documents_required', label: 'Documents needed', color: Colors.danger },
                  { status: 'resubmitted', label: 'Resubmitted', color: Colors.secondary },
                  { status: 'approved', label: 'Approved', color: Colors.success },
                  { status: 'rejected', label: 'Rejected', color: Colors.danger },
                ].map((item) => {
                  const count = applications.filter((app) => app.status === item.status).length;
                  if (count === 0) return null;
                  return (
                    <View key={item.status} style={styles.statusChartRow}>
                      <Text style={styles.statusChartLabel}>{item.label}</Text>
                      <View style={styles.statusChartTrack}>
                        <View
                          style={[
                            styles.statusChartFill,
                            {
                              width: `${(count / applications.length) * 100}%`,
                              backgroundColor: item.color,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.statusChartCount}>{count}</Text>
                    </View>
                  );
                })}
              </View>
            )}
            {applications.slice(0, 2).map((app) => (
              <View key={app.id} style={styles.recItem}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={Typography.body}>{app.scholarships?.name || 'Scholarship'}</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <StatusBadge status={app.status} />
                    <StatusBadge status={app.risk_level} />
                  </View>
                </View>
              </View>
            ))}
            {applications.length === 0 && (
              <Button
                title="Browse & Apply to Scholarships"
                variant="outline"
                onPress={() => router.push('/(student)/discover')}
              />
            )}
          </Card>

          {notifications.length > 0 && (
            <Card>
              <View style={styles.rowBetween}>
                <Text style={Typography.h3}>Alerts & Deadlines</Text>
                <Pressable onPress={() => router.push('/(student)/notifications')}>
                  <Text style={styles.link}>View All</Text>
                </Pressable>
              </View>
              {notifications.map((n) => (
                <View key={n.id} style={styles.alertRow}>
                  <Ionicons name="alert-circle-outline" size={18} color={Colors.warning} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: Colors.text }}>{n.title}</Text>
                    <Text style={Typography.caption}>{n.message}</Text>
                  </View>
                </View>
              ))}
            </Card>
          )}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  bellBtn: {
    padding: 8,
    borderRadius: Radius.pill,
    backgroundColor: Colors.primaryLight,
    position: 'relative',
  },
  bellDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellDotText: {
    color: Colors.white,
    fontSize: 10,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  link: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  quickTile: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  quickLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  recItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  alertRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  statusChart: { gap: Spacing.sm, paddingTop: Spacing.md },
  statusChartRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  statusChartLabel: { width: 112, fontSize: 12, color: Colors.textSecondary },
  statusChartTrack: {
    height: 8,
    flex: 1,
    overflow: 'hidden',
    borderRadius: 4,
    backgroundColor: Colors.border,
  },
  statusChartFill: { height: '100%', borderRadius: 4 },
  statusChartCount: { width: 20, textAlign: 'right', fontSize: 12, fontWeight: '700', color: Colors.text },
});
