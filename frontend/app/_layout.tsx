import React, { useEffect } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../hooks/useAuth';

function RouteGuard() {
  const { session, profile, loading } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (loading) return;

    const first = segments[0];
    const inAuthGroup = first === '(auth)' || first === 'onboarding' || first === undefined;

    if (!session || !profile) {
      if (first === '(student)' || first === '(admin)') {
        router.replace('/(auth)/login');
      }
      return;
    }

    if (profile.role === 'admin' && (first === '(student)' || inAuthGroup)) {
      router.replace('/(admin)');
    } else if (profile.role === 'student' && (first === '(admin)' || inAuthGroup)) {
      router.replace('/(student)');
    }
  }, [loading, profile, segments, session]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(student)" />
      <Stack.Screen name="(admin)" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <RouteGuard />
    </AuthProvider>
  );
}
