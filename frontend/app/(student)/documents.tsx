import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
  StatusBadge,
} from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { getDocumentTypeLabel, REQUIRED_DOCUMENT_TYPES } from '../../constants/documentTypes';
import { apiRequest, apiUploadFile } from '../../services/api';
import { StudentDocument } from '../../types';

export default function DocumentsScreen() {
  const [docs, setDocs] = useState<StudentDocument[]>([]);
  const [selectedType, setSelectedType] = useState<(typeof REQUIRED_DOCUMENT_TYPES)[number]>('income_certificate');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<StudentDocument[]>('/api/documents');
      setDocs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const pickAndUpload = async (replaceId?: string) => {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      const formData = new FormData();
      formData.append('document_type', selectedType);

      if (Platform.OS === 'web' && asset.file) {
        formData.append('file', asset.file);
      } else {
        formData.append('file', {
          uri: asset.uri,
          name: asset.name || 'document.pdf',
          type: asset.mimeType || 'application/octet-stream',
        } as unknown as Blob);
      }

      setUploading(true);
      if (replaceId) {
        await apiUploadFile(`/api/documents/${replaceId}/replace`, 'PUT', formData);
      } else {
        await apiUploadFile('/api/documents/upload', 'POST', formData);
      }
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const openSignedPreview = async (docId: string) => {
    try {
      const res = await apiRequest<{ signedUrl: string }>(`/api/documents/${docId}/signed-url`);
      await Linking.openURL(res.signedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open document');
    }
  };

  const removeDoc = async (docId: string) => {
    try {
      await apiRequest(`/api/documents/${docId}`, { method: 'DELETE' });
      setDocs((prev) => prev.filter((d) => d.id !== docId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete document');
    }
  };

  return (
    <ScreenContainer
      title="Document Vault"
      subtitle="Private storage + automated OCR consistency checks"
      showBack
    >
      <ErrorBanner message={error} />

      <Card>
        <Text style={Typography.h3}>Upload New Document</Text>
        <Text style={Typography.caption}>
          Supported documents: Aadhaar, marksheet, and family income certificate. Upload PDF, PNG, JPEG, or WEBP up to 10 MB.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {REQUIRED_DOCUMENT_TYPES.map((dt) => (
            <Pressable
              key={dt}
              onPress={() => setSelectedType(dt)}
              style={[styles.chip, selectedType === dt && styles.chipActive]}
            >
              <Text style={[styles.chipText, selectedType === dt && styles.chipTextActive]}>
                {getDocumentTypeLabel(dt)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        <Button
          title={uploading ? 'Uploading & Running OCR...' : 'Select & Upload File'}
          onPress={() => pickAndUpload()}
          loading={uploading}
        />
        <Button
          title="View Detailed OCR Verification Results"
          variant="outline"
          onPress={() => router.push('/(student)/document-verification')}
        />
      </Card>

      {loading ? (
        <LoadingState message="Loading your documents..." />
      ) : docs.length === 0 ? (
        <EmptyState
          icon="cloud-upload-outline"
          title="No documents uploaded yet"
          message="Upload Aadhaar, your marksheet, or a family income certificate when available."
        />
      ) : (
        docs.map((doc) => (
          <Card key={doc.id}>
            <View style={styles.docHeader}>
              <View style={{ flex: 1 }}>
                <Text style={Typography.h3}>{doc.file_name}</Text>
                <Text style={Typography.caption}>
                  {getDocumentTypeLabel(doc.document_type)} · {Math.round(doc.file_size / 1024)} KB
                </Text>
              </View>
              <StatusBadge status={doc.verification_status} />
            </View>
            <View style={styles.actionsRow}>
              <Button title="Preview / Download" variant="outline" style={{ flex: 1 }} onPress={() => openSignedPreview(doc.id)} />
              <Button title="Replace" variant="secondary" style={{ flex: 1 }} onPress={() => pickAndUpload(doc.id)} />
              <Button title="Delete" variant="danger" style={{ flex: 1 }} onPress={() => removeDoc(doc.id)} />
            </View>
          </Card>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  chips: { gap: Spacing.sm, paddingVertical: Spacing.xs },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  chipTextActive: { color: Colors.white },
  docHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  actionsRow: { flexDirection: 'row', gap: Spacing.xs, marginTop: Spacing.xs },
});
