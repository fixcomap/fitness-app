import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colores, espacios, radios } from '../../theme/tema';

// Una observación de "Tu semana" (un estancamiento, una idea para la proteína, la fuerza…): un título, el texto
// y, si hay, opciones en lista. Gris y neutra: son ideas, no alertas.
export function TarjetaIdea({
  icono,
  titulo,
  texto,
  opciones,
}: {
  icono: ComponentProps<typeof Ionicons>['name'];
  titulo: string;
  texto: string;
  opciones?: readonly string[];
}) {
  return (
    <View style={styles.tarjeta} accessible>
      <View style={styles.encabezado}>
        <Ionicons name={icono} size={16} color={colores.texto} />
        <Text style={styles.titulo}>{titulo}</Text>
      </View>
      <Text style={styles.texto}>{texto}</Text>
      {opciones?.map((o) => (
        <View key={o} style={styles.opcion}>
          <Text style={styles.punto}>•</Text>
          <Text style={[styles.texto, styles.flex]}>{o}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: espacios.m + 4, gap: espacios.s },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  titulo: { color: colores.texto, fontSize: 16, fontWeight: '800' },
  texto: { color: colores.textoSecundario, fontSize: 14, lineHeight: 20 },
  opcion: { flexDirection: 'row', gap: 8, paddingLeft: 2 },
  punto: { color: colores.textoSecundario, fontSize: 14, lineHeight: 20 },
  flex: { flex: 1 },
});
