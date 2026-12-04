import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAgua } from '../../estado/Agua';
import {
  BOTELLA_ML,
  LIMITES_TOMA,
  progresoAgua,
  textoLitros,
  textoMl,
  tomasDelDia,
  totalDelDia,
  VASO_ML,
} from '../../lib/agua';
import { colores, espacios, radios } from '../../theme/tema';
import { BarraProgreso } from '../progreso/Barras';

// El agua del día en Comida: cuánto se lleva contra el objetivo, sumar un vaso, una botella u otra cantidad, y
// deshacer la última si se tocó de más. Es sólo un registro: no reta si no se llega ni si se pasa.
export function TarjetaAgua({ dia }: { dia: string }) {
  const { tomas, objetivo, sumar, borrar } = useAgua();
  const [otra, setOtra] = useState(false);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const total = totalDelDia(tomas, dia);
  const ultima = tomasDelDia(tomas, dia).at(-1);

  const sumarOtra = () => {
    const ml = Number(texto.trim().replace(',', '.'));
    if (!Number.isFinite(ml) || ml < LIMITES_TOMA.min || ml > LIMITES_TOMA.max) {
      setError(`Escribí entre ${LIMITES_TOMA.min} y ${textoMl(LIMITES_TOMA.max)}.`);
      return;
    }
    Keyboard.dismiss();
    sumar(ml, { dia });
    setTexto('');
    setError(null);
    setOtra(false);
  };

  return (
    <View style={styles.tarjeta}>
      <View style={styles.encabezado}>
        <View style={styles.titulo}>
          <Ionicons name="water" size={16} color={colores.agua} />
          <Text style={styles.textoTitulo}>Agua</Text>
        </View>
        <Text style={styles.total}>
          {textoMl(total)}
          <Text style={styles.objetivo}> / {textoLitros(objetivo)}</Text>
        </Text>
      </View>
      <BarraProgreso porcentaje={progresoAgua(total, objetivo) * 100} color={colores.agua} />

      <View style={styles.botones}>
        <BotonSumar texto={`Vaso · ${VASO_ML}`} onPress={() => sumar(VASO_ML, { dia })} />
        <BotonSumar texto={`Botella · ${BOTELLA_ML}`} onPress={() => sumar(BOTELLA_ML, { dia })} />
        <BotonSumar texto="Otra" onPress={() => setOtra((o) => !o)} activo={otra} />
      </View>

      {otra && (
        <View style={styles.filaOtra}>
          <View style={styles.campo}>
            <TextInput
              value={texto}
              onChangeText={(t) => {
                setTexto(t);
                setError(null);
              }}
              keyboardType="number-pad"
              placeholder="330"
              placeholderTextColor={colores.textoSecundario}
              style={styles.entrada}
              autoFocus
              onSubmitEditing={sumarOtra}
              accessibilityLabel="Cantidad de agua en mililitros"
            />
            <Text style={styles.unidad}>ml</Text>
          </View>
          <Pressable
            onPress={sumarOtra}
            disabled={texto.trim() === ''}
            style={({ pressed }) => [styles.botonOtra, texto.trim() === '' && styles.apagado, pressed && styles.presionado]}
            accessibilityRole="button"
          >
            <Text style={styles.textoBotonOtra}>Sumar</Text>
          </Pressable>
        </View>
      )}
      {error && <Text style={styles.error}>{error}</Text>}

      {ultima && (
        <Pressable
          onPress={() => borrar(ultima.id)}
          hitSlop={8}
          style={({ pressed }) => [styles.deshacer, pressed && styles.presionado]}
          accessibilityRole="button"
          accessibilityLabel={`Deshacer el último: ${textoMl(ultima.ml)}`}
        >
          <Ionicons name="arrow-undo" size={13} color={colores.textoSecundario} />
          <Text style={styles.textoDeshacer}>Deshacer el último ({textoMl(ultima.ml)})</Text>
        </Pressable>
      )}
    </View>
  );
}

function BotonSumar({ texto, onPress, activo = false }: { texto: string; onPress: () => void; activo?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.botonSumar, activo && styles.botonActivo, pressed && styles.presionado]}
      accessibilityRole="button"
    >
      <Text style={styles.textoSumar}>+ {texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: 20, gap: 12 },
  encabezado: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: espacios.s },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  textoTitulo: { color: colores.texto, fontSize: 17, fontWeight: '800' },
  total: { color: colores.texto, fontSize: 20, fontWeight: '800' },
  objetivo: { color: colores.textoSecundario, fontSize: 14, fontWeight: '600' },
  botones: { flexDirection: 'row', gap: espacios.s },
  botonSumar: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: radios.pill,
    backgroundColor: colores.tarjetaElevada,
  },
  botonActivo: { borderWidth: 1, borderColor: colores.agua },
  textoSumar: { color: colores.texto, fontSize: 13, fontWeight: '700' },
  filaOtra: { flexDirection: 'row', alignItems: 'center', gap: espacios.s },
  campo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colores.tarjetaElevada,
    borderRadius: radios.medio,
    paddingHorizontal: espacios.m,
    height: 44,
  },
  entrada: { flex: 1, color: colores.texto, fontSize: 17, fontWeight: '700', padding: 0 },
  unidad: { color: colores.textoSecundario, fontSize: 14, fontWeight: '700' },
  botonOtra: {
    height: 44,
    paddingHorizontal: espacios.m,
    borderRadius: radios.pill,
    backgroundColor: colores.agua,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBotonOtra: { color: colores.textoSobreAcento, fontSize: 14, fontWeight: '800' },
  apagado: { opacity: 0.4 },
  presionado: { opacity: 0.75 },
  error: { color: colores.acentoSuave, fontSize: 13 },
  deshacer: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  textoDeshacer: { color: colores.textoSecundario, fontSize: 12 },
});
