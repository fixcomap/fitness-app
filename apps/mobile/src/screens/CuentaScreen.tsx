// La cuenta: con qué email y método se entra, la copia en la nube, en cuántos celus hay sesión, cerrar sesión
// (acá o en todos) y borrar la cuenta. Cerrar sesión deja los datos en este celu y la app sigue sin cuenta.
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BorrarDatos } from '../components/cuenta/BorrarDatos';
import { useCopia } from '../estado/Copia';
import { useCuenta } from '../estado/Cuenta';
import type { DatosCuenta } from '../lib/cuenta/apiCuenta';
import { textoUltimaCopia } from '../lib/copia/textos';
import { TEXTOS_TRAER } from '../lib/copia/traer';
import { cerrarSesion, esSesionVencida, mensajeErrorCuenta, textoMetodos, textoSesiones } from '../lib/cuenta/salir';
import { colores, espacios, radios } from '../theme/tema';

export function CuentaScreen({ onVolver }: { onVolver: () => void }) {
  const insets = useSafeAreaInsets();
  const { sesion, cliente, olvidar } = useCuenta();
  const [datos, setDatos] = useState<DatosCuenta | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sin sesión (se cerró, venció o se borró la cuenta) no hay nada que mostrar acá.
  useEffect(() => {
    if (!sesion) onVolver();
  }, [sesion, onVolver]);

  // Los datos de la cuenta al abrir la pantalla. Si la sesión venció, se olvida en el celu (los datos quedan).
  useEffect(() => {
    let vigente = true;
    cliente.verCuenta().then(
      (leidos) => {
        if (!vigente) return;
        setDatos(leidos);
        setError(null);
      },
      (e: unknown) => {
        if (!vigente) return;
        if (esSesionVencida(e)) {
          Alert.alert('Tu sesión venció', 'Volvé a entrar con tu email. Tus datos siguen en este celu.');
          olvidar();
          return;
        }
        setError(mensajeErrorCuenta(e));
      },
    );
    return () => {
      vigente = false;
    };
  }, [cliente, olvidar]);

  const salir = async () => {
    setOcupado(true);
    await cerrarSesion({ cerrarEnServidor: () => cliente.cerrarSesion(), olvidarEnCelu: olvidar });
  };

  const salirDeTodos = async () => {
    setOcupado(true);
    setError(null);
    try {
      await cliente.cerrarSesionEnTodos();
      await olvidar();
    } catch (e) {
      if (esSesionVencida(e)) return olvidar();
      setError(mensajeErrorCuenta(e));
      setOcupado(false);
    }
  };

  const confirmarSalir = () =>
    Alert.alert('¿Cerrar sesión?', 'Tus datos quedan en este celu y la app sigue funcionando sin cuenta.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', onPress: salir },
    ]);

  const confirmarSalirDeTodos = () =>
    Alert.alert(
      '¿Cerrar sesión en todos los celus?',
      'Se cierra en todos, también en este. Los datos de cada celu quedan en ese celu.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Cerrar en todos', onPress: salirDeTodos },
      ],
    );

  return (
    <View style={[styles.pantalla, { paddingTop: insets.top }]}>
      <View style={styles.encabezado}>
        <Pressable
          onPress={onVolver}
          hitSlop={8}
          style={({ pressed }) => [styles.botonVolver, pressed && styles.presionado]}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <Ionicons name="chevron-back" size={20} color={colores.texto} />
        </Pressable>
        <Text style={styles.titulo} accessibilityRole="header">
          Cuenta
        </Text>
      </View>

      <ScrollView contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + espacios.l }]}>
        <View style={styles.tarjeta}>
          <Text style={styles.etiqueta}>Email</Text>
          <Text style={styles.valor} numberOfLines={1}>
            {datos?.email ?? sesion?.cuenta.email ?? '—'}
          </Text>
          {datos ? (
            <>
              <Text style={[styles.etiqueta, styles.separado]}>Cómo entrás</Text>
              <Text style={styles.valor}>{textoMetodos(datos.metodos)}</Text>
              <Text style={[styles.ayuda, styles.separado]}>{textoSesiones(datos.sesiones)}</Text>
            </>
          ) : (
            !error && <ActivityIndicator color={colores.acento} style={styles.separado} />
          )}
          {error && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
        </View>

        <TarjetaCopia />

        <View style={styles.tarjeta}>
          <Text style={styles.ayuda}>Al cerrar sesión, tus datos quedan en este celu y la app sigue sin cuenta.</Text>
          <Boton texto="Cerrar sesión" onPress={confirmarSalir} ocupado={ocupado} />
          {datos && datos.sesiones > 1 && (
            <Boton texto="Cerrar sesión en todos los celus" onPress={confirmarSalirDeTodos} ocupado={ocupado} />
          )}
        </View>

        <BorrarDatos />
      </ScrollView>
    </View>
  );
}

// La copia en la nube: cuándo fue la última y "Copiar ahora". Se hace sola después de cada cambio.
function TarjetaCopia() {
  const { copiando, ultima, error, preguntar, copiarAhora, abrirPregunta } = useCopia();
  // La nube ya tenía datos y se eligió "Ahora no": hasta elegir, no se copia nada.
  if (preguntar) {
    return (
      <View style={styles.tarjeta}>
        <Text style={styles.etiqueta}>Copia en la nube</Text>
        <Text style={[styles.ayuda, styles.separado]}>{TEXTOS_TRAER.pendiente}</Text>
        <Boton texto={TEXTOS_TRAER.elegir} onPress={abrirPregunta} ocupado={copiando} />
      </View>
    );
  }
  const estado = copiando ? 'Copiando…' : ultima ? `Última copia: ${textoUltimaCopia(ultima, new Date())}` : 'Todavía no hay copia.';
  return (
    <View style={styles.tarjeta}>
      <Text style={styles.etiqueta}>Copia en la nube</Text>
      <Text style={styles.valor} accessibilityLiveRegion="polite">
        {estado}
      </Text>
      <Text style={[styles.ayuda, styles.separado]}>
        Se hace sola después de cada cambio. Va cifrada y no incluye lo que leemos de Apple Salud o Health Connect,
        ni el chat con el coach.
      </Text>
      {error && <Text style={styles.error}>{error}</Text>}
      <Boton texto="Copiar ahora" onPress={() => void copiarAhora().catch(() => {})} ocupado={copiando} />
    </View>
  );
}

function Boton({ texto, onPress, ocupado }: { texto: string; onPress: () => void; ocupado: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={ocupado}
      style={({ pressed }) => [styles.boton, (pressed || ocupado) && styles.presionado]}
      accessibilityRole="button"
      accessibilityState={{ disabled: ocupado }}
    >
      <Text style={styles.textoBoton}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  presionado: { opacity: 0.85 },
  encabezado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacios.s + 4,
    paddingHorizontal: espacios.m,
    paddingTop: espacios.s,
    paddingBottom: espacios.s,
  },
  botonVolver: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colores.tarjeta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titulo: { color: colores.texto, fontSize: 28, fontWeight: '800' },
  contenido: { padding: espacios.m, gap: espacios.l },
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: espacios.m + 4 },
  etiqueta: { color: colores.textoSecundario, fontSize: 13, fontWeight: '700' },
  valor: { color: colores.texto, fontSize: 16, fontWeight: '700', marginTop: 2 },
  separado: { marginTop: espacios.m },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  error: { color: colores.acentoSuave, fontSize: 13, lineHeight: 19, marginTop: espacios.s },
  boton: {
    marginTop: espacios.m,
    height: 52,
    borderRadius: radios.pill,
    backgroundColor: colores.fondo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBoton: { color: colores.texto, fontSize: 16, fontWeight: '800' },
});
