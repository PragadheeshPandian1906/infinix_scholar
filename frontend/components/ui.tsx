import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, usePathname, useSegments } from 'expo-router';
import { Colors, Radius, Spacing, Typography } from '../constants/theme';

export function ScreenContainer({
  title,
  subtitle,
  showBack = false,
  scrollable = true,
  rightAction,
  children,
}: {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  scrollable?: boolean;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  const segments = useSegments();
  const pathname = usePathname();
  const inner = <View style={styles.innerContent}>{children}</View>;

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    const [group] = segments;
    if (group === '(auth)') {
      router.replace(pathname.endsWith('/admin-login') ? '/onboarding' : '/(auth)/login');
    } else if (group === '(admin)') {
      router.replace('/(admin)');
    } else if (group === '(student)') {
      router.replace('/(student)');
    } else {
      router.replace('/onboarding');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {(title || showBack) && (
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            {showBack && (
              <Pressable onPress={goBack} style={styles.backBtn} accessibilityLabel="Go back">
                <Ionicons name="arrow-back" size={22} color={Colors.text} />
              </Pressable>
            )}
            <View style={{ flex: 1 }}>
              {title && <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>}
              {subtitle && <Text style={styles.headerSubtitle} numberOfLines={1}>{subtitle}</Text>}
            </View>
          </View>
          {rightAction}
        </View>
      )}
      {scrollable ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {inner}
        </ScrollView>
      ) : (
        <View style={[styles.scroll, styles.scrollContent]}>{inner}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const bg =
    variant === 'primary'
      ? Colors.primary
      : variant === 'secondary'
        ? Colors.secondary
        : variant === 'danger'
          ? Colors.danger
          : 'transparent';
  const textColor = variant === 'outline' ? Colors.primary : Colors.white;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg },
        variant === 'outline' && styles.buttonOutline,
        (disabled || loading) && styles.buttonDisabled,
        pressed && { opacity: 0.85 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <Text style={[styles.buttonText, { color: textColor }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function InputField({
  label,
  error,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={Colors.textMuted}
        style={[styles.input, props.multiline && styles.textArea, error ? styles.inputError : null]}
        {...props}
      />
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const BADGE_MAP: Record<string, { bg: string; fg: string; label: string }> = {
  eligible: { bg: Colors.successLight, fg: Colors.success, label: 'Eligible' },
  not_eligible: { bg: Colors.dangerLight, fg: Colors.danger, label: 'Not Eligible' },
  incomplete: { bg: Colors.warningLight, fg: Colors.warning, label: 'Incomplete Info' },
  passed: { bg: Colors.successLight, fg: Colors.success, label: 'Passed' },
  failed: { bg: Colors.dangerLight, fg: Colors.danger, label: 'Failed' },
  missing: { bg: Colors.warningLight, fg: Colors.warning, label: 'Missing' },
  low: { bg: Colors.successLight, fg: Colors.success, label: 'Low Risk' },
  medium: { bg: Colors.warningLight, fg: Colors.warning, label: 'Medium Risk' },
  high: { bg: Colors.dangerLight, fg: Colors.danger, label: 'High Risk' },
  draft: { bg: Colors.surfaceAlt, fg: Colors.textSecondary, label: 'Draft' },
  submitted: { bg: Colors.primaryLight, fg: Colors.primary, label: 'Submitted' },
  under_review: { bg: Colors.accentLight, fg: Colors.warning, label: 'Under Review' },
  documents_required: { bg: Colors.warningLight, fg: Colors.warning, label: 'Docs Required' },
  resubmitted: { bg: Colors.secondaryLight, fg: Colors.secondary, label: 'Resubmitted' },
  approved: { bg: Colors.successLight, fg: Colors.success, label: 'Approved' },
  rejected: { bg: Colors.dangerLight, fg: Colors.danger, label: 'Rejected' },
  verified: { bg: Colors.successLight, fg: Colors.success, label: 'Verified' },
  flagged: { bg: Colors.dangerLight, fg: Colors.danger, label: 'Flagged' },
  needs_review: { bg: Colors.warningLight, fg: Colors.warning, label: 'Needs Review' },
  pending: { bg: Colors.surfaceAlt, fg: Colors.textSecondary, label: 'Pending' },
  demo_sample: { bg: Colors.accentLight, fg: Colors.warning, label: 'Demo Sample' },
  verified_official: { bg: Colors.secondaryLight, fg: Colors.secondary, label: 'Verified Official' },
};

export function StatusBadge({ status, customLabel }: { status: string; customLabel?: string }) {
  const cfg = BADGE_MAP[status] ?? {
    bg: Colors.surfaceAlt,
    fg: Colors.textSecondary,
    label: status.replace(/_/g, ' '),
  };
  return (
    <View style={[styles.badge, { backgroundColor: cfg.bg }]}>
      <Text style={[styles.badgeText, { color: cfg.fg }]}>{customLabel || cfg.label}</Text>
    </View>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label?: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <View>
      {label && (
        <View style={styles.progressHeader}>
          <Text style={Typography.caption}>{label}</Text>
          <Text style={[Typography.caption, { fontWeight: '700', color: Colors.primary }]}>
            {clamped}%
          </Text>
        </View>
      )}
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${clamped}%` }]} />
      </View>
    </View>
  );
}

export function LoadingState({ message = 'Loading...' }: { message?: string }) {
  return (
    <View style={styles.centerState}>
      <ActivityIndicator size="large" color={Colors.primary} />
      <Text style={[Typography.caption, { marginTop: Spacing.sm }]}>{message}</Text>
    </View>
  );
}

export function EmptyState({
  icon = 'document-text-outline',
  title,
  message,
  actionTitle,
  onAction,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  actionTitle?: string;
  onAction?: () => void;
}) {
  return (
    <Card style={styles.emptyCard}>
      <Ionicons name={icon} size={36} color={Colors.textMuted} />
      <Text style={[Typography.h3, { marginTop: Spacing.sm, textAlign: 'center' }]}>{title}</Text>
      <Text style={[Typography.caption, { marginTop: Spacing.xs, textAlign: 'center' }]}>
        {message}
      </Text>
      {actionTitle && onAction && (
        <Button title={actionTitle} onPress={onAction} style={{ marginTop: Spacing.md }} />
      )}
    </Card>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.errorBanner}>
      <Ionicons name="alert-circle" size={18} color={Colors.danger} />
      <Text style={styles.errorBannerText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: Spacing.sm,
  },
  backBtn: {
    padding: Spacing.xs,
    borderRadius: Radius.sm,
  },
  headerTitle: {
    ...Typography.h2,
  },
  headerSubtitle: {
    ...Typography.caption,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
    alignItems: 'center',
  },
  innerContent: {
    width: '100%',
    maxWidth: 920,
    gap: Spacing.md,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  button: {
    paddingVertical: 12,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  buttonOutline: {
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.text,
    backgroundColor: Colors.surface,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  inputError: {
    borderColor: Colors.danger,
  },
  errorText: {
    fontSize: 12,
    color: Colors.danger,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressTrack: {
    height: 8,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: Radius.pill,
  },
  centerState: {
    paddingVertical: Spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.dangerLight,
    padding: Spacing.md,
    borderRadius: Radius.sm,
  },
  errorBannerText: {
    flex: 1,
    color: Colors.danger,
    fontSize: 13,
    fontWeight: '500',
  },
});
