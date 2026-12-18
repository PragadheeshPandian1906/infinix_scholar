import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';

interface LandingNavbarProps {
  onNavigate: (section: 'home' | 'features' | 'how' | 'about') => void;
  profileRole?: 'student' | 'admin';
  isAuthenticated: boolean;
}

export default function LandingNavbar({ onNavigate, profileRole, isAuthenticated }: LandingNavbarProps) {
  const { width } = useWindowDimensions();
  const [menuOpen, setMenuOpen] = useState(false);
  const mobile = width < 760;

  const openAccount = () => {
    if (isAuthenticated) {
      router.replace(profileRole === 'admin' ? '/(admin)' : '/(student)');
    } else {
      router.push('/(auth)/login');
    }
  };

  const getStarted = () => {
    if (isAuthenticated) {
      router.replace(profileRole === 'admin' ? '/(admin)' : '/(student)');
    } else {
      router.push('/onboarding');
    }
  };

  const links: Array<{ label: string; key: 'home' | 'features' | 'how' | 'about' }> = [
    { label: 'Home', key: 'home' },
    { label: 'Features', key: 'features' },
    { label: 'How It Works', key: 'how' },
    { label: 'About', key: 'about' },
  ];

  const navigateLink = (key: 'home' | 'features' | 'how' | 'about') => {
    setMenuOpen(false);
    onNavigate(key);
  };

  return (
    <View style={styles.header}>
      <Pressable style={styles.brand} onPress={() => navigateLink('home')} accessibilityLabel="ScholarAI home">
        <View style={styles.logo}>
          <Ionicons name="school" size={22} color={Colors.white} />
        </View>
        <Text style={styles.brandText}>ScholarAI</Text>
      </Pressable>

      {!mobile ? (
        <>
          <View style={styles.links}>
            {links.map((link) => (
              <Pressable key={link.key} onPress={() => navigateLink(link.key)} style={styles.linkButton}>
                <Text style={styles.linkText}>{link.label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.actions}>
            <Pressable onPress={openAccount} style={styles.signInButton}>
              <Text style={styles.signInText}>{isAuthenticated ? 'Dashboard' : 'Sign In'}</Text>
            </Pressable>
            <Pressable onPress={getStarted} style={styles.startButton}>
              <Text style={styles.startText}>{isAuthenticated ? 'Open App' : 'Get Started'}</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Pressable
          onPress={() => setMenuOpen(true)}
          style={styles.menuButton}
          accessibilityRole="button"
          accessibilityLabel="Open navigation menu"
        >
          <Ionicons name="menu" size={24} color={Colors.text} />
        </Pressable>
      )}

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setMenuOpen(false)}>
          <View style={styles.mobileMenu}>
            <View style={styles.mobileMenuHeader}>
              <Text style={Typography.h3}>ScholarAI</Text>
              <Pressable onPress={() => setMenuOpen(false)} accessibilityLabel="Close navigation menu">
                <Ionicons name="close" size={24} color={Colors.text} />
              </Pressable>
            </View>
            {links.map((link) => (
              <Pressable key={link.key} onPress={() => navigateLink(link.key)} style={styles.mobileLink}>
                <Text style={styles.mobileLinkText}>{link.label}</Text>
                <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
              </Pressable>
            ))}
            <Pressable onPress={() => { setMenuOpen(false); openAccount(); }} style={styles.mobileActionOutline}>
              <Text style={styles.signInText}>{isAuthenticated ? 'Dashboard' : 'Sign In'}</Text>
            </Pressable>
            <Pressable onPress={() => { setMenuOpen(false); getStarted(); }} style={styles.mobileActionPrimary}>
              <Text style={styles.startText}>{isAuthenticated ? 'Open App' : 'Get Started'}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    width: '100%',
    maxWidth: 1180,
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  logo: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { fontSize: 20, fontWeight: '800', color: Colors.text },
  links: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xl },
  linkButton: { paddingVertical: 10 },
  linkText: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  signInButton: {
    height: 42,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInText: { color: Colors.primary, fontSize: 14, fontWeight: '700' },
  startButton: {
    height: 42,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startText: { color: Colors.white, fontSize: 14, fontWeight: '700' },
  menuButton: {
    width: 42,
    height: 42,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)', alignItems: 'flex-end' },
  mobileMenu: {
    width: '82%',
    maxWidth: 360,
    height: '100%',
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
  },
  mobileMenuHeader: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mobileLink: {
    height: 52,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mobileLinkText: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  mobileActionOutline: {
    height: 44,
    marginTop: Spacing.lg,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileActionPrimary: {
    height: 44,
    marginTop: Spacing.sm,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
