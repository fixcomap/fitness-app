import { useMemo, useState } from 'react';
import { type LayoutChangeEvent, type StyleProp, StyleSheet, Text, type TextStyle, View, type ViewStyle } from 'react-native';
import Svg from 'react-native-svg';

import { generarTextura } from '../../lib/estilo/textura';
import { ESTILO_TEXTURA, fuentes, ROJO_TITULO } from '../../theme/estilo';
import { colores } from '../../theme/tema';
import { MarcasTextura } from './MarcasTextura';

interface TextoConTexturaProps {
  children: string;
  tamano?: number;
  fuente?: keyof typeof fuentes;
  textura?: boolean; // false: rojo liso (lo que se lee mientras entrenás)
  colorFondo?: string; // el color de lo que hay detrás: las marcas se pintan de ese color
  numberOfLines?: number;
  header?: boolean;
  estiloLimpio?: StyleProp<TextStyle>; // cómo se ve con ESTILO_TEXTURA apagado
  style?: StyleProp<ViewStyle>;
}

// Título condensado, en itálica y en rojo, con textura de cuero gastado y rasgado.
export function TextoConTextura({
  children,
  tamano = 44,
  fuente = 'titulo',
  textura = true,
  colorFondo = colores.fondo,
  numberOfLines = 1,
  header = true,
  estiloLimpio,
  style,
}: TextoConTexturaProps) {
  const [caja, setCaja] = useState<{ ancho: number; alto: number } | null>(null);
  const altoLinea = Math.round(tamano * 1.08);
  const conTextura = ESTILO_TEXTURA && textura;

  const marcas = useMemo(() => {
    if (!conTextura || !caja) return [];
    return generarTextura({ semilla: children, ancho: caja.ancho, alto: caja.alto, densidad: tamano / 44 });
  }, [conTextura, caja, children, tamano]);

  const accesible = header ? { accessibilityRole: 'header' as const } : {};

  if (!ESTILO_TEXTURA) {
    return (
      <Text style={estiloLimpio} numberOfLines={numberOfLines} {...accesible}>
        {children}
      </Text>
    );
  }

  const alMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!caja || Math.abs(caja.ancho - width) > 0.5 || Math.abs(caja.alto - height) > 0.5) setCaja({ ancho: width, alto: height });
  };

  return (
    <View style={[styles.contenedor, style]}>
      <Text
        onLayout={conTextura ? alMedir : undefined}
        numberOfLines={numberOfLines}
        adjustsFontSizeToFit={numberOfLines === 1}
        minimumFontScale={0.6}
        accessibilityLabel={children}
        {...accesible}
        style={[
          styles.texto,
          { fontFamily: fuentes[fuente], fontSize: tamano, lineHeight: altoLinea, paddingRight: tamano * 0.1 },
        ]}
      >
        {children.toUpperCase()}
      </Text>
      {conTextura && caja && (
        <Svg width={caja.ancho} height={caja.alto} style={StyleSheet.absoluteFill} pointerEvents="none">
          <MarcasTextura marcas={marcas} color={colorFondo} />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { alignSelf: 'flex-start', flexShrink: 1 },
  texto: { color: ROJO_TITULO, includeFontPadding: false, letterSpacing: 0.3 },
});
