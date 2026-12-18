import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../constants/theme';

export default function AdminLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.secondary,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle: {
          borderTopColor: Colors.border,
          backgroundColor: Colors.surface,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Overview',
          tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="scholarships"
        options={{
          title: 'Scholarships',
          tabBarIcon: ({ color, size }) => <Ionicons name="school-outline" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="applications"
        options={{
          title: 'Reviews',
          tabBarIcon: ({ color, size }) => <Ionicons name="document-text-outline" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="students"
        options={{
          title: 'Students',
          tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="analytics"
        options={{
          title: 'Analytics',
          tabBarIcon: ({ color, size }) => <Ionicons name="bar-chart-outline" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="student-intelligence"
        options={{
          title: 'Intelligence',
          tabBarIcon: ({ color, size }) => <Ionicons name="sparkles-outline" size={size} color={String(color)} />,
        }}
      />

      <Tabs.Screen name="student/[id]" options={{ href: null }} />
      <Tabs.Screen name="scholarship-form" options={{ href: null }} />
      <Tabs.Screen name="application/[id]" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
    </Tabs>
  );
}
