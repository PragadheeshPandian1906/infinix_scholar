import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Card, ErrorBanner, LoadingState, ScreenContainer, StatusBadge } from '../../../components/ui';
import { DocumentPreviewButton } from '../../../components/DocumentPreviewButton';
import { Colors, Spacing, Typography } from '../../../constants/theme';
import { getDocumentTypeLabel } from '../../../constants/documentTypes';
import { apiRequest } from '../../../services/api';
import { ScholarshipApplication, StudentDetails, StudentDocument, UserProfile } from '../../../types';

export default function AdminStudentDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<{
    profile: UserProfile;
    details: StudentDetails | null;
    documents: StudentDocument[];
    applications: ScholarshipApplication[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    apiRequest<{
      profile: UserProfile;
      details: StudentDetails | null;
      documents: StudentDocument[];
      applications: ScholarshipApplication[];
    }>(`/api/admin/students/${id}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load student'))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <ScreenContainer title="Student Details" showBack>
      <ErrorBanner message={error} />
      {loading || !data ? (
        <LoadingState />
      ) : (
        <>
          <Card>
            <Text style={Typography.h2}>{data.profile.full_name || 'Student'}</Text>
            <Text style={Typography.caption}>{data.profile.email} · {data.profile.phone || 'No phone'}</Text>
            <Text style={Typography.body}>
              Institution: {data.details?.institution || '-'} ({data.details?.degree || '-'} - {data.details?.department || '-'})
            </Text>
            <Text style={Typography.body}>
              CGPA: {data.details?.cgpa ?? '-'} · Income: ₹{data.details?.annual_family_income ?? '-'} · State: {data.details?.state || '-'}
            </Text>
          </Card>

          <Card>
            <Text style={Typography.h3}>Uploaded Documents ({data.documents.length})</Text>
            {data.documents.map((doc) => (
              <View key={doc.id} style={stylesDocument}>
                <View style={stylesRow}>
                  <Text style={[Typography.body, { flex: 1 }]}>
                    {getDocumentTypeLabel(doc.document_type)} — {doc.file_name}
                  </Text>
                  <StatusBadge status={doc.verification_status} />
                </View>
                <DocumentPreviewButton
                  documentId={doc.id}
                  fileName={doc.file_name}
                  mimeType={doc.mime_type}
                  onError={setError}
                  style={{ alignSelf: 'flex-start' }}
                />
              </View>
            ))}
          </Card>

          <Card>
            <Text style={Typography.h3}>Application History ({data.applications.length})</Text>
            {data.applications.map((app) => (
              <View key={app.id} style={stylesRow}>
                <Text style={Typography.body}>{app.scholarships?.name || 'Scholarship'}</Text>
                <StatusBadge status={app.status} />
              </View>
            ))}
          </Card>
        </>
      )}
    </ScreenContainer>
  );
}

const stylesRow = {
  flexDirection: 'row' as const,
  justifyContent: 'space-between' as const,
  alignItems: 'center' as const,
  paddingTop: Spacing.xs,
  borderTopWidth: 1,
  borderTopColor: Colors.border,
};

const stylesDocument = {
  gap: Spacing.xs,
  paddingTop: Spacing.xs,
  borderTopWidth: 1,
  borderTopColor: Colors.border,
};
