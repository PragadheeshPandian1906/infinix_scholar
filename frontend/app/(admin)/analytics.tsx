import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, ErrorBanner, LoadingState, ScreenContainer } from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';

interface AnalyticsSummary {
  total_students: number;
  completed_profiles: number;
  incomplete_profiles: number;
  students_who_applied: number;
  total_scholarships: number;
  active_scholarships: number;
  expired_scholarships: number;
  scholarships_receiving_applications: number;
  total_applications: number;
  submitted_applications: number;
  under_review_applications: number;
  approved_applications: number;
  rejected_applications: number;
  pending_applications: number;
  documents_required_applications: number;
  draft_applications: number;
  resubmitted_applications: number;
  approval_rate: number;
}

interface AnalyticsPayload {
  summary: AnalyticsSummary;
  analytics: {
    status_distribution: Record<string, number>;
    applications_by_scholarship: Array<{ scholarship_id: string; scholarship_name: string; count: number }>;
    most_popular_scholarships: Array<{ scholarship_id: string; scholarship_name: string; count: number }>;
    scholarship_performance: Array<{
      scholarship_id: string;
      scholarship_name: string;
      count: number;
      approved: number;
      rejected: number;
      pending: number;
    }>;
    application_trends: Array<{ date: string; count: number }>;
  };
}

type RangeKey = '7d' | '30d' | '90d' | 'year' | 'all' | 'custom';
type TrendMode = 'daily' | 'weekly' | 'monthly';
type SortKey = 'count_desc' | 'count_asc' | 'name';

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  draft: { label: 'Draft', color: Colors.textMuted },
  submitted: { label: 'Submitted', color: Colors.primary },
  under_review: { label: 'Under Review', color: Colors.warning },
  documents_required: { label: 'Documents Required', color: Colors.accent },
  resubmitted: { label: 'Resubmitted', color: Colors.secondary },
  approved: { label: 'Approved', color: Colors.success },
  rejected: { label: 'Rejected', color: Colors.danger },
};

const RANGE_OPTIONS: Array<{ key: RangeKey; label: string }> = [
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
  { key: 'year', label: 'This year' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom' },
];

export default function AdminAnalyticsScreen() {
  const { width } = useWindowDimensions();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<RangeKey>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [trendMode, setTrendMode] = useState<TrendMode>('daily');
  const [sortKey, setSortKey] = useState<SortKey>('count_desc');
  const [showAllScholarships, setShowAllScholarships] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams({ range });
      if (range === 'custom') {
        if (customStart) params.set('start', customStart);
        if (customEnd) params.set('end', customEnd);
      }
      const res = await apiRequest<AnalyticsPayload>(`/api/admin/overview?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [range, customStart, customEnd]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const statusEntries = useMemo(
    () => Object.entries(data?.analytics.status_distribution ?? {}).filter(([status]) => STATUS_CONFIG[status]),
    [data],
  );

  const totalApplications = data?.summary.total_applications ?? 0;
  const peakTrend = useMemo(
    () => [...(data?.analytics.application_trends ?? [])].sort((a, b) => b.count - a.count)[0],
    [data],
  );

  const trendData = useMemo(() => {
    const source = data?.analytics.application_trends ?? [];
    if (trendMode === 'daily') return source;

    const grouped: Record<string, number> = {};
    source.forEach((item) => {
      const date = new Date(`${item.date}T00:00:00`);
      if (trendMode === 'weekly') {
        const day = date.getDay();
        date.setDate(date.getDate() - ((day + 6) % 7));
        const key = date.toISOString().slice(0, 10);
        grouped[key] = (grouped[key] || 0) + item.count;
      } else {
        const key = item.date.slice(0, 7);
        grouped[key] = (grouped[key] || 0) + item.count;
      }
    });
    return Object.entries(grouped)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [data, trendMode]);

  const sortedScholarships = useMemo(() => {
    const list = [...(data?.analytics.applications_by_scholarship ?? [])];
    if (sortKey === 'count_asc') return list.sort((a, b) => a.count - b.count);
    if (sortKey === 'name') return list.sort((a, b) => a.scholarship_name.localeCompare(b.scholarship_name));
    return list.sort((a, b) => b.count - a.count);
  }, [data, sortKey]);

  const visibleScholarships = showAllScholarships ? sortedScholarships : sortedScholarships.slice(0, 10);
  const isWide = width >= 900;
  const kpiColumns = width >= 1100 ? 4 : width >= 620 ? 3 : 2;

  const kpis: Array<{ title: string; value: number | string; label: string; icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }> = data
    ? [
        { title: 'Total Applications', value: data.summary.total_applications, label: 'Selected period', icon: 'documents-outline', color: Colors.primary, bg: Colors.primaryLight },
        { title: 'Submitted', value: data.summary.submitted_applications, label: 'Awaiting review', icon: 'paper-plane-outline', color: Colors.primaryMuted, bg: Colors.primaryLight },
        { title: 'Under Review', value: data.summary.under_review_applications, label: 'Currently reviewing', icon: 'eye-outline', color: Colors.warning, bg: Colors.warningLight },
        { title: 'Approved', value: data.summary.approved_applications, label: 'Approved applications', icon: 'checkmark-circle-outline', color: Colors.success, bg: Colors.successLight },
        { title: 'Rejected', value: data.summary.rejected_applications, label: 'Rejected applications', icon: 'close-circle-outline', color: Colors.danger, bg: Colors.dangerLight },
        { title: 'Pending', value: data.summary.pending_applications, label: 'Requires action', icon: 'time-outline', color: Colors.warning, bg: Colors.warningLight },
        { title: 'Documents Required', value: data.summary.documents_required_applications, label: 'Additional documents', icon: 'document-attach-outline', color: Colors.accent, bg: Colors.accentLight },
        { title: 'Approval Rate', value: `${data.summary.approval_rate}%`, label: 'Approved / decided', icon: 'analytics-outline', color: Colors.secondary, bg: Colors.secondaryLight },
        { title: 'Registered Students', value: data.summary.total_students, label: 'Student accounts', icon: 'people-outline', color: Colors.primary, bg: Colors.primaryLight },
        { title: 'Completed Profiles', value: data.summary.completed_profiles, label: 'Fully completed', icon: 'person-circle-outline', color: Colors.success, bg: Colors.successLight },
        { title: 'Incomplete Profiles', value: data.summary.incomplete_profiles, label: 'Needs completion', icon: 'person-outline', color: Colors.warning, bg: Colors.warningLight },
        { title: 'Students Who Applied', value: data.summary.students_who_applied, label: 'Unique applicants', icon: 'school-outline', color: Colors.secondary, bg: Colors.secondaryLight },
        { title: 'Total Scholarships', value: data.summary.total_scholarships, label: 'All scholarships', icon: 'library-outline', color: Colors.primary, bg: Colors.primaryLight },
        { title: 'Active Scholarships', value: data.summary.active_scholarships, label: 'Accepting applications', icon: 'flash-outline', color: Colors.success, bg: Colors.successLight },
        { title: 'Expired Scholarships', value: data.summary.expired_scholarships, label: 'Closed or inactive', icon: 'archive-outline', color: Colors.danger, bg: Colors.dangerLight },
        { title: 'Receiving Applications', value: data.summary.scholarships_receiving_applications, label: 'Scholarships in demand', icon: 'trending-up-outline', color: Colors.secondary, bg: Colors.secondaryLight },
      ]
    : [];

  const donutGradient = statusEntries.length
    ? (() => {
        let cursor = 0;
        const segments = statusEntries.map(([status, count]) => {
          const start = cursor;
          cursor += totalApplications ? (count / totalApplications) * 100 : 0;
          return `${STATUS_CONFIG[status].color} ${start}% ${cursor}%`;
        });
        return `conic-gradient(${segments.join(', ')})`;
      })()
    : `conic-gradient(${Colors.border} 0% 100%)`;

  return (
    <ScreenContainer
      title="Admin Analytics & Insights"
      subtitle="Monitor scholarship applications, student engagement, demand and application performance."
      rightAction={
        <Pressable onPress={loadAnalytics} style={styles.refreshBtn} accessibilityLabel="Refresh analytics">
          <Ionicons name="refresh" size={20} color={Colors.primary} />
        </Pressable>
      }
    >
      <ErrorBanner message={error} />

      <Card>
        <View style={styles.rangeHeader}>
          <View>
            <Text style={Typography.h3}>Date range</Text>
            <Text style={Typography.caption}>Analytics shown for: {RANGE_OPTIONS.find((item) => item.key === range)?.label}</Text>
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rangeRow}>
          {RANGE_OPTIONS.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => setRange(item.key)}
              style={[styles.rangeChip, range === item.key && styles.rangeChipActive]}
            >
              <Text style={[styles.rangeChipText, range === item.key && styles.rangeChipTextActive]}>{item.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {range === 'custom' && (
          <View style={styles.customRange}>
            <TextInput
              value={customStart}
              onChangeText={setCustomStart}
              placeholder="Start YYYY-MM-DD"
              placeholderTextColor={Colors.textMuted}
              style={styles.dateInput}
              onSubmitEditing={loadAnalytics}
            />
            <TextInput
              value={customEnd}
              onChangeText={setCustomEnd}
              placeholder="End YYYY-MM-DD"
              placeholderTextColor={Colors.textMuted}
              style={styles.dateInput}
              onSubmitEditing={loadAnalytics}
            />
          </View>
        )}
      </Card>

      {loading || !data ? (
        <LoadingState message="Loading analytics..." />
      ) : (
        <>
          <View style={[styles.kpiGrid, { gap: Spacing.sm }]}>
            {kpis.map((kpi) => (
              <Card key={kpi.title} style={[styles.kpiCard, { width: `${100 / kpiColumns}%` }] as any}>
                <View style={[styles.kpiIcon, { backgroundColor: kpi.bg }]}>
                  <Ionicons name={kpi.icon} size={20} color={kpi.color} />
                </View>
                <Text style={[styles.kpiValue, { color: kpi.color }]}>{kpi.value}</Text>
                <Text style={styles.kpiTitle}>{kpi.title}</Text>
                <Text style={Typography.caption}>{kpi.label}</Text>
              </Card>
            ))}
          </View>

          <View style={isWide ? styles.twoColumn : undefined}>
            <Card style={isWide ? styles.columnCard : undefined}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={Typography.h3}>Application Status</Text>
                  <Text style={Typography.caption}>{totalApplications} total applications</Text>
                </View>
              </View>
              {totalApplications === 0 ? (
                <View style={styles.emptyChart}>
                  <Ionicons name="pie-chart-outline" size={42} color={Colors.textMuted} />
                  <Text style={Typography.caption}>No applications in this period</Text>
                </View>
              ) : (
                <View style={styles.donutLayout}>
                  <View
                    style={[
                      styles.donut,
                      Platform.OS === 'web'
                        ? ({ backgroundImage: donutGradient } as any)
                        : ({ backgroundColor: STATUS_CONFIG.approved?.color } as any),
                    ]}
                  >
                    <View style={styles.donutCenter}>
                      <Text style={styles.donutValue}>{totalApplications}</Text>
                      <Text style={Typography.caption}>Total</Text>
                    </View>
                  </View>
                  <View style={styles.legend}>
                    {statusEntries.map(([status, count]) => (
                      <View key={status} style={styles.legendRow}>
                        <View style={[styles.legendDot, { backgroundColor: STATUS_CONFIG[status].color }]} />
                        <Text style={[Typography.caption, { flex: 1 }]}>{STATUS_CONFIG[status].label}</Text>
                        <Text style={styles.legendValue}>
                          {count} · {Math.round((count / totalApplications) * 100)}%
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </Card>

            <Card style={isWide ? styles.columnCard : undefined}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={Typography.h3}>Submission Trends</Text>
                  <Text style={Typography.caption}>
                    {peakTrend ? `Peak: ${peakTrend.date} · ${peakTrend.count} applications` : 'No trend data'}
                  </Text>
                </View>
                <View style={styles.segmented}>
                  {(['daily', 'weekly', 'monthly'] as TrendMode[]).map((mode) => (
                    <Pressable key={mode} onPress={() => setTrendMode(mode)} style={[styles.segment, trendMode === mode && styles.segmentActive]}>
                      <Text style={[styles.segmentText, trendMode === mode && styles.segmentTextActive]}>{mode.slice(0, 1).toUpperCase() + mode.slice(1, 2)}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {trendData.length === 0 ? (
                <View style={styles.emptyChart}>
                  <Ionicons name="trending-up-outline" size={42} color={Colors.textMuted} />
                  <Text style={Typography.caption}>No submission data in this period</Text>
                </View>
              ) : (
                <LineChart data={trendData} />
              )}
            </Card>
          </View>

          <Card>
            <View style={styles.cardHeader}>
              <View>
                <Text style={Typography.h3}>Most Popular Scholarships</Text>
                <Text style={Typography.caption}>Top scholarships by application volume</Text>
              </View>
            </View>
            {(data.analytics.most_popular_scholarships ?? []).length === 0 ? (
              <View style={styles.emptyChart}>
                <Ionicons name="school-outline" size={42} color={Colors.textMuted} />
                <Text style={Typography.caption}>No scholarship applications yet</Text>
              </View>
            ) : (
              data.analytics.most_popular_scholarships.map((scholarship) => {
                const max = data.analytics.most_popular_scholarships[0]?.count || 1;
                const percentage = totalApplications ? Math.round((scholarship.count / totalApplications) * 100) : 0;
                return (
                  <View key={scholarship.scholarship_id} style={styles.popularRow}>
                    <View style={styles.popularInfo}>
                      <Text style={[Typography.body, { flex: 1 }]} numberOfLines={1}>{scholarship.scholarship_name}</Text>
                      <Text style={Typography.caption}>{scholarship.count} · {percentage}%</Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${Math.max(2, (scholarship.count / max) * 100)}%`, backgroundColor: Colors.secondary }]} />
                    </View>
                  </View>
                );
              })
            )}
          </Card>

          <Card>
            <View style={styles.cardHeader}>
              <View>
                <Text style={Typography.h3}>Applications by Scholarship</Text>
                <Text style={Typography.caption}>{sortedScholarships.length} scholarships with applications</Text>
              </View>
              <View style={styles.sortRow}>
                {([
                  ['count_desc', 'Most'],
                  ['count_asc', 'Least'],
                  ['name', 'Name'],
                ] as Array<[SortKey, string]>).map(([key, label]) => (
                  <Pressable key={key} onPress={() => setSortKey(key)} style={[styles.sortChip, sortKey === key && styles.sortChipActive]}>
                    <Text style={[styles.sortText, sortKey === key && styles.sortTextActive]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {visibleScholarships.map((scholarship) => (
              <View key={scholarship.scholarship_id} style={styles.distributionRow}>
                <Text style={[Typography.body, { flex: 1 }]} numberOfLines={1}>{scholarship.scholarship_name}</Text>
                <View style={[styles.barTrack, { maxWidth: 220 }]}>
                  <View style={[styles.barFill, { width: `${totalApplications ? Math.max(2, (scholarship.count / totalApplications) * 100) : 0}%`, backgroundColor: Colors.primary }]} />
                </View>
                <Text style={styles.tableCount}>{scholarship.count}</Text>
              </View>
            ))}
            {sortedScholarships.length > 10 && (
              <Pressable onPress={() => setShowAllScholarships((value) => !value)} style={styles.showMore}>
                <Text style={{ color: Colors.primary, fontWeight: '700' }}>
                  {showAllScholarships ? 'Show top 10' : `Show all ${sortedScholarships.length}`}
                </Text>
              </Pressable>
            )}
          </Card>

          <Card>
            <View style={styles.cardHeader}>
              <View>
                <Text style={Typography.h3}>Scholarship Performance</Text>
                <Text style={Typography.caption}>Application outcomes by scholarship</Text>
              </View>
            </View>
            <View style={styles.tableHeader}>
              <Text style={[styles.tableName, styles.tableHeading]}>Scholarship</Text>
              <Text style={[styles.tableMetric, styles.tableHeading]}>Apps</Text>
              <Text style={[styles.tableMetric, styles.tableHeading]}>Approved</Text>
              <Text style={[styles.tableMetric, styles.tableHeading]}>Rejected</Text>
              <Text style={[styles.tableMetric, styles.tableHeading]}>Pending</Text>
            </View>
            {(data.analytics.scholarship_performance ?? []).length === 0 ? (
              <Text style={[Typography.caption, { paddingVertical: Spacing.md }]}>No application records</Text>
            ) : (
              data.analytics.scholarship_performance
                .sort((a, b) => b.count - a.count)
                .slice(0, showAllScholarships ? undefined : 10)
                .map((row) => (
                  <View key={row.scholarship_id} style={styles.tableRow}>
                    <Text style={[styles.tableName, Typography.caption]} numberOfLines={2}>{row.scholarship_name}</Text>
                    <Text style={[styles.tableMetric, styles.tableValue]}>{row.count}</Text>
                    <Text style={[styles.tableMetric, styles.tableValue, { color: Colors.success }]}>{row.approved}</Text>
                    <Text style={[styles.tableMetric, styles.tableValue, { color: Colors.danger }]}>{row.rejected}</Text>
                    <Text style={[styles.tableMetric, styles.tableValue, { color: Colors.warning }]}>{row.pending}</Text>
                  </View>
                ))
            )}
          </Card>
        </>
      )}
    </ScreenContainer>
  );
}

function LineChart({ data }: { data: Array<{ date: string; count: number }> }) {
  const max = Math.max(1, ...data.map((item) => item.count));
  const total = data.reduce((sum, item) => sum + item.count, 0);
  return (
    <View style={styles.lineChart}>
      <View style={styles.lineGrid}>
        {[0, 1, 2, 3].map((line) => <View key={line} style={[styles.gridLine, { top: `${line * 25}%` }]} />)}
      </View>
      <View style={styles.lineBars}>
        {data.slice(-18).map((item) => (
          <View key={item.date} style={styles.lineBarColumn}>
            <View style={[styles.lineBar, { height: `${Math.max(8, (item.count / max) * 100)}%` }]}>
              <View style={styles.lineDot} />
            </View>
            <Text style={styles.lineLabel} numberOfLines={1}>{item.date.slice(5)}</Text>
          </View>
        ))}
      </View>
      <Text style={Typography.caption}>{total} applications across {data.length} periods</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryLight,
  },
  rangeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rangeRow: { gap: Spacing.xs, paddingTop: Spacing.xs },
  rangeChip: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceAlt,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rangeChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  rangeChipText: { color: Colors.textSecondary, fontSize: 12, fontWeight: '600' },
  rangeChipTextActive: { color: Colors.white },
  customRange: { flexDirection: 'row', gap: Spacing.sm },
  dateInput: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    color: Colors.text,
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  kpiCard: {
    minWidth: 150,
    flexGrow: 1,
    padding: Spacing.md,
  },
  kpiIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: { fontSize: 25, fontWeight: '800', marginTop: Spacing.xs },
  kpiTitle: { color: Colors.text, fontSize: 13, fontWeight: '700' },
  twoColumn: { flexDirection: 'row', gap: Spacing.md },
  columnCard: { flex: 1, minWidth: 340 },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  emptyChart: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: Spacing.xs },
  donutLayout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xl,
    minHeight: 220,
  },
  donut: {
    width: 170,
    height: 170,
    borderRadius: 85,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutValue: { color: Colors.text, fontSize: 28, fontWeight: '800' },
  legend: { flex: 1, minWidth: 180, gap: 7 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  legendValue: { color: Colors.text, fontSize: 11, fontWeight: '700' },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.pill,
    padding: 2,
  },
  segment: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: Radius.pill },
  segmentActive: { backgroundColor: Colors.primary },
  segmentText: { color: Colors.textMuted, fontSize: 10, fontWeight: '700' },
  segmentTextActive: { color: Colors.white },
  lineChart: { height: 230, paddingTop: Spacing.md },
  lineGrid: { position: 'absolute', left: 0, right: 0, top: 18, height: 150 },
  gridLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: Colors.border },
  lineBars: {
    height: 180,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
  lineBarColumn: { flex: 1, height: 150, alignItems: 'center', justifyContent: 'flex-end' },
  lineBar: {
    width: '72%',
    minHeight: 8,
    maxWidth: 22,
    backgroundColor: Colors.primaryMuted,
    borderRadius: Radius.pill,
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  lineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
    marginTop: -3,
  },
  lineLabel: { height: 16, width: 28, marginTop: 4, textAlign: 'center', fontSize: 9, color: Colors.textMuted },
  popularRow: { gap: 5, paddingTop: Spacing.sm },
  popularInfo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  barTrack: {
    height: 8,
    overflow: 'hidden',
    borderRadius: Radius.pill,
    backgroundColor: Colors.border,
  },
  barFill: { height: '100%', borderRadius: Radius.pill },
  sortRow: { flexDirection: 'row', gap: 4 },
  sortChip: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  sortChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  sortText: { color: Colors.textSecondary, fontSize: 10, fontWeight: '700' },
  sortTextActive: { color: Colors.white },
  distributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingVertical: Spacing.sm,
  },
  tableCount: { width: 30, textAlign: 'right', color: Colors.text, fontWeight: '700' },
  showMore: { alignItems: 'center', paddingVertical: Spacing.sm },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingVertical: Spacing.sm,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingVertical: Spacing.sm,
  },
  tableName: { flex: 2.4, paddingRight: Spacing.xs },
  tableMetric: { flex: 1, textAlign: 'right' },
  tableHeading: { fontSize: 10, color: Colors.textMuted, fontWeight: '700' },
  tableValue: { color: Colors.text, fontSize: 12, fontWeight: '700' },
});
