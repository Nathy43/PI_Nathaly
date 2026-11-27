export type EpubPosition = {
  cfi: string | null;
  page: number;
  total: number;
  percent: number;
};

export type EpubReaderHandle = {
  command(action: string): void;
};

export type EpubReaderProps = {
  uri: string;
  initialCfi: string | null;
  fontSize: number;
  nightMode: boolean;
  onPosition: (position: EpubPosition) => void;
  onError: (message?: string) => void;
};
