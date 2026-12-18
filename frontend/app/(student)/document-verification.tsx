import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
  StatusBadge,
} from '../../components/ui';
import { Colors, Spacing, Typography } from '../../constants/theme';
import { getDocumentTypeLabel } from '../../constants/documentTypes';
import { apiRequest } from '../../services/api';
import { DocumentVerification, StudentDocument } from '../../types';

export default function DocumentVerificationScreen() {
  const [docs, setDocs] = useState<StudentDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<StudentDocument[]>('/api/documents')
      .then(setDocs)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load verification results'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <ScreenContainer
      title="OCR Verification Results"
      subtitle="Automated decision-support analysis (admin reviews manually)"
      showBack
    >
      <ErrorBanner message={error} />
      <Card style={{ backgroundColor: Colors.primaryLight }}>
        <Text style={[Typography.caption, { color: Colors.primary, fontWeight: '600' }]}>
          AI/OCR verification is decision support only and never proof of authenticity. Applications are never automatically rejected by OCR alone.
        </Text>
      </Card>

      {loading ? (
        <LoadingState />
      ) : docs.length === 0 ? (
        <EmptyState title="No documents uploaded" message="Upload documents first to inspect OCR extraction." />
      ) : (
        docs.map((doc) => {
          const ver: DocumentVerification | undefined = Array.isArray(doc.document_verification_results)
            ? doc.document_verification_results[0]
            : doc.document_verification_results ?? undefined;

          return (
            <Card key={doc.id}>
              <View style={styles.rowBetween}>
                <Text style={[Typography.h3, { flex: 1 }]}>{doc.file_name}</Text>
                <StatusBadge status={doc.verification_status} />
              </View>
              <Text style={Typography.caption}>Category: {getDocumentTypeLabel(doc.document_type)}</Text>

              {ver ? (
                <>
                  <Text style={Typography.caption}>
                    OCR Result: {ver.verification_result.toUpperCase()} · Confidence: {Math.round(Number(ver.confidence_score) * 100)}%
                    {ver.is_expired ? ' · POSSIBLE EXPIRY' : ''}
                  </Text>

                  <View style={styles.box}>
                    <Text style={[Typography.caption, { fontWeight: '700' }]}>Extracted Fields:</Text>
                    {Object.entries(ver.extracted_data || {}).map(([k, v]) => (
                      <Text key={k} style={Typography.caption}>
                        • {k}: {v !== null && v !== undefined ? String(v) : 'Not detected'}
                      </Text>
                    ))}
                  </View>

                  {ver.detected_inconsistencies?.length > 0 && (
                    <View style={[styles.box, { backgroundColor: Colors.warningLight }]}>
                      <Text style={[Typography.caption, { fontWeight: '700', color: Colors.warning }]}>
                        Flagged Notes:
                      </Text>
                      {ver.detected_inconsistencies.map((inc, i) => (
                        <Text key={i} style={[Typography.caption, { color: Colors.warning }]}>
                          • {inc}
                        </Text>
                      ))}
                    </View>
                  )}

                  {ver.reviewer_notes && (
                    <Text style={[Typography.body, { color: Colors.primary }]}>
                      Admin Reviewer Note: {ver.reviewer_notes}
                    </Text>
                  )}
                </>
              ) : (
                <Text style={Typography.caption}>Verification record pending.</Text>
              )}
            </Card>
          );
        })
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  box: {
    backgroundColor: Colors.surfaceAlt,
    padding: Spacing.sm,
    borderRadius: 8,
    gap: 2,
  },
});
