import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { Card, ErrorBanner, LoadingState, ScreenContainer } from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { ChatMessageItem, SupportedLanguage } from '../../types';

export default function ChatbotScreen() {
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<ChatMessageItem[]>('/api/chat/history')
      .then((hist) => {
        setMessages(hist);
        const lastWithSession = hist.find((m) => m.session_id);
        if (lastWithSession?.session_id) setSessionId(lastWithSession.session_id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load chat history'))
      .finally(() => setLoading(false));
  }, []);

  const sendMessage = async () => {
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setError(null);
    setInput('');

    const optimistic: ChatMessageItem = { role: 'user', language, content: trimmed };
    setMessages((prev) => [...prev, optimistic]);
    setSending(true);
    try {
      const res = await apiRequest<{
        session_id: string;
        language: SupportedLanguage;
        answer: string;
        sources: NonNullable<ChatMessageItem['sources']>;
      }>('/api/chat', {
        method: 'POST',
        body: { message: trimmed, language, session_id: sessionId },
      });
      setSessionId(res.session_id);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', language: res.language, content: res.answer, sources: res.sources },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant error');
    } finally {
      setSending(false);
    }
  };

  const speakText = (text: string, lang: SupportedLanguage) => {
    Speech.stop();
    Speech.speak(text, { language: lang === 'ta' ? 'ta-IN' : 'en-IN' });
  };

  const openSource = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open scholarship source');
    }
  };

  return (
    <ScreenContainer title="ScholarAI Assistant" subtitle="Grounded RAG guidance in English & Tamil">
      <ErrorBanner message={error} />

      <Card>
        <View style={styles.langRow}>
          <Text style={Typography.h3}>Language:</Text>
          {(['en', 'ta'] as const).map((lang) => (
            <Pressable
              key={lang}
              onPress={() => setLanguage(lang)}
              style={[styles.langBtn, language === lang && styles.langBtnActive]}
            >
              <Text style={[styles.langText, language === lang && styles.langTextActive]}>
                {lang === 'en' ? 'English' : 'தமிழ் (Tamil)'}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={Typography.caption}>
          Ask about scholarships, deterministic eligibility, required documents, deadlines, or your application status.
        </Text>
      </Card>

      {loading ? (
        <LoadingState message="Loading conversation..." />
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {messages.length === 0 && (
            <Card>
              <Text style={Typography.body}>
                {language === 'ta'
                  ? 'வணக்கம்! உதவித்தொகை தகுதி, ஆவணங்கள் மற்றும் கடைசி தேதிகள் குறித்து கேளுங்கள்.'
                  : 'Hello! Ask me which scholarships match your profile, what documents you need, or upcoming deadlines.'}
              </Text>
            </Card>
          )}
          {messages.map((msg, idx) => (
            <View
              key={idx}
              style={[
                styles.bubble,
                msg.role === 'user' ? styles.userBubble : styles.assistantBubble,
              ]}
            >
              <View style={styles.bubbleHeader}>
                <Text style={[styles.senderLabel, msg.role === 'user' && { color: Colors.white }]}>
                  {msg.role === 'user' ? 'You' : 'ScholarAI'}
                </Text>
                {msg.role === 'assistant' && (
                  <Pressable onPress={() => speakText(msg.content, msg.language)}>
                    <Ionicons name="volume-high-outline" size={18} color={Colors.primary} />
                  </Pressable>
                )}
              </View>
              <Text style={[styles.bubbleText, msg.role === 'user' && { color: Colors.white }]}>
                {msg.content}
              </Text>
              {msg.sources && msg.sources.length > 0 && (
                <View style={styles.sourcesBox}>
                  <Text style={[Typography.caption, { fontWeight: '700' }]}>Retrieved Sources:</Text>
                  {msg.sources.slice(0, 3).map((s) => {
                    const officialUrl = s.official_url;
                    return (
                      <View key={s.scholarship_id} style={styles.sourceRow}>
                        {officialUrl ? (
                          <Pressable onPress={() => openSource(officialUrl)}>
                          <Text style={[Typography.caption, { color: Colors.primary, fontWeight: '600' }]}>
                            {s.name} ↗
                          </Text>
                          </Pressable>
                        ) : (
                          <Text style={Typography.caption}>{s.name}</Text>
                        )}
                        <Text style={Typography.caption}>
                          {s.source}, due {s.deadline}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          ))}
        </View>
      )}

      <Card>
        <View style={styles.composerRow}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={
              language === 'ta' ? 'தமிழில் கேள்வி கேளுங்கள்...' : 'Ask a question about scholarships...'
            }
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
            multiline
          />
          <Pressable
            onPress={sendMessage}
            disabled={sending}
            style={[styles.sendBtn, sending && { opacity: 0.5 }]}
          >
            <Ionicons name="send" size={20} color={Colors.white} />
          </Pressable>
        </View>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  langRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  langBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  langBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  langText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  langTextActive: { color: Colors.white },
  bubble: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    gap: 6,
  },
  userBubble: {
    backgroundColor: Colors.primary,
    alignSelf: 'flex-end',
    maxWidth: '88%',
  },
  assistantBubble: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignSelf: 'flex-start',
    width: '100%',
  },
  bubbleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  senderLabel: { fontSize: 11, fontWeight: '700', color: Colors.primary },
  bubbleText: { fontSize: 14, color: Colors.text, lineHeight: 20 },
  sourcesBox: {
    backgroundColor: Colors.surfaceAlt,
    padding: Spacing.sm,
    borderRadius: Radius.sm,
    marginTop: 4,
  },
  sourceRow: { gap: 2, paddingTop: 4 },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.sm },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: 14,
    color: Colors.text,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
