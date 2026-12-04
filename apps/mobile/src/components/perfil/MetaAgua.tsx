import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { META_AGUA, ML_POR_KG, textoLitros } from '../../lib/agua';
import { formatearNumero } from '../../lib/formato';
import { colores, espacios, radios } from '../../theme/tema';

interface MetaAguaProps {
  porPeso: number; // ml, 35 ml/kg
  manual: number | null; // null: se calcula por el peso
  onCambiar: (ml: number | null) => number | null; // null: volver al del peso. Devuelve la guardada o null si no vale
}

// Meta diaria de agua: la calculada por el peso (se ajusta sola cuando cambia el peso) o una escrita a mano,
// que queda fija.
export function MetaAgua({ porPeso, manual, onCambiar }: MetaAguaProps) {
  const [texto, setTexto] = useState<string | null>(null); // null = no se está editando
  const [invalida, setInvalida] = useState(false);
  const meta = manual ?? porPeso;

  const guardar = () => {
    if (texto === null) return;
    const guardada = onCambiar(Number(texto.replace(/\./g, '').replace(',', '.')));
    if (guardada === null) return setInvalida(true);
    setTexto(null);
    setInvalida(false);
  };

  if (texto === null) {
    return (
      <View style={styles.contenedor}>
        <Pressable onPress={() => setTexto(String(meta))} style={styles.fila} accessibilityRole="button">
          <View style={styles.flex}>
            <Text style={styles.etiqueta}>
              Meta diaria de agua · {manual === null ? `según tu peso (${ML_POR_KG} ml/kg)` : 'a mano'}
            </Text>
            <Text style={styles.valor}>{textoLitros(meta)} L</Text>
          </View>
          <Text style={styles.accion}>Cambiar</Text>
        </Pressable>
        {manual !== null && (
          <Text style={styles.ayuda}>
            Según tu peso: {textoLitros(porPeso)} L ·{' '}
            <Text style={styles.accion} onPress={() => onCambiar(null)} accessibilityRole="button" suppressHighlighting>
              Volver a la del peso
            </Text>
          </Text>
        )}
      </View>
    );
  }

  return (
    <View style={styles.contenedor}>
      <Text style={styles.etiqueta}>Meta diaria de agua</Text>
      <View style={styles.fila}>
        <View style={[styles.entrada, invalida && styles.entradaError]}>
          <TextInput
            value={texto}
            onChangeText={(t) => {
              setTexto(t);
              setInvalida(false);
            }}
            keyboardType="number-pad"
            autoFocus
            selectTextOnFocus
            onSubmitEditing={guardar}
            style={styles.input}
            accessibilityLabel="Meta diaria de agua en mililitros"
          />
          <Text style={styles.unidad}>ml</Text>
        </View>
        <Pressable onPress={guardar} style={styles.boton} accessibilityRole="button">
          <Text style={styles.textoBoton}>Guardar</Text>
        </Pressable>
      </View>
      <Text style={[styles.ayuda, invalida && styles.error]}>
        Entre {formatearNumero(META_AGUA.min)} y {formatearNumero(META_AGUA.max)} ml. Según tu peso:{' '}
        {formatearNumero(porPeso)} ml. Escrita a mano, deja de ajustarse con el peso.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  contenedor: { gap: espacios.s },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacios.s },
  etiqueta: { color: colores.textoSecundario, fontSize: 13, fontWeight: '700' },
  valor: { color: colores.texto, fontSize: 20, fontWeight: '800', marginTop: 2 },
  accion: { color: colores.acento, fontSize: 15, fontWeight: '700' },
  entrada: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radios.medio,
    borderWidth: 1.5,
    borderColor: colores.tarjetaElevada,
    backgroundColor: colores.tarjetaElevada,
    paddingHorizontal: espacios.m - 4,
  },
  entradaError: { borderColor: colores.acento },
  input: { flex: 1, color: colores.texto, fontSize: 18, fontWeight: '800', padding: 0 },
  unidad: { color: colores.textoSecundario, fontSize: 14 },
  boton: {
    height: 48,
    paddingHorizontal: espacios.m,
    borderRadius: radios.medio,
    backgroundColor: colores.acento,
    justifyContent: 'center',
  },
  textoBoton: { color: colores.texto, fontSize: 15, fontWeight: '800' },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  error: { color: colores.acentoSuave },
});
