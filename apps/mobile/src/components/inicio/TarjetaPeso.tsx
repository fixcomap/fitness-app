import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { textoCambio, textoKg } from '../../lib/peso';
import { colores } from '../../theme/tema';

interface TarjetaPesoProps {
  tendencia: number | null; // null: todavía no hay pesos
  cambioSemana: number | null;
  onPress: () => void;
}

// El peso en Inicio: la tendencia y el cambio de la semana, sin juicio. Sin pesos, sólo "Anotar peso" (no se
// pide ni se insiste). Se puede ocultar desde Perfil.
export function TarjetaPeso({ tendencia, cambioSemana, onPress }: TarjetaPesoProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tarjeta, pressed && styles.presionada]}
      accessibilityRole="button"
      accessibilityLabel={
        tendencia === null
          ? 'Peso: anotar peso'
          : `Peso: tendencia ${textoKg(tendencia)} kilos${cambioSemana === null ? '' : `, ${textoCambio(cambioSemana)} en la semana`}`
      }
    >
      <View style={styles.flex}>
        <Text style={styles.etiqueta}>Peso</Text>
        {tendencia === null ? (
          <Text style={styles.anotar}>Anotar peso</Text>
        ) : (
          <Text style={styles.valor}>
            {textoKg(tendencia)}
            <Text style={styles.unidad}> kg</Text>
          </Text>
        )}
      </View>
      {tendencia !== null && cambioSemana !== null && (
        <View style={styles.cambio}>
          <Text style={styles.valorCambio}>{textoCambio(cambioSemana)}</Text>
          <Text style={styles.etiqueta}>en la semana</Text>
        </View>
      )}
      <Ionicons name="chevron-forward" size={16} color={colores.textoSecundario} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colores.tarjeta,
    borderRadius: 26, // como las demás tarjetas de Inicio
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  presionada: { backgroundColor: colores.tarjetaElevada },
  flex: { flex: 1, gap: 4 },
  etiqueta: { color: colores.textoSecundario, fontSize: 12 },
  valor: { color: colores.texto, fontSize: 22, fontWeight: '800' },
  unidad: { color: colores.textoSecundario, fontSize: 14, fontWeight: '700' },
  anotar: { color: colores.textoSecundario, fontSize: 16, fontWeight: '700' },
  cambio: { alignItems: 'flex-end', gap: 2 },
  valorCambio: { color: colores.texto, fontSize: 15, fontWeight: '800' },
});
