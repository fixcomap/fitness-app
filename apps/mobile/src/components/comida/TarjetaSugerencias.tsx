import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NOMBRE_COMIDA, type Comida } from '../../lib/comida/diario';
import { textoCantidad } from '../../lib/comida/porciones';
import { NOMBRE_MACRO, type MacroSugerido, type Sugerencia } from '../../lib/comida/sugerencias';
import { formatearNumero } from '../../lib/formato';
import { colores, radios } from '../../theme/tema';

const CORTO: Record<MacroSugerido, string> = { proteinas: 'prot', carbos: 'carbos' };

// Ideas para el macro que falta, que entran en las kcal que quedan. Tocar una abre la porción para agregarla
// a la próxima comida. Sin retar: son ideas, no tareas.
export function TarjetaSugerencias({
  macro,
  falta,
  sugerencias,
  comida,
  onElegir,
}: {
  macro: MacroSugerido;
  falta: number; // g
  sugerencias: readonly Sugerencia[];
  comida: Comida; // a dónde se agrega
  onElegir: (s: Sugerencia) => void;
}) {
  return (
    <View style={styles.tarjeta}>
      <View style={styles.encabezado}>
        <Ionicons name="bulb-outline" size={16} color={colores.texto} />
        <Text style={styles.titulo}>Para sumar {NOMBRE_MACRO[macro]}</Text>
      </View>
      <Text style={styles.ayuda}>
        Faltan unos {formatearNumero(falta)} g. Ideas que entran en lo que queda, para {NOMBRE_COMIDA[comida].toLowerCase()}:
      </Text>
      {sugerencias.map((s, i) => (
        <Pressable
          key={s.alimento.id}
          onPress={() => onElegir(s)}
          style={({ pressed }) => [styles.fila, i > 0 && styles.separador, pressed && styles.presionada]}
          accessibilityRole="button"
          accessibilityLabel={`${s.alimento.nombre}, ${textoCantidad(s.alimento, s.cantidad)}, ${s.gramosMacro} gramos de ${NOMBRE_MACRO[macro]}, ${s.kcal} kcal`}
          accessibilityHint={`Agregar a ${NOMBRE_COMIDA[comida].toLowerCase()}`}
        >
          <View style={styles.flex}>
            <Text style={styles.nombre} numberOfLines={1}>
              {s.alimento.nombre}
            </Text>
            <Text style={styles.detalle}>
              {textoCantidad(s.alimento, s.cantidad)} · {s.gramosMacro} g {CORTO[macro]} · {formatearNumero(s.kcal)} kcal
            </Text>
          </View>
          <Ionicons name="add-circle-outline" size={22} color={colores.textoSecundario} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: 20, gap: 8 },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  titulo: { color: colores.texto, fontSize: 17, fontWeight: '800' },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  separador: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colores.borde },
  presionada: { opacity: 0.7 },
  flex: { flex: 1, gap: 2 },
  nombre: { color: colores.texto, fontSize: 15, fontWeight: '700' },
  detalle: { color: colores.textoSecundario, fontSize: 13 },
});
