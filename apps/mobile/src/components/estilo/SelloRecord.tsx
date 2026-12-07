import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';
import { Animated, type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { generarTextura } from '../../lib/estilo/textura';
import { ESTILO_TEXTURA, ROJO_TITULO } from '../../theme/estilo';
import { colores } from '../../theme/tema';
import { MarcasTextura } from './MarcasTextura';
import { TextoConTextura } from './TextoConTextura';

const BORDE = 3;

// Sello rojo gastado de "Nuevo récord" para el resumen de la sesión: cae un poco torcido,
// con un golpe y una vibración. Con ESTILO_TEXTURA apagado no aparece (queda la lista de siempre).
export function SelloRecord({ cantidad }: { cantidad: number }) {
  const [caja, setCaja] = useState<{ ancho: number; alto: number } | null>(null);
  const [golpe] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!ESTILO_TEXTURA) return;
    Animated.spring(golpe, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true, delay: 350 }).start();
    const vibrar = setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), 450);
    return () => clearTimeout(vibrar);
  }, [golpe]);

  const marcas = useMemo(
    () => (caja ? generarTextura({ semilla: 'sello-record', ancho: caja.ancho, alto: caja.alto, densidad: 1.2 }) : []),
    [caja],
  );

  if (!ESTILO_TEXTURA) return null;

  const alMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!caja || Math.abs(caja.ancho - width) > 0.5 || Math.abs(caja.alto - height) > 0.5) setCaja({ ancho: width, alto: height });
  };
  const texto = cantidad > 1 ? `${cantidad} récords nuevos` : 'Nuevo récord';

  return (
    <Animated.View
      style={[
        styles.sello,
        {
          opacity: golpe.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
          transform: [{ rotate: '-6deg' }, { scale: golpe.interpolate({ inputRange: [0, 1], outputRange: [1.8, 1] }) }],
        },
      ]}
      accessibilityLabel={texto}
    >
      <View onLayout={alMedir} style={styles.adentro}>
        <TextoConTextura tamano={34} textura={false} header={false}>
          {texto}
        </TextoConTextura>
        {caja && (
          <Svg width={caja.ancho} height={caja.alto} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Rect
              x={BORDE / 2}
              y={BORDE / 2}
              width={caja.ancho - BORDE}
              height={caja.alto - BORDE}
              rx={8}
              stroke={ROJO_TITULO}
              strokeWidth={BORDE}
              fill="none"
            />
            <MarcasTextura marcas={marcas} color={colores.fondo} />
          </Svg>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sello: { alignSelf: 'center', marginTop: 8 },
  adentro: { paddingHorizontal: 18, paddingVertical: 8 },
});
