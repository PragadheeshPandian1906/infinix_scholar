import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
} from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { StudentDetails } from '../../types';

interface AdminStudentRow {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  student_details?: StudentDetails | StudentDetails[] | null;
}

export default function AdminStudentsScreen() {
  const [students, setStudents] = useState<AdminStudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStudents = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const data = await apiRequest<AdminStudentRow[]>(`/api/admin/students${q}`);
      setStudents(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  return (
    <ScreenContainer title="Student Management" subtitle="Inspect registered students & profiles">
      <ErrorBanner message={error} />
      <Card>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={Colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by student name or email..."
            placeholderTextColor={Colors.textMuted}
            style={{ flex: 1, color: Colors.text }}
            onSubmitEditing={loadStudents}
          />
        </View>
      </Card>

      {loading ? (
        <LoadingState />
      ) : students.length === 0 ? (
        <EmptyState title="No students found" message="Try another search query." />
      ) : (
        students.map((st) => {
          const det = Array.isArray(st.student_details)
            ? st.student_details[0]
            : st.student_details;
          return (
            <Card key={st.id}>
              <Pressable
                style={styles.row}
                onPress={() => router.push(`/(admin)/student/${st.id}`)}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={Typography.h3}>{st.full_name || 'Unnamed Student'}</Text>
                  <Text style={Typography.caption}>{st.email}</Text>
                  <Text style={Typography.caption}>
                    {det?.degree || 'Degree N/A'} · {det?.institution || 'Institution N/A'} · Completion:{' '}
                    {det?.profile_completion ?? 0}%
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
              </Pressable>
            </Card>
          );
        })
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md,
    height: 44,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
