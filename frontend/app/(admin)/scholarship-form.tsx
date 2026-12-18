import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, ErrorBanner, InputField, LoadingState, ScreenContainer } from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { Scholarship } from '../../types';

export default function AdminScholarshipFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Merit-Based');
  const [awardAmount, setAwardAmount] = useState('50000');
  const [minCgpa, setMinCgpa] = useState('');
  const [maxIncome, setMaxIncome] = useState('');
  const [courses, setCourses] = useState('All Courses');
  const [states, setStates] = useState('All India');
  const [years, setYears] = useState('1,2,3,4');
  const [requiredDocs, setRequiredDocs] = useState('income_certificate,marksheet,identity_proof');
  const [deadline, setDeadline] = useState('2027-03-31');
  const [officialUrl, setOfficialUrl] = useState('');
  const [dataSource, setDataSource] = useState<'verified_official' | 'demo_sample'>('verified_official');

  useEffect(() => {
    if (!id) return;
    apiRequest<Scholarship[]>('/api/admin/scholarships')
      .then((list) => {
        const found = list.find((s) => s.id === id);
        if (found) {
          setName(found.name);
          setProvider(found.provider);
          setDescription(found.description);
          setCategory(found.category);
          setAwardAmount(String(found.award_amount));
          setMinCgpa(found.min_cgpa !== null ? String(found.min_cgpa) : '');
          setMaxIncome(found.max_family_income !== null ? String(found.max_family_income) : '');
          setCourses((found.eligible_courses || []).join(','));
          setStates((found.eligible_states || []).join(','));
          setYears((found.eligible_academic_years || []).join(','));
          setRequiredDocs((found.required_documents || []).join(','));
          setDeadline(found.deadline);
          setOfficialUrl(found.official_url || '');
          setDataSource(found.data_source);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load scholarship'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleSave = async () => {
    setError(null);
    if (!name.trim() || !provider.trim() || description.trim().length < 10) {
      return setError('Name, provider, and description (min 10 chars) are required.');
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        provider: provider.trim(),
        description: description.trim(),
        category: category.trim(),
        award_amount: Number(awardAmount) || 0,
        min_cgpa: minCgpa.trim() ? Number(minCgpa) : null,
        max_family_income: maxIncome.trim() ? Number(maxIncome) : null,
        eligible_courses: courses.split(',').map((s) => s.trim()).filter(Boolean),
        eligible_states: states.split(',').map((s) => s.trim()).filter(Boolean),
        eligible_academic_years: years
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => !Number.isNaN(n) && n > 0),
        required_documents: requiredDocs.split(',').map((s) => s.trim()).filter(Boolean),
        deadline: deadline.trim(),
        official_url: officialUrl.trim() || null,
        is_demo: dataSource === 'demo_sample',
        data_source: dataSource,
      };

      if (isEdit && id) {
        await apiRequest(`/api/admin/scholarships/${id}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/api/admin/scholarships', { method: 'POST', body: payload });
      }
      router.replace('/(admin)/scholarships');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save scholarship');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer title={isEdit ? 'Edit Scholarship' : 'Create Scholarship'} showBack>
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState />
      ) : (
        <Card>
          <InputField label="Scholarship Name" value={name} onChangeText={setName} />
          <InputField label="Provider" value={provider} onChangeText={setProvider} />
          <InputField label="Description" value={description} onChangeText={setDescription} multiline />
          <InputField label="Category" value={category} onChangeText={setCategory} />
          <InputField label="Award Amount (INR)" value={awardAmount} onChangeText={setAwardAmount} keyboardType="numeric" />
          <InputField label="Minimum CGPA (optional)" value={minCgpa} onChangeText={setMinCgpa} keyboardType="decimal-pad" />
          <InputField label="Max Family Income (INR, optional)" value={maxIncome} onChangeText={setMaxIncome} keyboardType="numeric" />
          <InputField label="Eligible Courses (comma-separated)" value={courses} onChangeText={setCourses} />
          <InputField label="Eligible States (comma-separated)" value={states} onChangeText={setStates} />
          <InputField label="Eligible Academic Years (comma-separated)" value={years} onChangeText={setYears} />
          <InputField label="Suggested Document Types (optional at submission; comma-separated)" value={requiredDocs} onChangeText={setRequiredDocs} />
          <InputField label="Deadline (YYYY-MM-DD)" value={deadline} onChangeText={setDeadline} />
          <InputField label="Official URL (optional)" value={officialUrl} onChangeText={setOfficialUrl} autoCapitalize="none" />

          <Text style={Typography.h3}>Data Source Classification</Text>
          <View style={styles.row}>
            {(['verified_official', 'demo_sample'] as const).map((src) => (
              <Pressable
                key={src}
                onPress={() => setDataSource(src)}
                style={[styles.chip, dataSource === src && styles.chipActive]}
              >
                <Text style={[styles.chipText, dataSource === src && styles.chipTextActive]}>
                  {src === 'verified_official' ? 'Verified Official' : 'Demo Sample'}
                </Text>
              </Pressable>
            ))}
          </View>

          <Button title={isEdit ? 'Update Scholarship' : 'Create Scholarship'} onPress={handleSave} loading={saving} />
        </Card>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.sm },
  chip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  chipActive: { backgroundColor: Colors.secondary, borderColor: Colors.secondary },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  chipTextActive: { color: Colors.white },
});
