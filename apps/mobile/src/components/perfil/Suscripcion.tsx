// Perfil › Suscripción: el plan (Premium sale del entitlement de RevenueCat), probar Premium (el paywall) y
// "Restaurar compras". Sin compras en este build (sin key), solo el plan. Abajo, los términos y la privacidad.
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { usePremium } from '../../estado/Premium';
import { MENSAJES_RESTAURAR } from '../../lib/compras/compras';
import { URL_PRIVACIDAD, URL_TERMINOS } from '../../lib/cuenta/entrar';
import { colores, espacios, radios } from '../../theme/tema';

export function Suscripcion() {
  const { esPremium, verPlanes, restaurar } = usePremium();
  const [restaurando, setRestaurando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const restaurarCompras = async () => {
    if (!restaurar || restaurando) return;
    setRestaurando(true);
    setMensaje(null);
    const r = await restaurar();
    setRestaurando(false);
    setMensaje(MENSAJES_RESTAURAR[r]);
  };

  return (
    <View style={styles.tarjeta}>
      <View style={styles.fila}>
        <Text style={styles.textoPlan}>
          Plan: <Text style={styles.negrita}>{esPremium ? 'Premium' : 'Gratis'}</Text>
        </Text>
        {!esPremium && verPlanes && (
          <Pressable onPress={verPlanes} style={styles.botonProbar} accessibilityRole="button">
            <Text style={styles.textoProbar}>Probar 7 días gratis</Text>
          </Pressable>
        )}
      </View>
      {restaurar && (
        <Pressable
          onPress={restaurarCompras}
          disabled={restaurando}
          style={styles.restaurar}
          accessibilityRole="button"
          accessibilityState={{ busy: restaurando }}
        >
          {restaurando && <ActivityIndicator color={colores.textoSecundario} size="small" />}
          <Text style={styles.textoRestaurar}>Restaurar compras</Text>
        </Pressable>
      )}
      {mensaje && (
        <Text style={styles.mensaje} accessibilityLiveRegion="polite">
          {mensaje}
        </Text>
      )}
      <View style={styles.legales}>
        <Pressable onPress={() => Linking.openURL(URL_TERMINOS).catch(() => {})} hitSlop={8} accessibilityRole="link">
          <Text style={styles.textoLegal}>Términos</Text>
        </Pressable>
        <Text style={styles.textoLegal}>·</Text>
        <Pressable onPress={() => Linking.openURL(URL_PRIVACIDAD).catch(() => {})} hitSlop={8} accessibilityRole="link">
          <Text style={styles.textoLegal}>Privacidad</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: espacios.m, gap: espacios.s },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espacios.s },
  textoPlan: { color: colores.textoSecundario, fontSize: 16 },
  negrita: { color: colores.texto, fontWeight: '800' },
  botonProbar: {
    paddingHorizontal: espacios.m,
    height: 40,
    borderRadius: radios.pill,
    backgroundColor: colores.oroFondo,
    borderWidth: 1,
    borderColor: colores.oroBorde,
    justifyContent: 'center',
  },
  textoProbar: { color: colores.oro, fontSize: 14, fontWeight: '800' },
  restaurar: { flexDirection: 'row', alignItems: 'center', gap: espacios.s, paddingVertical: espacios.xs },
  textoRestaurar: { color: colores.textoSecundario, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
  mensaje: { color: colores.texto, fontSize: 13, lineHeight: 19 },
  legales: { flexDirection: 'row', alignItems: 'center', gap: espacios.s },
  textoLegal: { color: colores.textoSecundario, fontSize: 13 },
});
