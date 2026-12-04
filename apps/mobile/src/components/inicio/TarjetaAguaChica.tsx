import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAgua } from '../../estado/Agua';
import { progresoAgua, textoLitros, textoMl, totalDelDia, VASO_ML } from '../../lib/agua';
import { claveDia } from '../../lib/pasosManuales';
import { colores } from '../../theme/tema';
import { BarraProgreso } from '../progreso/Barras';

// El agua en Inicio: lo de hoy contra el objetivo y un botón para sumar un vaso. Tocar la tarjeta lleva a
// Comida, donde se suma otra cantidad o se corrige. Se puede apagar desde Perfil.
export function TarjetaAguaChica({ onAbrir }: { onAbrir: () => void }) {
  const { tomas, objetivo, sumar } = useAgua();
  const total = totalDelDia(tomas, claveDia(new Date()));

  return (
    <View style={styles.tarjeta}>
      <Pressable
        onPress={onAbrir}
        style={({ pressed }) => [styles.cuerpo, pressed && styles.presionada]}
        accessibilityRole="button"
        accessibilityLabel={`Agua: ${textoMl(total)} de ${textoLitros(objetivo)} hoy`}
        accessibilityHint="Abre Comida"
      >
        <View style={styles.titulo}>
          <Ionicons name="water" size={14} color={colores.agua} />
          <Text style={styles.etiqueta}>Agua</Text>
        </View>
        <Text style={styles.valor}>
          {textoMl(total)}
          <Text style={styles.meta}> / {textoLitros(objetivo)}</Text>
        </Text>
        <BarraProgreso porcentaje={progresoAgua(total, objetivo) * 100} color={colores.agua} />
      </Pressable>
      <Pressable
        onPress={() => sumar(VASO_ML)}
        hitSlop={6}
        style={({ pressed }) => [styles.boton, pressed && styles.presionada]}
        accessibilityRole="button"
        accessibilityLabel={`Sumar un vaso de ${VASO_ML} ml`}
      >
        <Ionicons name="add" size={18} color={colores.texto} />
        <Text style={styles.textoBoton}>Vaso</Text>
      </Pressable>
    </View>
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
    paddingVertical: 14,
  },
  cuerpo: { flex: 1, gap: 6 },
  presionada: { opacity: 0.75 },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  etiqueta: { color: colores.textoSecundario, fontSize: 12 },
  valor: { color: colores.texto, fontSize: 20, fontWeight: '800' },
  meta: { color: colores.textoSecundario, fontSize: 13, fontWeight: '700' },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colores.tarjetaElevada,
  },
  textoBoton: { color: colores.texto, fontSize: 14, fontWeight: '700' },
});
