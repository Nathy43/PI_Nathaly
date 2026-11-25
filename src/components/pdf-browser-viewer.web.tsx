import { useEffect, useRef, useState } from 'react';
import { getDocument, GlobalWorkerOptions, version, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ActivityIndicator, Text, View } from 'react-native';
import styles from './pdf-browser-viewer.web.module.css';

type Props = { uri: string; page: number; scale: number; panMode: boolean; onLoadComplete: (pages: number) => void };

GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}/legacy/build/pdf.worker.min.mjs`;

export default function PdfBrowserViewer({ uri, page, scale, panMode, onLoadComplete }: Props) {
  const [loaded, setLoaded] = useState<{ uri: string; document: PDFDocumentProxy } | null>(null);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [width, setWidth] = useState(320);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const dragOrigin = useRef<{ pointerId: number; x: number; y: number; left: number; top: number } | null>(null);

  useEffect(() => {
    const element = scrollerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    const loadingTask = getDocument({ url: uri });
    loadingTask.promise
      .then(pdf => {
        if (!active) return;
        setLoaded({ uri, document: pdf });
        onLoadComplete(pdf.numPages);
      })
      .catch(() => { if (active) setFailedUri(uri); });
    return () => {
      active = false;
      void loadingTask.destroy();
    };
  }, [onLoadComplete, uri]);

  useEffect(() => {
    const pdf = loaded?.uri === uri ? loaded.document : null;
    const canvas = canvasRef.current;
    if (!pdf || !canvas) return;
    let active = true;
    let renderTask: RenderTask | null = null;
    pdf.getPage(Math.max(1, Math.min(page, pdf.numPages))).then(pdfPage => {
      if (!active) return;
      const base = pdfPage.getViewport({ scale: 1 });
      const displayScale = Math.max(0.25, (width - 24) / base.width) * scale;
      const viewport = pdfPage.getViewport({ scale: displayScale });
      const pixelRatio = window.devicePixelRatio || 1;
      canvas.width = Math.ceil(viewport.width * pixelRatio);
      canvas.height = Math.ceil(viewport.height * pixelRatio);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas indisponível');
      renderTask = pdfPage.render({ canvas, canvasContext: context, viewport, ...(pixelRatio === 1 ? {} : { transform: [pixelRatio, 0, 0, pixelRatio, 0, 0] }) });
      return renderTask.promise;
    }).catch(() => undefined);
    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [loaded, page, scale, uri, width]);

  if (failedUri === uri) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}><Text>Não foi possível carregar o PDF. Confira sua conexão e tente novamente.</Text></View>;
  if (loaded?.uri !== uri) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /><Text style={{ marginTop: 12 }}>Carregando livro...</Text></View>;

  return <div
    ref={scrollerRef}
    className={panMode ? `${styles.scroller} ${styles.panEnabled}` : styles.scroller}
    onPointerDown={event => {
      if (!panMode || event.button !== 0) return;
      const element = event.currentTarget;
      dragOrigin.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop };
      element.setPointerCapture(event.pointerId);
      event.preventDefault();
    }}
    onPointerMove={event => {
      const origin = dragOrigin.current;
      if (!panMode || !origin || origin.pointerId !== event.pointerId) return;
      event.currentTarget.scrollLeft = origin.left - (event.clientX - origin.x);
      event.currentTarget.scrollTop = origin.top - (event.clientY - origin.y);
    }}
    onPointerUp={event => {
      if (dragOrigin.current?.pointerId === event.pointerId) dragOrigin.current = null;
    }}
    onPointerCancel={() => { dragOrigin.current = null; }}
  >
    <canvas ref={canvasRef} className={styles.page} />
  </div>;
}
