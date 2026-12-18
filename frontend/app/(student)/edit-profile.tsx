import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Card,
  ErrorBanner,
  InputField,
  LoadingState,
  ScreenContainer,
} from '../../components/ui';
import { Colors, Typography } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../services/api';
import { StudentDetails, UserProfile } from '../../types';

export default function EditProfileScreen() {
  const { refreshProfile } = useAuth();
  const [form, setForm] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ profile: UserProfile; details: StudentDetails | null }>('/api/profile')
      .then(({ profile, details }) => {
        const d = details ?? {};
        setForm({
          full_name: profile.full_name || '',
          phone: profile.phone || '',
          date_of_birth: d.date_of_birth || '',
          address: d.address || '',
          state: d.state || '',
          district: d.district || '',
          institution: d.institution || '',
          university: d.university || '',
          degree: d.degree || '',
          department: d.department || '',
          current_year: d.current_year ? String(d.current_year) : '',
          current_semester: d.current_semester ? String(d.current_semester) : '',
          cgpa: d.cgpa !== null && d.cgpa !== undefined ? String(d.cgpa) : '',
          percentage: d.percentage !== null && d.percentage !== undefined ? String(d.percentage) : '',
          previous_academic_performance: d.previous_academic_performance || '',
          annual_family_income:
            d.annual_family_income !== null && d.annual_family_income !== undefined
              ? String(d.annual_family_income)
              : '',
          parent_occupation: d.parent_occupation || '',
          financial_category: d.financial_category || '',
          sports_achievements: d.sports_achievements || '',
          extracurricular_activities: d.extracurricular_activities || '',
          awards: d.awards || '',
          certifications: d.certifications || '',
          special_achievements: d.special_achievements || '',
        });
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load profile'))
      .finally(() => setLoading(false));
  }, []);

  const setField = (key: string, val: string) => setForm((prev) => ({ ...prev, [key]: val }));

  const handleSave = async () => {
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      await apiRequest('/api/profile', {
        method: 'PUT',
        body: {
          ...form,
          current_year: form.current_year ? Number(form.current_year) : null,
          current_semester: form.current_semester ? Number(form.current_semester) : null,
          cgpa: form.cgpa ? Number(form.cgpa) : null,
          percentage: form.percentage ? Number(form.percentage) : null,
          annual_family_income: form.annual_family_income ? Number(form.annual_family_income) : null,
        },
      });
      await refreshProfile();
      setSavedMsg('Profile saved! Eligibility & recommendations updated.');
      setTimeout(() => {
        if (router.canGoBack()) router.back();
        else router.replace('/(student)/profile');
      }, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer title="Edit Student Profile" showBack>
      <ErrorBanner message={error} />
      {savedMsg && (
        <View style={{ backgroundColor: Colors.successLight, padding: 12, borderRadius: 8 }}>
          <Text style={{ color: Colors.success, fontWeight: '600' }}>{savedMsg}</Text>
        </View>
      )}
      {loading ? (
        <LoadingState />
      ) : (
        <>
          <Card>
            <Text style={Typography.h3}>Personal Information</Text>
            <InputField label="Full Name" value={form.full_name} onChangeText={(v) => setField('full_name', v)} />
            <InputField label="Phone" value={form.phone} onChangeText={(v) => setField('phone', v)} keyboardType="phone-pad" />
            <InputField label="Date of Birth (YYYY-MM-DD)" value={form.date_of_birth} onChangeText={(v) => setField('date_of_birth', v)} placeholder="2005-04-12" />
            <InputField label="Address" value={form.address} onChangeText={(v) => setField('address', v)} multiline />
            <InputField label="State" value={form.state} onChangeText={(v) => setField('state', v)} placeholder="Tamil Nadu" />
            <InputField label="District" value={form.district} onChangeText={(v) => setField('district', v)} placeholder="Chennai" />
          </Card>

          <Card>
            <Text style={Typography.h3}>Academic Information</Text>
            <InputField label="Institution / College" value={form.institution} onChangeText={(v) => setField('institution', v)} />
            <InputField label="University" value={form.university} onChangeText={(v) => setField('university', v)} />
            <InputField label="Degree" value={form.degree} onChangeText={(v) => setField('degree', v)} placeholder="B.Tech / B.E / B.Sc" />
            <InputField label="Department" value={form.department} onChangeText={(v) => setField('department', v)} placeholder="Computer Science" />
            <InputField label="Current Year (1-8)" value={form.current_year} onChangeText={(v) => setField('current_year', v)} keyboardType="numeric" />
            <InputField label="Current Semester (1-16)" value={form.current_semester} onChangeText={(v) => setField('current_semester', v)} keyboardType="numeric" />
            <InputField label="CGPA (0-10)" value={form.cgpa} onChangeText={(v) => setField('cgpa', v)} keyboardType="decimal-pad" />
            <InputField label="Percentage (0-100)" value={form.percentage} onChangeText={(v) => setField('percentage', v)} keyboardType="decimal-pad" />
            <InputField label="Previous Academic Performance" value={form.previous_academic_performance} onChangeText={(v) => setField('previous_academic_performance', v)} multiline />
          </Card>

          <Card>
            <Text style={Typography.h3}>Financial Information</Text>
            <InputField label="Annual Family Income (₹)" value={form.annual_family_income} onChangeText={(v) => setField('annual_family_income', v)} keyboardType="numeric" />
            <InputField label="Parent / Guardian Occupation" value={form.parent_occupation} onChangeText={(v) => setField('parent_occupation', v)} />
            <InputField label="Financial Category (e.g., General, OBC, BC, MBC, SC, ST, EWS)" value={form.financial_category} onChangeText={(v) => setField('financial_category', v)} />
          </Card>

          <Card>
            <Text style={Typography.h3}>Sports, Extracurriculars & Awards</Text>
            <InputField label="Sports Achievements" value={form.sports_achievements} onChangeText={(v) => setField('sports_achievements', v)} multiline />
            <InputField label="Extracurricular Activities" value={form.extracurricular_activities} onChangeText={(v) => setField('extracurricular_activities', v)} multiline />
            <InputField label="Awards" value={form.awards} onChangeText={(v) => setField('awards', v)} multiline />
            <InputField label="Certifications" value={form.certifications} onChangeText={(v) => setField('certifications', v)} multiline />
            <InputField label="Special Achievements" value={form.special_achievements} onChangeText={(v) => setField('special_achievements', v)} multiline />
          </Card>

          <Button title="Save Profile" onPress={handleSave} loading={saving} />
        </>
      )}
    </ScreenContainer>
  );
}
