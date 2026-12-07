import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Alimento, EstadoCoccion } from '../../lib/comida/alimentos';
import { coccionDe, gramosEnOtroEstado, otroEstado } from '../../lib/comida/coccion';
import { formatearNumero } from '../../lib/formato';
import { colores, radios } from '../../theme/tema';

// "CRUDO" / "COCIDO": en el buscador y en la hoja de porción.
export function EtiquetaCoccion({ estado }: { estado: EstadoCoccion }) {
  return (
    <View style={[styles.etiqueta, estado === 'crudo' && styles.etiquetaCrudo]}>
      <Text style={[styles.textoEtiqueta, estado === 'crudo' && styles.textoCrudo]}>{estado}</Text>
    </View>
  );
}

// En la hoja de porción, debajo del nombre: crudo o cocido, "¿Lo pesaste cocido? Cambiar" y los avisos.
// estimado: los valores salen de convertir con el factor de cocción (no hay otra versión en la base).
export function AvisoCoccion({
  alimento,
  gramos,
  estimado,
  onCambiar,
}: {
  alimento: Alimento;
  gramos: number;
  estimado: boolean;
  onCambiar?: () => void;
}) {
  const coccion = coccionDe(alimento);
  if (!coccion) return null;
  const { estado, categoria } = coccion;
  const equivalencia =
    estimado && estado && categoria.factor !== null
      ? `${formatearNumero(gramos)} g ${estado} ≈ ${formatearNumero(gramosEnOtroEstado(gramos, estado, categoria.factor))} g ${otroEstado(estado)}`
      : null;
  return (
    <View style={styles.caja}>
      {estado && (
        <View style={styles.fila}>
          <EtiquetaCoccion estado={estado} />
          {onCambiar && (
            <Pressable onPress={onCambiar} hitSlop={8} accessibilityRole="button" style={styles.cambiar}>
              <Text style={styles.texto}>
                ¿Lo pesaste {otroEstado(estado)}? <Text style={styles.link}>Cambiar</Text>
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {equivalencia && (
        <Text style={styles.nota}>Estimado con el factor de cocción: {equivalencia}.</Text>
      )}
      {coccion.etiquetaEnCrudo && (
        <Aviso icono="pricetag-outline" texto="La etiqueta es del producto en crudo: pesalo antes de cocinarlo." />
      )}
      {coccion.consejoCongelados && (
        <Aviso icono="snow-outline" texto="Si son congelados, pesalos descongelados y escurridos: el hielo pesa." />
      )}
    </View>
  );
}

function Aviso({ icono, texto }: { icono: keyof typeof Ionicons.glyphMap; texto: string }) {
  return (
    <View style={styles.aviso}>
      <Ionicons name={icono} size={15} color={colores.textoSecundario} />
      <Text style={[styles.nota, styles.flex]}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  caja: { gap: 8 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  etiqueta: {
    borderRadius: radios.pill,
    borderWidth: 1,
    borderColor: colores.borde,
    backgroundColor: colores.tarjetaElevada,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  etiquetaCrudo: { borderColor: colores.oroBorde, backgroundColor: colores.oroFondo },
  textoEtiqueta: { color: colores.textoSecundario, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  textoCrudo: { color: colores.oro },
  cambiar: { flexShrink: 1 },
  texto: { color: colores.textoSecundario, fontSize: 14 },
  link: { color: colores.acento, fontWeight: '700' },
  nota: { color: colores.textoSecundario, fontSize: 13, lineHeight: 18 },
  aviso: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
});
