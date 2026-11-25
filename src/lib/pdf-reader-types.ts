import type { ForwardRefExoticComponent, RefAttributes } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

export type PdfReaderRef = { setPage(pageNumber: number): void };
export type PdfReaderProps = {
  source: { uri: string };
  page: number;
  scale: number;
  minScale: number;
  maxScale: number;
  style: StyleProp<ViewStyle>;
  onLoadComplete: (numberOfPages: number) => void;
  onPageChanged: (page: number, numberOfPages: number) => void;
  onError: () => void;
};
export type PdfReaderComponent = ForwardRefExoticComponent<PdfReaderProps & RefAttributes<PdfReaderRef>>;
