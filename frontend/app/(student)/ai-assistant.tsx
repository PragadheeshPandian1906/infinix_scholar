import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, Card, ErrorBanner, InputField, ScreenContainer } from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { Scholarship } from '../../types';

const TASK_TYPES = [
  { key: 'statement_of_purpose', label: 'Statement of Purpose' },
  { key: 'application_answer', label: 'Application Answer' },
  { key: 'achievement_description', label: 'Achievements Summary' },
  { key: 'personal_introduction', label: 'Personal Introduction' },
  { key: 'financial_hardship_explanation', label: 'Financial Need Explanation' },
] as const;

export default function AiApplicationAssistantScreen() {
  const { scholarshipId } = useLocalSearchParams<{ scholarshipId?: string }>();
  const [scholarships, setScholarships] = useState<Scholarship[]>([]);
  const [selectedSchId, setSelectedSchId] = useState<string>(scholarshipId || '');
  const [taskType, setTaskType] = useState<string>('statement_of_purpose');
  const [question, setQuestion] = useState('');
  const [draftText, setDraftText] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<Scholarship[]>('/api/scholarships')
      .then((list) => {
        setScholarships(list);
        if (!selectedSchId && list.length > 0) setSelectedSchId(list[0].id);
      })
      .catch(() => {});
  }, [selectedSchId]);

  const generateDraft = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ draft_text: string; notice: string }>(
        '/api/chat/writing-assistant',
        {
          method: 'POST',
          body: {
            scholarship_id: selectedSchId || undefined,
            task_type: taskType,
            prompt_question: question.trim() || undefined,
            language: 'en',
          },
        },
      );
      setDraftText(res.draft_text);
      setNotice(res.notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate draft');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer
      title="AI Application Assistant"
      subtitle="Draft grounded, editable scholarship essays"
      showBack
    >
      <ErrorBanner message={error} />

      <Card>
        <Text style={Typography.h3}>1. Select Writing Task</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {TASK_TYPES.map((t) => (
            <Pressable
              key={t.key}
              onPress={() => setTaskType(t.key)}
              style={[styles.chip, taskType === t.key && styles.chipActive]}
            >
              <Text style={[styles.chipText, taskType === t.key && styles.chipTextActive]}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <Text style={[Typography.h3, { marginTop: Spacing.xs }]}>2. Target Scholarship</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {scholarships.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => setSelectedSchId(s.id)}
              style={[styles.chip, selectedSchId === s.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, selectedSchId === s.id && styles.chipTextActive]} numberOfLines={1}>
                {s.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <InputField
          label="Specific Prompt or Question (Optional)"
          value={question}
          onChangeText={setQuestion}
          placeholder="e.g., How will this scholarship help your research?"
        />

        <Button title="Generate Grounded Draft" onPress={generateDraft} loading={busy} />
      </Card>

      {draftText !== '' && (
        <Card>
          <Text style={Typography.h3}>Editable Draft</Text>
          {notice !== '' && (
            <View style={{ backgroundColor: Colors.accentLight, padding: 10, borderRadius: 8 }}>
              <Text style={[Typography.caption, { color: Colors.warning, fontWeight: '600' }]}>
                {notice}
              </Text>
            </View>
          )}
          <InputField
            label="Review and edit before copying into your application:"
            value={draftText}
            onChangeText={setDraftText}
            multiline
            style={{ minHeight: 180 }}
          />
        </Card>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  chips: { gap: Spacing.sm, paddingVertical: Spacing.xs },
  chip: {
    maxWidth: 220,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  chipTextActive: { color: Colors.white },
});
