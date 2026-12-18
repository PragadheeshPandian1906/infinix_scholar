import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { Button } from './ui';
import { Colors, Spacing, Typography } from '../constants/theme';
import { apiRequest } from '../services/api';

type Props = {
  documentId: string;
  fileName: string;
  mimeType: string;
  onError: (message: string) => void;
  style?: ViewStyle;
};

export function DocumentPreviewButton({ documentId, fileName, mimeType, onError, style }: Props) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const openPreview = async () => {
    setLoading(true);
    try {
      const { signedUrl } = await apiRequest<{ signedUrl: string }>(
        `/api/documents/${documentId}/signed-url`,
      );
      if (Platform.OS === 'web') {
        setPreviewUrl(signedUrl);
      } else {
        await WebBrowser.openBrowserAsync(signedUrl);
      }
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Could not open document');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button
        title={mimeType === 'application/pdf' ? 'Preview PDF' : 'Preview document'}
        variant="outline"
        onPress={openPreview}
        loading={loading}
        style={style}
      />
      <Modal
        visible={previewUrl !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewUrl(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modal}>
            <View style={styles.header}>
              <Text style={[Typography.h3, styles.title]} numberOfLines={1}>
                {fileName}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close document preview"
                onPress={() => setPreviewUrl(null)}
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={28} color={Colors.text} />
              </Pressable>
            </View>
            <View style={styles.previewBody}>
              {previewUrl && Platform.OS === 'web' ? (
                <>
                  {React.createElement('iframe', {
                    src: previewUrl,
                    title: fileName,
                    referrerPolicy: 'no-referrer',
                    style: { width: '100%', height: '100%', border: 'none' },
                  })}
                  {React.createElement(
                    'a',
                    {
                      href: previewUrl,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      style: { position: 'absolute', right: 12, bottom: 12 },
                    },
                    'Open document in a new tab',
                  )}
                </>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  modal: {
    width: '96%',
    height: '92%',
    maxWidth: 1100,
    backgroundColor: Colors.background,
    borderRadius: 12,
    overflow: 'hidden',
  },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { flex: 1 },
  previewBody: { flex: 1, position: 'relative' },
});
