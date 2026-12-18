import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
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
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results[0]?.transcript;
    if (transcript) setInput(transcript);
  });
  useSpeechRecognitionEvent('error', (event) => {
    setListening(false);
    setError(
      language === 'ta'
        ? 'பேச்சை அடையாளம் காண முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
        : event.message || 'Speech recognition failed. Please try again.',
    );
  });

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

  const toggleVoiceInput = async () => {
    if (listening) {
      ExpoSpeechRecognitionModule.stop();
      return;
    }

    setError(null);
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        setError(
          language === 'ta'
            ? 'குரல் உள்ளீட்டிற்கு மைக்ரோஃபோன் மற்றும் பேச்சு அறிதல் அனுமதி தேவை.'
            : 'Microphone and speech-recognition permission is required for voice input.',
        );
        return;
      }

      setInput('');
      ExpoSpeechRecognitionModule.start({
        lang: language === 'ta' ? 'ta-IN' : 'en-IN',
        interimResults: true,
        continuous: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start speech recognition.');
    }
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
        <Text style={[Typography.caption, styles.privacyNotice]}>
          {language === 'ta'
            ? 'ஒவ்வொரு செய்தியுடனும் உங்கள் தொடர்பு, முகவரி, பிறந்த தேதி, கல்வி, நிதி, சாதனை விவரங்கள் மற்றும் விண்ணப்பப் பெயர்/நிலை/தேதிகள் இந்தக் கணினியின் உள்ளூர் Ollama-க்கு அனுப்பப்படும். ஆவணங்கள், OCR, கட்டுரை பதில்கள், மதிப்பாய்வாளர் கருத்துகள், பிற மாணவர் தரவுகள் சேர்க்கப்படாது.'
            : 'Every message sends your contact, address, birth date, education, financial, and achievement profile fields plus application names/status/dates to this computer’s local Ollama. Documents, OCR, essay answers, reviewer comments, and other students’ data are excluded.'}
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
                  <Pressable
                    onPress={() => speakText(msg.content, msg.language)}
                    accessibilityRole="button"
                    accessibilityLabel={msg.language === 'ta' ? 'பதிலை ஒலியாகக் கேளுங்கள்' : 'Speak answer'}
                  >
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
            onPress={toggleVoiceInput}
            disabled={sending}
            accessibilityRole="button"
            accessibilityLabel={
              language === 'ta'
                ? listening
                  ? 'குரல் உள்ளீட்டை நிறுத்து'
                  : 'குரல் உள்ளீட்டைத் தொடங்கு'
                : listening
                  ? 'Stop voice input'
                  : 'Start voice input'
            }
            style={[styles.voiceBtn, listening && styles.voiceBtnActive, sending && { opacity: 0.5 }]}
          >
            <Ionicons
              name={listening ? 'mic-off' : 'mic-outline'}
              size={20}
              color={listening ? Colors.white : Colors.primary}
            />
          </Pressable>
          <Pressable
            onPress={sendMessage}
            disabled={sending}
            style={[styles.sendBtn, sending && { opacity: 0.5 }]}
          >
            <Ionicons name="send" size={20} color={Colors.white} />
          </Pressable>
        </View>
        <Text style={[Typography.caption, styles.voiceNotice]}>
          {language === 'ta'
            ? 'குரல் உரையாக்கம் உங்கள் சாதனம் அல்லது உலாவியின் பேச்சு அறிதல் சேவையைப் பயன்படுத்தும்.'
            : 'Voice transcription uses your device or browser speech-recognition service.'}
        </Text>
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
  privacyNotice: { marginTop: Spacing.xs },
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
  voiceBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  voiceNotice: { marginTop: Spacing.xs },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
