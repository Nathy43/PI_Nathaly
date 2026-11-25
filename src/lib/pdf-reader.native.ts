import type { PdfReaderComponent } from './pdf-reader-types';

export async function loadPdfReader(): Promise<PdfReaderComponent | null> {
  const module = await import('react-native-pdf');
  return module.default as unknown as PdfReaderComponent;
}
