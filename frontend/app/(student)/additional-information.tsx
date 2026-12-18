import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, EmptyState, ErrorBanner, InputField, LoadingState, ScreenContainer, StatusBadge } from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { apiRequest, apiUploadFile } from '../../services/api';
import { SemesterPerformance, StudentAchievement, StudentAdditionalInformation } from '../../types';

const categories = ['Academic','Sports','Cultural','Technical','Leadership','Social Service','Other'];
const levels = ['College','District','State','National','International','Certification / Grade'];

export default function AdditionalInformationScreen() {
  const [additional, setAdditional] = useState<StudentAdditionalInformation>({
    active_backlogs: null, historical_backlogs: null, attendance_percentage: null,
    family_members_count: null, earning_members_count: 0, dependents_count: 0,
    siblings_studying_count: 0, monthly_household_expenses: null,
  });
  const [semesters, setSemesters] = useState<SemesterPerformance[]>([]);
  const [achievements, setAchievements] = useState<StudentAchievement[]>([]);
  const [semesterForm, setSemesterForm] = useState({ id: '', semester_number: '', cgpa: '', academic_year: '' });
  const [achievementForm, setAchievementForm] = useState({
    id: '', title: '', category: 'Academic', achievement_level: 'College',
    achievement_year: String(new Date().getFullYear()), description: '',
  });
  const [certificateAsset, setCertificateAsset] = useState<Awaited<ReturnType<typeof DocumentPicker.getDocumentAsync>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string|null>(null);
  const [success, setSuccess] = useState<string|null>(null);
  const [migrationRequired, setMigrationRequired] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const data = await apiRequest<{
        additional: StudentAdditionalInformation|null;
        semesters: SemesterPerformance[];
        achievements: StudentAchievement[];
        migration_required?: boolean;
      }>('/api/additional-information');
      setAdditional(data.additional ?? {});
      setSemesters(data.semesters);
      setAchievements(data.achievements);
      setMigrationRequired(data.migration_required === true);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load additional information');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const update = (key: keyof StudentAdditionalInformation, value: string) => {
    setDirty(true);
    setAdditional((prev) => ({ ...prev, [key]: value === '' ? null : Number.isNaN(Number(value)) ? value : Number(value) }));
  };

  const saveAdditional = async () => {
    setSaving(true); setError(null); setSuccess(null);
    try {
      const result = await apiRequest<StudentAdditionalInformation>('/api/additional-information', { method: 'PUT', body: additional });
      setAdditional(result); setDirty(false); setSuccess('Additional information saved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to save'); }
    finally { setSaving(false); }
  };

  const saveSemester = async () => {
    const semesterNumber = Number(semesterForm.semester_number);
    const cgpa = Number(semesterForm.cgpa);
    if (!Number.isInteger(semesterNumber) || semesterNumber < 1 || semesterNumber > 16) { setError('Semester number must be from 1 to 16.'); return; }
    if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10) { setError('CGPA must be between 0 and 10.'); return; }
    setSaving(true); setError(null);
    try {
      const body = { semester_number: semesterNumber, cgpa, academic_year: semesterForm.academic_year || null };
      if (semesterForm.id) {
        await apiRequest(`/api/additional-information/semesters/${semesterForm.id}`, { method: 'PUT', body });
      } else {
        await apiRequest('/api/additional-information/semesters', { method: 'POST', body });
      }
      setSemesterForm({ id: '', semester_number: '', cgpa: '', academic_year: '' });
      await load();
      setSuccess('Semester record saved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to save semester'); }
    finally { setSaving(false); }
  };

  const deleteSemester = async (id: string) => {
    try { await apiRequest(`/api/additional-information/semesters/${id}`, { method: 'DELETE' }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed to delete semester'); }
  };

  const pickCertificate = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf','image/*'], copyToCacheDirectory: true });
    if (!result.canceled) setCertificateAsset(result);
  };

  const saveAchievement = async () => {
    if (!achievementForm.title.trim()) { setError('Achievement title is required.'); return; }
    setSaving(true); setError(null);
    try {
      const body = {
        title: achievementForm.title.trim(),
        category: achievementForm.category,
        achievement_level: achievementForm.achievement_level,
        achievement_year: Number(achievementForm.achievement_year),
        description: achievementForm.description || null,
      };
      let saved: StudentAchievement;
      if (achievementForm.id) {
        saved = await apiRequest<StudentAchievement>(`/api/additional-information/achievements/${achievementForm.id}`, { method: 'PUT', body });
      } else {
        saved = await apiRequest<StudentAchievement>('/api/additional-information/achievements', { method: 'POST', body });
      }
      if (certificateAsset && !certificateAsset.canceled && certificateAsset.assets?.[0]) {
        const asset = certificateAsset.assets[0];
        const form = new FormData();
        if (Platform.OS === 'web' && asset.file) form.append('file', asset.file);
        else form.append('file', { uri: asset.uri, name: asset.name || 'certificate.pdf', type: asset.mimeType || 'application/octet-stream' } as unknown as Blob);
        await apiUploadFile(`/api/additional-information/achievements/${saved.id}/certificate`, 'POST', form);
      }
      setAchievementForm({ id: '', title: '', category: 'Academic', achievement_level: 'College', achievement_year: String(new Date().getFullYear()), description: '' });
      setCertificateAsset(null);
      await load();
      setSuccess('Achievement saved. Certificate verification remains pending.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to save achievement'); }
    finally { setSaving(false); }
  };

  const deleteAchievement = async (id: string) => {
    try { await apiRequest(`/api/additional-information/achievements/${id}`, { method: 'DELETE' }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed to delete achievement'); }
  };

  if (loading) return <ScreenContainer title="Additional Information"><LoadingState /></ScreenContainer>;

  return (
    <ScreenContainer title="Additional Information" subtitle={dirty ? 'Unsaved changes' : 'Academic, financial & achievements'} showBack>
      <ErrorBanner message={error} />
      {success && <Card><Text style={{ color: Colors.success }}>{success}</Text></Card>}
      {migrationRequired && (
        <Card>
          <Text style={{ color: Colors.danger, fontWeight: '700', marginBottom: Spacing.xs }}>
            Database migration required
          </Text>
          <Text style={Typography.body}>
            Run supabase/migrations/007_rule_based_student_intelligence.sql in the same Supabase project configured by backend/.env, then refresh this page.
          </Text>
        </Card>
      )}

      <Card>
        <Text style={Typography.h3}>Academic Details</Text>
        <InputField label="Active backlogs" keyboardType="numeric" value={additional.active_backlogs?.toString() ?? ''} onChangeText={(v) => update('active_backlogs', v)} />
        <InputField label="Historical backlogs" keyboardType="numeric" value={additional.historical_backlogs?.toString() ?? ''} onChangeText={(v) => update('historical_backlogs', v)} />
        <InputField label="Attendance percentage" keyboardType="decimal-pad" value={additional.attendance_percentage?.toString() ?? ''} onChangeText={(v) => update('attendance_percentage', v)} />
      </Card>

      <Card>
        <Text style={Typography.h3}>Semester-wise CGPA</Text>
        {semesters.map((row) => (
          <View key={row.id} style={styles.listRow}>
            <View style={{ flex: 1 }}>
              <Text style={Typography.body}>Semester {row.semester_number}: {Number(row.cgpa).toFixed(2)} CGPA</Text>
              {row.academic_year && <Text style={Typography.caption}>{row.academic_year}</Text>}
            </View>
            <Pressable onPress={() => setSemesterForm({ id: row.id, semester_number: String(row.semester_number), cgpa: String(row.cgpa), academic_year: row.academic_year ?? '' })}><Ionicons name="create-outline" size={20} color={Colors.primary}/></Pressable>
            <Pressable onPress={() => Alert.alert('Delete semester?', 'This record will be removed.', [{ text:'Cancel' }, { text:'Delete', style:'destructive', onPress:()=>deleteSemester(row.id) }])}><Ionicons name="trash-outline" size={20} color={Colors.danger}/></Pressable>
          </View>
        ))}
        {semesters.length === 0 && <Text style={Typography.caption}>No semester records yet.</Text>}
        <View style={styles.row}>
          <InputField label="Semester" keyboardType="numeric" value={semesterForm.semester_number} onChangeText={(v) => setSemesterForm((p) => ({ ...p, semester_number: v }))} style={{ flex: 1 }} />
          <InputField label="CGPA (0-10)" keyboardType="decimal-pad" value={semesterForm.cgpa} onChangeText={(v) => setSemesterForm((p) => ({ ...p, cgpa: v }))} style={{ flex: 1 }} />
        </View>
        <InputField label="Academic year (optional)" value={semesterForm.academic_year} onChangeText={(v) => setSemesterForm((p) => ({ ...p, academic_year: v }))} />
        <Button title={semesterForm.id ? 'Update Semester' : 'Add Semester'} onPress={saveSemester} loading={saving} />
      </Card>

      <Card>
        <Text style={Typography.h3}>Family Financial Details</Text>
        <InputField label="Family members" keyboardType="numeric" value={additional.family_members_count?.toString() ?? ''} onChangeText={(v) => update('family_members_count', v)} />
        <InputField label="Earning members" keyboardType="numeric" value={additional.earning_members_count?.toString() ?? ''} onChangeText={(v) => update('earning_members_count', v)} />
        <InputField label="Dependents" keyboardType="numeric" value={additional.dependents_count?.toString() ?? ''} onChangeText={(v) => update('dependents_count', v)} />
        <InputField label="Siblings currently studying" keyboardType="numeric" value={additional.siblings_studying_count?.toString() ?? ''} onChangeText={(v) => update('siblings_studying_count', v)} />
        <InputField label="Monthly household expenses (optional)" keyboardType="decimal-pad" value={additional.monthly_household_expenses?.toString() ?? ''} onChangeText={(v) => update('monthly_household_expenses', v)} />
        <Button title={saving ? 'Saving...' : 'Save Additional Details'} onPress={saveAdditional} loading={saving} />
      </Card>

      <Card>
        <Text style={Typography.h3}>Achievements</Text>
        {achievements.length === 0 ? <EmptyState title="No achievements" message="Add achievements when available." /> : achievements.map((item) => (
          <View key={item.id} style={styles.listRow}>
            <View style={{ flex: 1 }}>
              <Text style={Typography.body}>{item.title}</Text>
              <Text style={Typography.caption}>{item.category} · {item.achievement_level} · {item.achievement_year}</Text>
            </View>
            <StatusBadge status={item.verification_status} />
            <Pressable onPress={() => setAchievementForm({ id:item.id, title:item.title, category:item.category, achievement_level:item.achievement_level, achievement_year:String(item.achievement_year), description:item.description ?? '' })}><Ionicons name="create-outline" size={20} color={Colors.primary}/></Pressable>
            <Pressable onPress={() => Alert.alert('Delete achievement?', 'This record will be removed.', [{text:'Cancel'}, {text:'Delete', style:'destructive', onPress:()=>deleteAchievement(item.id)}])}><Ionicons name="trash-outline" size={20} color={Colors.danger}/></Pressable>
          </View>
        ))}
        <InputField label="Title" value={achievementForm.title} onChangeText={(v)=>setAchievementForm((p)=>({...p,title:v}))} />
        <Text style={Typography.caption}>Category</Text>
        <View style={styles.chips}>{categories.map((value)=><Pressable key={value} onPress={()=>setAchievementForm((p)=>({...p,category:value}))} style={[styles.chip,achievementForm.category===value&&styles.chipActive]}><Text style={[styles.chipText,achievementForm.category===value&&styles.chipTextActive]}>{value}</Text></Pressable>)}</View>
        <Text style={Typography.caption}>Achievement level</Text>
        <View style={styles.chips}>{levels.map((value)=><Pressable key={value} onPress={()=>setAchievementForm((p)=>({...p,achievement_level:value}))} style={[styles.chip,achievementForm.achievement_level===value&&styles.chipActive]}><Text style={[styles.chipText,achievementForm.achievement_level===value&&styles.chipTextActive]}>{value}</Text></Pressable>)}</View>
        <InputField label="Year" keyboardType="numeric" value={achievementForm.achievement_year} onChangeText={(v)=>setAchievementForm((p)=>({...p,achievement_year:v}))} />
        <InputField label="Description (optional)" multiline value={achievementForm.description} onChangeText={(v)=>setAchievementForm((p)=>({...p,description:v}))} />
        <Button title={certificateAsset && !certificateAsset.canceled ? 'Certificate selected' : 'Select supporting certificate'} variant="outline" onPress={pickCertificate} />
        <Button title={achievementForm.id ? 'Update Achievement' : 'Add Achievement'} onPress={saveAchievement} loading={saving} />
      </Card>

      <Card>
        <Text style={Typography.h3}>Other Information</Text>
        <InputField label="Career goals (optional)" multiline value={additional.career_goals ?? ''} onChangeText={(v)=>update('career_goals',v)} />
        <InputField label="Leadership experience (optional)" multiline value={additional.leadership_experience ?? ''} onChangeText={(v)=>update('leadership_experience',v)} />
        <InputField label="Volunteer experience (optional)" multiline value={additional.volunteer_experience ?? ''} onChangeText={(v)=>update('volunteer_experience',v)} />
        <InputField label="Special circumstances (optional)" multiline value={additional.special_circumstances ?? ''} onChangeText={(v)=>update('special_circumstances',v)} />
        <Button title="Save Other Information" onPress={saveAdditional} loading={saving} />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection:'row', gap:Spacing.sm },
  listRow: { flexDirection:'row', alignItems:'center', gap:Spacing.sm, borderTopWidth:1, borderTopColor:Colors.border, paddingVertical:Spacing.sm },
  chips: { flexDirection:'row', flexWrap:'wrap', gap:Spacing.xs, marginVertical:Spacing.xs },
  chip: { borderWidth:1,borderColor:Colors.border,borderRadius:Radius.pill,paddingHorizontal:10,paddingVertical:6,backgroundColor:Colors.surfaceAlt },
  chipActive: { backgroundColor:Colors.primary,borderColor:Colors.primary },
  chipText: { color:Colors.textSecondary,fontSize:12 },
  chipTextActive: { color:Colors.white,fontWeight:'600' },
});
