import { Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, padding } from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';
import type { ReadingWidgetProps } from './types';

const ReadingWidgetView = (props: ReadingWidgetProps) => {
  'widget';
  if (props.variant === 'journey') return <VStack modifiers={[containerBackground(props.background, 'widget'), padding({ all: 14 })]}><Text modifiers={[foregroundStyle({ type: 'color', color: props.accent }), font({ weight: 'bold', size: 12 })]}>JORNADA DE LEITURA</Text><Text modifiers={[foregroundStyle({ type: 'color', color: '#233B51' }), font({ weight: 'bold', size: 17 })]}>{props.title}</Text><Text modifiers={[foregroundStyle({ type: 'color', color: '#41677F' })]}>{props.symbol}</Text><Text modifiers={[foregroundStyle({ type: 'color', color: props.accent })]}>{props.progress}% complete - {props.subtitle}</Text></VStack>;
  if (props.variant === 'current') return <VStack modifiers={[containerBackground(props.background, 'widget'), padding({ all: 14 })]}><Text modifiers={[font({ size: 25 })]}>{props.symbol}</Text><Text modifiers={[foregroundStyle({ type: 'color', color: props.accent }), font({ weight: 'bold', size: 12 })]}>LIVRO DA VEZ</Text><Text modifiers={[foregroundStyle({ type: 'color', color: '#63392F' }), font({ weight: 'bold', size: 17 })]}>{props.title}</Text><Text modifiers={[foregroundStyle({ type: 'color', color: '#8B5141' })]}>{props.subtitle}</Text></VStack>;
  return <VStack modifiers={[containerBackground(props.background, 'widget'), padding({ all: 14 })]}><Text modifiers={[foregroundStyle({ type: 'color', color: props.accent }), font({ weight: 'bold', size: 12 })]}>MISSAO DO DIA</Text><Text modifiers={[font({ size: 22 })]}>{props.symbol}</Text><Text modifiers={[foregroundStyle({ type: 'color', color: '#664713' }), font({ weight: 'bold', size: 17 })]}>15 min de leitura</Text><Text modifiers={[foregroundStyle({ type: 'color', color: '#88682A' })]}>Sua proxima conquista espera!</Text></VStack>;
};

export default createWidget('ReadingWidget', ReadingWidgetView, { title: 'O pequeno pr\u00edncipe', subtitle: '35% da jornada', progress: 35, variant: 'journey', background: '#DDF4FF', accent: '#2578B8', symbol: '\u{1F4DA}  >  \u2728  >  \u{1F3C1}' });
