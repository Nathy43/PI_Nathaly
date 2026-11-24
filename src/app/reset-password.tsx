import { useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { meetsPasswordRequirements } from '@/lib/password-rules';

export default function ResetPasswordScreen() {
  const url = Linking.useLinkingURL();
  const [checkingLink, setCheckingLink] = useState(true);
  const [validLink, setValidLink] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saved, setSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!url) return;
    let active = true;

    const validateLink = async () => {
      setCheckingLink(true);
      try {
        const parsed = new URL(url);
        const fragment = new URLSearchParams(parsed.hash.replace(/^#/, ''));
        const code = parsed.searchParams.get('code');
        const accessToken = fragment.get('access_token') ?? parsed.searchParams.get('access_token');
        const refreshToken = fragment.get('refresh_token') ?? parsed.searchParams.get('refresh_token');
        const linkError = parsed.searchParams.get('error_description') ?? fragment.get('error_description');

        if (linkError) {
          throw new Error(decodeURIComponent(linkError.replace(/\+/g, ' ')));
        }

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
          if (error) throw error;
        } else {
          throw new Error('Este link de recuperação está incompleto ou expirou. Solicite um novo link.');
        }

        if (active) {
          setValidLink(true);
          setFeedback('');
        }
      } catch {
        if (active) {
          setValidLink(false);
          setFeedback('Este link de recuperação é inválido ou expirou. Solicite um novo link.');
        }
      } finally {
        if (active) setCheckingLink(false);
      }
    };

    void validateLink();
    return () => { active = false; };
  }, [url]);

  const savePassword = async () => {
    if (!meetsPasswordRequirements(password)) {
      setFeedback('Use no mínimo 8 caracteres, letras, números e caractere especial.');
      return;
    }
    if (password !== confirmPassword) {
      setFeedback('As senhas não coincidem.');
      return;
    }

    setIsSubmitting(true);
    setFeedback('');
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setFeedback('Não foi possível atualizar a senha. Solicite um novo link e tente novamente.');
        return;
      }
      setSaved(true);
    } catch {
      setFeedback('Não foi possível conectar. Verifique sua internet e tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brandMark}><Text style={styles.brandMarkText}>LF</Text></View>
        <Text style={styles.brand}>LivroFácil</Text>
        <Text style={styles.title}>{saved ? 'Senha atualizada!' : 'Criar nova senha'}</Text>
        <Text style={styles.subtitle}>
          {saved ? 'Sua senha foi alterada. Agora você já pode entrar na sua conta.' : 'Escolha uma senha nova para voltar à sua conta.'}
        </Text>

        {checkingLink ? <Text style={styles.info}>Validando o link de recuperação...</Text> : null}
        {!checkingLink && validLink && !saved ? <>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Nova senha (8 caracteres, letra, número e símbolo)"
            placeholderTextColor="#91A5A0"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <TextInput
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Confirme a nova senha"
            placeholderTextColor="#91A5A0"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          {feedback ? <Text style={styles.error}>{feedback}</Text> : null}
          <TouchableOpacity disabled={isSubmitting} onPress={savePassword} style={[styles.button, isSubmitting && styles.disabled]}>
            <Text style={styles.buttonText}>{isSubmitting ? 'Salvando...' : 'Salvar nova senha'}</Text>
          </TouchableOpacity>
        </> : null}
        {!checkingLink && !validLink ? <>
          <Text style={styles.error}>{feedback}</Text>
          <TouchableOpacity onPress={() => router.replace('/')} style={styles.button}>
            <Text style={styles.buttonText}>Voltar para o login</Text>
          </TouchableOpacity>
        </> : null}
        {saved ? <TouchableOpacity onPress={() => router.replace('/')} style={styles.button}>
          <Text style={styles.buttonText}>Ir para o login</Text>
        </TouchableOpacity> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 36 },
  brandMark: { width: 56, height: 56, borderRadius: 18, backgroundColor: '#DCEFE8', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 10 },
  brandMarkText: { fontSize: 19, fontWeight: '800', color: '#398A78' },
  brand: { fontSize: 26, fontWeight: '800', color: '#499987', textAlign: 'center', marginBottom: 34 },
  title: { fontSize: 23, fontWeight: '800', color: '#263C37', textAlign: 'center' },
  subtitle: { fontSize: 13, color: '#7B8E88', textAlign: 'center', lineHeight: 20, marginTop: 8, marginBottom: 24 },
  input: { height: 50, borderWidth: 1, borderColor: '#DCE9E3', borderRadius: 13, paddingHorizontal: 15, fontSize: 13, color: '#263C37', marginBottom: 12 },
  info: { fontSize: 13, color: '#7B8E88', textAlign: 'center', marginTop: 12 },
  error: { fontSize: 12, color: '#B34343', textAlign: 'center', marginBottom: 8 },
  button: { minHeight: 48, borderRadius: 24, backgroundColor: '#55A18E', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 8 },
  buttonText: { fontSize: 13, color: '#FFFFFF', fontWeight: '700', textAlign: 'center' },
  disabled: { opacity: 0.55 },
});
