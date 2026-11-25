import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, StatusBar, StyleSheet, Text, TouchableOpacity, View, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useAuth } from '@/providers/auth-provider';
import { loadBookDocument, saveBookProgress, type BookLoan } from '@/lib/book-loans';
import PdfBrowserViewer from '@/components/pdf-browser-viewer';
import { loadPdfReader } from '@/lib/pdf-reader';
import type { PdfReaderComponent, PdfReaderRef } from '@/lib/pdf-reader-types';

type ReaderWebViewProps = { ref?: Ref<WebView>; originWhitelist: string[]; source: { html: string }; onMessage: (event: WebViewMessageEvent) => void; javaScriptEnabled: boolean; domStorageEnabled: boolean; style?: StyleProp<ViewStyle> };
const ReaderWebView = WebView as unknown as ComponentType<ReaderWebViewProps>;

type ReaderDocument = {
  loan: Pick<BookLoan, 'id' | 'book_title' | 'current_page' | 'total_pages' | 'progress_percent' | 'last_position'>;
  file: string | null;
  format: 'epub' | 'pdf' | null;
};

function createEpubHtml(fileUrl: string, cfi: string | null, fontSize: number, nightMode: boolean) {
  const initialCfi = JSON.stringify(cfi ?? '');
  const source = JSON.stringify(fileUrl);
  const initialTheme = JSON.stringify(nightMode);
  return [
    '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">',
    '<style>html,body,#reader{height:100%;width:100%;margin:0;overflow:hidden}body{font-family:Georgia,serif}</style>',
    '<script src="https://cdn.jsdelivr.net/npm/epubjs@0.3.93/dist/epub.min.js"></script></head>',
    '<body><div id="reader"></div><script>',
    'var source=', source, ';var savedCfi=', initialCfi, ';var dark=', initialTheme, ';',
    'var book=ePub(source);var rendition=book.renderTo("reader",{width:"100%",height:"100%",flow:"paginated",spread:"none"});',
    'function applyTheme(){rendition.themes.default({body:{color:dark?"#EEEAE2":"#27352F",background:dark?"#171B19":"#FFFFFF","font-size":"', String(fontSize), 'px",padding:"0 22px", "line-height":"1.7"}})}',
    'applyTheme();book.ready.then(function(){return book.locations.generate(1000)}).then(function(){return rendition.display(savedCfi||undefined)}).catch(function(e){window.ReactNativeWebView.postMessage(JSON.stringify({type:"error",message:String(e)}))});',
    'rendition.on("relocated",function(loc){var total=book.locations.length()||1;var pct=Math.max(0,Math.min(100,Math.round((loc.start.percentage||0)*100)));var page=Math.max(1,Math.ceil((loc.start.percentage||0)*total));window.ReactNativeWebView.postMessage(JSON.stringify({type:"position",cfi:loc.start.cfi,page:page,total:total,percent:pct}))});',
    'window.readerCommand=function(action){if(action==="next")rendition.next();if(action==="previous")rendition.prev();if(action==="font+"){', 'var size=parseInt(document.body.style.fontSize||"', String(fontSize), '",10)+1;document.body.style.fontSize=size+"px";rendition.themes.fontSize(size+"px")}if(action==="font-"){var size=parseInt(document.body.style.fontSize||"', String(fontSize), '",10)-1;document.body.style.fontSize=Math.max(14,size)+"px";rendition.themes.fontSize(Math.max(14,size)+"px")}if(action==="theme-night"){dark=true;applyTheme()}if(action==="theme-day"){dark=false;applyTheme()}};',
    '</script></body></html>'
  ].join('');
}

export default function ReaderScreen() {
  const params = useLocalSearchParams<{ bookId?: string | string[] }>();
  const bookId = Array.isArray(params.bookId) ? params.bookId[0] : params.bookId;
  const { session, loading: authLoading } = useAuth();
  const [document, setDocument] = useState<ReaderDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [nightMode, setNightMode] = useState(false);
  const [initialCfi, setInitialCfi] = useState<string | null>(null);
  const fontSize = 19;
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [progress, setProgress] = useState(0);
  const [pdfScale, setPdfScale] = useState(1.2);
  const [panMode, setPanMode] = useState(false);
  const [PdfView, setPdfView] = useState<PdfReaderComponent | null>(null);
  const webRef = useRef<WebView>(null);
  const pdfRef = useRef<PdfReaderRef | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingProgress = useRef<{ last_position: string | null; current_page: number; total_pages: number; progress_percent: number } | null>(null);
  const lastPosition = useRef<string | null>(null);
  const theme = useMemo(() => nightMode
    ? { background: '#171B19', foreground: '#F2EFE9', muted: '#A8B2AD', control: '#29332F', accent: '#9BC9B8' }
    : { background: '#F7F8F6', foreground: '#263C37', muted: '#7B8E88', control: '#E7EFEB', accent: '#398A78' }, [nightMode]);

  useEffect(() => {
    if (authLoading) return;
    if (!session?.user || !bookId) return;
    let alive = true;
    Promise.resolve().then(() => loadBookDocument(bookId, session.user.id))
      .then(result => {
        if (!alive) return;
        if (!result) {
          setMessage('Este livro n\u00e3o est\u00e1 emprestado para sua conta.');
          setLoading(false);
          return;
        }
        const readerDocument = result as ReaderDocument;
        setDocument(readerDocument);
        lastPosition.current = readerDocument.loan.last_position;
        setInitialCfi(readerDocument.loan.last_position);
        setPage(readerDocument.loan.current_page || 1);
        setTotalPages(readerDocument.loan.total_pages || 1);
        setProgress(Number(readerDocument.loan.progress_percent) || 0);
        if (!readerDocument.file) setMessage('O arquivo EPUB ou PDF deste livro ainda n\u00e3o foi adicionado \u00e0 biblioteca.');
        setLoading(false);
      })
      .catch(() => {
        if (alive) {
          setMessage('N\u00e3o foi poss\u00edvel abrir o livro. Confira a conex\u00e3o e tente novamente.');
          setLoading(false);
        }
      });
    return () => { alive = false; };
  }, [authLoading, bookId, session]);

  useEffect(() => {
    if (document?.format !== 'pdf' || !document.file) return;
    if (Platform.OS === 'web' || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return;
    let active = true;
    loadPdfReader()
      .then(module => { if (active && module) setPdfView(() => module); })
      .catch(() => { if (active) setMessage('Não foi possível carregar o leitor de PDF. Recompile o app e tente novamente.'); });
    return () => { active = false; };
  }, [document?.file, document?.format]);

  const persistProgress = useCallback(async (entry: typeof pendingProgress.current) => {
    if (!entry || !session?.user.id || !document?.loan.id) return;
    try { await saveBookProgress(session.user.id, document.loan.id, entry); }
    catch { setMessage('A leitura continua, mas n\u00e3o foi poss\u00edvel salvar sua posi\u00e7\u00e3o.'); }
  }, [document, session]);

  const queueProgress = useCallback((entry: NonNullable<typeof pendingProgress.current>) => {
    pendingProgress.current = entry;
    if (entry.last_position) lastPosition.current = entry.last_position;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void persistProgress(pendingProgress.current);
      saveTimer.current = null;
    }, 900);
  }, [persistProgress]);

  useEffect(() => () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      void persistProgress(pendingProgress.current);
    }
  }, [persistProgress]);

  const handleEpubMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as { type: string; cfi?: string; page?: number; total?: number; percent?: number; message?: string };
      if (data.type === 'error') { setMessage('N\u00e3o foi poss\u00edvel renderizar este EPUB.'); return; }
      if (data.type !== 'position') return;
      const nextPage = Math.max(1, data.page ?? 1);
      const total = Math.max(1, data.total ?? 1);
      const percent = Math.max(0, Math.min(100, data.percent ?? 0));
      setPage(nextPage);
      setTotalPages(total);
      setProgress(percent);
      queueProgress({ last_position: data.cfi ?? null, current_page: nextPage, total_pages: total, progress_percent: percent });
    } catch { setMessage('O leitor recebeu uma posi\u00e7\u00e3o inv\u00e1lida do arquivo.'); }
  };

  const runEpubCommand = (action: string) => {
    webRef.current?.injectJavaScript('window.readerCommand && window.readerCommand(' + JSON.stringify(action) + '); true;');
  };

  const goBack = async () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
      await persistProgress(pendingProgress.current);
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const controls = (action: string, label: string, value: string) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={() => {
    if (document?.format === 'pdf') {
      if (Platform.OS === 'web' && (action === 'next' || action === 'previous')) {
        const nextPage = action === 'next' ? Math.min(totalPages, page + 1) : Math.max(1, page - 1);
        const percent = Math.min(100, Math.round((nextPage / totalPages) * 100));
        setPage(nextPage);
        setProgress(percent);
        queueProgress({ last_position: null, current_page: nextPage, total_pages: totalPages, progress_percent: percent });
      } else if (action === 'next') pdfRef.current?.setPage(Math.min(totalPages, page + 1));
      else if (action === 'previous') pdfRef.current?.setPage(Math.max(1, page - 1));
      else setPdfScale(scale => Math.min(3, Math.max(0.7, scale + (action === 'font+' ? 0.15 : -0.15))));
    } else runEpubCommand(action);
  }} style={[styles.control, { backgroundColor: theme.control }]}><Text style={[styles.controlText, { color: theme.foreground }]}>{value}</Text></TouchableOpacity>;

  const handlePdfLoadComplete = useCallback((pages: number) => {
    setTotalPages(Math.max(1, pages));
    setPage(current => Math.min(current, Math.max(1, pages)));
  }, []);

  const html = document?.file && document.format === 'epub'
    ? createEpubHtml(document.file, initialCfi ?? document.loan.last_position, fontSize, false)
    : null;

  return <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
    <Stack.Screen options={{ headerShown: false }} />
    <StatusBar barStyle={nightMode ? 'light-content' : 'dark-content'} />
    <View style={styles.header}>
      <View style={styles.navButtons}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Voltar \u00e0 tela anterior" onPress={() => void goBack()} style={[styles.control, { backgroundColor: theme.control }]}><Text style={[styles.controlText, { color: theme.foreground }]}>{'\u2039'}</Text></TouchableOpacity>
      </View>
      <Text numberOfLines={1} style={[styles.title, { color: theme.foreground }]}>{document?.loan.book_title ?? 'Leitor'}</Text>
      {Platform.OS === 'web' && document?.format === 'pdf' ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={panMode ? 'Desativar modo de arrastar' : 'Ativar modo de arrastar'} onPress={() => setPanMode(enabled => !enabled)} style={[styles.control, { backgroundColor: panMode ? theme.accent : theme.control }]}><Text style={[styles.controlText, { color: panMode ? '#FFFFFF' : theme.foreground }]}>✋</Text></TouchableOpacity> : null}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={nightMode ? 'Ativar tema claro' : 'Ativar tema noturno'} onPress={() => {
        const nextNightMode = !nightMode;
        setNightMode(nextNightMode);
        runEpubCommand(nextNightMode ? 'theme-night' : 'theme-day');
      }} style={[styles.control, { backgroundColor: theme.control }]}><Text style={[styles.controlText, { color: theme.foreground }]}>{nightMode ? '\u2600' : '\u263E'}</Text></TouchableOpacity>
    </View>

    <View style={styles.toolbar}>
      {controls('previous', 'P\u00e1gina anterior', '\u2039')}
      <View style={styles.pageInfo}><Text style={[styles.pageText, { color: theme.foreground }]}>{page} / {totalPages}</Text><Text style={[styles.progressText, { color: theme.muted }]}>{progress}%</Text></View>
      {controls('next', 'Pr\u00f3xima p\u00e1gina', '\u203A')}
      {controls('font-', 'Diminuir fonte', 'A-')}
      {controls('font+', 'Aumentar fonte', 'A+')}
    </View>

    <View style={styles.readerContent}>
      {(authLoading || (Boolean(session?.user) && loading)) ? <Text style={[styles.notice, { color: theme.muted }]}>Abrindo seu livro...</Text>
        : (!session?.user && !authLoading) ? <Text style={[styles.notice, { color: theme.muted }]}>Entre na sua conta para abrir um livro emprestado.</Text>
        : message ? <Text style={[styles.notice, { color: theme.muted }]}>{message}</Text>
        : document?.format === 'epub' && html ? <ReaderWebView
            ref={webRef}
            originWhitelist={['*']}
            source={{ html }}
            onMessage={handleEpubMessage}
            javaScriptEnabled
            domStorageEnabled
            style={{ flex: 1, backgroundColor: theme.background }}
          />
        : document?.format === 'pdf' && Platform.OS === 'web' && document.file ? <PdfBrowserViewer uri={document.file} page={page} scale={pdfScale} panMode={panMode} onLoadComplete={handlePdfLoadComplete} />
        : document?.format === 'pdf' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient ? <Text style={[styles.notice, { color: theme.muted }]}>{'Para ler PDFs, abra o app em uma development build; o Expo Go não inclui o leitor nativo de PDF.'}</Text>
        : document?.format === 'pdf' && document.file && PdfView ? <PdfView
            ref={pdfRef}
            source={{ uri: document.file }}
            page={page}
            scale={pdfScale}
            minScale={0.7}
            maxScale={3}
            style={styles.pdf}
            onLoadComplete={pages => setTotalPages(Math.max(1, pages))}
            onPageChanged={(current, total) => {
              const nextPage = Math.max(1, current);
              const pageTotal = Math.max(1, total);
              const percent = Math.min(100, Math.round((nextPage / pageTotal) * 100));
              setPage(nextPage);
              setTotalPages(pageTotal);
              setProgress(percent);
              queueProgress({ last_position: null, current_page: nextPage, total_pages: pageTotal, progress_percent: percent });
            }}
            onError={() => setMessage('N\u00e3o foi poss\u00edvel abrir este PDF.')}
          />
        : document?.format === 'pdf' && !message ? <Text style={[styles.notice, { color: theme.muted }]}>Carregando leitor de PDF...</Text>
        : <Text style={[styles.notice, { color: theme.muted }]}>{'A leitura deste formato ainda não está disponível nesta plataforma.'}</Text>}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { minHeight: 72, paddingTop: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  navButtons: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  control: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  controlText: { fontSize: 20, fontWeight: '600' },
  title: { flex: 1, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  toolbar: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 8 },
  pageInfo: { minWidth: 74, alignItems: 'center' },
  pageText: { fontSize: 12, fontWeight: '700' },
  progressText: { fontSize: 11, marginTop: 3 },
  readerContent: { flex: 1, marginHorizontal: 10, marginBottom: 10, overflow: 'hidden', borderRadius: 16 },
  pdf: { flex: 1, width: '100%' },
  notice: { flex: 1, padding: 28, textAlign: 'center', textAlignVertical: 'center', fontSize: 15, lineHeight: 23 },
});
