import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Card,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
  StatusBadge,
} from '../../../components/ui';
import { Colors, Spacing, Typography } from '../../../constants/theme';
import { getDocumentTypeLabel } from '../../../constants/documentTypes';
import { apiRequest } from '../../../services/api';
import {
  ApplicationStatusHistoryItem,
  DocumentVerification,
  ScholarshipApplication,
  StudentDocument,
} from '../../../types';

type ApplicationDetail = ScholarshipApplication & {
  scholarships?: ScholarshipApplication['scholarships'] & {
    award_currency?: string;
  };
  application_documents?: Array<{
    document_id: string;
    student_documents?: StudentDocument & {
      document_verification_results?: DocumentVerification | DocumentVerification[] | null;
    };
  }>;
  application_status_history?: ApplicationStatusHistoryItem[];
};

type TimelineEntry = {
  title: string;
  detail?: string;
  timestamp?: string | null;
  state: 'complete' | 'current' | 'pending';
};

const STATUS_TITLES: Record<string, string> = {
  draft: 'Application Created',
  submitted: 'Application Submitted',
  under_review: 'Admin Review Started',
  documents_required: 'Additional Information Requested',
  resubmitted: 'Application Resubmitted',
  approved: 'Application Approved in ScholarAI',
  rejected: 'Application Rejected',
};

function firstHistoryEvent(history: ApplicationStatusHistoryItem[], status: string) {
  return history.find((event) => event.new_status === status);
}

function getDocumentVerification(document: StudentDocument) {
  const result = document.document_verification_results;
  return Array.isArray(result) ? result[0] : result ?? undefined;
}

function buildTimeline(application: ApplicationDetail): TimelineEntry[] {
  const history = [...(application.application_status_history ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  const created = firstHistoryEvent(history, 'draft');
  const submitted = firstHistoryEvent(history, 'submitted');
  const reviewStarted = firstHistoryEvent(history, 'under_review');
  const documentsRequested = firstHistoryEvent(history, 'documents_required');
  const resubmitted = firstHistoryEvent(history, 'resubmitted');
  const finalDecision = history.find((event) => ['approved', 'rejected'].includes(event.new_status));
  const documents = (application.application_documents ?? [])
    .map((item) => item.student_documents)
    .filter((document): document is NonNullable<typeof document> => Boolean(document));
  const ocrResults = documents.map(getDocumentVerification).filter(Boolean);
  const currentStatus = application.status;
  const allDocumentsReviewed =
    documents.length > 0 && documents.every((document) => document.verification_status !== 'pending');
  const hasOcrResults = documents.length > 0 && ocrResults.length === documents.length;

  const entries: TimelineEntry[] = [
    {
      title: 'Application Created',
      timestamp: created?.created_at ?? application.created_at,
      state: currentStatus === 'draft' ? 'current' : 'complete',
    },
    {
      title: 'Application Submitted',
      timestamp: submitted?.created_at ?? resubmitted?.created_at,
      state: submitted || resubmitted ? 'complete' : currentStatus === 'draft' ? 'pending' : 'current',
    },
    {
      title: 'Admin Review Started',
      timestamp: reviewStarted?.created_at,
      state: reviewStarted
        ? currentStatus === 'under_review' && (documents.length === 0 || allDocumentsReviewed)
          ? 'current'
          : 'complete'
        : currentStatus === 'submitted'
          ? 'current'
          : 'pending',
    },
  ];

  if (documents.length > 0) {
    entries.push({
      title: 'Document Verification',
      timestamp: documents
        .map((document) => getDocumentVerification(document)?.reviewed_at)
        .filter((timestamp): timestamp is string => Boolean(timestamp))
        .sort()
        .at(-1) ?? ocrResults.find((result) => result?.created_at)?.created_at,
      detail: allDocumentsReviewed
        ? 'An admin has reviewed the attached documents.'
        : hasOcrResults
          ? 'OCR processing is complete; manual review is pending.'
          : 'Document processing is pending.',
      state: allDocumentsReviewed
        ? 'complete'
        : currentStatus === 'under_review'
          ? 'current'
          : 'pending',
    });
  }

  if (documentsRequested) {
    entries.push({
      title: STATUS_TITLES.documents_required,
      timestamp: documentsRequested.created_at,
      detail: [
        documentsRequested.comment,
        application.requested_documents?.length
          ? `Requested: ${application.requested_documents.map((type) => type.replace(/_/g, ' ')).join(', ')}`
          : undefined,
      ]
        .filter(Boolean)
        .join(' · '),
      state: 'complete',
    });
  }

  if (resubmitted) {
    entries.push({
      title: STATUS_TITLES.resubmitted,
      timestamp: resubmitted.created_at,
      detail: resubmitted.comment ?? undefined,
      state: 'complete',
    });
  }

  entries.push({
    title: 'Final Decision',
    timestamp: finalDecision?.created_at,
    detail: finalDecision
      ? STATUS_TITLES[finalDecision.new_status]
      : 'A final decision has not been recorded.',
    state: finalDecision ? 'complete' : 'pending',
  });

  if (!finalDecision && currentStatus === 'documents_required') {
    const requestIndex = entries.findIndex((entry) => entry.title === STATUS_TITLES.documents_required);
    if (requestIndex >= 0) entries[requestIndex].state = 'current';
  } else if (!finalDecision && currentStatus === 'resubmitted') {
    const resubmittedIndex = entries.findIndex((entry) => entry.title === STATUS_TITLES.resubmitted);
    if (resubmittedIndex >= 0) entries[resubmittedIndex].state = 'current';
  }

  return entries;
}

export default function StudentApplicationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [application, setApplication] = useState<ApplicationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadApplication = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ApplicationDetail>(`/api/applications/${id}`);
      setApplication(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load application');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadApplication();
  }, [loadApplication]);

  const timeline = useMemo(
    () => (application ? buildTimeline(application) : []),
    [application],
  );

  const openDocument = async (documentId: string) => {
    try {
      const result = await apiRequest<{ signedUrl: string }>(`/api/documents/${documentId}/signed-url`);
      await Linking.openURL(result.signedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open document');
    }
  };

  return (
    <ScreenContainer title="Application Progress" showBack>
      <ErrorBanner message={error} />
      {loading || !application ? (
        <LoadingState message="Loading application..." />
      ) : (
        <>
          <Card>
            <View style={styles.rowBetween}>
              <Text style={[Typography.h3, styles.flex]}>{application.scholarships?.name ?? 'Scholarship'}</Text>
              <StatusBadge status={application.status} />
            </View>
            <Text style={Typography.caption}>Application ID: {application.id}</Text>
            {application.scholarships?.award_amount != null && (
              <Text style={Typography.body}>
                Award: {application.scholarships.award_currency ?? 'INR'}{' '}
                {Number(application.scholarships.award_amount).toLocaleString()}
              </Text>
            )}
            <Text style={Typography.caption}>
              Submitted: {application.submitted_at ? new Date(application.submitted_at).toLocaleString() : 'Not submitted'}
            </Text>
            <Text style={Typography.caption}>Last updated: {new Date(application.updated_at).toLocaleString()}</Text>
          </Card>

          <Card>
            <Text style={Typography.h3}>Application Timeline</Text>
            {timeline.map((entry, index) => {
              const isLast = index === timeline.length - 1;
              const iconName =
                entry.state === 'complete'
                  ? 'checkmark-circle'
                  : entry.state === 'current'
                    ? 'radio-button-on'
                    : 'ellipse-outline';
              const iconColor =
                entry.state === 'complete'
                  ? Colors.success
                  : entry.state === 'current'
                    ? application.status === 'rejected'
                      ? Colors.danger
                      : application.status === 'documents_required'
                        ? Colors.warning
                        : Colors.primary
                    : Colors.textMuted;

              return (
                <View key={`${entry.title}-${index}`} style={styles.timelineRow}>
                  <View style={styles.timelineRail}>
                    <Ionicons name={iconName} size={20} color={iconColor} />
                    {!isLast && <View style={styles.timelineLine} />}
                  </View>
                  <View style={styles.timelineContent}>
                    <Text style={[Typography.body, entry.state === 'pending' && styles.pendingText]}>
                      {entry.title}
                    </Text>
                    {entry.timestamp && (
                      <Text style={Typography.caption}>{new Date(entry.timestamp).toLocaleString()}</Text>
                    )}
                    {entry.detail && <Text style={Typography.caption}>{entry.detail}</Text>}
                  </View>
                </View>
              );
            })}
          </Card>

          <Card>
            <Text style={Typography.h3}>Supporting Documents</Text>
            {(application.application_documents ?? []).length === 0 ? (
              <Text style={Typography.caption}>No documents are attached. They are optional unless requested during review.</Text>
            ) : (
              application.application_documents?.map((item) => {
                const document = item.student_documents;
                if (!document) return null;
                const verification = getDocumentVerification(document);
                return (
                  <View key={document.id} style={styles.documentRow}>
                    <View style={styles.flex}>
                      <Text style={Typography.body}>{document.file_name}</Text>
                      <Text style={Typography.caption}>{getDocumentTypeLabel(document.document_type)}</Text>
                      {verification && (
                        <Text style={Typography.caption}>
                          OCR: {verification.verification_result} · {Math.round(Number(verification.confidence_score) * 100)}% confidence
                        </Text>
                      )}
                    </View>
                    <StatusBadge status={document.verification_status} />
                    <Pressable onPress={() => openDocument(document.id)} accessibilityLabel={`Preview ${document.file_name}`}>
                      <Ionicons name="open-outline" size={20} color={Colors.primary} />
                    </Pressable>
                  </View>
                );
              })
            )}
          </Card>

          {application.admin_comments && (
            <Card>
              <Text style={Typography.h3}>Admin Feedback</Text>
              <Text style={Typography.body}>{application.admin_comments}</Text>
            </Card>
          )}

          {['draft', 'documents_required'].includes(application.status) && (
            <Button
              title={application.status === 'draft' ? 'Continue Draft' : 'Update Documents & Resubmit'}
              onPress={() => router.push(`/(student)/apply/${application.scholarship_id}`)}
            />
          )}
          {(application.status === 'approved' || application.status === 'rejected') && (
            <Text style={Typography.caption}>
              This is the decision recorded in ScholarAI and does not indicate an award decision by an external scholarship provider.
            </Text>
          )}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: Spacing.sm },
  timelineRow: { flexDirection: 'row', minHeight: 58, gap: Spacing.sm },
  timelineRail: { width: 22, alignItems: 'center' },
  timelineLine: { flex: 1, width: 2, backgroundColor: Colors.border, marginVertical: 2 },
  timelineContent: { flex: 1, paddingBottom: Spacing.sm, gap: 2 },
  pendingText: { color: Colors.textMuted },
  documentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.sm,
  },
});
