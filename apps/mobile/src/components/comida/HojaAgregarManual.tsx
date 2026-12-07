import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Alimento } from '../../lib/comida/alimentos';
import { textoAgregarA, type Comida } from '../../lib/comida/diario';
import {
  alimentoManual,
  BORRADOR_MANUAL_VACIO,
  cambiarFavorito,
  cambiarGuardar,
  erroresManual,
  kcalSugeridas,
  NOMBRE_MANUAL,
  OPCIONES_GUARDADO_INICIALES,
  type BorradorManual,
  type CampoManual,
  type OpcionesGuardado,
} from '../../lib/comida/manual';
import { cantidadInicial, nutrientesCantidad, type Cantidad } from '../../lib/comida/porciones';
import { LIMITES_ALIMENTO, type UnidadPorcion } from '../../lib/comida/propios';
import { formatearNumero } from '../../lib/formato';
import { colores, radios } from '../../theme/tema';
import { ControlPorcion } from './ControlPorcion';
import { SelectorUnidadPorcion } from './SelectorUnidadPorcion';

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export interface AbiertaManual {
  comida: Comida;
  nombreInicial?: string; // lo buscado, desde el buscador
  textoBoton?: string; // por defecto, "Agregar al almuerzo"; para un ingrediente, "Agregar ingrediente"
}

interface HojaAgregarManualProps {
  abierta: AbiertaManual | null; // null = cerrada
  // guardar: además, va a mis alimentos; favorito: y se marca como favorito.
  onAgregar: (comida: Comida, alimento: Alimento, cantidad: Cantidad, opciones: OpcionesGuardado) => void;
  // "Sacale foto a la tabla nutricional" (Premium): sin esto, la opción no aparece. nombre: lo escrito.
  onFotoTabla?: (comida: Comida, nombre: string) => void;
  onCerrar: () => void;
  onCerrada?: () => void; // terminó de cerrarse (iOS, ver esperaCierre.ts)
}

// "Agregar manual": la etiqueta argentina (por porción), cuánto se comió y si se guarda en mis alimentos
// (y en favoritos).
export function HojaAgregarManual({ abierta, onAgregar, onFotoTabla, onCerrar, onCerrada }: HojaAgregarManualProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={abierta !== null}
      transparent
      animationType="slide"
      onRequestClose={onCerrar}
      onDismiss={onCerrada}
    >
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.fondo} onPress={onCerrar} accessibilityLabel="Cerrar" />
        <View style={[styles.hoja, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.manija} />
          {abierta && (
            // key: cada vez que se abre, el formulario arranca de cero.
            <Contenido
              key={`${abierta.comida}-${abierta.nombreInicial ?? ''}`}
              comida={abierta.comida}
              nombreInicial={abierta.nombreInicial ?? ''}
              textoBoton={abierta.textoBoton ?? textoAgregarA(abierta.comida)}
              onAgregar={onAgregar}
              onFotoTabla={onFotoTabla}
              onCerrar={onCerrar}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Contenido({
  comida,
  nombreInicial,
  textoBoton,
  onAgregar,
  onFotoTabla,
  onCerrar,
}: {
  comida: Comida;
  nombreInicial: string;
  textoBoton: string;
  onAgregar: HojaAgregarManualProps['onAgregar'];
  onFotoTabla: HojaAgregarManualProps['onFotoTabla'];
  onCerrar: () => void;
}) {
  const [borrador, setBorrador] = useState<BorradorManual>({ ...BORRADOR_MANUAL_VACIO, nombre: nombreInicial });
  // null: la inicial del alimento (1 porción, o sus ml si la porción es en ml), hasta que se toque.
  const [elegida, setElegida] = useState<Cantidad | null>(null);
  const [opciones, setOpciones] = useState<OpcionesGuardado>(OPCIONES_GUARDADO_INICIALES);
  const { guardar, favorito } = opciones;
  const [intentado, setIntentado] = useState(false); // los errores se ven al tocar "Agregar"
  const errores = intentado ? erroresManual(borrador) : {};
  const sugeridas = kcalSugeridas(borrador);
  // Con los valores completos, el alimento para "¿Cuánto comiste?" (el id no importa todavía).
  const vistaPrevia = alimentoManual(borrador, 'vista-previa', false);
  const cambiar = (campo: CampoManual) => (t: string) => setBorrador((b) => ({ ...b, [campo]: t }));
  const cantidad = elegida ?? (vistaPrevia ? cantidadInicial(vistaPrevia) : null);
  // Al pasar de g a ml (o al revés) se vuelve a la cantidad inicial: en ml arranca en ml.
  const cambiarUnidad = (unidadPorcion: UnidadPorcion) => {
    setBorrador((b) => ({ ...b, unidadPorcion }));
    setElegida(null);
  };

  const agregar = () => {
    const alimento = alimentoManual(borrador, nuevoId(), guardar);
    if (!alimento) return setIntentado(true);
    onAgregar(comida, alimento, elegida ?? cantidadInicial(alimento), opciones);
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.contenido}>
      <View style={styles.encabezado}>
        <View style={styles.flex}>
          <Text style={styles.titulo}>Agregar manual</Text>
          <Text style={styles.subtitulo}>Copiá la tabla de la etiqueta, por porción.</Text>
        </View>
        <Pressable
          onPress={onCerrar}
          hitSlop={8}
          style={styles.cerrar}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
        >
          <Ionicons name="close" size={20} color={colores.texto} />
        </Pressable>
      </View>

      {onFotoTabla && (
        <Pressable
          onPress={() => onFotoTabla(comida, borrador.nombre.trim())}
          style={({ pressed }) => [styles.fotoTabla, pressed && styles.presionadoFoto]}
          accessibilityRole="button"
        >
          <Ionicons name="camera-outline" size={20} color={colores.texto} />
          <View style={styles.flex}>
            <Text style={styles.textoFotoTabla}>Sacale foto a la tabla nutricional</Text>
            <Text style={styles.detalleFotoTabla}>La leemos con IA y queda guardado en tus alimentos</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colores.textoSecundario} />
        </Pressable>
      )}

      {/* Como la etiqueta: la porción arriba y los valores por porción abajo. */}
      <View style={styles.tabla}>
        <FilaValor
          etiqueta="Porción"
          unidad={borrador.unidadPorcion}
          valor={borrador.porcionGramos}
          error={errores.porcionGramos}
          onCambiar={cambiar('porcionGramos')}
          destacada
          accesorio={<SelectorUnidadPorcion valor={borrador.unidadPorcion} onCambiar={cambiarUnidad} />}
        />
        <Text style={styles.porPorcion}>Cantidad por porción</Text>
        <FilaValor
          etiqueta="Valor energético"
          unidad="kcal"
          valor={borrador.kcal}
          sugerencia={sugeridas}
          error={errores.kcal}
          onCambiar={cambiar('kcal')}
        />
        <FilaValor
          etiqueta="Proteínas"
          unidad="g"
          valor={borrador.proteinas}
          error={errores.proteinas}
          onCambiar={cambiar('proteinas')}
        />
        <FilaValor
          etiqueta="Carbohidratos"
          unidad="g"
          valor={borrador.carbos}
          error={errores.carbos}
          onCambiar={cambiar('carbos')}
        />
        <FilaValor
          etiqueta="Grasas totales"
          unidad="g"
          valor={borrador.grasas}
          error={errores.grasas}
          onCambiar={cambiar('grasas')}
        />
      </View>
      {borrador.kcal.trim() === '' && sugeridas !== null && (
        <Text style={styles.ayuda}>
          Sin el valor energético, usamos {formatearNumero(sugeridas)} kcal (P×4 + C×4 + G×9).
        </Text>
      )}

      <View style={styles.campo}>
        <Text style={styles.etiqueta}>Nombre (opcional)</Text>
        <TextInput
          value={borrador.nombre}
          onChangeText={cambiar('nombre')}
          maxLength={LIMITES_ALIMENTO.nombre}
          placeholder={NOMBRE_MANUAL}
          placeholderTextColor={colores.textoSecundario}
          style={[styles.entrada, errores.nombre && styles.entradaError]}
          accessibilityLabel="Nombre, opcional"
        />
        {errores.nombre && <Text style={styles.error}>{errores.nombre}</Text>}
      </View>

      <View style={styles.campo}>
        <Text style={styles.etiqueta}>¿Cuánto comiste?</Text>
        {vistaPrevia && cantidad ? (
          <ControlPorcion alimento={vistaPrevia} cantidad={cantidad} onCambiar={setElegida} />
        ) : (
          <Text style={styles.ayuda}>Completá la porción y los macros para elegir cuánto.</Text>
        )}
      </View>

      <View style={styles.guardar}>
        <View style={styles.flex}>
          <Text style={styles.textoGuardar}>Guardar en mis alimentos</Text>
          <Text style={styles.ayuda}>
            {guardar
              ? 'Aparece en las búsquedas, con la porción de la etiqueta.'
              : 'Si no, queda sólo en este día y no aparece en recientes.'}
          </Text>
        </View>
        <Switch
          value={guardar}
          onValueChange={(v) => setOpciones((o) => cambiarGuardar(o, v))}
          trackColor={{ false: colores.tarjetaElevada, true: colores.acento }}
          accessibilityLabel="Guardar en mis alimentos"
        />
      </View>

      <InterruptorFavorito valor={favorito} onCambiar={(v) => setOpciones((o) => cambiarFavorito(o, v))} />

      <Pressable
        onPress={agregar}
        style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
        accessibilityRole="button"
      >
        <Text style={styles.textoBoton}>{textoBoton}</Text>
        {vistaPrevia && cantidad && (
          <Text style={styles.textoBoton}>{formatearNumero(nutrientesCantidad(vistaPrevia, cantidad).kcal)} kcal</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

// "Agregar a favoritos": al prenderlo también se guarda en mis alimentos (ver cambiarFavorito).
export function InterruptorFavorito({ valor, onCambiar }: { valor: boolean; onCambiar: (valor: boolean) => void }) {
  return (
    <View style={styles.guardar}>
      <View style={styles.flex}>
        <Text style={styles.textoGuardar}>Agregar a favoritos</Text>
        <Text style={styles.ayuda}>Aparece primero en el buscador, en la pestaña Favoritos.</Text>
      </View>
      <Switch
        value={valor}
        onValueChange={onCambiar}
        trackColor={{ false: colores.tarjetaElevada, true: colores.acento }}
        accessibilityLabel="Agregar a favoritos"
      />
    </View>
  );
}

// Una fila de la tabla: el nombre a la izquierda y el número (teclado numérico, con coma) a la derecha.
function FilaValor({
  etiqueta,
  unidad,
  valor,
  sugerencia = null,
  error,
  destacada = false,
  accesorio,
  onCambiar,
}: {
  etiqueta: string;
  unidad: string;
  valor: string;
  sugerencia?: number | null;
  error?: string;
  destacada?: boolean;
  accesorio?: ReactNode; // en lugar de la unidad (la porción: g | ml)
  onCambiar: (t: string) => void;
}) {
  return (
    <View style={styles.filaValor}>
      <View style={styles.filaFila}>
        <Text style={[styles.nombreValor, destacada && styles.nombreDestacado]}>{etiqueta}</Text>
        <View style={[styles.entradaNumero, error && styles.entradaError]}>
          <TextInput
            value={valor}
            onChangeText={onCambiar}
            keyboardType="decimal-pad"
            maxLength={6}
            placeholder={sugerencia === null ? '' : String(sugerencia)}
            placeholderTextColor={colores.textoSecundario}
            selectTextOnFocus
            style={styles.numero}
            accessibilityLabel={`${etiqueta} en ${unidad}`}
          />
          {accesorio ?? <Text style={styles.unidad}>{unidad}</Text>}
        </View>
      </View>
      {error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  presionado: { opacity: 0.85 },
  presionadoFoto: { opacity: 0.85 },
  fotoTabla: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radios.medio,
    backgroundColor: colores.tarjetaElevada,
  },
  textoFotoTabla: { color: colores.texto, fontSize: 15, fontWeight: '800' },
  detalleFotoTabla: { color: colores.textoSecundario, fontSize: 12, marginTop: 2 },
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  hoja: { backgroundColor: colores.tarjeta, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '92%' },
  manija: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#444', marginTop: 10 },
  contenido: { padding: 20, gap: 16 },
  encabezado: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  titulo: { color: colores.texto, fontSize: 22, fontWeight: '800' },
  subtitulo: { color: colores.textoSecundario, fontSize: 14, marginTop: 4 },
  cerrar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colores.tarjetaElevada,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabla: { backgroundColor: colores.fondo, borderRadius: radios.medio, paddingHorizontal: 14, paddingVertical: 6 },
  porPorcion: {
    color: colores.textoSecundario,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingTop: 10,
    paddingBottom: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colores.borde,
  },
  filaValor: { paddingVertical: 6, gap: 4 },
  filaFila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nombreValor: { flex: 1, color: colores.texto, fontSize: 16, fontWeight: '600' },
  nombreDestacado: { fontWeight: '800' },
  entradaNumero: {
    width: 124,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radios.chico,
    borderWidth: 1,
    borderColor: colores.borde,
    backgroundColor: colores.tarjeta,
    paddingHorizontal: 10,
    gap: 4,
  },
  numero: { flex: 1, color: colores.texto, fontSize: 18, fontWeight: '800', padding: 0, textAlign: 'right' },
  unidad: { color: colores.textoSecundario, fontSize: 14, width: 30 },
  campo: { gap: 8 },
  etiqueta: { color: colores.textoSecundario, fontSize: 13, fontWeight: '700' },
  entrada: {
    height: 48,
    borderRadius: radios.chico,
    backgroundColor: colores.fondo,
    borderWidth: 1,
    borderColor: colores.borde,
    paddingHorizontal: 12,
    color: colores.texto,
    fontSize: 16,
    fontWeight: '600',
  },
  entradaError: { borderColor: colores.acento },
  error: { color: colores.acentoSuave, fontSize: 12, lineHeight: 16 },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 18 },
  guardar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  textoGuardar: { color: colores.texto, fontSize: 16, fontWeight: '700' },
  boton: {
    height: 58,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
  },
  textoBoton: { color: colores.texto, fontSize: 17, fontWeight: '800' },
});
