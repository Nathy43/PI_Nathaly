import { forwardRef, useImperativeHandle, useMemo, useRef, type ComponentType, type Ref } from 'react';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { EpubPosition, EpubReaderHandle, EpubReaderProps } from './epub-reader-types';

type NativeWebViewHandle = { injectJavaScript(script: string): void };
type NativeWebViewProps = {
  ref?: Ref<NativeWebViewHandle>;
  originWhitelist: string[];
  source: { html: string };
  onMessage: (event: WebViewMessageEvent) => void;
  onError: () => void;
  onHttpError: () => void;
  javaScriptEnabled: boolean;
  domStorageEnabled: boolean;
  style: { flex: number; backgroundColor: string };
};
const NativeWebView = WebView as unknown as ComponentType<NativeWebViewProps>;

function createReaderHtml(uri: string, cfi: string | null, fontSize: number, nightMode: boolean) {
  const source = JSON.stringify(uri);
  const savedCfi = JSON.stringify(cfi ?? '');
  const initialNightMode = JSON.stringify(nightMode);
  return [
    '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">',
    '<style>html,body,#reader{height:100%;width:100%;margin:0;overflow:hidden}body{font-family:Georgia,serif}</style>',
    '<script src="https://cdn.jsdelivr.net/npm/epubjs@0.3.93/dist/epub.min.js"></script></head>',
    '<body><div id="reader"></div><script>',
    'function report(data){if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify(data))}}',
    'window.addEventListener("error",function(){report({type:"error",message:"Falha ao carregar o renderizador EPUB."})});',
    'try{if(typeof ePub!=="function")throw new Error("Renderizador EPUB indisponivel");',
    'var book=ePub(', source, ');var rendition=book.renderTo("reader",{width:"100%",height:"100%",flow:"paginated",spread:"none"});',
    'var currentSize=', String(fontSize), ';var dark=', initialNightMode, ';var savedCfi=', savedCfi, ';',
    'function applyTheme(){rendition.themes.default({body:{color:dark?"#EEEAE2":"#27352F",background:dark?"#171B19":"#FFFFFF","font-size":currentSize+"px",padding:"0 22px","line-height":"1.7"}})}',
    'applyTheme();rendition.on("relocated",function(loc){var total=book.locations.length()||1;var pct=Math.max(0,Math.min(100,Math.round((loc.start.percentage||0)*100)));var page=Math.max(1,Math.ceil((loc.start.percentage||0)*total));report({type:"position",cfi:loc.start.cfi,page:page,total:total,percent:pct})});',
    'book.ready.then(function(){return book.locations.generate(1000)}).then(function(){return rendition.display(savedCfi||undefined)}).catch(function(error){report({type:"error",message:String(error)})});',
    'window.readerCommand=function(action){if(action==="next")rendition.next();else if(action==="previous")rendition.prev();else if(action==="font+"){currentSize=Math.min(32,currentSize+1);rendition.themes.fontSize(currentSize+"px")}else if(action==="font-"){currentSize=Math.max(14,currentSize-1);rendition.themes.fontSize(currentSize+"px")}else if(action==="theme-night"){dark=true;applyTheme()}else if(action==="theme-day"){dark=false;applyTheme()}};',
    '}catch(error){report({type:"error",message:String(error)})}</script></body></html>'
  ].join('');
}

export default forwardRef<EpubReaderHandle, EpubReaderProps>(function EpubReader({ uri, initialCfi, fontSize, nightMode, onPosition, onError }, ref) {
  const webViewRef = useRef<NativeWebViewHandle>(null);
  const initialNightModeRef = useRef(nightMode);
  const html = useMemo(() => createReaderHtml(uri, initialCfi, fontSize, initialNightModeRef.current), [uri, initialCfi, fontSize]);

  useImperativeHandle(ref, () => ({
    command(action) {
      webViewRef.current?.injectJavaScript('window.readerCommand && window.readerCommand(' + JSON.stringify(action) + '); true;');
    },
  }), []);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as { type?: string; message?: string } & Partial<EpubPosition>;
      if (data.type === 'error') {
        onError(data.message);
      } else if (data.type === 'position') {
        onPosition({
          cfi: data.cfi ?? null,
          page: Math.max(1, data.page ?? 1),
          total: Math.max(1, data.total ?? 1),
          percent: Math.max(0, Math.min(100, data.percent ?? 0)),
        });
      }
    } catch {
      onError('O leitor recebeu uma resposta invalida do EPUB.');
    }
  };

  return <NativeWebView
    ref={webViewRef}
    originWhitelist={['*']}
    source={{ html }}
    onMessage={handleMessage}
    onError={() => onError('Nao foi possivel abrir o EPUB no dispositivo.')}
    onHttpError={() => onError('O EPUB nao pode ser baixado do armazenamento.')}
    javaScriptEnabled
    domStorageEnabled
    style={{ flex: 1, backgroundColor: nightMode ? '#171B19' : '#FFFFFF' }}
  />;
});
