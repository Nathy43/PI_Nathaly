import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

export function AnimatedSplashOverlay({ ready }: { ready: boolean }) {
  const [visible, setVisible] = useState(true);
  const [opacity] = useState(() => new Animated.Value(1));
  const [markOpacity] = useState(() => new Animated.Value(0));
  const [markScale] = useState(() => new Animated.Value(0.82));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(markOpacity, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.spring(markScale, { toValue: 1, damping: 12, stiffness: 150, useNativeDriver: true }),
    ]).start();
  }, [markOpacity, markScale]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => undefined);
      Animated.timing(opacity, { toValue: 0, duration: 360, easing: Easing.out(Easing.ease), useNativeDriver: true }).start(({ finished }) => {
        if (finished) setVisible(false);
      });
    }, 1100);
    return () => clearTimeout(timer);
  }, [opacity, ready]);

  if (!visible) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.splash, { opacity }]}>
      <View style={styles.topOrb} />
      <View style={styles.bottomOrb} />
      <Animated.View style={[styles.markCard, { opacity: markOpacity, transform: [{ scale: markScale }] }]}>
        <View style={styles.bookMark}>
          <View style={[styles.page, styles.pageLeft]} />
          <View style={[styles.page, styles.pageRight]} />
          <View style={styles.spine} />
          <View style={styles.leaf} />
        </View>
      </Animated.View>
      <Text style={styles.brand}>LivroFácil</Text>
      <Text style={styles.tagline}>Sua próxima história começa aqui.</Text>
      <View style={styles.loading}>
        <ActivityIndicator size="small" color="#4A9C88" />
        <Text style={styles.loadingText}>Preparando sua biblioteca</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  splash: { ...StyleSheet.absoluteFill, zIndex: 1000, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6FAF8' },
  topOrb: { position: 'absolute', width: 250, height: 250, borderRadius: 125, top: -135, right: -95, backgroundColor: '#E5F3ED' },
  bottomOrb: { position: 'absolute', width: 300, height: 300, borderRadius: 150, bottom: -205, left: -140, backgroundColor: '#EAF5F0' },
  markCard: { width: 104, height: 104, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', marginBottom: 22, shadowColor: '#286D5D', shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: 9 }, elevation: 4 },
  bookMark: { width: 70, height: 50, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  page: { width: 29, height: 29, borderWidth: 2, borderColor: '#55A18E', backgroundColor: '#F8FDFC' },
  pageLeft: { borderTopLeftRadius: 18, borderTopRightRadius: 4, transform: [{ skewY: '-7deg' }] },
  pageRight: { borderTopRightRadius: 18, borderTopLeftRadius: 4, transform: [{ skewY: '7deg' }] },
  spine: { position: 'absolute', width: 2, height: 30, backgroundColor: '#55A18E', bottom: 0 },
  leaf: { position: 'absolute', width: 12, height: 20, borderTopLeftRadius: 14, borderBottomRightRadius: 14, backgroundColor: '#55A18E', right: 11, top: 0, transform: [{ rotate: '18deg' }] },
  brand: { color: '#388A78', fontSize: 31, fontWeight: '800', letterSpacing: -0.5 },
  tagline: { color: '#72877F', fontSize: 13, marginTop: 7 },
  loading: { position: 'absolute', bottom: 58, flexDirection: 'row', alignItems: 'center', gap: 10 },
  loadingText: { color: '#81938C', fontSize: 11, letterSpacing: 0.2 },
});
