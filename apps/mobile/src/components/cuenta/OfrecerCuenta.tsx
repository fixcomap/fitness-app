// "Creá tu cuenta para no perder tu Premium": aparece después de comprar sin cuenta (ver estado/Premium.tsx).
// La compra ya vale en este celu; con una cuenta queda atada a ella y se recupera en otro celu.
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { usePremium } from '../../estado/Premium';
import type { RaizParamList } from '../../navigation/tiposRaiz';
import { colores, espacios, radios } from '../../theme/tema';

export const TEXTOS_OFRECER_CUENTA = {
  titulo: 'Creá tu cuenta para no perder tu Premium',
  detalle:
    'Tu Premium ya está activo en este celu. Con una cuenta (gratis, con tu email), lo recuperás si cambiás de celu, y tus datos quedan en una copia en la nube.',
  crear: 'Crear cuenta',
  despues: 'Ahora no',
};

export function OfrecerCuenta() {
  const { ofrecerCrearCuenta, cerrarOfrecerCuenta } = usePremium();
  const navigation = useNavigation<NavigationProp<RaizParamList>>();
  const T = TEXTOS_OFRECER_CUENTA;

  const crear = () => {
    cerrarOfrecerCuenta();
    navigation.navigate('Entrar');
  };

  return (
    <Modal visible={ofrecerCrearCuenta} transparent animationType="fade" onRequestClose={cerrarOfrecerCuenta}>
      <View style={styles.fondo}>
        <View style={styles.hoja} accessibilityViewIsModal>
          <Text style={styles.titulo} accessibilityRole="header">
            {T.titulo}
          </Text>
          <Text style={styles.detalle}>{T.detalle}</Text>
          <Pressable
            onPress={crear}
            style={({ pressed }) => [styles.opcion, styles.recomendada, pressed && styles.presionado]}
            accessibilityRole="button"
          >
            <Text style={[styles.textoOpcion, styles.textoRecomendada]}>{T.crear}</Text>
          </Pressable>
          <Pressable
            onPress={cerrarOfrecerCuenta}
            style={({ pressed }) => [styles.opcion, pressed && styles.presionado]}
            accessibilityRole="button"
          >
            <Text style={styles.textoOpcion}>{T.despues}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: espacios.m },
  hoja: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: espacios.m + 4, gap: espacios.s + 4 },
  titulo: { color: colores.texto, fontSize: 22, fontWeight: '800' },
  detalle: { color: colores.textoSecundario, fontSize: 14, lineHeight: 20, marginBottom: espacios.s },
  opcion: { borderRadius: radios.grande, padding: espacios.m, backgroundColor: colores.fondo, alignItems: 'center' },
  recomendada: { backgroundColor: colores.acento },
  presionado: { opacity: 0.85 },
  textoOpcion: { color: colores.texto, fontSize: 16, fontWeight: '800' },
  textoRecomendada: { color: colores.fondo },
});
