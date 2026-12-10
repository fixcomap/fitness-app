// Crear cuenta o iniciar sesión con un código por mail, sin contraseña. Es el mismo flujo para las dos cosas:
// si el email no tiene cuenta, se crea. La lógica que se puede probar sin pantalla está en lib/cuenta/entrar.ts.
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCuenta } from '../estado/Cuenta';
import {
  hayQuePedirOtro,
  LARGO_CODIGO,
  limpiarCodigo,
  limpiarEmail,
  mensajeErrorCodigo,
  mensajeErrorEntrar,
  mensajeErrorGoogle,
  nombreDelCelu,
  pareceEmail,
  SEGUNDOS_REENVIO,
  URL_PRIVACIDAD,
  URL_TERMINOS,
} from '../lib/cuenta/entrar';
import type { Metodos } from '../lib/cuenta/apiCuenta';
import { MENSAJES_GOOGLE, googleDisponible, pedirTokenGoogle } from '../lib/cuenta/google';
import { colores, espacios, radios } from '../theme/tema';

type Paso = 'email' | 'codigo';

export function EntrarScreen({ onVolver, onListo }: { onVolver: () => void; onListo: () => void }) {
  const insets = useSafeAreaInsets();
  const { cliente, iniciar } = useCuenta();
  const [paso, setPaso] = useState<Paso>('email');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [esperar, setEsperar] = useState(0); // segundos hasta poder pedir otro código
  const [pedirOtro, setPedirOtro] = useState(false);
  const enviando = useRef(false);
  // Cómo se puede entrar (GET /auth/metodos). Si no responde, solo con el email.
  const [metodos, setMetodos] = useState<Metodos | null>(null);
  const conGoogle = googleDisponible(Platform.OS, metodos) !== null;

  useEffect(() => {
    const control = new AbortController();
    cliente
      .metodos(control.signal)
      .then(setMetodos)
      .catch(() => {});
    return () => control.abort();
  }, [cliente]);

  useEffect(() => {
    if (esperar <= 0) return;
    const t = setTimeout(() => setEsperar((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [esperar]);

  const pedirCodigo = async () => {
    if (enviando.current) return;
    enviando.current = true;
    setOcupado(true);
    setError(null);
    try {
      await cliente.pedirCodigo(limpiarEmail(email));
      setPaso('codigo');
      setCodigo('');
      setPedirOtro(false);
      setEsperar(SEGUNDOS_REENVIO);
    } catch (e) {
      setError(mensajeErrorCodigo(e));
    } finally {
      enviando.current = false;
      setOcupado(false);
    }
  };

  const entrar = async (escrito: string) => {
    if (enviando.current) return;
    enviando.current = true;
    setOcupado(true);
    setError(null);
    try {
      const { sesion } = await cliente.entrar(limpiarEmail(email), escrito, nombreDelCelu(Platform.OS));
      await iniciar(sesion);
      onListo();
    } catch (e) {
      setError(mensajeErrorEntrar(e));
      setPedirOtro(hayQuePedirOtro(e));
      setCodigo('');
    } finally {
      enviando.current = false;
      setOcupado(false);
    }
  };

  const entrarConGoogle = async () => {
    const modulo = googleDisponible(Platform.OS, metodos);
    if (enviando.current || !modulo || !metodos?.google) return;
    enviando.current = true;
    setOcupado(true);
    setError(null);
    try {
      const resultado = await pedirTokenGoogle(metodos.google.clienteWeb, modulo);
      if (resultado.tipo === 'cancelado') return;
      if (resultado.tipo !== 'token') {
        setError(resultado.tipo === 'sin-servicios' ? MENSAJES_GOOGLE.sinServicios : MENSAJES_GOOGLE.error);
        return;
      }
      const { sesion } = await cliente.entrarConGoogle(resultado.idToken, nombreDelCelu(Platform.OS));
      await iniciar(sesion);
      onListo();
    } catch (e) {
      setError(mensajeErrorGoogle(e));
    } finally {
      enviando.current = false;
      setOcupado(false);
    }
  };

  const cambiarCodigo = (texto: string) => {
    const limpio = limpiarCodigo(texto);
    setCodigo(limpio);
    // Con los 6 números (escritos, pegados o sugeridos por el teclado) entra solo.
    if (limpio.length === LARGO_CODIGO) entrar(limpio);
  };

  const emailValido = pareceEmail(email);

  return (
    <KeyboardAvoidingView
      style={[styles.pantalla, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.encabezado}>
        <Pressable
          onPress={paso === 'codigo' ? () => (setPaso('email'), setError(null)) : onVolver}
          hitSlop={8}
          style={({ pressed }) => [styles.botonVolver, pressed && styles.presionado]}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <Ionicons name="chevron-back" size={20} color={colores.texto} />
        </Pressable>
        <Text style={styles.titulo} accessibilityRole="header">
          {paso === 'email' ? 'Tu cuenta' : 'Revisá tu mail'}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + espacios.l }]}
        keyboardShouldPersistTaps="handled"
      >
        {paso === 'email' ? (
          <>
            {conGoogle && (
              <>
                <Pressable
                  onPress={entrarConGoogle}
                  disabled={ocupado}
                  style={({ pressed }) => [styles.botonGoogle, (pressed || ocupado) && styles.presionado]}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: ocupado, busy: ocupado }}
                >
                  <Ionicons name="logo-google" size={20} color={colores.texto} />
                  <Text style={styles.textoBoton}>Entrar con Google</Text>
                </Pressable>
                <Text style={styles.separador}>o con tu email</Text>
              </>
            )}
            <Text style={styles.texto}>
              Escribí tu email y te mandamos un código para entrar. Si todavía no tenés cuenta, se crea sola. No hace
              falta contraseña.
            </Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={() => emailValido && pedirCodigo()}
              placeholder="tu@email.com"
              placeholderTextColor={colores.textoSecundario}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="send"
              maxLength={254}
              editable={!ocupado}
              style={styles.entrada}
              accessibilityLabel="Email"
            />
            <Boton texto="Mandarme un código" onPress={pedirCodigo} desactivado={!emailValido} ocupado={ocupado} />
            <Text style={styles.ayuda}>
              Al continuar aceptás los{' '}
              <Text
                style={styles.enlace}
                onPress={() => Linking.openURL(URL_TERMINOS).catch(() => {})}
                accessibilityRole="link"
              >
                términos
              </Text>{' '}
              y la{' '}
              <Text
                style={styles.enlace}
                onPress={() => Linking.openURL(URL_PRIVACIDAD).catch(() => {})}
                accessibilityRole="link"
              >
                política de privacidad
              </Text>
              .
            </Text>
            <Text style={styles.ayuda}>
              Es opcional: sin cuenta, la app funciona igual y tus datos quedan en este celu.
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.texto}>
              Te mandamos un código de 6 números a <Text style={styles.negrita}>{limpiarEmail(email)}</Text>. Vence en 10
              minutos. Si no lo ves, fijate en spam.
            </Text>
            <TextInput
              value={codigo}
              onChangeText={cambiarCodigo}
              placeholder="000000"
              placeholderTextColor={colores.textoSecundario}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={LARGO_CODIGO + 6} // deja pegar "123 456" y lo limpia
              editable={!ocupado}
              autoFocus
              style={[styles.entrada, styles.entradaCodigo]}
              accessibilityLabel="Código de 6 números"
            />
            {ocupado && <ActivityIndicator color={colores.acento} />}
            {pedirOtro || esperar <= 0 ? (
              <Boton texto="Mandarme otro código" onPress={pedirCodigo} ocupado={ocupado} secundario />
            ) : (
              <Text style={styles.ayuda}>Podés pedir otro código en {esperar} s.</Text>
            )}
          </>
        )}
        {error && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Boton({
  texto,
  onPress,
  desactivado = false,
  ocupado = false,
  secundario = false,
}: {
  texto: string;
  onPress: () => void;
  desactivado?: boolean;
  ocupado?: boolean;
  secundario?: boolean;
}) {
  const apagado = desactivado || ocupado;
  return (
    <Pressable
      onPress={onPress}
      disabled={apagado}
      style={({ pressed }) => [
        secundario ? styles.botonSecundario : styles.boton,
        (pressed || apagado) && styles.presionado,
        desactivado && styles.apagado,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: apagado, busy: ocupado }}
    >
      {ocupado && !secundario ? (
        <ActivityIndicator color={colores.texto} />
      ) : (
        <Text style={secundario ? styles.textoSecundario : styles.textoBoton}>{texto}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  presionado: { opacity: 0.85 },
  apagado: { opacity: 0.4 },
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
  contenido: { padding: espacios.m, gap: espacios.m },
  texto: { color: colores.texto, fontSize: 16, lineHeight: 23 },
  negrita: { fontWeight: '800' },
  enlace: { color: colores.acento, fontWeight: '700', textDecorationLine: 'underline' },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  error: { color: colores.acentoSuave, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  entrada: {
    height: 52,
    borderRadius: radios.medio,
    backgroundColor: colores.tarjeta,
    color: colores.texto,
    fontSize: 16,
    paddingHorizontal: espacios.m,
  },
  entradaCodigo: { fontSize: 28, fontWeight: '800', letterSpacing: 8, textAlign: 'center', height: 64 },
  boton: {
    height: 52,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBoton: { color: colores.texto, fontSize: 16, fontWeight: '800' },
  botonSecundario: {
    height: 52,
    borderRadius: radios.pill,
    borderWidth: 1,
    borderColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonGoogle: {
    height: 52,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radios.pill,
    borderWidth: 1,
    borderColor: colores.borde,
    backgroundColor: colores.tarjeta,
  },
  separador: { color: colores.textoSecundario, fontSize: 13, textAlign: 'center' },
  textoSecundario: { color: colores.acento, fontSize: 16, fontWeight: '800' },
});
