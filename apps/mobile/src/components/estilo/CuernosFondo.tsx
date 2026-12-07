import { Image, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { ESTILO_TEXTURA } from '../../theme/estilo';

// Los cuernos (dibujo en negro sobre transparente); acá se tiñen de blanco y casi invisibles.
const CUERNOS = require('../../../assets/cuernos.png');
export const proporcionCuernos = 696 / 1012; // alto / ancho de la imagen

interface CuernosFondoProps {
  ancho: number;
  style?: StyleProp<ViewStyle>;
}

// Los cuernos gris muy tenue que van detrás del título de cada pestaña.
export function CuernosFondo({ ancho, style }: CuernosFondoProps) {
  if (!ESTILO_TEXTURA) return null;
  return (
    <View style={[styles.capa, style]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image source={CUERNOS} style={[styles.imagen, { width: ancho, height: ancho * proporcionCuernos }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  capa: { position: 'absolute' },
  imagen: { tintColor: '#FFFFFF', opacity: 0.07 },
});
