import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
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
import { getDocumentTypeLabel, REQUIRED_DOCUMENT_TYPES } from '../../../constants/documentTypes';
import { apiRequest } from '../../../services/api';
import { DocumentVerification, ScholarshipApplication, StudentDetails } from '../../../types';

interface DetailedApplication extends ScholarshipApplication {
  student_details?: StudentDetails | null;
}

function getOcrComparisonStatus(
  field: 'student_name' | 'institution' | 'cgpa' | 'income',
  extracted: unknown,
  expected: unknown,
): 'passed' | 'failed' | 'missing' {
  if (extracted === null || extracted === undefined || expected === null || expected === undefined || expected === '') {
    return 'missing';
  }
  if (field === 'cgpa') {
    return Math.abs(Number(extracted) - Number(expected)) <= 0.5 ? 'passed' : 'failed';
  }
  if (field === 'income') {
    const extractedIncome = Number(extracted);
    const expectedIncome = Number(expected);
    return Math.abs(extractedIncome - expectedIncome) <= Math.max(25_000, expectedIncome * 0.2)
      ? 'passed'
      : 'failed';
  }
  const actualText = String(extracted).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const expectedText = String(expected).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return actualText === expectedText || actualText.includes(expectedText) || expectedText.includes(actualText)
    ? 'passed'
    : 'failed';
}

export default function AdminApplicationReviewDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [app, setApp] = useState<DetailedApplication | null>(null);
  const [comments, setComments] = useState('');
  const [requestedDocuments, setRequestedDocuments] = useState<string[]>([]);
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
      setRequestedDocuments(data.requested_documents || []);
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
    if (['documents_required', 'rejected'].includes(status) && !comments.trim()) {
      setError(
        status === 'rejected'
          ? 'Add a reason before rejecting this application.'
          : 'Describe which additional documents are required.',
      );
      return;
    }
    if (status === 'documents_required' && requestedDocuments.length === 0) {
      setError('Select at least one document to request.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/admin/applications/${id}/review`, {
        method: 'PATCH',
        body: {
          status,
          admin_comments: comments.trim() || undefined,
          requested_documents: status === 'documents_required' ? requestedDocuments : undefined,
        },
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

          {(app.application_submission_snapshots || []).length > 0 && (
            <Card>
              <Text style={Typography.h3}>Submitted Application Snapshots</Text>
              {[...(app.application_submission_snapshots || [])]
                .sort((a, b) => a.version - b.version)
                .map((snapshot) => (
                  <View key={snapshot.id} style={styles.docBox}>
                    <Text style={{ fontWeight: '700' }}>
                      Version {snapshot.version} · {snapshot.submission_status.replace(/_/g, ' ')}
                    </Text>
                    <Text style={Typography.caption}>
                      Submitted: {new Date(snapshot.created_at).toLocaleString()}
                    </Text>
                    <Text style={Typography.caption}>
                      Student: {snapshot.snapshot.student_profile?.full_name || 'Not recorded'}
                    </Text>
                    <Text style={Typography.caption}>
                      Institution: {snapshot.snapshot.student_details?.institution || 'Not provided'}
                      {' · CGPA: '}
                      {snapshot.snapshot.student_details?.cgpa ?? 'Not provided'}
                      {' · Income: '}
                      {snapshot.snapshot.student_details?.annual_family_income ?? 'Not provided'}
                    </Text>
                    <Text style={Typography.body}>
                      Statement: {snapshot.snapshot.application?.statement_of_purpose || 'Not provided'}
                    </Text>
                    <Text style={Typography.caption}>
                      Attached documents:{' '}
                      {snapshot.snapshot.documents?.map((document) => document.file_name).join(', ') || 'None'}
                    </Text>
                  </View>
                ))}
            </Card>
          )}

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
                        {getDocumentTypeLabel(doc.document_type)} ({doc.file_name})
                      </Text>
                      <StatusBadge status={doc.verification_status} />
                    </View>
                    {ver && (
                      <>
                        <Text style={Typography.caption}>
                          OCR: {ver.verification_result} ({Math.round(Number(ver.confidence_score) * 100)}% confidence)
                        </Text>
                        <View style={styles.docBox}>
                          <Text style={[Typography.caption, { fontWeight: '700' }]}>Extracted vs student profile</Text>
                          {[
                            {
                              label: 'Student name',
                              field: 'student_name' as const,
                              extracted: ver.extracted_data.student_name,
                              expected: app.profiles?.full_name,
                            },
                            {
                              label: 'Institution',
                              field: 'institution' as const,
                              extracted: ver.extracted_data.institution,
                              expected: app.student_details?.institution,
                            },
                            {
                              label: 'CGPA',
                              field: 'cgpa' as const,
                              extracted: ver.extracted_data.cgpa,
                              expected: app.student_details?.cgpa,
                            },
                            {
                              label: 'Annual family income',
                              field: 'income' as const,
                              extracted: ver.extracted_data.annual_family_income ?? ver.extracted_data.income_amount,
                              expected: app.student_details?.annual_family_income,
                            },
                          ].map((comparison) => (
                            <View key={comparison.field} style={styles.rowBetween}>
                              <Text style={[Typography.caption, { flex: 1 }]}>
                                {comparison.label}: {comparison.extracted == null ? 'Not detected' : String(comparison.extracted)}
                                {' · Profile: '}
                                {comparison.expected == null ? 'Not provided' : String(comparison.expected)}
                              </Text>
                              <StatusBadge
                                status={getOcrComparisonStatus(
                                  comparison.field,
                                  comparison.extracted,
                                  comparison.expected,
                                )}
                              />
                            </View>
                          ))}
                        </View>
                        {ver.detected_inconsistencies?.length > 0 && (
                          <Text style={{ color: Colors.danger, fontSize: 12 }}>
                            Inconsistencies: {ver.detected_inconsistencies.join('; ')}
                          </Text>
                        )}
                      </>
                    )}
                    <View style={styles.docActions}>
                      <Button
                        title={doc.mime_type === 'application/pdf' ? 'View Submitted PDF' : 'Open Document'}
                        variant="outline"
                        style={{ flex: 1 }}
                        onPress={() => previewDoc(doc.id)}
                      />
                      <Button title="Approve Document" variant="secondary" style={{ flex: 1 }} onPress={() => verifyDoc(doc.id, 'verified')} />
                      <Button title="Flag" variant="danger" style={{ flex: 1 }} onPress={() => verifyDoc(doc.id, 'flagged')} />
                    </View>
                  </View>
                );
              })
            )}
          </Card>

          <Card>
            <Text style={Typography.h3}>Admin Decision</Text>
            <Text style={Typography.caption}>
              Approval here records ScholarAI’s review decision; it does not mean an external provider awarded the scholarship.
            </Text>
            <InputField
              label="Reviewer Comments / Document Request Notes"
              value={comments}
              onChangeText={setComments}
              multiline
              placeholder="Explain approval, rejection, or which document needs re-upload..."
            />
            {['submitted', 'under_review'].includes(app.status) && (
              <View style={styles.requestedDocuments}>
                <Text style={Typography.caption}>Select documents needed before the student resubmits:</Text>
                {REQUIRED_DOCUMENT_TYPES.map((documentType) => {
                  const selected = requestedDocuments.includes(documentType);
                  return (
                    <Pressable
                      key={documentType}
                      onPress={() =>
                        setRequestedDocuments((previous) =>
                          selected
                            ? previous.filter((item) => item !== documentType)
                            : [...previous, documentType],
                        )
                      }
                      style={styles.requestedDocumentOption}
                    >
                      <Ionicons
                        name={selected ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={selected ? Colors.primary : Colors.textMuted}
                      />
                      <Text style={Typography.body}>{getDocumentTypeLabel(documentType)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            <View style={{ gap: Spacing.xs }}>
              {['submitted', 'resubmitted'].includes(app.status) && (
                <Button title="Start / Resume Review" variant="outline" onPress={() => submitDecision('under_review')} loading={busy} />
              )}
              {['submitted', 'under_review'].includes(app.status) && (
                <Button title="Request Additional Documents" variant="outline" onPress={() => submitDecision('documents_required')} loading={busy} />
              )}
              {app.status === 'under_review' && (
                <>
                  <Button title="Approve Application" variant="secondary" onPress={() => submitDecision('approved')} loading={busy} />
                  <Button title="Reject Application" variant="danger" onPress={() => submitDecision('rejected')} loading={busy} />
                </>
              )}
              {!['submitted', 'resubmitted', 'under_review'].includes(app.status) && (
                <Text style={Typography.caption}>No review action is available for this application status.</Text>
              )}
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
  requestedDocuments: { gap: Spacing.xs },
  requestedDocumentOption: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 2 },
});
