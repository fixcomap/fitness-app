// "Reportar respuesta": un link chico debajo de una respuesta de la IA (coach, foto del plato, comida dicha y tabla
// nutricional) que abre una hoja para elegir el motivo y, si quiere, escribir un comentario. Se manda sin salir de
// la app (POST /reportes) y nos llega por mail: solo texto, nunca fotos (ver lib/reporte.ts).
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { leerIdDispositivo } from '../lib/almacenamiento';
import { crearClienteApi, ErrorApi } from '../lib/api';
import {
  LARGOS_REPORTE,
  MOTIVOS_REPORTE,
  pedidoReporte,
  TEXTO_GRACIAS,
  type ContenidoReporte,
  type MotivoReporte,
  type OrigenReporte,
} from '../lib/reporte';
import { colores, radios } from '../theme/tema';

const ERROR_GENERICO = 'No pudimos mandar el reporte. Revisá tu conexión y probá de nuevo.';

// El mensaje de la API cuando es para la persona (límite del día, "no pudimos mandarlo ahora"); si no, el genérico.
const mensajeError = (e: unknown) =>
  e instanceof ErrorApi && (e.tipo === 'limite' || e.tipo === 'no-disponible') ? e.message : ERROR_GENERICO;

interface Props {
  origen: OrigenReporte;
  // Lo que se reporta. Se pide recién al mandar: así va la respuesta tal como está en ese momento.
  contenido: () => ContenidoReporte | null;
  alinear?: 'inicio' | 'centro';
}

export function ReportarRespuesta({ origen, contenido, alinear = 'inicio' }: Props) {
  const [abierta, setAbierta] = useState(false);
  const [enviado, setEnviado] = useState(false);

  if (enviado) {
    return (
      <Text style={[styles.link, alinear === 'centro' && styles.centro, styles.textoLink]} accessibilityLiveRegion="polite">
        {TEXTO_GRACIAS}
      </Text>
    );
  }

  return (
    <>
      <Pressable
        onPress={() => setAbierta(true)}
        hitSlop={10}
        style={[styles.link, alinear === 'centro' && styles.centro]}
        accessibilityRole="button"
        accessibilityLabel="Reportar respuesta de la IA"
      >
        <Ionicons name="flag-outline" size={13} color={colores.textoSecundario} />
        <Text style={styles.textoLink}>Reportar respuesta</Text>
      </Pressable>
      <HojaReporte
        abierta={abierta}
        origen={origen}
        contenido={contenido}
        onCerrar={() => setAbierta(false)}
        onEnviado={() => {
          setAbierta(false);
          setEnviado(true);
        }}
      />
    </>
  );
}

function HojaReporte({
  abierta,
  origen,
  contenido,
  onCerrar,
  onEnviado,
}: {
  abierta: boolean;
  origen: OrigenReporte;
  contenido: () => ContenidoReporte | null;
  onCerrar: () => void;
  onEnviado: () => void;
}) {
  const insets = useSafeAreaInsets();
  const cliente = useMemo(() => crearClienteApi({ dispositivo: leerIdDispositivo }), []);
  const [motivo, setMotivo] = useState<MotivoReporte | null>(null);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pedido = useRef<AbortController | null>(null);

  // Si se cierra la pantalla mientras manda, se corta el pedido.
  useEffect(() => () => pedido.current?.abort(), []);

  const cerrar = () => {
    if (enviando) return;
    setError(null);
    onCerrar();
  };

  const enviar = async () => {
    const lo = contenido();
    if (!motivo || !lo || enviando) return;
    const control = new AbortController();
    pedido.current = control;
    setEnviando(true);
    setError(null);
    try {
      const app = { version: Constants.expoConfig?.version, plataforma: Platform.OS };
      await cliente.reportar(pedidoReporte(origen, motivo, lo, comentario, app), control.signal);
      if (control.signal.aborted) return;
      onEnviado();
    } catch (e) {
      if (control.signal.aborted) return;
      setError(mensajeError(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal visible={abierta} transparent animationType="slide" onRequestClose={cerrar}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.fondo} onPress={cerrar} accessibilityLabel="Cerrar" />
        <View style={[styles.hoja, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.manija} />
          <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
            <Text style={styles.titulo} accessibilityRole="header">
              Reportar respuesta
            </Text>
            <Text style={styles.texto}>
              Nos llega la respuesta de la IA{origen === 'coach' ? ' y tu mensaje anterior' : ''}, con lo que elijas
              acá. Nunca las fotos.
            </Text>

            <View style={styles.motivos} accessibilityRole="radiogroup">
              {MOTIVOS_REPORTE.map((m) => {
                const activo = m.motivo === motivo;
                return (
                  <Pressable
                    key={m.motivo}
                    onPress={() => setMotivo(m.motivo)}
                    style={[styles.motivo, activo && styles.motivoActivo]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: activo }}
                  >
                    <Ionicons
                      name={activo ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={activo ? colores.acento : colores.textoSecundario}
                    />
                    <Text style={styles.textoMotivo}>{m.texto}</Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={comentario}
              onChangeText={setComentario}
              placeholder="Contanos más (opcional)"
              placeholderTextColor={colores.textoSecundario}
              style={styles.campo}
              multiline
              maxLength={LARGOS_REPORTE.comentario}
              accessibilityLabel="Comentario del reporte"
            />

            {error && (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            )}

            <View style={styles.botones}>
              <Pressable
                onPress={cerrar}
                style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
                accessibilityRole="button"
              >
                <Text style={styles.textoBoton}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={enviar}
                disabled={!motivo || enviando}
                style={({ pressed }) => [
                  styles.boton,
                  styles.botonPrincipal,
                  (!motivo || enviando) && styles.deshabilitado,
                  pressed && styles.presionado,
                ]}
                accessibilityRole="button"
                accessibilityState={{ disabled: !motivo || enviando }}
              >
                {enviando ? (
                  <ActivityIndicator color={colores.texto} />
                ) : (
                  <Text style={styles.textoBoton}>Mandar reporte</Text>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 2 },
  centro: { alignSelf: 'center' },
  textoLink: { color: colores.textoSecundario, fontSize: 12, textDecorationLine: 'underline' },
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  hoja: { backgroundColor: colores.tarjeta, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '92%' },
  manija: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#444', marginTop: 10 },
  contenido: { padding: 20, gap: 14 },
  titulo: { color: colores.texto, fontSize: 22, fontWeight: '800' },
  texto: { color: colores.textoSecundario, fontSize: 14, lineHeight: 20 },
  motivos: { gap: 8 },
  motivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: radios.medio,
    backgroundColor: colores.tarjetaElevada,
  },
  motivoActivo: { borderWidth: 1, borderColor: colores.acento },
  textoMotivo: { flex: 1, color: colores.texto, fontSize: 15 },
  campo: {
    minHeight: 80,
    maxHeight: 140,
    backgroundColor: colores.tarjetaElevada,
    borderRadius: radios.medio,
    padding: 12,
    color: colores.texto,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  error: { color: colores.acentoSuave, fontSize: 14, lineHeight: 19, fontWeight: '600' },
  botones: { flexDirection: 'row', gap: 10 },
  boton: {
    flex: 1,
    height: 48,
    borderRadius: radios.pill,
    backgroundColor: colores.tarjetaElevada,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonPrincipal: { backgroundColor: colores.acento },
  deshabilitado: { opacity: 0.5 },
  presionado: { opacity: 0.85 },
  textoBoton: { color: colores.texto, fontSize: 15, fontWeight: '800' },
});
