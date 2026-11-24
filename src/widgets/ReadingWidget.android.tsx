import { Column, Text } from '@expo/ui/jetpack-compose';
import { background, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';
import type { ReadingWidgetProps } from './types';

const ReadingWidgetView = (props: ReadingWidgetProps) => {
  'widget';
  if (props.variant === 'journey') return <Column modifiers={[background(props.background), paddingAll(14)]}><Text color={props.accent} style={{ fontSize: 12, fontWeight: 'bold' }}>JORNADA DE LEITURA</Text><Text color="#233B51" style={{ fontSize: 17, fontWeight: 'bold' }}>{props.title}</Text><Text color="#41677F">{props.symbol}</Text><Text color={props.accent} style={{ fontSize: 13, fontWeight: 'bold' }}>{props.progress}% complete - {props.subtitle}</Text></Column>;
  if (props.variant === 'current') return <Column modifiers={[background(props.background), paddingAll(14)]}><Text style={{ fontSize: 26 }}>{props.symbol}</Text><Text color={props.accent} style={{ fontSize: 12, fontWeight: 'bold' }}>LIVRO DA VEZ</Text><Text color="#63392F" style={{ fontSize: 17, fontWeight: 'bold' }}>{props.title}</Text><Text color="#8B5141">{props.subtitle}</Text></Column>;
  return <Column modifiers={[background(props.background), paddingAll(14)]}><Text color={props.accent} style={{ fontSize: 12, fontWeight: 'bold' }}>MISSAO DO DIA</Text><Text style={{ fontSize: 22 }}>{props.symbol}</Text><Text color="#664713" style={{ fontSize: 17, fontWeight: 'bold' }}>15 min de leitura</Text><Text color="#88682A">Sua proxima conquista espera!</Text></Column>;
};

export default createWidget('ReadingWidget', ReadingWidgetView, { title: 'O pequeno pr\u00edncipe', subtitle: '35% da jornada', progress: 35, variant: 'journey', background: '#DDF4FF', accent: '#2578B8', symbol: '\u{1F4DA}  >  \u2728  >  \u{1F3C1}' });
