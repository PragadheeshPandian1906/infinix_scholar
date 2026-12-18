import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Card,
  ErrorBanner,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '../../components/ui';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { StudentDetails, UserProfile } from '../../types';

export default function ProfileScreen() {
  const [data, setData] = useState<{
    profile: UserProfile;
    details: StudentDetails | null;
    profile_completion: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        profile: UserProfile;
        details: StudentDetails | null;
        profile_completion: number;
      }>('/api/profile');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const d = data?.details;

  const Field = ({ label, value }: { label: string; value?: string | number | null }) => (
    <View style={styles.fieldRow}>
      <Text style={Typography.caption}>{label}</Text>
      <Text style={Typography.body}>{value !== null && value !== undefined && value !== '' ? String(value) : 'Not set'}</Text>
    </View>
  );

  return (
    <ScreenContainer title="Student Profile" subtitle="Academic, financial & achievement details">
      <ErrorBanner message={error} />
      {loading || !data ? (
        <LoadingState message="Loading profile..." />
      ) : (
        <>
          <Card>
            <ProgressBar percent={data.profile_completion} label="Profile Completion" />
            <View style={{ flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm }}>
              <Button title="Edit Profile" style={{ flex: 1 }} onPress={() => router.push('/(student)/edit-profile')} />
              <Button title="Settings" variant="outline" style={{ flex: 1 }} onPress={() => router.push('/(student)/settings')} />
            </View>
          </Card>

          <Card>
            <Text style={Typography.h3}>Personal Information</Text>
            <Field label="Full Name" value={data.profile.full_name} />
            <Field label="Email" value={data.profile.email} />
            <Field label="Phone" value={data.profile.phone} />
            <Field label="Date of Birth" value={d?.date_of_birth} />
            <Field label="Address" value={d?.address} />
            <Field label="State / District" value={[d?.state, d?.district].filter(Boolean).join(', ')} />
          </Card>

          <Card>
            <Text style={Typography.h3}>Academic Information</Text>
            <Field label="Institution" value={d?.institution} />
            <Field label="University" value={d?.university} />
            <Field label="Degree / Department" value={[d?.degree, d?.department].filter(Boolean).join(' · ')} />
            <Field label="Year / Semester" value={d?.current_year ? `Year ${d.current_year}, Sem ${d.current_semester || '-'}` : null} />
            <Field label="CGPA / Percentage" value={`${d?.cgpa ?? '-'} CGPA · ${d?.percentage ?? '-'}%`} />
            <Field label="Previous Academic Record" value={d?.previous_academic_performance} />
          </Card>

          <Card>
            <Text style={Typography.h3}>Financial Information</Text>
            <Field
              label="Annual Family Income"
              value={d?.annual_family_income !== null && d?.annual_family_income !== undefined ? `₹${Number(d.annual_family_income).toLocaleString('en-IN')}` : null}
            />
            <Field label="Parent / Guardian Occupation" value={d?.parent_occupation} />
            <Field label="Financial Category" value={d?.financial_category} />
          </Card>

          <Card>
            <Text style={Typography.h3}>Achievements & Activities</Text>
            <Field label="Sports Achievements" value={d?.sports_achievements} />
            <Field label="Extracurriculars" value={d?.extracurricular_activities} />
            <Field label="Awards" value={d?.awards} />
            <Field label="Certifications" value={d?.certifications} />
            <Field label="Special Achievements" value={d?.special_achievements} />
          </Card>

          <Button
            title="Manage Uploaded Documents"
            variant="secondary"
            onPress={() => router.push('/(student)/documents')}
          />
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  fieldRow: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.xs,
    gap: 2,
  },
});
