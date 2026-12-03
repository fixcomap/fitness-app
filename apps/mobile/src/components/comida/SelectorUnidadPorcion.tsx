import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { UnidadPorcion } from '../../lib/comida/propios';
import { colores } from '../../theme/tema';

const UNIDADES: readonly UnidadPorcion[] = ['g', 'ml'];

// "Porción [200] [g | ml]": en qué viene la porción de la etiqueta. En ml, el alimento queda líquido.
export function SelectorUnidadPorcion({
  valor,
  onCambiar,
}: {
  valor: UnidadPorcion;
  onCambiar: (unidad: UnidadPorcion) => void;
}) {
  return (
    <View style={styles.selector} accessibilityRole="radiogroup" accessibilityLabel="Unidad de la porción">
      {UNIDADES.map((unidad) => {
        const activa = valor === unidad;
        return (
          <Pressable
            key={unidad}
            onPress={() => onCambiar(unidad)}
            hitSlop={4}
            style={[styles.opcion, activa && styles.opcionActiva]}
            accessibilityRole="radio"
            accessibilityState={{ selected: activa }}
            accessibilityLabel={unidad === 'g' ? 'Gramos' : 'Mililitros'}
          >
            <Text style={[styles.texto, activa && styles.textoActivo]}>{unidad}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  selector: { flexDirection: 'row', backgroundColor: colores.fondo, borderRadius: 8, padding: 2, marginLeft: 6 },
  opcion: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6 },
  opcionActiva: { backgroundColor: colores.texto },
  texto: { color: colores.textoSecundario, fontSize: 14, fontWeight: '700' },
  textoActivo: { color: colores.textoSobreAcento },
});
