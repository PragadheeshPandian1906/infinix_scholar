import React, { useRef } from 'react';
import { Platform, Pressable, ScrollView, ScrollViewInstance, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import LandingNavbar from '../components/landing/LandingNavbar';
import HeroCarousel from '../components/landing/HeroCarousel';
import { Colors, Radius, Spacing, Typography } from '../constants/theme';
import { useAuth } from '../hooks/useAuth';

type SectionKey = 'home' | 'features' | 'how' | 'about';

const FEATURES: Array<{
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
}> = [
  {
    icon: 'search-outline',
    title: 'Smart Scholarship Discovery',
    description: 'Explore scholarships by category, award amount, and academic requirements.',
  },
  {
    icon: 'sparkles-outline',
    title: 'Personalized Recommendations',
    description: 'Use the platform recommendation system to discover relevant opportunities.',
  },
  {
    icon: 'checkmark-done-outline',
    title: 'Eligibility Assessment',
    description: 'Understand exact eligibility criteria and missing profile information.',
  },
  {
    icon: 'document-text-outline',
    title: 'Document Management',
    description: 'Upload, organize, and submit required scholarship documents securely.',
  },
  {
    icon: 'clipboard-outline',
    title: 'Application Tracking',
    description: 'Monitor application statuses and document requests in one place.',
  },
  {
    icon: 'person-outline',
    title: 'Student Profile Management',
    description: 'Maintain academic, financial, achievement, and additional information.',
  },
];

const STEPS: Array<{
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
}> = [
  {
    icon: 'person-add-outline',
    title: 'Create Your Profile',
    description: 'Enter your academic and personal information.',
  },
  {
    icon: 'search-outline',
    title: 'Discover Opportunities',
    description: 'Explore scholarships matching your profile.',
  },
  {
    icon: 'shield-checkmark-outline',
    title: 'Check Eligibility',
    description: 'Review requirements and eligibility explanations.',
  },
  {
    icon: 'paper-plane-outline',
    title: 'Apply and Track',
    description: 'Submit applications and monitor their progress.',
  },
];

export default function LandingPage() {
  const { width } = useWindowDimensions();
  const { session, profile } = useAuth();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const sectionY = useRef<Record<SectionKey, number>>({
    home: 0,
    features: 0,
    how: 0,
    about: 0,
  });
  const isWide = width >= 900;
  const isAuthenticated = Boolean(session && profile);

  const navigateSection = (key: SectionKey) => {
    scrollRef.current?.scrollTo({ y: sectionY.current[key], animated: true });
  };

  const openAccount = () => {
    if (isAuthenticated) {
      router.replace(profile?.role === 'admin' ? '/(admin)' : '/(student)');
    } else {
      router.push('/(auth)/login');
    }
  };

  const getStarted = () => {
    if (isAuthenticated) {
      router.replace(profile?.role === 'admin' ? '/(admin)' : '/(student)');
    } else {
      router.push('/onboarding');
    }
  };

  return (
    <View style={styles.page}>
      <View style={[styles.navWrap, Platform.OS === 'web' && ({ position: 'sticky', top: 0 } as any)]}>
        <LandingNavbar
          onNavigate={navigateSection}
          isAuthenticated={isAuthenticated}
          profileRole={profile?.role}
        />
      </View>

      <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View
          style={[styles.hero, isWide ? styles.heroWide : styles.heroMobile]}
          onLayout={(event) => { sectionY.current.home = event.nativeEvent.layout.y; }}
        >
          <View style={styles.heroCopy}>
            <View style={styles.badge}>
              <View style={styles.badgeDot} />
              <Text style={styles.badgeText}>Your Future Starts Here</Text>
            </View>
            <Text style={[styles.heroTitle, width < 620 && styles.heroTitleMobile]}>
              Discover Scholarships.{'\n'}
              <Text style={styles.heroTitleAccent}>Unlock Your Potential.</Text>
            </Text>
            <Text style={styles.heroDescription}>
              Find scholarships that match your academic profile, understand eligibility requirements,
              and manage applications with confidence—all in one place.
            </Text>
            <View style={[styles.heroActions, width < 620 && styles.heroActionsMobile]}>
              <Pressable
                onPress={getStarted}
                style={[styles.primaryButton, width < 620 && styles.fullButton]}
              >
                <Text style={styles.primaryButtonText}>{isAuthenticated ? 'Open Dashboard' : 'Explore Scholarships'}</Text>
                <Ionicons name="arrow-forward" size={18} color={Colors.white} />
              </Pressable>
              <Pressable
                onPress={openAccount}
                style={[styles.secondaryButton, width < 620 && styles.fullButton]}
              >
                <Text style={styles.secondaryButtonText}>{isAuthenticated ? 'Go to App' : 'Get Started'}</Text>
              </Pressable>
            </View>
          </View>
          <HeroCarousel />
        </View>

        <View style={styles.highlights}>
          {[
            ['search-outline', 'Scholarship Discovery', 'Explore opportunities'],
            ['sparkles-outline', 'Personalized Recommendations', 'Match your profile'],
            ['clipboard-outline', 'Application Tracking', 'Monitor progress'],
            ['shield-checkmark-outline', 'Centralized Management', 'Documents and eligibility'],
          ].map(([icon, title, description]) => (
            <View
              key={title}
              style={[
                styles.highlight,
                width >= 900
                  ? styles.highlightWide
                  : width >= 620
                    ? styles.highlightTablet
                    : styles.highlightMobileFull,
              ]}
            >
              <View style={styles.highlightIcon}>
                <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={20} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.highlightTitle}>{title}</Text>
                <Text style={Typography.caption}>{description}</Text>
              </View>
            </View>
          ))}
        </View>

        <View
          style={styles.section}
          onLayout={(event) => { sectionY.current.features = event.nativeEvent.layout.y; }}
        >
          <View style={styles.sectionHeading}>
            <Text style={styles.eyebrow}>PLATFORM FEATURES</Text>
            <Text style={styles.sectionTitle}>Everything You Need to Find the Right Scholarship</Text>
            <Text style={styles.sectionSubtitle}>
              Move from discovery to application with one consistent student workspace.
            </Text>
          </View>
          <View style={styles.featureGrid}>
            {FEATURES.map((feature) => (
              <View
                key={feature.title}
                style={[
                  styles.featureCard,
                  Platform.OS === 'web' && ({ transition: 'transform 160ms ease, box-shadow 160ms ease' } as any),
                  width >= 900 ? styles.featureCardWide : width >= 620 ? styles.featureCardTablet : styles.featureCardMobile,
                ]}
              >
                <View style={styles.featureIcon}>
                  <Ionicons name={feature.icon} size={24} color={Colors.primary} />
                </View>
                <Text style={styles.featureTitle}>{feature.title}</Text>
                <Text style={styles.featureDescription}>{feature.description}</Text>
              </View>
            ))}
          </View>
        </View>

        <View
          style={[styles.section, styles.howSection]}
          onLayout={(event) => { sectionY.current.how = event.nativeEvent.layout.y; }}
        >
          <View style={styles.sectionHeading}>
            <Text style={styles.eyebrow}>HOW IT WORKS</Text>
            <Text style={styles.sectionTitle}>A clear path from profile to application</Text>
          </View>
          <View style={[styles.steps, isWide ? styles.stepsWide : styles.stepsMobile]}>
            {STEPS.map((step, index) => (
              <View key={step.title} style={styles.step}>
                <View style={styles.stepNumber}>{index + 1}</View>
                <View style={styles.stepIcon}>
                  <Ionicons name={step.icon} size={26} color={Colors.primary} />
                </View>
                <Text style={styles.stepTitle}>{step.title}</Text>
                <Text style={styles.stepDescription}>{step.description}</Text>
                {index < STEPS.length - 1 && isWide && <View style={styles.stepLine} />}
              </View>
            ))}
          </View>
        </View>

        <View
          style={[styles.section, styles.aboutSection, width < 900 && styles.aboutMobile]}
          onLayout={(event) => { sectionY.current.about = event.nativeEvent.layout.y; }}
        >
          <View style={[styles.aboutVisual, width < 900 && styles.aboutVisualMobile]}>
            <View style={styles.aboutCircle}>
              <Ionicons name="school" size={54} color={Colors.primary} />
            </View>
            <View style={[styles.aboutMiniCard, styles.aboutMiniCardTop]}>
              <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
              <Text style={styles.aboutMiniText}>Eligibility guidance</Text>
            </View>
            <View style={[styles.aboutMiniCard, styles.aboutMiniCardBottom]}>
              <Ionicons name="document-attach" size={18} color={Colors.secondary} />
              <Text style={styles.aboutMiniText}>Organized documents</Text>
            </View>
          </View>
          <View style={styles.aboutCopy}>
            <Text style={styles.eyebrow}>ABOUT SCHOLARAI</Text>
            <Text style={styles.sectionTitle}>Built to make scholarship decisions clearer</Text>
            <Text style={styles.aboutText}>
              ScholarAI brings scholarship discovery, eligibility checks, document management,
              application tracking, and profile information into a single platform for students
              and administrators.
            </Text>
          </View>
        </View>

        <View style={[styles.cta, width < 620 && styles.ctaMobile]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.ctaTitle}>Your Next Opportunity Could Be One Click Away.</Text>
            <Text style={styles.ctaDescription}>
              Start exploring scholarship opportunities and take the next step toward your academic goals.
            </Text>
          </View>
          <View style={[styles.ctaActions, width < 620 && styles.ctaActionsMobile]}>
            <Pressable onPress={getStarted} style={[styles.ctaPrimary, width < 620 && styles.fullButton]}>
              <Text style={styles.primaryButtonText}>{isAuthenticated ? 'Open App' : 'Get Started'}</Text>
            </Pressable>
            <Pressable onPress={openAccount} style={[styles.ctaSecondary, width < 620 && styles.fullButton]}>
              <Text style={styles.ctaSecondaryText}>{isAuthenticated ? 'Dashboard' : 'Sign In'}</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.footerBrand}>
            <View style={styles.footerBrandRow}>
              <View style={styles.footerLogo}>
                <Ionicons name="school" size={20} color={Colors.white} />
              </View>
              <Text style={styles.brandText}>ScholarAI</Text>
            </View>
            <Text style={styles.footerDescription}>
              A centralized platform for scholarship discovery and application management.
            </Text>
          </View>
          <View style={styles.footerLinks}>
            <View style={styles.footerColumn}>
              <Text style={styles.footerHeading}>Navigate</Text>
              <Pressable onPress={() => navigateSection('home')}><Text style={styles.footerLink}>Home</Text></Pressable>
              <Pressable onPress={() => navigateSection('features')}><Text style={styles.footerLink}>Features</Text></Pressable>
              <Pressable onPress={() => navigateSection('how')}><Text style={styles.footerLink}>How It Works</Text></Pressable>
            </View>
            <View style={styles.footerColumn}>
              <Text style={styles.footerHeading}>Account</Text>
              <Pressable onPress={openAccount}><Text style={styles.footerLink}>{isAuthenticated ? 'Dashboard' : 'Sign In'}</Text></Pressable>
              <Pressable onPress={getStarted}><Text style={styles.footerLink}>{isAuthenticated ? 'Open App' : 'Get Started'}</Text></Pressable>
            </View>
          </View>
          <View style={styles.footerBottom}>
            <Text style={styles.copyright}>© {new Date().getFullYear()} ScholarAI</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: Colors.background },
  navWrap: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    backgroundColor: 'rgba(248,250,252,0.96)',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    zIndex: 20,
  },
  scroll: { flex: 1 },
  scrollContent: { alignItems: 'center', paddingBottom: 0 },
  hero: {
    width: '100%',
    maxWidth: 1180,
    minHeight: 520,
  },
  heroWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xxl,
    paddingVertical: 48,
  },
  heroMobile: {
    flexDirection: 'column',
    gap: Spacing.xl,
    paddingVertical: Spacing.xl,
  },
  heroCopy: { flex: 1, minWidth: 320, gap: Spacing.lg },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#D8E3F2',
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  badgeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.secondary },
  badgeText: { color: Colors.primary, fontSize: 12, fontWeight: '700' },
  heroTitle: { maxWidth: 620, color: Colors.text, fontSize: 52, lineHeight: 58, fontWeight: '800' },
  heroTitleMobile: { fontSize: 38, lineHeight: 44 },
  heroTitleAccent: { color: Colors.primary },
  heroDescription: {
    maxWidth: 560,
    color: Colors.textSecondary,
    fontSize: 17,
    lineHeight: 26,
  },
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  heroActionsMobile: { flexDirection: 'column', alignItems: 'stretch' },
  primaryButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
  },
  primaryButtonText: { color: Colors.white, fontSize: 15, fontWeight: '700' },
  secondaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.xl,
  },
  secondaryButtonText: { color: Colors.primary, fontSize: 15, fontWeight: '700' },
  fullButton: { width: '100%' },
  highlights: {
    width: '100%',
    maxWidth: 1180,
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  highlight: {
    minHeight: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
  },
  highlightWide: { width: '25%', borderRightWidth: 1, borderRightColor: Colors.border },
  highlightTablet: { width: '50%', borderBottomWidth: 1, borderBottomColor: Colors.border },
  highlightMobileFull: { width: '100%', borderBottomWidth: 1, borderBottomColor: Colors.border },
  highlightIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlightTitle: { color: Colors.text, fontSize: 13, fontWeight: '700', marginBottom: 2 },
  section: {
    width: '100%',
    maxWidth: 1180,
    paddingVertical: 72,
  },
  sectionHeading: { maxWidth: 680, alignSelf: 'center', alignItems: 'center', marginBottom: Spacing.xl },
  eyebrow: {
    color: Colors.primary,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    color: Colors.text,
    fontSize: 34,
    lineHeight: 42,
    fontWeight: '800',
    textAlign: 'center',
  },
  sectionSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  featureCard: {
    minHeight: 210,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.xl,
  },
  featureCardWide: { width: '31.8%' },
  featureCardTablet: { width: '48%' },
  featureCardMobile: { width: '100%' },
  featureIcon: {
    width: 48,
    height: 48,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  featureTitle: { color: Colors.text, fontSize: 17, fontWeight: '800', marginBottom: Spacing.sm },
  featureDescription: { color: Colors.textSecondary, fontSize: 14, lineHeight: 21 },
  howSection: { maxWidth: 1180, borderTopWidth: 1, borderTopColor: Colors.border },
  steps: { width: '100%', flexDirection: 'row', gap: Spacing.xl },
  stepsWide: { justifyContent: 'space-between' },
  stepsMobile: { flexDirection: 'column' },
  step: {
    flex: 1,
    minHeight: 220,
    alignItems: 'center',
    position: 'relative',
  },
  stepNumber: {
    position: 'absolute',
    top: -6,
    right: '20%',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    color: Colors.white,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 12,
    fontWeight: '800',
  },
  stepIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  stepTitle: { color: Colors.text, fontSize: 16, fontWeight: '800', textAlign: 'center', marginBottom: Spacing.xs },
  stepDescription: { color: Colors.textSecondary, fontSize: 13, lineHeight: 20, textAlign: 'center', maxWidth: 220 },
  stepLine: {
    position: 'absolute',
    top: 36,
    left: '72%',
    width: '56%',
    height: 1,
    backgroundColor: Colors.border,
  },
  aboutSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 56,
  },
  aboutMobile: { flexDirection: 'column', alignItems: 'stretch' },
  aboutVisual: {
    width: '42%',
    minHeight: 360,
    borderRadius: 24,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutVisualMobile: { width: '100%' },
  aboutCircle: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: Colors.surface,
    borderWidth: 12,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutMiniCard: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
  },
  aboutMiniCardTop: { right: -24, top: 54 },
  aboutMiniCardBottom: { left: -24, bottom: 54 },
  aboutMiniText: { color: Colors.text, fontSize: 12, fontWeight: '700' },
  aboutCopy: { flex: 1, gap: Spacing.sm },
  aboutText: { color: Colors.textSecondary, fontSize: 16, lineHeight: 25, marginTop: Spacing.sm },
  cta: {
    width: '100%',
    maxWidth: 1180,
    minHeight: 220,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xl,
    borderRadius: 20,
    backgroundColor: Colors.primary,
    padding: 48,
    marginBottom: 72,
  },
  ctaMobile: { flexDirection: 'column', alignItems: 'stretch', padding: Spacing.xl },
  ctaTitle: { maxWidth: 620, color: Colors.white, fontSize: 32, lineHeight: 40, fontWeight: '800' },
  ctaDescription: { maxWidth: 620, color: '#DDE7FF', fontSize: 15, lineHeight: 22, marginTop: Spacing.sm },
  ctaActions: { flexDirection: 'row', gap: Spacing.sm },
  ctaActionsMobile: { width: '100%', flexDirection: 'column' },
  ctaPrimary: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    backgroundColor: Colors.white,
    paddingHorizontal: 20,
  },
  ctaSecondary: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    paddingHorizontal: 20,
  },
  ctaSecondaryText: { color: Colors.white, fontSize: 15, fontWeight: '700' },
  footer: {
    width: '100%',
    maxWidth: 1180,
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 48,
  },
  footerBrand: { width: '55%', gap: Spacing.sm },
  footerBrandRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  footerLogo: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { color: Colors.text, fontSize: 19, fontWeight: '800' },
  footerDescription: { maxWidth: 360, color: Colors.textSecondary, fontSize: 13, lineHeight: 20 },
  footerLinks: { width: '45%', flexDirection: 'row', gap: 48 },
  footerColumn: { gap: 8 },
  footerHeading: { color: Colors.text, fontSize: 13, fontWeight: '800', marginBottom: 4 },
  footerLink: { color: Colors.textSecondary, fontSize: 13 },
  footerBottom: {
    width: '100%',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    marginTop: 40,
    paddingVertical: 20,
  },
  copyright: { color: Colors.textMuted, fontSize: 12 },
});
