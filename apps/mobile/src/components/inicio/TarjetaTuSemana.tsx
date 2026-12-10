import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { textoRangoSemana, type ResumenSemana } from '../../lib/analisis/semana';
import { formatearNumero } from '../../lib/formato';
import { colores } from '../../theme/tema';

// Los lunes en Inicio: la semana que terminó en una línea y el acceso a "Tu semana". Se cierra con la X y no
// vuelve hasta el lunes siguiente.
export function TarjetaTuSemana({
  resumen,
  onAbrir,
  onCerrar,
}: {
  resumen: ResumenSemana;
  onAbrir: () => void;
  onCerrar: () => void;
}) {
  const partes = [
    resumen.entrenos > 0 ? `${resumen.entrenos} ${resumen.entrenos === 1 ? 'entreno' : 'entrenos'}` : null,
    resumen.pasosPromedio > 0 ? `${formatearNumero(resumen.pasosPromedio)} pasos por día` : null,
    resumen.diasConComidas > 0 ? `${resumen.diasConComidas} días con comidas` : null,
  ].filter((p): p is string => p !== null);
  return (
    <View style={styles.tarjeta}>
      <Pressable
        onPress={onAbrir}
        style={({ pressed }) => [styles.cuerpo, pressed && styles.presionada]}
        accessibilityRole="button"
        accessibilityLabel={`Tu semana, ${textoRangoSemana(resumen.desde, resumen.hasta)}: ${partes.join(', ')}`}
        accessibilityHint="Abre el resumen de la semana"
      >
        <View style={styles.titulo}>
          <Ionicons name="calendar-outline" size={14} color={colores.textoSecundario} />
          <Text style={styles.etiqueta}>Tu semana · {textoRangoSemana(resumen.desde, resumen.hasta).toLowerCase()}</Text>
        </View>
        <Text style={styles.texto}>{partes.join(' · ') || 'Mirá cómo fue'}</Text>
        <Text style={styles.ver}>Ver el resumen</Text>
      </Pressable>
      <Pressable onPress={onCerrar} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cerrar el resumen de la semana">
        <Ionicons name="close" size={18} color={colores.textoSecundario} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: colores.tarjeta,
    borderRadius: 26, // como las demás tarjetas de Inicio
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  cuerpo: { flex: 1, gap: 4 },
  presionada: { opacity: 0.75 },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  etiqueta: { color: colores.textoSecundario, fontSize: 12 },
  texto: { color: colores.texto, fontSize: 16, fontWeight: '700' },
  ver: { color: colores.acento, fontSize: 14, fontWeight: '700', marginTop: 2 },
});
