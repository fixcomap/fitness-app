import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useCallback, useRef, useState } from 'react';
import { Animated, type HostInstance, type StyleProp, StyleSheet, type TextStyle, useWindowDimensions, View } from 'react-native';

import { ESTILO_TEXTURA } from '../../theme/estilo';
import { CuernosFondo } from './CuernosFondo';
import { TextoConTextura } from './TextoConTextura';

interface TituloPantallaProps {
  children: string;
  estiloLimpio: StyleProp<TextStyle>; // el título de antes, para ESTILO_TEXTURA apagado
  tamano?: number;
  // Cuánto suben los cuernos por encima del título. Si suben más que el lugar que hay arriba,
  // la punta se corta contra el borde de la pantalla.
  subirCuernos?: number;
}

// Al entrar a la pestaña el título se "estampa": arranca un poco más grande y se asienta.
const ESTAMPADO_MS = 160;
const ESCALA_INICIAL = 1.06;

// El título grande de cada pestaña, con los cuernos tenues detrás. Los cuernos van
// centrados en la pantalla (no en el título), así quedan en el mismo lugar en todas.
export function TituloPantalla({ children, estiloLimpio, tamano = 52, subirCuernos = 5 }: TituloPantallaProps) {
  const { width: anchoPantalla } = useWindowDimensions();
  const ancla = useRef<HostInstance>(null);
  const [x, setX] = useState<number | null>(null);
  const [escala] = useState(() => new Animated.Value(1));

  useFocusEffect(
    useCallback(() => {
      if (!ESTILO_TEXTURA) return;
      escala.setValue(ESCALA_INICIAL);
      Animated.timing(escala, { toValue: 1, duration: ESTAMPADO_MS, useNativeDriver: true }).start();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }, [escala]),
  );

  if (!ESTILO_TEXTURA) {
    return (
      <TextoConTextura tamano={tamano} estiloLimpio={estiloLimpio}>
        {children}
      </TextoConTextura>
    );
  }

  const anchoCuernos = Math.round(anchoPantalla * 0.64);
  return (
    <View ref={ancla} style={styles.ancla} onLayout={() => ancla.current?.measureInWindow((px) => setX(px))}>
      {x !== null && (
        <CuernosFondo ancho={anchoCuernos} style={{ top: -subirCuernos, left: (anchoPantalla - anchoCuernos) / 2 - x }} />
      )}
      <Animated.View style={[styles.ancla, { transform: [{ scale: escala }] }]}>
        <TextoConTextura tamano={tamano} estiloLimpio={estiloLimpio}>
          {children}
        </TextoConTextura>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  ancla: { flexShrink: 1 },
});
