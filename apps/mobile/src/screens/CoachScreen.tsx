import { Ionicons } from '@expo/vector-icons';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EvitarTeclado } from '../components/EvitarTeclado';
import { AvisoIa, AVISO_COACH } from '../components/AvisoIa';
import { ReportarRespuesta } from '../components/ReportarRespuesta';
import { AvisoDeshacer } from '../components/coach/AvisoDeshacer';
import { TituloPantalla } from '../components/estilo/TituloPantalla';
import { EditorAccion, prepararEdicion, type Edicion } from '../components/coach/EditorAccion';
import { TarjetaAccion } from '../components/coach/TarjetaAccion';
import { useAccionesCoach, type AccionesCoach } from '../hooks/useAccionesCoach';
import { useChatCoach } from '../hooks/useChatCoach';
import { useCoachHabilitado } from '../hooks/useCoachHabilitado';
import type { AccionGuardada, ErrorChat, MensajeGuardado } from '../lib/coach/chat';
import { editorDe } from '../lib/coach/editar';
import { cambiarGramosPorUnidad, pideConfirmacion, vistaTarjeta } from '../lib/coach/tarjeta';
import { contenidoCoach, type ContenidoReporte } from '../lib/reporte';
import { colores, radios } from '../theme/tema';

// Lo mismo que acepta la API por mensaje.
const MAXIMO_TEXTO = 2000;

// borrador: un mensaje que otra pantalla deja escrito (Comida: "¿qué como con lo que queda?"). No se envía:
// queda en el campo para cambiarlo o mandarlo. Se pone de nuevo cada vez que cambia `pedido`.
export function CoachScreen({ borrador, pedido }: { borrador?: string; pedido?: number }) {
  const { habilitado, desbloquearDev, verPlanes } = useCoachHabilitado();
  return (
    <SafeAreaView style={styles.pantalla} edges={['top']}>
      <View style={styles.encabezado}>
        <TituloPantalla estiloLimpio={styles.titulo}>Coach</TituloPantalla>
      </View>
      {habilitado ? <Chat borrador={borrador} pedido={pedido} /> : <Bloqueado onDesbloquearDev={desbloquearDev} onVerPlanes={verPlanes} />}
    </SafeAreaView>
  );
}

function Chat({ borrador, pedido }: { borrador?: string; pedido?: number }) {
  const { listo, mensajes, enviando, error, enviar, reintentar, actualizar } = useChatCoach();
  const acciones = useAccionesCoach(actualizar);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [texto, setTexto] = useState(borrador ?? '');
  // Un pedido nuevo con la pantalla ya abierta: se escribe el borrador (sin pisar si no hay).
  const [pedidoVisto, setPedidoVisto] = useState(pedido);
  if (pedido !== pedidoVisto) {
    setPedidoVisto(pedido);
    if (borrador) setTexto(borrador.slice(0, MAXIMO_TEXTO));
  }
  // La lista va dada vuelta: el más nuevo abajo, pegado al campo de texto.
  const alReves = useMemo(() => [...mensajes].reverse(), [mensajes]);
  const puedeEnviar = listo && !enviando && texto.trim().length > 0;
  const lista = useRef<FlatList<MensajeGuardado>>(null);
  // Con la lista dada vuelta, el offset 0 es el último mensaje: pegado al campo de texto.
  const irAlUltimo = () => lista.current?.scrollToOffset({ offset: 0, animated: true });

  const mandar = () => {
    if (!puedeEnviar) return;
    enviar(texto);
    setTexto('');
    irAlUltimo();
  };

  return (
    <EvitarTeclado style={styles.flex}>
      {listo && mensajes.length === 0 ? (
        <Bienvenida />
      ) : (
        <FlatList
          ref={lista}
          inverted
          data={alReves}
          keyExtractor={(m) => m.id}
          // Las tarjetas dependen de las rutinas, el diario y las cargas: se redibujan si cambian.
          extraData={acciones}
          renderItem={({ item }) => (
            <Burbuja
              mensaje={item}
              acciones={acciones}
              onEditar={setEdicion}
              reporte={() => contenidoCoach(mensajes, item.id)}
            />
          )}
          // Con la lista dada vuelta, el encabezado queda abajo de todo: debajo del último mensaje.
          ListHeaderComponent={<Estado enviando={enviando} error={error} onReintentar={reintentar} />}
          // Y el pie queda arriba de todo: el aviso de IA, encima del primer mensaje del historial.
          ListFooterComponent={
            <View style={styles.avisoIa}>
              <AvisoIa texto={AVISO_COACH} />
            </View>
          }
          contentContainerStyle={styles.lista}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        />
      )}

      {acciones.pendiente && (
        <AvisoDeshacer
          key={acciones.pendiente.deshacer.accionId}
          titulo={acciones.pendiente.titulo}
          vence={acciones.pendiente.deshacer.vence}
          onDeshacer={acciones.deshacer}
        />
      )}

      <EditorAccion edicion={edicion} acciones={acciones} onCerrar={() => setEdicion(null)} />

      <View style={styles.barra}>
        <TextInput
          value={texto}
          onChangeText={setTexto}
          onFocus={irAlUltimo}
          placeholder="Escribile a tu coach"
          placeholderTextColor={colores.textoSecundario}
          style={styles.campo}
          multiline
          maxLength={MAXIMO_TEXTO}
          accessibilityLabel="Mensaje para el coach"
        />
        <Pressable
          onPress={mandar}
          disabled={!puedeEnviar}
          style={({ pressed }) => [styles.enviar, !puedeEnviar && styles.deshabilitado, pressed && styles.presionado]}
          accessibilityRole="button"
          accessibilityLabel="Enviar"
          accessibilityState={{ disabled: !puedeEnviar }}
        >
          <Ionicons name="arrow-up" size={20} color={colores.texto} />
        </Pressable>
      </View>
    </EvitarTeclado>
  );
}

interface PropsBurbuja {
  mensaje: MensajeGuardado;
  acciones: AccionesCoach;
  onEditar: (edicion: Edicion) => void;
  reporte: () => ContenidoReporte | null; // lo que se manda al reportar esta respuesta
}

function Burbuja({ mensaje, acciones, onEditar, reporte }: PropsBurbuja) {
  const deUsuario = mensaje.rol === 'usuario';
  return (
    <View style={styles.mensaje}>
      <View style={[styles.fila, deUsuario && styles.filaUsuario]}>
        <View style={[styles.burbuja, deUsuario ? styles.burbujaUsuario : styles.burbujaCoach]}>
          <Text style={styles.texto} selectable>
            {mensaje.texto}
          </Text>
        </View>
      </View>
      {mensaje.acciones.map((guardada) => (
        <Tarjeta key={guardada.accion.id} mensajeId={mensaje.id} guardada={guardada} acciones={acciones} onEditar={onEditar} />
      ))}
      {!deUsuario && (
        <View style={styles.reportar}>
          <ReportarRespuesta origen="coach" contenido={reporte} />
        </View>
      )}
    </View>
  );
}

function Tarjeta({
  mensajeId,
  guardada,
  acciones,
  onEditar,
}: {
  mensajeId: string;
  guardada: AccionGuardada;
  acciones: AccionesCoach;
  onEditar: (edicion: Edicion) => void;
}) {
  const [aplicando, setAplicando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { accion, estado } = guardada;
  const ahora = new Date();
  const vista = vistaTarjeta(accion, acciones.estado, { ahora, perfil: acciones.perfil }, acciones.base);
  const editor = editorDe(accion, ahora);

  const editar = () => {
    if (!editor) return;
    const edicion = prepararEdicion(mensajeId, guardada, vista.titulo, editor, acciones);
    if (edicion) onEditar(edicion);
    else setError('Ya no se puede editar: cambió lo que tenías guardado.');
  };

  const aplicar = async () => {
    setAplicando(true);
    setError(null);
    try {
      const problema = await acciones.aplicar(mensajeId, guardada, vista.titulo);
      if (problema) setError(problema.mensaje);
    } catch {
      setError('No se pudo aplicar. Probá de nuevo.');
    } finally {
      setAplicando(false);
    }
  };

  return (
    <TarjetaAccion
      // Al cambiar de estado (por ejemplo, deshacer) la tarjeta arranca de cero: sin el paso de confirmar.
      key={estado}
      tipo={accion.tipo}
      vista={vista}
      estado={estado}
      aplicando={aplicando}
      error={error}
      pideConfirmar={pideConfirmacion(vista)}
      onAplicar={aplicar}
      onCancelar={() => acciones.cancelar(mensajeId, accion.id)}
      onEditar={editor ? editar : null}
      onCambiarGramos={(indice, sentido) => acciones.editar(mensajeId, cambiarGramosPorUnidad(accion, indice, sentido))}
    />
  );
}

function Estado({ enviando, error, onReintentar }: { enviando: boolean; error: ErrorChat | null; onReintentar: () => void }) {
  if (enviando) {
    return (
      <View style={styles.fila}>
        <View style={[styles.burbuja, styles.burbujaCoach, styles.pensando]} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colores.textoSecundario} />
          <Text style={styles.textoPensando}>Pensando…</Text>
        </View>
      </View>
    );
  }
  if (!error) return null;
  return (
    <View style={styles.error} accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle-outline" size={18} color={colores.acentoSuave} />
      <Text style={styles.textoError}>{error.mensaje}</Text>
      {error.reintentar && (
        <Pressable onPress={onReintentar} hitSlop={8} accessibilityRole="button">
          <Text style={styles.reintentar}>Reintentar</Text>
        </Pressable>
      )}
    </View>
  );
}

function Bienvenida() {
  return (
    <View style={styles.bienvenida}>
      <View style={styles.avatar}>
        <Text style={styles.textoIa}>IA</Text>
      </View>
      <Text style={styles.tituloBienvenida}>¿En qué te ayudo?</Text>
      <Text style={styles.textoBienvenida}>
        Preguntame por tu entreno, tus comidas o tus pasos. También puedo armarte una rutina o cargar lo que comiste y
        caminaste: te muestro la propuesta y vos decidís si se aplica.
      </Text>
      <View style={styles.avisoBienvenida}>
        <AvisoIa texto={AVISO_COACH} />
      </View>
    </View>
  );
}

function Bloqueado({
  onDesbloquearDev,
  onVerPlanes,
}: {
  onDesbloquearDev: (() => void) | null;
  onVerPlanes: (() => void) | null;
}) {
  return (
    <View style={styles.bienvenida}>
      <View style={[styles.avatar, styles.avatarCandado]}>
        <Ionicons name="lock-closed-outline" size={20} color={colores.oro} />
      </View>
      <Text style={styles.tituloBienvenida}>Tu coach es premium</Text>
      <Text style={styles.textoBienvenida}>
        Te arma rutinas, te ayuda con las comidas y carga lo que le contás, siempre con tu ok.
      </Text>
      {/* El paywall de RevenueCat. Sin compras en este build (sin key), no hay botón. */}
      {onVerPlanes && (
        <Pressable
          onPress={onVerPlanes}
          style={({ pressed }) => [styles.botonOro, pressed && styles.presionado]}
          accessibilityRole="button"
        >
          <Text style={styles.textoBotonOro}>Probar 7 días gratis</Text>
        </Pressable>
      )}
      {onDesbloquearDev && (
        <Pressable onPress={onDesbloquearDev} hitSlop={8} accessibilityRole="button">
          <Text style={styles.desbloquearDev}>Desbloquear para probar (solo desarrollo)</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  encabezado: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  titulo: { color: colores.texto, fontSize: 34, fontWeight: '800' },
  lista: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  avisoIa: { paddingHorizontal: 8, paddingBottom: 6 },
  avisoBienvenida: { marginTop: 8 },
  mensaje: { gap: 8 },
  reportar: { paddingLeft: 6, marginTop: -2 },
  fila: { flexDirection: 'row' },
  filaUsuario: { justifyContent: 'flex-end' },
  burbuja: { maxWidth: '85%', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 },
  burbujaUsuario: { backgroundColor: colores.acento, borderBottomRightRadius: 6 },
  burbujaCoach: { backgroundColor: colores.tarjeta, borderBottomLeftRadius: 6 },
  texto: { color: colores.texto, fontSize: 16, lineHeight: 22 },
  pensando: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  textoPensando: { color: colores.textoSecundario, fontSize: 15 },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colores.tarjeta,
    borderRadius: radios.medio,
    padding: 12,
  },
  textoError: { flex: 1, color: colores.texto, fontSize: 14, lineHeight: 19 },
  reintentar: { color: colores.acento, fontSize: 14, fontWeight: '800' },
  barra: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  campo: {
    flex: 1,
    minHeight: 46,
    maxHeight: 130,
    backgroundColor: colores.tarjeta,
    borderRadius: 23,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    color: colores.texto,
    fontSize: 16,
  },
  enviar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deshabilitado: { backgroundColor: colores.tarjetaElevada },
  presionado: { opacity: 0.85 },
  bienvenida: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 12 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colores.oro,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCandado: { backgroundColor: colores.tarjetaElevada },
  textoIa: { color: colores.textoSobreAcento, fontWeight: '800', fontSize: 18 },
  tituloBienvenida: { color: colores.texto, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  textoBienvenida: { color: colores.textoSecundario, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  botonOro: {
    height: 46,
    paddingHorizontal: 22,
    borderRadius: radios.pill,
    backgroundColor: colores.oro,
    justifyContent: 'center',
    marginTop: 8,
  },
  textoBotonOro: { color: colores.textoSobreAcento, fontSize: 15, fontWeight: '800' },
  desbloquearDev: { color: colores.textoSecundario, fontSize: 13, textDecorationLine: 'underline', marginTop: 4 },
});
