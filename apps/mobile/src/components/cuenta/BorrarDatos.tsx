// El botón de borrar, en Perfil › Tus datos y en la pantalla Cuenta. Sin sesión es "Borrar mis datos" (como
// siempre); con sesión es "Borrar cuenta", que borra también la cuenta en el servidor (ver useBorrarDatos).
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useBorrarDatos } from '../../hooks/useBorrarDatos';
import { mensajeErrorBorrado } from '../../lib/borrarDatos';
import { mensajeErrorBorrarCuenta } from '../../lib/cuenta/salir';
import { colores, espacios, radios } from '../../theme/tema';

const TEXTOS = {
  sinCuenta: {
    ayuda:
      'Casi todo lo que cargás queda solo en este celu. En el servidor guardamos únicamente cuántas veces por día ' +
      'usás el coach y la foto.',
    boton: 'Borrar mis datos',
    titulo: '¿Borrar todos tus datos?',
    detalle:
      'Se borran de este celu tu perfil, tus rutinas, entrenos, comidas, pasos y la charla con el coach, y del ' +
      'servidor lo que guardamos sobre tu uso del coach. La app vuelve a empezar de cero.',
  },
  conCuenta: {
    ayuda:
      'Con la sesión iniciada, borrar tus datos es borrar tu cuenta: se borra la cuenta en el servidor y todo lo ' +
      'de este celu. Lo que está en Apple Salud o Health Connect no se toca.',
    boton: 'Borrar cuenta',
    titulo: '¿Borrar tu cuenta?',
    detalle:
      'Se borran tu cuenta y todo lo que guardamos de ella en el servidor, y de este celu tu perfil, rutinas, ' +
      'entrenos, comidas, pasos y la charla con el coach. Se cierra la sesión en todos tus celus y la app vuelve ' +
      'a empezar de cero.',
  },
};

export function BorrarDatos() {
  const { conCuenta, borrar } = useBorrarDatos();
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textos = conCuenta ? TEXTOS.conCuenta : TEXTOS.sinCuenta;

  const hacerlo = async () => {
    setBorrando(true);
    setError(null);
    try {
      await borrar();
    } catch (e) {
      setError(conCuenta ? mensajeErrorBorrarCuenta(e) : mensajeErrorBorrado(e));
      setBorrando(false);
    }
  };

  const confirmarDeNuevo = () =>
    Alert.alert('¿Seguro?', 'Se borra todo y no se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sí, borrar todo', style: 'destructive', onPress: hacerlo },
    ]);

  const confirmar = () =>
    Alert.alert(textos.titulo, textos.detalle, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: confirmarDeNuevo },
    ]);

  return (
    <View style={styles.tarjeta}>
      <Text style={styles.ayuda}>{textos.ayuda}</Text>
      <Pressable
        onPress={confirmar}
        disabled={borrando}
        style={({ pressed }) => [styles.boton, (pressed || borrando) && styles.presionado]}
        accessibilityRole="button"
        accessibilityState={{ disabled: borrando, busy: borrando }}
      >
        {borrando ? <ActivityIndicator color={colores.acento} /> : <Text style={styles.textoBoton}>{textos.boton}</Text>}
      </Pressable>
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: espacios.m + 4 },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  presionado: { opacity: 0.85 },
  boton: {
    marginTop: espacios.m,
    height: 52,
    borderRadius: radios.pill,
    borderWidth: 1,
    borderColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBoton: { color: colores.acento, fontSize: 16, fontWeight: '800' },
  error: { color: colores.acentoSuave, fontSize: 13, lineHeight: 19, marginTop: espacios.s },
});
