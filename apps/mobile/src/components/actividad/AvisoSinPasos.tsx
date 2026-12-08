// "No recibimos pasos": Android con Health Connect activo pero sin un paso en los últimos días (ver
// avisoSinPasos). Es un aviso suave: se cierra con la cruz y no vuelve a aparecer.
import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useDatosDelDia } from '../../estado/DatosDelDia';
import { avisoSinPasos } from '../../lib/actividad/avisos';
import { colores } from '../../theme/tema';

export function AvisoSinPasos() {
  const { estadoFuente, sinPasosRecibidos, config, cambiar } = useDatosDelDia();
  const aviso = avisoSinPasos(Platform.OS, estadoFuente, sinPasosRecibidos, config.avisoSinPasosCerrado);
  if (!aviso) return null;

  return (
    <View style={styles.tarjeta}>
      <Ionicons name={aviso.icono} size={22} color={colores.textoSecundario} style={styles.icono} />
      <View style={styles.cuerpo}>
        <Text style={styles.titulo}>{aviso.titulo}</Text>
        <Text style={styles.texto}>{aviso.texto}</Text>
      </View>
      <Pressable
        onPress={() => cambiar({ avisoSinPasosCerrado: true })}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Cerrar el aviso"
      >
        <Ionicons name="close" size={20} color={colores.textoSecundario} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colores.tarjeta,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: colores.borde,
  },
  icono: { marginTop: 1 },
  cuerpo: { flex: 1, gap: 6 },
  titulo: { color: colores.texto, fontSize: 15, fontWeight: '800' },
  texto: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
});
