import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  ScreenContainer,
  StatusBadge,
} from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { Scholarship } from '../../types';

const CATEGORIES = ['All', 'Merit-Based', 'Need-Based', 'Sports', 'STEM & Research', 'Research & Innovation'];

export default function DiscoverScreen() {
  const [scholarships, setScholarships] = useState<Scholarship[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [minAmount, setMinAmount] = useState('');
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadScholarships = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (category !== 'All') params.set('category', category);
      if (minAmount.trim()) params.set('minAmount', minAmount.trim());
      if (eligibleOnly) params.set('eligibleOnly', 'true');

      const data = await apiRequest<Scholarship[]>(`/api/scholarships?${params.toString()}`);
      setScholarships(savedOnly ? data.filter((s) => s.is_saved) : data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load scholarships');
    } finally {
      setLoading(false);
    }
  }, [category, eligibleOnly, minAmount, savedOnly, search]);

  useEffect(() => {
    loadScholarships();
  }, [loadScholarships]);

  const toggleSave = async (sch: Scholarship) => {
    try {
      await apiRequest(`/api/scholarships/${sch.id}/save`, {
        method: sch.is_saved ? 'DELETE' : 'POST',
      });
      setScholarships((prev) =>
        prev.map((item) => (item.id === sch.id ? { ...item, is_saved: !sch.is_saved } : item)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update bookmark');
    }
  };

  return (
    <ScreenContainer title="Discover Scholarships" subtitle="Search, filter & check eligibility">
      <ErrorBanner message={error} />

      <Card>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={Colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by scholarship name or provider..."
            placeholderTextColor={Colors.textMuted}
            style={styles.searchInput}
            returnKeyType="search"
            onSubmitEditing={loadScholarships}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {CATEGORIES.map((cat) => (
            <Pressable
              key={cat}
              onPress={() => setCategory(cat)}
              style={[styles.chip, category === cat && styles.chipActive]}
            >
              <Text style={[styles.chipText, category === cat && styles.chipTextActive]}>{cat}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.filterRow}>
          <TextInput
            value={minAmount}
            onChangeText={setMinAmount}
            placeholder="Min Award (₹)"
            keyboardType="numeric"
            placeholderTextColor={Colors.textMuted}
            style={styles.minInput}
          />
          <Pressable
            onPress={() => setEligibleOnly((v) => !v)}
            style={[styles.chip, eligibleOnly && styles.chipActive]}
          >
            <Text style={[styles.chipText, eligibleOnly && styles.chipTextActive]}>Eligible Only</Text>
          </Pressable>
          <Pressable
            onPress={() => setSavedOnly((v) => !v)}
            style={[styles.chip, savedOnly && styles.chipActive]}
          >
            <Text style={[styles.chipText, savedOnly && styles.chipTextActive]}>Saved</Text>
          </Pressable>
        </View>
      </Card>

      {loading ? (
        <LoadingState message="Fetching scholarships..." />
      ) : scholarships.length === 0 ? (
        <EmptyState
          icon="search-outline"
          title="No scholarships match your filters"
          message="Try clearing filters or updating your profile criteria."
        />
      ) : (
        scholarships.map((sch) => (
          <Card key={sch.id}>
            <Pressable onPress={() => router.push(`/(student)/scholarship/${sch.id}`)}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.badgeRow}>
                    <StatusBadge status={sch.data_source} />
                    {sch.eligibility_status && <StatusBadge status={sch.eligibility_status} />}
                  </View>
                  <Text style={Typography.h3}>{sch.name}</Text>
                  <Text style={Typography.caption}>{sch.provider} · {sch.category}</Text>
                </View>
                <Pressable onPress={() => toggleSave(sch)} style={{ padding: 6 }}>
                  <Ionicons
                    name={sch.is_saved ? 'bookmark' : 'bookmark-outline'}
                    size={22}
                    color={Colors.primary}
                  />
                </Pressable>
              </View>
              <Text style={[Typography.body, { marginTop: Spacing.sm }]} numberOfLines={2}>
                {sch.description}
              </Text>
              <View style={styles.metaRow}>
                <Text style={styles.amount}>₹{Number(sch.award_amount).toLocaleString('en-IN')}</Text>
                <Text style={Typography.caption}>Deadline: {sch.deadline}</Text>
              </View>
            </Pressable>
          </Card>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md,
    height: 44,
  },
  searchInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
  },
  chipsRow: {
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  minInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    fontSize: 13,
    minWidth: 120,
    color: Colors.text,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.white,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  amount: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.secondary,
  },
});
