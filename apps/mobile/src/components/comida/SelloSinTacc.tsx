// El sello "Sin TACC" de un producto que Open Food Facts marca sin gluten (ver lib/comida/sinTacc.ts).
import { StyleSheet, Text, View } from 'react-native';

import { esSinTacc, TEXTO_SIN_TACC } from '../../lib/comida/sinTacc';
import type { Alimento } from '../../lib/comida/alimentos';
import { colores } from '../../theme/tema';

export function SelloSinTacc({ alimento }: { alimento: Pick<Alimento, 'origen' | 'codigo'> }) {
  if (!esSinTacc(alimento)) return null;
  return (
    <View style={styles.sello} accessibilityLabel="Sin TACC, según Open Food Facts">
      <Text style={styles.texto}>{TEXTO_SIN_TACC}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sello: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colores.verdeFondo,
  },
  texto: { color: colores.verde, fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
});
