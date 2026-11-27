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
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [saved, setSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!url) return;
    let active = true;

    const validateLink = async () => {
      setCheckingLink(true);
      setValidLink(false);
      try {
        const parsed = new URL(url);
        const query = parsed.searchParams;
        const fragment = new URLSearchParams(parsed.hash.replace(/^#/, ''));
        const getParam = (key: string) => query.get(key) ?? fragment.get(key);
        const code = getParam('code');
        const tokenHash = getParam('token_hash');
        const tokenType = getParam('type');
        const accessToken = getParam('access_token');
        const refreshToken = getParam('refresh_token');
        const linkError = getParam('error_description') ?? getParam('error');

        if (linkError) {
          throw new Error(decodeURIComponent(linkError.replace(/\+/g, ' ')));
        }

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (tokenHash && tokenType === 'recovery') {
          const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
          if (error) throw error;
        } else if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
          if (error) throw error;
        } else {
          throw new Error('O link não contém um código de recuperação válido. Solicite um novo link.');
        }

        if (active) {
          setValidLink(true);
          setFeedback('');
        }
      } catch (error) {
        if (active) {
          setValidLink(false);
          const message = error instanceof Error ? error.message.toLowerCase() : '';
          if (message.includes('code verifier') || message.includes('pkce')) {
            setFeedback('O link foi aberto em outro navegador ou dispositivo. Solicite um novo link e abra no mesmo local onde pediu a recuperação.');
          } else if (message.includes('não contém um código')) {
            setFeedback('O link chegou sem o código de recuperação. Confira o modelo do e-mail de recuperação no Supabase.');
          } else if (message.includes('expired') || message.includes('invalid') || message.includes('otp')) {
            setFeedback('Este link de recuperação é inválido ou expirou. Solicite um novo link.');
          } else {
            setFeedback('Falha ao validar o link. Detalhe: ' + (error instanceof Error ? error.message : 'erro desconhecido'));
          }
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
        <View style={styles.brandSymbol}>
          <View style={[styles.brandPage, styles.brandPageLeft]} />
          <View style={[styles.brandPage, styles.brandPageRight]} />
          <View style={styles.brandSpine} />
          <View style={styles.brandLeaf} />
        </View>
        <Text style={styles.brand}>LivroFácil</Text>
        <Text style={styles.title}>{saved ? 'Senha atualizada!' : 'Criar nova senha'}</Text>
        <Text style={styles.subtitle}>
          {saved ? 'Sua senha foi alterada. Agora você já pode entrar na sua conta.' : 'Escolha uma senha nova para voltar à sua conta.'}
        </Text>

        {checkingLink ? <Text style={styles.info}>Validando o link de recuperação...</Text> : null}
        {!checkingLink && validLink && !saved ? <>
          <View style={styles.inputContainer}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Nova senha (8 caracteres, letra, número e símbolo)"
              placeholderTextColor="#91A5A0"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, styles.inputWithToggle]}
            />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={showPassword ? 'Ocultar senha' : 'Ver senha'} onPress={() => setShowPassword(value => !value)} style={styles.visibilityButton}>
              <Text style={styles.visibilityText}>{showPassword ? 'Ocultar' : 'Ver'}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.inputContainer}>
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirme a nova senha"
              placeholderTextColor="#91A5A0"
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, styles.inputWithToggle]}
            />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={showConfirmPassword ? 'Ocultar confirmação da senha' : 'Ver confirmação da senha'} onPress={() => setShowConfirmPassword(value => !value)} style={styles.visibilityButton}>
              <Text style={styles.visibilityText}>{showConfirmPassword ? 'Ocultar' : 'Ver'}</Text>
            </TouchableOpacity>
          </View>
          {confirmPassword.length > 0 && password !== confirmPassword ? <Text style={styles.error}>As senhas precisam ser iguais.</Text> : null}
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
  brandSymbol: { width: 66, height: 46, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', alignSelf: 'center', marginBottom: 12 },
  brandPage: { width: 28, height: 27, borderWidth: 2, borderColor: '#76C4B4', backgroundColor: '#F8FDFC' },
  brandPageLeft: { borderTopLeftRadius: 18, borderTopRightRadius: 4, borderBottomLeftRadius: 2, transform: [{ skewY: '-7deg' }] },
  brandPageRight: { borderTopRightRadius: 18, borderTopLeftRadius: 4, borderBottomRightRadius: 2, transform: [{ skewY: '7deg' }] },
  brandSpine: { position: 'absolute', width: 2, height: 28, backgroundColor: '#76C4B4', bottom: 0 },
  brandLeaf: { position: 'absolute', width: 11, height: 18, borderTopLeftRadius: 12, borderBottomRightRadius: 12, backgroundColor: '#76C4B4', right: 10, top: 0, transform: [{ rotate: '18deg' }] },
  brand: { fontSize: 26, fontWeight: '800', color: '#499987', textAlign: 'center', marginBottom: 34 },
  title: { fontSize: 23, fontWeight: '800', color: '#263C37', textAlign: 'center' },
  subtitle: { fontSize: 13, color: '#7B8E88', textAlign: 'center', lineHeight: 20, marginTop: 8, marginBottom: 24 },
  inputContainer: { position: 'relative', marginBottom: 12 },
  input: { height: 50, borderWidth: 1, borderColor: '#DCE9E3', borderRadius: 13, paddingHorizontal: 15, fontSize: 13, color: '#263C37' },
  inputWithToggle: { paddingRight: 72 },
  visibilityButton: { position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 4 },
  visibilityText: { fontSize: 12, fontWeight: '600', color: '#499987' },
  info: { fontSize: 13, color: '#7B8E88', textAlign: 'center', marginTop: 12 },
  error: { fontSize: 12, color: '#B34343', textAlign: 'center', marginBottom: 8 },
  button: { minHeight: 48, borderRadius: 24, backgroundColor: '#55A18E', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 8 },
  buttonText: { fontSize: 13, color: '#FFFFFF', fontWeight: '700', textAlign: 'center' },
  disabled: { opacity: 0.55 },
});
