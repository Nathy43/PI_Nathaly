import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { exchangeGoogleOAuthCode } from '@/lib/google-oauth';

export default function AuthCallbackScreen() {
  const params = useLocalSearchParams<{ code?: string | string[]; error?: string | string[]; error_description?: string | string[] }>();
  const code = typeof params.code === 'string' ? params.code : null;
  const oauthError = typeof params.error_description === 'string' ? params.error_description : typeof params.error === 'string' ? params.error : null;
  const [exchangeFailed, setExchangeFailed] = useState(false);
  const message = oauthError
    ? oauthError.toLowerCase().includes('access_denied')
      ? 'Login cancelado. Voc\u00ea pode voltar e tentar novamente.'
      : 'N\u00e3o foi poss\u00edvel concluir o login com Google. Tente novamente.'
    : !code
      ? 'O retorno do Google veio incompleto. Volte ao login e tente novamente.'
      : exchangeFailed
        ? 'N\u00e3o foi poss\u00edvel validar o retorno do Google. Volte ao login e tente novamente.'
        : 'Concluindo seu acesso...';

  useEffect(() => {
    if (oauthError || !code) return;
    let active = true;
    exchangeGoogleOAuthCode(code)
      .then(() => { if (active) router.replace('/'); })
      .catch(() => { if (active) setExchangeFailed(true); });
    return () => { active = false; };
  }, [code, oauthError]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.title}>LivroF\u00e1cil</Text>
        <Text style={styles.message}>{message}</Text>
        {message !== 'Concluindo seu acesso...' && (
          <TouchableOpacity accessibilityRole='button' onPress={() => router.replace('/')}>
            <Text style={styles.link}>Voltar ao login</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F6FAF8' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { color: '#499987', fontSize: 28, fontWeight: '800' },
  message: { color: '#52665E', fontSize: 15, marginTop: 12, textAlign: 'center' },
  link: { color: '#398A78', fontSize: 15, fontWeight: '600', marginTop: 20 },
});