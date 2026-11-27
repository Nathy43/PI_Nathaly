import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import type { Book } from 'epubjs';
import type Rendition from 'epubjs/types/rendition';
import type { EpubPosition, EpubReaderHandle, EpubReaderProps } from './epub-reader-types';

export default forwardRef<EpubReaderHandle, EpubReaderProps>(function EpubReader({ uri, initialCfi, fontSize, nightMode, onPosition, onError }, ref) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const bookRef = useRef<Book | null>(null);
  const initialSettingsRef = useRef({ fontSize, nightMode });
  const fontSizeRef = useRef(fontSize);
  const nightModeRef = useRef(nightMode);
  const onPositionRef = useRef(onPosition);
  const onErrorRef = useRef(onError);
  onPositionRef.current = onPosition;
  onErrorRef.current = onError;

  useImperativeHandle(ref, () => ({
    command(action) {
      const rendition = renditionRef.current;
      if (!rendition) return;
      if (action === 'next') void rendition.next();
      else if (action === 'previous') void rendition.prev();
      else if (action === 'font+') {
        fontSizeRef.current = Math.min(32, fontSizeRef.current + 1);
        rendition.themes.fontSize(fontSizeRef.current + 'px');
      } else if (action === 'font-') {
        fontSizeRef.current = Math.max(14, fontSizeRef.current - 1);
        rendition.themes.fontSize(fontSizeRef.current + 'px');
      } else if (action === 'theme-night' || action === 'theme-day') {
        nightModeRef.current = action === 'theme-night';
        rendition.themes.default({
          body: {
            color: nightModeRef.current ? '#EEEAE2' : '#27352F',
            background: nightModeRef.current ? '#171B19' : '#FFFFFF',
            'font-size': fontSizeRef.current + 'px',
            padding: '0 22px',
            'line-height': '1.7',
          },
        });
      }
    },
  }), []);

  useEffect(() => {
    let active = true;
    let book: Book | null = null;
    let rendition: Rendition | null = null;

    void import('epubjs').then(async module => {
      if (!active || !containerRef.current) return;
      const initialSettings = initialSettingsRef.current;
      fontSizeRef.current = initialSettings.fontSize;
      nightModeRef.current = initialSettings.nightMode;
      book = module.default(uri);
      bookRef.current = book;
      rendition = book.renderTo(containerRef.current, {
        width: '100%',
        height: '100%',
        flow: 'paginated',
        spread: 'none',
      });
      renditionRef.current = rendition;
      rendition.themes.default({
        body: {
          color: initialSettings.nightMode ? '#EEEAE2' : '#27352F',
          background: initialSettings.nightMode ? '#171B19' : '#FFFFFF',
          'font-size': initialSettings.fontSize + 'px',
          padding: '0 22px',
          'line-height': '1.7',
        },
      });
      rendition.on('relocated', (location: { start: { cfi: string; percentage: number } }) => {
        const total = book?.locations.length() || 1;
        const percent = Math.max(0, Math.min(100, Math.round((location.start.percentage || 0) * 100)));
        const page = Math.max(1, Math.ceil((location.start.percentage || 0) * total));
        const position: EpubPosition = { cfi: location.start.cfi, page, total, percent };
        onPositionRef.current(position);
      });
      try {
        await book.ready;
        await book.locations.generate(1000);
        if (active) await rendition.display(initialCfi || undefined);
      } catch (error) {
        if (active) onErrorRef.current(error instanceof Error ? error.message : 'O EPUB nao pode ser renderizado.');
      }
    }).catch(error => {
      if (active) onErrorRef.current(error instanceof Error ? error.message : 'Nao foi possivel iniciar o leitor EPUB.');
    });

    return () => {
      active = false;
      renditionRef.current = null;
      bookRef.current = null;
      book?.destroy();
    };
  }, [uri, initialCfi]);

  return <div
    ref={containerRef}
    role="document"
    aria-label="Conteudo do livro"
    style={{ width: '100%', height: '100%', overflow: 'hidden', backgroundColor: nightMode ? '#171B19' : '#FFFFFF' }}
  />;
});
