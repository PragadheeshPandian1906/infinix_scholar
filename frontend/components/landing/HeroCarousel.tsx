import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';

const SLIDES = [
  {
    image: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1200&q=82',
    icon: 'trophy-outline',
    title: 'Celebrate every achievement',
    caption: 'Turn academic progress into scholarship opportunities.',
  },
  {
    image: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=82',
    icon: 'book-outline',
    title: 'Learn with purpose',
    caption: 'Keep your profile, documents, and applications organized.',
  },
  {
    image: 'https://images.unsplash.com/photo-1544717297-fa95b6ee9643?auto=format&fit=crop&w=1200&q=82',
    icon: 'ribbon-outline',
    title: 'Find the right opportunity',
    caption: 'Discover scholarships that align with your profile.',
  },
  {
    image: 'https://images.unsplash.com/photo-1498243691581-b145c3f54a5a?auto=format&fit=crop&w=1200&q=82',
    icon: 'school-outline',
    title: 'Plan your next step',
    caption: 'Check eligibility and track application progress clearly.',
  },
];

export default function HeroCarousel() {
  const { width } = useWindowDimensions();
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const pauseRef = useRef(false);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!pauseRef.current) setActive((value) => (value + 1) % SLIDES.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const goTo = (index: number) => setActive((index + SLIDES.length) % SLIDES.length);
  const slide = SLIDES[active];

  return (
    <View
      style={[styles.carousel, width < 760 && styles.carouselMobile]}
      onTouchStart={() => { pauseRef.current = true; }}
      onTouchEnd={() => { pauseRef.current = false; }}
    >
      {failed[active] ? (
        <View style={styles.fallback}>
          <Ionicons name={slide.icon as keyof typeof Ionicons.glyphMap} size={74} color={Colors.primary} />
          <Text style={styles.fallbackTitle}>{slide.title}</Text>
        </View>
      ) : (
        <Image
          source={{ uri: slide.image }}
          style={styles.image}
          resizeMode="cover"
          onError={() => setFailed((value) => ({ ...value, [active]: true }))}
        />
      )}
      <View style={styles.overlay}>
        <View style={styles.slideBadge}>
          <Ionicons name={slide.icon as keyof typeof Ionicons.glyphMap} size={16} color={Colors.white} />
        </View>
        <View style={styles.caption}>
          <Text style={styles.captionTitle}>{slide.title}</Text>
          <Text style={styles.captionText}>{slide.caption}</Text>
        </View>
      </View>
      <Pressable
        onPress={() => goTo(active - 1)}
        style={[styles.control, styles.controlLeft]}
        accessibilityLabel="Previous slide"
        onHoverIn={() => { pauseRef.current = true; }}
        onHoverOut={() => { pauseRef.current = false; }}
      >
        <Ionicons name="chevron-back" size={20} color={Colors.text} />
      </Pressable>
      <Pressable
        onPress={() => goTo(active + 1)}
        style={[styles.control, styles.controlRight]}
        accessibilityLabel="Next slide"
        onHoverIn={() => { pauseRef.current = true; }}
        onHoverOut={() => { pauseRef.current = false; }}
      >
        <Ionicons name="chevron-forward" size={20} color={Colors.text} />
      </Pressable>
      <View style={styles.dots}>
        {SLIDES.map((_, index) => (
          <Pressable
            key={index}
            onPress={() => goTo(index)}
            style={[styles.dot, active === index && styles.dotActive]}
            accessibilityLabel={`Go to slide ${index + 1}`}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  carousel: {
    width: '48%',
    height: 460,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: Colors.primaryLight,
  },
  carouselMobile: { width: '100%', height: 360 },
  image: { width: '100%', height: '100%' },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primaryLight,
  },
  fallbackTitle: { ...Typography.h3, color: Colors.primary, textAlign: 'center', marginHorizontal: Spacing.xl },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 112,
    padding: Spacing.lg,
    paddingRight: 52,
    backgroundColor: 'rgba(15,23,42,0.72)',
  },
  slideBadge: {
    position: 'absolute',
    right: Spacing.lg,
    top: Spacing.lg,
    width: 34,
    height: 34,
    borderRadius: Radius.pill,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: { gap: 4 },
  captionTitle: { color: Colors.white, fontSize: 18, fontWeight: '800' },
  captionText: { color: '#E2E8F0', fontSize: 13, lineHeight: 18, maxWidth: 380 },
  control: {
    position: 'absolute',
    top: '46%',
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlLeft: { left: Spacing.sm },
  controlRight: { right: Spacing.sm },
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 124,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.58)' },
  dotActive: { width: 22, backgroundColor: Colors.white },
});
