import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { colores, radios } from '../../theme/tema';

export const TEXTO_DICTAR = 'Tocá para dictar';
export const TEXTO_ESCUCHANDO = 'Escuchando… tocá para terminar';

// El botón del micrófono de "Decilo con IA". Mientras escucha se pinta del color de acento, lo dice en el botón
// y un círculo late detrás del micrófono (quieto si el celu tiene "reducir movimiento").
export function BotonDictar({ escuchando, onPress }: { escuchando: boolean; onPress: () => void }) {
  const [latido] = useState(() => new Animated.Value(0));
  const [sinMovimiento, setSinMovimiento] = useState(false);

  useEffect(() => {
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reducir) => vivo && setSinMovimiento(reducir))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    if (!escuchando || sinMovimiento) {
      latido.setValue(0);
      return;
    }
    const animacion = Animated.loop(
      Animated.sequence([
        Animated.timing(latido, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(latido, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    animacion.start();
    return () => animacion.stop();
  }, [escuchando, sinMovimiento, latido]);

  const escala = latido.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] });
  const opacidad = latido.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] });

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.boton, escuchando && styles.escuchando, pressed && styles.presionado]}
      accessibilityRole="button"
      accessibilityLabel={escuchando ? TEXTO_ESCUCHANDO : 'Dictar lo que comiste'}
      accessibilityState={{ busy: escuchando }}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.icono}>
        {escuchando && <Animated.View style={[styles.halo, { opacity: opacidad, transform: [{ scale: escala }] }]} />}
        <Ionicons name={escuchando ? 'stop' : 'mic'} size={26} color={colores.texto} />
      </View>
      <Text style={styles.texto}>{escuchando ? TEXTO_ESCUCHANDO : TEXTO_DICTAR}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boton: {
    minHeight: 72,
    borderRadius: radios.pill,
    backgroundColor: colores.tarjeta,
    borderWidth: 2,
    borderColor: colores.acento,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingHorizontal: 20,
  },
  escuchando: { backgroundColor: colores.acento },
  presionado: { opacity: 0.7 },
  icono: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  halo: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colores.texto,
  },
  texto: { color: colores.texto, fontSize: 17, fontWeight: '800', flexShrink: 1 },
});
