import { Text } from 'react-native';

type Props = { uri: string; page: number; scale: number; panMode: boolean; onLoadComplete: (pages: number) => void };

export default function PdfBrowserViewer(_props: Props) {
  return <Text>Leitor de PDF indisponível nesta plataforma.</Text>;
}
