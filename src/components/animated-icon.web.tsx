import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { Keyframe, Easing } from 'react-native-reanimated';

import classes from './animated-icon.module.css';
const DURATION = 300;

export function AnimatedSplashOverlay({ ready }: { ready: boolean }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => setVisible(false), 1500);
    return () => clearTimeout(timer);
  }, [ready]);

  if (!visible) return null;
  return (
    <View style={splashStyles.overlay} pointerEvents="none">
      <View style={splashStyles.topOrb} />
      <View style={splashStyles.bottomOrb} />
      <View style={splashStyles.markCard}>
        <View style={splashStyles.bookMark}>
          <View style={[splashStyles.page, splashStyles.pageLeft]} />
          <View style={[splashStyles.page, splashStyles.pageRight]} />
          <View style={splashStyles.spine} />
          <View style={splashStyles.leaf} />
        </View>
      </View>
      <Text style={splashStyles.brand}>LivroFácil</Text>
      <Text style={splashStyles.tagline}>Sua próxima história começa aqui.</Text>
      <View style={splashStyles.loading}>
        <ActivityIndicator size="small" color="#4A9C88" />
        <Text style={splashStyles.loadingText}>Preparando sua biblioteca</Text>
      </View>
    </View>
  );
}

const splashStyles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 1000, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6FAF8' },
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

const keyframe = new Keyframe({
  0: {
    transform: [{ scale: 0 }],
  },
  60: {
    transform: [{ scale: 1.2 }],
    easing: Easing.elastic(1.2),
  },
  100: {
    transform: [{ scale: 1 }],
    easing: Easing.elastic(1.2),
  },
});

const logoKeyframe = new Keyframe({
  0: {
    opacity: 0,
  },
  60: {
    transform: [{ scale: 1.2 }],
    opacity: 0,
    easing: Easing.elastic(1.2),
  },
  100: {
    transform: [{ scale: 1 }],
    opacity: 1,
    easing: Easing.elastic(1.2),
  },
});

const glowKeyframe = new Keyframe({
  0: {
    transform: [{ rotateZ: '-180deg' }, { scale: 0.8 }],
    opacity: 0,
  },
  [DURATION / 1000]: {
    transform: [{ rotateZ: '0deg' }, { scale: 1 }],
    opacity: 1,
    easing: Easing.elastic(0.7),
  },
  100: {
    transform: [{ rotateZ: '7200deg' }],
  },
});

export function AnimatedIcon() {
  return (
    <View style={styles.iconContainer}>
      <Animated.View entering={glowKeyframe.duration(60 * 1000 * 4)} style={styles.glow}>
        <Image style={styles.glow} source={require('@/assets/images/logo-glow.png')} />
      </Animated.View>

      <Animated.View style={styles.background} entering={keyframe.duration(DURATION)}>
        <div className={classes.expoLogoBackground} />
      </Animated.View>

      <Animated.View style={styles.imageContainer} entering={logoKeyframe.duration(DURATION)}>
        <Image style={styles.image} source={require('@/assets/images/expo-logo.png')} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    width: '100%',
    zIndex: 1000,
    position: 'absolute',
    top: 128 / 2 + 138,
  },
  imageContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  glow: {
    width: 201,
    height: 201,
    position: 'absolute',
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 128,
    height: 128,
  },
  image: {
    position: 'absolute',
    width: 76,
    height: 71,
  },
  background: {
    width: 128,
    height: 128,
    position: 'absolute',
  },
});
