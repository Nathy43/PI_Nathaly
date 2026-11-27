import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { cancelAllScheduledNotificationsAsync } from '@/lib/device-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { exchangeGoogleOAuthCode } from '@/lib/google-oauth';
import { books, getBookRating, isBookRatingEstimated, type Book } from '@/constants/catalog';
import { borrowBook, getBookId, listActiveBookLoans, restartBookProgress, type BookLoan } from '@/lib/book-loans';
import { createReadingGroup, getReadingGroupInviteCode, joinPublicReadingGroup, joinReadingGroup, leaveReadingGroup, listMyReadingGroups, listPublicReadingGroups, listReadingGroupMessages, sendReadingGroupMessage, type ReadingGroup, type ReadingGroupMessage } from '@/lib/reading-groups';
import { getPasswordStrength, meetsPasswordRequirements } from '@/lib/password-rules';
import { useAuth } from '@/providers/auth-provider';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View, Platform, type ScrollViewInstance } from 'react-native';

const categories = ['Todos', 'Ficção', 'Romance', 'Fantasia', 'Drama', 'Aventura', 'Mistério', 'Biografia', 'Infantil', 'Suspense', 'Clássicos', 'Desenvolvimento pessoal'];
const featuredBookTitles = ['O Sol na Cabe\u00e7a', 'Um Estudo em Vermelho', 'Mem\u00f3rias P\u00f3stumas de Br\u00e1s Cubas', 'Jantar Secreto'];
const supportEmail = 'livrofacil@gmail.com';
const progressColors = ['#48A889', '#E4A15A', '#7895D2', '#B17BC2'];
const widgetOptions = [
  { id: 'progress', title: 'Minha jornada', description: 'Uma trilha colorida para cada capitulo.', widgetTitle: 'O pequeno pr\u00edncipe', widgetSubtitle: '35% da jornada', progress: 35, variant: 'journey' as const, background: '#DDF4FF', accent: '#2578B8', symbol: '\u{1F4DA}  >  \u2728  >  \u{1F3C1}' },
  { id: 'current', title: 'Livro da vez', description: 'Destaque para a historia que esta lendo.', widgetTitle: 'Leitura atual', widgetSubtitle: 'O pequeno pr\u00edncipe', progress: 35, variant: 'current' as const, background: '#FFE4D6', accent: '#C6503C', symbol: '\u{1F4D6}' },
  { id: 'daily', title: 'Missao de hoje', description: 'Uma meta divertida para manter seu ritmo.', widgetTitle: 'Missao de leitura', widgetSubtitle: '15 minutos para sua proxima conquista', progress: 50, variant: 'daily' as const, background: '#FFF0B8', accent: '#9A6412', symbol: '\u2600  *  \u2728  *  \u{1F525}' },
];
const faqItems = [
  { question: 'Como faço para criar uma conta?', answer: 'Acesse Cadastre-se na tela de entrada, preencha seus dados e confirme o endereço de e-mail pelo link enviado.' },
  { question: 'Esqueci minha senha. Como recupero o acesso?', answer: 'Na tela de login, toque em Esqueci minha senha. Enviaremos um link para o seu e-mail; abra-o para cadastrar uma nova senha.' },
  { question: 'Como encontro um livro?', answer: 'Abra Explorar livros e use a busca ou selecione uma categoria para filtrar o catálogo.' },
  { question: 'Como acompanho minhas leituras?', answer: 'Abra um livro e toque em Emprestar livro. Depois acompanhe o andamento em Meus livros.' },
];
type Screen = 'Início' | 'Meus livros' | 'Explorar' | 'Clubes' | 'Criar clube' | 'Descobrir clubes' | 'Detalhes do clube' | 'Perfil' | 'Entrar' | 'Cadastro' | 'Detalhes' | 'Configurações' | 'Ajuda e suporte' | 'Favoritos' | 'Notificações' | 'Lembretes de leitura' | 'Privacidade' | 'Dados pessoais' | 'Seguranca da conta' | 'Politica de privacidade' | 'Excluir conta' | 'Acessibilidade';

export default function HomeScreen() {
  const [screen, setScreen] = useState<Screen>('Início');
  const [authMode, setAuthMode] = useState<'Entrar' | 'Cadastro' | 'Recuperar senha'>('Entrar');
  const { session, loading: authLoading } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [textScale, setTextScale] = useState(1);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [selectedWidget, setSelectedWidget] = useState('none');
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [previous, setPrevious] = useState<Screen>('Entrar');
  const [selected, setSelected] = useState<Book>(books[0]);
  const [category, setCategory] = useState('Todos');
  const [query, setQuery] = useState('');
  const [borrowed, setBorrowed] = useState<BookLoan[]>([]);
  const [borrowedLoading, setBorrowedLoading] = useState(true);
  const [borrowedError, setBorrowedError] = useState('');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [tab, setTab] = useState('Em andamento');
  const completedLoanIdsSeen = useRef<string[]>([]);
  const readingLoans = borrowed.filter(loan => {
    const progress = Number(loan.progress_percent);
    return progress > 0 && progress < 100;
  });
  const currentReadingProgress = readingLoans.length
    ? Math.round(readingLoans.reduce((total, loan) => total + Number(loan.progress_percent), 0) / readingLoans.length)
    : 0;
  const visibleLoans = tab === 'Em andamento'
    ? borrowed.filter(loan => Number(loan.progress_percent) < 100)
    : borrowed.filter(loan => Number(loan.progress_percent) >= 100);
  const clubBookOptions = useMemo(() => {
    const loanedBookTitles = new Set(borrowed.map(loan => loan.book_title));
    return books.filter(book => loanedBookTitles.has(book.title));
  }, [borrowed]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [registered, setRegistered] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [myReadingGroups, setMyReadingGroups] = useState<ReadingGroup[]>([]);
  const [publicReadingGroups, setPublicReadingGroups] = useState<ReadingGroup[]>([]);
  const [selectedReadingGroup, setSelectedReadingGroup] = useState<ReadingGroup | null>(null);
  const [clubTab, setClubTab] = useState<'Livro' | 'Comentários'>('Livro');
  const [clubMessages, setClubMessages] = useState<ReadingGroupMessage[]>([]);
  const [clubMessageDraft, setClubMessageDraft] = useState('');
  const [clubInviteCode, setClubInviteCode] = useState('');
  const [clubDetailLoading, setClubDetailLoading] = useState(false);
  const [clubSearchQuery, setClubSearchQuery] = useState('');
  const [clubCategory, setClubCategory] = useState('Todos');
  const clubCategoryScrollRef = useRef<ScrollViewInstance | null>(null);
  const clubCategoryScrollOffset = useRef(0);
  const clubCategories = ['Todos', 'Romance', 'Suspense', 'Fantasia', 'Outros'];
  const filteredPublicReadingGroups = publicReadingGroups.filter(group => {
    const normalizedQuery = clubSearchQuery.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const searchableText = (group.book_title + ' ' + group.name + ' ' + group.book_author).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const bookCategory = books.find(book => book.title === group.book_title)?.category;
    const categoryMatches = clubCategory === 'Todos' || (clubCategory === 'Outros' ? !['Romance', 'Suspense', 'Fantasia'].includes(bookCategory ?? '') : bookCategory === clubCategory);
    return categoryMatches && searchableText.includes(normalizedQuery);
  });
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [groupsError, setGroupsError] = useState('');
  const [groupNotice, setGroupNotice] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupBookTitle, setGroupBookTitle] = useState('');
  const selectedClubBookTitle = clubBookOptions.some(book => book.title === groupBookTitle)
    ? groupBookTitle
    : clubBookOptions[0]?.title ?? '';
  const [groupIsPublic, setGroupIsPublic] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [groupSubmitting, setGroupSubmitting] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const pendingKey = 'livrofacil.google-oauth-pending';
    const cancelPendingLogin = () => {
      window.sessionStorage.removeItem(pendingKey);
      setIsSubmitting(false);
      setFeedback('Login com Google cancelado. Você pode tentar novamente quando quiser.');
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted && window.sessionStorage.getItem(pendingKey) === 'true') cancelPendingLogin();
    };
    window.addEventListener('pageshow', handlePageShow);

    const callbackUrl = new URL(window.location.href);
    const query = new URLSearchParams(callbackUrl.search);
    const fragment = new URLSearchParams(callbackUrl.hash.replace(/^#/, ''));
    const getParam = (key: string) => query.get(key) ?? fragment.get(key);
    const code = getParam('code');
    const oauthError = getParam('error_description') ?? getParam('error');

    if (!code && !oauthError) {
      if (window.sessionStorage.getItem(pendingKey) === 'true') cancelPendingLogin();
      return () => window.removeEventListener('pageshow', handlePageShow);
    }

    window.history.replaceState({}, document.title, callbackUrl.pathname);
    window.sessionStorage.removeItem(pendingKey);
    if (oauthError) {
      const normalizedError = oauthError.toLowerCase();
      void Promise.resolve().then(() => setFeedback(normalizedError.includes('access_denied') || normalizedError.includes('cancel')
        ? 'Login com Google cancelado. Você pode tentar novamente quando quiser.'
        : 'O Google não concluiu o login. Confira as configurações do provedor no Supabase e tente novamente.'));
    } else if (code) {
      void supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
        if (error) setFeedback('Não foi possível concluir o login com Google. Confira o redirecionamento no Supabase e tente novamente.');
      }).catch(() => {
        setFeedback('Não foi possível concluir o login com Google. Verifique sua conexão e tente novamente.');
      });
    }

    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);
  const [recoverySent, setRecoverySent] = useState(false);
  const [expandedFaq, setExpandedFaq] = useState<string | null>(null);
  const [privacyName, setPrivacyName] = useState(''); const [privacyEmail, setPrivacyEmail] = useState(''); const [privacyPhone, setPrivacyPhone] = useState('');
  const [privacyBusy, setPrivacyBusy] = useState(false); const [privacyNotice, setPrivacyNotice] = useState('');
  const [deleteAccountEmail, setDeleteAccountEmail] = useState('');
  const [deleteAccountPassword, setDeleteAccountPassword] = useState('');
  const [accountDeletionComplete, setAccountDeletionComplete] = useState(false);
  const [newAccountPassword, setNewAccountPassword] = useState(''); const [confirmAccountPassword, setConfirmAccountPassword] = useState('');
  useEffect(() => {
    let mounted = true;
    AsyncStorage.multiGet(['@livrofacil/dark-mode', '@livrofacil/notifications-enabled', '@livrofacil/reading-widget', '@livrofacil/text-scale']).then(entries => {
      if (!mounted) return;
      const values = Object.fromEntries(entries);
      setDarkMode(values['@livrofacil/dark-mode'] === 'true');
      setNotificationsEnabled(values['@livrofacil/notifications-enabled'] === 'true');
      const savedTextScale = Number(values['@livrofacil/text-scale']);
      if (Number.isFinite(savedTextScale) && savedTextScale >= 0.8 && savedTextScale <= 1.4) setTextScale(savedTextScale);
      const widgetChoice = values['@livrofacil/reading-widget'];
      if (widgetChoice === 'none' || widgetOptions.some(option => option.id === widgetChoice)) setSelectedWidget(widgetChoice ?? 'none');
      setSettingsLoaded(true);
    }).catch(() => setSettingsLoaded(true));
    return () => { mounted = false; };
  }, []);
  useFocusEffect(useCallback(() => {
    const userId = session?.user.id;
    if (!userId) return;
    let active = true;
    listActiveBookLoans(userId)
      .then(loans => {
        if (!active) return;
        const completedIds = loans.filter(loan => Number(loan.progress_percent) >= 100).map(loan => loan.id);
        if (completedIds.some(id => !completedLoanIdsSeen.current.includes(id))) setTab('Lido anteriormente');
        completedLoanIdsSeen.current = completedIds;
        setBorrowed(loans);
        setBorrowedError('');
      })
      .catch(() => { if (active) setBorrowedError('N\u00e3o foi poss\u00edvel carregar seus empr\u00e9stimos.'); })
      .finally(() => { if (active) setBorrowedLoading(false); });
    return () => { active = false; };
  }, [session?.user.id]));
  useEffect(() => {
    if (!settingsLoaded) return;
    AsyncStorage.multiSet([['@livrofacil/dark-mode', String(darkMode)], ['@livrofacil/notifications-enabled', String(notificationsEnabled)], ['@livrofacil/reading-widget', selectedWidget], ['@livrofacil/text-scale', String(textScale)]]).catch(() => {});
  }, [darkMode, notificationsEnabled, selectedWidget, settingsLoaded, textScale]);
  const mainScrollRef = useRef<ScrollViewInstance | null>(null);
  const categoryScrollRef = useRef<ScrollViewInstance | null>(null);
  const categoryScrollOffset = useRef(0);
  const clubBookScrollRef = useRef<ScrollViewInstance | null>(null);
  const clubBookScrollOffset = useRef(0);
  const canScrollCategoriesBackRef = useRef(false);
  const [canScrollCategoriesBack, setCanScrollCategoriesBack] = useState(false);
  const exploreCategoryScrollRef = useRef<ScrollViewInstance | null>(null);
  const exploreCategoryScrollOffset = useRef(0);
  const [canScrollExploreCategoriesBack, setCanScrollExploreCategoriesBack] = useState(false);
  const featuredScrollRef = useRef<ScrollViewInstance | null>(null);
  const featuredScrollOffset = useRef(0);
  const canScrollFeaturedBackRef = useRef(false);
  const [canScrollFeaturedBack, setCanScrollFeaturedBack] = useState(false);
  const normalizeSearchText = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
  const searchResults = useMemo(() => { const normalizedQuery = normalizeSearchText(query); return books.filter(b => normalizeSearchText(`${b.title} ${b.author}`).includes(normalizedQuery)); }, [query]);
  const filtered = useMemo(() => searchResults.filter(b => category === 'Todos' || b.category === category), [category, searchResults]);
  const appStyles = useMemo(() => scaleTextStyles(darkMode ? darkStyles : styles, textScale), [darkMode, textScale]);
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
  const updateExploreCategoryScrollOffset = (offset: number) => {
    exploreCategoryScrollOffset.current = offset;
    setCanScrollExploreCategoriesBack(offset > 12);
  };
  const scrollExploreCategories = (direction: -1 | 1) => {
    const nextOffset = Math.max(0, exploreCategoryScrollOffset.current + 190 * direction);
    exploreCategoryScrollRef.current?.scrollTo({ x: nextOffset, animated: true });
    updateExploreCategoryScrollOffset(nextOffset);
  };
  const scrollClubCategories = (direction: -1 | 1) => {
    const nextOffset = Math.max(0, clubCategoryScrollOffset.current + 145 * direction);
    clubCategoryScrollOffset.current = nextOffset;
    clubCategoryScrollRef.current?.scrollTo({ x: nextOffset, animated: true });
  };
  const updateFeaturedScrollOffset = (offset: number) => {
    featuredScrollOffset.current = offset;
    const canGoBack = offset > 12;
    if (canScrollFeaturedBackRef.current !== canGoBack) {
      canScrollFeaturedBackRef.current = canGoBack;
      setCanScrollFeaturedBack(canGoBack);
    }
  };
  const scrollFeatured = (direction: -1 | 1) => {
    const nextOffset = Math.max(0, featuredScrollOffset.current + 190 * direction);
    featuredScrollRef.current?.scrollTo({ x: nextOffset, animated: true });
    updateFeaturedScrollOffset(nextOffset);
  };
  const goDetails = (book: Book) => { setSelected(book); setPrevious(screen); setScreen('Detalhes'); };
  const open = (s: Screen) => setScreen(s);
  const adjustTextScale = (amount: number) => setTextScale(current => Math.round(Math.max(0.8, Math.min(1.4, current + amount)) * 100) / 100);
  const openMyBooks = () => { setTab('Em andamento'); open('Meus livros'); };
  const loadMyGroups = async () => {
    setGroupsLoading(true);
    setGroupsError('');
    try { setMyReadingGroups(await listMyReadingGroups()); }
    catch { setGroupsError('Não foi possível carregar os clubes. Confira se a migração de grupos foi aplicada no Supabase.'); }
    finally { setGroupsLoading(false); }
  };
  const loadPublicGroups = async () => {
    setGroupsLoading(true);
    setGroupsError('');
    try { setPublicReadingGroups(await listPublicReadingGroups()); }
    catch { setGroupsError('Não foi possível carregar os clubes. Confira se a migração de grupos foi aplicada no Supabase.'); }
    finally { setGroupsLoading(false); }
  };
  const openClubs = () => {
    setGroupsError('');
    setGroupNotice('');
    setScreen('Clubes');
    void loadMyGroups();
  };
  const openClubDiscovery = () => {
    setGroupsError('');
    setGroupNotice('');
    setScreen('Descobrir clubes');
    mainScrollRef.current?.scrollTo({ y: 0, animated: true });
    void loadPublicGroups();
  };
  const submitCreateReadingGroup = async () => {
    const book = clubBookOptions.find(item => item.title === selectedClubBookTitle);
    setGroupsError('');
    setGroupNotice('');
    if (groupName.trim().length < 2) { setGroupsError('O nome do clube precisa ter pelo menos 2 caracteres.'); return; }
    if (groupName.trim().length > 50) { setGroupsError('O nome do clube pode ter até 50 caracteres.'); return; }
    if (groupDescription.length > 300) { setGroupsError('A descrição pode ter até 300 caracteres.'); return; }
    if (!book) { setGroupsError('Empreste um livro antes de criar um clube.'); return; }
    setGroupSubmitting(true);
    try {
      const created = await createReadingGroup({ name: groupName.trim(), description: groupDescription.trim(), bookId: getBookId(book.title), bookTitle: book.title, bookAuthor: book.author, isPublic: groupIsPublic });
      setGroupNotice('Clube criado! Compartilhe o código de convite: ' + created.invite_code);
      setGroupName('');
      setGroupDescription('');
      setScreen('Clubes');
      void loadMyGroups();
    } catch {
      setGroupsError('Não foi possível criar o clube. Confira sua conexão e tente novamente.');
    } finally {
      setGroupSubmitting(false);
    }
  };
  const submitJoinReadingGroup = async () => {
    if (!inviteCode.trim()) { setGroupsError('Digite o código de convite.'); return; }
    setGroupSubmitting(true);
    setGroupsError('');
    setGroupNotice('');
    try {
      const joined = await joinReadingGroup(inviteCode.trim());
      setGroupNotice('Você entrou no clube “' + joined.name + '”.');
      setInviteCode('');
      setScreen('Clubes');
      void loadMyGroups();
    } catch {
      setGroupsError('Não encontramos esse código. Confira e tente novamente.');
    } finally {
      setGroupSubmitting(false);
    }
  };
  const submitJoinPublicGroup = async (groupId: string, name: string) => {
    setGroupSubmitting(true);
    setGroupsError('');
    try {
      await joinPublicReadingGroup(groupId);
      setGroupNotice('Você entrou no clube “' + name + '”.');
      setScreen('Clubes');
      void loadMyGroups();
    } catch {
      setGroupsError('Não foi possível entrar nesse clube agora. Tente novamente.');
    } finally {
      setGroupSubmitting(false);
    }
  };

  const loadReadingGroupDetails = async (group: ReadingGroup) => {
    setClubDetailLoading(true);
    setGroupsError('');
    try {
      const [messages, inviteCode] = await Promise.all([
        listReadingGroupMessages(group.group_id),
        getReadingGroupInviteCode(group.group_id),
      ]);
      setClubMessages(messages);
      setClubInviteCode(inviteCode);
    } catch {
      setGroupsError('Nao foi possivel carregar os dados do clube. Tente novamente.');
    } finally {
      setClubDetailLoading(false);
    }
  };
  const openMyReadingGroup = (group: ReadingGroup) => {
    const memberGroup = { ...group, is_member: true };
    setSelectedReadingGroup(memberGroup);
    setClubTab('Livro');
    setClubMessageDraft('');
    setClubMessages([]);
    setClubInviteCode('');
    setGroupsError('');
    setScreen('Detalhes do clube');
    void loadReadingGroupDetails(memberGroup);
  };
  const postClubMessage = async () => {
    if (!selectedReadingGroup || !session?.user.id || !clubMessageDraft.trim() || groupSubmitting) return;
    setGroupSubmitting(true);
    setGroupsError('');
    try {
      const message = await sendReadingGroupMessage(selectedReadingGroup.group_id, session.user.id, clubMessageDraft);
      setClubMessages(current => [...current, message]);
      setClubMessageDraft('');
    } catch {
      setGroupsError('Nao foi possivel enviar seu comentario. Tente novamente.');
    } finally {
      setGroupSubmitting(false);
    }
  };
  const exitReadingGroup = async () => {
    if (!selectedReadingGroup || groupSubmitting) return;
    setGroupSubmitting(true);
    setGroupsError('');
    try {
      await leaveReadingGroup(selectedReadingGroup.group_id);
      setMyReadingGroups(current => current.filter(group => group.group_id !== selectedReadingGroup.group_id));
      setSelectedReadingGroup(null);
      setGroupNotice('Voce saiu do clube.');
      setScreen('Clubes');
      void loadMyGroups();
    } catch {
      setGroupsError('Nao foi possivel sair do clube. Tente novamente.');
    } finally {
      setGroupSubmitting(false);
    }
  };
  const openLoanReader = (loan: BookLoan) => router.push({ pathname: '/reader/[bookId]', params: { bookId: loan.book_id } });
  const selectedLoan = borrowed.find(loan => loan.book_title === selected.title);
  const selectedLoanCompleted = Number(selectedLoan?.progress_percent ?? 0) >= 100;
  const handleSelectedLoanAction = async () => {
    if (!selectedLoan) return borrow();
    if (!selectedLoanCompleted) return openLoanReader(selectedLoan);
    if (!session?.user.id) return;
    setIsSubmitting(true);
    setBorrowedError('');
    try {
      const restartedLoan = await restartBookProgress(session.user.id, selectedLoan.id);
      setBorrowed(current => current.map(loan => loan.id === restartedLoan.id ? restartedLoan : loan));
      openLoanReader(restartedLoan);
    } catch {
      setBorrowedError('N\u00e3o foi poss\u00edvel reiniciar a leitura. Tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };
  const borrow = async () => {
    if (!session?.user.id) { setBorrowedError('Entre na sua conta para emprestar um livro.'); return; }
    setBorrowedError('');
    setIsSubmitting(true);
    try {
      const { data: { session: currentSession }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !currentSession) {
        setBorrowedError('Sua sessão expirou. Entre novamente para emprestar este livro.');
        return;
      }

      let loan: BookLoan;
      try {
        loan = await borrowBook(currentSession.user.id, selected.title);
      } catch (error) {
        const issue = typeof error === 'object' && error !== null
          ? error as { message?: unknown; code?: unknown }
          : null;
        const expired = issue?.code === 'PGRST303' || (typeof issue?.message === 'string' && /jwt expired/i.test(issue.message));
        if (!expired) throw error;

        const { data: { session: refreshedSession }, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError || !refreshedSession) {
          setBorrowedError('Sua sessão expirou. Entre novamente para emprestar este livro.');
          return;
        }
        loan = await borrowBook(refreshedSession.user.id, selected.title);
      }
      setBorrowed(current => current.some(item => item.id === loan.id) ? current : [loan, ...current]);
      openLoanReader(loan);
    } catch (error) {
      const issue = typeof error === 'object' && error !== null
        ? error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown }
        : null;
      const details = typeof issue?.message === 'string'
        ? issue.message
        : error instanceof Error ? error.message : JSON.stringify(error);
      const code = typeof issue?.code === 'string' ? issue.code : '';
      const hint = typeof issue?.hint === 'string' ? issue.hint : '';
      if (code === 'PGRST205' || /book_loans|schema cache|does not exist/i.test(details)) {
        setBorrowedError('A tabela book_loans não foi encontrada. Execute a migração SQL no Supabase.');
      } else if (code === '42501' || /permission|row-level security|rls|policy/i.test(details)) {
        setBorrowedError(`O Supabase bloqueou o empréstimo (${code || 'RLS'}): ${details}${hint ? ` Dica: ${hint}` : ''}`);
      } else {
        setBorrowedError(`Erro do Supabase${code ? ` (${code})` : ''}: ${details}${hint ? ` Dica: ${hint}` : ''}`);
      }    } finally { setIsSubmitting(false); }
  };
  const toggleFavorite = () => setFavorites(current => current.includes(selected.title) ? current.filter(title => title !== selected.title) : [...current, selected.title]);
  const setNotificationsPreference = (enabled: boolean) => {
    setNotificationsEnabled(enabled);
    if (!enabled && Platform.OS !== 'web') void cancelAllScheduledNotificationsAsync().catch(() => {});
  };
  const updateReadingWidget = (widgetId: string) => {
    setSelectedWidget(widgetId);
    const option = widgetOptions.find(item => item.id === widgetId);
    if (!option || Platform.OS === 'web') return;
    try {
      void import('@/widgets/ReadingWidget').then(({ default: widget }) => {
        widget.updateSnapshot({ title: option.widgetTitle, subtitle: option.widgetSubtitle, progress: option.progress, variant: option.variant, background: option.background, accent: option.accent, symbol: option.symbol });
      }).catch(() => {});
    } catch { /* Widget APIs are available in a development build, not Expo Go. */ }
  };
  const openPersonalData = () => {
    const user = session?.user;
    setPrivacyName(typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '');
    setPrivacyEmail(user?.email ?? '');
    setPrivacyPhone(typeof user?.user_metadata?.phone === 'string' ? user.user_metadata.phone : '');
    setPrivacyNotice(''); open('Dados pessoais');
  };
  const savePersonalData = async () => {
    if (!session?.user) return;
    if (!privacyName.trim() || !privacyEmail.trim()) { setPrivacyNotice('Informe seu nome e e-mail.'); return; }
    setPrivacyBusy(true); setPrivacyNotice('');
    try {
      const emailChanged = privacyEmail.trim().toLowerCase() !== (session.user.email ?? '').toLowerCase();
      const { error } = await supabase.auth.updateUser({ ...(emailChanged ? { email: privacyEmail.trim().toLowerCase() } : {}), data: { full_name: privacyName.trim(), phone: privacyPhone.trim() } });
      if (error) { setPrivacyNotice('Nao foi possivel salvar: ' + error.message); return; }
      setPrivacyNotice(emailChanged ? 'Dados salvos. Confirme a alteracao pelo link enviado ao novo e-mail.' : 'Dados pessoais atualizados.');
    } catch { setPrivacyNotice('Nao foi possivel conectar. Tente novamente.'); } finally { setPrivacyBusy(false); }
  };
  const saveAccountPassword = async () => {
    setPrivacyNotice('');
    if (!meetsPasswordRequirements(newAccountPassword)) { setPrivacyNotice('Use no minimo 8 caracteres, letras, numeros e caractere especial.'); return; }
    if (newAccountPassword !== confirmAccountPassword) { setPrivacyNotice('As senhas nao coincidem.'); return; }
    setPrivacyBusy(true);
    try { const { error } = await supabase.auth.updateUser({ password: newAccountPassword }); if (error) { setPrivacyNotice('Nao foi possivel alterar a senha: ' + error.message); return; } setNewAccountPassword(''); setConfirmAccountPassword(''); setPrivacyNotice('Senha alterada com sucesso.'); }
    catch { setPrivacyNotice('Nao foi possivel conectar. Tente novamente.'); } finally { setPrivacyBusy(false); }
  };
  const signOutOtherSessions = async () => {
    setPrivacyBusy(true); setPrivacyNotice('');
    try { const { error } = await supabase.auth.signOut({ scope: 'others' }); setPrivacyNotice(error ? 'Nao foi possivel encerrar sessoes: ' + error.message : 'Outras sessoes encerradas. Este aparelho continua conectado.'); }
    catch { setPrivacyNotice('Nao foi possivel conectar. Tente novamente.'); } finally { setPrivacyBusy(false); }
  };
  const requestAccountDeletion = async () => {
    const accountEmail = session?.user.email?.trim().toLowerCase();
    const enteredEmail = deleteAccountEmail.trim().toLowerCase();
    setPrivacyNotice('');
    setAccountDeletionComplete(false);

    if (!session?.user.id || !accountEmail) {
      setPrivacyNotice('Entre novamente na sua conta para continuar.');
      return;
    }
    if (!enteredEmail || enteredEmail !== accountEmail) {
      setPrivacyNotice('Digite o mesmo e-mail usado nesta conta.');
      return;
    }
    if (!deleteAccountPassword) {
      setPrivacyNotice('Digite a senha da sua conta para confirmar.');
      return;
    }

    setPrivacyBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: enteredEmail,
        password: deleteAccountPassword,
      });
      if (error || data.user?.id !== session.user.id || !data.session?.access_token) {
        setPrivacyNotice('E-mail ou senha incorretos. A conta n\u00e3o foi exclu\u00edda.');
        return;
      }

      const { error: deletionError } = await supabase.functions.invoke('delete-account', {
        headers: { Authorization: 'Bearer ' + data.session.access_token },
      });
      if (deletionError) {
        setPrivacyNotice('N\u00e3o foi poss\u00edvel excluir. Confirme se a Edge Function delete-account foi publicada no Supabase.');
        return;
      }

      setAccountDeletionComplete(true);
      setPrivacyNotice('Sua conta e os dados associados foram exclu\u00eddos.');
      setDeleteAccountEmail('');
      setDeleteAccountPassword('');
      await supabase.auth.signOut({ scope: 'local' });
      setScreen('In\u00edcio');
      setFeedback('Sua conta foi exclu\u00edda com sucesso.');
    } catch {
      setPrivacyNotice('N\u00e3o foi poss\u00edvel confirmar ou excluir a conta. Tente novamente.');
    } finally {
      setDeleteAccountPassword('');
      setPrivacyBusy(false);
    }
  };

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

  const loginWithGoogle = async () => {
    if (isSubmitting) return;
    setFeedback('');
    if (Platform.OS !== 'web' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
      setFeedback('Para testar o login Google no celular, use uma development build do LivroF\u00e1cil. O Expo Go n\u00e3o aceita um scheme pr\u00f3prio para o retorno OAuth.');
      return;
    }
    setIsSubmitting(true);
    const redirectTo = Platform.OS === 'web' ? window.location.origin : Linking.createURL('auth/callback');
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
      });
      if (error) throw error;
      if (!data.url) throw new Error('OAuth URL unavailable');

      if (Platform.OS === 'web') {
        window.sessionStorage.setItem('livrofacil.google-oauth-pending', 'true');
        window.location.assign(data.url);
        return;
      }

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== 'success') {
        setFeedback('Login com Google cancelado. Você pode tentar novamente quando quiser.');
        return;
      }

      const callbackUrl = new URL(result.url);
      const query = new URLSearchParams(callbackUrl.search);
      const fragment = new URLSearchParams(callbackUrl.hash.replace(/^#/, ''));
      const getParam = (key: string) => query.get(key) ?? fragment.get(key);
      const oauthError = getParam('error_description') ?? getParam('error');
      if (oauthError) {
        const normalizedError = oauthError.toLowerCase();
        if (normalizedError.includes('access_denied') || normalizedError.includes('cancel')) {
          setFeedback('Login com Google cancelado. Você pode tentar novamente quando quiser.');
          return;
        }
        throw new Error('Google OAuth configuration failed');
      }

      const code = getParam('code');
      if (!code) throw new Error('OAuth authorization code missing');
      await exchangeGoogleOAuthCode(code);
      setScreen('Início');
      setRegistered(false);
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : '';
      if (message.includes('provider') && (message.includes('not enabled') || message.includes('unsupported'))) {
        setFeedback('O login com Google ainda não está ativado em Authentication → Sign In / Providers no Supabase.');
      } else if (message.includes('redirect') || message.includes('allow list') || message.includes('allowlist') || message.includes('not allowed')) {
        setFeedback('O endereço de retorno foi bloqueado. Adicione ' + redirectTo + ' em Authentication → URL Configuration → Redirect URLs no Supabase.');
      } else if (message.includes('access_denied') || message.includes('cancel')) {
        setFeedback('Login com Google cancelado. Você pode tentar novamente quando quiser.');
      } else {
        setFeedback('Não foi possível entrar com Google. Confira a configuração do provedor e tente novamente.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };
  const recoverPassword = async () => {
    if (!email.trim()) { setFeedback('Informe seu e-mail para receber o link de recuperação.'); return; }
    setRecoverySent(false);
    setIsSubmitting(true);
    try {
      const redirectTo = Platform.OS === 'web' ? window.location.origin + '/reset-password' : Linking.createURL('reset-password');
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

  const submitSearch = () => { if (screen === 'Início') setCategory('Todos'); setScreen('Explorar'); };
const renderSearch = () => <View style={appStyles.search}><TouchableOpacity accessibilityRole="button" accessibilityLabel="Buscar livros" onPress={submitSearch}><Text style={appStyles.searchIcon}>{String.fromCharCode(8981)}</Text></TouchableOpacity><TextInput value={query} onChangeText={setQuery} onSubmitEditing={submitSearch} returnKeyType="search" placeholder="Buscar livros, autores, gêneros..." placeholderTextColor="#91A5A0" style={appStyles.searchInput} /><View style={appStyles.searchDivider} /><TouchableOpacity accessibilityRole="button" accessibilityLabel="Abrir filtros" onPress={submitSearch} style={appStyles.searchFilterButton}><View style={appStyles.filterIcon}><View style={appStyles.filterTrack}><View style={[appStyles.filterKnob, { left: 3 }]} /></View><View style={appStyles.filterTrack}><View style={[appStyles.filterKnob, { left: 11 }]} /></View><View style={appStyles.filterTrack}><View style={[appStyles.filterKnob, { left: 6 }]} /></View></View></TouchableOpacity></View>;
  const renderBookCard = ({ book, horizontal = false }: { book: Book; horizontal?: boolean }) => <TouchableOpacity style={[appStyles.bookCard, horizontal && appStyles.bookHorizontal]} onPress={() => goDetails(book)}><View style={[appStyles.cover, horizontal && appStyles.coverHorizontal, { backgroundColor: book.color }]}>{book.coverImage ? <Image source={book.coverImage} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={"Capa de " + book.title} /> : <Text style={appStyles.bookInitial}>{book.cover}</Text>}</View><View style={[appStyles.bookInfo, horizontal && appStyles.bookInfoHorizontal]}><Text numberOfLines={2} ellipsizeMode="tail" style={appStyles.bookTitle}>{book.title}</Text><Text numberOfLines={1} ellipsizeMode="tail" style={appStyles.muted}>{book.author}</Text><Text style={appStyles.rating}>{String.fromCharCode(9733).repeat(Math.round(getBookRating(book)))}{String.fromCharCode(9734).repeat(5 - Math.round(getBookRating(book)))} <Text style={appStyles.muted}>{getBookRating(book).toFixed(1)}{isBookRatingEstimated(book) ? "*" : ""}</Text></Text></View></TouchableOpacity>;
  const renderBottom = () => <View style={appStyles.bottom}>{[{ label: 'Início', icon: '⌂' }, { label: 'Meus livros', icon: '' }, { label: 'Explorar', icon: '⌕' }, { label: 'Clubes', icon: '' }].map(({ label, icon }) => {
    const selectedItem = label === 'Clubes' ? ['Clubes', 'Criar clube', 'Descobrir clubes'].includes(screen) : screen === label;
    return <TouchableOpacity key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: selectedItem }} onPress={() => {
      if (label === 'Meus livros') openMyBooks();
      else if (label === 'Clubes') openClubs();
      else open(label as Screen);
    }} style={[appStyles.navItem, selectedItem && appStyles.navItemActive]}><View style={appStyles.navIconSlot}>{label === 'Meus livros' ? <View style={appStyles.openBookIcon}><View style={[appStyles.openBookPage, appStyles.openBookPageLeft, selectedItem && appStyles.openBookPageActive]} /><View style={[appStyles.openBookPage, appStyles.openBookPageRight, selectedItem && appStyles.openBookPageActive]} /></View> : label === 'Clubes' ? <View style={appStyles.groupsNavIcon}><View style={[appStyles.groupsNavHead, appStyles.groupsNavHeadLeft, selectedItem && appStyles.groupsNavIconActive]} /><View style={[appStyles.groupsNavHead, appStyles.groupsNavHeadRight, selectedItem && appStyles.groupsNavIconActive]} /><View style={[appStyles.groupsNavBody, appStyles.groupsNavBodyLeft, selectedItem && appStyles.groupsNavIconActive]} /><View style={[appStyles.groupsNavBody, appStyles.groupsNavBodyRight, selectedItem && appStyles.groupsNavIconActive]} /></View> : <Text style={[appStyles.navIcon, selectedItem && appStyles.navIconActive]}>{icon}</Text>}</View><Text numberOfLines={1} style={[appStyles.navLabel, selectedItem && appStyles.navLabelActive]}>{label}</Text></TouchableOpacity>;
  })}</View>;
  const renderButton = ({ title, onPress, secondary = false, disabled = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) => <TouchableOpacity disabled={disabled} onPress={onPress} style={[appStyles.button, secondary && appStyles.buttonSecondary, disabled && appStyles.buttonDisabled]}><Text style={[appStyles.buttonText, secondary && appStyles.buttonTextSecondary]}>{title}</Text></TouchableOpacity>;

  if (authLoading) return <SafeAreaView style={appStyles.safe}><StatusBar barStyle={darkMode ? "light-content" : "dark-content"} /></SafeAreaView>;
  const metadataName = session?.user.user_metadata?.full_name ?? session?.user.user_metadata?.name ?? session?.user.user_metadata?.preferred_username;
  const profileName = typeof metadataName === 'string' && metadataName.trim() ? metadataName.trim() : session?.user.email?.split('@')[0] || 'Leitora';
  const metadataPhoto = session?.user.user_metadata?.avatar_url ?? session?.user.user_metadata?.picture;
  const profilePhoto = typeof metadataPhoto === 'string' && metadataPhoto.trim() ? metadataPhoto : null;
  const firstName = profileName.split(/\s+/)[0] || 'Leitora';
  const profileInitial = profileName.charAt(0).toLocaleUpperCase('pt-BR');
  return <SafeAreaView style={appStyles.safe}><StatusBar barStyle={darkMode ? "light-content" : "dark-content"} />
    <ScrollView ref={mainScrollRef} contentContainerStyle={appStyles.content} showsVerticalScrollIndicator={screen === 'Explorar'} persistentScrollbar={screen === 'Explorar'}>
      {session && screen === 'Início' && <>
                <View style={appStyles.homeBrand}>
          <View style={appStyles.homeBrandLogo}>
            <View style={appStyles.homeBrandSymbol}>
              <View style={[appStyles.homeBrandPage, appStyles.homeBrandPageLeft]} />
              <View style={[appStyles.homeBrandPage, appStyles.homeBrandPageRight]} />
              <View style={appStyles.homeBrandSpine} />
              <View style={appStyles.homeBrandLeaf} />
            </View>
            <Text style={appStyles.homeBrandText}>{'LivroF\u00e1cil'}</Text>
          </View>
                    <View style={appStyles.homeActions}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Favoritos" onPress={() => open('Favoritos')} style={appStyles.homeActionButton}>
              <Text style={appStyles.homeFavoriteIcon}>{String.fromCharCode(9825)}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Perfil" onPress={() => open('Perfil')} style={appStyles.homeActionButton}>
              <View style={appStyles.homeProfileIcon}><View style={appStyles.homeProfileHead} /><View style={appStyles.homeProfileBody} /></View>
            </TouchableOpacity>
          </View>
        </View>
        {renderSearch()}
        <View style={[appStyles.greeting, appStyles.homeGreeting]}><View><Text style={appStyles.homeGreetingTitle}>Olá, {firstName}</Text><Text style={appStyles.subtitle}>O que vamos ler hoje?</Text></View></View>
        {query.trim().length > 0 && <>
          <Text style={appStyles.resultCount}>{searchResults.length} {searchResults.length === 1 ? 'livro encontrado' : 'livros encontrados'}</Text>
          {searchResults.map(book => <View key={book.title}>{renderBookCard({ book, horizontal: true })}</View>)}
          {searchResults.length === 0 && <Text style={appStyles.muted}>Nenhum livro encontrado. Tente outro título ou autor.</Text>}
        </>}
        {query.trim().length === 0 && <>        <View style={appStyles.sectionHeader}>
          <Text style={appStyles.sectionTitle}>Categorias</Text>
          <View style={appStyles.categoryArrows}>
            {canScrollCategoriesBack && <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Voltar categorias"
              onPress={() => scrollCategories(-1)}
              style={appStyles.categoryArrowButton}
            ><Text style={appStyles.categoryArrow}>‹</Text></TouchableOpacity>}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Próximas categorias"
              onPress={() => scrollCategories(1)}
              style={appStyles.categoryArrowButton}
            ><Text style={appStyles.categoryArrow}>›</Text></TouchableOpacity>
          </View>
        </View>
        <ScrollView
          ref={categoryScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScroll={event => updateCategoryScrollOffset(event.nativeEvent.contentOffset.x)}
          scrollEventThrottle={16}
          contentContainerStyle={appStyles.categoryRow}
        >
          {categories.slice(1).map(c => <TouchableOpacity key={c} onPress={() => { setCategory(c); open('Explorar'); }} style={appStyles.category}><Text style={appStyles.categoryText}>{c}</Text></TouchableOpacity>)}
        </ScrollView>
        <View style={appStyles.sectionHeader}>
          <Text style={appStyles.sectionTitle}>Destaques</Text>
          <View style={appStyles.categoryArrows}>
            {canScrollFeaturedBack && <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Voltar destaques"
              onPress={() => scrollFeatured(-1)}
              style={appStyles.categoryArrowButton}
            ><Text style={appStyles.categoryArrow}>‹</Text></TouchableOpacity>}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Próximos destaques"
              onPress={() => scrollFeatured(1)}
              style={appStyles.categoryArrowButton}
            ><Text style={appStyles.categoryArrow}>›</Text></TouchableOpacity>
          </View>
        </View>
        <ScrollView
          ref={featuredScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScroll={event => updateFeaturedScrollOffset(event.nativeEvent.contentOffset.x)}
          scrollEventThrottle={16}
          contentContainerStyle={appStyles.featureRow}
        >
          {books.filter(b => featuredBookTitles.includes(b.title)).map(b=><View key={b.title}>{renderBookCard({ book: b })}</View>)}
        </ScrollView>
        </>}
      </>}
      {session && screen === 'Clubes' && <>
        <View style={appStyles.clubScreenHeader}><Text style={appStyles.heading}>Clubes do Livro</Text><Text style={appStyles.subtitle}>Compartilhe leituras e descubra histórias com outras pessoas.</Text></View>
        <View style={appStyles.clubActionList}>
          <TouchableOpacity accessibilityRole="button" onPress={() => { setGroupsError(''); setGroupNotice(''); setGroupBookTitle(clubBookOptions[0]?.title ?? ''); setScreen('Criar clube'); }} style={appStyles.clubActionCard}>
            <View style={appStyles.clubActionIcon}><Text style={appStyles.clubActionIconText}>＋</Text></View><View style={appStyles.clubActionCopy}><Text style={appStyles.clubActionTitle}>Criar um clube</Text><Text style={appStyles.clubActionDescription}>Crie seu próprio clube, escolha as leituras e convide pessoas para participar.</Text></View><Text style={appStyles.clubActionArrow}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={openClubDiscovery} style={appStyles.clubActionCard}>
            <View style={appStyles.clubActionIcon}><Text style={appStyles.clubActionIconText}>⌕</Text></View><View style={appStyles.clubActionCopy}><Text style={appStyles.clubActionTitle}>Entrar em um clube</Text><Text style={appStyles.clubActionDescription}>Descubra clubes existentes ou entre em um clube usando um código de convite.</Text></View><Text style={appStyles.clubActionArrow}>›</Text>
          </TouchableOpacity>
        </View>
        {groupNotice ? <View style={appStyles.clubNotice}><Text style={appStyles.successMessage}>{groupNotice}</Text></View> : null}
        {groupsError ? <Text style={appStyles.errorMessage}>{groupsError}</Text> : null}
        <Text style={appStyles.sectionTitle}>Seus clubes</Text>
        {groupsLoading ? <Text style={appStyles.muted}>Carregando seus clubes...</Text> : myReadingGroups.length ? myReadingGroups.map(group => <TouchableOpacity accessibilityRole="button" key={group.group_id} onPress={() => openMyReadingGroup(group)} style={appStyles.clubListCard}><View style={appStyles.clubListIcon}><Text style={appStyles.clubListIconText}>{'\u{1F4D6}'}</Text></View><View style={appStyles.clubListCopy}><Text numberOfLines={1} style={appStyles.bookTitle}>{group.name}</Text><Text numberOfLines={1} style={appStyles.muted}>{group.book_title} {'\u00b7'} {group.member_count ?? 1} pessoas</Text></View><Text style={appStyles.clubActionArrow}>{'\u203a'}</Text></TouchableOpacity>) : <Text style={appStyles.muted}>Seus clubes aparecerão aqui quando você criar ou entrar em um.</Text>}
      </>}
      {session && screen === 'Criar clube' && <>
        <TouchableOpacity accessibilityRole="button" onPress={() => setScreen('Clubes')}><Text style={appStyles.back}>‹ <Text style={appStyles.muted}>Clubes</Text></Text></TouchableOpacity>
        <Text style={appStyles.heading}>Criar um clube</Text><Text style={appStyles.subtitle}>Escolha um nome e a primeira leitura do grupo.</Text>
        <TextInput value={groupName} onChangeText={setGroupName} maxLength={50} placeholder="Nome do clube" placeholderTextColor="#91A5A0" style={appStyles.groupInput} />
        <TextInput value={groupDescription} onChangeText={setGroupDescription} maxLength={300} placeholder="Uma breve descrição (opcional)" placeholderTextColor="#91A5A0" multiline textAlignVertical="top" style={[appStyles.groupInput, appStyles.groupDescriptionInput]} />
        <View style={appStyles.clubBooksHeader}><Text style={appStyles.clubFieldLabel}>Escolha o primeiro livro</Text>{!borrowedLoading && clubBookOptions.length > 1 ? <View style={appStyles.clubBookArrows}><TouchableOpacity accessibilityRole="button" accessibilityLabel="Livros anteriores" onPress={() => { clubBookScrollOffset.current = Math.max(0, clubBookScrollOffset.current - 170); clubBookScrollRef.current?.scrollTo({ x: clubBookScrollOffset.current, animated: true }); }} style={appStyles.clubArrowButton}><Text style={appStyles.clubArrow}>‹</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" accessibilityLabel="Próximos livros" onPress={() => { clubBookScrollOffset.current += 170; clubBookScrollRef.current?.scrollTo({ x: clubBookScrollOffset.current, animated: true }); }} style={appStyles.clubArrowButton}><Text style={appStyles.clubArrow}>›</Text></TouchableOpacity></View> : null}</View>
        {borrowedLoading ? <Text style={appStyles.muted}>Carregando seus livros...</Text> : clubBookOptions.length ? <ScrollView ref={clubBookScrollRef} horizontal showsHorizontalScrollIndicator={false} onScroll={event => { clubBookScrollOffset.current = event.nativeEvent.contentOffset.x; }} scrollEventThrottle={16} contentContainerStyle={appStyles.clubBookChoices}>{clubBookOptions.map(book => <TouchableOpacity key={book.title} accessibilityRole="button" accessibilityState={{ selected: selectedClubBookTitle === book.title }} onPress={() => setGroupBookTitle(book.title)} style={[appStyles.clubBookChoice, selectedClubBookTitle === book.title && appStyles.clubBookChoiceSelected]}><Text numberOfLines={2} style={[appStyles.clubBookChoiceTitle, selectedClubBookTitle === book.title && appStyles.clubBookChoiceTitleSelected]}>{book.title}</Text><Text numberOfLines={1} style={[appStyles.clubBookChoiceAuthor, selectedClubBookTitle === book.title && appStyles.clubBookChoiceTitleSelected]}>{book.author}</Text></TouchableOpacity>)}</ScrollView> : <Text style={appStyles.clubEmptyBooks}>Empreste um livro primeiro para escolher a leitura do clube.</Text>}
        <View style={appStyles.clubPrivacyRow}><View style={appStyles.clubPrivacyCopy}><Text style={appStyles.bookTitle}>Clube público</Text><Text style={appStyles.muted}>Outras pessoas poderão encontrá-lo na lista de clubes.</Text></View><Switch value={groupIsPublic} onValueChange={setGroupIsPublic} trackColor={{ false: '#D8E2DD', true: '#56A08F' }} thumbColor="#FFFFFF" accessibilityLabel="Deixar clube público" /></View>
        {groupsError ? <Text style={appStyles.errorMessage}>{groupsError}</Text> : null}{renderButton({ title: groupSubmitting ? 'Criando clube...' : 'Criar clube', onPress: submitCreateReadingGroup, disabled: groupSubmitting || borrowedLoading || clubBookOptions.length === 0 })}
      </>}
      {session && screen === 'Detalhes do clube' && selectedReadingGroup && <>
        <TouchableOpacity accessibilityRole="button" onPress={() => setScreen(selectedReadingGroup.is_member ? 'Clubes' : 'Descobrir clubes')}><Text style={appStyles.back}>{'\u2039'} <Text style={appStyles.muted}>Clubes</Text></Text></TouchableOpacity>
        {selectedReadingGroup.is_member ? <>
          <Text style={appStyles.heading}>{selectedReadingGroup.name}</Text>
          <Text style={appStyles.subtitle}>{selectedReadingGroup.book_title} {'\u00b7'} {selectedReadingGroup.book_author}</Text>
          <View style={appStyles.clubDetailTabs}>{(['Livro', 'Comentários'] as const).map(item => <TouchableOpacity key={item} accessibilityRole="tab" accessibilityState={{ selected: clubTab === item }} onPress={() => setClubTab(item)} style={[appStyles.clubDetailTab, clubTab === item && appStyles.clubDetailTabActive]}><Text style={[appStyles.clubDetailTabText, clubTab === item && appStyles.clubDetailTabTextActive]}>{item}</Text></TouchableOpacity>)}</View>
          {clubTab === 'Livro' ? <>
            <View style={appStyles.clubBookHero}>
              {books.find(book => book.title === selectedReadingGroup.book_title)?.coverImage ? <Image source={books.find(book => book.title === selectedReadingGroup.book_title)!.coverImage!} style={appStyles.clubDetailCover} contentFit="cover" accessibilityLabel={'Capa de ' + selectedReadingGroup.book_title} /> : <View style={appStyles.clubDetailCoverFallback}><Text style={appStyles.clubDetailCoverInitial}>{selectedReadingGroup.book_title.slice(0, 1)}</Text></View>}
              <Text style={appStyles.clubDetailBookTitle}>{selectedReadingGroup.book_title}</Text>
              <Text style={appStyles.muted}>{selectedReadingGroup.book_author}</Text>
            </View>
            <Text style={appStyles.sectionTitle}>Sobre o clube</Text>
            <Text style={appStyles.body}>{selectedReadingGroup.description || 'Este clube ainda nao tem uma descricao.'}</Text>
            <View style={appStyles.clubInviteCard}><Text style={appStyles.clubFieldLabel}>Codigo para convidar pessoas</Text>{clubDetailLoading ? <Text style={appStyles.muted}>Carregando codigo...</Text> : <Text selectable style={appStyles.clubInviteCode}>{clubInviteCode || 'Codigo indisponivel'}</Text>}<Text style={appStyles.muted}>Compartilhe este codigo para outras pessoas entrarem.</Text></View>
            <TouchableOpacity accessibilityRole="button" disabled={groupSubmitting} onPress={exitReadingGroup} style={[appStyles.leaveClubButton, groupSubmitting && appStyles.buttonDisabled]}><Text style={appStyles.leaveClubText}>{groupSubmitting ? 'Saindo...' : 'Sair do clube'}</Text></TouchableOpacity>
          </> : <>
            <Text style={appStyles.sectionTitle}>Comentarios</Text>
            {clubDetailLoading ? <Text style={appStyles.muted}>Carregando comentarios...</Text> : clubMessages.length ? clubMessages.map(message => <View key={message.id} style={appStyles.clubMessage}><Text style={appStyles.clubMessageAuthor}>{message.user_id === session.user.id ? 'Voce' : 'Membro do clube'}</Text><Text style={appStyles.body}>{message.body}</Text><Text style={appStyles.clubMessageTime}>{new Date(message.created_at).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text></View>) : <Text style={appStyles.muted}>Ainda nao ha comentarios. Comece a conversa sobre a leitura.</Text>}
            {groupsError ? <Text style={appStyles.errorMessage}>{groupsError}</Text> : null}
            <TextInput value={clubMessageDraft} onChangeText={setClubMessageDraft} maxLength={1000} multiline placeholder="Escreva um comentario..." placeholderTextColor="#91A5A0" style={[appStyles.groupInput, appStyles.clubMessageInput]} />
            <TouchableOpacity accessibilityRole="button" disabled={groupSubmitting || !clubMessageDraft.trim()} onPress={postClubMessage} style={[appStyles.clubJoinButton, appStyles.clubSendButton, (groupSubmitting || !clubMessageDraft.trim()) && appStyles.buttonDisabled]}><Text style={appStyles.clubJoinButtonText}>{groupSubmitting ? 'Enviando...' : 'Enviar comentario'}</Text></TouchableOpacity>
          </>}
          {groupsError && clubTab === 'Livro' ? <Text style={appStyles.errorMessage}>{groupsError}</Text> : null}
        </> : <>
          <Text style={appStyles.heading}>{selectedReadingGroup.name}</Text>
          <Text style={appStyles.subtitle}>{selectedReadingGroup.book_title} {'\u00b7'} {selectedReadingGroup.book_author}</Text>
          <Text style={appStyles.muted}>{selectedReadingGroup.member_count ?? 0} pessoas no clube</Text>
          <Text style={appStyles.sectionTitle}>Sobre o clube</Text>
          <Text style={appStyles.body}>{selectedReadingGroup.description || 'Este clube ainda nao tem uma descricao.'}</Text>
          {renderButton({ title: groupSubmitting ? 'Entrando...' : 'Entrar no clube', onPress: () => submitJoinPublicGroup(selectedReadingGroup.group_id, selectedReadingGroup.name), disabled: groupSubmitting })}
        </>}
      </>}
      {session && screen === 'Descobrir clubes' && <>
        <TouchableOpacity accessibilityRole="button" onPress={() => setScreen('Clubes')}><Text style={appStyles.back}>‹ <Text style={appStyles.muted}>Clubes</Text></Text></TouchableOpacity>
        <Text style={appStyles.heading}>Entrar em um clube</Text><Text style={appStyles.subtitle}>Explore clubes públicos e participe das leituras com outras pessoas.</Text>
        <View style={appStyles.clubSearchWrap}><Text style={appStyles.clubSearchIcon}>{'\u2315'}</Text><TextInput value={clubSearchQuery} onChangeText={setClubSearchQuery} placeholder="Buscar por livro ou clube..." placeholderTextColor="#91A5A0" returnKeyType="search" style={appStyles.clubSearchInput} /></View>
        <View style={appStyles.clubCategoryScroller}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Categorias anteriores" onPress={() => scrollClubCategories(-1)} style={appStyles.clubCategoryArrowButton}><Text style={appStyles.clubCategoryArrowText}>{'‹'}</Text></TouchableOpacity>
          <ScrollView ref={clubCategoryScrollRef} horizontal showsHorizontalScrollIndicator={false} style={appStyles.clubCategoryScroll} onScroll={event => { clubCategoryScrollOffset.current = event.nativeEvent.contentOffset.x; }} scrollEventThrottle={16} contentContainerStyle={appStyles.clubCategoryRow}>{clubCategories.map(item => <TouchableOpacity key={item} accessibilityRole="button" accessibilityState={{ selected: clubCategory === item }} onPress={() => setClubCategory(item)} style={[appStyles.clubCategoryChip, clubCategory === item && appStyles.clubCategoryChipActive]}><Text style={[appStyles.clubCategoryText, clubCategory === item && appStyles.clubCategoryTextActive]}>{item}</Text></TouchableOpacity>)}</ScrollView>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Próximas categorias" onPress={() => scrollClubCategories(1)} style={appStyles.clubCategoryArrowButton}><Text style={appStyles.clubCategoryArrowText}>{'›'}</Text></TouchableOpacity>
        </View>
        <View style={appStyles.clubListHeading}><Text style={appStyles.sectionTitle}>Clubes públicos</Text><Text style={appStyles.clubSortLabel}>Mais recentes</Text></View>{groupsError ? <Text style={appStyles.errorMessage}>{groupsError}</Text> : null}
        {groupsLoading ? <Text style={appStyles.muted}>Buscando clubes...</Text> : publicReadingGroups.length ? filteredPublicReadingGroups.length ? filteredPublicReadingGroups.map(group => <View key={group.group_id} style={appStyles.publicClubCard}><TouchableOpacity accessibilityRole="button" accessibilityLabel={"Ver " + group.name} onPress={() => { setSelectedReadingGroup(group); setScreen('Detalhes do clube'); }} style={[appStyles.clubListCopy, { flex: 1 }]}><Text numberOfLines={2} style={appStyles.clubCardTitle}>{group.name}</Text><Text numberOfLines={1} style={appStyles.clubCardBook}>{group.book_title}</Text><Text style={appStyles.clubCardMembers}>{group.member_count ?? 0} membros</Text></TouchableOpacity>{group.is_member ? <Text style={appStyles.clubMemberLabel}>Você participa</Text> : <TouchableOpacity accessibilityRole="button" disabled={groupSubmitting} onPress={() => submitJoinPublicGroup(group.group_id, group.name)} style={[appStyles.clubJoinButton, groupSubmitting && appStyles.buttonDisabled]}><Text style={appStyles.clubJoinButtonText}>Entrar</Text></TouchableOpacity>}</View>) : <Text style={appStyles.muted}>Nenhum clube encontrado para essa busca.</Text> : <Text style={appStyles.muted}>Ainda não há clubes públicos. Volte em breve ou crie um clube público.</Text>}
        <Text style={appStyles.sectionTitle}>Tem um código de convite?</Text>
        <View style={appStyles.clubInviteRow}><TextInput value={inviteCode} onChangeText={value => setInviteCode(value.toUpperCase())} autoCapitalize="characters" autoCorrect={false} placeholder="Código de convite" placeholderTextColor="#91A5A0" style={[appStyles.groupInput, appStyles.clubInviteInput]} /><TouchableOpacity accessibilityRole="button" disabled={groupSubmitting} onPress={submitJoinReadingGroup} style={[appStyles.clubJoinButton, groupSubmitting && appStyles.buttonDisabled]}><Text style={appStyles.clubJoinButtonText}>{groupSubmitting ? '...' : 'Entrar'}</Text></TouchableOpacity></View>
      </>}
      {session && screen === 'Explorar' && <>{<View style={[appStyles.header, appStyles.exploreHeader]}><Text style={appStyles.heading}>Explorar livros</Text></View>}<Text style={appStyles.subtitle}>Encontre uma história para chamar de sua.</Text>{renderSearch()}<View style={appStyles.exploreFilterContainer}>{canScrollExploreCategoriesBack && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Voltar categorias" onPress={() => scrollExploreCategories(-1)} style={appStyles.categoryArrowButton}><Text style={appStyles.categoryArrow}>‹</Text></TouchableOpacity>}<ScrollView ref={exploreCategoryScrollRef} horizontal showsHorizontalScrollIndicator={false} onScroll={event => updateExploreCategoryScrollOffset(event.nativeEvent.contentOffset.x)} scrollEventThrottle={16} contentContainerStyle={appStyles.filterRow}>{categories.map(c=><TouchableOpacity key={c} onPress={()=>setCategory(c)} style={[appStyles.chip,category===c&&appStyles.chipActive]}><Text style={[appStyles.chipText,category===c&&appStyles.chipTextActive]}>{c}</Text></TouchableOpacity>)}</ScrollView><TouchableOpacity accessibilityRole="button" accessibilityLabel="Próximas categorias" onPress={() => scrollExploreCategories(1)} style={appStyles.categoryArrowButton}><Text style={appStyles.categoryArrow}>›</Text></TouchableOpacity></View><Text style={appStyles.resultCount}>{filtered.length} livros encontrados</Text>{filtered.map(b=><View key={b.title}>{renderBookCard({ book: b, horizontal: true })}</View>)}</>}
      {session && screen === 'Meus livros' && <><View style={appStyles.myBooksHeader}><Text style={appStyles.myBooksEyebrow}>SUA BIBLIOTECA</Text><Text style={[appStyles.heading, appStyles.myBooksTitle]}>Meus livros</Text></View><Text style={[appStyles.subtitle, appStyles.myBooksSubtitle]}>Acompanhe suas leituras e descubra seu ritmo.</Text><View style={appStyles.segment}>{['Em andamento','Lido anteriormente'].map(t=><TouchableOpacity key={t} onPress={()=>setTab(t)} style={[appStyles.segmentItem,tab===t&&appStyles.segmentSelected]}><Text style={[appStyles.segmentText,tab===t&&appStyles.active]}>{t}</Text></TouchableOpacity>)}</View>{borrowedError ? <Text style={appStyles.errorMessage}>{borrowedError}</Text> : null}{borrowedLoading ? <Text style={appStyles.muted}>Carregando seus empr\u00e9stimos...</Text> : visibleLoans.length > 0 ? visibleLoans.map((loan,i)=>{const b=books.find(x=>x.title===loan.book_title);if(!b)return null;const progress=Math.max(0,Math.min(100,Number(loan.progress_percent)||0));return <TouchableOpacity key={loan.id} style={appStyles.readingRow} onPress={()=>openLoanReader(loan)}><View style={[appStyles.miniCover,{backgroundColor:b.color}]}>{b.coverImage ? <Image source={b.coverImage} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={"Capa de " + b.title} /> : <Text style={[appStyles.bookInitial, appStyles.miniCoverInitial]}>{b.cover}</Text>}</View><View style={appStyles.readingInfo}><Text numberOfLines={2} style={appStyles.bookTitle}>{b.title}</Text><Text style={appStyles.muted}>{progress>=100?'Leitura concluída':progress>0?'Continuar lendo - página '+loan.current_page+' de '+loan.total_pages:'Começar leitura'}</Text><View style={appStyles.progressTrack}><View style={[appStyles.progressFill,{width:progress+'%',backgroundColor:progressColors[i % progressColors.length]}]}/></View></View><Text style={appStyles.progressNumber}>{Math.round(progress)}%</Text></TouchableOpacity>}) : <View style={appStyles.empty}><Text style={appStyles.emptyIcon}>{tab==='Em andamento'?'\u2197':'\u2713'}</Text><Text style={appStyles.bookTitle}>{tab==='Em andamento'?'Nenhuma leitura em andamento':'Nenhum livro conclu\u00eddo ainda'}</Text><Text style={appStyles.muted}>{tab==='Em andamento'?'Explore o cat\u00e1logo e comece uma leitura.':'Quando um livro chegar a 100%, ele aparecer\u00e1 aqui.'}</Text></View>}<View style={appStyles.stats}><Stat styles={appStyles} value={String(borrowed.length)} label="Emprestados"/><Stat styles={appStyles} value={String(borrowed.filter(loan=>Number(loan.progress_percent)>=100).length)} label={'Conclu\u00eddos'}/><Stat styles={appStyles} value={String(currentReadingProgress)+'%'} label="Progresso atual"/></View></>}
      {session && screen === 'Detalhes' && <><TouchableOpacity onPress={()=>open(previous)}><Text style={appStyles.back}>‹ <Text style={appStyles.muted}>Voltar</Text></Text></TouchableOpacity><View style={appStyles.detailHero}><View style={[appStyles.detailCover,{backgroundColor:selected.color}]}>{selected.coverImage ? <Image source={selected.coverImage} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel={"Capa de " + selected.title} /> : <Text style={[appStyles.bookInitial, appStyles.detailCoverInitial]}>{selected.cover}</Text>}</View></View><View style={appStyles.detailTitleRow}><Text style={appStyles.detailTitle}>{selected.title}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel={favorites.includes(selected.title) ? "Remover dos favoritos" : "Adicionar aos favoritos"} accessibilityState={{ selected: favorites.includes(selected.title) }} onPress={toggleFavorite} style={appStyles.favoriteToggle}><Text style={[appStyles.favoriteHeart, favorites.includes(selected.title) && appStyles.favoriteHeartActive]}>{favorites.includes(selected.title) ? "♥" : "♡"}</Text></TouchableOpacity></View><Text style={appStyles.subtitle}>{selected.author}</Text><Text style={appStyles.rating}>{String.fromCharCode(9733).repeat(Math.round(getBookRating(selected)))}{String.fromCharCode(9734).repeat(5 - Math.round(getBookRating(selected)))} <Text style={appStyles.muted}>{getBookRating(selected).toFixed(1)}{isBookRatingEstimated(selected) ? "*" : ""}</Text></Text>{isBookRatingEstimated(selected) && <Text style={appStyles.muted}>* estimativa, nao media confirmada</Text>}<Text style={appStyles.sectionTitle}>Sobre o livro</Text><Text style={appStyles.body}>{selected.description}</Text><View style={appStyles.bookMeta}><Text style={appStyles.metaText}>Páginas: {selected.pages}</Text><Text style={appStyles.metaText}>Leitura: 5h</Text></View>{selectedLoanCompleted && <Text style={[appStyles.muted, { marginTop: 12, fontWeight: '700' }]}>Concluído</Text>}{renderButton({ title: selectedLoan ? selectedLoanCompleted ? 'Ler novamente' : 'Continuar lendo' : 'Emprestar livro', onPress: handleSelectedLoanAction, disabled: isSubmitting })}{borrowedError ? <Text style={appStyles.errorMessage}>{borrowedError}</Text> : null}<Text style={appStyles.sectionTitle}>Sobre o autor</Text><Text style={appStyles.body}>{selected.author} é um autor reconhecido por suas obras marcantes e histórias que atravessam gerações.</Text></>}
      {!session && <>
        <View style={appStyles.authBrand}>
          <BrandSymbol styles={appStyles} />
          <Text style={appStyles.brand}>LivroFácil</Text>
          <Text style={appStyles.subtitle}>{authMode === 'Entrar' ? 'Entre para continuar sua leitura' : authMode === 'Cadastro' ? 'Crie sua conta grátis' : 'Informe seu e-mail para receber o link de recuperação'}</Text>
        </View>
        {registered && authMode === 'Entrar' && <Text style={appStyles.successMessage}>Cadastro criado. Confira seu e-mail para confirmar antes de entrar.</Text>}
        {authMode === 'Cadastro' && <Field styles={appStyles} placeholder="Nome completo" value={fullName} onChangeText={setFullName} />}
        <Field styles={appStyles} placeholder="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" />
        {authMode !== 'Recuperar senha' && <Field styles={appStyles} placeholder="Senha" value={password} onChangeText={setPassword} secureTextEntry allowVisibilityToggle />}
        {authMode === 'Cadastro' && <PasswordStrength styles={appStyles} password={password} />}
        {authMode === 'Cadastro' && <Field styles={appStyles} placeholder="Confirme sua senha (deve ser igual)" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry allowVisibilityToggle />}
        {authMode === 'Cadastro' && confirmPassword.length > 0 && password !== confirmPassword && <Text style={appStyles.errorMessage}>As duas senhas precisam ser iguais.</Text>}
        {feedback ? <Text style={recoverySent ? appStyles.successMessage : appStyles.errorMessage}>{feedback}</Text> : null}
        {renderButton({ title: isSubmitting ? (authMode === 'Entrar' ? 'Entrando...' : authMode === 'Cadastro' ? 'Cadastrando...' : 'Enviando...') : (authMode === 'Entrar' ? 'Entrar' : authMode === 'Cadastro' ? 'Cadastrar-se' : 'Enviar link de recuperação'), onPress: authMode === 'Entrar' ? login : authMode === 'Cadastro' ? register : recoverPassword, disabled: isSubmitting })}
        {authMode === 'Entrar' && <>
          <View style={appStyles.authDivider}><View style={appStyles.authDividerLine} /><Text style={appStyles.authDividerText}>ou</Text><View style={appStyles.authDividerLine} /></View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Continuar com Google" disabled={isSubmitting} onPress={loginWithGoogle} style={[appStyles.googleButton, isSubmitting && appStyles.buttonDisabled]}>
            <Text style={appStyles.googleMark}>G</Text>
            <Text style={appStyles.googleButtonText}>{isSubmitting ? 'Conectando...' : 'Continuar com Google'}</Text>
          </TouchableOpacity>
        </>}        {authMode === 'Entrar' && <TouchableOpacity onPress={() => { setFeedback(''); setAuthMode('Recuperar senha'); }}>
          <Text style={appStyles.authSwitch}>Esqueci minha senha</Text>
        </TouchableOpacity>}
        <TouchableOpacity onPress={() => { setFeedback(''); setRecoverySent(false); setAuthMode(authMode === 'Entrar' ? 'Cadastro' : 'Entrar'); setRegistered(false); }}>
          <Text style={appStyles.authSwitch}>{authMode === 'Cadastro' || authMode === 'Recuperar senha' ? 'Voltar para o login' : 'Não tem uma conta? Cadastre-se'}</Text>
        </TouchableOpacity>
      </>}
      {session && screen === 'Perfil' && <><View style={appStyles.profile}><View style={appStyles.avatar}>{profilePhoto ? <Image source={{ uri: profilePhoto }} style={appStyles.avatarImage} contentFit="cover" accessibilityLabel={"Foto de " + profileName} /> : <Text style={appStyles.avatarText}>{profileInitial}</Text>}</View><Text style={[appStyles.detailTitle, { textAlign: 'center' }]}>{profileName}</Text><Text style={[appStyles.muted, { textAlign: 'center' }]}>{session?.user.email}</Text></View><View style={appStyles.stats}><Stat styles={appStyles} value={`${borrowed.length}`} label="Empréstimos"/><Stat styles={appStyles} value="5" label="Avaliações"/><Stat styles={appStyles} value={`${favorites.length}`} label="Favoritos"/></View>{[['','Meus livros'],['','Favoritos'],['','Histórico'],['','Configurações'],['','Ajuda e suporte']].map(([ic,l])=><TouchableOpacity key={l} style={appStyles.menuRow} onPress={()=>{const target=l.normalize('NFD').replace(/[\u0300-\u036f]/g,'');if(target==='Historico'){setTab('Lido anteriormente');open('Meus livros')}else if(target==='Configuracoes')open('Configura\u00e7\u00f5es');else if(target==='Ajuda e suporte')open('Ajuda e suporte');else if(target==='Favoritos')open('Favoritos');else if(target==='Meus livros')openMyBooks();else open('Explorar')}}><Text style={appStyles.menuText}>{l}</Text><Text style={appStyles.chevron}>›</Text></TouchableOpacity>)}{renderButton({ title: "Sair da conta", secondary: true, onPress: logout })}</>}
      {session && screen === 'Favoritos' && <>
        <TouchableOpacity onPress={() => open('Perfil')}><Text style={appStyles.back}>{'\u2039'} <Text style={appStyles.muted}>Perfil</Text></Text></TouchableOpacity>
        <Text style={appStyles.heading}>Favoritos</Text>
        <Text style={appStyles.subtitle}>Os livros que você marcou para guardar.</Text>
        {favorites.length > 0 ? books.filter(book => favorites.includes(book.title)).map(book => <View key={book.title}>{renderBookCard({ book, horizontal: true })}</View>) : <View style={appStyles.empty}><Text style={appStyles.emptyIcon}>♡</Text><Text style={appStyles.bookTitle}>Sua lista está vazia</Text><Text style={appStyles.muted}>Abra um livro e toque em “Adicionar aos favoritos”.</Text></View>}
      </>}
      {session && screen === 'Ajuda e suporte' && <>
        <TouchableOpacity onPress={() => open('Perfil')}><Text style={appStyles.back}>‹ <Text style={appStyles.muted}>Voltar</Text></Text></TouchableOpacity>
        <Text style={appStyles.heading}>Ajuda e suporte</Text>
        <Text style={appStyles.subtitle}>Respostas rápidas para as dúvidas mais comuns.</Text>
        <Text style={appStyles.sectionTitle}>Perguntas frequentes</Text>
        {faqItems.map(item => <TouchableOpacity key={item.question} style={appStyles.faqItem} onPress={() => setExpandedFaq(expandedFaq === item.question ? null : item.question)}>
          <View style={appStyles.faqQuestionRow}><Text style={appStyles.faqQuestion}>{item.question}</Text><Text style={appStyles.chevron}>{expandedFaq === item.question ? '−' : '+'}</Text></View>
          {expandedFaq === item.question && <Text style={appStyles.faqAnswer}>{item.answer}</Text>}
        </TouchableOpacity>)}
        <View style={appStyles.supportCard}>
          <Text style={appStyles.supportTitle}>Ainda precisa de ajuda?</Text>
          <Text style={appStyles.supportText}>Se preferir, entre em contato pelo e-mail:</Text>
          <><TouchableOpacity onPress={() => Linking.openURL('mailto:' + supportEmail + '?subject=Ajuda%20com%20o%20LivroF%C3%A1cil')}><Text style={appStyles.supportEmail}>{supportEmail}</Text></TouchableOpacity><TouchableOpacity onPress={() => Linking.openURL('mailto:' + supportEmail + '?subject=Ajuda%20com%20o%20LivroF%C3%A1cil')}><Text style={appStyles.supportButtonText}>Enviar e-mail</Text></TouchableOpacity></>
        </View>
      </>}
      {session && screen === 'Configurações' && <>
        <TouchableOpacity onPress={() => open('Perfil')}><Text style={appStyles.back}>‹ <Text style={appStyles.muted}>Perfil</Text></Text></TouchableOpacity>
        <Text style={appStyles.heading}>Configurações</Text>
        <Text style={appStyles.subtitle}>Personalize sua experiência no LivroFácil.</Text>
        <View style={appStyles.settingsGroup}>
          <View style={appStyles.preferenceRow}><View style={appStyles.preferenceCopy}><Text style={appStyles.bookTitle}>Modo escuro</Text><Text style={appStyles.muted}>Use um tema mais confortável à noite.</Text></View><Switch value={darkMode} onValueChange={setDarkMode} trackColor={{ false: '#D8E2DD', true: '#68B79F' }} thumbColor="#FFFFFF" accessibilityLabel="Ativar modo escuro" /></View>
          <TouchableOpacity style={appStyles.settingRow} onPress={() => open('Notificações')}><View style={appStyles.preferenceCopy}><Text style={appStyles.bookTitle}>Notificações</Text><Text style={appStyles.muted}>Ative ou desative os avisos do app.</Text></View><Text style={appStyles.chevron}>›</Text></TouchableOpacity>
          <TouchableOpacity style={appStyles.settingRow} onPress={() => open('Lembretes de leitura')}><View style={appStyles.preferenceCopy}><Text style={appStyles.bookTitle}>Lembretes de leitura</Text><Text style={appStyles.muted}>Escolha um widget para sua tela inicial.</Text></View><Text style={appStyles.chevron}>›</Text></TouchableOpacity>
          <TouchableOpacity style={appStyles.settingRow} onPress={() => { setPrivacyNotice(''); open('Privacidade'); }}><View style={appStyles.preferenceCopy}><Text style={appStyles.bookTitle}>Privacidade</Text><Text style={appStyles.muted}>Gerencie seus dados pessoais.</Text></View><Text style={appStyles.chevron}>{'\u203a'}</Text></TouchableOpacity>
          <TouchableOpacity style={appStyles.settingRow} onPress={() => open('Acessibilidade')}><View style={appStyles.preferenceCopy}><Text style={appStyles.bookTitle}>Acessibilidade</Text><Text style={appStyles.muted}>Ajuste o tamanho do texto.</Text></View><Text style={appStyles.chevron}>›</Text></TouchableOpacity>
        </View>
      </>}
      {session && screen === 'Acessibilidade' && <>
        <TouchableOpacity onPress={() => open('Configura\u00e7\u00f5es')}><Text style={appStyles.back}>{'\u2039'} <Text style={appStyles.muted}>{'Configura\u00e7\u00f5es'}</Text></Text></TouchableOpacity>
        <Text style={appStyles.heading}>Acessibilidade</Text>
        <Text style={appStyles.subtitle}>Ajuste o tamanho do texto para facilitar a leitura.</Text>
        <View style={[appStyles.settingsGroup, { padding: 16 }]}>
          <View style={appStyles.accessibilityControls}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Diminuir tamanho do texto" accessibilityState={{ disabled: textScale <= 0.8 }} disabled={textScale <= 0.8} onPress={() => adjustTextScale(-0.1)} style={[appStyles.accessibilityButton, textScale <= 0.8 && appStyles.buttonDisabled]}><Text style={appStyles.accessibilityButtonText}>A-</Text></TouchableOpacity>
            <View style={appStyles.accessibilityValue}><Text style={appStyles.bookTitle}>Tamanho do texto</Text><Text style={appStyles.muted}>{Math.round(textScale * 100)}%</Text></View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Aumentar tamanho do texto" accessibilityState={{ disabled: textScale >= 1.4 }} disabled={textScale >= 1.4} onPress={() => adjustTextScale(0.1)} style={[appStyles.accessibilityButton, textScale >= 1.4 && appStyles.buttonDisabled]}><Text style={appStyles.accessibilityButtonText}>A+</Text></TouchableOpacity>
          </View>
          <TouchableOpacity accessibilityRole="button" onPress={() => setTextScale(1)} style={appStyles.accessibilityReset}><Text style={appStyles.muted}>{'Restaurar tamanho padr\u00e3o'}</Text></TouchableOpacity>
        </View>
        <Text style={appStyles.sectionTitle}>{'Pr\u00e9via'}</Text>
        <View style={appStyles.policySection}><Text style={appStyles.body}>{'Este \u00e9 um exemplo de como o texto do aplicativo ficar\u00e1.'}</Text></View>
      </>}
      {session && screen === 'Privacidade' && <>
        <TouchableOpacity onPress={() => open('Configura\u00e7\u00f5es')}><Text style={appStyles.back}>{'\u2039'} <Text style={appStyles.muted}>{'Configura\u00e7\u00f5es'}</Text></Text></TouchableOpacity>
        <Text style={appStyles.heading}>Privacidade</Text><Text style={appStyles.subtitle}>{'Controle seus dados e a seguran\u00e7a da sua conta.'}</Text>
        <View style={appStyles.settingsGroup}>
          <TouchableOpacity style={appStyles.settingRow} onPress={openPersonalData}><View style={appStyles.preferenceCopy}><Text style={appStyles.bookTitle}>Meus dados pessoais</Text><Text style={appStyles.muted}>Visualizar e editar nome, e-mail e telefone.</Text></View><Text style={appStyles.chevron}>{'\u203a'}</Text></TouchableOpacity>
          <TouchableOpacity style={appStyles.settingRow} onPress={() => { setPrivacyNotice(''); open('Seguranca da conta'); }}><View style={appStyles.preferenceCopy}><Text style={appStyles.bookTitle}>{'Seguran\u00e7a da conta'}</Text><Text style={appStyles.muted}>Alterar senha e gerenciar sessoes.</Text></View><Text style={appStyles.chevron}>{'\u203a'}</Text></TouchableOpacity>
          <TouchableOpacity style={appStyles.settingRow} onPress={() => open('Politica de privacidade')}><View style={appStyles.preferenceCopy}><Text style={appStyles.bookTitle}>{'Pol\u00edtica de privacidade'}</Text><Text style={appStyles.muted}>Entenda como seus dados sao utilizados.</Text></View><Text style={appStyles.chevron}>{'\u203a'}</Text></TouchableOpacity>
          <TouchableOpacity style={appStyles.settingRow} onPress={() => { setDeleteAccountEmail(''); setDeleteAccountPassword(''); setAccountDeletionComplete(false); setPrivacyNotice(''); open('Excluir conta'); }}><View style={appStyles.preferenceCopy}><Text style={appStyles.dangerTitle}>Excluir minha conta</Text><Text style={appStyles.muted}>{'Solicite a exclus\u00e3o da conta e dos dados associados.'}</Text></View><Text style={appStyles.chevron}>{'\u203a'}</Text></TouchableOpacity>
        </View>
      </>}
      {session && screen === 'Dados pessoais' && <>
        <TouchableOpacity onPress={() => open('Privacidade')}><Text style={appStyles.back}>{'\u2039'} <Text style={appStyles.muted}>Privacidade</Text></Text></TouchableOpacity><Text style={appStyles.heading}>Meus dados pessoais</Text><Text style={appStyles.subtitle}>Visualize e atualize seu perfil.</Text>
        <Field styles={appStyles} placeholder="Nome" value={privacyName} onChangeText={setPrivacyName} /><Field styles={appStyles} placeholder="E-mail" value={privacyEmail} onChangeText={setPrivacyEmail} keyboardType="email-address" /><Field styles={appStyles} placeholder="Telefone" value={privacyPhone} onChangeText={setPrivacyPhone} />
        {renderButton({ title: privacyBusy ? 'Salvando...' : 'Salvar dados', onPress: savePersonalData, disabled: privacyBusy })}<Text style={appStyles.muted}>A troca de e-mail pode exigir confirmacao pelo novo endereco.</Text>{privacyNotice ? <Text style={appStyles.successMessage}>{privacyNotice}</Text> : null}
      </>}
      {session && screen === 'Seguranca da conta' && <>
        <TouchableOpacity onPress={() => open('Privacidade')}><Text style={appStyles.back}>{'\u2039'} <Text style={appStyles.muted}>Privacidade</Text></Text></TouchableOpacity><Text style={appStyles.heading}>{'Seguran\u00e7a da conta'}</Text><Text style={appStyles.subtitle}>Mantenha sua conta protegida.</Text><Text style={appStyles.sectionTitle}>Alterar senha</Text>
        <Field styles={appStyles} placeholder="Nova senha" value={newAccountPassword} onChangeText={setNewAccountPassword} secureTextEntry allowVisibilityToggle /><Field styles={appStyles} placeholder="Confirmar nova senha" value={confirmAccountPassword} onChangeText={setConfirmAccountPassword} secureTextEntry allowVisibilityToggle />
        {renderButton({ title: privacyBusy ? 'Salvando...' : 'Alterar senha', onPress: saveAccountPassword, disabled: privacyBusy })}<Text style={appStyles.sectionTitle}>Sessoes ativas</Text><Text style={appStyles.muted}>Encerre o acesso em outros dispositivos. Este aparelho permanecera conectado.</Text>{renderButton({ title: privacyBusy ? 'Aguarde...' : 'Encerrar outras sessoes', onPress: signOutOtherSessions, secondary: true, disabled: privacyBusy })}{privacyNotice ? <Text style={appStyles.successMessage}>{privacyNotice}</Text> : null}
      </>}
      {session && screen === 'Politica de privacidade' && <>
        <TouchableOpacity onPress={() => open('Privacidade')}><Text style={appStyles.back}>{'\u2039'} <Text style={appStyles.muted}>Privacidade</Text></Text></TouchableOpacity><Text style={appStyles.heading}>{'Pol\u00edtica de privacidade'}</Text><Text style={appStyles.subtitle}>Resumo de como o LivroFacil usa as informacoes da conta.</Text>
        <View style={appStyles.policySection}><Text style={appStyles.bookTitle}>Dados da conta</Text><Text style={appStyles.body}>Nome e e-mail identificam sua conta e permitem o acesso. A autenticacao e gerenciada pelo Supabase.</Text></View><View style={appStyles.policySection}><Text style={appStyles.bookTitle}>Telefone</Text><Text style={appStyles.body}>Se informado, o telefone fica associado aos dados do seu perfil.</Text></View><View style={appStyles.policySection}><Text style={appStyles.bookTitle}>Preferencias do aplicativo</Text><Text style={appStyles.body}>Tema, notificacoes e widget ficam armazenados localmente neste dispositivo.</Text></View><View style={appStyles.policySection}><Text style={appStyles.bookTitle}>{'Solicita\u00e7\u00f5es'}</Text><Text style={appStyles.body}>{'Para pedir acesso, corre\u00e7\u00e3o ou exclus\u00e3o dos dados, escreva para '}{supportEmail}.</Text></View>
      </>}
      {session && screen === 'Excluir conta' && <>
        <TouchableOpacity onPress={() => open('Privacidade')}><Text style={appStyles.back}>{'\u2039'} <Text style={appStyles.muted}>Privacidade</Text></Text></TouchableOpacity>
        <Text style={appStyles.heading}>{'Excluir minha conta'}</Text>
        <Text style={appStyles.subtitle}>{'Confirme sua identidade para excluir a conta.'}</Text>
        <View style={appStyles.deleteNotice}>
          <Text style={appStyles.dangerTitle}>{'Esta a\u00e7\u00e3o \u00e9 permanente'}</Text>
          <Text style={appStyles.body}>{'Digite o e-mail e a senha atuais da sua conta. Ao confirmar, sua conta e os dados associados ser\u00e3o exclu\u00eddos.'}</Text>
        </View>
        <Field styles={appStyles} placeholder="E-mail da conta" value={deleteAccountEmail} onChangeText={setDeleteAccountEmail} keyboardType="email-address" />
        <Field styles={appStyles} placeholder="Senha da conta" value={deleteAccountPassword} onChangeText={setDeleteAccountPassword} secureTextEntry allowVisibilityToggle />
        {privacyNotice ? <Text style={accountDeletionComplete ? appStyles.successMessage : appStyles.errorMessage}>{privacyNotice}</Text> : null}
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: privacyBusy }} disabled={privacyBusy} onPress={requestAccountDeletion} style={[appStyles.button, { backgroundColor: '#B34343' }, privacyBusy && appStyles.buttonDisabled]}>
          <Text style={appStyles.buttonText}>{privacyBusy ? 'Verificando...' : 'Excluir conta definitivamente'}</Text>
        </TouchableOpacity>
      </>}
      {session && screen === 'Notificações' && <>
        <TouchableOpacity onPress={() => open('Configurações')}><Text style={appStyles.back}>{'\u2039'} <Text style={appStyles.muted}>{'Configura\u00e7\u00f5es'}</Text></Text></TouchableOpacity>
        <Text style={appStyles.heading}>{'Notifica\u00e7\u00f5es'}</Text>
        <View style={appStyles.settingsGroup}><View style={appStyles.preferenceRow}><Text style={appStyles.bookTitle}>{'Permitir notifica\u00e7\u00f5es'}</Text><Switch value={notificationsEnabled} onValueChange={setNotificationsPreference} trackColor={{ false: '#D8E2DD', true: '#68B79F' }} thumbColor="#FFFFFF" accessibilityLabel="Ativar ou desativar notifica\u00e7\u00f5es" /></View></View>
      </>}
      {session && screen === 'Lembretes de leitura' && <>
        <TouchableOpacity onPress={() => open('Configura\u00e7\u00f5es')}><Text style={appStyles.back}>{'\u2039'} <Text style={appStyles.muted}>{'Configura\u00e7\u00f5es'}</Text></Text></TouchableOpacity>
        <Text style={appStyles.heading}>{'Lembretes de leitura'}</Text>
        <Text style={appStyles.subtitle}>Escolha o formato do widget para sua tela inicial.</Text>
        {widgetOptions.map(option => <TouchableOpacity key={option.id} accessibilityRole="radio" accessibilityState={{ selected: selectedWidget === option.id }} style={[appStyles.widgetOption, selectedWidget === option.id && appStyles.widgetOptionSelected]} onPress={() => updateReadingWidget(option.id)}>
          <View style={[appStyles.widgetPreview, { backgroundColor: option.background }]}>
            {option.variant === 'journey' ? <><Text style={[appStyles.widgetBrand, { color: option.accent }]}>JORNADA</Text><Text numberOfLines={1} style={[appStyles.widgetPreviewTitle, { color: '#233B51' }]}>{option.widgetTitle}</Text><View style={[appStyles.widgetMiniProgress, { backgroundColor: '#B8DDEE' }]}><View style={[appStyles.widgetMiniProgressFill, { width: option.progress + '%', backgroundColor: option.accent }]} /></View><Text style={[appStyles.widgetPreviewSubtitle, { color: option.accent }]}>{option.progress}% conclu?do</Text></> : option.variant === 'current' ? <><Text style={[appStyles.widgetBrand, { color: option.accent }]}>LIVRO DA VEZ</Text><Text numberOfLines={1} style={[appStyles.widgetPreviewTitle, { color: '#63392F' }]}>{option.widgetSubtitle}</Text><Text style={[appStyles.widgetPreviewSubtitle, { color: '#8B5141' }]}>Sua leitura atual</Text></> : <><Text style={[appStyles.widgetBrand, { color: option.accent }]}>{'META DI\u00c1RIA'}</Text><Text style={[appStyles.widgetPreviewTitle, { color: '#664713' }]}>15 min</Text><View style={[appStyles.widgetMiniProgress, { backgroundColor: '#F7E2A4' }]}><View style={[appStyles.widgetMiniProgressFill, { width: option.progress + '%', backgroundColor: option.accent }]} /></View><Text style={[appStyles.widgetPreviewSubtitle, { color: '#88682A' }]}>Meta de leitura</Text></>}
          </View>
          <View style={appStyles.widgetOptionCopy}><Text style={appStyles.bookTitle}>{option.title}</Text><Text style={appStyles.muted}>{option.description}</Text></View>
          <View style={[appStyles.widgetRadio, selectedWidget === option.id && appStyles.widgetRadioSelected]}>{selectedWidget === option.id ? <View style={appStyles.widgetRadioDot} /> : null}</View>
        </TouchableOpacity>)}
        <TouchableOpacity accessibilityRole="radio" accessibilityState={{ selected: selectedWidget === 'none' }} style={[appStyles.widgetOption, selectedWidget === 'none' && appStyles.widgetOptionSelected]} onPress={() => updateReadingWidget('none')}>
          <View style={[appStyles.widgetChoiceIcon, appStyles.widgetNonePreview]}><Text style={appStyles.widgetChoiceSymbol}>{'\u2298'}</Text></View>
          <View style={appStyles.widgetOptionCopy}><Text style={appStyles.bookTitle}>{'Sem widget'}</Text><Text style={appStyles.muted}>{'N\u00e3o quero usar um widget.'}</Text></View>
          <View style={[appStyles.widgetRadio, selectedWidget === 'none' && appStyles.widgetRadioSelected]}>{selectedWidget === 'none' ? <View style={appStyles.widgetRadioDot} /> : null}</View>
        </TouchableOpacity>
        {selectedWidget !== 'none' ? <Text style={[appStyles.muted, { marginTop: 12 }]}>{'Depois, adicione o widget pela tela inicial do celular.'}</Text> : null}
      </>}

    </ScrollView>
    {session && renderBottom()}
  </SafeAreaView>;
}
function PasswordStrength({ password, styles }: { password: string; styles: StyleSet }) {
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

function BrandSymbol({ styles }: { styles: StyleSet }) {
  return <View style={styles.brandSymbol}>
    <View style={[styles.brandPage, styles.brandPageLeft]} />
    <View style={[styles.brandPage, styles.brandPageRight]} />
    <View style={styles.brandSpine} />
    <View style={styles.brandLeaf} />
  </View>;
}
function Stat({value,label,styles}:{value:string;label:string;styles:StyleSet}){return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>}
function Field({ placeholder, value, onChangeText, styles, secureTextEntry = false, allowVisibilityToggle = false, keyboardType = 'default' }: { placeholder: string; value: string; onChangeText: (value: string) => void; styles: StyleSet; secureTextEntry?: boolean; allowVisibilityToggle?: boolean; keyboardType?: 'default' | 'email-address' }) {
  const [visible, setVisible] = useState(false);
  const fieldBackground = (StyleSheet.flatten(styles.field as never) as { backgroundColor?: string } | undefined)?.backgroundColor;
  return (
    <View style={styles.fieldContainer}>
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={fieldBackground === '#1B2823' ? '#91A39B' : '#91A5A0'} secureTextEntry={secureTextEntry && !visible} keyboardType={keyboardType} autoCapitalize={keyboardType === 'email-address' ? 'none' : 'sentences'} autoCorrect={false} style={[styles.field, allowVisibilityToggle && styles.fieldWithToggle]} />
      {allowVisibilityToggle && <TouchableOpacity accessibilityRole="button" accessibilityLabel={visible ? 'Ocultar senha' : 'Mostrar senha'} onPress={() => setVisible(current => !current)} style={styles.visibilityButton}><Text style={styles.visibilityText}>{visible ? 'Ocultar' : 'Ver'}</Text></TouchableOpacity>}
    </View>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 26, paddingBottom: 30 },
  greeting: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, marginBottom: 20 },
  homeBrand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 18 },
  homeBrandLogo: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  homeActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  homeActionButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#F1F5F3', alignItems: 'center', justifyContent: 'center' },
  homeFavoriteIcon: { fontSize: 19, lineHeight: 23, color: '#526E64' },
  homeProfileIcon: { width: 16, height: 18, alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  homeProfileHead: { width: 6, height: 6, borderRadius: 3, borderWidth: 1.2, borderColor: '#8B9994' },
  homeProfileBody: { width: 13, height: 7, borderWidth: 1.2, borderColor: '#8B9994', borderTopLeftRadius: 7, borderTopRightRadius: 7, borderBottomWidth: 0 },
  searchDivider: { width: 1, height: 21, backgroundColor: '#CBD6D1', marginHorizontal: 8 },
  searchFilterButton: { width: 32, height: 38, alignItems: 'center', justifyContent: 'center' },
  filterIcon: { width: 19, gap: 5 },
  filterTrack: { width: 18, height: 1.5, backgroundColor: '#60776F', position: 'relative' },
  filterKnob: { position: 'absolute', top: -2, width: 5, height: 5, borderRadius: 3, backgroundColor: '#F2F6F4', borderWidth: 1, borderColor: '#60776F' },
  homeGreeting: { marginTop: 0, marginBottom: 16 },
  homeGreetingTitle: { fontSize: 22, fontWeight: '600', letterSpacing: -0.3, color: '#263C37' },
  homeBrandSymbol: { width: 34, height: 30, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  homeBrandPage: { width: 15, height: 17, borderWidth: 1.5, borderColor: '#55A18E', backgroundColor: '#F8FDFC' },
  homeBrandPageLeft: { borderTopLeftRadius: 10, borderTopRightRadius: 3, transform: [{ skewY: '-7deg' }] },
  homeBrandPageRight: { borderTopRightRadius: 10, borderTopLeftRadius: 3, transform: [{ skewY: '7deg' }] },
  homeBrandSpine: { position: 'absolute', width: 2, height: 18, backgroundColor: '#55A18E', bottom: 0 },
  homeBrandLeaf: { position: 'absolute', width: 7, height: 12, borderTopLeftRadius: 9, borderBottomRightRadius: 9, backgroundColor: '#55A18E', right: 5, top: 0, transform: [{ rotate: '18deg' }] },
  homeBrandText: { fontSize: 21, fontWeight: '800', letterSpacing: -0.4, color: '#499987' },
  eyebrow: { fontSize: 11, color: '#88A59C', fontWeight: '700', marginBottom: 7 },
  heading: { fontSize: 25, fontWeight: '800', color: '#263C37' },
  subtitle: { fontSize: 14, color: '#7B8E88', marginTop: 5, lineHeight: 21 },
  avatarSmall: { width: 46, height: 46, borderRadius: 21, backgroundColor: '#D8EEE8', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 21, color: '#398A78', fontWeight: '700' },
  search: { height: 46, borderRadius: 14, backgroundColor: '#F2F6F4', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, marginBottom: 20 },
  searchIcon: { fontSize: 20, color: '#559D8D', marginRight: 7 },
  searchInput: { flex: 1, fontSize: 14, color: '#263C37' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, marginTop: 4 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#263C37', marginTop: 10, marginBottom: 8 },
  link: { fontSize: 12, color: '#439581', fontWeight: '600' },
  categoryArrows: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryArrowButton: { width: 36, height: 36, borderRadius: 16, backgroundColor: '#EAF5F0', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  categoryArrow: { fontSize: 25, lineHeight: 28, color: '#398A78', fontWeight: '600' },
  categoryRow: { gap: 8, paddingBottom: 20 },
  category: { paddingVertical: 11, paddingHorizontal: 17, borderRadius: 18, borderWidth: 1, borderColor: '#E4ECE8', backgroundColor: '#FFFFFF' },
  categoryIcon: { fontSize: 24, color: '#429782', marginBottom: 5 },
  categoryText: { fontSize: 13, color: '#52665F' },
  featureRow: { gap: 11, paddingBottom: 14 },
  bookCard: { width: 126, marginRight: 2 },
  bookHorizontal: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#E9EFEC' },
  cover: { height: 156, width: 126, borderRadius: 5, overflow: 'hidden', padding: 10, justifyContent: 'center', alignItems: 'center' },
  bookInitial: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: 1 }, miniCoverInitial: { fontSize: 15 }, detailCoverInitial: { fontSize: 36 },
  coverHorizontal: { width: 104 },
  coverMark: { fontSize: 24, color: '#F1D07D', fontWeight: '800', marginBottom: 9 },
  coverTitle: { fontSize: 13, color: '#FFFDF3', textAlign: 'center', fontWeight: '800' },
  coverAuthor: { fontSize: 9, color: '#E2E5D9', textAlign: 'center', marginTop: 7 },
  bookInfo: { paddingTop: 7 },
  bookInfoHorizontal: { minWidth: 0, width: 0, flex: 1, flexShrink: 1 },
  bookTitle: { fontSize: 13, fontWeight: '700', color: '#263C37', flexShrink: 1 },
  muted: { fontSize: 11, color: '#82928D', marginTop: 4 },
  rating: { fontSize: 13, color: '#F3B451', marginTop: 6 },
  banner: { backgroundColor: '#E4F1EC', borderRadius: 18, padding: 16, marginTop: 7 },
  bannerTitle: { fontSize: 18, fontWeight: '700', color: '#2C6255' },
  bannerText: { fontSize: 13, color: '#668078', marginTop: 6, lineHeight: 19 },
  bannerLink: { fontSize: 13, fontWeight: '700', color: '#398A78', marginTop: 10 },
  bottom: { minHeight: 72, borderTopWidth: 1, borderColor: '#EEF1EF', backgroundColor: '#FFFFFF', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6 },
  navItem: { flex: 1, minWidth: 0, minHeight: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 15, marginHorizontal: 2 },
  navItemActive: { backgroundColor: '#EDF6F2' },
  navIconSlot: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  navIcon: { fontSize: 27, color: '#8B9994', fontWeight: '500', lineHeight: 28 },
  navIconActive: { color: '#398A78' },
  openBookIcon: { width: 22, height: 18, flexDirection: 'row', marginVertical: 2 },
  openBookPage: { flex: 1, borderWidth: 1.5, borderColor: '#8B9994', backgroundColor: '#FFFFFF' },
  openBookPageLeft: { borderTopLeftRadius: 7, borderBottomLeftRadius: 3, borderTopRightRadius: 2, borderBottomRightRadius: 1 },
  openBookPageRight: { borderTopRightRadius: 7, borderBottomRightRadius: 3, borderTopLeftRadius: 2, borderBottomLeftRadius: 1 },
  openBookPageActive: { borderColor: '#398A78', backgroundColor: '#DCEFE8' },
  profileNavIcon: { width: 20, height: 21, alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  profileNavHead: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: '#8B9994' },
  profileNavBody: { width: 17, height: 9, borderWidth: 1.5, borderColor: '#8B9994', borderTopLeftRadius: 9, borderTopRightRadius: 9, borderBottomWidth: 0 },
  profileNavIconActive: { borderColor: '#398A78' },
  groupsNavIcon: { width: 25, height: 22, position: 'relative' },
  groupsNavHead: { position: 'absolute', width: 7, height: 7, borderRadius: 4, borderWidth: 1.5, borderColor: '#8B9994' },
  groupsNavHeadLeft: { left: 3, top: 1 }, groupsNavHeadRight: { right: 3, top: 1 },
  groupsNavBody: { position: 'absolute', width: 11, height: 7, borderWidth: 1.5, borderColor: '#8B9994', borderTopLeftRadius: 7, borderTopRightRadius: 7, borderBottomWidth: 0, bottom: 1 },
  groupsNavBodyLeft: { left: 0 }, groupsNavBodyRight: { right: 0 }, groupsNavIconActive: { borderColor: '#398A78' },
  navLabel: { fontSize: 10, color: '#8B9994', marginTop: 3 },
  navLabelActive: { color: '#3A9A83', fontWeight: '700' },
  active: { color: '#3A9A83', fontWeight: '700' },
  clubScreenHeader: { marginTop: 8 }, clubActionList: { gap: 14, marginTop: 34, marginBottom: 18 },
  clubActionCard: { minHeight: 132, borderRadius: 22, borderWidth: 1, borderColor: '#E3ECE7', backgroundColor: '#FFFFFF', padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  clubActionIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: '#EDF3F0', alignItems: 'center', justifyContent: 'center' },
  clubActionIconText: { color: '#4A9888', fontSize: 29, lineHeight: 34, fontWeight: '500' },
  clubActionCopy: { flex: 1, minWidth: 0 }, clubActionTitle: { color: '#263C37', fontSize: 16, fontWeight: '700' },
  clubActionDescription: { color: '#7B8E88', fontSize: 12, lineHeight: 18, marginTop: 6 }, clubActionArrow: { color: '#56A08F', fontSize: 26 },
  clubNotice: { backgroundColor: '#EDF3F0', borderRadius: 14, padding: 14, marginBottom: 10 },
  clubDetailTabs: { flexDirection: 'row', gap: 8, backgroundColor: '#F1F5F3', padding: 4, borderRadius: 14, marginVertical: 18 }, clubDetailTab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 11 }, clubDetailTabActive: { backgroundColor: '#FFFFFF' }, clubDetailTabText: { color: '#82928D', fontSize: 12, fontWeight: '600' }, clubDetailTabTextActive: { color: '#3D8577' },
  clubBookHero: { alignItems: 'center', paddingVertical: 16 }, clubDetailCover: { width: 150, height: 220, borderRadius: 12, backgroundColor: '#EDF3F0' }, clubDetailCoverFallback: { width: 150, height: 220, borderRadius: 12, backgroundColor: '#EDF3F0', alignItems: 'center', justifyContent: 'center' }, clubDetailCoverInitial: { color: '#4A9888', fontSize: 46, fontWeight: '700' }, clubDetailBookTitle: { color: '#263C37', fontSize: 16, fontWeight: '700', marginTop: 14 },
  clubInviteCard: { backgroundColor: '#F3F7F5', borderRadius: 16, padding: 16, marginTop: 20, gap: 7 }, clubInviteCode: { color: '#3D8577', fontSize: 22, fontWeight: '700', letterSpacing: 2 }, leaveClubButton: { alignItems: 'center', padding: 14, marginTop: 20, borderRadius: 14, borderWidth: 1, borderColor: '#E6D8D6' }, leaveClubText: { color: '#A65F59', fontSize: 13, fontWeight: '700' },
  clubMessage: { backgroundColor: '#F5F8F6', borderRadius: 14, padding: 13, marginBottom: 10 }, clubMessageAuthor: { color: '#3D8577', fontSize: 12, fontWeight: '700', marginBottom: 5 }, clubMessageTime: { color: '#82928D', fontSize: 10, marginTop: 7 }, clubMessageInput: { minHeight: 84 }, clubSendButton: { alignSelf: 'flex-end', marginTop: 10 },

  clubListCard: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#E9EFEC' },
  clubListIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#EDF3F0', alignItems: 'center', justifyContent: 'center' },
  clubListIconText: { fontSize: 19 }, clubListCopy: { flex: 1, minWidth: 0 },
  groupInput: { minHeight: 50, borderWidth: 1, borderColor: '#DCE9E3', borderRadius: 14, paddingHorizontal: 15, paddingVertical: 12, fontSize: 14, color: '#263C37', backgroundColor: '#FFFFFF', marginTop: 16 },
  groupDescriptionInput: { minHeight: 96 }, clubFieldLabel: { color: '#52665F', fontSize: 13, fontWeight: '700', marginTop: 22 },
  clubBookChoices: { gap: 10, paddingVertical: 12 },
  clubBooksHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  clubBookArrows: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  clubArrowButton: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#EDF3F0', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  clubArrow: { color: '#4A9888', fontSize: 25, lineHeight: 28, fontWeight: '600' },
  clubEmptyBooks: { color: '#7B8E88', fontSize: 12, lineHeight: 18, backgroundColor: '#EDF3F0', borderRadius: 14, padding: 14, marginTop: 10 },
  clubBookChoice: { width: 150, minHeight: 78, justifyContent: 'center', borderRadius: 15, borderWidth: 1, borderColor: '#E3ECE7', backgroundColor: '#FFFFFF', padding: 12 },
  clubBookChoiceSelected: { backgroundColor: '#EDF3F0', borderColor: '#56A08F' }, clubBookChoiceTitle: { color: '#40534C', fontSize: 12, fontWeight: '700' },
  clubBookChoiceTitleSelected: { color: '#3D8577' }, clubBookChoiceAuthor: { color: '#82928D', fontSize: 10, marginTop: 5 },
  clubPrivacyRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12, paddingVertical: 12 },
  clubPrivacyCopy: { flex: 1 }, clubInviteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  clubInviteInput: { flex: 1, minWidth: 0, marginTop: 0 }, clubJoinButton: { minWidth: 74, minHeight: 46, paddingHorizontal: 16, borderRadius: 14, backgroundColor: '#56A08F', alignItems: 'center', justifyContent: 'center' },
  clubJoinButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  clubSearchWrap: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, backgroundColor: '#F3F7F5', paddingHorizontal: 14, marginTop: 16, marginBottom: 12 }, clubSearchIcon: { color: '#4A9888', fontSize: 21 }, clubSearchInput: { flex: 1, minWidth: 0, minHeight: 48, color: '#263C37', fontSize: 13 },
  clubCategoryScroller: { flexDirection: 'row', alignItems: 'center', gap: 5 }, clubCategoryScroll: { flex: 1, minWidth: 0 }, clubCategoryArrowButton: { width: 28, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDF3F0' }, clubCategoryArrowText: { color: '#4A9888', fontSize: 21, fontWeight: '600' },
  clubCategoryRow: { gap: 8, paddingVertical: 12 }, clubCategoryChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: '#F1F5F3' }, clubCategoryChipActive: { backgroundColor: '#4A9888' }, clubCategoryText: { color: '#52665F', fontSize: 11, fontWeight: '600' }, clubCategoryTextActive: { color: '#FFFFFF' }, clubListHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginBottom: 8 }, clubSortLabel: { color: '#82928D', fontSize: 11 },
  publicClubCard: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 88, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 10, borderWidth: 1, borderColor: '#E9EFEC', borderRadius: 16, backgroundColor: '#FFFFFF' }, clubCardTitle: { color: '#263C37', fontSize: 13, fontWeight: '700' }, clubCardBook: { color: '#667B73', fontSize: 11, marginTop: 4 }, clubCardMembers: { color: '#82928D', fontSize: 10, marginTop: 5 },
  clubPublicDescription: { color: '#82928D', fontSize: 11, lineHeight: 16, marginTop: 5 }, clubMemberLabel: { color: '#4A9888', fontSize: 11, fontWeight: '600' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  exploreHeader: { marginTop: 20, marginBottom: 12 },
  back: { fontSize: 31, color: '#4E9A88', marginBottom: 8 },
  exploreFilterContainer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  filterRow: { gap: 8, paddingVertical: 14 },
  chip: { paddingHorizontal: 15, paddingVertical: 9, borderRadius: 20, backgroundColor: '#EDF3F0' },
  chipActive: { backgroundColor: '#4A9C88' },
  chipText: { fontSize: 12, color: '#657A73' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  resultCount: { fontSize: 12, color: '#87958F', marginBottom: 3 },
  miniCover: { height: 104, width: 76, borderRadius: 9, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  miniCoverText: { fontSize: 18, fontWeight: '800', color: '#F3D67D' },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 126, padding: 12, marginTop: 10, borderWidth: 1, borderColor: '#E8EFEB', borderRadius: 15, backgroundColor: '#FFFFFF' },
  readingInfo: { flex: 1 },
  progressTrack: { height: 6, backgroundColor: '#E4ECE8', borderRadius: 4, marginTop: 10, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 4 },
  progressNumber: { fontSize: 12, fontWeight: '600', color: '#71837C' },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: '#F1F4F3', marginTop: 22, marginBottom: 10 },
  segmentItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, paddingHorizontal: 5, borderRadius: 11 },
  segmentSelected: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3ECE7' },
  segmentText: { fontSize: 12, color: '#7D8D87' },
  myBooksHeader: { marginTop: 16, marginBottom: 6 },
  myBooksEyebrow: { fontSize: 10, letterSpacing: 1.2, fontWeight: '700', color: '#72A899', marginBottom: 4 },
  myBooksTitle: { fontSize: 29, letterSpacing: -0.5 },
  myBooksSubtitle: { fontSize: 15, lineHeight: 22, marginTop: 5, marginBottom: 4 },
  empty: { alignItems: 'center', padding: 28, gap: 7 },
  emptyIcon: { fontSize: 21, color: '#4A9C88', fontWeight: '700' },
  stats: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 16, backgroundColor: '#F6F8F7', borderRadius: 12, marginVertical: 16 },
  stat: { alignItems: 'center', flex: 1 },
  statValue: { fontSize: 20, fontWeight: '800', color: '#398A78' },
  statLabel: { fontSize: 10, color: '#82928D', marginTop: 4 },
  detailHero: { alignItems: 'center', paddingVertical: 16 },
  detailCover: { height: 242, width: 165, borderRadius: 12, overflow: 'hidden', justifyContent: 'center', alignItems: 'center', padding: 15, elevation: 5, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 9 },
  detailCoverTitle: { fontSize: 20, fontWeight: '800', color: '#FFFDF3', textAlign: 'center' },
  detailTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  detailTitle: { flex: 1, fontSize: 25, fontWeight: '800', color: '#263C37' },
  favoriteToggle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  favoriteHeart: { fontSize: 30, lineHeight: 34, color: '#91A19A' },
  favoriteHeartActive: { color: '#D96D7C' },
  body: { fontSize: 14, color: '#687B74', lineHeight: 23, marginTop: 4 },
  bookMeta: { flexDirection: 'row', gap: 20, paddingVertical: 15 },
  metaText: { fontSize: 12, color: '#60766D' },
  button: { height: 52, borderRadius: 26, backgroundColor: '#55A18E', alignItems: 'center', justifyContent: 'center', marginVertical: 14 },
  buttonText: { fontSize: 14, color: '#FFFFFF', fontWeight: '700' },
  buttonSecondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#55A18E' },
  buttonTextSecondary: { color: '#438E7C' },
  buttonDisabled: { opacity: 0.55 },
  passwordStrength: { marginTop: -5, marginBottom: 14 },
  strengthTrack: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: '#EEF2F0' },
  strengthBar: { height: 5, borderRadius: 3 },
  strengthLabel: { fontSize: 12, fontWeight: '600', marginTop: 6 },
  passwordHint: { fontSize: 11, color: '#8A9791', marginTop: 3 },
  authBrand: { alignItems: 'center', paddingVertical: 30 },
  brandSymbol: { width: 66, height: 46, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', marginBottom: 12 },
  brandPage: { width: 28, height: 27, borderWidth: 2, borderColor: '#76C4B4', backgroundColor: '#F8FDFC' },
  brandPageLeft: { borderTopLeftRadius: 18, borderTopRightRadius: 4, borderBottomLeftRadius: 2, transform: [{ skewY: '-7deg' }] },
  brandPageRight: { borderTopRightRadius: 18, borderTopLeftRadius: 4, borderBottomRightRadius: 2, transform: [{ skewY: '7deg' }] },
  brandSpine: { position: 'absolute', width: 2, height: 28, backgroundColor: '#76C4B4', bottom: 0 },
  brandLeaf: { position: 'absolute', width: 11, height: 18, borderTopLeftRadius: 12, borderBottomRightRadius: 12, backgroundColor: '#76C4B4', right: 10, top: 0, transform: [{ rotate: '18deg' }] },
  authMark: { width: 68, height: 68, borderRadius: 22, backgroundColor: '#DCEFE8', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  authMarkText: { fontSize: 26, fontWeight: '800', letterSpacing: 1, color: '#398A78' },
  successMessage: { fontSize: 13, color: '#398A78', textAlign: 'center', marginBottom: 10 },
  errorMessage: { fontSize: 13, color: '#B34343', marginBottom: 4 },
  brand: { fontSize: 32, fontWeight: '800', color: '#499987' },
  fieldContainer: { position: 'relative', marginBottom: 12 },
  field: { height: 49, borderWidth: 1, borderColor: '#DCE9E3', borderRadius: 13, paddingHorizontal: 15, fontSize: 14, color: '#263C37' },
  fieldWithToggle: { paddingRight: 72 },
  visibilityButton: { position: 'absolute', right: 14, top: 0, height: 49, justifyContent: 'center', paddingHorizontal: 4 },
  visibilityText: { color: '#548A7C', fontSize: 13, fontWeight: '600' },
  authDivider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, marginBottom: 8 },
  authDividerLine: { flex: 1, height: 1, backgroundColor: '#EEF2F0' },
  authDividerText: { fontSize: 12, color: '#91A19A' },
  googleButton: { height: 47, borderWidth: 0, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#EDF3F0' },
  googleMark: { fontSize: 18, fontWeight: '800', color: '#398A78' },
  googleButtonText: { fontSize: 14, fontWeight: '600', color: '#40534C' },  authSwitch: { textAlign: 'center', fontSize: 13, color: '#548A7C', marginTop: 10, paddingVertical: 8 },
  profile: { alignItems: 'center', paddingVertical: 20 },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#D8EEE8', alignItems: 'center', justifyContent: 'center', marginBottom: 10, overflow: 'hidden' },
  avatarImage: { width: 76, height: 76, borderRadius: 38 },
  menuRow: { height: 51, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: '#E9EFEC', gap: 12 },
  menuIcon: { fontSize: 20, color: '#459681', width: 24 },
  menuText: { flex: 1, fontSize: 13, color: '#40534C' },
  chevron: { fontSize: 24, color: '#A7B3AE' },
  settingRow: { paddingVertical: 16, borderBottomWidth: 1, borderColor: '#E9EFEC', flexDirection: 'row', alignItems: 'center' },
  faqItem: { paddingVertical: 14, paddingHorizontal: 14, marginTop: 8, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7EEEA' },
  faqQuestionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  faqQuestion: { flex: 1, fontSize: 14, fontWeight: '600', color: '#263C37' },
  faqAnswer: { fontSize: 13, color: '#687B74', lineHeight: 20, marginTop: 9 },
  supportCard: { paddingVertical: 14, paddingHorizontal: 14, marginTop: 20, marginBottom: 12, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7EEEA' },
  supportTitle: { fontSize: 15, fontWeight: '600', color: '#263C37' },
  supportText: { fontSize: 13, lineHeight: 19, color: '#687B74', marginTop: 5 },
  supportEmail: { fontSize: 14, fontWeight: '600', color: '#398A78', marginTop: 8 },
  supportButtonText: { color: '#398A78', fontWeight: '600', fontSize: 13, marginTop: 8 },
  accessibilityControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  accessibilityButton: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#EAF5F0', alignItems: 'center', justifyContent: 'center' },
  accessibilityButtonText: { fontSize: 19, fontWeight: '800', color: '#398A78' },
  accessibilityValue: { flex: 1, alignItems: 'center' },
  accessibilityReset: { alignItems: 'center', paddingTop: 16, marginTop: 14, borderTopWidth: 1, borderColor: '#E8EFEB' },
  settingsGroup: { marginTop: 20, borderRadius: 16, borderWidth: 1, borderColor: '#E7EEEA', backgroundColor: '#FFFFFF', paddingHorizontal: 16 },
  preferenceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, minHeight: 76, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#E9EFEC' },
  preferenceCopy: { flex: 1, gap: 3 },
  widgetOption: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 13, marginTop: 9, borderWidth: 1, borderColor: '#E7EEEA', borderRadius: 14, backgroundColor: '#FFFFFF' },
  widgetOptionSelected: { borderColor: '#91C7B8', backgroundColor: '#F8FBF9' },
  widgetPreview: { width: 102, minHeight: 92, justifyContent: 'center', padding: 9, borderRadius: 13, backgroundColor: '#E8F3EE', flexShrink: 0 },
  widgetNonePreview: { backgroundColor: '#EEF1EF', alignItems: 'center' },
  dangerTitle: { fontSize: 15, fontWeight: '700', color: '#B34343' }, policySection: { marginTop: 18, gap: 6 },
  deleteNotice: { padding: 16, marginTop: 18, marginBottom: 14, borderRadius: 14, backgroundColor: '#FFF3F1', borderWidth: 1, borderColor: '#F0D4D0', gap: 8 },
  widgetNoneSymbol: { fontSize: 30, color: '#75847D' },
  widgetBrand: { fontSize: 9, fontWeight: '700', color: '#398A78' },
  widgetPreviewTitle: { fontSize: 11, fontWeight: '700', color: '#263C37', marginTop: 5 },
  widgetPreviewSubtitle: { fontSize: 9, color: '#687B74', marginTop: 4 },
  widgetMiniProgress: { height: 5, borderRadius: 3, marginTop: 7, overflow: 'hidden' },
  widgetMiniProgressFill: { height: 5, borderRadius: 3 },
  widgetOptionCopy: { flex: 1, gap: 3 },
  widgetChoiceIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF1EF' },
  widgetChoiceSymbol: { fontSize: 19, fontWeight: '700', color: '#398A78' },
  widgetRadio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#B9C8C1', alignItems: 'center', justifyContent: 'center' },
  widgetRadioSelected: { borderColor: '#4A9C88' },
  widgetRadioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#4A9C88' },
  widgetSelectLabel: { fontSize: 11, fontWeight: '700', color: '#398A78', marginTop: 5 },

});
type StyleSet = typeof styles;
const darkOverrides: Record<string, object> = {
  safe: { backgroundColor: "#101714" }, content: { backgroundColor: "#101714" },
  heading: { color: "#EAF3EF" }, homeGreetingTitle: { color: "#EAF3EF" }, subtitle: { color: "#A9B9B2" }, eyebrow: { color: "#8BC9B4" },
  homeBrandPage: { backgroundColor: "#1B2823", borderColor: "#68B79F" }, homeBrandLeaf: { backgroundColor: "#68B79F" }, homeBrandSpine: { backgroundColor: "#68B79F" }, homeBrandText: { color: "#8BD0B8" },
  accessibilityButton: { backgroundColor: "#22352E" }, accessibilityButtonText: { color: "#8BD0B8" }, accessibilityReset: { borderColor: "#2C3A34" },
  avatarSmall: { backgroundColor: "#21362F" }, avatar: { backgroundColor: "#21362F" }, avatarText: { color: "#86CBB3" },
  search: { backgroundColor: "#1C2924" }, homeActionButton: { backgroundColor: "#1C2924" }, homeFavoriteIcon: { color: "#A9B9B2" }, searchDivider: { backgroundColor: "#35443D" }, filterTrack: { backgroundColor: "#A9B9B2" }, filterKnob: { backgroundColor: "#1C2924", borderColor: "#A9B9B2" }, searchIcon: { color: "#83C9B1" }, searchInput: { color: "#EAF3EF" },
  sectionTitle: { color: "#E6F0EC" }, categoryArrowButton: { backgroundColor: "#22352E" }, categoryArrow: { color: "#83C9B1" },
  category: { backgroundColor: "#18231F", borderColor: "#34433D" }, categoryText: { color: "#C0CEC8" },
  bookTitle: { color: "#E6F0EC" }, muted: { color: "#9AAEA6" }, banner: { backgroundColor: "#1A3028" }, bannerTitle: { color: "#D7EFE5" }, bannerText: { color: "#A9C2B8" }, bannerLink: { color: "#8BD0B8" },
  bottom: { backgroundColor: "#111A17", borderColor: "#2A3932" }, navItemActive: { backgroundColor: "#1F382F" }, navIcon: { color: "#9AAEA6" }, navIconActive: { color: "#8BD0B8" }, navLabel: { color: "#9AAEA6" }, navLabelActive: { color: "#8BD0B8" },
  openBookPage: { backgroundColor: "#18231F", borderColor: "#9AAEA6" }, brandPage: { backgroundColor: "#1B2823", borderColor: "#68B79F" }, brandLeaf: { backgroundColor: "#68B79F" }, brandSpine: { backgroundColor: "#68B79F" }, openBookPageActive: { backgroundColor: "#264438", borderColor: "#8BD0B8" }, profileNavHead: { borderColor: "#9AAEA6" }, profileNavBody: { borderColor: "#9AAEA6" }, profileNavIconActive: { borderColor: "#8BD0B8" }, groupsNavHead: { borderColor: "#9AAEA6" }, groupsNavBody: { borderColor: "#9AAEA6" }, groupsNavIconActive: { borderColor: "#8BD0B8" },
  clubActionCard: { backgroundColor: "#18231F", borderColor: "#2C3A34" }, clubActionIcon: { backgroundColor: "#21362F" }, clubActionIconText: { color: "#8BD0B8" }, clubActionTitle: { color: "#E6F0EC" }, clubActionDescription: { color: "#A9B9B2" }, clubActionArrow: { color: "#8BD0B8" }, clubNotice: { backgroundColor: "#1A3028" }, clubListCard: { borderColor: "#2C3A34" }, clubListIcon: { backgroundColor: "#21362F" },
  clubCategoryArrowButton: { backgroundColor: "#21362F" }, clubCategoryArrowText: { color: "#8BD0B8" },
  clubSearchWrap: { backgroundColor: "#1B2823" }, clubSearchIcon: { color: "#8BD0B8" }, clubSearchInput: { color: "#EAF3EF" }, clubCategoryChip: { backgroundColor: "#1C2924" }, clubCategoryChipActive: { backgroundColor: "#398A78" }, clubCategoryText: { color: "#B7C6BF" }, clubSortLabel: { color: "#9AAEA6" }, publicClubCard: { backgroundColor: "#18231F", borderColor: "#2C3A34" }, clubCardTitle: { color: "#E6F0EC" }, clubCardBook: { color: "#B3C1BA" }, clubCardMembers: { color: "#9AAEA6" },
  clubDetailTabActive: { backgroundColor: "#263A32" }, clubDetailTabText: { color: "#9AAEA6" }, clubDetailTabTextActive: { color: "#8BD0B8" }, clubDetailCover: { backgroundColor: "#21362F" }, clubDetailCoverFallback: { backgroundColor: "#21362F" }, clubDetailCoverInitial: { color: "#8BD0B8" }, clubDetailBookTitle: { color: "#E6F0EC" }, clubInviteCard: { backgroundColor: "#1A3028" }, clubInviteCode: { color: "#8BD0B8" }, leaveClubButton: { borderColor: "#5A3D39" }, leaveClubText: { color: "#E0968B" }, clubMessage: { backgroundColor: "#18231F" }, clubMessageAuthor: { color: "#8BD0B8" }, clubMessageTime: { color: "#9AAEA6" },
  groupInput: { backgroundColor: "#1B2823", borderColor: "#34443D", color: "#EAF3EF" }, clubFieldLabel: { color: "#B3C1BA" }, clubArrowButton: { backgroundColor: "#21362F" }, clubArrow: { color: "#8BD0B8" }, clubEmptyBooks: { backgroundColor: "#1A3028", color: "#A9B9B2" }, clubBookChoice: { backgroundColor: "#18231F", borderColor: "#34443D" }, clubBookChoiceSelected: { backgroundColor: "#1F382F", borderColor: "#68B79F" }, clubBookChoiceTitle: { color: "#E6F0EC" }, clubBookChoiceTitleSelected: { color: "#8BD0B8" }, clubBookChoiceAuthor: { color: "#9AAEA6" }, clubPublicDescription: { color: "#9AAEA6" }, clubMemberLabel: { color: "#8BD0B8" },
  back: { color: "#8BD0B8" }, chip: { backgroundColor: "#1C2924" }, chipActive: { backgroundColor: "#398A78" }, chipText: { color: "#B7C6BF" }, chipTextActive: { color: "#FFFFFF" }, resultCount: { color: "#9AAEA6" },
  readingRow: { backgroundColor: "#18231F", borderColor: "#2C3A34" }, progressTrack: { backgroundColor: "#2B3933" }, progressNumber: { color: "#A9B9B2" }, segment: { backgroundColor: "#1B2823" }, segmentSelected: { backgroundColor: "#2A3932", borderColor: "#3A4A43" }, segmentText: { color: "#A9B9B2" },
  stats: { backgroundColor: "#18231F" }, statValue: { color: "#8BD0B8" }, statLabel: { color: "#9AAEA6" }, detailTitle: { color: "#EAF3EF" }, body: { color: "#B3C1BA" }, metaText: { color: "#B3C1BA" },
  favoriteHeart: { color: "#A9B9B2" }, button: { backgroundColor: "#398A78" }, buttonSecondary: { borderColor: "#71BCA4" }, buttonTextSecondary: { color: "#9AD8C3" },
  field: { backgroundColor: "#1B2823", borderColor: "#34443D", color: "#EAF3EF" }, authDividerLine: { backgroundColor: "#2C3A34" }, authDividerText: { color: "#A9B9B2" }, googleButton: { backgroundColor: "#1C2924" }, googleMark: { color: "#8BD0B8" }, googleButtonText: { color: "#EAF3EF" }, visibilityText: { color: "#8BD0B8" }, authSwitch: { color: "#8BD0B8" }, authMark: { backgroundColor: "#21362F" }, authMarkText: { color: "#8BD0B8" },
  successMessage: { color: "#8BD0B8" }, errorMessage: { color: "#FF9696" }, passwordHint: { color: "#9AAEA6" }, strengthTrack: { backgroundColor: "#2B3933" },
  profile: { backgroundColor: "#101714" }, menuRow: { borderColor: "#2C3A34" }, menuText: { color: "#E6F0EC" }, chevron: { color: "#9AAEA6" }, settingRow: { borderColor: "#2C3A34" },
  faqItem: { backgroundColor: "#18231F", borderColor: "#2C3A34" }, faqQuestion: { color: "#E6F0EC" }, faqAnswer: { color: "#B3C1BA" }, supportCard: { backgroundColor: "#18231F", borderColor: "#2C3A34" }, supportTitle: { color: "#E6F0EC" }, supportText: { color: "#B3C1BA" }, supportEmail: { color: "#8BD0B8" }, supportButtonText: { color: "#8BD0B8" },
  dangerTitle: { color: "#FF9696" }, deleteNotice: { backgroundColor: "#321F1F", borderColor: "#523333" },
  settingsGroup: { backgroundColor: "#18231F", borderColor: "#2C3A34" }, preferenceRow: { borderColor: "#2C3A34" }, widgetOption: { backgroundColor: "#18231F", borderColor: "#2C3A34" }, widgetOptionSelected: { backgroundColor: "#1F382F", borderColor: "#68B79F" }, widgetRadio: { borderColor: "#60746B" }, widgetRadioSelected: { borderColor: "#68B79F" }, widgetRadioDot: { backgroundColor: "#68B79F" }, widgetPreview: { backgroundColor: "#21362F" }, widgetBrand: { color: "#8BD0B8" }, widgetPreviewTitle: { color: "#E6F0EC" }, widgetPreviewSubtitle: { color: "#A9B9B2" }, widgetSelectLabel: { color: "#8BD0B8" }, myBooksEyebrow: { color: "#8BC9B4" }, emptyIcon: { color: "#8BD0B8" }
};
const darkStyles = Object.fromEntries(Object.entries(styles).map(([key, baseStyle]) => [key, darkOverrides[key] ? [baseStyle, darkOverrides[key]] : baseStyle])) as StyleSet;

function scaleTextStyles(styleSet: StyleSet, scale: number): StyleSet {
  if (scale === 1) return styleSet;
  const scaledEntries = Object.entries(styleSet).map(([key, style]) => {
    const flattened = StyleSheet.flatten(style as never) as unknown as Record<string, unknown> | undefined;
    if (!flattened) return [key, style];
    const adjusted = { ...flattened };
    for (const property of ['fontSize', 'lineHeight'] as const) {
      const value = adjusted[property];
      if (typeof value === 'number') adjusted[property] = Math.round(value * scale);
    }
    return [key, adjusted];
  });
  return Object.fromEntries(scaledEntries) as StyleSet;
}
