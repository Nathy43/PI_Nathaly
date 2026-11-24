import { useMemo, useRef, useState } from 'react';
import * as Linking from 'expo-linking';
import { supabase } from '@/lib/supabase';
import { getPasswordStrength, meetsPasswordRequirements } from '@/lib/password-rules';
import { useAuth } from '@/providers/auth-provider';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View, type ScrollViewInstance } from 'react-native';

type Book = { title: string; author: string; category: string; color: string; cover: string; pages: number; description: string };
const books: Book[] = [
  { title: 'O pequeno príncipe', author: 'Antoine de Saint-Exupéry', category: 'Ficção', color: '#466D67', cover: 'L', pages: 96, description: 'Um menino viajante percorre planetas e descobre o valor da amizade, do cuidado e das coisas essenciais.' },
  { title: '1984', author: 'George Orwell', category: 'Ficção', color: '#8B7468', cover: '1984', pages: 328, description: 'Um clássico sobre vigilância, liberdade e poder em uma sociedade controlada.' },
  { title: 'Dom Casmurro', author: 'Machado de Assis', category: 'Drama', color: '#778577', cover: 'DC', pages: 256, description: 'Bentinho revisita sua história de amor com Capitu em um dos grandes romances brasileiros.' },
  { title: 'A biblioteca da meia-noite', author: 'Matt Haig', category: 'Fantasia', color: '#60777A', cover: 'L', pages: 308, description: 'Entre a vida e a morte, Nora encontra uma biblioteca de vidas que poderia ter vivido.' },
  { title: 'Orgulho e preconceito', author: 'Jane Austen', category: 'Romance', color: '#A17D7A', cover: 'O&P', pages: 424, description: 'Elizabeth Bennet e Mr. Darcy enfrentam expectativas, orgulho e primeiras impressões.' },
  { title: 'O Hobbit', author: 'J.R.R. Tolkien', category: 'Aventura', color: '#6D795D', cover: 'OH', pages: 310, description: 'Bilbo Bolseiro parte em uma jornada inesperada ao lado de anões e de um mago.' },
  { title: 'Um Estudo em Vermelho', author: 'Arthur Conan Doyle', category: 'Mistério', color: '#7B6860', cover: 'EV', pages: 188, description: 'Sherlock Holmes e Watson investigam um crime que desafia a Scotland Yard.' },
  { title: 'Quarto de Despejo', author: 'Carolina Maria de Jesus', category: 'Biografia', color: '#91755D', cover: 'QD', pages: 200, description: 'O diário de Carolina Maria de Jesus registra seu cotidiano e sua luta por dignidade.' },
  { title: 'O Menino Maluquinho', author: 'Ziraldo', category: 'Infantil', color: '#D09B4A', cover: 'OM', pages: 112, description: 'As aventuras e descobertas de um menino criativo, divertido e cheio de energia.' },
  { title: 'O Código Da Vinci', author: 'Dan Brown', category: 'Suspense', color: '#65727A', cover: 'CV', pages: 432, description: 'Robert Langdon segue pistas enigmáticas em uma investigação cheia de reviravoltas.' },
  { title: 'Hábitos Atômicos', author: 'James Clear', category: 'Desenvolvimento pessoal', color: '#668276', cover: 'HA', pages: 320, description: 'Um guia prático sobre como pequenas mudanças podem transformar hábitos ao longo do tempo.' },
  { title: 'Quatro Bons Mentirosos', author: 'Sarah Wishart', category: 'Suspense', color: '#19374A', cover: '4M', pages: 320, description: 'Quatro jovens guardam segredos que ameaçam mudar tudo o que acreditam saber.' },
  { title: 'Jantar Secreto', author: 'Raphael Montes', category: 'Suspense', color: '#F4F1EC', cover: 'JS', pages: 368, description: 'Quatro amigos dividem um apartamento no Rio e acabam envolvidos em um negócio perigoso.' },
  { title: 'Memórias Póstumas de Brás Cubas', author: 'Machado de Assis', category: 'Clássicos', color: '#D98942', cover: 'MC', pages: 256, description: 'Brás Cubas narra sua vida depois da morte, com ironia e observações sobre a sociedade.' },
  { title: 'O Príncipe Cruel', author: 'Holly Black', category: 'Fantasia', color: '#E5D5B4', cover: 'PC', pages: 336, description: 'Jude tenta sobreviver às intrigas e disputas de poder no reino das fadas.' },
  { title: 'A Revolução dos Bichos', author: 'George Orwell', category: 'Ficção', color: '#A92B25', cover: 'RB', pages: 152, description: 'Os animais de uma fazenda se rebelam e criam uma nova ordem que logo revela contradições.' },
];
const categories = ['Todos', 'Ficção', 'Romance', 'Fantasia', 'Drama', 'Aventura', 'Mistério', 'Biografia', 'Infantil', 'Suspense', 'Clássicos', 'Desenvolvimento pessoal'];
const featuredBookTitles = ['O pequeno príncipe', 'Quatro Bons Mentirosos', 'Jantar Secreto', 'Memórias Póstumas de Brás Cubas'];
type Screen = 'Início' | 'Meus livros' | 'Explorar' | 'Perfil' | 'Entrar' | 'Cadastro' | 'Detalhes' | 'Configurações';

export default function HomeScreen() {
  const [screen, setScreen] = useState<Screen>('Início');
  const [authMode, setAuthMode] = useState<'Entrar' | 'Cadastro' | 'Recuperar senha'>('Entrar');
  const { session, loading: authLoading } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previous, setPrevious] = useState<Screen>('Entrar');
  const [selected, setSelected] = useState<Book>(books[0]);
  const [category, setCategory] = useState('Todos');
  const [query, setQuery] = useState('');
  const [borrowed, setBorrowed] = useState<string[]>(['O pequeno príncipe', '1984', 'Jantar Secreto', 'Dom Casmurro']);
  const [tab, setTab] = useState('Em andamento');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [registered, setRegistered] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [recoverySent, setRecoverySent] = useState(false);
  const categoryScrollRef = useRef<ScrollViewInstance | null>(null);
  const categoryScrollOffset = useRef(0);
  const canScrollCategoriesBackRef = useRef(false);
  const [canScrollCategoriesBack, setCanScrollCategoriesBack] = useState(false);
  const filtered = useMemo(() => books.filter(b => (category === 'Todos' || b.category === category) && `${b.title} ${b.author}`.toLowerCase().includes(query.toLowerCase())), [category, query]);
  const updateCategoryScrollOffset = (offset: number) => {
    categoryScrollOffset.current = offset;
    const canGoBack = offset > 12;
    if (canScrollCategoriesBackRef.current !== canGoBack) {
      canScrollCategoriesBackRef.current = canGoBack;
      setCanScrollCategoriesBack(canGoBack);
    }
  };
  const scrollCategories = (direction: -1 | 1) => {
    const nextOffset = Math.max(0, categoryScrollOffset.current + 190 * direction);
    categoryScrollRef.current?.scrollTo({ x: nextOffset, animated: true });
    updateCategoryScrollOffset(nextOffset);
  };
  const goDetails = (book: Book) => { setSelected(book); setPrevious(screen); setScreen('Detalhes'); };
  const open = (s: Screen) => setScreen(s);
  const borrow = () => { if (!borrowed.includes(selected.title)) setBorrowed([...borrowed, selected.title]); };
  const login = async () => {
    if (!email.trim() || !password) { setFeedback('Informe seu e-mail e senha.'); return; }
    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) {
        const message = error.message.toLowerCase();
        if (error.code === 'email_not_confirmed' || message.includes('email not confirmed')) {
          setFeedback('Confirme seu e-mail pelo link enviado antes de entrar. Confira também a caixa de spam.');
        } else if (error.code === 'invalid_credentials' || message.includes('invalid login credentials')) {
          setFeedback('E-mail ou senha incorretos.');
        } else {
          setFeedback(`Não foi possível entrar (${error.code ?? 'erro'}): ${error.message}`);
        }
        return;
      }
      setFeedback(''); setRegistered(false); setScreen('Início');
    } catch {
      setFeedback('Não foi possível conectar. Verifique sua internet e tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const recoverPassword = async () => {
    if (!email.trim()) { setFeedback('Informe seu e-mail para receber o link de recuperação.'); return; }
    setRecoverySent(false);
    setIsSubmitting(true);
    try {
      const redirectTo = Linking.createURL('reset-password');
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo });
      if (error) {
        const message = error.message.toLowerCase();
        if (error.code === 'over_email_send_rate_limit' || message.includes('email rate limit') || message.includes('too many emails')) {
          setFeedback('Limite de e-mails atingido. Aguarde antes de tentar novamente.');
          return;
        }
        if (message.includes('redirect') && (message.includes('not allowed') || message.includes('allow list') || message.includes('allowlist'))) {
          setFeedback(`O Supabase bloqueou o redirecionamento. Adicione esta URL em Authentication > URL Configuration > Redirect URLs: ${redirectTo}`);
          return;
        }
        setFeedback(`Falha ao enviar o link (${error.code ?? 'erro'}): ${error.message}`);
        return;
      }
      setRecoverySent(true);
      setFeedback('Se este e-mail estiver cadastrado, você receberá um link para redefinir sua senha.');
    } catch {
      setFeedback('Não foi possível conectar. Verifique sua internet e tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const register = async () => {
    if (!fullName.trim() || !email.trim() || !password || !confirmPassword) { setFeedback('Preencha todos os campos.'); return; }
    if (password.length < 8) { setFeedback('A senha precisa ter pelo menos 8 caracteres.'); return; }
    if (!meetsPasswordRequirements(password)) { setFeedback('Use no mínimo 8 caracteres, letras, números e caractere especial.'); return; }
    if (password !== confirmPassword) { setFeedback('As senhas não coincidem.'); return; }
    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(), password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (error) {
        const message = error.message.toLowerCase();
        if (error.code === 'over_email_send_rate_limit' || message.includes('email rate limit exceeded')) {
          setFeedback('Limite de e-mails atingido. Aguarde antes de tentar novamente.');
        } else if (error.code === 'email_address_not_authorized') {
          setFeedback('O SMTP padrão do Supabase não envia para este endereço. Configure um SMTP próprio em Authentication > Emails > SMTP Settings.');
        } else if (message.includes('sending confirmation email') || message.includes('confirmation email')) {
          setFeedback(`O Supabase não conseguiu enviar o e-mail de confirmação (${error.code ?? 'erro'}): ${error.message}. Confira Authentication > Logs > Auth e as configurações de SMTP.`);
        } else if (message.includes('already registered') || message.includes('already exists')) {
          setFeedback('Este e-mail já possui cadastro. Tente entrar.');
        } else if (message.includes('database error saving new user')) {
          setFeedback('O Supabase não conseguiu criar o perfil. Confira se a migração SQL foi executada no painel.');
        } else if (message.includes('password')) {
          setFeedback(`Senha recusada pelo Supabase: ${error.message}`);
        } else if (message.includes('email_address_invalid') || message.includes('invalid email')) {
          setFeedback('Confira se o endereço de e-mail foi digitado corretamente.');
        } else {
          setFeedback(`Erro do Supabase: ${error.message}`);
        }
        return;
      }
      setRegistered(!data.session); setFeedback(''); setAuthMode('Entrar'); setScreen('Início');
      setPassword(''); setConfirmPassword('');
    } catch {
      setFeedback('Não foi possível conectar. Verifique sua internet e tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };
  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) { setFeedback('Não foi possível sair da conta. Tente novamente.'); return; }
    setScreen('Início'); setAuthMode('Entrar');
  };

  const renderHeader = ({ title, back = false }: { title: string; back?: boolean }) => <View style={styles.header}>{back && <TouchableOpacity onPress={() => open(previous)}><Text style={styles.back}>‹</Text></TouchableOpacity>}<Text style={styles.heading}>{title}</Text></View>;
  const renderSearch = () => <View style={styles.search}><Text style={styles.searchIcon}>{String.fromCharCode(8981)}</Text><TextInput value={query} onChangeText={setQuery} placeholder="Buscar livros..." placeholderTextColor="#91A5A0" style={styles.searchInput} /></View>;
  const renderBookCard = ({ book, horizontal = false }: { book: Book; horizontal?: boolean }) => <TouchableOpacity style={[styles.bookCard, horizontal && styles.bookHorizontal]} onPress={() => goDetails(book)}><View style={[styles.cover, { backgroundColor: book.color }]}><Text style={styles.coverMark}>{book.cover}</Text><Text style={styles.coverTitle}>{book.title}</Text><Text style={styles.coverAuthor}>{book.author}</Text></View><View style={styles.bookInfo}><Text numberOfLines={2} style={styles.bookTitle}>{book.title}</Text><Text style={styles.muted}>{book.author}</Text><Text style={styles.rating}>{String.fromCharCode(9733, 9733, 9733, 9733, 9733)} <Text style={styles.muted}>4.8</Text></Text></View></TouchableOpacity>;
  const renderBottom = () => <View style={styles.bottom}>{['Início','Meus livros','Explorar','Perfil'].map(label => <TouchableOpacity key={label} onPress={() => open(label as Screen)} style={styles.navItem}><Text style={[styles.navLabel, screen === label && styles.active]}>{label}</Text></TouchableOpacity>)}</View>;
  const renderButton = ({ title, onPress, secondary = false, disabled = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) => <TouchableOpacity disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.buttonSecondary, disabled && styles.buttonDisabled]}><Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>{title}</Text></TouchableOpacity>;

  if (authLoading) return <SafeAreaView style={styles.safe}><StatusBar barStyle="dark-content" /></SafeAreaView>;
  const firstName = typeof session?.user.user_metadata?.full_name === 'string' ? session.user.user_metadata.full_name.split(' ')[0] : 'Leitora';
  return <SafeAreaView style={styles.safe}><StatusBar barStyle="dark-content" />
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {session && screen === 'Início' && <>
        <View style={styles.greeting}><View><Text style={styles.eyebrow}>SUA BIBLIOTECA</Text><Text style={styles.heading}>Olá, {firstName}</Text><Text style={styles.subtitle}>O que vamos ler hoje?</Text></View></View>
        {renderSearch()}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Categorias</Text>
          <View style={styles.categoryArrows}>
            {canScrollCategoriesBack && <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Voltar categorias"
              onPress={() => scrollCategories(-1)}
              style={styles.categoryArrowButton}
            ><Text style={styles.categoryArrow}>‹</Text></TouchableOpacity>}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Próximas categorias"
              onPress={() => scrollCategories(1)}
              style={styles.categoryArrowButton}
            ><Text style={styles.categoryArrow}>›</Text></TouchableOpacity>
          </View>
        </View>
        <ScrollView
          ref={categoryScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScroll={event => updateCategoryScrollOffset(event.nativeEvent.contentOffset.x)}
          scrollEventThrottle={16}
          contentContainerStyle={styles.categoryRow}
        >
          {categories.slice(1).map(c => <TouchableOpacity key={c} onPress={() => { setCategory(c); open('Explorar'); }} style={styles.category}><Text style={styles.categoryText}>{c}</Text></TouchableOpacity>)}
        </ScrollView>
        <Section title="Destaques" action="Ver todos" onAction={() => open('Explorar')} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.featureRow}>{books.filter(b => featuredBookTitles.includes(b.title)).map(b=><View key={b.title}>{renderBookCard({ book: b })}</View>)}</ScrollView>
      </>}
      {session && screen === 'Explorar' && <>{renderHeader({ title: "Explorar livros" })}<Text style={styles.subtitle}>Encontre uma história para chamar de sua.</Text>{renderSearch()}<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{categories.map(c=><TouchableOpacity key={c} onPress={()=>setCategory(c)} style={[styles.chip,category===c&&styles.chipActive]}><Text style={[styles.chipText,category===c&&styles.chipTextActive]}>{c}</Text></TouchableOpacity>)}</ScrollView><Text style={styles.resultCount}>{filtered.length} livros encontrados</Text>{filtered.map(b=><View key={b.title}>{renderBookCard({ book: b, horizontal: true })}</View>)}</>}
      {session && screen === 'Meus livros' && <>{renderHeader({ title: "Meus livros" })}<Text style={styles.subtitle}>Acompanhe suas leituras e descubra seu ritmo.</Text><View style={styles.segment}>{['Em andamento','Lido anteriormente'].map(t=><TouchableOpacity key={t} onPress={()=>setTab(t)} style={[styles.segmentItem,tab===t&&styles.segmentSelected]}><Text style={[styles.segmentText,tab===t&&styles.active]}>{t}</Text></TouchableOpacity>)}</View>{tab==='Em andamento' ? borrowed.map((title,i)=>{const b=books.find(x=>x.title===title)!;const progress=i===0?35:7;return <TouchableOpacity key={title} style={styles.readingRow} onPress={()=>goDetails(b)}><View style={[styles.miniCover,{backgroundColor:b.color}]}><Text style={styles.miniCoverText}>{b.cover}</Text></View><View style={styles.readingInfo}><Text style={styles.bookTitle}>{b.title}</Text><Text style={styles.muted}>Capítulo {i===0?'6 de 27':'1 de 15'}</Text><View style={styles.progressTrack}><View style={[styles.progressFill,{width:`${progress}%`}]}/></View></View><Text style={styles.progressNumber}>{progress}%</Text></TouchableOpacity>}) : <View style={styles.empty}><Text style={styles.emptyIcon}>OK</Text><Text style={styles.bookTitle}>Suas próximas histórias começam aqui</Text><Text style={styles.muted}>Os livros finalizados aparecerão nesta lista.</Text></View>}<View style={styles.stats}><Stat value={`${borrowed.length}`} label="Em leitura"/><Stat value="12" label="Finalizados"/><Stat value="5h 20m" label="Este mês"/></View></>}
      {session && screen === 'Detalhes' && <><TouchableOpacity onPress={()=>open(previous)}><Text style={styles.back}>‹ <Text style={styles.muted}>Voltar</Text></Text></TouchableOpacity><View style={styles.detailHero}><View style={[styles.detailCover,{backgroundColor:selected.color}]}><Text style={styles.coverMark}>{selected.cover}</Text><Text style={styles.detailCoverTitle}>{selected.title}</Text><Text style={styles.coverAuthor}>{selected.author}</Text></View></View><Text style={styles.detailTitle}>{selected.title}</Text><Text style={styles.subtitle}>{selected.author}</Text><Text style={styles.rating}>{String.fromCharCode(9733, 9733, 9733, 9733, 9733)} <Text style={styles.muted}>4.8 (1.234 avaliações)</Text></Text><Text style={styles.sectionTitle}>Sobre o livro</Text><Text style={styles.body}>{selected.description}</Text><View style={styles.bookMeta}><Text style={styles.metaText}>Páginas: {selected.pages}</Text><Text style={styles.metaText}>Leitura: 5h</Text></View>{renderButton({ title: borrowed.includes(selected.title) ? 'Livro já emprestado' : 'Emprestar livro', onPress: borrow })}<Text style={styles.sectionTitle}>Sobre o autor</Text><Text style={styles.body}>{selected.author} é um autor reconhecido por suas obras marcantes e histórias que atravessam gerações.</Text></>}
      {!session && <>
        <View style={styles.authBrand}>
          <BrandSymbol />
          <Text style={styles.brand}>LivroFácil</Text>
          <Text style={styles.subtitle}>{authMode === 'Entrar' ? 'Entre para continuar sua leitura' : authMode === 'Cadastro' ? 'Crie sua conta grátis' : 'Informe seu e-mail para receber o link de recuperação'}</Text>
        </View>
        {registered && authMode === 'Entrar' && <Text style={styles.successMessage}>Cadastro criado. Confira seu e-mail para confirmar antes de entrar.</Text>}
        {authMode === 'Cadastro' && <Field placeholder="Nome completo" value={fullName} onChangeText={setFullName} />}
        <Field placeholder="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" />
        {authMode !== 'Recuperar senha' && <Field placeholder="Senha" value={password} onChangeText={setPassword} secureTextEntry allowVisibilityToggle />}
        {authMode === 'Cadastro' && <PasswordStrength password={password} />}
        {authMode === 'Cadastro' && <Field placeholder="Confirme sua senha (deve ser igual)" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry allowVisibilityToggle />}
        {authMode === 'Cadastro' && confirmPassword.length > 0 && password !== confirmPassword && <Text style={styles.errorMessage}>As duas senhas precisam ser iguais.</Text>}
        {feedback ? <Text style={recoverySent ? styles.successMessage : styles.errorMessage}>{feedback}</Text> : null}
        {renderButton({ title: isSubmitting ? (authMode === 'Entrar' ? 'Entrando...' : authMode === 'Cadastro' ? 'Cadastrando...' : 'Enviando...') : (authMode === 'Entrar' ? 'Entrar' : authMode === 'Cadastro' ? 'Cadastrar-se' : 'Enviar link de recuperação'), onPress: authMode === 'Entrar' ? login : authMode === 'Cadastro' ? register : recoverPassword, disabled: isSubmitting })}
        {authMode === 'Entrar' && <TouchableOpacity onPress={() => { setFeedback(''); setAuthMode('Recuperar senha'); }}>
          <Text style={styles.authSwitch}>Esqueci minha senha</Text>
        </TouchableOpacity>}
        <TouchableOpacity onPress={() => { setFeedback(''); setRecoverySent(false); setAuthMode(authMode === 'Entrar' ? 'Cadastro' : 'Entrar'); setRegistered(false); }}>
          <Text style={styles.authSwitch}>{authMode === 'Cadastro' || authMode === 'Recuperar senha' ? 'Voltar para o login' : 'Não tem uma conta? Cadastre-se'}</Text>
        </TouchableOpacity>
      </>}
      {session && screen === 'Perfil' && <>{renderHeader({ title: "Meu perfil" })}<View style={styles.profile}><View style={styles.avatar}><Text style={styles.avatarText}>A</Text></View><Text style={styles.detailTitle}>{session?.user.user_metadata?.full_name || "Leitora"}</Text><Text style={styles.muted}>{session?.user.email}</Text></View><View style={styles.stats}><Stat value={`${borrowed.length}`} label="Empréstimos"/><Stat value="5" label="Avaliações"/><Stat value="8" label="Favoritos"/></View>{[['','Meus livros'],['','Favoritos'],['','Histórico'],['','Configurações'],['','Ajuda e suporte']].map(([ic,l])=><TouchableOpacity key={l} style={styles.menuRow} onPress={()=>open(l==='Configurações'?'Configurações':l==='Meus livros'?'Meus livros':'Explorar')}><Text style={styles.menuText}>{l}</Text><Text style={styles.chevron}>›</Text></TouchableOpacity>)}{renderButton({ title: "Sair da conta", secondary: true, onPress: logout })}</>}
      {session && screen === 'Configurações' && <>{renderHeader({ title: "Configurações", back: true })}<Text style={styles.subtitle}>Personalize sua experiência no LivroFácil.</Text>{[['Notificações','Receba novidades sobre seus empréstimos'],['Lembretes de leitura','Crie uma rotina de leitura'],['Privacidade','Gerencie seus dados pessoais'],['Acessibilidade','Ajuste o tamanho do texto']].map(([title,desc])=><View key={title} style={styles.settingRow}><View style={{flex:1}}><Text style={styles.bookTitle}>{title}</Text><Text style={styles.muted}>{desc}</Text></View><Text style={styles.chevron}>›</Text></View>)}</>}
    </ScrollView>
    {session && renderBottom()}
  </SafeAreaView>;
}
function PasswordStrength({ password }: { password: string }) {
  const strength = getPasswordStrength(password);
  return (
    <View style={styles.passwordStrength}>
      <View style={styles.strengthTrack}>
        <View style={[styles.strengthBar, { width: `${strength.progress}%`, backgroundColor: strength.color }]} />
      </View>
      <Text style={[styles.strengthLabel, { color: strength.color }]}>
        {strength.label}
      </Text>
      <Text style={styles.passwordHint}>Use no mínimo 8 caracteres, letras, números e caractere especial.</Text>
    </View>
  );
}

function BrandSymbol() {
  return <View style={styles.brandSymbol}>
    <View style={[styles.brandPage, styles.brandPageLeft]} />
    <View style={[styles.brandPage, styles.brandPageRight]} />
    <View style={styles.brandSpine} />
    <View style={styles.brandLeaf} />
  </View>;
}
function Section({title,action,onAction}:{title:string;action:string;onAction:()=>void}){return <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{title}</Text><TouchableOpacity onPress={onAction}><Text style={styles.link}>{action} ›</Text></TouchableOpacity></View>}
function Stat({value,label}:{value:string;label:string}){return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>}
function Field({ placeholder, value, onChangeText, secureTextEntry = false, allowVisibilityToggle = false, keyboardType = 'default' }: { placeholder: string; value: string; onChangeText: (value: string) => void; secureTextEntry?: boolean; allowVisibilityToggle?: boolean; keyboardType?: 'default' | 'email-address' }) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.fieldContainer}>
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#91A5A0" secureTextEntry={secureTextEntry && !visible} keyboardType={keyboardType} autoCapitalize={keyboardType === 'email-address' ? 'none' : 'sentences'} autoCorrect={false} style={[styles.field, allowVisibilityToggle && styles.fieldWithToggle]} />
      {allowVisibilityToggle && <TouchableOpacity accessibilityRole="button" accessibilityLabel={visible ? 'Ocultar senha' : 'Mostrar senha'} onPress={() => setVisible(current => !current)} style={styles.visibilityButton}><Text style={styles.visibilityText}>{visible ? 'Ocultar' : 'Ver'}</Text></TouchableOpacity>}
    </View>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 24, paddingBottom: 28 },
  greeting: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  eyebrow: { fontSize: 10, color: '#88A59C', fontWeight: '700', marginBottom: 7 },
  heading: { fontSize: 23, fontWeight: '800', color: '#263C37' },
  subtitle: { fontSize: 13, color: '#7B8E88', marginTop: 5, lineHeight: 19 },
  avatarSmall: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#D8EEE8', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 19, color: '#398A78', fontWeight: '700' },
  search: { height: 48, borderRadius: 15, backgroundColor: '#EDF3F0', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, marginBottom: 20 },
  searchIcon: { fontSize: 22, color: '#559D8D', marginRight: 8 },
  searchInput: { flex: 1, fontSize: 13, color: '#263C37' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#263C37', marginTop: 10, marginBottom: 8 },
  link: { fontSize: 11, color: '#439581', fontWeight: '600' },
  categoryArrows: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryArrowButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#EAF5F0', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  categoryArrow: { fontSize: 23, lineHeight: 26, color: '#398A78', fontWeight: '600' },
  categoryRow: { gap: 8, paddingBottom: 20 },
  category: { paddingVertical: 10, paddingHorizontal: 15, borderRadius: 18, borderWidth: 1, borderColor: '#E4ECE8', backgroundColor: '#FFFFFF' },
  categoryIcon: { fontSize: 22, color: '#429782', marginBottom: 5 },
  categoryText: { fontSize: 12, color: '#52665F' },
  featureRow: { gap: 11, paddingBottom: 14 },
  bookCard: { width: 116, marginRight: 2 },
  bookHorizontal: { width: '100%', flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: '#E9EFEC' },
  cover: { height: 142, borderRadius: 5, padding: 10, justifyContent: 'center', alignItems: 'center' },
  coverMark: { fontSize: 22, color: '#F1D07D', fontWeight: '800', marginBottom: 9 },
  coverTitle: { fontSize: 12, color: '#FFFDF3', textAlign: 'center', fontWeight: '800' },
  coverAuthor: { fontSize: 8, color: '#E2E5D9', textAlign: 'center', marginTop: 7 },
  bookInfo: { paddingTop: 7 },
  bookTitle: { fontSize: 12, fontWeight: '700', color: '#263C37' },
  muted: { fontSize: 10, color: '#82928D', marginTop: 4 },
  rating: { fontSize: 12, color: '#F3B451', marginTop: 6 },
  banner: { backgroundColor: '#E4F1EC', borderRadius: 18, padding: 16, marginTop: 7 },
  bannerTitle: { fontSize: 16, fontWeight: '700', color: '#2C6255' },
  bannerText: { fontSize: 12, color: '#668078', marginTop: 6, lineHeight: 18 },
  bannerLink: { fontSize: 12, fontWeight: '700', color: '#398A78', marginTop: 10 },
  bottom: { height: 58, borderTopWidth: 1, borderColor: '#EEF1EF', backgroundColor: '#FFFFFF', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingBottom: 4 },
  navItem: { alignItems: 'center', minWidth: 58 },
  navIcon: { fontSize: 17, color: '#8B9994', fontWeight: '700' },
  navLabel: { fontSize: 9, color: '#8B9994', marginTop: 3 },
  active: { color: '#3A9A83', fontWeight: '700' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  back: { fontSize: 28, color: '#4E9A88', marginBottom: 8 },
  filterRow: { gap: 8, paddingVertical: 14 },
  chip: { paddingHorizontal: 15, paddingVertical: 9, borderRadius: 20, backgroundColor: '#EDF3F0' },
  chipActive: { backgroundColor: '#4A9C88' },
  chipText: { fontSize: 11, color: '#657A73' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  resultCount: { fontSize: 11, color: '#87958F', marginBottom: 3 },
  miniCover: { height: 78, width: 58, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  miniCoverText: { fontSize: 16, fontWeight: '800', color: '#F3D67D' },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#E8EFEB' },
  readingInfo: { flex: 1 },
  progressTrack: { height: 4, backgroundColor: '#E4ECE8', borderRadius: 4, marginTop: 9 },
  progressFill: { height: 4, backgroundColor: '#51A38F', borderRadius: 4 },
  progressNumber: { fontSize: 10, color: '#71837C' },
  segment: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#E3ECE7', marginTop: 18, marginBottom: 8 },
  segmentItem: { paddingVertical: 12, paddingHorizontal: 5, marginRight: 18 },
  segmentSelected: { borderBottomWidth: 2, borderColor: '#4A9C88' },
  segmentText: { fontSize: 11, color: '#7D8D87' },
  empty: { alignItems: 'center', padding: 28, gap: 7 },
  emptyIcon: { fontSize: 19, color: '#4A9C88', fontWeight: '700' },
  stats: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 16, backgroundColor: '#F6F8F7', borderRadius: 12, marginVertical: 16 },
  stat: { alignItems: 'center', flex: 1 },
  statValue: { fontSize: 18, fontWeight: '800', color: '#398A78' },
  statLabel: { fontSize: 9, color: '#82928D', marginTop: 4 },
  detailHero: { alignItems: 'center', paddingVertical: 16 },
  detailCover: { height: 220, width: 150, borderRadius: 12, justifyContent: 'center', alignItems: 'center', padding: 15, elevation: 5, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 9 },
  detailCoverTitle: { fontSize: 18, fontWeight: '800', color: '#FFFDF3', textAlign: 'center' },
  detailTitle: { fontSize: 23, fontWeight: '800', color: '#263C37', marginTop: 6 },
  body: { fontSize: 13, color: '#687B74', lineHeight: 21, marginTop: 4 },
  bookMeta: { flexDirection: 'row', gap: 20, paddingVertical: 15 },
  metaText: { fontSize: 11, color: '#60766D' },
  button: { height: 48, borderRadius: 24, backgroundColor: '#55A18E', alignItems: 'center', justifyContent: 'center', marginVertical: 14 },
  buttonText: { fontSize: 13, color: '#FFFFFF', fontWeight: '700' },
  buttonSecondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#55A18E' },
  buttonTextSecondary: { color: '#438E7C' },
  buttonDisabled: { opacity: 0.55 },
  passwordStrength: { marginTop: -5, marginBottom: 14 },
  strengthTrack: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: '#EEF2F0' },
  strengthBar: { height: 5, borderRadius: 3 },
  strengthLabel: { fontSize: 11, fontWeight: '600', marginTop: 6 },
  passwordHint: { fontSize: 10, color: '#8A9791', marginTop: 3 },
  authBrand: { alignItems: 'center', paddingVertical: 30 },
  brandSymbol: { width: 66, height: 46, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', marginBottom: 12 },
  brandPage: { width: 28, height: 27, borderWidth: 2, borderColor: '#76C4B4', backgroundColor: '#F8FDFC' },
  brandPageLeft: { borderTopLeftRadius: 18, borderTopRightRadius: 4, borderBottomLeftRadius: 2, transform: [{ skewY: '-7deg' }] },
  brandPageRight: { borderTopRightRadius: 18, borderTopLeftRadius: 4, borderBottomRightRadius: 2, transform: [{ skewY: '7deg' }] },
  brandSpine: { position: 'absolute', width: 2, height: 28, backgroundColor: '#76C4B4', bottom: 0 },
  brandLeaf: { position: 'absolute', width: 11, height: 18, borderTopLeftRadius: 12, borderBottomRightRadius: 12, backgroundColor: '#76C4B4', right: 10, top: 0, transform: [{ rotate: '18deg' }] },
  authMark: { width: 68, height: 68, borderRadius: 22, backgroundColor: '#DCEFE8', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  authMarkText: { fontSize: 24, fontWeight: '800', letterSpacing: 1, color: '#398A78' },
  successMessage: { fontSize: 12, color: '#398A78', textAlign: 'center', marginBottom: 10 },
  errorMessage: { fontSize: 12, color: '#B34343', marginBottom: 4 },
  brand: { fontSize: 29, fontWeight: '800', color: '#499987' },
  fieldContainer: { position: 'relative', marginBottom: 12 },
  field: { height: 49, borderWidth: 1, borderColor: '#DCE9E3', borderRadius: 13, paddingHorizontal: 15, fontSize: 13, color: '#263C37' },
  fieldWithToggle: { paddingRight: 72 },
  visibilityButton: { position: 'absolute', right: 14, top: 0, height: 49, justifyContent: 'center', paddingHorizontal: 4 },
  visibilityText: { color: '#548A7C', fontSize: 12, fontWeight: '600' },
  authSwitch: { textAlign: 'center', fontSize: 12, color: '#548A7C', marginTop: 10, paddingVertical: 8 },
  profile: { alignItems: 'center', paddingVertical: 20 },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#D8EEE8', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  menuRow: { height: 51, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: '#E9EFEC', gap: 12 },
  menuIcon: { fontSize: 18, color: '#459681', width: 24 },
  menuText: { flex: 1, fontSize: 12, color: '#40534C' },
  chevron: { fontSize: 22, color: '#A7B3AE' },
  settingRow: { paddingVertical: 16, borderBottomWidth: 1, borderColor: '#E9EFEC', flexDirection: 'row', alignItems: 'center' },
});
