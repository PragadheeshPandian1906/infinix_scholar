import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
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
import { apiRequest } from '../../../services/api';
import { DocumentVerification, ScholarshipApplication, StudentDetails } from '../../../types';

interface DetailedApplication extends ScholarshipApplication {
  student_details?: StudentDetails | null;
}

export default function AdminApplicationReviewDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [app, setApp] = useState<DetailedApplication | null>(null);
  const [comments, setComments] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<DetailedApplication>(`/api/admin/applications/${id}`);
      setApp(data);
      setComments(data.admin_comments || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load application');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const submitDecision = async (status: 'under_review' | 'documents_required' | 'approved' | 'rejected') => {
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/admin/applications/${id}/review`, {
        method: 'PATCH',
        body: { status, admin_comments: comments.trim() || undefined },
      });
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review update failed');
    } finally {
      setBusy(false);
    }
  };

  const verifyDoc = async (docId: string, verificationStatus: 'verified' | 'flagged' | 'rejected') => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/documents/${docId}/verify`, {
        method: 'PATCH',
        body: { verification_status: verificationStatus, reviewer_notes: comments.trim() || undefined },
      });
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document review update failed');
    } finally {
      setBusy(false);
    }
  };

  const previewDoc = async (docId: string) => {
    try {
      const res = await apiRequest<{ signedUrl: string }>(`/api/documents/${docId}/signed-url`);
      await Linking.openURL(res.signedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open document');
    }
  };

  return (
    <ScreenContainer title="Application & Document Review" showBack>
      <ErrorBanner message={error} />
      {loading || !app ? (
        <LoadingState />
      ) : (
        <>
          <Card>
            <View style={styles.rowBetween}>
              <Text style={[Typography.h3, { flex: 1 }]}>{app.scholarships?.name}</Text>
              <StatusBadge status={app.status} />
            </View>
            <Text style={Typography.body}>
              Student: {app.profiles?.full_name} ({app.profiles?.email})
            </Text>
            <Text style={Typography.caption}>
              CGPA: {app.student_details?.cgpa ?? '-'} · Income: ₹{app.student_details?.annual_family_income ?? '-'} · State: {app.student_details?.state || '-'}
            </Text>
          </Card>

          <Card>
            <Text style={Typography.h3}>Statement of Purpose</Text>
            <Text style={Typography.body}>{app.statement_of_purpose || 'Not provided'}</Text>
          </Card>

          <Card>
            <Text style={Typography.h3}>Attached Documents & OCR Insights</Text>
            {(app.application_documents || []).length === 0 ? (
              <Text style={Typography.caption}>No documents attached.</Text>
            ) : (
              (app.application_documents || []).map((ad) => {
                const doc = ad.student_documents;
                if (!doc) return null;
                const ver: DocumentVerification | undefined = Array.isArray(doc.document_verification_results)
                  ? doc.document_verification_results[0]
                  : doc.document_verification_results ?? undefined;
                return (
                  <View key={doc.id} style={styles.docBox}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontWeight: '700', flex: 1 }}>
                        {doc.document_type.replace(/_/g, ' ')} ({doc.file_name})
                      </Text>
                      <StatusBadge status={doc.verification_status} />
                    </View>
                    {ver && (
                      <>
                        <Text style={Typography.caption}>
                          OCR: {ver.verification_result} ({Math.round(Number(ver.confidence_score) * 100)}% confidence)
                        </Text>
                        {ver.detected_inconsistencies?.length > 0 && (
                          <Text style={{ color: Colors.danger, fontSize: 12 }}>
                            Inconsistencies: {ver.detected_inconsistencies.join('; ')}
                          </Text>
                        )}
                      </>
                    )}
                    <View style={styles.docActions}>
                      <Button title="Open File" variant="outline" style={{ flex: 1 }} onPress={() => previewDoc(doc.id)} />
                      <Button title="Mark Verified" variant="secondary" style={{ flex: 1 }} onPress={() => verifyDoc(doc.id, 'verified')} />
                      <Button title="Flag" variant="danger" style={{ flex: 1 }} onPress={() => verifyDoc(doc.id, 'flagged')} />
                    </View>
                  </View>
                );
              })
            )}
          </Card>

          <Card>
            <Text style={Typography.h3}>Admin Decision</Text>
            <InputField
              label="Reviewer Comments / Document Request Notes"
              value={comments}
              onChangeText={setComments}
              multiline
              placeholder="Explain approval, rejection, or which document needs re-upload..."
            />
            <View style={{ gap: Spacing.xs }}>
              <Button title="Approve Application" variant="secondary" onPress={() => submitDecision('approved')} loading={busy} />
              <Button title="Request Additional Documents" variant="outline" onPress={() => submitDecision('documents_required')} loading={busy} />
              <Button title="Mark Under Review" variant="outline" onPress={() => submitDecision('under_review')} loading={busy} />
              <Button title="Reject Application" variant="danger" onPress={() => submitDecision('rejected')} loading={busy} />
            </View>
            <Button
              title="Back to Queue"
              variant="outline"
              onPress={() => {
                if (router.canGoBack()) router.back();
                else router.replace('/(admin)/applications');
              }}
            />
          </Card>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  docBox: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.sm,
    gap: 6,
  },
  docActions: { flexDirection: 'row', gap: 6 },
});
