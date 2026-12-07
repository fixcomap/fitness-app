import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import type { MetaAdaptativa as Estado } from '../../hooks/useMetaAdaptativa';
import { textoPropuesta } from '../../lib/analisis/metaAdaptativa';
import { colores, espacios, radios } from '../../theme/tema';

// La meta de kcal que se ajusta sola: el interruptor (apagado por defecto) y, prendida, lo que dice la cuenta.
// `conInterruptor` false: sólo la propuesta (para mostrarla en "Tu semana").
export function MetaAdaptativa({
  estado,
  onCambiarActiva,
  conInterruptor = true,
}: {
  estado: Estado;
  onCambiarActiva?: (activa: boolean) => void;
  conInterruptor?: boolean;
}) {
  const { activa, resultado, pendiente, aceptar, dejarPasar } = estado;
  return (
    <View style={styles.contenedor}>
      {conInterruptor && (
        <View style={styles.fila}>
          <View style={styles.flex}>
            <Text style={styles.titulo}>Meta que se ajusta sola</Text>
            <Text style={styles.ayuda}>
              Con lo que comés y cómo se mueve tu peso, una vez por semana te propone una meta. Nunca la cambia sin que
              aceptes.
            </Text>
          </View>
          <Switch
            value={activa}
            onValueChange={onCambiarActiva}
            trackColor={{ false: colores.tarjetaElevada, true: colores.acento }}
            accessibilityLabel="Meta que se ajusta sola"
          />
        </View>
      )}

      {activa && resultado?.tipo === 'faltanDatos' && (
        <Text style={styles.ayuda}>
          Para estimarla todavía falta: {resultado.faltan.join(', ')}. Se calcula sola cuando estén.
        </Text>
      )}

      {activa && resultado?.tipo === 'faltanComidas' && <Text style={styles.ayuda}>{resultado.texto}</Text>}

      {activa && resultado?.tipo === 'propuesta' && (
        <View style={styles.propuesta}>
          <Text style={styles.texto}>{resultado.texto}</Text>
          {pendiente ? (
            <>
              <Text style={styles.valor}>{textoPropuesta(resultado.metaActual, resultado.metaNueva)}</Text>
              {resultado.metaNueva !== resultado.metaActual && (
                <View style={styles.botones}>
                  <Pressable
                    onPress={dejarPasar}
                    style={({ pressed }) => [styles.boton, styles.botonSecundario, pressed && styles.presionado]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.textoBotonSecundario}>Ahora no</Text>
                  </Pressable>
                  <Pressable
                    onPress={aceptar}
                    style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.textoBoton}>Aceptar</Text>
                  </Pressable>
                </View>
              )}
            </>
          ) : (
            <Text style={styles.ayuda}>La próxima revisión es el lunes.</Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { gap: espacios.s + 4 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacios.s },
  flex: { flex: 1 },
  titulo: { color: colores.texto, fontSize: 16, fontWeight: '700', marginBottom: 2 },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  propuesta: { gap: espacios.s, backgroundColor: colores.tarjetaElevada, borderRadius: radios.medio, padding: espacios.m },
  texto: { color: colores.texto, fontSize: 14, lineHeight: 20 },
  valor: { color: colores.texto, fontSize: 18, fontWeight: '800' },
  botones: { flexDirection: 'row', gap: espacios.s },
  boton: {
    flex: 1,
    height: 44,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonSecundario: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colores.borde },
  textoBoton: { color: colores.textoSobreAcento, fontSize: 15, fontWeight: '800' },
  textoBotonSecundario: { color: colores.texto, fontSize: 15, fontWeight: '700' },
  presionado: { opacity: 0.8 },
});
