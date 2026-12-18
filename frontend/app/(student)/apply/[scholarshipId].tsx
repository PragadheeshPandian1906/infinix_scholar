import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Card,
  ErrorBanner,
  InputField,
  LoadingState,
  ScreenContainer,
  StatusBadge,
} from '../../../components/ui';
import { Colors, Spacing, Typography } from '../../../constants/theme';
import { getDocumentTypeLabel } from '../../../constants/documentTypes';
import { apiRequest } from '../../../services/api';
import { Scholarship, ScholarshipApplication, StudentDocument } from '../../../types';

export default function ApplyScholarshipScreen() {
  const { scholarshipId } = useLocalSearchParams<{ scholarshipId: string }>();
  const [sch, setSch] = useState<Scholarship | null>(null);
  const [docs, setDocs] = useState<StudentDocument[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [sop, setSop] = useState('');
  const [careerGoal, setCareerGoal] = useState('');
  const [applicationId, setApplicationId] = useState<string | null>(null);
  const [applicationStatus, setApplicationStatus] = useState<string | null>(null);
  const [requestedDocuments, setRequestedDocuments] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!scholarshipId) return;
    setLoading(true);
    setError(null);
    try {
      const [schData, docList, apps] = await Promise.all([
        apiRequest<Scholarship>(`/api/scholarships/${scholarshipId}`),
        apiRequest<StudentDocument[]>('/api/documents'),
        apiRequest<ScholarshipApplication[]>('/api/applications'),
      ]);
      setSch(schData);
      setDocs(docList);

      const existing = apps.find((a) => a.scholarship_id === scholarshipId);
      if (existing) {
        setApplicationId(existing.id);
        setApplicationStatus(existing.status);
        setRequestedDocuments(existing.requested_documents || []);
        setSop(existing.statement_of_purpose || '');
        setCareerGoal(existing.answers?.career_goal || '');
        const previouslyAttached = (existing.application_documents || []).map((ad) => ad.document_id);
        const requestedDocIds = docList
          .filter((doc) => (existing.requested_documents || []).includes(doc.document_type))
          .map((doc) => doc.id);
        setSelectedDocIds([...new Set([...previouslyAttached, ...requestedDocIds])]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load application form');
    } finally {
      setLoading(false);
    }
  }, [scholarshipId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSaveDraft = async (): Promise<string | null> => {
    if (!scholarshipId) return null;
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ application: ScholarshipApplication }>('/api/applications/draft', {
        method: 'POST',
        body: {
          scholarship_id: scholarshipId,
          statement_of_purpose: sop,
          answers: { career_goal: careerGoal },
          document_ids: selectedDocIds,
        },
      });
      setApplicationId(res.application.id);
      setInfo('Draft saved successfully.');
      return res.application.id;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save draft');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async () => {
    const id = (await handleSaveDraft()) || applicationId;
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/applications/${id}/submit`, { method: 'POST' });
      router.replace('/(student)/applications');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission validation failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer title="Scholarship Application" showBack>
      <ErrorBanner message={error} />
      {info && (
        <View style={{ backgroundColor: Colors.successLight, padding: 12, borderRadius: 8 }}>
          <Text style={{ color: Colors.success, fontWeight: '600' }}>{info}</Text>
        </View>
      )}
      {loading || !sch ? (
        <LoadingState />
      ) : (
        <>
          <Card>
            <Text style={Typography.h3}>{sch.name}</Text>
            <Text style={Typography.caption}>
              Scholarship document list (optional at initial submission): {(sch.required_documents || []).map((d) => d.replace(/_/g, ' ')).join(', ') || 'None specified'}
            </Text>
            {applicationStatus !== 'documents_required' && (
              <Text style={Typography.caption}>You can submit your application without attaching documents. An administrator may request them during review.</Text>
            )}
            {applicationStatus === 'documents_required' && (
              <View style={{ backgroundColor: Colors.warningLight, padding: 12, borderRadius: 8, gap: 4 }}>
                <Text style={{ color: Colors.warning, fontWeight: '700' }}>Documents requested for resubmission</Text>
                <Text style={{ color: Colors.text }}>
                  {requestedDocuments.map((document) => document.replace(/_/g, ' ')).join(', ')}
                </Text>
                <Text style={Typography.caption}>Attach each requested document below before resubmitting. Other scholarship documents remain optional.</Text>
              </View>
            )}
          </Card>

          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={Typography.h3}>Supporting Documents ({selectedDocIds.length})</Text>
              <Pressable onPress={() => router.push('/(student)/documents')}>
                <Text style={{ color: Colors.primary, fontWeight: '600', fontSize: 13 }}>Upload More</Text>
              </Pressable>
            </View>
            {docs.length === 0 ? (
              <Text style={Typography.caption}>No uploaded documents found. You can submit without attachments or upload documents if available.</Text>
            ) : (
              docs.map((doc) => {
                const selected = selectedDocIds.includes(doc.id);
                return (
                  <Pressable key={doc.id} onPress={() => toggleDoc(doc.id)} style={styles.docOption}>
                    <Ionicons
                      name={selected ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={selected ? Colors.primary : Colors.textMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={Typography.body}>{doc.file_name}</Text>
                      <Text style={Typography.caption}>{getDocumentTypeLabel(doc.document_type)}</Text>
                    </View>
                    <StatusBadge status={doc.verification_status} />
                  </Pressable>
                );
              })
            )}
          </Card>

          <Card>
            <Text style={Typography.h3}>Application Essays</Text>
            <Button
              title="Draft with AI Application Assistant"
              variant="outline"
              onPress={() => router.push(`/(student)/ai-assistant?scholarshipId=${sch.id}`)}
            />
            <InputField
              label="Statement of Purpose"
              value={sop}
              onChangeText={setSop}
              multiline
              placeholder="Explain your academic goals, achievements, and why you are applying..."
            />
            <InputField
              label="How will this scholarship support your studies? (Optional)"
              value={careerGoal}
              onChangeText={setCareerGoal}
              multiline
            />
          </Card>

          <View style={{ gap: Spacing.sm }}>
            <Button title="Save Draft" variant="outline" onPress={handleSaveDraft} loading={busy} />
            <Button
              title={applicationStatus === 'documents_required' ? 'Review & Resubmit Application' : 'Review & Submit Application'}
              onPress={handleSubmit}
              loading={busy}
            />
          </View>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  docOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
