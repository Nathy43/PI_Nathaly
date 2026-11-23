import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

export function AnimatedSplashOverlay({ ready }: { ready: boolean }) {
  const [visible, setVisible] = useState(true);
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => undefined);
      Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setVisible(false);
      });
    }, 1000);
    return () => clearTimeout(timer);
  }, [opacity, ready]);

  if (!visible) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.splash, { opacity }]}>
      <View style={styles.bookMark}>
        <View style={[styles.page, styles.pageLeft]} />
        <View style={[styles.page, styles.pageRight]} />
        <View style={styles.spine} />
        <View style={styles.leaf} />
      </View>
      <Text style={styles.brand}>LivroFácil</Text>
      <ActivityIndicator size="small" color="#70BFAF" style={styles.loader} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  splash: { ...StyleSheet.absoluteFill, zIndex: 1000, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  bookMark: { width: 70, height: 50, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', marginBottom: 16 },
  page: { width: 29, height: 29, borderWidth: 2, borderColor: '#76C4B4', backgroundColor: '#F8FDFC' },
  pageLeft: { borderTopLeftRadius: 18, borderTopRightRadius: 4, transform: [{ skewY: '-7deg' }] },
  pageRight: { borderTopRightRadius: 18, borderTopLeftRadius: 4, transform: [{ skewY: '7deg' }] },
  spine: { position: 'absolute', width: 2, height: 30, backgroundColor: '#76C4B4', bottom: 0 },
  leaf: { position: 'absolute', width: 12, height: 20, borderTopLeftRadius: 14, borderBottomRightRadius: 14, backgroundColor: '#76C4B4', right: 11, top: 0, transform: [{ rotate: '18deg' }] },
  brand: { color: '#5CB6A5', fontSize: 29, fontWeight: '700' },
  loader: { marginTop: 28 },
});
