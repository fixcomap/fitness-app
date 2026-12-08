// El sello "Sin TACC" de un producto que Open Food Facts marca sin gluten (ver lib/comida/sinTacc.ts).
import { StyleSheet, Text, View } from 'react-native';

import { AVISO_SIN_TACC, esSinTacc, TEXTO_SIN_TACC } from '../../lib/comida/sinTacc';
import type { Alimento } from '../../lib/comida/alimentos';
import { colores } from '../../theme/tema';

// conAclaracion: en el producto, el sello lleva debajo de dónde sale el dato. En las filas del buscador va solo
// (la aclaración está una vez arriba del filtro).
export function SelloSinTacc({
  alimento,
  conAclaracion = false,
}: {
  alimento: Pick<Alimento, 'origen' | 'codigo'>;
  conAclaracion?: boolean;
}) {
  if (!esSinTacc(alimento)) return null;
  const sello = (
    <View style={styles.sello} accessibilityLabel={`${TEXTO_SIN_TACC}. ${AVISO_SIN_TACC}`}>
      <Text style={styles.texto}>{TEXTO_SIN_TACC}</Text>
    </View>
  );
  if (!conAclaracion) return sello;
  return (
    <View>
      {sello}
      <Text style={styles.aclaracion}>{AVISO_SIN_TACC}</Text>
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
  aclaracion: { color: colores.textoSecundario, fontSize: 12, lineHeight: 17, marginTop: 4 },
});
