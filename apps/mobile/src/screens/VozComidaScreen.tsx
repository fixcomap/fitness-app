import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AVISO_VOZ } from '../components/AvisoIa';
import { AvisoDeshacer } from '../components/coach/AvisoDeshacer';
import { useComidas } from '../estado/Comidas';
import { leerIdDispositivo } from '../lib/almacenamiento';
import { crearClienteApi } from '../lib/api';
import { DESHACER_MS } from '../lib/coach/acciones';
import { crearDictado, moduloDictado, puedeDictar, type Dictado } from '../lib/comida/dictado';
import { alimentosRecientes, NOMBRE_COMIDA, type Comida, type RegistroComida } from '../lib/comida/diario';
import { baseDeFoto, registrosConFoto, resolverItemsFoto, type ItemResultado } from '../lib/comida/fotoIa';
import { nutrientesCantidad, sumarNutrientes } from '../lib/comida/porciones';
import { AYUDA_VOZ, AYUDA_VOZ_BOTON, errorDicho, LARGO_DICHO, limpiarDicho, SIN_COMIDA_DICHA } from '../lib/comida/vozIa';
import { formatearNumero } from '../lib/formato';
import { claveDia } from '../lib/pasosManuales';
import { colores, radios } from '../theme/tema';
import { BotonGrande, Resultado } from './FotoComidaScreen';

interface VozComidaScreenProps {
  dia: string;
  comida: Comida;
  onVolver: () => void;
  onListo: () => void;
}

type Fase =
  | { fase: 'decir'; aviso: string | null; reintentar: boolean }
  | { fase: 'analizando' }
  | { fase: 'resultado'; items: ItemResultado[] }
  | { fase: 'agregado'; items: ItemResultado[]; anterior: RegistroComida[]; vence: number; kcal: number };

const kcalDe = (items: readonly ItemResultado[]) =>
  sumarNutrientes(items.map((i) => nutrientesCantidad(i.alimento, i.cantidad))).kcal;

// Comida por voz: el usuario dicta con el botón del micrófono (o, sin él, con el del teclado) o escribe, la IA lo
// interpreta como a la foto y se revisa con la misma pantalla antes de agregarlo al diario. Premium, con el límite de la foto.
export function VozComidaScreen({ dia, comida: comidaInicial, onVolver, onListo }: VozComidaScreenProps) {
  const insets = useSafeAreaInsets();
  const { registros, propios, reemplazarRegistros } = useComidas();
  const cliente = useMemo(() => crearClienteApi({ dispositivo: leerIdDispositivo }), []);
  // Como la foto: si coincide con una casera o un común verificado, los valores salen de la tabla.
  const base = useMemo(() => baseDeFoto({ recientes: alimentosRecientes(registros), propios }), [registros, propios]);
  const [estado, setEstado] = useState<Fase>({ fase: 'decir', aviso: null, reintentar: false });
  const [texto, setTexto] = useState('');
  const [comida, setComida] = useState<Comida>(comidaInicial);
  const pedido = useRef<AbortController | null>(null);
  const dicho = limpiarDicho(texto);
  // El botón del micrófono: solo si el build tiene el reconocedor y no se negó el permiso. Si no, el teclado.
  const reconocedor = useMemo(() => moduloDictado(), []);
  const [conBoton, setConBoton] = useState(() => {
    try {
      return !!reconocedor?.isRecognitionAvailable();
    } catch {
      return false;
    }
  });
  const [escuchando, setEscuchando] = useState(false);
  const [avisoMicrofono, setAvisoMicrofono] = useState<string | null>(null);
  const dictado = useRef<Dictado | null>(null);

  useEffect(() => () => pedido.current?.abort(), []);

  useEffect(() => {
    if (!reconocedor) return;
    let vivo = true;
    puedeDictar(reconocedor).then((puede) => {
      if (vivo && !puede) setConBoton(false);
    });
    const d = crearDictado(reconocedor, (evento) => {
      if (evento.tipo === 'escuchando') {
        setEscuchando(true);
        setAvisoMicrofono(null);
      } else if (evento.tipo === 'texto') {
        setTexto(evento.texto);
      } else {
        setEscuchando(false);
        if (evento.tipo === 'fin') setAvisoMicrofono(evento.aviso);
        else setConBoton(false);
      }
    });
    dictado.current = d;
    return () => {
      vivo = false;
      d.destruir();
      dictado.current = null;
    };
  }, [reconocedor]);

  const tocarMicrofono = () => {
    if (escuchando) {
      dictado.current?.detener();
      return;
    }
    Keyboard.dismiss();
    void dictado.current?.iniciar(texto);
  };

  // Escribir a mano mientras dicta corta el dictado: queda lo que escribió.
  const escribir = (nuevo: string) => {
    if (dictado.current?.activo()) dictado.current.cancelar();
    setTexto(nuevo);
  };

  const analizar = async () => {
    if (!dicho) return;
    dictado.current?.cancelar();
    setAvisoMicrofono(null);
    pedido.current?.abort();
    const control = new AbortController();
    pedido.current = control;
    setEstado({ fase: 'analizando' });
    try {
      const items = await cliente.comidaDicha(dicho, comidaInicial, control.signal);
      if (control.signal.aborted) return;
      if (items.length === 0) setEstado({ fase: 'decir', aviso: SIN_COMIDA_DICHA, reintentar: false });
      else setEstado({ fase: 'resultado', items: resolverItemsFoto(items, base) });
    } catch (e) {
      if (control.signal.aborted) return;
      const { mensaje, reintentar } = errorDicho(e);
      setEstado({ fase: 'decir', aviso: mensaje, reintentar });
    }
  };

  const agregar = (items: ItemResultado[]) => {
    const ahora = new Date();
    reemplazarRegistros(registrosConFoto(registros, dia, comida, items, ahora, claveDia(ahora)));
    setEstado({ fase: 'agregado', items, anterior: registros, vence: ahora.getTime() + DESHACER_MS, kcal: kcalDe(items) });
  };

  return (
    <KeyboardAvoidingView
      style={[styles.pantalla, { paddingTop: insets.top + 8 }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.encabezado}>
        <Pressable onPress={onVolver} hitSlop={8} style={styles.botonRedondo} accessibilityRole="button" accessibilityLabel="Volver">
          <Ionicons name="chevron-back" size={20} color={colores.texto} />
        </Pressable>
        <View>
          <Text style={styles.agregarA}>Decilo con IA</Text>
          <Text style={styles.titulo} accessibilityRole="header">
            {NOMBRE_COMIDA[comida]}
          </Text>
        </View>
      </View>

      {estado.fase === 'decir' && (
        <View style={styles.decir}>
          <Text style={styles.texto}>{conBoton ? AYUDA_VOZ_BOTON : AYUDA_VOZ}</Text>
          {conBoton && (
            <View style={styles.dictar}>
              <Pressable
                onPress={tocarMicrofono}
                style={({ pressed }) => [
                  styles.microfono,
                  escuchando && styles.microfonoEscuchando,
                  pressed && styles.presionado,
                ]}
                accessibilityRole="button"
                accessibilityLabel={escuchando ? 'Terminar de dictar' : 'Dictar lo que comiste'}
                accessibilityState={{ busy: escuchando }}
              >
                <Ionicons name={escuchando ? 'stop' : 'mic'} size={38} color={colores.texto} />
              </Pressable>
              <Text style={styles.nota} accessibilityLiveRegion="polite">
                {escuchando ? 'Te escucho… Tocá de nuevo para terminar.' : 'Tocá para dictar'}
              </Text>
            </View>
          )}
          <TextInput
            value={texto}
            onChangeText={escribir}
            placeholder="¿Qué comiste?"
            placeholderTextColor={colores.textoSecundario}
            multiline
            autoFocus={!conBoton}
            maxLength={LARGO_DICHO}
            style={styles.entrada}
            accessibilityLabel="Qué comiste"
            accessibilityHint={
              conBoton ? 'Podés dictarlo con el botón del micrófono o escribirlo' : 'Podés dictarlo con el micrófono del teclado'
            }
          />
          <BotonGrande
            icono="sparkles-outline"
            titulo={estado.reintentar ? 'Probar de nuevo' : 'Ver qué entendió'}
            onPress={analizar}
            principal
          />
          {(avisoMicrofono ?? estado.aviso) && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {avisoMicrofono ?? estado.aviso}
            </Text>
          )}
          {!conBoton && (
            <Text style={styles.nota}>Si no ves el micrófono, activá el dictado en los ajustes del teclado.</Text>
          )}
        </View>
      )}

      {estado.fase === 'analizando' && (
        <View style={styles.centro}>
          <ActivityIndicator color={colores.acento} size="large" />
          <Text style={styles.analizando} accessibilityLiveRegion="polite">
            Entendiendo lo que comiste…
          </Text>
        </View>
      )}

      {estado.fase === 'resultado' && (
        <Resultado
          items={estado.items}
          base={base}
          dia={dia}
          comida={comida}
          onComida={setComida}
          onCambiarItems={(items) => setEstado({ ...estado, items })}
          onAgregar={() => agregar(estado.items)}
          margenAbajo={insets.bottom}
          aviso={AVISO_VOZ}
          vacio="Quitaste todo. Volvé atrás para decirlo de nuevo."
          estimado="Aproximado: estimado por la IA"
        />
      )}

      {estado.fase === 'agregado' && (
        <View style={[styles.centro, { paddingBottom: insets.bottom + 16 }]}>
          <Ionicons name="checkmark-circle" size={56} color={colores.verde} />
          <Text style={[styles.titulo, styles.textoCentrado]}>Listo</Text>
          <Text style={[styles.texto, styles.textoCentrado]}>
            Sumamos {formatearNumero(estado.kcal)} kcal a {NOMBRE_COMIDA[comida].toLowerCase()}.
          </Text>
          <BotonGrande icono="restaurant-outline" titulo="Volver al diario" onPress={onListo} principal />
          <View style={styles.aviso}>
            <AvisoDeshacer
              prefijo="Agregado"
              titulo={`${estado.items.length} ${estado.items.length === 1 ? 'alimento' : 'alimentos'}`}
              vence={estado.vence}
              onDeshacer={() => {
                reemplazarRegistros(estado.anterior);
                setEstado({ fase: 'resultado', items: estado.items });
              }}
            />
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo, paddingHorizontal: 16 },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  botonRedondo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colores.tarjeta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agregarA: { color: colores.textoSecundario, fontSize: 13 },
  titulo: { color: colores.texto, fontSize: 22, fontWeight: '800' },
  decir: { gap: 14, paddingTop: 8 },
  dictar: { alignItems: 'center', gap: 8 },
  microfono: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colores.tarjeta,
    borderWidth: 2,
    borderColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  microfonoEscuchando: { backgroundColor: colores.acento },
  presionado: { opacity: 0.7 },
  texto: { color: colores.texto, fontSize: 16, lineHeight: 23 },
  textoCentrado: { textAlign: 'center' },
  nota: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  error: { color: colores.acentoSuave, fontSize: 14, lineHeight: 19 },
  entrada: {
    minHeight: 120,
    maxHeight: 220,
    borderRadius: radios.medio,
    backgroundColor: colores.tarjeta,
    color: colores.texto,
    fontSize: 17,
    lineHeight: 24,
    padding: 16,
    textAlignVertical: 'top',
  },
  centro: { flex: 1, alignItems: 'stretch', justifyContent: 'center', gap: 16 },
  analizando: { color: colores.texto, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  aviso: { marginTop: 8 },
});
